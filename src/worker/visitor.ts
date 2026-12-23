import { launch, Visitor, type Thing } from "../lib/browser";
import type { Persona } from "../lib/types";

let opening: ReturnType<typeof launch> | undefined;
let visitor: Visitor;
let closing = false;

async function close() {
  if (closing) return;
  closing = true;
  setTimeout(() => process.exit(1), 6000).unref();
  await opening?.then((browser) => browser.close()).catch(() => {});
  process.exit(0);
}

for (const signal of ["disconnect", "SIGINT", "SIGTERM"] as const) process.once(signal, close);

const moves = {
  launch: async () => {
    await (opening = launch());
  },
  enter: async (home: string, who: Persona, maySubmit: boolean) => {
    visitor = await Visitor.enter(await opening!, new URL(home), who, maySubmit);
  },
  open: () => visitor.open(),
  look: () => visitor.look(),
  act: (kind: string, thing: Thing | undefined, text: string) => visitor.act(kind, thing, text),
  leave: () => visitor.leave(),
};

export type Moves = typeof moves;
export type Call = {
  [K in keyof Moves]: { move: K; with: Parameters<Moves[K]> };
}[keyof Moves];

process.on("message", async (call: Call) => {
  let value: unknown;
  let error: string | undefined;
  try {
    value = await (moves[call.move] as (...given: unknown[]) => unknown)(...call.with);
  } catch (reason) {
    error = reason instanceof Error ? reason.message : String(reason);
  }
  if (process.connected)
    process.send!({ value, error, notes: visitor?.takeNotes() ?? [] }, () => {});
});
