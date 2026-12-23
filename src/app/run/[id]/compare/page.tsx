import { notFound } from "next/navigation";
import { Comparison } from "@/components/Comparison";
import { comparison } from "@/lib/compare";

export const dynamic = "force-dynamic";
export const metadata = { title: "Compare visits" };

export default async function ComparePage({ params }: { params: Promise<{ id: string }> }) {
  const result = await comparison((await params).id);
  if (!result) notFound();
  return <Comparison {...result} />;
}
