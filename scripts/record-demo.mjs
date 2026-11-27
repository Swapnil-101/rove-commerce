import "dotenv/config";
import { chromium } from "@playwright/test";
import { mkdir, rename } from "node:fs/promises";
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
await mkdir("output/demo", { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 960 },
  deviceScaleFactor: 1,
  recordVideo: { dir: "output/demo", size: { width: 1440, height: 960 } },
});
const page = await context.newPage();
const video = page.video();
async function caption(title, text) {
  await page.evaluate(
    ({ title, text }) => {
      document.getElementById("walkthrough-caption")?.remove();
      const box = document.createElement("div");
      box.id = "walkthrough-caption";
      box.style.cssText =
        "position:fixed;bottom:20px;left:275px;right:32px;z-index:99999;background:#142d30f5;border:1px solid #577e70;border-radius:12px;padding:17px 24px;box-shadow:0 8px 35px #10252030;color:#e8f1ed;font:16px/1.6 system-ui;pointer-events:none";
      const heading = document.createElement("strong");
      heading.style.cssText =
        "font-size:17px;display:block;margin-bottom:3px;color:#b7d7c5";
      heading.textContent = title;
      const paragraph = document.createElement("div");
      paragraph.textContent = text;
      box.append(heading, paragraph);
      (document.querySelector("dialog[open]") || document.body).append(box);
    },
    { title, text },
  );
}
async function hold(seconds) {
  await new Promise((r) => setTimeout(r, seconds * 1000));
}
async function visit(route, title, text, seconds) {
  await page.goto(base + route);
  await page.locator("h1").first().waitFor();
  await caption(title, text);
  console.log("Recording: " + title);
  await hold(seconds);
}
try {
  await visit(
    "/login",
    "ROVE Commerce Operations · automated local walkthrough",
    "Next.js App Router, NestJS, Prisma, PostgreSQL and Redis. All customer data is fictional; all marketplace adapters are simulated.",
    20,
  );
  await page
    .getByRole("textbox", { name: "Password", exact: true })
    .fill(process.env.SEED_PASSWORD || "RoveDemo2026!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("heading", { name: "Commerce overview" }).waitFor();
  await caption(
    "01 · A connected overview",
    "Database-derived KPIs and channel revenue. The server renders the initial dashboard; charts load separately, and Redis events refresh the workspace.",
  );
  console.log("Recording: dashboard");
  await hold(35);
  await visit(
    "/products",
    "02 · One catalog, multiple variants",
    "Searchable, paginated products with variants, categories and integer USD prices. Each SKU can have independent warehouse inventory and marketplace listings.",
    20,
  );
  await page
    .getByRole("textbox", { name: "Search records" })
    .fill("ROVE R2-4K");
  await page
    .getByRole("button", { name: /ROVE R2-4K/ })
    .first()
    .click();
  await page.getByRole("dialog").waitFor();
  await caption(
    "Product details & pricing",
    "The same base catalog feeds every marketplace. Channel overrides are stored separately, and updates produce an audit record.",
  );
  await hold(25);
  await page.getByRole("button", { name: "Close dialog" }).click();
  await visit(
    "/marketplaces",
    "03 · Marketplace adapter boundary",
    "Amazon, Walmart, Shopify, eBay and Best Buy use deterministic mock adapters. A PostgreSQL-backed worker performs durable, retryable catalog sync in batches.",
    18,
  );
  await page
    .getByRole("button", { name: "Sync now", exact: true })
    .first()
    .click();
  await caption(
    "Durable background sync",
    "The action queues a job rather than blocking an HTTP request. Workers claim jobs with SKIP LOCKED, recover expired leases, and update listing status.",
  );
  await hold(22);
  await visit(
    "/inventory",
    "04 · Inventory you can account for",
    "Available = on hand minus reserved. The database checks that balances cannot become negative or over-reserved, including under concurrent requests.",
    18,
  );
  await page
    .getByRole("button", { name: /^Adjust stock for/ })
    .first()
    .click();
  await page.getByRole("spinbutton", { name: /Quantity change/ }).fill("1");
  await page
    .getByRole("textbox", { name: "Reason", exact: true })
    .fill("Walkthrough stock count reconciliation");
  await caption(
    "An adjustment with a reason",
    "Adjustments cannot remove reserved units. The transaction writes the balance, inventory movement, audit record and outbox event together.",
  );
  await hold(14);
  await page.getByRole("button", { name: "Apply adjustment" }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page
    .getByRole("button", { name: /^View movements for/ })
    .first()
    .click();
  await hold(18);
  await page.getByRole("button", { name: "Close dialog" }).click();
  await visit(
    "/orders",
    "05 · Orders and reservations",
    "Order creation reserves inventory atomically and snapshots server-owned prices. An idempotency key prevents duplicate submissions.",
    15,
  );
  await page.getByRole("button", { name: "Create order", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Product / warehouse", exact: true })
    .selectOption({ index: 1 });
  const response = page.waitForResponse(
    (r) => r.url().endsWith("/api/orders") && r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Create & reserve stock", exact: true })
    .click();
  const order = await (await response).json();
  if (!order.id) throw new Error("Demo order was not created");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page
    .getByRole("textbox", { name: "Search records" })
    .fill(order.number);
  await page.getByRole("button", { name: order.number, exact: true }).click();
  await caption(
    "Order status is a state machine",
    "Pending → confirmed → packed → shipped → delivered. Stale versions and invalid transitions return 409. Cancellation before shipping releases reserved stock.",
  );
  await hold(20);
  for (const status of ["CONFIRMED", "PACKED", "SHIPPED"]) {
    await page
      .getByRole("combobox", { name: "Next status", exact: true })
      .selectOption(status);
    await page
      .getByRole("button", { name: "Update order", exact: true })
      .click();
    await hold(10);
  }
  await page.getByRole("button", { name: "Close dialog" }).click();
  await visit(
    "/support",
    "06 · Customer care with clear deadlines",
    "Priorities determine elapsed-hour SLA deadlines. Support agents can manage tickets, while viewers can only read. Attachments require authentication and a valid file signature.",
    20,
  );
  await page.locator("tbody .row-link").first().click();
  await page.getByRole("dialog").waitFor();
  await caption(
    "Protected support workflow",
    "Ticket details show customer context, priority, status, SLA and attachments. PNG, JPEG and PDF uploads are limited to 5 MB and are downloaded through protected APIs.",
  );
  await hold(20);
  await page.getByRole("button", { name: "Close dialog" }).click();
  await visit(
    "/activity",
    "07 · An auditable workspace",
    "Business mutations have actor, entity, action and timestamp records. Notifications are private to each user; global search spans products, orders and customers.",
    15,
  );
  await page.getByRole("button", { name: "Search anything" }).click();
  await page.getByRole("textbox", { name: "Global search" }).fill("ROVE");
  await hold(15);
  await page.getByRole("button", { name: "Close dialog" }).click();
  await visit(
    "/settings",
    "08 · Revocable sessions and API enforcement",
    "JWTs last 15 minutes. Refresh credentials rotate and are stored only as digests; replay revokes the session. Every protected API checks the current session and role.",
    25,
  );
  await visit(
    "/dashboard",
    "Local implementation complete · publishing deferred",
    "Unit, PostgreSQL integration and browser tests cover the key workflows. Architecture, ER diagram, OpenAPI, seed data and deployment configuration are included. Review the README for assumptions and trade-offs.",
    20,
  );
} finally {
  await context.close();
  await browser.close();
}
const saved = await video.path();
await rename(saved, "output/demo/rove-commerce-walkthrough.webm");
console.log("Saved output/demo/rove-commerce-walkthrough.webm");
