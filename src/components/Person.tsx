import type { Persona, VisitStatus } from "@/lib/types";

const clothes = ["#d99a1f", "#3f7cac", "#b0557a", "#4f8a76", "#7a5fa8", "#cc7038", "#34508a", "#82913a"];
const skins = ["#8d5a3b", "#e0ac86", "#c58c62", "#f0c8a6", "#6b432c"];
const hairs = ["#2a1f1b", "#4b3223", "#1d1d24", "#8a5a2c", "#33272a"];

export function Person({ persona, seat, status, size = 44 }: { persona: Persona; seat: number; status: VisitStatus | "standing"; size?: number }) {
  const gone = status === "left";
  const faint = status === "waiting" || status === "stopped" || status === "failed";
  const top = gone ? "#a9b4c5" : clothes[seat % clothes.length];
  const skin = skins[(seat * 3) % skins.length];
  const hair = persona.age > 57 ? "#c9ced6" : hairs[(seat * 7) % hairs.length];
  const happy = status === "reached";
  return (
    <svg width={size * 0.68} height={size} viewBox="0 0 30 44" aria-hidden className={status === "visiting" ? "thinking" : ""} style={{ opacity: faint ? 0.35 : 1 }}>
      <path d="M10.5 30v13M19.5 30v13" stroke="#2b3754" strokeWidth="4.5" strokeLinecap="round" />
      <path d={happy ? "M9 19 3 9M21 19l6-10" : gone ? "M8.5 19 7 30M21.5 19 23 30" : persona.device === "laptop" ? "M8.5 19 6 26l5 2M21.5 19 24 26l-5 2" : "M8.5 19 7 29M21.5 19 24 24l-4-3"} stroke={top} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M7.5 20c0-3 3-5 7.5-5s7.5 2 7.5 5v12h-15z" fill={top} />
      <circle cx="15" cy="8.5" r="6" fill={skin} />
      <path d={seat % 3 === 0 ? "M8.5 9c-1-9 14-9 13 0-2-3-4-4-6.5-4s-4.5 1-6.5 4z" : seat % 3 === 1 ? "M8.5 14c-2-14 15-14 13 0l-1-5c-3-1-5-2-6-3-1 2-3 3-5 3.5z" : "M9 7c1-6 11-6 12 0-4-2-8-2-12 0z"} fill={hair} />
      {persona.sight === "weak" && <path d="M10.2 9.5h3.600v2.400h-3.600zM16.2 9.5h3.600v2.400h-3.600zM13.800 10.300h2.400" fill="none" stroke="#17233f" strokeWidth=".9" />}
      {!happy && !gone && (persona.device === "laptop" ? <path d="M10 25h10l1.5 4h-13z" fill="#e8eef6" stroke="#53617d" strokeWidth=".8" /> : <rect x="17.5" y="17.5" width="4" height="6.5" rx="1" fill="#17233f" />)}
    </svg>
  );
}
