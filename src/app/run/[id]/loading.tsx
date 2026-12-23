import { Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div role="status" aria-label="Loading this visit">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="mt-3 h-9 w-72" />
      <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-5">
        {[1, 2, 3, 4, 5].map((n) => (
          <Skeleton key={n} className="h-36 rounded-xl max-lg:last:col-span-2" />
        ))}
      </div>
      <Skeleton className="mt-5 h-[32rem] rounded-xl" />
    </div>
  );
}
