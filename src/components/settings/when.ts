import { useSyncExternalStore } from "react";

const never = () => () => {};

export const useLocal = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );

export function when(iso: string, now = new Date()) {
  const date = new Date(iso);
  const days = Math.round(
    (new Date(date).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86400000,
  );
  const day =
    days === 0
      ? "today"
      : days === 1
        ? "tomorrow"
        : days === -1
          ? "yesterday"
          : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return `${day} at ${date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
}
