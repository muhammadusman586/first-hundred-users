import { visitBudget } from "@/lib/policy";
import { keyStatus } from "@/lib/keys";
import { account, unauthorized } from "@/lib/account";
import { z } from "zod";
import { requireProof } from "@/lib/siteProof";
import { readUrl } from "@/lib/guard";
import { fromOutside, problem } from "@/lib/http";
import { startRun } from "@/lib/runs";
import { startVisit } from "@/lib/visitLimits";

const Input = z.object({
  url: z.string().trim().min(3).max(500),
  goal: z.string().trim().min(5).max(300),
  crowd: z.union([z.literal(5), z.literal(10), z.literal(25), z.literal(50), z.literal(100)]),
  maySubmit: z.boolean(),
  allowed: z.literal(true),
});

export async function POST(request: Request) {
  const owner = await account();
  if (!owner) return unauthorized();
  if (fromOutside(request)) return problem("Open the app itself to do this.", 403);
  const input = Input.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    const field = input.error.issues[0]?.path[0];
    return problem(
      field === "crowd"
        ? "Choose 5, 10, 25, 50 or 100 visitors."
        : field === "goal"
          ? "Say what visitors should try to do, in a few words."
          : field === "allowed"
            ? "Confirm that you may test this website."
            : "Check the website address.",
      400,
    );
  }
  let url: URL;
  try {
    url = readUrl(input.data.url);
  } catch {
    return problem("That is not a website address. Try something like example.com.", 400);
  }
  if (!(await keyStatus(owner)))
    return problem("Add your OpenAI API key in Settings before starting a visit.", 409);
  const denied = await requireProof(owner, url);
  if (denied) return denied;
  const { crowd } = input.data;
  return startVisit(owner, url, { crowd, budget: visitBudget(crowd) }, (client) =>
    startRun(owner, { ...input.data, url: url.href }, client),
  );
}
