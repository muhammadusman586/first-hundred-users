import { expect, test } from "vitest";
import { compareIssues } from "@/lib/compare";
import { makeCrowd } from "@/lib/personas";
import type { Issue } from "@/lib/types";

const issue = (id: string, page = "/cart"): Issue => ({
  id, page, title: id, rank: 1, why: "", fix: "", visitors: 1, stopped: 1, evidence: [{ visit: id, n: 1 }],
});
const note = (visit_id: string, target: string | null = "Pay", page = "/cart") => ({
  visit_id, n: 1, page, target, snag: "Card payment is covered", snag_kind: "blocked",
});
const old = issue("Checkout hidden"), next = issue("Cannot pay");

test.each([5, 10, 25, 50, 100])("the same %i visitors return in seat order", size => {
  expect(makeCrowd(size)).toEqual(makeCrowd(size));
});

test("a renamed issue matches without a suggestion when page, kind and control agree", () => {
  const found = compareIssues([old], [next], [note(old.id)], [{ ...note(next.id, " PAY "), snag: "Overlay hides it" }], ["/cart"]);
  expect(found).toEqual({ gone: [], new: [], unreached: [], still: [{ before: old, after: next }] });
});

test("identical titles and a proposed match cannot override conflicting controls or evidence", () => {
  const proposed = { ...next, title: old.title, suggested_rank: 1 };
  for (const step of [note(next.id, "Delete"), { ...note(next.id), snag_kind: "slow" }, note("unknown"), note(next.id, "Pay", "/")]) {
    const found = compareIssues([old], [proposed], [note(old.id)], [step], ["/cart"]);
    expect(found).toEqual({ gone: [{ before: old }], new: [{ after: proposed }], unreached: [], still: [] });
  }
});

test("an invented rank cannot rescue weak evidence, and a valid suggestion can support shared wording", () => {
  const match = (suggested_rank: number) => compareIssues([old], [{ ...next, suggested_rank }], [note(old.id, null)],
    [{ ...note(next.id, null), snag: "Payment hidden by banner" }], ["/cart"]);
  expect(match(999).still).toHaveLength(0);
  expect(match(1).still).toHaveLength(1);
});

test("a prior issue cannot be counted twice and ties stay unmatched", () => {
  const other = issue("Covered");
  const match = (suggested_rank: number | null) => compareIssues([old], [{ ...next, suggested_rank }, other],
    [note(old.id)], [note(next.id), note(other.id)], ["/cart"]);
  expect(match(null).still).toHaveLength(0);
  expect(match(1).still).toHaveLength(1);
  expect(match(1).new).toEqual([{ after: other }]);
});

test("unvisited paths are separate, even for secondary evidence on a different page", () => {
  const extra = issue("Address", "/address");
  const both = { ...old, evidence: [...old.evidence, ...extra.evidence] };
  const found = compareIssues([both, extra], [], [note(old.id), note(extra.id, null, "/address")], [], ["/cart"]);
  expect(found.unreached).toEqual([{ before: both }, { before: extra }]);
  expect(found.gone).toEqual([]);
});
