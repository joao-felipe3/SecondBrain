"""
Roupas por tier e equipamentos do herói, como camadas separadas (Fase 10, item 51).

    blender -b --factory-startup -P scripts/action-sprites/hero_gear.py

Parte de `assets-raw/models/aprendiz-rig.blend` (corpo pintado já com esqueleto) e acrescenta objetos escondidos,
cada um marcado com a propriedade `layer`. O render liga uma camada por vez, com a mesma câmera e os mesmos quadros,
e o player empilha os recortes: tier por nível, arma e capa pelo que está equipado.

- tiers: cascas coladas ao corpo pintado (cópia dos vértices de cada região, empurrada para fora) mais peças
  rígidas presas aos ossos (ombreiras, tabardo, circlete);
- armas: espada de treino (quando nada está equipado) e espada curta;
- capa: malha presa a Spine2/Spine/Hips, que acompanha o tronco mas não balança sozinha.
Saída: `assets-raw/models/aprendiz-gear.blend`.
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
import monsters as M  # noqa: E402  (formas e material em dois degraus)

REPO = Path(__file__).resolve().parents[2]
MODELS = REPO / "assets-raw" / "models"
OUTLINE_M = 0.0047 * 1.72

STEEL = (0.72, 0.76, 0.82)
STEEL_DARK = (0.45, 0.49, 0.56)
GOLD = (0.92, 0.72, 0.26)
LEATHER = (0.40, 0.27, 0.17)
BLUE = (0.20, 0.30, 0.55)


class Gear:
    def __init__(self) -> None:
        bpy.ops.wm.open_mainfile(filepath=str(MODELS / "aprendiz-rig.blend"))
        self.arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
        self.body = bpy.data.objects["aprendiz"]
        bpy.context.view_layer.update()
        self.mats: dict = {}
        mesh = self.body.data
        self.groups = {g.index: g.name.split(":")[-1] for g in self.body.vertex_groups}
        self.count = 0

    # -- ossos --
    def bone(self, name):
        return next(b for b in self.arm.pose.bones if b.name.endswith(name))

    def head(self, name) -> Vector:
        return self.arm.matrix_world @ self.bone(name).head

    def tail(self, name) -> Vector:
        return self.arm.matrix_world @ self.bone(name).tail

    def material(self, color):
        key = tuple(round(c, 3) for c in color)
        if key not in self.mats:
            self.mats[key] = M.toon(f"gear{len(self.mats)}", color)
        return self.mats[key]

    def tag(self, obj, layer):
        obj["layer"] = layer
        obj.hide_render = True
        self.count += 1

    def skin(self, obj, outline=True):
        # filho do esqueleto, como o corpo: assim a posição no lugar (`inPlace`) também leva as roupas
        obj.parent = self.arm
        obj.matrix_parent_inverse = self.arm.matrix_world.inverted()
        mod = obj.modifiers.new("esqueleto", "ARMATURE")
        mod.object = self.arm
        if outline:
            ink = R.flat_material("contorno", (0.012, 0.008, 0.006), cull=True)
            offset = len(obj.data.materials)
            obj.data.materials.append(ink)
            shell = obj.modifiers.new("contorno", "SOLIDIFY")
            shell.thickness = OUTLINE_M
            shell.offset = 1
            shell.use_flip_normals = True
            shell.use_rim = False
            shell.material_offset = offset

    # -- cascas do corpo --
    def shell(self, layer, color, groups, push=0.012, lo=0.0, hi=1.0, zmin=-9.0, zmax=9.0):
        """Cópia dos vértices do corpo cujo osso dominante está em `groups`, com a posição ao longo do osso
        (`lo` a `hi`, 0 = junta de cima) e a altura (`zmin` a `zmax`) dentro dos limites; empurrada `push` metros."""
        src = self.body
        mesh = src.data.copy()
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.transform(bm, matrix=src.matrix_world, verts=bm.verts)  # a casca fica no espaço do mundo
        bm.normal_update()
        deform = bm.verts.layers.deform.verify()
        bm.verts.ensure_lookup_table()
        bones = {g: (self.head(g), self.tail(g)) for g in groups}
        drop = []
        for v in bm.verts:
            weights = v[deform]
            if not weights:
                drop.append(v)
                continue
            top = max(weights.items(), key=lambda kv: kv[1])[0]
            name = self.groups.get(top)
            if name not in bones:
                drop.append(v)
                continue
            a, b = bones[name]
            axis = b - a
            t = (v.co - a).dot(axis) / max(axis.length_squared, 1e-9)
            if not (lo <= t <= hi) or not (zmin <= v.co.z <= zmax):
                drop.append(v)
        dropped = set(drop)
        for v in bm.verts:
            if v not in dropped:
                v.co += v.normal * push
        bmesh.ops.delete(bm, geom=drop, context="VERTS")
        for f in bm.faces:
            f.material_index = 0
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.clear()
        mesh.materials.append(self.material(color))
        obj = bpy.data.objects.new(f"{layer}-casca", mesh)
        bpy.context.scene.collection.objects.link(obj)
        for g in src.vertex_groups:
            obj.vertex_groups.new(name=g.name)
        self.skin(obj)
        self.tag(obj, layer)
        return obj

    # -- peças rígidas --
    def part(self, layer, bone, bm, color, matrix):
        mesh = bpy.data.meshes.new("peca")
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(self.material(color))
        obj = bpy.data.objects.new(f"{layer}-peca", mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.parent = self.arm
        obj.parent_type = "BONE"
        obj.parent_bone = self.bone(bone).name
        bpy.context.view_layer.update()
        obj.matrix_parent_inverse = obj.matrix_world.inverted()
        obj.matrix_world = matrix
        ink = R.flat_material("contorno", (0.012, 0.008, 0.006), cull=True)
        offset = len(mesh.materials)
        mesh.materials.append(ink)
        shell = obj.modifiers.new("contorno", "SOLIDIFY")
        shell.thickness = OUTLINE_M
        shell.offset = 1
        shell.use_flip_normals = True
        shell.use_rim = False
        shell.material_offset = offset
        self.tag(obj, layer)
        return obj

    def ball(self, layer, bone, center, size, color, tilt=None):
        s = size if isinstance(size, tuple) else (size,) * 3
        m = Matrix.Translation(Vector(center))
        if tilt is not None:
            m = m @ tilt
        return self.part(layer, bone, M._bm_ellipsoid(*s), color, m)

    def box(self, layer, bone, center, size, color):
        return self.part(layer, bone, M._bm_box(*size), color, Matrix.Translation(Vector(center)))

    def save(self) -> None:
        bpy.ops.wm.save_as_mainfile(filepath=str(MODELS / "aprendiz-gear.blend"))
        print(f"EQUIPAMENTO {self.count} objetos", flush=True)


def head_extent(g: Gear):
    """Topo da cabeça (com o cabelo) e a largura/profundidade na altura do aro."""
    world = [g.body.matrix_world @ v.co for v in g.body.data.vertices]
    ztop = max(p.z for p in world if p.z > 1.5)
    band = [p for p in world if ztop - 0.09 < p.z < ztop - 0.04]
    xs = [c.x for c in band]
    ys = [c.y for c in band]
    return ztop, (max(xs) - min(xs)) / 2, (max(ys) - min(ys)) / 2, ((max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2)


def pauldron(g: Gear, layer, side, color, size=1.0):
    shoulder = g.head(f"{side}Arm")
    tilt = Matrix.Rotation(math.radians(20 if side == "Left" else -20), 4, "Y")
    g.ball(layer, f"{side}Arm", shoulder + Vector((0, 0, 0.05)), (0.115 * size, 0.1 * size, 0.07 * size), color, tilt)


def tabard(g: Gear, layer, color, trim):
    hips = g.head("Hips")
    g.box(layer, "Hips", (0, hips.y - 0.115, hips.z - 0.14), (0.085, 0.012, 0.17), color)
    g.box(layer, "Hips", (0, hips.y - 0.128, hips.z - 0.14), (0.02, 0.006, 0.12), trim)


def build_tiers(g: Gear) -> None:
    cloth = (0.43, 0.50, 0.63)
    # escudeiro: colete acolchoado azul-acinzentado e braçadeiras de couro
    L = "tier-escudeiro"
    g.shell(L, cloth, ["Spine", "Spine1", "Spine2", "LeftShoulder", "RightShoulder"], 0.014)
    g.shell(L, cloth, ["Hips"], 0.012, zmin=0.98)
    g.shell(L, LEATHER, ["LeftForeArm", "RightForeArm"], 0.012, lo=0.15, hi=0.8)
    g.shell(L, (0.35, 0.24, 0.15), ["Hips"], 0.02, zmin=0.97, zmax=1.04)  # cinto

    # aventureiro: jaqueta de couro, faixa azul, calça escura, caneleiras e uma ombreira
    L = "tier-aventureiro"
    jacket = (0.38, 0.25, 0.16)
    g.shell(L, jacket, ["Spine", "Spine1", "Spine2", "LeftShoulder", "RightShoulder", "LeftArm", "RightArm"], 0.016)
    g.shell(L, jacket, ["LeftForeArm", "RightForeArm"], 0.014, hi=0.7)
    g.shell(L, jacket, ["Hips"], 0.014, zmin=0.99)
    g.shell(L, (0.22, 0.28, 0.46), ["Hips"], 0.034, zmin=0.9, zmax=1.0)  # faixa
    g.shell(L, (0.2, 0.2, 0.23), ["Hips", "LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg"], 0.01, zmax=0.99)
    g.shell(L, STEEL_DARK, ["LeftLeg", "RightLeg"], 0.02, lo=0.1, hi=0.85)
    pauldron(g, L, "Left", STEEL)

    # veterano e lendário: armadura completa; o lendário em ouro, com circlete
    for L, plate, trim in (("tier-veterano", STEEL, GOLD), ("tier-lendario", GOLD, STEEL)):
        g.shell(L, plate, ["Spine1", "Spine2", "LeftShoulder", "RightShoulder"], 0.024)
        g.shell(L, plate, ["Spine", "Hips"], 0.02, zmin=1.0)
        g.shell(L, (0.2, 0.2, 0.23), ["Hips", "LeftUpLeg", "RightUpLeg"], 0.01, zmax=1.0)
        g.shell(L, plate, ["LeftForeArm", "RightForeArm"], 0.02, lo=0.2, hi=0.95)
        g.shell(L, plate, ["LeftArm", "RightArm"], 0.016, lo=0.45, hi=0.95)
        g.shell(L, plate, ["LeftLeg", "RightLeg"], 0.022, lo=0.08, hi=0.9)
        g.shell(L, plate, ["LeftUpLeg", "RightUpLeg"], 0.016, lo=0.55, hi=0.98)
        pauldron(g, L, "Left", plate, 1.1)
        pauldron(g, L, "Right", plate, 1.1)
        tabard(g, L, BLUE, trim)
    # circlete dourado no lendário
    ztop, rx, ry, (cx, cy) = head_extent(g)
    for i in range(28):
        a = 2 * math.pi * i / 28
        g.ball("tier-lendario", "Head", (cx + (rx + 0.004) * math.cos(a), cy + (ry + 0.004) * math.sin(a), ztop - 0.065), 0.0085, GOLD)


def build_weapons(g: Gear) -> None:
    hand = g.head("RightHand")
    grip = hand + (g.tail("RightHand") - hand) * 0.5

    def blade(layer, length, half_w, color, guard_color, grip_color):
        # em repouso o herói olha para -Y: o cabo fica centralizado na palma (grip) e a lâmina aponta para a frente
        blade_bm = M._bm_box(0.012, length / 2, half_w)
        g.part(layer, "RightHand", blade_bm, color, Matrix.Translation(grip + Vector((0, -0.045 - length / 2, 0))))
        g.box(layer, "RightHand", grip + Vector((0, -0.045, 0)), (0.016, 0.012, 0.075), guard_color)
        g.box(layer, "RightHand", grip, (0.014, 0.045, 0.014), grip_color)
        g.ball(layer, "RightHand", grip + Vector((0, 0.055, 0)), 0.022, guard_color)

    blade("arma-treino", 0.62, 0.03, (0.62, 0.45, 0.26), (0.4, 0.28, 0.16), (0.3, 0.2, 0.12))
    blade("arma-espada-curta", 0.55, 0.032, (0.80, 0.84, 0.90), GOLD, (0.28, 0.2, 0.14))


def build_cape(g: Gear) -> None:
    layer = "capa-manto-azul"
    rows, cols = 12, 9
    top, bottom = 1.50, 0.72
    # a superfície das costas em cada altura, para o manto ficar logo atrás sem atravessar o corpo
    back = {}
    verts = [g.body.matrix_world @ v.co for v in g.body.data.vertices]
    for r in range(rows + 1):
        z = top + (bottom - top) * r / rows
        near = [p.y for p in verts if abs(p.z - z) < 0.04 and abs(p.x) < 0.14]
        back[r] = (max(near) if near else 0.1) + 0.035
    bm = bmesh.new()
    grid = []
    for r in range(rows + 1):
        z = top + (bottom - top) * r / rows
        half = 0.15 + 0.09 * (r / rows) ** 0.8
        row = []
        for c in range(cols + 1):
            x = -half + 2 * half * c / cols
            bulge = 0.03 * math.sin(math.pi * c / cols) * (r / rows)
            row.append(bm.verts.new((x, back[r] + bulge + 0.12 * (r / rows) ** 2, z)))
        grid.append(row)
    for r in range(rows):
        for c in range(cols):
            bm.faces.new((grid[r][c], grid[r + 1][c], grid[r + 1][c + 1], grid[r][c + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    mesh = bpy.data.meshes.new("manto")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(g.material(BLUE))
    obj = bpy.data.objects.new("manto", mesh)
    bpy.context.scene.collection.objects.link(obj)
    names = {n: obj.vertex_groups.new(name=g.bone(n).name) for n in ("Spine2", "Spine1", "Spine", "Hips")}
    for v in mesh.vertices:
        z = v.co.z
        if z >= 1.40:
            weights = {"Spine2": 1.0}
        elif z >= 1.25:
            u = (1.40 - z) / 0.15
            weights = {"Spine2": 1 - u, "Spine1": u}
        elif z >= 1.10:
            u = (1.25 - z) / 0.15
            weights = {"Spine1": 1 - u, "Spine": u}
        elif z >= 0.95:
            u = (1.10 - z) / 0.15
            weights = {"Spine": 1 - u, "Hips": u}
        else:
            weights = {"Hips": 1.0}
        for n, w in weights.items():
            if w > 0:
                names[n].add([v.index], w, "REPLACE")
    thick = obj.modifiers.new("espessura", "SOLIDIFY")
    thick.thickness = 0.012
    thick.offset = 0
    g.skin(obj)
    g.tag(obj, layer)


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    g = Gear()
    build_tiers(g)
    build_weapons(g)
    build_cape(g)
    g.save()


if __name__ == "__main__":
    main()
