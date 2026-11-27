import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { seedMockMarketplaces } from "../prisma/mock-marketplaces";
if (process.env.ENABLE_DEMO_SEED !== "true")
  throw new Error("Explicitly enable demo seeding first");
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
seedMockMarketplaces(db)
  .then(() =>
    console.log(
      "Five connected mock accounts, published catalog snapshots and ten source orders are ready. Existing permissions and imported orders are preserved.",
    ),
  )
  .finally(() => db.$disconnect());
