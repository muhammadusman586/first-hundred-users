"use client";
import { useServerInsertedHTML } from "next/navigation";
import { useRef } from "react";

const early = `try{var t=localStorage.getItem("theme");document.documentElement.classList.toggle("dark",t!=="light"&&(t!=="system"||matchMedia("(prefers-color-scheme: dark)").matches))}catch(e){}`;

export function ThemeScript() {
  const sent = useRef(false);
  useServerInsertedHTML(() => {
    if (sent.current) return null;
    sent.current = true;
    return <script dangerouslySetInnerHTML={{ __html: early }} />;
  });
  return null;
}
