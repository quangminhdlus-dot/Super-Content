import Anthropic from "@anthropic-ai/sdk";
// One place for "ask a model, get JSON back", so OpenAI and Claude can be swapped
// (anh chốt 13/12/2026: so thử Claude trên cùng bộ video trước khi đổi hẳn).
// Keys stay on the server (Render); nothing here reaches the browser.
export const CLAUDE_MODELS = {
  // Title ideas need judgment and creativity: the strongest model.
  smart: "claude-opus-5-5",
  // Sorting many titles into circles and grouping topics: the fast, cheap model.
  fast: "claude-haiku-5-5",
};
// USD per million tokens (input, output), Claude API price list cached 03/11/2026.
const PRICE = {
  "claude-opus-5-5": [4, 20],
  "claude-haiku-5-5": [0.1, 0.5],
  "gpt-4.1-mini": [0.4, 1.6],
};
export function aiFrom(config = {}, extra = {}) {
  const claude =
    config.aiProvider === "claude" && config.anthropicKey ? true : false;
  return {
    provider: claude ? "claude" : config.openaiKey ? "openai" : null,
    openaiKey: config.openaiKey,
    openaiModel: config.openaiModel || "gpt-4.1-mini",
    anthropicKey: config.anthropicKey,
    fetcher: config.fetcher || fetch,
    signal: config.signal,
    usage: [],
    ...extra,
  };
}
export function usageCost(usage = []) {
  let dollars = 0;
  for (const u of usage) {
    const [i, o] = PRICE[u.model] || [0, 0];
    dollars += (u.input * i + u.output * o) / 1e6;
  }
  return Math.round(dollars * 10000) / 10000;
}
const withTimeout = (signal, ms) =>
  signal
    ? AbortSignal.any([signal, AbortSignal.timeout(ms)])
    : AbortSignal.timeout(ms);
// Returns the parsed JSON object, or throws (callers keep the rule-based result on failure).
export async function askJSON(
  ai,
  {
    system,
    input,
    schema,
    name,
    maxTokens = 1200,
    tier = "smart",
    timeout = 20000,
  },
) {
  // A server step has a fixed time. When the step's AI time is nearly used up, fail fast:
  // every caller keeps its rule-based result, so the step ends instead of timing out whole.
  if (ai.deadline) {
    const left = ai.deadline - Date.now();
    if (left < 1500) throw new Error("AI_STEP_BUDGET");
    timeout = Math.min(timeout, left);
  }
  if (ai.provider === "claude") {
    const client = new Anthropic({
      apiKey: ai.anthropicKey,
      fetch: ai.fetcher,
      maxRetries: 1,
      timeout,
    });
    const model = CLAUDE_MODELS[tier] || CLAUDE_MODELS.smart;
    const response = await client.messages.create(
      {
        model,
        // Thinking is always on for these models; leave room for it before the answer.
        max_tokens: maxTokens + 4000,
        system,
        messages: [{ role: "user", content: input }],
        output_config: {
          effort: tier === "smart" ? "medium" : "low",
          format: { type: "json_schema", schema },
        },
      },
      { signal: withTimeout(ai.signal, timeout) },
    );
    ai.usage?.push({
      model,
      input: response.usage?.input_tokens || 0,
      output: response.usage?.output_tokens || 0,
    });
    if (response.stop_reason === "refusal") throw new Error("AI_REFUSAL");
    const text = response.content.find((b) => b.type === "text")?.text;
    return JSON.parse(text);
  }
  if (ai.provider !== "openai") throw new Error("AI_NOT_CONFIGURED");
  const response = await ai.fetcher("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${ai.openaiKey}`,
      "Content-Type": "application/json",
    },
    signal: withTimeout(ai.signal, timeout),
    body: JSON.stringify({
      model: ai.openaiModel,
      max_output_tokens: maxTokens,
      instructions: system,
      input,
      text: { format: { type: "json_schema", name, strict: true, schema } },
    }),
  });
  if (!response.ok) throw new Error("AI_API");
  const body = await response.json();
  ai.usage?.push({
    model: ai.openaiModel,
    input: body.usage?.input_tokens || 0,
    output: body.usage?.output_tokens || 0,
  });
  const text = body.output
    ?.flatMap((o) => o.content || [])
    .find((x) => x.type === "output_text")?.text;
  return JSON.parse(text);
}
