import { ImageOff, Maximize2 } from "lucide-react";
import type { Box, Persona } from "@/lib/types";
import { shotDays } from "@/lib/policy";
import { daysLong, pageName } from "./words";

const shape = { laptop: "1280/720", phone: "390/760", "small phone": "340/600" };

export function Screen({
  visit,
  n,
  device,
  page,
  alt,
  box,
  mark,
  gone,
  after,
  className = "",
}: {
  visit: string;
  n: number;
  device: Persona["device"];
  page: string;
  alt: string;
  box?: Box | null;
  mark?: string;
  gone?: boolean;
  after?: number | null;
  className?: string;
}) {
  const src = `/api/shots/${visit}/${n}`;
  return (
    <figure
      className={`mx-auto w-full overflow-hidden rounded-lg border border-line bg-card ${device === "laptop" ? "" : "max-w-72"} ${className}`}
    >
      <figcaption className="flex min-h-9 items-center justify-between gap-3 border-b border-line bg-tint pl-3">
        <span className="truncate font-mono text-xs text-muted">{pageName(page)}</span>
        {!gone && (
          <a
            href={src}
            target="_blank"
            rel="noreferrer"
            aria-label="Open this screenshot full size"
            title="Full size"
            className="grid size-9 shrink-0 place-items-center text-muted hover:text-ink focus-visible:-outline-offset-2 max-sm:size-11"
          >
            <Maximize2 size={14} strokeWidth={1.75} />
          </a>
        )}
      </figcaption>
      <div className="relative overflow-hidden bg-tint" style={{ aspectRatio: shape[device] }}>
        {gone ? (
          <div className="absolute inset-0 grid place-content-center justify-items-center gap-2 p-4 text-center text-sm text-muted">
            <ImageOff size={20} strokeWidth={1.75} aria-hidden />
            <p>
              Screenshot deleted after {daysLong(after ?? shotDays)}. The written results are still
              here.
            </p>
          </div>
        ) : (
          <img src={src} alt={alt} className="size-full" />
        )}
        {box && !gone && (
          <span
            aria-hidden
            className="absolute rounded-sm outline-3 outline-brand transition-all duration-200"
            style={{
              left: `${(box.x / box.vw) * 100}%`,
              top: `${(box.y / box.vh) * 100}%`,
              width: `${(box.w / box.vw) * 100}%`,
              height: `${(box.h / box.vh) * 100}%`,
            }}
          >
            {mark && (
              <span className="absolute top-full left-0 mt-1.5 rounded-md bg-brand px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-card">
                {mark}
              </span>
            )}
          </span>
        )}
      </div>
    </figure>
  );
}
