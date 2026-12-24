import type { Metadata } from "next";
import { MonthView, UsageView, type Usage } from "@/components/settings/UsageView";
import { VisitLimits } from "@/components/VisitLimits";
import { requireAccount } from "@/lib/account";
import { dailyLimit, settingsUsage } from "@/lib/visitLimits";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Usage" };

async function load(owner: string): Promise<Usage | null> {
  try {
    const usage = await settingsUsage(owner);
    return {
      ...usage,
      nextStartAt: usage.nextStartAt?.toISOString(),
      nextBudgetAt: usage.nextBudgetAt?.toISOString(),
    };
  } catch {
    console.error("Could not load usage for Settings.");
    return null;
  }
}

export default async function UsagePage() {
  const owner = await requireAccount();
  const [limit, usage] = await Promise.all([dailyLimit(owner), load(owner)]);
  return (
    <>
      <UsageView usage={usage} />
      <VisitLimits initial={limit} />
      {usage && <MonthView usage={usage} />}
    </>
  );
}
