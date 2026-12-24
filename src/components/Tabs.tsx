"use client";

export type Tab<T extends string> = { id: T; label: string; count?: number };

export function Tabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
}: {
  label: string;
  tabs: Tab<T>[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex max-w-full gap-0.5 overflow-x-auto rounded-lg border border-line bg-tint p-0.5"
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          aria-pressed={t.id === value}
          onClick={() => onChange(t.id)}
          className="flex min-h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-sm text-muted transition-[color,background-color,scale] duration-150 ease-out hover:text-ink active:scale-[0.97] focus-visible:-outline-offset-2 aria-pressed:bg-tint-strong aria-pressed:font-medium aria-pressed:text-ink max-sm:min-h-10 pointer-coarse:min-h-11"
        >
          {t.label}
          {t.count !== undefined && (
            <span className="font-mono text-xs tabular-nums">{t.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}
