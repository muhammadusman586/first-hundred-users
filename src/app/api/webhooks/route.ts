import { verifyWebhook, type WebhookEvent } from "@clerk/nextjs/webhooks";
import type { NextRequest } from "next/server";
import { closeAccount, isOwner } from "@/lib/closed";
import { problem } from "@/lib/http";

export async function POST(request: NextRequest) {
  let event: WebhookEvent;
  try {
    event = await verifyWebhook(request);
  } catch {
    console.error("A Clerk webhook could not be verified. Check CLERK_WEBHOOK_SIGNING_SECRET.");
    return problem("Not verified.", 400);
  }
  if (event.type === "user.deleted" && isOwner(event.data.id)) await closeAccount(event.data.id);
  return new Response(null, { status: 204 });
}
