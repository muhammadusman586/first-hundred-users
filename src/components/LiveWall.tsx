import Link from "next/link";
import type { Seat } from "@/lib/views";
import { Avatar } from "./Avatar";
import { Card } from "./ui";
import { pageName } from "./words";

export function LiveWall({ seats, runId }: { seats: Seat[]; runId: string }) {
  const inside = seats.filter((s) => s.status === "visiting").slice(0, 6);
  return (
    <section
      aria-label="What visitors see right now"
      className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
    >
      {inside.map((s) => (
        <Link
          key={s.id}
          href={`/run/${runId}/visitor/${s.id}`}
          className="group block animate-rise rounded-xl max-sm:nth-[n+4]:hidden"
        >
          <Card className="h-full overflow-hidden transition-[translate,background-color] duration-150 group-hover:-translate-y-0.5 group-hover:bg-tint-strong">
            <div className="aspect-16/9 overflow-hidden border-b border-line bg-tint">
              {s.steps > 0 ? (
                <img
                  src={`/api/shots/${s.id}/${s.steps}`}
                  alt={`What ${s.persona.name} sees now`}
                  className="size-full object-cover object-top"
                />
              ) : (
                <div className="grid size-full place-items-center">
                  <p className="flex items-center gap-2 text-sm text-muted">
                    <span aria-hidden className="size-1.5 animate-breathe rounded-full bg-brand" />
                    Opening the website
                  </p>
                </div>
              )}
            </div>
            <div className="flex gap-3 p-4">
              <Avatar persona={s.persona} status={s.status} size={36} />
              <div className="min-w-0 grow">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-medium">{s.persona.name}</span>
                  <span className="truncate font-mono text-xs text-muted tabular-nums">
                    {s.steps ? `${s.steps} · ${pageName(s.last_page ?? "/")}` : ""}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 min-h-10 text-sm text-muted">
                  {s.thought ?? "Their first screen shows up here."}
                </p>
              </div>
            </div>
          </Card>
        </Link>
      ))}
    </section>
  );
}
