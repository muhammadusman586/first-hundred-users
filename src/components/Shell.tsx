import { ClerkProvider } from "@clerk/nextjs";
import { profileLook, profileWords } from "./clerkLook";
import { AccountMenu } from "./AccountMenu";
import { localTestAccount, requireAccount } from "@/lib/account";
import { Plus } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { problems, trips } from "@/lib/overview";
import { Crumbs, Links, PhoneMenu } from "./dash/Nav";
import { Logo } from "./landing/Logo";
import { ThemeToggle } from "./ThemeToggle";
import { button } from "./ui";
import { VisitNotice } from "./VisitNotice";

async function Counted() {
  await connection();
  const owner = await requireAccount();
  const all = await trips(owner);
  const found = await problems(owner, all);
  return <Links counts={{ visits: all.length, problems: found.length }} />;
}

async function Watched() {
  await connection();
  const all = await trips(await requireAccount());
  return <VisitNotice visit={all.find((t) => ["visiting", "reading"].includes(t.status))?.id} />;
}

export function Shell({ children }: { children: React.ReactNode }) {
  const menu = (
    <>
      <Suspense fallback={<div className="h-80" />}>
        <Counted />
      </Suspense>
      <AccountMenu />
    </>
  );
  const content = (
    <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <Suspense>
        <Watched />
      </Suspense>
      <aside className="sticky top-0 flex h-dvh flex-col gap-6 overflow-y-auto border-r border-line bg-card p-4 max-lg:hidden">
        <Logo />
        {menu}
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-line bg-glass backdrop-blur-xl">
          <div className="flex h-14 items-center justify-between gap-3 px-4 max-lg:pl-2 sm:px-6">
            <div className="flex min-w-0 items-center gap-1">
              <Suspense>
                <PhoneMenu>{menu}</PhoneMenu>
                <Crumbs />
              </Suspense>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <ThemeToggle />
              <Link href="/app/new" className={`${button.primary} max-sm:hidden`}>
                <Plus size={16} strokeWidth={2} />
                New visit
              </Link>
            </div>
          </div>
        </header>
        <main
          id="content"
          tabIndex={-1}
          className="mx-auto max-w-7xl px-4 pt-6 pb-20 outline-none sm:px-6"
        >
          {children}
        </main>
      </div>
    </div>
  );
  return localTestAccount() ? (
    content
  ) : (
    <ClerkProvider
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      afterSignOutUrl="/"
      appearance={profileLook}
      localization={profileWords}
    >
      {content}
    </ClerkProvider>
  );
}
