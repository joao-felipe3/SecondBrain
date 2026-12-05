"""
Monta o boneco do herói (tier aprendiz) para o player das marionetes (features/hall/composables/puppet.ts).

Camadas (de trás para a frente):
  base            o nicho vazio (work/chosen/backdrop.png), parado
  figura          o aprendiz recortado (diferença contra o nicho), como malha presa aos ossos
  figura_pesada   o aprendiz mais pesado (rig-heavy), MESMA malha; aparece com `massa` (warp + dissolve)
  olhos_cansados  retalho do rosto preso à cabeça; aparece com `cansaco`
  bocejo          retalho do rosto preso à cabeça; aparece no gesto de bocejar

Alvo de forma `massa`: fluxo óptico (DIS, primeiro nos contornos, depois no brilho, como o head_tween.py) do
aprendiz para o pesado, amostrado nos vértices: a malha anda até a silhueta pesada enquanto as duas pinturas se
misturam. Sem rig-heavy escolhido o boneco sai sem `massa` (só energia); `--synthetic-heavy` usa um corpo
pesado de mentira (deformação geométrica) para testar o caminho todo sem gastar o Gemini.
"""
from __future__ import annotations

import json
import math
import shutil
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "hall-life"))
from extract import DEFAULTS, align, change_mask, color_match, delta_e, feather, to_np  # noqa: E402
# cópia de loop_rig.thin: importar o loop_rig puxa o rig.py do Hall Life, que faz `from generate import ...` e
# acharia o generate.py DESTA pasta (os dois scripts têm o mesmo nome)
THIN_TOL = {"rotation": 2e-4, "length": 0.05, "scale": 1e-4, "opacity": 0.004}


def thin(keys: list, tol: float) -> list:
    """Tira as chaves que a interpolação linear do player já reproduz (erro <= tol)."""
    if len(keys) <= 2:
        return keys
    out = [keys[0]]
    i = 0
    while i < len(keys) - 1:
        j = i + 1
        while j + 1 < len(keys):
            (f0, v0), (f1, v1) = keys[i], keys[j + 1]
            if all(abs(v0 + (v1 - v0) * (fm - f0) / (f1 - f0) - vm) <= tol for fm, vm in keys[i + 1:j + 1]):
                j += 1
            else:
                break
        out.append(keys[j])
        i = j
    return out

FRONTEND = HERE.parents[1]
CHOSEN = HERE / "work" / "chosen"
PREVIEWS = HERE / "work" / "previews"
OUT = FRONTEND / "public" / "imagens" / "hero" / "puppet" / "aprendiz"
URL_DIR = "/imagens/hero/puppet/aprendiz"

FPS = 60
STEP = 2  # uma chave a cada 2 quadros; o player interpola linear
CELL = 12  # lado da célula da malha (px do artboard 1024×1536)
FIG = {**DEFAULTS, "threshold": 8.0, "min_area": 0.002, "close": 15, "grow": 3, "feather": 2.5}


# ---------- geometria em frações -> px ----------
def px(m_size, p):
    return [p[0] * m_size[0], p[1] * m_size[1]]


def poly_mask(size, poly) -> np.ndarray:
    w, h = size
    m = np.zeros((h, w), np.uint8)
    cv2.fillPoly(m, [np.round(np.array([px(size, q) for q in poly], np.float32)).astype(np.int32)], 1)
    return m.astype(np.float32)


def rect_mask(size, r, feather_px=0.0) -> np.ndarray:
    w, h = size
    m = np.zeros((h, w), np.float32)
    m[round(r[1] * h): round(r[3] * h), round(r[0] * w): round(r[2] * w)] = 1
    if feather_px:
        m = np.clip(cv2.GaussianBlur(m, (0, 0), feather_px) * 1.5, 0, 1)
    return m


# ---------- máscaras e recortes ----------
def figure_alpha(img: np.ndarray, backdrop: np.ndarray) -> np.ndarray:
    """Personagem = o que difere do nicho vazio (inclui a sombra de contato), com borda suave. Só a maior mancha:
    a parede do aprendiz não é idêntica à do nicho (tocha, blocos no canto) e essas manchas não são o herói."""
    m = change_mask(delta_e(img, backdrop), FIG).astype(np.uint8)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(m, 8)
    if n > 2:
        m = (labels == 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))).astype(np.uint8)
    return feather(m, FIG)


def save_rgba(rgb: np.ndarray, alpha: np.ndarray, rect, path: Path, q=90, aq=90) -> None:
    x0, y0, x1, y1 = rect
    rgba = np.dstack([rgb, (alpha * 255).round().astype(np.uint8)])[y0:y1, x0:x1]
    Image.fromarray(rgba, "RGBA").save(path, quality=q, alpha_quality=aq, method=6)


def bbox(mask: np.ndarray, pad: int, size) -> tuple[int, int, int, int]:
    ys, xs = np.nonzero(mask > 0.01)
    w, h = size
    return (max(0, int(xs.min()) - pad), max(0, int(ys.min()) - pad), min(w, int(xs.max()) + 1 + pad),
            min(h, int(ys.max()) + 1 + pad))


# ---------- alvo de forma ----------
def outline(rgb: np.ndarray) -> np.ndarray:
    """Distância ao traço escuro: o fluxo segue o DESENHO, não o sombreado (mesma ideia do head_tween.py)."""
    g = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    dist = cv2.distanceTransform(1 - (g < 70).astype(np.uint8), cv2.DIST_L2, 3)
    return np.clip(255 - dist * 6, 0, 255).astype(np.uint8)


def dis_flow(i0: np.ndarray, i1: np.ndarray) -> np.ndarray:
    d = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    d.setFinestScale(0)
    d.setPatchSize(12)
    d.setPatchStride(3)
    d.setGradientDescentIterations(40)
    d.setVariationalRefinementIterations(12)
    return d.calc(i0, i1, None)  # i0(x) ~ i1(x + F)


def shape_flow(base: np.ndarray, heavy: np.ndarray, region: np.ndarray) -> np.ndarray:
    """F tal que base(x) ~ heavy(x + F): onde cada ponto do aprendiz fica no corpo pesado."""
    h, w = base.shape[:2]
    gx, gy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    gray = lambda im: cv2.cvtColor(im, cv2.COLOR_RGB2GRAY)  # noqa: E731
    F = dis_flow(outline(base), outline(heavy))
    warped = cv2.remap(heavy, gx + F[..., 0], gy + F[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    F = F + dis_flow(gray(base), gray(warped))
    # só a silhueta (com folga) se mexe, e o campo é suave: triângulos vizinhos não se cruzam no meio do caminho
    F = F * region[..., None]
    return cv2.GaussianBlur(F, (0, 0), 6)


def synthetic_heavy(base: np.ndarray, backdrop: np.ndarray, size) -> np.ndarray:
    """Corpo pesado de mentira para testar o caminho todo: alarga o tronco e as coxas em volta do centro."""
    w, h = size
    gx, gy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    cx = 0.5 * w
    band = np.exp(-(((gy / h) - 0.55) / 0.17) ** 2)  # cintura e coxas
    k = 1 + 0.14 * band  # até 14% mais largo
    src_x = cx + (gx - cx) / k
    fig = figure_alpha(base, backdrop)
    sx = cv2.remap(base, src_x, gy, cv2.INTER_LINEAR)
    sa = cv2.remap(fig, src_x, gy, cv2.INTER_LINEAR)[..., None]
    return (sx * sa + backdrop * (1 - sa)).astype(np.uint8)


# ---------- malha ----------
def grid_mesh(region: np.ndarray, cell: int):
    """Grade nas células com tinta (como o grid_mesh do loop_rig.py): vértices em px do artboard."""
    h, w = region.shape
    ink = cv2.dilate((region > 0.01).astype(np.uint8), np.ones((5, 5), np.uint8))
    nx, ny = math.ceil(w / cell), math.ceil(h / cell)
    idx: dict = {}
    verts: list = []
    tris: list = []

    def vid(i, j):
        if (i, j) not in idx:
            idx[(i, j)] = len(verts)
            verts.append((min(i * cell, w), min(j * cell, h)))
        return idx[(i, j)]

    for j in range(ny):
        for i in range(nx):
            if ink[j * cell:(j + 1) * cell, i * cell:(i + 1) * cell].any():
                q = vid(i, j), vid(i + 1, j), vid(i + 1, j + 1), vid(i, j + 1)
                tris += [q[0], q[1], q[2], q[0], q[2], q[3]]
    if len(verts) > 65535:
        raise SystemExit("malha grande demais para índices de 16 bits; aumente CELL")
    return verts, tris


def bone_setup(rig: dict, size):
    """Ossos (filho começa na ponta do pai) e matriz de cada um na pose de ligação."""
    bones = [{"id": "fixo", "parent": None, "x": 0.0, "y": 0.0, "rotation": 0.0, "length": 1.0}]
    world = {"fixo": [1.0, 0.0, 0.0, 1.0, 0.0, 0.0]}
    abs_rot: dict[str, float] = {}
    for name, b in rig["bones"].items():
        p0, p1 = np.array(px(size, b["pivot"])), np.array(px(size, b["tip"]))
        d = p1 - p0
        th, ln = math.atan2(d[1], d[0]), float(np.linalg.norm(d))
        par = b.get("parent")
        entry = {"id": name, "parent": par, "rotation": round(th - abs_rot[par] if par else th, 6),
                 "length": round(ln, 3)}
        if not par:
            entry.update({"x": round(float(p0[0]), 2), "y": round(float(p0[1]), 2)})
        bones.append(entry)
        abs_rot[name] = th
        world[name] = [math.cos(th), math.sin(th), -math.sin(th), math.cos(th), float(p0[0]), float(p0[1])]
    return bones, world


def weights(rig: dict, size, verts):
    """Até 2 ossos por vértice: regiões borradas; filho domina o pai; o resto fica no `fixo` (pernas)."""
    names = list(rig["bones"])
    infl = [np.clip(cv2.GaussianBlur(poly_mask(size, b["region"]), (0, 0), b.get("blur", 12)) * 1.6, 0, 1)
            for b in rig["bones"].values()]
    w, h = size
    out = []
    for vx, vy in verts:
        X, Y = int(min(w - 1, vx)), int(min(h - 1, vy))
        ws = np.array([m[Y, X] for m in infl], float)
        for k, n in enumerate(names):
            par = rig["bones"][n].get("parent")
            if par:
                ws[names.index(par)] *= 1 - ws[k]
        allw = np.concatenate([[max(0.0, 1 - ws.sum())], ws])
        top = np.argsort(-allw)[:2]
        tw = allw[top] / max(allw[top].sum(), 1e-9)
        out += [int(top[0]), round(float(tw[0]), 3), int(top[1]), round(float(tw[1]), 3)]
    return ["fixo"] + names, out


# ---------- animações (procedurais, chaves a cada STEP quadros) ----------
def track(fn, seconds: float, tol: float):
    frames = int(round(seconds * FPS))
    keys = [[f, round(fn(f / frames), 5)] for f in range(0, frames + 1, STEP)]
    if keys[-1][0] != frames:
        keys.append([frames, round(fn(1.0), 5)])
    return thin(keys, tol)


def env(u: float, a: float, b: float, c: float, d: float) -> float:
    """Envelope suave: sobe de a até b, segura, desce de c até d (u em 0..1)."""
    s = lambda x: x * x * (3 - 2 * x)  # noqa: E731
    if u <= a or u >= d:
        return 0.0
    if u < b:
        return s((u - a) / (b - a))
    if u > c:
        return s((d - u) / (d - c))
    return 1.0


def anims(bones: list, rig: dict, has: dict) -> list:
    rest = {b["id"]: b for b in bones}
    rot = lambda b: rest[b]["rotation"]  # noqa: E731
    A = rig["anim"]
    out = []

    # respirar: dois ciclos de peito subindo (escala do tronco) e a cabeça compensando de leve
    br = A["breath"]
    sec = br["seconds"] * 2
    out.append({
        "name": "respirar", "frames": int(sec * FPS), "weight": 1,
        "tracks": {
            "tronco": {"scale": track(lambda u: 1 + br["scale"] * (0.5 - 0.5 * math.cos(4 * math.pi * u)), sec,
                                      THIN_TOL["scale"])},
            "cabeca": {"rotation": track(lambda u: rot("cabeca") + math.radians(br["head"]) * math.sin(4 * math.pi * u),
                                         sec, THIN_TOL["rotation"])},
        },
    })

    # bocejo: inspira fundo (tronco cresce), cabeça vai para trás e o rosto troca para o retalho do bocejo
    yw = A["yawn"]
    sec = yw["seconds"]
    e = lambda u: env(u, 0.1, 0.35, 0.7, 0.95)  # noqa: E731
    t = {
        "tronco": {"scale": track(lambda u: 1 + yw["scale"] * e(u), sec, THIN_TOL["scale"])},
        "cabeca": {"rotation": track(lambda u: rot("cabeca") + math.radians(yw["head"]) * e(u), sec,
                                     THIN_TOL["rotation"])},
    }
    if has.get("bocejo"):
        t["bocejo"] = {"opacity": track(lambda u: env(u, 0.18, 0.32, 0.68, 0.82), sec, THIN_TOL["opacity"])}
    out.append({"name": "gesto_bocejo", "frames": int(sec * FPS), "weight": 1, "weightBy": "cansaco", "tracks": t})

    # animado: dois acenos rápidos de cabeça e um quique leve do tronco
    an = A["lively"]
    sec = an["seconds"]
    out.append({
        "name": "gesto_animado", "frames": int(sec * FPS), "weight": 1, "weightBy": "animo",
        "tracks": {
            "cabeca": {"rotation": track(
                lambda u: rot("cabeca") + math.radians(an["head"]) * math.sin(4 * math.pi * u) * env(u, 0, 0.1, 0.8, 1),
                sec, THIN_TOL["rotation"])},
            "tronco": {"scale": track(
                lambda u: 1 + an["scale"] * abs(math.sin(4 * math.pi * u)) * env(u, 0, 0.1, 0.8, 1), sec,
                THIN_TOL["scale"])},
        },
    })
    return out


# ---------- montagem ----------
def build(m: dict, check: bool = False, synthetic_heavy_body: bool = False) -> dict:
    rig = m["rig"]
    W, H = m["size"]
    size = (W, H)
    base = to_np(Image.open(CHOSEN / "aprendiz.png"))
    # o Gemini desloca a cena uns pixels ao pintar o herói: sem alinhar, cada rejunte da parede vira "personagem"
    backdrop = color_match(align(to_np(Image.open(CHOSEN / "backdrop.png")), base), base)

    heavy = None
    if synthetic_heavy_body:
        heavy = synthetic_heavy(base, backdrop, size)
        print("massa: corpo pesado SINTÉTICO (teste do caminho)")
    elif (CHOSEN / "rig-heavy.png").exists():
        heavy = to_np(Image.open(CHOSEN / "rig-heavy.png"))
    else:
        print("massa: sem rig-heavy escolhido; o boneco sai só com energia")

    fig_a = figure_alpha(base, backdrop)
    region = fig_a.copy()
    flow = None
    heavy_a = None
    if heavy is not None:
        heavy_a = figure_alpha(heavy, backdrop)
        region = np.maximum(fig_a, heavy_a)
        move = np.clip(cv2.GaussianBlur(cv2.dilate(region, np.ones((31, 31), np.uint8)), (0, 0), 8), 0, 1)
        # o rosto fica parado (é o mesmo nas duas pinturas): o fluxo ali seria só ruído
        for r in rig["faceLock"]:
            move = move * (1 - rect_mask(size, r, 10))
        flow = shape_flow(base, heavy, move)

    rect = bbox(region, 4, size)
    verts, tris = grid_mesh(region, CELL)
    mesh_bones, wts = weights(rig, size, verts)
    bones, world = bone_setup(rig, size)
    bind = [[round(x, 6) for x in world[b]] for b in mesh_bones]
    v = [round(float(c), 1) for p in verts for c in p]
    mesh = {"v": v, "tri": tris, "w": wts, "bones": mesh_bones, "bind": bind}
    x0, y0, x1, y1 = rect
    rw, rh = x1 - x0, y1 - y0

    images = {"base": ["base.webp", 0, 0, W, H], "figura": ["figura.webp", x0, y0, rw, rh]}
    draw = [{"id": "base", "image": "base", "opacity": 1},
            {"id": "figura", "image": "figura", "opacity": 1, "mesh": mesh}]
    params = {"cansaco": {"default": 0}, "animo": {"default": 0}}
    has = {}

    deltas = None
    if flow is not None:
        deltas = []
        for vx, vy in verts:
            X, Y = int(min(W - 1, vx)), int(min(H - 1, vy))
            deltas += [round(float(flow[Y, X, 0]), 1), round(float(flow[Y, X, 1]), 1)]
        mesh["morphs"] = {"massa": deltas}
        # mesma malha da figura (o player resolve `meshFrom`); a textura pesada é amostrada em v + Δ
        draw.append({"id": "figura_pesada", "image": "figura_pesada", "opacity": 1,
                     "opacityBy": {"param": "massa", "from": 0.0, "to": 1.0},
                     "meshFrom": "figura", "uvMorph": "massa"})
        images["figura_pesada"] = ["figura_pesada.webp", x0, y0, rw, rh]
        params["massa"] = {"default": 0}

    # retalhos de rosto presos 100% à cabeça (gira junto com ela)
    face = rig["faceLock"][0]
    fx0, fy0, fx1, fy1 = (round(face[0] * W) - 6, round(face[1] * H) - 6, round(face[2] * W) + 6, round(face[3] * H) + 6)
    head_i = mesh_bones.index("cabeca")
    patch_mesh = {"v": [fx0, fy0, fx1, fy0, fx1, fy1, fx0, fy1], "tri": [0, 1, 2, 0, 2, 3],
                  "w": [head_i, 1, 0, 0] * 4, "bones": mesh_bones, "bind": bind}
    for pid, src, extra in (("olhos_cansados", "rig-tired_eyes.png", {"opacityBy": {"param": "cansaco", "from": 0.4,
                                                                                    "to": 0.8}}),
                            ("bocejo", "rig-yawn.png", {"opacity": 0})):
        if not (CHOSEN / src).exists():
            print(f"{pid}: sem {src} escolhido; fica de fora")
            continue
        has[pid] = True
        images[pid] = [f"{pid}.webp", fx0, fy0, fx1 - fx0, fy1 - fy0]
        draw.append({"id": pid, "image": pid, "opacity": 1, **extra, "mesh": patch_mesh})

    puppet = {
        "size": [W, H], "fps": FPS, "images": images, "bones": bones, "draw": draw,
        "anims": anims(bones, rig, has), "idleMs": [0, 0], "weights": {"idle": 0, "gesture": 1},
        "params": params,
        "paramPose": {"cansaco": {k: v for k, v in rig["tiredPose"].items()}},
        "rateBy": {"param": "cansaco", "at0": 1, "at1": rig["anim"]["tiredRate"]},
    }

    # ---- conferência ----
    problems = []
    covered = np.zeros((H, W), np.uint8)
    pts = np.array(verts, np.float32)
    for i in range(0, len(tris), 3):
        cv2.fillConvexPoly(covered, np.round(pts[tris[i:i + 3]]).astype(np.int32), 1)
    lost = float(((fig_a > 0.5) & (covered == 0)).sum() / max(1, (fig_a > 0.5).sum()))
    print(f"malha: {len(verts)} vértices, {len(tris) // 3} triângulos; figura fora da malha {lost:.2%}")
    if lost > 0.001:
        problems.append("figura fora da malha")
    for a in puppet["anims"]:
        for obj, props in a["tracks"].items():
            for prop, keys in props.items():
                if abs(keys[0][1] - keys[-1][1]) > 1e-4:
                    problems.append(f"{a['name']}/{obj}.{prop} não fecha o loop")
    if deltas is not None:
        d = np.array(deltas).reshape(-1, 2)
        print(f"massa: deslocamento médio {np.abs(d).mean():.1f}px, máximo {np.abs(d).max():.1f}px")
        # o corpo pesado precisa cobrir a silhueta pesada: amostra a silhueta pesada nas posições finais
        moved = pts + d
        inside = [heavy_a[int(min(H - 1, y)), int(min(W - 1, x))] for x, y in moved]
        on_base = [fig_a[int(min(H - 1, y)), int(min(W - 1, x))] for x, y in pts]
        kept = float(np.mean([i > 0.5 for i, b in zip(inside, on_base) if b > 0.5]))
        print(f"massa: vértices da figura que caem na silhueta pesada em massa=1: {kept:.1%}")
        if kept < 0.97:
            problems.append("morph sai da silhueta pesada")
        morph_sheet(base, heavy, backdrop, fig_a, heavy_a, flow, rig)
    for p in problems:
        print("PROBLEMA:", p)
    if check:
        return puppet
    if synthetic_heavy_body:
        # vai para o site só para testar o player no /hero-lab; o teste de fidelidade reprova esta marca
        puppet["synthetic"] = True
        print("ATENÇÃO: puppet.json com corpo SINTÉTICO; refaça o build sem --synthetic-heavy antes do commit")

    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    # fundo = a pintura do aprendiz (parede igual à do herói estático) com o nicho vazio só onde o corpo passa
    # (as duas silhuetas, com folga para a postura cansada e a respiração)
    hole = cv2.GaussianBlur(cv2.dilate((region > 0.05).astype(np.uint8), np.ones((41, 41), np.uint8)).astype(np.float32),
                            (0, 0), 6)[..., None]
    plate = (base * (1 - hole) + backdrop * hole).round().astype(np.uint8)
    Image.fromarray(plate).save(OUT / "base.webp", quality=88, method=6)
    rect4 = (x0, y0, x1, y1)
    save_rgba(base, fig_a, rect4, OUT / "figura.webp")
    if heavy is not None:
        save_rgba(heavy, heavy_a, rect4, OUT / "figura_pesada.webp")
    for pid, src in (("olhos_cansados", "rig-tired_eyes.png"), ("bocejo", "rig-yawn.png")):
        if has.get(pid):
            img = to_np(Image.open(CHOSEN / src))
            al = rect_mask(size, face, 8)
            save_rgba(img, al, (fx0, fy0, fx1, fy1), OUT / f"{pid}.webp", q=92, aq=95)
    (OUT / "puppet.json").write_text(json.dumps(puppet, separators=(",", ":")), encoding="utf-8")
    total = sum(f.stat().st_size for f in OUT.iterdir())
    print(f"site: {OUT} ({total / 1024:.0f} KB)")
    return puppet


def morph_sheet(base, heavy, backdrop, fig_a, heavy_a, flow, rig) -> None:
    """Folha de revisão do warp + dissolve em massa 0 .. 1 (mesma conta do player, por pixel)."""
    h, w = base.shape[:2]
    gx, gy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    # no player o vértice v vai para q = v + t·Δ; ali o aprendiz mostra base(v) ≈ base(q − t·F) e o pesado mostra
    # heavy(v + Δ) ≈ heavy(q + (1 − t)·F) (inverso aproximado: o campo é suave)
    tiles = []
    for t in (0, 0.25, 0.5, 0.75, 1.0):
        bx = cv2.remap(base, gx - t * flow[..., 0], gy - t * flow[..., 1], cv2.INTER_LINEAR)
        ba = cv2.remap(fig_a, gx - t * flow[..., 0], gy - t * flow[..., 1], cv2.INTER_LINEAR)
        hx = cv2.remap(heavy, gx + (1 - t) * flow[..., 0], gy + (1 - t) * flow[..., 1], cv2.INTER_LINEAR)
        ha = cv2.remap(heavy_a, gx + (1 - t) * flow[..., 0], gy + (1 - t) * flow[..., 1], cv2.INTER_LINEAR)
        fig = bx.astype(np.float32) * (1 - t) + hx.astype(np.float32) * t
        al = (ba * (1 - t) + ha * t)[..., None]
        out = fig * al + backdrop * (1 - al)
        crop = out[int(0.15 * h):int(0.97 * h), int(0.18 * w):int(0.82 * w)]
        tiles.append(cv2.resize(crop.clip(0, 255).astype(np.uint8), None, fx=0.5, fy=0.5))
    PREVIEWS.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.hstack(tiles)).save(PREVIEWS / "morph.jpg", quality=86)
    print("folha:", PREVIEWS / "morph.jpg")
