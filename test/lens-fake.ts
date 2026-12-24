type Params = {
  instructions?: string;
  text: { format: { schema: { properties: Record<string, unknown> } } };
  input: { content: { type: string; text?: string }[] }[];
};

export const fake = {
  calls: 0,
  delay: 0,
  tokens: { input: 1000, output: 100 },
  broken: false,
  choose: (
    screen: string,
    n: number,
  ): { action: string; ref: number | null; text: string | null } => {
    const lines = screen.split("\n").filter((l) => /^\[\d+\]/.test(l));
    const pick = (re: RegExp) => lines.find((l) => re.test(l));
    const ref = (l?: string) => (l ? Number(l.match(/^\[(\d+)\]/)![1]) : null);
    const field =
      pick(/field: Full name \(now: \)/) ??
      pick(/field: Address \(now: \)/) ??
      pick(/field: Phone \(now: \)/);
    if (field)
      return {
        action: "type",
        ref: ref(field),
        text: /Phone/.test(field)
          ? "+92 300 1234567"
          : /Address/.test(field)
            ? "12 Canal Road"
            : "Amina Khan",
      };
    const go =
      pick(/Place order/) ??
      pick(/Continue/) ??
      pick(/Go to basket/) ??
      pick(/: Add( to basket)?$/) ??
      pick(/Begin the journey|Shop mango boxes/);
    return go
      ? { action: "click", ref: ref(go), text: null }
      : { action: n > 3 ? "leave" : "scroll_down", ref: null, text: null };
  },
};

export async function create(params: Params) {
  fake.calls++;
  if (fake.delay) await new Promise((done) => setTimeout(done, fake.delay));
  const keys = Object.keys(params.text.format.schema.properties);
  const content = params.input[0].content.find((c) => c.type === "input_text")?.text ?? "";
  const usage = {
    input_tokens: fake.tokens.input,
    output_tokens: fake.tokens.output,
    input_tokens_details: { cached_tokens: 0 },
  };
  if (fake.broken) return { usage, output_text: "not json" };
  const goal = "Add a box and open the basket.";
  if (keys.includes("issues") && content.includes(goal)) {
    return {
      usage,
      output_text: JSON.stringify({
        issues: [
          {
            title: "Add is out of keyboard reach",
            why: "Tab skips both Add controls.",
            fix: "Use a native button for Add.",
            snags: ["s1"],
          },
        ],
      }),
    };
  }
  if (keys.includes("outcome") && content.includes(goal)) {
    return {
      usage,
      output_text: JSON.stringify({
        outcome: content.includes('On "Basket') ? "completed" : "unmet",
        evidence: "The basket opened with a box inside.",
      }),
    };
  }
  if (params.instructions?.includes(goal)) {
    const add = content.match(/^\[(\d+)\].*: Add( UNREACHABLE)?$/m);
    const basket = content.match(/^\[(\d+)\].*: ◫$/m);
    const tried = content.includes('You did: click "Add"');
    const blocked = !!add?.[2];
    const ref = tried ? basket?.[1] : add?.[1];
    const action = content.includes(": Continue")
      ? "finished"
      : !ref || (blocked && tried)
        ? "leave"
        : "click";
    const snag =
      blocked && !tried ? { kind: "blocked", what: "Tab skips both Add buttons." } : null;
    return {
      usage,
      output_text: JSON.stringify({
        action,
        ref: action === "click" ? Number(ref) : null,
        text: null,
        patience: 3,
        snag,
        thought: blocked
          ? "I cannot reach Add with the keyboard."
          : "I want to see my box in the basket.",
      }),
    };
  }
  if (keys.includes("outcome"))
    return {
      usage,
      output_text: JSON.stringify({
        outcome: /Your order is placed/.test(content)
          ? "completed"
          : content.includes('finished "Place order"')
            ? "ready"
            : "unmet",
        evidence: "checked",
      }),
    };
  if (keys.includes("issues")) return { usage, output_text: JSON.stringify({ issues: [] }) };
  const n = (content.match(/^\d+\. On /gm) ?? []).length + 1;
  const choice = fake.choose(content, n);
  return {
    usage,
    output_text: JSON.stringify({
      thought: "I look at the screen",
      snag: null,
      patience: 4,
      ...choice,
    }),
  };
}
