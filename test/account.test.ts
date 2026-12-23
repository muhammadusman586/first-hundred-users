import { afterEach, expect, test, vi } from "vitest";
import { localTestAccount, account, requireAccount } from "@/lib/account";
import { GET } from "@/app/api/runs/[id]/route";
import { auth } from "@clerk/nextjs/server";

afterEach(() => vi.unstubAllEnvs());

test("the local browser identity needs an explicit development flag and a local test database", () => {
  const url = "postgres://localhost/fhu_test";
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("DATABASE_URL", url);
  vi.stubEnv("TEST_DATABASE_URL", url);
  vi.stubEnv("FHU_TEST_LOGIN", "0");
  expect(localTestAccount()).toBeNull();
  vi.stubEnv("FHU_TEST_LOGIN", "1");
  expect(localTestAccount()).toBe("user_local_test");
  for (const unsafe of ["postgres://localhost/live", "postgres://remote.example/fhu_test"]) {
    vi.stubEnv("DATABASE_URL", unsafe);
    vi.stubEnv("TEST_DATABASE_URL", unsafe);
    expect(localTestAccount()).toBeNull();
  }
});

test("production ignores the test login even with all test settings present", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("FHU_TEST_LOGIN", "1");
  vi.stubEnv("TEST_DATABASE_URL", "postgres://localhost/test_test");
  vi.stubEnv("DATABASE_URL", process.env.TEST_DATABASE_URL);
  expect(localTestAccount()).toBeNull();
  expect(await account(async () => ({ userId: null }))).toBeNull();
  expect(await requireAccount()).toBe("user_test");
});

test("a signed out request gets JSON before any lookup", async () => {
  vi.mocked(auth).mockResolvedValueOnce({ userId: null } as Awaited<ReturnType<typeof auth>>);
  const response = await GET(new Request("http://localhost/api/runs/bad"), {
    params: Promise.resolve({ id: "bad" }),
  });
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({ error: "Please sign in." });
});
