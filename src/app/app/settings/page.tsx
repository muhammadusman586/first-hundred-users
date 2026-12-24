import type { Metadata } from "next";
import { KeySettings } from "@/components/KeySettings";
import { Appearance } from "@/components/settings/Appearance";
import { CrowdDefault } from "@/components/settings/CrowdDefault";
import { Notifications } from "@/components/settings/Notifications";
import { requireAccount } from "@/lib/account";
import { keyStatus } from "@/lib/keys";
import { preferences } from "@/lib/settings";
import { crowdLimit, dailyLimit } from "@/lib/visitLimits";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Settings" };

export default async function General({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const owner = await requireAccount();
  const [status, limit, most, { crowd }, { from }] = await Promise.all([
    keyStatus(owner),
    dailyLimit(owner),
    crowdLimit(owner),
    preferences(owner),
    searchParams,
  ]);
  return (
    <>
      <KeySettings
        initial={status && { last4: status.last4, checked_at: status.checked_at.toISOString() }}
        returnToVisit={from === "new"}
      />
      <CrowdDefault initial={crowd} most={most} cents={limit} />
      <Notifications />
      <Appearance />
    </>
  );
}
