// Checks WCAG contrast of every text/background pair the components use.
// Run: node frontend/ui/scripts/contrast.mjs   (exits 1 on any failure; used in CI)
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const css = readFileSync(path.join(here, "../src/tokens.css"), "utf8");
const color = Object.fromEntries([...css.matchAll(/--color-([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));

const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const hex = (v) => (v.startsWith("#") ? v : color[v]);

// [foreground, background, minimum]
const TEXT = 4.5, UI = 3;
const pairs = [
  ["ink", "canvas", TEXT], ["ink", "card", TEXT], ["ink", "inset", TEXT],
  ["ink-muted", "canvas", TEXT], ["ink-muted", "card", TEXT], ["ink-muted", "inset", TEXT],
  ["#ffffff", "brand-800", TEXT], ["#ffffff", "brand-900", TEXT], ["#ffffff", "brand-600", TEXT],
  ["nav-text", "brand-800", TEXT], ["nav-muted", "brand-800", TEXT],
  ["brand-800", "card", TEXT], ["brand-900", "card", TEXT], ["brand-900", "brand-100", TEXT],
  ["brand-800", "inset", TEXT], ["brand-600", "card", TEXT],
  ["vanilla-pod", "vanilla-cream", TEXT], ["brand-900", "vanilla-cream", TEXT],
  ["ok", "ok-soft", TEXT], ["warn", "warn-soft", TEXT], ["danger", "danger-soft", TEXT], ["info", "info-soft", TEXT],
  ["ok", "card", TEXT], ["warn", "card", TEXT], ["danger", "card", TEXT], ["info", "card", TEXT],
  ["ink", "danger-soft", TEXT],
  ["#ffffff", "ok", TEXT], ["#ffffff", "warn", TEXT], ["#ffffff", "danger", TEXT], ["#ffffff", "info", TEXT], ["#ffffff", "ink-muted", TEXT],
  ["line-strong", "card", UI], ["line-strong", "canvas", UI], ["info", "canvas", UI],
];

let failed = 0;
for (const [fg, bg, min] of pairs) {
  const a = hex(fg), b = hex(bg);
  if (!a || !b) { console.error(`missing token: ${!a ? fg : bg}`); failed++; continue; }
  const r = ratio(a, b);
  const ok = r >= min;
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${r.toFixed(2).padStart(5)}:1 (≥${min})  ${fg} on ${bg}`);
}
if (failed) { console.error(`\n${failed} pair(s) below the minimum`); process.exit(1); }
console.log(`\nall ${pairs.length} pairs pass`);
