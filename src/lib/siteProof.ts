import { createHmac, hkdfSync } from "node:crypto";
import { Resolver } from "node:dns/promises";
import { request as http } from "node:http";
import { request as https } from "node:https";
import { isIP } from "node:net";
import { isPrivate, practiceSite, publicAddress } from "./guard";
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

function checkFile(url: URL, address: string, code: string) {
  return new Promise<FileResult>((resolve) => {
    const request = url.protocol === "https:" ? https : http;
    const req = request(
      {
        hostname: address,
        port: url.port || (url.protocol === "https:" ? 443 : 80),
        servername: isIP(url.hostname.replace(/^\[|\]$/g, "")) ? "" : url.hostname,
        path: file,
        agent: false,
        headers: { host: url.host, "cache-control": "no-cache" },
        maxHeaderSize: 8192,
        signal: AbortSignal.timeout(3000),
      },
      (res) => {
        const status = res.statusCode ?? 0;
        res.on("error", () => resolve("unreachable"));
        if (status !== 200) {
          resolve(
            status === 404 ? "missing" : status >= 300 && status < 400 ? "redirect" : "unreachable",
          );
          res.destroy();
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            resolve("wrong");
            res.destroy();
          } else chunks.push(chunk);
        });
        res.on("end", () =>
          resolve(Buffer.concat(chunks).toString().trim() === code ? "verified" : "wrong"),
        );
      },
    );
    req.on("error", () => resolve("unreachable"));
    req.end();
  });
}

async function pinnedAddress(url: URL) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      publicAddress(url),
      new Promise<undefined>((resolve) => {
        timer = setTimeout(() => resolve(undefined), 2500);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function requireProof(owner: string, url: URL) {
  if (practiceSite(url)) return;
  const address = await pinnedAddress(url);
  if (!address || !isIP(address) || isPrivate(address))
    return problem(
      "Visitors can't reach that address. It has to be a website on the public internet.",
      400,
    );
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
