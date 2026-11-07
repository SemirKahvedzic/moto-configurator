"""Render a vehicle's 3D model into a complete image set (every option
combination x every camera) using the app's own WebGL viewer.

Usage:
    npm run dev -- --port 3400          (or point baseUrl at any running instance)
    py scripts/render-model-set.py scripts/render-sets/<vehicle>.json [--skip-existing] [--set N ...] [--camera ID ...] [--base-url URL]

`--skip-existing` leaves frames whose output already exists untouched, so a new
set (e.g. interior cameras) can be added to a manifest without re-rendering
the rest. `--set N` (0-based index into the manifest's `sets`, repeatable)
renders only those sets, e.g. the exterior set after a body/lighting change.
`--camera ID` (repeatable) renders only those cameras of the selected sets, e.g.
the rear views after a change that is invisible from the front. `--base-url`
overrides the manifest's `baseUrl` (e.g. a production `next start` on another port).

The JSON manifest lists the option groups/IDs to combine, the camera IDs
(which must exist in `model3d.cameraPresets`), an optional `model` (URL of an
alternative GLB for that set), optional `query` (extra render-tool parameters for the
set, e.g. a showroom's car layer) and the output template, e.g.
`public/renders/<vehicle>/{paint}/{mirror-caps}/{rear-fascia}/{camera}.webp`. The vehicle's cameras
then use the same template as `imageTemplate`, so every thumbnail is rendered
in the selected colour. Requires `pip install playwright` + Chromium; WebP
conversion uses the `sharp` package bundled with Next.js via scripts/to-webp.mjs.
"""

from __future__ import annotations

import itertools
import json
import subprocess
import sys
import urllib.parse
from pathlib import Path

from playwright.sync_api import sync_playwright


def main() -> None:
    args = sys.argv[2:]
    skip_existing = "--skip-existing" in args
    only_sets = {int(args[i + 1]) for i, arg in enumerate(args) if arg == "--set"}
    only_cameras = {args[i + 1] for i, arg in enumerate(args) if arg == "--camera"}
    manifest = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    base_url = next((args[i + 1] for i, arg in enumerate(args) if arg == "--base-url"), manifest["baseUrl"]).rstrip("/")
    width, height = int(manifest.get("width", 1600)), int(manifest.get("height", 900))
    # Either a flat set (groups + cameras + output) or several sets (e.g. exterior and interior cameras
    # combining different option groups); each set has its own output template.
    sets = manifest.get("sets") or [{"groups": manifest["groups"], "cameras": manifest["cameras"], "output": manifest["output"]}]
    if only_sets:
        sets = [render_set for index, render_set in enumerate(sets) if index in only_sets]
    plan: list[tuple[dict[str, str], dict[str, str], str, str]] = []
    for render_set in sets:
        groups: dict[str, list[str]] = render_set["groups"]
        group_ids = list(groups)
        combos = [dict(zip(group_ids, combo)) for combo in itertools.product(*(groups[g] for g in group_ids))]
        for selections in combos:
            for camera in render_set["cameras"]:
                if only_cameras and camera not in only_cameras:
                    continue
                if skip_existing and Path(render_set["output"].format(camera=camera, **selections)).exists():
                    continue
                # A set may render an alternative GLB (e.g. a cabin that only exists for the interior cameras).
                # `query`: extra render-tool parameters for the whole set, e.g. a showroom's car layer
                # (`{"backdrop": "garage", "layer": "car"}`).
                extra = {**({"model": render_set["model"]} if render_set.get("model") else {}), **render_set.get("query", {})}
                plan.append((selections, extra, camera, render_set["output"]))
    total = len(plan)
    print(f"Rendering {total} images for {manifest['vehicleId']} …")

    pngs: list[tuple[Path, Path]] = []
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        # Generous margins keep the Next.js dev indicator (fixed bottom-left) outside the captured stage.
        page = browser.new_page(viewport={"width": width + 400, "height": height + 240}, device_scale_factor=1)
        done = 0
        loaded = False
        for selections, extra, camera, output in plan:
            query = {"vehicle": manifest["vehicleId"], "camera": camera, "w": width, "h": height, **selections, **extra}
            encoded = urllib.parse.urlencode(query)
            # After the first full load, navigate client-side through the Next.js app router so the (large)
            # GLB stays in the loader cache and each frame only re-colours and re-frames the model.
            if loaded and page.evaluate("() => Boolean(window.next && window.next.router)"):
                page.evaluate("(url) => window.next.router.push(url)", f"/tools/render?{encoded}")
            else:
                page.goto(f"{base_url}/tools/render?{encoded}", wait_until="networkidle", timeout=180_000)
                loaded = True
            page.wait_for_selector(f'[data-testid="render-stage"][data-ready="true"][data-request="{encoded}"]', timeout=180_000)
            page.wait_for_timeout(150)
            target = Path(output.format(camera=camera, **selections))
            target.parent.mkdir(parents=True, exist_ok=True)
            png = target.with_suffix(".png")
            page.locator('[data-testid="render-stage"]').screenshot(path=str(png), omit_background=True)
            pngs.append((png, target))
            done += 1
            print(f"  [{done}/{total}] {target}")
        browser.close()

    if any(target.suffix == ".webp" for _png, target in pngs):
        print("Converting to WebP …")
        # Batches keep the command line under the Windows limit for large image sets.
        for start in range(0, len(pngs), 100):
            batch = pngs[start : start + 100]
            subprocess.run(["node", "scripts/to-webp.mjs", *[str(png) for png, _ in batch]], check=True)
            for png, _target in batch:
                png.unlink(missing_ok=True)
        # 320 px companions for the camera strip and the viewer's instant preview.
        roots = sorted({render_set["output"].split("{")[0].rstrip("/") for render_set in sets})
        subprocess.run(["node", "scripts/make-thumbs.mjs", *roots], check=True)
    print("Done.")


if __name__ == "__main__":
    main()
