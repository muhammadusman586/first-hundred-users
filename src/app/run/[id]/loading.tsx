import { Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div role="status" aria-label="Loading this visit">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="mt-3 h-9 w-72" />
      <Skeleton className="mt-6 h-48 rounded-xl lg:h-28" />
      <Skeleton className="mt-5 h-[32rem] rounded-xl" />
    </div>
  );
}
