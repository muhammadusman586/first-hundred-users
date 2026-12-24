import { Check, CircleAlert, LoaderCircle } from "lucide-react";

export type Progress = { kind: "idle" | "saving" | "saved" | "error"; text?: string };

export function Status({ progress }: { progress: Progress }) {
  const { kind, text } = progress;
  const Icon = kind === "saving" ? LoaderCircle : kind === "saved" ? Check : CircleAlert;
  return (
    <p
      role="status"
      className={`flex items-start gap-1.5 text-sm leading-5 ${kind === "idle" ? "" : "mt-3 animate-rise"} ${kind === "error" ? "text-bad" : "text-ink-2"}`}
    >
      {kind !== "idle" && (
        <>
          <Icon
            aria-hidden
            size={15}
            strokeWidth={2}
            className={`mt-0.5 shrink-0 ${kind === "saving" ? "animate-spin" : kind === "saved" ? "text-good" : ""}`}
          />
          {text}
        </>
      )}
    </p>
  );
}
