"""
Sala de masmorra do palco do combate (prova da direção de arte de 12/12/2026, ver Project/adr/020-phase-10-pixel-art-direction.md).

    blender -b --factory-startup --python-exit-code 1 -P scripts/action-sprites/scene_dungeon.py -- <saída.png>

Monta a sala com formas simples e texturas procedurais (lajes, tijolos, pilares, tochas, barris, caixas e pedras),
olha com a mesma câmera dos atores em pixel art (ortográfica, 30° acima do chão) e grava o PNG em 4× a resolução
final. `scene_pixel.py` reduz e tira a paleta. A escala casa com a do herói: `PX_PER_M` pixels por metro.
"""
from __future__ import annotations

import math
import random
import sys
from pathlib import Path

import bmesh  # type: ignore
import bpy  # type: ignore
from mathutils import Vector  # type: ignore

PX_PER_M = 38  # herói de 1,75 m visto a 30° fica com ~64 px
WIDTH, HEIGHT = 360, 200  # resolução final, em pixels de arte
SUPER = 4  # o render sai em 4× e é reduzido depois
ELEVATION = math.radians(30)
rng = random.Random(7)


def hexc(code: str, light: float = 1.0) -> tuple:
    """Cor da paleta do jogo (ENDESGA 32, palette.json) em RGB linear, como o Blender quer. `light` clareia ou
    escurece um pouco: a luz da cena faz o resto, e a redução volta para as cores da paleta."""
    srgb = [int(code[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return tuple(min(1.0, c * light) for c in lin)


# ---------- materiais ----------
def material(name: str):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.9
    mat.node_tree.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat, bsdf


def plain(name: str, color: tuple):
    mat, bsdf = material(name)
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    return mat


def bricks(
    name: str, c1, c2, mortar, width: float, height: float, mortar_size: float = 0.02, noise_amp: float = 0.25,
    vertical: bool = False,
):
    """Tijolos/lajes em metros (coordenadas do objeto), com manchas para não ficar liso."""
    mat, bsdf = material(name)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    coords = nodes.new("ShaderNodeTexCoord")
    brick = nodes.new("ShaderNodeTexBrick")
    brick.offset = 0.5
    brick.inputs["Scale"].default_value = 1.0
    brick.inputs["Brick Width"].default_value = width
    brick.inputs["Row Height"].default_value = height
    brick.inputs["Mortar Size"].default_value = mortar_size
    brick.inputs["Color1"].default_value = (*c1, 1)
    brick.inputs["Color2"].default_value = (*c2, 1)
    brick.inputs["Mortar"].default_value = (*mortar, 1)
    brick.inputs["Bias"].default_value = -0.2
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 0.9
    noise.inputs["Detail"].default_value = 4
    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = noise_amp
    source = coords.outputs["Object"]
    if vertical:  # parede: os tijolos correm em x e sobem em z
        turn = nodes.new("ShaderNodeMapping")
        turn.inputs["Rotation"].default_value = (math.radians(-90), 0, 0)
        links.new(source, turn.inputs["Vector"])
        source = turn.outputs["Vector"]
    links.new(source, brick.inputs["Vector"])
    links.new(source, noise.inputs["Vector"])
    links.new(brick.outputs["Color"], mix.inputs["A"])
    links.new(noise.outputs["Color"], mix.inputs["B"])
    links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    # relevo pelas juntas: a borda de cada laje pega luz e a junta afunda
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.8
    bump.inputs["Distance"].default_value = 0.03
    links.new(brick.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def flame():
    mat = bpy.data.materials.new("chama")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    em = nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (1.0, 0.62, 0.22, 1)
    em.inputs["Strength"].default_value = 6
    mat.node_tree.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return mat


# ---------- formas ----------
def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def box(name, size, location, mat, rotation_z=0.0):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = link(bpy.data.objects.new(name, mesh))
    obj.location = location
    obj.rotation_euler.z = rotation_z
    return obj


def cylinder(name, radius, depth, location, mat, segments=16):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=radius, radius2=radius, depth=depth)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = link(bpy.data.objects.new(name, mesh))
    obj.location = location
    return obj


def rock(name, radius, location, mat):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=radius)
    for v in bm.verts:
        v.co *= 0.75 + rng.random() * 0.5
        v.co.z *= 0.55
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = link(bpy.data.objects.new(name, mesh))
    obj.location = location
    obj.rotation_euler.z = rng.random() * math.tau
    return obj


def torch(x, y, z):
    cylinder("cabo", 0.05, 0.35, (x, y, z), plain("madeira-tocha", (0.18, 0.1, 0.05)), segments=8)
    fire = bpy.data.meshes.new("chama")
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.1)
    for v in bm.verts:
        v.co.z *= 1.6
    bm.to_mesh(fire)
    bm.free()
    fire.materials.append(flame())
    link(bpy.data.objects.new("chama", fire)).location = (x, y, z + 0.28)
    light = bpy.data.lights.new("tocha", "POINT")
    light.energy = 70
    light.color = (1.0, 0.66, 0.35)
    light.shadow_soft_size = 0.2
    link(bpy.data.objects.new("tocha", light)).location = (x * 0.8, y - 1.3, z + 0.2)


def build_room() -> None:
    # tudo tirado da paleta do jogo: pedra azul-acinzentada, madeira e tapete quentes, musgo verde
    floor = bricks("lajes", hexc("8b9bb4"), hexc("5a6988"), hexc("262b44"), 0.82, 0.58, 0.05, 0.35)
    wall = bricks("tijolos", hexc("5a6988"), hexc("3a4466"), hexc("181425"), 0.5, 0.24, 0.04, 0.3, True)
    pillar_mat = bricks("pilar", hexc("c0cbdc"), hexc("8b9bb4"), hexc("3a4466"), 0.36, 0.3, 0.04, 0.25, True)
    wood = bricks("madeira", hexc("b86f50"), hexc("733e39"), hexc("3e2731"), 0.16, 2.0, 0.012, 0.2, True)
    stone = plain("pedra", hexc("5a6988"))
    dark = plain("vao", hexc("181425"))
    iron = plain("ferro", hexc("262b44"))
    moss = plain("musgo", hexc("3e8948"))

    box("chao", (16, 9, 0.2), (0, 1.5, -0.1), floor)
    box("parede", (16, 0.6, 3.2), (0, 4.3, 1.6), wall)
    box("rodape", (16, 0.3, 0.22), (0, 3.95, 0.11), stone)
    # porta no meio do fundo: vão escuro, batente de pedra e folha de madeira entreaberta
    box("vao", (1.6, 0.2, 2.3), (0, 3.95, 1.15), dark)
    box("batente-e", (0.3, 0.4, 2.5), (-0.95, 3.9, 1.25), stone)
    box("batente-d", (0.3, 0.4, 2.5), (0.95, 3.9, 1.25), stone)
    box("verga", (2.2, 0.4, 0.3), (0, 3.9, 2.55), stone)
    box("porta", (0.75, 0.08, 2.2), (-0.38, 3.78, 1.1), wood)
    # tapete vermelho gasto sob a luta, com barra dourada
    box("tapete-barra", (5.2, 2.5, 0.02), (0, 1.0, 0.01), plain("barra", hexc("feae34")))
    box("tapete", (4.9, 2.2, 0.02), (0, 1.0, 0.02), bricks("tapete", hexc("a22633"), hexc("be4a2f"), hexc("a22633"), 6.0, 3.0, 0.0, 0.4))
    for x in (-3.4, 3.4):
        box("pilar", (0.7, 0.7, 3.2), (x, 3.65, 1.6), pillar_mat)
        box("base-pilar", (0.86, 0.86, 0.2), (x, 3.65, 0.1), stone)
        torch(x, 3.22, 1.15)
    # barris e caixas encostados na parede; correntes de ferro; pedras e musgo no chão
    for i, (x, y) in enumerate(((-4.4, 3.2), (-3.95, 2.6), (4.35, 3.1))):
        cylinder(f"barril{i}", 0.3, 0.78, (x, y, 0.39), wood)
        for z in (0.14, 0.64):
            cylinder(f"aro{i}", 0.315, 0.05, (x, y, z), iron)
    box("caixa", (0.62, 0.62, 0.62), (4.1, 2.35, 0.31), wood, 0.3)
    box("caixa2", (0.45, 0.45, 0.45), (4.0, 2.4, 0.85), wood, -0.2)
    for x in (-1.9, 1.9):
        for k in range(6):
            cylinder("elo", 0.03, 0.14, (x, 3.95, 2.6 - k * 0.15), iron, segments=6)
    # rochas grandes e escuras em primeiro plano, cortadas pela borda: emolduram a luta
    edge = plain("rocha-frente", hexc("262b44"))
    for i, (x, y, r) in enumerate(((-4.6, -1.9, 0.9), (-3.7, -2.3, 0.6), (4.5, -2.0, 1.0), (3.6, -2.4, 0.5))):
        rock(f"frente{i}", r, (x, y, 0.1), edge)
    for i in range(22):
        x = rng.uniform(-4.6, 4.6)
        y = rng.uniform(-1.4, 3.3)
        if abs(x) < 2.6 and -0.4 < y < 1.9:
            continue  # o meio fica livre para a luta
        rock(f"pedra{i}", rng.uniform(0.05, 0.14), (x, y, 0.02), stone if i % 4 else moss)


def setup(out: Path) -> None:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x, scene.render.resolution_y = WIDTH * SUPER, HEIGHT * SUPER
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Standard"
    scene.render.filepath = str(out)
    world = bpy.data.worlds.new("escuro")
    world.color = (0.05, 0.05, 0.08)  # um frio fraco nas sombras; a cor quente vem só das tochas
    scene.world = world

    camera = bpy.data.cameras.new("camera")
    camera.type = "ORTHO"
    camera.ortho_scale = WIDTH / PX_PER_M
    holder = link(bpy.data.objects.new("camera", camera))
    look = Vector((0, math.cos(ELEVATION), -math.sin(ELEVATION)))
    target = Vector((0, 1.3, 0.5))
    holder.location = target - look * 30
    holder.rotation_euler = look.to_track_quat("-Z", "Y").to_euler()
    scene.camera = holder

    # luz de preenchimento fraca vinda de cima e da frente, para o chão do meio não sumir
    fill = bpy.data.lights.new("preencher", "SUN")
    fill.energy = 1.4
    fill.color = (0.75, 0.8, 1.0)
    sun = link(bpy.data.objects.new("preencher", fill))
    sun.rotation_euler = (math.radians(35), 0, math.radians(15))


def main() -> None:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    if not argv:
        raise SystemExit("uso: blender -b -P scene_dungeon.py -- <saída.png>")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    build_room()
    setup(Path(argv[0]))
    bpy.ops.render.render(write_still=True)
    print("CENA ok")


if __name__ == "__main__":
    main()
