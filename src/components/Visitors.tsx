"use client";
import { outcome, outcomes } from "@/lib/outcomes";
import Link from "next/link";
import { useState } from "react";
import type { Seat } from "@/lib/views";
import { Avatar } from "./Avatar";
import { Card, CardTitle, Chip } from "./ui";
import { Tabs } from "./Tabs";
import { doing, limitsOf, plainProblem } from "./words";

const groups = [
  { id: "all", label: "All", of: Object.keys(outcomes) },
  { id: "inside", label: "Inside", of: ["visiting"] },
  { id: "left", label: "Gave up", of: ["left"] },
  { id: "ready", label: outcomes.ready, of: ["ready"] },
  { id: "completed", label: outcomes.completed, of: ["completed"] },
  { id: "reached", label: "Got there", of: ["reached"] },
  { id: "cut", label: "Cut short", of: ["failed", "stopped"] },
];

export function Visitors({
  seats,
  runId,
  note = "Pick anyone to watch their visit",
}: {
  seats: Seat[];
  runId: string;
  note?: string;
}) {
  const [tab, setTab] = useState("all");
  const [over, setOver] = useState<string>();
  const tabs = groups
    .map((g) => ({ ...g, count: seats.filter((s) => g.of.includes(outcome(s))).length }))
    .filter((g) => g.count > 0);
  const now = tabs.find((t) => t.id === tab) ?? tabs[0];
  const shown = seats.filter((s) => now.of.includes(outcome(s)));
  const one =
    shown.find((s) => s.id === over) ?? shown.find((s) => s.ending || s.thought) ?? shown[0];
  return (
    <Card className="p-5 sm:p-6">
      <CardTitle
        note={note}
        action={
          tabs.length > 2 && <Tabs label="Show" tabs={tabs} value={now.id} onChange={setTab} />
        }
      >
        Visitors
      </CardTitle>
      <ul className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-x-1 gap-y-2">
        {shown.map((s) => (
          <li key={s.id}>
            <Link
              href={`/run/${runId}/visitor/${s.id}`}
              onMouseEnter={() => setOver(s.id)}
              onFocus={() => setOver(s.id)}
              aria-label={`${s.persona.name}, ${s.persona.age}: ${doing(s)}`}
              className="group flex flex-col items-center gap-1.5 rounded-lg py-2 text-xs text-muted transition-colors hover:bg-tint-strong hover:text-ink"
            >
              <span className="flex transition-[translate] duration-200 ease-out group-hover:-translate-y-0.5">
                <Avatar persona={s.persona} status={s.status} size={40} />
              </span>
              <span className="max-w-full truncate px-1">{s.persona.name}</span>
            </Link>
          </li>
        ))}
      </ul>
      {one && (
        <div
          aria-hidden
          className="mt-4 hidden min-h-24 items-start gap-4 border-t border-line pt-5 sm:flex"
        >
          <Avatar persona={one.persona} status={one.status} size={44} />
          <div key={one.id} className="min-w-0 animate-rise">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 font-medium">
                {one.persona.name}, {one.persona.age}
              </span>
              {limitsOf(one.persona).map((l) => (
                <Chip key={l.id} icon={l.icon}>
                  {l.label}
                </Chip>
              ))}
            </div>
            <p className="mt-2 line-clamp-2 max-w-3xl text-sm text-muted">
              {one.goal_outcome && <strong>{doing(one)} · </strong>}
              {(one.ending && plainProblem(one.ending)) ?? one.thought ?? "Not inside yet"}
            </p>
          </div>
        </div>
      )}
    </Card>
  );
}
