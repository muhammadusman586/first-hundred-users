import Link from "next/link";

const paths = {
  again: "M3 4v6h6M3 10a9 9 0 1 1 2 8",
  compare: "M3 7h17l-4-4M21 17H4l4 4",
  replay: "M8 5l11 7-11 7z",
  open: "M6 18 18 6M6 6h12v12",
  gone: "M4 12h16",
  still: "M4 9h16M4 15h16",
  new: "M4 12h16M12 4v16",
  uncertain: "M3 12a9 9 0 1 1 18 0 9 9 0 0 1-18 0M9 9a3 3 0 1 1 4 2.83Q12 12.2 12 14M12 17h.01",
  unreached: "M3 12a9 9 0 1 1 18 0 9 9 0 0 1-18 0M6 18 18 6",
  info: "M3 12a9 9 0 1 1 18 0 9 9 0 0 1-18 0M12 11v5M12 8h.01",
};

export function Mark({ name }: { name: keyof typeof paths }) {
  return (
    <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
      <path d={paths[name]} />
    </svg>
  );
}

export const panel = "rounded-xl border border-line bg-[var(--color-card,transparent)]";
export const action = "inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors";
export const eyebrow = "text-xs font-medium uppercase tracking-widest text-soft";

export function Empty({ message, id }: { message: string; id: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-5 py-6 text-center text-sm text-soft">
      <Mark name="info" />
      <p>{message}</p>
      <Link href={`/run/${id}`} className="font-medium text-ink underline underline-offset-4 hover:text-go">Review repeat visit</Link>
    </div>
  );
}
