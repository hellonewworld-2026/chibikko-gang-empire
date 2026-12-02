"""
Blender 4.2 LTS (Google Colab GPU) — Generic GLB/OBJ 3D Model -> 8-Direction x 4-Frame Sprite Sheet Renderer.

Per `blender-google-colab` workflow, run headlessly on Google Colab GPU:
    /content/blender-4.2.3-linux-x64/blender -b \
      --python tools/blender-assets/render_glb_8dir.py -- \
      --model /content/boss_era1_3d/boss_era1_triposr.glb \
      --out /content/boss_era1_3d/frames \
      --id boss_lv1 --samples 24

Imports a .glb/.gltf/.obj mesh (including TripoSR vertex-colored .glb meshes),
normalizes scale & grounding to Z=0, binds vertex color attributes to Principled BSDF
if no image texture is present, and renders 8 directions x 4 stride-bob frames
compatible with `drawAnimatedCharacterSprite` (4x8 sheet, 160x192 per frame).
"""
import argparse
import math
import os
import sys
from collections import deque

import bmesh
import bpy
from mathutils import Euler, Vector


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True, help="Input .glb / .gltf / .obj path")
    parser.add_argument("--out", required=True, help="Output directory for d{0..7}_f{0..3}.png frames")
    parser.add_argument("--id", default="boss_lv1")
    parser.add_argument("--samples", type=int, default=24)
    parser.add_argument("--res-x", type=int, default=160)
    parser.add_argument("--res-y", type=int, default=192)
    parser.add_argument("--pitch-deg", type=float, default=-90.0, help="X rotation in degrees (use -90 to stand TripoSR Z-up GLB upright)")
    parser.add_argument("--yaw-offset-deg", type=float, default=-90.0, help="Extra Z rotation in degrees to align front to -Y (TripoSR GLB uses -90)")
    parser.add_argument("--min-island-ratio", type=float, default=0.02, help="Drop disconnected mesh islands smaller than this fraction of total vertices")
    parser.add_argument("--target-height", type=float, default=1.65)
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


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
    scene.view_settings.view_transform = "Standard"

    # Soft studio 3-point lighting for vibrant PVC toy shading
    world = bpy.data.worlds.new("StudioWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)
        bg.inputs["Strength"].default_value = 0.45
    scene.world = world

    for lname, ltype, energy, loc, rot in [
        ("KeyLight", "SUN", 3.6, (3.2, -3.5, 4.8), (0.85, 0.0, 0.72)),
        ("FillLight", "AREA", 160.0, (-3.4, -2.5, 2.8), (1.05, 0.0, -0.88)),
        ("RimLight", "AREA", 210.0, (0.2, 3.8, 3.6), (-0.9, 0.0, 3.14)),
    ]:
        ldata = bpy.data.lights.new(name=lname, type=ltype)
        ldata.energy = energy
        if ltype == "AREA":
            ldata.size = 3.5
        lobj = bpy.data.objects.new(name=lname, object_data=ldata)
        lobj.location = loc
        lobj.rotation_euler = Euler(rot, "XYZ")
        scene.collection.objects.link(lobj)

    cam_data = bpy.data.cameras.new("IsoCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 2.45
    cam = bpy.data.objects.new("IsoCam", cam_data)
    cam.location = (0.0, -5.2, 2.25)
    direction = Vector((0.0, 0.0, 0.78)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam


def ensure_vertex_color_material(obj):
    mesh = obj.data
    if not isinstance(mesh, bpy.types.Mesh):
        return
    # Check if an existing material already has an image texture linked to Base Color
    for mat in mesh.materials:
        if mat and mat.use_nodes:
            for node in mat.node_tree.nodes:
                if node.type == "TEX_IMAGE" and node.image is not None:
                    return

    # Otherwise wire the mesh's vertex color attribute (e.g. COLOR_0 / Color) into Principled BSDF
    color_attr_name = None
    if hasattr(mesh, "color_attributes") and len(mesh.color_attributes) > 0:
        color_attr_name = mesh.color_attributes[0].name

    mat = bpy.data.materials.new(name=f"{obj.name}_VColMat")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = 0.52
    bsdf.inputs["Metallic"].default_value = 0.0

    if color_attr_name:
        attr_node = nt.nodes.new("ShaderNodeAttribute")
        attr_node.attribute_name = color_attr_name
        nt.links.new(attr_node.outputs["Color"], bsdf.inputs["Base Color"])

    mesh.materials.clear()
    mesh.materials.append(mat)


def remove_small_islands(obj, min_ratio: float):
    """Drop tiny disconnected debris islands (e.g. stray artifacts from reference crop)."""
    if min_ratio <= 0.0 or not isinstance(obj.data, bpy.types.Mesh):
        return
    mesh = obj.data
    total_verts = len(mesh.vertices)
    if total_verts < 100:
        return

    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.verts.ensure_lookup_table()

    visited = set()
    islands = []
    for v in bm.verts:
        if v.index in visited:
            continue
        comp = []
        q = deque([v])
        visited.add(v.index)
        while q:
            cur = q.popleft()
            comp.append(cur)
            for edge in cur.link_edges:
                other = edge.other_vert(cur)
                if other.index not in visited:
                    visited.add(other.index)
                    q.append(other)
        islands.append(comp)

    if len(islands) <= 1:
        bm.free()
        return

    threshold = max(1, int(total_verts * min_ratio))
    drop_verts = []
    for comp in islands:
        if len(comp) < threshold:
            drop_verts.extend(comp)

    if drop_verts and len(drop_verts) < total_verts:
        bmesh.ops.delete(bm, geom=drop_verts, context="VERTS")
        bm.to_mesh(mesh)
        mesh.update()
        print(f"Cleaned {len(drop_verts)} stray debris vertices from {obj.name}")
    bm.free()


def import_and_normalize(
    model_path: str,
    target_height: float,
    pitch_deg: float,
    yaw_offset_deg: float,
    min_island_ratio: float,
):
    ext = os.path.splitext(model_path)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=model_path)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=model_path)
    else:
        raise ValueError(f"Unsupported 3D model format: {ext}")

    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"No mesh objects found in {model_path}")

    # Create hierarchy: CharPivot -> NormHolder -> YawHolder -> PitchHolder -> imported roots
    pivot = bpy.data.objects.new("CharPivot", None)
    norm_holder = bpy.data.objects.new("NormHolder", None)
    yaw_holder = bpy.data.objects.new("YawHolder", None)
    pitch_holder = bpy.data.objects.new("PitchHolder", None)
    for obj in (pivot, norm_holder, yaw_holder, pitch_holder):
        bpy.context.scene.collection.objects.link(obj)
    norm_holder.parent = pivot
    yaw_holder.parent = norm_holder
    pitch_holder.parent = yaw_holder

    roots = [
        o for o in bpy.context.scene.objects
        if o.type in ("MESH", "EMPTY")
        and o not in (pivot, norm_holder, yaw_holder, pitch_holder)
        and o.parent is None
    ]
    bpy.context.view_layer.update()
    for r in roots:
        mat_w = r.matrix_world.copy()
        r.parent = pitch_holder
        r.matrix_world = mat_w

    # Stand TripoSR Z-up GLB upright (-90 deg around X) then rotate yaw around Z so front faces -Y
    pitch_holder.rotation_euler = Euler((math.radians(pitch_deg), 0.0, 0.0), "XYZ")
    yaw_holder.rotation_euler = Euler((0.0, 0.0, math.radians(yaw_offset_deg)), "XYZ")

    for m in meshes:
        remove_small_islands(m, min_island_ratio)
        bpy.context.view_layer.objects.active = m
        try:
            bpy.ops.object.shade_smooth()
        except Exception:
            pass
        ensure_vertex_color_material(m)

    bpy.context.view_layer.update()

    # Compute world-space bounding box across all meshes AFTER upright orientation & debris cleanup
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    for m in meshes:
        for corner in m.bound_box:
            wc = m.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x)
            max_v.y = max(max_v.y, wc.y)
            max_v.z = max(max_v.z, wc.z)

    size = max_v - min_v
    height = max(size.z, 1e-4)
    scale = target_height / height
    center_x = (min_v.x + max_v.x) * 0.5
    center_y = (min_v.y + max_v.y) * 0.5
    bottom_z = min_v.z

    norm_holder.scale = (scale, scale, scale)
    norm_holder.location = (-center_x * scale, -center_y * scale, -bottom_z * scale)
    bpy.context.view_layer.update()
    return pivot


def render_8dir_4frame(pivot, out_dir: str, asset_id: str):
    os.makedirs(out_dir, exist_ok=True)
    scene = bpy.context.scene
    # Directions matching spriteRenderer.ts (facing camera at -Y when d=0):
    # 0:S (-Y), 1:SE (+X,-Y), 2:E (+X), 3:NE (+X,+Y), 4:N (+Y), 5:NW (-X,+Y), 6:W (-X), 7:SW (-X,-Y)
    # In Blender Z-up, rotating (0, -1, 0) by +angle around +Z yields (+sin(angle), -cos(angle), 0).
    frame_poses = [
        (0.0, 0.0, 1.00, 1.00),     # frame 0: neutral
        (0.07, 0.06, 0.97, 1.03),   # frame 1: stride bob A
        (0.0, -0.01, 1.03, 0.97),   # frame 2: plant squash
        (-0.07, 0.06, 0.97, 1.03),  # frame 3: stride bob B
    ]
    for d in range(8):
        angle = d * (math.pi / 4.0)
        for f, (tilt, dz, sx, sz) in enumerate(frame_poses):
            pivot.rotation_euler = Euler((0.0, tilt, angle), "XYZ")
            pivot.location = (0.0, 0.0, dz)
            pivot.scale = (sx, sx, sz)
            scene.render.filepath = os.path.join(out_dir, f"{asset_id}_d{d}_f{f}.png")
            bpy.ops.render.render(write_still=True)


def main():
    args = parse_args()
    clear_scene()
    setup_studio(args.samples, args.res_x, args.res_y)
    pivot = import_and_normalize(
        args.model,
        args.target_height,
        args.pitch_deg,
        args.yaw_offset_deg,
        args.min_island_ratio,
    )
    render_8dir_4frame(pivot, args.out, args.id)
    print(f"Rendered 8x4 turntable frames for {args.id} -> {args.out}")


if __name__ == "__main__":
    main()
