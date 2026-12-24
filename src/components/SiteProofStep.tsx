"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import type { SiteProof } from "@/lib/siteProof";
import { button, Card } from "./ui";

export function useSiteProof(action: string) {
  const [challenge, setChallenge] = useState<{ proof: SiteProof; attempt: number }>();
  function required({ proof }: { proof?: SiteProof }) {
    if (!proof) return false;
    setChallenge((previous) => ({ proof, attempt: (previous?.attempt ?? 0) + 1 }));
    return true;
  }
  return {
    required,
    reset: () => setChallenge(undefined),
    step: challenge && (
      <SiteProofStep key={challenge.attempt} proof={challenge.proof} action={action} />
    ),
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
    <div className="grid min-w-0 gap-1">
      <div className="flex flex-wrap justify-between gap-x-2 text-xs text-muted">
        <span>{label}</span>
        <span role="status">
          {state === "copied" ? "Copied" : state === "manual" ? "Select the text to copy it." : ""}
        </span>
      </div>
      <div className="flex items-center gap-2 rounded-lg border border-line bg-tint pl-3">
        <code className="min-w-0 flex-1 select-all break-all py-2 text-xs text-ink">{value}</code>
        <button
          type="button"
          aria-label={`Copy ${label.toLowerCase()}`}
          onClick={copy}
          className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:text-ink"
        >
          {state === "copied" ? <Check size={16} className="text-good" /> : <Copy size={16} />}
        </button>
      </div>
    </div>
  );
}

function SiteProofStep({ proof, action }: { proof: SiteProof; action: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [verified, setVerified] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    title.current?.scrollIntoView({
      block: "start",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, [verified]);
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
    <Card className="grid min-w-0 grid-cols-1 basis-full gap-4 p-4 text-sm">
      <div>
        <h3 ref={title} tabIndex={-1} className="wrap-anywhere text-base font-semibold">
          Show that {new URL(proof.origin).host} is yours
        </h3>
        {verified ? (
          <p role="status" className="mt-1 text-good">
            Verified. Select <strong>{action}</strong> to start the visit.
          </p>
        ) : (
          <p className="mt-1 text-muted">
            {proof.record
              ? "Do one of these once. Keep it there for later visits."
              : "Keep the file in place for later visits."}
          </p>
        )}
      </div>
      {!verified && (
        <>
          <section className="grid grid-cols-1 gap-2">
            <h4 className="font-medium">Add a file</h4>
            <a
              className={button.quiet + " min-h-11 justify-self-start"}
              href={`data:text/plain;charset=utf-8,${encodeURIComponent(proof.code)}`}
              download="first-hundred-users.txt"
            >
              <Download size={16} aria-hidden /> Download file
            </a>
            <CopyValue label="File address" value={proof.file} />
          </section>
          {proof.record && (
            <section className="grid grid-cols-1 gap-2 border-t border-line pt-4">
              <h4 className="font-medium">Add a DNS record</h4>
              <CopyValue label="Type" value="TXT" />
              <CopyValue label="Name" value={proof.record} />
              <CopyValue label="Value" value={proof.code} />
            </section>
          )}
          {message && (
            <p role="alert" className="text-bad">
              {message}
            </p>
          )}
          <button
            type="button"
            className={button.quiet + " min-h-11"}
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
