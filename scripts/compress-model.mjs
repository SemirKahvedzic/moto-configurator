// Builds the GLB served to the web viewer for a vehicle:
//   public/models/<id>/vehicle-source.glb   (the model as delivered, e.g. a Sketchfab / Blender glTF export; stays local)
// -> public/models/<id>/vehicle.glb          (Draco geometry + WebP textures; committed and deployed)
// Usage: npm run model:compress -- <vehicle-id>
// Only geometry and textures are compressed (no material/mesh merging), so the material names the
// configurator recolours (paintMaterials, colorGroups, …) stay intact.
import { spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";

const id = process.argv[2];
if (!id || id.startsWith("--")) {
  console.error("Usage: npm run model:compress -- <vehicle-id>");
  process.exit(1);
}
const dir = `public/models/${id}`;
const source = `${dir}/vehicle-source.glb`;
if (!existsSync(source)) {
  console.error(`Missing ${source}: copy the delivered GLB there first`);
  process.exit(1);
}

function run(args) {
  const result = spawnSync("npx", ["gltf-transform", ...args], { stdio: "inherit", shell: process.platform === "win32" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const draco = `${dir}/vehicle-draco.tmp.glb`;
run(["draco", source, draco]);
run(["webp", draco, `${dir}/vehicle.glb`]);
rmSync(draco, { force: true });
console.log(`Wrote ${dir}/vehicle.glb`);
