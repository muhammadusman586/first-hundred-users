"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import type { Seat, Snapshot } from "@/lib/views";
import { Issues } from "./Issues";
import { Person } from "./Person";
import { useRun } from "./useRun";
import { VisitAgain } from "./VisitAgain";

const doing = { waiting: "waiting outside", visiting: "looking around", reached: "got there", left: "gave up", failed: "could not open the site", stopped: "sent home" };
export const pageName = (path: string) => (path === "/" ? "Front page" : path);

function useWalking(key: string) {
  const floor = useRef<HTMLDivElement>(null);
  const spots = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const base = floor.current!.getBoundingClientRect();
    const next = new Map<string, DOMRect>();
    floor.current!.querySelectorAll<HTMLElement>("[data-seat]").forEach((el) => {
      const r = el.getBoundingClientRect();
      const now = new DOMRect(r.x - base.x, r.y - base.y, r.width, r.height);
      const old = spots.current.get(el.dataset.seat!);
      if (!calm && old && (Math.abs(old.x - now.x) > 1 || Math.abs(old.y - now.y) > 1)) {
        el.animate([{ transform: `translate(${old.x - now.x}px, ${old.y - now.y}px)` }, { transform: "none" }], { duration: 550, easing: "cubic-bezier(.3,.7,.2,1)" });
      }
      next.set(el.dataset.seat!, now);
    });
    spots.current = next;
  }, [key]);
  return floor;
}

function Floor({ name, seats, runId, end }: { name: string; seats: Seat[]; runId: string; end?: boolean }) {
  const stuck = seats.filter((s) => s.status === "left").length;
  return (
    <div className="grid border-b-2 border-line px-4 last:border-0 sm:grid-cols-[11rem_1fr] sm:px-6">
      <div className="flex items-baseline justify-between gap-3 pt-3 sm:flex-col sm:justify-end sm:gap-0 sm:py-3">
        <h3 className={`max-w-full truncate font-semibold ${end ? "text-there" : ""}`} title={name}>{name}</h3>
        <p className="shrink-0 text-sm text-soft tabular-nums">{end ? `${seats.length} ${seats.length === 1 ? "person" : "people"}` : stuck ? `${stuck} gave up here` : seats.length ? `${seats.length} here` : "Passed through"}</p>
      </div>
      <ul className="flex min-h-16 flex-wrap items-end gap-x-1 pt-2">
        {seats.map((s) => (
          <li key={s.id} data-seat={s.id} className="group relative">
            <Link href={`/run/${runId}/visitor/${s.id}`} aria-label={`${s.persona.name}, ${s.persona.age}: ${doing[s.status]}`} className="block px-0.5 transition-transform duration-150 hover:-translate-y-1"><Person persona={s.persona} seat={s.seat} status={s.status} /></Link>
            <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 hidden w-60 -translate-x-1/2 rounded-lg bg-ink px-3 py-2 text-sm text-white group-hover:block group-focus-within:block max-sm:!hidden">
              <b>{s.persona.name}, {s.persona.age}</b><span className="opacity-75"> {doing[s.status]}</span>
              {(s.thought || s.ending) && <p className="mt-1 leading-snug">{s.status === "left" ? s.ending ?? s.thought : s.thought}</p>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Crowd({ first }: { first: Snapshot }) {
  const { data: { run, seats, pages, issues }, live, lost } = useRun(first);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const floors = useWalking(seats.map((s) => `${s.last_page}${s.status}`).join());
  const count = (status: Seat["status"]) => seats.filter((s) => s.status === status).length;
  const outside = seats.filter((s) => !s.last_page && s.status !== "reached");
  const talking = seats.filter((s) => s.status === "visiting" && s.thought).slice(0, 4);

  const headline = run.status === "visiting"
    ? `${count("visiting")} looking around, ${count("reached") + count("left")} of ${run.crowd} finished`
    : run.status === "reading" ? "Everyone is back. Reading their notes"
    : run.status === "failed" ? "The visit could not finish"
    : `${count("reached")} of ${count("reached") + count("left")} got there`;

  async function stop() {
    setBusy(true);
    await fetch(`/api/runs/${run.id}/stop`, { method: "POST" }).catch(() => {});
    setBusy(false);
  }
  async function remove() {
    if (!confirm("Delete this visit and its recordings?")) return;
    setBusy(true);
    const response = await fetch(`/api/runs/${run.id}`, { method: "DELETE" }).catch(() => null);
    if (response?.ok) { router.push("/"); router.refresh(); } else setBusy(false);
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 pt-4">
        <div className="min-w-0">
          <p className="truncate text-soft"><a href={run.url} target="_blank" rel="noreferrer" className="font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-ink">{new URL(run.url).host}</a></p>
          <h1 aria-live="polite" className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{headline}</h1>
          <p className="mt-2 max-w-2xl text-soft">They came to: {run.goal}</p>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-soft">AI cost ${run.cost.toFixed(2)}</span>
          {run.status === "visiting" && <button onClick={stop} disabled={busy} className="rounded-lg border border-line bg-white px-4 py-2 font-semibold hover:border-ink disabled:opacity-50">Send everyone home</button>}
          {!live && <button onClick={remove} disabled={busy} className="rounded-lg border border-line bg-white px-4 py-2 font-semibold hover:border-ink disabled:opacity-50">Delete</button>}
        </div>
      </div>
      {run.status === "done" && <VisitAgain run={run} />}
      {lost && live && <p role="status" className="mt-4 text-stuck">Lost touch with the crowd. Trying again.</p>}
      {run.problem && <p role="alert" className="mt-4 rounded-lg bg-stuck-pale px-4 py-3 text-stuck">{run.problem}</p>}

      <section aria-label="Where everyone is" ref={floors} className="mt-8 rounded-2xl bg-floor">
        {outside.length > 0 && <Floor name="Outside" seats={outside} runId={run.id} />}
        {pages.map((p) => <Floor key={p} name={pageName(p)} seats={seats.filter((s) => s.last_page === p && s.status !== "reached")} runId={run.id} />)}
        <Floor name="Got there" seats={seats.filter((s) => s.status === "reached")} runId={run.id} end />
      </section>

      {talking.length > 0 && (
        <section aria-label="What they are thinking" className="mt-6 grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {talking.map((s) => (
            <Link key={s.id} href={`/run/${run.id}/visitor/${s.id}`} className="flex items-end gap-3">
              <Person persona={s.persona} seat={s.seat} status="standing" size={48} />
              <p className="mb-3 rounded-xl rounded-bl-none border border-line bg-white px-3.5 py-2.5 leading-snug">{s.thought}</p>
            </Link>
          ))}
        </section>
      )}
      {!live && run.status !== "failed" && <Issues issues={issues} seats={seats} runId={run.id} />}
    </>
  );
}
