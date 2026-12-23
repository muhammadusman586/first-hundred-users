"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { action, Mark } from "./CompareUI";
import type { Run } from "@/lib/types";

export function VisitAgain({ run }: { run: Run }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function repeat() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/runs/${run.id}/again`, { method: "POST" });
      const result = await response.json();
      if (response.ok && result.id) return router.push(`/run/${result.id}`);
      setError(result.error || "Could not start another visit.");
    } catch {
      setError("Lost connection. Check recent visits before trying again.");
    }
    setBusy(false);
  }
  return (
    <div className="mt-5 flex flex-wrap items-center gap-3">
      <button onClick={repeat} disabled={busy} className={`${action} bg-ink text-wall hover:bg-ink/85 disabled:opacity-50`}>
        <Mark name="again" />{busy ? "Sending…" : "Visit again"}
      </button>
      {run.previous_id && (
        <Link className={`${action} border border-line hover:bg-ink/5`} href={`/run/${run.id}/compare`}>
          <Mark name="compare" />Compare visits
        </Link>
      )}
      <p className="text-xs text-soft tabular-nums">Same {run.crowd} visitors · ${run.budget.toFixed(2)} AI limit · {run.may_submit ? "Forms may be sent again" : "No forms sent"}</p>
      {error && <p role="alert" className="text-stuck">{error}</p>}
    </div>
  );
}
