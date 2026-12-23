"use client";
import { MoveHorizontal } from "lucide-react";
import { useState } from "react";

export function Eyesight() {
  const [at, setAt] = useState(52);
  return (
    <div className="group relative h-44 overflow-hidden rounded-xl border border-line has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand sm:h-52">
      <img
        src="/landing/weak.webp"
        width={812}
        height={130}
        alt="A box of mangoes on the practice shop, blurred and faded"
        className="absolute inset-0 size-full object-cover object-left"
      />
      <img
        src="/landing/sharp.webp"
        width={812}
        height={130}
        alt="The same box of mangoes, seen clearly"
        className="absolute inset-0 size-full object-cover object-left"
        style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }}
      />
      <span
        aria-hidden
        className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-press"
        style={{ left: `${at}%` }}
      >
        <span className="absolute top-1/2 left-1/2 grid size-9 -translate-1/2 place-items-center rounded-full bg-press text-press-ink transition-[scale] duration-200 ease-out group-hover:scale-110 group-active:scale-95">
          <MoveHorizontal size={16} strokeWidth={2} />
        </span>
      </span>
      <span
        aria-hidden
        className="absolute bottom-3 left-3 rounded-md bg-press px-2 py-1 text-xs font-medium text-press-ink"
      >
        Amina, 27
      </span>
      <span
        aria-hidden
        className="absolute right-3 bottom-3 rounded-md bg-press px-2 py-1 text-xs font-medium text-press-ink"
      >
        Zainab, 62
      </span>
      <input
        type="range"
        min={0}
        max={100}
        value={at}
        onChange={(event) => setAt(Number(event.target.value))}
        aria-label="Compare sharp and weak eyesight"
        className="absolute inset-0 size-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}
