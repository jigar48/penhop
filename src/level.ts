// Changes a player can make to a page, and packing a page into a link.
import { KINDS, type Box, type Kind, type Page, type Thing } from "./types.ts";

const each = (p: Page, [x0, y0, x1, y1]: Box, f: (i: number) => void) => {
  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(p.h, Math.ceil(y1)); y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(p.w, Math.ceil(x1)); x++) f(y * p.w + x);
};
export const wider = (b: Box, by = 3): Box => [b[0] - by, b[1] - by, b[2] + by, b[3] + by];
const copy = (p: Page): Page => ({ ...p, ground: p.ground.slice(), shape: p.shape.slice(), things: [...p.things] });
/** There is only one hero and one home, so a new one replaces the old one. */
const single = (list: Thing[], t: Thing) => list.filter((o) => o === t || o.kind !== t.kind || (t.kind !== "face" && t.kind !== "house"));

export function change(p: Page, i: number, kind: Kind): Page {
  const q = copy(p),
    t: Thing = { ...q.things[i]!, kind, sure: 1 };
  q.things[i] = t;
  q.things = single(q.things, t);
  return q;
}
/** Not a thing after all: it becomes ground to stand on, or just a picture. */
export function demote(p: Page, i: number, ground: boolean): Page {
  const q = copy(p),
    [t] = q.things.splice(i, 1);
  if (ground)
    each(q, wider(t!.box), (j) => {
      if (q.shape[j]) {
        q.ground[j] = 255;
        q.shape[j] = 0;
      }
    });
  return q;
}
/** Ink that lies completely inside the box belongs to the drawing in it. Ground lines that run through stay ground. */
export function claim(p: Page, box: Box) {
  const seen = new Set<number>();
  each(p, box, (i) => {
    if (!p.ground[i] || seen.has(i)) return;
    const part = [i];
    let out = false;
    seen.add(i);
    for (let n = 0; n < part.length; n++) {
      const c = part[n]!,
        x = c % p.w,
        y = (c - x) / p.w;
      if (x < box[0] || x >= box[2] || y < box[1] || y >= box[3]) {
        out = true;
        break;
      }
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx,
            Y = y + dy,
            j = Y * p.w + X;
          if (X >= 0 && Y >= 0 && X < p.w && Y < p.h && p.ground[j] && !seen.has(j)) {
            seen.add(j);
            part.push(j);
          }
        }
    }
    if (!out)
      for (const j of part) {
        p.ground[j] = 0;
        p.shape[j] = 255;
      }
  });
}
/** A drawing that touches the ground takes a bite out of the line under it. This gives the line back, but only where there really is ink. */
export function mend(p: Page, [x0, y0, x1, y1]: Box) {
  const from = Math.max(1, Math.floor(x0) - 5),
    to = Math.min(p.w - 2, Math.ceil(x1) + 5),
    high = Math.max(1, Math.floor(y1 - (y1 - y0) * 0.35 - 4)),
    low = Math.min(p.h - 3, Math.ceil(y1) + 7);
  /** The ground nearest to the feet of the drawing. */
  const top = (x: number) => {
    let best = -1;
    for (let y = high; y <= low; y++) if (p.ground[y * p.w + x] && !p.ground[(y - 1) * p.w + x] && (best < 0 || Math.abs(y - y1) < Math.abs(best - y1))) best = y;
    return best;
  };
  const inked = (x: number, y: number, by: number) => {
    for (let d = by; d >= -by; d--) if (p.shape[(y + d) * p.w + x] && y + d > 0 && y + d < p.h) return y + d;
    return -1;
  };
  const lay = (x: number, y: number) => {
    for (let t = 0; t < 3; t++) {
      p.ground[(y + t) * p.w + x] = 255;
      p.shape[(y + t) * p.w + x] = 0;
    }
  };
  const tops: number[] = [];
  for (let x = from; x <= to; x++) tops.push(top(x));
  for (let a = 0; a < tops.length; a++) {
    if (tops[a]! >= 0) continue;
    let b = a;
    while (b < tops.length && tops[b]! < 0) b++;
    const left = tops[a - 1] ?? -1,
      right = tops[b] ?? -1,
      n = b - a;
    if (left >= 0 && right >= 0) {
      const at = (k: number) => Math.round(left + ((right - left) * (k + 1)) / (n + 1));
      let ink = 0;
      for (let k = 0; k < n; k++) if (inked(from + a + k, at(k), 5) >= 0) ink++;
      if (ink >= n * 0.5) for (let k = 0; k < n; k++) lay(from + a + k, at(k));
    } else if (left >= 0 || right >= 0) {
      // The line ends under the drawing: follow the ink from the side that is known.
      let y = left >= 0 ? left : right,
        none = 0;
      const path: [number, number][] = [];
      for (let k = 0; k < n && none < 3; k++) {
        const x = from + (left >= 0 ? a + k : b - 1 - k),
          f = inked(x, y + 1, 2);
        if (f < 0) none++;
        else {
          none = 0;
          y = Math.max(y - 1, Math.min(y + 1, f - 1));
          path.push([x, y]);
        }
      }
      for (const [x, v] of path) lay(x, v);
    }
    a = b;
  }
}
/** Marks a drawing the AI missed. */
export function add(p: Page, box: Box, kind: Kind): Page {
  const q = copy(p),
    t: Thing = { kind, box, sure: 1 };
  claim(q, box);
  mend(q, box);
  q.things.push(t);
  q.things = single(q.things, t);
  return q;
}
export function ledges(p: Page, boxes: Box[]): Page {
  const q = copy(p);
  for (const b of boxes)
    each(q, b, (i) => {
      q.ground[i] = 255;
      q.shape[i] = 0;
    });
  return q;
}

async function pipe(b: Uint8Array<ArrayBuffer>, t: CompressionStream | DecompressionStream, most = 4e6): Promise<Uint8Array<ArrayBuffer>> {
  const r = new Blob([b]).stream().pipeThrough(t).getReader(),
    parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    n += value.length;
    if (n > most) {
      await r.cancel();
      throw new Error("too big");
    }
    parts.push(value);
  }
  const all = new Uint8Array(n);
  let at = 0;
  for (const x of parts) {
    all.set(x, at);
    at += x.length;
  }
  return all;
}
/** Everything the game needs, small enough for a link: the ink as one bit per spot, stored as changes from the row above. */
export async function pack(p: Page): Promise<string> {
  const row = Math.ceil(p.w / 8),
    size = row * p.h,
    b = new Uint8Array(6 + p.things.length * 9 + size * 2),
    v = new DataView(b.buffer);
  b[0] = 1;
  v.setUint16(1, p.w);
  v.setUint16(3, p.h);
  b[5] = p.things.length;
  let at = 6;
  for (const t of p.things) {
    b[at++] = KINDS.indexOf(t.kind);
    for (const x of t.box) {
      v.setUint16(at, Math.round(x));
      at += 2;
    }
  }
  for (const m of [p.ground, p.shape]) {
    for (let y = p.h - 1; y >= 0; y--) for (let x = 0; x < p.w; x++) if (!!m[y * p.w + x] !== (y > 0 && !!m[(y - 1) * p.w + x])) b[at + y * row + (x >> 3)]! |= 128 >> (x & 7);
    at += size;
  }
  const z = await pipe(b, new CompressionStream("deflate-raw"));
  let s = "";
  for (const c of z) s += String.fromCharCode(c);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
/** Opens a link. Links come from other people, so every number is checked. Returns null when it is not a level. */
export async function unpack(s: string): Promise<Page | null> {
  try {
    if (!/^[\w-]{10,200000}$/.test(s)) return null;
    const b = await pipe(
        Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)),
        new DecompressionStream("deflate-raw"),
      ),
      v = new DataView(b.buffer),
      w = v.getUint16(1),
      h = v.getUint16(3),
      n = b[5]!,
      row = Math.ceil(w / 8),
      size = row * h;
    if (b[0] !== 1 || w < 50 || h < 50 || w > 640 || h > 640 || b.length !== 6 + n * 9 + size * 2) return null;
    const p: Page = { w, h, ground: new Uint8Array(w * h), shape: new Uint8Array(w * h), things: [] };
    let at = 6;
    for (let i = 0; i < n; i++, at += 9) {
      const kind = KINDS[b[at]!],
        box = [1, 3, 5, 7].map((o) => v.getUint16(at + o)) as Box;
      if (!kind || box[0] >= box[2] || box[1] >= box[3] || box[2] > w || box[3] > h) return null;
      p.things.push({ kind, box, sure: 1 });
    }
    for (const m of [p.ground, p.shape]) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = !!(b[at + y * row + (x >> 3)]! & (128 >> (x & 7))) !== (y > 0 && !!m[(y - 1) * w + x]) ? 255 : 0;
      at += size;
    }
    return p;
  } catch {
    return null;
  }
}
