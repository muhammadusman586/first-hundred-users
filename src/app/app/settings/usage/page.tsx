import type { Metadata } from "next";
import { sampleUsage } from "@/components/settings/sample";
import { MonthView, UsageView } from "@/components/settings/UsageView";
import { VisitLimits } from "@/components/VisitLimits";
import { requireAccount } from "@/lib/account";
import { dailyLimit } from "@/lib/visitLimits";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Usage" };

export default async function UsagePage({
  searchParams,
}: {
  searchParams: Promise<{ sample?: string }>;
}) {
  const limit = await dailyLimit(await requireAccount());
  const { sample } = await searchParams;
  const usage = sampleUsage(sample);
  return (
    <>
      <UsageView usage={usage} cents={sample === "paused" ? 0 : limit} />
      <VisitLimits initial={sample === "paused" ? 0 : limit} />
      {usage && <MonthView usage={usage} />}
    </>
  );
}
