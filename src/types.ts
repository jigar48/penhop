/** What a drawing can mean. Every other line is ground. */
export const KINDS = ["face", "house", "star", "zigzag", "mushroom"] as const;
export type Kind = (typeof KINDS)[number];
export type Box = [x0: number, y0: number, x1: number, y1: number];
export interface Thing {
  kind: Kind;
  box: Box;
  /** How sure the AI is, 0 to 1. Things placed by hand are 1. */
  sure: number;
}
/** One page. `ground` and `shape` say how much ink is at each spot, 0 to 255. The game uses the same measure: one step is one pixel of the page. */
export interface Page {
  w: number;
  h: number;
  ground: Uint8Array;
  shape: Uint8Array;
  things: Thing[];
}
