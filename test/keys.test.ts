import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { DELETE, PUT } from "@/app/api/key/route";
import { db, rows } from "@/lib/db";
import { keyStatus, readKey, saveKey, removeKey } from "@/lib/keys";
import { seal, unseal, version } from "@/lib/vault";

const owner = "user_test";
const key = "planted-" + randomBytes(18).toString("hex");
const port = Number(process.env.TEST_PORT ?? 3091) + 70;
const base = `http://127.0.0.1:${port}`;
let status = 200;
let code = "";
const server = createServer((request, response) => {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(
    JSON.stringify(
      status === 200 ? { object: "list", data: [] } : { error: { message: key, code } },
    ),
  );
});
const put = (input: string) =>
  PUT(
    new Request("http://localhost/api/key", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key: input }),
    }),
  );

beforeAll(async () => {
  vi.stubEnv("KEY_SECRET", randomBytes(32).toString("hex"));
  vi.stubEnv("OPENAI_BASE_URL", base + "/v1");
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
});
beforeEach(async () => {
  status = 200;
  code = "";
  await db().query("delete from api_keys where owner_id = $1", [owner]);
});
afterAll(async () => {
  server.close();
  await removeKey(owner);
  await db().end();
  vi.unstubAllEnvs();
});

test("encrypted records bind the owner, nonce, version and secret", () => {
  const a = seal(owner, key);
  expect(a.equals(seal(owner, key))).toBe(false);
  expect(unseal(owner, a, version)).toBe(key);
  expect(() => unseal("other", a, version)).toThrow();
  expect(() => unseal(owner, a, version + 1)).toThrow();
  const altered = Buffer.from(a);
  altered[15] ^= 1;
  expect(() => unseal(owner, altered, version)).toThrow();
  const original = process.env.KEY_SECRET;
  try {
    process.env.KEY_SECRET = randomBytes(32).toString("hex");
    expect(() => unseal(owner, a, version)).toThrow();
    delete process.env.KEY_SECRET;
    expect(() => seal(owner, key)).toThrow("KEY_SECRET");
    process.env.KEY_SECRET = "short";
    expect(() => seal(owner, key)).toThrow("KEY_SECRET");
  } finally {
    process.env.KEY_SECRET = original;
  }
});

test("save, replace and remove expose only a suffix and dates", async () => {
  const result = await put(key);
  expect(result.status).toBe(200);
  const body = await result.json();
  expect(body).toEqual({
    last4: key.slice(-4),
    created_at: expect.any(String),
    checked_at: expect.any(String),
  });
  const [stored] = await rows<{ encrypted_value: Buffer }>(
    "select * from api_keys where owner_id = $1",
    [owner],
  );
  expect(stored.encrypted_value.includes(key)).toBe(false);
  expect(JSON.stringify(stored)).not.toContain(key);
  expect(await readKey(owner)).toBe(key);
  await saveKey(owner, key + "next");
  expect((await keyStatus(owner))?.last4).toBe("next");
  expect(await readKey(owner)).toBe(key + "next");
  expect((await DELETE(new Request("http://localhost/api/key", { method: "DELETE" }))).status).toBe(
    204,
  );
  expect(await keyStatus(owner)).toBeNull();
  await expect(readKey(owner)).rejects.toMatchObject({ reason: "missing" });
});

test.each([
  [401, "invalid", "rejected"],
  [403, "permission", "permission"],
  [429, "rate_limit_exceeded", "rate limiting"],
  [429, "insufficient_quota", "credit"],
  [503, "down", "reach"],
] as const)(
  "provider %s %s is sanitized and keeps the previous key",
  async (http, reason, expected) => {
    await saveKey(owner, key);
    status = http;
    code = reason;
    const response = await put(key + "next");
    const text = await response.text();
    expect(response.ok).toBe(false);
    expect(text).toContain(expected);
    expect(text).not.toContain(key);
    expect(await readKey(owner)).toBe(key);
  },
);
