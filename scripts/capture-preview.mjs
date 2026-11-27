import "dotenv/config";
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 1040 },
  deviceScaleFactor: 1,
});
try {
  const login = await context.request.post(base + "/api/auth/login", {
    headers: { Origin: base },
    data: {
      email: "admin@rove.demo",
      password: process.env.SEED_PASSWORD || "RoveDemo2026!",
    },
  });
  if (!login.ok()) throw new Error("Preview login failed: " + login.status());
  const page = await context.newPage();
  await page.goto(base + "/dashboard");
  await page.getByRole("heading", { name: "Commerce overview" }).waitFor();
  await page.locator(".recharts-surface").waitFor();
  await page.screenshot({ path: "docs/dashboard-desktop.png", fullPage: true });
  const revenuePath = await page
    .locator(".recharts-area-curve")
    .getAttribute("d")
    .catch(() => null);
  console.log(
    JSON.stringify({
      chartPathPresent: !!revenuePath,
      chartPathHasInvalidNumbers: revenuePath?.includes("NaN") || false,
    }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(
    () => document.querySelector("aside").getBoundingClientRect().right <= 1,
  );
  await page.screenshot({ path: "docs/dashboard-mobile.png", fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1040 });
  await page.goto(base + "/products");
  await page.getByRole("heading", { name: "Product catalog" }).waitFor();
  await page.screenshot({ path: "docs/products-desktop.png", fullPage: true });
  const docs = await context.request.get(base + "/api/openapi.json");
  await page.goto(base + "/marketplaces");
  await page.locator(".connected-market").first().waitFor();
  await page.screenshot({
    path: "docs/marketplaces-desktop.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "View store", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "Permissions", exact: true }).click();
  await page.getByRole("checkbox").first().waitFor();
  await page.screenshot({
    path: "docs/marketplace-permissions.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Incoming orders", exact: true })
    .click();
  await page.getByRole("dialog").locator("table").waitFor();
  await page.screenshot({
    path: "docs/marketplace-orders.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(
    () => document.querySelector("aside").getBoundingClientRect().right <= 1,
  );
  await page.screenshot({
    path: "docs/marketplaces-mobile.png",
    fullPage: true,
  });
  if (!docs.ok()) throw new Error("OpenAPI unavailable");
  await mkdir("docs", { recursive: true });
  const { writeFile } = await import("node:fs/promises");
  await writeFile(
    "docs/openapi.json",
    JSON.stringify(await docs.json(), null, 2) + "\n",
  );
} finally {
  await browser.close();
}
