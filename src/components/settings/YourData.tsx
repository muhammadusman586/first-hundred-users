"use client";
import { Download, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { button, Setting } from "../ui";
import { useConfirm } from "../useConfirm";
import { ask } from "./request";
import { Status, type Progress } from "./Status";

const count = (n: number) => `${n} finished ${n === 1 ? "visit" : "visits"}`;

async function save() {
  const response = await fetch("/api/export", { cache: "no-store" });
  if (!response.ok) throw new Error();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await response.blob());
  link.download = "first-hundred-users.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export function DownloadData({ empty }: { empty: boolean }) {
  const [progress, setProgress] = useState<Progress>({ kind: "idle" });
  const busy = progress.kind === "saving";

  async function download() {
    setProgress({ kind: "saving", text: "Preparing your file. Keep this page open." });
    try {
      await save();
      setProgress({ kind: "saved", text: "Your download has started." });
    } catch {
      setProgress({ kind: "error", text: "Could not prepare your file. Please try again." });
    }
  }

  return (
    <Setting title="Download" note="Your OpenAI key is never in the file.">
      <p className="text-sm text-ink-2">
        {empty
          ? "Nothing to download yet. Your visits will be here once you send some."
          : "All your visits in one file: visitors, steps and problems. Screenshots are not included."}
      </p>
      <button
        type="button"
        disabled={busy || empty}
        onClick={download}
        className={button.quiet + " mt-4 min-h-11"}
      >
        <Download size={16} strokeWidth={1.75} />
        {busy ? "Preparing…" : "Download everything"}
      </button>
      <Status progress={progress} />
    </Setting>
  );
}

export function DeleteVisits({ initial }: { initial: number }) {
  const router = useRouter();
  const area = useRef<HTMLDivElement>(null);
  const [visits, setVisits] = useState(initial);
  const [progress, setProgress] = useState<Progress>({ kind: "idle" });
  const busy = progress.kind === "saving";
  const confirm = useConfirm(busy);

  useEffect(() => setVisits(initial), [initial]);

  async function remove() {
    if (!confirm.settled()) return;
    setProgress({ kind: "saving", text: "Deleting…" });
    try {
      const { deleted } = await ask<{ deleted: number }>("DELETE", "/api/runs/finished");
      setVisits(0);
      setProgress({ kind: "saved", text: `Deleted ${count(deleted)}.` });
      router.refresh();
      requestAnimationFrame(() => area.current?.focus());
    } catch {
      setProgress({ kind: "error", text: "Could not delete your visits. Please try again." });
    }
    confirm.cancel();
  }

  return (
    <Setting title="Delete finished visits" note="To delete one visit, open it from Visits.">
      <div ref={area} tabIndex={-1} className="outline-none">
        {confirm.asking ? (
          <>
            <p className="text-sm font-medium">Delete {count(visits)} for good?</p>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted">Deleted</dt>
                <dd className="mt-0.5 text-ink-2">
                  Their visitors, steps, problems, reviews and screenshots
                </dd>
              </div>
              <div>
                <dt className="text-muted">Kept</dt>
                <dd className="mt-0.5 text-ink-2">
                  Your key, settings, release checks and any visit still running
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-sm text-ink-2">
              Deleted visits still count toward your 24-hour limits.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                ref={confirm.safe}
                disabled={busy}
                onClick={confirm.cancel}
                className={button.quiet + " min-h-11"}
              >
                Keep them
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={remove}
                className={`${button.quiet} min-h-11 enabled:text-bad`}
              >
                <Trash2 size={16} strokeWidth={1.75} />
                Delete for good
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-ink-2">
              {visits ? `You have ${count(visits)}.` : "You have no finished visits."}
            </p>
            <button
              type="button"
              ref={confirm.opener}
              disabled={!visits}
              onClick={() => {
                setProgress({ kind: "idle" });
                confirm.ask();
              }}
              className={`${button.quiet} mt-4 min-h-11 enabled:text-bad`}
            >
              <Trash2 size={16} strokeWidth={1.75} />
              Delete finished visits
            </button>
          </>
        )}
        <Status progress={progress} />
      </div>
    </Setting>
  );
}
