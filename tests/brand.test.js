import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync("src/styles.css", "utf8");
const svg = readFileSync("public/icons/icon.svg", "utf8");
const script = readFileSync("scripts/generate-icons.mjs", "utf8");
const html = readFileSync("index.html", "utf8");
const manifest = JSON.parse(
  readFileSync("public/manifest.webmanifest", "utf8"),
);

test("editorial palette is shared by controls and all iOS/PWA icon sources", () => {
  assert.match(css, /--accent:\s*#c2410c;/);
  assert.match(css, /--accent-ink:\s*#ffffff;/);
  assert.match(css, /--accent-readable:\s*#a8380a;/);
  assert.match(svg, /fill="#C2410C"/);
  assert.match(svg, /fill="#FFFFFF"/);
  assert.match(script, /const ACCENT = \[194, 65, 12\]/);
  assert.match(script, /insidePlayTriangle\(sx, sy\)/);
  assert.match(html, /apple-touch-icon\.png\?v=bien-tap-20261212/);
  assert.ok(
    manifest.icons.every((icon) => icon.src.includes("?v=bien-tap-20261212")),
  );
  assert.doesNotMatch(css + svg + script, /#0866ff|#65a7ff|\[8, 102, 255\]/i);
});
