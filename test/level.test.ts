import { expect, test } from "vitest";
import { mend, add, change, demote, ledges, pack, unpack } from "../src/level.ts";
import { even } from "../src/read/even.ts";
import { things, type Raw } from "../src/read/read.ts";
import type { Page } from "../src/types.ts";

const blank = (): Page => ({ w: 640, h: 480, ground: new Uint8Array(640 * 480), shape: new Uint8Array(640 * 480), things: [] });
const line = (p: Page, y: number, x0: number, x1: number, m = p.ground) => {
  for (let x = x0; x < x1; x++) for (let t = 0; t < 3; t++) m[(y + t) * p.w + x] = 255;
};
test("a level survives the trip through a link", async () => {
  const p = blank();
  line(p, 300, 20, 400);
  line(p, 200, 90, 140, p.shape);
  p.things.push({ kind: "house", box: [90, 190, 141, 230], sure: 1 });
  const s = await pack(p),
    q = (await unpack(s))!;
  expect(s).toMatch(/^[\w-]+$/);
  expect(q.ground).toEqual(p.ground);
  expect(q.shape).toEqual(p.shape);
  expect(q.things).toEqual(p.things);
});
test("broken or made-up links are refused", async () => {
  const s = await pack(blank());
  for (const bad of ["", "hello", "<script>alert(1)</script>", s.slice(0, -6), "A".repeat(500), "x" + s]) expect(await unpack(bad)).toBeNull();
});
test("there is only ever one hero and one home", () => {
  const p = blank();
  p.things.push({ kind: "face", box: [10, 10, 40, 40], sure: 0.9 }, { kind: "star", box: [60, 10, 90, 40], sure: 0.9 });
  const q = change(p, 1, "face");
  expect(q.things).toHaveLength(1);
  expect(q.things[0]!.box[0]).toBe(60);
  expect(p.things).toHaveLength(2);
  expect(add(q, [200, 200, 240, 240], "face").things).toHaveLength(1);
  expect(add(q, [200, 200, 240, 240], "star").things).toHaveLength(2);
});
test("marking a missed drawing takes its own ink, not the ground line running through", () => {
  const p = blank();
  line(p, 300, 20, 400);
  line(p, 280, 110, 140);
  const q = add(p, [100, 270, 150, 305], "star");
  expect(q.shape[280 * 640 + 120]).toBe(255);
  expect(q.ground[280 * 640 + 120]).toBe(0);
  expect(q.ground[300 * 640 + 120]).toBe(255);
});
test("a wrong mark can become ground", () => {
  const p = blank();
  line(p, 200, 90, 140, p.shape);
  p.things.push({ kind: "star", box: [90, 195, 140, 205], sure: 0.5 });
  const q = demote(p, 0, true);
  expect(q.things).toHaveLength(0);
  expect(q.ground[200 * 640 + 100]).toBe(255);
  expect(demote(p, 0, false).ground[200 * 640 + 100]).toBe(0);
});
test("ledges are added without touching the old page", () => {
  const p = blank(),
    q = ledges(p, [[10, 10, 50, 14]]);
  expect(q.ground[12 * 640 + 20]).toBe(255);
  expect(p.ground[12 * 640 + 20]).toBe(0);
});
test("a shadow is not ink, a pen line is", () => {
  const w = 400,
    h = 300,
    px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const l = 230 * (0.6 + 0.4 / (1 + Math.exp(-(x - 200) / 40))),
        pen = y >= 150 && y < 154 ? 0.2 : 1;
      px.fill(l * pen, (y * w + x) * 4, (y * w + x) * 4 + 3);
      px[(y * w + x) * 4 + 3] = 255;
    }
  const e = even(px, w, h);
  let most = 0;
  for (let x = 0; x < w; x++) most = Math.max(most, e.ink[60 * w + x]!);
  expect(most).toBeLessThan(0.16);
  for (const x of [50, 200, 350]) expect(e.ink[152 * w + x]!).toBeGreaterThan(0.7);
});
test("two answers for one drawing become one", () => {
  const n = 128 * 96,
    raw: Raw = { seg: new Float32Array(3 * 256 * 192), heat: new Float32Array(5 * n).fill(-9), box: new Float32Array(4 * n).fill(1) },
    at = (k: number, x: number, y: number, v: number) => (raw.heat[k * n + y * 128 + x] = v);
  at(2, 40, 40, 3);
  at(4, 41, 40, 1);
  at(1, 90, 60, 2);
  expect(things(raw, 512, 384).map((t) => t.kind)).toEqual(["star", "house"]);
});

test("a line bitten by the drawing on it is mended, but no ground is made up", () => {
  const p = blank();
  line(p, 300, 20, 100);
  line(p, 300, 100, 140, p.shape);
  line(p, 300, 140, 300);
  line(p, 300, 300, 330, p.shape); // the line goes on under a second drawing and ends there
  mend(p, [95, 250, 145, 302]);
  mend(p, [295, 250, 350, 302]);
  for (const x of [105, 120, 135, 305, 325]) expect(p.ground.slice(299 * 640, 304 * 640).some((v, i) => v && i % 640 === x)).toBe(true);
  expect(p.ground.slice(0, 480 * 640).some((v, i) => v && i % 640 === 345)).toBe(false);
  const gap = blank();
  line(gap, 300, 20, 100);
  line(gap, 300, 140, 300);
  mend(gap, [95, 250, 145, 302]);
  expect(gap.ground[301 * 640 + 120]).toBe(0);
});
