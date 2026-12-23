"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeftRight, RotateCcw } from "lucide-react";
import { button } from "./ui";
import { people } from "./words";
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
    <div className="flex max-w-full flex-wrap items-center gap-2">
      <button onClick={repeat} disabled={busy} className={button.primary}>
        <RotateCcw size={16} aria-hidden />{busy ? "Sending…" : "Visit again"}
      </button>
      {run.previous_id && (
        <Link className={button.quiet} href={`/run/${run.id}/compare`}>
          <ArrowLeftRight size={16} aria-hidden />Compare visits
        </Link>
      )}
      <p className="basis-full text-xs text-muted">Same {people(run.crowd)} · ${run.budget.toFixed(2)} AI limit · {run.may_submit ? "Forms may be sent again" : "No forms sent"}</p>
      {error && <p role="alert" className="basis-full text-sm text-bad">{error}</p>}
    </div>
  );
}
