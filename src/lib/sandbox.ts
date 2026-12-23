import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import type { Browser } from "playwright";

const needed = ["PATH", "HOME", "TMPDIR", "LANG", "LC_ALL", "TZ"];

const pick = (names: string[]) =>
  Object.fromEntries(
    names.flatMap((name) => (process.env[name] ? [[name, process.env[name]]] : [])),
  );

export const browserEnv = () => pick(needed);
export const visitorEnv = () => pick([...needed, "PLAYWRIGHT_BROWSERS_PATH", "PRACTICE_HOSTS"]);

export async function processes(browser: Browser) {
  const wire = await browser.newBrowserCDPSession();
  const { processInfo } = await wire.send("SystemInfo.getProcessInfo");
  await wire.detach();
  return processInfo;
}

async function walls(pid: number) {
  const status = await readFile(`/proc/${pid}/status`, "utf8");
  const read = (name: string) => status.match(new RegExp(`^${name}:\\s*(.+)$`, "m"))?.[1] ?? "";
  return { filters: Number(read("Seccomp_filters")), depth: read("NSpid").split(/\s+/).length };
}

async function enclosed(pid: number, browserPid: number) {
  if (process.platform === "linux") {
    const [page, main] = await Promise.all([walls(pid), walls(browserPid)]);
    return page.filters > main.filters && page.depth > main.depth;
  }
  if (process.platform === "darwin") {
    const { stdout } = await promisify(execFile)("/bin/ps", [
      "-ww",
      "-o",
      "command=",
      "-p",
      `${pid}`,
    ]);
    return / --seatbelt-client=\d+/.test(stdout) && !stdout.includes(" --no-sandbox");
  }
  return false;
}

export async function sandboxed(browser: Browser) {
  const page = await browser.newPage();
  try {
    const all = await processes(browser);
    const main = all.find((one) => one.type === "browser");
    const pages = all.filter((one) => one.type === "renderer");
    if (!main || !pages.length) return false;
    return (await Promise.all(pages.map((one) => enclosed(one.id, main.id)))).every(Boolean);
  } finally {
    await page.close();
  }
}
