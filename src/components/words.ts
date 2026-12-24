import { outcome, outcomes } from "@/lib/outcomes";
import {
  Eye,
  Hourglass,
  Keyboard,
  Languages,
  Laptop,
  ShieldQuestion,
  Smartphone,
  Wifi,
  type LucideIcon,
} from "lucide-react";
import type { Persona, Visit, VisitStatus } from "@/lib/types";

export const pageName = (path: string) => (path === "/" ? "Front page" : path);
export const people = (n: number) => `${n} ${n === 1 ? "visitor" : "visitors"}`;
export function doing(visit: Pick<Visit, "status" | "goal_outcome">) {
  return visit.goal_outcome ? outcomes[outcome(visit)] : actions[visit.status];
}

const actions: Record<VisitStatus, string> = {
  waiting: "waiting outside",
  visiting: "looking around",
  reached: "got there",
  left: "gave up",
  failed: "could not finish",
  stopped: "sent home early",
};

export type Limit = {
  id: string;
  label: string;
  who: string;
  icon: LucideIcon;
  has: (p: Persona) => boolean;
};

export const limits: Limit[] = [
  {
    id: "keyboard",
    label: "Keyboard only",
    who: "using a keyboard",
    icon: Keyboard,
    has: (p) => p.hands === "keyboard",
  },
  {
    id: "sight",
    label: "Weak eyesight",
    who: "with weak eyesight",
    icon: Eye,
    has: (p) => p.sight === "weak",
  },
  {
    id: "slow",
    label: "Slow connection",
    who: "on a slow connection",
    icon: Wifi,
    has: (p) => p.line === "slow",
  },
  {
    id: "english",
    label: "Basic English",
    who: "with basic English",
    icon: Languages,
    has: (p) => p.english === "basic",
  },
  {
    id: "phone",
    label: "On a phone",
    who: "on a phone",
    icon: Smartphone,
    has: (p) => p.device !== "laptop",
  },
  {
    id: "hurried",
    label: "In a hurry",
    who: "in a hurry",
    icon: Hourglass,
    has: (p) => p.temper === "hurried",
  },
  {
    id: "careful",
    label: "Careful with details",
    who: "careful with details",
    icon: ShieldQuestion,
    has: (p) => p.temper === "careful",
  },
  {
    id: "laptop",
    label: "On a laptop",
    who: "on a laptop",
    icon: Laptop,
    has: (p) => p.device === "laptop",
  },
];

export const limitsOf = (p: Persona) => limits.filter((l) => l.has(p));
