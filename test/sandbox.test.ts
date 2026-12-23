import { execFileSync, spawn } from "node:child_process";
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { launch } from "@/lib/browser";
import { db, rows } from "@/lib/db";
import { makeCrowd } from "@/lib/personas";
import { processes, sandboxed } from "@/lib/sandbox";

const secrets = ["OPENAI_API_KEY", "DATABASE_URL", "KEY_SECRET", "CLERK_SECRET_KEY"];
const marked = (name: string) => `${name}=made-up-${name}`;
let safe: Browser, unsafe: Browser;

beforeAll(async () => {
  for (const name of secrets) vi.stubEnv(name, `made-up-${name}`);
  safe = await launch();
  unsafe = await chromium.launch({ chromiumSandbox: false });
  vi.unstubAllEnvs();
  await safe.newPage();
  await unsafe.newPage();
});
afterAll(async () => {
  await Promise.all([safe?.close(), unsafe?.close()]);
  await db().end();
});

const pid = async (browser: Browser, type: string) =>
  (await processes(browser)).find((one) => one.type === type)!.id;

async function heldBySystem(browser: Browser) {
  const page = await pid(browser, "renderer");
  if (process.platform === "linux") {
    const status = await readFile(`/proc/${page}/status`, "utf8");
    return /^Seccomp:\s*2$/m.test(status) && /^NSpid:(\s+\d+){2,}$/m.test(status);
  }
  const answer = execFileSync("/usr/bin/python3", [
    "-I",
    "-c",
    "import ctypes, sys; print(ctypes.CDLL('/usr/lib/libSystem.dylib').sandbox_check(int(sys.argv[1]), None, 0))",
    `${page}`,
  ]);
  return answer.toString().trim() === "1";
}

const environment = (id: number) =>
  process.platform === "linux"
    ? readFile(`/proc/${id}/environ`, "utf8").catch(() => "")
    : Promise.resolve(execFileSync("/bin/ps", ["eww", "-o", "command=", "-p", `${id}`]).toString());

test("the operating system holds a visitor's page inside a sandbox", async () => {
  expect(await heldBySystem(safe)).toBe(true);
  expect(await heldBySystem(unsafe)).toBe(false);
});

test("our own check tells a sandboxed browser from an open one", async () => {
  expect(await sandboxed(safe)).toBe(true);
  expect(await sandboxed(unsafe)).toBe(false);
});

test("Chromium never receives our secrets", async () => {
  const open = await environment(await pid(unsafe, "browser"));
  for (const name of secrets) expect(open).toContain(marked(name));
  const main = await environment(await pid(safe, "browser"));
  expect(main).toContain("PATH=");
  for (const { id } of await processes(safe)) {
    const seen = await environment(id);
    for (const name of secrets) expect(seen.includes(`${name}=`)).toBe(false);
  }
});

test("the worker refuses to start visitors when the sandbox is off", async () => {
  const command = execFileSync("ps", [
    "-ww",
    "-o",
    "command=",
    "-p",
    `${await pid(safe, "browser")}`,
  ]).toString();
  const real = command.slice(0, command.indexOf(" --"));
  const parts = real.split(path.sep);
  const start = parts.findIndex((part) => /^chromium.*-\d+$/.test(part));
  expect(start).toBeGreaterThan(0);
  const folder = await mkdtemp(path.join(tmpdir(), "fhu-open-"));
  const fake = path.join(folder, ...parts.slice(start));
  await mkdir(path.dirname(fake), { recursive: true });
  await writeFile(fake, `#!/bin/sh\nexec "${real}" "$@" --no-sandbox\n`);
  await chmod(fake, 0o755);
  const [run] = await rows<{ id: string }>(
    "insert into runs (url, goal, crowd, owner_id) values ('http://127.0.0.1:1/', 'Look around.', 1, 'user_test') returning id",
  );
  try {
    await db().query("insert into visits (run_id, seat, persona) values ($1, 1, $2)", [
      run.id,
      makeCrowd(1)[0],
    ]);
    const worker = spawn(process.execPath, ["--import", "tsx", "src/worker/main.ts"], {
      env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: folder },
    });
    let said = "";
    worker.stdout.on("data", (text) => (said += text));
    worker.stderr.on("data", (text) => (said += text));
    const stop = setTimeout(() => worker.kill("SIGKILL"), 30000);
    const code = await new Promise((done) => worker.once("close", done));
    clearTimeout(stop);
    expect(code).toBe(1);
    expect(said).toContain("No visitors were started");
    expect(said).toContain("its sandbox is not on");
    expect(said).not.toContain("The crowd is ready");
    const [visit] = await rows<{ status: string; attempts: number }>(
      "select status, attempts from visits where run_id = $1",
      [run.id],
    );
    expect(visit).toEqual({ status: "waiting", attempts: 0 });
  } finally {
    await db().query("delete from runs where id = $1", [run.id]);
    await rm(folder, { recursive: true, force: true });
  }
});
