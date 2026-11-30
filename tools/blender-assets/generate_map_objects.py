#!/usr/bin/env python3
"""
Blender 4.2 LTS Headless Procedural 2.5D Asset Generator for Chibikko Gang Empire.

Generates stylized PVC/miniature-toy 2.5D orthographic transparent PNG sprites for:
  - 12 Facilities (shops, generators, henchman hideouts, turrets, bodyguard post, gold vault)
  - 5 Empire Doctrine decorations (commerce, combat, industry, science, culture)
  - 4 Tiered Resource Nodes (crate, timber, iron_container, gold_container)
  - 3 Obstacles (snow_pile, rubble, ice_wall)
  - 4 Resource Items (wood, scrap, ice, cash)
  - 3 Environment Props (snow_pine, campfire_prop, rival_camp)
  - 6 Era HQs (optional via --include-hq; Nano-Banana dioramas are default)

Usage (Google Colab GPU recommended):
  blender -b --python tools/blender-assets/generate_map_objects.py -- \
    --spec tools/blender-assets/asset_spec.json \
    --out /content/output_sprites \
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


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []

    parser = argparse.ArgumentParser(description="Chibikko Gang Empire Blender 2.5D generator")
    parser.add_argument("--spec", type=str, required=True, help="Path to asset_spec.json")
    parser.add_argument("--out", type=str, required=True, help="Output directory for sprites")
    parser.add_argument("--merge-manifest", type=str, default="", help="Existing manifest.json to merge with")
    parser.add_argument("--only", type=str, default="", help="Comma-separated asset IDs to render")
    parser.add_argument("--include-hq", action="store_true", help="Also render hq_era1..6 in Blender")
    parser.add_argument("--samples", type=int, default=32, help="Cycles render samples")
    parser.add_argument("--engine", type=str, default="CYCLES", choices=["CYCLES", "BLENDER_EEVEE_NEXT"])
    return parser.parse_args(argv)


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def configure_render(engine: str, samples: int, res: int) -> None:
    scene = bpy.context.scene
    scene.render.engine = engine
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"

    if engine == "CYCLES":
        scene.cycles.samples = samples
        scene.cycles.use_denoising = True
        scene.cycles.max_bounces = 6
        scene.cycles.diffuse_bounces = 3
        scene.cycles.glossy_bounces = 3
        scene.cycles.transparent_max_bounces = 6
        # Auto-enable GPU (CUDA/OPTIX) on Google Colab
        try:
            prefs = bpy.context.preferences.addons["cycles"].preferences
            gpu_enabled = False
            for compute_type in ("OPTIX", "CUDA"):
                try:
                    prefs.compute_device_type = compute_type
                    prefs.get_devices()
                    gpus = [d for d in prefs.devices if d.type in ("CUDA", "OPTIX")]
                    if gpus:
                        for d in prefs.devices:
                            d.use = d.type in ("CUDA", "OPTIX")
                        scene.cycles.device = "GPU"
                        gpu_enabled = True
                        break
                except Exception:
                    continue
            if not gpu_enabled:
                scene.cycles.device = "CPU"
        except Exception:
            scene.cycles.device = "CPU"
    else:
        scene.eevee.taa_render_samples = max(16, samples)


def setup_studio_camera_and_lights(ortho_scale: float, elev_deg: float = 42.0, azim_deg: float = -35.0) -> None:
    scene = bpy.context.scene

    # World soft sky ambient
    world = bpy.data.worlds.new("ChibikkoWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.78, 0.86, 0.96, 1.0)
        bg.inputs[1].default_value = 0.45

    # Orthographic camera looking at origin
    cam_data = bpy.data.cameras.new("OrthoCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ortho_scale
    cam_data.clip_start = 0.1
    cam_data.clip_end = 100.0
    cam_obj = bpy.data.objects.new("OrthoCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    dist = 14.0
    elev = math.radians(elev_deg)
    azim = math.radians(azim_deg)
    cx = dist * math.cos(elev) * math.sin(azim)
    cy = -dist * math.cos(elev) * math.cos(azim)
    cz = dist * math.sin(elev) + 0.45
    cam_obj.location = Vector((cx, cy, cz))
    target = Vector((0.0, 0.0, 0.55))
    direction = target - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    # 3-Point PVC Toy Studio Lighting
    def add_area_light(name: str, loc: tuple[float, float, float], energy: float, color: tuple[float, float, float], size: float) -> None:
        ldata = bpy.data.lights.new(name, type="AREA")
        ldata.energy = energy
        ldata.color = color
        ldata.size = size
        lobj = bpy.data.objects.new(name, ldata)
        scene.collection.objects.link(lobj)
        lobj.location = Vector(loc)
        lobj.rotation_euler = (Vector((0, 0, 0.5)) - lobj.location).to_track_quat("-Z", "Y").to_euler()

    add_area_light("KeyLight", (6.0, -6.5, 9.5), 480.0, (1.0, 0.94, 0.86), 5.5)
    add_area_light("FillLight", (-7.5, -4.0, 5.5), 185.0, (0.76, 0.88, 1.0), 7.0)
    add_area_light("RimLight", (-3.5, 7.5, 6.5), 240.0, (1.0, 0.82, 0.58), 4.5)


def make_pvc_material(
    name: str,
    color: tuple[float, float, float],
    roughness: float = 0.40,
    metallic: float = 0.0,
    emission: tuple[float, float, float] | None = None,
    emission_strength: float = 0.0,
    subsurface: float = 0.06,
    transmission: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Subsurface Weight" in bsdf.inputs:
            bsdf.inputs["Subsurface Weight"].default_value = subsurface
        if "Transmission Weight" in bsdf.inputs:
            bsdf.inputs["Transmission Weight"].default_value = transmission
        if emission and emission_strength > 0.0:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_bevel(obj: bpy.types.Object, width: float = 0.04, segments: int = 3) -> bpy.types.Object:
    mod = obj.modifiers.new("Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    bpy.context.view_layer.objects.active = obj
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def add_box(
    name: str,
    loc: tuple[float, float, float],
    size: tuple[float, float, float],
    mat: bpy.types.Material,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    bevel: float = 0.045,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=Euler(rot))
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    obj.data.materials.append(mat)
    if bevel > 0:
        add_bevel(obj, bevel, 3)
    return obj


def add_cyl(
    name: str,
    loc: tuple[float, float, float],
    radius: float,
    depth: float,
    mat: bpy.types.Material,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    vertices: int = 24,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc, rotation=Euler(rot))
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    add_bevel(obj, min(0.03, radius * 0.12), 2)
    return obj


def add_cone(
    name: str,
    loc: tuple[float, float, float],
    r1: float,
    r2: float,
    depth: float,
    mat: bpy.types.Material,
    vertices: int = 16,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=r2, depth=depth, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def add_sphere(
    name: str,
    loc: tuple[float, float, float],
    radius: float,
    mat: bpy.types.Material,
    scale: tuple[float, float, float] = (1.0, 1.0, 1.0),
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def add_base_plinth(radius: float = 1.45, color: tuple[float, float, float] = (0.36, 0.30, 0.26)) -> None:
    m_base = make_pvc_material("Plinth", color, roughness=0.55)
    add_box("BasePlinth", (0, 0, 0.08), (radius * 1.9, radius * 1.9, 0.16), m_base, bevel=0.07)


# --- Asset Builders ---


def build_facility_lemonade_stand(_params: dict[str, Any]) -> None:
    add_base_plinth(1.15, (0.48, 0.39, 0.30))
    m_wood = make_pvc_material("Wood", (0.76, 0.48, 0.22), 0.45)
    m_yellow = make_pvc_material("Lemon", (0.98, 0.78, 0.12), 0.34)
    m_white = make_pvc_material("Cream", (0.97, 0.95, 0.88), 0.38)
    m_glow = make_pvc_material("Lantern", (1.0, 0.90, 0.45), 0.2, emission=(1.0, 0.82, 0.3), emission_strength=4.5)
    add_box("Counter", (0, 0, 0.55), (1.75, 1.05, 0.80), m_wood)
    add_box("CounterTop", (0, 0, 0.98), (1.88, 1.18, 0.14), m_yellow)
    for sx in (-0.78, 0.78):
        add_cyl("Post", (sx, -0.40, 1.48), 0.07, 1.10, m_wood)
    # Striped awning
    for i in range(5):
        px = -0.76 + i * 0.38
        add_box(f"Awning_{i}", (px, 0.0, 2.02), (0.37, 1.38, 0.16), m_yellow if i % 2 == 0 else m_white, rot=(0.14, 0, 0), bevel=0.03)
    # Pitcher & cups
    add_cyl("Pitcher", (-0.35, -0.15, 1.24), 0.18, 0.38, m_glow)
    for cx in (0.15, 0.45):
        add_cyl("Cup", (cx, -0.22, 1.16), 0.10, 0.22, m_white)


def build_facility_wood_shed(_params: dict[str, Any]) -> None:
    add_base_plinth(1.22, (0.42, 0.35, 0.29))
    m_wood = make_pvc_material("ShedWood", (0.58, 0.35, 0.16), 0.50)
    m_roof = make_pvc_material("Roof", (0.35, 0.42, 0.48), 0.42, metallic=0.25)
    m_log = make_pvc_material("Log", (0.78, 0.54, 0.26), 0.45)
    m_saw = make_pvc_material("Saw", (0.78, 0.82, 0.86), 0.25, metallic=0.8)
    add_box("BackWall", (0, 0.35, 0.85), (1.9, 0.22, 1.4), m_wood)
    for sx in (-0.85, 0.85):
        add_box("SideWall", (sx, 0.0, 0.72), (0.20, 1.15, 1.15), m_wood)
    add_box("SlantRoof", (0, 0.02, 1.56), (2.15, 1.45, 0.16), m_roof, rot=(0.18, 0, 0))
    add_box("Bench", (0, -0.18, 0.48), (1.35, 0.65, 0.55), m_wood)
    add_cyl("SawBlade", (0.15, -0.18, 0.82), 0.24, 0.05, m_saw, rot=(0, math.pi / 2, 0))
    for i in range(3):
        add_cyl(f"Log_{i}", (-0.52, -0.35, 0.30 + i * 0.18), 0.10, 0.78, m_log, rot=(0, math.pi / 2, 0.2))


def build_facility_henchman(params: dict[str, Any]) -> None:
    col = tuple(params.get("color", [0.15, 0.39, 0.92]))
    acc = tuple(params.get("accent", [0.58, 0.77, 0.99]))
    add_base_plinth(1.18, (0.38, 0.36, 0.34))
    m_wall = make_pvc_material("Wall", (0.86, 0.82, 0.74), 0.44)
    m_roof = make_pvc_material("Roof", col, 0.35)
    m_acc = make_pvc_material("Accent", acc, 0.32)
    m_win = make_pvc_material("Win", (1.0, 0.86, 0.42), 0.2, emission=(1.0, 0.78, 0.28), emission_strength=4.0)
    add_box("Body", (0, 0, 0.74), (1.62, 1.38, 1.16), m_wall)
    add_cone("Roof", (0, 0, 1.66), 1.32, 0.15, 0.78, m_roof, vertices=4)
    bpy.context.active_object.rotation_euler = Euler((0, 0, math.pi / 4))
    add_box("Door", (0, -0.68, 0.55), (0.48, 0.10, 0.74), m_roof)
    add_box("Window", (0.48, -0.68, 0.86), (0.36, 0.10, 0.34), m_win)
    add_cyl("FlagPole", (-0.65, -0.55, 1.45), 0.04, 1.4, m_acc)
    add_box("Flag", (-0.42, -0.55, 1.96), (0.45, 0.06, 0.28), m_roof)


def build_facility_pizza_stand(_params: dict[str, Any]) -> None:
    add_base_plinth(1.25, (0.46, 0.34, 0.28))
    m_brick = make_pvc_material("Brick", (0.76, 0.24, 0.16), 0.48)
    m_cream = make_pvc_material("Cream", (0.96, 0.90, 0.78), 0.42)
    m_fire = make_pvc_material("OvenFire", (1.0, 0.48, 0.08), 0.2, emission=(1.0, 0.42, 0.05), emission_strength=6.5)
    m_green = make_pvc_material("Green", (0.14, 0.62, 0.28), 0.36)
    add_box("BaseCounter", (0, 0, 0.52), (1.88, 1.36, 0.72), m_cream)
    add_sphere("OvenDome", (0, 0.12, 0.96), 0.76, m_brick, scale=(1.1, 0.95, 0.85))
    add_box("OvenMouth", (0, -0.54, 1.06), (0.56, 0.22, 0.42), m_fire)
    add_cyl("Chimney", (0, 0.35, 1.85), 0.18, 0.85, m_brick)
    add_box("Sign", (0, -0.68, 0.55), (1.15, 0.08, 0.34), m_green)


def build_facility_turret(params: dict[str, Any]) -> None:
    col = tuple(params.get("color", [0.05, 0.52, 0.78]))
    style = params.get("style", "water")
    add_base_plinth(1.10, (0.34, 0.38, 0.42))
    m_wood = make_pvc_material("TowerWood", (0.58, 0.38, 0.20), 0.48)
    m_main = make_pvc_material("TurretMain", col, 0.30, metallic=0.25)
    m_metal = make_pvc_material("Metal", (0.72, 0.76, 0.82), 0.28, metallic=0.75)
    # 4 corner legs + platform
    for sx in (-0.52, 0.52):
        for sy in (-0.52, 0.52):
            add_cyl("Leg", (sx, sy, 0.76), 0.10, 1.25, m_wood)
    add_box("Deck", (0, 0, 1.40), (1.42, 1.42, 0.18), m_wood)
    add_cyl("TurretBase", (0, 0, 1.66), 0.44, 0.36, m_main)
    if style == "water":
        add_cyl("WaterTank", (-0.18, 0.18, 2.02), 0.26, 0.52, m_main)
        add_cyl("Barrel", (0.42, -0.25, 1.92), 0.12, 0.88, m_metal, rot=(0, math.pi / 2, -0.45))
    else:
        for sx in (-0.30, 0.30):
            add_cyl("Fork", (sx, 0, 2.08), 0.09, 0.78, m_main, rot=(0, sx * 0.6, 0))
        add_sphere("Ammo", (0, -0.18, 2.15), 0.22, m_metal)


def build_facility_arcade_corner(_params: dict[str, Any]) -> None:
    add_base_plinth(1.26, (0.20, 0.22, 0.30))
    m_teal = make_pvc_material("Teal", (0.06, 0.58, 0.54), 0.34)
    m_dark = make_pvc_material("Dark", (0.14, 0.16, 0.24), 0.38)
    m_neon = make_pvc_material("NeonPink", (0.98, 0.24, 0.68), 0.2, emission=(0.98, 0.22, 0.65), emission_strength=6.0)
    m_cyan = make_pvc_material("NeonCyan", (0.15, 0.92, 0.96), 0.2, emission=(0.15, 0.90, 0.98), emission_strength=5.5)
    add_box("Building", (0, 0, 0.86), (1.88, 1.46, 1.42), m_dark)
    add_box("Trim", (0, 0, 1.60), (1.98, 1.56, 0.16), m_teal)
    add_box("SignTop", (0, -0.62, 1.94), (1.42, 0.18, 0.42), m_neon)
    for cx in (-0.52, 0.0, 0.52):
        add_box("Screen", (cx, -0.72, 0.82), (0.34, 0.10, 0.42), m_cyan)


def build_facility_bodyguard_post(_params: dict[str, Any]) -> None:
    add_base_plinth(1.22, (0.26, 0.28, 0.32))
    m_dark = make_pvc_material("GuardDark", (0.15, 0.18, 0.24), 0.38, metallic=0.2)
    m_gold = make_pvc_material("Gold", (0.95, 0.74, 0.16), 0.24, metallic=0.8)
    m_win = make_pvc_material("Lamp", (1.0, 0.82, 0.35), 0.2, emission=(1.0, 0.78, 0.25), emission_strength=4.5)
    add_box("Bunker", (0, 0, 0.82), (1.72, 1.42, 1.34), m_dark)
    add_box("RoofCap", (0, 0, 1.56), (1.86, 1.56, 0.20), m_dark)
    add_box("GoldTrim", (0, -0.72, 1.38), (1.56, 0.10, 0.16), m_gold)
    add_box("Gate", (0, -0.72, 0.56), (0.62, 0.12, 0.76), m_win)
    add_sphere("Emblem", (0, -0.76, 1.72), 0.24, m_gold)


def build_facility_soda_factory(_params: dict[str, Any]) -> None:
    add_base_plinth(1.42, (0.34, 0.32, 0.32))
    m_body = make_pvc_material("FactoryWall", (0.72, 0.34, 0.10), 0.42)
    m_metal = make_pvc_material("Steel", (0.58, 0.64, 0.70), 0.30, metallic=0.7)
    m_gold = make_pvc_material("SodaGold", (0.98, 0.82, 0.18), 0.25, emission=(0.98, 0.80, 0.20), emission_strength=3.5)
    add_box("MainHall", (-0.18, 0.05, 0.88), (1.85, 1.55, 1.45), m_body)
    add_box("SideWing", (0.85, -0.10, 0.62), (0.72, 1.15, 0.92), m_metal)
    for sx in (-0.65, -0.15):
        add_cyl("Stack", (sx, 0.45, 2.02), 0.16, 1.15, m_metal)
    add_cyl("SodaTank", (0.85, 0.05, 1.42), 0.36, 0.82, m_gold)
    for wx in (-0.65, -0.15, 0.35):
        add_box("Win", (wx, -0.72, 0.92), (0.28, 0.08, 0.36), m_gold)


def build_facility_gold_vault(_params: dict[str, Any]) -> None:
    add_base_plinth(1.38, (0.38, 0.32, 0.20))
    m_gold = make_pvc_material("PureGold", (0.96, 0.76, 0.14), 0.20, metallic=0.88)
    m_marble = make_pvc_material("Marble", (0.96, 0.94, 0.88), 0.30)
    m_glow = make_pvc_material("VaultGlow", (1.0, 0.90, 0.32), 0.15, emission=(1.0, 0.86, 0.22), emission_strength=5.0)
    add_box("VaultBody", (0, 0, 0.92), (1.88, 1.62, 1.52), m_marble)
    add_box("GoldRoof", (0, 0, 1.76), (2.02, 1.76, 0.22), m_gold)
    add_cyl("VaultDoor", (0, -0.82, 0.86), 0.48, 0.18, m_gold, rot=(math.pi / 2, 0, 0))
    add_cyl("DoorWheel", (0, -0.94, 0.86), 0.24, 0.08, m_glow, rot=(math.pi / 2, 0, 0))
    add_cone("GoldCrown", (0, 0, 2.18), 0.46, 0.14, 0.62, m_gold, vertices=8)


def build_doctrine(path_id: str) -> None:
    add_base_plinth(0.88, (0.28, 0.30, 0.34))
    m_metal = make_pvc_material("Metal", (0.42, 0.46, 0.52), 0.32, metallic=0.7)
    if path_id == "commerce":
        m_neon = make_pvc_material("Neon", (0.98, 0.74, 0.12), 0.2, emission=(1.0, 0.76, 0.15), emission_strength=6.5)
        m_pink = make_pvc_material("Pink", (0.96, 0.25, 0.62), 0.2, emission=(0.96, 0.25, 0.62), emission_strength=5.5)
        add_cyl("Pole", (0, 0, 1.05), 0.09, 1.85, m_metal)
        add_box("NeonBoard", (0, 0, 1.68), (1.28, 0.22, 0.68), m_pink)
        add_sphere("GoldCoin", (0, -0.14, 1.68), 0.24, m_neon)
    elif path_id == "combat":
        m_red = make_pvc_material("Red", (0.86, 0.12, 0.16), 0.32, emission=(0.95, 0.15, 0.15), emission_strength=3.0)
        add_box("FortBase", (0, 0, 0.52), (1.15, 1.15, 0.76), m_metal)
        add_cyl("FlagPole", (-0.25, 0, 1.48), 0.07, 1.9, m_metal)
        add_box("RedFlag", (0.24, 0, 2.02), (0.92, 0.10, 0.56), m_red)
    elif path_id == "industry":
        m_org = make_pvc_material("Org", (0.96, 0.46, 0.08), 0.30, emission=(1.0, 0.50, 0.08), emission_strength=4.5)
        add_cyl("Boiler", (0, 0, 0.78), 0.48, 1.24, m_metal)
        add_cyl("Pipe", (0.38, 0, 1.42), 0.14, 1.35, m_metal)
        add_sphere("WorkLight", (0.38, -0.18, 2.05), 0.22, m_org)
    elif path_id == "science":
        m_cyan = make_pvc_material("Cyan", (0.10, 0.88, 0.96), 0.15, emission=(0.12, 0.92, 1.0), emission_strength=7.0)
        add_cyl("Pylon", (0, 0, 0.78), 0.36, 1.25, m_metal)
        add_sphere("HoloCore", (0, 0, 1.72), 0.36, m_cyan)
        bpy.ops.mesh.primitive_torus_add(major_radius=0.62, minor_radius=0.06, location=(0, 0, 1.72), rotation=Euler((0.35, 0.2, 0)))
        torus = bpy.context.active_object
        torus.data.materials.append(m_cyan)
    else:  # culture
        m_gold = make_pvc_material("GoldStatue", (0.98, 0.80, 0.20), 0.22, metallic=0.85)
        m_purp = make_pvc_material("Purp", (0.76, 0.32, 0.96), 0.25, emission=(0.82, 0.35, 0.98), emission_strength=4.5)
        add_cyl("Pedestal", (0, 0, 0.48), 0.54, 0.68, m_purp)
        add_sphere("ChibiBody", (0, 0, 1.12), 0.36, m_gold)
        add_sphere("ChibiHead", (0, 0, 1.66), 0.42, m_gold)
        add_cone("MiniCrown", (0, 0, 2.16), 0.24, 0.08, 0.32, m_gold, vertices=8)


def build_node_crate(_params: dict[str, Any]) -> None:
    m_wood = make_pvc_material("CrateWood", (0.80, 0.52, 0.22), 0.48)
    m_dark = make_pvc_material("CrateTrim", (0.56, 0.32, 0.12), 0.52)
    add_box("Crate1", (-0.28, 0.12, 0.46), (0.92, 0.92, 0.92), m_wood)
    add_box("Crate2", (0.42, -0.22, 0.36), (0.72, 0.72, 0.72), m_dark, rot=(0, 0, 0.3))
    add_box("CrateTop", (-0.10, 0.02, 1.24), (0.68, 0.68, 0.68), m_wood, rot=(0, 0, -0.22))


def build_node_timber(_params: dict[str, Any]) -> None:
    m_log = make_pvc_material("Timber", (0.62, 0.36, 0.16), 0.50)
    m_strap = make_pvc_material("Strap", (0.36, 0.42, 0.48), 0.35, metallic=0.7)
    coords = [(-0.42, 0.24), (0.0, 0.24), (0.42, 0.24), (-0.21, 0.60), (0.21, 0.60), (0.0, 0.96)]
    for i, (cx, cz) in enumerate(coords):
        add_cyl(f"Log_{i}", (cx, 0, cz), 0.20, 1.55, m_log, rot=(math.pi / 2, 0, 0.12))
    add_box("SteelBand", (0, 0, 0.52), (1.12, 0.22, 0.78), m_strap, bevel=0.02)


def build_node_iron_container(_params: dict[str, Any]) -> None:
    m_iron = make_pvc_material("Iron", (0.32, 0.40, 0.50), 0.34, metallic=0.75)
    m_frost = make_pvc_material("Frost", (0.72, 0.92, 1.0), 0.25, subsurface=0.2)
    add_box("Container", (0, 0, 0.66), (1.88, 1.18, 1.26), m_iron)
    for rx in (-0.65, -0.22, 0.22, 0.65):
        add_box("Rib", (rx, -0.60, 0.66), (0.12, 0.08, 1.10), m_iron, bevel=0.02)
    add_box("SnowCap", (0, 0.04, 1.36), (1.82, 1.12, 0.22), m_frost, bevel=0.08)


def build_node_gold_container(_params: dict[str, Any]) -> None:
    m_gold = make_pvc_material("GoldCont", (0.98, 0.78, 0.14), 0.18, metallic=0.9)
    m_glow = make_pvc_material("Glow", (1.0, 0.92, 0.36), 0.15, emission=(1.0, 0.88, 0.24), emission_strength=6.0)
    add_box("Container", (0, 0, 0.68), (1.92, 1.22, 1.30), m_gold)
    add_box("GlowBand", (0, 0, 0.68), (1.98, 1.28, 0.20), m_glow)
    add_cone("Gem", (0, 0, 1.56), 0.34, 0.06, 0.52, m_glow, vertices=6)


def build_obstacle_snow_pile(_params: dict[str, Any]) -> None:
    m_snow = make_pvc_material("Snow", (0.88, 0.95, 1.0), 0.42, subsurface=0.25)
    add_sphere("Mound1", (0, 0, 0.42), 1.15, m_snow, scale=(1.2, 1.0, 0.65))
    add_sphere("Mound2", (-0.52, 0.22, 0.64), 0.72, m_snow, scale=(1.0, 0.9, 0.75))
    add_sphere("Mound3", (0.58, -0.18, 0.48), 0.64, m_snow, scale=(1.1, 0.9, 0.65))


def build_obstacle_rubble(_params: dict[str, Any]) -> None:
    m_rock = make_pvc_material("Concrete", (0.46, 0.48, 0.52), 0.62)
    m_rust = make_pvc_material("Girder", (0.64, 0.30, 0.18), 0.45, metallic=0.6)
    add_box("Chunk1", (-0.36, 0.15, 0.45), (1.1, 0.92, 0.82), m_rock, rot=(0.18, -0.12, 0.3))
    add_box("Chunk2", (0.48, -0.18, 0.38), (0.96, 0.85, 0.72), m_rock, rot=(-0.15, 0.22, -0.4))
    add_box("Chunk3", (0.04, 0.08, 0.92), (0.78, 0.72, 0.64), m_rock, rot=(0.25, 0.18, 0.5))
    add_box("Beam", (0.10, -0.05, 1.15), (1.75, 0.18, 0.18), m_rust, rot=(0.15, 0.42, -0.35), bevel=0.02)


def build_obstacle_ice_wall(_params: dict[str, Any]) -> None:
    m_ice = make_pvc_material("Ice", (0.34, 0.80, 0.98), 0.14, subsurface=0.2, transmission=0.35, emission=(0.12, 0.55, 0.85), emission_strength=0.6)
    spikes = [(-0.72, 0.0, 0.62, 1.45), (-0.18, 0.12, 0.76, 1.98), (0.45, -0.08, 0.68, 1.65), (0.85, 0.06, 0.50, 1.15)]
    for i, (sx, sy, r, h) in enumerate(spikes):
        add_cone(f"Crystal_{i}", (sx, sy, h * 0.5), r, r * 0.14, h, m_ice, vertices=6)


def build_item(item_id: str) -> None:
    if item_id == "item_wood":
        m = make_pvc_material("Plank", (0.84, 0.54, 0.22), 0.44)
        add_box("Plank", (0, 0, 0.35), (1.45, 0.62, 0.34), m)
    elif item_id == "item_scrap":
        m = make_pvc_material("Scrap", (0.48, 0.56, 0.64), 0.28, metallic=0.8)
        add_cyl("Gear", (0, 0, 0.42), 0.62, 0.32, m, vertices=12)
        add_box("Bolt", (0.18, -0.15, 0.68), (0.85, 0.26, 0.26), m, rot=(0, 0, 0.5))
    elif item_id == "item_ice":
        m = make_pvc_material("IceCube", (0.38, 0.86, 1.0), 0.14, emission=(0.20, 0.72, 0.98), emission_strength=1.2)
        add_box("Cube", (0, 0, 0.52), (0.98, 0.98, 0.98), m, rot=(0.2, 0.15, 0.4), bevel=0.12)
    else:
        m_green = make_pvc_material("Cash", (0.16, 0.76, 0.36), 0.35)
        m_band = make_pvc_material("Band", (0.98, 0.86, 0.24), 0.30)
        add_box("Bills", (0, 0, 0.38), (1.35, 0.76, 0.46), m_green)
        add_box("Strap", (0, 0, 0.38), (0.32, 0.82, 0.52), m_band, bevel=0.02)


def build_env_snow_pine(_params: dict[str, Any]) -> None:
    m_trunk = make_pvc_material("Trunk", (0.45, 0.26, 0.14), 0.55)
    m_pine = make_pvc_material("Pine", (0.12, 0.42, 0.28), 0.48)
    m_snow = make_pvc_material("Snow", (0.92, 0.97, 1.0), 0.40, subsurface=0.2)
    add_cyl("Trunk", (0, 0, 0.36), 0.22, 0.72, m_trunk)
    add_cone("Tier1", (0, 0, 1.05), 1.05, 0.25, 1.05, m_pine, vertices=12)
    add_cone("Tier2", (0, 0, 1.68), 0.82, 0.16, 0.95, m_pine, vertices=12)
    add_cone("SnowTip", (0, 0, 2.22), 0.52, 0.04, 0.68, m_snow, vertices=12)


def build_env_campfire_prop(_params: dict[str, Any]) -> None:
    m_drum = make_pvc_material("Drum", (0.46, 0.24, 0.16), 0.45, metallic=0.55)
    m_fire = make_pvc_material("Fire", (1.0, 0.54, 0.08), 0.15, emission=(1.0, 0.48, 0.05), emission_strength=7.5)
    add_cyl("Drum", (0, 0, 0.56), 0.52, 1.05, m_drum)
    add_cone("Flame1", (0, 0, 1.38), 0.42, 0.04, 0.82, m_fire, vertices=10)
    add_cone("Flame2", (0.14, -0.10, 1.24), 0.26, 0.03, 0.56, m_fire, vertices=8)


def build_env_rival_camp(_params: dict[str, Any]) -> None:
    add_base_plinth(1.30, (0.30, 0.26, 0.32))
    m_tent = make_pvc_material("RivalTent", (0.46, 0.16, 0.56), 0.46)
    m_red = make_pvc_material("RivalRed", (0.86, 0.14, 0.22), 0.35)
    m_wood = make_pvc_material("SpikeWood", (0.52, 0.32, 0.16), 0.52)
    add_cone("Tent", (-0.15, 0.10, 0.88), 1.05, 0.12, 1.45, m_tent, vertices=6)
    for sx in (-0.92, -0.52, 0.52, 0.92):
        add_cone("Spike", (sx, -0.82, 0.48), 0.12, 0.03, 0.78, m_wood, vertices=8)
    add_cyl("BannerPole", (0.86, 0.25, 1.18), 0.05, 1.95, m_wood)
    add_box("Banner", (0.86, 0.25, 1.88), (0.62, 0.08, 0.42), m_red)


def build_hq_era(era: int) -> None:
    add_base_plinth(1.65, (0.40, 0.34, 0.28) if era <= 3 else (0.28, 0.32, 0.38))
    if era == 1:
        build_env_campfire_prop({})
        m_cloth = make_pvc_material("Cloth", (0.76, 0.64, 0.46), 0.65)
        add_cone("Tent", (-0.75, 0.45, 0.76), 0.85, 0.15, 1.22, m_cloth, vertices=4)
    elif era == 2:
        m_wood = make_pvc_material("LogWood", (0.68, 0.42, 0.18), 0.46)
        m_roof = make_pvc_material("Roof", (0.72, 0.18, 0.16), 0.40)
        m_win = make_pvc_material("Win", (1.0, 0.86, 0.36), 0.2, emission=(1.0, 0.80, 0.25), emission_strength=4.5)
        add_box("Cabin", (0, 0, 0.86), (2.15, 1.75, 1.38), m_wood)
        add_cone("Roof", (0, 0, 1.92), 1.65, 0.20, 0.92, m_roof, vertices=4)
        bpy.context.active_object.rotation_euler = Euler((0, 0, math.pi / 4))
        add_box("Win", (0.55, -0.88, 0.92), (0.48, 0.10, 0.45), m_win)
    elif era == 3:
        m_brick = make_pvc_material("Brick", (0.66, 0.24, 0.18), 0.50)
        m_copper = make_pvc_material("Copper", (0.82, 0.46, 0.24), 0.28, metallic=0.75)
        m_win = make_pvc_material("Win", (1.0, 0.82, 0.34), 0.2, emission=(1.0, 0.76, 0.22), emission_strength=4.8)
        add_box("Club", (0, 0, 1.05), (2.25, 1.85, 1.75), m_brick)
        add_cyl("Boiler", (-1.15, 0.10, 0.88), 0.38, 1.25, m_copper)
        add_box("Lantern", (0, -0.94, 1.15), (0.34, 0.14, 0.34), m_win)
    elif era == 4:
        m_wall = make_pvc_material("Metro", (0.34, 0.38, 0.44), 0.38)
        m_neon = make_pvc_material("Neon", (0.20, 0.88, 0.98), 0.2, emission=(0.20, 0.88, 0.98), emission_strength=5.5)
        m_win = make_pvc_material("Win", (1.0, 0.84, 0.36), 0.2, emission=(1.0, 0.80, 0.28), emission_strength=4.5)
        add_box("HQ", (0, 0, 1.22), (2.30, 1.80, 2.10), m_wall)
        add_box("Sign", (0, -0.82, 2.38), (1.42, 0.18, 0.34), m_neon)
        for wx in (-0.68, 0.0, 0.68):
            add_box("WinRow", (wx, -0.92, 1.48), (0.38, 0.08, 0.46), m_win)
    elif era == 5:
        m_white = make_pvc_material("Marble", (0.94, 0.95, 0.98), 0.24)
        m_glass = make_pvc_material("Glass", (0.16, 0.42, 0.56), 0.14, metallic=0.35)
        m_cyan = make_pvc_material("Cyan", (0.14, 0.92, 0.98), 0.15, emission=(0.14, 0.92, 1.0), emission_strength=6.5)
        add_box("Mansion", (0, 0, 1.18), (2.45, 1.92, 2.02), m_white)
        add_box("GlassWing", (0.65, -0.15, 1.18), (1.12, 1.72, 1.72), m_glass)
        add_box("ShieldLogo", (0, -0.98, 1.56), (0.48, 0.10, 0.58), m_cyan)
    else:
        m_gold = make_pvc_material("NeoGold", (0.98, 0.78, 0.16), 0.18, metallic=0.90)
        m_cyan = make_pvc_material("Holo", (0.15, 0.94, 1.0), 0.12, emission=(0.15, 0.94, 1.0), emission_strength=7.5)
        m_win = make_pvc_material("Win", (1.0, 0.90, 0.42), 0.15, emission=(1.0, 0.86, 0.30), emission_strength=5.0)
        add_box("BaseTier", (0, 0, 0.68), (2.35, 1.95, 1.05), m_gold)
        add_box("MidTier", (0, 0, 1.76), (1.62, 1.42, 1.28), m_gold)
        add_box("TopTier", (0, 0, 2.68), (1.05, 0.95, 0.85), m_gold)
        add_cone("CrownSpire", (0, 0, 3.38), 0.48, 0.08, 0.68, m_gold, vertices=8)
        for hz in (1.55, 2.25):
            bpy.ops.mesh.primitive_torus_add(major_radius=1.22, minor_radius=0.055, location=(0, 0, hz))
            bpy.context.active_object.data.materials.append(m_cyan)
        add_box("DoorGlow", (0, -0.98, 0.52), (0.62, 0.10, 0.62), m_win)


def dispatch_builder(builder: str, params: dict[str, Any]) -> None:
    if builder == "facility_lemonade_stand":
        build_facility_lemonade_stand(params)
    elif builder == "facility_wood_shed":
        build_facility_wood_shed(params)
    elif builder == "facility_henchman":
        build_facility_henchman(params)
    elif builder == "facility_pizza_stand":
        build_facility_pizza_stand(params)
    elif builder == "facility_turret":
        build_facility_turret(params)
    elif builder == "facility_arcade_corner":
        build_facility_arcade_corner(params)
    elif builder == "facility_bodyguard_post":
        build_facility_bodyguard_post(params)
    elif builder == "facility_soda_factory":
        build_facility_soda_factory(params)
    elif builder == "facility_gold_vault":
        build_facility_gold_vault(params)
    elif builder.startswith("doctrine_"):
        build_doctrine(builder.replace("doctrine_", ""))
    elif builder == "node_crate":
        build_node_crate(params)
    elif builder == "node_timber":
        build_node_timber(params)
    elif builder == "node_iron_container":
        build_node_iron_container(params)
    elif builder == "node_gold_container":
        build_node_gold_container(params)
    elif builder == "obstacle_snow_pile":
        build_obstacle_snow_pile(params)
    elif builder == "obstacle_rubble":
        build_obstacle_rubble(params)
    elif builder == "obstacle_ice_wall":
        build_obstacle_ice_wall(params)
    elif builder.startswith("item_"):
        build_item(builder)
    elif builder == "env_snow_pine":
        build_env_snow_pine(params)
    elif builder == "env_campfire_prop":
        build_env_campfire_prop(params)
    elif builder == "env_rival_camp":
        build_env_rival_camp(params)
    elif builder.startswith("hq_era"):
        build_hq_era(int(builder.replace("hq_era", "")))
    else:
        raise ValueError(f"Unknown builder: {builder}")


def main() -> None:
    args = parse_args()
    spec_path = Path(args.spec)
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    cam_cfg = spec.get("artDirection", {}).get("camera", {})
    elev_deg = float(cam_cfg.get("elevationDeg", 42.0))
    azim_deg = float(cam_cfg.get("azimuthDeg", -35.0))

    only_ids = {s.strip() for s in args.only.split(",") if s.strip()}
    rendered_entries: dict[str, dict[str, Any]] = {}

    for item in spec["assets"]:
        asset_id = item["id"]
        if only_ids and asset_id not in only_ids:
            continue
        if not only_ids and not args.include_hq and item["category"] == "hq":
            continue

        res = int(item["resolution"])
        ortho_scale = float(item.get("orthoScale", 4.5))
        rel_path = item["path"]
        out_path = out_dir / rel_path
        out_path.parent.mkdir(parents=True, exist_ok=True)

        clear_scene()
        configure_render(args.engine, args.samples, res)
        setup_studio_camera_and_lights(ortho_scale, elev_deg=elev_deg, azim_deg=azim_deg)
        dispatch_builder(item["builder"], item.get("params", {}))

        bpy.context.scene.render.filepath = str(out_path)
        bpy.ops.render.render(write_still=True)

        rendered_entries[asset_id] = {
            "id": asset_id,
            "path": rel_path,
            "category": item["category"],
            "source": "blender_colab",
            "width": res,
            "height": res,
            "anchorX": item["anchorX"],
            "anchorY": item["anchorY"],
            "displayWidth": item["displayWidth"],
            "displayHeight": item["displayHeight"],
            "facingDefault": 1,
        }
        print(f"[OK] Rendered {asset_id} -> {out_path}")

    now_iso = datetime.now(timezone.utc).isoformat()
    blender_manifest = {
        "schemaVersion": 1,
        "generatedAt": now_iso,
        "basePath": "/assets/sprites",
        "sources": {
            "blender_colab": {
                "count": len(rendered_entries),
                "updatedAt": now_iso,
                "blenderVersion": bpy.app.version_string,
            }
        },
        "sprites": rendered_entries,
    }
    (out_dir / "manifest_blender.json").write_text(
        json.dumps(blender_manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    if args.merge_manifest:
        base_manifest_path = Path(args.merge_manifest)
        if base_manifest_path.exists():
            merged = json.loads(base_manifest_path.read_text(encoding="utf-8"))
            merged.setdefault("sprites", {}).update(rendered_entries)
            merged.setdefault("sources", {})["blender_colab"] = {
                "count": len(rendered_entries),
                "updatedAt": now_iso,
                "blenderVersion": bpy.app.version_string,
            }
            merged["generatedAt"] = now_iso
            (out_dir / "manifest.json").write_text(
                json.dumps(merged, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
            )
            print(f"[OK] Merged manifest -> {out_dir / 'manifest.json'} (total {len(merged['sprites'])} sprites)")


if __name__ == "__main__":
    main()
