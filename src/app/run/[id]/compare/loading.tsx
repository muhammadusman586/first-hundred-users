import { Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div role="status">
      <span className="sr-only">Comparing visits…</span>
      <Skeleton className="h-4 w-32" />
      <Skeleton className="mt-2 h-9 w-1/2" />
      <Skeleton className="mt-2 h-5 w-2/3" />
      <Skeleton className="mt-6 h-72 rounded-xl" />
      <Skeleton className="mt-10 h-6 w-48" />
      <Skeleton className="mt-4 h-96 rounded-xl" />
    </div>
  );
}
