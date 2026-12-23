type Params = { text: { format: { schema: { properties: Record<string, unknown> } } }; input: { content: { type: string; text?: string }[] }[] };

export const fake = {
  calls: 0,
  delay: 0,
  tokens: { input: 1000, output: 100 },
  broken: false,
  choose: (screen: string, n: number): { action: string; ref: number | null; text: string | null } => {
    const lines = screen.split("\n").filter((l) => /^\[\d+\]/.test(l));
    const pick = (re: RegExp) => lines.find((l) => re.test(l));
    const ref = (l?: string) => (l ? Number(l.match(/^\[(\d+)\]/)![1]) : null);
    const field = pick(/field: Full name \(now: \)/) ?? pick(/field: Address \(now: \)/) ?? pick(/field: Phone \(now: \)/);
    if (field) return { action: "type", ref: ref(field), text: /Phone/.test(field) ? "+92 300 1234567" : /Address/.test(field) ? "12 Canal Road" : "Amina Khan" };
    const go = pick(/Place order/) ?? pick(/Continue/) ?? pick(/Go to basket/) ?? pick(/: Add( to basket)?$/) ?? pick(/Begin the journey|Shop mango boxes/);
    return go ? { action: "click", ref: ref(go), text: null } : { action: n > 3 ? "leave" : "scroll_down", ref: null, text: null };
  },
};

export async function create(params: Params) {
  fake.calls++;
  if (fake.delay) await new Promise((done) => setTimeout(done, fake.delay));
  const keys = Object.keys(params.text.format.schema.properties);
  const content = params.input[0].content.find((c) => c.type === "input_text")?.text ?? "";
  const usage = { input_tokens: fake.tokens.input, output_tokens: fake.tokens.output, input_tokens_details: { cached_tokens: 0 } };
  if (fake.broken) return { usage, output_text: "not json" };
  if (keys.includes("reached")) return { usage, output_text: JSON.stringify({ reached: /Your order is placed/.test(content), evidence: "checked" }) };
  if (keys.includes("issues")) return { usage, output_text: JSON.stringify({ issues: [] }) };
  const n = (content.match(/^\d+\. On /gm) ?? []).length + 1;
  const choice = fake.choose(content, n);
  return { usage, output_text: JSON.stringify({ thought: "I look at the screen", snag: null, patience: 4, ...choice }) };
}
