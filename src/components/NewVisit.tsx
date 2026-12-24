"use client";
import { visitMessage } from "@/lib/visitMessage";
import { ArrowRight, CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { flushSync } from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { firstCrowdNote, shotDays, visitBudget } from "@/lib/policy";
import { makeCrowd } from "@/lib/personas";
import { Avatar } from "./Avatar";
import { useSiteProof } from "./SiteProofStep";
import { button, Card, IconTile, Skeleton, type Tone } from "./ui";
import { limits, people } from "./words";

const ideas = [
  "Find out what it costs",
  "Work out what this website offers",
  "Find a way to get help",
  "Create an account",
];

const sizes = [5, 10, 25, 50, 100] as const;
const shown: [string, Tone][] = [
  ["phone", "orange"],
  ["sight", "amber"],
  ["slow", "rose"],
  ["keyboard", "green"],
  ["english", "orange"],
  ["hurried", "rose"],
  ["careful", "green"],
  ["laptop", "amber"],
];

const field =
  "mt-2 w-full rounded-lg border border-field bg-tint px-3.5 py-2.5 text-base font-normal text-ink placeholder:text-muted";
const box = "mt-0.5 size-5 shrink-0 accent-brand";

export function NewVisit({
  url,
  goal,
  hasKey,
  most = 100,
  draftId,
}: {
  hasKey: boolean;
  most?: number;
  draftId: string;
  url?: string;
  goal?: string;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [missing, setMissing] = useState(!hasKey);
  const prefilled = url !== undefined || goal !== undefined;
  const [restored, setRestored] = useState(prefilled);
  const [size, setSize] = useState<number>(5);
  const [draft, setDraft] = useState({ url, goal, maySubmit: false, allowed: false });
  const [typed, setTyped] = useState<string>();
  const wish = typed ?? draft.goal ?? "";
  useEffect(() => {
    if (prefilled) return;
    try {
      const stored = JSON.parse(sessionStorage.getItem(draftId) ?? "null");
      if (typeof stored?.url === "string" && typeof stored.goal === "string") {
        setDraft(stored);
        if (sizes.includes(stored.crowd) && stored.crowd <= most) setSize(stored.crowd);
      }
    } catch {
      setError("Could not restore the visit details in this browser.");
    } finally {
      setRestored(true);
    }
  }, [draftId, most, prefilled]);

  function saveDraft() {
    if (!formRef.current) return false;
    const form = new FormData(formRef.current);
    try {
      sessionStorage.setItem(
        draftId,
        JSON.stringify({
          url: form.get("url"),
          goal: form.get("goal"),
          crowd: Number(form.get("crowd")),
          maySubmit: form.has("maySubmit"),
          allowed: form.has("allowed"),
        }),
      );
      return true;
    } catch {
      setError(
        "Storage is unavailable. Copy your visit details before opening Settings from the menu.",
      );
      return false;
    }
  }

  function suggest(idea: string) {
    flushSync(() => setTyped(idea));
    saveDraft();
  }

  function settings() {
    if (saveDraft()) router.push("/app/settings?from=new");
  }
  const proof = useSiteProof("Send");
  const website = useRef<HTMLInputElement>(null);
  const [redirectUrl, setRedirectUrl] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const crowd = useMemo(() => makeCrowd(size), [size]);

  function changeWebsite() {
    proof.reset();
    setRedirectUrl("");
    setError("");
  }

  function applyDestination() {
    if (!website.current) return;
    website.current.value = redirectUrl;
    changeWebsite();
    saveDraft();
    website.current.focus();
  }

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (missing) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setRedirectUrl("");
    setError("");
    try {
      const response = await fetch("/api/runs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          url: form.get("url"),
          goal: form.get("goal"),
          crowd: size,
          maySubmit: form.get("maySubmit") === "on",
          allowed: form.get("allowed") === "on",
        }),
      });
      const answer = await response.json();
      if (
        formRef.current &&
        new FormData(formRef.current).get("url") !== form.get("url") &&
        !response.ok
      ) {
        setBusy(false);
        return;
      }
      if (proof.required(answer)) {
        setBusy(false);
        return;
      }
      proof.reset();
      if (answer.redirectUrl) setRedirectUrl(answer.redirectUrl);
      if (response.status === 409) setMissing(true);
      if (!response.ok) throw new Error(visitMessage(answer));
      try {
        sessionStorage.removeItem(draftId);
      } catch {}
      router.push(`/run/${answer.id}`);
    } catch (failure) {
      setError(
        failure instanceof Error && failure.message !== "Failed to fetch"
          ? failure.message
          : "The app isn't answering. Check that it is still running.",
      );
      setBusy(false);
    }
  }

  if (!restored)
    return (
      <div
        role="status"
        aria-label="Loading"
        className="grid items-start gap-5 lg:grid-cols-[1.15fr_1fr]"
      >
        <Skeleton className="h-[38rem] rounded-xl" />
        <Skeleton className="h-96 rounded-xl max-lg:hidden" />
      </div>
    );
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.15fr_1fr]">
      <Card className="p-5 sm:p-6">
        <form ref={formRef} onChange={saveDraft} onSubmit={send} className="grid gap-5">
          <label className="text-sm font-medium">
            Website
            <input
              name="url"
              ref={website}
              onChange={changeWebsite}
              required
              defaultValue={draft.url}
              autoComplete="url"
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="yourwebsite.com"
              className={field}
            />
          </label>
          <div>
            <label className="text-sm font-medium">
              What should visitors try to do?
              <textarea
                name="goal"
                required
                minLength={5}
                maxLength={300}
                rows={2}
                value={wish}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="Find out what it costs and start a free trial"
                className={`${field} block resize-none`}
              />
            </label>
            <div role="group" aria-label="Example goals" className="mt-2.5 flex flex-wrap gap-2">
              {ideas.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  aria-pressed={wish === idea}
                  disabled={wish.trim() !== "" && !ideas.includes(wish)}
                  onClick={() => suggest(idea)}
                  className="min-h-8 rounded-lg border border-line px-2.5 text-sm text-muted transition-colors enabled:hover:border-rail enabled:hover:bg-tint enabled:hover:text-ink disabled:opacity-50 aria-pressed:border-field aria-pressed:text-ink max-sm:min-h-11"
                >
                  {idea}
                </button>
              ))}
            </div>
          </div>
          <fieldset aria-describedby={most < 100 ? "first-crowd" : undefined}>
            <legend className="text-sm font-medium">How many visitors?</legend>
            <div className="mt-2 grid grid-cols-5 gap-0.5 rounded-lg border border-field bg-tint p-0.5 *:has-disabled:pointer-events-none *:has-disabled:opacity-40">
              {sizes.map((n) => (
                <label
                  key={n}
                  className="grid min-h-10 cursor-pointer place-items-center rounded-lg font-mono text-sm text-muted tabular-nums transition-colors hover:text-ink has-checked:bg-press has-checked:text-press-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand"
                >
                  <input
                    type="radio"
                    name="crowd"
                    value={n}
                    checked={size === n}
                    disabled={n > most}
                    onChange={() => setSize(n)}
                    className="sr-only"
                  />
                  {n}
                </label>
              ))}
            </div>
            {most < 100 && (
              <p id="first-crowd" className="mt-2 text-sm text-ink-2">
                {firstCrowdNote}
              </p>
            )}
            <p className="mt-2 text-sm text-muted" aria-live="polite">
              AI spending limit ${visitBudget(size).toFixed(2)}. Answers already in progress can
              take the total over this limit.
            </p>
          </fieldset>
          <div className="grid gap-1 text-sm text-ink-2">
            <label className="flex cursor-pointer gap-3 py-1.5">
              <input
                type="checkbox"
                name="maySubmit"
                defaultChecked={draft.maySubmit}
                className={box}
              />
              <span>
                Let them send forms with made-up details
                <span className="block text-muted">
                  Off: they stop before the final send, and being ready to send counts as getting
                  there. On: use a test site for payments and other sensitive actions.
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer gap-3 py-1.5">
              <input
                type="checkbox"
                name="allowed"
                defaultChecked={draft.allowed}
                required
                className={box}
              />
              <span>This is my website, or I have permission to test it</span>
            </label>
          </div>
          <p className="text-sm text-muted">
            Screenshots are deleted {shotDays} days after the visit ends. The written results stay.
          </p>
          {proof.step}
          {error && (
            <p
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-line bg-tint px-3.5 py-3 text-sm text-bad"
            >
              <CircleAlert size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />
              <span className="min-w-0 wrap-anywhere">{error}</span>
            </p>
          )}
          {redirectUrl && (
            <button
              type="button"
              onClick={applyDestination}
              className={button.quiet + " min-h-11 justify-self-start"}
            >
              Use this address
            </button>
          )}
          {missing ? (
            <div className="rounded-lg border border-line bg-tint p-4">
              <p className="text-sm font-medium">Add your OpenAI API key to start a visit.</p>
              <p className="mt-1 text-sm text-muted">
                We’ll keep your website and goal here while you add it.
              </p>
              <button
                type="button"
                className={button.primary + " mt-3 min-h-11"}
                onClick={settings}
              >
                Open Settings
                <ArrowRight size={16} />
              </button>
            </div>
          ) : (
            <button disabled={busy} className={`${button.primary} min-h-12 text-base`}>
              {busy ? "Sending them in" : `Send ${size} visitors`}
              <ArrowRight size={16} strokeWidth={1.75} />
            </button>
          )}
        </form>
      </Card>
      <Card aria-labelledby="crowd" className="p-5 sm:p-6 lg:sticky lg:top-20">
        <h2 id="crowd" className="text-lg font-semibold tracking-tight">
          Who you are sending
        </h2>
        <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 max-[22rem]:grid-cols-1">
          {shown.map(([id, tone]) => {
            const limit = limits.find((l) => l.id === id)!;
            return (
              <li key={id} className="flex items-center gap-3">
                <IconTile icon={limit.icon} tone={tone} />
                <span className="text-sm leading-tight text-muted">
                  <span className="block font-mono text-base text-ink tabular-nums">
                    {crowd.filter(limit.has).length}
                  </span>
                  {limit.label}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="mt-6 flex flex-wrap gap-1.5 border-t border-line pt-5">
          <span className="sr-only">{people(size)}</span>
          {crowd.map((p, i) => (
            <span
              key={i}
              title={`${p.name}, ${p.age}`}
              className="animate-rise"
              style={{ animationDelay: `${Math.min(i, 50) * 8}ms` }}
            >
              <Avatar persona={p} size={size > 50 ? 28 : 36} />
            </span>
          ))}
        </div>
      </Card>
    </div>
  );
}
