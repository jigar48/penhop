// Serves the finished site and writes down every request the whole browser makes: page, worker, service worker or the browser itself.
import http from "node:http";
import { chromium } from "playwright";
import { preview } from "vite";

export async function start(port, launch = {}) {
  const site = await preview({ preview: { port, strictPort: true }, logLevel: "error" }),
    home = `http://localhost:${port}/`,
    seen = [],
    state = { online: true };
  const recorder = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      seen.push({ method: req.method, url: req.url, body: Buffer.concat(chunks).length });
      if (!state.online || !req.url.startsWith(home)) return res.destroy();
      http
        .get(req.url, { headers: req.headers }, (r) => {
          res.writeHead(r.statusCode, r.headers);
          r.pipe(res);
        })
        .on("error", () => res.destroy());
    });
  });
  for (const kind of ["connect", "upgrade"])
    recorder.on(kind, (req, socket) => {
      seen.push({ method: kind.toUpperCase(), url: req.url, body: 0 });
      socket.destroy();
    });
  await new Promise((r) => recorder.listen(0, "127.0.0.1", r));
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    ...launch,
    proxy: { server: `http://127.0.0.1:${recorder.address().port}`, bypass: "<-loopback>" },
  });
  return {
    home,
    seen,
    browser,
    online: (on) => (state.online = on),
    /** What left the browser that should not have: another site, or anything with content. */
    leaks: () => seen.filter((r) => !r.url.startsWith(home) || r.method !== "GET" || r.body > 0 || r.url.length > 200 || r.url.includes("?")),
    async stop() {
      await browser.close();
      recorder.close();
      await site.close();
    },
  };
}

/** Opens the site and waits until it may use several processor cores. */
export async function visit(context, home) {
  const p = await context.newPage();
  p.setDefaultTimeout(15000);
  await p.goto(home);
  await p.waitForFunction(() => crossOriginIsolated, null, { timeout: 30000 });
  await p.locator("#samples button").first().waitFor();
  return p;
}
/** Waits until a page is read and judged. Returns what the app says about it. */
export async function read(p, act, timeout = 60000) {
  await p.evaluate(() => (document.querySelector("#verdict").textContent = ""));
  await act();
  await p.waitForFunction(
    () => {
      const v = document.querySelector("#verdict").textContent;
      return document.body.dataset.mode === "edit" && v && !/Checking|Looking/.test(v);
    },
    null,
    { timeout },
  );
  return p.locator("#verdict").innerText();
}
export const kinds = (p) => p.$$eval(".mark", (l) => l.map((m) => m.dataset.kind).sort());
/** Presses "Send to a friend" and returns the link it copied. */
export async function link(p) {
  await p.evaluate(() => navigator.clipboard.writeText(""));
  await p.evaluate(() => document.querySelector("#share").click());
  for (let i = 0; i < 200; i++) {
    const t = await p.evaluate(() => navigator.clipboard.readText());
    if (t.includes("#play=")) return t;
    await p.waitForTimeout(25);
  }
  throw new Error("no link was copied");
}
