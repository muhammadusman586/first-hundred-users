import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Title } from "@/components/dash/Results";
import { PageTabs } from "@/components/PageTabs";
import { Profile } from "@/components/Profile";
import { Setting } from "@/components/ui";
import { localTestAccount, requireAccount } from "@/lib/account";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Account" };

export default async function Account({ params }: { params: Promise<{ page?: string[] }> }) {
  await requireAccount();
  const { page } = await params;
  if (localTestAccount()) {
    if (page) notFound();
    return (
      <div className="grid max-w-5xl grid-cols-[minmax(0,1fr)] gap-6">
        <Title>Account</Title>
        <Setting title="Local test mode" note="This copy runs without sign-in.">
          <p className="text-sm text-ink-2">
            There is no account to manage here. With sign-in on, this page has your photo, name,
            email addresses, Google account, password and signed-in devices.
          </p>
        </Setting>
      </div>
    );
  }
  return (
    <div className="grid max-w-5xl grid-cols-[minmax(0,1fr)] gap-6">
      <Title>Account</Title>
      <PageTabs
        label="Account"
        tabs={[
          ["Profile", "/app/account"],
          ["Security", "/app/account/security"],
        ]}
      />
      <Profile />
      <p className="text-xs text-muted max-md:hidden">Secured by Clerk</p>
    </div>
  );
}
