import { ownHosts } from "./hosted";

export const problem = (message: string, status: number) =>
  Response.json({ error: message }, { status });
export const isId = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);

export function fromOutside(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  const url = new URL(request.url);
  const host = (request.headers.get("host") ?? url.host).toLowerCase();
  const origin = request.headers.get("origin");
  const near = /^(localhost|127\.0\.0\.1|\[::1\])(:[0-9]{1,5})?$/.test(host);
  if (!near && !ownHosts().includes(host)) return true;
  if (origin !== null && origin !== url.protocol + "//" + host) return true;
  return site !== null && site !== "same-origin" && site !== "none";
}
