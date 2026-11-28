import { beforeAll, describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
const base = process.env.TEST_API_URL;
const suite = base ? describe : describe.skip;
type Reply = { status: number; body: any; cookies: string[] };
async function request(
  path: string,
  method = "GET",
  body?: unknown,
  cookie = "",
  extra: Record<string, string> = {},
): Promise<Reply> {
  const res = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost:3000",
      ...(cookie ? { Cookie: cookie } : {}),
      ...extra,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return {
    status: res.status,
    body: await res.json(),
    cookies: res.headers.getSetCookie(),
  };
}
const jar = (cookies: string[]) =>
  cookies.map((c) => c.split(";")[0]).join("; ");
suite("API integration against real PostgreSQL", () => {
  let admin = "",
    viewer = "",
    support = "",
    categoryId = "",
    warehouseId = "",
    otherWarehouse = "",
    customerId = "",
    marketplaceId = "",
    stockId = "",
    secondStockId = "",
    productId = "",
    variantId = "",
    orderId = "";
  beforeAll(async () => {
    for (const role of ["admin", "viewer", "support"]) {
      const login = await request("/auth/login", "POST", {
        email: role + "@rove.demo",
        password: process.env.SEED_PASSWORD || "RoveDemo2026!",
      });
      expect(login.status).toBe(201);
      if (role === "admin") admin = jar(login.cookies);
      if (role === "viewer") viewer = jar(login.cookies);
      if (role === "support") support = jar(login.cookies);
    }
    categoryId = (
      await request("/products/categories", "GET", undefined, admin)
    ).body[0].id;
    const warehouses = (
      await request("/inventory/warehouses", "GET", undefined, admin)
    ).body;
    warehouseId = warehouses[0].id;
    otherWarehouse = warehouses[1].id;
    customerId = (await request("/customers?limit=1", "GET", undefined, admin))
      .body.items[0].id;
    marketplaceId = (await request("/marketplaces", "GET", undefined, admin))
      .body[0].id;
    const product = await request(
      "/products",
      "POST",
      {
        name: "Concurrency camera",
        categoryId,
        variants: [
          {
            sku: "TEST-" + randomUUID().slice(0, 8),
            name: "Standard",
            priceCents: 10000,
          },
          {
            sku: "TEST-" + randomUUID().slice(0, 8),
            name: "Premium",
            priceCents: 12000,
          },
        ],
      },
      admin,
    );
    expect(product.status).toBe(201);
    productId = product.body.id;
    const detail = (
      await request("/products/" + productId, "GET", undefined, admin)
    ).body;
    variantId = detail.variants[0].id;
    stockId = (
      await request(
        "/inventory",
        "POST",
        { warehouseId, variantId, onHand: 5, lowStockThreshold: 2 },
        admin,
      )
    ).body.id;
    secondStockId = (
      await request(
        "/inventory",
        "POST",
        {
          warehouseId,
          variantId: detail.variants[1].id,
          onHand: 0,
          lowStockThreshold: 2,
        },
        admin,
      )
    ).body.id;
  });
  it("rejects anonymous access", async () => {
    expect((await request("/orders")).status).toBe(401);
  });
  it("notifies operations when an opening balance is already low", async () => {
    const stock = (
      await request("/inventory?limit=100", "GET", undefined, admin)
    ).body.items.find((s: any) => s.id === secondStockId);
    const title = "Low stock: " + stock.variant.sku;
    let notice;
    for (let attempt = 0; attempt < 40; attempt++) {
      const notices = await request(
        "/notifications?limit=100",
        "GET",
        undefined,
        admin,
      );
      notice = notices.body.items.find((n: any) => n.title === title);
      if (notice) break;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    expect(notice).toMatchObject({
      title,
      body: "0 available at " + stock.warehouse.name,
      href: "/inventory",
    });
    const supportNotices = await request(
      "/notifications?limit=100",
      "GET",
      undefined,
      support,
    );
    expect(supportNotices.body.items.some((n: any) => n.title === title)).toBe(
      false,
    );
  });
  it("sets HttpOnly cookies without exposing tokens in response JSON", async () => {
    const result = await request("/auth/login", "POST", {
      email: "operations@rove.demo",
      password: process.env.SEED_PASSWORD || "RoveDemo2026!",
    });
    expect(result.cookies.every((c) => c.includes("HttpOnly"))).toBe(true);
    expect(result.body).not.toHaveProperty("accessToken");
    expect(result.body).not.toHaveProperty("passwordHash");
  });
  it("rejects invalid passwords with a generic message", async () => {
    const r = await request("/auth/login", "POST", {
      email: "admin@rove.demo",
      password: "incorrect-password",
    });
    expect(r.status).toBe(401);
    expect(r.body.message).toBe("Email or password is incorrect");
  });
  it("denies viewer writes and support inventory writes", async () => {
    expect(
      (
        await request(
          "/inventory/" + stockId + "/adjust",
          "POST",
          { quantity: 1, reason: "Unauthorized change" },
          viewer,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await request(
          "/inventory/" + stockId + "/adjust",
          "POST",
          { quantity: 1, reason: "Unauthorized change" },
          support,
        )
      ).status,
    ).toBe(403);
  });
  it("rejects overposting and invalid pagination", async () => {
    expect(
      (
        await request(
          "/products",
          "POST",
          { name: "Invalid", categoryId, admin: true, variants: [] },
          admin,
        )
      ).status,
    ).toBe(400);
    expect(
      (await request("/products?limit=9999", "GET", undefined, admin)).status,
    ).toBe(400);
    expect(
      (await request("/orders?status=INVALID", "GET", undefined, admin)).status,
    ).toBe(400);
  });
  it("returns validation errors for null non-nullable fields", async () => {
    expect(
      (await request("/products/" + productId, "PATCH", { name: null }, admin))
        .status,
    ).toBe(400);
    expect(
      (await request("/products/" + productId, "GET", undefined, admin)).body
        .name,
    ).toBe("Concurrency camera");
  });
  it("rejects cross-site cookie mutations", async () => {
    expect(
      (
        await request(
          "/inventory/" + stockId + "/adjust",
          "POST",
          { quantity: 1, reason: "Cross site change" },
          admin,
          { Origin: "https://evil.example" },
        )
      ).status,
    ).toBe(403);
  });
  it("rolls back all reservations when one item is unavailable", async () => {
    const r = await request(
      "/orders",
      "POST",
      {
        customerId,
        marketplaceId,
        items: [
          { stockId, quantity: 1 },
          { stockId: secondStockId, quantity: 1 },
        ],
      },
      admin,
      { "Idempotency-Key": randomUUID() },
    );
    expect(r.status).toBe(409);
    const balance = (
      await request("/inventory?limit=100", "GET", undefined, admin)
    ).body.items.find((s: any) => s.id === stockId);
    expect(balance.reserved).toBe(0);
  });
  it("prevents overselling during concurrent orders", async () => {
    const body = {
      customerId,
      marketplaceId,
      items: [{ stockId, quantity: 4 }],
    };
    const replies = await Promise.all([
      request("/orders", "POST", body, admin, {
        "Idempotency-Key": randomUUID(),
      }),
      request("/orders", "POST", body, admin, {
        "Idempotency-Key": randomUUID(),
      }),
    ]);
    expect(replies.map((r) => r.status).sort()).toEqual([201, 409]);
    orderId = replies.find((r) => r.status === 201)!.body.id;
    const balance = (
      await request("/inventory?limit=100", "GET", undefined, admin)
    ).body.items.find((s: any) => s.id === stockId);
    expect(balance.onHand).toBe(5);
    expect(balance.reserved).toBe(4);
  });
  it("protects reserved units from adjustments and transfers", async () => {
    expect(
      (
        await request(
          "/inventory/" + stockId + "/adjust",
          "POST",
          { quantity: -2, reason: "Remove reserved stock" },
          admin,
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await request(
          "/inventory/transfer",
          "POST",
          {
            fromStockId: stockId,
            toWarehouseId: otherWarehouse,
            quantity: 2,
            reason: "Move reserved stock",
          },
          admin,
        )
      ).status,
    ).toBe(409);
  });
  it("enforces order transitions and optimistic versions", async () => {
    expect(
      (
        await request(
          "/orders/" + orderId + "/status",
          "PATCH",
          { status: "SHIPPED", version: 0 },
          admin,
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await request(
          "/orders/" + orderId + "/status",
          "PATCH",
          { status: "CONFIRMED", version: 0 },
          admin,
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await request(
          "/orders/" + orderId + "/status",
          "PATCH",
          { status: "PACKED", version: 0 },
          admin,
        )
      ).status,
    ).toBe(409);
  });
  it("releases reserved units on cancellation and appends status history", async () => {
    expect(
      (
        await request(
          "/orders/" + orderId + "/status",
          "PATCH",
          {
            status: "CANCELLED",
            version: 1,
            note: "Customer requested cancellation",
          },
          admin,
        )
      ).status,
    ).toBe(200);
    const order = (await request("/orders/" + orderId, "GET", undefined, admin))
      .body;
    expect(order.history).toHaveLength(3);
    expect(order.reservations[0].state).toBe("RELEASED");
    const balance = (
      await request("/inventory?limit=100", "GET", undefined, admin)
    ).body.items.find((s: any) => s.id === stockId);
    expect(balance.reserved).toBe(0);
    expect(balance.onHand).toBe(5);
  });
  it("makes order creation idempotent and detects key misuse", async () => {
    const key = randomUUID(),
      body = { customerId, marketplaceId, items: [{ stockId, quantity: 1 }] };
    const first = await request("/orders", "POST", body, admin, {
      "Idempotency-Key": key,
    });
    const second = await request("/orders", "POST", body, admin, {
      "Idempotency-Key": key,
    });
    expect(first.body.id).toBe(second.body.id);
    expect(
      (
        await request(
          "/orders",
          "POST",
          { ...body, items: [{ stockId, quantity: 2 }] },
          admin,
          { "Idempotency-Key": key },
        )
      ).status,
    ).toBe(409);
  });
  it("deduplicates simultaneous requests with the same idempotency key", async () => {
    const before = (
      await request("/inventory?limit=100", "GET", undefined, admin)
    ).body.items.find((s: any) => s.id === stockId);
    const key = randomUUID(),
      body = { customerId, marketplaceId, items: [{ stockId, quantity: 1 }] };
    const replies = await Promise.all([
      request("/orders", "POST", body, admin, { "Idempotency-Key": key }),
      request("/orders", "POST", body, admin, { "Idempotency-Key": key }),
    ]);
    expect(replies.map((r) => r.status)).toEqual([201, 201]);
    expect(replies[0].body.id).toBe(replies[1].body.id);
    const after = (
      await request("/inventory?limit=100", "GET", undefined, admin)
    ).body.items.find((s: any) => s.id === stockId);
    expect(after.reserved).toBe(before.reserved + 1);
  });
  it("conserves on-hand inventory during warehouse transfer", async () => {
    const before = (
      await request("/inventory?limit=100", "GET", undefined, admin)
    ).body.items
      .filter((s: any) => s.variantId === variantId)
      .reduce((n: number, s: any) => n + s.onHand, 0);
    expect(
      (
        await request(
          "/inventory/transfer",
          "POST",
          {
            fromStockId: stockId,
            toWarehouseId: otherWarehouse,
            quantity: 1,
            reason: "Rebalance warehouses",
          },
          admin,
        )
      ).status,
    ).toBe(201);
    const after = (
      await request("/inventory?limit=100", "GET", undefined, admin)
    ).body.items
      .filter((s: any) => s.variantId === variantId)
      .reduce((n: number, s: any) => n + s.onHand, 0);
    expect(after).toBe(before);
  });
  it("supports tickets, SLA deadlines and attachment validation", async () => {
    const r = await request(
      "/support",
      "POST",
      {
        subject: "Camera connection issue",
        description: "Customer needs help connecting their camera.",
        customerId,
        priority: "URGENT",
      },
      support,
    );
    expect(r.status).toBe(201);
    expect(
      new Date(r.body.slaDueAt).getTime() - Date.now(),
    ).toBeLessThanOrEqual(2 * 3600000);
    const form = new FormData();
    form.append(
      "file",
      new Blob(["<script>alert(1)</script>"], { type: "image/png" }),
      "image.png",
    );
    const bad = await fetch(base + "/support/" + r.body.id + "/attachments", {
      method: "POST",
      headers: { Cookie: support, Origin: "http://localhost:3000" },
      body: form,
    });
    expect(bad.status).toBe(400);
  });
  it("uploads and downloads a protected attachment", async () => {
    const ticket = (
      await request(
        "/support",
        "POST",
        {
          subject: "Attachment roundtrip",
          description: "Customer supplied a screenshot for support.",
          customerId,
          priority: "NORMAL",
        },
        support,
      )
    ).body;
    const content = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=",
      "base64",
    );
    const form = new FormData();
    form.append(
      "file",
      new Blob([content], { type: "image/png" }),
      "screenshot.png",
    );
    const upload = await fetch(
      base + "/support/" + ticket.id + "/attachments",
      {
        method: "POST",
        headers: { Cookie: support, Origin: "http://localhost:3000" },
        body: form,
      },
    );
    expect(upload.status).toBe(201);
    const file = await upload.json();
    const download = await fetch(base + "/support/attachments/" + file.id, {
      headers: { Cookie: support },
    });
    expect(download.status).toBe(200);
    expect(download.headers.get("content-disposition")).toContain("attachment");
    expect(Buffer.from(await download.arrayBuffer()).equals(content)).toBe(
      true,
    );
    expect((await fetch(base + "/support/attachments/" + file.id)).status).toBe(
      401,
    );
  });
  it("does not allow one user to read-mark another user’s notification", async () => {
    const notices = (await request("/notifications", "GET", undefined, admin))
      .body;
    expect(
      (
        await request(
          "/notifications/" + notices.items[0].id + "/read",
          "PATCH",
          {},
          viewer,
        )
      ).status,
    ).toBe(404);
  });
  it("returns indexed cross-entity search results without SQL injection", async () => {
    const search = await request(
      "/search?q=Concurrency",
      "GET",
      undefined,
      admin,
    );
    expect(search.body.products.some((p: any) => p.id === productId)).toBe(
      true,
    );
    const injected = await request(
      "/search?q=" + encodeURIComponent("' OR 1=1 --"),
      "GET",
      undefined,
      admin,
    );
    expect(injected.status).toBe(200);
    expect(injected.body.products).toHaveLength(0);
  });
  it("returns real dashboard revenue and bounded list pages", async () => {
    const dashboard = await request(
      "/dashboard?days=30",
      "GET",
      undefined,
      admin,
    );
    expect(dashboard.body.revenueCents).toBeGreaterThan(0);
    expect(dashboard.body.trend.some((d: any) => d.revenue > 0)).toBe(true);
    const list = await request(
      "/orders?limit=3&page=2",
      "GET",
      undefined,
      admin,
    );
    expect(list.body.items).toHaveLength(3);
    expect(list.body.page).toBe(2);
  });
  it("runs durable marketplace sync jobs", async () => {
    const sync = await request(
      "/marketplaces/" + marketplaceId + "/sync",
      "POST",
      {},
      admin,
    );
    expect(sync.status).toBe(201);
    let status = "QUEUED";
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 250));
      status = (
        await request("/marketplaces", "GET", undefined, admin)
      ).body.find((m: any) => m.id === marketplaceId).syncStatus;
      if (status === "SYNCED") break;
    }
    expect(status).toBe("SYNCED");
  });
  async function waitStoreRun(id: string) {
    for (let i = 0; i < 70; i++) {
      const runs = await request(
        `/marketplaces/${marketplaceId}/sync-runs?limit=100`,
        "GET",
        undefined,
        admin,
      );
      const run = runs.body.items.find((r: any) => r.id === id);
      if (run && ["COMPLETED", "PARTIAL", "FAILED"].includes(run.status))
        return run;
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error("Marketplace sync did not finish");
  }
  async function syncStore(scope = "ALL") {
    const queued = await request(
      `/marketplaces/${marketplaceId}/sync`,
      "POST",
      { scope },
      admin,
    );
    expect(queued.status).toBe(201);
    return waitStoreRun(queued.body.runId);
  }
  const allStorePermissions = [
    "CATALOG_READ",
    "CATALOG_WRITE",
    "PRICING_READ",
    "PRICING_WRITE",
    "INVENTORY_READ",
    "INVENTORY_WRITE",
    "ORDERS_READ",
    "ORDERS_WRITE",
    "CUSTOMERS_READ",
    "WEBHOOKS_MANAGE",
  ];
  it("seeds five connected store accounts with all ten permissions and source data", async () => {
    const stores = (await request("/marketplaces", "GET", undefined, admin))
      .body;
    expect(stores).toHaveLength(5);
    for (const store of stores) {
      expect(store.connectionStatus).toBe("CONNECTED");
      expect([...store.permissions].sort()).toEqual(
        [...allStorePermissions].sort(),
      );
      expect(store.accountName).toContain("ROVE");
      expect(store._count.mockOrders).toBeGreaterThanOrEqual(2);
    }
  });
  it("publishes actual channel prices and inventory caps to store snapshots", async () => {
    const listings = (
      await request(
        `/marketplaces/${marketplaceId}/listings?limit=100`,
        "GET",
        undefined,
        admin,
      )
    ).body;
    const listing = listings.items.find((l: any) => l.variant.id === variantId);
    expect(listing).toBeTruthy();
    expect(
      (
        await request(
          "/marketplaces/listings/" + listing.id,
          "PATCH",
          { priceOverrideCents: 12345, inventoryOverride: 2 },
          admin,
        )
      ).status,
    ).toBe(200);
    const run = await syncStore("CATALOG");
    expect(run.status).toBe("COMPLETED");
    expect(run.published).toBeGreaterThan(0);
    expect(run.imported).toBe(0);
    const updated = (
      await request(
        `/marketplaces/${marketplaceId}/listings?limit=100`,
        "GET",
        undefined,
        admin,
      )
    ).body.items.find((l: any) => l.id === listing.id);
    expect(updated.publishedPriceCents).toBe(12345);
    expect(updated.publishedInventory).toBe(2);
    expect(updated.externalId).toMatch(/^MOCK-/);
    expect(updated.publishedAt).toBeTruthy();
  });
  it("imports simulated orders into the normal workflow and reserves stock only once", async () => {
    const simulated = await request(
      `/marketplaces/${marketplaceId}/mock-orders`,
      "POST",
      {},
      admin,
    );
    expect(simulated.status).toBe(201);
    const sku = simulated.body.items[0].sku;
    const balance = async () =>
      (
        (
          await request(
            "/inventory?limit=100&q=" + encodeURIComponent(sku),
            "GET",
            undefined,
            admin,
          )
        ).body.items as any[]
      ).reduce((n, s) => n + s.reserved, 0);
    const before = await balance();
    const run = await syncStore("ORDERS");
    expect(run.status).toBe("COMPLETED");
    expect(run.imported).toBe(1);
    const source = async () =>
      (
        await request(
          `/marketplaces/${marketplaceId}/mock-orders?q=${simulated.body.externalId}`,
          "GET",
          undefined,
          admin,
        )
      ).body.items[0];
    const imported = await source();
    expect(imported.status).toBe("IMPORTED");
    expect(imported.localOrder.number).toMatch(/^RV-/);
    expect(await balance()).toBe(before + 1);
    const again = await syncStore("ORDERS");
    expect(again.imported).toBe(0);
    expect((await source()).localOrder.id).toBe(imported.localOrder.id);
    expect(await balance()).toBe(before + 1);
    const order = (
      await request(
        "/orders/" + imported.localOrder.id,
        "GET",
        undefined,
        admin,
      )
    ).body;
    expect(order.reservations[0].state).toBe("ACTIVE");
  });
  it("enforces connector scopes independently of platform roles", async () => {
    expect(
      (
        await request(
          `/marketplaces/${marketplaceId}/connection`,
          "PATCH",
          { connectionStatus: "CONNECTED", permissions: allStorePermissions },
          viewer,
        )
      ).status,
    ).toBe(403);
    const restricted = allStorePermissions.filter((p) => p !== "PRICING_WRITE");
    expect(
      (
        await request(
          `/marketplaces/${marketplaceId}/connection`,
          "PATCH",
          { connectionStatus: "CONNECTED", permissions: restricted },
          admin,
        )
      ).status,
    ).toBe(200);
    try {
      expect(
        (
          await request(
            `/marketplaces/${marketplaceId}/sync`,
            "POST",
            { scope: "CATALOG" },
            admin,
          )
        ).status,
      ).toBe(403);
      expect((await syncStore("ORDERS")).status).toBe("COMPLETED");
    } finally {
      await request(
        `/marketplaces/${marketplaceId}/connection`,
        "PATCH",
        { connectionStatus: "CONNECTED", permissions: allStorePermissions },
        admin,
      );
    }
    expect(
      (
        await request(
          `/marketplaces/${marketplaceId}/connection`,
          "PATCH",
          { connectionStatus: "CONNECTED", permissions: ["SUPERADMIN"] },
          admin,
        )
      ).status,
    ).toBe(400);
  });
  it("blocks operations while disconnected and reconnects with full access", async () => {
    expect(
      (
        await request(
          `/marketplaces/${marketplaceId}/connection`,
          "PATCH",
          {
            connectionStatus: "DISCONNECTED",
            permissions: allStorePermissions,
          },
          admin,
        )
      ).status,
    ).toBe(200);
    try {
      expect(
        (
          await request(
            `/marketplaces/${marketplaceId}/sync`,
            "POST",
            {},
            admin,
          )
        ).status,
      ).toBe(409);
      expect(
        (
          await request(
            `/marketplaces/${marketplaceId}/mock-orders`,
            "POST",
            {},
            admin,
          )
        ).status,
      ).toBe(409);
    } finally {
      await request(
        `/marketplaces/${marketplaceId}/connection`,
        "PATCH",
        { connectionStatus: "CONNECTED", permissions: allStorePermissions },
        admin,
      );
    }
    expect((await syncStore("CATALOG")).status).toBe("COMPLETED");
  });
  it("records individual import failures and recovers without duplicating successful orders", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { PrismaPg } = await import("@prisma/adapter-pg");
    const db = new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
    });
    try {
      const sku = (
        await db.variant.findUniqueOrThrow({ where: { id: variantId } })
      ).sku;
      const source = await db.mockMarketplaceOrder.create({
        data: {
          marketplaceId,
          externalId: "TEST-RECOVER-" + randomUUID().slice(0, 8),
          customerName: "Recovery customer",
          customerEmail: "recovery@mock.rove.example",
          items: [{ sku: "UNKNOWN-MOCK-SKU", quantity: 1 }],
          totalCents: 10000,
        },
      });
      const bad = await syncStore("ORDERS");
      expect(bad.status).toBe("PARTIAL");
      expect(bad.failed).toBe(1);
      expect(
        (
          await db.mockMarketplaceOrder.findUniqueOrThrow({
            where: { id: source.id },
          })
        ).error,
      ).toContain("UNKNOWN-MOCK-SKU");
      await db.mockMarketplaceOrder.update({
        where: { id: source.id },
        data: { items: [{ sku, quantity: 1 }] },
      });
      const fixed = await syncStore("ORDERS");
      expect(fixed.status).toBe("COMPLETED");
      expect(fixed.imported).toBe(1);
      expect(fixed.failed).toBe(0);
      const linked = await db.mockMarketplaceOrder.findUniqueOrThrow({
        where: { id: source.id },
        include: { localOrder: true },
      });
      expect(linked.status).toBe("IMPORTED");
      expect(linked.localOrder?.totalCents).toBe(12345);
    } finally {
      await db.$disconnect();
    }
  });
  it("rotates refresh tokens and revokes the session on replay", async () => {
    const login = await request("/auth/login", "POST", {
      email: "viewer@rove.demo",
      password: process.env.SEED_PASSWORD || "RoveDemo2026!",
    });
    const original = jar(login.cookies);
    const rotated = await request("/auth/refresh", "POST", {}, original);
    expect(rotated.status).toBe(201);
    expect(jar(rotated.cookies)).not.toBe(original);
    expect((await request("/auth/refresh", "POST", {}, original)).status).toBe(
      401,
    );
    expect(
      (await request("/auth/me", "GET", undefined, jar(rotated.cookies)))
        .status,
    ).toBe(401);
  });
  it("revokes sessions immediately without waiting for JWT expiry", async () => {
    const login = await request("/auth/login", "POST", {
      email: "viewer@rove.demo",
      password: process.env.SEED_PASSWORD || "RoveDemo2026!",
    });
    const cookie = jar(login.cookies);
    const sessions = (await request("/auth/sessions", "GET", undefined, cookie))
      .body;
    expect(
      (await request("/auth/sessions/" + sessions[0].id, "DELETE", {}, cookie))
        .status,
    ).toBe(200);
    expect((await request("/auth/me", "GET", undefined, cookie)).status).toBe(
      401,
    );
  });
});
