"""
Blender 4.2 LTS (Google Colab T4/L4 GPU) — Era 1 3D Cast, Stone-Age Tribal Enemies & Wild Animals Generator.

Per `blender-google-colab` workflow, run headlessly on Google Colab GPU:
    blender -b --python tools/blender-assets/generate_era1_3d_cast.py -- \
      --out /content/era1_3d_cast --samples 24 --export-glb

Generates:
  1. 3D rigged chibi Stone-Age tribe allies (Chibita, Goro, Hana, Ganta)
  2. 3D rigged Stone-Age tribal enemies (Spearman, Huntress, Skull Brute, Mammoth Chieftain)
  3. 3D sculpted snowfield wildlife (Snow Rabbit, Snow Boar, Ice Wolf, Baby Mammoth)
  4. 8-direction x 4-frame Cycles RGBA walk sheets + optional .glb 3D model exports
"""
import argparse
import math
import os
import sys

import bpy
from mathutils import Euler, Vector


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/content/era1_3d_cast")
    parser.add_argument("--samples", type=int, default=24)
    parser.add_argument("--res-x", type=int, default=160)
    parser.add_argument("--res-y", type=int, default=192)
    parser.add_argument("--export-glb", action="store_true")
    parser.add_argument("--only", default="", help="Optional comma-separated asset IDs to render")
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name: str, rgba, roughness: float = 0.55, metallic: float = 0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def add_part(kind: str, name: str, loc, scale, mat, rot=(0, 0, 0), parent=None):
    if kind == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, location=loc)
    elif kind == "cyl":
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, location=loc)
    elif kind == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=20, location=loc)
    else:
        bpy.ops.mesh.primitive_cube_add(location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.rotation_euler = Euler(rot, "XYZ")
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    if parent is not None:
        obj.parent = parent
    return obj


def setup_studio(samples: int, res_x: int, res_y: int):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.use_denoising = True
    gpu_found = False
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "CUDA"
        prefs.get_devices()
        for d in prefs.devices:
            if d.type != "CPU":
                d.use = True
                gpu_found = True
        scene.cycles.device = "GPU" if gpu_found else "CPU"
    except Exception:
        scene.cycles.device = "CPU"
    scene.cycles.samples = samples if gpu_found else min(samples, 8)

    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y

    # Soft studio 3-point lighting
    for lname, energy, loc, rot in [
        ("KeyLight", 4.2, (3.2, -3.5, 4.8), (0.85, 0.0, 0.72)),
        ("FillLight", 1.8, (-3.4, -2.5, 2.8), (1.05, 0.0, -0.88)),
        ("RimLight", 2.4, (0.2, 3.8, 3.6), (-0.9, 0.0, 3.14)),
    ]:
        ldata = bpy.data.lights.new(name=lname, type="SUN" if lname == "KeyLight" else "AREA")
        ldata.energy = energy
        if ldata.type == "AREA":
            ldata.size = 3.5
            ldata.energy = energy * 85
        lobj = bpy.data.objects.new(name=lname, object_data=ldata)
        lobj.location = loc
        lobj.rotation_euler = Euler(rot, "XYZ")
        scene.collection.objects.link(lobj)

    cam_data = bpy.data.cameras.new("IsoCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 2.65
    cam = bpy.data.objects.new("IsoCam", cam_data)
    cam.location = (0.0, -5.2, 2.45)
    direction = Vector((0.0, 0.0, 0.78)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam


def build_humanoid_3d(spec: dict):
    """Builds a stylized 2-head-tall 3D vinyl figurine primitive warrior/ally."""
    root = bpy.data.objects.new(spec["id"], None)
    bpy.context.scene.collection.objects.link(root)

    skin = make_mat("skin", (0.94, 0.72, 0.56, 1.0), roughness=0.48)
    hair = make_mat("hair", spec["hair"], roughness=0.62)
    tunic = make_mat("tunic", spec["tunic"], roughness=0.72)
    bone = make_mat("bone", (0.93, 0.89, 0.78, 1.0), roughness=0.45)
    wood = make_mat("wood", (0.36, 0.21, 0.11, 1.0), roughness=0.75)
    stone = make_mat("stone", (0.48, 0.50, 0.54, 1.0), roughness=0.65)
    dark = make_mat("dark", (0.08, 0.07, 0.07, 1.0), roughness=0.3)

    # Torso & animal-pelt tunic
    add_part("cyl", "torso", (0, 0, 0.56), (0.34, 0.26, 0.30), tunic, parent=root)
    # Head (bold chibi vinyl proportions)
    add_part("sphere", "head", (0, 0, 1.18), (0.43, 0.41, 0.40), skin, parent=root)
    # Hair cap
    add_part("sphere", "hair", (0, 0.04, 1.28), (0.45, 0.43, 0.36), hair, parent=root)
    # Eyes & bold eyebrows
    for sx in (-1, 1):
        add_part("sphere", f"eye_{sx}", (sx * 0.14, -0.36, 1.20), (0.055, 0.04, 0.06), dark, parent=root)
        add_part("cube", f"brow_{sx}", (sx * 0.14, -0.38, 1.28), (0.09, 0.03, 0.025), dark, rot=(0, sx * -0.2, 0), parent=root)

    # Limbs (named for walk-cycle animation)
    parts = {}
    parts["arm_l"] = add_part("cyl", "arm_l", (-0.42, 0, 0.62), (0.11, 0.11, 0.22), skin, parent=root)
    parts["arm_r"] = add_part("cyl", "arm_r", (0.42, 0, 0.62), (0.11, 0.11, 0.22), skin, parent=root)
    parts["leg_l"] = add_part("cyl", "leg_l", (-0.16, 0, 0.18), (0.12, 0.12, 0.18), skin, parent=root)
    parts["leg_r"] = add_part("cyl", "leg_r", (0.16, 0, 0.18), (0.12, 0.12, 0.18), skin, parent=root)

    # Headgear & primitive weapon
    if spec.get("crown") == "tusk":
        for sx in (-1, 1):
            add_part("cone", f"tusk_{sx}", (sx * 0.42, -0.05, 1.56), (0.09, 0.09, 0.36), bone, rot=(0.2, sx * -0.55, 0), parent=root)
    elif spec.get("crown") == "skull":
        add_part("sphere", "skull_helm", (0, -0.03, 1.44), (0.42, 0.42, 0.28), bone, parent=root)

    wtype = spec.get("weapon", "club")
    if wtype == "spear":
        add_part("cyl", "spear_shaft", (0.50, -0.06, 0.85), (0.04, 0.04, 0.68), wood, parent=root)
        add_part("cone", "spear_tip", (0.50, -0.06, 1.62), (0.10, 0.06, 0.18), stone, parent=root)
    elif wtype == "hammer":
        add_part("cyl", "ham_shaft", (0.52, -0.10, 0.72), (0.05, 0.05, 0.56), wood, rot=(0.4, 0, 0), parent=root)
        add_part("cube", "ham_head", (0.52, -0.28, 1.20), (0.24, 0.18, 0.18), stone, parent=root)
    else:
        add_part("cone", "club", (0.48, -0.08, 0.86), (0.11, 0.11, 0.34), wood, rot=(math.pi, 0, 0), parent=root)

    return root, parts


def build_wildlife_3d(spec: dict):
    """Builds a 3D snowfield wild animal (rabbit, boar, wolf, or baby mammoth)."""
    root = bpy.data.objects.new(spec["id"], None)
    bpy.context.scene.collection.objects.link(root)

    fur = make_mat("fur", spec["fur"], roughness=0.72)
    accent = make_mat("accent", spec["accent"], roughness=0.52)
    ivory = make_mat("ivory", (0.95, 0.91, 0.80, 1.0), roughness=0.35)
    dark = make_mat("dark", (0.06, 0.05, 0.05, 1.0), roughness=0.25)

    sp = spec["species"]
    if sp == "rabbit":
        add_part("sphere", "body", (0, 0, 0.42), (0.42, 0.30, 0.30), fur, parent=root)
        add_part("sphere", "head", (0.30, 0, 0.66), (0.26, 0.24, 0.24), fur, parent=root)
        for sy in (-1, 1):
            add_part("cyl", f"ear_{sy}", (0.22, sy * 0.10, 0.98), (0.07, 0.05, 0.22), fur, rot=(sy * 0.15, -0.15, 0), parent=root)
        add_part("sphere", "tail", (-0.42, 0, 0.46), (0.12, 0.12, 0.12), fur, parent=root)
    elif sp == "mammoth":
        add_part("sphere", "body", (0, 0, 0.72), (0.62, 0.48, 0.50), fur, parent=root)
        add_part("sphere", "head", (0.48, 0, 0.86), (0.38, 0.36, 0.38), fur, parent=root)
        add_part("cyl", "trunk", (0.82, 0, 0.62), (0.11, 0.11, 0.28), fur, rot=(0, 0.45, 0), parent=root)
        for sy in (-1, 1):
            add_part("cone", f"tusk_{sy}", (0.76, sy * 0.22, 0.70), (0.07, 0.07, 0.30), ivory, rot=(sy * 0.2, 1.15, 0), parent=root)
    else:
        add_part("sphere", "body", (0, 0, 0.52), (0.56, 0.32, 0.32), fur, parent=root)
        add_part("sphere", "head", (0.48, 0, 0.68), (0.28, 0.24, 0.24), fur, parent=root)
        add_part("cone", "snout", (0.72, 0, 0.64), (0.14, 0.14, 0.18), accent, rot=(0, math.pi / 2, 0), parent=root)
        for sy in (-1, 1):
            add_part("cone", f"ear_{sy}", (0.40, sy * 0.14, 0.92), (0.07, 0.07, 0.14), fur, parent=root)
            if sp == "boar":
                add_part("cone", f"tusk_{sy}", (0.68, sy * 0.14, 0.64), (0.04, 0.04, 0.14), ivory, rot=(0, 0.5, 0), parent=root)

    add_part("sphere", "eye_l", (0.54 if sp != "rabbit" else 0.46, -0.14, 0.74 if sp != "rabbit" else 0.70), (0.045, 0.045, 0.045), dark, parent=root)
    add_part("sphere", "eye_r", (0.54 if sp != "rabbit" else 0.46, 0.14, 0.74 if sp != "rabbit" else 0.70), (0.045, 0.045, 0.045), dark, parent=root)

    parts = {}
    for idx, (lx, ly) in enumerate([(-0.28, -0.18), (-0.28, 0.18), (0.28, -0.18), (0.28, 0.18)]):
        parts[f"leg_{idx}"] = add_part("cyl", f"leg_{idx}", (lx, ly, 0.20), (0.10, 0.10, 0.20), fur, parent=root)
    return root, parts


def render_turntable_frames(root, parts, out_dir: str, asset_id: str, export_glb: bool):
    os.makedirs(out_dir, exist_ok=True)
    if export_glb:
        bpy.ops.object.select_all(action="DESELECT")
        root.select_set(True)
        for child in root.children_recursive:
            child.select_set(True)
        bpy.ops.export_scene.gltf(
            filepath=os.path.join(out_dir, f"{asset_id}.glb"),
            export_format="GLB",
            use_selection=True,
        )

    scene = bpy.context.scene
    for d in range(8):
        angle = d * (math.pi / 4.0)
        root.rotation_euler = Euler((0.0, 0.0, -angle), "XYZ")
        for f in range(4):
            swing = math.sin(f * math.pi * 0.5) * 0.35
            for name, obj in parts.items():
                sign = 1 if ("_l" in name or name.endswith(("0", "3"))) else -1
                obj.rotation_euler = Euler((swing * sign, 0.0, 0.0), "XYZ")
            root.location.z = abs(math.sin(f * math.pi * 0.5)) * 0.06
            scene.render.filepath = os.path.join(out_dir, f"{asset_id}_d{d}_f{f}.png")
            bpy.ops.render.render(write_still=True)


ERA1_CAST_SPECS = [
    {"id": "boss_lv1_3d", "kind": "humanoid", "hair": (0.14, 0.11, 0.09, 1.0), "tunic": (0.64, 0.40, 0.18, 1.0), "weapon": "club"},
    {"id": "ally_pochi_3d", "kind": "humanoid", "hair": (0.24, 0.16, 0.10, 1.0), "tunic": (0.36, 0.54, 0.72, 1.0), "weapon": "club"},
    {"id": "ally_tama_3d", "kind": "humanoid", "hair": (0.20, 0.13, 0.08, 1.0), "tunic": (0.78, 0.52, 0.20, 1.0), "weapon": "hammer"},
    {"id": "ally_kuro_3d", "kind": "humanoid", "hair": (0.18, 0.12, 0.09, 1.0), "tunic": (0.76, 0.42, 0.34, 1.0), "weapon": "club"},
    {"id": "ally_gori_3d", "kind": "humanoid", "hair": (0.16, 0.11, 0.08, 1.0), "tunic": (0.58, 0.20, 0.16, 1.0), "weapon": "club"},
    {"id": "enemy_spearman_3d", "kind": "humanoid", "hair": (0.22, 0.14, 0.10, 1.0), "tunic": (0.44, 0.30, 0.40, 1.0), "weapon": "spear"},
    {"id": "enemy_huntress_3d", "kind": "humanoid", "hair": (0.18, 0.12, 0.09, 1.0), "tunic": (0.40, 0.28, 0.16, 1.0), "weapon": "spear"},
    {"id": "enemy_skull_brute_3d", "kind": "humanoid", "hair": (0.16, 0.10, 0.08, 1.0), "tunic": (0.38, 0.24, 0.14, 1.0), "crown": "skull", "weapon": "club"},
    {"id": "enemy_chieftain_3d", "kind": "humanoid", "hair": (0.10, 0.09, 0.09, 1.0), "tunic": (0.16, 0.15, 0.17, 1.0), "crown": "tusk", "weapon": "hammer"},
    {"id": "animal_rabbit_3d", "kind": "wildlife", "species": "rabbit", "fur": (0.94, 0.96, 0.99, 1.0), "accent": (0.96, 0.72, 0.76, 1.0)},
    {"id": "animal_boar_3d", "kind": "wildlife", "species": "boar", "fur": (0.44, 0.26, 0.14, 1.0), "accent": (0.86, 0.58, 0.50, 1.0)},
    {"id": "animal_wolf_3d", "kind": "wildlife", "species": "wolf", "fur": (0.58, 0.66, 0.76, 1.0), "accent": (0.22, 0.25, 0.30, 1.0)},
    {"id": "animal_mammoth_3d", "kind": "wildlife", "species": "mammoth", "fur": (0.46, 0.27, 0.14, 1.0), "accent": (0.32, 0.18, 0.10, 1.0)},
]


def main():
    args = parse_args()
    os.makedirs(args.out, exist_ok=True)
    only_set = {s.strip() for s in args.only.split(",") if s.strip()} if args.only else set()
    specs = [s for s in ERA1_CAST_SPECS if not only_set or s["id"] in only_set]
    for spec in specs:
        clear_scene()
        setup_studio(args.samples, args.res_x, args.res_y)
        if spec["kind"] == "humanoid":
            root, parts = build_humanoid_3d(spec)
        else:
            root, parts = build_wildlife_3d(spec)
        render_turntable_frames(
            root,
            parts,
            os.path.join(args.out, spec["id"]),
            spec["id"],
            args.export_glb,
        )
    print(f"Rendered {len(specs)} Era 1 3D assets -> {args.out}")


if __name__ == "__main__":
    main()
