"use client";
import { ArrowUpRight, Check, CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ask, Refused } from "./settings/request";
import { useLocal, when } from "./settings/when";
import { button, Chip, Setting } from "./ui";

type Saved = { last4: string; checked_at: string };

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
  const [checking, setChecking] = useState(false);
  const [rejected, setRejected] = useState("");
  const [wait, setWait] = useState("");
  const local = useLocal();
  const replaceButton = useRef<HTMLButtonElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<"edit" | "remove" | null>(null);

  useEffect(() => {
    setSaved(initial);
    if (!initial) setMode("edit");
  }, [initial]);

  function show(next: typeof mode, from: "edit" | "remove" | null = null) {
    opener.current = from;
    setMode(next);
    setError("");
    setWait("");
  }

  async function recheck() {
    setChecking(true);
    setError("");
    setWait("");
    try {
      setSaved(await ask<Saved>("POST", "/api/key/check"));
      setRejected("");
    } catch (failure) {
      const { status, message } = failure instanceof Refused ? failure : new Refused(0, "");
      if (status === 400) {
        setRejected(message);
        router.refresh();
      } else if (status === 429) setWait(message);
      else if (status === 503) setError(`${message} Your key is still saved.`);
      else setError("Could not check your key. It is still saved. Try again in a minute.");
    } finally {
      setChecking(false);
    }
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
      setRejected("");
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
    <Setting
      title="OpenAI API key"
      note={
        <>
          We encrypt your key before saving it. OpenAI bills your account, usually about 2 to 4 US
          cents per visitor.
          <a
            className="flex min-h-11 items-center gap-1 font-medium text-ink-2 hover:text-ink"
            href="https://platform.openai.com/api-keys"
            target="_blank"
            rel="noreferrer"
          >
            Manage keys at OpenAI <ArrowUpRight size={15} />
          </a>
        </>
      }
    >
      <div aria-live="polite">
        {saved && (
          <div className="mb-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="font-medium">
                Saved key <span className="font-mono">••••{saved.last4}</span>
              </span>
              <Chip icon={rejected ? CircleAlert : Check} mood={rejected ? "bad" : "good"}>
                {rejected ? "Rejected" : "Accepted"}
              </Chip>
            </div>
            <p className="mt-1 min-h-5 text-sm text-muted">
              {checking ? "Asking OpenAI…" : local && `Last accepted ${when(saved.checked_at)}`}
            </p>
            {rejected && (
              <p role="alert" className="mt-2 text-sm text-bad">
                {rejected}
              </p>
            )}
          </div>
        )}
        {mode === "view" ? (
          <div className="flex flex-wrap gap-2">
            <button disabled={checking} className={button.quiet + " min-h-11"} onClick={recheck}>
              {checking ? "Checking…" : "Check key"}
            </button>
            <button
              ref={replaceButton}
              disabled={checking}
              className={button.quiet + " min-h-11"}
              onClick={() => show("edit", "edit")}
            >
              Replace
            </button>
            <button
              ref={removeButton}
              disabled={checking}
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
        {wait && <p className="mt-3 text-sm text-ink-2">{wait}</p>}
        {error && (
          <p role="alert" className="mt-3 text-sm text-bad">
            {error}
          </p>
        )}
      </div>
      <p className="mt-4 text-sm leading-5 text-muted">
        A check asks OpenAI if it accepts the key. It is free, but it can’t tell if you have credit
        left.
      </p>
      {returnToVisit && (
        <a
          href="/app/new?resume=1"
          className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-brand"
        >
          Back to your visit
        </a>
      )}
    </Setting>
  );
}
