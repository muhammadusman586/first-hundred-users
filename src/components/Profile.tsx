"use client";
import { ClerkFailed, UserProfile, useUser } from "@clerk/nextjs";
import { profileLook } from "./clerkLook";
import { button, Skeleton } from "./ui";

export function Profile() {
  const { user } = useUser();
  const elements = user?.hasImage
    ? profileLook.elements
    : { ...profileLook.elements, avatarImage: "grayscale!" };
  return (
    <div className="group">
      <UserProfile
        routing="path"
        path="/app/account"
        appearance={{ ...profileLook, elements }}
        fallback={<Skeleton className="h-80 w-full rounded-xl group-has-data-failed:hidden" />}
      />
      <ClerkFailed>
        <div
          data-failed
          role="alert"
          className="rounded-xl border border-line bg-card p-5 shadow-card"
        >
          <p className="text-sm font-medium">Your account could not load.</p>
          <p className="mt-1 text-sm text-ink-2">Check your connection, then try again.</p>
          <button
            type="button"
            className={button.quiet + " mt-4 min-h-11"}
            onClick={() => location.reload()}
          >
            Try again
          </button>
        </div>
      </ClerkFailed>
    </div>
  );
}
