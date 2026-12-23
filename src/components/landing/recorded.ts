import type { Persona } from "@/lib/types";
import { makeCrowd } from "@/lib/personas";

export const ten = makeCrowd(10);
const person = (name: string) => ten.find((p) => p.name === name) as Persona;

export const jonas = person("Jonas");

export type Area = { x: number; y: number; w: number; h: number };
export type Moment = {
  image: string;
  page: string;
  thought: string;
  did: string;
  kind: "press" | "back" | "leave";
  patience: number;
  snag?: string;
  pressed?: Area;
  blocked?: Area[];
  view: [number, number];
};

export const moments: Moment[] = [
  {
    image: "jonas-1",
    page: "/",
    patience: 5,
    kind: "press",
    did: "Pressed “Begin the journey”",
    thought: "I'll start the journey to order mangoes.",
    pressed: { x: 234, y: 277.3, w: 183.2, h: 46 },
    view: [200, 20],
  },
  {
    image: "jonas-2",
    page: "/boxes",
    patience: 3,
    kind: "press",
    did: "Pressed “Delivery areas”",
    thought: "I can't reach either Add button, so I'll check delivery areas first.",
    snag: "Both Add buttons are unreachable with my keyboard.",
    pressed: { x: 1114.5, y: 18.3, w: 107.3, h: 25.5 },
    blocked: [
      { x: 948.9, y: 193.8, w: 76.1, h: 46 },
      { x: 948.9, y: 337.8, w: 76.1, h: 46 },
    ],
    view: [560, 0],
  },
  {
    image: "jonas-3",
    page: "/delivery",
    patience: 2,
    kind: "back",
    did: "Went back",
    thought: "The delivery page is missing. I'll go back and see if there's another way to order.",
    snag: "Delivery areas opened a 404 Page not found.",
    view: [0, 0],
  },
  {
    image: "jonas-2",
    page: "/boxes",
    patience: 2,
    kind: "press",
    did: "Pressed the ◫ icon",
    thought: "I'll check the icon in case it offers another way to order.",
    pressed: { x: 1245.8, y: 18.3, w: 10.3, h: 25.5 },
    view: [560, 0],
  },
  {
    image: "jonas-4",
    page: "/basket",
    patience: 1,
    kind: "leave",
    did: "Gave up",
    thought: "The basket is empty, and I can't add a box with my keyboard. I'll give up here.",
    view: [200, 0],
  },
];

export const goal = "Order one box of mangoes to be delivered to your home.";

export const stops = ["Front page", "Boxes", "Basket", "Details", "Ordered"];
const column: Record<string, number> = { f: 0, d: 0, b: 1, k: 2, t: 3, p: 4 };

const walks: Record<string, { path: string; after: number; words: string }> = {
  Amina: { path: "fbbkttttttt", after: 11, words: "I don’t have time to guess." },
  Kofi: { path: "fbbbkttttttttt", after: 11, words: "I’m not spending more time guessing." },
  Zainab: { path: "fbbktttttttttttp", after: 11, words: "" },
  Jonas: { path: "fb", after: 11, words: "I can’t select either box with my keyboard." },
  Freya: { path: "fbbbkttttttttttttt", after: 11, words: "Ran out of time" },
  Felix: { path: "fdfbbkt", after: 13, words: "I’m not comfortable continuing." },
  Maryam: { path: "fdf", after: 12, words: "I cannot see how to order." },
  Viktor: { path: "fbbbkttttttt", after: 11, words: "Ran out of time" },
  Ingrid: { path: "fbbktttttttttttp", after: 11, words: "" },
  Dmitri: { path: "fdfbbbbktt", after: 11, words: "I don’t want to share my address." },
};

function trail(path: string) {
  const at = [...path].map((step) => column[step]);
  return at.map((stop, i) => {
    let from = i;
    let to = i;
    while (from > 0 && at[from - 1] === stop) from--;
    while (to < at.length - 1 && at[to + 1] === stop) to++;
    return (stop + (i - from + 1) / (to - from + 2)) / stops.length;
  });
}

export const walkers = ten.map((who) => {
  const { path, after, words } = walks[who.name];
  return {
    who,
    trail: trail(path),
    reached: path.endsWith("p"),
    stop: column[path.at(-1)!],
    steps: path.length,
    after,
    words,
  };
});

export const longest = Math.max(...walkers.map((w) => w.steps));

export const problems = [
  {
    title: "Form errors don’t identify what needs fixing",
    page: "/details",
    hit: 6,
    left: 3,
    fix: "Replace “Invalid input” with a message beside each invalid field that says what to correct.",
    said: [
      {
        who: person("Amina"),
        step: 9,
        words: "Maybe it doesn’t like the spaces in my number. I’ll remove them.",
      },
      {
        who: person("Ingrid"),
        step: 9,
        words: "Maybe it doesn’t accept spaces in the phone number. I’ll try without them.",
      },
    ],
  },
  {
    title: "Delivery charges aren’t shown before personal details",
    page: "/details",
    hit: 2,
    left: 2,
    fix: "Offer a delivery area and fee check before asking for a full address or phone number.",
    said: [
      {
        who: person("Felix"),
        step: 7,
        words:
          "They want my address and phone before showing delivery costs or confirming they deliver to me.",
      },
      {
        who: person("Dmitri"),
        step: 10,
        words:
          "I don’t want to share my address and phone before knowing if they deliver to me and what delivery costs.",
      },
    ],
  },
  {
    title: "Placing an order gives no immediate feedback",
    page: "/details",
    hit: 3,
    left: 1,
    fix: "Show a status as soon as visitors submit, then update it to confirm success or explain what to do if submission fails.",
    said: [
      {
        who: person("Freya"),
        step: 18,
        words: "I pressed Place order, but nothing happened. I will wait a little.",
      },
      {
        who: person("Zainab"),
        step: 14,
        words: "Nothing happened. I’ll wait a moment to see if the order goes through.",
      },
    ],
  },
  {
    title: "Add buttons are unreachable by keyboard",
    page: "/boxes",
    hit: 1,
    left: 1,
    fix: "Use native buttons for both Add controls so visitors can reach them with Tab and activate them with Enter or Space.",
    said: [
      {
        who: person("Jonas"),
        step: 2,
        words: "I can’t select either box with my keyboard, so I can’t place an order.",
      },
    ],
  },
  {
    title: "Privacy notice button is hard to read",
    page: "/",
    hit: 1,
    left: 1,
    fix: "Use a larger, higher-contrast label on the privacy notice button.",
    said: [
      {
        who: person("Maryam"),
        step: 3,
        words: "I cannot see how to order, and I cannot read that small button. I will leave.",
      },
    ],
  },
];
