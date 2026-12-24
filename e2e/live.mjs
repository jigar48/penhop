// A short check of the published site.   node e2e/live.mjs [address]
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { kinds, read, visit } from "./recorder.mjs";
const home = process.argv[2] ?? "https://jigar48.github.io/penhop/",
  b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined }),
  c = await b.newContext({ viewport: { width: 1360, height: 900 } }),
  seen = [];
c.on("request", (r) => seen.push([r.method(), r.url(), r.postData()?.length ?? 0]));
const p = await visit(c, home);
assert.match(await read(p, () => p.locator("#samples button").first().click()), /can be won/);
const n = (await kinds(p)).length;
await p.locator("#go").click();
await p.keyboard.down("ArrowRight");
await p.waitForTimeout(900);
await p.keyboard.up("ArrowRight");
await p.keyboard.press("Escape");
await p.waitForFunction(() => document.body.dataset.kept === "yes", null, { timeout: 60000 });
assert.deepEqual(
  seen.filter(([m, u, size]) => m !== "GET" || size || (!/^(blob:|data:)/.test(u) && !u.startsWith(home))),
  [],
);
await c.setOffline(true);
await p.reload();
await p.locator("#samples button").first().waitFor();
assert.match(await read(p, () => p.locator("#samples button").nth(1).click()), /can be won/);
console.log(`Live site works: ${n} drawings read, ${seen.length} requests, all to this site, and it works offline`);
await b.close();
