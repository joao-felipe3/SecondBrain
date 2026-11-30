"""Procedural painterly spritesheet generator for torch/hearth and candle flames.

Generates 16-frame seamless looping spritesheets at 128x192 px per frame (2048x192 total),
supersampled 2x and downsampled with Lanczos filtering for smooth, illustrated edges.
"""

from __future__ import annotations

import argparse
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

N_FRAMES = 16
FRAME_W = 128
FRAME_H = 192
SS = 2
W_SS = FRAME_W * SS
H_SS = FRAME_H * SS
Y_BASE_SS = 180.0 * SS  # 90/96 of height -> exact torch cup / candle wick anchor

REPO_ROOT = Path(__file__).resolve().parents[2]
FRONTEND_DIR = REPO_ROOT / "Frontend"

TORCH_OUTPUTS = [
    FRONTEND_DIR / "assets" / "img" / "fire-spritesheet-16.png",
    FRONTEND_DIR / "public" / "images" / "guild" / "fire-spritesheet-16.png",
    FRONTEND_DIR / "public" / "vfx" / "fire-spritesheet-16.png",
]
TORCH_8_OUTPUTS = [
    FRONTEND_DIR / "public" / "images" / "guild" / "fire-spritesheet.png",
    FRONTEND_DIR / "public" / "vfx" / "fire-spritesheet.png",
]
CANDLE_OUTPUTS = [
    FRONTEND_DIR / "assets" / "img" / "candle-spritesheet-16.png",
    FRONTEND_DIR / "public" / "vfx" / "candle-spritesheet-16.png",
]


def smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def smax(a: np.ndarray, b: np.ndarray, k: float = 10.0) -> np.ndarray:
    m = np.maximum(a, b)
    return m + np.log(np.exp(k * (a - m)) + np.exp(k * (b - m))) / k


def lerp_rgb(c0: tuple[int, int, int], c1: tuple[int, int, int], w: np.ndarray) -> np.ndarray:
    w3 = w[..., None]
    a = np.array(c0, dtype=np.float32)
    b = np.array(c1, dtype=np.float32)
    return a * (1.0 - w3) + b * w3


def make_grid() -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    xs = (np.arange(W_SS, dtype=np.float32) + 0.5) / W_SS * 2.0 - 1.0
    ys = np.arange(H_SS, dtype=np.float32) + 0.5
    u_1d = (Y_BASE_SS - ys) / Y_BASE_SS
    x, u = np.meshgrid(xs, u_1d)

    # Anti-bleed edge mask (keeps 4px X / 3px Y margin at 128x192 strictly transparent)
    px_x = np.broadcast_to(np.arange(W_SS, dtype=np.float32)[None, :] / SS, (H_SS, W_SS))
    px_y = np.broadcast_to(np.arange(H_SS, dtype=np.float32)[:, None] / SS, (H_SS, W_SS))
    margin = (
        smoothstep(4.0, 7.5, px_x)
        * smoothstep(4.0, 7.5, FRAME_W - 1.0 - px_x)
        * smoothstep(3.0, 6.5, px_y)
        * smoothstep(3.0, 6.5, FRAME_H - 1.0 - px_y)
    )
    return x, u, margin, px_y


def temperature_to_rgba(
    T: np.ndarray,
    u: np.ndarray,
    x: np.ndarray,
    margin: np.ndarray,
    core_boost: np.ndarray | None = None,
) -> np.ndarray:
    # Painterly soft-cel palette matched to Mural-expandido.webp / Projects-expandido.webp
    # Strictly warm RGB (>= 215 R, >= 95 G) everywhere so normal blending never casts a dark halo.
    c_aura = (255, 152, 42)
    c_outer0 = (244, 118, 22)
    c_outer1 = (253, 165, 36)
    c_mid0 = (254, 198, 44)
    c_mid1 = (255, 224, 70)
    c_core0 = (255, 244, 165)
    c_core1 = (255, 251, 215)

    # Boost temperature in the lower incandescent heart
    T_eff = T.copy()
    if core_boost is not None:
        T_eff = np.clip(T_eff + core_boost, 0.0, 1.15)

    w_outer = smoothstep(0.24, 0.56, T_eff)
    w_mid = smoothstep(0.50, 0.58, T_eff)
    w_mid_grad = smoothstep(0.54, 0.80, T_eff)
    w_core = smoothstep(0.79, 0.86, T_eff)
    w_core_grad = smoothstep(0.82, 1.02, T_eff)

    rgb = lerp_rgb(c_outer0, c_outer1, w_outer)
    rgb = rgb * (1.0 - w_mid[..., None]) + lerp_rgb(c_mid0, c_mid1, w_mid_grad) * w_mid[..., None]
    rgb = rgb * (1.0 - w_core[..., None]) + lerp_rgb(c_core0, c_core1, w_core_grad) * w_core[..., None]

    # Alpha: subtle warm aura outside silhouette, crisp painterly edge at T ~ 0.23..0.29
    aura_alpha = smoothstep(0.08, 0.24, T) * 0.13
    body_alpha = smoothstep(0.23, 0.29, T) * 0.96
    alpha = np.maximum(aura_alpha, body_alpha)

    # Subtle outer tint blend in the aura zone
    body_mask = smoothstep(0.22, 0.28, T)[..., None]
    rgb = np.array(c_aura, dtype=np.float32) * (1.0 - body_mask) + rgb * body_mask

    alpha *= margin
    rgba = np.zeros((H_SS, W_SS, 4), dtype=np.uint8)
    rgba[..., :3] = np.clip(np.round(rgb), 0, 255).astype(np.uint8)
    rgba[..., 3] = np.clip(np.round(alpha * 255.0), 0, 255).astype(np.uint8)
    return rgba


def render_torch_frame(idx: int, x: np.ndarray, u: np.ndarray, margin: np.ndarray) -> Image.Image:
    t = idx / N_FRAMES
    tau = 2.0 * np.pi

    # 1. Main full-bodied central flame with upward S-curve sway
    u_safe = np.clip(u, 0.0, 1.2)
    sway = (u_safe ** 1.25) * (
        0.10 * np.sin(tau * (1.15 * u_safe - t) + 0.3)
        + 0.045 * np.sin(tau * (2.1 * u_safe - 2.0 * t) + 1.7)
    )
    tip_h = 0.87 + 0.035 * np.sin(tau * t + 0.4) + 0.018 * np.cos(tau * 2.0 * t + 1.1)

    # Width profile: rounded base ~0.46, belly ~0.56 at u=0.22, tapering to dancing tip
    base_round = smoothstep(-0.04, 0.035, u)
    width_main = (
        0.48 * np.exp(-((u_safe - 0.21) ** 2) / 0.095)
        + 0.16 * smoothstep(0.0, 0.14, u_safe) * (1.0 - smoothstep(0.28, tip_h, u_safe))
    ) * base_round
    width_main = np.maximum(width_main, 0.06) * (1.0 - smoothstep(tip_h - 0.18, tip_h + 0.02, u))
    dist_main = np.abs(x - sway) / np.maximum(width_main, 0.03)
    f_main = (1.0 - dist_main ** 1.75) * base_round * (1.0 - smoothstep(tip_h - 0.08, tip_h + 0.03, u))
    # Round the bottom cup smoothly instead of a V-pinch
    f_main *= smoothstep(-0.045, 0.05, u - 0.12 * (x ** 2))

    # 2. Alternating left & right secondary tongues (phase-shifted by 0.5 cycle)
    def side_tongue(side: float, phase: float) -> np.ndarray:
        cyc = 0.5 + 0.5 * np.sin(tau * (t + phase))
        h_top = 0.68 + 0.11 * cyc
        cx = side * (0.31 - 0.16 * smoothstep(0.18, h_top, u_safe)) + 0.04 * np.sin(
            tau * (1.4 * u_safe - t + phase)
        )
        w = 0.16 * np.maximum(0.0, np.sin(np.pi * np.clip((u - 0.10) / (h_top - 0.10), 0.0, 1.0))) ** 0.75
        w *= 0.85 + 0.25 * cyc
        d = np.abs(x - cx) / np.maximum(w, 0.02)
        active = smoothstep(0.08, 0.20, u) * (1.0 - smoothstep(h_top - 0.07, h_top + 0.02, u))
        return (1.0 - d ** 1.6) * active * (0.82 + 0.18 * cyc)

    f_left = side_tongue(-1.0, 0.0)
    f_right = side_tongue(1.0, 0.5)

    T = smax(f_main, smax(f_left * 0.92, f_right * 0.92, k=9.0), k=9.0)

    # 3. Upward organic bite-ins & coherent turbulence above u > 0.26 (keep base solid!)
    turb_mask = smoothstep(0.24, 0.55, u)
    bite1 = np.sin(tau * (1.3 * u_safe - t) + 2.4 * x + 0.6)
    bite2 = np.cos(tau * (2.2 * u_safe - 2.0 * t) - 3.1 * x + 1.2)
    T -= turb_mask * (0.075 * np.maximum(0.0, bite1) + 0.045 * np.maximum(0.0, bite2))

    # Smooth field slightly for organic painterly curves
    T = gaussian_filter(T, sigma=1.1)

    # Incandescent heart in lower-center (sized so orange/gold body frames it richly)
    heart_r = np.sqrt(((x - sway * 0.30) / 0.21) ** 2 + ((u - 0.15) / 0.20) ** 2)
    core_boost = 0.26 * np.exp(-(heart_r ** 2) * 1.55) * smoothstep(-0.01, 0.06, u)

    rgba = temperature_to_rgba(T, u, x, margin, core_boost=core_boost)

    # 4. Rising embers / sparks (4 staggered particles, seamless loop)
    ember_phases = [0.0, 0.27, 0.53, 0.79]
    ember_x0 = [-0.14, 0.17, -0.06, 0.11]
    ember_drift = [-0.09, 0.08, 0.10, -0.07]
    for p0, x0, dx in zip(ember_phases, ember_x0, ember_drift):
        life = (t + p0) % 1.0
        eu = 0.56 + 0.37 * life
        ex = x0 + dx * np.sin(np.pi * life) + 0.03 * np.sin(tau * life + p0 * 5.0)
        rad = 0.034 - 0.016 * life
        ed = np.sqrt((x - ex) ** 2 + ((u - eu) * 0.68) ** 2) / rad
        e_alpha = np.exp(-(ed ** 2) * 2.2) * smoothstep(0.0, 0.15, life) * (1.0 - smoothstep(0.72, 1.0, life))
        e_alpha *= margin
        e_rgb = lerp_rgb((255, 246, 175), (255, 148, 34), np.full_like(u, life))

        # Alpha-over composite ember onto flame
        ea = e_alpha[..., None] * 0.92
        cur_rgb = rgba[..., :3].astype(np.float32)
        cur_a = rgba[..., 3:4].astype(np.float32) / 255.0
        out_rgb = e_rgb * ea + cur_rgb * (1.0 - ea)
        out_a = np.clip(ea + cur_a * (1.0 - ea), 0.0, 1.0)
        rgba[..., :3] = np.clip(np.round(out_rgb), 0, 255).astype(np.uint8)
        rgba[..., 3] = np.clip(np.round(out_a[..., 0] * 255.0), 0, 255).astype(np.uint8)

    return downsample_frame(rgba)


def render_candle_frame(idx: int, x: np.ndarray, u: np.ndarray, margin: np.ndarray) -> Image.Image:
    t = idx / N_FRAMES
    tau = 2.0 * np.pi

    # Calm teardrop/almond candle flame: gentle sway & breathing, no chaotic forks or sparks
    u_safe = np.clip(u, 0.0, 1.2)
    sway = (u_safe ** 1.4) * (
        0.068 * np.sin(tau * (0.9 * u_safe - t) + 0.5)
        + 0.022 * np.sin(tau * (1.8 * u_safe - 2.0 * t) + 1.4)
    )
    tip_h = 0.875 + 0.032 * np.sin(tau * t + 0.2)

    base_round = smoothstep(-0.035, 0.045, u)
    # Teardrop profile: rounded base, luminous belly around u=0.25, graceful pointed tip
    belly = 0.44 * np.exp(-((u_safe - 0.24) ** 2) / 0.08) + 0.08 * smoothstep(0.0, 0.22, u_safe)
    taper = 1.0 - smoothstep(0.24, tip_h + 0.02, u_safe) ** 1.35
    width = np.maximum(belly * taper, 0.045) * base_round

    dist = np.abs(x - sway) / np.maximum(width, 0.028)
    T = (1.0 - dist ** 1.85) * base_round * (1.0 - smoothstep(tip_h - 0.08, tip_h + 0.025, u))
    T *= smoothstep(-0.04, 0.045, u - 0.14 * (x ** 2))

    # Very subtle organic ripple near upper third
    T -= smoothstep(0.45, 0.85, u) * 0.022 * np.maximum(0.0, np.sin(tau * (1.5 * u_safe - t) + 1.8 * x))
    T = gaussian_filter(T, sigma=1.15)

    # Bright cream-white inner teardrop core framed by golden-amber body
    heart_r = np.sqrt(((x - sway * 0.40) / 0.18) ** 2 + ((u - 0.17) / 0.19) ** 2)
    core_boost = 0.28 * np.exp(-(heart_r ** 2) * 1.55) * smoothstep(-0.01, 0.06, u)

    rgba = temperature_to_rgba(T, u, x, margin, core_boost=core_boost)
    return downsample_frame(rgba)


def downsample_frame(rgba_ss: np.ndarray) -> Image.Image:
    resized = Image.fromarray(rgba_ss, mode="RGBA").resize((FRAME_W, FRAME_H), Image.Resampling.LANCZOS)
    arr = np.array(resized, dtype=np.uint8)
    # Clamp any Lanczos negative-lobe ringing on low-alpha edges to warm flame tones
    m = arr[..., 3] > 0
    arr[m, 0] = np.maximum(arr[m, 0], 215)
    arr[m, 1] = np.maximum(arr[m, 1], 95)
    return Image.fromarray(arr, mode="RGBA")


def build_sheet(frames: list[Image.Image]) -> Image.Image:
    sheet = Image.new("RGBA", (FRAME_W * len(frames), FRAME_H), (0, 0, 0, 0))
    for i, frame in enumerate(frames):
        sheet.paste(frame, (i * FRAME_W, 0))
    return sheet


def save_outputs(sheet: Image.Image, paths: list[Path]) -> None:
    for p in paths:
        p.parent.mkdir(parents=True, exist_ok=True)
        sheet.save(p, format="PNG", optimize=True)


def composite_on_scene(
    scene_path: Path,
    cx: float,
    top_y: float,
    base_y: float,
    frame: Image.Image,
    crop_pad: int = 40,
) -> Image.Image:
    scene = Image.open(scene_path).convert("RGBA")
    top = top_y + (base_y - top_y) * 0.02
    h = (base_y - top) / (90.0 / 96.0)
    w = h * (FRAME_W / FRAME_H)
    x0 = int(round(cx - w / 2.0))
    y0 = int(round(top))
    tw = max(1, int(round(w)))
    th = max(1, int(round(h)))

    scaled = frame.resize((tw, th), Image.Resampling.LANCZOS)
    rx0 = max(0, x0 - crop_pad)
    ry0 = max(0, y0 - crop_pad)
    rx1 = min(scene.width, x0 + tw + crop_pad)
    ry1 = min(scene.height, y0 + th + crop_pad)

    crop = scene.crop((rx0, ry0, rx1, ry1))
    crop.alpha_composite(scaled, dest=(x0 - rx0, y0 - ry0))
    return crop


def generate_previews(torch_frames: list[Image.Image], candle_frames: list[Image.Image], out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    mural_path = FRONTEND_DIR / "public" / "imagens" / "Mural-expandido.webp"
    projects_path = FRONTEND_DIR / "public" / "imagens" / "Projects-expandido.webp"

    def make_preview(frames: list[Image.Image], crops: list[Image.Image], target: Path) -> None:
        sample_idxs = [0, 2, 4, 6, 8, 10, 12, 14]
        strip_w = FRAME_W * len(sample_idxs)
        crop_h = 260
        resized_crops = [
            c.resize((max(1, int(round(c.width * crop_h / c.height))), crop_h), Image.Resampling.LANCZOS)
            for c in crops
        ]
        total_w = max(strip_w, sum(c.width for c in resized_crops) + 24 * (len(resized_crops) + 1))
        canvas = Image.new("RGBA", (total_w, FRAME_H + crop_h + 36), (26, 18, 14, 255))
        for j, idx in enumerate(sample_idxs):
            canvas.alpha_composite(frames[idx], dest=(j * FRAME_W, 8))
        cx = 24
        for c in resized_crops:
            canvas.alpha_composite(c, dest=(cx, FRAME_H + 24))
            cx += c.width + 24
        canvas.save(target, format="PNG")

    torch_crops = [
        composite_on_scene(mural_path, 520, 971, 1330, torch_frames[0], crop_pad=45),
        composite_on_scene(mural_path, 520, 971, 1330, torch_frames[6], crop_pad=45),
        composite_on_scene(projects_path, 428, 425, 572, torch_frames[4], crop_pad=28),
    ]
    make_preview(torch_frames, torch_crops, out_dir / "torch_preview.png")

    candle_crops = [
        composite_on_scene(mural_path, 1963, 263, 372, candle_frames[0], crop_pad=30),
        composite_on_scene(mural_path, 1963, 263, 372, candle_frames[8], crop_pad=30),
        composite_on_scene(projects_path, 2423, 878, 919, candle_frames[4], crop_pad=22),
    ]
    make_preview(candle_frames, candle_crops, out_dir / "candle_preview.png")


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate painterly torch and candle flame spritesheets.")
    parser.add_argument("--preview", type=Path, default=None, help="Optional directory to save visual previews.")
    args = parser.parse_args()

    x, u, margin, _ = make_grid()
    torch_frames = [render_torch_frame(i, x, u, margin) for i in range(N_FRAMES)]
    candle_frames = [render_candle_frame(i, x, u, margin) for i in range(N_FRAMES)]

    torch_sheet = build_sheet(torch_frames)
    torch_sheet_8 = build_sheet(torch_frames[0::2])
    candle_sheet = build_sheet(candle_frames)

    save_outputs(torch_sheet, TORCH_OUTPUTS)
    save_outputs(torch_sheet_8, TORCH_8_OUTPUTS)
    save_outputs(candle_sheet, CANDLE_OUTPUTS)

    if args.preview is not None:
        generate_previews(torch_frames, candle_frames, args.preview)


if __name__ == "__main__":
    main()
