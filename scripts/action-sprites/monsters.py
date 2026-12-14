"""
Monta os monstros do combate (Fase 10, item 52) sem texturas: só formas simples com sombra em dois degraus.

    blender -b --factory-startup -P scripts/action-sprites/monsters.py

Goblin, golem e chefe são peças rígidas presas aos ossos do Y Bot do Mixamo (os mesmos nomes de osso das animações
que o herói usa) e depois escalados. O slime não tem osso: é uma gota que `blender_render.py` anima por fórmula.
Saída: `assets-raw/models/<monstro>.blend`.
"""
from __future__ import annotations

import math
import random
import sys
from pathlib import Path

import bmesh  # type: ignore
import bpy  # type: ignore
from mathutils import Matrix, Vector  # type: ignore

sys.path.insert(0, str(Path(__file__).resolve().parent))
import blender_render as R  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
MODELS = REPO / "assets-raw" / "models"
YBOT = REPO / "assets-raw" / "mixamo" / "Y Bot.fbx"


# ---------- formas ----------
def _bm_ellipsoid(sx, sy, sz):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=14, radius=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    for f in bm.faces:
        f.smooth = True
    return bm


def _bm_box(sx, sy, sz):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    return bm


def _bm_cone(radius, height, tip=0.0, segments=14):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=radius, radius2=tip, depth=height)
    for f in bm.faces:
        f.smooth = True
    return bm


def toon(name, color):
    """Material em dois degraus a partir de uma cor (o Blender 5 já cria o material com nós)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (*color, 1)
    R.toon_material(m)
    return m


def _toward(direction) -> Matrix:
    return Vector((0, 0, 1)).rotation_difference(Vector(direction).normalized()).to_matrix().to_4x4()


class Builder:
    def __init__(self) -> None:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        before = set(bpy.data.objects)
        bpy.ops.import_scene.fbx(filepath=str(YBOT))
        new = [o for o in bpy.data.objects if o not in before]
        self.arm = next(o for o in new if o.type == "ARMATURE")
        for o in new:
            if o.type == "MESH":
                bpy.data.objects.remove(o, do_unlink=True)
        bpy.context.view_layer.update()
        self.materials: dict = {}
        self.parts: list = []

    # -- ossos --
    def _bone(self, suffix):
        return next(b for b in self.arm.pose.bones if b.name.endswith(suffix))

    def head(self, suffix) -> Vector:
        return self.arm.matrix_world @ self._bone(suffix).head

    def tail(self, suffix) -> Vector:
        return self.arm.matrix_world @ self._bone(suffix).tail

    # -- material --
    def material(self, color):
        key = tuple(round(c, 3) for c in color)
        if key not in self.materials:
            self.materials[key] = toon(f"cor{len(self.materials)}", color)
        return self.materials[key]

    # -- peças --
    def add(self, bone, bm, color, center, rot=None, outline=True):
        mesh = bpy.data.meshes.new("peca")
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(self.material(color))
        obj = bpy.data.objects.new("peca", mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.parent = self.arm
        obj.parent_type = "BONE"
        obj.parent_bone = self._bone(bone).name
        bpy.context.view_layer.update()
        obj.matrix_parent_inverse = obj.matrix_world.inverted()
        matrix = Matrix.Translation(Vector(center))
        if rot is not None:
            matrix = matrix @ rot
        obj.matrix_world = matrix
        self.parts.append((obj, outline))
        return obj

    def ball(self, bone, center, size, color, outline=True):
        s = size if isinstance(size, tuple) else (size,) * 3
        return self.add(bone, _bm_ellipsoid(*s), color, center, outline=outline)

    def box(self, bone, center, size, color, rot=None):
        return self.add(bone, _bm_box(*size), color, center, rot)

    def cone(self, bone, base, direction, length, radius, color, tip=0.0):
        d = Vector(direction).normalized()
        return self.add(bone, _bm_cone(radius, length, tip), color, Vector(base) + d * (length / 2), _toward(d))

    def limb(self, bone, thickness, color, shape="ball", stretch=1.08):
        a, b = self.head(bone), self.tail(bone)
        axis = b - a
        half = axis.length / 2 * stretch
        center = (a + b) / 2
        if isinstance(thickness, tuple):
            tx, ty = thickness
        else:
            tx = ty = thickness
        if shape == "box":
            return self.add(bone, _bm_box(tx, ty, half), color, center, _toward(axis))
        return self.add(bone, _bm_ellipsoid(tx, ty, half), color, center, _toward(axis))

    def finish(self, name, scale, outline_scale: float = 1.0):
        outline_m = 0.0047 * 1.8 * scale * outline_scale  # a mesma proporção de linha do herói
        self.arm.scale = tuple(c * scale for c in self.arm.scale)
        bpy.context.view_layer.update()
        for obj, outline in self.parts:
            if outline:
                R.add_outline(obj, outline_m)
        self.save(name)

    def save(self, name):
        self.arm.hide_render = True
        bpy.ops.wm.save_as_mainfile(filepath=str(MODELS / f"{name}.blend"))
        print(f"MONSTRO {name}: {len(self.parts)} peças", flush=True)


def limbs(b: Builder, arm_t, leg_t, color, shape="ball", hands=0.07, feet=(0.06, 0.12, 0.05), foot_color=None):
    for side in ("Left", "Right"):
        b.limb(f"{side}Arm", arm_t, color, shape)
        b.limb(f"{side}ForeArm", arm_t * 0.9 if not isinstance(arm_t, tuple) else arm_t, color, shape)
        b.limb(f"{side}UpLeg", leg_t, color, shape)
        b.limb(f"{side}Leg", leg_t * 0.85 if not isinstance(leg_t, tuple) else leg_t, color, shape)
        hand = b.head(f"{side}Hand")
        hand_dir = (b.tail(f"{side}Hand") - hand).normalized()
        b.ball(f"{side}Hand", hand + hand_dir * 0.04, hands, color)
        foot = b.head(f"{side}Foot")
        toe = b.tail(f"{side}ToeBase")
        mid = Vector(((foot.x + toe.x) / 2, (foot.y + toe.y) / 2 - 0.02, 0.05))
        b.ball(f"{side}Foot", mid, feet, foot_color or color)


# ---------- monstros ----------
def goblin() -> None:
    b = Builder()
    skin, dark, cloth, eye = (0.40, 0.64, 0.24), (0.30, 0.50, 0.19), (0.45, 0.30, 0.16), (0.98, 0.85, 0.15)
    b.ball("Spine2", (0, 0.03, 1.32), (0.17, 0.12, 0.23), skin)
    b.ball("Spine", (0, -0.05, 1.17), (0.15, 0.12, 0.15), skin)  # barriga
    b.ball("Hips", (0, 0, 1.03), (0.16, 0.11, 0.11), dark)
    b.box("Hips", (0, 0, 0.92), (0.19, 0.13, 0.1), cloth)  # tanga
    limbs(b, 0.05, 0.065, skin, feet=(0.06, 0.13, 0.05), foot_color=dark)
    # cabeça grande, orelhas longas, nariz
    b.ball("Head", (0, -0.03, 1.79), (0.20, 0.19, 0.18), skin)
    for s in (1, -1):
        b.cone("Head", (s * 0.17, 0.02, 1.82), (s * 1, 0.35, 0.3), 0.36, 0.075, skin)
        b.ball("Head", (s * 0.08, -0.17, 1.83), 0.042, eye, outline=False)
        b.ball("Head", (s * 0.08, -0.205, 1.83), 0.018, (0.02, 0.02, 0.02), outline=False)
        b.cone("Head", (s * 0.045, -0.17, 1.7), (0, -1, 0.15), 0.05, 0.022, (0.95, 0.93, 0.82))  # presinhas
    b.cone("Head", (0, -0.19, 1.77), (0, -1, -0.25), 0.15, 0.05, dark)
    b.box("Head", (0, -0.02, 1.96), (0.14, 0.01, 0.01), dark)
    # clava na mão direita (nas poses de golpe a lâmina do herói aponta para -Y)
    hand = b.head("RightHand")
    b.cone("RightHand", hand + Vector((0, 0.04, 0)), (0, -1, 0.1), 0.55, 0.03, (0.45, 0.3, 0.16), tip=0.034)
    b.ball("RightHand", hand + Vector((0, -0.62, 0.05)), (0.1, 0.12, 0.1), (0.5, 0.33, 0.18))
    b.finish("goblin", 0.62)


def goblin_px() -> None:
    """Goblin da pixel art: baixo e largo (tronco em barril, barriga, pernas grossas e curtas, braços compridos e
    mãos e pés grandes). Sem cabeça 3D: a cabeça é desenhada em pixel art (`head_pixel.py goblin`) e colada no
    pescoço; aqui só fica um toco de pescoço."""
    b = Builder()
    # três degraus por material, com as cores exatas da paleta; os verdes são os da cabeça (head_goblin.py)
    skin = stone_material(b, "pele", "3e8948", "63c74d", "63c74d")
    limb = stone_material(b, "pele-membro", "265c42", "3e8948", "63c74d")
    leather = stone_material(b, "couro", "3e2731", "733e39", "b86f50")
    cloth = stone_material(b, "pano", "733e39", "b86f50", "b86f50")
    wood = stone_material(b, "madeira", "3e2731", "733e39", "b86f50")
    metal = stone_material(b, "ferro", "5a6988", "8b9bb4", "c0cbdc")
    ink = stone_material(b, "vinco", "193c3e", "193c3e", "193c3e")

    def line(bone, p0, p1, color, thick=0.012):
        d = Vector(p1) - Vector(p0)
        b.add(bone, _bm_box(thick, thick, d.length / 2), color, (Vector(p0) + Vector(p1)) / 2, _toward(d), outline=False)

    # tronco: dois peitorais, barriga e quadril; os vincos desenham o músculo
    b.ball("Spine2", (0, 0.04, 1.34), (0.23, 0.15, 0.2), skin)
    for side in (1, -1):
        b.ball("Spine2", (side * 0.11, -0.085, 1.37), (0.13, 0.09, 0.095), skin, outline=False)
    b.ball("Spine", (0, -0.05, 1.15), (0.19, 0.155, 0.15), skin)
    line("Spine2", (0, -0.19, 1.44), (0, -0.19, 1.3), ink)
    b.ball("Spine", (0, -0.21, 1.13), 0.022, ink, outline=False)  # umbigo
    b.ball("Neck", tuple(b.head("Neck") + Vector((0, 0, 0.03))), (0.07, 0.07, 0.06), skin)

    # correia atravessada no peito, com uma ombreira de ferro de um lado só
    line("Spine2", (0.2, -0.13, 1.47), (-0.16, -0.2, 1.17), leather, 0.033)
    b.ball("Spine2", (0.255, 0.0, 1.47), (0.125, 0.125, 0.095), leather)
    b.ball("Spine2", (0.27, -0.02, 1.535), (0.085, 0.085, 0.05), metal)
    b.cone("Spine2", (0.3, -0.02, 1.56), (0.5, 0, 1), 0.15, 0.05, metal)
    b.ball("Spine2", (-0.23, 0.02, 1.43), (0.09, 0.09, 0.08), skin)

    # cintura: cinto com fivela e tanga em tiras, com a aba da frente mais comprida
    b.box("Hips", (0, -0.01, 1.02), (0.215, 0.16, 0.04), leather)
    b.box("Hips", (0, -0.18, 1.02), (0.055, 0.02, 0.048), metal)
    for x, half in ((-0.15, 0.1), (0.15, 0.085)):
        b.box("Hips", (x, -0.03, 0.98 - half), (0.068, 0.14, half), leather)
    b.box("Hips", (0, -0.14, 0.86), (0.085, 0.035, 0.125), cloth)
    line("Hips", (-0.07, -0.18, 0.78), (0.07, -0.18, 0.78), leather, 0.016)

    limbs(b, 0.072, 0.11, limb, hands=0.095, feet=(0.095, 0.17, 0.065), foot_color=skin)
    for side in ("Left", "Right"):
        a, z = b.head(f"{side}ForeArm"), b.tail(f"{side}ForeArm")  # munhequeira de couro
        b.add(f"{side}ForeArm", _bm_box(0.077, 0.077, (z - a).length * 0.15), leather, a.lerp(z, 0.68), _toward(z - a))
        foot, toe = b.head(f"{side}Foot"), b.tail(f"{side}ToeBase")
        for dx in (-0.045, 0.045):  # dedos
            b.ball(f"{side}Foot", (toe.x + dx, toe.y - 0.08, 0.04), 0.04, skin, outline=False)

    # clava na mão direita, erguida na frente para aparecer parado: cabo, cabeça grossa, aro de ferro e pregos
    hand = b.head("RightHand")
    out = Vector((-0.15, -0.8, 0.55)).normalized()
    b.cone("RightHand", hand - out * 0.08, tuple(out), 0.5, 0.035, leather, tip=0.05)
    head = hand + out * 0.56
    b.add("RightHand", _bm_rock(0.13, 0.13, 0.17, 5), wood, head, _toward(out))
    for spike in ((1, 0, 0.3), (-1, 0, 0.3), (0, -0.55, 0.85), (0, 0.55, -0.85)):
        d = Vector(spike).normalized()
        b.cone("RightHand", head + d * 0.1, tuple(d), 0.13, 0.05, metal)
    b.finish("goblin-px", 0.62, outline_scale=1.3)


def golem() -> None:
    b = Builder()
    stone, dark, moss, glow = (0.50, 0.50, 0.53), (0.36, 0.36, 0.40), (0.32, 0.52, 0.26), (1.0, 0.55, 0.10)
    b.box("Spine2", (0, 0.02, 1.3), (0.30, 0.18, 0.26), stone)
    b.box("Spine", (0, 0.0, 1.12), (0.22, 0.14, 0.1), dark)
    b.box("Hips", (0, 0, 1.0), (0.2, 0.14, 0.1), dark)
    for s in (1, -1):
        b.ball("Spine2", (s * 0.30, 0.04, 1.46), (0.15, 0.15, 0.12), stone)  # ombros
    limbs(b, (0.11, 0.11), (0.1, 0.1), stone, shape="box", hands=(0.15, 0.14, 0.14), feet=(0.11, 0.17, 0.06), foot_color=dark)
    b.box("Head", (0, -0.02, 1.8), (0.15, 0.14, 0.13), stone)
    b.box("Head", (0, -0.14, 1.85), (0.16, 0.03, 0.03), dark)  # sobrancelha
    for s in (1, -1):
        b.ball("Head", (s * 0.07, -0.155, 1.8), (0.035, 0.02, 0.03), glow, outline=False)
    # musgo e rachaduras luminosas
    b.ball("Spine2", (0.12, 0.1, 1.55), (0.14, 0.08, 0.05), moss)
    b.ball("Head", (0.0, 0.0, 1.93), (0.11, 0.1, 0.04), moss)
    b.ball("RightArm", tuple(b.head("RightArm") + Vector((-0.12, 0.04, 0.1))), (0.1, 0.07, 0.04), moss)
    b.ball("Spine2", (0, -0.17, 1.3), (0.045, 0.01, 0.14), glow, outline=False)
    b.finish("golem", 1.25)


def _bm_rock(sx, sy, sz, seed: int):
    """Pedregulho facetado: uma icosfera de 20 faces (planos grandes, que sobrevivem à redução), com os vértices
    empurrados para dentro e para fora."""
    rng = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.12)
    for v in bm.verts:
        v.co *= 1 + rng.uniform(-0.12, 0.12)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    return bm


def stone_material(b: Builder, name: str, dark: str, mid: str, light: str):
    """Pedra em três degraus, com as cores exatas da paleta (as mesmas da cabeça desenhada)."""
    m = toon(name, R.srgb_to_linear(mid))
    ramp = next(n for n in m.node_tree.nodes if n.type == "VALTORGB").color_ramp.elements
    ramp[0].color = (*R.srgb_to_linear(dark), 1)
    ramp[1].position = 0.3
    ramp.new(0.68).color = (*R.srgb_to_linear(light), 1)
    key = tuple(round(c, 3) for c in R.srgb_to_linear(mid))
    b.materials[key] = m
    return R.srgb_to_linear(mid)


def golem_px() -> None:
    """Golem da pixel art: um amontoado de pedregulhos, cada um com o seu contorno para as peças não se fundirem.
    Ombros e punhos enormes, pernas curtas, núcleo aceso no peito e rachaduras. A cabeça é desenhada em pixel art
    (`head_golem.py`) e colada sobre o peito."""
    b = Builder()
    stone = stone_material(b, "pedra", "5a6988", "8b9bb4", "c0cbdc")
    shade = stone_material(b, "pedra-escura", "3a4466", "5a6988", "8b9bb4")
    moss = stone_material(b, "musgo", "265c42", "3e8948", "63c74d")
    crack = stone_material(b, "fenda", "262b44", "262b44", "262b44")
    glow = R.srgb_to_linear("f77622")
    ember = bpy.data.materials.new("brasa")  # sem degrau de sombra: a brasa não escurece de lado
    ember.use_nodes = True
    next(n for n in ember.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (*glow, 1)
    R.toon_material(ember, 1.0)
    b.materials[tuple(round(c, 3) for c in glow)] = ember

    seed = iter(range(3, 200))

    def rock(bone, center, size, color, rot=None):
        b.add(bone, _bm_rock(*size, next(seed)), color, center, rot)

    def segment(bone, half_x, half_y, color, stretch=1.0, shift=0.5):
        a, z = b.head(bone), b.tail(bone)
        rock(bone, a.lerp(z, shift), (half_x, half_y, (z - a).length / 2 * stretch), color, _toward(z - a))

    def fissure(bone, points):
        """Rachadura: risco escuro em ziguezague, um pouco à frente da pedra."""
        for p0, p1 in zip(points, points[1:]):
            d = Vector(p1) - Vector(p0)
            b.add(bone, _bm_box(0.011, 0.011, d.length / 2), crack, (Vector(p0) + Vector(p1)) / 2, _toward(d), outline=False)

    # tronco: costas, dois blocos de peito com o núcleo entre eles, barriga e quadril
    rock("Spine2", (0, 0.09, 1.42), (0.33, 0.17, 0.2), shade)
    for s in (1, -1):
        rock("Spine2", (s * 0.175, -0.05, 1.37), (0.175, 0.17, 0.16), stone)
    for dx, z, h in ((0.0, 1.43, 0.07), (-0.03, 1.34, 0.065), (0.02, 1.26, 0.06)):
        b.ball("Spine2", (dx, -0.24, z), (0.042, 0.02, h), glow, outline=False)
    rock("Spine", (0, -0.03, 1.14), (0.18, 0.15, 0.11), shade)
    rock("Hips", (0, 0, 0.99), (0.25, 0.18, 0.11), stone)
    fissure("Spine2", [(0.3, -0.22, 1.46), (0.22, -0.23, 1.39), (0.25, -0.23, 1.33), (0.17, -0.23, 1.27)])
    fissure("Spine2", [(-0.28, -0.22, 1.33), (-0.19, -0.23, 1.36), (-0.14, -0.23, 1.29)])

    for s, side in ((1, "Left"), (-1, "Right")):
        rock("Spine2", (s * 0.38, 0.02, 1.49), (0.2, 0.2, 0.17), stone)  # ombro
        rock("Spine2", (s * 0.45, 0.04, 1.66), (0.09, 0.09, 0.1), shade)  # ponta do ombro
        segment(f"{side}Arm", 0.085, 0.085, shade, 1.0)
        segment(f"{side}ForeArm", 0.145, 0.14, stone, 1.05, 0.58)
        hand = b.head(f"{side}Hand")
        toward = (b.tail(f"{side}Hand") - hand).normalized()
        rock(f"{side}Hand", hand + toward * 0.08, (0.19, 0.18, 0.17), shade)  # punho
        segment(f"{side}UpLeg", 0.165, 0.165, shade, 1.05)
        segment(f"{side}Leg", 0.175, 0.175, stone, 1.0, 0.45)
        foot, toe = b.head(f"{side}Foot"), b.tail(f"{side}ToeBase")
        rock(f"{side}Foot", ((foot.x + toe.x) / 2, (foot.y + toe.y) / 2 - 0.02, 0.08), (0.18, 0.22, 0.1), shade)

    # musgo
    rock("Spine2", (0.36, 0.0, 1.65), (0.14, 0.13, 0.055), moss)
    rock("Spine2", (-0.22, 0.08, 1.6), (0.13, 0.11, 0.055), moss)
    rock("Spine2", (-0.43, -0.1, 1.58), (0.08, 0.08, 0.05), moss)
    b.finish("golem-px", 1.0, outline_scale=2.6)


def _bm_cape(columns: int = 12, rows: int = 7):
    """Pano da capa: uma grade que abre para baixo, ondulada em pregas, com cada coluna acabando numa altura."""
    lows = (0.55, 0.36, 0.5, 0.25, 0.42, 0.3, 0.48, 0.22, 0.4, 0.28, 0.52, 0.38, 0.56)
    bm = bmesh.new()
    grid = []
    for i in range(columns + 1):
        x = i / columns * 2 - 1
        column = []
        for j in range(rows + 1):
            t = j / rows
            z = 1.56 + (lows[i % len(lows)] - 1.56) * t
            y = 0.19 + 0.17 * t + (0.045 if i % 2 else -0.02) * t
            column.append(bm.verts.new((x * (0.27 + 0.2 * t), y, z)))
        grid.append(column)
    for i in range(columns):
        for j in range(rows):
            bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
    return bm


def knight_px() -> None:
    """Cavaleiro Vazio, o chefe da pixel art: armadura pesada sem ninguém dentro. Placas de aço com frisos de ouro,
    capa rasgada, correntes em X com um cadeado no peito (os pré-requisitos do chefe), espadão e uma chama azul
    onde deveria haver um corpo. O elmo é desenhado em pixel art (`head_knight.py`)."""
    b = Builder()
    steel = stone_material(b, "aco", "3a4466", "5a6988", "8b9bb4")
    dark = stone_material(b, "aco-escuro", "181425", "262b44", "3a4466")
    edge = stone_material(b, "lamina", "5a6988", "8b9bb4", "c0cbdc")
    gold = stone_material(b, "ouro", "733e39", "d77643", "feae34")
    cape = stone_material(b, "capa", "733e39", "a22633", "e43b44")
    lining = stone_material(b, "capa-sombra", "181425", "3e2731", "3e2731")
    flame = R.srgb_to_linear("2ce8f5")
    soul = bpy.data.materials.new("alma")  # a chama não escurece de lado
    soul.use_nodes = True
    next(n for n in soul.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (*flame, 1)
    R.toon_material(soul, 1.0)
    b.materials[tuple(round(c, 3) for c in flame)] = soul

    def bar(bone, p0, p1, color, half, depth=None, outline=True):
        d = Vector(p1) - Vector(p0)
        return b.add(bone, _bm_box(half, depth or half, d.length / 2), color, (Vector(p0) + Vector(p1)) / 2,
                     _toward(d), outline=outline)

    def segment(bone, half_x, half_y, color, stretch=1.0, shift=0.5):
        a, z = b.head(bone), b.tail(bone)
        b.add(bone, _bm_ellipsoid(half_x, half_y, (z - a).length / 2 * stretch), color, a.lerp(z, shift), _toward(z - a))

    def band(bone, at, half, color, height=0.14):
        a, z = b.head(bone), b.tail(bone)
        b.add(bone, _bm_box(half, half, (z - a).length * height / 2), color, a.lerp(z, at), _toward(z - a))

    # peitoral em V, gola alta e a chama que aparece pelo pescoço vazio
    b.ball("Spine2", (0, 0.03, 1.38), (0.29, 0.19, 0.21), steel)
    b.ball("Spine2", (0, -0.03, 1.27), (0.21, 0.16, 0.13), steel)
    b.ball("Spine2", (0, 0.0, 1.55), (0.17, 0.15, 0.07), dark)
    b.ball("Spine2", (0, -0.07, 1.56), (0.07, 0.06, 0.035), flame, outline=False)
    bar("Spine2", (-0.17, -0.14, 1.53), (0, -0.19, 1.46), gold, 0.018, outline=False)
    bar("Spine2", (0.17, -0.14, 1.53), (0, -0.19, 1.46), gold, 0.018, outline=False)

    # correntes em X e o cadeado no meio
    for start, end in (((0.27, -0.14, 1.52), (-0.19, -0.19, 1.14)), ((-0.27, -0.14, 1.52), (0.19, -0.19, 1.14))):
        p0, p1 = Vector(start), Vector(end)
        for i in range(9):
            t = (i + 0.5) / 9
            at = p0.lerp(p1, t)
            at.y = -0.215 - 0.02 * math.sin(math.pi * t)
            half = (0.034, 0.016, 0.02) if i % 2 else (0.018, 0.012, 0.036)
            d = p1 - p0
            b.add("Spine2", _bm_box(*half), edge, at, _toward(d), outline=False)
    b.box("Spine2", (0, -0.255, 1.3), (0.068, 0.028, 0.058), gold)
    for x in (-0.038, 0.038):
        bar("Spine2", (x, -0.25, 1.35), (x, -0.25, 1.41), edge, 0.012, outline=False)
    bar("Spine2", (-0.045, -0.25, 1.41), (0.045, -0.25, 1.41), edge, 0.012, outline=False)
    b.box("Spine2", (0, -0.285, 1.3), (0.012, 0.006, 0.026), dark)

    # barriga em lâminas, cinto e saiote de placas com o tabardo rasgado na frente
    for z, half in ((1.17, 0.17), (1.11, 0.16)):
        b.box("Spine", (0, -0.01, z), (half, 0.125, 0.026), dark)
    b.box("Hips", (0, -0.01, 1.03), (0.21, 0.16, 0.04), gold)
    for s in (1, -1):
        b.box("Hips", (s * 0.165, -0.02, 0.92), (0.082, 0.14, 0.085), steel)
        b.box("Hips", (s * 0.175, -0.02, 0.83), (0.076, 0.135, 0.018), gold)
    b.box("Hips", (0, -0.17, 0.85), (0.085, 0.022, 0.16), cape)
    for x, length in ((-0.055, 0.13), (0.0, 0.07), (0.055, 0.17)):
        b.cone("Hips", (x, -0.17, 0.7), (0, 0, -1), length, 0.034, cape)

    for s, side in ((1, "Left"), (-1, "Right")):
        # ombreiras em camadas, com friso de ouro e espigão
        b.ball("Spine2", (s * 0.37, 0.02, 1.53), (0.17, 0.17, 0.12), steel)
        b.ball("Spine2", (s * 0.42, 0.01, 1.45), (0.15, 0.155, 0.055), gold)
        b.ball("Spine2", (s * 0.44, 0.01, 1.41), (0.135, 0.14, 0.075), dark)
        b.cone("Spine2", (s * 0.42, 0.02, 1.6), (s * 0.6, 0.1, 1), 0.2, 0.055, edge)
        segment(f"{side}Arm", 0.08, 0.08, dark, 1.08)
        segment(f"{side}ForeArm", 0.105, 0.105, steel, 1.0, 0.55)
        band(f"{side}ForeArm", 0.82, 0.108, gold)
        hand = b.head(f"{side}Hand")
        toward = (b.tail(f"{side}Hand") - hand).normalized()
        b.ball(f"{side}Hand", hand + toward * 0.055, (0.1, 0.095, 0.095), dark)  # manopla
        segment(f"{side}UpLeg", 0.11, 0.11, dark, 1.05)
        segment(f"{side}Leg", 0.11, 0.115, steel, 1.0, 0.55)
        b.ball(f"{side}Leg", b.head(f"{side}Leg") + Vector((0, -0.075, 0)), (0.085, 0.065, 0.085), gold)  # joelheira
        foot, toe = b.head(f"{side}Foot"), b.tail(f"{side}ToeBase")
        b.ball(f"{side}Foot", ((foot.x + toe.x) / 2, (foot.y + toe.y) / 2 - 0.02, 0.07), (0.11, 0.19, 0.085), steel)
        b.cone(f"{side}Foot", (toe.x, toe.y - 0.1, 0.06), (0, -1, 0.1), 0.13, 0.06, edge)

    # capa: um pano só, com pregas (que pegam luz e sombra) e a barra rasgada em pontas
    b.add("Spine2", _bm_cape(), cape, (0, 0, 0))
    b.box("Spine2", (0, 0.2, 1.56), (0.27, 0.035, 0.03), lining)

    # espadão na mão direita: punho, guarda de ouro, lâmina larga com um fio de chama no meio
    hand = b.head("RightHand")
    out = Vector((-0.5, -0.55, 0.67)).normalized()
    across = out.cross(Vector((0.75, -0.65, 0.1))).normalized()  # a largura da lâmina, de frente para a câmera
    face = out.cross(across).normalized()
    flat = Matrix((across, face, out)).transposed().to_4x4()

    def blade(center_at, half_w, half_t, half_l, color, outline=True):
        part = b.add("RightHand", _bm_box(half_w, half_t, half_l), color, hand + out * center_at, flat, outline=outline)
        part["sword"] = True

    blade(-0.03, 0.028, 0.028, 0.15, dark)
    b.ball("RightHand", hand - out * 0.2, 0.048, gold)["sword"] = True
    blade(0.14, 0.17, 0.035, 0.03, gold)
    blade(0.6, 0.075, 0.018, 0.43, edge)
    blade(0.55, 0.018, 0.024, 0.34, flame, outline=False)
    tip = b.cone("RightHand", hand + out * 1.02, tuple(out), 0.16, 0.085, edge)
    tip["sword"] = tip["sword_tip"] = True
    b.finish("knight-px", 1.2, outline_scale=1.6)


def boss() -> None:
    b = Builder()
    skin, belly, horn, wing, eye = (0.70, 0.15, 0.13), (0.88, 0.58, 0.30), (0.93, 0.88, 0.72), (0.38, 0.10, 0.22), (1.0, 0.85, 0.1)
    b.ball("Spine2", (0, 0.03, 1.32), (0.21, 0.14, 0.27), skin)
    b.ball("Spine2", (0, -0.09, 1.3), (0.14, 0.07, 0.22), belly)
    b.ball("Hips", (0, 0, 1.03), (0.18, 0.12, 0.11), skin)
    limbs(b, 0.075, 0.095, skin, hands=0.095, feet=(0.08, 0.15, 0.06), foot_color=(0.5, 0.1, 0.1))
    for side, s in (("Left", 1), ("Right", -1)):
        hand = b.head(f"{side}Hand")
        for dz in (-0.05, 0, 0.05):
            b.cone(f"{side}Hand", hand + Vector((s * 0.03, -0.08, dz)), (0, -1, 0), 0.13, 0.025, horn)
    # cabeça de dragão: focinho, chifres, olhos
    b.ball("Head", (0, 0.0, 1.78), (0.17, 0.19, 0.17), skin)
    b.ball("Head", (0, -0.2, 1.73), (0.10, 0.15, 0.085), skin)
    for s in (1, -1):
        b.cone("Head", (s * 0.1, 0.06, 1.9), (s * 0.4, 0.7, 0.8), 0.42, 0.055, horn)
        b.ball("Head", (s * 0.085, -0.13, 1.82), (0.035, 0.03, 0.025), eye, outline=False)
        b.cone("Head", (s * 0.05, -0.3, 1.68), (0, -1, -0.5), 0.07, 0.018, horn)
    # asas e cauda
    for s in (1, -1):
        base = Vector((s * 0.1, 0.14, 1.5))
        tips = [Vector((s * 0.85, 0.3, 2.05)), Vector((s * 0.95, 0.3, 1.75)), Vector((s * 0.7, 0.3, 1.45))]
        for tip in tips:
            b.cone("Spine2", base, tip - base, (tip - base).length, 0.03, skin, tip=0.012)
        spread = Vector((s * 0.5, 0.31, 1.75))
        rot = Matrix.Rotation(math.radians(s * 22), 4, "Y")
        b.add("Spine2", _bm_ellipsoid(0.42, 0.012, 0.32), wing, spread, rot)
    for i, (y, z, r) in enumerate([(0.14, 0.97, 0.1), (0.28, 0.88, 0.085), (0.43, 0.77, 0.07), (0.57, 0.66, 0.055)]):
        b.ball("Hips", (0, y, z), r, skin)
    b.cone("Hips", (0, 0.66, 0.6), (0, 1, -0.4), 0.2, 0.05, horn)
    b.finish("boss", 1.35)


def slime() -> None:
    """Gota com olhos: a origem fica no chão, para esticar e achatar sem afundar."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    green, light, white, ink = (0.35, 0.78, 0.30), (0.65, 0.95, 0.55), (0.97, 0.97, 0.97), (0.03, 0.03, 0.03)
    root = bpy.data.objects.new("slime", None)
    bpy.context.scene.collection.objects.link(root)
    mats: dict = {}

    def mat(color):
        if color not in mats:
            mats[color] = toon("c", color)
        return mats[color]

    def part(bm, color, loc, outline=True):
        mesh = bpy.data.meshes.new("p")
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(mat(color))
        obj = bpy.data.objects.new("p", mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.parent = root
        obj.location = loc
        if outline:
            R.add_outline(obj, 0.0045)

    part(_bm_ellipsoid(0.46, 0.46, 0.40), green, (0, 0, 0.30))  # corpo, achatado embaixo pelo chão
    part(_bm_ellipsoid(0.22, 0.22, 0.12), light, (0, -0.02, 0.62), outline=False)  # brilho no topo
    part(_bm_ellipsoid(0.10, 0.03, 0.06), white, (0.17, -0.41, 0.46), outline=False)
    part(_bm_ellipsoid(0.10, 0.03, 0.06), white, (-0.17, -0.41, 0.46), outline=False)
    part(_bm_ellipsoid(0.04, 0.03, 0.04), ink, (0.17, -0.44, 0.46), outline=False)
    part(_bm_ellipsoid(0.04, 0.03, 0.04), ink, (-0.17, -0.44, 0.46), outline=False)
    part(_bm_ellipsoid(0.07, 0.02, 0.025), ink, (0, -0.45, 0.33), outline=False)  # boca
    bpy.ops.wm.save_as_mainfile(filepath=str(MODELS / "slime.blend"))
    print("MONSTRO slime", flush=True)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    only = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    for name, build in (("goblin", goblin), ("goblin-px", goblin_px), ("golem", golem), ("golem-px", golem_px), ("knight-px", knight_px), ("boss", boss), ("slime", slime)):
        if not only or name in only:
            build()
