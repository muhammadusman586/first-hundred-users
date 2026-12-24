export const visitBudget = (crowd: number) => Math.max(1, crowd * 0.12);

export const limitNote = (budget: number) =>
  `Stopped early at this visit's $${budget.toFixed(2)} AI limit.`;

export const successRule = (maySubmit: boolean) =>
  maySubmit
    ? "The screen must show that the goal is complete."
    : "The goal counts as met when the screen shows it is complete without sending, or all required details are ready and only the final send, payment or confirmation remains.";

export const shotDays = 14;

export const dailyStarts = 10;
export const siteStarts = 20;
export const maxDailyCents = 1500;

export const firstCrowd = 10;
export const provenVisits = 2;
export const firstCrowdNote = `Until you have ${provenVisits} finished visits, you can send up to ${firstCrowd} visitors at a time.`;
