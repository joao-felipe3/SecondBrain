"""
Monta o herói para o site, sem Gemini: extrai os itens, confere cada tier × item e exporta.

  python Frontend/scripts/hero-avatar/build.py [--check]     # --check: só confere, não grava no site

1. Item = diferença entre work/chosen/<item>.png e o tier 1 (mesmas funções do extract.py do Hall Life),
   limitada ao lockRect do slot, com borda suave. Sai um WebP com alfa recortado à caixa do item.
2. "Arrasto": pixels do item que são só o tier 1 copiado (o modelo redesenha a roupa em volta) e que, num tier
   mais alto, cobririam uma roupa diferente. Acima do limite, o item precisa de uma versão própria daquele tier
   (`overrides` no hero.json: { "<tier>": "<id da imagem escolhida>" }).
3. Folha tier × item em work/previews/matrix.jpg, tiers e itens em public/imagens/hero/ e o manifesto em
   assets/data/hero-avatar.json.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent / "hall-life"))
from extract import DEFAULTS, delta_e, feather, to_np  # noqa: E402

FRONTEND = HERE.parents[1]
MANIFEST = HERE / "hero.json"
CHOSEN = HERE / "work" / "chosen"
PREVIEWS = HERE / "work" / "previews"
PUBLIC = FRONTEND / "public" / "imagens" / "hero"
DATA = FRONTEND / "assets" / "data" / "hero-avatar.json"
URL = "/imagens/hero"

CARRY_LIMIT = 0.03  # fração da área do item que pode ser roupa do tier 1 sobre roupa diferente
EXTRACT = {**DEFAULTS, "threshold": 10.0, "min_area": 0.0008, "close": 11, "grow": 2, "feather": 2.0}


def rect_mask(shape: tuple[int, int], r: list[float]) -> np.ndarray:
    h, w = shape
    m = np.zeros((h, w), np.uint8)
    m[round(r[1] * h): round(r[3] * h), round(r[0] * w): round(r[2] * w)] = 1
    return m


def item_mask(de: np.ndarray, p: dict, max_hole: float = 0.0015) -> np.ndarray:
    """Como o change_mask do Hall Life, mas só fecha buracos PEQUENOS: o vão entre as abas da capa é o
    personagem do tier 1 e não pode entrar no item (senão a calça do aprendiz aparece em todo tier)."""
    de = cv2.GaussianBlur(de, (0, 0), p["blur"])
    m = (de > p["threshold"]).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (p["close"], p["close"]))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, k)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(m, 8)
    keep = np.zeros_like(m)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= p["min_area"] * m.size:
            keep[labels == i] = 1
    n, labels, stats, _ = cv2.connectedComponentsWithStats((1 - keep).astype(np.uint8), 4)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] < max_hole * m.size:
            keep[labels == i] = 1
    return keep


def main_parts(m: np.ndarray, share: float = 0.2) -> np.ndarray:
    """Só os pedaços grandes (>= share do maior): some o rejunte e o chão que o modelo redesenhou."""
    n, labels, stats, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8), 8)
    if n <= 1:
        return m
    areas = stats[1:, cv2.CC_STAT_AREA]
    big = [i + 1 for i, a in enumerate(areas) if a >= share * areas.max()]
    return np.isin(labels, big).astype(np.uint8)


def extract_item(item: np.ndarray, base: np.ndarray, lock: list[float], keep_out: list[list[float]] = ()) -> np.ndarray:
    """Alfa 0..1 do item sobre a base (as imagens escolhidas já saem alinhadas pelo generate.py pick).

    keep_out: regiões travadas (rosto, mão) que nunca entram num item, porque o tier mostra a versão dele."""
    de = delta_e(item, base)
    region = rect_mask(base.shape[:2], lock)
    for r in keep_out:
        region = region * (1 - rect_mask(base.shape[:2], r))
    m = item_mask(de, EXTRACT) * region
    # rejunte e contorno redesenhados são linhas finas: o "miolo" sai por abertura grossa e do resto só fica
    # o que encosta nele (contorno, bigodes do gato), não as linhas soltas que o fechamento emendou
    core = main_parts(cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))))
    m = m * cv2.dilate(core, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
    alpha = feather(m.astype(np.uint8), EXTRACT) * region
    # pixel igual ao tier 1 não é item: deixa o tier de baixo aparecer (rampa suave de ΔE 4 a 10)
    same = np.clip((cv2.GaussianBlur(de, (0, 0), 1.2) - 4) / 6, 0, 1)
    return alpha * same


def carry(item: np.ndarray, alpha: np.ndarray, base: np.ndarray, tier: np.ndarray) -> float:
    """Fração do item que repete o tier 1 onde o tier atual é diferente (vira 'remendo' de roupa velha)."""
    inside = alpha > 0.5
    if not inside.any():
        return 0.0
    copied = delta_e(item, base) < 6
    differs = delta_e(tier, base) > 12
    return float((inside & copied & differs).sum() / inside.sum())


def compose(tier: np.ndarray, layers: list[tuple[np.ndarray, np.ndarray]]) -> np.ndarray:
    out = tier.astype(np.float32)
    for rgb, a in layers:
        out = rgb * a[..., None] + out * (1 - a[..., None])
    return out.clip(0, 255).astype(np.uint8)


def bbox(alpha: np.ndarray) -> tuple[int, int, int, int]:
    ys, xs = np.nonzero(alpha > 0.01)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--check", action="store_true")
    args = p.parse_args()

    m = json.loads(MANIFEST.read_text(encoding="utf-8"))
    tiers = {t["id"]: to_np(Image.open(CHOSEN / f"{t['id']}.png")) for t in m["tiers"]}
    base_id = m["tiers"][0]["id"]
    base = tiers[base_id]
    h, w = base.shape[:2]

    items: dict[str, dict] = {}
    failed = []
    for it in m["items"]:
        lock = m["slots"][it["slot"]]["lockRect"]
        srcs = {base_id: it["id"], **it.get("overrides", {})}
        per_tier = {}
        for tid in tiers:
            src_id = srcs.get(tid, it["id"])
            rgb = to_np(Image.open(CHOSEN / f"{src_id}.png"))
            ref = tiers[tid] if tid in srcs and tid != base_id else base
            alpha = extract_item(rgb, ref, lock, m["keepOut"]["rects"])
            c = carry(rgb, alpha, ref, tiers[tid])
            ok = c <= CARRY_LIMIT
            print(f"  {it['id']:<14} × {tid:<12} arrasto {c:6.1%} {'ok' if ok else 'REPROVADO'}"
                  f"{'' if src_id == it['id'] else f'  (versão {src_id})'}")
            if not ok:
                failed.append((it["id"], tid))
            per_tier[tid] = {"rgb": rgb, "alpha": alpha, "src": src_id}
        items[it["id"]] = per_tier

    # folha tier × (nada, cada item, tudo junto)
    th = 360
    tw = round(th * w / h)
    cols = ["-"] + [it["id"] for it in m["items"]] + ["tudo"]
    sheet = Image.new("RGB", (12 + len(cols) * (tw + 8), 28 + len(tiers) * (th + 8)), (24, 18, 14))
    d = ImageDraw.Draw(sheet)
    order = sorted(m["items"], key=lambda it: m["slots"][it["slot"]]["z"])
    for r, tid in enumerate(tiers):
        for c, col in enumerate(cols):
            if col == "-":
                img = tiers[tid]
            elif col == "tudo":
                img = compose(tiers[tid], [(items[it["id"]][tid]["rgb"], items[it["id"]][tid]["alpha"]) for it in order])
            else:
                img = compose(tiers[tid], [(items[col][tid]["rgb"], items[col][tid]["alpha"])])
            x, y = 12 + c * (tw + 8), 24 + r * (th + 8)
            sheet.paste(Image.fromarray(img).resize((tw, th), Image.LANCZOS), (x, y))
            if (col, tid) in [(i, t) for i, t in failed]:
                d.rectangle([x, y, x + tw - 1, y + th - 1], outline=(255, 60, 60), width=4)
            if r == 0:
                d.text((x + 4, 6), col, fill=(255, 220, 120))
    PREVIEWS.mkdir(parents=True, exist_ok=True)
    sheet.save(PREVIEWS / "matrix.jpg", quality=86)
    print("folha:", PREVIEWS / "matrix.jpg")

    if failed:
        print(f"\n{len(failed)} combinação(ões) reprovada(s): gere uma versão do item para o tier e ponha em overrides.")
    if args.check:
        return

    PUBLIC.mkdir(parents=True, exist_ok=True)
    (PUBLIC / "items").mkdir(exist_ok=True)
    out = {
        "size": m["size"],
        "faceBox": m["faceBox"],
        "tiers": [],
        "slots": {k: {"z": v["z"]} for k, v in m["slots"].items()},
        "items": [],
    }
    for t in m["tiers"]:
        Image.fromarray(tiers[t["id"]]).save(PUBLIC / f"tier-{t['id']}.webp", quality=90, method=6)
        out["tiers"].append({"id": t["id"], "name": t["name"], "minLevel": t["minLevel"],
                             "src": f"{URL}/tier-{t['id']}.webp"})

    for it in m["items"]:
        written: dict[str, dict] = {}
        entry = {"id": it["id"], "name": it["name"], "slot": it["slot"]}
        for tid, layer in items[it["id"]].items():
            if layer["src"] in written:
                continue
            x0, y0, x1, y1 = bbox(layer["alpha"])
            rgba = np.dstack([layer["rgb"], (layer["alpha"] * 255).round().astype(np.uint8)])[y0:y1, x0:x1]
            name = layer["src"] if layer["src"] != it["id"] else it["id"]
            Image.fromarray(rgba, "RGBA").save(PUBLIC / "items" / f"{name}.webp", quality=92, alpha_quality=100,
                                               method=6)
            written[layer["src"]] = {"src": f"{URL}/items/{name}.webp",
                                     "box": [round(x0 / w, 5), round(y0 / h, 5), round(x1 / w, 5), round(y1 / h, 5)]}
        entry.update(written[it["id"]])
        overrides = {tid: written[l["src"]] for tid, l in items[it["id"]].items() if l["src"] != it["id"]}
        if overrides:
            entry["overrides"] = overrides
        out["items"].append(entry)

    DATA.parent.mkdir(parents=True, exist_ok=True)
    DATA.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    total = sum(f.stat().st_size for f in PUBLIC.rglob("*.webp"))
    print(f"site: {PUBLIC} ({total / 1024:.0f} KB) e {DATA}")


if __name__ == "__main__":
    main()
