import { Check, Minus, X } from "lucide-react";
import type { Persona, VisitStatus } from "@/lib/types";
import { Face } from "./Face";

const marks = {
  reached: { icon: Check, look: "bg-good" },
  left: { icon: X, look: "bg-bad" },
  failed: { icon: Minus, look: "bg-ok" },
  stopped: { icon: Minus, look: "bg-muted" },
};

export function Avatar({
  persona,
  status,
  size = 36,
  mark: marked = true,
}: {
  persona: Persona;
  status?: VisitStatus;
  size?: number;
  mark?: boolean;
}) {
  const mark =
    marked && status && status !== "waiting" && status !== "visiting" ? marks[status] : undefined;
  const Icon = mark?.icon;
  const badge = Math.max(14, Math.round(size * 0.38));
  return (
    <span
      aria-hidden
      className="group/face relative inline-block shrink-0"
      style={{ width: size, height: size }}
    >
      <span
        className={`block size-full overflow-hidden rounded-full ${status === "waiting" ? "opacity-50" : ""}`}
      >
        <Face persona={persona} status={status} />
      </span>
      {Icon && (
        <span
          className={`absolute -right-0.5 -bottom-0.5 grid place-items-center rounded-full text-card ring-2 ring-card ${mark!.look}`}
          style={{ width: badge, height: badge }}
        >
          <Icon size={badge - 5} strokeWidth={3.5} />
        </span>
      )}
      {status === "visiting" && (
        <span className="absolute right-0 bottom-0 size-2.5 animate-breathe rounded-full border-2 border-card bg-brand" />
      )}
    </span>
  );
}
