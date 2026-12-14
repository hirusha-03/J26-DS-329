// Builds the PWA PNG icons from public/icon.svg.  Run: node scripts/make-icons.mjs
// The glyph sits inside the central 60%, so the same artwork is safe as a maskable icon.
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const svg = await readFile(path.join(root, "public/icon.svg"));
const out = path.join(root, "public/icons");
await mkdir(out, { recursive: true });

const sizes = [
  ["icon-192.png", 192],
  ["icon-512.png", 512],
  ["icon-maskable-192.png", 192],
  ["icon-maskable-512.png", 512],
  ["apple-touch-icon.png", 180],
];
for (const [name, size] of sizes) {
  await sharp(svg, { density: 384 }).resize(size, size).flatten({ background: "#1b4332" }).png().toFile(path.join(out, name));
  console.log("wrote", name);
}
