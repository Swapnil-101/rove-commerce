import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { ListQuery } from "../../common";
import {
  Actor,
  audit,
  Cache,
  Database,
  pageResult,
  transaction,
  Tx,
} from "../../infrastructure";
import { AdjustmentDto, StockDto, TransferDto } from "./inventory.dto";

export async function lowStock(tx: Tx, stockId: string) {
  const stock = await tx.stock.findUniqueOrThrow({
    where: { id: stockId },
    include: { variant: true, warehouse: true },
  });
  if (stock.onHand - stock.reserved <= stock.lowStockThreshold)
    await tx.job.create({
      data: {
        type: "LOW_STOCK",
        payload: {
          stockId,
          title: "Low stock: " + stock.variant.sku,
          body: `${stock.onHand - stock.reserved} available at ${stock.warehouse.name}`,
          href: "/inventory",
        },
      },
    });
}

@Injectable()
export class InventoryService {
  constructor(
    private db: Database,
    private cache: Cache,
  ) {}
  async list(q: ListQuery) {
    const where: Prisma.StockWhereInput = q.q
      ? {
          variant: {
            OR: [
              { sku: { contains: q.q, mode: "insensitive" } },
              { product: { name: { contains: q.q, mode: "insensitive" } } },
            ],
          },
        }
      : {};
    const base = {
      where,
      include: { warehouse: true, variant: { include: { product: true } } },
      orderBy: { updatedAt: "desc" as const },
    };
    if (q.status === "LOW") {
      const term = "%" + (q.q || "") + "%";
      const [ids, counts] = await this.db.$transaction([
        this.db.$queryRaw<
          { id: string }[]
        >`SELECT s.id FROM "Stock" s JOIN "Variant" v ON v.id=s."variantId" JOIN "Product" p ON p.id=v."productId" WHERE s."onHand"-s.reserved<=s."lowStockThreshold" AND (v.sku ILIKE ${term} OR p.name ILIKE ${term}) ORDER BY s."updatedAt" DESC LIMIT ${q.limit} OFFSET ${(q.page - 1) * q.limit}`,
        this.db.$queryRaw<
          { total: bigint }[]
        >`SELECT COUNT(*) AS total FROM "Stock" s JOIN "Variant" v ON v.id=s."variantId" JOIN "Product" p ON p.id=v."productId" WHERE s."onHand"-s.reserved<=s."lowStockThreshold" AND (v.sku ILIKE ${term} OR p.name ILIKE ${term})`,
      ]);
      const filtered = { id: { in: ids.map((i) => i.id) } };
      const items = await this.db.stock.findMany({
        ...base,
        where: filtered,
        take: q.limit,
      });
      return pageResult(items, Number(counts[0].total), q.page, q.limit);
    }
    const [items, total] = await this.db.$transaction([
      this.db.stock.findMany({
        ...base,
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
      this.db.stock.count({ where }),
    ]);
    return pageResult(items, total, q.page, q.limit);
  }
  async adjust(id: string, dto: AdjustmentDto, actor: Actor) {
    if (!dto.quantity)
      throw new BadRequestException("Quantity must not be zero");
    const result = await transaction(this.db, async (tx) => {
      const changed =
        await tx.$executeRaw`UPDATE "Stock" SET "onHand"="onHand"+${dto.quantity}, "updatedAt"=NOW() WHERE id=${id}::uuid AND "onHand"+${dto.quantity} >= reserved`;
      if (!changed)
        throw new ConflictException(
          "Stock not found or adjustment would consume reserved units",
        );
      await tx.inventoryMovement.create({
        data: {
          stockId: id,
          type: "ADJUSTMENT",
          quantity: dto.quantity,
          reason: dto.reason,
          actorId: actor.id,
        },
      });
      await audit(tx, actor, "Adjusted inventory", "stock", id, {
        quantity: dto.quantity,
        reason: dto.reason,
      });
      await lowStock(tx, id);
      return tx.stock.findUniqueOrThrow({ where: { id } });
    });
    await this.cache.invalidate();
    return result;
  }
  async transfer(dto: TransferDto, actor: Actor) {
    const result = await transaction(this.db, async (tx) => {
      const from = await tx.stock.findUnique({
        where: { id: dto.fromStockId },
      });
      if (!from) throw new NotFoundException("Source stock not found");
      if (from.warehouseId === dto.toWarehouseId)
        throw new BadRequestException("Choose a different warehouse");
      const changed =
        await tx.$executeRaw`UPDATE "Stock" SET "onHand"="onHand"-${dto.quantity}, "updatedAt"=NOW() WHERE id=${from.id}::uuid AND "onHand"-reserved>=${dto.quantity}`;
      if (!changed)
        throw new ConflictException("Insufficient available inventory");
      const to = await tx.stock.upsert({
        where: {
          warehouseId_variantId: {
            warehouseId: dto.toWarehouseId,
            variantId: from.variantId,
          },
        },
        create: {
          warehouseId: dto.toWarehouseId,
          variantId: from.variantId,
          onHand: dto.quantity,
        },
        update: { onHand: { increment: dto.quantity } },
      });
      const ref = crypto.randomUUID();
      await tx.inventoryMovement.createMany({
        data: [
          {
            stockId: from.id,
            type: "TRANSFER_OUT",
            quantity: -dto.quantity,
            reason: dto.reason,
            reference: ref,
            actorId: actor.id,
          },
          {
            stockId: to.id,
            type: "TRANSFER_IN",
            quantity: dto.quantity,
            reason: dto.reason,
            reference: ref,
            actorId: actor.id,
          },
        ],
      });
      await audit(tx, actor, "Transferred inventory", "stock", from.id, {
        quantity: dto.quantity,
        toWarehouseId: dto.toWarehouseId,
        reference: ref,
      });
      await lowStock(tx, from.id);
      return { reference: ref };
    });
    await this.cache.invalidate();
    return result;
  }
  async create(dto: StockDto, actor: Actor) {
    const result = await this.db.$transaction(async (tx) => {
      const stock = await tx.stock.create({ data: dto });
      await tx.inventoryMovement.create({
        data: {
          stockId: stock.id,
          type: "OPENING",
          quantity: dto.onHand,
          reason: "Opening stock balance",
          actorId: actor.id,
        },
      });
      await audit(tx, actor, "Opened inventory balance", "stock", stock.id);
      await lowStock(tx, stock.id);
      return stock;
    });
    await this.cache.invalidate();
    return result;
  }
}
