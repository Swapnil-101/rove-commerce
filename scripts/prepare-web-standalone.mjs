import { access, cp } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const web = new URL("../apps/web/", import.meta.url);
const standalone = new URL(".next/standalone/apps/web/", web);

// Next.js traces the server, but static assets must be copied separately.
await access(new URL("server.js", standalone));
await cp(new URL(".next/static/", web), new URL(".next/static/", standalone), {
  recursive: true,
  force: true,
});

const publicDirectory = new URL("public/", web);
let hasPublic = false;
try {
  await access(publicDirectory);
  hasPublic = true;
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
// A public directory is optional; App Router assets are included in the build.
if (hasPublic) {
  await cp(publicDirectory, new URL("public/", standalone), {
    recursive: true,
    force: true,
  });
}

console.log("Render frontend prepared:", fileURLToPath(standalone));
