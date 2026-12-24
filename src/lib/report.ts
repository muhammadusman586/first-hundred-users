import { outcome, outcomes } from "./outcomes";
import type { Issue, Persona, Run, Step, Visit } from "./types";

function literal(value: string) {
  const text = value.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, " ").trim();
  return "`" + (text.replaceAll("`", "ˋ") || "Unknown") + "`";
}

function describe(p: Persona) {
  return literal(
    [
      p.name,
      p.device,
      p.hands === "keyboard" ? "keyboard only" : p.hands,
      p.sight + " eyesight",
      p.line + " connection",
      p.english + " English",
      p.temper,
    ].join(", "),
  );
}

export function bugReport(
  run: Run,
  issue: Issue,
  affected: Pick<Visit, "persona" | "status" | "goal_outcome">[],
  name: string,
  steps: Step[],
  address: string,
) {
  const last = steps.at(-1)!;
  return [
    "# " + literal(issue.title),
    "",
    issue.review === "confirmed"
      ? "Confirmed by a person"
      : issue.review === "unreproduced"
        ? "A person couldn't reproduce this"
        : "Not reviewed by a person yet",
    "",
    "**Page** " + literal(new URL(run.url).origin + last.page),
    "",
    "**Goal** " + literal(run.goal),
    "",
    "## Affected visitors",
    ...affected.map((v) => "- " + describe(v.persona) + " — " + outcomes[outcome(v)]),
    "",
    "## Steps for " + literal(name),
    "1. Open " + literal(run.url),
    ...steps.map(
      (s, i) =>
        i +
        2 +
        ". " +
        literal(s.action.replaceAll("_", " ") + (s.target ? " " + s.target : "")) +
        " on " +
        literal(s.page),
    ),
    "",
    "## What happened",
    literal(issue.why),
    ...(last.snag ? ["", literal(last.snag)] : []),
    "",
    "## Suggested fix",
    literal(issue.fix),
    "",
    "[Watch the replay](" + address + ")",
  ].join("\n");
}
