"use client";
import { useEffect, useState } from "react";
import { openVisit, reportVisit } from "./notices";
import { watchRun } from "./watchRun";
import type { Snapshot } from "@/lib/views";

export function useRun(first: Snapshot) {
  const [data, setData] = useState(first);
  const [lost, setLost] = useState(false);
  const id = first.run.id;
  const live = data.run.status === "visiting" || data.run.status === "reading";
  useEffect(() => openVisit(id), [id]);
  useEffect(() => reportVisit(data), [data]);
  useEffect(() => {
    if (!live) return;
    let on = true;
    const refresh = async () => {
      const response = await fetch(`/api/runs/${id}`, { cache: "no-store" }).catch(() => null);
      if (!on) return;
      setLost(!response?.ok);
      if (response?.ok) setData(await response.json());
    };
    const stop = watchRun(id, refresh, setLost);
    return () => {
      on = false;
      stop();
    };
  }, [id, live]);

  return { data, live, lost };
}
