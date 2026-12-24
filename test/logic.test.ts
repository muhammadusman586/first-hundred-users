import { describe, expect, test } from "vitest";
import { weigh } from "@/lib/findings";
import { isPrivate, isPublic, readUrl, sameSite } from "@/lib/guard";
import { makeCrowd } from "@/lib/personas";

describe("where visitors may go", () => {
  test("private addresses are closed", () => {
    for (const a of [
      "127.0.0.1",
      "10.1.2.3",
      "192.168.1.1",
      "169.254.169.254",
      "172.20.0.1",
      "100.64.0.1",
      "::1",
      "fd00::1",
      "fe80::1",
      "::ffff:127.0.0.1",
      "::ffff:7f00:1",
    ])
      expect(isPrivate(a), a).toBe(true);
    for (const a of ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"])
      expect(isPrivate(a), a).toBe(false);
  });
  test("odd spellings of this computer are closed", async () => {
    for (const u of [
      "http://localhost",
      "http://127.1",
      "http://2130706433",
      "http://0x7f.1",
      "http://[::1]",
      "http://[::ffff:127.0.0.1]",
    ])
      expect(await isPublic(new URL(u)), u).toBe(false);
  });
  test("only web addresses are read", () => {
    expect(readUrl("127.0.0.1:3061").href).toBe("http://127.0.0.1:3061/");
    expect(readUrl("example.com").href).toBe("https://example.com/");
    for (const u of [
      "file:///etc/passwd",
      "javascript:alert(1)",
      "https://me:secret@example.com",
      "",
    ])
      expect(() => readUrl(u), u).toThrow();
  });
  test("navigation stays on the proved origin", () => {
    const home = new URL("https://www.shop.com");
    expect(sameSite(home, new URL("https://www.shop.com/x"))).toBe(true);
    expect(sameSite(home, new URL("https://www.shop.com:8443"))).toBe(false);
    expect(sameSite(home, new URL("http://www.shop.com"))).toBe(false);
    expect(sameSite(home, new URL("https://pay.shop.com"))).toBe(false);
    expect(sameSite(home, new URL("https://shop.com/x"))).toBe(false);
    expect(sameSite(home, new URL("https://myshop.com"))).toBe(false);
    expect(sameSite(home, new URL("https://shop.com.evil.com"))).toBe(false);
  });
});

describe("the crowd", () => {
  test("ten visitors cover every kind of person", () => {
    const crowd = makeCrowd(10);
    for (const [key, value] of [
      ["hands", "keyboard"],
      ["sight", "weak"],
      ["line", "slow"],
      ["english", "basic"],
      ["device", "small phone"],
      ["temper", "careful"],
    ] as const)
      expect(
        crowd.some((p) => p[key] === value),
        value,
      ).toBe(true);
  });
  test("the same size always gives the same people", () => {
    expect(makeCrowd(100)).toEqual(makeCrowd(100));
    expect(makeCrowd(100).slice(0, 10)).toEqual(makeCrowd(10));
    expect(new Set(makeCrowd(50).map((p) => p.name)).size).toBe(50);
  });
});

describe("counting problems", () => {
  const snags = [
    { id: "s1", visit: "a", n: 2, page: "/" },
    { id: "s2", visit: "a", n: 5, page: "/pay" },
    { id: "s3", visit: "b", n: 3, page: "/pay" },
    { id: "s4", visit: "c", n: 1, page: "/" },
  ];
  const visits = [
    { id: "a", status: "left" },
    { id: "b", status: "reached" },
    { id: "c", status: "reached" },
  ] as const;
  const group = (title: string, ids: string[]) => ({ title, why: "", fix: "", snags: ids });
  test("only the last snag of someone who left counts as stopping them", () => {
    const [first, second] = weigh(
      [group("early", ["s1", "s4"]), group("pay", ["s2", "s3"])],
      snags,
      [...visits],
    );
    expect(first).toMatchObject({ title: "pay", visitors: 2, stopped: 1, page: "/pay" });
    expect(second).toMatchObject({ title: "early", visitors: 2, stopped: 0 });
  });
  test("invented and repeated evidence is dropped", () => {
    const found = weigh(
      [group("real", ["s1", "s1", "s99"]), group("invented", ["s42"]), group("reused", ["s1"])],
      snags,
      [...visits],
    );
    expect(found).toHaveLength(1);
    expect(found[0].evidence).toEqual([{ visit: "a", n: 2 }]);
  });
});

test("only matching local origins may control visits", async () => {
  const { fromOutside } = await import("@/lib/http");
  const url = "http://127.0.0.1:3051";
  const check = (origin: string, host = "127.0.0.1:3051") =>
    fromOutside(new Request(url, { headers: { origin, host } }));
  expect(check(url)).toBe(false);
  expect(check("null")).toBe(true);
  expect(check("http://localhost:3051")).toBe(true);
  expect(check(url, "example.com")).toBe(true);
});

test("a snag affecting all three keyboard visitors ranks above individual final snags", () => {
  const visits = makeCrowd(10).map((persona, i) => ({
    id: String(i),
    status: "left" as const,
    persona: { ...persona, hands: i < 3 ? ("keyboard" as const) : ("mouse" as const) },
  }));
  const groups = visits.slice(0, 7).map(({ id }) => ({ title: id, why: "", fix: "", snags: [id] }));
  const keys = visits.slice(0, 3).map(({ id }) => ({ visit: id, id: "key" + id, page: "/", n: 1 }));
  const later = visits.map(({ id }) => ({ visit: id, id, page: "/next", n: 2 }));
  groups.push({ title: "Keyboard", why: "", fix: "", snags: keys.map((k) => k.id) });
  expect(weigh(groups, [...keys, ...later], visits)[0]).toMatchObject({
    title: "Keyboard",
    visitors: 3,
    stopped: 0,
  });
});

test("a rebound host cannot read results, live updates or screenshots", async () => {
  const run = await import("@/app/api/runs/[id]/route");
  const live = await import("@/app/api/runs/[id]/live/route");
  const shot = await import("@/app/api/shots/[visit]/[n]/route");
  const request = new Request("http://example.com:3051");
  const params = Promise.resolve({ id: "bad", visit: "bad", n: "1" });
  for (const route of [run, live, shot])
    expect((await route.GET(request, { params })).status).toBe(403);
});
