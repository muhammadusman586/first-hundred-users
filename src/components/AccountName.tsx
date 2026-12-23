"use client";

import { useUser } from "@clerk/nextjs";

export function AccountName() {
  const { user } = useUser();
  const name = user?.primaryEmailAddress?.emailAddress ?? "Account";

  return (
    <span className="min-w-0 truncate" title={name}>
      {name}
    </span>
  );
}
