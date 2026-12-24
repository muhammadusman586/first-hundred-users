import { SignOutButton } from "@clerk/nextjs";
import { LogOut } from "lucide-react";
import { localTestAccount } from "@/lib/account";
import { AccountPanel } from "./AccountPanel";
import { ClerkIdentity, Identity } from "./Identity";
import { menuRow } from "./menuRow";

export function AccountMenu() {
  const testing = localTestAccount();
  const action = (
    <button type="button" disabled={!!testing} className={menuRow + " w-full disabled:opacity-50"}>
      <LogOut size={16} strokeWidth={1.75} /> Sign out
    </button>
  );
  return (
    <AccountPanel
      who={testing ? <Identity name="Local test" email="No sign-in here" /> : <ClerkIdentity />}
      signOut={testing ? action : <SignOutButton redirectUrl="/">{action}</SignOutButton>}
    />
  );
}
