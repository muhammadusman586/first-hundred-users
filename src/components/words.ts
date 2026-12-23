import { Eye, Hourglass, Keyboard, Languages, Laptop, ShieldQuestion, Smartphone, WifiLow, type LucideIcon } from "lucide-react";
import type { Persona, VisitStatus } from "@/lib/types";

export const pageName = (path: string) => (path === "/" ? "Front page" : path);
export const people = (n: number) => `${n} ${n === 1 ? "visitor" : "visitors"}`;
export const doing: Record<VisitStatus, string> = { waiting: "waiting outside", visiting: "looking around", reached: "got there", left: "gave up", failed: "could not finish", stopped: "sent home early" };

export type Limit = { id: string; label: string; who: string; icon: LucideIcon; has: (p: Persona) => boolean };

export const limits: Limit[] = [
  { id: "keyboard", label: "Keyboard only", who: "keyboard", icon: Keyboard, has: (p) => p.hands === "keyboard" },
  { id: "sight", label: "Weak eyesight", who: "weak eyesight", icon: Eye, has: (p) => p.sight === "weak" },
  { id: "slow", label: "Slow connection", who: "slow connection", icon: WifiLow, has: (p) => p.line === "slow" },
  { id: "english", label: "Basic English", who: "basic English", icon: Languages, has: (p) => p.english === "basic" },
  { id: "phone", label: "On a phone", who: "phone", icon: Smartphone, has: (p) => p.device !== "laptop" },
  { id: "hurried", label: "In a hurry", who: "hurried", icon: Hourglass, has: (p) => p.temper === "hurried" },
  { id: "careful", label: "Careful with details", who: "careful", icon: ShieldQuestion, has: (p) => p.temper === "careful" },
  { id: "laptop", label: "On a laptop", who: "laptop", icon: Laptop, has: (p) => p.device === "laptop" },
];

export const limitsOf = (p: Persona) => limits.filter((l) => l.has(p));
