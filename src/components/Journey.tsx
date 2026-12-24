"use client";
import Link from "next/link";
import { useState } from "react";
import type { Seat, Snapshot } from "@/lib/views";
import { Avatar } from "./Avatar";
import { Card, CardTitle, Meter, type Mood } from "./ui";
import { useWalking } from "./useWalking";
import { doing, pageName } from "./words";

const most = 8;

export function Journey({
  seats,
  pages,
  runId,
  live,
}: {
  seats: Seat[];
  pages: Snapshot["pages"];
  runId: string;
  live: boolean;
}) {
  const [all, setAll] = useState(false);
  const floor = useWalking(seats.map((s) => `${s.last_page}${s.status}`).join() + all);
  const inside = seats.filter((s) => s.last_page);
  const reached = seats.filter((s) => s.status === "reached");
  const rows = pages.map(({ page, visitors }) => {
    const at = inside.filter((s) => s.last_page === page && s.status !== "reached");
    const count = (...of: Seat["status"][]) => at.filter((s) => of.includes(s.status)).length;
    const here = count("visiting"),
      left = count("left"),
      cut = count("failed", "stopped");
    return { page, at, here, left, cut, visitors, going: Math.max(0, visitors - at.length) };
  });
  const keys = [
    ["bg-ink-2", "Carried on", rows.filter((r) => r.going).length],
    ["bg-brand", "Here now", inside.filter((s) => s.status === "visiting").length],
    ["bg-bad", "Gave up here", inside.filter((s) => s.status === "left").length],
    [
      "bg-ok-fill",
      "Cut short here",
      inside.filter((s) => s.status === "failed" || s.status === "stopped").length,
    ],
  ] as const;
  const shown =
    all || rows.length <= most
      ? rows
      : rows.filter((r, i) => i === 0 || r.at.length > 0).slice(0, most);

  return (
    <Card className="p-5 sm:p-6">
      <CardTitle note="Pages in the order visitors usually met them">
        {live ? "Where everyone is" : "Where people dropped off"}
      </CardTitle>
      <ol ref={floor} className="mt-5 grid gap-4">
        {shown.map((r) => (
          <Row
            key={r.page}
            name={`${pageName(r.page)} · ${r.visitors}`}
            seats={live ? r.at : []}
            runId={runId}
            max={inside.length}
            parts={[
              { value: r.going, mood: "plain" },
              { value: r.here, mood: "brand" },
              { value: r.left, mood: "bad" },
              { value: r.cut, mood: "ok" },
            ]}
            note={
              <>
                {r.left > 0 && <span className="text-bad">{r.left} gave up</span>}
                {r.here > 0 && <span className="text-ink">{r.here} here now</span>}
                {r.cut > 0 && <span className="text-ok">{r.cut} cut short</span>}
                {!r.at.length && <span>None lost</span>}
              </>
            }
          />
        ))}
        <Row
          name="Got there"
          seats={live ? reached : []}
          runId={runId}
          max={inside.length}
          parts={[{ value: reached.length, mood: "good" }]}
          note={
            <span className="text-good">
              {reached.length} of {inside.length}
            </span>
          }
        />
      </ol>
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
        {keys.map(
          ([look, label, n]) =>
            n > 0 && (
              <span key={label} className="flex items-center gap-1.5">
                <span className={`size-2 rounded-full ${look}`} />
                {label}
              </span>
            ),
        )}
        {rows.length > most && (
          <button
            type="button"
            onClick={() => setAll(!all)}
            className="touch ml-auto min-h-10 text-sm font-medium text-ink underline underline-offset-4"
          >
            {all ? "Show fewer" : `Show all ${rows.length} pages`}
          </button>
        )}
      </div>
    </Card>
  );
}

function Row({
  name,
  parts,
  max,
  note,
  seats,
  runId,
}: {
  name: string;
  parts: { value: number; mood: Mood }[];
  max: number;
  note: React.ReactNode;
  seats: Seat[];
  runId: string;
}) {
  return (
    <li>
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <h3 className="truncate font-medium" title={name}>
          {name}
        </h3>
        <p className="flex shrink-0 gap-3 text-muted tabular-nums">{note}</p>
      </div>
      <Meter className="mt-1.5 h-2" parts={parts} max={max} />
      {seats.length > 0 && (
        <ul className="mt-2.5 flex flex-wrap gap-1.5 pointer-coarse:gap-y-2.5">
          {seats.map((s) => (
            <li key={s.id} data-seat={s.id}>
              <Link
                href={`/run/${runId}/visitor/${s.id}`}
                title={`${s.persona.name}, ${s.persona.age}`}
                aria-label={`${s.persona.name}: ${doing(s)}`}
                className="touch group block rounded-full transition-[translate] duration-200 ease-out hover:-translate-y-0.5"
              >
                <Avatar persona={s.persona} status={s.status} size={32} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
