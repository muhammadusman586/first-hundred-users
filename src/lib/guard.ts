import { hosted } from "./hosted";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

const closed = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const)
  closed.addSubnet(net, bits);
for (const [net, bits] of [
  ["::", 96],
  ["2002::", 16],
  ["fec0::", 10],
  ["64:ff9b:1::", 48],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
  ["64:ff9b::", 96],
] as const)
  closed.addSubnet(net, bits, "ipv6");

export function isPrivate(address: string): boolean {
  const mapped = address.toLowerCase().match(/^::ffff:(.+)$/)?.[1];
  if (mapped) return !isIP(mapped) || isPrivate(mapped);
  return closed.check(address, isIP(address) === 6 ? "ipv6" : "ipv4");
}

export const practiceSite = (url: URL) =>
  !hosted() && (process.env.PRACTICE_HOSTS ?? "").split(",").includes(url.host);
export const openPort = (url: URL) => practiceSite(url) || ["", "80", "443"].includes(url.port);
const seen = new Map<string, { address?: string; until: number }>();

export async function publicAddress(url: URL): Promise<string | undefined> {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (practiceSite(url)) return host;
  if (!openPort(url)) return;
  const known = seen.get(host);
  if (known && known.until > Date.now()) return known.address;
  let address: string | undefined;
  try {
    const found = isIP(host)
      ? [{ address: host, family: isIP(host) }]
      : await lookup(host, { all: true });
    if (found.every((a) => !isPrivate(a.address)))
      address = (found.find((a) => a.family === 4) ?? found[0])?.address;
  } catch {}
  seen.set(host, { address, until: Date.now() + 30_000 });
  return address;
}

export const isPublic = async (url: URL) => (await publicAddress(url)) !== undefined;

export function sameSite(home: URL, other: URL) {
  return home.origin === other.origin;
}

export function readUrl(text: string) {
  const trimmed = text.trim();
  const protocol = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(?:\/|$)/i.test(trimmed)
    ? "http"
    : "https";
  const url = new URL(/^[a-z]+:\/\//i.test(trimmed) ? trimmed : `${protocol}://${trimmed}`);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password)
    throw new Error("Not a web address");
  return url;
}
