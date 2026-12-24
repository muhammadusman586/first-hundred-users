"use client";
import { useEffect, useState } from "react";
import { button, Setting } from "../ui";

type State = "loading" | "unsupported" | "blocked" | "off" | "on";
const saved = "visit-notifications";

function current(): State {
  if (!("Notification" in window) || !isSecureContext) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  try {
    return Notification.permission === "granted" && localStorage.getItem(saved) === "on"
      ? "on"
      : "off";
  } catch {
    return "off";
  }
}

function notify(title: string, body: string) {
  try {
    new Notification(title, { body, tag: "visit" });
    return true;
  } catch {
    return false;
  }
}

const words: Record<State, string> = {
  loading: "Checking this browser…",
  unsupported: "This browser can’t show notifications from a tab.",
  blocked:
    "Your browser is blocking notifications. Allow them for this site in the browser’s settings.",
  off: "Off in this browser.",
  on: "On in this browser.",
};

export function Notifications() {
  const [state, setState] = useState<State>("loading");
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    const read = () => setState(current());
    read();
    addEventListener("focus", read);
    addEventListener("storage", read);
    return () => {
      removeEventListener("focus", read);
      removeEventListener("storage", read);
    };
  }, []);

  function keep(value: "on" | "off") {
    try {
      localStorage.setItem(saved, value);
    } catch {}
    setState(current());
  }

  async function flip() {
    if (state === "on") return keep("off");
    setAsking(true);
    const answer = await Notification.requestPermission();
    setAsking(false);
    if (answer !== "granted") return setState(current());
    if (!notify("Notifications are on", "We’ll tell you here when a visit finishes."))
      return setState("unsupported");
    keep("on");
  }

  const usable = state === "on" || state === "off";
  return (
    <Setting
      title="Notifications"
      note="Works only while First Hundred Users is open in a browser tab."
    >
      <div className="flex min-h-11 items-center justify-between gap-6">
        <div className="min-w-0">
          <p id="notify" className="text-sm font-medium">
            Tell me when a visit finishes
          </p>
          <p id="notify-state" role="status" className="mt-0.5 text-sm text-muted">
            {asking ? "Answer your browser’s question to continue." : words[state]}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={state === "on"}
          aria-labelledby="notify"
          aria-describedby="notify-state"
          disabled={!usable || asking}
          onClick={flip}
          className="group -mr-1 grid size-11 w-13 shrink-0 place-items-center rounded-lg disabled:opacity-40"
        >
          <span className="flex h-6 w-11 items-center rounded-full bg-field p-0.5 transition-colors duration-150 group-aria-checked:bg-brand">
            <span className="size-5 rounded-full bg-white shadow-sm transition-[translate] duration-150 ease-out group-aria-checked:translate-x-5" />
          </span>
        </button>
      </div>
      {state === "on" && (
        <button
          type="button"
          className={button.quiet + " mt-3 min-h-11"}
          onClick={() => notify("Test notification", "This is how a finished visit will look.")}
        >
          Send a test
        </button>
      )}
    </Setting>
  );
}
