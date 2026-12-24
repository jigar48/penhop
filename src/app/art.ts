// Cuts the player's own drawing into the pieces that move in the game.
import { wider } from "../level.ts";
import type { Box, Page } from "../types.ts";

export interface Ink {
  rgba: Uint8ClampedArray<ArrayBuffer>;
  w: number;
  h: number;
}
export interface Art {
  base: HTMLCanvasElement;
  bits: { pic: HTMLCanvasElement; box: Box }[];
  z: number;
}
export const INK = "#1d2b7a";

export function sheet(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext("2d", { willReadFrequently: true })!];
}
function stencil(p: Page, m: Uint8Array, grow = 0): HTMLCanvasElement {
  const [c, x] = sheet(p.w, p.h),
    d = x.createImageData(p.w, p.h);
  for (let i = 0; i < m.length; i++)
    if (m[i])
      for (let dy = -grow; dy <= grow; dy++)
        for (let dx = -grow; dx <= grow; dx++) {
          const j = i + dy * p.w + dx;
          if (j >= 0 && j < m.length) d.data[j * 4 + 3] = 255;
        }
  x.putImageData(d, 0, 0);
  return c;
}
/** `ink` is the evened photo. A level opened from a link has none, so its lines are inked again in blue. */
export function art(p: Page, ink: Ink | null): Art {
  const z = 2,
    [all, a] = sheet(p.w * z, p.h * z);
  a.imageSmoothingQuality = "high";
  if (ink) {
    const [c, x] = sheet(ink.w, ink.h);
    x.putImageData(new ImageData(ink.rgba, ink.w, ink.h), 0, 0);
    a.drawImage(c, 0, 0, all.width, all.height);
    // Shadows, ruled lines and the table are not part of the level.
    a.globalCompositeOperation = "destination-in";
    a.filter = "blur(1.5px)";
    a.drawImage(
      stencil(
        p,
        p.ground.map((v, i) => v | p.shape[i]!),
        2,
      ),
      0,
      0,
      all.width,
      all.height,
    );
    a.filter = "none";
    a.globalCompositeOperation = "source-over";
  } else {
    const both = p.ground.map((v, i) => v | p.shape[i]!);
    a.filter = "blur(0.8px)";
    a.drawImage(stencil(p, both), 0, 0, all.width, all.height);
    a.filter = "none";
    a.globalCompositeOperation = "source-in";
    a.fillStyle = INK;
    a.fillRect(0, 0, all.width, all.height);
    a.globalCompositeOperation = "source-over";
  }
  // Ledges added in the app are not in the photo, so the ground is drawn once more underneath.
  const [base, b] = sheet(all.width, all.height),
    shape = stencil(p, p.shape, 1);
  b.drawImage(stencil(p, p.ground), 0, 0, base.width, base.height);
  b.globalCompositeOperation = "source-in";
  b.fillStyle = INK;
  b.fillRect(0, 0, base.width, base.height);
  b.globalCompositeOperation = "source-over";
  b.globalAlpha = 1;
  b.drawImage(all, 0, 0);
  const bits = p.things.map((t) => {
    const box = wider(t.box, 4),
      w = box[2] - box[0],
      h = box[3] - box[1],
      [pic, x] = sheet(w * z, h * z);
    x.drawImage(all, -box[0] * z, -box[1] * z);
    x.globalCompositeOperation = "destination-in";
    x.drawImage(shape, -box[0] * z, -box[1] * z, p.w * z, p.h * z);
    const [hole, o] = sheet(w * z, h * z);
    o.drawImage(shape, -box[0] * z, -box[1] * z, p.w * z, p.h * z);
    b.globalCompositeOperation = "destination-out";
    b.drawImage(hole, box[0] * z, box[1] * z);
    return { pic, box };
  });
  return { base, bits, z };
}
