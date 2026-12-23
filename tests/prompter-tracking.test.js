import assert from "node:assert/strict";
import { test } from "node:test";
function expect(actual) {
  return {
    toBe: (expected) => assert.equal(actual, expected),
    toMatchObject: (expected) => {
      for (const [key, value] of Object.entries(expected))
        assert.equal(actual[key], value, key);
    },
    toBeGreaterThan: (expected) => assert(actual > expected),
  };
}
import { prepareScript, ScriptGuide } from "../src/prompter-guide.ts";
function segmentScript(text) {
  return [...text.matchAll(/[^\n.!?。]+(?:[.!?。]+|$)/gm)].map((m, id) => ({
    id,
    text: m[0].trim(),
    start: m.index,
    end: m.index + m[0].length,
  }));
}
const text =
  "Thành công không bắt đầu từ may mắn. Nó được xây dựng từ những quyết định nhỏ mỗi ngày. Kỷ luật chính là cầu nối giữa mục tiêu và kết quả. Nếu muốn thay đổi tương lai, hãy thay đổi hành động hôm nay. Học cách lắng nghe để thấu hiểu người khác. Sức khỏe được vun đắp bằng vận động và giấc ngủ.";
const segments = segmentScript(text),
  script = prepareScript(segments),
  range = { first: 0, last: 5 };
const run = (guide, text, now = 1000, semantic, scope = range, final = true) =>
  guide.evaluate(text, final, script, { now, range: scope, semantic });
test("1. Đọc liên tục bình thường", () => {
  const g = new ScriptGuide();
  segments.forEach((s, i) =>
    expect(run(g, s.text, 1000 + i * 500)).toMatchObject({
      accepted: true,
      index: i,
    }),
  );
});
test("2. Câu 1 → câu 3 và theo tiếp câu 4", () => {
  const g = new ScriptGuide();
  run(g, segments[0].text);
  expect(run(g, segments[2].text, 1400)).toMatchObject({
    accepted: true,
    index: 2,
  });
  expect(run(g, segments[3].text, 1800)).toMatchObject({
    accepted: true,
    index: 3,
  });
});
test("3. Câu 1 → câu 4; bỏ nhiều câu đang hiển thị", () => {
  const g = new ScriptGuide();
  run(g, segments[0].text);
  expect(run(g, segments[3].text, 1400)).toMatchObject({
    accepted: true,
    index: 3,
  });
  expect(run(g, segments[5].text, 1800)).toMatchObject({
    accepted: true,
    index: 5,
  });
  const outside = new ScriptGuide();
  expect(
    run(outside, segments[5].text, 2000, undefined, { first: 0, last: 2 })
      .accepted,
  ).toBe(false);
});
test("4. Đầu → cuối cùng câu, bỏ phần giữa", () => {
  const s = prepareScript(
    segmentScript(
      "Muốn thay đổi cuộc đời, trước hết chúng ta cần thay đổi cách suy nghĩ, cách đưa ra quyết định, cách tổ chức thời gian và đặc biệt là cách hành động mỗi ngày.",
    ),
  );
  const g = new ScriptGuide();
  const a = g.evaluate("Muốn thay đổi cuộc đời", false, s, {
    now: 1000,
    range: { first: 0, last: 0 },
  });
  const b = g.evaluate("đặc biệt là cách hành động mỗi ngày", false, s, {
    now: 1500,
    range: { first: 0, last: 0 },
  });
  expect(a.accepted).toBe(true);
  expect(b.accepted).toBe(true);
  expect(b.progress).toBeGreaterThan(0.95);
  expect(b.progress).toBeGreaterThan(a.progress);
});
test("5. Đầu câu 1 → đầu câu 2, kể cả ASR tích lũy", () => {
  const g = new ScriptGuide();
  run(g, "Thành công không bắt đầu");
  expect(run(g, "Nó được xây dựng từ những quyết định", 1500)).toMatchObject({
    accepted: true,
    index: 1,
  });
  const rolling = new ScriptGuide();
  run(rolling, segments[0].text);
  expect(
    run(
      rolling,
      segments[0].text + " Nó được xây dựng từ những quyết định",
      1800,
    ),
  ).toMatchObject({ accepted: true, index: 1 });
});
test("6. Diễn đạt lại: chính sách kết hợp ngữ nghĩa có sẵn, không tải mô hình", () => {
  const g = new ScriptGuide();
  const spoken =
    "Muốn thay đổi ngày mai thì mình phải làm khác đi ngay từ hôm nay";
  expect(
    run(g, spoken, 1000, {
      0: 0.31,
      1: 0.35,
      2: 0.36,
      3: 0.88,
      4: 0.25,
      5: 0.22,
    }),
  ).toMatchObject({ accepted: true, index: 3, source: "meaning" });
  const weak = new ScriptGuide();
  expect(
    run(weak, spoken, 1000, {
      0: 0.71,
      1: 0.7,
      2: 0.69,
      3: 0.72,
      4: 0.25,
      5: 0.22,
    }).accepted,
  ).toBe(false);
});
test("7. Hai câu tương tự: giữ vị trí, chờ từ phân biệt", () => {
  const s = prepareScript(
    segmentScript(
      "Kỷ luật giúp chúng ta phát triển trong công việc. Một chủ đề khác về thiên nhiên. Kỷ luật giúp chúng ta phát triển trong học tập.",
    ),
  );
  const g = new ScriptGuide(),
    o = { now: 1000, range: { first: 0, last: 2 } };
  expect(
    g.evaluate("Kỷ luật giúp chúng ta phát triển", true, s, o).accepted,
  ).toBe(false);
  expect(g.position).toBe(0);
  expect(
    g.evaluate("phát triển trong học tập", true, s, { ...o, now: 1500 }),
  ).toMatchObject({ accepted: true, index: 2 });
  const duplicate = prepareScript(
    segmentScript(
      "Chúng ta học để trưởng thành. Chủ đề tiếp theo rất khác. Chúng ta học để trưởng thành.",
    ),
  );
  expect(
    new ScriptGuide().evaluate(
      "Chúng ta học để trưởng thành",
      true,
      duplicate,
      o,
    ).accepted,
  ).toBe(false);
});
test("8. Ngoài kịch bản và cụm chung không nhảy kể cả semantic cao", () => {
  const g = new ScriptGuide();
  for (const t of [
    "Chiếc xe màu tím đang đậu ngoài sân",
    "và điều quan trọng",
    "quan trọng là",
    "chúng ta cần",
    "như tôi đã nói",
  ]) {
    expect(run(g, t).accepted).toBe(false);
    expect(
      run(g, t, 1500, {
        3: t.startsWith("Chiếc") ? 0.2 : 0.98,
        0: 0.2,
        1: 0.1,
        2: 0.1,
      }).accepted,
    ).toBe(false);
    expect(g.position).toBe(0);
  }
});
test("9. Quay lại đoạn còn hiển thị, không chờ cửa sổ cũ", () => {
  const g = new ScriptGuide();
  run(g, segments[3].text);
  expect(run(g, segments[0].text, 1100)).toMatchObject({
    accepted: true,
    index: 0,
  });
  expect(run(g, segments[2].text, 1200)).toMatchObject({
    accepted: true,
    index: 2,
  });
  expect(
    run(g, segments[0].text, 1300, undefined, { first: 2, last: 5 }).accepted,
  ).toBe(false);
});
test("10. Seek thủ công xóa lịch sử; bám tiếp trong vùng mới", () => {
  const g = new ScriptGuide();
  run(g, segments[0].text);
  g.reset(4);
  expect(
    run(g, segments[5].text, 1100, undefined, { first: 3, last: 5 }),
  ).toMatchObject({ accepted: true, index: 5 });
  g.reset(0);
  expect(run(g, segments[0].text, 1200)).toMatchObject({
    accepted: true,
    index: 0,
  });
});
