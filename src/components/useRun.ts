"use client";
import { useEffect, useRef, useState } from "react";
import type { Snapshot } from "@/lib/views";

export function useRun(first: Snapshot) {
  const [data, setData] = useState(first);
  const [lost, setLost] = useState(false);
  const id = first.run.id;
  const live = data.run.status === "visiting" || data.run.status === "reading";
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (!live) return;
    let on = true;
    const refresh = async () => {
      timer.current = undefined;
      const response = await fetch(`/api/runs/${id}`, { cache: "no-store" }).catch(() => null);
      if (!on) return;
      setLost(!response?.ok);
      if (response?.ok) setData(await response.json());
    };
    const source = new EventSource(`/api/runs/${id}/live`);
    source.onmessage = () => {
      timer.current ??= setTimeout(refresh, 400);
    };
    source.onerror = () => setLost(true);
    source.onopen = () => setLost(false);
    return () => {
      on = false;
      source.close();
      clearTimeout(timer.current);
      timer.current = undefined;
    };
  }, [id, live]);

  return { data, live, lost };
}
