"use client";
import { firstCrowdNote } from "@/lib/policy";
import { visitMessage } from "@/lib/visitMessage";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeftRight, Bookmark, RotateCcw } from "lucide-react";
import { useSiteProof } from "./SiteProofStep";
import { button } from "./ui";
import { people } from "./words";
import type { Run } from "@/lib/types";

export function useRepeat(id: string, saved = false) {
  const router = useRouter();
  const proof = useSiteProof(saved ? "Run again" : "Visit again");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function repeat() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/runs/${id}/again${saved ? "?source=check" : ""}`, {
        method: "POST",
      });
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
  return { busy, repeat, step: proof.step, error };
}

function SaveCheck({ run }: { run: Run }) {
  const [saved, setSaved] = useState(Boolean(run.release_check_id));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  async function save() {
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/release-checks/${run.id}`, { method: "POST" });
      if (response.ok) {
        setSaved(true);
        router.refresh();
      } else setError((await response.json()).error || "Could not save the release check.");
    } catch {
      setError("Could not save the release check. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }
  if (saved)
    return (
      <Link className={button.quiet} href="/app#release-checks">
        <Bookmark size={16} aria-hidden />
        Saved in release checks
      </Link>
    );
  return (
    <>
      <button type="button" className={button.quiet} onClick={save} disabled={saving}>
        <Bookmark size={16} aria-hidden />
        {saving ? "Saving…" : "Save as release check"}
      </button>
      {error && (
        <p role="alert" className="basis-full text-sm text-bad">
          {error}
        </p>
      )}
    </>
  );
}

export function SmallerCrowd({ id }: { id?: string }) {
  return (
    <p className="text-sm text-ink-2">
      {firstCrowdNote}{" "}
      <Link
        className="underline underline-offset-4"
        href={id ? "/app/new?restart=" + id : "/app/new"}
      >
        Start a smaller visit
      </Link>
    </p>
  );
}

export function VisitAgain({ run, limited }: { run: Run; limited?: boolean }) {
  const { busy, repeat, step, error } = useRepeat(run.id);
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
      {run.crowd > 1 && <SaveCheck run={run} />}
      {run.previous_id && (
        <Link className={button.quiet} href={`/run/${run.id}/compare`}>
          <ArrowLeftRight size={16} aria-hidden />
          Compare visits
        </Link>
      )}
      {limited ? (
        <SmallerCrowd id={run.id} />
      ) : (
        <button onClick={repeat} disabled={busy} className={button.primary}>
          <RotateCcw size={16} aria-hidden />
          {busy ? "Sending…" : "Visit again"}
        </button>
      )}
      {step}
      {error && (
        <p role="alert" className="min-w-0 basis-full wrap-anywhere text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
