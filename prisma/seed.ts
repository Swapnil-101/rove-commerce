import "dotenv/config";
import { seedMockMarketplaces } from "./mock-marketplaces";
import { PrismaClient, OrderStatus } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { hash } from "bcryptjs";
import { randomUUID } from "node:crypto";
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
async function seed() {
  if (process.env.ENABLE_DEMO_SEED !== "true")
    throw new Error("Set ENABLE_DEMO_SEED=true explicitly to seed the demo");
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 12)
    throw new Error("SEED_PASSWORD must be at least 12 characters");
  if (await db.product.count()) {
    console.log("Seed data already exists; no records changed.");
    return;
  }
  const passwordHash = await hash(password, 12);
  await db.$transaction(
    async (tx) => {
      const users = [];
      for (const [role, name] of [
        ["ADMIN", "Alex Morgan"],
        ["OPERATIONS", "Sam Rivera"],
        ["SUPPORT", "Jordan Lee"],
        ["VIEWER", "Taylor Brooks"],
      ] as const)
        users.push(
          await tx.user.upsert({
            where: { email: role.toLowerCase() + "@rove.demo" },
            update: {},
            create: {
              email: role.toLowerCase() + "@rove.demo",
              name,
              role,
              passwordHash,
            },
          }),
        );
      const actor = users[0];
      const categories = [];
      for (const name of [
        "Dash cameras",
        "Memory & storage",
        "Mounts & accessories",
        "Power & connectivity",
      ])
        categories.push(await tx.category.create({ data: { name } }));
      const channels = [];
      for (const [code, name] of [
        ["AMAZON", "Amazon"],
        ["WALMART", "Walmart"],
        ["SHOPIFY", "Shopify"],
        ["EBAY", "eBay"],
        ["BESTBUY", "Best Buy"],
      ])
        channels.push(
          await tx.marketplace.create({
            data: {
              code,
              name,
              mode: "MOCK",
              syncStatus: "SYNCED",
              lastSyncedAt: new Date(Date.now() - 180000),
            },
          }),
        );
      const warehouses = [];
      for (const [name, location] of [
        ["East coast", "Orlando, FL"],
        ["Central", "Chicago, IL"],
        ["West coast", "Reno, NV"],
      ])
        warehouses.push(
          await tx.warehouse.create({ data: { name, location } }),
        );
      const catalog = [
        [
          "ROVE R2-4K Dual",
          "Front and rear coverage with STARVIS 2 sensors.",
          0,
          14999,
        ],
        [
          "ROVE R2-4K Pro",
          "GPS-enabled 4K dash camera with parking mode.",
          0,
          12999,
        ],
        [
          "ROVE R3 Three Channel",
          "Front, rear and cabin visibility for every journey.",
          0,
          24999,
        ],
        [
          "ROVE R2-4K Dual Pro",
          "Advanced dual-channel recording and Wi-Fi connectivity.",
          0,
          29999,
        ],
        [
          "ROVE Ultimate microSD",
          "High-endurance storage designed for continuous recording.",
          1,
          3499,
        ],
        [
          "ROVE Pro microSD",
          "Reliable high-speed storage for your dash camera.",
          1,
          2499,
        ],
        [
          "ROVE Universal Mount",
          "Secure windshield mount with adjustable viewing angle.",
          2,
          1999,
        ],
        [
          "ROVE CPL Filter",
          "Reduce reflections and improve daylight recording.",
          2,
          2499,
        ],
        [
          "ROVE Hardwire Kit",
          "Continuous power for parking mode protection.",
          3,
          3999,
        ],
        [
          "ROVE USB-C Power Cable",
          "Durable extended-length cable for a tidy installation.",
          3,
          1499,
        ],
        [
          "ROVE Rear Camera Cable",
          "Extended rear camera cable for larger vehicles.",
          3,
          2199,
        ],
        [
          "ROVE Travel Bundle",
          "Camera, memory card and accessories in one kit.",
          0,
          19999,
        ],
      ] as const;
      const stocks = [];
      for (const [
        index,
        [name, description, category, price],
      ] of catalog.entries()) {
        const product = await tx.product.create({
          data: {
            name,
            description,
            status: index === 11 ? "DRAFT" : "ACTIVE",
            categoryId: categories[category].id,
            createdAt: new Date(Date.now() - (90 - index) * 86400000),
          },
        });
        for (let option = 0; option < 2; option++) {
          const variant = await tx.variant.create({
            data: {
              productId: product.id,
              sku: `RV-${String(index + 1).padStart(3, "0")}-${option ? "PRO" : "STD"}`,
              name: option ? "Premium bundle" : "Standard",
              priceCents: price + option * 2000,
              costCents: Math.round(price * 0.55),
              attributes: {
                edition: option ? "Premium" : "Standard",
                color: "Black",
              },
            },
          });
          for (const warehouse of warehouses)
            stocks.push(
              await tx.stock.create({
                data: {
                  variantId: variant.id,
                  warehouseId: warehouse.id,
                  onHand: 120 + index * 10,
                  lowStockThreshold: 15,
                },
                include: { variant: true },
              }),
            );
          for (const channel of channels)
            await tx.listing.create({
              data: {
                marketplaceId: channel.id,
                variantId: variant.id,
                externalId: `${channel.code}-${variant.sku}`,
                syncStatus: "SYNCED",
                syncedAt: new Date(),
                ...(channel.code === "AMAZON"
                  ? { priceOverrideCents: price + option * 2000 - 500 }
                  : {}),
              },
            });
        }
      }
      const customers = [];
      const first = [
        "Avery",
        "Jamie",
        "Morgan",
        "Riley",
        "Casey",
        "Dakota",
        "Harper",
        "Cameron",
        "Quinn",
        "Reese",
      ];
      const last = [
        "Johnson",
        "Smith",
        "Williams",
        "Brown",
        "Garcia",
        "Miller",
        "Davis",
        "Wilson",
      ];
      for (let i = 0; i < 40; i++)
        customers.push(
          await tx.customer.create({
            data: {
              name: `${first[i % 10]} ${last[Math.floor(i / 5) % 8]}`,
              email: `customer${i + 1}@example.net`,
              phone: `+1 202-555-${String(100 + i).padStart(4, "0")}`,
            },
          }),
        );
      const statuses: OrderStatus[] = [
        "DELIVERED",
        "DELIVERED",
        "SHIPPED",
        "CONFIRMED",
        "PACKED",
        "PENDING",
        "CANCELLED",
      ];
      for (let i = 0; i < 180; i++) {
        const status = statuses[i % 7],
          stock = stocks[(i * 7) % (stocks.length - 6)],
          quantity = (i % 3) + 1,
          channel = channels[i % 5];
        const createdAt = new Date(
          Date.now() - ((i * 11) % 70) * 86400000 - (i % 20) * 3600000,
        );
        const order = await tx.order.create({
          data: {
            number: `RV-${String(10400 + i).padStart(6, "0")}`,
            idempotencyKey: "seed-" + i,
            requestHash: "seed",
            customerId: customers[i % customers.length].id,
            marketplaceId: channel.id,
            status,
            totalCents: stock.variant.priceCents * quantity,
            createdAt,
            items: {
              create: {
                variantId: stock.variantId,
                quantity,
                unitPriceCents: stock.variant.priceCents,
              },
            },
          },
        });
        const active = ["PENDING", "CONFIRMED", "PACKED"].includes(status),
          shipped = ["SHIPPED", "DELIVERED"].includes(status);
        if (active || shipped) {
          await tx.stock.update({
            where: { id: stock.id },
            data: active
              ? { reserved: { increment: quantity } }
              : { onHand: { decrement: quantity } },
          });
          await tx.reservation.create({
            data: {
              stockId: stock.id,
              orderId: order.id,
              quantity,
              state: active ? "ACTIVE" : "CONSUMED",
              expiresAt: new Date(
                Date.now() + (status === "PENDING" ? 25 * 60000 : 7 * 86400000),
              ),
            },
          });
        }
        await tx.orderHistory.create({
          data: {
            orderId: order.id,
            toStatus: "PENDING",
            note: "Imported demo order",
            actorId: actor.id,
            createdAt,
          },
        });
        if (status !== "PENDING")
          await tx.orderHistory.create({
            data: {
              orderId: order.id,
              fromStatus: "PENDING",
              toStatus: status,
              note: "Seeded status snapshot (historical)",
              actorId: actor.id,
              createdAt: new Date(createdAt.getTime() + 600000),
            },
          });
      }
      for (const stock of stocks.slice(0, 5)) {
        const current = await tx.stock.findUniqueOrThrow({
          where: { id: stock.id },
        });
        await tx.stock.update({
          where: { id: stock.id },
          data: { onHand: current.reserved + 3 },
        });
      }
      for (const stock of stocks) {
        const balance = await tx.stock.findUniqueOrThrow({
          where: { id: stock.id },
        });
        await tx.inventoryMovement.create({
          data: {
            stockId: stock.id,
            type: "OPENING",
            quantity: balance.onHand,
            reason: "Seed opening balance after historical orders",
            actorId: actor.id,
          },
        });
      }
      const subjects = [
        "Camera not connecting to Wi-Fi",
        "Request for replacement mount",
        "Order delivery update",
        "Help setting up parking mode",
        "Memory card compatibility",
        "Rear camera installation question",
        "Warranty registration assistance",
        "Video download issue",
      ];
      for (let i = 0; i < 18; i++)
        await tx.ticket.create({
          data: {
            number: "CS-" + (2000 + i),
            subject: subjects[i % subjects.length],
            description:
              "Customer contacted support for assistance with their ROVE product. Please review the order details and provide troubleshooting instructions.",
            customerId: customers[i].id,
            priority: i % 4 === 0 ? "URGENT" : i % 3 === 0 ? "HIGH" : "NORMAL",
            status:
              i % 5 === 0 ? "RESOLVED" : i % 3 === 0 ? "IN_PROGRESS" : "OPEN",
            slaDueAt: new Date(Date.now() + (i - 3) * 3600000),
            resolvedAt: i % 5 === 0 ? new Date() : null,
            createdAt: new Date(Date.now() - i * 3600000),
          },
        });
      for (const user of users)
        await tx.notification.createMany({
          data: [
            {
              userId: user.id,
              title: "Welcome to ROVE Operations",
              body: "Your workspace is ready. All marketplace connections use simulated adapters.",
              href: "/marketplaces",
            },
            {
              userId: user.id,
              title: "5 inventory balances need attention",
              body: "Review low-stock items before the next marketplace sync.",
              href: "/inventory",
            },
          ],
        });
      for (let i = 0; i < 16; i++)
        await tx.activity.create({
          data: {
            actorId: users[i % 4].id,
            actorName: users[i % 4].name,
            action: [
              "Reviewed inventory balances",
              "Updated product pricing",
              "Processed order",
              "Resolved support ticket",
            ][i % 4],
            entityType: ["stock", "product", "order", "ticket"][i % 4],
            entityId: randomUUID(),
            createdAt: new Date(Date.now() - i * 17 * 60000),
            metadata: { source: "demo seed" },
          },
        });
    },
    // Cloud database round trips can make this atomic fixture import take minutes.
    { timeout: 300000 },
  );
  console.log(
    "Seeded 4 roles, 12 products, 24 variants, 5 marketplaces, 3 warehouses, 180 orders, 40 customers and 18 tickets.",
  );
}
seed()
  .then(() => seedMockMarketplaces(db))
  .finally(() => db.$disconnect());
