import { CircleCheck, Footprints, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { pastRuns, snapshot, type PastRun } from "@/lib/views";
import { Card, Chip, Empty, Meter, Skeleton, type Mood } from "./ui";

const states: Record<PastRun["status"], { label: string; mood: Mood; live?: boolean }> = {
  visiting: { label: "Visiting now", mood: "brand", live: true },
  reading: { label: "Reading notes", mood: "brand", live: true },
  done: { label: "Finished", mood: "good" },
  stopped: { label: "Stopped", mood: "ok" },
  failed: { label: "Could not finish", mood: "bad" },
};
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const grid = "mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3";

export async function PastVisits() {
  const runs = await pastRuns();
  if (!runs.length) return <div className="mt-5"><Empty icon={Footprints} tone="orange" title="No visits yet" note="Send your first visitors and their results stay here."><a href="#new" className="text-sm font-medium underline underline-offset-4">Start above</a></Empty></div>;
  const cards = await Promise.all(runs.map(async (run) => ({ run, top: run.issues ? (await snapshot(run.id))?.issues[0] : undefined })));
  return (
    <ul className={grid}>
      {cards.map(({ run, top }) => {
        const state = states[run.status];
        return (
          <li key={run.id}>
            <Link href={`/run/${run.id}`} className="group block h-full rounded-xl">
              <Card className="flex h-full flex-col p-5 transition-[translate,background-color] duration-150 group-hover:-translate-y-0.5 group-hover:bg-tint-strong">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="truncate font-medium">{new URL(run.url).host}</h3>
                  <span className="shrink-0"><Chip mood={state.mood} live={state.live}>{state.label}</Chip></span>
                </div>
                <p className="mt-1.5 line-clamp-2 text-sm text-muted">{run.goal}</p>
                <div className="mt-5 flex items-baseline justify-between gap-3 text-sm text-muted">
                  <span><span className="font-mono text-xl font-medium text-ink tabular-nums">{run.reached}</span><span className="font-mono tabular-nums"> / {run.crowd}</span> got there</span>
                  {(run.issues > 0 || run.status === "done") && <span><span className="font-mono tabular-nums">{run.issues}</span> {run.issues === 1 ? "problem" : "problems"}</span>}
                </div>
                <Meter className="mt-2 h-1.5" parts={[{ value: run.reached, mood: "good" }]} max={run.crowd} />
                <div className="mt-5 flex grow items-start gap-2.5 border-t border-line pt-4 text-sm text-ink-2">
                  {top ? <><TriangleAlert size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-tone-orange" /><span className="line-clamp-2">{top.title}</span></>
                    : run.status === "done" ? <><CircleCheck size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-tone-green" /><span>No problems reported</span></>
                    : <span className="text-muted">{state.live ? "Problems appear when everyone is back" : "Ended before the notes were read"}</span>}
                </div>
                <time dateTime={new Date(run.created_at).toISOString()} className="mt-3 text-xs text-muted">{day.format(new Date(run.created_at))}</time>
              </Card>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export const PastSkeleton = () => <div role="status" aria-label="Loading past visits" className={grid}>{[1, 2, 3].map((n) => <Skeleton key={n} className="h-60 rounded-xl" />)}</div>;
