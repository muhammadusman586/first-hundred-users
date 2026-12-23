import { createServer, type Server } from "node:http";
import { launch, Visitor } from "../src/lib/browser";
import { makeCrowd } from "../src/lib/personas";

const [mode, portText] = process.argv.slice(2);
const port = Number(portText);
process.env.PRACTICE_HOSTS = `127.0.0.1:${port}`;
const pages: Record<string, string> = {
  script: `<title>Script</title><script>window.open("/other")</script>hello`,
  link: `<title>Link</title><a target="_blank" href="/other">Share</a>`,
  offsite: `<title>Offsite</title><a target="_blank" href="http://example.org/">Partner</a>`,
};

const server: Server = createServer((_, response) => {
  response.setHeader("content-type", "text/html");
  response.end(pages[mode] ?? "<title>Other</title>other");
}).listen(port, "127.0.0.1");

const browser = await launch();
const visitor = await Visitor.enter(browser, new URL(`http://127.0.0.1:${port}/`), makeCrowd(1)[0]);
await visitor.open();
const thing = (await visitor.look()).things.find((t) => t.kind === "link");
if (thing) await visitor.act("click", thing, "");
await new Promise((done) => setTimeout(done, 2500));
await visitor.look();
console.log("survived");
await browser.close();
server.close();
process.exit(0);
