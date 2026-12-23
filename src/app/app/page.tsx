import type { Metadata } from "next";
import { Suspense } from "react";
import { NewVisit } from "@/components/NewVisit";
import { PastSkeleton, PastVisits } from "@/components/PastVisits";
import { PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Start a visit" };

export default async function Start({ searchParams }: { searchParams: Promise<{ url?: string; goal?: string }> }) {
  const { url, goal } = await searchParams;
  return (
    <>
      <div id="new"><PageHeader eyebrow="New visit" title="See where people get stuck on your website" note="AI visitors with real limits try it, and you watch every step." /></div>
      <div className="mt-6"><NewVisit url={url} goal={goal} /></div>
      <section id="past" className="mt-16">
        <h2 className="text-2xl font-semibold tracking-tight">Past visits</h2>
        <Suspense fallback={<PastSkeleton />}><PastVisits /></Suspense>
      </section>
    </>
  );
}
