import { problem } from "./http";
import { KeyError } from "./provider";
export function keyProblem(error: unknown) {
  if (error instanceof KeyError)
    return problem(
      error.reason === "invalid"
        ? "OpenAI rejected this key. Check the key or try another one."
        : error.message,
      error.reason === "limited"
        ? 429
        : error.reason === "unavailable" || error.reason === "vault"
          ? 503
          : 400,
    );
  return problem("Could not update your key. Try again.", 500);
}
