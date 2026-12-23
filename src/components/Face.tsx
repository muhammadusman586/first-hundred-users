import type { Persona, VisitStatus } from "@/lib/types";

const looks: Record<string, string> = Object.fromEntries(
  "Amina:k3 Tomas:s1 Grace:o4 Bilal:d3 Mei:o2 Yusuf:c3 Ingrid:l1 Kofi:c5 Priya:l4 Mateo:s3 Hana:b2 Omar:d3 Lucia:l2 Dmitri:s1 Zainab:k3 Owen:p1 Fatou:b5 Ravi:s4 Elena:o2 Sami:c3 Noor:l3 Jonas:s1 Adaeze:c5 Hugo:p2 Leila:b3 Kenji:s2 Sofia:o2 Imran:d3 Freya:l1 Tariq:s3 Chloe:b1 Ayaan:c4 Marta:o2 Kwame:c5 Nadia:k3 Felix:p1 Rukhsana:k3 Pablo:d3 Yuki:b2 Asad:s3 Beatriz:c4 Stefan:d1 Maryam:l3 Liam:s1 Thandi:b5 Arjun:c4 Greta:o1 Hamza:p3 Rosa:l2 Viktor:d1"
    .split(" ")
    .map((entry) => entry.split(":") as [string, string]),
);

const behind: Record<string, React.ReactNode> = {
  l: <path d="M10.5 18c0-7 4-11 9.500-11s9.500 4 9.500 11v11h-19z" />,
  o: <path d="M10.500 17c0-6.500 4-10.500 9.500-10.500s9.500 4 9.500 10.500v7.500h-19z" />,
  b: <circle cx="20" cy="6.500" r="3.800" />,
  k: (
    <path d="M9.500 19c0-8 4.500-12.500 10.500-12.500S30.500 11 30.500 19c0 5 1.500 8 2.500 11H7c1-3 2.500-6 2.500-11z" />
  ),
};

const fringe = (
  <path d="M12 18c-.5-6.500 3-10 8-10s8.500 3.500 8 10c-1.500-1.500-2.200-3-2.700-4.600-3 1.600-7.600 1.800-10.600.4-.5 1.500-1.200 3-2.700 4.200z" />
);

const front: Record<string, React.ReactNode> = {
  s: (
    <path d="M12 17.500c-1-6.500 3-10 8.300-10 5 0 8.500 3.500 7.700 10-1-1-1.600-2.500-1.900-4-2.600.6-6.500.2-9.100-1.300-1.100 2-3.300 3-5 5.300z" />
  ),
  l: fringe,
  o: <path d="M12 18c-.5-6.500 3-10 8-10s8.500 3.500 8 10l-1.200-3.300H13.200z" />,
  b: <path d="M12 17c0-6 3.300-9 8-9s8 3 8 9c-2-3.200-4.600-4.700-8-4.700S14 13.800 12 17z" />,
  c: (
    <g>
      <circle cx="13.500" cy="13" r="3.400" />
      <circle cx="17" cy="9.800" r="3.600" />
      <circle cx="22" cy="9.400" r="3.700" />
      <circle cx="26.300" cy="12.600" r="3.500" />
    </g>
  ),
  d: (
    <>
      <path d="M12 16.500c-.8-6 3-9 8-9s8.800 3 8 9c-1.400-1.200-2-2.300-2.300-3.500H14.300c-.3 1.200-.9 2.300-2.300 3.500z" />
      <path d="M12.200 19c.2 6.500 3.300 9.800 7.800 9.800s7.600-3.300 7.800-9.800c-1 2.200-2.300 3.200-4 3.200h-7.600c-1.700 0-3-1-4-3.200z" />
    </>
  ),
  k: (
    <path d="M11.500 19.500C11 11.500 15 8 20 8s9 3.500 8.500 11.500c-1.200-4.800-4-7.300-8.500-7.300s-7.300 2.500-8.500 7.300z" />
  ),
  p: (
    <>
      <path d="M11.700 15c0-5 3.600-8 8.300-8s8.300 3 8.300 8z" />
      <rect x="10.800" y="13.200" width="18.400" height="3.200" rx="1.600" />
    </>
  ),
};

const smile = "M16.500 22.500c1.800 2.600 5.200 2.600 7 0";

export function Face({ persona, status }: { persona: Persona; status?: VisitStatus }) {
  const [hair, skin] = looks[persona.name] ?? "s2";
  const pick = [...persona.name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  const wear = (pick % 6) + 1;
  const shade = `var(--skin-${skin})`;
  const covered = hair === "k" || hair === "p";
  const strands = covered
    ? `var(--wear-${((pick + 2) % 6) + 1})`
    : persona.age >= 58
      ? "var(--hair-4)"
      : `var(--hair-${Number(skin) > 2 ? 1 : (pick % 3) + 1})`;
  const mouth =
    status === "reached"
      ? smile
      : status === "left"
        ? "M17 24.400c1.500-2 4.500-2 6 0"
        : "M17.500 23.500h5";
  return (
    <svg aria-hidden viewBox="0 0 40 40" className="block size-full">
      <rect width="40" height="40" fill={`var(--sky-${wear})`} />
      <g fill={strands}>{behind[hair]}</g>
      <path d="M6 41c.5-7.500 5.500-11 14-11s13.500 3.500 14 11z" fill={`var(--wear-${wear})`} />
      <path d="M16.800 25h6.400v5.500c0 1.800-1.300 3-3.200 3s-3.200-1.200-3.200-3z" fill={shade} />
      <path
        d="M12.200 17.500C12.200 11.500 15.500 9 20 9s7.800 2.500 7.800 8.500c0 6.500-3.300 10.500-7.800 10.500s-7.800-4-7.800-10.500z"
        fill={shade}
      />
      <g fill={strands}>{front[hair]}</g>
      <g
        fill="var(--face)"
        className="origin-center [transform-box:fill-box] group-hover:animate-blink group-hover/face:animate-blink"
      >
        <circle cx="16.800" cy="18.800" r="1.150" />
        <circle cx="23.200" cy="18.800" r="1.150" />
      </g>
      {persona.sight === "weak" && (
        <g fill="none" stroke="var(--face)" strokeWidth="1">
          <circle cx="16.800" cy="18.800" r="2.900" />
          <circle cx="23.200" cy="18.800" r="2.900" />
          <path d="M19.700 18.500h.6" />
        </g>
      )}
      <g fill="none" stroke="var(--face)" strokeWidth="1.300" strokeLinecap="round">
        <path
          d={mouth}
          className={status ? "" : "transition-opacity duration-150 group-hover/face:opacity-0"}
        />
        {!status && (
          <path
            d={smile}
            className="opacity-0 transition-opacity duration-150 group-hover/face:opacity-100"
          />
        )}
      </g>
    </svg>
  );
}
