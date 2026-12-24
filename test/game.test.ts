import { expect, test } from "vitest";
import { born, RULES, step, world, type Keys } from "../src/game/physics.ts";
import { repair, solve } from "../src/game/solve.ts";
import type { Box, Kind, Page } from "../src/types.ts";

/** A page from simple parts: lines as [x0, y0, x1, y1] and things. */
function page(lines: Box[], things: [Kind, ...Box][] = []): Page {
  const w = 640,
    h = 480,
    ground = new Uint8Array(w * h);
  for (const [x0, y0, x1, y1] of lines)
    for (let x = x0; x <= x1; x++) for (let t = 0; t < 4; t++) ground[(Math.round(y0 + ((y1 - y0) * (x - x0)) / Math.max(1, x1 - x0)) + t) * w + x] = 255;
  return { w, h, ground, shape: new Uint8Array(w * h), things: things.map(([kind, ...box]) => ({ kind, box, sure: 1 })) };
}
const go = (p: Page, keys: Keys[]) => {
  const w = world(p),
    h = born(w),
    all = keys.map((k) => step(w, h, k));
  return { h, all };
};
const hold = (n: number, dir: Keys["dir"] = 0): Keys[] => Array.from({ length: n }, () => ({ dir, jump: false, down: false }));
const face: [Kind, ...Box] = ["face", 40, 270, 70, 300];

test("the hero lands on the line under it and stands on top", () => {
  const { h } = go(page([[20, 320, 300, 320]], [face]), hold(60));
  expect(h.on).toBe(true);
  expect(h.y).toBe(320);
});
test("it walks up and down a slope", () => {
  const { h } = go(page([[20, 320, 420, 240]], [face]), [...hold(30), ...hold(80, 1)]);
  expect(h.on).toBe(true);
  expect(h.y).toBeLessThan(295);
});
test("it can jump up through a ledge and stand on it", () => {
  const { h } = go(
    page(
      [
        [20, 320, 300, 320],
        [20, 260, 300, 260],
      ],
      [face],
    ),
    [...hold(1), { dir: 0, jump: false, down: true }, ...hold(60), { dir: 0, jump: true, down: false }, ...hold(80)],
  );
  expect(h.y).toBe(260);
});
test("falling off the page or touching a zigzag hurts", () => {
  expect(go(page([], [face]), hold(120)).all).toContain("ouch");
  expect(go(page([[20, 320, 300, 320]], [face, ["zigzag", 120, 295, 160, 320]]), [...hold(30), ...hold(60, 1)]).all).toContain("ouch");
});
test("a mushroom throws the hero higher than a jump", () => {
  const w = world(
      page(
        [[20, 320, 300, 320]],
        [
          ["face", 40, 200, 70, 230],
          ["mushroom", 40, 290, 70, 320],
        ],
      ),
    ),
    h = born(w);
  let top = 999,
    bounced = false;
  for (const k of hold(90)) {
    if (step(w, h, k) === "bounce") bounced = true;
    if (bounced) top = Math.min(top, h.y);
  }
  expect(bounced).toBe(true);
  expect(290 - top).toBeGreaterThan((RULES.jump ** 2 / (2 * RULES.fall)) * 1.3);
});
test("the checker finds a way, and playing its keys really reaches home", () => {
  const p = page(
      [
        [20, 320, 200, 320],
        [260, 280, 380, 280],
        [440, 230, 620, 230],
      ],
      [face, ["house", 560, 190, 600, 230], ["star", 300, 210, 330, 240], ["star", 300, 10, 330, 30], ["zigzag", 480, 208, 510, 230]],
    ),
    a = solve(world(p));
  expect(a.way).not.toBeNull();
  expect(go(p, a.way!).all.at(-1)).toBe("home");
  expect(go(p, a.way!).all).not.toContain("ouch");
  expect(a.stars).toEqual([true, false]);
});
test("a gap that is too wide is noticed, and ledges can fix it", () => {
  const p = page(
      [
        [20, 320, 120, 320],
        [500, 320, 620, 320],
      ],
      [face, ["house", 560, 280, 600, 320]],
    ),
    w = world(p);
  expect(solve(w).way).toBeNull();
  const r = repair(w)!;
  expect(r).not.toBeNull();
  expect(r.ledges.length).toBeLessThanOrEqual(5);
  const q = page([[20, 320, 120, 320], [500, 320, 620, 320], ...r.ledges.map((b): Box => [b[0], b[1], b[2] - 1, b[1]])], [face, ["house", 560, 280, 600, 320]]);
  expect(go(q, r.answer.way!).all.at(-1)).toBe("home");
});
