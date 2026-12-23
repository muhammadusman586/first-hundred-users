import { notFound } from "next/navigation";
import { getRun } from "@/lib/runs";
import { isId } from "@/lib/http";
import { keyStatus } from "@/lib/keys";
import { requireAccount } from "@/lib/account";
import type { Metadata } from "next";
import { Title } from "@/components/dash/Results";
import { NewVisit } from "@/components/NewVisit";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New visit" };

export default async function New({
  searchParams,
}: {
  searchParams: Promise<{ url?: string; goal?: string; resume?: string; restart?: string }>;
}) {
  const owner = await requireAccount();
  const hasKey = !!(await keyStatus(owner));
  const { url, goal, resume, restart } = await searchParams;
  const original = restart && isId(restart) ? await getRun(owner, restart) : undefined;
  if (restart && !original) notFound();
  return (
    <div className="grid gap-6">
      <Title note="Give them a website and something to do. You can watch every step.">
        Send visitors
      </Title>
      <NewVisit
        hasKey={hasKey}
        draftId={"new-visit:" + owner}
        resume={!original && resume === "1"}
        url={original?.url ?? url}
        goal={original?.goal ?? goal}
      />
    </div>
  );
}
