// Compares what the app read with the right answers.
import { world } from "../src/game/physics.ts";
import { solve } from "../src/game/solve.ts";
import { overlap } from "../src/read/read.ts";
import type { Box, Kind, Page } from "../src/types.ts";

export interface Truth {
  file: string;
  mood: string;
  things: { kind: Kind; box: Box }[];
  page: Page;
}
export interface Row {
  file: string;
  mood: string;
  kinds: Record<string, [number, number]>;
  true: number;
  found: number;
  mixed: string[];
  invented: string[];
  groundTrue: number;
  groundFound: number;
  groundSaid: number;
  groundRight: number;
  verdict: "" | "same" | "different";
  right: boolean;
}

const area = (b: Box) => (b[2] - b[0]) * (b[3] - b[1]);
export const iou = (a: Box, b: Box) => {
  const i = overlap(a, b);
  return i / (area(a) + area(b) - i);
};
function grow(m: Uint8Array, w: number, h: number, r: number) {
  const o = new Uint8Array(m.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (m[y * w + x]) for (let Y = Math.max(0, y - r); Y <= Math.min(h - 1, y + r); Y++) o.fill(1, Y * w + Math.max(0, x - r), Y * w + Math.min(w - 1, x + r) + 1);
  return o;
}
function cover(a: Uint8Array, b: Uint8Array, w: number, h: number): [number, number] {
  const g = grow(b, w, h, 3);
  let n = 0,
    k = 0;
  for (let i = 0; i < a.length; i++)
    if (a[i]) {
      n++;
      if (g[i]) k++;
    }
  return [n, k];
}

export function score(t: Truth, got: Page): Row {
  const pairs = t.things
      .flatMap((a, i) => got.things.map((b, j) => ({ i, j, v: iou(a.box, b.box) })))
      .filter((p) => p.v >= 0.5)
      .sort((a, b) => b.v - a.v),
    A = new Set<number>(),
    B = new Set<number>(),
    kinds: Row["kinds"] = {},
    mixed: string[] = [];
  let found = 0;
  for (const a of t.things) (kinds[a.kind] ??= [0, 0])[0]++;
  for (const { i, j } of pairs) {
    if (A.has(i) || B.has(j)) continue;
    A.add(i);
    B.add(j);
    const a = t.things[i]!.kind,
      b = got.things[j]!.kind;
    if (a === b) {
      found++;
      kinds[a]![1]++;
    } else mixed.push(`${a} as ${b}`);
  }
  const invented = got.things.filter((_, j) => !B.has(j)).map((b) => b.kind),
    { w, h } = t.page,
    [groundTrue, groundFound] = cover(t.page.ground, got.ground, w, h),
    [groundSaid, groundRight] = cover(got.ground, t.page.ground, w, h);
  const both = (["face", "house"] as Kind[]).every((k) => t.things.some((a) => a.kind === k)),
    can = (p: Page) => p.things.some((a) => a.kind === "face") && !!solve(world(p)).way;
  return {
    file: t.file,
    mood: t.mood,
    kinds,
    true: t.things.length,
    found,
    mixed,
    invented,
    groundTrue,
    groundFound,
    groundSaid,
    groundRight,
    verdict: both ? (can(t.page) === can(got) ? "same" : "different") : "",
    right: found === t.things.length && !mixed.length && !invented.length,
  };
}
export function total(rows: Row[]) {
  const s = (f: (r: Row) => number) => rows.reduce((a, r) => a + f(r), 0),
    pages = rows.length,
    judged = rows.filter((r) => r.verdict),
    kinds: Row["kinds"] = {},
    mix: Record<string, number> = {},
    inv: Record<string, number> = {};
  for (const r of rows) {
    for (const [k, [a, b]] of Object.entries(r.kinds)) {
      const t = (kinds[k] ??= [0, 0]);
      t[0] += a;
      t[1] += b;
    }
    for (const m of r.mixed) mix[m] = (mix[m] ?? 0) + 1;
    for (const m of r.invented) inv[m] = (inv[m] ?? 0) + 1;
  }
  return {
    pages,
    shapes: s((r) => r.true),
    found: s((r) => r.found),
    mixed: s((r) => r.mixed.length),
    invented: s((r) => r.invented.length),
    missed: s((r) => r.true - r.found - r.mixed.length),
    right: rows.filter((r) => r.right).length,
    groundSeen:
      s((r) => r.groundFound) /
      Math.max(
        1,
        s((r) => r.groundTrue),
      ),
    groundTrue:
      s((r) => r.groundRight) /
      Math.max(
        1,
        s((r) => r.groundSaid),
      ),
    judged: judged.length,
    same: judged.filter((r) => r.verdict === "same").length,
    kinds,
    mix,
    inv,
  };
}
