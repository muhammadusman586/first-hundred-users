"use client";
import { useLayoutEffect, useRef } from "react";

export function useWalking(key: string) {
  const floor = useRef<HTMLOListElement>(null);
  const spots = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    if (!floor.current) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const base = floor.current.getBoundingClientRect();
    const next = new Map<string, DOMRect>();
    floor.current.querySelectorAll<HTMLElement>("[data-seat]").forEach((el) => {
      const r = el.getBoundingClientRect();
      const now = new DOMRect(r.x - base.x, r.y - base.y, r.width, r.height);
      const old = spots.current.get(el.dataset.seat!);
      if (!calm && old && (Math.abs(old.x - now.x) > 1 || Math.abs(old.y - now.y) > 1)) {
        el.animate(
          [
            { transform: `translate(${old.x - now.x}px, ${old.y - now.y}px)` },
            { transform: "none" },
          ],
          { duration: 550, easing: "cubic-bezier(.3,.7,.2,1)" },
        );
      }
      next.set(el.dataset.seat!, now);
    });
    spots.current = next;
  }, [key]);
  return floor;
}
