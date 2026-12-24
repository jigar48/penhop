// What happens in the video. Every caption is checked against what the app really shows.
export const STORY = {
  async play({ p, say, sleep, glide, click, kinds, link, read, check, at, now }) {
    const verdict = () => p.locator("#verdict").innerText(), mode = (m, timeout = 40000) => p.waitForFunction((m) => document.body.dataset.mode === m, m, { timeout });
    const button = (name) => p.getByRole("button", { name, exact: true });
    await say("Draw a face, a house and some lines. This level plays itself");
    await p.waitForFunction(() => document.querySelector("#stage").dataset.mode === "show");
    await sleep(3600);

    await say("A sample page: sketches by real people, put on paper by a computer");
    const pic = p.locator("#samples button").nth(2); await pic.scrollIntoViewIfNeeded(); await sleep(400);
    const b = await pic.boundingBox(); await glide(b.x + 110, b.y + 90); await sleep(2300); at.a = now();
    const said = await read(async () => { await p.mouse.down(); await p.mouse.up(); });
    const k = await kinds(); check(k.join() === "face,house,mushroom,star,star,star,zigzag,zigzag", k.join()); check(/can be won. All 3 stars/.test(said), said);
    await say("AI on this device finds the hero, the goal, stars, spikes and a mushroom"); await sleep(3600);
    await say("Plain code plays it first, to be sure home can be reached"); await click(button("Show me the way")); await mode("show"); await mode("edit"); at.b = now(); await sleep(500);

    await click(button("New page")); await mode("demo"); await say("What if the drawing can't be won?"); await sleep(500);
    const far = p.locator("#samples button").nth(3); await far.scrollIntoViewIfNeeded(); await sleep(300); const no = await read(() => click(far)); check(/can't be reached/.test(no), no); await sleep(2200);
    const fix = p.locator("#fix"), text = await fix.innerText(), n = Number(/\d+/.exec(text)[0]); check(n > 0, text);
    await say(`It says so, and offers ${n} small ledge${n === 1 ? "" : "s"} that make${n === 1 ? "s" : ""} it work`); await sleep(1500); await click(fix); await p.waitForFunction(() => /can be won/.test(document.querySelector("#verdict").textContent)); await sleep(900);
    await click(button("Show me the way")); await mode("show"); await mode("edit"); await sleep(300);

    await click(button("New page")); await mode("demo"); await p.evaluate(() => scrollTo(0, 0)); await say("No paper? Draw on the screen"); await click(button("Draw on screen")); await sleep(500);
    const r = await p.locator("#paper").boundingBox(), s = Math.min(r.width / 1024, r.height / 768), ox = r.x + (r.width - 1024 * s) / 2, oy = r.y + (r.height - 768 * s) / 2, to = (x, y) => [ox + x * 1024 * s, oy + y * 768 * s];
    const line = async (l, steps = 5) => { await glide(...to(...l[0]), 8); await p.mouse.down(); for (const q of l.slice(1)) await glide(...to(...q), steps); await p.mouse.up(); };
    const round = (x, y, k, a = 0, e = 6.4, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const t = a + ((e - a) * i) / n; return [x + Math.cos(t) * k * 0.75, y + Math.sin(t) * k]; });
    await line(round(0.13, 0.7, 0.07), 2); await line(round(0.11, 0.68, 0.007, 0, 6.4, 5), 1); await line(round(0.15, 0.68, 0.007, 0, 6.4, 5), 1); await line(round(0.13, 0.71, 0.034, 0.3, 2.8, 7), 2);
    await line([[0.04, 0.79], [0.3, 0.785], [0.5, 0.79]], 14); await line([[0.6, 0.7], [0.96, 0.695]], 20);
    await line([[0.77, 0.69], [0.77, 0.56], [0.89, 0.56], [0.89, 0.69]], 7); await line([[0.75, 0.57], [0.83, 0.45], [0.91, 0.57]], 8); await line([[0.81, 0.69], [0.81, 0.62], [0.85, 0.62], [0.85, 0.69]], 4);
    const star = (x, y, k) => [0, 2, 4, 1, 3, 0].map((i) => { const t = -Math.PI / 2 + (i * 2 * Math.PI) / 5; return [x + Math.cos(t) * k * 0.75, y + Math.sin(t) * k]; }); await line(star(0.56, 0.52, 0.055), 7); await sleep(400);
    const mine = await read(() => click(button("Make it a game"))); check(/can be won/.test(mine), mine); check((await kinds()).join() === "face,house,star", (await kinds()).join());
    await say("And it is a game"); await sleep(1600); await click(button("Play")); await mode("play"); await say("Played with the arrow keys"); await sleep(500);
    // Real key presses: run, jump near the end of the first line, land on the second.
    const x = () => p.locator("#stage").evaluate((c) => Number(c.dataset.hero.split(" ")[0]));
    await p.keyboard.down("ArrowRight"); const until = Date.now() + 6000; while ((await x()) < 296 && Date.now() < until) await sleep(8); await p.keyboard.press("Space"); await mode("won", 15000); await p.keyboard.up("ArrowRight"); check(/first try, 1 of 1/.test(await p.locator("#won-text").innerText()), await p.locator("#won-text").innerText()); await sleep(2000);
    const url = await link(); await click(button("Change the level")); await say(`The whole level fits inside a link of ${(Math.round(url.length / 100) * 100).toLocaleString("en")} letters. No server`); await click(p.locator("#share")); await sleep(3000); void verdict;
  },
};
