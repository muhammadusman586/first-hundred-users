import { account, unauthorized } from "@/lib/account";
import { fromOutside, problem } from "@/lib/http";
import { readUrl } from "@/lib/guard";
import { requireProof } from "@/lib/siteProof";

export async function POST(request: Request) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const body = await request.json().catch(() => null);
  if (typeof body?.url !== "string" || body.url.length > 500)
    return problem("Enter your website address.", 400);
  let url: URL;
  try {
    url = readUrl(body.url);
  } catch {
    return problem("Enter your website address.", 400);
  }
  return (await requireProof(owner, url, "check")) ?? Response.json({ verified: true });
}
