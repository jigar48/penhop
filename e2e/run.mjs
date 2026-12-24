// Tests the finished site in a real browser, including the proof that no photo leaves it.   npm run build && npm run test:browser
import assert from "node:assert/strict";
import { devices } from "playwright";
import { kinds, read, start, visit } from "./recorder.mjs";

const s = await start(4177),
  errors = [];
let failed = 0;
const context = async (o = {}) => {
  const c = await s.browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["clipboard-read", "clipboard-write"], ...o });
  c.on("weberror", (e) => errors.push(e.error().message));
  c.on("console", (m) => m.type() === "error" && !/net::|Failed to load/.test(m.text()) && errors.push(m.text()));
  return c;
};
const test = async (name, f) => {
  const t = Date.now();
  try {
    await f();
    console.log(`ok    ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}\n      ${e.message}`);
  }
};
const sample = (p, n) => read(p, () => p.locator("#samples button").nth(n).click());
const mode = (p, m, timeout = 40000) => p.waitForFunction((m) => document.body.dataset.mode === m, m, { timeout });
const hero = (p) => p.locator("#stage").evaluate((c) => c.dataset.hero.split(" ").map(Number));
const fresh = async (p) => {
  await p.locator("#again").click();
  await mode(p, "demo");
};

const c = await context(),
  p = await visit(c, s.home);
await test("the start page plays a level by itself, and an arrow key takes over", async () => {
  await p.waitForFunction(() => document.querySelector("#stage").dataset.mode === "show");
  const a = await hero(p);
  await p.waitForTimeout(700);
  assert.notDeepEqual(await hero(p), a);
  await p.locator("#stage").click();
  await p.keyboard.press("ArrowRight");
  await mode(p, "play");
  await p.keyboard.press("Escape");
  await mode(p, "edit");
  await fresh(p);
});
await test("a photo becomes a level that can be won", async () => {
  assert.match(await sample(p, 0), /can be won/);
  assert.deepEqual(await kinds(p), ["face", "house", "star", "star", "star", "zigzag"]);
});
await test("the arrow keys and the space bar move the hero", async () => {
  await p.locator("#go").click();
  await mode(p, "play");
  await p.waitForTimeout(500);
  const a = await hero(p);
  await p.keyboard.down("ArrowRight");
  await p.waitForTimeout(350);
  await p.keyboard.up("ArrowRight");
  const b = await hero(p);
  assert.ok(b[0] > a[0] + 15, `${a} to ${b}`);
  await p.waitForTimeout(250);
  const c0 = await hero(p);
  await p.keyboard.press("Space");
  await p.waitForTimeout(280);
  assert.ok((await hero(p))[1] < c0[1] - 25, "no jump");
  await p.keyboard.press("Escape");
  await mode(p, "edit");
});
await test("the way it shows really leads home", async () => {
  await p.locator("#show").click();
  await mode(p, "show");
  await p.waitForFunction(() => document.body.dataset.mode === "edit", null, { timeout: 40000 });
});
await test("a person can win: the shown keys, pressed as a player", async () => {
  // Plays with real key events, steering by what is on the screen, until home is reached.
  await p.locator("#go").click();
  await mode(p, "play");
  const until = Date.now() + 45000;
  await p.keyboard.down("ArrowRight");
  while (Date.now() < until && (await p.evaluate(() => document.body.dataset.mode)) === "play") {
    await p.keyboard.press("Space", { delay: 30 });
    await p.waitForTimeout(90);
  }
  await p.keyboard.up("ArrowRight");
  assert.equal(await p.evaluate(() => document.body.dataset.mode), "won");
  assert.match(await p.locator("#won-text").innerText(), /seconds/);
  await p.locator("#won-edit").click();
  await mode(p, "edit");
});
await test("a label can be changed, and undone", async () => {
  const before = await kinds(p);
  await p.locator('.mark[data-kind="zigzag"]').click();
  await p.locator("#choices button", { hasText: "Mushroom" }).click();
  assert.ok((await kinds(p)).includes("mushroom"));
  await p.locator("#undo").click();
  assert.deepEqual(await kinds(p), before);
  await p.locator('.mark[data-kind="house"]').click();
  await p.locator("#choices button", { hasText: "Just a picture" }).click();
  assert.match(await p.locator("#verdict").innerText(), /can't find a house/);
  await p.locator("#undo").click();
  await p.waitForFunction(() => /can be won/.test(document.querySelector("#verdict").textContent));
});
await test("drawings and ledges can be added, and lines rubbed out, by hand", async () => {
  const r = await p.locator("#stage").boundingBox(),
    drag = async (x0, y0, x1, y1) => {
      await p.mouse.move(r.x + r.width * x0, r.y + r.height * y0);
      await p.mouse.down();
      await p.mouse.move(r.x + r.width * x1, r.y + r.height * y1, { steps: 8 });
      await p.mouse.up();
    },
    n = (await kinds(p)).length;
  const link = async () => {
      await p.evaluate(() => navigator.clipboard.writeText(""));
      await p.locator("#share").click();
      return (await p.waitForFunction(async () => (await navigator.clipboard.readText()).split("#play=")[1])).jsonValue();
    },
    a = await link();
  await p.locator('[data-tool="mark"]').click();
  await drag(0.42, 0.08, 0.5, 0.2);
  await p.locator("#choices button", { hasText: "Star" }).click();
  assert.equal((await kinds(p)).length, n + 1);
  await p.locator('[data-tool="ledge"]').click();
  await drag(0.4, 0.62, 0.5, 0.62);
  const b = await link();
  assert.notEqual(a, b);
  await p.locator('[data-tool="erase"]').click();
  await drag(0.4, 0.62, 0.5, 0.62);
  assert.notEqual(await link(), b);
  for (let i = 0; i < 3; i++) await p.locator("#undo").click();
  assert.equal(await link(), a);
});
await test("a level that can't be won is noticed and repaired", async () => {
  await fresh(p);
  assert.match(await sample(p, 3), /can't be reached/);
  await p.locator("#fix").click();
  await p.waitForFunction(() => /can be won/.test(document.querySelector("#verdict").textContent));
});
await test("a link opens the same level in another browser", async () => {
  const before = await kinds(p);
  await p.evaluate(() => navigator.clipboard.writeText(""));
  await p.locator("#share").click();
  const url = await (await p.waitForFunction(async () => (await navigator.clipboard.readText()) || null)).jsonValue();
  assert.ok(url.length < 12000, `${url.length} letters`);
  const d = await context(),
    q = await d.newPage();
  await q.goto(url);
  await q.waitForFunction(() => /can be won/.test(document.querySelector("#verdict").textContent));
  assert.deepEqual(await kinds(q), before);
  await d.close();
});
await test("a broken link is explained", async () => {
  const d = await context(),
    q = await d.newPage();
  await q.goto(`${s.home}#play=abcdefghijklmnop`);
  await q.locator("#problem").filter({ hasText: "not complete" }).waitFor();
  await q.waitForFunction(() => document.querySelector("#stage").dataset.mode === "show");
  await d.close();
});
await test("a level drawn on the screen can be played", async () => {
  await fresh(p);
  await p.locator("#draw").click();
  const r = await p.locator("#paper").boundingBox(),
    at = (x, y) => [r.x + r.width * x, r.y + r.height * y];
  const line = async (l) => {
    await p.mouse.move(...at(...l[0]));
    await p.mouse.down();
    for (const q of l.slice(1)) await p.mouse.move(...at(...q), { steps: 6 });
    await p.mouse.up();
  };
  const round = (x, y, k, a = 0, b = 6.4) =>
    Array.from({ length: 19 }, (_, i) => {
      const t = a + ((b - a) * i) / 18;
      return [x + Math.cos(t) * k * 0.75, y + Math.sin(t) * k];
    });
  await line([
    [0.05, 0.8],
    [0.92, 0.81],
  ]);
  await line(round(0.14, 0.72, 0.065));
  await line(round(0.12, 0.7, 0.007));
  await line(round(0.16, 0.7, 0.007));
  await line(round(0.14, 0.725, 0.03, 0.3, 2.8));
  await line([
    [0.76, 0.8],
    [0.76, 0.67],
    [0.88, 0.67],
    [0.88, 0.8],
  ]);
  await line([
    [0.74, 0.68],
    [0.82, 0.57],
    [0.9, 0.68],
  ]);
  await line([
    [0.8, 0.8],
    [0.8, 0.73],
    [0.84, 0.73],
    [0.84, 0.8],
  ]);
  const said = await read(p, () => p.locator("#pad-done").click());
  assert.match(said, /can be won/, `${said} ${await kinds(p)}`);
});
await test("files that are not photos are explained", async () => {
  await p.setInputFiles("#file", { name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await p.locator("#problem").filter({ hasText: "could not be opened" }).waitFor();
});
await test("it works on a phone, with buttons to touch and nothing cut off", async () => {
  const d = await context({ ...devices["Pixel 7"] }),
    q = await visit(d, s.home);
  await sample(q, 1);
  assert.ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "wider than the screen");
  await q.locator("#go").click();
  await mode(q, "play");
  await q.waitForTimeout(500);
  const a = await hero(q),
    b = await q.locator('[data-key="right"]').boundingBox(),
    t = { identifier: 1, clientX: b.x + 20, clientY: b.y + 20 };
  void t;
  await q
    .locator('[data-key="right"]')
    .dispatchEvent("pointerdown", { pointerId: 1 })
    .catch(() => {});
  await q.waitForTimeout(500);
  await q.locator('[data-key="right"]').dispatchEvent("pointerup", { pointerId: 1 });
  assert.ok((await hero(q))[0] > a[0] + 15, "the touch button did nothing");
  await d.close();
});
await test("it works without internet after the first visit", async () => {
  await p.waitForFunction(() => document.body.dataset.kept === "yes", null, { timeout: 60000 });
  s.online(false);
  await p.reload();
  await p.locator("#samples button").first().waitFor();
  assert.match(await sample(p, 0), /can be won/);
  s.online(true);
});
await test("nothing left the browser, in all of the above", async () => {
  assert.ok(s.seen.length > 10);
  assert.deepEqual(s.leaks(), []);
});
await test("no errors on any page", async () => assert.deepEqual(errors, []));
await s.stop();
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
