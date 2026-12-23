import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import Loading from "@/app/run/[id]/compare/loading";
import { Comparison } from "@/components/Comparison";
import { makeCrowd } from "@/lib/personas";
import type { Snapshot } from "@/lib/views";

const data: Snapshot = {
  run: { id: "run", previous_id: null, url: "https://example.com/", goal: "Find delivery", crowd: 2, may_submit: false, status: "done", budget: 1, cost: 0, title: null, problem: null, created_at: "", finished_at: null },
  seats: makeCrowd(2).map((persona, i) => ({ id: String(i), seat: i + 1, persona, status: i ? "failed" : "reached", ending: null, last_page: null, steps: 0, thought: null })),
  pages: [], issues: [],
};

test("empty comparisons distinguish unfinished visitors and give a way back", () => {
  const html = renderToStaticMarkup(<Comparison before={data} after={data} groups={{ gone: [], new: [], still: [], unreached: [], uncertain: [] }} changed={[]} />);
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
  const before = { id: "a", title: "Missing delivery", page: "/cart", evidence, visitors: 20, rank: 1, why: "", fix: "", stopped: 0 };
  const candidate = { ...before, id: "b", title: "Costs unclear", evidence: evidence.slice(0, 1), visitors: 1 };
  const uncertain = [{ before, candidates: [candidate], coverage: { returned: 12, affected: 20 } }];
  const html = renderToStaticMarkup(<Comparison before={{ ...data, issues: [before] }} after={{ ...data, run: { ...data.run, id: "new" } }} groups={{ gone: [], new: [], still: [], unreached: [], uncertain }} changed={[]} />);
  expect(html).toContain("12 of 20 affected visitors");
  expect(html).toContain("Costs unclear");
  expect(html).toContain("+17 more");
  expect(html.split("<details")[0].match(/step=2/g)).toHaveLength(3);
  expect(html).toContain("/run/run/visitor/19?step=2");
  expect(html).toContain("/run/new/visitor/0?step=2");
});
