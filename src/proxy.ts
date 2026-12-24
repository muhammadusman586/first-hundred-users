import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { localTestAccount, notOpen, unauthorized } from "@/lib/account";
import { allowed } from "@/lib/hosted";

const protect = clerkMiddleware(
  async (read, request) => {
    const path = request.nextUrl.pathname;
    if (!/^\/(app|run|api|not-open)(\/|$)/.test(path)) return;
    const api = /^\/api(\/|$)/.test(path);
    const { userId } = await read();
    if (!userId) {
      if (api) return unauthorized();
      const signIn = new URL("/sign-in", request.url);
      signIn.searchParams.set("redirect_url", path + request.nextUrl.search);
      return NextResponse.redirect(signIn);
    }
    if (allowed(userId) || path === "/not-open") return;
    return api ? notOpen() : NextResponse.redirect(new URL("/not-open", request.url));
  },
  { signInUrl: "/sign-in", signUpUrl: "/sign-up" },
);

export async function proxy(request: NextRequest, event: NextFetchEvent) {
  if (localTestAccount() || request.nextUrl.pathname === "/api/webhooks")
    return NextResponse.next();
  const response = await protect(request, event);
  if (
    response &&
    response.headers.get("x-middleware-rewrite") === request.url &&
    request.nextUrl.hostname === "localhost"
  ) {
    response.headers.delete("x-middleware-rewrite");
    response.headers.set("x-middleware-next", "1");
  }
  return response;
}

export const config = {
  matcher: [
    "/app/:path*",
    "/run/:path*",
    "/api/:path*",
    "/not-open",
    "/sign-in/:path*",
    "/sign-up/:path*",
    "/__clerk/:path*",
  ],
};
