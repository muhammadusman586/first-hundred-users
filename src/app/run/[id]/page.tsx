import { crowdLimit } from "@/lib/visitLimits";
import { firstCrowd } from "@/lib/policy";
import { requireAccount } from "@/lib/account";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Crowd } from "@/components/Crowd";
import { isId } from "@/lib/http";
import { snapshot } from "@/lib/views";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Visit" };

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const owner = await requireAccount();
  const { id } = await params;
  const first = isId(id) && (await snapshot(owner, id));
  if (!first) notFound();
  const limited = first.run.crowd > firstCrowd && (await crowdLimit(owner)) !== undefined;
  return <Crowd limited={limited} first={JSON.parse(JSON.stringify(first))} />;
}
