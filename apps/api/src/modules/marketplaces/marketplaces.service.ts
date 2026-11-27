import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ListQuery } from "../../common";
import {
  Actor,
  audit,
  Cache,
  Database,
  pageResult,
  transaction,
} from "../../infrastructure";
import { OverrideDto } from "./marketplaces.dto";

export interface MarketplaceAdapter {
  sync(
    listings: { sku: string; priceCents: number; available: number }[],
  ): Promise<{ externalId: string; sku: string }[]>;
}

export class MockMarketplaceAdapter implements MarketplaceAdapter {
  constructor(private code: string) {}
  async sync(
    listings: { sku: string; priceCents: number; available: number }[],
  ) {
    return listings.map((l) => ({
      sku: l.sku,
      externalId: `${this.code}-${l.sku}`,
    }));
  }
}

@Injectable()
export class MarketplaceService {
  constructor(
    private db: Database,
    private cache: Cache,
  ) {}
  list() {
    return this.db.marketplace.findMany({
      include: { _count: { select: { listings: true, orders: true } } },
      orderBy: { name: "asc" },
    });
  }
  async sync(id: string, actor: Actor) {
    const result = await transaction(this.db, async (tx) => {
      const channel = await tx.marketplace.findUnique({ where: { id } });
      if (!channel) throw new NotFoundException("Marketplace not found");
      if (!channel.enabled)
        throw new ConflictException("Marketplace is disabled");
      if (["QUEUED", "SYNCING"].includes(channel.syncStatus))
        throw new ConflictException("A sync is already in progress");
      await tx.marketplace.update({
        where: { id },
        data: { syncStatus: "QUEUED", lastError: null },
      });
      const job = await tx.job.create({
        data: { type: "MARKETPLACE_SYNC", payload: { marketplaceId: id } },
      });
      await audit(tx, actor, "Queued marketplace sync", "marketplace", id, {
        code: channel.code,
        mode: "MOCK",
      });
      return { jobId: job.id, status: "QUEUED" };
    });
    await this.cache.invalidate();
    return result;
  }
  async listings(id: string, q: ListQuery) {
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
  async override(id: string, dto: OverrideDto, actor: Actor) {
    const result = await this.db.$transaction(async (tx) => {
      const listing = await tx.listing.update({
        where: { id },
        data: { ...dto, syncStatus: "PENDING" },
      });
      await audit(tx, actor, "Updated marketplace overrides", "listing", id, {
        ...dto,
      });
      return listing;
    });
    await this.cache.invalidate();
    return result;
  }
}
