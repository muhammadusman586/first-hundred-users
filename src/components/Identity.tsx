"use client";
import { useUser } from "@clerk/nextjs";
import { Skeleton } from "./ui";

const initials = (name: string) =>
  name
    .split(/[\s@.+_-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

export function Identity({ name, email, photo }: { name: string; email?: string; photo?: string }) {
  return (
    <>
      {photo ? (
        <img src={photo} alt="" className="size-8 shrink-0 rounded-full object-cover" />
      ) : (
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-full bg-tint-strong text-xs font-medium text-ink-2"
        >
          {initials(name)}
        </span>
      )}
      <span className="min-w-0 leading-tight">
        <span className="sr-only">Account menu, </span>
        <span className="block truncate text-sm font-medium">{name}</span>
        {email && (
          <span className="mt-0.5 block truncate text-xs text-muted" title={email}>
            {email}
          </span>
        )}
      </span>
    </>
  );
}

export function ClerkIdentity() {
  const { user, isLoaded } = useUser();
  if (!isLoaded)
    return (
      <>
        <span className="sr-only">Account menu</span>
        <Skeleton className="size-8 shrink-0 rounded-full" />
        <Skeleton className="h-4 w-28" />
      </>
    );
  const email = user?.primaryEmailAddress?.emailAddress;
  return (
    <Identity
      name={user?.fullName || email || "Account"}
      email={user?.fullName ? email : undefined}
      photo={user?.hasImage ? user.imageUrl : undefined}
    />
  );
}
