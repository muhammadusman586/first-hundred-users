import type { Visit } from "./types";

type Result = Pick<Visit, "status" | "goal_outcome">;

export const outcomes = {
  completed: "Completed",
  ready: "Ready to send",
  reached: "Got there",
  left: "Gave up",
  failed: "Failed",
  stopped: "Stopped",
  visiting: "Visiting",
  waiting: "Waiting",
};

export function outcome(visit: Result) {
  return visit.status === "reached" ? (visit.goal_outcome ?? "reached") : visit.status;
}

export function breakdown(seats: Result[], separator = " · ") {
  const completed = seats.filter((s) => outcome(s) === "completed").length;
  const ready = seats.filter((s) => outcome(s) === "ready").length;
  return [completed && `Completed: ${completed}`, ready && `Ready to send: ${ready}`]
    .filter(Boolean)
    .join(separator);
}
