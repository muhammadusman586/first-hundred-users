import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "../ThemeToggle";
import { button } from "../ui";
import { Logo } from "./Logo";
import { Reveal } from "./Reveal";

export const pad = "px-4 sm:px-8";

const links = [
  ["#watch", "A replay"],
  ["#visitors", "The visitors"],
  ["#results", "What you get"],
  ["#questions", "Questions"],
];

export function LandingBar() {
  return (
    <header className="sticky top-0 z-30 border-b border-dashed border-rail bg-glass backdrop-blur-xl">
      <div className={`mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 ${pad}`}>
        <Logo />
        <nav aria-label="Main" className="flex items-center gap-1 text-sm text-muted max-lg:hidden">
          {links.map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="rounded-lg px-3 py-2 transition-colors hover:bg-tint-strong hover:text-ink"
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/app" className={`${button.primary} max-sm:hidden`}>
            Open the app
          </Link>
        </div>
      </div>
    </header>
  );
}

export function StartForm({ id }: { id: string }) {
  return (
    <form
      action="/app/new"
      className="flex w-full max-w-lg items-center gap-1.5 rounded-xl border border-field bg-card p-1.5 shadow-card transition-colors duration-200 hover:border-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand"
    >
      <label htmlFor={id} className="sr-only">
        Your website
      </label>
      <input
        id={id}
        name="url"
        required
        autoComplete="url"
        inputMode="url"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="yourwebsite.com"
        className="h-11 min-w-0 flex-1 bg-transparent px-3 text-base outline-none placeholder:text-muted"
      />
      <button className={`${button.primary} min-h-11 shrink-0`}>
        Send visitors
        <ArrowRight size={16} strokeWidth={2} className="max-sm:hidden" />
      </button>
    </form>
  );
}

export function Section({
  id,
  title,
  note,
  children,
}: {
  id: string;
  title: string;
  note: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="border-t border-dashed border-rail">
      <Reveal className={`${pad} pt-16 pb-10 sm:pt-24 sm:pb-12`}>
        <h2
          id={`${id}-title`}
          className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl"
        >
          {title}
        </h2>
        <p className="mt-4 max-w-2xl text-lg text-muted">{note}</p>
      </Reveal>
      {children}
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className="border-t border-dashed border-rail">
      <div
        className={`mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-4 border-x border-dashed border-rail py-8 text-sm text-muted ${pad}`}
      >
        <Logo />
        <p className="max-w-md">
          Every visit shown here was recorded on Aam Ghar, our made-up practice shop.
        </p>
      </div>
    </footer>
  );
}
