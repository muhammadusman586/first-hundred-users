import { Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div role="status" aria-label="Loading this visitor">
      <Skeleton className="h-4 w-32" />
      <div className="mt-6 flex items-center gap-4">
        <Skeleton className="size-14 rounded-full" />
        <Skeleton className="h-9 w-48" />
      </div>
      <Skeleton className="mt-10 h-16 rounded-xl" />
      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_22rem]">
        <Skeleton className="h-[28rem] rounded-xl" />
        <Skeleton className="h-[28rem] rounded-xl" />
      </div>
    </div>
  );
}
