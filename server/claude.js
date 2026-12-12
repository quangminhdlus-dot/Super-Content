// Every Claude call in Super Content goes through here. The key stays on the server.
// Speech-to-text and the Super Day-only voice commands stay on OpenAI (Claude has no audio input).
import Anthropic from "@anthropic-ai/sdk";

export const CLAUDE_FAST = process.env.CLAUDE_FAST_MODEL || "claude-haiku-5-5";
export const CLAUDE_DEEP = process.env.CLAUDE_DEEP_MODEL || "claude-opus-5-5";

export class ClaudeError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

/**
 * One request, one answer. With `schema`, Claude must answer with JSON matching it
 * (structured outputs) and the parsed object is returned; otherwise the plain text.
 * Never retried automatically, so a failed call is never billed twice.
 */
export async function askClaude({
  key,
  model = CLAUDE_FAST,
  system,
  input,
  schema,
  effort = "low",
  maxTokens = 4000,
  timeoutMs = 45000,
  fetcher = fetch,
  signal,
}) {
  if (!key) throw new ClaudeError("CLAUDE_NOT_CONFIGURED", 503);
  const client = new Anthropic({ apiKey: key, fetch: fetcher, maxRetries: 0 });
  const limit = AbortSignal.timeout(timeoutMs);
  let message;
  try {
    message = await client.messages.create(
      {
        model,
        max_tokens: maxTokens,
        system,
        messages: [
          {
            role: "user",
            content: typeof input === "string" ? input : JSON.stringify(input),
          },
        ],
        output_config: {
          effort,
          ...(schema ? { format: { type: "json_schema", schema } } : {}),
        },
      },
      { signal: signal ? AbortSignal.any([signal, limit]) : limit },
    );
  } catch (error) {
    // Never forward provider bodies: they may echo the input.
    if (error?.status === 429) throw new ClaudeError("CLAUDE_QUOTA", 429);
    if ([400, 404].includes(error?.status))
      throw new ClaudeError("CLAUDE_MODEL", 502);
    if (error?.status) throw new ClaudeError("CLAUDE_API", 502);
    throw new ClaudeError("CLAUDE_NETWORK", 503);
  }
  if (message?.stop_reason === "refusal")
    throw new ClaudeError("CLAUDE_REFUSAL", 502);
  if (message?.stop_reason !== "end_turn")
    throw new ClaudeError("CLAUDE_INCOMPLETE", 502);
  const text = (message.content || [])
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("")
    .trim();
  if (!schema) {
    if (!text) throw new ClaudeError("CLAUDE_EMPTY", 502);
    return text;
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new ClaudeError("CLAUDE_FORMAT", 502);
  }
}
