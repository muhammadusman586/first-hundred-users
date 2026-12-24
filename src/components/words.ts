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
export const daysLong = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
export const people = (n: number) => `${n} ${n === 1 ? "visitor" : "visitors"}`;
export function doing(visit: Pick<Visit, "status" | "goal_outcome">) {
  return visit.goal_outcome ? outcomes[outcome(visit)] : actions[visit.status];
}

const openErrors: [RegExp, string][] = [
  [
    /ERR_SSL|ERR_CERT/,
    "The secure connection to this website failed, so nobody could open it. Check its https setup, then start again.",
  ],
  [/ERR_NAME_NOT_RESOLVED/, "We could not find this website. Check the address, then start again."],
  [
    /ERR_CONNECTION|ERR_ADDRESS|ERR_EMPTY_RESPONSE/,
    "The website did not answer. Check that it is online, then start again.",
  ],
  [
    /Timeout|ERR_TIMED_OUT/,
    "The website took too long to open. Check that it is online, then start again.",
  ],
];

export function plainProblem(text: string) {
  if (!/^page\.goto:|net::ERR_/.test(text)) return text;
  return (
    openErrors.find(([sign]) => sign.test(text))?.[1] ??
    "Nobody could open the website. Check the address, then start again."
  );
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
