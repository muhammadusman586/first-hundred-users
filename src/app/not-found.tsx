import { SearchX } from "lucide-react";
import Link from "next/link";
import { Shell } from "@/components/Shell";
import { button, Empty } from "@/components/ui";

export default function NotFound() {
  return (
    <Shell>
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
    </Shell>
  );
}
