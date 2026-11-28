import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
async function login(page: import("@playwright/test").Page, role = "admin") {
  await page.goto("/login");
  await page
    .getByRole("textbox", { name: "Work email" })
    .fill(role + "@rove.demo");
  await page
    .getByRole("textbox", { name: "Password", exact: true })
    .fill(process.env.SEED_PASSWORD || "RoveDemo2026!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Commerce overview" }),
  ).toBeVisible();
}
test("admin navigates all modules and searches globally", async ({ page }) => {
  await login(page);
  for (const [route, title] of [
    ["products", "Product catalog"],
    ["inventory", "Inventory"],
    ["orders", "Orders"],
    ["marketplaces", "Marketplaces"],
    ["customers", "Customers"],
    ["support", "Customer support"],
    ["notifications", "Notification center"],
    ["activity", "Activity timeline"],
    ["settings", "Account & sessions"],
  ]) {
    await page.goto("/" + route);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await expect(page.locator(".error-box")).toHaveCount(0);
  }
  await page.getByRole("button", { name: "Search anything" }).click();
  await page.getByRole("textbox", { name: "Global search" }).fill("ROVE");
  await expect(
    page.getByRole("dialog").getByRole("link").first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.goto("/products");
  await page
    .getByRole("textbox", { name: "Search records" })
    .fill("no-match-product");
  await page.getByRole("button", { name: "Search anything" }).click();
  await page.getByRole("textbox", { name: "Global search" }).fill("ROVE");
  const productLink = page
    .getByRole("dialog")
    .getByRole("link")
    .filter({ hasText: "Product ·" })
    .first();
  const productName = await productLink.locator("strong").innerText();
  await productLink.click();
  await expect(
    page.getByRole("textbox", { name: "Search records" }),
  ).toHaveValue(productName);
  await expect(
    page.getByRole("button", { name: new RegExp(productName) }).first(),
  ).toBeVisible();
});
test("admin creates a product with two variants and updates its price", async ({
  page,
}) => {
  await login(page);
  await page.goto("/products");
  await page.getByRole("button", { name: "Add product", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Product name").fill("E2E Camera " + Date.now());
  await dialog.getByLabel("SKU", { exact: true }).fill("E2E-STD-" + Date.now());
  await dialog.getByLabel("Price (USD)", { exact: true }).fill("99.99");
  await dialog.getByRole("button", { name: "Add variant" }).click();
  await dialog
    .getByLabel("SKU", { exact: true })
    .nth(1)
    .fill("E2E-PRO-" + Date.now());
  await dialog
    .getByLabel("Variant name", { exact: true })
    .nth(1)
    .fill("Premium");
  await dialog.getByLabel("Price (USD)", { exact: true }).nth(1).fill("129.99");
  await dialog
    .getByRole("button", { name: "Create product", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("Product added");
  await page
    .getByRole("button", { name: /E2E Camera/ })
    .first()
    .click();
  await expect(
    page.getByRole("dialog").getByText("Premium", { exact: true }),
  ).toBeVisible();
  const premium = page
    .getByRole("dialog")
    .locator(".variant-row")
    .filter({ hasText: "Premium" });
  await premium
    .getByRole("spinbutton", { name: "Base price in dollars" })
    .fill("149.95");
  const priceUpdate = page.waitForResponse(
    (response) =>
      response.url().endsWith("/price") &&
      response.request().method() === "PATCH",
  );
  await premium.getByRole("button", { name: "Update", exact: true }).click();
  const response = await priceUpdate;
  expect(response.ok()).toBe(true);
  expect((await response.json()).priceCents).toBe(14995);
  await expect(page.getByRole("status")).toContainText("Base price updated");
});
test("viewer sees data but cannot see mutation controls", async ({ page }) => {
  await login(page, "viewer");
  await page.goto("/products");
  await expect(
    page.getByRole("heading", { name: "Product catalog" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add product", exact: true }),
  ).toHaveCount(0);
  await page.goto("/orders");
  await expect(
    page.getByRole("button", { name: "Create order", exact: true }),
  ).toHaveCount(0);
  await page.goto("/support");
  await expect(
    page.getByRole("button", { name: "New ticket", exact: true }),
  ).toHaveCount(0);
});
test("operator fulfills an order and adjusts inventory through the UI", async ({
  page,
}) => {
  await login(page);
  const categories = await (
    await page.request.get("/api/products/categories")
  ).json();
  const warehouses = await (
    await page.request.get("/api/inventory/warehouses")
  ).json();
  const sku = "E2E-FULFILL-" + Date.now();
  const product = await (
    await page.request.post("/api/products", {
      headers: { Origin: "http://127.0.0.1:3000" },
      data: {
        name: "E2E Fulfillment camera",
        categoryId: categories[0].id,
        variants: [{ sku, name: "Standard", priceCents: 9900 }],
      },
    })
  ).json();
  const detail = await (
    await page.request.get("/api/products/" + product.id)
  ).json();
  const stock = await (
    await page.request.post("/api/inventory", {
      headers: { Origin: "http://127.0.0.1:3000" },
      data: {
        variantId: detail.variants[0].id,
        warehouseId: warehouses[0].id,
        onHand: 8,
        lowStockThreshold: 2,
      },
    })
  ).json();
  await page.goto("/orders");
  await page.getByRole("button", { name: "Create order", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Product / warehouse", exact: true })
    .selectOption(stock.id);
  await page
    .getByRole("spinbutton", { name: "Quantity", exact: true })
    .fill("2");
  const created = page.waitForResponse(
    (r) => r.url().endsWith("/api/orders") && r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Create & reserve stock", exact: true })
    .click();
  const order = await (await created).json();
  expect(order.id).toBeTruthy();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page
    .getByRole("textbox", { name: "Search records" })
    .fill(order.number);
  await page.getByRole("button", { name: order.number, exact: true }).click();
  for (const status of ["CONFIRMED", "PACKED", "SHIPPED", "DELIVERED"]) {
    await page
      .getByRole("combobox", { name: "Next status", exact: true })
      .selectOption(status);
    const updated = page.waitForResponse(
      (r) => r.url().endsWith("/status") && r.request().method() === "PATCH",
    );
    await page
      .getByRole("button", { name: "Update order", exact: true })
      .click();
    expect((await updated).ok()).toBe(true);
    await expect(
      page.getByRole("dialog").locator(".item-row").first(),
    ).toContainText(status.toLowerCase().replace(/^./, (c) => c.toUpperCase()));
  }
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.goto("/inventory");
  await page.getByRole("textbox", { name: "Search records" }).fill(sku);
  await page
    .getByRole("button", { name: "Adjust stock for " + sku, exact: true })
    .click();
  await page.getByRole("spinbutton", { name: /Quantity change/ }).fill("2");
  await page
    .getByRole("textbox", { name: "Reason", exact: true })
    .fill("Stock count reconciliation");
  await page.getByRole("button", { name: "Apply adjustment" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page
    .getByRole("button", { name: "View movements for " + sku, exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Stock count reconciliation",
  );
});
test("support role creates and resolves a customer ticket", async ({
  page,
}) => {
  await login(page, "support");
  await page.goto("/support");
  await page.getByRole("button", { name: "New ticket", exact: true }).click();
  const title = "E2E Support request " + Date.now();
  await page.getByLabel("Subject", { exact: true }).fill(title);
  await page
    .getByLabel("Description", { exact: true })
    .fill("Customer needs help setting up the camera Wi-Fi.");
  await page
    .getByRole("button", { name: "Create ticket", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("textbox", { name: "Search records" }).fill(title);
  await page.getByRole("button", { name: new RegExp(title) }).click();
  await page
    .getByRole("combobox", { name: "Ticket status", exact: true })
    .selectOption("RESOLVED");
  await page
    .getByRole("button", { name: "Update status", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Ticket updated");
});
test("dashboard has no serious or critical accessibility violations", async ({
  page,
}) => {
  await login(page);
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    result.violations
      .filter((v) => ["serious", "critical"].includes(v.impact || ""))
      .map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => ({
          target: n.target,
          summary: n.failureSummary,
        })),
      })),
  ).toEqual([]);
});
test("support can select, upload and download an attachment", async ({
  page,
}) => {
  await login(page, "support");
  await page.goto("/support");
  await page.getByRole("button", { name: "New ticket", exact: true }).click();
  const subject = "E2E Attachment " + Date.now();
  await page.getByLabel("Subject", { exact: true }).fill(subject);
  await page
    .getByLabel("Description", { exact: true })
    .fill("Customer supplied a screenshot of their camera settings.");
  await page
    .getByRole("button", { name: "Create ticket", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("textbox", { name: "Search records" }).fill(subject);
  await page.getByRole("button", { name: new RegExp(subject) }).click();
  const dialog = page.getByRole("dialog");
  const input = dialog.getByLabel("Attach a file");
  const buffer = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=",
    "base64",
  );
  for (const name of ["camera-settings.png", "camera-settings-updated.png"]) {
    await input.setInputFiles({ name, mimeType: "image/png", buffer });
    await expect
      .poll(() =>
        input.evaluate((element: HTMLInputElement) => element.files?.length),
      )
      .toBe(1);
    await dialog
      .getByRole("button", { name: "Upload attachment", exact: true })
      .click();
    await expect(dialog.getByRole("link", { name, exact: true })).toBeVisible();
    await expect(input).toHaveValue("");
  }
  const link = dialog.getByRole("link", {
    name: "camera-settings.png",
    exact: true,
  });
  const response = await page.request.get((await link.getAttribute("href"))!);
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-disposition"]).toContain("attachment");
  expect((await response.body()).equals(buffer)).toBe(true);
});
test("mobile layout has no page overflow and navigation works", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await expect(
    page.getByRole("button", { name: "Open navigation" }),
  ).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width + 1);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Inventory", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Inventory", exact: true }),
  ).toBeVisible();
});
test("all five mock stores expose full connector permissions", async ({
  page,
}) => {
  await login(page);
  await page.goto("/marketplaces");
  await expect(page.locator(".connected-market")).toHaveCount(5);
  await expect(page.locator(".connector-summary")).toContainText("50 / 50");
  for (const card of await page.locator(".connected-market").all()) {
    await expect(card).toContainText("Connected");
    await expect(card).toContainText("All permissions enabled");
  }
  await page
    .getByRole("button", { name: "View store", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "Permissions", exact: true }).click();
  await expect(page.getByRole("checkbox")).toHaveCount(10);
  for (const checkbox of await page.getByRole("checkbox").all())
    await expect(checkbox).toBeChecked();
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    result.violations
      .filter((v) => ["serious", "critical"].includes(v.impact || ""))
      .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
  ).toEqual([]);
});
test("a simulated store order imports into the platform through the UI", async ({
  page,
}) => {
  await login(page);
  await page.goto("/marketplaces");
  await page
    .getByRole("button", { name: "View store", exact: true })
    .first()
    .click();
  await page
    .getByRole("button", { name: "Incoming orders", exact: true })
    .click();
  const generated = page.waitForResponse(
    (r) => r.url().endsWith("/mock-orders") && r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Simulate order", exact: true })
    .click();
  const source = await (await generated).json();
  expect(source.externalId).toMatch(/^MOCK-/);
  const row = page.getByRole("row").filter({ hasText: source.externalId });
  await expect(row).toBeVisible();
  await page
    .getByRole("button", { name: "Import orders", exact: true })
    .click();
  await expect(row).toContainText("Imported", { timeout: 20000 });
  const orderLink = row.getByRole("link", { name: /RV-/ });
  await expect(orderLink).toBeVisible();
  await orderLink.click();
  await expect(
    page.getByRole("heading", { name: "Orders", exact: true }),
  ).toBeVisible();
});
test("viewer can inspect store data while connection controls remain read only", async ({
  page,
}) => {
  await login(page, "viewer");
  await page.goto("/marketplaces");
  await expect(
    page.getByRole("button", { name: "Sync now", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "View store", exact: true })
    .first()
    .click();
  await page
    .getByRole("button", { name: "Incoming orders", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Simulate order", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Import orders", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Permissions", exact: true }).click();
  for (const checkbox of await page.getByRole("checkbox").all())
    await expect(checkbox).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Save connection", exact: true }),
  ).toHaveCount(0);
});
test("revoking the current browser session returns to sign in", async ({
  page,
}) => {
  await login(page, "viewer");
  await page.goto("/settings");
  await page
    .getByRole("button", { name: "Revoke", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
});
