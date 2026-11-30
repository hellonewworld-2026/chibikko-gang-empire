#!/usr/bin/env python3
"""
Extract transparent PNG sprites from Nano-Banana generated concept/sprite sheets
and build `public/assets/sprites/manifest.json` matching `src/core/assets.ts`.
"""

from __future__ import annotations

import json
import math
import shutil
from collections import deque
from datetime import datetime, timezone
from pathlib import Path
from PIL import Image, ImageDraw

REPO_ROOT = Path("/home/antigravity/hellonewworld-2026/chibikko-gang-empire")
ARTIFACT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/7a03692c-e61a-4cc0-9b77-39189229e05a"
)
PUBLIC_SPRITES_DIR = REPO_ROOT / "public" / "assets" / "sprites"
REF_DIR = REPO_ROOT / "docs" / "references"

SOURCES = {
    "gang": Path("/home/antigravity/gang.jpg"),
    "boss_lineup": ARTIFACT_DIR / "boss_6stage_lineup_1796047765610.jpg",
    "cast_sheet": ARTIFACT_DIR / "cast_characters_sheet_1796047737870.jpg",
    "elite_thug": ARTIFACT_DIR / "enemy_elite_thug_1796049736267.jpg",
    "hq_sheet": ARTIFACT_DIR / "hq_era1_to_6_sheet_1796049738911.jpg",
    "title_keyart": ARTIFACT_DIR / "ui_title_keyart_1796049740932.jpg",
}


def color_dist(a: tuple[int, int, int], b: tuple[int, int, int]) -> float:
    return math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)


def cutout_rgba(
    crop: Image.Image,
    bg_rgb: tuple[int, int, int],
    hard_tol: float = 28.0,
    soft_tol: float = 52.0,
    keep_largest_component: bool = True,
) -> Image.Image:
    """Border flood-fill background removal with soft alpha feathering & defringe."""
    rgb = crop.convert("RGB")
    w, h = rgb.size
    pix = rgb.load()

    visited = bytearray(w * h)
    bg_mask = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def enqueue_if_bg(x: int, y: int) -> None:
        idx = y * w + x
        if visited[idx]:
            return
        if color_dist(pix[x, y], bg_rgb) <= hard_tol:
            visited[idx] = 1
            bg_mask[idx] = 1
            q.append((x, y))

    for x in range(w):
        enqueue_if_bg(x, 0)
        enqueue_if_bg(x, h - 1)
    for y in range(h):
        enqueue_if_bg(0, y)
        enqueue_if_bg(w - 1, y)

    while q:
        x, y = q.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx]:
                    if color_dist(pix[nx, ny], bg_rgb) <= hard_tol:
                        visited[idx] = 1
                        bg_mask[idx] = 1
                        q.append((nx, ny))

    # Optionally keep only the primary foreground connected component (centered bias)
    if keep_largest_component:
        comp_id = [-1] * (w * h)
        best_cid = -1
        best_score = -1.0
        cid = 0
        cx_target, cy_target = w * 0.5, h * 0.5
        for y in range(h):
            for x in range(w):
                idx = y * w + x
                if bg_mask[idx] or comp_id[idx] != -1:
                    continue
                # BFS foreground component
                cq: deque[tuple[int, int]] = deque([(x, y)])
                comp_id[idx] = cid
                count = 0
                sum_x = 0.0
                sum_y = 0.0
                while cq:
                    px, py = cq.popleft()
                    count += 1
                    sum_x += px
                    sum_y += py
                    for nx, ny in ((px - 1, py), (px + 1, py), (px, py - 1), (px, py + 1)):
                        if 0 <= nx < w and 0 <= ny < h:
                            nidx = ny * w + nx
                            if not bg_mask[nidx] and comp_id[nidx] == -1:
                                comp_id[nidx] = cid
                                cq.append((nx, ny))
                # Score favors large components near the crop center
                mean_x = sum_x / count
                mean_y = sum_y / count
                dist_norm = math.hypot((mean_x - cx_target) / max(1, w), (mean_y - cy_target) / max(1, h))
                score = count / (1.0 + dist_norm * 2.5)
                if score > best_score:
                    best_score = score
                    best_cid = cid
                cid += 1

        if best_cid != -1:
            for i in range(w * h):
                if not bg_mask[i] and comp_id[i] != best_cid:
                    bg_mask[i] = 1

    # Soft edge feathering on 1-2px ring adjacent to bg_mask
    rgba = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    out = rgba.load()
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if bg_mask[idx]:
                out[x, y] = (0, 0, 0, 0)
                continue
            r, g, b = pix[x, y]
            # Check if bordering background
            near_bg = False
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < w and 0 <= ny < h and bg_mask[ny * w + nx]:
                    near_bg = True
                    break
            if near_bg:
                d = color_dist((r, g, b), bg_rgb)
                if d < soft_tol:
                    alpha = int(max(0.0, min(1.0, (d - hard_tol * 0.65) / max(1.0, soft_tol - hard_tol * 0.65))) * 255)
                    out[x, y] = (r, g, b, alpha)
                    continue
            out[x, y] = (r, g, b, 255)

    # Tight crop around non-transparent pixels
    bbox = rgba.getbbox()
    if bbox:
        pad = 4
        x0 = max(0, bbox[0] - pad)
        y0 = max(0, bbox[1] - pad)
        x1 = min(w, bbox[2] + pad)
        y1 = min(h, bbox[3] + pad)
        rgba = rgba.crop((x0, y0, x1, y1))
    return rgba


def fit_to_max(im: Image.Image, max_dim: int) -> Image.Image:
    w, h = im.size
    if max(w, h) <= max_dim:
        return im
    scale = max_dim / max(w, h)
    return im.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.Resampling.LANCZOS)


def main() -> None:
    PUBLIC_SPRITES_DIR.mkdir(parents=True, exist_ok=True)
    REF_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Save boss reference image into docs/references/
    shutil.copy2(SOURCES["gang"], REF_DIR / "boss_reference.jpg")

    # Open sheets once
    im_gang = Image.open(SOURCES["gang"]).convert("RGB")
    im_boss = Image.open(SOURCES["boss_lineup"]).convert("RGB")
    im_cast = Image.open(SOURCES["cast_sheet"]).convert("RGB")
    im_elite = Image.open(SOURCES["elite_thug"]).convert("RGB")
    im_hq = Image.open(SOURCES["hq_sheet"]).convert("RGB")

    white_bg = (255, 255, 255)
    elite_bg = im_elite.getpixel((5, 5))
    hq_bg = im_hq.getpixel((5, 5))

    # Sprite extraction table:
    # (id, category, rel_path, source_img, box_or_None, bg_rgb, hard_tol, soft_tol, max_dim, anchorX, anchorY, dispW, dispH, facing)
    specs = [
        # Boss Lv.1..6 (front lineup — tightened bounds to avoid neighboring sleeve/cape)
        ("boss_lv1", "boss", "boss/boss_lv1.png", im_boss, (0, 15, 245, 660), white_bg, 30, 52, 256, 0.5, 0.92, 68, 80, 1),
        ("boss_lv2", "boss", "boss/boss_lv2.png", im_boss, (244, 15, 472, 660), white_bg, 30, 52, 256, 0.5, 0.92, 68, 80, 1),
        ("boss_lv3", "boss", "boss/boss_lv3.png", im_boss, (472, 15, 694, 660), white_bg, 28, 50, 256, 0.5, 0.92, 68, 80, 1),
        ("boss_lv4", "boss", "boss/boss_lv4.png", im_boss, (692, 15, 912, 660), white_bg, 28, 50, 256, 0.5, 0.92, 70, 82, 1),
        ("boss_lv5", "boss", "boss/boss_lv5.png", im_boss, (910, 15, 1118, 660), white_bg, 18, 36, 256, 0.5, 0.92, 72, 86, 1),
        ("boss_lv6", "boss", "boss/boss_lv6.png", im_boss, (1116, 15, 1376, 660), white_bg, 28, 50, 256, 0.5, 0.92, 76, 92, 1),
        # Boss action portrait (gang.jpg)
        ("boss_action_lv3", "boss", "boss/boss_action_lv3.png", im_gang, None, im_gang.getpixel((5, 5)), 24, 45, 320, 0.5, 0.92, 76, 76, -1),

        # Allies (cast top row left 4)
        ("ally_pochi", "ally", "ally/ally_pochi.png", im_cast, (15, 118, 262, 428), white_bg, 24, 44, 220, 0.5, 0.92, 58, 66, 1),
        ("ally_tama", "ally", "ally/ally_tama.png", im_cast, (254, 118, 458, 428), white_bg, 24, 44, 220, 0.5, 0.92, 56, 66, 1),
        ("ally_gori", "ally", "ally/ally_gori.png", im_cast, (456, 115, 602, 428), white_bg, 24, 44, 220, 0.5, 0.92, 62, 74, 1),
        ("ally_kuro", "ally", "ally/ally_kuro.png", im_cast, (596, 118, 782, 428), white_bg, 22, 42, 220, 0.5, 0.92, 56, 66, 1),

        # Enemies (cast top row right 3 + standalone elite thug)
        ("enemy_punk_boy", "enemy", "enemy/enemy_punk_boy.png", im_cast, (782, 118, 958, 428), white_bg, 24, 44, 220, 0.5, 0.92, 58, 68, 1),
        ("enemy_sukeban", "enemy", "enemy/enemy_sukeban.png", im_cast, (956, 118, 1122, 428), white_bg, 24, 44, 220, 0.5, 0.92, 58, 68, 1),
        ("enemy_rival_boss", "enemy", "enemy/enemy_rival_boss.png", im_cast, (1120, 115, 1365, 428), white_bg, 24, 44, 256, 0.5, 0.92, 76, 86, 1),
        ("enemy_elite_thug", "enemy", "enemy/enemy_elite_thug.png", im_elite, None, elite_bg, 26, 48, 256, 0.5, 0.92, 66, 74, 1),

        # Mobs (cast bottom row 6 — all ages & genders)
        ("mob_kid_boy", "mob", "mob/mob_kid_boy.png", im_cast, (245, 486, 408, 735), white_bg, 24, 44, 192, 0.5, 0.92, 44, 54, 1),
        ("mob_kid_girl", "mob", "mob/mob_kid_girl.png", im_cast, (408, 486, 572, 735), white_bg, 24, 44, 192, 0.5, 0.92, 44, 52, 1),
        ("mob_young_woman", "mob", "mob/mob_young_woman.png", im_cast, (572, 465, 755, 735), white_bg, 24, 44, 192, 0.5, 0.92, 48, 60, 1),
        ("mob_auntie", "mob", "mob/mob_auntie.png", im_cast, (755, 470, 960, 735), white_bg, 24, 44, 192, 0.5, 0.92, 50, 60, 1),
        ("mob_grandpa", "mob", "mob/mob_grandpa.png", im_cast, (960, 470, 1158, 735), white_bg, 22, 42, 192, 0.5, 0.92, 48, 58, 1),
        ("mob_grandma", "mob", "mob/mob_grandma.png", im_cast, (1158, 465, 1365, 735), white_bg, 20, 40, 192, 0.5, 0.92, 48, 58, 1),

        # HQ Era 1..6 (2x3 isometric miniature diorama sheet)
        ("hq_era1", "hq", "hq/hq_era1.png", im_hq, (25, 25, 425, 405), hq_bg, 26, 48, 384, 0.5, 0.72, 150, 146, 1),
        ("hq_era2", "hq", "hq/hq_era2.png", im_hq, (435, 25, 840, 405), hq_bg, 26, 48, 384, 0.5, 0.74, 168, 162, 1),
        ("hq_era3", "hq", "hq/hq_era3.png", im_hq, (850, 25, 1245, 405), hq_bg, 26, 48, 384, 0.5, 0.74, 178, 172, 1),
        ("hq_era4", "hq", "hq/hq_era4.png", im_hq, (25, 405, 425, 830), hq_bg, 26, 48, 384, 0.5, 0.75, 192, 188, 1),
        ("hq_era5", "hq", "hq/hq_era5.png", im_hq, (435, 405, 840, 830), hq_bg, 26, 48, 384, 0.5, 0.75, 204, 196, 1),
        ("hq_era6", "hq", "hq/hq_era6.png", im_hq, (850, 405, 1245, 830), hq_bg, 26, 48, 384, 0.5, 0.78, 210, 236, 1),
    ]

    sprites_manifest: dict[str, dict[str, object]] = {}
    thumbs: list[tuple[str, Image.Image]] = []

    for (
        sid,
        cat,
        rel_path,
        src_img,
        box,
        bg_rgb,
        hard_tol,
        soft_tol,
        max_dim,
        ax,
        ay,
        dw,
        dh,
        facing,
    ) in specs:
        crop = src_img.crop(box) if box else src_img
        cut = cutout_rgba(crop, bg_rgb, hard_tol=hard_tol, soft_tol=soft_tol, keep_largest_component=True)
        final_im = fit_to_max(cut, max_dim)

        out_path = PUBLIC_SPRITES_DIR / rel_path
        out_path.parent.mkdir(parents=True, exist_ok=True)
        final_im.save(out_path, format="PNG", optimize=True)

        sprites_manifest[sid] = {
            "id": sid,
            "path": rel_path,
            "category": cat,
            "source": "nano_banana",
            "width": final_im.width,
            "height": final_im.height,
            "anchorX": ax,
            "anchorY": ay,
            "displayWidth": dw,
            "displayHeight": dh,
            "facingDefault": facing,
        }
        thumbs.append((sid, final_im))

    # Title keyart (wide splash illustration)
    ui_dir = PUBLIC_SPRITES_DIR / "ui"
    ui_dir.mkdir(parents=True, exist_ok=True)
    title_im = Image.open(SOURCES["title_keyart"]).convert("RGB")
    title_im.save(ui_dir / "ui_title_keyart.jpg", format="JPEG", quality=88, optimize=True)
    sprites_manifest["ui_title_keyart"] = {
        "id": "ui_title_keyart",
        "path": "ui/ui_title_keyart.jpg",
        "category": "ui",
        "source": "nano_banana",
        "width": title_im.width,
        "height": title_im.height,
        "anchorX": 0.5,
        "anchorY": 0.5,
        "displayWidth": title_im.width,
        "displayHeight": title_im.height,
    }

    now_iso = datetime.now(timezone.utc).isoformat()
    manifest = {
        "schemaVersion": 1,
        "generatedAt": now_iso,
        "basePath": "/assets/sprites",
        "sources": {
            "nano_banana": {
                "count": len(sprites_manifest),
                "updatedAt": now_iso,
            },
            "blender_colab": {
                "count": 0,
                "updatedAt": None,
                "blenderVersion": "4.2.3 LTS",
            },
        },
        "sprites": sprites_manifest,
    }

    manifest_path = PUBLIC_SPRITES_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Build a dark-checkerboard contact sheet in scratch dir to visually inspect cutouts
    cols = 6
    rows = math.ceil(len(thumbs) / cols)
    cell_w, cell_h = 180, 200
    sheet = Image.new("RGBA", (cols * cell_w, rows * cell_h), (30, 41, 59, 255))
    draw = ImageDraw.Draw(sheet)
    for idx, (sid, im) in enumerate(thumbs):
        c = idx % cols
        r = idx // cols
        x0, y0 = c * cell_w, r * cell_h
        # Checkerboard
        for cy in range(0, cell_h - 24, 16):
            for cx in range(0, cell_w, 16):
                col = (51, 65, 85, 255) if ((cx // 16 + cy // 16) % 2 == 0) else (30, 41, 59, 255)
                draw.rectangle([x0 + cx, y0 + cy, x0 + cx + 15, y0 + cy + 15], fill=col)
        # Fit thumbnail
        tw, th = im.size
        s = min((cell_w - 16) / max(1, tw), (cell_h - 36) / max(1, th))
        res = im.resize((max(1, int(tw * s)), max(1, int(th * s))), Image.Resampling.LANCZOS)
        px = x0 + (cell_w - res.width) // 2
        py = y0 + (cell_h - 24 - res.height) // 2
        sheet.alpha_composite(res, (px, py))
        draw.rectangle([x0, y0 + cell_h - 24, x0 + cell_w, y0 + cell_h], fill=(15, 23, 42, 255))
        draw.text((x0 + 6, y0 + cell_h - 18), sid, fill=(248, 250, 252, 255))

    scratch_dir = ARTIFACT_DIR / "scratch"
    scratch_dir.mkdir(parents=True, exist_ok=True)
    contact_path = scratch_dir / "nano_banana_cutout_contact_sheet.png"
    sheet.save(contact_path, format="PNG")
    print(f"Extracted {len(sprites_manifest)} sprites -> {manifest_path}")
    print(f"Contact sheet -> {contact_path}")


if __name__ == "__main__":
    main()
