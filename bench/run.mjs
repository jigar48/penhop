// Puts test pages through the finished site and scores them.   node bench/run.mjs <folder> <report name>
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { preview } from "vite";
import { unpack } from "../src/level.ts";
import { score, total } from "./score.ts";

const [dir, name] = process.argv.slice(2),
  port = 4190,
  site = await preview({ preview: { port, strictPort: true }, logLevel: "error" }),
  home = `http://localhost:${port}/`;
const list = JSON.parse(readFileSync(`${dir}/answers.json`, "utf8")),
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH }),
  rows = [],
  times = [];
const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"], reducedMotion: "reduce", viewport: { width: 1100, height: 900 } }),
  p = await context.newPage();
await p.goto(home);
await p.waitForFunction(() => crossOriginIsolated && document.body.dataset.kept === "yes", null, { timeout: 60000 });
// The right answers, at the size the game uses.
const truth = async (a) => {
  const png = readFileSync(`${dir}/${a.file}.png`).toString("base64"),
    s = 640 / Math.max(a.w, a.h),
    w = Math.round(a.w * s),
    h = Math.round(a.h * s);
  const bytes = await p.evaluate(
    async ([png, w, h]) => {
      const i = new Image();
      i.src = `data:image/png;base64,${png}`;
      await i.decode();
      const c = new OffscreenCanvas(i.width, i.height).getContext("2d");
      c.drawImage(i, 0, 0);
      const d = c.getImageData(0, 0, i.width, i.height).data;
      let o = "";
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          o += Math.round(d[(Math.min(i.height - 1, Math.floor(((y + 0.5) * i.height) / h)) * i.width + Math.min(i.width - 1, Math.floor(((x + 0.5) * i.width) / w))) * 4] / 100);
      return o;
    },
    [png, w, h],
  );
  const things = a.things.map(([kind, ...b]) => ({ kind, box: b.map((v) => v * s), sure: 1 })),
    ground = Uint8Array.from(bytes, (c) => (c === "1" ? 255 : 0));
  return { file: a.file, mood: a.mood, things, page: { w, h, ground, shape: new Uint8Array(w * h), things } };
};
for (const a of list) {
  const t = Date.now();
  await p.evaluate(() => (document.querySelector("#verdict").textContent = ""));
  await p.setInputFiles("#file", `${dir}/${a.file}.jpg`);
  await p.waitForFunction(() => document.body.dataset.mode === "edit" && document.querySelector("#verdict").textContent, null, { timeout: 30000 });
  times.push(Date.now() - t);
  await p.evaluate(() => navigator.clipboard.writeText(""));
  await p.evaluate(() => document.querySelector("#share").click());
  const link = await (await p.waitForFunction(async () => (await navigator.clipboard.readText()).split("#play=")[1], null, { timeout: 20000 })).jsonValue();
  rows.push(score(await truth(a), await unpack(link)));
}
await browser.close();
await site.close();
times.sort((a, b) => a - b);
const all = { ...total(rows), seconds: times[times.length >> 1] / 1000 },
  moods = Object.fromEntries(
    [...new Set(rows.map((r) => r.mood))].map((m) => {
      const t = total(rows.filter((r) => r.mood === m));
      return [m, `${t.found}/${t.shapes} found, ${t.mixed} mixed up, ${t.invented} invented, ${t.right}/${t.pages} pages fully right`];
    }),
  );
writeFileSync(`reports/${name}.json`, JSON.stringify({ all, moods, rows }, null, 1));
console.log(all, moods);
process.exit(0);
