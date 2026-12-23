import { SignOutButton } from "@clerk/nextjs";
import { ChevronUp, CircleUserRound, LogOut } from "lucide-react";
import { localTestAccount } from "@/lib/account";
import { AccountName } from "./AccountName";

export function AccountMenu() {
  const testing = localTestAccount();
  const action = (
    <button
      type="button"
      className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm text-ink-2 hover:bg-tint"
    >
      <LogOut size={16} /> Sign out
    </button>
  );
  return (
    <details className="group mt-auto border-t border-line pt-3">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium hover:bg-tint group-open:bg-tint [&::-webkit-details-marker]:hidden">
        <CircleUserRound size={18} className="shrink-0" />
        {testing ? "Account" : <AccountName />}
        <ChevronUp size={15} className="ml-auto shrink-0 text-muted group-open:rotate-180" />
      </summary>
      {testing ? action : <SignOutButton redirectUrl="/">{action}</SignOutButton>}
    </details>
  );
}
