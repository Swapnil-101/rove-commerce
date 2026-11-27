import { MarketplacePermission, PrismaClient } from "@prisma/client";

export const mockProfiles = [
  {
    code: "AMAZON",
    name: "Amazon",
    accountName: "ROVE Official · Amazon US",
    externalSellerId: "MOCK-AMZ-A3ROVEUS",
    region: "US",
  },
  {
    code: "WALMART",
    name: "Walmart",
    accountName: "ROVE Electronics · Walmart",
    externalSellerId: "MOCK-WMT-724190",
    region: "US",
  },
  {
    code: "SHOPIFY",
    name: "Shopify",
    accountName: "ROVE Direct Store",
    externalSellerId: "rove-demo.myshopify.example",
    region: "US",
  },
  {
    code: "EBAY",
    name: "eBay",
    accountName: "ROVE Official Outlet",
    externalSellerId: "MOCK-EBAY-ROVE",
    region: "US",
  },
  {
    code: "BESTBUY",
    name: "Best Buy",
    accountName: "ROVE Marketplace Store",
    externalSellerId: "MOCK-BBY-38172",
    region: "US",
  },
];
export async function seedMockMarketplaces(db: PrismaClient) {
  const variants = await db.variant.findMany({
    where: { sku: { startsWith: "RV-" }, product: { status: "ACTIVE" } },
    include: { product: true, stocks: true },
    orderBy: { sku: "asc" },
    take: 100,
  });
  if (!variants.length) return;
  for (const [index, profile] of mockProfiles.entries()) {
    const { code, name, ...account } = profile;
    const channel = await db.marketplace.upsert({
      where: { code },
      create: {
        code,
        name,
        ...account,
        permissions: Object.values(MarketplacePermission),
        mode: "MOCK",
        connectionStatus: "CONNECTED",
        syncStatus: "SYNCED",
        lastSyncedAt: new Date(),
      },
      update: account,
    });
    for (const variant of variants) {
      const listing = await db.listing.upsert({
        where: {
          marketplaceId_variantId: {
            marketplaceId: channel.id,
            variantId: variant.id,
          },
        },
        create: {
          marketplaceId: channel.id,
          variantId: variant.id,
          externalId: `MOCK-${code}-${variant.sku}`,
          syncStatus: "SYNCED",
        },
        update: {},
      });
      if (!listing.publishedAt)
        await db.listing.update({
          where: { id: listing.id },
          data: {
            publishedPriceCents:
              listing.priceOverrideCents ?? variant.priceCents,
            publishedInventory: Math.min(
              variant.stocks.reduce((n, s) => n + s.onHand - s.reserved, 0),
              listing.inventoryOverride ?? Number.MAX_SAFE_INTEGER,
            ),
            publishedTitle: variant.product.name,
            publishedAt: new Date(),
            syncedAt: new Date(),
          },
        });
    }
    for (let i = 0; i < 2; i++) {
      const variant = variants[(index * 3 + i) % variants.length],
        quantity = i + 1;
      const listing = await db.listing.findUniqueOrThrow({
        where: {
          marketplaceId_variantId: {
            marketplaceId: channel.id,
            variantId: variant.id,
          },
        },
      });
      const price = listing.publishedPriceCents ?? variant.priceCents;
      await db.mockMarketplaceOrder.upsert({
        where: {
          marketplaceId_externalId: {
            marketplaceId: channel.id,
            externalId: `MOCK-${code}-100${i + 1}`,
          },
        },
        update: {},
        create: {
          marketplaceId: channel.id,
          externalId: `MOCK-${code}-100${i + 1}`,
          customerName: [
            ["Avery Cooper", "Jordan Taylor"],
            ["Casey Parker", "Morgan Reed"],
            ["Riley Hayes", "Jamie Carter"],
            ["Quinn Foster", "Reese Bailey"],
            ["Cameron Ellis", "Dakota Lane"],
          ][index][i],
          customerEmail: `${code.toLowerCase()}.customer${i + 1}@mock.rove.example`,
          items: [
            {
              sku: variant.sku,
              name: variant.product.name,
              quantity,
              unitPriceCents: price,
            },
          ],
          totalCents: price * quantity,
          placedAt: new Date(Date.now() - (index * 2 + i + 1) * 3600000),
        },
      });
    }
  }
}
