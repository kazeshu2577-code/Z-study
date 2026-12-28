#!/usr/bin/env python3
"""
Z-study Companion Pack Builder (大肥鱼 · 高精度绿幕/贴纸抠图、去溢色、像素级眨眼合成、底中对齐与 WebP 打包工具)

Usage:
  python build_whale_pack.py --input-dir <raw_dir> --output-dir <pack_dir> [--contact-sheet <png_path>]
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np
from PIL import Image


POSE_SPECS: Dict[str, dict] = {
    "idle":      {"label": "待机微笑", "group": "daily",   "bottom_y": 0.94, "target_h": 0.84, "auto_blink": False},
    "curious":   {"label": "歪头好奇", "group": "daily",   "bottom_y": 0.94, "target_h": 0.84, "auto_blink": True},
    "drift":     {"label": "放空发呆", "group": "daily",   "bottom_y": 0.94, "target_h": 0.84, "auto_blink": False},
    "hello":     {"label": "挥手招呼", "group": "social",  "bottom_y": 0.94, "target_h": 0.85, "auto_blink": False},
    "study":     {"label": "认真看书", "group": "study",   "bottom_y": 0.94, "target_h": 0.84, "auto_blink": True},
    "write":     {"label": "低头记笔记", "group": "study", "bottom_y": 0.94, "target_h": 0.84, "auto_blink": True},
    "think":     {"label": "托腮思考", "group": "study",   "bottom_y": 0.94, "target_h": 0.84, "auto_blink": True},
    "lookup":    {"label": "放大镜查资料", "group": "study", "bottom_y": 0.94, "target_h": 0.85, "auto_blink": False},
    "idea":      {"label": "灵光一闪", "group": "study",   "bottom_y": 0.94, "target_h": 0.85, "auto_blink": False},
    "happy":     {"label": "抱鲸开心", "group": "emotion", "bottom_y": 0.94, "target_h": 0.85, "auto_blink": False},
    "celebrate": {"label": "欢呼雀跃", "group": "emotion", "bottom_y": 0.92, "target_h": 0.86, "auto_blink": False},
    "cheer":     {"label": "握拳加油", "group": "emotion", "bottom_y": 0.94, "target_h": 0.85, "auto_blink": False},
    "shy":       {"label": "捧脸害羞", "group": "emotion", "bottom_y": 0.94, "target_h": 0.84, "auto_blink": False},
    "pout":      {"label": "委屈嘟嘴", "group": "emotion", "bottom_y": 0.94, "target_h": 0.84, "auto_blink": False},
    "rest":      {"label": "端杯喝茶", "group": "cozy",    "bottom_y": 0.94, "target_h": 0.84, "auto_blink": True},
    "snack":     {"label": "吃小点心", "group": "cozy",    "bottom_y": 0.94, "target_h": 0.84, "auto_blink": True},
    "sleep":     {"label": "抱枕打盹", "group": "cozy",    "bottom_y": 0.95, "target_h": 0.77, "auto_blink": False},
    "drag":      {"label": "被拎起来", "group": "physics", "bottom_y": 0.93, "target_h": 0.84, "auto_blink": False},
    "landing":   {"label": "软萌落地", "group": "physics", "bottom_y": 0.95, "target_h": 0.80, "auto_blink": False},
    "peek":      {"label": "探头偷看", "group": "dock",    "bottom_y": 0.98, "target_h": 0.92, "auto_blink": False},
}


def chroma_key_green(img_rgba: np.ndarray) -> np.ndarray:
    """
    Studio-grade green-screen chroma key + edge anti-aliasing + green despill.
    Automatically delegates to die-cut sticker extractor if the image has a white/light background.
    """
    h, w = img_rgba.shape[:2]
    rgb = img_rgba[:, :, :3].astype(np.float32)
    r = rgb[:, :, 0]
    g = rgb[:, :, 1]
    b = rgb[:, :, 2]

    max_rb = np.maximum(r, b)
    g_excess = g - max_rb

    border_pixels = np.concatenate(
        [rgb[0, :, :], rgb[-1, :, :], rgb[:, 0, :], rgb[:, -1, :]], axis=0
    )
    border_g_excess = border_pixels[:, 1] - np.maximum(border_pixels[:, 0], border_pixels[:, 2])
    is_green_bg = float(np.median(border_g_excess)) > 45.0

    if not is_green_bg:
        if img_rgba.shape[2] == 4 and np.min(img_rgba[:, :, 3]) < 240:
            return img_rgba
        return extract_sticker_character(img_rgba)

    bg_candidate = (g_excess > 34.0) & (g > 85.0)
    strong_green_hole = (g_excess > 62.0) & (g > 130.0) & (r < 175.0) & (b < 175.0)

    num_labels, labels = cv2.connectedComponents(bg_candidate.astype(np.uint8), connectivity=8)
    border_labels = set()
    border_labels.update(np.unique(labels[0, :]).tolist())
    border_labels.update(np.unique(labels[-1, :]).tolist())
    border_labels.update(np.unique(labels[:, 0]).tolist())
    border_labels.update(np.unique(labels[:, -1]).tolist())
    border_labels.discard(0)

    outer_bg = np.isin(labels, list(border_labels))
    bg_mask = outer_bg | strong_green_hole

    kernel_band = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
    edge_band = cv2.dilate(bg_mask.astype(np.uint8), kernel_band, iterations=1).astype(bool)

    alpha = np.ones((h, w), dtype=np.float32)
    alpha[bg_mask] = 0.0

    soft_region = edge_band & (~bg_mask)
    soft_alpha = 1.0 - np.clip((g_excess - 14.0) / 54.0, 0.0, 1.0)
    bg_eroded = cv2.erode(bg_mask.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=1).astype(bool)
    inner_edge = bg_mask & (~bg_eroded)
    alpha[soft_region] = soft_alpha[soft_region]
    alpha[inner_edge] = np.minimum(alpha[inner_edge], soft_alpha[inner_edge] * 0.65)

    # Remove tiny stray foreground speckles
    fg_bin = (alpha > 0.25).astype(np.uint8)
    n_fg, fg_labels, fg_stats, _ = cv2.connectedComponentsWithStats(fg_bin, connectivity=8)
    if n_fg > 1:
        areas = fg_stats[1:, cv2.CC_STAT_AREA]
        max_area = int(np.max(areas)) if len(areas) else 0
        min_keep = max(120, int(max_area * 0.002))
        keep_mask = np.zeros((h, w), dtype=bool)
        for lbl in range(1, n_fg):
            if fg_stats[lbl, cv2.CC_STAT_AREA] >= min_keep:
                keep_mask |= fg_labels == lbl
        keep_soft = cv2.dilate(keep_mask.astype(np.uint8), np.ones((5, 5), np.uint8), iterations=1).astype(bool)
        alpha[~keep_soft] = 0.0

    alpha_u8 = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)
    edge_zone = (alpha_u8 > 0) & (alpha_u8 < 250)
    alpha_blur = cv2.GaussianBlur(alpha_u8, (3, 3), 0.65)
    alpha_u8 = np.where(edge_zone, alpha_blur, alpha_u8)
    alpha_u8[alpha_u8 < 8] = 0

    # Green despill
    out_rgb = rgb.copy()
    despill_zone = (edge_band | (alpha_u8 < 252)) & (g > max_rb)
    spill = np.maximum(0.0, g - max_rb)
    out_rgb[:, :, 1] = np.where(despill_zone, max_rb, out_rgb[:, :, 1])
    bright_neutral = despill_zone & (max_rb > 165.0) & (np.abs(r - b) < 35.0)
    boost = np.minimum(spill * 0.18, 255.0 - max_rb)
    out_rgb[:, :, 0] = np.where(bright_neutral, np.clip(out_rgb[:, :, 0] + boost, 0, 255), out_rgb[:, :, 0])
    out_rgb[:, :, 1] = np.where(bright_neutral, np.clip(out_rgb[:, :, 1] + boost, 0, 255), out_rgb[:, :, 1])
    out_rgb[:, :, 2] = np.where(bright_neutral, np.clip(out_rgb[:, :, 2] + boost, 0, 255), out_rgb[:, :, 2])

    semi = (alpha_u8 > 8) & (alpha_u8 < 245)
    if np.any(semi):
        opaque = alpha_u8 >= 240
        if np.any(opaque):
            rgb_u8 = np.clip(out_rgb, 0, 255).astype(np.uint8)
            inpaint_mask = (semi & (g_excess > 18.0)).astype(np.uint8) * 255
            if np.any(inpaint_mask):
                repaired = cv2.inpaint(rgb_u8, inpaint_mask, 2, cv2.INPAINT_TELEA)
                blend = np.clip((g_excess - 18.0) / 36.0, 0.0, 0.85)[:, :, None]
                mixed = out_rgb * (1.0 - blend) + repaired.astype(np.float32) * blend
                out_rgb = np.where((inpaint_mask > 0)[:, :, None], mixed, out_rgb)

    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[:, :, :3] = np.clip(out_rgb, 0, 255).astype(np.uint8)
    out[:, :, 3] = alpha_u8
    return out


def extract_sticker_character(img_rgba: np.ndarray) -> np.ndarray:
    """
    Precision extractor for white-background die-cut chibi stickers (reference sheet).
    Walks straight through the pale-gray sticker die-cut border and white margin right up to the
    character's crisp dark-navy outer lineart, removes floating sticker icons & corner watermarks,
    and eliminates white fringe halos on dark backgrounds.
    """
    h, w = img_rgba.shape[:2]
    rgb = img_rgba[:, :, :3].astype(np.float32)
    cmax = np.max(rgb, axis=2)
    cmin = np.min(rgb, axis=2)
    sat = cmax - cmin
    gray = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]

    # Pale neutral background + thin pale-gray die-cut sticker outline (luminance > 180, low saturation)
    bg_traversable = (gray > 184.0) & (sat < 26.0)
    # Also remove pure bright white even if slightly blue-tinted on sticker margin
    bg_traversable |= (cmin > 236.0) & (sat < 18.0)

    # Flood-fill from image borders
    _, labels = cv2.connectedComponents(bg_traversable.astype(np.uint8), connectivity=4)
    border_labels = set()
    border_labels.update(np.unique(labels[0, :]).tolist())
    border_labels.update(np.unique(labels[-1, :]).tolist())
    border_labels.update(np.unique(labels[:, 0]).tolist())
    border_labels.update(np.unique(labels[:, -1]).tolist())
    border_labels.discard(0)
    outer_bg = np.isin(labels, list(border_labels))

    # Also detect enclosed pure-white gaps (e.g. inside ahoge loop or between curled hair tips)
    # Wait: keep white lace & white apron & white pillow! Those are enclosed by inner navy lines AND
    # have shading/lace texture, whereas true enclosed white holes between hair/ahoge are pure flat 255
    # with zero texture. Keep it conservative: only punch holes that are very bright pure white (cmin > 250)
    # and touch dark blue hair lineart on top half (e.g. ahoge loop).
    fg_raw = ~outer_bg

    # Keep ONLY the largest connected component (the character + touching pillow/bubble),
    # automatically dropping floating sticker hearts, sigh clouds, Zzz text, and corner watermarks!
    n_fg, fg_labels, fg_stats, _ = cv2.connectedComponentsWithStats(fg_raw.astype(np.uint8), connectivity=8)
    if n_fg <= 1:
        return img_rgba
    largest_lbl = 1 + int(np.argmax(fg_stats[1:, cv2.CC_STAT_AREA]))
    char_mask = fg_labels == largest_lbl

    # Punch enclosed pure-white background holes strictly inside the ahoge arch (top 8.5%, ABOVE headband lace)
    # and bottom gap between shoes/socks (bottom 14%)
    ys, xs = np.where(char_mask)
    y_top, y_bot = int(ys.min()), int(ys.max())
    pure_white_ahoge = (cmin > 240.0) & (sat < 10.0)
    pure_white_shoe = (cmin > 246.0) & (sat < 8.0)
    ahoge_zone = np.zeros((h, w), dtype=bool)
    ahoge_zone[y_top : y_top + int((y_bot - y_top) * 0.086), :] = True
    shoe_gap_zone = np.zeros((h, w), dtype=bool)
    shoe_gap_zone[y_bot - int((y_bot - y_top) * 0.14) : y_bot + 1, :] = True

    for zone, pw, mean_thr in ((ahoge_zone, pure_white_ahoge, 246.0), (shoe_gap_zone, pure_white_shoe, 251.5)):
        cand = pw & char_mask & zone
        n_w, w_lbls, w_stats, _ = cv2.connectedComponentsWithStats(cand.astype(np.uint8), connectivity=4)
        for wl in range(1, n_w):
            area = int(w_stats[wl, cv2.CC_STAT_AREA])
            if 40 <= area <= 18000:
                comp = w_lbls == wl
                if float(np.mean(cmin[comp])) > mean_thr:
                    char_mask[comp] = False

    # Build smooth anti-aliased alpha along the character's outer contour
    mask_u8 = char_mask.astype(np.uint8) * 255
    eroded = cv2.erode(mask_u8, np.ones((3, 3), np.uint8), iterations=1)
    boundary = (mask_u8 > 0) & (eroded == 0)

    alpha = mask_u8.astype(np.float32)
    # On the 1px outer boundary where anti-aliasing blends with white background, compute clean coverage
    # Darker outline pixels keep alpha ~ 1.0; pale whitish anti-aliased fringe fades smoothly
    fringe_cov = np.clip((248.0 - gray) / 115.0, 0.0, 1.0)
    # Preserve genuine light-blue/pink translucent edge (e.g. sleep bubble) when saturated
    fringe_cov = np.maximum(fringe_cov, np.clip(sat / 35.0, 0.0, 1.0))
    alpha = np.where(boundary, fringe_cov * 255.0, alpha)

    # Slight 3x3 Gaussian anti-aliasing on boundary only
    alpha_u8 = np.clip(alpha, 0, 255).astype(np.uint8)
    edge_band = cv2.dilate(boundary.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=1).astype(bool)
    alpha_smooth = cv2.GaussianBlur(alpha_u8, (3, 3), 0.55)
    alpha_u8 = np.where(edge_band, alpha_smooth, alpha_u8)
    alpha_u8[alpha_u8 < 10] = 0

    # De-fringe white background contamination on semi-transparent boundary pixels (eliminates white halo on dark mode!)
    out_rgb = rgb.copy()
    semi = (alpha_u8 >= 10) & (alpha_u8 < 240)
    if np.any(semi):
        a_f = np.maximum(alpha_u8.astype(np.float32) / 255.0, 0.15)
        # Un-blend white (255,255,255) background: C_fg = (C_obs - (1-a)*255) / a
        unblended = np.clip((rgb - (1.0 - a_f[:, :, None]) * 255.0) / a_f[:, :, None], 0.0, 255.0)
        # Blend 75% toward unblended color to prevent harsh dark artifacts while killing white fringe
        out_rgb = np.where(semi[:, :, None], rgb * 0.25 + unblended * 0.75, out_rgb)

    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[:, :, :3] = np.clip(out_rgb, 0, 255).astype(np.uint8)
    out[:, :, 3] = alpha_u8
    return out


def synthesize_blink_frame(
    target_rgba: np.ndarray,
    idle_rgba: np.ndarray,
    idle_blink_rgba: np.ndarray,
) -> Optional[np.ndarray]:
    """
    Synthesize a 100% pixel-locked blink frame for an open-eyed standing pose (study, write, think, curious)
    by aligning the exact eye-region delta from (idle -> idle_blink) onto target_rgba while preserving
    overlapping blue hair bangs cleanly.
    """
    if target_rgba.shape != idle_rgba.shape or idle_rgba.shape != idle_blink_rgba.shape:
        return None
    h, w = target_rgba.shape[:2]

    # Measure exact difference mask between idle and idle_blink inside the eye band (y: 28%..52%, x: 30%..70%)
    y1, y2 = int(h * 0.28), int(h * 0.52)
    x1, x2 = int(w * 0.30), int(w * 0.70)

    diff = np.abs(idle_rgba[:, :, :3].astype(np.float32) - idle_blink_rgba[:, :, :3].astype(np.float32))
    diff_mag = np.max(diff, axis=2)
    eye_mask = np.zeros((h, w), dtype=np.float32)
    roi_diff = diff_mag[y1:y2, x1:x2]
    eye_roi = (roi_diff > 18.0).astype(np.uint8)
    # Dilate slightly and smooth for seamless transition on cheek/eyelid skin
    eye_roi = cv2.dilate(eye_roi, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)), iterations=1)
    eye_roi_f = cv2.GaussianBlur(eye_roi.astype(np.float32), (9, 9), 2.4)
    eye_mask[y1:y2, x1:x2] = np.clip(eye_roi_f, 0.0, 1.0)

    if float(np.sum(eye_mask > 0.5)) < 200:
        return None

    # Find sub-pixel / pixel alignment between target face and idle face using eye+brow region
    t_gray = cv2.cvtColor(target_rgba[:, :, :3], cv2.COLOR_RGB2GRAY)
    i_gray = cv2.cvtColor(idle_rgba[:, :, :3], cv2.COLOR_RGB2GRAY)
    search_pad = 24
    sy1, sy2 = max(0, y1 - search_pad), min(h, y2 + search_pad)
    sx1, sx2 = max(0, x1 - search_pad), min(w, x2 + search_pad)
    res = cv2.matchTemplate(t_gray[sy1:sy2, sx1:sx2], i_gray[y1:y2, x1:x2], cv2.TM_CCOEFF_NORMED)
    _, max_val, _, max_loc = cv2.minMaxLoc(res)
    if max_val < 0.72:
        # Face angle/expression differs too much (e.g. tilted head) — skip rather than risk artifacts!
        return None

    dx = (sx1 + max_loc[0]) - x1
    dy = (sy1 + max_loc[1]) - y1

    # Shift idle_blink and eye_mask by (dx, dy)
    M = np.float32([[1, 0, dx], [0, 1, dy]])
    shifted_blink = cv2.warpAffine(
        idle_blink_rgba[:, :, :3], M, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE
    )
    shifted_mask = cv2.warpAffine(
        eye_mask, M, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0
    )

    # Preserve center blue hair bangs in target_rgba if any bang strand overlaps the shifted mask
    t_rgb = target_rgba[:, :, :3].astype(np.float32)
    b_rgb = shifted_blink.astype(np.float32)
    # Match slight skin brightness difference between idle and target
    skin_ring = (shifted_mask > 0.08) & (shifted_mask < 0.45) & (t_rgb[:, :, 0] > 215) & (t_rgb[:, :, 2] > 180)
    if np.sum(skin_ring) > 60:
        delta_rgb = np.median(t_rgb[skin_ring] - b_rgb[skin_ring], axis=0)
        delta_rgb = np.clip(delta_rgb, -14.0, 14.0)
        b_rgb = np.clip(b_rgb + delta_rgb[None, None, :], 0.0, 255.0)

    # Also protect any pixels in target that are distinctly blue hair bangs NOT present in idle_blink eyes
    # (note: open sapphire eyes ARE blue, so only protect hair where idle_blink ITSELF is already blue hair!)
    blink_is_hair = (b_rgb[:, :, 2] - b_rgb[:, :, 0] > 22.0) & (b_rgb[:, :, 0] < 165.0)
    eff_mask = np.where(blink_is_hair, 0.0, shifted_mask)
    eff_mask = cv2.GaussianBlur(eff_mask.astype(np.float32), (3, 3), 0.7)

    out = target_rgba.copy()
    blended = t_rgb * (1.0 - eff_mask[:, :, None]) + b_rgb * eff_mask[:, :, None]
    out[:, :, :3] = np.clip(blended, 0, 255).astype(np.uint8)
    return out


def crop_and_align(
    rgba: np.ndarray,
    canvas_size: int = 512,
    bottom_y: float = 0.94,
    target_h: float = 0.84,
    ref_crop_box: Optional[Tuple[int, int, int, int]] = None,
) -> Tuple[Image.Image, Tuple[int, int, int, int]]:
    h, w = rgba.shape[:2]
    if ref_crop_box is not None:
        x0, y0, x1, y1 = ref_crop_box
    else:
        ys, xs = np.where(rgba[:, :, 3] > 20)
        if len(xs) == 0 or len(ys) == 0:
            raise ValueError("Empty foreground after keying")
        pad = 4
        x0 = max(0, int(xs.min()) - pad)
        y0 = max(0, int(ys.min()) - pad)
        x1 = min(w, int(xs.max()) + pad + 1)
        y1 = min(h, int(ys.max()) + pad + 1)

    crop = rgba[y0:y1, x0:x1]
    ch, cw = crop.shape[:2]

    max_h = canvas_size * target_h
    max_w = canvas_size * 0.90
    scale = min(max_h / max(1, ch), max_w / max(1, cw))
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))

    # Premultiplied resize prevents dark/green halo bleeding during Lanczos downsampling
    pil_crop = Image.fromarray(crop, mode="RGBA")
    arr = np.asarray(pil_crop, dtype=np.float32)
    a = arr[:, :, 3:4] / 255.0
    premul = np.concatenate([arr[:, :, :3] * a, arr[:, :, 3:4]], axis=2)
    premul_u8 = np.clip(premul, 0, 255).astype(np.uint8)
    resized_pm = Image.fromarray(premul_u8, mode="RGBA").resize((nw, nh), Image.Resampling.LANCZOS)
    r_arr = np.asarray(resized_pm, dtype=np.float32)
    ra = r_arr[:, :, 3:4]
    rgb_out = np.where(ra > 1.0, np.clip(r_arr[:, :, :3] / np.maximum(ra / 255.0, 1e-4), 0, 255), 0)
    final_crop = Image.fromarray(
        np.concatenate([rgb_out, ra], axis=2).astype(np.uint8), mode="RGBA"
    )

    canvas = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    crop_alpha = np.asarray(final_crop)[:, :, 3]
    cx_box = nw * 0.5
    ys_m, xs_m = np.where(crop_alpha > 40)
    cx_mass = float(np.mean(xs_m)) if len(xs_m) else cx_box
    anchor_x = cx_box * 0.72 + cx_mass * 0.28
    px = int(round(canvas_size * 0.5 - anchor_x))
    px = max(4, min(canvas_size - nw - 4, px))
    py = int(round(canvas_size * bottom_y - nh))
    py = max(4, min(canvas_size - nh - 2, py))

    canvas.alpha_composite(final_crop, (px, py))
    return canvas, (x0, y0, x1, y1)


def make_peek_portrait(source_rgba: np.ndarray, size: int = 256) -> Image.Image:
    """Create a cute zoomed head+ahoge+ears portrait for the docked side tab."""
    ys, xs = np.where(source_rgba[:, :, 3] > 20)
    y0, y1 = int(ys.min()), int(ys.max())
    x0, x1 = int(xs.min()), int(xs.max())
    ch = y1 - y0
    cw = x1 - x0
    # Crop upper 62% (ahoge, lace headband, whale-fin ears, big sparkling eyes, raised cheek-tapping hand)
    cy0 = max(0, y0 - 8)
    cy1 = min(source_rgba.shape[0], y0 + int(ch * 0.64))
    cx_mid = (x0 + x1) // 2
    half = int(max(cw * 0.44, (cy1 - cy0) * 0.52))
    cx0 = max(0, cx_mid - half)
    cx1 = min(source_rgba.shape[1], cx_mid + half)
    crop = source_rgba[cy0:cy1, cx0:cx1]
    im, _ = crop_and_align(crop, canvas_size=size, bottom_y=0.98, target_h=0.94)
    return im


def make_contact_sheet(images: List[Tuple[str, Image.Image]], out_path: Path) -> None:
    if not images:
        return
    cols = 5
    rows = math.ceil(len(images) / cols)
    cell = 240
    sheet = Image.new("RGB", (cols * cell, rows * cell), (30, 34, 46))
    sheet_arr = np.asarray(sheet).copy()

    for idx, (name, im) in enumerate(images):
        r = idx // cols
        c = idx % cols
        x0 = c * cell
        y0 = r * cell
        sheet_arr[y0 : y0 + cell, x0 : x0 + cell // 2] = (23, 28, 40)
        sheet_arr[y0 : y0 + cell, x0 + cell // 2 : x0 + cell] = (244, 247, 252)
        sheet_arr[y0 : y0 + 1, x0 : x0 + cell] = (110, 125, 150)
        sheet_arr[y0 : y0 + cell, x0 : x0 + 1] = (110, 125, 150)

        thumb = im.resize((cell - 16, cell - 16), Image.Resampling.LANCZOS)
        t_arr = np.asarray(thumb, dtype=np.float32)
        ta = t_arr[:, :, 3:4] / 255.0
        bg_slice = sheet_arr[y0 + 8 : y0 + cell - 8, x0 + 8 : x0 + cell - 8].astype(np.float32)
        comp = t_arr[:, :, :3] * ta + bg_slice * (1.0 - ta)
        sheet_arr[y0 + 8 : y0 + cell - 8, x0 + 8 : x0 + cell - 8] = np.clip(comp, 0, 255).astype(np.uint8)

        cv2.rectangle(sheet_arr, (x0 + 4, y0 + cell - 24), (x0 + cell - 4, y0 + cell - 4), (15, 20, 32), -1)
        cv2.putText(
            sheet_arr,
            name,
            (x0 + 10, y0 + cell - 9),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.46,
            (240, 248, 255),
            1,
            cv2.LINE_AA,
        )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(sheet_arr, mode="RGB").save(out_path)


def build_pack(input_dir: Path, output_dir: Path, contact_sheet: Optional[Path], size: int) -> None:
    poses_out = output_dir / "poses"
    poses_out.mkdir(parents=True, exist_ok=True)

    raw_files: Dict[str, Path] = {}
    for p in sorted(input_dir.iterdir()):
        if p.is_file() and p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}:
            raw_files[p.stem.lower()] = p

    matted_raw: Dict[str, np.ndarray] = {}
    crop_boxes: Dict[str, Tuple[int, int, int, int]] = {}
    qa_tiles: List[Tuple[str, Image.Image]] = []
    manifest_poses: Dict[str, dict] = {}

    ordered_keys = [k for k in POSE_SPECS.keys() if k in raw_files]
    extra_keys = [k for k in sorted(raw_files.keys()) if k not in POSE_SPECS and not k.endswith("_blink")]
    blink_keys = [k for k in sorted(raw_files.keys()) if k.endswith("_blink")]

    for key in ordered_keys + extra_keys:
        spec = POSE_SPECS.get(key, {"label": key, "group": "extra", "bottom_y": 0.94, "target_h": 0.84})
        raw_img = Image.open(raw_files[key]).convert("RGBA")
        matted = chroma_key_green(np.asarray(raw_img))
        matted_raw[key] = matted
        aligned, box = crop_and_align(
            matted,
            canvas_size=size,
            bottom_y=spec["bottom_y"],
            target_h=spec["target_h"],
        )
        crop_boxes[key] = box
        rel_path = f"poses/{key}.webp"
        aligned.save(output_dir / rel_path, format="WEBP", quality=92, method=6)
        qa_tiles.append((key, aligned))
        manifest_poses[key] = {
            "label": spec["label"],
            "group": spec["group"],
            "image": rel_path,
        }
        print(f"[ok] {key} -> {rel_path} ({(output_dir / rel_path).stat().st_size // 1024} KB)")

    # Explicit *_blink frames
    for bkey in blink_keys:
        parent = bkey[: -len("_blink")]
        if parent not in manifest_poses:
            continue
        spec = POSE_SPECS.get(parent, {"bottom_y": 0.94, "target_h": 0.84})
        raw_img = Image.open(raw_files[bkey]).convert("RGBA")
        matted = chroma_key_green(np.asarray(raw_img))
        matted_raw[bkey] = matted
        parent_raw = Image.open(raw_files[parent])
        ref_box = crop_boxes.get(parent) if raw_img.size == parent_raw.size else None
        aligned, _ = crop_and_align(
            matted,
            canvas_size=size,
            bottom_y=spec["bottom_y"],
            target_h=spec["target_h"],
            ref_crop_box=ref_box,
        )
        rel_path = f"poses/{bkey}.webp"
        aligned.save(output_dir / rel_path, format="WEBP", quality=92, method=6)
        qa_tiles.append((bkey, aligned))
        manifest_poses[parent]["blink"] = rel_path
        print(f"[ok] {bkey} -> {rel_path} (explicit blink of {parent})")

    # Synthesize pixel-locked blinks for compatible open-eyed standing poses (study, write, think, curious)
    if "idle" in matted_raw and "idle_blink" in matted_raw:
        for key, spec in POSE_SPECS.items():
            if not spec.get("auto_blink"):
                continue
            if key not in matted_raw or "blink" in manifest_poses.get(key, {}):
                continue
            syn = synthesize_blink_frame(matted_raw[key], matted_raw["idle"], matted_raw["idle_blink"])
            if syn is None:
                continue
            aligned, _ = crop_and_align(
                syn,
                canvas_size=size,
                bottom_y=spec["bottom_y"],
                target_h=spec["target_h"],
                ref_crop_box=crop_boxes.get(key),
            )
            bkey = f"{key}_blink"
            rel_path = f"poses/{bkey}.webp"
            aligned.save(output_dir / rel_path, format="WEBP", quality=92, method=6)
            qa_tiles.append((bkey, aligned))
            manifest_poses[key]["blink"] = rel_path
            print(f"[ok] {bkey} -> {rel_path} (synthesized pixel-locked blink of {key})")

    # Dedicated docked peeking portrait if not manually supplied
    if "peek" not in manifest_poses and ("curious" in matted_raw or "hello" in matted_raw):
        src = matted_raw.get("curious", matted_raw.get("hello"))
        peek_im = make_peek_portrait(src, size=256)
        rel_path = "poses/peek.webp"
        peek_im.save(output_dir / rel_path, format="WEBP", quality=92, method=6)
        qa_tiles.append(("peek", peek_im))
        manifest_poses["peek"] = {"label": "探头偷看", "group": "dock", "image": rel_path}
        print(f"[ok] peek -> {rel_path} ({(output_dir / rel_path).stat().st_size // 1024} KB)")

    manifest = {
        "schema": "zstudy-companion-pack/v2",
        "id": "whale-maid",
        "name": "大肥鱼",
        "subtitle": "Q 版蓝鲸女仆 · 2.5D 高精立绘",
        "version": "2.0.0",
        "kind": "mesh2d",
        "anchor": "bottom-center",
        "canvas": {"width": size, "height": size},
        "preview": "poses/peek.webp" if "peek" in manifest_poses else "poses/idle.webp",
        "poses": manifest_poses,
    }
    (output_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"[done] Wrote manifest.json with {len(manifest_poses)} poses ({len(qa_tiles)} total sprites).")

    if contact_sheet:
        make_contact_sheet(qa_tiles, contact_sheet)
        print(f"[qa] Saved contact sheet to {contact_sheet}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input-dir", required=True, type=Path)
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--contact-sheet", type=Path, default=None)
    parser.add_argument("--size", type=int, default=512)
    args = parser.parse_args()
    build_pack(args.input_dir, args.output_dir, args.contact_sheet, args.size)


if __name__ == "__main__":
    main()
