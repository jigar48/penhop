// Asks the AI what each bit of ink is, and turns the answer into a page the game can use. Runs in the browser and in the tests.
import { LONG } from "../game/physics.ts";
import { claim, mend, wider } from "../level.ts";
import { KINDS, type Box, type Page, type Thing } from "../types.ts";
import { resize, type Even } from "./even.ts";

/** The AI sees pages of this size, lying down or standing up. */
export const SEES = [512, 384] as const;
export const SET = { keep: 0.3, sure: 0.55, ink: 0.16, same: 0.35 };
export interface Raw {
  seg: Float32Array;
  heat: Float32Array;
  box: Float32Array;
}
export type Run = (input: Float32Array, w: number, h: number) => Promise<Raw>;

const area = (b: Box) => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
export const overlap = (a: Box, b: Box) => area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]);

/** Middles that stand out, each with its box. Two boxes on the same drawing: the surer one stays. */
export function things(raw: Raw, w: number, h: number, set = SET): Thing[] {
  const W = w / 4,
    H = h / 4,
    n = W * H,
    found: Thing[] = [];
  for (let k = 0; k < KINDS.length; k++)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const v = raw.heat[k * n + y * W + x]!,
          p = 1 / (1 + Math.exp(-v));
        if (p < set.keep) continue;
        let peak = true;
        for (let dy = -1; dy <= 1 && peak; dy++)
          for (let dx = -1; dx <= 1; dx++)
            if (y + dy >= 0 && y + dy < H && x + dx >= 0 && x + dx < W && raw.heat[k * n + (y + dy) * W + x + dx]! > v) {
              peak = false;
              break;
            }
        if (!peak) continue;
        const b = [0, 1, 2, 3].map((c) => raw.box[c * n + y * W + x]! * 8),
          box: Box = [(x + 0.5 - b[0]!) * 4, (y + 0.5 - b[1]!) * 4, (x + 0.5 + b[2]!) * 4, (y + 0.5 + b[3]!) * 4];
        if (box[2] - box[0] > 5 && box[3] - box[1] > 5) found.push({ kind: KINDS[k]!, box, sure: p });
      }
  found.sort((a, b) => b.sure - a.sure);
  const kept: Thing[] = [];
  for (const t of found)
    if (
      !kept.some((o) => {
        const i = overlap(o.box, t.box);
        return i / (area(o.box) + area(t.box) - i) > set.same || i / Math.min(area(o.box), area(t.box)) > 0.7;
      })
    )
      kept.push(t);
  return kept;
}

export async function read(e: Even, run: Run, set = SET): Promise<Page> {
  const tall = e.h > e.w,
    [W, H] = tall ? [SEES[1], SEES[0]] : SEES,
    s = Math.min(W / e.w, H / e.h),
    w = Math.round(e.w * s),
    h = Math.round(e.h * s),
    small = resize(e.ink, e.w, e.h, w, h),
    input = new Float32Array(W * H);
  for (let y = 0; y < h; y++) input.set(small.subarray(y * w, y * w + w), y * W);
  const raw = await run(input, W, H),
    big = LONG / Math.max(e.w, e.h),
    pw = Math.round(e.w * big),
    ph = Math.round(e.h * big),
    up = big / s,
    ink = resize(e.ink, e.w, e.h, pw, ph),
    hw = W / 2,
    hh = H / 2,
    n = hw * hh,
    page: Page = { w: pw, h: ph, ground: new Uint8Array(pw * ph), shape: new Uint8Array(pw * ph), things: [] };
  for (let y = 0; y < ph; y++)
    for (let x = 0; x < pw; x++) {
      if (ink[y * pw + x]! < set.ink) continue;
      // Look at the four nearest answers, so edges come out smooth.
      const fx = Math.max(0, Math.min(hw - 1.001, (x + 0.5) / up / 2 - 0.5)),
        fy = Math.max(0, Math.min(hh - 1.001, (y + 0.5) / up / 2 - 0.5)),
        x0 = Math.floor(fx),
        y0 = Math.floor(fy),
        a = fx - x0,
        b = fy - y0;
      const at = (c: number) => {
        const o = c * n + y0 * hw + x0;
        return (raw.seg[o]! * (1 - a) + raw.seg[o + 1]! * a) * (1 - b) + (raw.seg[o + hw]! * (1 - a) + raw.seg[o + hw + 1]! * a) * b;
      };
      const paper = at(0),
        ground = at(1),
        shape = at(2);
      if (Math.max(ground, shape) > paper) (ground >= shape ? page.ground : page.shape)[y * pw + x] = 255;
    }
  page.things = things(raw, W, H, set).map((t) => ({ ...t, box: t.box.map((v, i) => Math.max(0, Math.min(i % 2 ? ph : pw, v * up))) as Box }));
  // Only one hero and one home: the surest of each.
  for (const kind of ["face", "house"] as const) {
    const [, ...more] = page.things.filter((t) => t.kind === kind);
    page.things = page.things.filter((t) => !more.includes(t));
  }
  for (const t of page.things) claim(page, wider(t.box, 4));
  for (const t of page.things) mend(page, t.box);
  return page;
}
