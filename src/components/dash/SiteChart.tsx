"use client";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export type Bar = {
  id: string;
  site: string;
  reached: number;
  gaveUp: number;
  date: string;
  at: string;
};

export function SiteChart({ bars: every }: { bars: Bar[] }) {
  const sites = [...new Set(every.map((b) => b.site))];
  const [picked, setPicked] = useState(sites[0]);
  const site = sites.includes(picked) ? picked : sites[0];
  const bars = every
    .filter((b) => b.site === site)
    .slice(0, 8)
    .reverse();
  const old = (i: number) => (i < bars.length - 5 ? "max-sm:hidden" : "");
  return (
    <>
      {sites.length > 1 && (
        <label className="mb-6 flex items-center gap-3 text-sm text-muted">
          Website
          <span className="relative min-w-0 max-sm:grow">
            <select
              value={site}
              onChange={(e) => setPicked(e.target.value)}
              className="min-h-9 w-full appearance-none truncate rounded-lg border border-field bg-card pr-9 pl-3 text-ink max-sm:min-h-11 max-sm:text-base"
            >
              {sites.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <ChevronDown
              size={16}
              strokeWidth={1.75}
              aria-hidden
              className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2"
            />
          </span>
        </label>
      )}
      <div key={site} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3">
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
            {bars.map((b, i) => (
              <li
                key={b.id}
                className={`h-full max-w-14 min-w-0 flex-1 transition-opacity duration-200 ${old(i)}`}
              >
                <Link
                  href={`/run/${b.id}`}
                  aria-label={`${b.site}, ${b.at}: ${b.reached} got there, ${b.gaveUp} gave up`}
                  className="group relative flex h-full flex-col rounded-md"
                >
                  <span
                    className="flex flex-1 animate-grow flex-col gap-0.5"
                    style={{ animationDelay: `${i * 40}ms` }}
                  >
                    <span
                      className="rounded-md bg-bad opacity-25 transition-opacity group-hover:opacity-45"
                      style={{ flexGrow: b.gaveUp, flexBasis: 0 }}
                    />
                    {b.reached > 0 && (
                      <span
                        className="rounded-md bg-good"
                        style={{ flexGrow: b.reached, flexBasis: 0 }}
                      />
                    )}
                  </span>
                  <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden origin-bottom -translate-x-1/2 scale-95 opacity-0 transition-[opacity,scale,display] transition-discrete duration-150 ease-out rounded-lg border border-line bg-card px-3 py-2 text-xs whitespace-nowrap shadow-card group-hover:block group-hover:scale-100 group-hover:opacity-100 group-focus-visible:block group-focus-visible:scale-100 group-focus-visible:opacity-100 starting:group-hover:scale-95 starting:group-hover:opacity-0">
                    <span className="block font-medium">{b.at}</span>
                    <span className="mt-0.5 block text-muted">
                      {b.reached} of {b.reached + b.gaveUp} got there
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <span />
        <ul aria-hidden className="mt-2.5 flex justify-around gap-1.5 sm:gap-3">
          {bars.map((b, i) => (
            <li
              key={b.id}
              className={`max-w-14 min-w-0 flex-1 text-center text-xs text-muted ${old(i)}`}
            >
              <span className="block font-mono text-ink-2 tabular-nums">
                {b.reached}/{b.reached + b.gaveUp}
              </span>
              <span className="mt-0.5 block whitespace-nowrap">{b.date}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
