// Test helpers: answer like the Claude Messages API and read what the server sent.
export const isClaude = (url) =>
  new URL(String(url)).hostname === "api.anthropic.com";
export const claudeReply = (value, stop_reason = "end_turn") =>
  Response.json({
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "claude-haiku-5-5",
    content: [
      { type: "text", text: typeof value === "string" ? value : JSON.stringify(value) },
    ],
    stop_reason,
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
  });
export function claudeRequest(options) {
  const body = JSON.parse(options.body);
  const text = body.messages[0].content;
  let input = text;
  try {
    input = JSON.parse(text);
  } catch {
    /* plain-text input */
  }
  return { ...body, text, input };
}
