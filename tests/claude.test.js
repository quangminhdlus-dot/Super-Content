import { test } from "node:test";
import assert from "node:assert/strict";
import { askClaude } from "../server/claude.js";
import { claudeReply, claudeRequest } from "./claude-mock.js";

test("Claude calls send the key only as a header, ask for JSON by schema and are never retried", async () => {
  const calls = [];
  const schema = {
    type: "object",
    properties: { angle: { type: "string" } },
    required: ["angle"],
    additionalProperties: false,
  };
  const result = await askClaude({
    key: "server-secret",
    system: "Hệ thống",
    input: { title: "Video" },
    schema,
    fetcher: async (url, options) => {
      calls.push({ url, options });
      return claudeReply({ angle: "Góc riêng" });
    },
  });
  assert.deepEqual(result, { angle: "Góc riêng" });
  const request = claudeRequest(calls[0].options);
  assert.equal(request.model, "claude-haiku-5-5");
  assert.deepEqual(request.output_config.format, { type: "json_schema", schema });
  assert.equal(request.output_config.effort, "low");
  assert.equal(request.input.title, "Video");
  assert.ok(!calls[0].options.body.includes("server-secret"));
  let failures = 0;
  await assert.rejects(
    askClaude({
      key: "k",
      input: "x",
      fetcher: async () => {
        failures++;
        return new Response("secret upstream diagnostics", { status: 500 });
      },
    }),
    (err) => err.code === "CLAUDE_API" && !err.message.includes("secret"),
  );
  assert.equal(failures, 1);
});

test("refusals, cut-off answers, invalid JSON and a missing key are reported, not guessed", async () => {
  const run = (reply, extra = {}) =>
    askClaude({ key: "k", input: "x", fetcher: async () => reply, ...extra });
  await assert.rejects(run(claudeReply("", "refusal")), (e) => e.code === "CLAUDE_REFUSAL");
  await assert.rejects(run(claudeReply("Một nửa", "max_tokens")), (e) => e.code === "CLAUDE_INCOMPLETE");
  await assert.rejects(
    run(claudeReply("không phải JSON"), { schema: { type: "object" } }),
    (e) => e.code === "CLAUDE_FORMAT",
  );
  await assert.rejects(run(Response.json({}, { status: 429 })), (e) => e.code === "CLAUDE_QUOTA");
  await assert.rejects(askClaude({ input: "x" }), (e) => e.code === "CLAUDE_NOT_CONFIGURED");
});
