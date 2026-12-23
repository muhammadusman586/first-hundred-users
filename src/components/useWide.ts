"use client";
import { useSyncExternalStore } from "react";

const query = "(min-width: 64rem)";
const watch = (tell: () => void) => {
  const media = matchMedia(query);
  media.addEventListener("change", tell);
  return () => media.removeEventListener("change", tell);
};

export const useWide = () =>
  useSyncExternalStore(
    watch,
    () => matchMedia(query).matches,
    () => true,
  );
