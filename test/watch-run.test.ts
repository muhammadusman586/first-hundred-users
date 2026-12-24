import { afterEach, expect, test, vi } from "vitest";
import { watchRun } from "@/components/watchRun";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("the guide retries refused streams but leaves browser reconnects alone", () => {
  vi.useFakeTimers();
  const streams: Stream[] = [];
  class Stream {
    static CLOSED = 2;
    readyState = 0;
    onmessage!: () => void;
    onerror!: () => void;
    close = vi.fn();
    constructor(readonly url: string) {
      streams.push(this);
    }
  }
  vi.stubGlobal("EventSource", Stream);
  const refresh = vi.fn();
  const stop = watchRun("abc", refresh);
  const first = streams[0];
  first.onerror();
  vi.advanceTimersByTime(5000);
  expect(streams).toHaveLength(1);
  first.readyState = Stream.CLOSED;
  first.onerror();
  first.onerror();
  vi.advanceTimersByTime(4999);
  expect(streams).toHaveLength(1);
  vi.advanceTimersByTime(1);
  expect(streams).toHaveLength(2);
  const second = streams[1];
  expect(second.url).toBe("/api/runs/abc/live");
  second.onmessage();
  second.onmessage();
  vi.advanceTimersByTime(400);
  expect(refresh).toHaveBeenCalledTimes(1);
  second.readyState = Stream.CLOSED;
  second.onerror();
  second.onmessage();
  stop();
  vi.runAllTimers();
  expect(second.close).toHaveBeenCalledOnce();
  expect(refresh).toHaveBeenCalledOnce();
  expect(streams).toHaveLength(2);
});
