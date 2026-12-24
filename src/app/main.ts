import "./style.css";
import { repair, solve } from "../game/solve.ts";
import { world, type Keys } from "../game/physics.ts";
import { add, change, demote, ledges, pack, unpack } from "../level.ts";
import { SET } from "../read/read.ts";
import { KINDS, type Box, type Kind, type Page } from "../types.ts";
import { art, type Ink } from "./art.ts";
import { drawing } from "./pad.ts";
import { SKETCHES } from "./sketches.ts";
import { sound } from "./sound.ts";
import { Stage, type Score } from "./stage.ts";

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, set: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) => {
  const e = Object.assign(document.createElement(tag), set);
  e.append(...kids);
  return e;
};
const NAMES: Record<Kind, [string, string]> = {
  face: ["Face", "your hero"],
  house: ["House", "the goal"],
  star: ["Star", "collect it"],
  zigzag: ["Zigzag", "ouch, spikes"],
  mushroom: ["Mushroom", "bounces you up"],
};
const SAMPLES = [
  ["first-hop", "First hop"],
  ["mushroom-hill", "Mushroom hill"],
  ["zigzag-pit", "Zigzag pit"],
  ["too-far", "Too far"],
] as const;
const BASE = new URL("./", location.href).href.split("#")[0]!,
  coarse = matchMedia("(pointer: coarse)").matches,
  calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const sketch = (k: Kind) => {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"),
    p = document.createElementNS(s.namespaceURI!, "path");
  s.setAttribute("viewBox", "0 0 48 48");
  s.setAttribute("class", "sketch");
  s.setAttribute("aria-hidden", "true");
  p.setAttribute("d", SKETCHES[k]);
  s.append(p);
  return s;
};

const stage = new Stage($<HTMLCanvasElement>("#stage")),
  body = document.body;
let page: Page | null = null,
  ink: Ink | null = null,
  way: Keys[] | null = null,
  past: Page[] = [],
  fix: Box[] = [],
  job = 0,
  tool = "",
  timer = 0,
  demo = 0;

// ---- the AI, in its own worker
let worker: Worker | null = null;
const waiting = new Map<number, (d: { page?: Page; ink: Uint8ClampedArray<ArrayBuffer>; w: number; h: number; problem?: string }) => void>();
function helper() {
  if (worker) return worker;
  worker = new Worker(new URL("../read/worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }) => {
    if (data.ready) void navigator.serviceWorker?.controller?.postMessage("keep");
    else {
      waiting.get(data.id)?.(data);
      waiting.delete(data.id);
    }
  };
  worker.onerror = () => {
    for (const f of waiting.values()) f({ problem: "The reader stopped", ink: new Uint8ClampedArray(), w: 0, h: 0 });
    waiting.clear();
    worker = null;
  };
  return worker;
}

const mode = (m: string) => {
  body.dataset.mode = m;
  $("#marks").hidden = m !== "edit";
  $("#panel").hidden = m !== "edit";
  $("#won").hidden = m !== "won";
  $("#reading").hidden = m !== "reading";
  $("#stop").hidden = m !== "play" && m !== "show";
};
const screen = (s: "start" | "level") => {
  body.dataset.screen = s;
  $("#again").hidden = s === "start";
  if (s === "level") {
    demo++;
    stage.silent = false;
  }
};
function problem(text: string) {
  $("#problem").textContent = text;
  $("#problem").hidden = !text;
}

async function open(source: Blob | HTMLCanvasElement) {
  const mine = ++job;
  problem("");
  past = [];
  pickTool("");
  try {
    const pic = source instanceof Blob ? await createImageBitmap(source, { imageOrientation: "from-image" }) : source,
      s = 1024 / Math.max(pic.width, pic.height);
    if (Math.min(pic.width, pic.height) < 200) throw new Error("small");
    const c = make("canvas", { width: Math.round(pic.width * s), height: Math.round(pic.height * s) }),
      x = c.getContext("2d", { willReadFrequently: true })!;
    x.imageSmoothingQuality = "high";
    x.fillStyle = "#fff";
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(pic, 0, 0, c.width, c.height);
    if (mine !== job) return;
    stage.stop();
    screen("level");
    mode("reading");
    const px = x.getImageData(0, 0, c.width, c.height).data,
      d = await new Promise<Parameters<Parameters<typeof waiting.set>[1]>[0]>((ok) => {
        waiting.set(mine, ok);
        helper().postMessage({ base: BASE, id: mine, px, w: c.width, h: c.height }, [px.buffer]);
      });
    if (mine !== job) return;
    if (!d.page) throw new Error(d.problem);
    ink = { rgba: d.ink, w: d.w, h: d.h };
    edit(d.page);
    $("#frame").scrollIntoView({ block: "nearest" });
  } catch (e) {
    if (mine !== job) return;
    if (page) edit(page);
    else start();
    problem(
      (e as Error).message === "small"
        ? "This picture is too small to read. Please use one that is at least 200 pixels wide and tall."
        : source instanceof Blob && (e as Error).name === "InvalidStateError"
          ? "This file could not be opened as a picture. A JPG or PNG photo works."
          : "The page could not be read. Please check your internet for the first visit, then try again.",
    );
  }
}

// ---- looking at the level and changing it
function edit(p: Page) {
  page = p;
  stage.set(p, art(p, ink));
  mode("edit");
  $("#score").textContent = "";
  $<HTMLButtonElement>("#undo").disabled = !past.length;
  place();
  judge();
}
function place() {
  if (!page) return;
  const p = page,
    r = $("#stage").getBoundingClientRect(),
    s = Math.min(r.width / p.w, r.height / p.h),
    ox = (r.width - p.w * s) / 2,
    oy = (r.height - p.h * s) / 2;
  $("#marks").replaceChildren(
    ...p.things.map((t, i) => {
      const b = make(
        "button",
        { className: `mark${t.box[1] * s + oy < 26 ? " low" : ""}`, onclick: () => choose(i) },
        make("span", {}, NAMES[t.kind][0] + (t.sure < SET.sure ? "?" : "")),
      );
      b.dataset.check = t.sure < SET.sure ? "yes" : "no";
      b.dataset.kind = t.kind;
      b.setAttribute("aria-label", `${NAMES[t.kind][0]}${t.sure < SET.sure ? ", not sure" : ""}. Change it`);
      Object.assign(b.style, {
        left: `${t.box[0] * s + ox - 4}px`,
        top: `${t.box[1] * s + oy - 4}px`,
        width: `${(t.box[2] - t.box[0]) * s + 8}px`,
        height: `${(t.box[3] - t.box[1]) * s + 8}px`,
      });
      return b;
    }),
  );
}
function judge() {
  const p = page!,
    v = $("#verdict"),
    has = (k: Kind) => p.things.some((t) => t.kind === k),
    say = (text: string, ok: boolean) => {
      v.textContent = text;
      v.dataset.ok = ok ? "yes" : "no";
    };
  way = null;
  fix = [];
  $("#fix").hidden = true;
  clearTimeout(timer);
  $<HTMLButtonElement>("#go").disabled = !has("face");
  $<HTMLButtonElement>("#show").disabled = true;
  if (!has("face") || !has("house"))
    return say(
      `I can't find ${[!has("face") && "a face (your hero)", !has("house") && "a house (the goal)"].filter(Boolean).join(" or ")}. Draw it, or tap "Mark a drawing" and show me where it is.`,
      false,
    );
  say("Checking if home can be reached…", true);
  timer = window.setTimeout(() => {
    const w = world(p),
      a = solve(w),
      n = a.stars.filter(Boolean).length,
      of = a.stars.length;
    if (a.way) {
      way = a.way;
      $<HTMLButtonElement>("#show").disabled = false;
      return say(`This level can be won.${of ? ` ${n === of ? (of === 1 ? "The star" : `All ${of} stars`) : `${n} of ${of} stars`} can be reached.` : ""}`, true);
    }
    say("Home can't be reached yet. Looking for a small fix…", false);
    timer = window.setTimeout(() => {
      const r = repair(w);
      fix = r?.ledges ?? [];
      $("#fix").hidden = !fix.length;
      $("#fix").textContent = fix.length === 1 ? "Add 1 missing ledge" : `Add ${fix.length} missing ledges`;
      say(
        fix.length
          ? `Home can't be reached yet. ${fix.length === 1 ? "One small ledge" : `${fix.length} small ledges`} would fix it.`
          : `Home can't be reached, and I found no small fix. Try "Add a ledge", or change the drawing.`,
        false,
      );
    }, 30);
  }, 30);
}
function update(p: Page) {
  past.push(page!);
  edit(p);
}
let chosen: { i: number } | { box: Box } | null = null;
function choose(at: number | Box) {
  chosen = typeof at === "number" ? { i: at } : { box: at };
  const old = typeof at === "number",
    pick = (f: () => Page) => () => {
      $<HTMLDialogElement>("#pick").close();
      update(f());
    };
  $("#choices").replaceChildren(
    ...KINDS.map((k) =>
      make("button", { onclick: pick(() => ("i" in chosen! ? change(page!, chosen.i, k) : add(page!, (chosen as { box: Box }).box, k))) }, sketch(k), NAMES[k][0]),
    ),
    ...(old
      ? [
          make("button", { onclick: pick(() => demote(page!, at as number, true)) }, "Ground to stand on"),
          make("button", { onclick: pick(() => demote(page!, at as number, false)) }, "Just a picture"),
        ]
      : []),
  );
  $<HTMLDialogElement>("#pick").showModal();
}
const HINTS: Record<string, string> = {
  "": "",
  mark: "Drag a box around the drawing I missed.",
  ledge: "Drag a line where the ledge should be.",
  erase: "Rub out lines or drawings with your finger or mouse.",
};
function pickTool(t: string) {
  tool = tool === t ? "" : t;
  for (const b of document.querySelectorAll<HTMLElement>("[data-tool]")) b.setAttribute("aria-pressed", String(b.dataset.tool === tool));
  $("#tool-hint").textContent = HINTS[tool]!;
  $("#marks").classList.toggle("tooling", !!tool);
  $("#stage").style.cursor = tool ? "crosshair" : "";
}
let from: [number, number] | null = null,
  rubbed: Page | null = null;
const frame = $("#frame"),
  canvas = $<HTMLCanvasElement>("#stage");
const rubber = make("div", { id: "rubber", hidden: true });
frame.append(rubber);
canvas.onpointerdown = (e) => {
  if (body.dataset.mode !== "edit" || !tool || !page) return;
  canvas.setPointerCapture(e.pointerId);
  from = [e.clientX, e.clientY];
  rubbed = tool === "erase" ? { ...page, ground: page.ground.slice(), shape: page.shape.slice() } : null;
  if (rubbed) rub(e, from);
};
function rub(e: PointerEvent, last: [number, number]) {
  const p = rubbed!,
    a = stage.spot(...last),
    b = stage.spot(e.clientX, e.clientY),
    n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
  for (let k = 0; k <= n; k++) {
    const cx = Math.round(a[0] + ((b[0] - a[0]) * k) / n),
      cy = Math.round(a[1] + ((b[1] - a[1]) * k) / n);
    for (let y = Math.max(0, cy - 9); y <= Math.min(p.h - 1, cy + 9); y++)
      for (let x = Math.max(0, cx - 9); x <= Math.min(p.w - 1, cx + 9); x++) if (Math.hypot(x - cx, y - cy) <= 9) p.ground[y * p.w + x] = p.shape[y * p.w + x] = 0;
  }
  // A drawing that lost most of its ink is gone.
  p.things = p.things.filter((t) => {
    let was = 0,
      is = 0;
    for (let y = Math.floor(t.box[1]); y < t.box[3]; y++)
      for (let x = Math.floor(t.box[0]); x < t.box[2]; x++) {
        const i = y * p.w + x;
        if (page!.shape[i]) {
          was++;
          if (p.shape[i]) is++;
        }
      }
    return !was || is / was > 0.5;
  });
  stage.set(p, art(p, masked(p)));
}
/** The photo's ink, without what was rubbed out. */
const masked = (p: Page): Ink | null => {
  if (!ink) return null;
  const rgba = ink.rgba.slice(),
    sx = p.w / ink.w;
  for (let y = 0; y < ink.h; y++)
    for (let x = 0; x < ink.w; x++) {
      const i = Math.min(p.h - 1, Math.floor(y * sx)) * p.w + Math.min(p.w - 1, Math.floor(x * sx));
      if (!p.ground[i] && !p.shape[i] && near(page!, i) && !near(p, i)) rgba[(y * ink.w + x) * 4 + 3] = 0;
    }
  return { ...ink, rgba };
};
const near = (p: Page, i: number) => {
  for (const d of [0, 1, -1, p.w, -p.w, 2, -2, 2 * p.w, -2 * p.w]) if (p.ground[i + d] || p.shape[i + d]) return true;
  return false;
};
canvas.onpointermove = (e) => {
  if (!from) return;
  if (rubbed) {
    rub(e, from);
    from = [e.clientX, e.clientY];
    return;
  }
  const r = frame.getBoundingClientRect(),
    [x0, y0] = from,
    line = tool === "ledge",
    y = line ? y0 - 3 : Math.min(y0, e.clientY);
  rubber.hidden = false;
  Object.assign(rubber.style, {
    left: `${Math.min(x0, e.clientX) - r.left - 3}px`,
    top: `${y - r.top - 3}px`,
    width: `${Math.abs(e.clientX - x0)}px`,
    height: `${line ? 6 : Math.abs(e.clientY - y0)}px`,
  });
};
canvas.onpointercancel = () => {
  from = null;
  rubber.hidden = true;
  if (rubbed && page) {
    rubbed = null;
    edit(page);
  }
};
canvas.onpointerup = (e) => {
  if (!from || !page) return;
  const a = stage.spot(...from),
    b = stage.spot(e.clientX, e.clientY),
    clip = (v: number, m: number) => Math.round(Math.max(0, Math.min(m, v))),
    box: Box = [clip(Math.min(a[0], b[0]), page.w), clip(Math.min(a[1], b[1]), page.h), clip(Math.max(a[0], b[0]), page.w), clip(Math.max(a[1], b[1]), page.h)];
  from = null;
  rubber.hidden = true;
  if (rubbed) {
    const p = rubbed;
    ink = masked(p);
    rubbed = null;
    return update(p);
  }
  if (tool === "ledge" && box[2] - box[0] > 8) return update(ledges(page, [[box[0], clip(a[1], page.h - 5), box[2], clip(a[1], page.h - 5) + 4]]));
  if (tool === "mark" && box[2] - box[0] > 8 && box[3] - box[1] > 8) choose(box);
};

// ---- playing
function begin() {
  if (!page) return;
  if (body.dataset.screen === "start") screen("level");
  pickTool("");
  mode("play");
  stage.start();
  canvas.focus({ preventScroll: true });
  if (coarse) frame.scrollIntoView({ block: "start" });
}
const time = (s: number) => `${s.toFixed(1)} seconds`;
stage.onscore = (s: Score) => {
  if (body.dataset.mode === "play")
    $("#score").textContent =
      `${s.of ? `Stars ${s.stars} of ${s.of} · ` : ""}Try ${s.tries}${s.tries === 1 && !s.stars ? (coarse ? "" : " · Arrow keys to move, up or space to jump, down to drop, Esc to stop") : ""}`;
};
stage.onhome = (s) => {
  mode("won");
  $("#score").textContent = "";
  $("#won-text").textContent = `${time(s.seconds)}, ${s.tries === 1 ? "first try" : `${s.tries} tries`}${s.of ? `, ${s.stars} of ${s.of} stars` : ""}.`;
  $("#replay").focus({ preventScroll: true });
};
stage.onshown = () => {
  if (body.dataset.screen === "start") {
    const n = demo;
    setTimeout(() => n === demo && way && stage.show(way), 900);
  } else {
    stage.stop();
    mode("edit");
    $("#score").textContent = "";
  }
};
function halt() {
  stage.stop();
  mode("edit");
  $("#score").textContent = "";
  place();
}
const KEYS: Record<string, "left" | "right" | "jump" | "down"> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "jump",
  KeyW: "jump",
  Space: "jump",
  ArrowDown: "down",
  KeyS: "down",
};
addEventListener("keydown", (e) => {
  const k = KEYS[e.code];
  if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
  if (body.dataset.mode === "show" && e.code === "Escape") return halt();
  // On the start page the level plays itself. A key on it takes over.
  if ((k || e.code === "Enter") && body.dataset.screen === "start" && document.activeElement === canvas) begin();
  if (body.dataset.mode !== "play") return;
  if (e.code === "Escape") return halt();
  if (k) {
    e.preventDefault();
    stage.press(k, true);
  }
});
addEventListener("keyup", (e) => {
  const k = KEYS[e.code];
  if (k) stage.press(k, false);
});
addEventListener("blur", () => {
  for (const k of ["left", "right", "jump", "down"] as const) stage.press(k, false);
});
for (const b of document.querySelectorAll<HTMLElement>("[data-key]")) {
  const k = b.dataset.key as "left";
  b.onpointerdown = (e) => {
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    stage.press(k, true);
  };
  b.onpointerup = b.onpointercancel = () => stage.press(k, false);
  b.oncontextmenu = (e) => e.preventDefault();
}

canvas.onclick = () => {
  if (body.dataset.screen === "start") begin();
  else if (body.dataset.mode === "show") halt();
};

// ---- sharing: the level is inside the link, after the #, which browsers never send to a server
async function share() {
  const url = `${BASE}#play=${await pack(page!)}`,
    note = (t: string) => {
      $("#score").textContent = t;
    };
  try {
    if (navigator.share && coarse) await navigator.share({ title: "Penhop", text: "I drew this level. Can you get home?", url });
    else {
      await navigator.clipboard.writeText(url);
      note("Link copied. It holds the drawing itself, so anyone with the link can play it.");
    }
  } catch (e) {
    if ((e as Error).name !== "AbortError") prompt("Copy this link:", url);
  }
}
async function fromLink() {
  const m = /^#play=(.+)$/.exec(location.hash);
  if (!m) return false;
  const p = await unpack(m[1]!);
  if (!p) {
    problem("This link is not complete, so the level could not be opened. Ask your friend to send it again.");
    return false;
  }
  job++;
  ink = null;
  past = [];
  screen("level");
  edit(p);
  return true;
}

// ---- start page
async function start() {
  job++;
  screen("start");
  stage.stop();
  page = null;
  mode("demo");
  pickTool("");
  $("#score").textContent = `${calm ? "" : "This one plays itself. "}${coarse ? "Tap" : "Click"} it to play.`;
  const n = ++demo;
  const p = await unpack(await (await fetch(`${BASE}samples/demo.txt`)).text());
  if (n !== demo || !p) return;
  ink = null;
  page = p;
  stage.silent = true;
  stage.set(p, art(p, null));
  way = solve(world(p)).way;
  if (way && !calm) stage.show(way);
}
$("#camera").onclick = () => $("#file-camera").click();
$("#choose").onclick = () => $("#file").click();
for (const id of ["#file", "#file-camera"])
  $<HTMLInputElement>(id).onchange = (e) => {
    const i = e.target as HTMLInputElement,
      f = i.files?.[0];
    i.value = "";
    if (f) void open(f);
  };
body.ondragover = (e) => {
  e.preventDefault();
};
body.ondrop = (e) => {
  e.preventDefault();
  const f = e.dataTransfer?.files[0];
  if (f) void open(f);
};
$("#draw").onclick = drawing((c) => void open(c));
$("#again").onclick = () => {
  if (location.hash) history.replaceState(null, "", BASE);
  problem("");
  void start();
  scrollTo(0, 0);
};
$("#go").onclick = $("#replay").onclick = begin;
$("#won-edit").onclick = $("#stop").onclick = halt;
$("#share").onclick = $("#won-share").onclick = () => void share();
$("#show").onclick = () => {
  if (!way) return;
  pickTool("");
  mode("show");
  stage.show(way);
  $("#score").textContent = coarse ? "Watch. Tap the page to stop." : "Watch. Esc stops it.";
};
$("#fix").onclick = () => {
  if (page && fix.length) update(ledges(page, fix));
};
$("#undo").onclick = () => {
  const p = past.pop();
  if (p) edit(p);
};
for (const b of document.querySelectorAll<HTMLElement>("[data-tool]")) b.onclick = () => pickTool(b.dataset.tool!);
for (const b of document.querySelectorAll<HTMLElement>("[data-close]")) b.onclick = () => b.closest("dialog")!.close();
$("#sound").onclick = () => {
  sound.on = !sound.on;
  $("#sound").textContent = sound.on ? "Sound on" : "Sound off";
  $("#sound").setAttribute("aria-pressed", String(sound.on));
};
$("#kinds").append(...KINDS.map((k) => make("li", {}, sketch(k), make("span", {}, make("b", {}, NAMES[k][0]), NAMES[k][1]))));
$("#samples").append(
  ...SAMPLES.map(([f, name]) =>
    make(
      "li",
      {},
      make(
        "button",
        {
          onclick: async () => {
            try {
              await open(await (await fetch(`${BASE}samples/${f}.jpg`)).blob());
            } catch {
              problem("The sample could not be loaded.");
            }
          },
        },
        make("img", { src: `${BASE}samples/${f}.jpg`, alt: "", width: 1024, height: 768 }),
        make("span", {}, name),
      ),
    ),
  ),
);
new ResizeObserver(place).observe(frame);
addEventListener("hashchange", () => void fromLink());
void fromLink().then((yes) => {
  if (!yes) void start();
});
helper().postMessage({ base: BASE });
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.onmessage = (e) => {
    if (e.data === "kept") {
      $("#offline").textContent = "Ready to use without internet.";
      body.dataset.kept = "yes";
    }
  };
  void navigator.serviceWorker
    .register(`${BASE}sw.js`)
    .then(() => navigator.serviceWorker.ready)
    .then((r) => r.active?.postMessage("keep"));
  // The first visit loads once more, so the AI may use more than one processor core.
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!crossOriginIsolated && !sessionStorage.again && body.dataset.screen === "start") {
      sessionStorage.again = "1";
      location.reload();
    }
  });
}
