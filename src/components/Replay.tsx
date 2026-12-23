"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Persona, Step, Visit } from "@/lib/types";
import { pageName } from "./Crowd";
import { Person } from "./Person";

const did = (s: Step) => ({ click: `Pressed ${s.target}`, type: `Filled in ${s.target}`, scroll_down: "Scrolled down", scroll_up: "Scrolled up", back: "Went back", wait: "Waited", finished: "Finished", leave: "Gave up" })[s.action] ?? s.action;
const traits = (p: Persona) => [p.device === "laptop" ? "On a laptop" : `On a ${p.device}`, p.hands === "keyboard" && "keyboard only", p.sight === "weak" && "weak eyesight", p.line === "slow" && "slow connection", p.english === "basic" && "basic English", p.temper].filter(Boolean).join(", ");
const verdict = { reached: "Got there", left: "Gave up", visiting: "Still looking around", waiting: "Waiting outside", failed: "Could not open the site", stopped: "Sent home early" };

export function Replay({ runId, visit, steps, start }: { runId: string; visit: Visit; steps: Step[]; start: number }) {
  const [at, setAt] = useState(Math.min(start, Math.max(steps.length, 1)) - 1);
  const [playing, setPlaying] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const step = steps[at];
  const move = useCallback((to: number) => setAt(Math.max(0, Math.min(steps.length - 1, to))), [steps.length]);

  useEffect(() => {
    if (!playing) return;
    if (at >= steps.length - 1) { setPlaying(false); return; }
    const timer = setTimeout(() => move(at + 1), 1400 + steps[at].thought.length * 28);
    return () => clearTimeout(timer);
  }, [playing, at, steps, move]);

  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") { setPlaying(false); move(at + 1); }
      if (event.key === "ArrowLeft") { setPlaying(false); move(at - 1); }
    };
    addEventListener("keydown", keys);
    return () => removeEventListener("keydown", keys);
  }, [at, move]);

  useEffect(() => {
    const row = list.current?.children[at] as HTMLElement | undefined;
    if (row && list.current) list.current.scrollTo({ top: row.offsetTop - 90, behavior: "smooth" });
  }, [at]);

  const p = visit.persona;
  const box = step?.box;
  return (
    <>
      <Link href={`/run/${runId}`} className="text-soft underline decoration-line underline-offset-4 hover:text-ink">Back to the crowd</Link>
      <div className="mt-5 flex items-end gap-4">
        <Person persona={p} seat={visit.seat} status={visit.status} size={76} />
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{p.name}, {p.age}</h1>
          <p className="text-soft">{traits(p)}</p>
        </div>
      </div>
      <p className="mt-4 max-w-2xl">{p.about}</p>
      <p className="mt-2 max-w-2xl"><b className={visit.status === "reached" ? "text-there" : visit.status === "left" ? "text-stuck" : ""}>{verdict[visit.status]}.</b> {visit.ending}</p>

      {!step ? <p className="mt-10 text-soft">No recording for this visitor yet.</p> : (
        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_21rem]">
          <div>
            <div className="flex justify-center rounded-2xl bg-floor p-3 sm:p-5">
              <div className={`relative overflow-hidden rounded-lg border border-line bg-white ${p.device === "laptop" ? "w-full" : "w-full max-w-72"}`} style={{ aspectRatio: p.device === "laptop" ? "1280/720" : p.device === "phone" ? "390/760" : "340/600" }}>
                <img key={at} src={`/api/shots/${visit.id}/${step.n}`} alt={`What ${p.name} saw on ${pageName(step.page)}`} className="size-full" />
                {box && <span aria-hidden className="absolute rounded-md outline-4 outline-go" style={{ left: `${(box.x / box.vw) * 100}%`, top: `${(box.y / box.vh) * 100}%`, width: `${(box.w / box.vw) * 100}%`, height: `${(box.h / box.vh) * 100}%` }} />}
              </div>
            </div>
            <div className="mt-4 flex items-start gap-4">
              <button onClick={() => { if (at >= steps.length - 1) setAt(0); setPlaying(!playing); }} className="w-24 shrink-0 rounded-lg bg-go px-4 py-2.5 font-semibold text-white hover:bg-go-deep active:scale-[.98]">{playing ? "Pause" : "Play"}</button>
              <div aria-live="polite" className="min-h-24">
                <p className="text-xl leading-snug">{step.thought}</p>
                {step.snag && <p className="mt-2 text-stuck">{step.snag}</p>}
              </div>
            </div>
            <Patience steps={steps} at={at} move={(n) => { setPlaying(false); move(n); }} />
          </div>
          <ol ref={list} className="relative max-h-[38rem] overflow-y-auto border-y border-line lg:border-y-0">
            {steps.map((s, i) => (
              <li key={s.n}>
                <button aria-current={i === at ? "step" : undefined} onClick={() => { setPlaying(false); setAt(i); }} className="grid w-full grid-cols-[1.75rem_1fr] rounded-lg px-3 py-2.5 text-left hover:bg-floor aria-[current]:bg-floor">
                  <span className="text-soft tabular-nums">{s.n}</span>
                  <span className="min-w-0"><span className="block truncate font-semibold">{did(s)}</span><span className={`block truncate text-sm ${s.snag ? "text-stuck" : "text-soft"}`}>{s.snag ?? pageName(s.page)}</span></span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </>
  );
}

function Patience({ steps, at, move }: { steps: Step[]; at: number; move: (n: number) => void }) {
  return (
    <div className="mt-6">
      <p className="text-sm text-soft">Patience</p>
      <div className="mt-1 flex h-14 items-end gap-1">
        {steps.map((s, i) => (
          <button key={s.n} onClick={() => move(i)} aria-label={`Step ${s.n}, patience ${s.patience} of 5`} className="flex h-full flex-1 items-end">
            <span className={`block w-full rounded-sm transition-opacity ${s.patience <= 2 ? "bg-stuck" : "bg-ink"} ${i === at ? "" : "opacity-30"}`} style={{ height: `${Math.max(6, s.patience * 20)}%` }} />
          </button>
        ))}
      </div>
    </div>
  );
}
