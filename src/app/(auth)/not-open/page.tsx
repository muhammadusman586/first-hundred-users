import { SignOutButton } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { DoorClosed } from "lucide-react";
import { redirect } from "next/navigation";
import { button, Empty } from "@/components/ui";
import { account } from "@/lib/account";

export const metadata = { title: "Not open yet" };

export default async function NotOpen() {
  if (await account()) redirect("/app");
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();
  return (
    <Empty
      icon={DoorClosed}
      tone="orange"
      title="Not open yet"
      note="First Hundred Users is still private. To ask for access, send this ID to the person who invited you."
    >
      <code className="mb-5 block rounded-lg bg-tint-strong px-3 py-2 font-mono text-sm break-all select-all">
        {userId}
      </code>
      <SignOutButton redirectUrl="/">
        <button type="button" className={button.quiet}>
          Sign out
        </button>
      </SignOutButton>
    </Empty>
  );
}
