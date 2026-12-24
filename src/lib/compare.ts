import { activeIssue, byReview } from "./review";
import { isDeepStrictEqual } from "node:util";
import { outcome } from "./outcomes";
import { rows } from "./db";
import { isId } from "./http";
import type { Issue, Step } from "./types";
import { snapshot, type Snapshot } from "./views";

type Note = Pick<Step, "visit_id" | "n" | "page" | "target" | "snag" | "snag_kind"> & {
  seat: number;
};

type Finding = { issue: Issue; notes: Note[] };
type Coverage = { returned: number; affected: number };
export type Change = { before?: Issue; after?: Issue; candidates?: Issue[]; coverage?: Coverage };

function findings(issues: Issue[], steps: Note[]): Finding[] {
  const notes = new Map(steps.filter((s) => s.snag).map((s) => [`${s.visit_id}:${s.n}`, s]));
  return issues.map((issue) => ({
    issue,
    notes: issue.evidence.flatMap((e) => notes.get(`${e.visit}:${e.n}`) ?? []),
  }));
}

const clean = (text: string | null) => text?.trim().toLowerCase().replace(/\s+/g, " ") ?? "";
const common = new Set(
  "this that with from have there button cannot could would when does nothing click page then they after before still find want need text label link screen here know what where which".split(
    " ",
  ),
);

const terms = (text: string | null) =>
  new Set(
    clean(text)
      .match(/[\p{L}\p{N}]{4,}/gu)
      ?.filter((t) => !common.has(t)),
  );

function overlap(a: string | null, b: string | null) {
  const words = terms(a),
    other = terms(b);
  const shared = [...words].filter((t) => other.has(t)).length;
  return { shared, similar: shared >= 2 && shared * 2 >= Math.min(words.size, other.size) };
}

function score(old: Finding, current: Finding) {
  const proposed = current.issue.suggested_rank === old.issue.rank;
  const samePath = old.issue.page === current.issue.page;
  const titles = overlap(old.issue.title, current.issue.title);
  let possible = proposed || (samePath && titles.similar);
  let weak = false;
  let strength = 0;
  for (const a of old.notes)
    for (const b of current.notes) {
      const samePage = a.page === b.page;
      const sameKind = a.snag_kind && a.snag_kind === b.snag_kind;
      const left = clean(a.target),
        right = clean(b.target);
      const control = left && left === right;
      const named = control && /[\p{L}\p{N}]{2}/u.test(left) && !left.startsWith("(");
      const { shared, similar } = overlap(a.snag, b.snag);
      const exact = clean(a.snag) && clean(a.snag) === clean(b.snag);
      const relatedControl =
        control && shared && (sameKind || samePage) && (named || titles.shared || shared >= 2);
      if (exact || similar || relatedControl || (samePage && (named || shared >= 2)))
        possible = true;
      if (samePage && sameKind && (shared || control || titles.shared)) weak = true;
      if (
        !samePath ||
        !samePage ||
        a.page !== old.issue.page ||
        !sameKind ||
        (left && right && !control)
      )
        continue;
      if (exact) strength = Math.max(strength, 5);
      else if (similar) strength = Math.max(strength, control ? 4 : 3);
      else if (named) strength = Math.max(strength, 2);
      else if (proposed && shared) strength = Math.max(strength, 1);
    }
  return {
    weak,
    possible: possible || strength > 0,
    value: strength ? strength * 2 + Number(proposed) : 0,
  };
}

function uniqueBest(scores: number[]) {
  const best = Math.max(0, ...scores);
  return best && scores.indexOf(best) === scores.lastIndexOf(best) ? scores.indexOf(best) : -1;
}

function coverage(
  { issue, notes }: Finding,
  pages: Map<number, Set<string>>,
): Coverage | undefined {
  const seats = new Set(notes.map((s) => s.seat));
  if (!seats.size || seats.size !== issue.visitors || notes.length !== issue.evidence.length)
    return;
  const missed = new Set(notes.filter((s) => !pages.get(s.seat)?.has(s.page)).map((s) => s.seat));
  return { returned: seats.size - missed.size, affected: seats.size };
}

export function compareIssues(before: Issue[], after: Issue[], earlier: Note[], later: Note[]) {
  before = before.filter(activeIssue).sort(byReview);
  after = after.filter(activeIssue).sort(byReview);
  const old = findings(before, earlier),
    current = findings(after, later);
  const scores = old.map((a) => current.map((b) => score(a, b)));
  const pages = new Map<number, Set<string>>();
  for (const { seat, page } of later) {
    if (!pages.has(seat)) pages.set(seat, new Set());
    pages.get(seat)!.add(page);
  }
  const matches = scores.map((row) => uniqueBest(row.map((s) => s.value)));
  const confirmed = matches.map((j, i) =>
    j >= 0 && uniqueBest(scores.map((row) => row[j].value)) === i ? j : -1,
  );
  const claimed = new Set(confirmed);
  scores.forEach((row, i) => {
    if (confirmed[i] >= 0) return;
    row.forEach((item, k) => {
      item.possible ||= item.weak;
      if (item.possible) claimed.add(k);
    });
  });
  const groups: Record<"gone" | "still" | "new" | "unreached" | "uncertain", Change[]> = {
    gone: [],
    still: [],
    new: [],
    unreached: [],
    uncertain: [],
  };
  old.forEach((finding, i) => {
    const j = confirmed[i];
    const change: Change = { before: finding.issue };
    const candidates = after.filter((_, k) => scores[i][k].possible && (j < 0 || !claimed.has(k)));
    if (candidates.length) change.candidates = candidates;
    if (j >= 0) {
      groups.still.push({ ...change, after: after[j] });
      return;
    }
    const seen = coverage(finding, pages);
    if (seen) change.coverage = seen;
    if (candidates.length || !seen) groups.uncertain.push(change);
    else if (seen.returned < seen.affected) groups.unreached.push(change);
    else groups.gone.push(change);
  });
  after.forEach((issue, j) => {
    if (!scores.some((row) => row[j].possible)) groups.new.push({ after: issue });
  });
  return groups;
}

export function pairSeats(before: Snapshot, after: Snapshot) {
  if (before.seats.length !== before.run.crowd || after.seats.length !== before.seats.length)
    return;
  const bySeat = new Map(after.seats.map((s) => [s.seat, s]));
  const pairs = [];
  for (const a of before.seats) {
    const b = bySeat.get(a.seat);
    if (!b || !isDeepStrictEqual(a.persona, b.persona)) return;
    pairs.push({ before: a, after: b });
    bySeat.delete(a.seat);
  }
  return pairs;
}

const notesFor = (owner: string, id: string) =>
  rows<Note>(
    `
  select v.seat, s.visit_id, s.n, s.page, s.target, s.snag, s.snag_kind from steps s
  join visits v on v.id = s.visit_id join runs r on r.id=v.run_id where v.run_id = $1 and r.owner_id=$2`,
    [id, owner],
  );

export async function comparison(owner: string, id: string) {
  if (!isId(id)) return;
  const after = await snapshot(owner, id);
  if (after?.run.status !== "done" || !after.run.previous_id) return;
  const before = await snapshot(owner, after.run.previous_id);
  if (before?.run.status !== "done") return;
  const a = before.run,
    b = after.run;
  if (a.url !== b.url || a.goal !== b.goal || a.may_submit !== b.may_submit || a.crowd !== b.crowd)
    return;
  const pairs = pairSeats(before, after);
  if (!pairs) return;
  const [earlier, later] = await Promise.all([notesFor(owner, a.id), notesFor(owner, b.id)]);
  const groups = compareIssues(before.issues, after.issues, earlier, later);
  return {
    before,
    after,
    groups,
    changed: pairs.filter((p) => outcome(p.before) !== outcome(p.after)),
  };
}
