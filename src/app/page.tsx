import Link from "next/link";
import { NewVisit } from "@/components/NewVisit";
import { pastRuns } from "@/lib/views";

export const dynamic = "force-dynamic";

const state = { visiting: "Visiting now", reading: "Reading their notes", stopped: "Stopped", failed: "Could not finish", done: "" };

export default async function Home() {
  const runs = await pastRuns();
  return (
    <>
      <div className="pt-2"><NewVisit /></div>
      {runs.length > 0 && (
        <section className="mt-20">
          <h2 className="text-2xl font-bold tracking-tight">Past visits</h2>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {runs.map((r) => (
              <li key={r.id}>
                <Link href={`/run/${r.id}`} className="grid gap-x-6 gap-y-1 py-4 hover:bg-floor sm:grid-cols-[14rem_1fr_auto] sm:px-3">
                  <span className="truncate font-semibold">{new URL(r.url).host}</span>
                  <span className="truncate text-soft">{r.goal}</span>
                  <span className="tabular-nums">{state[r.status] || `${r.reached} of ${r.crowd} got there, ${r.issues} ${r.issues === 1 ? "problem" : "problems"}`}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
