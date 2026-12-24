import { request as http, type IncomingMessage } from "node:http";
import { request as https } from "node:https";
import { isIP } from "node:net";
import { isPrivate, openPort, publicAddress } from "./guard";
import { problem } from "./http";

export async function pinnedAddress(url: URL, timeout = 2500) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const address = await Promise.race([
      publicAddress(url),
      new Promise<undefined>((resolve) => {
        timer = setTimeout(() => resolve(undefined), timeout);
      }),
    ]);
    return address && isIP(address) && !isPrivate(address) ? address : undefined;
  } finally {
    clearTimeout(timer);
  }
}

export function pinnedRequest(
  url: URL,
  address: string,
  method: "GET" | "HEAD",
  signal: AbortSignal,
) {
  return new Promise<IncomingMessage>((resolve, reject) => {
    const request = url.protocol === "https:" ? https : http;
    const req = request(
      {
        method,
        hostname: address,
        port: url.port || (url.protocol === "https:" ? 443 : 80),
        servername: isIP(url.hostname.replace(/^\[|\]$/g, "")) ? "" : url.hostname,
        path: url.pathname + url.search,
        agent: false,
        headers: { host: url.host, "cache-control": "no-cache" },
        maxHeaderSize: 8192,
        signal,
      },
      resolve,
    );
    req.on("error", reject);
    req.end();
  });
}

export async function redirectProblem(start: URL, firstAddress: string) {
  const deadline = Date.now() + 3000;
  const signal = AbortSignal.timeout(3000);
  const seen = new Set<string>();
  let current = start;
  let address = firstAddress;
  for (;;) {
    const page = current.origin + current.pathname + current.search;
    if (seen.has(page))
      return problem("This address redirects in a loop. Enter a different page.", 400);
    seen.add(page);
    const response = await pinnedRequest(current, address, "HEAD", signal).catch(() => null);
    if (!response) break;
    const location = response.headers.location;
    response.destroy();
    if (!location || ![301, 302, 303, 307, 308].includes(response.statusCode ?? 0)) break;
    if (seen.size > 4) return problem("Too many redirects. Enter the final website address.", 400);
    const next = URL.parse(location, current);
    if (!next || !["https:", "http:"].includes(next.protocol) || next.username || next.password)
      return problem(
        "This address redirects to an unsupported address. Enter a public web page.",
        400,
      );
    if (!openPort(next))
      return problem(
        `This address redirects to port ${next.port}. Visitors can only use the normal web ports, 80 and 443.`,
        400,
      );
    const target = await pinnedAddress(next, Math.max(1, deadline - Date.now()));
    if (!target)
      return problem(
        "This address redirects to a site we can’t reach on the public internet. Check the address.",
        400,
      );
    current = next;
    address = target;
  }
  if (current.origin === start.origin) return;
  return Response.json(
    {
      error: `This address sends visitors to ${current.origin}. Use that address instead.`,
      redirectUrl: current.href === current.origin + "/" ? current.origin : current.href,
    },
    { status: 400, headers: { "Cache-Control": "private, no-store" } },
  );
}
