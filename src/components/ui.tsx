import type { LucideIcon } from "lucide-react";
import Link from "next/link";

export type Tone = "orange" | "green" | "rose" | "amber" | "plain";
export type Mood = "good" | "ok" | "bad" | "brand" | "plain";

const tones: Record<Tone, string> = {
  orange: "text-tone-orange",
  green: "text-tone-green",
  rose: "text-tone-rose",
  amber: "text-tone-amber",
  plain: "text-muted",
};

const moods: Record<Mood, string> = {
  good: "text-good",
  ok: "text-ok",
  bad: "text-bad",
  brand: "text-brand",
  plain: "text-ink-2",
};

const fills: Record<Mood, string> = {
  good: "bg-good",
  ok: "bg-ok-fill",
  bad: "bg-bad",
  brand: "bg-brand",
  plain: "bg-ink-2",
};

const press =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-[color,background-color,border-color,scale] duration-150 ease-out active:scale-[0.97] disabled:scale-100 disabled:opacity-50 max-sm:min-h-11";
export const button = {
  primary: `${press} bg-press text-press-ink hover:bg-press-hover`,
  quiet: `${press} border border-line bg-card text-ink hover:border-rail hover:bg-tint-strong`,
};

export function PageHeader({
  eyebrow,
  title,
  note,
  actions,
}: {
  eyebrow: React.ReactNode;
  title: React.ReactNode;
  note?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium tracking-wide text-muted uppercase">
          {eyebrow}
        </div>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1>
        {note && <div className="mt-1.5 max-w-3xl text-muted">{note}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ className = "", ...rest }: React.ComponentProps<"section">) {
  return (
    <section
      className={`rounded-xl border border-line bg-card shadow-card ${className}`}
      {...rest}
    />
  );
}

export function CardTitle({
  children,
  note,
  action,
}: {
  children: React.ReactNode;
  note?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">{children}</h2>
        {note && <p className="mt-0.5 text-sm text-muted">{note}</p>}
      </div>
      {action}
    </div>
  );
}

export function IconTile({ icon: Icon, tone = "plain" }: { icon: LucideIcon; tone?: Tone }) {
  return (
    <span
      className={`grid size-8 shrink-0 place-items-center rounded-lg border border-tint-strong bg-tint transition-colors duration-200 group-hover:border-rail ${tones[tone]}`}
    >
      <Icon size={16} strokeWidth={1.75} />
    </span>
  );
}

export function Chip({
  icon: Icon,
  mood = "plain",
  live,
  children,
}: {
  icon?: LucideIcon;
  mood?: Mood;
  live?: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-line bg-tint px-2.5 py-0.5 text-xs leading-5 font-medium tracking-normal normal-case ${moods[mood]}`}
    >
      {live && <span className={`size-1.5 animate-breathe rounded-full ${fills[mood]}`} />}
      {Icon && <Icon size={13} strokeWidth={1.75} className="shrink-0" />}
      {children}
    </span>
  );
}

export function Meter({
  parts,
  max,
  className = "h-1.5",
}: {
  parts: { value: number; mood: Mood }[];
  max: number;
  className?: string;
}) {
  return (
    <span aria-hidden className={`block overflow-hidden rounded-full bg-tint-strong ${className}`}>
      <span className="flex size-full animate-fill gap-px">
        {parts.map(
          (p, i) =>
            p.value > 0 && (
              <span
                key={i}
                className={`transition-[width] duration-500 ${fills[p.mood]}`}
                style={{ width: `${(p.value / Math.max(max, 1)) * 100}%` }}
              />
            ),
        )}
      </span>
    </span>
  );
}

export function Stat({
  icon,
  tone,
  label,
  value,
  of,
  note,
  href,
  className = "",
  children,
}: {
  icon: LucideIcon;
  tone?: Tone;
  label: string;
  value: React.ReactNode;
  of?: React.ReactNode;
  note?: React.ReactNode;
  href?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <Card
      className={`group flex flex-col p-5 transition-[border-color,background-color,translate] duration-200 ease-out hover:border-rail max-sm:p-3.5 ${href ? "relative hover:-translate-y-0.5 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand" : ""} ${className}`}
    >
      <div className="flex items-center gap-2.5 max-sm:*:first:hidden">
        <IconTile icon={icon} tone={tone} />
        <h2 className="text-sm text-muted">
          {href ? (
            <Link
              href={href}
              className="outline-none after:absolute after:inset-0 after:rounded-xl"
            >
              {label}
            </Link>
          ) : (
            label
          )}
        </h2>
      </div>
      <p className="mt-4 font-mono text-3xl font-medium tracking-tight tabular-nums max-sm:mt-1 max-sm:text-2xl">
        {value}
        {of !== undefined && <span className="text-base text-muted"> / {of}</span>}
      </p>
      {note && <p className="mt-1 text-sm text-muted">{note}</p>}
      {children && <div className="mt-auto pt-4 max-sm:pt-2.5">{children}</div>}
    </Card>
  );
}

export type Fact = { label: string; value: React.ReactNode; note?: React.ReactNode };

export function Facts({ facts }: { facts: Fact[] }) {
  return (
    <Card className="overflow-hidden">
      <dl className="-mt-px -ml-px grid grid-cols-2 lg:grid-cols-4">
        {facts.map((f) => (
          <div
            key={f.label}
            className="min-w-0 border-t border-l border-line px-5 py-4 max-sm:px-4"
          >
            <dt className="text-sm text-muted">{f.label}</dt>
            <dd>
              <span className="mt-1 block font-mono text-2xl font-medium tracking-tight tabular-nums">
                {f.value}
              </span>
              {f.note && <span className="line-clamp-2 text-sm text-muted">{f.note}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export function Setting({
  title,
  note,
  children,
}: {
  title: string;
  note: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-x-10 gap-y-4 border-t border-line pt-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <div>
        <h2 className="font-semibold tracking-tight">{title}</h2>
        <div className="mt-1.5 text-sm leading-6 text-muted">{note}</div>
      </div>
      <Card className="min-w-0 p-5 sm:p-6">{children}</Card>
    </section>
  );
}

export function Empty({
  icon,
  tone,
  title,
  note,
  children,
}: {
  icon: LucideIcon;
  tone?: Tone;
  title: string;
  note?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center px-6 py-14 text-center">
      <IconTile icon={icon} tone={tone} />
      <h2 className="mt-4 text-lg font-semibold tracking-tight">{title}</h2>
      {note && <p className="mt-1 max-w-md text-muted">{note}</p>}
      {children && <div className="mt-5">{children}</div>}
    </Card>
  );
}

export const Skeleton = ({ className = "" }: { className?: string }) => (
  <span aria-hidden className={`block animate-breathe rounded-lg bg-tint-strong ${className}`} />
);
