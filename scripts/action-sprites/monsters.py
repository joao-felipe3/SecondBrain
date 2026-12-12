"""
Monta os monstros do combate (Fase 10, item 52) sem texturas: só formas simples com sombra em dois degraus.

    blender -b --factory-startup -P scripts/action-sprites/monsters.py

Goblin, golem e chefe são peças rígidas presas aos ossos do Y Bot do Mixamo (os mesmos nomes de osso das animações
que o herói usa) e depois escalados. O slime não tem osso: é uma gota que `blender_render.py` anima por fórmula.
Saída: `assets-raw/models/<monstro>.blend`.
"""
from __future__ import annotations

import math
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

    def finish(self, name, scale):
        outline_m = 0.0047 * 1.8 * scale  # a mesma proporção de linha do herói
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
    for name, build in (("goblin", goblin), ("golem", golem), ("boss", boss), ("slime", slime)):
        if not only or name in only:
            build()
