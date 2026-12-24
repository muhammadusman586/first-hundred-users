import type { Metadata } from "next";
import { sampleDefaults, sampleFinished } from "@/components/settings/sample";
import { Screenshots } from "@/components/settings/Screenshots";
import { DeleteVisits, DownloadData } from "@/components/settings/YourData";
import { requireAccount } from "@/lib/account";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your data" };

export default async function DataPage({
  searchParams,
}: {
  searchParams: Promise<{ sample?: string }>;
}) {
  await requireAccount();
  const finished = sampleFinished((await searchParams).sample);
  return (
    <>
      <Screenshots initial={sampleDefaults.shotDays} olderThan={finished.olderThan} />
      <DownloadData empty={!finished.visits} />
      <DeleteVisits initial={finished.visits} />
    </>
  );
}
