export type Usage = {
  visits: number;
  spent: number;
  held: number;
  nextPlace: string | null;
  month: { visits: number; visitors: number; cost: number };
};
export type Finished = { visits: number; olderThan: Record<number, number> };
export type KeyCheck = "working" | "rejected" | "unreachable";
export type Sample = "empty" | "full" | "paused" | "new" | "running" | "error" | "loading";

const from = (sample?: string) => sample as Sample | undefined;
const inHours = (hours: number) => new Date(Date.now() + hours * 3600000).toISOString();

export function sampleUsage(sample?: string): Usage | null {
  const month = { visits: 23, visitors: 415, cost: 11.86 };
  switch (from(sample)) {
    case "error":
      return null;
    case "empty":
      return {
        visits: 0,
        spent: 0,
        held: 0,
        nextPlace: null,
        month: { visits: 0, visitors: 0, cost: 0 },
      };
    case "full":
      return { visits: 10, spent: 6.42, held: 0, nextPlace: inHours(2.4), month };
    case "running":
      return { visits: 5, spent: 2.18, held: 3, nextPlace: inHours(5.3), month };
    default:
      return { visits: 4, spent: 2.18, held: 0, nextPlace: inHours(5.3), month };
  }
}

export const sampleFinished = (sample?: string): Finished =>
  from(sample) === "empty"
    ? { visits: 0, olderThan: { 1: 0, 7: 0 } }
    : { visits: 21, olderThan: { 1: 17, 7: 6 } };

export const sampleDefaults = { crowd: 10, shotDays: 14 };

async function pretend() {
  await new Promise((done) => setTimeout(done, 900));
  if (new URLSearchParams(location.search).get("sample") === "error") throw new Error("sample");
}

export async function checkKey(): Promise<KeyCheck> {
  await new Promise((done) => setTimeout(done, 900));
  const sample = new URLSearchParams(location.search).get("sample");
  return sample === "error" ? "unreachable" : sample === "rejected" ? "rejected" : "working";
}

export async function saveCrowd(crowd: number) {
  await pretend();
  return crowd;
}

export async function saveShotDays(days: number) {
  await pretend();
  return days;
}

export async function deleteFinished(count: number) {
  await pretend();
  return count;
}

export async function downloadData() {
  await pretend();
  const file = new Blob([JSON.stringify({ sample: true }, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = "first-hundred-users-sample.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
