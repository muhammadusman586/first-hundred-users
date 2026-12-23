import { Footprints, History, Plus } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";

const link = "flex h-9 items-center gap-2 rounded-lg px-3 text-sm text-muted transition-colors hover:bg-tint-strong hover:text-ink max-sm:size-10 max-sm:justify-center max-sm:px-0";

export function TopBar() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-glass backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="flex min-h-10 min-w-0 items-center gap-2.5 font-semibold tracking-tight">
          <Footprints size={18} strokeWidth={1.75} className="shrink-0 text-tone-orange" />
          <span className="truncate">First Hundred Users</span>
        </Link>
        <nav aria-label="Main" className="flex shrink-0 items-center gap-1">
          <Link href="/app" className={`${link} max-sm:hidden`}><Plus size={15} strokeWidth={1.75} />New visit</Link>
          <Link href="/app#past" aria-label="Past visits" className={link}><History size={16} strokeWidth={1.75} /><span className="max-sm:hidden">Past visits</span></Link>
          <span className="ml-1"><ThemeToggle /></span>
        </nav>
      </div>
    </header>
  );
}
