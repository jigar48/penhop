// Makes the level that plays itself on the start page: the first sample, read by the app and saved as a link.   npm run build && node scripts/demo.mjs
import { writeFileSync } from "node:fs";
import { link, read, start, visit } from "../e2e/recorder.mjs";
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
const at = (await link(p)).split("#play=")[1];
writeFileSync(new URL("../public/samples/demo.txt", import.meta.url), at);
console.log(at.length, "letters");
await s.stop();
process.exit(0);
