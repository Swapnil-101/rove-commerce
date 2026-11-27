import { settings } from "../../config";
import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Prisma } from "@prisma/client";
import { Response } from "express";
import { AuthRequest, ListQuery, Public } from "../../common";
import { Cache, Database, pageResult } from "../../infrastructure";
import { DashboardService, StreamRegistry } from "./operations.service";

@ApiTags("Operations")
@Controller()
export class OperationsController {
  constructor(
    private db: Database,
    private cache: Cache,
    private dashboard: DashboardService,
    private streams: StreamRegistry,
  ) {}
  @Public() @Get("health") async health() {
    await this.db.$queryRaw`SELECT 1`;
    let redis = "unavailable";
    try {
      redis = await this.cache.redis.ping();
    } catch {}
    return { status: "ok", database: "ok", redis };
  }
  @Get("dashboard") summary(@Query() q: ListQuery) {
    return this.dashboard.summary(Number(q.days || 30));
  }
  @Get("activity") async activity(@Query() q: ListQuery) {
    const where: Prisma.ActivityWhereInput = q.q
      ? {
          OR: [
            { action: { contains: q.q, mode: "insensitive" } },
            { actorName: { contains: q.q, mode: "insensitive" } },
          ],
        }
      : {};
    const [items, total] = await this.db.$transaction([
      this.db.activity.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
      this.db.activity.count({ where }),
    ]);
    return pageResult(items, total, q.page, q.limit);
  }
  @Get("notifications") async notifications(
    @Req() req: AuthRequest,
    @Query() q: ListQuery,
  ) {
    const where = { userId: req.user.id };
    const [items, total, unread] = await this.db.$transaction([
      this.db.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
      this.db.notification.count({ where }),
      this.db.notification.count({ where: { ...where, readAt: null } }),
    ]);
    return { ...pageResult(items, total, q.page, q.limit), unread };
  }
  @Patch("notifications/:id/read") async read(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
  ) {
    const result = await this.db.notification.updateMany({
      where: { id, userId: req.user.id },
      data: { readAt: new Date() },
    });
    if (!result.count) throw new NotFoundException("Notification not found");
    return { ok: true };
  }
  @Get("search") async search(@Query() q: ListQuery) {
    if (!q.q || q.q.length < 2)
      return { products: [], orders: [], customers: [] };
    const term = "%" + q.q + "%";
    const [products, orders, customers] = await Promise.all([
      this.db
        .$queryRaw`SELECT DISTINCT p.id,p.name,p.status FROM "Product" p LEFT JOIN "Variant" v ON v."productId"=p.id WHERE p.name ILIKE ${term} OR v.sku ILIKE ${term} LIMIT 8`,
      this.db
        .$queryRaw`SELECT o.id,o.number,o.status FROM "Order" o JOIN "Customer" c ON c.id=o."customerId" WHERE o.number ILIKE ${term} OR c.name ILIKE ${term} OR c.email ILIKE ${term} ORDER BY o."createdAt" DESC LIMIT 8`,
      this.db
        .$queryRaw`SELECT id,name,email FROM "Customer" WHERE name ILIKE ${term} OR email ILIKE ${term} LIMIT 8`,
    ]);
    return { products, orders, customers };
  }
  @Get("events") async events(@Req() req: AuthRequest, @Res() res: Response) {
    this.streams.add(res);
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();
    const send = (data: string) => {
      if (!res.writableEnded) res.write(`data: ${data}\n\n`);
    };
    send(JSON.stringify({ type: "connected" }));
    const subscriber = this.cache.redis.duplicate({
      enableOfflineQueue: false,
      lazyConnect: true,
      maxRetriesPerRequest: 1,
    });
    subscriber.on("error", () => {});
    void subscriber
      .connect()
      .then(() => subscriber.subscribe(`${settings.namespace}:events`))
      .catch(() => {});
    subscriber.on("message", (_, message) => send(message));
    // Heartbeats also provide a polling fallback when Redis is unavailable.
    const timer = setInterval(() => {
      void this.db.session
        .findUnique({
          where: { id: req.user.sessionId },
          include: { user: { select: { active: true } } },
        })
        .then((s) => {
          if (!s || s.revokedAt || s.expiresAt < new Date() || !s.user.active)
            res.end();
          else send(JSON.stringify({ type: "refresh" }));
        })
        .catch(() => res.end());
    }, 20000);
    res.on("close", () => {
      clearInterval(timer);
      subscriber.disconnect();
    });
  }
}
