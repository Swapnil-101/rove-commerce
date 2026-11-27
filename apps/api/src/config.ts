import { config } from "dotenv";
import { resolve } from "node:path";
config({ path: resolve(process.cwd(), "../../.env"), quiet: true });
config({ quiet: true });
const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32)
  throw new Error("JWT_SECRET must contain at least 32 characters");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
export const settings = {
  namespace: process.env.CACHE_NAMESPACE || "rove",
  localWithoutRedis:
    process.env.LOCAL_WITHOUT_REDIS === "true" &&
    process.env.NODE_ENV !== "production",
  secret,
  production: process.env.NODE_ENV === "production",
  port: Number(process.env.PORT || 4000),
  origin: process.env.WEB_ORIGIN || "http://localhost:3000",
  redis: process.env.REDIS_URL || "redis://127.0.0.1:56379",
  uploads: resolve(process.env.UPLOAD_DIR || "../../uploads"),
  accessSeconds: 900,
  refreshDays: 7,
};
