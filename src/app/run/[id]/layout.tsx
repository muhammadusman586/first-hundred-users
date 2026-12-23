import { notFound } from "next/navigation";
import { requireAccount } from "@/lib/account";
import { isId } from "@/lib/http";
import { getRun } from "@/lib/runs";

export default async function VisitLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const owner = await requireAccount();
  const { id } = await params;
  if (!isId(id) || !(await getRun(owner, id))) notFound();
  return children;
}
