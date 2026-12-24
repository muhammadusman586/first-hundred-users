export function visitMessage(
  { error, retryAt }: { error: string; retryAt?: string },
  now = new Date(),
) {
  if (!retryAt) return error;
  const retry = new Date(retryAt);
  if (!Number.isFinite(retry.getTime())) return error;
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const day =
    retry.toDateString() === now.toDateString()
      ? "today"
      : retry.toDateString() === tomorrow.toDateString()
        ? "tomorrow"
        : "on " + retry.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const time = retry.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${error} Try again ${day} at ${time}.`;
}
