import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Snapshot } from "@/lib/views";

type Tab = typeof import("@/components/notices");
type Answer = { status: number; visit?: Partial<Snapshot["run"]> };

let stored: Map<string, string>;
let told: { title: string; body: string; tag: string }[];
let answer: Answer;
let holding: Promise<unknown>;
const requests = vi.fn();

const visit = (status: string, id = "one") =>
  ({
    run: { id, status, url: "https://tea.example/", crowd: 5 },
    seats: [{ status: "reached" }, { status: "reached" }, { status: "left" }],
  }) as unknown as Snapshot;

class Stream {
  static CLOSED = 2;
  static all: Stream[] = [];
  readyState = 1;
  onmessage?: () => void;
  close = vi.fn();
  constructor(readonly url: string) {
    Stream.all.push(this);
  }
}

async function tab(): Promise<Tab> {
  vi.resetModules();
  return import("@/components/notices");
}
const pass = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  stored = new Map([["visit-notifications", "on"]]);
  told = [];
  Stream.all = [];
  answer = { status: 200, visit: { status: "visiting" } };
  holding = Promise.resolve();
  requests.mockReset();
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("isSecureContext", true);
  vi.stubGlobal("location", { pathname: "/app", assign: vi.fn() });
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  });
  vi.stubGlobal(
    "Notification",
    class {
      static permission = "granted";
      constructor(title: string, { body, tag }: { body: string; tag: string }) {
        told.push({ title, body, tag });
      }
    },
  );
  vi.stubGlobal("navigator", {
    locks: {
      request: (_: string, { signal }: { signal: AbortSignal }, run: () => Promise<void>) => {
        const mine = holding.then(() => (signal.aborted ? undefined : run()));
        holding = mine;
        return mine;
      },
    },
  });
  vi.stubGlobal("EventSource", Stream);
  vi.stubGlobal("fetch", async (url: string) => {
    requests(url);
    return {
      ok: answer.status === 200,
      status: answer.status,
      json: async () => visit(answer.visit!.status!),
    };
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("two tabs tell the person once, and only one of them watches", async () => {
  const [first, second] = [await tab(), await tab()];
  first.followVisit("one");
  second.followVisit("one");
  await pass();
  expect(Stream.all).toHaveLength(1);
  answer.visit = { status: "done" };
  Stream.all[0].onmessage!();
  await pass(10_000);
  expect(told).toEqual([
    {
      title: "Visit to tea.example finished",
      body: "2 of 5 visitors got there.",
      tag: "visit-one",
    },
  ]);
  await pass(5000);
  second.followVisit("one");
  await pass(20_000);
  expect(told).toHaveLength(1);
  expect(Stream.all[0].close).toHaveBeenCalled();
});

test("a busy visit is checked at most every ten seconds", async () => {
  (await tab()).followVisit("one");
  await pass();
  expect(requests).toHaveBeenCalledTimes(1);
  for (let i = 0; i < 18; i++) {
    Stream.all[0].onmessage!();
    await pass(1000);
  }
  expect(requests).toHaveBeenCalledTimes(2);
});

test("a results page passes on what it already knows without asking again", async () => {
  const page = await tab();
  page.openVisit("one");
  page.reportVisit(visit("visiting"));
  await pass();
  page.reportVisit(visit("failed"));
  expect(requests).not.toHaveBeenCalled();
  expect(Stream.all).toHaveLength(0);
  expect(told.map((note) => note.title)).toEqual(["Visit to tea.example failed"]);
});

test("nothing is watched while notifications are off, blocked or without a visit", async () => {
  const page = await tab();
  page.switchNotices(false);
  page.followVisit("one");
  await pass();
  expect(requests).not.toHaveBeenCalled();
  page.reportVisit(visit("done"));
  page.switchNotices(true);
  await pass();
  expect(requests).not.toHaveBeenCalled();
  expect(told).toEqual([]);
  (Notification as unknown as { permission: string }).permission = "denied";
  expect(page.noticeState()).toBe("blocked");
  page.followVisit("two");
  await pass();
  expect(requests).not.toHaveBeenCalled();
});

test("a visit that ended while no page was open is forgotten quietly", async () => {
  stored.set("visit-active", "one");
  answer.visit = { status: "stopped" };
  vi.stubGlobal("addEventListener", vi.fn());
  (await tab()).startNotices();
  await pass();
  expect(told).toEqual([]);
  expect(stored.has("visit-active")).toBe(false);
});

test("a deleted visit is no longer watched", async () => {
  answer = { status: 404 };
  (await tab()).followVisit("one");
  await pass();
  expect(stored.has("visit-active")).toBe(false);
  expect(Stream.all[0].close).toHaveBeenCalled();
  expect(told).toEqual([]);
});
