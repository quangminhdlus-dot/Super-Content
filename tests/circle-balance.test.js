import { test } from "node:test";
import assert from "node:assert/strict";
import { circleOf, setCircle, circleBalance } from "../src/model.js";
import { topicNotes } from "../src/research/weekly-ui.js";
const idea = (i, circle, extra = {}) => ({
  id: `v${i}`,
  created_at: `2026-12-${String(i).padStart(2, "0")}T00:00:00Z`,
  notes: circle ? `Ghi chú\nVòng: ${circle === "core" ? "Vòng lõi" : "Vòng lân cận"}` : "Ghi chú",
  ...extra,
});
test("circle tag lives in one notes line and can be changed or removed without touching other text", () => {
  const v = idea(1, null);
  assert.equal(circleOf(v), null);
  const core = setCircle(v, "core");
  assert.equal(core.notes, "Ghi chú\nVòng: Vòng lõi");
  const adj = setCircle(core, "adjacent");
  assert.equal(circleOf(adj), "adjacent");
  assert.equal(adj.notes.match(/Vòng:/g).length, 1);
  assert.equal(setCircle(adj, "").notes, "Ghi chú");
});
test("balance uses the 20 newest live ideas and says how many of the short circle bring it back to target", () => {
  const list = [
    ...Array.from({ length: 10 }, (_, i) => idea(i + 1, "adjacent")),
    ...Array.from({ length: 10 }, (_, i) => idea(i + 11, "core")),
    idea(25, null),
    idea(26, "adjacent", { deleted_at: "2026-12-27T00:00:00Z" }),
  ];
  const b = circleBalance(list, 70);
  assert.equal(b.total, 20);
  assert.equal(b.untagged, 1);
  assert.equal(b.core, 10);
  assert.equal(b.adjacent, 9);
  assert.equal(b.corePct, 53);
  assert.deepEqual(b.need, { circle: "core", count: 11 });
  // 21 core of 30 tagged is exactly 70%.
  assert.equal((10 + 11) / (19 + 11) >= 0.7, true);
  const heavy = circleBalance(
    Array.from({ length: 10 }, (_, i) => idea(i + 1, "core")),
    70,
  );
  assert.deepEqual(heavy.need, { circle: "adjacent", count: 5 });
  assert.equal(circleBalance([idea(1, "core"), idea(2, "core"), idea(3, "core"), idea(4, "core"), idea(5, "core"), idea(6, "core"), idea(7, "core"), idea(8, "adjacent"), idea(9, "adjacent"), idea(10, "adjacent")], 70).need, null);
});
test("a weekly topic passes the circle most of its videos belong to into the idea notes", () => {
  const v = (circle) => ({
    youtube_id: "abc12345678",
    data: { title: "T", channel: "C", views: 1, url: "https://www.youtube.com/watch?v=abc12345678" },
    analysis: { circle },
  });
  const notes = topicNotes({ title: "Chủ đề", why: "" }, [v("adjacent"), v("core"), v("adjacent")]);
  assert.equal(circleOf({ notes }), "adjacent");
  assert.equal(circleOf({ notes: topicNotes({ title: "x" }, [v(null)]) }), null);
});
