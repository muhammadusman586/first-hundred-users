"use client";
import {
  CornerDownRight,
  DoorOpen,
  MousePointerClick,
  Pause,
  Play,
  RotateCcw,
  TriangleAlert,
  Undo2,
} from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Avatar } from "../Avatar";
import { button, Card } from "../ui";
import { pageName } from "../words";
import { goal, jonas, moments, type Area } from "./recorded";

const icons = { press: MousePointerClick, back: Undo2, leave: DoorOpen };
const last = moments.length - 1;
const place = ({ x, y, w, h }: Area) => ({
  left: `${(x / 1280) * 100}%`,
  top: `${(y / 720) * 100}%`,
  width: `${(w / 1280) * 100}%`,
  height: `${(h / 720) * 100}%`,
});

export function RecordedVisit() {
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const touched = useRef(false);

  useEffect(() => {
    setReady(true);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        watch.disconnect();
        if (!touched.current) setPlaying(true);
      },
      { threshold: 0.4 },
    );
    watch.observe(frame.current!);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (!playing) return;
    if (at === last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setAt(at + 1), 1900 + moments[at].thought.length * 28);
    return () => clearTimeout(timer);
  }, [playing, at]);

  const go = (to: number) => {
    touched.current = true;
    setPlaying(false);
    setAt(to);
  };
  const toggle = () => {
    touched.current = true;
    if (at === last) setAt(0);
    setPlaying(!playing);
  };
  const over = at === last && !playing;

  return (
    <Card
      aria-label={`Recorded visit by ${jonas.name}`}
      className="grid overflow-hidden lg:grid-cols-[minmax(0,1fr)_18.5rem]"
    >
      <div ref={frame} className="min-w-0">
        <p className="flex h-10 items-center justify-between gap-4 border-b border-line bg-tint px-4 text-xs text-muted">
          <span className="font-mono">{pageName(moments[at].page)}</span>
          <span className="truncate">Recorded on our practice shop</span>
        </p>
        <div className="relative aspect-4/3 overflow-hidden bg-tint sm:aspect-video">
          {moments.map((m, i) => (
            <div
              key={i}
              aria-hidden={i !== at}
              style={
                {
                  "--x": `${(-m.view[0] / 1280) * 100}%`,
                  "--y": `${(-m.view[1] / 720) * 100}%`,
                } as CSSProperties
              }
              className={`absolute top-0 left-0 aspect-video w-[177.78%] translate-x-(--x) translate-y-(--y) transition-opacity duration-300 sm:w-full sm:translate-none ${i === at ? "" : "opacity-0"}`}
            >
              {(i === 0 || ready) && (
                <img
                  src={`/landing/${m.image}.webp`}
                  width={1280}
                  height={720}
                  alt={`What ${jonas.name} saw on ${pageName(m.page)}`}
                  fetchPriority={i === 0 ? "high" : "low"}
                  className="size-full"
                />
              )}
              {m.blocked?.map((area, k) => (
                <span
                  key={k}
                  aria-hidden
                  className="absolute rounded-md outline-2 outline-offset-3 outline-bad outline-dashed"
                  style={place(area)}
                >
                  <span className="absolute top-1/2 right-full mr-3 -translate-y-1/2 rounded-md bg-bad px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-card max-sm:hidden">
                    Tab can’t reach this
                  </span>
                </span>
              ))}
              {m.pressed && (
                <span
                  aria-hidden
                  className="absolute rounded-md outline-3 outline-offset-3 outline-brand"
                  style={place(m.pressed)}
                />
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="flex min-w-0 flex-col border-line p-5 max-lg:border-t lg:border-l">
        <div className="flex items-center gap-3">
          <Avatar persona={jonas} status={over ? "left" : undefined} size={40} />
          <div className="min-w-0">
            <h2 className="font-medium">
              {jonas.name}, {jonas.age}
            </h2>
            <p className="text-sm text-muted">Wrist injury, keyboard only</p>
          </div>
        </div>
        <p className="mt-4 border-t border-line pt-3 text-sm text-muted">{goal}</p>

        <div aria-live={playing ? "off" : "polite"} className="mt-5 grid">
          {moments.map((m, i) => {
            const Icon = icons[m.kind];
            return (
              <div
                key={i}
                aria-hidden={i !== at}
                className={`[grid-area:1/1] ${i === at ? "" : "invisible"}`}
              >
                <p className="text-lg leading-snug font-medium">{m.thought}</p>
                <p
                  className={`mt-4 flex items-start gap-2.5 text-sm ${m.kind === "leave" ? "font-medium text-bad" : "text-ink-2"}`}
                >
                  <Icon size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />
                  {m.did}
                </p>
                {m.snag && (
                  <p className="mt-2 flex items-start gap-2.5 text-sm text-bad">
                    <TriangleAlert size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />
                    {m.snag}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-auto pt-6">
          <p className="flex justify-between text-sm text-muted">
            <span>Patience</span>
            <span className="font-mono tabular-nums">{moments[at].patience} of 5</span>
          </p>
          <div className="mt-2 flex gap-1">
            {moments.map((m, i) => (
              <button
                key={i}
                type="button"
                onClick={() => go(i)}
                aria-label={`Step ${i + 1}, patience ${m.patience} of 5`}
                aria-current={i === at ? "step" : undefined}
                className="group flex h-11 flex-1 items-end rounded-sm"
              >
                <span
                  className={`w-full rounded-sm transition-opacity group-hover:opacity-70 ${m.patience <= 2 ? "bg-bad" : "bg-ink-2"} ${i === at ? "" : "opacity-30"}`}
                  style={{ height: `${m.patience * 20}%` }}
                />
              </button>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <button type="button" onClick={toggle} className={`${button.quiet} min-w-32`}>
              {playing ? (
                <Pause size={16} strokeWidth={1.75} />
              ) : over ? (
                <RotateCcw size={16} strokeWidth={1.75} />
              ) : (
                <Play size={16} strokeWidth={1.75} />
              )}
              {playing ? "Pause" : over ? "Play again" : "Play"}
            </button>
            <p className="flex items-center gap-1.5 text-sm text-muted">
              <CornerDownRight size={14} strokeWidth={1.75} aria-hidden />
              Step <span className="font-mono text-ink tabular-nums">{at + 1}</span> of{" "}
              {moments.length}
            </p>
          </div>
        </div>
      </div>
    </Card>
  );
}
