import { rows } from "./db";
import { KeyError, requestWithKey } from "./provider";
import { seal, unseal, version } from "./vault";

export type KeyStatus = { last4: string; created_at: Date; checked_at: Date };

export async function keyStatus(owner: string) {
  const [status] = await rows<KeyStatus>(
    "select last4, created_at, checked_at from api_keys where owner_id = $1",
    [owner],
  );
  return status ?? null;
}

async function verify(value: string) {
  await requestWithKey(
    value,
    async (client) => {
      await client.models.list();
    },
    10000,
  );
}

export async function checkKey(owner: string) {
  const [key] = await rows<SavedKey>(
    `
 update api_keys set check_started_at=statement_timestamp()
 where owner_id=$1 and (check_started_at is null or check_started_at<=statement_timestamp()-interval '1 minute')
 returning encrypted_value, secret_version`,
    [owner],
  );
  if (!key) {
    if (!(await keyStatus(owner))) throw new KeyError("missing");
    return null;
  }
  await verify(decrypt(owner, key));
  const [status] = await rows<KeyStatus>(
    `
 update api_keys set checked_at=now() where owner_id=$1 and encrypted_value=$2
 returning last4, created_at, checked_at`,
    [owner, key.encrypted_value],
  );
  if (!status) throw new KeyError("removed");
  return status;
}

export async function saveKey(owner: string, input: string) {
  const value = input.trim();
  if (value.length < 12) throw new KeyError("incomplete");
  if (!/^[!-~]{12,1024}$/.test(value)) throw new KeyError("malformed");
  let encrypted;
  try {
    encrypted = seal(owner, value);
  } catch {
    throw new KeyError("vault");
  }
  await verify(value);
  const [status] = await rows<KeyStatus>(
    `
    insert into api_keys (owner_id, encrypted_value, last4, secret_version)
    values ($1, $2, $3, $4)
    on conflict (owner_id) do update set
      encrypted_value = excluded.encrypted_value, last4 = excluded.last4,
      secret_version = excluded.secret_version, created_at = now(), checked_at = now()
    returning last4, created_at, checked_at`,
    [owner, encrypted, value.slice(-4), version],
  );
  return status;
}

type SavedKey = { encrypted_value: Buffer; secret_version: number };
export async function readKey(owner: string) {
  const [row] = await rows<SavedKey>(
    "select encrypted_value, secret_version from api_keys where owner_id = $1",
    [owner],
  );
  if (!row) throw new KeyError("missing");
  return decrypt(owner, row);
}
function decrypt(owner: string, row: SavedKey) {
  try {
    return unseal(owner, row.encrypted_value, row.secret_version);
  } catch {
    throw new KeyError("vault");
  }
}

async function stop(owner: string, error: KeyError, runId: string | null) {
  await rows(
    `
    with removed as (
      delete from api_keys where owner_id = $1 and $2::uuid is null
    ), ended as (
      update runs set status = 'stopped', problem = $3, stop_reason = $4, lease_until = null, finished_at = now()
      where owner_id = $1 and ($2::uuid is null or id = $2) and status in ('visiting', 'reading')
      returning id
    ), halted as (
      update visits set status = 'stopped', lease_until = null, finished_at = now()
      where run_id in (select id from ended) and status in ('waiting', 'visiting')
    )
    select pg_notify('runs', id::text) from ended`,
    [owner, runId, error.message, error.reason],
  );
}

export const removeKey = (owner: string) => stop(owner, new KeyError("removed"), null);
export const stopForKey = (owner: string, id: string, error: KeyError) => stop(owner, error, id);
