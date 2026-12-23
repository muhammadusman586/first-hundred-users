import { SearchX } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/landing/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { button, Empty } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between gap-2 px-4 py-4 sm:px-8">
        <Logo />
        <ThemeToggle />
      </header>
      <main id="content" className="grid flex-1 place-items-center px-4 pt-6 pb-24">
        <div className="w-full max-w-lg">
          <Empty
            icon={SearchX}
            tone="orange"
            title="This page does not exist"
            note="The address may be wrong, or the page has moved."
          >
            <Link href="/" className={button.primary}>
              Go to the home page
            </Link>
          </Empty>
        </div>
      </main>
    </div>
  );
}
