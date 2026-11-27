import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { MarketplacePermission } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { ListQuery } from "../../common";
import {
  Actor,
  audit,
  Cache,
  Database,
  pageResult,
  transaction,
} from "../../infrastructure";
import { ConnectionDto, OverrideDto, SyncDto } from "./marketplaces.dto";
import {
  requireConnection,
  requirePermissions,
  requiredForScope,
} from "./marketplaces.policy";

@Injectable()
export class MarketplaceService {
  constructor(
    private db: Database,
    private cache: Cache,
  ) {}
  async channel(id: string) {
    const channel = await this.db.marketplace.findUnique({ where: { id } });
    if (!channel) throw new NotFoundException("Marketplace not found");
    return channel;
  }
  async list() {
    const [channels, counts] = await Promise.all([
      this.db.marketplace.findMany({
        include: {
          _count: {
            select: { listings: true, orders: true, mockOrders: true },
          },
          syncRuns: { orderBy: { createdAt: "desc" }, take: 1 },
        },
        orderBy: { name: "asc" },
      }),
      this.db.mockMarketplaceOrder.groupBy({
        by: ["marketplaceId", "status"],
        _count: { _all: true },
      }),
    ]);
    return channels.map((channel) => ({
      ...channel,
      pendingOrders: counts
        .filter(
          (c) => c.marketplaceId === channel.id && c.status !== "IMPORTED",
        )
        .reduce((n, c) => n + c._count._all, 0),
      permissionCount: channel.permissions.length,
      latestRun: channel.syncRuns[0] || null,
    }));
  }
  async connection(id: string, dto: ConnectionDto, actor: Actor) {
    const result = await transaction(this.db, async (tx) => {
      const channel = await tx.marketplace.findUnique({ where: { id } });
      if (!channel) throw new NotFoundException("Marketplace not found");
      if (["QUEUED", "SYNCING"].includes(channel.syncStatus))
        throw new ConflictException(
          "Wait for the current sync before changing this connection",
        );
      const changed = await tx.marketplace.update({
        where: { id },
        data: {
          connectionStatus: dto.connectionStatus,
          enabled: dto.connectionStatus === "CONNECTED",
          permissions: dto.permissions,
          ...(dto.connectionStatus === "CONNECTED" &&
          channel.connectionStatus !== "CONNECTED"
            ? { connectedAt: new Date() }
            : {}),
          lastError: null,
        },
      });
      await audit(
        tx,
        actor,
        "Updated mock store connection",
        "marketplace",
        id,
        {
          connectionStatus: dto.connectionStatus,
          permissions: dto.permissions,
        },
      );
      return changed;
    });
    await this.cache.invalidate();
    return result;
  }
  async sync(id: string, dto: SyncDto, actor: Actor) {
    const scope = dto.scope || "ALL";
    const result = await transaction(this.db, async (tx) => {
      const channel = await tx.marketplace.findUnique({ where: { id } });
      if (!channel) throw new NotFoundException("Marketplace not found");
      requireConnection(channel);
      requirePermissions(channel, requiredForScope(scope));
      if (["QUEUED", "SYNCING"].includes(channel.syncStatus))
        throw new ConflictException("A sync is already in progress");
      await tx.marketplace.update({
        where: { id },
        data: { syncStatus: "QUEUED", lastError: null },
      });
      const run = await tx.marketplaceSyncRun.create({
        data: {
          marketplaceId: id,
          scope,
          actorId: actor.id,
          actorName: actor.name,
        },
      });
      const job = await tx.job.create({
        data: {
          type: "MARKETPLACE_SYNC",
          payload: { marketplaceId: id, runId: run.id },
        },
      });
      await audit(tx, actor, "Queued marketplace sync", "marketplace", id, {
        code: channel.code,
        scope,
        runId: run.id,
        mode: "MOCK",
      });
      return { jobId: job.id, runId: run.id, status: "QUEUED" };
    });
    await this.cache.invalidate();
    return result;
  }
  async listings(id: string, q: ListQuery) {
    const channel = await this.channel(id);
    requirePermissions(channel, [
      "CATALOG_READ",
      "PRICING_READ",
      "INVENTORY_READ",
    ]);
    const where = {
      marketplaceId: id,
      ...(q.q
        ? {
            variant: {
              OR: [
                { sku: { contains: q.q, mode: "insensitive" as const } },
                {
                  product: {
                    name: { contains: q.q, mode: "insensitive" as const },
                  },
                },
              ],
            },
          }
        : {}),
    };
    const [items, total] = await this.db.$transaction([
      this.db.listing.findMany({
        where,
        include: { variant: { include: { product: true, stocks: true } } },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
        orderBy: { id: "asc" },
      }),
      this.db.listing.count({ where }),
    ]);
    return pageResult(items, total, q.page, q.limit);
  }
  async orders(id: string, q: ListQuery) {
    const channel = await this.channel(id);
    requirePermissions(channel, ["ORDERS_READ"]);
    const where = {
      marketplaceId: id,
      ...(q.status ? { status: q.status } : {}),
      ...(q.q
        ? {
            OR: [
              { externalId: { contains: q.q, mode: "insensitive" as const } },
              { customerName: { contains: q.q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.db.$transaction([
      this.db.mockMarketplaceOrder.findMany({
        where,
        include: {
          localOrder: {
            select: { id: true, number: true, status: true, totalCents: true },
          },
        },
        orderBy: { placedAt: "desc" },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
      this.db.mockMarketplaceOrder.count({ where }),
    ]);
    return pageResult(items, total, q.page, q.limit);
  }
  async runs(id: string, q: ListQuery) {
    await this.channel(id);
    const where = { marketplaceId: id };
    const [items, total] = await this.db.$transaction([
      this.db.marketplaceSyncRun.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
      this.db.marketplaceSyncRun.count({ where }),
    ]);
    return pageResult(items, total, q.page, q.limit);
  }
  async simulateOrder(id: string, actor: Actor) {
    const result = await transaction(this.db, async (tx) => {
      const channel = await tx.marketplace.findUnique({ where: { id } });
      if (!channel) throw new NotFoundException("Marketplace not found");
      requireConnection(channel);
      requirePermissions(channel, ["ORDERS_WRITE", "WEBHOOKS_MANAGE"]);
      const listing = await tx.listing.findFirst({
        where: {
          marketplaceId: id,
          publishedInventory: { gt: 0 },
          variant: { product: { status: "ACTIVE" } },
        },
        include: { variant: { include: { product: true } } },
        orderBy: { publishedInventory: "desc" },
      });
      if (!listing)
        throw new ConflictException(
          "Publish available inventory before simulating an order",
        );
      const suffix = randomUUID().slice(0, 8).toUpperCase(),
        price = listing.publishedPriceCents ?? listing.variant.priceCents;
      const order = await tx.mockMarketplaceOrder.create({
        data: {
          marketplaceId: id,
          externalId: `MOCK-${channel.code}-${suffix}`,
          customerName: "Demo customer " + suffix.slice(0, 4),
          customerEmail: `buyer.${suffix.toLowerCase()}@mock.rove.example`,
          items: [
            {
              sku: listing.variant.sku,
              name: listing.variant.product.name,
              quantity: 1,
              unitPriceCents: price,
            },
          ],
          totalCents: price,
        },
      });
      await tx.listing.update({
        where: { id: listing.id },
        data: { publishedInventory: { decrement: 1 } },
      });
      await audit(
        tx,
        actor,
        "Received simulated marketplace order",
        "marketplace",
        id,
        { externalId: order.externalId },
      );
      return order;
    });
    await this.cache.invalidate();
    return result;
  }
  async override(id: string, dto: OverrideDto, actor: Actor) {
    const result = await transaction(this.db, async (tx) => {
      const listing = await tx.listing.findUnique({
        where: { id },
        include: { marketplace: true },
      });
      if (!listing) throw new NotFoundException("Listing not found");
      requireConnection(listing.marketplace);
      if (["QUEUED", "SYNCING"].includes(listing.marketplace.syncStatus))
        throw new ConflictException(
          "Wait for the current sync before changing overrides",
        );
      const needed: MarketplacePermission[] = [];
      if (dto.priceOverrideCents !== undefined) needed.push("PRICING_WRITE");
      if (dto.inventoryOverride !== undefined) needed.push("INVENTORY_WRITE");
      requirePermissions(listing.marketplace, needed);
      const changed = await tx.listing.update({
        where: { id },
        data: { ...dto, syncStatus: "PENDING" },
      });
      await audit(tx, actor, "Updated marketplace overrides", "listing", id, {
        ...dto,
      });
      return changed;
    });
    await this.cache.invalidate();
    return result;
  }
}
