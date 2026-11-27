import "dotenv/config";
if (process.env.ENABLE_DEMO_SEED !== "true")
  throw new Error("Explicitly enable demo mode first");
const base = (process.env.API_INTERNAL_URL || "http://127.0.0.1:4000") + "/api";
const origin = (process.env.WEB_ORIGIN || "http://localhost:3000")
  .split(",")[0]
  .trim();
let cookie = "";
async function request(path, method = "GET", body, retry = 0) {
  const res = await fetch(base + path, {
    method,
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await res.json();
  const retryAfter = Number(res.headers.get("Retry-After"));
  if (
    res.status === 429 &&
    retry < 2 &&
    Number.isFinite(retryAfter) &&
    retryAfter > 0 &&
    retryAfter <= 60
  ) {
    console.log(`Demo request rate limited; retrying in ${retryAfter}s.`);
    await new Promise((resolve) => setTimeout(resolve, retryAfter * 1000));
    return request(path, method, body, retry + 1);
  }
  if (!res.ok)
    throw new Error(
      Array.isArray(data.message)
        ? data.message.join(", ")
        : data.message || `HTTP ${res.status}`,
    );
  return { data, res };
}
try {
  const login = await request("/auth/login", "POST", {
    email: "admin@rove.demo",
    password: process.env.SEED_PASSWORD || "RoveDemo2026!",
  });
  cookie = login.res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  const { data: stores } = await request("/marketplaces");
  for (const store of stores) {
    if (store.mode !== "MOCK") continue;
    if (
      store.connectionStatus !== "CONNECTED" ||
      store.permissions.length !== 10
    )
      throw new Error(
        `${store.name}: connect the demo account and grant all permissions first`,
      );
    if (["QUEUED", "SYNCING"].includes(store.syncStatus))
      throw new Error(`${store.name}: a sync is already running`);
    const { data: queued } = await request(
      `/marketplaces/${store.id}/sync`,
      "POST",
      {},
    );
    let finished;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 750));
      const { data: runs } = await request(
        `/marketplaces/${store.id}/sync-runs?limit=100`,
      );
      finished = runs.items.find((r) => r.id === queued.runId);
      if (
        finished &&
        ["COMPLETED", "PARTIAL", "FAILED"].includes(finished.status)
      )
        break;
    }
    if (finished?.status !== "COMPLETED")
      throw new Error(
        `${store.name}: ${finished?.error || "sync did not complete"}`,
      );
    console.log(
      `${store.name}: ${finished.published} listings published, ${finished.imported} orders imported, ${finished.skipped} existing orders kept, all 10 permissions enabled.`,
    );
  }
} finally {
  if (cookie) await request("/auth/logout", "POST", {}).catch(() => {});
}
