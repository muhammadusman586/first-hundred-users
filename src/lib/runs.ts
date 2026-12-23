import { db, rows } from "./db";
import { makeCrowd } from "./personas";
import type { Run } from "./types";

export async function startRun(input: { url: string; goal: string; crowd: number; maySubmit: boolean; budget?: number }) {
  const client = await db().connect();
  try {
    await client.query("begin");
    const { rows: [run] } = await client.query("insert into runs (url, goal, crowd, may_submit, budget) values ($1,$2,$3,$4,$5) returning *", [input.url, input.goal, input.crowd, input.maySubmit, input.budget ?? Math.max(1, input.crowd * 0.12)]);
    await client.query("insert into visits (run_id, seat, persona) select $1, ordinality, value from jsonb_array_elements($2::jsonb) with ordinality", [run.id, JSON.stringify(makeCrowd(input.crowd))]);
    await client.query("commit");
    return run as Run;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export const getRun = async (id: string) => (await rows<Run>("select * from runs where id = $1", [id]))[0];
