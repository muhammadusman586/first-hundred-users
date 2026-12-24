"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import type { SiteProof } from "@/lib/siteProof";
import { button, Card } from "./ui";

type Challenge = { proof: SiteProof; error: string };

export function useSiteProof() {
  const [challenge, setChallenge] = useState<Challenge & { attempt: number }>();
  function required({ proof, error }: Partial<Challenge>) {
    if (!proof || !error) return false;
    setChallenge((previous) => ({ proof, error, attempt: (previous?.attempt ?? 0) + 1 }));
    return true;
  }
  return {
    required,
    reset: () => setChallenge(undefined),
    step: challenge && <SiteProofStep key={challenge.attempt} challenge={challenge} />,
  };
}

function CopyValue({ label, value }: { label: string; value: string }) {
  const [state, setState] = useState<"ready" | "copied" | "manual">("ready");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      setState("manual");
    }
  }
  return (
    <div>
      <div className="flex items-center gap-2 rounded-lg border border-line bg-tint pl-3">
        <code className="min-w-0 flex-1 select-all break-all py-2 text-xs text-ink">{value}</code>
        <button
          type="button"
          aria-label={`Copy ${label}`}
          onClick={copy}
          className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:text-ink"
        >
          {state === "copied" ? <Check size={16} className="text-good" /> : <Copy size={16} />}
        </button>
      </div>
      <span role="status" className="text-xs text-muted">
        {state === "copied" ? "Copied" : state === "manual" ? "Select the text to copy it." : ""}
      </span>
    </div>
  );
}

function SiteProofStep({ challenge }: { challenge: Challenge }) {
  const { proof } = challenge;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [verified, setVerified] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus();
  }, []);
  async function check() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/site-proof", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: proof.origin }),
      });
      const data = await response.json();
      if (response.ok && data.verified) setVerified(true);
      else setMessage(data.error || "Could not check the website. Try again.");
    } catch {
      setMessage("Could not check the website. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="grid min-w-0 grid-cols-1 basis-full gap-3 p-4 text-sm">
      <h3 ref={title} tabIndex={-1} className="scroll-mt-20 break-all font-semibold">
        Verify {proof.origin}
      </h3>
      {verified ? (
        <p role="status" className="text-good">
          Verified. Keep the code in place and start your visit.
        </p>
      ) : (
        <>
          <p className="text-muted">
            {proof.record
              ? "Place this code in either location."
              : "Put this code in the file below."}{" "}
            Keep it there for future visits.
          </p>
          <CopyValue label="verification code" value={proof.code} />
          {proof.record && (
            <div className="grid gap-1">
              <span>DNS TXT record name</span>
              <CopyValue label="record name" value={proof.record} />
            </div>
          )}
          <div className="grid gap-1">
            <span>{proof.record ? "Or a plain text file at" : "Plain text file at"}</span>
            <CopyValue label="file address" value={proof.file} />
          </div>
          <p role="status" className="text-muted">
            {message || challenge.error}
          </p>
          <button
            type="button"
            className={button.quiet + " min-h-11 justify-self-start"}
            disabled={busy}
            onClick={check}
          >
            {busy ? "Checking…" : "Check website"}
          </button>
        </>
      )}
    </Card>
  );
}
