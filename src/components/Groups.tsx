import type { Seat } from "@/lib/views";
import { Card, CardTitle, Meter } from "./ui";
import { limits } from "./words";

export function Groups({ seats }: { seats: Seat[] }) {
  const over = seats.filter((s) => s.status === "reached" || s.status === "left");
  const groups = limits
    .map((limit) => {
      const mine = over.filter((s) => limit.has(s.persona));
      return {
        limit,
        total: mine.length,
        reached: mine.filter((s) => s.status === "reached").length,
      };
    })
    .filter((g) => g.total > 0)
    .sort((a, b) => a.reached / a.total - b.reached / b.total || b.total - a.total);
  return (
    <Card className="p-5 sm:p-6">
      <CardTitle note="Hardest hit first">Who got there</CardTitle>
      <ul className="mt-5 grid gap-4">
        {groups.map(({ limit: { id, label, icon: Icon }, total, reached }) => (
          <li key={id}>
            <div className="flex items-center gap-2.5 text-sm">
              <Icon size={16} strokeWidth={1.75} className="shrink-0 text-muted" />
              <span className="grow">{label}</span>
              <span className="text-muted tabular-nums">
                <span className="text-ink">{reached}</span> of {total}
              </span>
            </div>
            <Meter
              className="mt-1.5 h-1.5"
              parts={[{ value: reached, mood: "good" }]}
              max={total}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}
