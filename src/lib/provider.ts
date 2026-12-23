import OpenAI from "openai";

const messages = {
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
  constructor(readonly reason: keyof typeof messages) {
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
  if (status === 429) return new KeyError("limited");
  return new KeyError("unavailable");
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

export type KeySource = () => Promise<string>;

export async function generate<T>(load: KeySource, send: (client: OpenAI) => Promise<T>) {
  for (let n = 0; ; n++) {
    const key = await load();
    try {
      return await requestWithKey(key, send);
    } catch (error) {
      if (!(error instanceof KeyError) || error.reason !== "limited" || n >= 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** n));
    }
  }
}
