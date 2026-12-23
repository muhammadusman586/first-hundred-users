import { expect, test } from "vitest";
import { compareIssues } from "@/lib/compare";
import { makeCrowd } from "@/lib/personas";
import { runac8612d2 as earlier, run7f277012 as later, returnPaths } from "./shop-pair";
import type { Issue } from "@/lib/types";

const issue = (id: string, page = "/cart"): Issue => ({
  id,
  page,
  title: id,
  rank: 1,
  why: "",
  fix: "",
  visitors: 1,
  stopped: 1,
  evidence: [{ visit: id, n: 1 }],
});

const note = (visit_id: string, target: string | null = "Pay", page = "/cart") => ({
  visit_id,
  seat: 1,
  n: 1,
  page,
  target,
  snag: "Card payment is covered",
  snag_kind: "blocked",
});

const old = issue("Checkout hidden"),
  next = issue("Cannot pay");

test.each([5, 10, 25, 50, 100])("the same %i visitors return in seat order", (size) => {
  expect(makeCrowd(size)).toEqual(makeCrowd(size));
});

test("a renamed issue matches without a suggestion when page, kind and control agree", () => {
  const found = compareIssues(
    [old],
    [next],
    [note(old.id)],
    [{ ...note(next.id, " PAY "), snag: "Overlay hides it" }],
  );
  expect(found).toEqual({
    gone: [],
    new: [],
    unreached: [],
    uncertain: [],
    still: [{ before: old, after: next }],
  });
});

test("identical titles and a proposed match cannot override conflicting controls or evidence", () => {
  const proposed = { ...next, title: old.title, suggested_rank: 1 };
  for (const step of [
    note(next.id, "Delete"),
    { ...note(next.id), snag_kind: "slow" },
    note("unknown"),
    note(next.id, "Pay", "/"),
  ]) {
    const found = compareIssues([old], [proposed], [note(old.id)], [step]);
    expect(found.uncertain).toMatchObject([{ before: old, candidates: [proposed] }]);
    expect(found.gone).toEqual([]);
    expect(found.new).toEqual([]);
    expect(found.still).toEqual([]);
  }
});

test("an invented rank cannot rescue weak evidence, and a valid suggestion can support shared wording", () => {
  const match = (suggested_rank: number) =>
    compareIssues(
      [old],
      [{ ...next, suggested_rank }],
      [note(old.id, null)],
      [{ ...note(next.id, null), snag: "Payment hidden by banner" }],
    );
  expect(match(999).still).toHaveLength(0);
  expect(match(999).uncertain).toHaveLength(1);
  expect(match(1).still).toHaveLength(1);
});

test("a prior issue cannot be counted twice and ties stay unmatched", () => {
  const other = issue("Covered");
  const match = (suggested_rank: number | null) =>
    compareIssues(
      [old],
      [{ ...next, suggested_rank }, other],
      [note(old.id)],
      [note(next.id), note(other.id)],
    );
  expect(match(null).still).toHaveLength(0);
  expect(match(1).still).toHaveLength(1);
  expect(match(null).uncertain[0].candidates).toHaveLength(2);
  expect(match(null).new).toEqual([]);
  expect(match(1).still[0].candidates).toEqual([other]);
  expect(match(1).new).toEqual([]);
});

test("unvisited paths are separate, even for secondary evidence on a different page", () => {
  const extra = issue("Address", "/address");
  const both = { ...old, visitors: 2, evidence: [...old.evidence, ...extra.evidence] };
  const found = compareIssues(
    [both, extra],
    [],
    [note(old.id), { ...note(extra.id, null, "/address"), seat: 2 }],
    [note("returned")],
  );
  expect(found.unreached).toMatchObject([
    { before: both, coverage: { returned: 1, affected: 2 } },
    { before: extra },
  ]);
  expect(found.gone).toEqual([]);
});

const paths = Object.entries(returnPaths).flatMap(([seat, pages]) =>
  pages.map((page) => ({
    ...note(seat, null, page),
    seat: Number(seat),
    n: 0,
    snag: null,
    snag_kind: null,
  })),
);

test("the unchanged shop keeps nine problems and leaves the form obstruction open for review", () => {
  const found = compareIssues(earlier.issues, later.issues, earlier.steps, [
    ...later.steps,
    ...paths,
  ]);
  expect(found.still.map((c) => [c.before?.rank, c.after?.rank])).toEqual([
    [1, 1],
    [2, 4],
    [3, 3],
    [4, 8],
    [5, 9],
    [6, 5],
    [7, 6],
    [8, 2],
    [10, 10],
  ]);
  expect(found.uncertain).toMatchObject([
    { before: { rank: 9 }, candidates: [{ rank: 6 }, { rank: 7 }] },
  ]);
  expect(found.new.map((c) => c.after?.rank)).toEqual([11]);
  expect(found.gone).toEqual([]);
  expect(found.unreached).toEqual([]);
});

test.each([0, 2, 3])("only the affected keyboard visitors count when %i return", (count) => {
  const keyboard = later.issues[7];
  const seats = [4, 14, 24];
  const returned = paths.filter((s) => !seats.slice(count).includes(s.seat));
  const found = compareIssues([keyboard], [], later.steps, returned);
  expect(found.gone).toHaveLength(count === 3 ? 1 : 0);
  expect(found.unreached).toHaveLength(count === 3 ? 0 : 1);
  expect([...found.gone, ...found.unreached][0].coverage).toEqual({ returned: count, affected: 3 });
});

test("a seat must revisit every affected path and is counted only once", () => {
  const multiple = { ...old, evidence: [...old.evidence, { visit: old.id, n: 2 }] };
  const prior = [note(old.id), { ...note(old.id, null, "/address"), n: 2 }];
  const found = compareIssues([multiple], [], prior, [
    note("same"),
    { ...note("other", null, "/address"), seat: 2 },
  ]);
  expect(found.unreached[0].coverage).toEqual({ returned: 0, affected: 1 });
  expect(compareIssues([multiple], [], prior.slice(0, 1), prior).uncertain).toHaveLength(1);
});

test("an incidental close action cannot outrank evidence about a different problem", () => {
  const distracting = { ...issue("Menu overlay"), rank: 2 };
  const found = compareIssues(
    [old],
    [next, distracting],
    [note(old.id, "x")],
    [note(next.id, null), { ...note(distracting.id, "x"), snag: "Menu is hard to close" }],
  );
  expect(found.still[0].after).toEqual(next);
  expect(found.new).toEqual([{ after: distracting }]);
});
