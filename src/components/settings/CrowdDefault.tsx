"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { firstCrowdNote, visitBudget } from "@/lib/policy";
import { Setting } from "../ui";
import { Choice } from "./Choice";
import { ask } from "./request";
import { Status, type Progress } from "./Status";

const sizes = [5, 10, 25, 50, 100];

export function CrowdDefault({
  initial,
  most = 100,
  cents,
}: {
  initial: number;
  most?: number;
  cents: number;
}) {
  const router = useRouter();
  const [size, setSize] = useState(Math.min(initial, most));
  const [progress, setProgress] = useState<Progress>({ kind: "idle" });
  const budget = visitBudget(size);

  async function pick(next: number) {
    const before = size;
    setSize(next);
    setProgress({ kind: "saving", text: "Saving…" });
    try {
      const { crowd } = await ask<{ crowd: number }>("PUT", "/api/settings", { crowd: next });
      setSize(crowd);
      setProgress({ kind: "saved", text: `New visits start with ${crowd} visitors.` });
      router.refresh();
    } catch {
      setSize(before);
      setProgress({ kind: "error", text: `Could not save. Still ${before} visitors.` });
    }
  }

  return (
    <Setting title="New visits" note="The crowd size we pick for you. You can change it each time.">
      <Choice
        name="crowd"
        label="Usual number of visitors"
        describedBy="crowd-note"
        value={size}
        busy={progress.kind === "saving"}
        options={sizes.map((n) => ({ value: n, label: String(n), disabled: n > most }))}
        onChange={pick}
      />
      <div id="crowd-note" className="mt-3 grid gap-1 text-sm text-muted">
        {most < 100 && <p className="text-ink-2">{firstCrowdNote}</p>}
        <p>
          A visit this size can spend up to ${budget.toFixed(2)} on AI.
          {budget * 100 > cents &&
            ` That is over your $${(cents / 100).toFixed(2)} limit for 24 hours.`}
        </p>
      </div>
      <Status progress={progress} />
    </Setting>
  );
}
