"""
Monta o boneco 3D do herói Aprendiz a partir da folha de três vistas (Fase 10, item 45).

    blender -b --factory-startup -P scripts/action-sprites/hero_model.py

Cada peça é um loft entre seções medidas na folha (largura na vista de frente, profundidade na de lado), e o
próprio desenho é projetado sobre a malha, para o traço e as cores serem os dele. A folha fica em
`assets-raw/concept/` (fora do git). Saída: `assets-raw/models/aprendiz.blend` e renders de conferência.
"""
from __future__ import annotations

import math
import random
import sys
from pathlib import Path

import bmesh  # type: ignore
import bpy  # type: ignore
import numpy as np  # type: ignore
from mathutils import Vector  # type: ignore

sys.path.insert(0, str(Path(__file__).resolve().parent))
import blender_render as R  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
SHEET = REPO / "assets-raw" / "concept" / "turnaround-1.png"
OUT = REPO / "assets-raw" / "models"

SHEET_W, SHEET_H = 2528, 1696
FRONT_CX, SIDE_CX, BACK_CX = 487, 1310, 2075  # eixo do corpo em cada vista, em px
FLOOR, TOP = 1610, 135
SCALE = 1.75 / (FLOOR - TOP)  # metros por px
INSET = 7  # distância do contorno desenhado ao amostrar a cor
SEGMENTS = 48
HEAD_SCALE = 0.88  # a folha tem a cabeça maior; assim volta à proporção do retrato (6,2 cabeças)
ELEVATION = 0  # de cima, a testa cresce e a sobrancelha cobre o olho
ROW_STEP = 10  # px entre seções depois de interpolar
# janela da folha com o rosto, e o contorno do que vem do desenho (o resto da cabeça é a cor da pele)
FACE_BOX = (380, 180, 596, 420)
FACE_SHAPE = [
    (428, 232), (546, 232), (554, 250), (562, 262), (562, 298), (544, 322), (535, 358),
    (521, 384), (500, 403), (474, 403), (453, 384), (439, 358), (430, 322), (412, 298), (412, 262), (420, 250),
]


def x_of(px: float) -> float:
    return (px - FRONT_CX) * SCALE


def y_of(side_px: float) -> float:
    return (side_px - SIDE_CX) * SCALE


def z_of(py: float) -> float:
    return (FLOOR - py) * SCALE


# (py, esquerda e direita na vista de frente, frente e costas na vista de lado)
# a coluna da frente segue o perfil desenhado: testa, raiz do nariz, boca e queixo quase na mesma linha
# larguras já descontam o contorno, que engrossa cerca de 5 px de cada lado
HEAD = [
    (162, 450, 524, 1255, 1342),
    (172, 424, 550, 1224, 1372),
    (200, 408, 566, 1204, 1388),
    (240, 405, 569, 1198, 1390),
    (272, 407, 567, 1196, 1380),
    (295, 411, 563, 1197, 1370),
    (322, 420, 554, 1192, 1353),
    (338, 424, 550, 1190, 1340),
    (355, 429, 545, 1195, 1328),
    (375, 440, 534, 1193, 1308),
    (390, 451, 523, 1198, 1292),
    (402, 465, 509, 1214, 1272),
]
NECK = [(340, 447, 527, 1250, 1340), (400, 446, 528, 1252, 1348), (440, 440, 535, 1240, 1362), (480, 435, 540, 1235, 1375)]
TORSO = [
    (418, 425, 550, 1262, 1368),
    (440, 372, 600, 1245, 1384),
    (465, 325, 648, 1228, 1396),
    (500, 322, 650, 1212, 1414),
    (560, 338, 636, 1196, 1420),
    (640, 347, 626, 1194, 1412),
    (700, 352, 618, 1198, 1402),
    (750, 345, 624, 1186, 1404),
    (790, 358, 616, 1200, 1392),
]
SKIRT = [
    (780, 356, 618, 1196, 1394),
    (830, 345, 626, 1196, 1396),
    (900, 330, 640, 1200, 1412),
    (960, 318, 652, 1208, 1424),
    (1008, 312, 658, 1218, 1430),
]
BELT = [(778, 352, 621, 1190, 1398), (815, 354, 622, 1192, 1396)]
LEG = [  # perna direita do herói (esquerda da imagem); a outra é o espelho
    (900, 335, 488, 1225, 1385),
    (1010, 326, 468, 1228, 1388),
    (1090, 320, 452, 1238, 1380),
    (1170, 312, 440, 1250, 1382),
    (1230, 306, 428, 1256, 1398),
    (1290, 298, 420, 1274, 1414),
    (1350, 298, 408, 1288, 1405),
]
BOOT_CUFF = [(1332, 287, 408, 1282, 1414), (1370, 285, 412, 1284, 1418), (1405, 290, 408, 1288, 1420)]
BOOT = [
    (1395, 298, 396, 1300, 1400),
    (1460, 302, 384, 1306, 1398),
    (1505, 292, 378, 1292, 1402),
    (1540, 262, 378, 1228, 1400),
    (1575, 232, 372, 1188, 1402),
    (1598, 228, 355, 1184, 1400),
    (1610, 240, 340, 1196, 1392),
]
# braço direito do herói: (px, py, raio em px) ao longo do eixo
SLEEVE = [(372, 478, 34), (332, 510, 50), (298, 570, 50), (260, 625, 50), (228, 668, 50)]
CUFF = [(238, 652, 52), (222, 680, 58), (208, 702, 50)]
FOREARM = [(222, 678, 36), (200, 725, 33), (170, 790, 27), (142, 842, 20), (130, 862, 21)]
PALM = [(134, 850, 20), (112, 878, 36), (98, 905, 34)]
FINGERS = [  # base, ponta
    ((88, 905), (52, 962)),
    ((100, 915), (82, 984)),
    ((114, 918), (110, 984)),
    ((126, 912), (134, 968)),
    ((104, 868), (52, 893)),  # polegar
]


class Builder:
    def __init__(self) -> None:
        self.sheet = bpy.data.images.load(str(SHEET))
        self.painted = self.material_painted("desenho", self.sheet)
        self.face = self.material_face()
        self.parts: list = []

    def material_painted(self, name: str, source, shadow: float = 0.72):
        """O desenho sem iluminação nova, só um degrau leve de sombra para dar volume."""
        material = bpy.data.materials.new(name)
        material.use_nodes = True
        nodes, links = material.node_tree.nodes, material.node_tree.links
        nodes.clear()
        image = nodes.new("ShaderNodeTexImage")
        image.image = source
        diffuse = nodes.new("ShaderNodeBsdfDiffuse")
        to_rgb = nodes.new("ShaderNodeShaderToRGB")
        ramp = nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.interpolation = "CONSTANT"
        steps = ramp.color_ramp.elements
        steps[0].position, steps[0].color = 0.0, (shadow, shadow * 0.95, shadow, 1)
        steps[1].position, steps[1].color = 0.4, (1, 1, 1, 1)
        multiply = nodes.new("ShaderNodeMix")
        multiply.data_type = "RGBA"
        multiply.blend_type = "MULTIPLY"
        multiply.inputs[0].default_value = 1.0
        emission = nodes.new("ShaderNodeEmission")
        output = nodes.new("ShaderNodeOutputMaterial")
        diffuse.inputs["Color"].default_value = (1, 1, 1, 1)
        links.new(diffuse.outputs["BSDF"], to_rgb.inputs["Shader"])
        links.new(to_rgb.outputs["Color"], ramp.inputs["Fac"])
        links.new(image.outputs["Color"], multiply.inputs[6])
        links.new(ramp.outputs["Color"], multiply.inputs[7])
        links.new(multiply.outputs[2], emission.inputs["Color"])
        links.new(emission.outputs["Emission"], output.inputs["Surface"])
        return material

    def material_face(self):
        """O rosto de frente fundido na cor da pele, para não haver emenda nas laterais."""
        width, height = self.sheet.size
        pixels = np.empty(width * height * 4, dtype=np.float32)
        self.sheet.pixels.foreach_get(pixels)
        pixels = pixels.reshape(height, width, 4)[::-1]  # linha 0 no topo, como na folha
        x0, y0, x1, y1 = FACE_BOX
        crop = pixels[y0:y1, x0:x1].copy()
        skin = np.median(pixels[212:232, 455:520].reshape(-1, 4), axis=0)

        yy, xx = np.mgrid[y0:y1, x0:x1]
        mask = np.zeros(xx.shape, dtype=bool)
        for (ax, ay), (bx, by) in zip(FACE_SHAPE, FACE_SHAPE[1:] + FACE_SHAPE[:1]):
            crosses = (ay > yy) != (by > yy)
            mask ^= crosses & (xx < (bx - ax) * (yy - ay) / (by - ay + 1e-9) + ax)
        soft = mask.astype(np.float32)
        for _ in range(3):  # desfoque de caixa repetido para esfumar a borda
            for axis in (0, 1):
                soft = sum(np.roll(soft, k, axis) for k in range(-4, 5)) / 9
        beside = (np.abs(xx - FRONT_CX) > 46) & (yy > 258) & (yy < 330)
        for lens_x in (447, 527):
            beside &= np.hypot(xx - lens_x, yy - 285) > 34
        for _ in range(2):
            soft[beside] = 0.0
        blended = skin + (crop - skin) * soft[..., None]
        blended[..., 3] = 1.0

        image = bpy.data.images.new("rosto", x1 - x0, y1 - y0, alpha=True)
        image.pixels.foreach_set(blended[::-1].astype(np.float32).ravel())
        image.pack()
        return self.material_painted("rosto", image, shadow=0.9)

    def face_uv(self, obj, only_skin: bool = False) -> None:
        """Projeção de frente; atrás da orelha e nas peças lisas, só a cor da pele."""
        x0, y0, x1, y1 = FACE_BOX
        mesh = obj.data
        mesh.materials.clear()
        mesh.materials.append(self.face)
        uv = mesh.uv_layers.get("vista") or mesh.uv_layers.new(name="vista")
        for loop in mesh.loops:
            p = mesh.vertices[loop.vertex_index].co
            if only_skin or p.y > y_of(1300):
                uv.data[loop.index].uv = (0.02, 0.5)
            else:
                px, py = FRONT_CX + p.x / SCALE, FLOOR - p.z / SCALE
                uv.data[loop.index].uv = ((px - x0) / (x1 - x0), 1 - (py - y0) / (y1 - y0))

    def mesh_object(self, name: str, rings: list[list[Vector]], material):
        bm = bmesh.new()
        loops = [[bm.verts.new(p) for p in ring] for ring in rings]
        for upper, lower in zip(loops, loops[1:]):
            for i in range(len(upper)):
                j = (i + 1) % len(upper)
                bm.faces.new((upper[i], upper[j], lower[j], lower[i]))
        bm.faces.new(loops[0])
        bm.faces.new(list(reversed(loops[-1])))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        for polygon in mesh.polygons:
            polygon.use_smooth = True
        mesh.materials.append(material)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        self.parts.append(obj)
        return obj

    def project(self, obj, span, side_from: int | None = None, margin: float = 0.07, back: bool = True, depth=None) -> None:
        """UV por vista, escolhida pela normal da face. `span(py)` limita a amostra ao interior da peça."""
        mesh = obj.data
        uv = mesh.uv_layers.new(name="vista")
        for polygon in mesh.polygons:
            normal = polygon.normal
            lateral = side_from is not None and abs(normal.x) > 0.68 and polygon.center.y > y_of(side_from)
            for loop_index in polygon.loop_indices:
                p = mesh.vertices[mesh.loops[loop_index].vertex_index].co
                py = FLOOR - p.z / SCALE
                if lateral:
                    front_px, back_px = depth(py)
                    px = min(max(SIDE_CX + p.y / SCALE, front_px + 14), back_px - 14)
                else:
                    left, right = span(py)
                    inset = min(max(INSET, (right - left) * margin), (right - left) / 3)
                    px = min(max(FRONT_CX + p.x / SCALE, left + inset), right - inset)
                    if back and normal.y > 0.25:  # costas: a vista de trás é espelhada
                        px = BACK_CX - (px - FRONT_CX)
                uv.data[loop_index].uv = (px / SHEET_W, 1 - min(max(py, TOP + 2), FLOOR - 24) / SHEET_H)

    def loft(
        self, name: str, rows: list[tuple], side_from: int | None = None, squareness: float = 2.3, margin=0.07, back=True,
        segments: int = SEGMENTS, front_squareness: float | None = None,
    ):
        rings = []
        for py, left, right, front, back in curved(rows) if front_squareness else dense(rows):
            cx, rx = x_of((left + right) / 2), (right - left) / 2 * SCALE
            cy, ry = y_of((front + back) / 2), (back - front) / 2 * SCALE
            ring = []
            for i in range(segments):
                a = 2 * math.pi * i / segments
                c, s = math.cos(a), math.sin(a)
                # frente (-Y) mais plana: numa elipse os olhos e os cantos da boca recuam demais
                power = front_squareness if front_squareness and s < 0 else squareness
                ring.append(
                    Vector(
                        (
                            cx + rx * math.copysign(abs(c) ** (2 / power), c),
                            cy + ry * math.copysign(abs(s) ** (2 / power), s),
                            z_of(py),
                        )
                    )
                )
            rings.append(ring)
        obj = self.mesh_object(name, rings, self.painted)
        self.project(obj, span_of(rows), side_from, margin, back, span_of(rows, 3))
        return obj

    def solid(self, obj, px: int, py: int) -> None:
        """Pinta a peça inteira com a cor de um ponto da folha."""
        for loop in obj.data.uv_layers["vista"].data:
            loop.uv = (px / SHEET_W, 1 - py / SHEET_H)

    def tube(self, name: str, path: list[tuple], mirror: bool = False, flat: float = 1.0, pull: float = 0.55):
        """Tubo ao longo de um caminho no plano da vista de frente (braços e mãos)."""
        points = [(2 * FRONT_CX - px if mirror else px, py, r) for px, py, r in path]
        centers = [Vector((x_of(px), 0.0, z_of(py))) for px, py, _ in points]
        rings = []
        for i, (center, (_, _, radius)) in enumerate(zip(centers, points)):
            direction = (centers[min(i + 1, len(centers) - 1)] - centers[max(i - 1, 0)]).normalized()
            side = direction.cross(Vector((0, 1, 0))).normalized()
            deep = direction.cross(side).normalized()
            r = radius * SCALE
            rings.append(
                [
                    center
                    + side * (r * math.cos(2 * math.pi * k / SEGMENTS))
                    + deep * (r * flat * math.sin(2 * math.pi * k / SEGMENTS))
                    for k in range(SEGMENTS)
                ]
            )
        obj = self.mesh_object(name, rings, self.painted)
        self.project_tube(obj, rings, centers, pull)
        return obj

    def project_tube(self, obj, rings: list, centers: list, pull: float) -> None:
        """Amostra puxada para o eixo: nunca encosta no contorno desenhado nem no fundo da folha."""
        mesh = obj.data
        axis = [centers[i] for i, ring in enumerate(rings) for _ in ring]
        uv = mesh.uv_layers.new(name="vista")
        for polygon in mesh.polygons:
            for loop_index in polygon.loop_indices:
                index = mesh.loops[loop_index].vertex_index
                p = axis[index].lerp(mesh.vertices[index].co, pull)
                px = FRONT_CX + p.x / SCALE
                uv.data[loop_index].uv = (px / SHEET_W, 1 - (FLOOR - p.z / SCALE) / SHEET_H)

    def ball(self, name: str, center: Vector, radii: tuple, material, subdivisions: int = 2):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0)
        for v in bm.verts:
            v.co = center + Vector((v.co.x * radii[0], v.co.y * radii[1], v.co.z * radii[2]))
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        for polygon in mesh.polygons:
            polygon.use_smooth = True
        mesh.materials.append(material)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        self.parts.append(obj)
        return obj


def dense(rows: list[tuple]) -> list[tuple]:
    out = [rows[0]]
    for a, b in zip(rows, rows[1:]):
        steps = max(1, round((b[0] - a[0]) / ROW_STEP))
        out += [tuple(u + (v - u) * i / steps for u, v in zip(a, b)) for i in range(1, steps + 1)]
    return out


def curved(rows: list[tuple]) -> list[tuple]:
    """Como `dense`, mas por curva suave (Catmull-Rom): sem quinas entre as seções."""
    out = [rows[0]]
    for i in range(len(rows) - 1):
        p0, p1, p2, p3 = (rows[max(0, min(len(rows) - 1, i + k))] for k in (-1, 0, 1, 2))
        steps = max(1, round((p2[0] - p1[0]) / 1.6))
        for n in range(1, steps + 1):
            t = n / steps
            row = [
                0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - 3 * c + d - a) * t**3)
                for a, b, c, d in zip(p0, p1, p2, p3)
            ]
            row[0] = p1[0] + (p2[0] - p1[0]) * t
            out.append(tuple(row))
    return out


def span_of(rows: list[tuple], first: int = 1):
    """As duas bordas da peça na altura `py`: de frente (colunas 1 e 2) ou de lado (3 e 4)."""

    def span(py: float) -> tuple[float, float]:
        if py <= rows[0][0]:
            return rows[0][first], rows[0][first + 1]
        for a, b in zip(rows, rows[1:]):
            if py <= b[0]:
                t = (py - a[0]) / (b[0] - a[0])
                return tuple(a[i] + (b[i] - a[i]) * t for i in (first, first + 1))
        return rows[-1][first], rows[-1][first + 1]

    return span


def mirrored(rows: list[tuple]) -> list[tuple]:
    return [(py, 2 * FRONT_CX - right, 2 * FRONT_CX - left, front, back) for py, left, right, front, back in rows]


def srgb(r: int, g: int, b: int) -> tuple:
    return tuple((c / 255) ** 2.2 for c in (r, g, b))


def hair(builder: Builder, skull) -> None:
    """Cabelo crespo: uma calota e muitos cachos pequenos na superfície."""
    dark = bpy.data.materials.new("cabelo")
    dark.use_nodes = True
    shader = next(n for n in dark.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (*srgb(66, 48, 44), 1)
    R.toon_material(dark)
    center = Vector((x_of(486), y_of(1308), z_of(212)))
    radii = (76 * SCALE, 106 * SCALE, 66 * SCALE)
    back_radius = 80 * SCALE  # atrás o cabelo é curto, quase rente
    random.seed(7)
    cap = center + Vector((0, 2 * SCALE, 14 * SCALE))  # fecha as frestas no alto da cabeça
    builder.ball("calota", cap + Vector((0, -10 * SCALE, 0)), (radii[0] * 0.9, back_radius * 0.92, radii[2] * 0.82), dark, 3)
    curl = 15 * SCALE
    count = 400
    for i in range(count):
        # espiral de Fibonacci: cachos bem distribuídos na esfera
        z = 1 - 2 * (i + 0.5) / count
        angle = i * math.pi * (3 - math.sqrt(5))
        flat = math.sqrt(1 - z * z)
        unit = Vector((flat * math.cos(angle), flat * math.sin(angle), z))
        front, up = -unit.y, unit.z
        # deixa o rosto livre: sem cachos na frente abaixo da testa, nem na base da nuca
        if front > 0.35 and up < 0.14:
            continue
        if front > -0.2 and up < -0.05 and abs(unit.x) < 0.97:
            continue
        if up < -0.55:
            continue
        lift = random.uniform(0.92, 1.1)
        depth = back_radius if unit.y > 0 else radii[1]
        spot = center + Vector((unit.x * radii[0], unit.y * depth, unit.z * radii[2])) * lift
        size = curl * random.uniform(0.85, 1.2) * (1.0 if up > -0.1 else 0.7)
        # 0 no alto, 1 na altura em que o crespo vira o degradê rente da nuca
        settle = min(1.0, max(0.0, (0.3 - up) / 0.75)) if unit.y > -0.2 else 0.0
        if settle:
            _, near, _, _ = skull.closest_point_on_mesh(spot)
            spot = spot.lerp(near, settle**0.8)
            size *= 1 - 0.55 * settle
        builder.ball(f"cacho{i}", spot, (size, size, size), dark, subdivisions=2)


def tone(name: str, color: tuple):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (*srgb(*color), 1)
    R.toon_material(material)
    return material


def fade(skull) -> None:
    """Cabelo curto das têmporas e da nuca: pintado na própria cabeça, sem peça solta."""
    first = len(skull.data.materials)
    # do cabelo cheio até quase a pele
    for i, color in enumerate(((66, 48, 44), (88, 60, 48), (112, 74, 54), (136, 88, 62))):
        skull.data.materials.append(tone(f"degrade{i}", color))
    random.seed(11)
    for polygon in skull.data.polygons:
        py = FLOOR - polygon.center.z / SCALE
        depth = SIDE_CX + polygon.center.y / SCALE
        nape = 348 - max(0, 1350 - depth) * 1.2  # onde o cabelo acaba, subindo até a orelha
        behind_ear = depth > 1306 and py < nape
        temple = depth > 1255 + max(0, py - 222) * 0.8 and py < 268  # borda inclinada até a orelha
        across = abs(polygon.center.x / SCALE)  # afastamento do meio do rosto, em px
        hairline = py < 208 + 16 * min(1.0, across / 66) ** 4  # cantos arredondados
        frame = across > 64 + max(0, py - 222) * 0.16 and py < 262  # afina descendo
        if not (hairline or temple or behind_ear or frame):
            continue
        step = 0
        if behind_ear and not temple and py > 262:
            # um pouco de ruído desfaz as faixas, como o pontilhado do desenho
            step = min(3, max(0, int((py - 262 + random.uniform(-9, 9)) / 22)))
        polygon.material_index = first + step


def head(b: Builder):
    skull = b.loft("cabeca", HEAD, squareness=2.0, front_squareness=2.35, segments=280)
    # o nariz é um relevo da própria malha, sem peça colada
    tip = z_of(309)
    for v in skull.data.vertices:
        if v.co.y < y_of(1260):
            reach = 0.011 if v.co.z < tip else 0.042
            v.co.y -= 0.021 * math.exp(-((v.co.x / 0.019) ** 2) - ((v.co.z - tip) / reach) ** 2)
    skull.data.update()
    b.face_uv(skull)
    fade(skull)
    b.face_uv(b.loft("pescoco", NECK, squareness=2.0), only_skin=True)

    ink = bpy.data.materials.new("armacao")
    ink.use_nodes = True
    shader = next(n for n in ink.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (*srgb(48, 32, 30), 1)
    R.toon_material(ink)
    shade = bpy.data.materials.new("concha")
    shade.use_nodes = True
    shader = next(n for n in shade.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (*srgb(128, 78, 54), 1)
    R.toon_material(shade)
    for side, tag in ((-1, "d"), (1, "e")):
        center = Vector((side * 79 * SCALE, y_of(1288), z_of(294)))
        for name, offset, radii in (("orelha", 0.0, (8, 17, 28)), ("concha", side * 7, (3, 8, 14))):
            spot = center + Vector((offset * SCALE, 0, 0))
            ear = b.ball(f"{name}_{tag}", spot, tuple(r * SCALE for r in radii), b.face if name == "orelha" else shade, 3)
            if name == "orelha":
                b.face_uv(ear, only_skin=True)
        # haste dos óculos: da ponta da lente até a orelha
        path = [(73, 274), (77, 272), (82, 273), (87, 279)]  # (afastamento do meio, altura), em px
        depths = [1222, 1240, 1260, 1284]
        points = []
        for (offset, py), depth in zip(path, depths):
            wanted = Vector((side * offset * SCALE, y_of(depth), z_of(py)))
            found, near, normal, _ = skull.closest_point_on_mesh(wanted)
            points.append(near + normal * 4 * SCALE if found else wanted)
        for i, (a, z) in enumerate(zip(points, points[1:])):
            for k in range(24):
                b.ball(f"haste_{tag}{i}_{k}", a.lerp(z, k / 24), (1.8 * SCALE,) * 3, ink, 1)

    return skull


def shrink_head(parts: list) -> None:
    pivot = Vector((0, y_of(1300), z_of(402)))
    for part in parts:
        for v in part.data.vertices:
            v.co = pivot + (v.co - pivot) * HEAD_SCALE
        part.data.update()


def build() -> list:
    b = Builder()
    start = len(b.parts)
    skull = head(b)
    hair(b, skull)
    shrink_head([part for part in b.parts[start:] if part.name != "pescoco"])
    b.loft("tronco", TORSO)
    b.loft("saia", SKIRT, squareness=2.6)
    b.loft("cinto", BELT, squareness=2.6)
    for name, rows in (("perna", LEG), ("cano", BOOT_CUFF), ("bota", BOOT)):
        for tag, part in (("d", rows), ("e", mirrored(rows))):
            # as pernas aparecem limpas na vista de lado; a de costas não casa com as botas
            side = None if name == "bota" else 0  # no pé a vista de lado encosta no fundo da folha
            b.loft(f"{name}_{tag}", part, side_from=side, squareness=2.1, margin=0.2, back=False)
    for mirror, tag in ((False, "d"), (True, "e")):
        b.tube(f"manga_{tag}", SLEEVE, mirror, pull=0.28)
        b.tube(f"punho_{tag}", CUFF, mirror, pull=0.22)
        b.tube(f"antebraco_{tag}", FOREARM, mirror)
        b.tube(f"palma_{tag}", PALM, mirror, flat=0.55)
        for i, ((x0, y0), (x1, y1)) in enumerate(FINGERS):
            path = [(x0, y0, 11), ((x0 + x1) / 2, (y0 + y1) / 2, 11), (x1, y1, 8)]
            b.solid(b.tube(f"dedo{i}_{tag}", path, mirror, flat=0.8), 112, 872)  # a ponta desenhada é contorno

    # bolsa no quadril esquerdo do herói
    pouch = [(808, 598, 650, 1262, 1368), (830, 590, 668, 1252, 1378), (900, 592, 670, 1254, 1376), (920, 605, 660, 1268, 1362)]
    b.loft("bolsa", pouch, squareness=3.5)

    return b.parts


def join(parts: list):
    for obj in bpy.context.scene.objects:
        obj.select_set(obj in parts)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    parts[0].name = "aprendiz"
    return parts[0]


def render_views(hero) -> None:
    points = [hero.matrix_world @ Vector(corner) for corner in hero.bound_box]
    for name, yaw in (("frente", 90), ("jogo", 40), ("lado", 0), ("costas", -90)):
        for obj in [o for o in bpy.context.scene.objects if o.type in {"CAMERA", "LIGHT"}]:
            bpy.data.objects.remove(obj, do_unlink=True)
        R.add_camera(yaw, ELEVATION, points, 0.04)
        bpy.context.scene.render.filepath = str(OUT / "previa" / f"{name}.png")
        bpy.ops.render.render(write_still=True)
        print(f"PREVIA {name}")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    if not SHEET.is_file():
        raise SystemExit(f"erro: folha não encontrada: {SHEET}")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    R.setup_scene(900)
    hero = join(build())
    R.add_outline(hero, 0.005)
    (OUT / "previa").mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "aprendiz.blend"))
    render_views(hero)


if __name__ == "__main__":
    main()
