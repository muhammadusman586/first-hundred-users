import { generate, type KeySource } from "./provider";
import type { ResponseInputContent } from "openai/resources/responses/responses";
import { z } from "zod";

const price = {
  "gpt-6-luna": [0.1, 0.01, 0.5],
  "gpt-6.1-terra": [1, 0.05, 5],
  "gpt-6.2-sol": [2, 0.1, 10],
} as const;

export type Model = keyof typeof price;

export const picture = (jpeg: Buffer): ResponseInputContent => ({
  type: "input_image",
  detail: "high",
  image_url: `data:image/jpeg;base64,${jpeg.toString("base64")}`,
});

export const words = (text: string): ResponseInputContent => ({ type: "input_text", text });

export async function ask<T extends z.ZodType>(
  load: KeySource,
  model: Model,
  schema: T,
  rules: string,
  content: ResponseInputContent[],
  effort: "low" | "medium" = "low",
  spent?: (cost: number) => Promise<void>,
  budget?: number,
): Promise<{ answer: z.infer<T>; cost: number }> {
  let cost = 0;
  for (let attempt = 0; ; attempt++) {
    const [fresh, cached, out] = price[model];
    const bytes =
      budget === undefined
        ? 0
        : Buffer.byteLength(JSON.stringify({ rules, content, schema: z.toJSONSchema(schema) })) +
          1024;
    const max =
      budget === undefined
        ? undefined
        : Math.min(8192, Math.floor(((budget - cost) * 1e6 - bytes * fresh) / out));
    if (max !== undefined && max < 256) throw new Error("Grouping limit");
    const response = await generate(load, (client, signal) =>
      client.responses.create(
        {
          model,
          max_output_tokens: max,
          reasoning: { effort },
          store: false,
          instructions: rules,
          input: [{ role: "user", content }],
          text: {
            format: {
              type: "json_schema",
              name: "answer",
              strict: true,
              schema: z.toJSONSchema(schema) as Record<string, unknown>,
            },
          },
        },
        { signal },
      ),
    );
    const usage = response.usage;
    if (usage) {
      const reused = usage.input_tokens_details?.cached_tokens ?? 0;
      const amount =
        ((usage.input_tokens - reused) * fresh + reused * cached + usage.output_tokens * out) / 1e6;
      cost += amount;
      await spent?.(amount);
    }
    try {
      return { answer: schema.parse(JSON.parse(response.output_text)), cost };
    } catch (error) {
      if (attempt) throw new Error("Unreadable model response");
    }
  }
}
