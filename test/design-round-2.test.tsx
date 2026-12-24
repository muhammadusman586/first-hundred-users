import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { VisitChart } from "@/components/dash/Results";
import { Fold } from "@/components/Fold";
import { ReleaseChecks, verdict } from "@/components/ReleaseChecks";
import type { Trip } from "@/lib/overview";
import type { ReleaseCheck } from "@/lib/releaseChecks";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

const trip = (id: string, site: string, at: string, single = false): Trip => ({
  id,
  site,
  single,
  url: `https://${site}/`,
  goal: "Buy tea",
  crowd: 10,
  status: "done",
  created_at: at,
  cost: 0,
  guests: [],
  reached: 4,
  gaveUp: 6,
  issues: 0,
  dismissed: 0,
  top: null,
});

test("a release verdict stays neutral until at least three visitors differ", () => {
  expect(verdict(5, 5, 10)).toBe("About as many got there as last time");
  expect(verdict(7, 5, 10)).toBe("About as many got there as last time");
  expect(verdict(3, 5, 10)).toBe("About as many got there as last time");
  expect(verdict(8, 5, 10)).toBe("More visitors got there than last time");
  expect(verdict(2, 5, 10)).toBe("Fewer visitors got there than last time");
  expect(verdict(59, 50, 100)).toBe("About as many got there as last time");
  expect(verdict(60, 50, 100)).toBe("More visitors got there than last time");
  expect(verdict(0, 0, 10)).toBe("Nobody got there either time");
  expect(verdict(10, 10, 10)).toBe("Everyone got there both times");
});

test("a release check gives its verdict before the counts and never judges in colour", () => {
  const check: ReleaseCheck = {
    id: "check",
    url: "https://tea.example/",
    goal: "Buy tea",
    crowd: 10,
    budget: 1,
    may_submit: false,
    last: { id: "run", at: "2026-12-20T10:00:00Z", reached: 2 },
    previous: 8,
    changes: { new: 1, still: 2, gone: 3, uncertain: 0 },
  };
  const html = renderToStaticMarkup(<ReleaseChecks checks={[check]} />);
  const says = html.indexOf("Fewer visitors got there than last time");
  expect(says).toBeGreaterThan(-1);
  expect(html.indexOf("2 of 10 got there · 8 of 10 before")).toBeGreaterThan(says);
  expect(html.indexOf("1 new · 2 still there · 3 not seen again")).toBeGreaterThan(says);
  expect(html).not.toMatch(/fixed|broken|text-bad|text-good/i);
  const first = { ...check, previous: null, changes: null };
  expect(renderToStaticMarkup(<ReleaseChecks checks={[first]} />)).toContain(
    "Nothing to compare yet",
  );
});

test("the overview chart shows one website at a time with a date under every bar", () => {
  const html = renderToStaticMarkup(
    <VisitChart
      trips={[
        trip("a", "tea.example", "2026-12-21T10:00:00Z"),
        trip("b", "shoes.example", "2026-12-20T10:00:00Z"),
        trip("c", "tea.example", "2026-12-19T10:00:00Z"),
        trip("d", "books.example", "2026-12-18T10:00:00Z", true),
      ]}
    />,
  );
  expect(html.indexOf('href="/run/c"')).toBeGreaterThan(-1);
  expect(html.indexOf('href="/run/a"')).toBeGreaterThan(html.indexOf('href="/run/c"'));
  expect(html).not.toContain('href="/run/b"');
  expect(html).toContain("shoes.example</option>");
  expect(html).not.toContain("books.example");
  expect(html).toContain(">19 Dec</span>");
  expect(html).toContain(">21 Dec</span>");
});

test("one website needs no picker", () => {
  const html = renderToStaticMarkup(
    <VisitChart trips={[trip("a", "tea.example", "2026-12-21T10:00:00Z")]} />,
  );
  expect(html).not.toContain("<select");
});

test("unchanged problems fold on phones only when something else changed", () => {
  const folded = renderToStaticMarkup(
    <Fold section="still" folded>
      <p>Hidden price</p>
    </Fold>,
  );
  expect(folded).toContain('aria-expanded="false"');
  expect(folded).toContain("Show 1 problem");
  expect(folded).toContain("max-sm:hidden");
  const open = renderToStaticMarkup(
    <Fold section="new" folded={false}>
      <p>Hidden price</p>
    </Fold>,
  );
  expect(open).not.toContain("<button");
  expect(open).not.toContain("max-sm:hidden");
});
