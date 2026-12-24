// Records the product video from the real app.   npm run build && node video/make.mjs   (add --cards for the opening, closing and thumbnail only)
// Needs ffmpeg. Writes docs/penhop-demo.mp4, docs/thumbnail.png, docs/demo.gif and public/share.png.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { kinds, link, read, start, visit } from "../e2e/recorder.mjs";
import { STORY } from "./story.mjs";

const here = fileURLToPath(new URL(".", import.meta.url)),
  root = join(here, ".."),
  work = mkdtempSync(join(tmpdir(), "penhop-video-"));
const K = 4 / 3,
  FPS = 30,
  INTRO = 5.5,
  OUTRO = 9,
  ffmpeg = process.env.FFMPEG_PATH ?? "ffmpeg";
const run = (args) => new Promise((ok, bad) => spawn(ffmpeg, ["-v", "error", "-y", ...args], { stdio: "inherit" }).on("exit", (c) => (c === 0 ? ok() : bad(new Error("ffmpeg failed")))));
const X264 = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(FPS)];
const report = join(root, "reports/sealed.json");
if (!existsSync(report)) throw new Error("The closing shows the measured result. Run the sealed test first.");
const t = JSON.parse(readFileSync(report, "utf8")).all;
const s = await start(4290, { args: [`--force-device-scale-factor=${K}`] }),
  { browser } = s;
const check = (ok, why) => {
  if (!ok) throw new Error(`The caption would be untrue: ${why}`);
};

try {
  mkdirSync(join(root, "docs"), { recursive: true });
  const seconds = process.argv.includes("--cards") ? 0 : await recordApp();
  const [intro, outro] = await Promise.all([card("intro", INTRO), card("outro", OUTRO), thumbnail()]);
  if (seconds) await assemble(intro, outro, seconds);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
process.exit(0);

async function cards(width, height, deviceScaleFactor) {
  const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor })).newPage();
  await p.goto(pathToFileURL(join(here, "cards.html")).href);
  await p.evaluate(() => document.fonts.load("600 20px O"));
  await p.evaluate((w) => window.words(w), {
    big: `${t.found.toLocaleString("en")} of ${t.shapes.toLocaleString("en")}`,
    line: `drawn shapes read right, on ${t.pages} test pages it had never seen. ${t.missed} missed, ${t.mixed} mixed up, ${t.invented} invented.`,
    small: `${t.right} of ${t.pages} pages were fully right. The sketches are by real people; the pages and photos were made by a computer. Real photos can be harder.`,
    by: "Built by Jigar Prajapati",
    link: "jigar48.github.io/automatewithjigar",
  });
  return p;
}

async function thumbnail() {
  const p = await cards(1920, 1080, 1);
  await p.evaluate(() => window.seek("thumb", 0));
  await p.screenshot({ path: join(root, "docs/thumbnail.png") });
  await run(["-i", join(root, "docs/thumbnail.png"), "-vf", "scale=1200:-2:flags=lanczos,crop=1200:630", join(root, "public/share.png")]);
}

async function card(kind, seconds) {
  const p = await cards(1920, 1080, 1),
    dir = join(work, kind);
  mkdirSync(dir);
  for (let i = 0; i < seconds * FPS; i++) {
    await p.evaluate(([k, at]) => window.seek(k, at), [kind, i / FPS]);
    await p.screenshot({ path: join(dir, `${String(i).padStart(4, "0")}.jpg`), type: "jpeg", quality: 95 });
  }
  await run(["-framerate", String(FPS), "-i", join(dir, "%04d.jpg"), ...X264, `${dir}.mp4`]);
  return { file: `${dir}.mp4`, seconds };
}

async function recordApp() {
  const strip = await cards(1440, 90, K),
    ctx = await browser.newContext({ viewport: { width: 1440, height: 720 }, deviceScaleFactor: K, permissions: ["clipboard-read", "clipboard-write"] });
  await ctx.addInitScript(() =>
    addEventListener("DOMContentLoaded", () => {
      const c = document.createElement("div");
      c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2l15 11-7 1 4 7-3 1.500-4-7-5 5z" fill="#d92742" stroke="#fff" stroke-width="1.500"/></svg>';
      Object.assign(c.style, { position: "fixed", left: "900px", top: "430px", zIndex: 999, pointerEvents: "none" });
      document.body.append(c);
      addEventListener("mousemove", (e) => Object.assign(c.style, { left: `${e.clientX - 4}px`, top: `${e.clientY - 2}px` }), true);
    }),
  );
  const p = await visit(ctx, s.home),
    sleep = (ms) => p.waitForTimeout(ms);
  p.setDefaultTimeout(60_000);
  await p.waitForLoadState("networkidle");
  await sleep(1500);

  const frames = [],
    caps = [],
    at = {},
    now = () => Date.now() / 1000;
  const cdp = await ctx.newCDPSession(p);
  cdp.on("Page.screencastFrame", (f) => {
    const name = `f${String(frames.length).padStart(5, "0")}.jpg`;
    writeFileSync(join(work, name), Buffer.from(f.data, "base64"));
    frames.push([f.metadata.timestamp, name]);
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  let x = 900,
    y = 430;
  const say = async (text) => {
    const name = `c${String(caps.length).padStart(2, "0")}.png`;
    await strip.evaluate((c) => window.caption(c), text);
    await strip.screenshot({ path: join(work, name) });
    caps.push([now(), name]);
  };
  const glide = async (tx, ty, steps = 26) => {
    const [fx, fy] = [x, y];
    for (let i = 1; i <= steps; i++) {
      const k = i / steps,
        e = k * k * (3 - 2 * k);
      await p.mouse.move(fx + (tx - fx) * e, fy + (ty - fy) * e);
      await sleep(14);
    }
    [x, y] = [tx, ty];
  };
  const go = async (loc) => {
    await loc.scrollIntoViewIfNeeded();
    const r = await loc.boundingBox();
    await glide(r.x + Math.min(r.width / 2, 120), r.y + r.height / 2);
  };
  const click = async (loc) => {
    await go(loc);
    await sleep(180);
    await p.mouse.down();
    await p.mouse.up();
  };

  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 95, maxWidth: 1920, maxHeight: 960 });
  await STORY.play({ p, say, sleep, glide, go, click, kinds: () => kinds(p), link: () => link(p), read: (act) => read(p, act), check, at, now });
  at.end = now();

  // The recorder's own list of every request so far.
  check(!s.leaks().length, JSON.stringify(s.leaks()));
  const mine = s.seen.filter((r) => r.url.startsWith(s.home)),
    data = {
      total: s.seen.length,
      outside: s.seen.length - mine.length,
      posts: s.seen.filter((r) => r.method !== "GET").length,
      body: s.seen.reduce((n, r) => n + r.body, 0),
      rows: mine
        .map((r) => ({ ...r, path: r.url.slice(s.home.length - 1) }))
        .filter((r, i, a) => /\.(onnx|wasm|jpg|js|json)$|^\/$/.test(r.path) && a.findIndex((o) => o.path === r.path) === i)
        .slice(-9),
    };
  const cover = await cards(1440, 720, K);
  await cover.evaluate((d) => window.net(d), data);
  const png = await cover.screenshot();
  await p.evaluate((b64) => {
    const i = new Image();
    i.src = `data:image/png;base64,${b64}`;
    i.style.cssText = "position:fixed;inset:0;width:1440px;height:720px;z-index:99";
    document.body.append(i);
    return i.decode();
  }, png.toString("base64"));
  await say(`${data.total} requests, all to load the app itself. The pictures went nowhere`);
  await sleep(5000);
  await cdp.send("Page.stopScreencast");

  const end = now(),
    t0 = frames[0][0];
  const list = (a) => `${a.map(([when, n], i) => `file '${n}'\nduration ${Math.max(0.001, (a[i + 1]?.[0] ?? end) - Math.max(when, t0)).toFixed(4)}`).join("\n")}\nfile '${a.at(-1)[1]}'\n`;
  writeFileSync(join(work, "frames.txt"), list(frames));
  writeFileSync(join(work, "caps.txt"), list(caps));
  await run(["-f", "concat", "-i", join(work, "frames.txt"), "-f", "concat", "-i", join(work, "caps.txt"), "-filter_complex",
    `[0:v]fps=${FPS},scale=1920:960,setsar=1[a];[1:v]fps=${FPS},scale=1920:120,setsar=1[b];[a][b]vstack`, "-t", String(end - t0), ...X264, join(work, "app.mp4")]);
  // The moving preview for the README: from the page to the game.
  await run(["-ss", String(at.a - t0), "-t", String(at.b - at.a), "-i", join(work, "app.mp4"), "-vf",
    "setpts=PTS/1.4,fps=10,scale=820:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=dither=bayer:bayer_scale=4", join(root, "docs/demo.gif")]);
  console.log(data);
  return end - t0;
}

async function assemble(intro, outro, app) {
  const x = 0.5,
    a = intro.seconds - x,
    b = a + app - x,
    all = b + outro.seconds;
  if (all < 60 || all > 90) console.log(`Note: the video is ${all.toFixed(0)} seconds long, outside 60 to 90.`);
  await run(["-i", intro.file, "-i", join(work, "app.mp4"), "-i", outro.file, "-i", join(here, "assets/music.m4a"),
    "-filter_complex", `[0:v]settb=AVTB[i];[1:v]settb=AVTB[m];[2:v]settb=AVTB[o];[i][m]xfade=duration=${x}:offset=${a}[v];[v][o]xfade=duration=${x}:offset=${b},fade=t=out:st=${all - 0.7}:d=0.7,format=yuv420p[vo];[3:a]afade=t=in:d=0.3,afade=t=out:st=${all - 3}:d=3[ao]`,
    "-map", "[vo]", "-map", "[ao]", "-t", String(all), ...X264, "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", join(root, "docs/penhop-demo.mp4")]);
  console.log(`${all.toFixed(1)} seconds`);
}
