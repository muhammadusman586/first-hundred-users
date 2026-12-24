"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { button, Setting } from "../ui";
import { useConfirm } from "../useConfirm";
import { daysLong } from "../words";
import { Choice } from "./Choice";
import { ask } from "./request";
import { Status, type Progress } from "./Status";

export function Screenshots({
  initial,
  olderThan,
}: {
  initial: number;
  olderThan: Record<number, number>;
}) {
  const router = useRouter();
  const [days, setDays] = useState(initial);
  const [wanted, setWanted] = useState(initial);
  const [progress, setProgress] = useState<Progress>({ kind: "idle" });
  const busy = progress.kind === "saving";
  const confirm = useConfirm(busy);
  const area = useRef<HTMLDivElement>(null);
  const close = () => {
    confirm.cancel();
    area.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
  };
  const shorter = confirm.asking && wanted < days;
  const gone = olderThan[wanted] ?? 0;

  function pick(next: number) {
    setWanted(next);
    setProgress({ kind: "idle" });
    if (next < days) confirm.ask();
    else {
      confirm.cancel();
      if (next > days) save(next);
    }
  }

  async function save(next: number) {
    const asked = confirm.asking;
    setProgress({ kind: "saving", text: "Saving…" });
    try {
      const { shotDays } = await ask<{ shotDays: number }>("PUT", "/api/settings", {
        shotDays: next,
      });
      setDays(shotDays);
      setWanted(shotDays);
      setProgress({ kind: "saved", text: `Screenshots are kept for ${daysLong(shotDays)}.` });
      router.refresh();
    } catch {
      setWanted(days);
      setProgress({ kind: "error", text: `Could not save. Still ${daysLong(days)}.` });
    }
    if (asked) close();
  }

  return (
    <Setting
      title="Screenshots"
      note="Deleted this long after a visit ends. The written results stay."
    >
      <div ref={area}>
        <Choice
          name="shots"
          label="Keep screenshots for"
          value={confirm.asking || busy ? wanted : days}
          busy={busy}
          options={[1, 7, 14].map((n) => ({ value: n, label: daysLong(n) }))}
          onChange={pick}
        />
      </div>
      {shorter && (
        <div role="alert" className="mt-4 animate-rise rounded-lg border border-line bg-tint p-4">
          <p className="text-sm font-medium">
            {gone
              ? `Screenshots from ${gone} ${gone === 1 ? "visit" : "visits"} will be deleted.`
              : "Nothing is deleted right now."}
          </p>
          <p className="mt-1 text-sm text-ink-2">
            {gone
              ? `Those visits ended more than ${daysLong(wanted)} ago. You can’t get the screenshots back.`
              : `From now on, screenshots go ${daysLong(wanted)} after a visit ends.`}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setWanted(days);
                requestAnimationFrame(close);
              }}
              className={button.quiet + " min-h-11"}
            >
              Keep {daysLong(days)}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => confirm.settled() && save(wanted)}
              className={`${button.quiet} min-h-11 ${gone ? "enabled:text-bad" : ""}`}
            >
              {gone ? `Delete and keep ${daysLong(wanted)}` : `Change to ${daysLong(wanted)}`}
            </button>
          </div>
        </div>
      )}
      <Status progress={progress} />
    </Setting>
  );
}
