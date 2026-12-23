import Link from "next/link";
import {
  ArrowRight,
  ChevronDown,
  ClipboardCopy,
  Lock,
  Repeat2,
  SlidersHorizontal,
} from "lucide-react";
import type { Metadata } from "next";
import { Avatar } from "@/components/Avatar";
import { Eyesight } from "@/components/landing/Eyesight";
import { Findings } from "@/components/landing/Findings";
import { LandingBar, LandingFooter, pad, Section, StartForm } from "@/components/landing/Frame";
import { RecordedVisit } from "@/components/landing/RecordedVisit";
import { Reveal } from "@/components/landing/Reveal";
import { walkers } from "@/components/landing/recorded";
import { Walk } from "@/components/landing/Walk";
import { IconTile } from "@/components/ui";
import { makeCrowd } from "@/lib/personas";

export const metadata: Metadata = {
  title: { absolute: "First Hundred Users: watch AI visitors get stuck on your website" },
  description:
    "Send AI visitors with real limits to your website. Replay every step, see what stopped them and fix it before inviting real testers.",
};

const questions = [
  [
    "Does this replace testing with real people?",
    "No. It finds things worth fixing before you ask for anyone’s time. “8 of 10 gave up” is a lead to follow, not a forecast about your customers, and it is not an accessibility audit.",
  ],
  [
    "How much does it find?",
    "In one small test on our own shop with 10 planted problems, 10 visitors found 7. Expect it to miss some.",
  ],
  [
    "What do I need to start?",
    "A free account, your own OpenAI API key and your website address. Your visits are private to your account.",
  ],
  [
    "What does it cost?",
    "You pay OpenAI directly. In our tests, each visitor cost about 2 to 4 US cents. You see a spending limit before you start.",
  ],
  [
    "Will visitors send forms or place orders?",
    "Only if you allow it. Otherwise they stop before the final send. If you do allow it, use a test site.",
  ],
  [
    "Where do the recordings go?",
    "They are saved with your visit, and only your account can open them. Screenshots are also sent to OpenAI, because that is how a visitor sees the page.",
  ],
];

const next = [
  {
    icon: ClipboardCopy,
    tone: "orange",
    title: "Copy it as a bug report",
    note: "The problem, the steps and the fix, ready to paste into your tracker.",
  },
  {
    icon: SlidersHorizontal,
    tone: "amber",
    title: "Take one limit away",
    note: "Send the same visitor back with a mouse, or a faster connection, and compare.",
  },
  {
    icon: Repeat2,
    tone: "green",
    title: "Send everyone back",
    note: "After a fix, the same crowd tries again and you see what changed.",
  },
] as const;

export default function Landing() {
  return (
    <>
      <LandingBar />
      <main
        id="content"
        tabIndex={-1}
        className="mx-auto max-w-6xl border-dashed border-rail outline-none xl:border-x"
      >
        <div
          className={`${pad} stagger flex flex-col items-center pt-12 pb-16 text-center sm:pt-16 sm:pb-24`}
        >
          <h1 className="max-w-4xl text-[2.6rem] leading-[1.04] font-bold tracking-[-0.04em] sm:text-6xl lg:text-7xl">
            See where visitors give up on your website
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-pretty text-muted sm:text-xl">
            Send in AI visitors with real limits: a small phone, weak eyesight, only a keyboard.
            Replay every step and fix what stops them.
          </p>
          <div className="mt-8 flex w-full justify-center">
            <StartForm id="hero-url" />
          </div>
          <Link
            href="/app"
            className="mt-3 inline-flex min-h-11 items-center px-3 text-sm font-medium text-ink-2 underline underline-offset-4 sm:hidden"
          >
            Open the app
          </Link>
          <div className="mt-12 w-full text-left">
            <Walk />
          </div>
        </div>

        <Section
          id="watch"
          title="Step into any visit"
          note="You see the page the way they saw it, what they were thinking, and how much patience they had left. This is Jonas, on another visit to the same shop."
        >
          <Reveal className={`${pad} pb-16 sm:pb-24`}>
            <RecordedVisit />
          </Reveal>
        </Section>

        <Section
          id="visitors"
          title="Their limits are real, not role-play"
          note="Each visitor gets their own browser with the limits built in, so a clever AI can’t skip past them."
        >
          <div className="grid border-t border-dashed border-rail md:grid-cols-6">
            <Tile
              className="md:col-span-4 md:border-r"
              title="Weak eyesight"
              note="Every screenshot is blurred and faded. Labels that are tiny or pale are left out. Drag to compare."
            >
              <Eyesight />
            </Tile>
            <Tile
              className="md:col-span-2"
              title="Little patience"
              note="Each has a set number of steps, and leaves when their patience runs out."
            >
              <div aria-hidden className="flex h-44 items-end gap-2 sm:h-52">
                {[5, 4, 3, 2, 1].map((n, i) => (
                  <span
                    key={n}
                    className={`flex-1 origin-bottom rounded-lg transition-[scale] duration-500 ease-out in-data-wait:scale-y-0 ${n <= 2 ? "bg-bad" : "bg-ink-2"}`}
                    style={{
                      height: `${n * 20}%`,
                      opacity: 1 - i * 0.12,
                      transitionDelay: `${i * 60}ms`,
                    }}
                  />
                ))}
              </div>
            </Tile>
            <Tile
              className="border-t md:col-span-2 md:border-r"
              title="Keyboard only"
              note="If Tab can’t reach a button, this visitor can’t press it."
            >
              <div aria-hidden className="grid h-52 content-center gap-3">
                {["Home", "Add to basket", "Basket"].map((label, i) => (
                  <span
                    key={label}
                    className="relative flex h-11 items-center justify-between rounded-lg border border-line bg-tint px-4 text-sm"
                  >
                    {label}
                    {i === 1 ? (
                      <span className="flex items-center gap-1.5 text-xs text-bad">
                        <Lock size={13} strokeWidth={2} />
                        Out of reach
                      </span>
                    ) : (
                      <span
                        className="absolute -inset-1 animate-tabbing rounded-xl border-2 border-brand opacity-0"
                        style={{ animationDelay: i ? "2.5s" : "0s" }}
                      />
                    )}
                  </span>
                ))}
              </div>
            </Tile>
            <Tile
              className="border-t md:col-span-2 md:border-r"
              title="On a phone"
              note="A small touch screen. A covered button can’t be tapped."
            >
              <div
                aria-hidden
                className="mx-auto flex h-52 w-40 flex-col gap-2 rounded-t-3xl border-x-4 border-t-4 border-ink-2 px-3 pt-5"
              >
                <span className="h-2.5 w-20 rounded-full bg-tint-strong" />
                <span className="h-8 rounded-lg border border-line" />
                <span className="h-8 rounded-lg border border-line" />
                <span className="relative mt-2 flex h-14 justify-center rounded-lg bg-press pt-2.5 text-xs font-medium text-press-ink">
                  Place order
                  <span className="absolute -inset-x-2 top-8 rounded-lg border border-line bg-card p-2.5 text-[11px] leading-snug text-muted shadow-card">
                    We value your privacy. Please read this notice.
                  </span>
                </span>
              </div>
            </Tile>
            <Tile
              className="border-t md:col-span-2"
              title="Slow connection"
              note="Pages load at about 90 KB a second, with a delay on every request."
            >
              <div aria-hidden className="grid h-52 content-center gap-4">
                {[0, 0.8, 1.6].map((delay, i) => (
                  <span key={delay} className="h-9 overflow-hidden rounded-lg bg-tint-strong">
                    <span
                      className={`block h-full origin-left animate-loading bg-ink-2 ${["motion-reduce:scale-x-90", "motion-reduce:scale-x-60", "motion-reduce:scale-x-30"][i]}`}
                      style={{ animationDelay: `${delay}s`, animationDuration: `${6 + i}s` }}
                    />
                  </span>
                ))}
              </div>
            </Tile>
          </div>
          <p className={`${pad} border-t border-dashed border-rail py-5 text-sm text-muted`}>
            Basic English, being in a hurry and being careful are instructions to the AI. Nothing
            enforces those.
          </p>
        </Section>

        <Section
          id="results"
          title="A short list of what to fix"
          note="Problems are ranked by how many visitors they stopped. Each one comes with the words and the exact step, so you can check it yourself."
        >
          <Findings />
          <ul className="grid border-t border-dashed border-rail max-md:divide-y max-md:divide-dashed max-md:divide-rail md:grid-cols-3">
            {next.map(({ icon, tone, title, note }, i) => (
              <li
                key={title}
                className={`${pad} group border-dashed border-rail py-8 transition-colors duration-200 hover:bg-tint ${i ? "md:border-l" : ""}`}
              >
                <IconTile icon={icon} tone={tone} />
                <h3 className="mt-4 font-semibold tracking-tight">{title}</h3>
                <p className="mt-1 text-muted">{note}</p>
              </li>
            ))}
          </ul>
        </Section>

        <Section
          id="again"
          title="Fix it, then send the same ten back"
          note="We removed the planted problems from our shop and ran the same crowd again."
        >
          <div className="grid items-stretch border-t border-dashed border-rail md:grid-cols-[1fr_auto_1fr]">
            <Result n={2} label="placed an order before" />
            <span
              aria-hidden
              className="grid place-items-center border-dashed border-rail px-6 max-md:hidden md:border-x"
            >
              <ArrowRight size={24} strokeWidth={1.75} className="text-muted" />
            </span>
            <Result
              n={10}
              label="placed an order after"
              className="max-md:border-t max-md:border-dashed max-md:border-rail"
            />
          </div>
          <p className={`${pad} border-t border-dashed border-rail py-5 text-sm text-muted`}>
            The second visit also reported a new problem, an empty basket on the delivery page.
            Small crowds can take different paths, so check the replays before you call something
            fixed.
          </p>
        </Section>

        <section
          id="questions"
          aria-labelledby="questions-title"
          className="grid border-t border-dashed border-rail lg:grid-cols-[1fr_1.6fr]"
        >
          <h2
            id="questions-title"
            className={`${pad} pt-16 pb-8 text-3xl font-semibold tracking-tight sm:text-4xl lg:py-20`}
          >
            Good questions to ask first
          </h2>
          <div className="divide-y divide-dashed divide-rail border-dashed border-rail max-lg:border-t lg:border-l">
            {questions.map(([ask, answer], i) => (
              <details key={ask} open={i === 0} className="group">
                <summary
                  className={`${pad} flex min-h-16 list-none items-center justify-between gap-4 py-4 text-base font-medium transition-colors hover:bg-tint [&::-webkit-details-marker]:hidden`}
                >
                  {ask}
                  <ChevronDown
                    size={17}
                    strokeWidth={1.75}
                    className="shrink-0 text-muted transition-transform duration-250 ease-out group-open:rotate-180"
                  />
                </summary>
                <p className={`${pad} max-w-2xl pb-6 text-muted`}>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          aria-labelledby="start"
          className="relative overflow-hidden border-t border-dashed border-rail"
        >
          <Reveal>
            <div
              aria-hidden
              className="mx-auto grid max-w-5xl grid-cols-8 justify-items-center gap-y-2.5 px-4 pt-12 sm:grid-cols-10 sm:px-10 lg:grid-cols-20"
            >
              {makeCrowd(100).map((who, i) => (
                <span
                  key={i}
                  className={`transition-[opacity,scale] duration-300 ease-out in-data-wait:scale-90 in-data-wait:opacity-0 ${i >= 48 ? "max-sm:hidden" : ""}`}
                  style={{ transitionDelay: `${(i % 20) * 20}ms` }}
                >
                  <span className="flex transition-[translate] duration-200 ease-out hover:-translate-y-0.5">
                    <Avatar persona={who} size={36} />
                  </span>
                </span>
              ))}
            </div>
          </Reveal>
          <div className={`${pad} flex flex-col items-center pt-10 pb-20 text-center`}>
            <h2 id="start" className="max-w-2xl text-3xl font-bold tracking-tight sm:text-5xl">
              Start with five. Send a hundred when you’re ready.
            </h2>
            <p className="mt-4 text-lg text-muted">
              Use your own website, or one you have permission to test.
            </p>
            <div className="mt-8 flex w-full justify-center">
              <StartForm id="end-url" />
            </div>
          </div>
        </section>
      </main>
      <LandingFooter />
    </>
  );
}

function Tile({
  title,
  note,
  className = "",
  children,
}: {
  title: string;
  note: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`${pad} flex min-w-0 flex-col border-dashed border-rail py-8 transition-colors duration-200 hover:bg-tint max-md:not-first:border-t ${className}`}
    >
      <Reveal className="flex min-w-0 grow flex-col justify-between gap-8">
        <div>
          <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
          <p className="mt-1.5 text-muted">{note}</p>
        </div>
        {children}
      </Reveal>
    </div>
  );
}

function Result({ n, label, className = "" }: { n: number; label: string; className?: string }) {
  return (
    <div className={`${pad} py-10 ${className}`}>
      <Reveal>
        <p className="flex items-baseline gap-3">
          <span
            className={`text-7xl font-bold tracking-tighter tabular-nums ${n === 10 ? "text-good" : ""}`}
          >
            {n}
          </span>
          <span className="text-lg text-muted">of 10 {label}</span>
        </p>
        <div className="mt-8 grid w-fit grid-cols-5 gap-3">
          {walkers.map((w, i) => (
            <span
              key={w.who.name}
              className="flex transition-[opacity,scale] duration-300 ease-out in-data-wait:scale-90 in-data-wait:opacity-0"
              style={{ transitionDelay: `${i * 40}ms` }}
            >
              <Avatar
                persona={w.who}
                status={n === 10 || w.reached ? "reached" : "left"}
                size={48}
              />
            </span>
          ))}
        </div>
      </Reveal>
    </div>
  );
}
