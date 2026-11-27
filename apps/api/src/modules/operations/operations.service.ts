import { Injectable } from "@nestjs/common";
import { Response } from "express";
import { Cache, Database } from "../../infrastructure";

@Injectable()
export class DashboardService {
  constructor(
    private db: Database,
    private cache: Cache,
  ) {}
  async summary(days: number) {
    return this.cache.remember(`dashboard:v1:${days}`, 15, async () => {
      const start = new Date();
      start.setUTCHours(0, 0, 0, 0);
      start.setUTCDate(start.getUTCDate() - days + 1);
      const previous = new Date(start.getTime() - days * 86400000);
      const [
        current,
        before,
        products,
        tickets,
        stock,
        channels,
        trend,
        recent,
      ] = await Promise.all([
        this.db.order.aggregate({
          where: {
            createdAt: { gte: start },
            status: { notIn: ["CANCELLED", "PENDING"] },
          },
          _sum: { totalCents: true },
          _count: true,
        }),
        this.db.order.aggregate({
          where: {
            createdAt: { gte: previous, lt: start },
            status: { notIn: ["CANCELLED", "PENDING"] },
          },
          _sum: { totalCents: true },
          _count: true,
        }),
        this.db.product.count({ where: { status: "ACTIVE" } }),
        this.db.ticket.count({ where: { status: { not: "RESOLVED" } } }),
        this.db.$queryRaw<
          { low: bigint; available: bigint }[]
        >`SELECT COUNT(*) FILTER(WHERE "onHand"-reserved<="lowStockThreshold") AS low, COALESCE(SUM("onHand"-reserved),0) AS available FROM "Stock"`,
        this.db.$queryRaw<
          { name: string; code: string; total: bigint; orders: bigint }[]
        >`SELECT m.name,m.code, COALESCE(SUM(o."totalCents"),0) AS total, COUNT(o.id) AS orders FROM "Marketplace" m LEFT JOIN "Order" o ON o."marketplaceId"=m.id AND o."createdAt">=${start} AND o.status NOT IN ('CANCELLED','PENDING') GROUP BY m.id ORDER BY total DESC`,
        this.db.$queryRaw<
          { day: string; revenue: bigint; orders: bigint }[]
        >`SELECT TO_CHAR("createdAt" AT TIME ZONE 'UTC','YYYY-MM-DD') AS day,SUM("totalCents") AS revenue,COUNT(*) AS orders FROM "Order" WHERE "createdAt">=${start} AND status NOT IN ('CANCELLED','PENDING') GROUP BY day ORDER BY day`,
        this.db.order.findMany({
          include: { customer: true, marketplace: true },
          orderBy: { createdAt: "desc" },
          take: 6,
        }),
      ]);
      const filled = Array.from({ length: days }, (_, i) => {
        const day = new Date(start.getTime() + i * 86400000)
          .toISOString()
          .slice(0, 10);
        const found = trend.find((t) => t.day === day);
        return {
          day,
          revenue: Number(found?.revenue || 0) / 100,
          orders: Number(found?.orders || 0),
        };
      });
      const revenue = current._sum.totalCents || 0,
        prior = before._sum.totalCents || 0;
      return {
        days,
        revenueCents: revenue,
        revenueChange: prior
          ? Math.round(((revenue - prior) / prior) * 100)
          : null,
        orders: current._count,
        orderChange: before._count
          ? Math.round(((current._count - before._count) / before._count) * 100)
          : null,
        activeProducts: products,
        openTickets: tickets,
        lowStock: Number(stock[0]?.low || 0),
        availableUnits: Number(stock[0]?.available || 0),
        channels: channels.map((c) => ({
          ...c,
          total: Number(c.total),
          orders: Number(c.orders),
        })),
        trend: filled,
        recentOrders: recent,
      };
    });
  }
}

@Injectable()
export class StreamRegistry {
  private readonly responses = new Set<Response>();
  add(res: Response) {
    this.responses.add(res);
    res.on("close", () => this.responses.delete(res));
  }
  onModuleDestroy() {
    for (const res of this.responses) res.end();
    this.responses.clear();
  }
}
