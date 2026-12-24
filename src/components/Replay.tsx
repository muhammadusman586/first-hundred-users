"use client";
import { outcome, outcomes } from "@/lib/outcomes";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CircleCheck,
  Clapperboard,
  Clock,
  DoorOpen,
  Flag,
  Hourglass,
  MousePointerClick,
  Pause,
  Play,
  TextCursorInput,
  TriangleAlert,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Step, Visit } from "@/lib/types";
import { Avatar } from "./Avatar";
import { Screen } from "./Screen";
import { button, Card, Chip, Empty, IconTile, type Tone } from "./ui";
import { limitsOf, pageName, plainProblem } from "./words";

const named = (target: string | null) =>
  !target
    ? "something"
    : target.startsWith("(")
      ? `something ${target.slice(1, -1).replace("no words", "with no words")}`
      : /^[^\p{L}\p{N}]{1,2}$/u.test(target)
        ? `the ${target} icon`
        : `“${target}”`;
const acts: Record<string, { icon: LucideIcon; say: (s: Step) => string }> = {
  click: { icon: MousePointerClick, say: (s) => `Pressed ${named(s.target)}` },
  type: { icon: TextCursorInput, say: (s) => `Filled in ${named(s.target)}` },
  scroll_down: { icon: ArrowDown, say: () => "Scrolled down" },
  scroll_up: { icon: ArrowUp, say: () => "Scrolled up" },
  back: { icon: Undo2, say: () => "Went back" },
  wait: { icon: Hourglass, say: () => "Waited" },
  finished: { icon: Flag, say: () => "Stopped to check the goal" },
  leave: { icon: DoorOpen, say: () => "Gave up" },
};

const act = (s: Step) => ({
  icon: acts[s.action]?.icon ?? MousePointerClick,
  text: acts[s.action]?.say(s) ?? s.action,
});

const ends: Record<
  Visit["status"],
  { icon: LucideIcon; tone: Tone; say: (n: number, visit: Visit) => string }
> = {
  reached: {
    icon: CircleCheck,
    tone: "green",
    say: (n, v) => `${outcomes[outcome(v)]} in ${n} steps`,
  },
  left: { icon: DoorOpen, tone: "rose", say: (n) => `Gave up at step ${n}` },
  visiting: { icon: Clock, tone: "orange", say: () => "Still inside" },
  waiting: { icon: Clock, tone: "plain", say: () => "Not inside yet" },
  failed: { icon: TriangleAlert, tone: "amber", say: () => "Could not finish" },
  stopped: { icon: TriangleAlert, tone: "amber", say: () => "Sent home early" },
};

export function Replay({
  runId,
  host,
  visit,
  steps,
  start,
  issue,
}: {
  runId: string;
  host: string;
  visit: Visit;
  steps: Step[];
  start: number;
  issue?: string;
}) {
  const last = steps.length - 1;
  const [at, setAt] = useState(Math.max(0, Math.min(start - 1, last)));
  const [playing, setPlaying] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const player = useRef<HTMLDivElement>(null);
  const step = steps[at];
  const go = useCallback(
    (to: number) => {
      setPlaying(false);
      setAt(Math.max(0, Math.min(last, to)));
    },
    [last],
  );

  useEffect(() => {
    if (!playing) return;
    if (at >= last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setAt(at + 1), 1400 + steps[at].thought.length * 28);
    return () => clearTimeout(timer);
  }, [playing, at, last, steps]);

  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        (event.target as HTMLElement).closest?.("input, textarea, select")
      )
        return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        go(at + 1);
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        go(at - 1);
      }
    };
    addEventListener("keydown", keys);
    return () => removeEventListener("keydown", keys);
  }, [at, go]);

  useEffect(() => {
    if (at < last && !visit.shots_gone)
      new Image().src = `/api/shots/${visit.id}/${steps[at + 1].n}`;
    const row = list.current?.children[at] as HTMLElement | undefined;
    if (row) list.current!.scrollTo({ top: row.offsetTop - 80, behavior: "smooth" });
  }, [at, last, steps, visit.id, visit.shots_gone]);

  const show = (to: number) => {
    go(to);
    player.current?.scrollIntoView({ block: "nearest" });
  };
  const p = visit.persona;
  const tall = p.device !== "laptop";
  const end = ends[visit.status];

  const screen = step && (
    <div>
      <Screen
        visit={visit.id}
        n={step.n}
        device={p.device}
        page={step.page}
        alt={`What ${p.name} saw on ${pageName(step.page)}`}
        box={step.box}
        gone={visit.shots_gone}
        after={visit.shots_deleted_after}
        className={tall ? "max-md:max-w-60" : ""}
      />
      {p.sight === "weak" && !visit.shots_gone && (
        <p className={`mx-auto mt-2 text-xs text-muted ${tall ? "max-w-60 md:max-w-72" : ""}`}>
          Blurred on purpose, as {p.name} sees it
        </p>
      )}
    </div>
  );
  const controls = step && (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => go(at - 1)}
          disabled={at === 0}
          aria-label="Step back"
          className={`${button.quiet} w-11 !px-0`}
        >
          <ArrowLeft size={16} strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={() => {
            if (at >= last) setAt(0);
            setPlaying(!playing);
          }}
          className={`${button.primary} w-28`}
        >
          {playing ? <Pause size={16} strokeWidth={1.75} /> : <Play size={16} strokeWidth={1.75} />}
          {playing ? "Pause" : "Play"}
        </button>
        <button
          type="button"
          onClick={() => go(at + 1)}
          disabled={at >= last}
          aria-label="Step forward"
          className={`${button.quiet} w-11 !px-0`}
        >
          <ArrowRight size={16} strokeWidth={1.75} />
        </button>
        <p className="ml-auto text-sm text-muted tabular-nums">
          <span className="max-sm:sr-only">Step </span>
          <span className="font-mono text-ink">{at + 1}</span> of {steps.length}
        </p>
      </div>
      <Patience steps={steps} at={at} go={go} />
    </Card>
  );
  const now = step && <Now step={step} />;
  const timeline = step && (
    <Card className="overflow-hidden">
      <h2 className="border-b border-line px-5 py-3.5 text-sm font-medium">Every step</h2>
      <ol
        ref={list}
        className={`relative p-2 lg:overflow-y-auto ${tall ? "lg:max-h-[38rem]" : "lg:max-h-96"}`}
      >
        {steps.map((s, i) => {
          const { icon: Icon, text } = act(s);
          return (
            <li key={s.n}>
              <button
                type="button"
                aria-current={i === at ? "step" : undefined}
                onClick={() => show(i)}
                className="flex w-full gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors hover:bg-tint focus-visible:-outline-offset-2 aria-[current]:bg-tint-strong"
              >
                <span className="w-5 shrink-0 font-mono text-muted tabular-nums">{s.n}</span>
                <Icon
                  size={16}
                  strokeWidth={1.75}
                  className={`mt-0.5 shrink-0 ${s.snag ? "text-bad" : "text-muted"}`}
                />
                <span className="min-w-0">
                  <span className="line-clamp-2 font-medium">{text}</span>
                  <span className={`mt-0.5 line-clamp-2 ${s.snag ? "text-bad" : "text-muted"}`}>
                    {s.snag ?? pageName(s.page)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </Card>
  );

  return (
    <>
      <Link
        href={`/run/${runId}${issue ? `?issue=${issue}#problems` : ""}`}
        className="touch -ml-1 inline-flex min-h-10 items-center gap-2 px-1 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft size={16} strokeWidth={1.75} />
        {issue ? "Back to this problem" : host}
      </Link>
      <div className="mt-3 flex items-start gap-4">
        <Avatar persona={p} status={visit.status} size={56} />
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight">
            {p.name}, {p.age}
          </h1>
          <p className="mt-1 max-w-3xl text-muted">{p.about}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {limitsOf(p).map((l) => (
          <Chip key={l.id} icon={l.icon}>
            {l.label}
          </Chip>
        ))}
      </div>

      <Card className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:px-5">
        <IconTile icon={end.icon} tone={end.tone} />
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="font-medium">{end.say(steps.length, visit)}</h2>
          {visit.ending && (
            <p className="mt-0.5 text-sm text-ink-2">{plainProblem(visit.ending)}</p>
          )}
        </div>
        {step && visit.status === "left" && (
          <button type="button" onClick={() => show(last)} className={button.quiet}>
            See that moment
          </button>
        )}
      </Card>

      {!step ? (
        <div className="mt-5">
          <Empty
            icon={Clapperboard}
            title="Nothing recorded yet"
            note="Steps appear here once this visitor is inside."
          >
            <Link href={`/run/${runId}`} className={button.quiet}>
              Back to the visit
            </Link>
          </Empty>
        </div>
      ) : tall ? (
        <div
          ref={player}
          className="mt-5 grid scroll-mt-20 items-start gap-5 md:grid-cols-[18rem_minmax(0,1fr)] lg:grid-cols-[18rem_minmax(0,1fr)_21rem]"
        >
          {screen}
          <div className="grid gap-5">
            {controls}
            {now}
          </div>
          <div className="md:col-span-2 lg:col-span-1">{timeline}</div>
        </div>
      ) : (
        <div
          ref={player}
          className="mt-5 grid scroll-mt-20 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]"
        >
          <div className="grid gap-5">
            {screen}
            {controls}
          </div>
          <div className="grid gap-5">
            {now}
            {timeline}
          </div>
        </div>
      )}
    </>
  );
}

function Now({ step }: { step: Step }) {
  const { icon: Icon, text } = act(step);
  return (
    <Card aria-live="polite" className="p-5 lg:min-h-56">
      <h2 className="text-xs font-medium tracking-wide text-muted uppercase">Thought</h2>
      <p className="mt-1.5 text-lg leading-snug">{step.thought}</p>
      {step.snag && (
        <p className="mt-3 flex items-start gap-2.5 text-sm text-bad">
          <TriangleAlert size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />
          {step.snag}
        </p>
      )}
      <div className="mt-4 grid gap-2 border-t border-line pt-4 text-sm">
        <p className="flex items-start gap-2.5 font-medium">
          <Icon size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-muted" />
          {text}
        </p>
        {step.result && (
          <p className="flex items-start gap-2.5 text-muted">
            <ArrowRight size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />
            {step.result}
          </p>
        )}
      </div>
    </Card>
  );
}

function Patience({ steps, at, go }: { steps: Step[]; at: number; go: (n: number) => void }) {
  return (
    <div className="mt-4 sm:mt-5">
      <p className="flex justify-between text-sm text-muted">
        <span>Patience</span>
        <span className="tabular-nums">{steps[at].patience} of 5</span>
      </p>
      <div className="relative mt-2 h-10 sm:h-14">
        <input
          type="range"
          min={0}
          max={steps.length - 1}
          value={at}
          onChange={(e) => go(Number(e.target.value))}
          aria-label="Step"
          aria-valuetext={`Step ${at + 1}, patience ${steps[at].patience} of 5`}
          className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0 pointer-coarse:-top-0.5 pointer-coarse:h-11"
        />
        <div
          aria-hidden
          className="flex h-full items-end gap-1 rounded-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-brand"
        >
          {steps.map((s, i) => (
            <span
              key={s.n}
              className={`flex-1 rounded-sm transition-opacity ${s.patience <= 2 ? "bg-bad" : "bg-ink-2"} ${i === at ? "" : "opacity-30"}`}
              style={{ height: `${Math.max(6, s.patience * 20)}%` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
