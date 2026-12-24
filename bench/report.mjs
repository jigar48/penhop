// Writes the readable report from a test run.   node bench/report.mjs sealed "Sealed test"
import { readFileSync, writeFileSync } from "node:fs";
const [name, title] = process.argv.slice(2),
  { all: a, moods, rows } = JSON.parse(readFileSync(`reports/${name}.json`, "utf8")),
  pc = (x, y) => `${((100 * x) / y).toFixed(0)}%`,
  list = (o) =>
    Object.entries(o)
      .sort((x, y) => y[1] - x[1])
      .map(([k, n]) => `${k} ${n}`)
      .join(", ") || "none";
const text = `# ${title}

${a.pages} pages, ${a.shapes} drawn shapes. The sketches are by real people; the pages and photos are made by a computer (see \`bench/RULES.md\`).

| What | Result |
|---|---|
| Shapes read right | **${a.found} of ${a.shapes} (${pc(a.found, a.shapes)})** |
| Missed | ${a.missed} |
| Mixed up with another kind | ${a.mixed} |
| Invented | ${a.invented} |
| Pages with every shape right and nothing invented | **${a.right} of ${a.pages} (${pc(a.right, a.pages)})** |
| Ground ink found | ${(a.groundSeen * 100).toFixed(1)}% |
| Marked as ground and really ground | ${(a.groundTrue * 100).toFixed(1)}% |
| Same answer as a perfect reading to "can home be reached?" | ${a.same} of ${a.judged} (${pc(a.same, a.judged)}) |
| Middle time per page, on a 4-core computer | ${a.seconds.toFixed(1)} s |

| Shape | Read right |
|---|---|
${Object.entries(a.kinds)
  .map(([k, [n, f]]) => `| ${k} | ${f} of ${n} (${pc(f, n)}) |`)
  .join("\n")}

Mixed up: ${list(a.mix)}.
Invented: ${list(a.inv)}.

| Kind of page | Result |
|---|---|
${Object.entries(moods)
  .map(([k, v]) => `| ${k} | ${v} |`)
  .join("\n")}

Pages with a mistake: ${rows.filter((r) => !r.right).length}. Each page is listed in \`${name}.json\`.
`;
writeFileSync(`reports/${name}.md`, text);
console.log(text);
