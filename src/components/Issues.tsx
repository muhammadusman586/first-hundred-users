import Link from "next/link";
import type { Issue } from "@/lib/types";
import type { Seat } from "@/lib/views";
import { pageName } from "./Crowd";
import { Person } from "./Person";

export function Issues({ issues, seats, runId }: { issues: Issue[]; seats: Seat[]; runId: string }) {
  const people = new Map(seats.map((s) => [s.id, s]));
  return (
    <section className="mt-16">
      <h2 className="text-3xl font-bold tracking-tight">{issues.length ? "What got in their way" : "Nothing got in their way"}</h2>
      <p className="mt-2 max-w-2xl text-soft">{issues.length ? "Problems that made people give up come first. These are AI visitors, so check the big ones with a real person too." : "No visitor reported a problem. AI visitors miss things, so try it with a real person too."}</p>
      <ol className="mt-8 grid gap-10">
        {issues.map((issue) => {
          const proof = issue.evidence.filter((e, i, all) => all.findIndex((x) => x.visit === e.visit) === i);
          const lead = proof[0];
          return (
            <li key={issue.id} className="grid gap-5 border-t border-line pt-6 md:grid-cols-[17rem_1fr] md:gap-8">
              <Link href={`/run/${runId}/visitor/${lead.visit}?step=${lead.n}`} className="block h-44 overflow-hidden rounded-lg border border-line bg-white">
                <img src={`/api/shots/${lead.visit}/${lead.n}`} alt={`The screen where ${people.get(lead.visit)?.persona.name} noticed this`} loading="lazy" className="w-full object-cover object-top" />
              </Link>
              <div>
                <h3 className="text-xl font-bold tracking-tight">{issue.title}</h3>
                <p className="mt-1 text-soft"><span className={issue.stopped ? "font-semibold text-stuck" : ""}>{issue.stopped ? `${issue.stopped} gave up here` : `Slowed ${issue.visitors} ${issue.visitors === 1 ? "person" : "people"}`}</span>{issue.stopped > 0 && issue.visitors > issue.stopped ? ` and ${issue.visitors - issue.stopped} more ran into it` : ""}, on {pageName(issue.page)}</p>
                <p className="mt-3 max-w-prose">{issue.why}</p>
                <p className="mt-3 max-w-prose"><b>Fix:</b> {issue.fix}</p>
                <ul className="mt-4 flex flex-wrap gap-1">
                  {proof.map((e) => { const s = people.get(e.visit); return s && <li key={e.visit}><Link title={`Watch ${s.persona.name}`} aria-label={`Watch ${s.persona.name} run into this`} href={`/run/${runId}/visitor/${e.visit}?step=${e.n}`} className="block px-0.5 transition-transform hover:-translate-y-1"><Person persona={s.persona} seat={s.seat} status={s.status} size={38} /></Link></li>; })}
                </ul>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
