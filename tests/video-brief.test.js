// "Phân tích video này": bản chép lời từ tiện ích + bình luận qua YouTube API + AI, lưu 30 ngày
// cùng dòng video (SQL 009), Lưu vào Kho ý tưởng, Không đáng làm (lượt tuần bỏ qua).
import test from "node:test";
import assert from "node:assert/strict";
import { createResearchServer } from "../server/index.js";
import { extensionToken } from "../server/extension.js";
import {
  analyzeVideo,
  briefStore,
  decideVideo,
  parseAnalyzeInput,
  transcriptText,
  TRANSCRIPT_CHARS,
} from "../server/video-brief.js";
import { personalRepository } from "../server/personal-repository.js";
import { createStage } from "./helpers/weekly-rehearsal.js";

import { VIDEO, fakeYouTube, fakeAI } from "./helpers/brief-fakes.js";

test("đầu vào: bỏ đoạn hỏng, giữ mốc giây; bản chép lời dài được lấy mẫu đều từ đầu đến cuối", () => {
  const input = parseAnalyzeInput({
    id: VIDEO,
    transcript: [
      { t: 0, text: "Hello" },
      { t: "x", text: "bad" },
      { t: 5, text: "" },
      { t: 12.7, text: "world\u0000" },
    ],
  });
  assert.deepEqual(input.transcript, [
    { t: 0, text: "Hello" },
    { t: 12, text: "world" },
  ]);
  assert.throws(() => parseAnalyzeInput({ id: "bad" }), /mã video/);
  const long = Array.from({ length: 5000 }, (_, i) => ({
    t: i * 3,
    text: `câu số ${i} `.repeat(4),
  }));
  const { text, sampled } = transcriptText(long);
  assert.equal(sampled, true);
  assert.ok(text.length <= TRANSCRIPT_CHARS);
  assert.match(text, /^\[0:00\]/);
  assert.match(text.split("\n").at(-1), /^\[4:09:\d\d\]/); // still reaches the end of a 4-hour talk
});

test("phân tích: đọc số liệu, bình luận, gọi AI một lần, lưu 30 ngày, lần sau dùng bản đã lưu", async () => {
  const stage = await createStage({ followed: 1, unknown: 1, home: 0 });
  const youtube = fakeYouTube(),
    prompts = [],
    store = briefStore(stage.admin, stage.userId);
  const transcript = [
    { t: 0, text: "There are only two areas in the brain." },
    { t: 42, text: "Failure is an event, quitting is a decision." },
  ];
  const brief = await analyzeVideo(
    { youtube, ai: fakeAI(prompts), store, profile: null },
    { id: VIDEO, transcript },
  );
  assert.equal(prompts.length, 1);
  assert.match(prompts[0].input, /\[0:42\] Failure is an event/);
  assert.match(prompts[0].input, /I quit law at 34/);
  assert.match(prompts[0].input, /↳ Same here/);
  assert.deepEqual(youtube.calls, [
    "videos",
    "channels",
    "commentThreads:1",
    "commentThreads:p2",
  ]);
  assert.equal(brief.summary[1].t, 1535, "mốc giờ không vượt quá độ dài video");
  assert.equal(brief.debates[0].share_a, 100);
  assert.equal(brief.video.subscribers, 49000);
  assert.deepEqual(brief.sources, { transcript: "full", comments: 2 });
  assert.ok(brief.cost_usd > 0);
  const row = (
    await stage.db.query(
      "select surfaces, seen_count, brief->'champion'->>'fit' as fit from super_content.content_home_inbox",
    )
  ).rows[0];
  assert.deepEqual(row, { surfaces: ["analyze"], seen_count: 0, fit: "core" });
  const again = await analyzeVideo(
    { youtube, ai: fakeAI(prompts), store, profile: null },
    { id: VIDEO, transcript },
  );
  assert.equal(again.cached, true);
  assert.equal(prompts.length, 1, "không gọi AI lần hai");

  // Bình luận bị tắt: vẫn có nội dung chính.
  const off = await analyzeVideo(
    {
      youtube: fakeYouTube({ comments: false }),
      ai: fakeAI(),
      store,
      profile: null,
    },
    { id: "BBBBBBBBBB1", transcript: [] },
  );
  assert.deepEqual(off.sources, { transcript: "none", comments: 0 });
});

test("lựa chọn: Lưu vào Kho ý tưởng tạo một ý tưởng (không trùng), Không đáng làm thì lượt tuần bỏ qua", async () => {
  const stage = await createStage({ followed: 1, unknown: 1, home: 0 });
  const store = briefStore(stage.admin, stage.userId);
  await assert.rejects(
    decideVideo(store, { id: VIDEO, verdict: "save" }),
    /Phân tích video này trước/,
  );
  await analyzeVideo(
    { youtube: fakeYouTube(), ai: fakeAI(), store, profile: null },
    { id: VIDEO, transcript: [] },
  );
  const saved = await decideVideo(store, { id: VIDEO, verdict: "save" });
  assert.equal(saved.idea.existed, false);
  const again = await decideVideo(store, { id: VIDEO, verdict: "save" });
  assert.equal(again.idea.existed, true);
  const ideas = (
    await stage.db.query(
      "select title, stage, source_url, notes, revision from super_content.content_videos",
    )
  ).rows;
  assert.equal(ideas.length, 1);
  assert.equal(ideas[0].title, "Thất bại không giết bạn");
  assert.equal(ideas[0].stage, "ideas");
  assert.equal(ideas[0].source_url, `https://www.youtube.com/watch?v=${VIDEO}`);
  assert.match(ideas[0].notes, /^Nguồn: Dry Creek Wrangler School\n/);
  assert.match(ideas[0].notes, /\[0:42\] Thất bại là sự kiện/);

  await decideVideo(store, { id: VIDEO, verdict: "skip" });
  assert.deepEqual(
    await personalRepository(stage.admin, stage.userId).skippedVideos(),
    [VIDEO],
  );
  await assert.rejects(
    decideVideo(store, { id: VIDEO, verdict: "maybe" }),
    /không hợp lệ/,
  );
});

test("đường HTTP: tiện ích gọi analyze và decide bằng mã kết nối; mã sai bị từ chối", async () => {
  const stage = await createStage({ followed: 1, unknown: 1, home: 0 });
  const SECRET = "bi-mat";
  const server = createResearchServer({
    allowedOrigins: [],
    authenticate: async () => null,
    extension: {
      secret: SECRET,
      store: () => ({}),
      analyze: (userId, input) =>
        analyzeVideo(
          {
            youtube: fakeYouTube(),
            ai: fakeAI(),
            store: briefStore(stage.admin, userId),
            profile: null,
          },
          input,
        ),
      decide: (userId, input) =>
        decideVideo(briefStore(stage.admin, userId), input),
    },
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, token = extensionToken(SECRET, stage.userId)) =>
    fetch(`${base}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Extension ${token}`,
        "Content-Type": "application/json",
        Origin: "chrome-extension://abcdefghijklmnopabcdefghijklmnop",
      },
      body: JSON.stringify(body),
    });
  try {
    const bad = await post(
      "/api/extension/analyze",
      { id: VIDEO },
      "aaaaaaaaaa.bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    );
    assert.equal(bad.status, 401);
    const big = Array.from({ length: 5000 }, (_, i) => ({
      t: i,
      text: "x".repeat(60),
    }));
    const ok = await post("/api/extension/analyze", {
      id: VIDEO,
      transcript: big,
    });
    assert.equal(ok.status, 200, "bản chép lời hơn 256 KB vẫn được nhận");
    assert.equal((await ok.json()).champion.fit, "core");
    const decided = await post("/api/extension/decide", {
      id: VIDEO,
      verdict: "skip",
    });
    assert.deepEqual(await decided.json(), { verdict: "skip" });
  } finally {
    server.close();
  }
});
