import { createHmac, hkdfSync } from "node:crypto";
import { Resolver } from "node:dns/promises";
import { isIP } from "node:net";
import { openPort, practiceSite } from "./guard";
import { pinnedAddress, pinnedRequest, redirectProblem } from "./siteProbe";
import { secret } from "./vault";
import { problem } from "./http";

const file = "/.well-known/first-hundred-users.txt";
const maxBytes = 4096;

export type SiteProof = {
  origin: string;
  code: string;
  record: string | null;
  file: string;
};

export function instructions(owner: string, url: URL): SiteProof {
  const key = hkdfSync("sha256", secret(), "", "first-hundred-users/site-proof/v1", 32);
  const digest = createHmac("sha256", key)
    .update(JSON.stringify([owner, url.origin]))
    .digest("base64url");
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  return {
    origin: url.origin,
    code: "fhu=" + digest,
    record: isIP(hostname) ? null : "_fhu." + hostname,
    file: url.origin + file,
  };
}

async function checkDns({ record, code }: SiteProof) {
  if (!record) return "missing";
  const resolver = new Resolver({ timeout: 1500, tries: 1 });
  try {
    const records = await resolver.resolveTxt(record);
    const values = records.map((parts) => parts.join(""));
    if (values.includes(code)) return "verified";
    return values.length ? "wrong" : "missing";
  } catch {
    return "pending";
  }
}

type FileResult = "verified" | "wrong" | "missing" | "unreachable" | "redirect";

async function checkFile(url: URL, address: string, code: string): Promise<FileResult> {
  const res = await pinnedRequest(new URL(file, url), address, "GET", AbortSignal.timeout(3000));
  try {
    const status = res.statusCode ?? 0;
    if (status !== 200)
      return status === 404
        ? "missing"
        : status >= 300 && status < 400
          ? "redirect"
          : "unreachable";
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of res) {
      size += chunk.length;
      if (size > maxBytes) return "wrong";
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString().trim() === code ? "verified" : "wrong";
  } finally {
    res.destroy();
  }
}

export async function requireProof(owner: string, url: URL, mode: "visit" | "check" = "visit") {
  if (practiceSite(url)) return;
  const address = await pinnedAddress(url);
  if (!address) {
    const site = new URL(url);
    site.port = "";
    return problem(
      !openPort(url) && (await pinnedAddress(site))
        ? `Visitors can only use the normal web ports, 80 and 443. This address uses port ${url.port}.`
        : "Visitors can't reach that address. It has to be a website on the public internet.",
      400,
    );
  }
  if (mode === "visit") {
    const redirected = await redirectProblem(url, address);
    if (redirected) return redirected;
  }
  let proof: SiteProof;
  try {
    proof = instructions(owner, url);
  } catch {
    return problem(
      "Website verification is unavailable. Ask the operator to check the configuration.",
      503,
    );
  }
  const dns = await checkDns(proof);
  if (dns === "verified") return;
  const result = await checkFile(url, address, proof.code).catch(() => "unreachable");
  if (result === "verified") return;
  const error =
    result === "redirect"
      ? "The proof file redirects. Serve it directly without a redirect."
      : dns === "wrong" || result === "wrong"
        ? "The code doesn’t match. Use the exact code shown for this website."
        : result === "unreachable"
          ? "We couldn’t reach the website. Check the address and try again."
          : "We haven’t found the proof file yet.";
  const hint =
    proof.record && dns !== "wrong" ? " If you added a TXT record, DNS may still be updating." : "";
  return Response.json(
    { error: error + hint, proof },
    { status: 428, headers: { "Cache-Control": "private, no-store" } },
  );
}
