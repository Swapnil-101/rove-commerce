-- CreateEnum
CREATE TYPE "MarketplacePermission" AS ENUM ('CATALOG_READ', 'CATALOG_WRITE', 'PRICING_READ', 'PRICING_WRITE', 'INVENTORY_READ', 'INVENTORY_WRITE', 'ORDERS_READ', 'ORDERS_WRITE', 'CUSTOMERS_READ', 'WEBHOOKS_MANAGE');

-- AlterTable
ALTER TABLE "Marketplace" ADD COLUMN     "accountName" TEXT,
ADD COLUMN     "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "connectionStatus" TEXT NOT NULL DEFAULT 'CONNECTED',
ADD COLUMN     "externalSellerId" TEXT,
ADD COLUMN     "permissions" "MarketplacePermission"[] DEFAULT ARRAY['CATALOG_READ', 'CATALOG_WRITE', 'PRICING_READ', 'PRICING_WRITE', 'INVENTORY_READ', 'INVENTORY_WRITE', 'ORDERS_READ', 'ORDERS_WRITE', 'CUSTOMERS_READ', 'WEBHOOKS_MANAGE']::"MarketplacePermission"[],
ADD COLUMN     "region" TEXT NOT NULL DEFAULT 'US';

-- AlterTable
ALTER TABLE "Listing" ADD COLUMN     "publishedAt" TIMESTAMP(3),
ADD COLUMN     "publishedInventory" INTEGER,
ADD COLUMN     "publishedPriceCents" INTEGER,
ADD COLUMN     "publishedTitle" TEXT;

-- CreateTable
CREATE TABLE "MarketplaceSyncRun" (
    "id" UUID NOT NULL,
    "marketplaceId" UUID NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'ALL',
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "actorId" UUID NOT NULL,
    "actorName" TEXT NOT NULL,
    "published" INTEGER NOT NULL DEFAULT 0,
    "imported" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketplaceSyncRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MockMarketplaceOrder" (
    "id" UUID NOT NULL,
    "marketplaceId" UUID NOT NULL,
    "externalId" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerEmail" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "localOrderId" UUID,
    "error" TEXT,
    "importedAt" TIMESTAMP(3),
    "placedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MockMarketplaceOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MarketplaceSyncRun_marketplaceId_createdAt_idx" ON "MarketplaceSyncRun"("marketplaceId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "MockMarketplaceOrder_localOrderId_key" ON "MockMarketplaceOrder"("localOrderId");

-- CreateIndex
CREATE INDEX "MockMarketplaceOrder_marketplaceId_status_placedAt_idx" ON "MockMarketplaceOrder"("marketplaceId", "status", "placedAt");

-- CreateIndex
CREATE UNIQUE INDEX "MockMarketplaceOrder_marketplaceId_externalId_key" ON "MockMarketplaceOrder"("marketplaceId", "externalId");

-- AddForeignKey
ALTER TABLE "MarketplaceSyncRun" ADD CONSTRAINT "MarketplaceSyncRun_marketplaceId_fkey" FOREIGN KEY ("marketplaceId") REFERENCES "Marketplace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockMarketplaceOrder" ADD CONSTRAINT "MockMarketplaceOrder_marketplaceId_fkey" FOREIGN KEY ("marketplaceId") REFERENCES "Marketplace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockMarketplaceOrder" ADD CONSTRAINT "MockMarketplaceOrder_localOrderId_fkey" FOREIGN KEY ("localOrderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

