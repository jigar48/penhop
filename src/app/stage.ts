// Draws the level and runs the game on it.
import { body, born, step, touch, world, type Hero, type Keys, type World } from "../game/physics.ts";
import type { Page } from "../types.ts";
import { INK, type Art } from "./art.ts";
import { play } from "./sound.ts";

export type Mode = "still" | "play" | "show";
export interface Score {
  stars: number;
  of: number;
  tries: number;
  seconds: number;
}
const still: Keys = { dir: 0, jump: false, down: false };

export class Stage {
  mode: Mode = "still";
  keys = { left: false, right: false, jump: false, down: false };
  onhome: (s: Score) => void = () => {};
  onscore: (s: Score) => void = () => {};
  onshown: () => void = () => {};
  silent = false;
  private page?: Page;
  private art?: Art;
  private world?: World;
  private hero?: Hero;
  private way: Keys[] = [];
  private at = 0;
  private got = new Set<number>();
  private pops: { x: number; y: number; t: number; colour: string }[] = [];
  private squash = new Map<number, number>();
  private hurt = 0;
  private face = 1;
  private steps = 0;
  private tries = 1;
  private left = 0;
  private last = 0;
  private cam = { x: 0, y: 0, s: 1 };
  private pressed = { jump: false, down: false };
  private canvas: HTMLCanvasElement;
  private follow: boolean;

  constructor(canvas: HTMLCanvasElement, follow = true) {
    this.canvas = canvas;
    this.follow = follow;
    new ResizeObserver(() => this.draw()).observe(canvas);
    const loop = (t: number) => {
      this.tick(t);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  set(page: Page, art: Art) {
    this.page = page;
    this.art = art;
    this.world = world(page);
    this.stop();
  }
  stop() {
    this.mode = "still";
    this.reset();
    this.draw();
  }
  private reset() {
    if (this.world) this.hero = born(this.world);
    this.got.clear();
    this.pops = [];
    this.steps = 0;
    this.tries = 1;
    this.hurt = 0;
    this.at = 0;
    this.left = 0;
    this.cam.s = 0;
    this.keys = { left: false, right: false, jump: false, down: false };
  }
  start() {
    this.reset();
    this.mode = "play";
    this.tell();
  }
  show(way: Keys[]) {
    this.reset();
    this.way = way;
    this.mode = "show";
  }
  press(k: keyof Stage["keys"], on: boolean) {
    if (on && !this.keys[k] && (k === "jump" || k === "down")) this.pressed[k] = true;
    this.keys[k] = on;
  }
  private score = (): Score => ({ stars: this.got.size, of: this.world?.stars.length ?? 0, tries: this.tries, seconds: this.steps / 60 });
  private tell() {
    this.onscore(this.score());
  }
  private say(s: string) {
    if (!this.silent) play(s);
  }

  private tick(t: number) {
    const dt = Math.min(100, t - this.last);
    this.last = t;
    if (this.mode === "still" || !this.world) return;
    this.left += dt;
    while (this.left >= 1000 / 60 && this.mode !== ("still" as Mode)) {
      this.left -= 1000 / 60;
      this.once();
    }
    this.draw(t);
  }
  private once() {
    const w = this.world!,
      h = this.hero!;
    this.steps++;
    this.pops = this.pops.filter((p) => ++p.t < 26);
    for (const [i, n] of this.squash) n > 0 ? this.squash.set(i, n - 1) : this.squash.delete(i);
    if (this.hurt) {
      if (--this.hurt === 0) {
        this.hero = born(w);
        this.tries++;
        this.tell();
      }
      return;
    }
    let k: Keys = still;
    if (this.mode === "show") k = this.way[this.at++] ?? still;
    else {
      k = { dir: (Number(this.keys.right) - Number(this.keys.left)) as Keys["dir"], jump: this.pressed.jump, down: this.pressed.down };
      if (h.air <= 6 || --this.wait <= 0) {
        this.pressed.jump = false;
        this.wait = 7;
      }
      this.pressed.down = false;
    }
    if (k.dir) this.face = k.dir;
    const before = h.y,
      e = step(w, h, k),
      b = body(h);
    if (e === "jump" || e === "bounce") this.say(e);
    if (e === "bounce")
      w.springs.forEach((s, i) => {
        if (h.x > s[0] - 4 && h.x < s[2] + 4 && before >= s[1] - 12 && h.y <= s[3] + 3) this.squash.set(i, 14);
      });
    w.stars.forEach((s, i) => {
      if (!this.got.has(i) && touch(b, s)) {
        this.got.add(i);
        this.say("star");
        this.pops.push({ x: (s[0] + s[2]) / 2, y: (s[1] + s[3]) / 2, t: 0, colour: "#ffb700" });
        this.tell();
      }
    });
    if (e === "ouch") {
      this.hurt = 38;
      this.say("ouch");
      this.pops.push({ x: h.x, y: Math.min(h.y - 10, w.h - 12), t: 0, colour: "#ff4b5c" });
    }
    if (e === "home" || (this.mode === "show" && this.at > this.way.length + 60)) {
      const s = this.score(),
        shown = this.mode === "show";
      this.mode = "still";
      if (!shown) this.say("home");
      this.draw();
      if (shown) this.onshown();
      else this.onhome(s);
    }
  }
  private wait = 7;

  /** Where a spot on the screen is on the page. */
  spot(cx: number, cy: number): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [(cx - r.left) / this.cam.s + this.cam.x, (cy - r.top) / this.cam.s + this.cam.y];
  }

  draw(t = 0) {
    const c = this.canvas,
      p = this.page,
      a = this.art,
      dpr = Math.min(2, devicePixelRatio || 1),
      W = c.clientWidth,
      H = c.clientHeight;
    if (!p || !a || !W || !H) return;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
      this.cam.s = 0;
    }
    const x = c.getContext("2d")!,
      fit = Math.min(W / p.w, H / p.h),
      on = this.mode !== "still",
      s = on && this.follow ? Math.max(fit, 0.95) : fit,
      h = this.hero!,
      w = this.world!;
    // On a small screen the view follows the hero.
    const place = (hero: number, view: number, page: number) => (page <= view ? (page - view) / 2 : Math.max(0, Math.min(page - view, hero - view / 2))),
      tx = place(h.x, W / s, p.w),
      ty = place(h.y - 10, H / s, p.h),
      snap = this.cam.s !== s;
    this.cam = { x: snap ? tx : this.cam.x + (tx - this.cam.x) * 0.14, y: snap ? ty : this.cam.y + (ty - this.cam.y) * 0.14, s };
    x.setTransform(dpr * s, 0, 0, dpr * s, -this.cam.x * dpr * s, -this.cam.y * dpr * s);
    x.fillStyle = "#dfe6fb";
    x.fillRect(this.cam.x, this.cam.y, W / s, H / s);
    x.fillStyle = "#fff";
    x.fillRect(0, 0, p.w, p.h);
    x.strokeStyle = "#e4ebfb";
    x.lineWidth = 1;
    x.beginPath();
    for (let i = 20; i < p.w; i += 20) {
      x.moveTo(i, 0);
      x.lineTo(i, p.h);
    }
    for (let i = 20; i < p.h; i += 20) {
      x.moveTo(0, i);
      x.lineTo(p.w, i);
    }
    x.stroke();
    x.drawImage(a.base, 0, 0, p.w, p.h);
    let star = 0,
      spring = 0;
    const list = p.things.map((q, i) => ({ q, i }));
    for (const { q, i } of list) {
      const { pic, box: b } = a.bits[i]!,
        bw = pic.width / a.z,
        bh = pic.height / a.z,
        n = q.kind === "star" ? star++ : q.kind === "mushroom" ? spring++ : 0;
      if (q.kind === "star" && this.got.has(n)) continue;
      if (q.kind === "face" && on) continue;
      x.save();
      x.translate(b[0] + bw / 2, b[1] + bh);
      if (on) {
        if (q.kind === "star") {
          x.translate(0, -bh / 2 + Math.sin(t / 320 + i) * 2);
          x.rotate(Math.sin(t / 500 + i * 2) * 0.16);
          x.translate(0, bh / 2);
        }
        if (q.kind === "zigzag") x.translate(Math.sin(t / 45 + i) * 0.7, 0);
        if (q.kind === "mushroom") {
          const k = (this.squash.get(n) ?? 0) / 14;
          x.scale(1 + k * 0.22, 1 - k * 0.32);
        }
      }
      x.drawImage(pic, -bw / 2, -bh, bw, bh);
      x.restore();
    }
    for (const o of this.pops) {
      x.strokeStyle = o.colour;
      x.lineWidth = 3;
      x.globalAlpha = 1 - o.t / 26;
      x.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = (i * Math.PI) / 4 + 0.3;
        x.moveTo(o.x + Math.cos(r) * (6 + o.t), o.y + Math.sin(r) * (6 + o.t));
        x.lineTo(o.x + Math.cos(r) * (12 + o.t * 1.5), o.y + Math.sin(r) * (12 + o.t * 1.5));
      }
      x.stroke();
      x.globalAlpha = 1;
    }
    if (on && !this.hurt) {
      const i = p.things.findIndex((q) => q.kind === "face"),
        bit = a.bits[i],
        run = Math.abs(h.vx) > 0.4 && h.on,
        f = this.steps * 0.45;
      x.save();
      x.translate(h.x, h.y);
      x.strokeStyle = INK;
      x.lineWidth = 2;
      x.lineCap = "round";
      x.beginPath();
      for (const d of [-1, 1]) {
        const sw = run ? Math.sin(f + (d > 0 ? Math.PI : 0)) * 4 : h.on ? 0 : d * 2;
        x.moveTo(d * 3.5, -7);
        x.lineTo(d * 3.5 + sw, h.on ? 0 : -1);
        x.lineTo(d * 3.5 + sw + this.face * 2.5, h.on ? 0 : -1);
      }
      x.stroke();
      x.translate(0, -6 - (run ? Math.abs(Math.sin(f)) * 1.5 : 0));
      x.rotate(this.face * (run ? 0.08 : 0));
      if (bit) {
        const k = 25 / Math.max(bit.pic.height, bit.pic.width * 0.85),
          iw = bit.pic.width * k,
          ih = bit.pic.height * k;
        x.imageSmoothingQuality = "high";
        x.fillStyle = "#ffd84d";
        x.globalAlpha = 0.85;
        x.beginPath();
        x.ellipse(0, -ih / 2, iw * 0.42, ih * 0.42, 0, 0, 7);
        x.fill();
        x.globalAlpha = 1;
        for (let n = 0; n < 2; n++) x.drawImage(bit.pic, -iw / 2, -ih, iw, ih);
      } else {
        x.fillStyle = "#ffd84d";
        x.beginPath();
        x.arc(0, -9, 9, 0, 7);
        x.fill();
        x.stroke();
      }
      x.restore();
    }
    c.dataset.mode = this.mode;
    c.dataset.hero = `${h.x.toFixed(0)} ${h.y.toFixed(0)}`;
    c.dataset.stars = String(this.got.size);
    void w;
  }
}
