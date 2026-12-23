"use client";
import { RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "../Avatar";
import { limitsOf } from "../words";
import { longest, stops, walkers } from "./recorded";

const pace = 520;

export function Walk() {
  const [step, setStep] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStep(longest);
      return;
    }
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true);
          watch.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    watch.observe(stage.current!);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (!seen || step >= longest) return;
    const timer = setTimeout(() => setStep(step + 1), step === 0 ? 900 : pace);
    return () => clearTimeout(timer);
  }, [seen, step]);

  const ended = walkers.filter((w) => step >= w.steps);
  const reached = ended.filter((w) => w.reached).length;

  return (
    <div
      ref={stage}
      role="img"
      aria-label="Ten recorded visitors tried to order a box of mangoes. Two placed an order. One gave up on the front page, one on the boxes page and six on the details page."
      className="overflow-hidden rounded-2xl border border-line bg-card shadow-card"
    >
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-line px-4 py-2.5 text-sm sm:px-5">
        <p>
          <span className="text-muted">Their goal: </span>order one box of mangoes
        </p>
        <div className="flex items-center gap-4 tabular-nums">
          <span className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-good" />
            {reached} ordered
          </span>
          <span className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-bad" />
            {ended.length - reached} gave up
          </span>
        </div>
      </div>
      <div className="relative">
        <div aria-hidden className="absolute inset-y-0 right-0 left-0 grid grid-cols-5 sm:left-44">
          {stops.map((stop, i) => (
            <span
              key={stop}
              className={`border-line ${i ? "border-l border-dashed" : "sm:border-l sm:border-dashed"} ${i === stops.length - 1 ? "bg-tint" : ""}`}
            />
          ))}
        </div>
        <div
          aria-hidden
          className="relative grid grid-cols-5 pt-3 text-center text-xs text-muted sm:ml-44 sm:text-sm"
        >
          {stops.map((stop) => (
            <span key={stop}>{stop}</span>
          ))}
        </div>
        <ul aria-hidden className="relative py-2">
          {walkers.map((w) => {
            const at = Math.min(step, w.steps) - 1;
            const done = step >= w.steps;
            const left = at < 0 ? 0.02 : w.trail[at];
            return (
              <li
                key={w.who.name}
                className="group flex h-11 items-center transition-colors duration-200 hover:bg-tint sm:h-12"
              >
                <span className="w-44 shrink-0 truncate pl-5 text-left text-sm max-sm:hidden">
                  <span className="font-medium">{w.who.name}</span>
                  <span className="ml-2 text-xs text-muted">{limitsOf(w.who)[0].label}</span>
                </span>
                <span className="relative h-full flex-1">
                  <span
                    className={`absolute top-1/2 left-0 border-t-2 border-dashed transition-[width] duration-500 ease-linear ${done ? (w.reached ? "border-good" : "border-bad") : "border-faint"}`}
                    style={{ width: `${left * 100}%` }}
                  />
                  <span
                    className="absolute top-1/2 -translate-1/2 transition-[left] duration-500 ease-linear"
                    style={{ left: `${left * 100}%` }}
                  >
                    <span className="grid rounded-full ring-3 ring-card">
                      <Avatar
                        persona={w.who}
                        status={done ? (w.reached ? "reached" : "left") : undefined}
                        size={34}
                      />
                    </span>
                    {done && w.words && (
                      <span
                        className={`absolute inset-y-0 flex items-center text-sm whitespace-nowrap max-md:hidden ${left > 0.6 ? "right-full mr-3" : "left-full ml-3"}`}
                      >
                        <span className="animate-rise rounded-lg border border-line bg-card px-2.5 py-1 text-ink-2">
                          {w.words}
                        </span>
                      </span>
                    )}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="flex min-h-14 items-center justify-between gap-4 border-t border-line px-4 text-left text-sm text-muted sm:px-5">
        <p>A real recording on our practice shop, which has problems planted in it.</p>
        <button
          type="button"
          disabled={step < longest}
          onClick={() => {
            setStep(0);
            setSeen(true);
          }}
          className="flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-2 text-ink transition-opacity hover:bg-tint-strong disabled:opacity-0"
        >
          <RotateCcw size={15} strokeWidth={1.75} />
          Play again
        </button>
      </div>
    </div>
  );
}
