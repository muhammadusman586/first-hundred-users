"use client";

import { ArrowRight, CircleCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { button, Card } from "../ui";

const steps = [
  { label: "Add your OpenAI key", action: "Open Settings", href: "/app/settings" },
  { label: "Enter your website", action: "New visit", href: "/app/new" },
  { label: "Watch the visitors", action: "Watch live", href: "" },
];

export function SetupGuide({ hasKey, runId }: { hasKey: boolean; runId?: string }) {
  const router = useRouter();
  const current = !hasKey ? 0 : runId ? 2 : 1;
  const next = steps[current];

  useEffect(() => {
    if (!runId) return;
    const source = new EventSource(`/api/runs/${runId}/live`);
    let timer: ReturnType<typeof setTimeout> | undefined;
    source.onmessage = () => {
      timer ??= setTimeout(() => {
        timer = undefined;
        router.refresh();
      }, 400);
    };
    return () => {
      clearTimeout(timer);
      source.close();
    };
  }, [router, runId]);

  return (
    <Card aria-labelledby="setup-title" className="max-w-2xl p-5 sm:p-6">
      <h2 id="setup-title" className="text-lg font-semibold tracking-tight">
        Your first visit
      </h2>
      <ol className="my-4 divide-y divide-line">
        {steps.map(({ label }, index) => (
          <li
            key={label}
            aria-current={index === current ? "step" : undefined}
            className="flex items-center gap-3 py-3 text-sm text-muted aria-[current=step]:font-medium aria-[current=step]:text-ink"
          >
            {index < current ? (
              <>
                <CircleCheck aria-hidden="true" size={22} className="text-good" />
                <span className="sr-only">Complete. </span>
              </>
            ) : (
              <span
                aria-hidden="true"
                className={`grid size-[22px] place-items-center rounded-full border text-xs ${index === current ? "border-brand text-brand" : "border-field"}`}
              >
                {index + 1}
              </span>
            )}
            {label}
          </li>
        ))}
      </ol>
      <Link
        href={next.href || `/run/${runId}`}
        className={`${button.primary} min-h-11 max-sm:w-full`}
      >
        {next.action}
        <ArrowRight aria-hidden="true" size={16} />
      </Link>
    </Card>
  );
}
