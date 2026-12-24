import type { Issue } from "./types";

export const marks = ["confirmed", "unreproduced", "dismissed"] as const;
export type Review = (typeof marks)[number];
export const labels = {
  confirmed: "Confirmed",
  unreproduced: "Couldn't reproduce",
  dismissed: "Dismissed",
};

const priority = { confirmed: 0, unreproduced: 2, dismissed: 3 };
const order = (issue: Issue) => (issue.review ? priority[issue.review] : 1);
export const byReview = (a: Issue, b: Issue) => order(a) - order(b) || a.rank - b.rank;
export const activeIssue = (issue: Issue) => issue.review !== "dismissed";
