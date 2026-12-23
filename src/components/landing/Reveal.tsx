"use client";
import { useEffect, useRef } from "react";

export function Reveal({
  className = "",
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const block = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = block.current!;
    if (
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      node.getBoundingClientRect().top < innerHeight
    )
      return;
    node.dataset.wait = "";
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        delete node.dataset.wait;
        watch.disconnect();
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    watch.observe(node);
    return () => {
      watch.disconnect();
      delete node.dataset.wait;
    };
  }, []);

  return (
    <div
      ref={block}
      className={`transition-[opacity,translate] duration-500 ease-out data-wait:translate-y-3 data-wait:opacity-0 ${className}`}
    >
      {children}
    </div>
  );
}
