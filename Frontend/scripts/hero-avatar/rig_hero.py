"""
Herói animado (protótipo, tier aprendiz): corpo com alvo de forma `massa` e animações de energia.

  python Frontend/scripts/hero-avatar/rig_hero.py gen heavy [--variants 2]   # aprendiz mais pesado (Gemini)
  python Frontend/scripts/hero-avatar/rig_hero.py gen tired_eyes             # olhos cansados (Gemini)
  python Frontend/scripts/hero-avatar/rig_hero.py gen yawn                   # bocejo (Gemini)
  python Frontend/scripts/hero-avatar/rig_hero.py pick heavy 1               # alinha ao aprendiz, trava o rosto
  python Frontend/scripts/hero-avatar/rig_hero.py build [--check]            # malha, morph, animações -> site
  python Frontend/scripts/hero-avatar/rig_hero.py build --synthetic-heavy    # testa o morph sem o Gemini (marca o puppet.json; não commitar)

Tudo parte de work/chosen/aprendiz.png e work/chosen/backdrop.png (nicho vazio), as mesmas do herói estático.
Configuração em hero.json -> "rig".
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent / "hall-life"))
sys.path.insert(0, str(HERE))
import generate as G  # noqa: E402

RIG_IDS = ("heavy", "tired_eyes", "yawn")


def cmd_gen(m: dict, args) -> None:
    rig = m["rig"]
    base = G.chosen(m["tiers"][0]["id"])
    prompt = f"Edit this image of a game character. {rig['prompts'][args.id]} {G.KEEP} Same illustration style: {m['style']}."
    if args.id == "heavy":  # o corpo muda: o KEEP genérico ("same pose... same scale") continua valendo, menos o corpo
        prompt = prompt.replace("same hands, ", "")
    G.run(m, args, f"rig-{args.id}", prompt, [base])


def cmd_pick(m: dict, args) -> None:
    src = G.RAW / f"rig-{args.id}-{args.n}.png"
    if not src.exists():
        sys.exit(f"não existe: {src}")
    base = G.chosen(m["tiers"][0]["id"])
    # alinha ao aprendiz; o corpo pesado ganha o rosto do aprendiz de volta (os retalhos de rosto valem nos dois)
    locks = m["rig"]["faceLock"] if args.id == "heavy" else []
    img = G.lock_regions(Image.open(src).convert("RGB"), base, locks)
    G.CHOSEN.mkdir(parents=True, exist_ok=True)
    img.save(G.CHOSEN / f"rig-{args.id}.png")
    st = G.state()
    st[f"rig-{args.id}"] = args.n
    G.save_state(st)
    print(f"[rig-{args.id}] escolhida variante {args.n}")


def main() -> None:
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("gen")
    s.add_argument("id", choices=RIG_IDS)
    s.add_argument("--variants", type=int, default=2)
    s.add_argument("--draft", action="store_true")
    s.add_argument("--force", action="store_true")
    s = sub.add_parser("pick")
    s.add_argument("id", choices=RIG_IDS)
    s.add_argument("n", type=int)
    s = sub.add_parser("build")
    s.add_argument("--check", action="store_true")
    s.add_argument("--synthetic-heavy", action="store_true", help="testa o morph com um corpo pesado de mentira")
    args = p.parse_args()
    m = G.load()
    if args.cmd == "gen":
        cmd_gen(m, args)
    elif args.cmd == "pick":
        cmd_pick(m, args)
    else:
        import rig_build  # noqa: E402  (malha e animações ficam num módulo próprio)

        rig_build.build(m, check=args.check, synthetic_heavy_body=args.synthetic_heavy)


if __name__ == "__main__":
    main()
