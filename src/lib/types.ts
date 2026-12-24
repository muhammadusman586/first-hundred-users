import type { Review } from "./review";
export type Persona = {
  name: string;
  age: number;
  about: string;
  device: "laptop" | "phone" | "small phone";
  sight: "sharp" | "weak";
  hands: "mouse" | "touch" | "keyboard";
  line: "fast" | "slow";
  english: "fluent" | "basic";
  temper: "patient" | "hurried" | "careful";
  steps: number;
};

export type RunStatus = "visiting" | "reading" | "done" | "stopped" | "failed";
export type VisitStatus = "waiting" | "visiting" | "reached" | "left" | "failed" | "stopped";
export type Box = { x: number; y: number; w: number; h: number; vw: number; vh: number };

export type Run = {
  release_check_id?: string | null;
  source_visit?: string | null;
  source_issue?: string | null;
  changed_limit?: import("./limits").Change | null;
  id: string;
  previous_id: string | null;
  url: string;
  goal: string;
  crowd: number;
  may_submit: boolean;
  status: RunStatus;
  budget: number;
  cost: number;
  title: string | null;
  problem: string | null;
  stop_reason?: import("./provider").KeyError["reason"] | null;
  created_at: string;
  finished_at: string | null;
};

export type Visit = {
  id: string;
  run_id: string;
  seat: number;
  persona: Persona;
  status: VisitStatus;
  attempts: number;
  goal_outcome?: "completed" | "ready" | null;
  ending: string | null;
  last_page: string | null;
  shots_gone?: boolean;
  shots_deleted_after?: number | null;
};

export type Step = {
  visit_id: string;
  n: number;
  page: string;
  title: string;
  thought: string;
  patience: number;
  action: string;
  target: string | null;
  box: Box | null;
  result: string | null;
  snag: string | null;
  snag_kind: string | null;
};

export type Evidence = { visit: string; n: number } & Partial<
  Pick<Step, "snag" | "thought" | "box">
>;
export type Issue = {
  review?: Review | null;
  reviewed_at?: string | null;
  id: string;
  rank: number;
  suggested_rank?: number | null;
  title: string;
  why: string;
  fix: string;
  page: string;
  evidence: Evidence[];
  visitors: number;
  stopped: number;
};
