import type { Persona, Step } from "./types";

export const changes = {
  hands: ["Keyboard only", "Mouse"],
  sight: ["Weak eyesight", "Sharp eyesight"],
  line: ["Slow connection", "Fast connection"],
} as const;

export type Change = keyof typeof changes;

export function options(p: Persona): Change[] {
  const available: Change[] = [];
  if (p.hands === "keyboard" && p.device === "laptop") available.push("hands");
  if (p.sight === "weak") available.push("sight");
  if (p.line === "slow") available.push("line");
  return available;
}

export function without(p: Persona, change: Change): Persona {
  switch (change) {
    case "hands":
      return { ...p, hands: "mouse" };
    case "sight":
      return { ...p, sight: "sharp" };
    case "line":
      return { ...p, line: "fast" };
  }
}

export function firstDifference(before: Step[], after: Step[]) {
  for (let i = 0; i < Math.max(before.length, after.length); i++) {
    const a = before[i],
      b = after[i];
    if (
      !a ||
      !b ||
      a.page !== b.page ||
      a.action !== b.action ||
      a.target !== b.target ||
      a.result !== b.result
    )
      return i + 1;
  }
  return null;
}
