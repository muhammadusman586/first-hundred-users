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
  const html = renderToStaticMarkup(<Comparison before={data} after={data} groups={{ gone: [], new: [], still: [], unreached: [] }} changed={[]} />);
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
