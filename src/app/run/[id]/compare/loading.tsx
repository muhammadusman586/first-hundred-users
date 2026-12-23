import { Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div role="status">
      <span className="sr-only">Comparing visits…</span>
      <Skeleton className="h-4 w-32" />
      <Skeleton className="mt-2 h-9 w-1/2" />
      <Skeleton className="mt-2 h-5 w-2/3" />
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_21rem]">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}
