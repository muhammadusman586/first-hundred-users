import { createServer } from "node:http";
import { create, fake } from "./lens-fake";

const port = Number(process.env.FAKE_PORT ?? 3140);
fake.delay = Number(process.env.FAKE_DELAY ?? 1200);
createServer(async (request, response) => {
  if (request.url === "/v1/models") {
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ object: "list", data: [] }));
    return;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const body = JSON.parse(Buffer.concat(chunks).toString() || "{}");
  const answer = await create(body);
  response.setHeader("content-type", "application/json");
  response.end(
    JSON.stringify({
      id: "resp_fake",
      object: "response",
      status: "completed",
      model: body.model,
      usage: answer.usage,
      output: [
        {
          type: "message",
          id: "msg_fake",
          role: "assistant",
          status: "completed",
          content: [{ type: "output_text", text: answer.output_text, annotations: [] }],
        },
      ],
    }),
  );
}).listen(port, "127.0.0.1", () => console.log(`fake model on ${port}`));
