"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Undo2 } from "lucide-react";
import { byReview, labels, marks, type Review } from "@/lib/review";
import type { Issue } from "@/lib/types";
import { button } from "./ui";

export function useReviews(run: string, original: Issue[]) {
  const router = useRouter();
  const [changes, setChanges] = useState<Record<string, Review | null>>({});
  const [saving, setSaving] = useState("");
  const [last, setLast] = useState("");
  const [failed, setFailed] = useState("");
  const issues = original
    .map((issue) =>
      Object.hasOwn(changes, issue.id) ? { ...issue, review: changes[issue.id] } : issue,
    )
    .sort(byReview);

  async function mark(issue: Issue, choice: Review) {
    if (saving) return;
    const review = issue.review === choice ? null : choice;
    function moveFocus(hidden: boolean) {
      requestAnimationFrame(() => {
        if (document.activeElement !== document.body) return;
        const target = hidden ? "#dismissed > summary" : `#issue-${issue.id}`;
        document.querySelector<HTMLElement>(target)?.focus();
      });
    }
    setLast(issue.id);
    setSaving(issue.id);
    setFailed("");
    setChanges({ ...changes, [issue.id]: review });
    if (choice === "dismissed") moveFocus(review === "dismissed");
    try {
      const response = await fetch(`/api/runs/${run}/review`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ issue: issue.id, review }),
      });
      if (response.status !== 204) throw new Error();
      router.refresh();
    } catch {
      setChanges(changes);
      setFailed(issue.id);
      if (choice === "dismissed") moveFocus(issue.review === "dismissed");
    } finally {
      setSaving("");
    }
  }
  return { issues, saving, failed, last, mark };
}

export type Reviews = ReturnType<typeof useReviews>;

function Feedback({ issue, reviews }: { issue: Issue; reviews: Reviews }) {
  if (reviews.failed === issue.id)
    return (
      <p role="alert" className="mt-2 text-sm text-bad">
        Couldn’t save your review. Your previous choice is back. Try again.
      </p>
    );
  return null;
}

export function ProblemReview({ issue, reviews }: { issue: Issue; reviews: Reviews }) {
  return (
    <div className="mt-5 border-t border-line pt-4">
      <p className="mb-2 text-sm font-medium">Your review</p>
      <div
        role="group"
        aria-label="Your review"
        className="grid grid-cols-[1fr_1.5fr_1fr] gap-1.5 sm:flex sm:flex-wrap"
      >
        {marks.map((choice) => (
          <button
            key={choice}
            type="button"
            aria-pressed={issue.review === choice}
            aria-disabled={!!reviews.saving}
            onClick={() => reviews.mark(issue, choice)}
            className="min-h-11 rounded-lg border border-line px-1 text-xs font-medium text-ink-2 sm:px-3 sm:text-sm transition-colors hover:bg-tint aria-pressed:border-press aria-pressed:bg-press aria-pressed:text-press-ink"
          >
            {labels[choice]}
          </button>
        ))}
      </div>
      <Feedback issue={issue} reviews={reviews} />
    </div>
  );
}

export function Dismissed({ reviews, requested }: { reviews: Reviews; requested: string | null }) {
  const hidden = reviews.issues.filter((i) => i.review === "dismissed");
  if (!hidden.length) return null;
  return (
    <details
      id="dismissed"
      open={hidden.some((i) => String(i.rank) === requested || reviews.failed === i.id)}
      className="border-t border-line px-5 sm:px-6"
    >
      <summary className="min-h-11 py-3 text-sm font-medium text-muted">
        Dismissed ({hidden.length})
      </summary>
      <ul className="divide-y divide-line">
        {hidden.map((issue) => (
          <li key={issue.id} className="py-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 basis-36 wrap-anywhere">{issue.title}</span>
              <button
                type="button"
                aria-label={`Restore ${issue.title}`}
                aria-disabled={!!reviews.saving}
                onClick={() => reviews.mark(issue, "dismissed")}
                className={button.quiet + " min-h-11"}
              >
                <Undo2 size={15} aria-hidden /> Restore
              </button>
            </div>
            <Feedback issue={issue} reviews={reviews} />
          </li>
        ))}
      </ul>
    </details>
  );
}
