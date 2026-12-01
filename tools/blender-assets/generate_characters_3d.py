#!/usr/bin/env python3
"""
Blender 4.2 LTS 3D Character Rig & 8-Direction x 4-Frame Walk Sprite Sheet Generator
for Chibikko Gang Empire (based on docs/references/boss_reference.jpg 2-head-tall PVC figure style).

Generates articulated 3D chibi vinyl-toy characters (20 total: Boss Lv.1..6, 4 Allies, 4 Enemies, 6 All-Ages Mobs)
and renders 8 directions (45 deg steps) x 4 walk-cycle frames = 32 frames per character packed into a single
transparent PNG sprite sheet compatible with `src/render/spriteRenderer.ts` (`entry.sheet`).

Usage on Google Colab (T4/L4 GPU):
  blender -b --python tools/blender-assets/generate_characters_3d.py -- \
    --out /content/output_char_sheets \
    --merge-manifest public/assets/sprites/manifest.json \
    --samples 24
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

try:
    from PIL import Image
except ImportError:
    Image = None  # Handled in Colab notebook or post-pack step


CHARACTER_SPECS: list[dict[str, Any]] = [
    # Boss Lv.1..6 (gang.jpg base face: thick eyebrows, stern chibi charm, 6-stage rags-to-emperor)
    {"id": "boss_lv1", "category": "boss", "disp": (39, 46), "skin": (0.94, 0.76, 0.64), "hair": (0.16, 0.14, 0.13), "suit": (0.48, 0.45, 0.42), "pants": (0.34, 0.30, 0.26), "accent": (0.62, 0.56, 0.48), "hat": "none", "weapon": "stick", "brows": "thick", "tie": False},
    {"id": "boss_lv2", "category": "boss", "disp": (39, 46), "skin": (0.94, 0.76, 0.64), "hair": (0.16, 0.14, 0.13), "suit": (0.12, 0.34, 0.82), "pants": (0.20, 0.28, 0.44), "accent": (0.96, 0.72, 0.12), "hat": "none", "weapon": "bat", "brows": "thick", "tie": False, "chain": True},
    {"id": "boss_lv3", "category": "boss", "disp": (39, 46), "skin": (0.94, 0.76, 0.64), "hair": (0.16, 0.14, 0.13), "suit": (0.12, 0.17, 0.28), "pants": (0.11, 0.15, 0.24), "accent": (0.88, 0.90, 0.94), "hat": "none", "weapon": "rifle", "brows": "thick", "tie": True},
    {"id": "boss_lv4", "category": "boss", "disp": (41, 48), "skin": (0.94, 0.76, 0.64), "hair": (0.16, 0.14, 0.13), "suit": (0.12, 0.14, 0.20), "pants": (0.10, 0.12, 0.18), "accent": (0.18, 0.20, 0.26), "hat": "shades", "weapon": "tommy", "brows": "thick", "tie": True, "cape": (0.08, 0.09, 0.12)},
    {"id": "boss_lv5", "category": "boss", "disp": (42, 50), "skin": (0.94, 0.76, 0.64), "hair": (0.16, 0.14, 0.13), "suit": (0.95, 0.95, 0.97), "pants": (0.92, 0.92, 0.94), "accent": (0.76, 0.12, 0.18), "hat": "fedora", "weapon": "gold_tommy", "brows": "thick", "chain": True},
    {"id": "boss_lv6", "category": "boss", "disp": (44, 53), "skin": (0.94, 0.76, 0.64), "hair": (0.16, 0.14, 0.13), "suit": (0.08, 0.09, 0.12), "pants": (0.07, 0.08, 0.11), "accent": (0.98, 0.80, 0.16), "hat": "crown", "weapon": "scepter", "brows": "thick", "cape": (0.72, 0.08, 0.14)},

    # Allies 4
    {"id": "ally_pochi", "category": "ally", "disp": (34, 38), "skin": (0.95, 0.78, 0.66), "hair": (0.20, 0.14, 0.10), "suit": (0.16, 0.42, 0.86), "pants": (0.14, 0.30, 0.64), "accent": (0.58, 0.78, 0.98), "hat": "cap_blue", "weapon": "none", "brows": "friendly"},
    {"id": "ally_tama", "category": "ally", "disp": (32, 38), "skin": (0.96, 0.80, 0.68), "hair": (0.36, 0.20, 0.10), "suit": (0.94, 0.40, 0.08), "pants": (0.82, 0.32, 0.06), "accent": (0.98, 0.82, 0.24), "hat": "ponytail", "weapon": "wrench", "brows": "friendly"},
    {"id": "ally_gori", "category": "ally", "disp": (36, 43), "skin": (0.92, 0.74, 0.62), "hair": (0.10, 0.10, 0.12), "suit": (0.10, 0.11, 0.14), "pants": (0.09, 0.10, 0.13), "accent": (0.94, 0.94, 0.96), "hat": "shades", "weapon": "none", "brows": "thick", "tie": True},
    {"id": "ally_kuro", "category": "ally", "disp": (32, 38), "skin": (0.94, 0.78, 0.68), "hair": (0.86, 0.88, 0.92), "suit": (0.48, 0.38, 0.24), "pants": (0.26, 0.24, 0.22), "accent": (0.88, 0.82, 0.66), "hat": "glasses", "weapon": "none", "brows": "elder"},

    # Enemies 4
    {"id": "enemy_punk_boy", "category": "enemy", "disp": (34, 39), "skin": (0.94, 0.76, 0.64), "hair": (0.48, 0.16, 0.74), "suit": (0.42, 0.18, 0.72), "pants": (0.18, 0.24, 0.38), "accent": (0.84, 0.64, 0.98), "hat": "pompadour", "weapon": "bat", "brows": "angry"},
    {"id": "enemy_sukeban", "category": "enemy", "disp": (34, 39), "skin": (0.96, 0.80, 0.68), "hair": (0.28, 0.16, 0.10), "suit": (0.78, 0.12, 0.18), "pants": (0.16, 0.18, 0.24), "accent": (0.96, 0.96, 0.98), "hat": "buns", "weapon": "bat", "brows": "angry"},
    {"id": "enemy_elite_thug", "category": "enemy", "disp": (38, 43), "skin": (0.93, 0.74, 0.62), "hair": (0.10, 0.10, 0.12), "suit": (0.14, 0.16, 0.18), "pants": (0.12, 0.14, 0.16), "accent": (0.58, 0.86, 0.98), "hat": "spiked_beanie", "weapon": "rifle", "brows": "angry"},
    {"id": "enemy_rival_boss", "category": "enemy", "disp": (44, 50), "skin": (0.92, 0.72, 0.60), "hair": (0.12, 0.10, 0.10), "suit": (0.86, 0.62, 0.22), "pants": (0.16, 0.14, 0.14), "accent": (0.98, 0.82, 0.18), "hat": "none", "weapon": "tommy", "brows": "angry", "chain": True},

    # Mobs 6 (all ages & genders)
    {"id": "mob_kid_boy", "category": "mob", "disp": (26, 31), "skin": (0.96, 0.80, 0.68), "hair": (0.18, 0.12, 0.08), "suit": (0.18, 0.44, 0.82), "pants": (0.22, 0.28, 0.38), "accent": (0.92, 0.22, 0.22), "hat": "cap_blue", "weapon": "none", "brows": "friendly"},
    {"id": "mob_kid_girl", "category": "mob", "disp": (26, 30), "skin": (0.97, 0.82, 0.72), "hair": (0.24, 0.14, 0.08), "suit": (0.20, 0.26, 0.48), "pants": (0.24, 0.26, 0.42), "accent": (0.96, 0.44, 0.68), "hat": "pigtails", "weapon": "none", "brows": "friendly"},
    {"id": "mob_young_woman", "category": "mob", "disp": (28, 35), "skin": (0.97, 0.82, 0.72), "hair": (0.22, 0.14, 0.10), "suit": (0.18, 0.64, 0.60), "pants": (0.16, 0.48, 0.48), "accent": (0.96, 0.96, 0.96), "hat": "bob", "weapon": "none", "brows": "friendly"},
    {"id": "mob_auntie", "category": "mob", "disp": (29, 35), "skin": (0.95, 0.78, 0.66), "hair": (0.28, 0.18, 0.12), "suit": (0.96, 0.84, 0.72), "pants": (0.48, 0.28, 0.24), "accent": (0.96, 0.56, 0.36), "hat": "curly", "weapon": "none", "brows": "friendly"},
    {"id": "mob_grandpa", "category": "mob", "disp": (28, 34), "skin": (0.95, 0.78, 0.68), "hair": (0.90, 0.92, 0.94), "suit": (0.46, 0.58, 0.32), "pants": (0.34, 0.30, 0.24), "accent": (0.92, 0.92, 0.88), "hat": "glasses", "weapon": "stick", "brows": "elder"},
    {"id": "mob_grandma", "category": "mob", "disp": (28, 34), "skin": (0.95, 0.80, 0.70), "hair": (0.86, 0.88, 0.92), "suit": (0.82, 0.54, 0.78), "pants": (0.44, 0.32, 0.48), "accent": (0.96, 0.82, 0.92), "hat": "curly", "weapon": "none", "brows": "elder"},
]


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser(description="Chibikko 3D Character 8-dir walk sprite sheet generator")
    p.add_argument("--out", type=str, required=True, help="Output root directory")
    p.add_argument("--merge-manifest", type=str, default="", help="Existing manifest.json to update")
    p.add_argument("--only", type=str, default="", help="Comma-separated character IDs")
    p.add_argument("--samples", type=int, default=24, help="Cycles samples per frame")
    p.add_argument("--frame-w", type=int, default=160)
    p.add_argument("--frame-h", type=int, default=192)
    return p.parse_args(argv)


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name: str, rgb: tuple[float, float, float], rough: float = 0.38, metal: float = 0.0, emit: float = 0.0) -> bpy.types.Material:
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        if "Subsurface Weight" in bsdf.inputs:
            bsdf.inputs["Subsurface Weight"].default_value = 0.08
        if emit > 0:
            bsdf.inputs["Emission Color"].default_value = (*rgb, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emit
    return m


def add_part(kind: str, name: str, parent: bpy.types.Object, loc: tuple[float, float, float], scale: tuple[float, float, float], mat: bpy.types.Material, rot: tuple[float, float, float] = (0, 0, 0)) -> bpy.types.Object:
    if kind == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=1.0, location=loc, rotation=Euler(rot))
    elif kind == "cyl":
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=1.0, depth=2.0, location=loc, rotation=Euler(rot))
    elif kind == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=1.0, radius2=0.15, depth=2.0, location=loc, rotation=Euler(rot))
    else:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=Euler(rot))
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    obj.parent = parent
    return obj


def build_rigged_chibi(spec: dict[str, Any]) -> dict[str, bpy.types.Object]:
    """Builds a 2-head-tall articulated PVC figurine hierarchy with pivot empties for animation."""
    scene = bpy.context.scene

    def new_pivot(name: str, loc: tuple[float, float, float], parent: bpy.types.Object | None = None) -> bpy.types.Object:
        empty = bpy.data.objects.new(name, None)
        scene.collection.objects.link(empty)
        empty.location = Vector(loc)
        if parent:
            empty.parent = parent
        return empty

    m_skin = make_mat("Skin", spec["skin"], rough=0.36)
    m_hair = make_mat("Hair", spec["hair"], rough=0.40)
    m_suit = make_mat("Suit", spec["suit"], rough=0.42)
    m_pants = make_mat("Pants", spec["pants"], rough=0.46)
    m_acc = make_mat("Accent", spec["accent"], rough=0.30, metal=0.25)
    m_dark = make_mat("Dark", (0.08, 0.08, 0.10), rough=0.30)
    m_white = make_mat("White", (0.98, 0.98, 0.99), rough=0.22)
    m_gold = make_mat("Gold", (0.98, 0.78, 0.14), rough=0.20, metal=0.88)
    m_wood = make_mat("Wood", (0.64, 0.38, 0.16), rough=0.48)
    m_steel = make_mat("Steel", (0.36, 0.40, 0.46), rough=0.28, metal=0.80)

    root = new_pivot("CharRoot", (0, 0, 0))
    pelvis = new_pivot("Pelvis", (0, 0, 0.48), root)
    torso = new_pivot("Torso", (0, 0, 0.12), pelvis)
    head = new_pivot("Head", (0, 0, 0.72), torso)
    arm_l = new_pivot("ArmL", (-0.42, 0, 0.44), torso)
    arm_r = new_pivot("ArmR", (0.42, 0, 0.44), torso)
    leg_l = new_pivot("LegL", (-0.19, 0, -0.02), pelvis)
    leg_r = new_pivot("LegR", (0.19, 0, -0.02), pelvis)

    # Chunky chibi torso
    add_part("sphere", "BodyMesh", torso, (0, 0, 0.26), (0.40, 0.32, 0.36), m_suit)
    if spec.get("tie"):
        add_part("box", "ShirtV", torso, (0, -0.28, 0.36), (0.20, 0.08, 0.24), m_white)
        add_part("box", "Tie", torso, (0, -0.32, 0.30), (0.08, 0.05, 0.26), m_acc)
    if spec.get("chain"):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.22, minor_radius=0.035, location=(0, -0.14, 0.48), rotation=Euler((0.55, 0, 0)))
        ch = bpy.context.active_object
        ch.data.materials.append(m_gold)
        ch.parent = torso
    if spec.get("cape"):
        m_cape = make_mat("Cape", spec["cape"], rough=0.52)
        add_part("cone", "Cape", torso, (0, 0.20, 0.12), (0.50, 0.28, 0.46), m_cape)

    # Stubby limbs & shoes
    for piv, side in ((leg_l, -1), (leg_r, 1)):
        add_part("cyl", f"Leg_{side}", piv, (0, 0, -0.20), (0.13, 0.13, 0.20), m_pants)
        add_part("sphere", f"Shoe_{side}", piv, (0, -0.06, -0.40), (0.15, 0.21, 0.10), m_dark)

    for piv, side in ((arm_l, -1), (arm_r, 1)):
        add_part("cyl", f"Arm_{side}", piv, (side * 0.04, 0, -0.18), (0.11, 0.11, 0.20), m_suit, rot=(0, side * 0.22, 0))
        add_part("sphere", f"Hand_{side}", piv, (side * 0.08, -0.04, -0.38), (0.12, 0.12, 0.12), m_skin)

    # Big 2-head-tall expressive head (facing -Y toward front camera)
    add_part("sphere", "HeadMesh", head, (0, 0, 0.44), (0.54, 0.50, 0.52), m_skin)
    # Ears & cute round nose
    add_part("sphere", "EarL", head, (-0.52, 0, 0.42), (0.12, 0.10, 0.14), m_skin)
    add_part("sphere", "EarR", head, (0.52, 0, 0.42), (0.12, 0.10, 0.14), m_skin)
    add_part("sphere", "Nose", head, (0, -0.49, 0.38), (0.11, 0.09, 0.09), m_skin)

    # Hair dome
    add_part("sphere", "HairCap", head, (0, 0.05, 0.56), (0.55, 0.50, 0.42), m_hair)

    # Eyes + bold eyebrows (signature gang.jpg look!)
    for sx in (-0.18, 0.18):
        add_part("sphere", f"EyeW_{sx}", head, (sx, -0.44, 0.46), (0.10, 0.06, 0.11), m_white)
        add_part("sphere", f"Pupil_{sx}", head, (sx, -0.49, 0.46), (0.055, 0.04, 0.06), m_dark)
        tilt = -0.32 * (1 if sx > 0 else -1) if spec["brows"] in ("thick", "angry") else 0.08 * (1 if sx > 0 else -1)
        brow_h = 0.075 if spec["brows"] in ("thick", "angry") else 0.045
        add_part("box", f"Brow_{sx}", head, (sx, -0.47, 0.59), (0.20, 0.07, brow_h), m_hair, rot=(0, tilt, 0))

    # Headgear / Hairstyles
    hat = spec.get("hat", "none")
    if hat == "crown":
        add_part("cyl", "CrownBase", head, (0, 0, 1.02), (0.34, 0.34, 0.16), m_gold)
        add_part("sphere", "CrownVelvet", head, (0, 0, 1.08), (0.28, 0.28, 0.18), make_mat("Velvet", (0.72, 0.06, 0.12), 0.5))
    elif hat == "fedora":
        add_part("cyl", "HatBrim", head, (0, 0, 0.90), (0.64, 0.60, 0.04), m_white)
        add_part("cyl", "HatTop", head, (0, 0, 1.06), (0.38, 0.38, 0.18), m_white)
        add_part("cyl", "HatBand", head, (0, 0, 0.95), (0.40, 0.40, 0.045), m_acc)
    elif hat == "shades":
        for sx in (-0.20, 0.20):
            add_part("box", f"Lens_{sx}", head, (sx, -0.51, 0.47), (0.24, 0.06, 0.14), m_dark)
        add_part("box", "Bridge", head, (0, -0.51, 0.49), (0.16, 0.05, 0.04), m_dark)
    elif hat == "glasses":
        for sx in (-0.19, 0.19):
            bpy.ops.mesh.primitive_torus_add(major_radius=0.11, minor_radius=0.02, location=(sx, -0.50, 0.46), rotation=Euler((math.pi / 2, 0, 0)))
            g = bpy.context.active_object
            g.data.materials.append(m_dark)
            g.parent = head
    elif hat == "cap_blue":
        add_part("sphere", "CapDome", head, (0, 0.0, 0.72), (0.55, 0.52, 0.30), m_suit)
        add_part("box", "CapVisor", head, (0, -0.44, 0.68), (0.48, 0.34, 0.06), m_suit)
    elif hat == "pompadour":
        add_part("sphere", "Pomp", head, (0, -0.18, 0.92), (0.32, 0.46, 0.28), m_hair)
    elif hat == "buns":
        for sx in (-0.42, 0.42):
            add_part("sphere", f"Bun_{sx}", head, (sx, 0.08, 0.92), (0.20, 0.20, 0.20), m_hair)
    elif hat == "pigtails":
        for sx in (-0.52, 0.52):
            add_part("sphere", f"Tail_{sx}", head, (sx, 0.12, 0.38), (0.16, 0.16, 0.24), m_hair)
    elif hat == "spiked_beanie":
        add_part("sphere", "Beanie", head, (0, 0, 0.76), (0.54, 0.52, 0.34), m_dark)
        for sx in (-0.28, 0, 0.28):
            add_part("cone", f"Spike_{sx}", head, (sx, 0, 1.12), (0.07, 0.07, 0.14), m_steel)

    # Held Weapon / Tool attached to Right Arm
    wpn = spec.get("weapon", "none")
    if wpn == "stick":
        add_part("cyl", "Stick", arm_r, (0.10, -0.22, -0.35), (0.045, 0.045, 0.52), m_wood, rot=(0.45, 0, 0))
    elif wpn == "bat":
        add_part("cone", "Bat", arm_r, (0.12, -0.26, -0.26), (0.09, 0.09, 0.48), m_wood, rot=(0.65, 0, 0))
    elif wpn in ("rifle", "tommy", "gold_tommy"):
        mg = m_gold if wpn == "gold_tommy" else m_steel
        add_part("box", "GunBody", arm_r, (0.08, -0.32, -0.34), (0.10, 0.58, 0.14), mg)
        if wpn in ("tommy", "gold_tommy"):
            add_part("cyl", "DrumMag", arm_r, (0.08, -0.28, -0.46), (0.14, 0.14, 0.06), mg, rot=(0, math.pi / 2, 0))
        else:
            add_part("box", "Foregrip", arm_r, (0.08, -0.42, -0.35), (0.12, 0.22, 0.13), m_wood)
    elif wpn == "scepter":
        m_glow = make_mat("ScepterGlow", (1.0, 0.88, 0.26), 0.15, emit=6.0)
        add_part("cyl", "Staff", arm_r, (0.10, -0.18, -0.20), (0.04, 0.04, 0.58), m_gold, rot=(0.35, 0, 0))
        add_part("sphere", "Orb", arm_r, (0.10, -0.38, 0.30), (0.16, 0.16, 0.16), m_glow)
    elif wpn == "wrench":
        add_part("box", "Wrench", arm_r, (0.10, -0.24, -0.32), (0.08, 0.46, 0.06), m_steel)

    return {"root": root, "pelvis": pelvis, "torso": torso, "head": head, "arm_l": arm_l, "arm_r": arm_r, "leg_l": leg_l, "leg_r": leg_r}


def pose_walk_frame(rig: dict[str, bpy.types.Object], frame_idx: int, total_frames: int = 4) -> None:
    """Applies a crisp 3D chibi walk pose (leg stride, counter arm swing, body bounce & yaw twist)."""
    phase = (frame_idx / total_frames) * math.pi * 2.0
    stride = math.sin(phase)
    bounce = abs(math.cos(phase)) * 0.07

    rig["pelvis"].location.z = 0.48 + bounce
    rig["torso"].rotation_euler = Euler((0.06, 0.0, stride * 0.14))
    rig["head"].rotation_euler = Euler((-0.03, stride * 0.05, -stride * 0.08))
    rig["leg_l"].rotation_euler = Euler((stride * 0.58, 0.0, 0.0))
    rig["leg_r"].rotation_euler = Euler((-stride * 0.58, 0.0, 0.0))
    rig["arm_l"].rotation_euler = Euler((-stride * 0.52, 0.0, 0.0))
    rig["arm_r"].rotation_euler = Euler((stride * 0.42, 0.0, 0.0))


def setup_scene_camera_lights(samples: int, w: int, h: int) -> bpy.types.Object:
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = "AgX"

    # Enable Colab GPU automatically
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for ctype in ("OPTIX", "CUDA"):
            try:
                prefs.compute_device_type = ctype
                prefs.get_devices()
                if any(d.type in ("CUDA", "OPTIX") for d in prefs.devices):
                    for d in prefs.devices:
                        d.use = d.type in ("CUDA", "OPTIX")
                    scene.cycles.device = "GPU"
                    break
            except Exception:
                continue
    except Exception:
        scene.cycles.device = "CPU"

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.85, 0.90, 0.96, 1.0)
        bg.inputs[1].default_value = 0.48

    cam_data = bpy.data.cameras.new("CharCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 2.75
    cam = bpy.data.objects.new("CharCam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    # 38-deg 2.5D top-down angle looking from -Y (front)
    elev = math.radians(34.0)
    dist = 10.0
    cam.location = Vector((0.0, -dist * math.cos(elev), dist * math.sin(elev) + 1.15))
    cam.rotation_euler = (Vector((0, 0, 1.05)) - cam.location).to_track_quat("-Z", "Y").to_euler()

    def light(name: str, loc: tuple[float, float, float], energy: float, color: tuple[float, float, float]) -> None:
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.color = color
        ld.size = 4.5
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector((0, 0, 1.0)) - lo.location).to_track_quat("-Z", "Y").to_euler()

    light("Key", (4.5, -5.5, 7.5), 360.0, (1.0, 0.95, 0.88))
    light("Fill", (-5.5, -3.5, 4.5), 160.0, (0.80, 0.90, 1.0))
    light("Rim", (0.0, 6.0, 5.5), 210.0, (1.0, 0.86, 0.65))
    return cam


def main() -> None:
    args = parse_args()
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    tmp_dir = out_dir / "_frames_tmp"
    tmp_dir.mkdir(parents=True, exist_ok=True)

    only_set = {s.strip() for s in args.only.split(",") if s.strip()}
    directions = 8
    frames_per_dir = 4
    fw, fh = args.frame_w, args.frame_h

    entries: dict[str, dict[str, Any]] = {}

    for spec in CHARACTER_SPECS:
        cid = spec["id"]
        if only_set and cid not in only_set:
            continue

        clear_scene()
        setup_scene_camera_lights(args.samples, fw, fh)
        rig = build_rigged_chibi(spec)

        sheet_im = Image.new("RGBA", (fw * frames_per_dir, fh * directions), (0, 0, 0, 0)) if Image else None

        for d_idx in range(directions):
            # Clockwise from Front/South (0 deg) in 45 deg increments
            yaw = math.radians(d_idx * 45.0)
            rig["root"].rotation_euler = Euler((0.0, 0.0, yaw))
            for f_idx in range(frames_per_dir):
                pose_walk_frame(rig, f_idx, frames_per_dir)
                frame_path = tmp_dir / f"{cid}_d{d_idx}_f{f_idx}.png"
                bpy.context.scene.render.filepath = str(frame_path)
                bpy.ops.render.render(write_still=True)
                if sheet_im is not None:
                    frame_im = Image.open(frame_path).convert("RGBA")
                    sheet_im.paste(frame_im, (f_idx * fw, d_idx * fh))

        rel_path = f"{spec['category']}/{cid}_sheet.png"
        sheet_out = out_dir / rel_path
        sheet_out.parent.mkdir(parents=True, exist_ok=True)
        if sheet_im is not None:
            sheet_im.save(sheet_out, format="PNG", optimize=True)

        dw, dh = spec["disp"]
        entries[cid] = {
            "id": cid,
            "path": rel_path,
            "category": spec["category"],
            "source": "blender_colab",
            "width": fw * frames_per_dir,
            "height": fh * directions,
            "anchorX": 0.5,
            "anchorY": 0.90,
            "displayWidth": dw,
            "displayHeight": dh,
            "facingDefault": 1,
            "sheet": {
                "cols": frames_per_dir,
                "rows": directions,
                "frameWidth": fw,
                "frameHeight": fh,
                "directions": directions,
                "framesPerDir": frames_per_dir,
            },
        }
        print(f"[OK] Rendered 3D 8-dir walk sheet: {cid} -> {sheet_out}")

    now_iso = datetime.now(timezone.utc).isoformat()
    if args.merge_manifest and Path(args.merge_manifest).exists():
        merged = json.loads(Path(args.merge_manifest).read_text(encoding="utf-8"))
        merged.setdefault("sprites", {}).update(entries)
        merged["generatedAt"] = now_iso
        merged.setdefault("sources", {})["blender_3d_characters"] = {
            "count": len(entries),
            "updatedAt": now_iso,
            "blenderVersion": bpy.app.version_string,
        }
        (out_dir / "manifest.json").write_text(json.dumps(merged, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"[OK] Merged 3D character sheets into {out_dir / 'manifest.json'}")


if __name__ == "__main__":
    main()
