import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { OnTheWay } from "@/components/OnTheWay";
import { plainProblem } from "@/components/words";

const show = (at: "opening" | "reading", away: boolean) =>
  renderToStaticMarkup(
    <OnTheWay at={at} host="shop.example" since={new Date().toISOString()} away={away} />,
  );

test("the wait says what is happening now and roughly how long it takes", () => {
  const html = show("opening", false);
  expect(html.match(/aria-current="step"/g)).toHaveLength(1);
  expect(html).toContain("shop.example");
  expect(html).toContain("about a minute");
});

test("the wait promises no time while visitors are offline", () => {
  for (const at of ["opening", "reading"] as const) {
    const html = show(at, true);
    expect(html).toContain("Visitors are offline right now");
    expect(html).not.toContain("minute");
    expect(html).not.toContain('aria-current="step"');
  }
});

test("a website that did not open is explained in plain words", () => {
  for (const code of ["ERR_SSL_PROTOCOL_ERROR", "ERR_NAME_NOT_RESOLVED", "ERR_FAILED"]) {
    const text = plainProblem(`page.goto: net::${code} at https://shop.example/`);
    expect(text).not.toMatch(/net::|page\.goto|ERR_/);
  }
  expect(plainProblem("Your key was removed.")).toBe("Your key was removed.");
});
