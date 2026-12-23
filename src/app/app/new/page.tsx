import { requireAccount } from "@/lib/account";
import type { Metadata } from "next";
import { Title } from "@/components/dash/Results";
import { NewVisit } from "@/components/NewVisit";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New visit" };

export default async function New({
  searchParams,
}: {
  searchParams: Promise<{ url?: string; goal?: string }>;
}) {
  await requireAccount();
  const { url, goal } = await searchParams;
  return (
    <div className="grid gap-6">
      <Title note="Give them a website and something to do. You can watch every step.">
        Send visitors
      </Title>
      <NewVisit url={url} goal={goal} />
    </div>
  );
}
