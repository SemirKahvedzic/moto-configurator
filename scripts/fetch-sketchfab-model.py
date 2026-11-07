"""Download a CC-licensed GLB from Sketchfab into public/models/<vehicle-id>/.

Usage:
    set SKETCHFAB_API_TOKEN=...   (PowerShell: $env:SKETCHFAB_API_TOKEN = "...")
    py scripts/fetch-sketchfab-model.py <model-uid> <vehicle-id>

Sketchfab's download API requires a (free) account token:
https://sketchfab.com/settings/password -> "API token". Only models whose
licence allows downloads (CC BY, CC BY-SA, CC0 …) can be fetched. The script
verifies the licence, downloads the GLB and writes MODEL-ATTRIBUTION.md next
to it; point `vehicle.model.url` at the downloaded file.
"""

from __future__ import annotations

import json
import os
import sys
import urllib.request
from pathlib import Path

ALLOWED = {"by", "by-sa", "cc0"}


def api(path: str, token: str) -> dict:
    req = urllib.request.Request(
        f"https://api.sketchfab.com/v3{path}",
        headers={"Authorization": f"Token {token}", "User-Agent": "CarConfigurator/0.1"},
    )
    with urllib.request.urlopen(req) as response:
        return json.load(response)


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    uid, vehicle_id = sys.argv[1], sys.argv[2]
    token = os.environ.get("SKETCHFAB_API_TOKEN")
    if not token:
        raise SystemExit("SKETCHFAB_API_TOKEN is not set. Create a free Sketchfab account and copy the API token from your settings.")

    model = api(f"/models/{uid}", token)
    licence = model.get("license") or {}
    slug = licence.get("slug", "")
    if slug not in ALLOWED:
        raise SystemExit(f"Model licence '{licence.get('label')}' does not allow reuse in this project (allowed: CC BY, CC BY-SA, CC0).")

    download = api(f"/models/{uid}/download", token)
    glb = download.get("glb")
    if not glb:
        raise SystemExit("This model has no GLB download.")

    out_dir = Path("public/models") / vehicle_id
    out_dir.mkdir(parents=True, exist_ok=True)
    target = out_dir / "vehicle.glb"
    with urllib.request.urlopen(urllib.request.Request(glb["url"], headers={"User-Agent": "CarConfigurator/0.1"})) as response:
        target.write_bytes(response.read())

    author = model["user"]["displayName"]
    profile = model["user"]["profileUrl"]
    md = [
        f"# 3D model attribution — {vehicle_id}",
        "",
        f"- **Model:** [{model['name']}]({model['viewerUrl']})",
        f"- **Author:** [{author}]({profile})",
        f"- **Licence:** [{licence.get('label')}]({licence.get('url')})",
        f"- **Faces:** {model.get('faceCount')}, **vertices:** {model.get('vertexCount')}",
        f"- **File:** `vehicle.glb` ({glb['size'] / 1_000_000:.1f} MB)",
        "",
        "Fan-made model used for demonstration only. Vehicle designs may be protected by the manufacturer's design rights; replace with licensed assets for production.",
        "",
    ]
    (out_dir / "MODEL-ATTRIBUTION.md").write_text("\n".join(md), encoding="utf-8")
    print(f"Saved {target} ({glb['size'] / 1_000_000:.1f} MB) — {model['name']} by {author}, {licence.get('label')}")
    print("Now add to the vehicle definition:")
    print(json.dumps({"url": f"/models/{vehicle_id}/vehicle.glb", "attribution": {"title": model["name"], "author": author, "license": licence.get("label"), "sourceUrl": model["viewerUrl"]}}, indent=2))


if __name__ == "__main__":
    main()
