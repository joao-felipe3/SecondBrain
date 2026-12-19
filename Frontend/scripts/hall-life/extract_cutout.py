"""
Recorte por GrabCut para quando o modelo redesenha a placa inteira com outro brilho (o `extract.py` por
diferença de cor então acha que TUDO mudou). Mesmas saídas do `extract.py` (a.png, alpha.png, mask-union.png,
meta.json), então o resto do pipeline (rig, loop_rig, export) segue igual.

A semente vem da diferença de croma contra a placa (ignora brilho) dentro de um retângulo do personagem;
config na vinheta, chave "cutout": {rect: [x, y, w, h] em px da placa, prior?, sure?, open?, erode?}.

Com "cutout": {"masks": [...]} o GrabCut não roda: a máscara é a união de seleções feitas na Adobe
(Photoshop "selecionar por descrição", no quadro A bruto; caminhos relativos a work-*/). Furos menores que
"hole" (fração da placa) são fechados: vão entre dedos sim, vão entre as pernas do banco não.

  HALL_LIFE_ROOM=chronicles python Frontend/scripts/hall-life/extract_cutout.py --only chronicles-mentor
"""
from __future__ import annotations

import argparse
import json

import cv2
import numpy as np
from PIL import Image

import common as C


def chroma(x: np.ndarray) -> np.ndarray:
    return x / (x.sum(2, keepdims=True) + 30)


def adobe_union(cfg: dict, size: tuple[int, int]) -> np.ndarray:
    """União das máscaras da Adobe, reduzida ao tamanho da placa, com os furos pequenos fechados."""
    acc = None
    for rel in cfg["masks"]:
        m = np.asarray(Image.open(C.WORK / rel).convert("L").resize(size, Image.BILINEAR)) > 127
        acc = m if acc is None else acc | m
    m = acc.astype(np.uint8)
    holes = (1 - m).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(holes, connectivity=4)
    limit = cfg.get("hole", 0.002) * m.size
    for i in range(1, n):
        x, y, bw, bh, area = stats[i]
        touches = x == 0 or y == 0 or x + bw == size[0] or y + bh == size[1]
        if not touches and area < limit:
            m[lab == i] = 1
    return m


def cutout(vid: str, v: dict, st: dict) -> None:
    cfg = v["cutout"]
    plate_img = Image.open(C.PLATES / f"{vid}.png").convert("RGB")
    plate = np.asarray(plate_img).astype(np.float32)
    raw = np.asarray(Image.open(C.RAW / vid / f"a-{st['picked']}.png").convert("RGB").resize(plate_img.size, Image.LANCZOS))
    h, w = raw.shape[:2]
    if cfg.get("masks"):
        write(vid, cfg, st, raw, adobe_union(cfg, plate_img.size))
        return
    d = cv2.GaussianBlur(np.abs(chroma(raw.astype(np.float32)) - chroma(plate)).sum(2), (0, 0), 1.5)
    x, y, rw, rh = cfg["rect"]
    inside = np.zeros((h, w), bool)
    inside[y : y + rh, x : x + rw] = True
    mask = np.full((h, w), cv2.GC_BGD, np.uint8)
    mask[inside] = cv2.GC_PR_BGD
    mask[inside & (d > cfg.get("prior", 0.10))] = cv2.GC_PR_FGD
    mask[inside & (d > cfg.get("sure", 0.22))] = cv2.GC_FGD
    for x0, y0, x1, y1, dmax in cfg.get("bg_boxes", []):  # o que NÃO mudou nesta caixa é cenário (banco, parede)
        box = np.zeros((h, w), bool)
        box[y0:y1, x0:x1] = True
        mask[box & (d < dmax)] = cv2.GC_BGD
    bgd, fgd = np.zeros((1, 65)), np.zeros((1, 65))
    cv2.grabCut(cv2.cvtColor(raw, cv2.COLOR_RGB2BGR), mask, None, bgd, fgd, 6, cv2.GC_INIT_WITH_MASK)
    m = ((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD)).astype(np.uint8)
    k = int(cfg.get("open", 7))
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((k, k), np.uint8))
    if cfg.get("hline_open"):  # tira linhas finas de madeira coladas no personagem (só tem espessura vertical < N)
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((int(cfg["hline_open"]), 1), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(m)
    keep = np.zeros_like(m)
    biggest = 1 + int(np.argmax(stats[1:, 4])) if n > 1 else 0
    for i in range(1, n):
        if (i == biggest) if cfg.get("main_only", True) else stats[i, 4] > cfg.get("min_area", 500):
            keep[lab == i] = 1
    cnts, _ = cv2.findContours(keep, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    filled = np.zeros_like(keep)
    cv2.drawContours(filled, cnts, -1, 1, -1)  # fecha os buracos (olho, vão entre dedos)
    union = filled
    for x0, y0, x1, y1, dmax in cfg.get("erase", []):  # tira cenário que o contorno fechou (vão entre cajado e manto)
        box = np.zeros((h, w), bool)
        box[y0:y1, x0:x1] = True
        union[box & (d < dmax)] = 0
    write(vid, cfg, st, raw, union)


def write(vid: str, cfg: dict, st: dict, raw: np.ndarray, union: np.ndarray) -> None:
    e = int(cfg.get("erode", 1))
    core = cv2.erode(union, np.ones((2 * e + 1, 2 * e + 1), np.uint8)) if e else union
    alpha = np.clip(cv2.GaussianBlur(core.astype(np.float32), (0, 0), 0.9), 0, 1)
    ys, xs = np.where(alpha > 0.004)
    by0, by1, bx0, bx1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    out = C.EXTRACT / vid
    out.mkdir(parents=True, exist_ok=True)
    a8 = (alpha * 255).round().astype(np.uint8)
    Image.fromarray(np.dstack([raw, a8])[by0:by1, bx0:bx1], "RGBA").save(out / "a.png")
    Image.fromarray((union * 255).astype(np.uint8)).save(out / "mask-union.png")
    Image.fromarray(a8).save(out / "alpha.png")
    rx, ry = st["rect"][0], st["rect"][1]
    meta = {
        "rect": [int(rx + bx0), int(ry + by0), int(bx1 - bx0), int(by1 - by0)],
        "crop_in_plate": [int(bx0), int(by0), int(bx1), int(by1)],
        "frames": ["a"],
        "params": {"cutout": cfg},
    }
    (out / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"[{vid}] recorte {meta['rect'][2]}x{meta['rect'][3]} em ({meta['rect'][0]}, {meta['rect'][1]}), {union.mean() * 100:.1f}% da placa")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", nargs="*")
    ap.add_argument("--all", action="store_true")
    args = ap.parse_args()
    manifest, state = C.load_manifest(), C.load_state()
    for v in C.select(manifest, args.only, args.all):
        cutout(v["id"], v, state["vignettes"][v["id"]])


if __name__ == "__main__":
    main()
