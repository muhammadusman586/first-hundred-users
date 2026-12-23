import { Footprints } from "lucide-react";
import Link from "next/link";

export function Logo() {
  return (
    <Link
      href="/"
      className="group flex min-h-10 min-w-0 items-center gap-2.5 font-semibold tracking-tight"
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-press text-press-ink">
        <Footprints
          size={17}
          strokeWidth={2}
          className="transition-[rotate] duration-200 ease-out group-hover:-rotate-12"
        />
      </span>
      <span className="truncate">First Hundred Users</span>
    </Link>
  );
}
