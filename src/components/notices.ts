import type { Snapshot } from "@/lib/views";
import { watchRun } from "./watchRun";

const setting = "visit-notifications";
const activeKey = "visit-active";
const toldKey = "visit-told";
const pause = 10_000;
const handover = 1000;

type Visit = Pick<Snapshot, "run" | "seats">;
type Watch = {
  id: string;
  live: boolean;
  request: AbortController;
  stop?: () => void;
  release?: () => void;
};

let watch: Watch | undefined;
let onPage: string | undefined;

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export type NoticeState = "unsupported" | "blocked" | "off" | "on";

export function noticeState(): NoticeState {
  if (!("Notification" in window) || !isSecureContext || !navigator.locks) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && read(setting) === "on" ? "on" : "off";
}

export function switchNotices(on: boolean) {
  write(setting, on ? "on" : "off");
  sync();
}

export function notify(title: string, body: string, visit?: string) {
  try {
    const note = new Notification(title, { body, tag: visit ? `visit-${visit}` : "visit" });
    note.onclick = () => {
      window.focus();
      note.close();
      if (visit && location.pathname !== `/run/${visit}`) location.assign(`/run/${visit}`);
    };
    return true;
  } catch {
    return false;
  }
}

function announce({ run, seats }: Visit) {
  const site = new URL(run.url).host;
  const there = seats.filter((seat) => seat.status === "reached").length;
  if (run.status === "done")
    notify(`Visit to ${site} finished`, `${there} of ${run.crowd} visitors got there.`, run.id);
  else
    notify(
      `Visit to ${site} ${run.status === "failed" ? "failed" : "stopped"}`,
      "Open it to see what happened.",
      run.id,
    );
}

const running = (visit: Visit) => ["visiting", "reading"].includes(visit.run.status);

function drop() {
  const old = watch;
  watch = undefined;
  old?.stop?.();
  old?.release?.();
  old?.request.abort();
}

function settle(own: Watch, visit: Visit) {
  if (watch !== own) return;
  if (running(visit)) {
    own.live = true;
    return;
  }
  watch = undefined;
  own.stop?.();
  write(toldKey, own.id);
  write(activeKey, null);
  if (own.live) announce(visit);
  setTimeout(() => own.release?.(), handover);
}

async function check(own: Watch) {
  const response = await fetch(`/api/runs/${own.id}`, { cache: "no-store" }).catch(() => null);
  if (watch !== own || !response) return;
  if ([401, 403, 404].includes(response.status)) {
    write(activeKey, null);
    drop();
  } else if (response.ok) settle(own, await response.json());
}

function listen(own: Watch) {
  own.stop?.();
  own.stop = undefined;
  if (onPage === own.id) return;
  let last = Date.now();
  let later: ReturnType<typeof setTimeout> | undefined;
  const look = () => {
    later = undefined;
    last = Date.now();
    check(own);
  };
  const close = watchRun(own.id, () => {
    later ??= setTimeout(look, Math.max(0, last + pause - Date.now()));
  });
  own.stop = () => {
    close();
    clearTimeout(later);
  };
  check(own);
}

function begin(id: string, live: boolean) {
  if (noticeState() !== "on" || read(toldKey) === id) return drop();
  if (watch?.id === id) {
    watch.live ||= live;
    return;
  }
  drop();
  const own: Watch = { id, live, request: new AbortController() };
  watch = own;
  navigator.locks
    .request(`visit-notice-${id}`, { signal: own.request.signal }, () => {
      if (watch !== own) return;
      if (read(toldKey) === id) return drop();
      return new Promise<void>((release) => {
        own.release = release;
        listen(own);
      });
    })
    .catch(() => {});
}

function sync() {
  const id = read(activeKey);
  if (id) begin(id, false);
  else drop();
}

export function followVisit(id: string) {
  if (read(toldKey) === id) return;
  write(activeKey, id);
  begin(id, true);
}

export function openVisit(id: string) {
  onPage = id;
  const held = () => watch?.id === id && watch.release && listen(watch);
  held();
  return () => {
    onPage = undefined;
    held();
  };
}

export function reportVisit(visit: Visit) {
  const { id } = visit.run;
  if (running(visit)) return followVisit(id);
  if (watch?.id === id) {
    if (watch.release) settle(watch, visit);
  } else if (read(activeKey) === id) {
    write(toldKey, id);
    write(activeKey, null);
  }
}

export function startNotices() {
  const stored = (event: StorageEvent) => {
    if (event.key === activeKey && event.newValue) begin(event.newValue, true);
    else if (event.key === null || [setting, activeKey, toldKey].includes(event.key)) sync();
  };
  sync();
  addEventListener("storage", stored);
  addEventListener("focus", sync);
  return () => {
    removeEventListener("storage", stored);
    removeEventListener("focus", sync);
  };
}
