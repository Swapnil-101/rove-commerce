import "dotenv/config";
import { Client } from "pg";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
const name = `rove_test_${process.pid}_${Date.now()}`;
const source = new URL(process.env.DATABASE_URL);
const adminUrl = new URL(source);
adminUrl.pathname = "/postgres";
const target = new URL(source);
target.pathname = "/" + name;
const admin = new Client({ connectionString: adminUrl.toString() });
await admin.connect();
let server;
let output = "";
const env = {
  ...process.env,
  DATABASE_URL: target.toString(),
  PORT: "4010",
  NODE_ENV: "test",
  JWT_SECRET: randomBytes(32).toString("hex"),
  LOCAL_WITHOUT_REDIS: process.env.LOCAL_WITHOUT_REDIS || "false",
  CACHE_NAMESPACE: name,
  UPLOAD_DIR: `/private/tmp/${name}-uploads`,
  WEB_ORIGIN: "http://localhost:3000",
  ENABLE_DEMO_SEED: "true",
  SEED_PASSWORD: process.env.SEED_PASSWORD || "RoveDemo2026!",
  TEST_API_URL: "http://127.0.0.1:4010/api",
};
async function run(command, args, options = {}) {
  const child = spawn(command, args, { env, stdio: "inherit", ...options });
  const [code] = await once(child, "exit");
  if (code !== 0) throw new Error(`${command} exited ${code}`);
}
try {
  await admin.query(`CREATE DATABASE "${name}"`);
  await run(process.execPath, [
    "node_modules/prisma/build/index.js",
    "migrate",
    "deploy",
  ]);
  await run(process.execPath, ["--import", "tsx", "prisma/seed.ts"]);
  await run(process.execPath, [
    "node_modules/typescript/bin/tsc",
    "-p",
    "apps/api/tsconfig.json",
  ]);
  server = spawn(process.execPath, ["dist/main.js"], {
    env,
    cwd: "apps/api",
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", (data) => {
    output += data;
  });
  server.stderr.on("data", (data) => {
    output += data;
  });
  let ready = false;
  for (let i = 0; i < 80; i++) {
    try {
      if (
        (
          await fetch(env.TEST_API_URL + "/health", {
            signal: AbortSignal.timeout(800),
          })
        ).ok
      ) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  if (!ready) throw new Error("Integration API did not become healthy");
  await run(process.execPath, [
    "node_modules/vitest/vitest.mjs",
    "run",
    "tests/integration.test.ts",
  ]);
} catch (error) {
  console.error(output.slice(-16000));
  console.error(error);
  process.exitCode = 1;
} finally {
  if (server) {
    server.kill("SIGTERM");
    await Promise.race([
      once(server, "exit"),
      new Promise((r) => setTimeout(r, 3000)),
    ]);
    if (server.exitCode === null) server.kill("SIGKILL");
  }
  // The only dropped database is the random one this process created for tests.
  await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await admin.end();
  const { rm } = await import("node:fs/promises");
  await rm(env.UPLOAD_DIR, { recursive: true, force: true });
}
