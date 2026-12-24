"use client";
import { ChevronDown } from "lucide-react";
import { Children, useEffect, useState, type ReactNode } from "react";

export function Fold({
  section,
  folded,
  children,
}: {
  section: string;
  folded: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(!folded);
  const count = Children.count(children);
  useEffect(() => {
    if (!folded) return;
    const reveal = () => location.hash === `#${section}` && setOpen(true);
    const follow = (e: MouseEvent) =>
      (e.target as Element).closest?.(`a[href="#${section}"]`) && setOpen(true);
    reveal();
    addEventListener("hashchange", reveal);
    document.addEventListener("click", follow);
    return () => {
      removeEventListener("hashchange", reveal);
      document.removeEventListener("click", follow);
    };
  }, [section, folded]);
  return (
    <>
      {folded && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${section}-list`}
          onClick={() => setOpen(!open)}
          className="flex min-h-11 w-full items-center justify-between px-5 font-medium text-ink-2 hover:text-ink focus-visible:-outline-offset-2 sm:hidden"
        >
          {open ? "Hide" : "Show"} {count} {count === 1 ? "problem" : "problems"}
          <ChevronDown
            size={16}
            strokeWidth={1.75}
            aria-hidden
            className={`text-muted transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
      )}
      <div
        id={`${section}-list`}
        className={`divide-y divide-line ${folded ? "max-sm:border-t max-sm:border-line" : ""} ${open ? "" : "max-sm:hidden"}`}
      >
        {children}
      </div>
    </>
  );
}
