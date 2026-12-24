"use client";
import type { LucideIcon } from "lucide-react";

export type Option<T extends string | number> = {
  value: T;
  label: string;
  icon?: LucideIcon;
  disabled?: boolean;
};

export function Choice<T extends string | number>({
  name,
  label,
  options,
  value,
  busy,
  describedBy,
  onChange,
}: {
  name: string;
  label: string;
  options: Option<T>[];
  value: T;
  busy?: boolean;
  describedBy?: string;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset aria-describedby={describedBy} aria-busy={busy}>
      <legend className="text-sm font-medium">{label}</legend>
      <div className="mt-2 grid auto-cols-fr grid-flow-col gap-0.5 rounded-lg border border-field bg-tint p-0.5">
        {options.map(({ value: own, label: text, icon: Icon, disabled: off }) => (
          <label
            key={own}
            className="flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg text-sm text-muted tabular-nums transition-colors hover:text-ink has-checked:bg-press has-checked:font-medium has-checked:text-press-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand has-disabled:pointer-events-none max-sm:min-h-11"
          >
            <input
              type="radio"
              name={name}
              value={own}
              checked={value === own}
              disabled={off}
              onChange={() => !busy && onChange(own)}
              className="peer sr-only"
            />
            <span className={`flex items-center gap-2 ${off ? "opacity-40" : ""}`}>
              {Icon && <Icon size={15} strokeWidth={1.75} />}
              {text}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
