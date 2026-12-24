"use client";
import { ArrowLeftRight, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ReleaseCheck } from "@/lib/releaseChecks";
import { button, Card } from "./ui";
import { useConfirm } from "./useConfirm";
import { SmallerCrowd, useRepeat } from "./VisitAgain";

export function verdict(now: number, before: number, crowd: number) {
  const gap = now - before;
  if (Math.abs(gap) >= Math.max(3, crowd / 10))
    return `${gap > 0 ? "More" : "Fewer"} visitors got there than last time`;
  if (!now && !before) return "Nobody got there either time";
  if (now === crowd && before === crowd) return "Everyone got there both times";
  return "About as many got there as last time";
}

function Results({ check, limited }: { check: ReleaseCheck; limited: boolean }) {
  const { last, previous, changes, crowd } = check;
  if (!last && limited) return <SmallerCrowd />;
  if (!last) return <p className="text-sm text-muted">Run again to start a new comparison.</p>;
  return (
    <div className="text-sm tabular-nums">
      <p className="font-medium">
        {previous === null ? "Nothing to compare yet" : verdict(last.reached, previous, crowd)}
      </p>
      <p className="mt-1 text-muted">
        {last.reached} of {crowd} got there
        {previous !== null && ` · ${previous} of ${crowd} before`}
      </p>
      <div className="mt-1 text-muted">
        {limited ? (
          <SmallerCrowd id={last.id} />
        ) : changes ? (
          <>
            Problems: {changes.new} new · {changes.still} still there · {changes.gone} not seen
            again
            {changes.uncertain > 0 && ` · ${changes.uncertain} unclear`}
          </>
        ) : (
          "Run again to compare visits."
        )}
      </div>
    </div>
  );
}

function CheckRow({ check, limited }: { check: ReleaseCheck; limited: boolean }) {
  const { last, id } = check;
  const router = useRouter();
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const confirm = useConfirm(removing);
  const again = useRepeat(id, true);
  async function remove() {
    if (!confirm.settled() || removing) return;
    setRemoving(true);
    try {
      const result = await fetch(`/api/release-checks/${id}`, { method: "DELETE" });
      if (result.status !== 204) throw new Error();
      document.getElementById("release-checks")?.focus();
      router.refresh();
    } catch {
      setError("Could not remove this check. Try again.");
      setRemoving(false);
      confirm.cancel();
    }
  }
  return (
    <li className="grid min-w-0 grid-cols-1 items-center gap-3 px-5 py-4 wrap-anywhere lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] lg:gap-x-6">
      <div className="text-sm">
        <h3 className="font-medium">{check.goal}</h3>
        <p className="mt-1 text-muted">
          {check.url.replace(/^https?:\/\//, "").replace(/\/$/, "")} · {check.crowd} visitors · $
          {check.budget.toFixed(2)} limit ·{" "}
          {check.may_submit ? "Forms may be sent" : "No forms sent"}
        </p>
        {last && (
          <Link
            href={`/run/${last.id}`}
            className="inline-flex min-h-11 items-center text-muted underline underline-offset-4 hover:text-ink sm:min-h-8"
          >
            Last run{" "}
            <time className="ml-1" dateTime={last.at} suppressHydrationWarning>
              {new Date(last.at).toLocaleString(undefined, {
                day: "numeric",
                month: "short",
                hour: "numeric",
                minute: "2-digit",
              })}
            </time>
          </Link>
        )}
      </div>
      <Results check={check} limited={limited} />
      <div className="grid gap-2 lg:justify-items-end">
        {confirm.asking ? (
          <>
            <p className="text-sm">Remove this check? Visits stay saved.</p>
            <div className="flex gap-2">
              <button
                type="button"
                className={button.quiet}
                ref={confirm.safe}
                onClick={confirm.cancel}
                disabled={removing}
              >
                Cancel
              </button>
              <button type="button" className={button.primary} onClick={remove} disabled={removing}>
                {removing ? "Removing…" : "Remove check"}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <button
                className={button.quiet + " px-3"}
                type="button"
                disabled={limited || again.busy}
                onClick={again.repeat}
              >
                <RotateCcw size={15} className="hidden sm:block" aria-hidden />
                {again.busy ? "Sending…" : "Run again"}
              </button>
              {last && check.changes && (
                <Link className={button.quiet + " px-3"} href={`/run/${last.id}/compare`}>
                  <ArrowLeftRight size={15} className="hidden sm:block" aria-hidden />
                  Compare
                </Link>
              )}
              <button
                className="min-h-11 px-1.5 text-sm font-medium text-muted hover:text-ink"
                ref={confirm.opener}
                type="button"
                disabled={again.busy}
                onClick={() => {
                  setError("");
                  confirm.ask();
                }}
              >
                Remove
              </button>
            </div>
          </>
        )}
      </div>
      {again.step && <div className="min-w-0 lg:col-span-full">{again.step}</div>}
      {(error || again.error) && (
        <p className="text-sm text-bad lg:col-span-full" role="alert">
          {error || again.error}
        </p>
      )}
    </li>
  );
}

export function ReleaseChecks({ checks, most }: { checks: ReleaseCheck[]; most?: number }) {
  const heading = (
    <h2 className="font-semibold tracking-tight" id="release-title">
      Release checks
    </h2>
  );
  return (
    <section
      id="release-checks"
      tabIndex={-1}
      aria-labelledby="release-title"
      className="min-w-0 scroll-mt-20"
    >
      {checks.length ? (
        <Card>
          <div className="border-b border-line px-5 py-4">
            {heading}
            <p className="mt-1 text-sm text-muted">
              Run a check after you ship. AI visitors can take different paths each time.
            </p>
          </div>
          <ul className="divide-y divide-line">
            {checks.map((check) => (
              <CheckRow
                key={check.id}
                check={check}
                limited={most !== undefined && check.crowd > most}
              />
            ))}
          </ul>
        </Card>
      ) : (
        <>
          {heading}
          <p className="mt-1 text-sm text-muted">
            Save a finished visit to see what changes when you run it again after a release.
          </p>
        </>
      )}
    </section>
  );
}
