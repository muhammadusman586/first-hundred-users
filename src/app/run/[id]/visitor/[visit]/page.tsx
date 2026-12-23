import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Replay } from "@/components/Replay";
import { isId } from "@/lib/http";
import { replay } from "@/lib/views";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Visitor" };

export default async function VisitorPage({ params, searchParams }: { params: Promise<{ id: string; visit: string }>; searchParams: Promise<{ step?: string }> }) {
  const [{ id, visit }, { step }] = await Promise.all([params, searchParams]);
  const found = isId(id) && isId(visit) && (await replay(id, visit));
  if (!found) notFound();
  return <Replay runId={id} visit={found.visit} steps={found.steps} start={Math.max(1, Number(step) || 1)} />;
}
