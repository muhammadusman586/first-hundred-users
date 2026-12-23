import { ArrowLeftRight } from "lucide-react";
import Link from "next/link";
import { Empty, button } from "@/components/ui";
import { getRun } from "@/lib/runs";
import { isId } from "@/lib/http";
import { requireAccount } from "@/lib/account";
import { notFound } from "next/navigation";
import { Comparison } from "@/components/Comparison";
import { comparison } from "@/lib/compare";

export const dynamic = "force-dynamic";
export const metadata = { title: "Compare visits" };

export default async function ComparePage({ params }: { params: Promise<{ id: string }> }) {
  const owner = await requireAccount();
  const { id } = await params;
  const run = isId(id) && (await getRun(owner, id));
  if (!run) notFound();
  const result = run.previous_id && (await comparison(owner, id));
  if (result) return <Comparison {...result} />;
  const canRepeat = run.status === "done" && !run.changed_limit;
  return (
    <Empty
      icon={ArrowLeftRight}
      title={run.previous_id ? "Comparison unavailable" : "No earlier visit to compare with"}
      note={
        canRepeat
          ? "Open this visit and choose Visit again to compare the same visitors on your next run."
          : "You can compare two completed visits made with the same visitors."
      }
    >
      <Link href={`/run/${id}${canRepeat ? "#visit-again" : ""}`} className={button.primary}>
        Open visit
      </Link>
    </Empty>
  );
}
