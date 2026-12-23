import { openRoom } from "./room";

const room = openRoom();
try {
  await room.launch();
  await room.close();
  console.log("Chromium's sandbox is on");
} catch (error) {
  const reason = error instanceof Error ? error.message : String(error);
  console.error(
    `No visitors were started, because Chromium could not open with its sandbox on.\n${
      /no usable sandbox/i.test(reason)
        ? "This computer does not let Chromium build its sandbox. See docs/containers.md."
        : reason.split("\n")[0]
    }`,
  );
  process.exit(1);
}
