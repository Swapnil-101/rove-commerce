import {
  Global,
  Injectable,
  Logger,
  Module,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "@prisma/client";
import Redis from "ioredis";
import { settings } from "./config";

@Injectable()
export class Database
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    super({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
    });
  }
  async onModuleInit() {
    await this.$connect();
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
@Injectable()
export class Cache implements OnModuleDestroy {
  private readonly memory = new Map<
    string,
    { expires: number; value: unknown }
  >();
  readonly redis = new Redis(settings.redis, {
    maxRetriesPerRequest: 1,
    lazyConnect: true,
    enableOfflineQueue: false,
  });
  private readonly log = new Logger(Cache.name);
  constructor() {
    this.redis.on("error", () => {});
  }
  async remember<T>(
    key: string,
    seconds: number,
    load: () => Promise<T>,
  ): Promise<T> {
    key = `${settings.namespace}:${key}`;
    const cached = this.memory.get(key);
    if (settings.localWithoutRedis && cached && cached.expires > Date.now())
      return cached.value as T;
    try {
      const value = await this.redis.get(key);
      if (value) return JSON.parse(value) as T;
    } catch {}
    const value = await load();
    if (settings.localWithoutRedis) {
      if (this.memory.size > 100) this.memory.clear();
      this.memory.set(key, { value, expires: Date.now() + seconds * 1000 });
    }
    try {
      await this.redis.set(key, JSON.stringify(value), "EX", seconds);
    } catch {}
    return value;
  }
  async invalidate() {
    this.memory.clear();
    try {
      await this.redis.del(
        `${settings.namespace}:dashboard:v1:7`,
        `${settings.namespace}:dashboard:v1:30`,
        `${settings.namespace}:dashboard:v1:90`,
      );
      await this.redis.publish(
        `${settings.namespace}:events`,
        JSON.stringify({ type: "refresh", at: new Date().toISOString() }),
      );
    } catch {}
  }
  async onModuleDestroy() {
    this.redis.disconnect();
  }
}
@Global()
@Module({ providers: [Database, Cache], exports: [Database, Cache] })
export class InfrastructureModule {}

export type Tx = Prisma.TransactionClient;
export type Actor = {
  id: string;
  name: string;
  role: string;
  sessionId: string;
};
export async function audit(
  tx: Tx,
  actor: Actor,
  action: string,
  entityType: string,
  entityId: string,
  metadata: Prisma.InputJsonValue = {},
) {
  await tx.activity.create({
    data: {
      actorId: actor.id,
      actorName: actor.name,
      action,
      entityType,
      entityId,
      metadata,
    },
  });
  await tx.job.create({
    data: { type: "EVENT", payload: { action, entityType, entityId } },
  });
}
export function pageResult<T>(
  items: T[],
  total: number,
  page: number,
  limit: number,
) {
  return {
    items,
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
  };
}
export async function transaction<T>(
  db: Database,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(fn, {
        isolationLevel: "Serializable",
        maxWait: 5000,
        timeout: 15000,
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        (e.code === "P2034" ||
          (e.code === "P2010" && /40001|40P01/.test(JSON.stringify(e.meta)))) &&
        attempt < 3
      ) {
        await new Promise((r) => setTimeout(r, 20 * (attempt + 1)));
        continue;
      }
      throw e;
    }
  }
}
