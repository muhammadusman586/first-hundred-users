import { labels } from "@/lib/review";
import { ArrowRight, CircleCheck, Footprints, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { guestsOf, share, type Problem, type Trip } from "@/lib/overview";
import { Avatar } from "../Avatar";
import { button, Card, Chip, Empty, Meter, type Mood } from "../ui";
import { limits, pageName } from "../words";

export const states: Record<Trip["status"], { label: string; mood: Mood; live?: boolean }> = {
  visiting: { label: "Visiting now", mood: "brand", live: true },
  reading: { label: "Reading notes", mood: "brand", live: true },
  done: { label: "Finished", mood: "good" },
  stopped: { label: "Stopped", mood: "ok" },
  failed: { label: "Could not finish", mood: "bad" },
};

const time = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
export const more =
  "inline-flex min-h-9 items-center gap-1.5 text-sm text-muted transition-colors hover:text-ink max-sm:min-h-11";

export const NoVisits = () => (
  <Empty
    icon={Footprints}
    title="No visits yet"
    note="Send your first five visitors. What they did and where they got stuck will show up here."
  >
    <Link href="/app/new" className={button.primary}>
      Send visitors
    </Link>
  </Empty>
);

export function VisitChart({ trips }: { trips: Trip[] }) {
  const bars = trips
    .filter((t) => !t.single && t.reached + t.gaveUp > 0)
    .slice(0, 12)
    .reverse();
  const mixed = new Set(bars.map((t) => t.site)).size > 1;
  if (!bars.length)
    return (
      <p className="grid h-56 place-items-center text-sm text-muted">
        Finished visits will be charted here
      </p>
    );
  return (
    <div className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3">
      <div
        aria-hidden
        className="flex h-56 flex-col justify-between text-right font-mono text-xs leading-none text-muted tabular-nums"
      >
        <span>100%</span>
        <span>50%</span>
        <span>0%</span>
      </div>
      <div className="relative h-56">
        <div aria-hidden className="absolute inset-0 flex flex-col justify-between">
          {[0, 1, 2].map((n) => (
            <span key={n} className="border-t border-dashed border-rail" />
          ))}
        </div>
        <ul className="relative flex h-full items-end has-[a:hover]:[&>li:not(:hover)]:opacity-50 justify-around gap-1.5 sm:gap-3">
          {bars.map((t, i) => {
            const all = t.reached + t.gaveUp;
            return (
              <li
                key={t.id}
                className={`h-full max-w-14 min-w-0 flex-1 transition-opacity duration-200 ${i < bars.length - 6 ? "max-sm:hidden" : ""}`}
              >
                <Link
                  href={`/run/${t.id}`}
                  aria-label={`${t.site}, ${day.format(new Date(t.created_at))}: ${t.reached} got there, ${t.gaveUp} gave up`}
                  className="group relative flex h-full flex-col rounded-md"
                >
                  <span
                    className="flex flex-1 animate-grow flex-col gap-0.5"
                    style={{ animationDelay: `${i * 40}ms` }}
                  >
                    <span
                      className="rounded-md bg-bad opacity-25 transition-opacity group-hover:opacity-45"
                      style={{ flexGrow: t.gaveUp, flexBasis: 0 }}
                    />
                    {t.reached > 0 && (
                      <span
                        className="rounded-md bg-good"
                        style={{ flexGrow: t.reached, flexBasis: 0 }}
                      />
                    )}
                  </span>
                  <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden origin-bottom -translate-x-1/2 scale-95 opacity-0 transition-[opacity,scale,display] transition-discrete duration-150 ease-out rounded-lg border border-line bg-card px-3 py-2 text-xs whitespace-nowrap shadow-card group-hover:block group-hover:scale-100 group-hover:opacity-100 group-focus-visible:block group-focus-visible:scale-100 group-focus-visible:opacity-100 starting:group-hover:scale-95 starting:group-hover:opacity-0">
                    <span className="block font-medium">{t.site}</span>
                    <span className="mt-0.5 block text-muted">
                      {t.reached} of {all} got there
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      <span />
      <ul aria-hidden className="mt-2.5 flex justify-around gap-1.5 sm:gap-3">
        {bars.map((t, i) => (
          <li
            key={t.id}
            className={`max-w-14 min-w-0 flex-1 text-center text-xs text-muted ${i < bars.length - 6 ? "max-sm:hidden" : ""}`}
          >
            <span className="block font-mono text-ink-2 tabular-nums">
              {t.reached}/{t.reached + t.gaveUp}
            </span>
            <span className="mt-0.5 block truncate">
              {mixed ? t.site.replace(/^www\./, "") : day.format(new Date(t.created_at))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export const byLimit = (all: Trip[]) => {
  const guests = guestsOf(all);
  return limits
    .map((limit) => {
      const own = guests.filter((g) => limit.has(g.persona));
      return { limit, guests: own, reached: own.filter((g) => g.status === "reached").length };
    })
    .filter((l) => l.guests.length)
    .sort((a, b) => a.reached / a.guests.length - b.reached / b.guests.length);
};

export function Struggles({ trips }: { trips: Trip[] }) {
  return (
    <ul className="grid gap-4">
      {byLimit(trips)
        .slice(0, 6)
        .map(({ limit, guests, reached }) => (
          <li key={limit.id}>
            <div className="flex items-center gap-2.5 text-sm">
              <limit.icon size={16} strokeWidth={1.75} className="shrink-0 text-muted" />
              <span className="flex-1 truncate">{limit.label}</span>
              <span className="font-mono text-ink-2 tabular-nums">
                {share(reached, guests.length)}%
              </span>
            </div>
            <Meter
              className="mt-2 h-1.5"
              parts={[{ value: reached, mood: "good" }]}
              max={guests.length}
            />
          </li>
        ))}
    </ul>
  );
}

export function ProblemRows({
  problems,
  site,
  allDismissed,
}: {
  problems: Problem[];
  site?: boolean;
  allDismissed?: boolean;
}) {
  if (!problems.length)
    return (
      <p className="flex items-center gap-2.5 px-5 py-8 text-sm text-muted">
        <CircleCheck size={16} strokeWidth={1.75} className="text-tone-green" />
        {allDismissed
          ? "All reported problems have been dismissed."
          : "No problems in the latest finished visit"}
      </p>
    );
  return (
    <ul className="divide-y divide-line">
      {problems.map((p) => (
        <li key={p.id}>
          <Link
            href={
              p.review === "dismissed"
                ? `/run/${p.run_id}?dismissed=${p.rank}#dismissed`
                : `/run/${p.run_id}?issue=${p.rank}`
            }
            className="group flex items-start gap-3.5 px-5 py-4 transition-colors hover:bg-tint"
          >
            <TriangleAlert
              size={16}
              strokeWidth={1.75}
              className={`mt-0.5 shrink-0 ${p.stopped ? "text-tone-rose" : "text-tone-amber"}`}
            />
            <span className="flex min-w-0 flex-1 flex-col gap-x-8 gap-y-2.5 sm:flex-row sm:items-center">
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{p.title}</span>
                <span className="mt-0.5 block truncate text-sm text-muted">
                  {p.review && `${labels[p.review]} · `}
                  {site && `${p.site} · `}
                  {pageName(p.page)}
                </span>
              </span>
              <span className="block shrink-0 text-sm text-muted sm:w-48">
                <span className="flex justify-between gap-3">
                  <span>
                    <span className="font-mono text-ink-2 tabular-nums">
                      {p.visitors}/{p.crowd}
                    </span>{" "}
                    hit it
                  </span>
                  {p.stopped > 0 && (
                    <span className="text-bad">
                      <span className="font-mono tabular-nums">{p.stopped}</span> gave up
                    </span>
                  )}
                </span>
                <Meter
                  className="mt-2 h-1.5"
                  parts={[
                    { value: p.stopped, mood: "bad" },
                    { value: p.visitors - p.stopped, mood: "ok" },
                  ]}
                  max={p.crowd}
                />
              </span>
            </span>
            <ArrowRight
              size={14}
              strokeWidth={1.75}
              aria-hidden
              className="mt-1 max-sm:hidden -translate-x-1 shrink-0 opacity-0 transition-[translate,opacity] duration-200 ease-out group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function VisitTable({ trips }: { trips: Trip[] }) {
  return (
    <div className="text-sm">
      <div
        aria-hidden
        className="grid grid-cols-[minmax(0,1.6fr)_8.5rem_minmax(0,1fr)_6rem_8rem_7rem] gap-4 border-b border-line px-5 py-2.5 text-xs font-medium text-muted max-xl:hidden"
      >
        {["Website and goal", "Visitors", "Got there", "Problems", "Status", "When"].map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>
      <ul className="divide-y divide-line">
        {trips.map((t) => {
          const state =
            t.status === "visiting" &&
            !t.guests.some((g) => ["waiting", "visiting"].includes(g.status))
              ? { label: "Wrapping up", mood: "brand" as const, live: false }
              : states[t.status];
          return (
            <li key={t.id}>
              <Link
                href={`/run/${t.id}`}
                className="group grid items-center gap-x-4 gap-y-3 px-5 py-3.5 transition-colors hover:bg-tint max-xl:grid-cols-[minmax(0,1fr)_auto] xl:grid-cols-[minmax(0,1.6fr)_8.5rem_minmax(0,1fr)_6rem_8rem_7rem]"
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="truncate">{t.site}</span>
                    <ArrowRight
                      size={14}
                      strokeWidth={1.75}
                      aria-hidden
                      className="-translate-x-1 shrink-0 opacity-0 transition-[translate,opacity] duration-200 ease-out group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
                    />
                  </span>
                  <span className="block truncate text-muted">{t.goal}</span>
                </span>
                <span className="flex items-center max-xl:justify-self-end">
                  <span className="flex -space-x-2">
                    {t.guests.slice(0, 4).map((g) => (
                      <span key={g.id} className="rounded-full ring-2 ring-card">
                        <Avatar persona={g.persona} status={g.status} mark={false} size={26} />
                      </span>
                    ))}
                  </span>
                  {t.crowd > 4 && (
                    <span className="ml-2 font-mono text-xs text-muted tabular-nums">
                      +{t.crowd - 4}
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-3">
                  <Meter
                    className="h-1.5 max-w-32 flex-1"
                    parts={[{ value: t.reached, mood: "good" }]}
                    max={t.crowd}
                  />
                  <span className="font-mono text-ink-2 tabular-nums">
                    {t.reached}/{t.crowd}
                  </span>
                </span>
                <span className="text-ink-2 max-xl:hidden">
                  {t.status === "done" ? (
                    <span className="font-mono tabular-nums">{t.issues}</span>
                  ) : (
                    <span className="text-muted">
                      {t.status === "visiting" || t.status === "reading" ? "None yet" : "Not read"}
                    </span>
                  )}
                </span>
                <span className="max-xl:justify-self-end">
                  {t.status === "done" ? (
                    <span className="text-muted">{state.label}</span>
                  ) : (
                    <Chip mood={state.mood} live={state.live}>
                      {state.label}
                    </Chip>
                  )}
                </span>
                <time
                  dateTime={new Date(t.created_at).toISOString()}
                  className="text-muted tabular-nums max-xl:col-span-2 max-xl:text-xs"
                >
                  {time.format(new Date(t.created_at))}
                </time>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Panel({
  title,
  note,
  href,
  link,
  children,
  className = "",
  flush,
}: {
  title: string;
  note?: string;
  href?: string;
  link?: string;
  children: React.ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <Card className={`flex min-w-0 flex-col ${className}`}>
      <div
        className={`flex justify-between gap-4 px-5 pt-4 ${note ? "items-start" : "items-center"} ${flush ? "border-b border-line pb-3.5" : "pb-5"}`}
      >
        <div>
          <h2 className="font-semibold tracking-tight">{title}</h2>
          {note && <p className="mt-0.5 text-sm text-muted">{note}</p>}
        </div>
        {href && (
          <Link href={href} className={`${more} shrink-0`}>
            {link}
            <ArrowRight size={14} strokeWidth={1.75} />
          </Link>
        )}
      </div>
      <div className={flush ? "" : "px-5 pb-5"}>{children}</div>
    </Card>
  );
}

const chip =
  "inline-flex min-h-9 max-w-60 shrink-0 items-center rounded-lg border border-line px-3 text-sm text-muted transition-colors hover:bg-tint hover:text-ink aria-[current=true]:border-field aria-[current=true]:bg-card aria-[current=true]:text-ink max-sm:min-h-11";

export function SiteFilter({
  sites,
  site,
  base,
  keep = {},
}: {
  sites: string[];
  site?: string;
  base: string;
  keep?: Record<string, string>;
}) {
  if (sites.length < 2) return null;
  const to = (query: Record<string, string>) => {
    const search = new URLSearchParams({ ...query, ...keep }).toString();
    return search ? `${base}?${search}` : base;
  };
  return (
    <nav
      aria-label="Choose a website"
      className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0"
    >
      <Link href={to({})} aria-current={!site} className={chip}>
        All websites
      </Link>
      {sites.map((s) => (
        <Link key={s} href={to({ site: s })} aria-current={s === site} className={chip}>
          <span className="truncate">{s}</span>
        </Link>
      ))}
    </nav>
  );
}

export const Title = ({ children, note }: { children: React.ReactNode; note: React.ReactNode }) => (
  <div>
    <h1 className="text-2xl font-semibold tracking-tight">{children}</h1>
    <p className="mt-1 text-muted">{note}</p>
  </div>
);
