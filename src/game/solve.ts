// Plain code that plays the level by itself, to see whether home can be reached. It tries walks, jumps and drops from every place it gets to.
import { body, born, step, touch, type Hero, type Keys, type World } from "./physics.ts";
import type { Box } from "../types.ts";

export interface Answer {
  /** The keys, one per step, that lead home. Null when no way was found. */
  way: Keys[] | null;
  /** Which stars can be reached at all. */
  stars: boolean[];
  /** Every place the hero can stand. */
  spots: [number, number][];
}
interface Node {
  h: Hero;
  back: Node | null;
  keys: Keys[];
}
const key = (dir: number, jump = false, down = false): Keys => ({ dir: dir as Keys["dir"], jump, down });

/** What the hero can do next: how many steps to walk, or a jump that lets go of the arrow after some steps. */
const MOVES: { first: Keys; dir: number; hold: number; walk?: number }[] = [
  ...[-1, 1].map((d) => ({ first: key(d), dir: d, hold: 9999, walk: 7 })),
  ...[0, -1, 1].flatMap((d) => (d ? [9999, 24, 12, 5] : [0]).map((hold) => ({ first: key(d, true), dir: d, hold }))),
  ...[0, -1, 1].map((d) => ({ first: key(d, false, true), dir: d, hold: 9999 })),
];

export function solve(w: World, limit = 12000): Answer {
  const seen = new Set<number>(),
    stars = w.stars.map(() => false),
    spots: [number, number][] = [],
    first: Node = { h: born(w), back: null, keys: [] };
  let way: Keys[] | null = null;
  /** Plays until the hero stands still again. False when it is lost. */
  const settle = (n: Node, m: { first: Keys; dir: number; hold: number; walk?: number }): boolean => {
    for (let t = 0; t < 400; t++) {
      const k = t === 0 ? m.first : key(t < m.hold ? m.dir : 0);
      n.keys.push(k);
      const e = step(w, n.h, k);
      if (e === "ouch") return false;
      const b = body(n.h);
      w.stars.forEach((s, i) => (stars[i] ||= touch(b, s)));
      if (e === "home") {
        way ??= trace(n);
        return false;
      }
      if (n.h.on && t >= (m.walk ?? 1)) return true;
    }
    return false;
  };
  const trace = (n: Node): Keys[] => {
    const all: Keys[][] = [];
    for (let x: Node | null = n; x; x = x.back) all.push(x.keys);
    return all.reverse().flat();
  };
  const mark = ({ h }: Node) => {
    const id = (Math.round(h.x / 4) * 4096 + Math.round(h.y / 4)) * 3 + Math.sign(Math.round(h.vx)) + 1;
    if (seen.has(id)) return false;
    seen.add(id);
    spots.push([h.x, h.y]);
    return true;
  };
  if (!settle(first, { first: key(0), dir: 0, hold: 0 })) return { way, stars, spots };
  let line = [first];
  mark(first);
  for (let count = 0; line.length && count < limit;) {
    const next: Node[] = [];
    for (const n of line)
      for (const m of MOVES) {
        const to: Node = { h: { ...n.h }, back: n, keys: [] };
        count++;
        if (settle(to, m) && mark(to)) next.push(to);
      }
    line = next;
  }
  return { way, stars, spots };
}

/** When home cannot be reached: a few short ledges that make it possible, as few as it can find. Null when it finds none. */
export function repair(w: World, most = 5): { ledges: Box[]; answer: Answer } | null {
  if (!w.home) return null;
  const long = 44,
    now: World = { ...w, solid: w.solid.slice() },
    aim: [number, number] = [(w.home[0] + w.home[2]) / 2, w.home[3]],
    ledges: Box[] = [];
  for (let n = 0; n < most; n++) {
    const { spots } = solve(now);
    if (!spots.length) return null;
    const far = ([x, y]: [number, number]) => Math.hypot(x - aim[0], (y - aim[1]) * 1.3),
      [x, y] = spots.reduce((a, b) => (far(b) < far(a) ? b : a));
    let best: { box: Box; near: number; a: Answer } | null = null;
    for (const [dx, dy] of [
      [70, -40],
      [90, 0],
      [50, -70],
      [40, 45],
      [0, -70],
    ] as const)
      for (const side of dx ? [Math.sign(aim[0] - x) || 1, -(Math.sign(aim[0] - x) || 1)] : [1]) {
        const cx = Math.min(w.w - long / 2 - 2, Math.max(long / 2 + 2, x + dx * side)),
          cy = Math.min(w.h - 6, Math.max(40, y + dy)),
          box: Box = [Math.round(cx - long / 2), Math.round(cy), Math.round(cx + long / 2), Math.round(cy) + 4];
        const t: World = { ...now, solid: now.solid.slice() };
        fill(t, box);
        const a = solve(t, 5000);
        if (a.way) return { ledges: [...ledges, box], answer: a };
        const near = Math.min(...a.spots.map(far));
        if (!best || near < best.near) best = { box, near, a };
      }
    if (!best || best.near >= far([x, y]) - 4) return null;
    fill(now, best.box);
    ledges.push(best.box);
  }
  return null;
}
export function fill(w: { w: number; solid: Uint8Array }, [x0, y0, x1, y1]: Box) {
  for (let y = y0; y < y1; y++) for (let x = Math.max(0, x0); x < Math.min(w.w, x1); x++) w.solid[y * w.w + x] = 1;
}
