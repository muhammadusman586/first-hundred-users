"use client";

import { useState, type FormEvent } from "react";
import { dailyStarts, maxDailyCents, siteStarts } from "@/lib/policy";
import { button, Card } from "./ui";

export function VisitLimits({ initial }: { initial: number }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cents = Math.round(Number(new FormData(event.currentTarget).get("amount")) * 100);
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/visit-limit", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cents }),
      });
      if (!response.ok) throw new Error();
      setMessage(`Saved a $${(cents / 100).toFixed(2)} limit for new visits.`);
    } catch {
      setMessage("Could not save your limit. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="min-w-0 p-5 sm:p-6">
      <h2 className="text-lg font-semibold tracking-tight">Visit limits</h2>
      <p className="mt-2 text-sm leading-6 text-ink-2">
        Start up to {dailyStarts} visits in any 24 hours, one at a time. Each repeat or retry counts
        as a new visit. One website can get up to {siteStarts} visits in 24 hours from everyone
        together.
      </p>
      <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={save}>
        <label className="grid min-w-0 flex-1 basis-52 gap-2 text-sm font-medium">
          24-hour spending limit (USD)
          <input
            name="amount"
            type="number"
            inputMode="decimal"
            min="0"
            max={maxDailyCents / 100}
            step="0.01"
            required
            defaultValue={(initial / 100).toFixed(2)}
            disabled={busy}
            onChange={() => setMessage("")}
            className="min-h-11 w-full rounded-lg border border-field bg-tint px-3 text-base text-ink focus-visible:outline-2 focus-visible:outline-brand"
          />
        </label>
        <button disabled={busy} className={button.primary + " min-h-11 max-sm:w-full"}>
          {busy ? "Saving…" : "Save limit"}
        </button>
      </form>
      <p role="status" className="mt-2 text-sm text-ink">
        {message}
      </p>
      <p className="mt-2 text-sm leading-5 text-muted">
        Choose $0 to pause new visits or set up to ${maxDailyCents / 100}. We reserve the full visit
        budget at the start and count only the recorded cost once it ends. Requests already sent can
        put you slightly over the limit.
      </p>
    </Card>
  );
}
