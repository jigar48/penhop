// Turns a photo of paper into clean ink: evens out light and shadow, and keeps how dark each spot is next to the paper around it.
export interface Even {
  w: number;
  h: number;
  /** Ink at each spot, 0 to 1. */
  ink: Float32Array;
  /** The drawing without its paper: the pen's own colours on a clear background. */
  rgba: Uint8ClampedArray<ArrayBuffer>;
}

/** The highest value (or the average) in a window, first along rows, then along columns. */
function sweep(a: Float32Array, w: number, h: number, r: number, mean: boolean): Float32Array {
  const pass = (from: Float32Array, n: number, lines: number, near: number, far: number) => {
    const to = new Float32Array(from.length);
    for (let l = 0; l < lines; l++)
      for (let i = 0; i < n; i++) {
        let v = 0;
        for (let d = -r; d <= r; d++) {
          let j = i + d;
          if (j < 0) j = Math.min(n - 1, -j);
          else if (j >= n) j = Math.max(0, 2 * n - 2 - j);
          const x = from[l * far + j * near]!;
          v = mean ? v + x : Math.max(v, x);
        }
        to[l * far + i * near] = mean ? v / (2 * r + 1) : v;
      }
    return to;
  };
  return pass(pass(a, w, h, 1, w), h, w, w, 1);
}

/** Smooth resize for one channel. Shrinking averages all the pixels it covers. */
export function resize(a: Float32Array, w: number, h: number, W: number, H: number): Float32Array {
  const line = (n: number, N: number) =>
    Array.from({ length: N }, (_, i) => {
      const s = n / N;
      if (s > 1) {
        const from = i * s,
          to = Math.min(n, from + s),
          l: [number, number][] = [];
        for (let j = Math.floor(from); j < to - 1e-6; j++) l.push([j, (Math.min(j + 1, to) - Math.max(j, from)) / (to - from)]);
        return l;
      }
      const c = Math.max(0, Math.min(n - 1, (i + 0.5) * s - 0.5)),
        j = Math.min(n - 1, Math.floor(c)),
        k = Math.min(n - 1, j + 1);
      return [
        [j, 1 - (c - j)],
        [k, c - j],
      ] as [number, number][];
    });
  const X = line(w, W),
    Y = line(h, H),
    mid = new Float32Array(W * h),
    out = new Float32Array(W * H);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < W; x++) {
      let v = 0;
      for (const [j, f] of X[x]!) v += a[y * w + j]! * f;
      mid[y * W + x] = v;
    }
  for (let y = 0; y < H; y++) for (const [j, f] of Y[y]!) for (let x = 0; x < W; x++) out[y * W + x]! += mid[j * W + x]! * f;
  return out;
}

export function even(px: Uint8ClampedArray, w: number, h: number): Even {
  const n = w * h,
    grey = new Float32Array(n);
  for (let i = 0; i < n; i++) grey[i] = px[i * 4]! * 0.299 + px[i * 4 + 1]! * 0.587 + px[i * 4 + 2]! * 0.114;
  const sw = w >> 2,
    sh = h >> 2,
    paper = (a: Float32Array) => resize(sweep(sweep(resize(a, w, h, sw, sh), sw, sh, 4, false), sw, sh, 7, true), sw, sh, w, h),
    light = paper(grey),
    ink = new Float32Array(n),
    rgba = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) ink[i] = Math.min(1, Math.max(0, (1 - grey[i]! / Math.max(8, light[i]!)) * 1.6));
  for (let c = 0; c < 3; c++) {
    const one = new Float32Array(n);
    for (let i = 0; i < n; i++) one[i] = px[i * 4 + c]!;
    const p = paper(one);
    for (let i = 0; i < n; i++) {
      // Take the paper's share out of the colour, so thin strokes keep the colour of the pen.
      const a = Math.max(0.35, Math.min(1, ink[i]! / 1.3)),
        v = Math.min(1, one[i]! / Math.max(8, p[i]!));
      rgba[i * 4 + c] = ((v - (1 - a)) / a) * 215;
    }
  }
  for (let i = 0; i < n; i++) rgba[i * 4 + 3] = Math.min(1, Math.max(0, (ink[i]! - 0.12) * 1.9)) * 255;
  return { w, h, ink, rgba };
}
