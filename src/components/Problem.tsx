import { plainProblem } from "./words";

export function Problem({ text }: { text: string }) {
  const plain = plainProblem(text);
  if (plain === text) return text;
  return (
    <div>
      <p>{plain}</p>
      <details className="mt-1 text-sm text-muted">
        <summary className="inline-flex min-h-8 items-center underline decoration-line underline-offset-4 hover:text-ink max-sm:min-h-11">
          Technical details
        </summary>
        <code className="block text-xs wrap-anywhere">{text}</code>
      </details>
    </div>
  );
}
