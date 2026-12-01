#!/usr/bin/env python3
"""Import Colab-rendered 3D 8-direction walk sheets into the game.

Usage:
  python3 tools/blender-assets/import_3d_characters.py chibikko-blender-3d-characters.zip

- Extracts only `*_sheet.png` files + their manifest entries (entries that carry `sheet` metadata).
- Validates RGBA, transparency and exact `cols*frameWidth x rows*frameHeight` dimensions.
- Merges into public/assets/sprites/manifest.json while preserving `basePath` (./assets/sprites)
  and all existing map / HQ / UI sprites.
"""
from __future__ import annotations

import io
import json
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

REPO = Path(__file__).resolve().parents[2]
SPRITES = REPO / "public" / "assets" / "sprites"
MANIFEST = SPRITES / "manifest.json"


def calibrate_entry(entry: dict, im: Image.Image, sh: dict) -> dict:
    """Fit feet anchor + display size to the visible body inside padded 3D frames.

    `displayWidth/Height` from the Blender spec describe the *visible* character size
    (same as the tight-cropped PR #8 sprites), so scale them up by the padding ratio.
    """
    fw, fh = sh["frameWidth"], sh["frameHeight"]
    top, bottom = fh, 0
    for f in range(sh["cols"]):
        bb = im.crop((f * fw, 0, (f + 1) * fw, fh)).getchannel("A").point(lambda a: 255 if a > 20 else 0).getbbox()
        if bb:
            top, bottom = min(top, bb[1]), max(bottom, bb[3])
    if bottom <= top:
        return entry
    e = dict(entry)
    base_w = e.pop("visibleWidth", e["displayWidth"])
    base_h = e.pop("visibleHeight", e["displayHeight"])
    scale = fh / (bottom - top)
    e["visibleWidth"], e["visibleHeight"] = base_w, base_h
    e["displayHeight"] = round(base_h * scale)
    e["displayWidth"] = round(e["displayHeight"] * fw / fh)
    e["anchorY"] = round(min(0.98, (bottom - 1) / fh), 3)
    return e


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    zf = zipfile.ZipFile(sys.argv[1])
    names = set(zf.namelist())
    if "manifest.json" not in names:
        print("[ERR] manifest.json missing in ZIP")
        return 1
    src_manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
    repo_manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    base_path = repo_manifest.get("basePath", "./assets/sprites")

    imported: dict[str, dict] = {}
    errors: list[str] = []
    for cid, entry in src_manifest.get("sprites", {}).items():
        sh = entry.get("sheet")
        if not sh:
            continue
        path = entry["path"]
        if path not in names:
            errors.append(f"{cid}: {path} not in ZIP")
            continue
        data = zf.read(path)
        im = Image.open(io.BytesIO(data))
        exp = (sh["cols"] * sh["frameWidth"], sh["rows"] * sh["frameHeight"])
        if im.size != exp:
            errors.append(f"{cid}: size {im.size} != expected {exp}")
            continue
        im = im.convert("RGBA")
        lo, hi = im.getchannel("A").getextrema()
        if hi == 0:
            errors.append(f"{cid}: fully transparent (empty render)")
            continue
        if lo == 255:
            errors.append(f"{cid}: no transparency (background not removed)")
            continue
        out = SPRITES / path
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(data)
        entry = calibrate_entry(entry, im, sh)
        imported[cid] = entry
        print(f"[OK] {cid}: {path} {im.size} anchorY={entry['anchorY']} disp={entry['displayWidth']}x{entry['displayHeight']}")

    if errors:
        print("[WARN] Skipped:\n  " + "\n  ".join(errors))
    if not imported:
        print("[ERR] Nothing imported")
        return 1

    now_iso = datetime.now(timezone.utc).isoformat()
    repo_manifest.setdefault("sprites", {}).update(imported)
    repo_manifest["basePath"] = base_path
    repo_manifest["generatedAt"] = now_iso
    src_info = src_manifest.get("sources", {}).get("blender_3d_characters", {})
    repo_manifest.setdefault("sources", {})["blender_3d_characters"] = {
        "count": len(imported),
        "updatedAt": now_iso,
        "blenderVersion": src_info.get("blenderVersion", "4.2.3 LTS"),
    }
    MANIFEST.write_text(json.dumps(repo_manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[DONE] Imported {len(imported)} 3D character sheets -> {MANIFEST.relative_to(REPO)}")
    return 0 if not errors else 3


if __name__ == "__main__":
    raise SystemExit(main())
