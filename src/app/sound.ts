// Small sounds, made on the spot. No sound files.
let ctx: AudioContext | undefined;
export const sound = { on: true };
const NOTES: Record<string, [from: number, to: number, long: number, type: OscillatorType][]> = {
  jump: [[300, 560, 0.12, "triangle"]],
  bounce: [[220, 880, 0.22, "sine"]],
  star: [
    [880, 880, 0.07, "triangle"],
    [1320, 1320, 0.14, "triangle"],
  ],
  ouch: [[260, 90, 0.28, "sawtooth"]],
  home: [
    [523, 523, 0.1, "triangle"],
    [659, 659, 0.1, "triangle"],
    [784, 784, 0.1, "triangle"],
    [1047, 1047, 0.3, "triangle"],
  ],
};
export function play(name: string) {
  const l = NOTES[name];
  if (!l || !sound.on) return;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  let t = ctx.currentTime;
  for (const [a, b, long, type] of l) {
    const o = ctx.createOscillator(),
      g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(a, t);
    o.frequency.exponentialRampToValueAtTime(b, t + long);
    g.gain.setValueAtTime(type === "sawtooth" ? 0.05 : 0.1, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + long + 0.06);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + long + 0.08);
    t += long;
  }
}
