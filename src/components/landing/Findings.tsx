"use client";
import { Wrench } from "lucide-react";
import { useState } from "react";
import { Avatar } from "../Avatar";
import { Meter } from "../ui";
import { pageName } from "../words";
import { problems } from "./recorded";

export function Findings() {
  const [open, setOpen] = useState(0);
  const problem = problems[open];
  return (
    <div className="grid border-t border-dashed border-rail lg:grid-cols-[1fr_1.1fr]">
      <ol className="divide-y divide-dashed divide-rail max-lg:border-b max-lg:border-dashed max-lg:border-rail lg:border-r lg:border-dashed lg:border-rail">
        {problems.map((p, i) => (
          <li key={p.title}>
            <button
              type="button"
              aria-pressed={i === open}
              onClick={() => setOpen(i)}
              className={`flex w-full gap-4 px-4 py-5 text-left transition-colors sm:px-8 ${i === open ? "bg-tint-strong" : "hover:bg-tint"}`}
            >
              <span
                className={`grid size-7 shrink-0 place-items-center rounded-lg text-sm font-medium tabular-nums ${i === open ? "bg-press text-press-ink" : "bg-tint-strong text-muted"}`}
              >
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{p.title}</span>
                <span className="mt-2.5 flex items-center gap-3 text-sm text-muted">
                  <Meter
                    className="h-1.5 w-24"
                    max={10}
                    parts={[
                      { value: p.left, mood: "bad" },
                      { value: p.hit - p.left, mood: "ok" },
                    ]}
                  />
                  {p.hit} hit it, {p.left} gave up
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div className="flex flex-col p-4 sm:p-8" aria-live="polite">
        <div key={open} className="animate-rise">
          <p className="text-sm text-muted">
            Found on <span className="font-mono text-ink-2">{pageName(problem.page)}</span>
          </p>
          <h3 className="mt-2 text-2xl font-semibold tracking-tight">{problem.title}</h3>
          {open === 0 && (
            <img
              src="/landing/invalid.webp"
              width={640}
              height={440}
              loading="lazy"
              alt="Checkout form with a filled-in name, address and phone number. The only error says “Invalid input”."
              className="mt-6 h-56 w-full rounded-xl border border-line object-cover object-left-top"
            />
          )}
          <ul className="mt-6 grid gap-5">
            {problem.said.map(({ who, words, step }) => (
              <li key={who.name} className="flex gap-3.5">
                <Avatar persona={who} size={40} />
                <div className="min-w-0">
                  <p>{words}</p>
                  <p className="mt-1 text-sm text-muted">
                    {who.name}, step {step}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-6 flex gap-3 rounded-xl bg-tint-strong p-4">
            <Wrench size={17} strokeWidth={1.75} className="mt-0.5 shrink-0 text-tone-green" />
            <p>{problem.fix}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
