import { SearchX } from "lucide-react";
import Link from "next/link";
import { button, Empty } from "@/components/ui";

export default function VisitNotFound() {
  return (
    <Empty
      icon={SearchX}
      tone="orange"
      title="Nobody is here"
      note="This visit was deleted or never happened."
    >
      <Link href="/app/new" className={button.primary}>
        Send new visitors
      </Link>
    </Empty>
  );
}
