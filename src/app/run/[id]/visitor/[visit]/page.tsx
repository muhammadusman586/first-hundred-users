import { requireAccount } from "@/lib/account";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Replay } from "@/components/Replay";
import { isId } from "@/lib/http";
import { getRun } from "@/lib/runs";
import { replay } from "@/lib/views";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Visitor" };

export default async function VisitorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; visit: string }>;
  searchParams: Promise<{ step?: string; issue?: string }>;
}) {
  const owner = await requireAccount();
  const [{ id, visit }, { step, issue }] = await Promise.all([params, searchParams]);
  if (!isId(id) || !isId(visit)) notFound();
  const [run, found] = await Promise.all([getRun(owner, id), replay(owner, id, visit)]);
  if (!run || !found) notFound();
  return (
    <Replay
      runId={id}
      host={new URL(run.url).host}
      visit={found.visit}
      steps={found.steps}
      start={Math.max(1, Number(step) || 1)}
      issue={/^\d+$/.test(issue ?? "") ? issue : undefined}
    />
  );
}
