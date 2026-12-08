import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import {
  createVoiceService,
  validateAudio,
  createVoiceLimiter,
} from "../server/voice.js";
import { createResearchServer } from "../server/index.js";
import {
  insertVoiceText,
  MAX_AUDIO_BYTES,
  recordingType,
} from "../shared/voice.js";

const webm = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);
const mp4 = Buffer.from([0, 0, 0, 20, ...Buffer.from("ftypisom")]);
test("preserves real WebM/MP4 containers, model names, Vietnamese hints and private editing", async () => {
  const calls = [];
  const service = createVoiceService({
    key: "test-only",
    fetcher: async (url, options) => {
      calls.push({ url, options });
      return Response.json(
        url.endsWith("transcriptions")
          ? { text: "ừ tôi muốn giữ luận điểm này" }
          : {
              status: "completed",
              output: [
                {
                  content: [
                    {
                      type: "output_text",
                      text: "Tôi muốn giữ luận điểm này.",
                    },
                  ],
                },
              ],
            },
      );
    },
  });
  for (const [bytes, type, filename] of [
    [webm, "audio/webm;codecs=opus", "recording.webm"],
    [mp4, "audio/mp4", "recording.m4a"],
  ]) {
    const result = await service.transcribe(bytes, type);
    const body = calls.at(-1).options.body;
    assert.equal(body.get("file").name, filename);
    assert.deepEqual(Buffer.from(await body.get("file").arrayBuffer()), bytes);
    assert.equal(body.get("model"), "gpt-transcribe");
    assert.equal(body.get("languages[]"), "vi");
    assert.equal(result.original, "ừ tôi muốn giữ luận điểm này");
  }
  await service.polish("ừ tôi muốn giữ luận điểm này");
  const edit = JSON.parse(calls.at(-1).options.body);
  assert.equal(edit.model, "gpt-6.1-terra");
  assert.equal(edit.store, false);
  assert.match(edit.instructions, /Không tự sáng tác/);
  assert.equal(edit.tools, undefined);
});
test("suggests one concise Vietnamese title from a spoken idea without adding claims", async () => {
  const calls = [];
  const service = createVoiceService({
    key: "test-only",
    fetcher: async (url, options) => {
      calls.push({ url, options });
      return Response.json({
        status: "completed",
        output: [{ content: [{ type: "output_text", text: "  “Thành công đòi hỏi nỗ lực bền bỉ”  " }] }],
      });
    },
  });
  const titleResult = await service.suggestTitle("Tôi muốn chia sẻ rằng thành công là quá trình cần nỗ lực.");
  assert.equal(titleResult.title, "Thành công đòi hỏi nỗ lực bền bỉ");
  assert.deepEqual(titleResult.alternatives, []);
  assert.equal(titleResult.research.status, "unavailable");
  const input = JSON.parse(calls[0].options.body);
  assert.equal(input.model, "gpt-6.1-terra");
  assert.equal(input.store, false);
  assert.match(input.instructions, /Cấm bịa/);
});

test("creates three distinct curiosity titles with formula and no invented YouTube evidence", async () => {
  const service = createVoiceService({
    key: "test-only",
    fetcher: async () => Response.json({
      status: "completed",
      output: [{ content: [{ type: "output_text", text: JSON.stringify({
        title: "Vì sao càng bận rộn, bạn càng dễ đánh mất mục tiêu?",
        alternatives: [
          "Cái giá thầm lặng của việc sống không có định hướng",
          "Bạn có đang nhầm bận rộn với tiến bộ?",
        ],
        framework: "Câu hỏi trái kỳ vọng",
        explanation: "Đặt hai điều tưởng đi cùng nhau vào thế đối lập.",
      }) }] }],
    }),
  });
  const result = await service.suggestTitle("Tôi muốn nói về chuyện nhiều người bận rộn mà vẫn không có mục tiêu rõ ràng.");
  assert.equal(result.alternatives.length, 2);
  assert.match(result.title, /^Vì sao/);
  assert.equal(result.framework, "Câu hỏi trái kỳ vọng");
  assert.equal(result.research.status, "unavailable");
  assert.deepEqual(result.research.examples, []);
});

test("private idea titles use the full transcript and never send a search to YouTube", async () => {
  const input = "Tôi muốn bắt đầu bằng một ví dụ khá dài. Mục tiêu thật sự là lập lịch hỏi thăm khách hàng.";
  const calls = [];
  const service = createVoiceService({ key: "test-only", youtubeKey: "configured", fetcher: async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    return Response.json({ status: "completed", output: [{ content: [{ type: "output_text", text: "Lập lịch hỏi thăm khách hàng" }] }] });
  } });
  assert.deepEqual(await service.suggestIdeaTitle(input), { title: "Lập lịch hỏi thăm khách hàng", purpose: "idea" });
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/responses$/);
  assert.equal(calls[0].body.input, input);
  assert.equal(calls[0].body.store, false);
  assert.equal(calls[0].body.tools, undefined);
});

test("roadmap boundaries preserve the full transcript and ambiguous boundaries require review", async () => {
  const original = "Đầu tiên nghiên cứu thị trường. Sau đó xây dựng sản phẩm.";
  const phases = [{ title: "Nghiên cứu thị trường", note: "Đầu tiên nghiên cứu thị trường." }, { title: "Xây dựng sản phẩm", note: "Sau đó xây dựng sản phẩm." }];
  const boundaries = [{ title: phases[0].title, start: "Đầu tiên nghiên cứu" }, { title: phases[1].title, start: "Sau đó xây dựng" }];
  const draft = { status: "ready", phases: boundaries };
  const service = createVoiceService({ key: "test-only", fetcher: async (_url, options) => {
    const payload = JSON.parse(options.body);
    assert.equal(payload.input, original);
    if (!payload.text) return Response.json({ status: "completed", output: [{ content: [{ type: "output_text", text: "“Lộ trình sản phẩm”" }] }] });
    assert.equal(payload.text.format.strict, true);
    return Response.json({ status: "completed", output: [{ content: [{ type: "output_text", text: JSON.stringify(draft) }] }] });
  } });
  assert.deepEqual(await service.extractRoadmap(original), { purpose: "roadmap", status: "ready", intent: "append", phases });
  draft.status = "review";
  assert.equal((await service.extractRoadmap(original)).status, "review");
  draft.status = "ready";
  draft.phases = boundaries.slice(1);
  assert.equal((await service.extractRoadmap(original)).status, "review");
  draft.phases = [{ title: "Bịa", start: "Nội dung không có trong bản chép" }];
  assert.deepEqual(await service.extractRoadmap(original), { purpose: "roadmap", status: "review", intent: "append", phases: [{ title: "Lộ trình sản phẩm", note: original }] });
  draft.phases = [];
  assert.deepEqual((await service.extractRoadmap(original)).phases, [{ title: "Lộ trình sản phẩm", note: original }]);
});

test("roadmap anchors tolerate case, punctuation and a missing spoken lead-in", async () => {
  const original = "Ừm, anh muốn nói là: đầu tiên, nghiên cứu thị trường. Sau đó xây dựng sản phẩm!";
  const draft = { status: "ready", phases: [{ title: "Nghiên cứu thị trường", start: "Đầu tiên nghiên cứu" }, { title: "Xây dựng sản phẩm", start: "sau đó, xây dựng" }] };
  const service = createVoiceService({ key: "test-only", fetcher: async () =>
    Response.json({ status: "completed", output: [{ content: [{ type: "output_text", text: JSON.stringify(draft) }] }] }) });
  assert.deepEqual(await service.extractRoadmap(original), { purpose: "roadmap", status: "review", intent: "append", phases: [
    { title: "Nghiên cứu thị trường", note: "Ừm, anh muốn nói là: đầu tiên, nghiên cứu thị trường." },
    { title: "Xây dựng sản phẩm", note: "Sau đó xây dựng sản phẩm!" },
  ] });
  draft.phases[0].start = "ừm anh muốn nói là đầu tiên";
  assert.equal((await service.extractRoadmap(original)).status, "ready");
});

test("rejects mislabeled, empty and oversized audio; exposes no provider diagnostics", async () => {
  for (const [bytes, type] of [
    [webm, "audio/mp4"],
    [Buffer.alloc(0), "audio/webm"],
    [Buffer.alloc(MAX_AUDIO_BYTES + 1), "audio/webm"],
    [webm, "text/html"],
  ])
    assert.throws(() => validateAudio(bytes, type));
  const service = createVoiceService({
    key: "test-only",
    fetcher: async () =>
      new Response("secret upstream diagnostics", { status: 401 }),
  });
  await assert.rejects(
    service.transcribe(webm, "audio/webm"),
    (err) => err.code === "VOICE_API" && !err.message.includes("secret"),
  );
  await assert.rejects(
    createVoiceService().transcribe(webm, "audio/webm"),
    (err) => err.code === "VOICE_CONFIG",
  );
  await assert.rejects(service.polish(""));
});
test("selects Safari MP4 and inserts without deleting selected content", () => {
  assert.equal(
    recordingType({ isTypeSupported: (type) => type === "audio/mp4" }),
    "audio/mp4",
  );
  assert.deepEqual(insertVoiceText("Trước sau", "mới", 6), {
    value: "Trước mới sau",
    cursor: 10,
  });
  assert.deepEqual(insertVoiceText("", "mới", 0), { value: "mới", cursor: 3 });
});
test("rejects changed quotations and incomplete edits, verifies model access without inference", async () => {
  const service = createVoiceService({
    key: "test-only",
    fetcher: async (url) =>
      url.includes("/models/")
        ? new Response(null, { status: 200 })
        : Response.json({
            status: "completed",
            output: [
              { content: [{ type: "output_text", text: 'Tôi nói "mới".' }] },
            ],
          }),
  });
  await assert.rejects(
    service.polish('Tôi nói "cũ".'),
    (err) => err.code === "VOICE_QUOTES",
  );
  assert.deepEqual(await service.verifyModels(), {
    configured: true,
    transcription: true,
    editing: true,
  });
  assert.deepEqual(await createVoiceService().verifyModels(), {
    configured: false,
    transcription: false,
    editing: false,
  });
});
test("authenticated-user quotas bound concurrent and hourly use", () => {
  const reserve = createVoiceLimiter();
  const a = reserve("a", "transcribe"),
    b = reserve("a", "polish");
  assert.throws(
    () => reserve("a", "transcribe"),
    (err) => err.status === 429,
  );
  a();
  b();
  for (let i = 1; i < 30; i++) reserve("a", "transcribe")();
  assert.throws(() => reserve("a", "transcribe"));
  reserve("b", "transcribe")();
});
test("voice HTTP routes enforce CORS, verified auth and size limits before AI", async (t) => {
  let calls = 0;
  const server = createResearchServer({
    allowedOrigins: ["https://app.example"],
    authenticate: async (token) => (token === "valid" ? { id: "a" } : null),
    voice: {
      transcribe: async (bytes, type) => {
        validateAudio(bytes, type);
        calls++;
        return { original: "Xin chào" };
      },
      polish: async (original) => {
        calls++;
        return { polished: original + "." };
      },
      suggestTitle: async () => {
        calls++;
        return { title: "Tiêu đề gợi ý" };
      },
      suggestIdeaTitle: async original => {
        assert.equal(original, "Xin chào");
        calls++;
        return { title: "Tiêu đề riêng tư", purpose: "idea" };
      },
    },
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const base = `http://127.0.0.1:${server.address().port}/api/voice`;
  const headers = {
    authorization: "Bearer valid",
    origin: "https://app.example",
    "content-type": "audio/webm;codecs=opus",
  };
  assert.equal(
    (
      await fetch(base + "/transcribe", {
        method: "POST",
        headers: { ...headers, authorization: "" },
        body: webm,
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await fetch(base + "/transcribe", {
        method: "POST",
        headers: { ...headers, authorization: "Bearer forged" },
        body: webm,
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await fetch(base + "/transcribe", {
        method: "POST",
        headers: { ...headers, origin: "https://evil.example" },
        body: webm,
      })
    ).status,
    403,
  );
  const result = await fetch(base + "/transcribe", {
    method: "POST",
    headers,
    body: webm,
  });
  assert.equal(result.headers.get("cache-control"), "no-store");
  assert.deepEqual(await result.json(), { original: "Xin chào" });
  const polish = await fetch(base + "/polish", {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ original: "Xin chào" }),
  });
  assert.deepEqual(await polish.json(), { polished: "Xin chào." });
  const title = await fetch(base + "/title", {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ original: "Xin chào" }),
  });
  assert.deepEqual(await title.json(), { title: "Tiêu đề gợi ý" });
  const idea = await fetch(base + "/title", {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ original: "Xin chào", purpose: "idea" }),
  });
  assert.deepEqual(await idea.json(), { title: "Tiêu đề riêng tư", purpose: "idea" });
  assert.equal(
    (
      await fetch(base + "/transcribe", {
        method: "POST",
        headers,
        body: Buffer.alloc(MAX_AUDIO_BYTES + 1),
      })
    ).status,
    413,
  );
  assert.equal(calls, 4);
});
