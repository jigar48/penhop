// Makes the level that plays itself on the start page: the first sample, read by the app and saved as a link.   npm run build && node scripts/demo.mjs
import { writeFileSync } from "node:fs";
import { read, start, visit } from "../e2e/recorder.mjs";
const s = await start(4178),
  c = await s.browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] }),
  p = await visit(c, s.home);
console.log(
  await read(p, () =>
    p
      .locator("#samples button")
      .nth(Number(process.argv[2] ?? 1))
      .click(),
  ),
);
await p.locator("#share").click();
const link = await (await p.waitForFunction(async () => (await navigator.clipboard.readText()).split("#play=")[1])).jsonValue();
writeFileSync(new URL("../public/samples/demo.txt", import.meta.url), link);
console.log(link.length, "letters");
await s.stop();
process.exit(0);
