import { createServer, request as ask } from "node:http";
import { connect, type AddressInfo, type Socket } from "node:net";
import { publicAddress } from "./guard";

export async function openGate() {
  const server = createServer(async (request, response) => {
    let url: URL;
    try {
      url = new URL(request.url ?? "");
    } catch {
      return void response.writeHead(400).end();
    }
    const host = url.protocol === "http:" ? await publicAddress(url) : undefined;
    if (!host) return void response.writeHead(403).end("Closed");
    const onward = ask(
      {
        host,
        port: url.port || 80,
        method: request.method,
        path: url.pathname + url.search,
        headers: { ...request.headers, host: url.host },
      },
      (answer) => {
        response.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.on("error", () => response.destroy());
        answer.pipe(response);
      },
    );
    onward.on("error", () =>
      response.headersSent ? response.destroy() : response.writeHead(502).end(),
    );
    response.on("close", () => onward.destroy());
    request.pipe(onward);
  });
  server.on("connect", async (request, socket: Socket, head: Buffer) => {
    socket.on("error", () => {});
    let url: URL;
    try {
      url = new URL(`http://${request.url}`);
    } catch {
      return void socket.destroy();
    }
    const host = await publicAddress(url);
    if (!host) return void socket.end("HTTP/1.1 403 Closed\r\n\r\n");
    const onward = connect(Number(url.port || 80), host, () => {
      socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      if (head.length) onward.write(head);
      onward.pipe(socket).pipe(onward);
    });
    onward.on("error", () => socket.destroy());
    onward.on("close", () => socket.destroy());
    socket.on("close", () => onward.destroy());
  });
  server.on("clientError", (_, socket) => socket.destroy());
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  server.unref();
  return {
    port: (server.address() as AddressInfo).port,
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}
