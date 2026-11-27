import { Injectable } from "@nestjs/common";
import { MockMarketplaceOrder, Prisma } from "@prisma/client";
import { Actor, Cache, Database } from "../../infrastructure";
import { OrdersService } from "../orders";
import {
  requireConnection,
  requirePermissions,
  requiredForScope,
  SyncScope,
} from "./marketplaces.policy";

type SourceItem = {
  sku: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
};
function sourceItems(json: Prisma.JsonValue): SourceItem[] {
  if (!Array.isArray(json) || !json.length || json.length > 30)
    throw new Error("Source order must contain 1–30 items");
  return json.map((item) => {
    const row = item as Record<string, unknown> | null;
    if (
      !row ||
      typeof row.sku !== "string" ||
      row.sku.length > 80 ||
      !Number.isSafeInteger(row.quantity) ||
      Number(row.quantity) < 1 ||
      Number(row.quantity) > 10000
    )
      throw new Error("Source order contains an invalid SKU or quantity");
    return row as SourceItem;
  });
}
@Injectable()
export class MarketplaceSyncService {
  constructor(
    private db: Database,
    private orders: OrdersService,
    private cache: Cache,
  ) {}
  async execute(marketplaceId: string, runId?: string) {
    const channel = await this.db.marketplace.findUniqueOrThrow({
      where: { id: marketplaceId },
    });
    const run = runId
      ? await this.db.marketplaceSyncRun.findUniqueOrThrow({
          where: { id: runId },
        })
      : await this.db.marketplaceSyncRun.create({
          data: {
            marketplaceId,
            actorId: "00000000-0000-0000-0000-000000000000",
            actorName: "Marketplace worker",
          },
        });
    if (run.status === "COMPLETED" || run.status === "PARTIAL") {
      await this.db.marketplace.update({
        where: { id: marketplaceId },
        data: { syncStatus: run.status === "COMPLETED" ? "SYNCED" : "PARTIAL" },
      });
      return;
    }
    const scope = run.scope as SyncScope;
    requireConnection(channel);
    requirePermissions(channel, requiredForScope(scope));
    await this.db.$transaction([
      this.db.marketplace.update({
        where: { id: marketplaceId },
        data: { syncStatus: "SYNCING" },
      }),
      this.db.marketplaceSyncRun.update({
        where: { id: run.id },
        data: { status: "RUNNING", startedAt: new Date(), error: null },
      }),
    ]);
    const actor: Actor = {
      id: run.actorId,
      name: run.actorName,
      role: "OPERATIONS",
      sessionId: "",
    };
    let imported = 0,
      skipped = 0,
      failed = 0,
      published = 0;
    if (scope !== "CATALOG") {
      let cursor: string | undefined;
      while (true) {
        const batch = await this.db.mockMarketplaceOrder.findMany({
          where: { marketplaceId },
          orderBy: { id: "asc" },
          take: 50,
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        });
        if (!batch.length) break;
        for (const source of batch) {
          if (source.localOrderId) {
            skipped++;
            continue;
          }
          try {
            const existed = await this.importOrder(source, actor);
            if (existed) skipped++;
            else imported++;
          } catch (error) {
            failed++;
            const message =
              error instanceof Error ? error.message : "Import failed";
            await this.db.mockMarketplaceOrder.update({
              where: { id: source.id },
              data: { status: "FAILED", error: message.slice(0, 400) },
            });
          }
        }
        cursor = batch[batch.length - 1].id;
      }
    }
    // Imports run first so published availability reflects the new reservations.
    if (scope !== "ORDERS") {
      let cursor: string | undefined;
      while (true) {
        const variants = await this.db.variant.findMany({
          include: {
            product: true,
            stocks: true,
            listings: { where: { marketplaceId } },
          },
          orderBy: { id: "asc" },
          take: 100,
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        });
        if (!variants.length) break;
        await this.db.$transaction(
          variants.map((variant) => {
            const listing = variant.listings[0],
              active = variant.product.status === "ACTIVE";
            const snapshot = {
              externalId: `MOCK-${channel.code}-${variant.sku}`,
              publishedTitle: variant.product.name,
              publishedPriceCents:
                listing?.priceOverrideCents ?? variant.priceCents,
              publishedInventory: active
                ? Math.min(
                    variant.stocks.reduce(
                      (n, s) => n + s.onHand - s.reserved,
                      0,
                    ),
                    listing?.inventoryOverride ?? Number.MAX_SAFE_INTEGER,
                  )
                : 0,
              publishedAt: new Date(),
              syncedAt: new Date(),
              syncStatus: active ? "SYNCED" : "PAUSED",
            };
            return this.db.listing.upsert({
              where: {
                marketplaceId_variantId: {
                  marketplaceId,
                  variantId: variant.id,
                },
              },
              create: { marketplaceId, variantId: variant.id, ...snapshot },
              update: snapshot,
            });
          }),
        );
        published += variants.length;
        cursor = variants[variants.length - 1].id;
      }
    }
    const status = failed ? "PARTIAL" : "COMPLETED";
    const error = failed
      ? `${failed} source order(s) need attention. Fix inventory or SKU mapping, then sync again.`
      : null;
    await this.db.$transaction([
      this.db.marketplaceSyncRun.update({
        where: { id: run.id },
        data: {
          status,
          published,
          imported,
          skipped,
          failed,
          error,
          completedAt: new Date(),
        },
      }),
      this.db.marketplace.update({
        where: { id: marketplaceId },
        data: {
          syncStatus: failed ? "PARTIAL" : "SYNCED",
          lastSyncedAt: new Date(),
          lastError: error,
        },
      }),
      this.db.activity.create({
        data: {
          actorId: run.actorId,
          actorName: run.actorName,
          action: "Completed mock marketplace sync",
          entityType: "marketplace",
          entityId: marketplaceId,
          metadata: {
            code: channel.code,
            runId: run.id,
            published,
            imported,
            skipped,
            failed,
          },
        },
      }),
    ]);
    await this.cache.invalidate();
  }
  private async importOrder(
    source: MockMarketplaceOrder,
    actor: Actor,
  ): Promise<boolean> {
    const key = `mock:${source.marketplaceId}:${source.externalId}`;
    const known = await this.db.order.findUnique({
      where: { idempotencyKey: key },
    });
    if (known) {
      await this.link(source.id, known.id);
      return true;
    }
    const items = [];
    for (const item of sourceItems(source.items)) {
      const stocks = await this.db.$queryRaw<
        { id: string }[]
      >`SELECT s.id FROM "Stock" s JOIN "Variant" v ON v.id=s."variantId" JOIN "Product" p ON p.id=v."productId" WHERE v.sku=${item.sku} AND p.status='ACTIVE' AND s."onHand"-s.reserved>=${item.quantity} ORDER BY s."onHand"-s.reserved DESC,s.id LIMIT 1`;
      if (!stocks[0]) throw new Error(`No available stock for ${item.sku}`);
      items.push({ stockId: stocks[0].id, quantity: item.quantity });
    }
    const customer = await this.db.customer.upsert({
      where: { email: source.customerEmail },
      create: { email: source.customerEmail, name: source.customerName },
      update: {},
    });
    try {
      const order = await this.orders.create(
        { customerId: customer.id, marketplaceId: source.marketplaceId, items },
        key,
        actor,
      );
      await this.link(source.id, order.id);
      return false;
    } catch (error) {
      const winner = await this.db.order.findUnique({
        where: { idempotencyKey: key },
      });
      if (winner) {
        await this.link(source.id, winner.id);
        return true;
      }
      throw error;
    }
  }
  private async link(id: string, localOrderId: string) {
    await this.db.mockMarketplaceOrder.update({
      where: { id },
      data: {
        localOrderId,
        status: "IMPORTED",
        importedAt: new Date(),
        error: null,
      },
    });
  }
}
