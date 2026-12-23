import { z } from "zod";
import { goal, planted } from "../fixtures/planted";
import { serve } from "../fixtures/serve";
import { inside, launch } from "../src/lib/browser";
import { db, rows } from "../src/lib/db";
import { ask, words } from "../src/lib/openai";
import { getRun, startRun } from "../src/lib/runs";
import type { Issue, Visit } from "../src/lib/types";
import { claim, walk, wrapUp } from "../src/worker/crowd";

const port = Number(process.env.SCORE_PORT ?? 3071);
process.env.PRACTICE_HOSTS = `127.0.0.1:${port},127.0.0.1:${port + 1}`;
const crowd = Number(process.argv[2] ?? 10);
const servers = [await serve(true, port), await serve(false, port + 1)];
const browser = await launch();
const started = Date.now();
const broken = await startRun("evaluation", {
  url: `http://127.0.0.1:${port}`,
  goal,
  crowd,
  maySubmit: true,
});
const clean = await startRun("evaluation", {
  url: `http://127.0.0.1:${port + 1}`,
  goal,
  crowd,
  maySubmit: true,
});

const lane = async () => {
  for (let job = await claim(); job; job = await claim()) await walk(inside(browser), job);
};

await Promise.all(Array.from({ length: Number(process.env.CROWD_AT_ONCE ?? 6) }, lane));
await lane();
await wrapUp();
await wrapUp();
await browser.close();
servers.forEach((s) => s.close());

const Match = z.object({
  matches: z.array(
    z.object({
      issue: z.number().int(),
      planted: z.array(z.enum(planted.map((p) => p.id) as [string, ...string[]])),
    }),
  ),
});

for (const { id } of [broken, clean]) {
  const run = await getRun("evaluation", id);
  const visits = await rows<Visit>("select * from visits where run_id = $1 order by seat", [id]);
  const issues = await rows<Issue>("select * from issues where run_id = $1 order by rank", [id]);
  console.log(
    `\n${id === broken.id ? "WITH PLANTED PROBLEMS" : "WITHOUT THEM"} ${run.status} ${run.problem ?? ""} $${run.cost.toFixed(3)} run ${id}`,
  );
  for (const v of visits)
    console.log(
      `  ${v.persona.name} (${v.persona.device}, ${v.persona.hands}, ${v.persona.sight}): ${v.status} at ${v.last_page} | ${v.ending}`,
    );
  for (const i of issues)
    console.log(`  #${i.rank} [${i.visitors} hit, ${i.stopped} stopped] ${i.title} (${i.page})`);
  if (id === broken.id && issues.length) {
    const { answer } = await ask(
      async () => process.env.OPENAI_API_KEY ?? "",
      "gpt-6.2-sol",
      Match,
      "Match each reported problem to the planted problems it describes. Match only when it is clearly the same problem. Use an empty list when none fits.",
      [
        words(
          `Planted:\n${planted.map((p) => `${p.id}: ${p.what}`).join("\n")}\n\nReported:\n${issues.map((i) => `${i.rank}. ${i.title}. ${i.why} (page ${i.page})`).join("\n")}`,
        ),
      ],
    );
    const hit = new Set(answer.matches.flatMap((m) => m.planted));
    console.log(
      `  FOUND ${hit.size} of ${planted.length}. Missed: ${
        planted
          .filter((p) => !hit.has(p.id))
          .map((p) => p.id)
          .join(", ") || "none"
      }. Not planted: ${
        issues
          .filter((i) => !answer.matches.some((m) => m.issue === i.rank && m.planted.length))
          .map((i) => i.title)
          .join("; ") || "none"
      }`,
    );
  }
}
console.log(`\n${Math.round((Date.now() - started) / 1000)} seconds`);
await db().end();
