import type { Persona } from "./types";

type Kind = Omit<Persona, "name" | "age"> & { ages: [number, number] };

const kinds: Kind[] = [
  {
    about: "In a hurry between meetings. Skims headings and buttons and rarely reads paragraphs.",
    device: "laptop",
    sight: "sharp",
    hands: "mouse",
    line: "fast",
    english: "fluent",
    temper: "hurried",
    steps: 12,
    ages: [27, 45],
  },
  {
    about: "On the bus with one thumb free and weak signal.",
    device: "phone",
    sight: "sharp",
    hands: "touch",
    line: "slow",
    english: "fluent",
    temper: "hurried",
    steps: 14,
    ages: [18, 34],
  },
  {
    about: "Reading glasses are in the other room. Struggles with small or pale text.",
    device: "laptop",
    sight: "weak",
    hands: "mouse",
    line: "fast",
    english: "fluent",
    temper: "patient",
    steps: 18,
    ages: [58, 78],
  },
  {
    about: "Has a wrist injury and moves around with the keyboard only.",
    device: "laptop",
    sight: "sharp",
    hands: "keyboard",
    line: "fast",
    english: "fluent",
    temper: "patient",
    steps: 18,
    ages: [24, 55],
  },
  {
    about: "Learned English at school and gets lost with idioms and clever wording.",
    device: "phone",
    sight: "sharp",
    hands: "touch",
    line: "fast",
    english: "basic",
    temper: "patient",
    steps: 18,
    ages: [22, 60],
  },
  {
    about:
      "Has been overcharged online before. Wants the full price and the rules before giving any details.",
    device: "laptop",
    sight: "sharp",
    hands: "mouse",
    line: "fast",
    english: "fluent",
    temper: "careful",
    steps: 16,
    ages: [30, 62],
  },
  {
    about: "Old small phone. Uses few apps and worries about pressing the wrong thing.",
    device: "small phone",
    sight: "weak",
    hands: "touch",
    line: "slow",
    english: "basic",
    temper: "careful",
    steps: 16,
    ages: [50, 74],
  },
  {
    about: "Student comparing a few sites at once. Leaves as soon as something is annoying.",
    device: "phone",
    sight: "sharp",
    hands: "touch",
    line: "fast",
    english: "fluent",
    temper: "hurried",
    steps: 12,
    ages: [18, 24],
  },
  {
    about: "Works with computers all day and expects things to behave the usual way.",
    device: "laptop",
    sight: "sharp",
    hands: "mouse",
    line: "fast",
    english: "fluent",
    temper: "patient",
    steps: 18,
    ages: [25, 44],
  },
  {
    about: "Careful with personal details. Asks why each one is needed.",
    device: "phone",
    sight: "sharp",
    hands: "touch",
    line: "fast",
    english: "fluent",
    temper: "careful",
    steps: 16,
    ages: [28, 57],
  },
];

const names =
  "Amina,Tomas,Grace,Bilal,Mei,Yusuf,Ingrid,Kofi,Priya,Mateo,Hana,Omar,Lucia,Dmitri,Zainab,Owen,Fatou,Ravi,Elena,Sami,Noor,Jonas,Adaeze,Hugo,Leila,Kenji,Sofia,Imran,Freya,Tariq,Chloe,Ayaan,Marta,Kwame,Nadia,Felix,Rukhsana,Pablo,Yuki,Asad,Beatriz,Stefan,Maryam,Liam,Thandi,Arjun,Greta,Hamza,Rosa,Viktor".split(
    ",",
  );

export function makeCrowd(size: number, seed = 7): Persona[] {
  let state = seed;
  const random = () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
  return Array.from({ length: size }, (_, i) => {
    const { ages, ...kind } = kinds[i % kinds.length];
    return {
      ...kind,
      name: names[(i * 7 + Math.floor(i / names.length)) % names.length],
      age: ages[0] + Math.floor(random() * (ages[1] - ages[0] + 1)),
      steps: kind.steps + (i < kinds.length ? 0 : Math.floor(random() * 5) - 2),
    };
  });
}
