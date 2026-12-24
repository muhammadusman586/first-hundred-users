"use client";
import { useEffect, useState } from "react";
import { noticeState, notify, switchNotices, type NoticeState } from "../notices";
import { button, Setting } from "../ui";

type State = "loading" | NoticeState;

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
    const read = () => setState(noticeState());
    read();
    addEventListener("focus", read);
    addEventListener("storage", read);
    return () => {
      removeEventListener("focus", read);
      removeEventListener("storage", read);
    };
  }, []);

  function keep(on: boolean) {
    switchNotices(on);
    setState(noticeState());
  }

  async function flip() {
    if (state === "on") return keep(false);
    setAsking(true);
    const answer = await Notification.requestPermission();
    setAsking(false);
    if (answer !== "granted") return setState(noticeState());
    if (!notify("Notifications are on", "We’ll tell you here when a visit finishes."))
      return setState("unsupported");
    keep(true);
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
          onClick={() =>
            notify("Test notification", "This is how a finished visit will look.") ||
            setState("unsupported")
          }
        >
          Send a test
        </button>
      )}
    </Setting>
  );
}
