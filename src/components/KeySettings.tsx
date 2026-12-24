"use client";
import { ArrowUpRight, KeyRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { button, Card } from "./ui";

type Saved = { last4: string; checked_at: string };
const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function KeySettings({
  initial,
  returnToVisit,
}: {
  initial: Saved | null;
  returnToVisit: boolean;
}) {
  const router = useRouter();
  const keyField = useRef<HTMLInputElement>(null);
  const [saved, setSaved] = useState(initial);
  const [mode, setMode] = useState<"view" | "edit" | "remove">(initial ? "view" : "edit");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const replaceButton = useRef<HTMLButtonElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<"edit" | "remove" | null>(null);

  function show(next: typeof mode, from: "edit" | "remove" | null = null) {
    opener.current = from;
    setMode(next);
    setError("");
  }

  useEffect(() => {
    if (!opener.current) return;
    if (mode === "remove") cancelButton.current?.focus();
    else if (mode === "edit") keyField.current?.focus();
    else (opener.current === "remove" ? removeButton : replaceButton).current?.focus();
  }, [mode]);

  useEffect(() => {
    if (mode === "view" || !saved || busy) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") show("view", mode);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [mode, saved, busy]);

  async function update(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const removing = mode === "remove";
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        "/api/key",
        removing
          ? { method: "DELETE" }
          : {
              method: "PUT",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ key: keyField.current?.value }),
            },
      );
      form.reset();
      if (!response.ok) {
        setError((await response.json()).error || "Could not update the key.");
        return;
      }
      setSaved(removing ? null : await response.json());
      show(removing ? "edit" : "view", "edit");
      if (returnToVisit && !removing) window.location.replace("/app/new?resume=1");
      else router.refresh();
    } catch {
      form.reset();
      setError("Could not confirm the change. Reload Settings to check your key.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="min-w-0 p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
        <KeyRound size={18} className="text-brand" />
        OpenAI API key
      </h2>
      <p className="mt-2 text-sm leading-6 text-ink-2">
        We encrypt your key before saving it. OpenAI bills your account, usually about 2 to 4 US
        cents per visitor.
      </p>
      <a
        className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline"
        href="https://platform.openai.com/api-keys"
        target="_blank"
        rel="noreferrer"
      >
        Manage keys at OpenAI <ArrowUpRight size={15} />
      </a>
      <div className="mt-2 border-t border-line pt-5" aria-live="polite">
        {saved && (
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-medium">
              Saved key <span className="font-mono">••••{saved.last4}</span>
            </span>
            <span className="text-sm text-muted">
              Checked {date.format(new Date(saved.checked_at))}
            </span>
          </div>
        )}
        {mode === "view" ? (
          <div className="flex flex-wrap gap-2">
            <button
              ref={replaceButton}
              className={button.quiet + " min-h-11"}
              onClick={() => show("edit", "edit")}
            >
              Replace
            </button>
            <button
              ref={removeButton}
              className={button.quiet + " min-h-11"}
              onClick={() => show("remove", "remove")}
            >
              Remove
            </button>
          </div>
        ) : (
          <form method="post" className="grid gap-4" onSubmit={update} autoComplete="off">
            {mode === "edit" ? (
              <label className="text-sm font-medium">
                {saved ? "New API key" : "API key"}
                <input
                  type="password"
                  autoComplete="off"
                  required
                  ref={keyField}
                  maxLength={1024}
                  spellCheck={false}
                  className="mt-2 min-h-11 w-full rounded-lg border border-field bg-tint px-3 text-base text-ink focus-visible:outline-2 focus-visible:outline-brand"
                />
              </label>
            ) : (
              <p className="text-sm text-ink-2">
                Removing this key stops all your visits in progress, including reports being
                prepared. OpenAI may still charge for requests already sent.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button disabled={busy} className={button.primary + " min-h-11"}>
                {mode === "remove"
                  ? busy
                    ? "Removing…"
                    : "Remove key"
                  : busy
                    ? "Checking…"
                    : "Save key"}
              </button>
              {saved && (
                <button
                  type="button"
                  ref={cancelButton}
                  disabled={busy}
                  className={button.quiet + " min-h-11"}
                  onClick={() => show("view", mode)}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm text-bad">
            {error}
          </p>
        )}
      </div>
      <p className="mt-4 text-sm leading-5 text-muted">
        We check access to OpenAI’s model list. This check cannot confirm available credit.
      </p>
      {returnToVisit && (
        <a
          href="/app/new?resume=1"
          className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-brand"
        >
          Back to your visit
        </a>
      )}
    </Card>
  );
}
