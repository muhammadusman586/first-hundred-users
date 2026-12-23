import { panel } from "@/components/CompareUI";

export default function Loading() {
  return (
    <div role="status" className="pt-4 motion-safe:animate-pulse">
      <span className="sr-only">Comparing visits…</span>
      <div className="h-4 w-32 rounded bg-ink/10" />
      <div className="mt-2 h-9 w-1/2 rounded bg-ink/10" />
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        {[0, 1].map(i => <div key={i} className={`${panel} h-32 bg-ink/5`} />)}
      </div>
      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_21rem]">
        {[0, 1].map(i => <div key={i} className={`${panel} h-64 bg-ink/5`} />)}
      </div>
    </div>
  );
}
