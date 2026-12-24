import type { Metadata } from "next";
import { Screenshots } from "@/components/settings/Screenshots";
import { DeleteVisits, DownloadData } from "@/components/settings/YourData";
import { requireAccount } from "@/lib/account";
import { trips } from "@/lib/overview";
import { finishedVisits, preferences } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your data" };

export default async function DataPage() {
  const owner = await requireAccount();
  const [{ shotDays }, finished, all] = await Promise.all([
    preferences(owner),
    finishedVisits(owner),
    trips(owner),
  ]);
  return (
    <>
      <Screenshots initial={shotDays} olderThan={finished.olderThan} />
      <DownloadData empty={!all.length} />
      <DeleteVisits initial={finished.visits} />
    </>
  );
}
