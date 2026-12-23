import { createServer } from "node:http";
import { page } from "./shop";

export function serve(broken: boolean, port: number) {
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://shop");
    const { status, html } = page(url, broken);
    response.writeHead(status, { "content-type": "text/html; charset=utf-8" });
    response.end(html);
  });
  return new Promise<typeof server>((resolve) =>
    server.listen(port, "127.0.0.1", () => resolve(server)),
  );
}

if (process.argv[1]?.endsWith("serve.ts")) {
  await serve(true, 3061);
  await serve(false, 3062);
  console.log("With planted problems: http://127.0.0.1:3061\nWithout them: http://127.0.0.1:3062");
}
