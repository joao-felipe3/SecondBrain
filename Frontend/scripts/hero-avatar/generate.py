"""
Gera a arte do herói (Gemini, gasta créditos: 1 imagem por variante).

Tudo parte de UMA pose-mestra pintada sobre o nicho da ficha, para que tiers e itens caiam no mesmo pixel.

  python Frontend/scripts/hero-avatar/generate.py backdrop [--variants 2]
  python Frontend/scripts/hero-avatar/generate.py pick backdrop 1
  python Frontend/scripts/hero-avatar/generate.py base [--variants 2]          # herói no tier 1 (aprendiz)
  python Frontend/scripts/hero-avatar/generate.py pick aprendiz 2
  python Frontend/scripts/hero-avatar/generate.py tier --only escudeiro        # edição do tier anterior
  python Frontend/scripts/hero-avatar/generate.py pick escudeiro 1
  python Frontend/scripts/hero-avatar/generate.py item --only espada-curta     # item pintado no tier 1
  python Frontend/scripts/hero-avatar/generate.py pick espada-curta 1
  python Frontend/scripts/hero-avatar/generate.py sheet                        # folha de revisão

--draft usa o modelo barato (draftModel). As variantes ficam em work/raw/<id>-<n>.png e a escolhida
em work/chosen/<id>.png (state.json guarda qual foi).
"""
from __future__ import annotations

import argparse
import io
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent / "hall-life"))
import common as C  # noqa: E402
from extract import align, color_match, to_np  # noqa: E402

FRONTEND = HERE.parents[1]
MANIFEST = HERE / "hero.json"
WORK = HERE / "work"
RAW = WORK / "raw"
CHOSEN = WORK / "chosen"
PREVIEWS = WORK / "previews"
STATE = WORK / "state.json"

KEEP = (
    "Keep EVERYTHING else identical: same pose, same face, same hair, same hands, same framing and scale, "
    "same alcove, same torch and lighting. Do not zoom, crop, reframe or move the character. No text."
)


def load() -> dict:
    return json.loads(MANIFEST.read_text(encoding="utf-8"))


def state() -> dict:
    return json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else {}


def save_state(st: dict) -> None:
    STATE.write_text(json.dumps(st, indent=2, ensure_ascii=False), encoding="utf-8")


def size(m: dict) -> tuple[int, int]:
    return tuple(m["size"])  # type: ignore[return-value]


def style_ref(m: dict) -> Image.Image:
    ref = m["styleRef"]
    return Image.open(FRONTEND / ref["scene"]).convert("RGB").crop(tuple(ref["rect"]))


def chosen(id_: str) -> Image.Image:
    p = CHOSEN / f"{id_}.png"
    if not p.exists():
        sys.exit(f"falta escolher '{id_}': rode 'pick {id_} <n>' depois de olhar work/raw/{id_}-*.png")
    return Image.open(p).convert("RGB")


def run(m: dict, args, id_: str, prompt: str, images: list[Image.Image]) -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    model = m["draftModel"] if args.draft else m["model"]
    key = C.load_env_key()
    for n in range(1, args.variants + 1):
        out = RAW / f"{id_}-{n}.png"
        if out.exists() and not args.force:
            print(f"[{id_}] variante {n} já existe (use --force)")
            continue
        print(f"[{id_}] variante {n} com {model}...")
        png = C.call_gemini_edit(key, model, prompt, images, m["aspect"])
        img = Image.open(io.BytesIO(png)).convert("RGB").resize(size(m), Image.LANCZOS)
        img.save(out)
        print("  ->", out)
    contact(id_)


def contact(id_: str) -> None:
    """Variantes lado a lado, numeradas, em work/previews/<id>-variants.jpg."""
    files = sorted(RAW.glob(f"{id_}-*.png"))
    if not files:
        return
    thumbs = [Image.open(f).convert("RGB") for f in files]
    th = 768
    thumbs = [t.resize((round(t.width * th / t.height), th)) for t in thumbs]
    sheet = Image.new("RGB", (sum(t.width for t in thumbs) + 16 * (len(thumbs) + 1), th + 32), (24, 18, 14))
    d = ImageDraw.Draw(sheet)
    x = 16
    for f, t in zip(files, thumbs):
        sheet.paste(t, (x, 16))
        d.text((x + 8, 20), f.stem.rsplit("-", 1)[1], fill=(255, 220, 120))
        x += t.width + 16
    PREVIEWS.mkdir(parents=True, exist_ok=True)
    out = PREVIEWS / f"{id_}-variants.jpg"
    sheet.save(out, quality=88)
    print("  folha:", out)


def lock_regions(new: Image.Image, prev: Image.Image, rects: list[list[float]]) -> Image.Image:
    """Alinha o upgrade ao tier anterior e copia de volta as regiões travadas (rosto, mãos), com borda suave."""
    a = to_np(prev)
    b = color_match(align(to_np(new), a), a)
    if not rects:
        return Image.fromarray(b)
    h, w = a.shape[:2]
    mask = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(mask)
    for x0, y0, x1, y1 in rects:
        d.rectangle([x0 * w, y0 * h, x1 * w, y1 * h], fill=255)
    from PIL import ImageFilter

    alpha = np.asarray(mask.filter(ImageFilter.GaussianBlur(6)), dtype=np.float32)[..., None] / 255
    out = a * alpha + b * (1 - alpha)
    return Image.fromarray(out.clip(0, 255).astype(np.uint8))


def cmd_backdrop(m, args):
    prompt = (
        "The attached image is a STYLE REFERENCE only (a crop of the game's guild hall). "
        f"Paint a NEW portrait-format image in exactly this style: {m['style']}. {m['backdrop']}"
    )
    run(m, args, "backdrop", prompt, [style_ref(m)])


def cmd_base(m, args):
    t0 = m["tiers"][0]
    prompt = (
        "The FIRST image is an empty stone alcove from a game. The SECOND image is a style reference. "
        f"Edit the FIRST image: paint this character standing in the alcove. {m['hero']} "
        f"Outfit: {t0['outfit']}. Paint in exactly the same style: {m['style']}. The torch light from the left "
        "must light the character, with a soft contact shadow on the floor. Keep the alcove, torch, walls and "
        "floor unchanged. No weapon, no cloak, no animals, no text."
    )
    run(m, args, t0["id"], prompt, [chosen("backdrop"), style_ref(m)])


def cmd_tier(m, args):
    ids = [t["id"] for t in m["tiers"]]
    for tid in args.only:
        if tid not in ids or ids.index(tid) == 0:
            sys.exit(f"tier inválido: {tid} (o primeiro é gerado com 'base')")
        i = ids.index(tid)
        prev = chosen(ids[i - 1])
        prompt = (
            f"Edit this image of a game character. Change ONLY the clothing and armour: {m['tiers'][i]['outfit']}. "
            "The new outfit must follow the SAME body silhouette and pose. The hand on the left side of the image "
            f"stays empty and open, and BOTH hands stay bare (no gloves, no gauntlets). {KEEP} Same illustration style: {m['style']}."
        )
        run(m, args, tid, prompt, [prev])


def cmd_item(m, args):
    items = {it["id"]: it for it in m["items"]}
    base = chosen(m["tiers"][0]["id"])
    for iid in args.only:
        if iid not in items:
            sys.exit(f"item inválido: {iid}")
        prompt = f"Edit this image of a game character. {items[iid]['prompt']} {KEEP} Same illustration style: {m['style']}."
        run(m, args, iid, prompt, [base])


def cmd_pick(m, args):
    src = RAW / f"{args.id}-{args.n}.png"
    if not src.exists():
        sys.exit(f"não existe: {src}")
    CHOSEN.mkdir(parents=True, exist_ok=True)
    img = Image.open(src).convert("RGB")
    ids = [t["id"] for t in m["tiers"]]
    if args.id in ids and ids.index(args.id) > 0:  # upgrade: alinha e trava rosto/mãos ao tier anterior
        img = lock_regions(img, chosen(ids[ids.index(args.id) - 1]), m["lock"]["rects"])
    elif args.id in {it["id"] for it in m["items"]}:  # item: o modelo desloca/escala um pouco; volta ao pixel do tier 1
        a = to_np(chosen(ids[0]))
        img = Image.fromarray(color_match(align(to_np(img), a), a))
    img.save(CHOSEN / f"{args.id}.png")
    st = state()
    st[args.id] = args.n
    save_state(st)
    print(f"[{args.id}] escolhida variante {args.n} -> {CHOSEN / (args.id + '.png')}")


def cmd_retouch(m, args):
    """Correção pontual de uma variante (1 chamada): salva como a próxima variante livre do mesmo id."""
    src = RAW / f"{args.id}-{args.n}.png"
    if not src.exists():
        sys.exit(f"não existe: {src}")
    nums = [int(f.stem.rsplit("-", 1)[1]) for f in RAW.glob(f"{args.id}-*.png")]
    out = RAW / f"{args.id}-{max(nums) + 1}.png"
    model = m["draftModel"] if args.draft else m["model"]
    prompt = f"Edit this image of a game character. {args.desc} {KEEP} Same illustration style: {m['style']}."
    print(f"[{args.id}] retoque da variante {args.n} com {model}...")
    png = C.call_gemini_edit(C.load_env_key(), model, prompt, [Image.open(src).convert("RGB")], m["aspect"])
    img = Image.open(io.BytesIO(png)).convert("RGB").resize(size(m), Image.LANCZOS)
    a = to_np(Image.open(src))  # o retoque não pode deslocar o personagem
    img = Image.fromarray(color_match(align(to_np(img), a), a))
    img.save(out)
    print("  ->", out)
    contact(args.id)


def cmd_sheet(m, args):
    ids = ["backdrop"] + [t["id"] for t in m["tiers"]] + [it["id"] for it in m["items"]]
    imgs = [(i, Image.open(CHOSEN / f"{i}.png")) for i in ids if (CHOSEN / f"{i}.png").exists()]
    if not imgs:
        sys.exit("nada escolhido ainda")
    th = 600
    tw = round(th * m["size"][0] / m["size"][1])
    sheet = Image.new("RGB", ((tw + 12) * len(imgs) + 12, th + 40), (24, 18, 14))
    d = ImageDraw.Draw(sheet)
    for k, (i, im) in enumerate(imgs):
        x = 12 + k * (tw + 12)
        sheet.paste(im.convert("RGB").resize((tw, th)), (x, 32))
        d.text((x, 10), i, fill=(255, 220, 120))
    PREVIEWS.mkdir(parents=True, exist_ok=True)
    sheet.save(PREVIEWS / "chosen.jpg", quality=88)
    print("folha:", PREVIEWS / "chosen.jpg")


def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    for name in ("backdrop", "base", "tier", "item"):
        s = sub.add_parser(name)
        s.add_argument("--variants", type=int, default=2)
        s.add_argument("--draft", action="store_true")
        s.add_argument("--force", action="store_true")
        if name in ("tier", "item"):
            s.add_argument("--only", nargs="+", required=True)
    s = sub.add_parser("pick")
    s.add_argument("id")
    s.add_argument("n", type=int)
    s = sub.add_parser("retouch")
    s.add_argument("id")
    s.add_argument("n", type=int)
    s.add_argument("--desc", required=True)
    s.add_argument("--draft", action="store_true")
    sub.add_parser("sheet")
    args = p.parse_args()
    m = load()
    {"backdrop": cmd_backdrop, "base": cmd_base, "tier": cmd_tier, "item": cmd_item, "pick": cmd_pick,
     "retouch": cmd_retouch, "sheet": cmd_sheet}[args.cmd](m, args)


if __name__ == "__main__":
    main()
