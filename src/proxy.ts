import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { account, localTestAccount, unauthorized } from "@/lib/account";

const protect = clerkMiddleware(
  async (read, request) => {
    const path = request.nextUrl.pathname;
    if (/^\/(app|run|api)(\/|$)/.test(path) && !(await account(read))) {
      if (/^\/api(\/|$)/.test(path)) return unauthorized();
      const signIn = new URL("/sign-in", request.url);
      signIn.searchParams.set("redirect_url", path + request.nextUrl.search);
      return NextResponse.redirect(signIn);
    }
  },
  { signInUrl: "/sign-in", signUpUrl: "/sign-up" },
);

export function proxy(request: NextRequest, event: NextFetchEvent) {
  return localTestAccount() ? NextResponse.next() : protect(request, event);
}

export const config = {
  matcher: [
    "/app/:path*",
    "/run/:path*",
    "/api/:path*",
    "/sign-in/:path*",
    "/sign-up/:path*",
    "/__clerk/:path*",
  ],
};
