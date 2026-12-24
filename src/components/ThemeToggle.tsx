"use client";
import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";

export const themes = [
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
  { id: "system", label: "System", icon: Monitor },
] as const;

const system = () => matchMedia("(prefers-color-scheme: dark)");

const read = () => {
  try {
    return localStorage.getItem("theme") ?? "dark";
  } catch {
    return "dark";
  }
};

const paint = () => {
  const theme = read();
  document.documentElement.classList.toggle(
    "dark",
    theme !== "light" && (theme !== "system" || system().matches),
  );
};

function subscribe(change: () => void) {
  addEventListener("storage", change);
  addEventListener("theme", change);
  return () => {
    removeEventListener("storage", change);
    removeEventListener("theme", change);
  };
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, read, () => "dark");

  useEffect(() => {
    paint();
    const media = system();
    media.addEventListener("change", paint);
    return () => media.removeEventListener("change", paint);
  }, [theme]);

  function pick(id: string) {
    try {
      localStorage.setItem("theme", id);
    } catch {}
    dispatchEvent(new Event("theme"));
  }

  return [theme, pick] as const;
}

export function ThemeToggle() {
  const [theme, pick] = useTheme();

  return (
    <div
      role="group"
      aria-label="Theme"
      className="flex rounded-lg border border-line bg-tint p-0.5"
    >
      {themes.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          title={label}
          aria-label={label}
          aria-pressed={theme === id}
          onClick={() => pick(id)}
          className="grid h-8 w-8 place-items-center rounded-md text-muted transition-[color,background-color,scale] duration-150 ease-out hover:text-ink active:scale-90 aria-pressed:bg-tint-strong aria-pressed:text-ink max-sm:size-11"
        >
          <Icon size={15} strokeWidth={1.75} />
        </button>
      ))}
    </div>
  );
}
