// Creates small companions (<name>.thumb.webp, 320 px wide) for every render in a directory tree.
// They feed the camera strip and give the viewer an instant preview of a new colour while the
// full-size render downloads. Usage: node scripts/make-thumbs.mjs public/renders/<vehicle-id>
import sharp from "sharp";
import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";

const THUMB_WIDTH = 320;

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (/\.webp$/i.test(entry.name) && !/\.thumb\.webp$/i.test(entry.name)) yield path;
  }
}

const roots = process.argv.slice(2);
if (roots.length === 0) {
  console.error("Usage: node scripts/make-thumbs.mjs <renders-dir> [...more]");
  process.exit(1);
}
let made = 0;
let kept = 0;
for (const root of roots) {
  for await (const file of walk(root)) {
    const target = file.replace(/\.webp$/i, ".thumb.webp");
    const [source, existing] = await Promise.all([stat(file), stat(target).catch(() => null)]);
    if (existing && existing.mtimeMs >= source.mtimeMs) {
      kept += 1;
      continue;
    }
    await sharp(file).resize({ width: THUMB_WIDTH }).webp({ quality: 72, alphaQuality: 80, effort: 5 }).toFile(target);
    made += 1;
  }
}
console.log(`thumbnails: ${made} created, ${kept} up to date`);
