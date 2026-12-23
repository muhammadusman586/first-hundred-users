"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
    <div className="mt-5 flex flex-wrap items-center gap-4">
      <button onClick={repeat} disabled={busy} className="rounded-lg bg-go px-4 py-2 font-semibold text-white hover:bg-go-deep disabled:opacity-50">{busy ? "Sending…" : "Visit again"}</button>
      {run.previous_id && <Link className="font-semibold text-go underline underline-offset-4" href={`/run/${run.id}/compare`}>Compare visits</Link>}
      <p className="text-sm text-soft">Same {run.crowd} visitors · ${run.budget.toFixed(2)} AI limit · {run.may_submit ? "Forms may be sent again" : "No forms sent"}</p>
      {error && <p role="alert" className="text-stuck">{error}</p>}
    </div>
  );
}
