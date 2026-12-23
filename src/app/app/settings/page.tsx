import { requireAccount } from "@/lib/account";
import { keyStatus } from "@/lib/keys";
import { Title } from "@/components/dash/Results";
import { KeySettings } from "@/components/KeySettings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function Settings({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const owner = await requireAccount();
  const status = await keyStatus(owner);
  return (
    <div className="grid max-w-2xl gap-6">
      <Title note="Manage how your visitors use OpenAI.">Settings</Title>
      <KeySettings
        initial={status && { last4: status.last4, checked_at: status.checked_at.toISOString() }}
        returnToVisit={(await searchParams).from === "new"}
      />
    </div>
  );
}
