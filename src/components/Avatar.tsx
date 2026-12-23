import { Check, Minus, X } from "lucide-react";
import type { Persona, VisitStatus } from "@/lib/types";

const marks = { reached: { icon: Check, look: "text-good" }, left: { icon: X, look: "text-bad" }, failed: { icon: Minus, look: "text-ok" }, stopped: { icon: Minus, look: "text-muted" } };

export function Avatar({ persona, status, size = 36 }: { persona: Persona; status?: VisitStatus; size?: number }) {
  const mark = status && status !== "waiting" && status !== "visiting" ? marks[status] : undefined;
  const Icon = mark?.icon;
  const badge = Math.max(14, Math.round(size * 0.4));
  return (
    <span aria-hidden className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <span className={`grid size-full place-items-center rounded-full border bg-card font-medium text-ink-2 ${status === "waiting" ? "border-dashed border-faint opacity-80" : "border-line"}`} style={{ fontSize: Math.max(10, size * 0.33) }}>
        <span className="grid size-full place-items-center rounded-full bg-tint-strong">{persona.name.slice(0, 2)}</span>
      </span>
      {Icon && <span className={`absolute -right-0.5 -bottom-0.5 grid place-items-center rounded-full border border-line bg-card ${mark!.look}`} style={{ width: badge, height: badge }}><Icon size={badge - 5} strokeWidth={3} /></span>}
      {status === "visiting" && <span className="absolute right-0 bottom-0 size-2.5 animate-breathe rounded-full border-2 border-card bg-brand" />}
    </span>
  );
}
