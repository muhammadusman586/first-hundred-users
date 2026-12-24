import type { Metadata } from "next";
import { KeySettings } from "@/components/KeySettings";
import { Appearance } from "@/components/settings/Appearance";
import { CrowdDefault } from "@/components/settings/CrowdDefault";
import { SettingsLoading } from "@/components/settings/Loading";
import { Notifications } from "@/components/settings/Notifications";
import { sampleDefaults } from "@/components/settings/sample";
import { requireAccount } from "@/lib/account";
import { keyStatus } from "@/lib/keys";
import { firstCrowd } from "@/lib/policy";
import { crowdLimit, dailyLimit } from "@/lib/visitLimits";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Settings" };

export default async function General({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; sample?: string }>;
}) {
  const owner = await requireAccount();
  const [status, limit, most, { from, sample }] = await Promise.all([
    keyStatus(owner),
    dailyLimit(owner),
    crowdLimit(owner),
    searchParams,
  ]);
  if (sample === "loading") return <SettingsLoading />;
  return (
    <>
      <KeySettings
        initial={status && { last4: status.last4, checked_at: status.checked_at.toISOString() }}
        returnToVisit={from === "new"}
      />
      <CrowdDefault
        initial={sampleDefaults.crowd}
        most={sample === "new" ? firstCrowd : most}
        cents={limit}
      />
      <Notifications />
      <Appearance />
    </>
  );
}
