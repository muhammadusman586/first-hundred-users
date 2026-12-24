"use client";
import { useEffect } from "react";
import { followVisit, startNotices } from "./notices";

export function VisitNotice({ visit }: { visit?: string }) {
  useEffect(startNotices, []);
  useEffect(() => {
    if (visit) followVisit(visit);
  }, [visit]);
  return null;
}
