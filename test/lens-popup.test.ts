import { execFile } from "node:child_process";
import { expect, test } from "vitest";

const port = Number(process.env.TEST_PORT ?? 3091) + 40;
const run = (mode: string, offset: number) =>
  new Promise<{ code: number | null; out: string }>((done) => {
    execFile(
      "node",
      ["--import", "tsx", "test/lens-popup-child.mts", mode, String(port + offset)],
      { cwd: process.cwd(), timeout: 60_000 },
      (error, stdout, stderr) => {
        done({
          code: error ? (typeof error.code === "number" ? error.code : 1) : 0,
          out: `${stdout}${stderr}`,
        });
      },
    );
  });

test("a page that opens a window does not crash the worker", async () => {
  const { code, out } = await run("script", 0);
  expect(out).toContain("survived");
  expect(code).toBe(0);
});

test("a link that opens in a new tab does not crash the worker", async () => {
  const { code, out } = await run("link", 1);
  expect(out).toContain("survived");
  expect(code).toBe(0);
});
