import { Skeleton } from "../ui";

export function SettingsLoading() {
  return (
    <div role="status" aria-label="Loading" className="grid gap-8">
      {[1, 2, 3].map((n) => (
        <div
          key={n}
          className="grid gap-x-10 gap-y-4 not-first:border-t not-first:border-line not-first:pt-6 lg:grid-cols-[18rem_minmax(0,1fr)]"
        >
          <div className="grid content-start gap-2.5">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-56 max-w-full" />
          </div>
          <Skeleton className="h-40 rounded-xl" />
        </div>
      ))}
    </div>
  );
}
