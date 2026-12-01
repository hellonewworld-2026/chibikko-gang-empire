#!/usr/bin/env python3
"""Blender 4.2 LTS batch generator for P7 Era 1 Primitive Facilities & Resource Nodes.

Run on Google Colab (GPU) via Cell 8 of chibikko_blender_colab.ipynb:
  blender -b --python tools/blender-assets/generate_era1_primitives.py -- \
    --out /content/output_era1_p7 \
    --merge-manifest public/assets/sprites/manifest.json \
    --samples 32
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import bpy
from mathutils import Euler, Vector

PRIMITIVE_SPECS: list[dict[str, Any]] = [
    {"id": "hq_era1", "path": "hq/hq_era1.png", "kind": "bonfire", "disp": (136, 122), "anchorY": 0.78},
    {"id": "facility_straw_tent", "path": "primitive/facility_straw_tent.png", "kind": "straw_tent", "disp": (82, 82), "anchorY": 0.84},
    {"id": "facility_branch_camp", "path": "primitive/facility_branch_camp.png", "kind": "branch_camp", "disp": (92, 86), "anchorY": 0.84},
    {"id": "facility_stone_quarry", "path": "primitive/facility_stone_quarry.png", "kind": "stone_quarry", "disp": (94, 86), "anchorY": 0.84},
    {"id": "facility_hunter_lodge", "path": "primitive/facility_hunter_lodge.png", "kind": "hunter_lodge", "disp": (96, 88), "anchorY": 0.84},
    {"id": "facility_cooking_hearth", "path": "primitive/facility_cooking_hearth.png", "kind": "cooking_hearth", "disp": (72, 68), "anchorY": 0.84},
    {"id": "facility_stone_workshop", "path": "primitive/facility_stone_workshop.png", "kind": "stone_workshop", "disp": (96, 84), "anchorY": 0.84},
    {"id": "facility_tannery", "path": "primitive/facility_tannery.png", "kind": "tannery", "disp": (94, 84), "anchorY": 0.84},
    {"id": "facility_watch_tower", "path": "primitive/facility_watch_tower.png", "kind": "watch_tower", "disp": (78, 96), "anchorY": 0.84},
    {"id": "facility_ancestral_totem", "path": "primitive/facility_ancestral_totem.png", "kind": "totem", "disp": (68, 98), "anchorY": 0.84},
    {"id": "node_fallen_branch", "path": "primitive/node_fallen_branch.png", "kind": "fallen_branch", "disp": (54, 46), "anchorY": 0.82},
    {"id": "node_stone_outcrop", "path": "primitive/node_stone_outcrop.png", "kind": "stone_outcrop", "disp": (64, 58), "anchorY": 0.82},
    {"id": "node_beast_den", "path": "primitive/node_beast_den.png", "kind": "beast_den", "disp": (72, 64), "anchorY": 0.82},
]


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--out", required=True)
    p.add_argument("--merge-manifest", default="")
    p.add_argument("--samples", type=int, default=32)
    p.add_argument("--size", type=int, default=256)
    return p.parse_args(argv)


def make_mat(name: str, rgb: tuple[float, float, float], rough: float = 0.55, emit: float = 0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    if emit > 0 and "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*rgb, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit
    return m


def add_prim(kind: str, loc, scale, rot=(0, 0, 0), mat=None):
    if kind == "cube":
        bpy.ops.mesh.primitive_cube_add(location=loc)
    elif kind == "cyl":
        bpy.ops.mesh.primitive_cylinder_add(vertices=16, location=loc)
    elif kind == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=16, location=loc)
    elif kind == "ico":
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, location=loc)
    else:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, location=loc)
    obj = bpy.context.active_object
    obj.scale = scale
    obj.rotation_euler = Euler(rot)
    if mat:
        obj.data.materials.append(mat)
    return obj


def build_asset(kind: str) -> None:
    m_wood = make_mat("wood", (0.42, 0.24, 0.11), 0.72)
    m_straw = make_mat("straw", (0.76, 0.62, 0.34), 0.85)
    m_stone = make_mat("stone", (0.46, 0.48, 0.52), 0.82)
    m_snow = make_mat("snow", (0.92, 0.96, 1.0), 0.55)
    m_fire = make_mat("fire", (1.0, 0.45, 0.08), 0.2, emit=4.0)
    m_fur = make_mat("fur", (0.50, 0.32, 0.17), 0.88)
    m_meat = make_mat("meat", (0.78, 0.22, 0.16), 0.42)

    if kind == "bonfire":
        for i in range(10):
            a = i * math.tau / 10
            add_prim("ico", (math.cos(a) * 1.1, math.sin(a) * 1.1, 0.22), (0.36, 0.32, 0.26), mat=m_stone)
        for i in range(5):
            a = i * math.tau / 5
            add_prim("cyl", (math.cos(a) * 0.3, math.sin(a) * 0.3, 0.32), (0.14, 0.14, 0.65), (0.5, 0.2, a), m_wood)
        add_prim("cone", (0, 0, 0.85), (0.45, 0.45, 0.85), mat=m_fire)
    elif kind == "straw_tent":
        add_prim("cone", (0, 0, 0.95), (1.05, 1.05, 1.05), mat=m_straw)
        add_prim("cone", (0, 0, 1.2), (0.7, 0.7, 0.5), mat=m_snow)
    elif kind == "branch_camp":
        for i in range(5):
            add_prim("cyl", (0, -0.4 + i * 0.2, 0.22 + (i % 2) * 0.15), (0.14, 0.14, 0.95), (0, math.pi / 2, 0.1), m_wood)
        add_prim("cyl", (-0.85, 0, 0.7), (0.08, 0.08, 0.85), (0.25, 0, 0), m_wood)
        add_prim("cyl", (0.85, 0, 0.7), (0.08, 0.08, 0.85), (0.25, 0, 0), m_wood)
    elif kind == "stone_quarry" or kind == "stone_outcrop":
        add_prim("ico", (0, 0, 0.6), (0.9, 0.85, 0.8), mat=m_stone)
        add_prim("ico", (-0.6, 0.3, 0.35), (0.55, 0.5, 0.45), mat=m_stone)
        add_prim("ico", (0.65, -0.25, 0.32), (0.5, 0.48, 0.42), mat=m_stone)
        add_prim("ico", (0, 0, 1.15), (0.55, 0.5, 0.22), mat=m_snow)
    elif kind == "hunter_lodge":
        add_prim("cube", (0, 0, 0.55), (1.0, 0.75, 0.55), mat=m_wood)
        add_prim("cube", (0, 0, 1.05), (1.05, 0.8, 0.16), mat=m_snow)
        add_prim("cube", (0.55, -0.78, 0.5), (0.26, 0.06, 0.35), mat=m_fur)
    elif kind == "cooking_hearth":
        for i in range(8):
            a = i * math.tau / 8
            add_prim("ico", (math.cos(a) * 0.75, math.sin(a) * 0.75, 0.18), (0.25, 0.22, 0.18), mat=m_stone)
        add_prim("cone", (0, 0, 0.45), (0.3, 0.3, 0.45), mat=m_fire)
        add_prim("sphere", (0, 0, 0.95), (0.35, 0.22, 0.22), mat=m_meat)
    elif kind == "stone_workshop":
        add_prim("cube", (0, 0, 0.42), (0.85, 0.55, 0.42), mat=m_stone)
        add_prim("cyl", (-0.7, -0.4, 0.2), (0.12, 0.12, 0.6), (0, math.pi / 2, 0.4), m_wood)
    elif kind == "tannery":
        for dx in (-0.55, 0.55):
            add_prim("cube", (dx, 0, 0.65), (0.45, 0.06, 0.55), (0.18, 0, 0.2), m_fur)
            add_prim("cyl", (dx - 0.45, 0, 0.65), (0.06, 0.06, 0.7), mat=m_wood)
            add_prim("cyl", (dx + 0.45, 0, 0.65), (0.06, 0.06, 0.7), mat=m_wood)
    elif kind == "watch_tower":
        for sx in (-0.5, 0.5):
            for sy in (-0.5, 0.5):
                add_prim("cyl", (sx, sy, 0.85), (0.09, 0.09, 0.95), mat=m_wood)
        add_prim("cube", (0, 0, 1.45), (0.72, 0.72, 0.24), mat=m_wood)
        add_prim("ico", (0.75, -0.45, 0.24), (0.32, 0.3, 0.26), mat=m_stone)
    elif kind == "totem":
        add_prim("cyl", (0, 0, 1.05), (0.32, 0.32, 1.1), mat=m_wood)
        add_prim("cube", (0, 0, 1.55), (0.95, 0.14, 0.18), mat=m_wood)
        add_prim("sphere", (-0.12, -0.3, 1.6), (0.07, 0.07, 0.07), mat=m_fire)
        add_prim("sphere", (0.12, -0.3, 1.6), (0.07, 0.07, 0.07), mat=m_fire)
    elif kind == "fallen_branch":
        for i in range(4):
            add_prim("cyl", (0, -0.25 + i * 0.16, 0.15 + (i % 2) * 0.12), (0.12, 0.12, 0.8), (0, math.pi / 2, 0.15), m_wood)
    else:  # beast_den
        add_prim("ico", (0, 0.1, 0.55), (1.05, 0.9, 0.7), mat=m_stone)
        add_prim("ico", (0, 0.1, 1.0), (0.85, 0.7, 0.25), mat=m_snow)


def setup_scene(samples: int, size: int) -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 3.4
    cam = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = Vector((4.2, -4.2, 4.4))
    direction = Vector((0.0, 0.0, 0.55)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    for name, loc, energy in [("Key", (4, -5, 7), 420), ("Fill", (-5, -2, 4), 180)]:
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = energy
        ld.size = 4.0
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = Vector(loc)


def main() -> None:
    args = parse_args()
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    entries: dict[str, dict[str, Any]] = {}

    for spec in PRIMITIVE_SPECS:
        setup_scene(args.samples, args.size)
        build_asset(spec["kind"])
        out_png = out_dir / spec["path"]
        out_png.parent.mkdir(parents=True, exist_ok=True)
        bpy.context.scene.render.filepath = str(out_png)
        bpy.ops.render.render(write_still=True)
        dw, dh = spec["disp"]
        entries[spec["id"]] = {
            "id": spec["id"],
            "path": spec["path"],
            "category": "hq" if spec["id"] == "hq_era1" else "primitive",
            "source": "blender_colab_p7",
            "width": args.size,
            "height": args.size,
            "anchorX": 0.5,
            "anchorY": spec["anchorY"],
            "displayWidth": dw,
            "displayHeight": dh,
        }
        print(f"[OK] Rendered P7 Blender primitive: {spec['id']} -> {out_png}")

    if args.merge_manifest and Path(args.merge_manifest).exists():
        merged = json.loads(Path(args.merge_manifest).read_text(encoding="utf-8"))
        merged.setdefault("sprites", {}).update(entries)
        merged["basePath"] = "./assets/sprites"
        merged["generatedAt"] = datetime.now(timezone.utc).isoformat()
        (out_dir / "manifest.json").write_text(json.dumps(merged, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
