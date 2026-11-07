// Converts PNG renders to WebP next to the source file (same basename).
// Usage: node scripts/to-webp.mjs <file.png> [...more]
import sharp from "sharp";
import { basename } from "node:path";

const files = process.argv.slice(2);
for (const file of files) {
  const target = file.replace(/\.png$/i, ".webp");
  await sharp(file).webp({ quality: 84, alphaQuality: 90, effort: 5 }).toFile(target);
  process.stdout.write(`  ${basename(target)}\n`);
}
