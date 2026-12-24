import { Replay } from "@/components/Replay";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import Loading from "@/app/run/[id]/compare/loading";
import { Crowd } from "@/components/Crowd";
import { Comparison } from "@/components/Comparison";
import { VisitAgain } from "@/components/VisitAgain";
import { makeCrowd } from "@/lib/personas";
import type { Snapshot } from "@/lib/views";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const data: Snapshot = {
  run: {
    id: "run",
    previous_id: null,
    url: "https://example.com/",
    goal: "Find delivery",
    crowd: 2,
    may_submit: false,
    status: "done",
    budget: 1,
    cost: 0,
    title: null,
    problem: null,
    created_at: "",
    finished_at: null,
  },
  seats: makeCrowd(2).map((persona, i) => ({
    id: String(i),
    seat: i + 1,
    persona,
    status: i ? "failed" : "reached",
    ending: null,
    last_page: null,
    steps: 0,
    thought: null,
  })),
  pages: [],
  issues: [],
  away: false,
};

test("empty comparisons distinguish unfinished visitors and give a way back", () => {
  const html = renderToStaticMarkup(
    <Comparison
      before={data}
      after={data}
      groups={{ gone: [], new: [], still: [], unreached: [], uncertain: [] }}
      changed={[]}
    />,
  );
  expect(html).toContain("1 unfinished and excluded");
  expect(html).toContain("Neither crowd reported a problem");
  expect(html).toContain("Everyone had the same outcome");
  expect(html).toContain('href="/run/run"');
});

test("comparison loading is announced before outcomes appear", () => {
  const html = renderToStaticMarkup(<Loading />);
  expect(html).toContain('role="status"');
  expect(html).toContain("Comparing visits");
  expect(html).not.toContain("got there");
});

test("uncertain results show both replays, return counts and a disclosure after three links", () => {
  const evidence = Array.from({ length: 20 }, (_, i) => ({ visit: String(i), n: 2 }));
  const before = {
    id: "a",
    review: "confirmed" as const,
    title: "Missing delivery",
    page: "/cart",
    evidence,
    visitors: 20,
    rank: 1,
    why: "",
    fix: "",
    stopped: 0,
  };
  const candidate = {
    ...before,
    id: "b",
    review: null,
    title: "Costs unclear",
    page: "/",
    evidence: evidence.slice(0, 1),
    visitors: 1,
  };
  const uncertain = [{ before, candidates: [candidate], coverage: { returned: 12, affected: 20 } }];
  const html = renderToStaticMarkup(
    <Comparison
      before={{ ...data, issues: [before] }}
      after={{ ...data, run: { ...data.run, id: "new" } }}
      groups={{ gone: [], new: [], still: [], unreached: [], uncertain }}
      changed={[]}
    />,
  );
  expect(html).toContain("12 of 20 affected visitors");
  expect(html).toContain("Costs unclear");
  expect(html).toContain("Confirmed");
  expect(html).toContain("Unreviewed");
  expect(html).toContain("Front page");
  expect(html).toContain("+17 more replays");
  expect(html.split("<details")[0].match(/step=2/g)).toHaveLength(3);
  expect(html).toContain("/run/run/visitor/19?step=2");
  expect(html).toContain("/run/new/visitor/0?step=2");
});

test("repeat actions show the spending limit and form permission before a visit", () => {
  const first = renderToStaticMarkup(<VisitAgain run={data.run} />);
  expect(first).toContain("Visit again");
  expect(first).toContain("Same 2 visitors · $1.00 AI limit · No forms sent");
  expect(first).not.toContain("Compare visits");
  const repeat = renderToStaticMarkup(
    <VisitAgain run={{ ...data.run, previous_id: "old", may_submit: true }} />,
  );
  expect(repeat).toContain("Forms may be sent again");
  expect(repeat).toContain('href="/run/run/compare"');
});

test("changed outcomes link each visitor to the correct replay", () => {
  const before = { ...data.seats[0], steps: 2 };
  const after = { ...before, id: "repeat", status: "left" as const };
  const html = renderToStaticMarkup(
    <Comparison
      before={data}
      after={{ ...data, run: { ...data.run, id: "new" }, seats: [after, data.seats[1]] }}
      groups={{ gone: [], new: [], still: [], unreached: [], uncertain: [] }}
      changed={[{ before, after }]}
    />,
  );
  expect(html).toContain(before.persona.name);
  expect(html).toContain('href="/run/run/visitor/0"');
  expect(html).toContain('href="/run/new/visitor/repeat"');
  expect(html).toContain("Gave up");
});

test.each([
  ["credit", "https://platform.openai.com/settings/organization/billing/overview"],
  ["invalid", "/app/settings"],
  ["denied", "/app/settings"],
  ["removed", "/app/settings"],
  ["missing", "/app/settings"],
  ["vault", "/app/settings"],
  ["limited", "/app/new?restart=run"],
  ["unavailable", "/app/new?restart=run"],
  [null, "/app/new?restart=run"],
] as const)(
  "a visit with no steps uses the stored reason %s instead of a score",
  (reason, href) => {
    const transient = reason === "limited" || reason === "unavailable";
    const first: Snapshot = {
      ...data,
      run: {
        ...data.run,
        status: transient ? "failed" : "stopped",
        stop_reason: reason,
        problem: "Same message for every cause",
      },
      seats: data.seats.map((s) => ({
        ...s,
        status: transient ? "failed" : "stopped",
        last_page: reason === "limited" ? "/" : null,
      })),
    };
    const html = renderToStaticMarkup(<Crowd first={first} />);
    expect(html).toContain(
      reason === "limited"
        ? "OpenAI limited every visitor"
        : transient
          ? "Nobody could get in"
          : "Stopped before anyone got in",
    );
    expect(html).not.toContain("No problems reported");
    expect(html).toContain(`href="${href}"`);
    expect(html).not.toContain("Got there");
    expect(html).not.toContain("Gave up");
    expect(html).not.toContain("The goal counts");
    expect(html).toContain("Delete");
  },
);

test("a partial visit still shows the results after a stop", () => {
  const first: Snapshot = {
    ...data,
    run: { ...data.run, status: "stopped" },
    seats: data.seats.map((s) => ({ ...s, steps: 1, last_page: "/" })),
  };
  const html = renderToStaticMarkup(<Crowd first={first} />);
  expect(html).toContain("1 of 2 got there");
  expect(html).not.toContain("Start again");
});

test("results and comparisons split final sends from completed goals", () => {
  const before: Snapshot = {
    ...data,
    seats: data.seats.map((s, i) => ({
      ...s,
      status: "reached",
      goal_outcome: i ? "completed" : "ready",
      steps: 1,
      last_page: "/",
    })),
  };
  const after: Snapshot = {
    ...before,
    seats: before.seats.map((s) => ({ ...s, goal_outcome: "completed" })),
  };
  const results = renderToStaticMarkup(<Crowd first={before} />);
  expect(results).toContain("2 of 2 got there");
  expect(results).toContain("Completed: 1\nReady to send: 1");
  const comparison = renderToStaticMarkup(
    <Comparison
      before={before}
      after={after}
      groups={{ gone: [], new: [], still: [], unreached: [], uncertain: [] }}
      changed={[{ before: before.seats[0], after: after.seats[0] }]}
    />,
  );
  expect(comparison).toContain("Completed: 1 · Ready to send: 1");
  expect(comparison).toContain("Completed: 2");
  expect(comparison).toContain("Before </span>Ready to send");
  expect(comparison).toContain("After </span>Completed");
});

test("replay keeps the stored rank in old links without calling it the displayed position", () => {
  const visit = { ...data.seats[0], run_id: data.run.id, attempts: 1 };
  const html = renderToStaticMarkup(
    <Replay runId={data.run.id} visit={visit} steps={[]} host="example.com" start={1} issue="3" />,
  );
  expect(html).toContain("/run/run?issue=3#problems");
  expect(html).toContain("Back to this problem");
  expect(html).not.toContain("Back to problem 3");
});
