import { isDeepStrictEqual } from "node:util";
import { rows } from "./db";
import { isId } from "./http";
import type { Issue, Step } from "./types";
import { snapshot, type Snapshot } from "./views";

type Note = Pick<Step, "visit_id" | "n" | "page" | "target" | "snag" | "snag_kind">;
type Finding = { issue: Issue; notes: Note[] };
export type Change = { before?: Issue; after?: Issue };

function findings(issues: Issue[], steps: Note[]): Finding[] {
  const notes = new Map(steps.filter(s => s.snag).map(s => [`${s.visit_id}:${s.n}`, s]));
  return issues.map(issue => ({
    issue,
    notes: issue.evidence.flatMap(e => notes.get(`${e.visit}:${e.n}`) ?? []),
  }));
}

const clean = (text: string | null) => text?.trim().toLowerCase().replace(/\s+/g, " ") ?? "";
const common = new Set("this that with from have there button cannot could would when does nothing click page then they after before still find want need text label link screen here know what where which".split(" "));
const terms = (text: string | null) => new Set(clean(text).match(/[\p{L}\p{N}]{4,}/gu)?.filter(t => !common.has(t)));

function score(old: Finding, current: Finding) {
  if (old.issue.page !== current.issue.page) return 0;
  const proposed = current.issue.suggested_rank === old.issue.rank;
  let best = 0;
  for (const a of old.notes) for (const b of current.notes) {
    if (a.page !== old.issue.page || b.page !== a.page || !a.snag_kind || a.snag_kind !== b.snag_kind) continue;
    const left = clean(a.target), right = clean(b.target);
    if (left && right && left !== right) continue;
    const words = terms(a.snag), other = terms(b.snag);
    const shared = [...words].filter(t => other.has(t)).length;
    const same = clean(a.snag) && clean(a.snag) === clean(b.snag);
    const similar = shared >= 2 && shared * 2 >= Math.min(words.size, other.size);
    let strength = 0;
    if (same) strength = 4;
    else if (left && left === right) strength = 3;
    else if (similar) strength = 2;
    else if (proposed && shared) strength = 1;
    if (strength) best = Math.max(best, strength * 2 + Number(proposed));
  }
  return best;
}

function uniqueBest(scores: number[]) {
  const best = Math.max(0, ...scores);
  return best && scores.indexOf(best) === scores.lastIndexOf(best) ? scores.indexOf(best) : -1;
}

export function compareIssues(before: Issue[], after: Issue[], earlier: Note[], later: Note[], pages: string[]) {
  const old = findings(before, earlier), current = findings(after, later);
  const scores = old.map(a => current.map(b => score(a, b)));
  const reached = new Set(pages);
  const matched = new Set<number>();
  const groups: Record<"gone" | "still" | "new" | "unreached", Change[]> = { gone: [], still: [], new: [], unreached: [] };
  old.forEach(({ issue, notes }, i) => {
    const j = uniqueBest(scores[i]);
    if (j >= 0 && uniqueBest(scores.map(row => row[j])) === i) {
      matched.add(j);
      groups.still.push({ before: issue, after: after[j] });
    } else if (!reached.has(issue.page) || notes.some(s => !reached.has(s.page))) {
      groups.unreached.push({ before: issue });
    } else {
      groups.gone.push({ before: issue });
    }
  });
  after.forEach((issue, j) => {
    if (!matched.has(j)) groups.new.push({ after: issue });
  });
  return groups;
}

export function pairSeats(before: Snapshot, after: Snapshot) {
  if (before.seats.length !== before.run.crowd || after.seats.length !== before.seats.length) return;
  const bySeat = new Map(after.seats.map(s => [s.seat, s]));
  const pairs = [];
  for (const a of before.seats) {
    const b = bySeat.get(a.seat);
    if (!b || !isDeepStrictEqual(a.persona, b.persona)) return;
    pairs.push({ before: a, after: b });
    bySeat.delete(a.seat);
  }
  return pairs;
}

const notesFor = (id: string) => rows<Note>(`
  select s.visit_id, s.n, s.page, s.target, s.snag, s.snag_kind from steps s
  join visits v on v.id = s.visit_id where v.run_id = $1 and s.snag is not null`, [id]);

export async function comparison(id: string) {
  if (!isId(id)) return;
  const after = await snapshot(id);
  if (after?.run.status !== "done" || !after.run.previous_id) return;
  const before = await snapshot(after.run.previous_id);
  if (before?.run.status !== "done") return;
  const a = before.run, b = after.run;
  if (a.url !== b.url || a.goal !== b.goal || a.may_submit !== b.may_submit || a.crowd !== b.crowd) return;
  const pairs = pairSeats(before, after);
  if (!pairs) return;
  const [earlier, later] = await Promise.all([notesFor(a.id), notesFor(b.id)]);
  const groups = compareIssues(before.issues, after.issues, earlier, later, after.pages);
  return { before, after, groups, changed: pairs.filter(p => p.before.status !== p.after.status) };
}
