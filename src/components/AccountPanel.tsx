"use client";
import { ChevronsUpDown, CircleUserRound, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { menuRow } from "./menuRow";

export function AccountPanel({ who, signOut }: { who: React.ReactNode; signOut: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const id = useId();
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!area.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      opener.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={area} className="relative mt-auto border-t border-line pt-3">
      {open && (
        <div
          id={id}
          className="absolute inset-x-0 bottom-full mb-1 origin-bottom animate-rise rounded-xl border border-line bg-card p-1 shadow-card"
        >
          <Link href="/app/account" className={menuRow} onClick={() => setOpen(false)}>
            <CircleUserRound size={16} strokeWidth={1.75} /> Account
          </Link>
          <Link href="/app/settings" className={menuRow} onClick={() => setOpen(false)}>
            <Settings size={16} strokeWidth={1.75} /> Settings
          </Link>
          <div className="mt-1 border-t border-line pt-1">{signOut}</div>
        </div>
      )}
      <button
        type="button"
        ref={opener}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
        className="flex min-h-12 w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-tint aria-expanded:bg-tint-strong"
      >
        {who}
        <ChevronsUpDown size={15} strokeWidth={1.75} className="ml-auto shrink-0 text-muted" />
      </button>
    </div>
  );
}
