// The rules of the game. The player, the level checker and "show me" all use exactly these, 60 steps a second.
import type { Box, Page } from "../types.ts";

/** Sizes are for a page 640 pixels long. */
export const LONG = 640;
export const RULES = { half: 9, tall: 20, run: 2.5, push: 0.4, fall: 0.34, top: 8, jump: 8.2, bounce: 11.8, climb: 11, late: 6 };
const INK = 110;

export interface World {
  w: number;
  h: number;
  solid: Uint8Array;
  start: [number, number];
  home: Box | null;
  stars: Box[];
  spikes: Box[];
  springs: Box[];
}
export interface Hero {
  /** Middle of the feet. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  on: boolean;
  /** Steps since the hero last stood on something. */
  air: number;
  /** Falling through the ledge it stood on, until its feet are below this. */
  through: number;
}
export interface Keys {
  dir: -1 | 0 | 1;
  jump: boolean;
  down: boolean;
}
export type Event = "" | "jump" | "bounce" | "land" | "ouch" | "home";

const inner = ([a, b, c, d]: Box, by: number): Box => [a + (c - a) * by, b + (d - b) * by, c - (c - a) * by, d - (d - b) * by];

export function world(p: Page): World {
  const solid = new Uint8Array(p.w * p.h);
  for (let i = 0; i < solid.length; i++) solid[i] = p.ground[i]! >= INK ? 1 : 0;
  const all = (k: string) => p.things.filter((t) => t.kind === k).sort((a, b) => b.sure - a.sure),
    face = all("face")[0]?.box,
    houses = all("house");
  return {
    w: p.w,
    h: p.h,
    solid,
    start: face ? stand(solid, p, face) : [RULES.half * 3, RULES.tall * 2],
    home: houses[0]?.box ?? null,
    stars: all("star").map((t) => t.box),
    spikes: all("zigzag").map((t) => inner(t.box, 0.16)),
    springs: all("mushroom").map((t) => t.box),
  };
}
/** The hero starts on the line its face touches, also when the face is drawn a little across it. */
function stand(solid: Uint8Array, p: Page, [x0, y0, x1, y1]: Box): [number, number] {
  const x = Math.min(p.w - RULES.half, Math.max(RULES.half, (x0 + x1) / 2)),
    c = Math.round(x);
  for (let y = Math.max(1, Math.floor(y1 - (y1 - y0) * 0.35)); y < Math.min(p.h, y1); y++) if (solid[y * p.w + c] && !solid[(y - 1) * p.w + c]) return [x, y - 1];
  return [x, y1 - 2];
}
export const born = (w: World): Hero => ({ x: w.start[0], y: w.start[1], vx: 0, vy: 0, on: false, air: 99, through: -1 });

/** The top of a line near `y`, looking from `up` above to `down` below. The highest one wins. Returns -1 when there is none. */
function top(w: World, x: number, y: number, up: number, down: number): number {
  const c = Math.round(x);
  if (c < 0 || c >= w.w) return -1;
  for (let r = Math.max(1, Math.floor(y - up)); r <= Math.min(w.h - 1, Math.floor(y + down)); r++) if (w.solid[r * w.w + c] && !w.solid[(r - 1) * w.w + c]) return r;
  return -1;
}
/** Feet are 7 wide, so the hero does not drop through a tiny gap in a pen line. */
function floor(w: World, x: number, y: number, up: number, down: number): number {
  let best = -1;
  for (const dx of [0, -3, 3]) {
    const t = top(w, x + dx, y, up, down);
    if (t >= 0 && (best < 0 || t < best)) best = t;
    if (dx === 0 && t >= 0) return t;
  }
  return best;
}
export const body = (h: Hero): Box => [h.x - RULES.half, h.y - RULES.tall, h.x + RULES.half, h.y];
export const touch = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** One step of the game. Lines are ledges: you can jump up through them and stand on them. */
export function step(w: World, h: Hero, k: Keys): Event {
  let e: Event = "";
  const want = k.dir * RULES.run;
  h.vx += Math.max(-RULES.push, Math.min(RULES.push, want - h.vx));
  h.x = Math.max(RULES.half, Math.min(w.w - RULES.half, h.x + h.vx));
  if (k.down && h.on) {
    h.through = h.y + RULES.climb + 2;
    h.on = false;
    h.air = 99;
  }
  if (k.jump && h.air <= RULES.late) {
    h.vy = -RULES.jump;
    h.on = false;
    h.air = 99;
    e = "jump";
  }
  if (h.on) {
    const f = floor(w, h.x, h.y, RULES.climb, RULES.climb);
    if (f >= 0) h.y = f;
    else {
      h.on = false;
      h.vy = 0;
    }
  }
  if (!h.on) {
    h.air++;
    h.vy = Math.min(RULES.top, h.vy + RULES.fall);
    const from = h.y;
    h.y += h.vy;
    if (h.through >= 0 && h.y > h.through) h.through = -1;
    if (h.vy > 0 && h.through < 0) {
      const f = floor(w, h.x, from, 1, h.vy + 1);
      if (f >= 0) {
        h.y = f;
        h.vy = 0;
        h.on = true;
        e = "land";
      }
    }
  }
  if (h.on) h.air = 0;
  const b = body(h);
  if (h.y > w.h + RULES.tall * 2 || w.spikes.some((s) => touch(b, s))) return "ouch";
  if (h.vy >= 0)
    for (const s of w.springs)
      if (h.x > s[0] - 4 && h.x < s[2] + 4 && h.y >= s[1] && h.y <= s[3] + 3) {
        h.vy = -RULES.bounce;
        h.on = false;
        h.air = 99;
        h.through = -1;
        return "bounce";
      }
  if (w.home && touch(b, inner(w.home, 0.2))) return "home";
  return e;
}
