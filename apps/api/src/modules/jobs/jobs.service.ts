import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { Job } from "@prisma/client";
import { Actor, Cache, Database } from "../../infrastructure";
import { MarketplaceSyncService } from "../marketplaces/marketplaces.sync";
import { OrdersService } from "../orders";

@Injectable()
export class JobWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly log = new Logger(JobWorker.name);
  private ticks = 0;
  constructor(
    private db: Database,
    private cache: Cache,
    private orders: OrdersService,
    private marketplaceSync: MarketplaceSyncService,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => void this.tick(), 2000);
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      // Recover jobs abandoned by crashed workers. Each attempt has a finite lease.
      await this.db.job.updateMany({
        where: {
          status: "RUNNING",
          lockedAt: { lt: new Date(Date.now() - 120000) },
        },
        data: { status: "PENDING", lockedAt: null },
      });
      for (let i = 0; i < 10; i++) {
        const jobs = await this.db.$queryRaw<
          Job[]
        >`UPDATE "Job" SET status='RUNNING',"lockedAt"=NOW(),attempts=attempts+1 WHERE id=(SELECT id FROM "Job" WHERE status='PENDING' AND "availableAt"<=NOW() ORDER BY "createdAt" FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`;
        const job = jobs[0];
        if (!job) break;
        try {
          await this.perform(job);
          await this.db.job.update({
            where: { id: job.id },
            data: {
              status: "COMPLETED",
              completedAt: new Date(),
              lockedAt: null,
            },
          });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Job failed";
          const failed = job.attempts >= 5;
          await this.db.job.update({
            where: { id: job.id },
            data: {
              status: failed ? "FAILED" : "PENDING",
              lockedAt: null,
              lastError: message.slice(0, 500),
              availableAt: new Date(
                Date.now() + Math.min(60000, 1000 * 2 ** job.attempts),
              ),
            },
          });
          if (job.type === "MARKETPLACE_SYNC" && failed) {
            const payload = job.payload as { marketplaceId: string };
            const runId = (job.payload as { runId?: string }).runId;
            if (runId)
              await this.db.marketplaceSyncRun.updateMany({
                where: { id: runId },
                data: {
                  status: "FAILED",
                  error: message.slice(0, 400),
                  completedAt: new Date(),
                },
              });
            await this.db.marketplace.update({
              where: { id: payload.marketplaceId },
              data: { syncStatus: "FAILED", lastError: message.slice(0, 300) },
            });
          }
          this.log.warn(
            JSON.stringify({
              jobId: job.id,
              type: job.type,
              attempt: job.attempts,
              message,
            }),
          );
        }
      }
      if (++this.ticks % 15 === 0) await this.expireReservations();
    } catch (error) {
      this.log.error(error instanceof Error ? error.message : String(error));
    } finally {
      this.running = false;
    }
  }
  private async perform(job: Job) {
    const payload = job.payload as Record<string, string>;
    if (job.type === "MARKETPLACE_SYNC") {
      await this.marketplaceSync.execute(payload.marketplaceId, payload.runId);
      return;
    }
    if (job.type === "LOW_STOCK") {
      const users = await this.db.user.findMany({
        where: { active: true, role: { in: ["ADMIN", "OPERATIONS"] } },
        select: { id: true },
      });
      for (const user of users) {
        const exists = await this.db.notification.findFirst({
          where: {
            userId: user.id,
            title: payload.title,
            body: payload.body,
            createdAt: { gte: new Date(Date.now() - 3600000) },
          },
        });
        if (!exists)
          await this.db.notification.create({
            data: {
              userId: user.id,
              title: payload.title,
              body: payload.body,
              href: payload.href,
            },
          });
      }
    }
    await this.cache.invalidate();
  }
  private async expireReservations() {
    const orders = await this.db.order.findMany({
      where: {
        status: "PENDING",
        reservations: {
          some: { state: "ACTIVE", expiresAt: { lt: new Date() } },
        },
      },
      select: { id: true, version: true },
      take: 30,
    });
    const actor: Actor = {
      id: "00000000-0000-0000-0000-000000000000",
      name: "Reservation worker",
      role: "ADMIN",
      sessionId: "",
    };
    for (const order of orders) {
      try {
        await this.orders.transition(
          order.id,
          {
            status: "CANCELLED",
            version: order.version,
            note: "Pending reservation expired after 30 minutes",
          },
          actor,
        );
      } catch (error) {
        this.log.warn(`Reservation expiry deferred for ${order.id}`);
      }
    }
  }
}
