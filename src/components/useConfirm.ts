import { useEffect, useRef, useState } from "react";

const settle = 600;

export function useConfirm(locked = false) {
  const [asking, setAsking] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const safe = useRef<HTMLButtonElement>(null);
  const shown = useRef(0);
  const used = useRef(false);

  useEffect(() => {
    if (asking) {
      shown.current = Date.now();
      used.current = true;
      safe.current?.focus();
    } else if (used.current) opener.current?.focus();
  }, [asking]);

  useEffect(() => {
    if (!asking || locked) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAsking(false);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [asking, locked]);

  return {
    asking,
    ask: () => setAsking(true),
    cancel: () => setAsking(false),
    settled: () => Date.now() - shown.current > settle,
    opener,
    safe,
  };
}
