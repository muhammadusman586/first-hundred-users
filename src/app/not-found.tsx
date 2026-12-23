import { SearchX } from "lucide-react";
import Link from "next/link";
import { button, Empty } from "@/components/ui";

export default function NotFound() {
  return <Empty icon={SearchX} tone="orange" title="Nobody is here" note="This visit was deleted or never happened."><Link href="/" className={button.primary}>Send new visitors</Link></Empty>;
}
