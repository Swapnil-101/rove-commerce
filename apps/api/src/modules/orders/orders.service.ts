import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { OrderStatus, Prisma } from "@prisma/client";
import { createHash, randomUUID } from "node:crypto";
import { enumValue, ListQuery } from "../../common";
import { canTransition } from "../../domain";
import {
  Actor,
  audit,
  Cache,
  Database,
  pageResult,
  transaction,
} from "../../infrastructure";
import { lowStock } from "../inventory";
import { OrderDto, StatusDto } from "./orders.dto";

@Injectable()
export class OrdersService {
  constructor(
    private db: Database,
    private cache: Cache,
  ) {}
  async list(q: ListQuery) {
    const where: Prisma.OrderWhereInput = {
      status: enumValue(q.status, Object.values(OrderStatus)),
      ...(q.marketplace ? { marketplace: { code: q.marketplace } } : {}),
      ...(q.q
        ? {
            OR: [
              { number: { contains: q.q, mode: "insensitive" } },
              {
                customer: {
                  OR: [
                    { name: { contains: q.q, mode: "insensitive" } },
                    { email: { contains: q.q, mode: "insensitive" } },
                  ],
                },
              },
            ],
          }
        : {}),
    };
    const [items, total] = await this.db.$transaction([
      this.db.order.findMany({
        where,
        include: {
          customer: true,
          marketplace: true,
          _count: { select: { items: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
      this.db.order.count({ where }),
    ]);
    return pageResult(items, total, q.page, q.limit);
  }
  async detail(id: string) {
    const order = await this.db.order.findUnique({
      where: { id },
      include: {
        customer: true,
        marketplace: true,
        items: { include: { variant: { include: { product: true } } } },
        history: { orderBy: { createdAt: "asc" } },
        reservations: { include: { stock: { include: { warehouse: true } } } },
      },
    });
    if (!order) throw new NotFoundException("Order not found");
    return order;
  }
  async create(dto: OrderDto, key: string | undefined, actor: Actor) {
    if (!key || key.length < 8 || key.length > 128)
      throw new BadRequestException(
        "Provide an Idempotency-Key header (8–128 characters)",
      );
    const requestHash = createHash("sha256")
      .update(JSON.stringify(dto))
      .digest("hex");
    const existing = await this.db.order.findUnique({
      where: { idempotencyKey: key },
    });
    if (existing) {
      if (existing.requestHash !== requestHash)
        throw new ConflictException(
          "Idempotency key was used for a different request",
        );
      return existing;
    }
    if (new Set(dto.items.map((i) => i.stockId)).size !== dto.items.length)
      throw new BadRequestException("Duplicate stock rows are not allowed");
    const result = await transaction(this.db, async (tx) => {
      const channel = await tx.marketplace.findUnique({
        where: { id: dto.marketplaceId },
      });
      if (!channel?.enabled)
        throw new BadRequestException("Marketplace is not enabled");
      const stocks = await tx.stock.findMany({
        where: { id: { in: dto.items.map((i) => i.stockId) } },
        include: {
          variant: {
            include: {
              product: true,
              listings: { where: { marketplaceId: dto.marketplaceId } },
            },
          },
        },
      });
      if (stocks.length !== dto.items.length)
        throw new BadRequestException("Stock row not found");
      if (new Set(stocks.map((s) => s.variantId)).size !== stocks.length)
        throw new BadRequestException("Use one warehouse per variant");
      const items = dto.items.map((item) => {
        const stock = stocks.find((s) => s.id === item.stockId)!;
        if (stock.variant.product.status !== "ACTIVE")
          throw new BadRequestException("Only active products can be ordered");
        return {
          variantId: stock.variantId,
          quantity: item.quantity,
          unitPriceCents:
            stock.variant.listings[0]?.priceOverrideCents ??
            stock.variant.priceCents,
        };
      });
      const totalCents = items.reduce(
        (total, item) => total + item.unitPriceCents * item.quantity,
        0,
      );
      if (totalCents > 2000000000)
        throw new BadRequestException(
          "Order total exceeds the supported limit",
        );
      const order = await tx.order.create({
        data: {
          number: "RV-" + randomUUID().slice(0, 8).toUpperCase(),
          idempotencyKey: key,
          requestHash,
          customerId: dto.customerId,
          marketplaceId: dto.marketplaceId,
          totalCents,
          items: { create: items },
        },
      });
      // Stable lock order reduces deadlocks. Conditional writes prevent overselling.
      for (const item of [...dto.items].sort((a, b) =>
        a.stockId.localeCompare(b.stockId),
      )) {
        const changed =
          await tx.$executeRaw`UPDATE "Stock" SET reserved=reserved+${item.quantity}, "updatedAt"=NOW() WHERE id=${item.stockId}::uuid AND "onHand"-reserved>=${item.quantity}`;
        if (!changed)
          throw new ConflictException("Insufficient available inventory");
        await tx.reservation.create({
          data: {
            orderId: order.id,
            stockId: item.stockId,
            quantity: item.quantity,
            expiresAt: new Date(Date.now() + 30 * 60000),
          },
        });
        await tx.inventoryMovement.create({
          data: {
            stockId: item.stockId,
            type: "RESERVE",
            quantity: item.quantity,
            reason: "Reserved for " + order.number,
            reference: order.id,
            actorId: actor.id,
          },
        });
        await lowStock(tx, item.stockId);
      }
      await tx.orderHistory.create({
        data: {
          orderId: order.id,
          toStatus: "PENDING",
          note: "Order created; stock reserved for 30 minutes",
          actorId: actor.id,
        },
      });
      await audit(tx, actor, "Created order", "order", order.id, {
        number: order.number,
        totalCents,
      });
      return order;
    }).catch(async (error: unknown) => {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const winner = await this.db.order.findUnique({
          where: { idempotencyKey: key },
        });
        if (winner?.requestHash === requestHash) return winner;
      }
      throw error;
    });
    await this.cache.invalidate();
    return result;
  }
  async transition(id: string, dto: StatusDto, actor: Actor) {
    const result = await transaction(this.db, async (tx) => {
      const order = await tx.order.findUnique({
        where: { id },
        include: {
          reservations: {
            where: { state: "ACTIVE" },
            orderBy: { stockId: "asc" },
          },
        },
      });
      if (!order) throw new NotFoundException("Order not found");
      if (order.version !== dto.version)
        throw new ConflictException(
          "Order has changed. Refresh before updating.",
        );
      if (!canTransition(order.status, dto.status))
        throw new ConflictException(
          `Cannot move ${order.status} to ${dto.status}`,
        );
      if (
        dto.status === "CONFIRMED" &&
        order.reservations.some((r) => r.expiresAt < new Date())
      )
        throw new ConflictException(
          "Reservation expired; order will be cancelled",
        );
      const updated = await tx.order.updateMany({
        where: { id, version: dto.version, status: order.status },
        data: { status: dto.status, version: { increment: 1 } },
      });
      if (!updated.count)
        throw new ConflictException("Order changed concurrently");
      if (dto.status === "SHIPPED" || dto.status === "CANCELLED") {
        for (const r of order.reservations) {
          await tx.stock.update({
            where: { id: r.stockId },
            data: {
              reserved: { decrement: r.quantity },
              ...(dto.status === "SHIPPED"
                ? { onHand: { decrement: r.quantity } }
                : {}),
            },
          });
          await tx.reservation.update({
            where: { id: r.id },
            data: { state: dto.status === "SHIPPED" ? "CONSUMED" : "RELEASED" },
          });
          await tx.inventoryMovement.create({
            data: {
              stockId: r.stockId,
              type: dto.status === "SHIPPED" ? "SHIP" : "RELEASE",
              quantity: -r.quantity,
              reason: dto.note || dto.status,
              reference: id,
              actorId: actor.id,
            },
          });
          await lowStock(tx, r.stockId);
        }
      }
      if (dto.status === "CONFIRMED")
        await tx.reservation.updateMany({
          where: { orderId: id, state: "ACTIVE" },
          data: { expiresAt: new Date(Date.now() + 7 * 86400000) },
        });
      await tx.orderHistory.create({
        data: {
          orderId: id,
          fromStatus: order.status,
          toStatus: dto.status,
          note: dto.note || `Moved to ${dto.status.toLowerCase()}`,
          actorId: actor.id,
        },
      });
      await audit(tx, actor, "Changed order status", "order", id, {
        from: order.status,
        to: dto.status,
      });
      return tx.order.findUniqueOrThrow({ where: { id } });
    });
    await this.cache.invalidate();
    return result;
  }
}
