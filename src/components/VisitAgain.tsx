"use client";
import { visitMessage } from "@/lib/visitMessage";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeftRight, RotateCcw } from "lucide-react";
import { useSiteProof } from "./SiteProofStep";
import { button } from "./ui";
import { people } from "./words";
import type { Run } from "@/lib/types";

export function VisitAgain({ run }: { run: Run }) {
  const router = useRouter();
  const proof = useSiteProof("Visit again");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function repeat() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/runs/${run.id}/again`, { method: "POST" });
      const result = await response.json();
      if (proof.required(result)) {
        setBusy(false);
        return;
      }
      proof.reset();
      if (response.ok && result.id) return router.push(`/run/${result.id}`);
      setError(visitMessage(result) || "Could not start another visit.");
    } catch {
      setError("Lost connection. Check recent visits before trying again.");
    }
    setBusy(false);
  }
  return (
    <div
      id="visit-again"
      className="scroll-mt-20 mt-5 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-line bg-card p-3 pl-5"
    >
      <p className="min-w-0 flex-1 basis-64 text-sm text-muted">
        <span className="block font-medium text-ink">Fixed something?</span>Same {people(run.crowd)}{" "}
        · ${run.budget.toFixed(2)} AI limit ·{" "}
        {run.may_submit ? "Forms may be sent again" : "No forms sent"}
      </p>
      {run.previous_id && (
        <Link className={button.quiet} href={`/run/${run.id}/compare`}>
          <ArrowLeftRight size={16} aria-hidden />
          Compare visits
        </Link>
      )}
      <button onClick={repeat} disabled={busy} className={button.primary}>
        <RotateCcw size={16} aria-hidden />
        {busy ? "Sending…" : "Visit again"}
      </button>
      {proof.step}
      {error && (
        <p role="alert" className="min-w-0 basis-full wrap-anywhere text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
