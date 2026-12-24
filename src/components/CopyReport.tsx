"use client";
import { Copy } from "lucide-react";
import { useState } from "react";
import { button } from "./ui";

export function CopyReport({
  run,
  issue,
  visit,
  disabled,
}: {
  disabled?: boolean;
  run: string;
  issue: string;
  visit: string;
}) {
  const [state, setState] = useState("Copy as bug report");
  const [manual, setManual] = useState("");
  async function copy() {
    setState("Copying…");
    setManual("");
    const text = fetch(`/api/runs/${run}/report?issue=${issue}&visit=${visit}`).then((response) => {
      if (!response.ok) throw new Error();
      return response.text();
    });
    try {
      if (typeof ClipboardItem === "function" && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/plain": text.then((value) => new Blob([value], { type: "text/plain" })),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(await text);
      }
      setState("Report copied");
    } catch {
      setManual(await text.catch(() => ""));
      setState("Try copying again");
    }
  }
  return (
    <div className={manual ? "basis-full" : ""}>
      <button
        className={button.quiet}
        disabled={disabled || state === "Copying…"}
        onClick={copy}
        aria-live="polite"
      >
        <Copy size={16} />
        {state}
      </button>
      {manual ? (
        <label className="mt-2 block text-sm">
          Clipboard unavailable. Select and copy the Markdown below.
          <textarea
            className="mt-2 block w-full rounded-lg border border-line bg-tint p-3"
            rows={6}
            readOnly
            onFocus={(e) => e.target.select()}
            value={manual}
          />
        </label>
      ) : (
        state === "Try copying again" && <p role="alert">Could not load this replay.</p>
      )}
    </div>
  );
}
