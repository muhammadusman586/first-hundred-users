import { fork } from "node:child_process";
import { z } from "zod";
import type { Enter, Thing, View } from "../lib/browser";
import { visitorEnv } from "../lib/sandbox";
import type { Call } from "./visitor";

const clip = (length: number) => z.string().transform((text) => text.slice(0, length));
const side = z.number();
const jpeg = z.custom<Buffer>(
  (image) =>
    Buffer.isBuffer(image) &&
    image.length < 5_000_000 &&
    image.subarray(0, 3).toString("hex") === "ffd8ff",
);

const Reply = z.object({
  value: z.unknown(),
  error: clip(20_000).optional(),
  notes: z.array(clip(500)).transform((notes) => notes.slice(0, 100)),
});

const Seen: z.ZodType<View> = z.object({
  url: clip(4000),
  title: clip(500),
  image: jpeg,
  raw: jpeg,
  things: z
    .array(
      z.object({
        ref: z.number().int(),
        kind: clip(4000),
        text: clip(200),
        value: clip(200),
        reach: z.boolean(),
        submits: z.boolean(),
        box: z.object({ x: side, y: side, w: side, h: side, vw: side, vh: side }),
      }),
    )
    .max(60),
  above: z.boolean(),
  below: z.boolean(),
});

export function openRoom(patience = 120_000) {
  const child = fork(new URL("./visitor.ts", import.meta.url), {
    execArgv: ["--import", "tsx"],
    env: visitorEnv() as NodeJS.ProcessEnv,
    serialization: "advanced",
  });
  const notes: string[] = [];
  let gone = false;
  let waiting: { resolve: (reply: unknown) => void; reject: (error: Error) => void } | undefined;
  const lost = () => {
    gone = true;
    waiting?.reject(new Error("The visitor's browser closed"));
  };
  const closed = new Promise<void>((done) => {
    child.once("exit", () => done());
    child.once("error", () => child.pid ?? done());
  });
  child.on("message", (reply) => waiting?.resolve(reply));
  child.on("disconnect", lost);
  child.on("error", lost);

  async function ask(call: Call) {
    let timer: NodeJS.Timeout | undefined;
    try {
      const reply = Reply.parse(
        await new Promise((resolve, reject) => {
          waiting = { resolve, reject };
          if (gone) return lost();
          timer = setTimeout(() => {
            child.kill("SIGKILL");
            lost();
          }, patience);
          child.send(call, (error) => error && lost());
        }),
      );
      notes.push(...reply.notes);
      if (reply.error !== undefined) throw new Error(reply.error);
      return reply.value;
    } finally {
      clearTimeout(timer);
      waiting = undefined;
    }
  }

  const launch = () => ask({ move: "launch", with: [] });
  const enter: Enter = async (home, who, maySubmit) => {
    await launch();
    await ask({ move: "enter", with: [home.href, who, maySubmit] });
    return {
      notes,
      open: async () => void (await ask({ move: "open", with: [] })),
      look: async () => Seen.parse(await ask({ move: "look", with: [] })),
      act: async (kind: string, thing: Thing | undefined, text: string) =>
        void (await ask({ move: "act", with: [kind, thing, text] })),
      takeNotes: () => notes.splice(0),
      leave: async () => void (await ask({ move: "leave", with: [] }).catch(() => {})),
    };
  };
  const close = async () => {
    if (child.connected) child.disconnect();
    const force = setTimeout(() => child.kill("SIGKILL"), 8000);
    await closed;
    clearTimeout(force);
  };
  return { pid: child.pid, launch, enter, close };
}
