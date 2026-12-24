import OpenAI from "openai";

const messages = {
  incomplete: "This key looks too short. Paste the full key from OpenAI.",
  malformed: "Paste the full key without spaces or line breaks.",
  request: "OpenAI could not accept this request. Check the model and request settings.",
  model: "This OpenAI model is unavailable to your account. Check model access.",
  missing: "Add your OpenAI API key in Settings before starting a visit.",
  invalid: "OpenAI rejected this key. Check it or replace it in Settings.",
  denied: "This key does not have permission for that OpenAI request.",
  credit: "OpenAI reports no remaining credit. Check billing on your OpenAI account.",
  limited: "OpenAI is rate limiting requests. Try again in a moment.",
  unavailable: "Could not reach OpenAI. Try again later.",
  vault: "Cannot access saved keys. Ask the operator to check KEY_SECRET.",
  removed: "This visit stopped because the OpenAI key was removed.",
};

export class KeyError extends Error {
  get transient() {
    return this.reason === "limited" || this.reason === "unavailable";
  }

  get stopsRun() {
    return ["missing", "invalid", "denied", "credit", "vault", "removed"].includes(this.reason);
  }

  constructor(
    readonly reason: keyof typeof messages,
    readonly retryAfter?: number,
  ) {
    super(messages[reason]);
  }
}

export function providerError(error: unknown) {
  const { status, code, type } = (error ?? {}) as { status?: number; code?: string; type?: string };
  if (status === 401) return new KeyError("invalid");
  if (status === 403) return new KeyError("denied");
  if (
    status === 402 ||
    [code, type].some(
      (value) => value === "insufficient_quota" || value === "billing_hard_limit_reached",
    )
  )
    return new KeyError("credit");
  if (status === 404 || code === "model_not_found") return new KeyError("model");
  if (status && status >= 400 && status < 500 && status !== 429 && status !== 408)
    return new KeyError("request");
  const header = (error as { headers?: Headers })?.headers?.get?.("retry-after")?.trim();
  const wait =
    header && /^\d+(\.\d+)?$/.test(header)
      ? Number(header) * 1000
      : Date.parse(header ?? "") - Date.now();
  return new KeyError(
    status === 429 ? "limited" : "unavailable",
    Number.isFinite(wait) ? Math.max(0, wait) : undefined,
  );
}

export async function requestWithKey<T>(
  key: string,
  send: (client: OpenAI) => Promise<T>,
  timeout = 60000,
) {
  if (!key) throw new KeyError("missing");
  try {
    return await send(
      new OpenAI({
        apiKey: key,
        timeout,
        maxRetries: 0,
        logLevel: "off",
        fetchOptions: { redirect: "error" },
      }),
    );
  } catch (error) {
    throw providerError(error);
  }
}

export type KeySource =
  | (() => Promise<string>)
  | {
      read: () => Promise<string>;
      active: () => Promise<boolean>;
      signal?: AbortSignal;
      timeout?: number;
    };

export class VisitEnded extends Error {}

export async function generate<T>(
  source: KeySource,
  send: (client: OpenAI, signal?: AbortSignal) => Promise<T>,
) {
  const load = typeof source === "function" ? source : source.read;
  const signal = typeof source === "function" ? undefined : source.signal;
  const timeout = typeof source === "function" ? undefined : source.timeout;
  let remaining = 30000;
  for (let n = 0; ; n++) {
    const key = await load();
    try {
      return await requestWithKey(key, (client) => send(client, signal), timeout);
    } catch (error) {
      if (signal?.aborted) throw new VisitEnded();
      if (!(error instanceof KeyError) || !error.transient || n >= 2) throw error;
      const delay =
        error.retryAfter ?? Math.min(remaining, Math.ceil((1 + Math.random()) * 3000 * 2 ** n));
      if (delay > remaining || remaining <= 0) throw error;
      remaining -= delay;
      const until = Date.now() + delay;
      do {
        await new Promise((resolve) => setTimeout(resolve, Math.min(1000, until - Date.now())));
        if (typeof source !== "function" && !(await source.active())) throw new VisitEnded();
      } while (Date.now() < until);
    }
  }
}
