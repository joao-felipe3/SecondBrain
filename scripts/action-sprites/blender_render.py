"""
Render em lote dos quadros de ação (Fase 10, item 46). Roda dentro do Blender, chamado pelo `build.py`:

    blender -b --factory-startup -P blender_render.py -- --config actors/ybot.json --out <pasta>

Importa o personagem e um FBX do Mixamo por ação, enquadra uma câmera ortográfica 3/4 lateral que vale para
todas as ações (o herói olha para a direita) e grava PNGs transparentes em `<pasta>/<ação>/`.
"""
from __future__ import annotations

import argparse
import json
import math
import random
import sys
from pathlib import Path

import bpy  # type: ignore
from mathutils import Matrix, Vector  # type: ignore

REPO = Path(__file__).resolve().parents[2]
SOURCE_FPS = 30
UP = Vector((0, 0, 1))
# o intervalo de profundidade gravado (a câmera fica a 10 m do personagem)
DEPTH_NEAR, DEPTH_SPAN = 8.0, 4.0


def import_fbx(path: Path) -> list:
    if not path.is_file():
        raise SystemExit(f"erro: arquivo não encontrado: {path}")
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=str(path))
    return [obj for obj in bpy.data.objects if obj not in before]


def armature_of(objects: list, path: Path):
    armature = next((obj for obj in objects if obj.type == "ARMATURE"), None)
    if armature is None:
        raise SystemExit(f"erro: {path.name} não tem esqueleto")
    return armature


def action_from(path: Path):
    """Importa a animação, guarda só a ação e apaga o que veio junto."""
    objects = import_fbx(path)
    armature = armature_of(objects, path)
    action = armature.animation_data.action if armature.animation_data else None
    if action is None:
        raise SystemExit(f"erro: {path.name} não tem animação")
    action.use_fake_user = True
    for obj in objects:
        bpy.data.objects.remove(obj, do_unlink=True)
    return action


def apply_action(armature, action) -> None:
    data = armature.animation_data or armature.animation_data_create()
    data.action = action
    # Blender 4.4+: a ação tem "slots"; sem um escolhido o esqueleto fica parado
    if data.action_slot is None and action.slots:
        data.action_slot = action.slots[0]


def bone(armature, suffix: str):
    found = next((b for b in armature.pose.bones if b.name.endswith(suffix)), None)
    if found is None:
        raise SystemExit(f"erro: o esqueleto não tem o osso {suffix}")
    return found


def sample_frames(action, fps: int, loop: bool, pingpong: bool, span: list | None = None) -> list[float]:
    start, end = action.frame_range
    if span:  # só um trecho da animação, em quadros da fonte contados do início
        start, end = start + span[0], min(end, start + span[1])
    count = max(2, round((end - start) / SOURCE_FPS * fps))
    # em repetição o último quadro é igual ao primeiro: fica de fora
    divisor = count if loop and not pingpong else count - 1
    frames = [start + i * (end - start) / divisor for i in range(count)]
    if pingpong:
        frames += frames[-2:0:-1]
    return frames


def pose_at(armature, frame: float, home: Vector, in_place: bool, topple: float = 0.0, turn: float = 0.0) -> None:
    """`topple` (0 a 1): o quanto o corpo já tombou para trás, pelos pés (ação de derrota dos monstros). `turn`: giro
    em graus em volta do eixo vertical, para uma animação gravada virada para outro lado ficar como as outras."""
    scene = bpy.context.scene
    if "base_rot" in armature:
        armature.rotation_euler = tuple(armature["base_rot"])
    armature.location = home
    scene.frame_set(int(frame), subframe=frame % 1)
    if in_place:
        hips = armature.matrix_world @ bone(armature, "Hips").head
        armature.location = home - Vector((hips.x, hips.y, 0))
    if turn:
        pivot = armature.location.copy()
        spin = Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(turn), 4, "Z") @ Matrix.Translation(-pivot)
        armature.matrix_world = spin @ armature.matrix_world
    if topple > 0:
        # tomba pelos pés, no chão: a animação de reação anda para trás, e girar pela origem do boneco fazia o
        # corpo subir e afundar no meio da queda
        bpy.context.view_layer.update()
        feet = [armature.matrix_world @ bone(armature, f"{side}Foot").head for side in ("Left", "Right")]
        pivot = Vector(((feet[0].x + feet[1].x) / 2, (feet[0].y + feet[1].y) / 2, home.z))
        ease = topple * topple * (3 - 2 * topple)
        fall = Matrix.Translation(pivot) @ Matrix.Rotation(-math.radians(90) * ease, 4, "X") @ Matrix.Translation(-pivot)
        armature.matrix_world = fall @ armature.matrix_world
    bpy.context.view_layer.update()


def blob_pose(root, kind: str, t: float) -> None:
    """Slime: esticar e achatar por fórmula, mantendo o volume (a origem está no chão). `t` vai de 0 a 1."""
    sz, y, z = 1.0, 0.0, 0.0
    smooth = lambda u: u * u * (3 - 2 * u)  # noqa: E731
    if kind == "idle":
        sz = 1 + 0.07 * math.sin(2 * math.pi * t)
    elif kind == "attack":  # encolhe, salta para a frente e volta
        if t < 0.35:
            sz = 1 - 0.4 * smooth(t / 0.35)
            y = -0.04 * (t / 0.35)
        elif t < 0.6:
            u = (t - 0.35) / 0.25
            sz = 0.6 + 0.8 * smooth(u)
            y = -0.04 - 0.42 * smooth(u)
            z = 0.12 * math.sin(math.pi * u)
        else:
            u = (t - 0.6) / 0.4
            sz = 1.4 - 0.4 * smooth(u)
            y = -0.46 * (1 - smooth(u))
    elif kind == "hit":  # amassa de repente e balança
        decay = math.exp(-3.5 * t)
        sz = 1 - 0.4 * decay * math.cos(2 * math.pi * 2.2 * t)
        y = 0.14 * decay
    elif kind == "flee":  # dois pulinhos
        u = (t * 2) % 1
        lift = math.sin(math.pi * u)
        sz = 0.75 + 0.5 * math.sqrt(lift)
        z = 0.32 * lift
    elif kind == "defeat":  # derrete
        sz = 1 - 0.88 * smooth(min(1.0, t * 1.15))
    else:
        raise SystemExit(f"erro: gesto de slime desconhecido: {kind}")
    flat = 1 / math.sqrt(sz)
    root.scale = (flat, flat, sz)
    root.location = (0, y, z)
    bpy.context.view_layer.update()


def show_layer(layer: str, body_name: str) -> None:
    """Liga só os objetos de uma camada (os do equipamento levam a propriedade `layer`); o corpo é a camada `base`.
    Na camada de uma arma, o corpo e o volume da cabeça ficam como recorte: tapam o que passa por trás deles, senão a
    lâmina aparece por cima do rosto ao ser empilhada no app."""
    weapon = layer.startswith("arma-")
    for obj in bpy.data.objects:
        if "occluder" in obj:
            obj.hide_render = not weapon
        elif "layer" in obj:
            body_part = obj["layer"] == "base"
            obj.is_holdout = weapon and body_part
            obj.hide_render = obj["layer"] != layer and not (weapon and body_part)
        elif obj.name == body_name:
            obj.is_holdout = weapon
            obj.hide_render = layer != "base" and not weapon


def add_head_occluder():
    """A cabeça desenhada entra depois do render; este elipsoide guarda o lugar dela na camada da arma."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=1)
    proxy = bpy.context.object
    proxy.name = "recorte-cabeca"
    proxy["occluder"] = True
    proxy.is_holdout = True
    proxy.hide_render = True
    return proxy


def place_head_occluder(proxy, armature, size: list) -> None:
    """`size`: [meia largura, meia altura, do pescoço ao meio], em frações do lado do quadro (assim valem para
    qualquer enquadramento); fica de frente para a câmera, como o desenho."""
    camera = bpy.context.scene.camera
    half_width, half_height, up = (value * camera.data.ortho_scale for value in size)
    turn = camera.matrix_world.to_3x3()
    neck = armature.matrix_world @ bone(armature, "Head").head
    center = neck + turn @ Vector((0, up, 0))
    proxy.matrix_world = Matrix.LocRotScale(center, turn.to_quaternion(), Vector((half_width, half_height, half_width)))
    bpy.context.view_layer.update()


def blob_points(root) -> list:
    points = []
    for child in root.children:
        points.extend(child.matrix_world @ Vector(corner) for corner in child.bound_box)
    return points


def scale_bones(armature, scales: dict[str, float]) -> list:
    """Proporção de jogo em pixel art (chibi): cabeça grande, tronco e membros curtos. `scales` usa o nome do osso
    sem o prefixo do Mixamo e sem `Left`/`Right` (`Head`, `Spine`, `UpLeg`, `Arm`…). Uma restrição de transformação
    multiplica a escala do osso em qualquer quadro, sem mexer nas animações; os filhos herdam a escala."""
    rules = []
    hips = bone(armature, "Hips").name
    for pb in armature.pose.bones:
        short = pb.name.split(":")[-1].removeprefix("Left").removeprefix("Right")
        factor = scales.get(short)
        if factor is None:
            continue
        rule = pb.constraints.new("TRANSFORM")
        rule.target = armature
        rule.subtarget = hips
        rule.map_from = "LOCATION"
        rule.map_to = "SCALE"
        rule.from_min_x, rule.from_max_x = -1000.0, 1000.0
        for axis in ("x", "y", "z"):
            setattr(rule, f"to_min_{axis}_scale", factor)
            setattr(rule, f"to_max_{axis}_scale", factor)
        rule.mix_mode_scale = "MULTIPLY"
        rule.owner_space = rule.target_space = "LOCAL"
        rules.append(rule)
    if not rules:
        raise SystemExit(f"erro: nenhum osso de boneScale encontrado ({', '.join(scales)})")
    return rules


def srgb_to_linear(hex_color: str) -> tuple:
    rgb = [int(hex_color[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb)


def recolor_outfit(material, outfit: dict) -> None:
    """Troca a cor do linho do desenho (pouca saturação, claro) por outra, mantendo a sombra do traço: a camisa
    acima de `split` (linha da folha, em px) e a calça abaixo. Pele, cabelo, cinto e botas ficam como estão."""
    nodes, links = material.node_tree.nodes, material.node_tree.links
    image = next(n for n in nodes if n.type == "TEX_IMAGE")
    mix = next(n for n in nodes if n.type == "MIX")
    hsv = nodes.new("ShaderNodeSeparateColor")
    hsv.mode = "HSV"
    links.new(image.outputs["Color"], hsv.inputs["Color"])

    def math(op, a, b):
        node = nodes.new("ShaderNodeMath")
        node.operation = op
        for socket, value in ((node.inputs[0], a), (node.inputs[1], b)):
            if isinstance(value, (int, float)):
                socket.default_value = value
            else:
                links.new(value, socket)
        return node.outputs[0]

    cloth = math("MULTIPLY", math("LESS_THAN", hsv.outputs[1], outfit.get("maxSaturation", 0.45)),
                 math("GREATER_THAN", hsv.outputs[2], outfit.get("minValue", 0.12)))
    coords = nodes.new("ShaderNodeTexCoord")
    split = nodes.new("ShaderNodeSeparateXYZ")
    links.new(coords.outputs["UV"], split.inputs["Vector"])
    upper = math("GREATER_THAN", split.outputs["Y"], 1 - outfit["split"] / outfit["sheetHeight"])
    ratio = math("DIVIDE", hsv.outputs[2], outfit.get("linenValue", 0.69))  # o linho claro da folha vale 1

    def tinted(hex_color):
        node = nodes.new("ShaderNodeVectorMath")
        node.operation = "SCALE"
        node.inputs[0].default_value = srgb_to_linear(hex_color)
        links.new(ratio, node.inputs["Scale"])
        return node.outputs[0]

    def blend(factor, a, b):
        node = nodes.new("ShaderNodeMix")
        node.data_type = "RGBA"
        links.new(factor, node.inputs[0])
        links.new(a, node.inputs[6])
        links.new(b, node.inputs[7])
        return node.outputs[2]

    garment = blend(upper, tinted(outfit["pants"]), tinted(outfit["shirt"]))
    links.new(blend(cloth, image.outputs["Color"], garment), mix.inputs[6])


def flatten_skin(material, flat: dict) -> None:
    """Na faixa da folha entre `from` e `to` (linhas, em px; o pescoço), a pele do desenho vira a mesma cor lisa do
    rosto (`skin`), para não haver emenda de tom entre a cabeça e o corpo. Só onde a cor é de pele (saturada)."""
    nodes, links = material.node_tree.nodes, material.node_tree.links
    image = next(n for n in nodes if n.type == "TEX_IMAGE")
    mix = next(n for n in nodes if n.type == "MIX")
    hsv = nodes.new("ShaderNodeSeparateColor")
    hsv.mode = "HSV"
    links.new(image.outputs["Color"], hsv.inputs["Color"])
    coords = nodes.new("ShaderNodeTexCoord")
    split = nodes.new("ShaderNodeSeparateXYZ")
    links.new(coords.outputs["UV"], split.inputs["Vector"])

    def math(op, a, b):
        node = nodes.new("ShaderNodeMath")
        node.operation = op
        for socket, value in ((node.inputs[0], a), (node.inputs[1], b)):
            if isinstance(value, (int, float)):
                socket.default_value = value
            else:
                links.new(value, socket)
        return node.outputs[0]

    height = flat.get("sheetHeight", 1696)
    band = math("MULTIPLY", math("LESS_THAN", split.outputs["Y"], 1 - flat["from"] / height),
                math("GREATER_THAN", split.outputs["Y"], 1 - flat["to"] / height))
    mask = math("MULTIPLY", band, math("GREATER_THAN", hsv.outputs[1], flat.get("minSaturation", 0.5)))
    blend = nodes.new("ShaderNodeMix")
    blend.data_type = "RGBA"
    links.new(mask, blend.inputs[0])
    links.new(image.outputs["Color"], blend.inputs[6])
    blend.inputs[7].default_value = (*srgb_to_linear(flat["skin"]), 1)
    links.new(blend.outputs[2], mix.inputs[6])


def eye_marks(armature, body_name: str, material_name: str) -> callable:
    """Onde ficam os olhos em cada quadro (u, v da câmera) e se estão virados para ela. Os olhos são o centro de cada
    lente dos óculos (`material_name`), lidos da malha já deformada pela pose, com a escala do chibi."""
    from bpy_extras.object_utils import world_to_camera_view  # type: ignore

    body = bpy.data.objects[body_name]
    slot = next(i for i, m in enumerate(body.data.materials) if m and m.name == material_name)
    rims = {v for poly in body.data.polygons if poly.material_index == slot for v in poly.vertices}
    # só o aro da frente: as hastes que vão até a orelha puxariam o centro da lente para fora
    front = min(body.data.vertices[v].co.y for v in rims)
    depth = max(body.data.vertices[v].co.y for v in rims) - front
    rims = {v for v in rims if body.data.vertices[v].co.y < front + depth * 0.25}
    sides = [sorted(v for v in rims if (body.data.vertices[v].co.x < 0) == left) for left in (True, False)]
    head = bone(armature, "Head")

    def mark() -> list:
        depsgraph = bpy.context.evaluated_depsgraph_get()
        evaluated = body.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        scene, camera = bpy.context.scene, bpy.context.scene.camera
        middle = armature.matrix_world @ ((head.head + head.tail) / 2)
        depth_center = world_to_camera_view(scene, camera, middle).z
        marks = []
        for side in sides:
            lens = sum((mesh.vertices[v].co for v in side), Vector()) / len(side)
            u, v, depth = world_to_camera_view(scene, camera, evaluated.matrix_world @ lens)
            marks.append([round(u, 4), round(v, 4), round(depth_center - depth, 4)])
        evaluated.to_mesh_clear()
        return marks

    return mark


def stylize_face(armature, body_name: str, face: dict) -> None:
    """Rosto de jogo em pixel art: a textura do rosto (que reduzida vira três tons de pele e manchas) dá lugar à pele
    lisa, e olhos grandes e aros grossos de óculos entram como peças presas ao osso da cabeça, para valer em qualquer
    ângulo e animação. `face`: `skin` (hex), `eyes` (x, z dos olhos em metros, na pose de descanso), `eyeSize`,
    `rim` (raio e espessura do aro) e `rimColor`."""
    body = bpy.data.objects[body_name]
    slots = {m.name: i for i, m in enumerate(body.data.materials) if m}
    skin = bpy.data.materials.new("pele-lisa")
    principled = next(n for n in skin.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    principled.inputs["Base Color"].default_value = (*srgb_to_linear(face["skin"]), 1)
    toon_material(skin, face.get("skinShadow", 0.5))
    body.data.materials[slots[face.get("material", "rosto")]] = skin
    if face.get("neck"):
        flatten_skin(bpy.data.materials[face["neck"].get("material", "desenho")], {"skin": face["skin"], **face["neck"]})

    head = bone(armature, "Head")
    bpy.context.view_layer.update()
    inverse = body.matrix_world.inverted()

    def surface(x: float, z: float) -> float:
        """y da pele de frente em (x, z): um raio vindo da frente do rosto."""
        origin = inverse @ Vector((x, -1.0, z))
        hit, location, *_ = body.ray_cast(origin, (inverse.to_3x3() @ Vector((0, 1, 0))).normalized())
        return (body.matrix_world @ location).y if hit else -0.1

    def attach(obj, world: Matrix) -> None:
        obj.parent = armature
        obj.parent_type = "BONE"
        obj.parent_bone = head.name
        bpy.context.view_layer.update()
        obj.matrix_world = world

    dark = flat_material("olho", srgb_to_linear(face.get("eyeColor", "181425")))
    shine = flat_material("brilho", (1, 1, 1))
    rim_mat = flat_material("aro", srgb_to_linear(face.get("rimColor", "3e2731")))
    ex, ez = face["eyes"]
    sx, sz = face.get("eyeSize", [0.011, 0.016])
    radius, thickness = face.get("rim", [0.03, 0.006])
    for side in (-1, 1):
        x = side * ex
        y = surface(x, ez)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=1)
        eye = bpy.context.object
        eye.name = f"olho{side}"
        eye.data.materials.append(dark)
        attach(eye, Matrix.Translation((x, y - 0.009, ez)) @ Matrix.Diagonal((sx, 0.003, sz, 1)))
        if face.get("lens"):  # lente clara atrás da pupila: dá contraste com a pele e o aro escuros
            bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=radius - thickness * 0.5, depth=0.002)
            lens = bpy.context.object
            lens.name = f"aro-lente{side}"
            lens.data.materials.append(flat_material("lente", srgb_to_linear(face["lens"])))
            attach(lens, Matrix.Translation((x, y - 0.005, ez)) @ Matrix.Rotation(math.radians(90), 4, "X"))
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=4, radius=1)
        dot = bpy.context.object
        dot.name = f"brilho{side}"
        dot.data.materials.append(shine)
        attach(dot, Matrix.Translation((x + side * sx * 0.35, y - 0.012, ez + sz * 0.4)) @ Matrix.Diagonal((sx * 0.4, 0.003, sx * 0.4, 1)))
        bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=thickness, major_segments=24, minor_segments=6)
        ring = bpy.context.object
        ring.name = f"aro{side}"
        ring.data.materials.append(rim_mat)
        attach(ring, Matrix.Translation((x, y - 0.012, ez)) @ Matrix.Rotation(math.radians(90), 4, "X"))
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=thickness * 0.8, depth=2 * (ex - radius) + 0.01)
    bridge = bpy.context.object
    bridge.name = "ponte"
    bridge.data.materials.append(rim_mat)
    attach(bridge, Matrix.Translation((0, surface(0, ez) - 0.006, ez + 0.004)) @ Matrix.Rotation(math.radians(90), 4, "Y"))
    # traços escuros (sobrancelha, bigode, cavanhaque): `features`, cada um com x, z do centro, meia-medida
    # (largura, profundidade, altura), cor e giro em graus de frente; `mirror` repete do outro lado
    for index, feature in enumerate(face.get("features", [])):
        fx, fz = feature["at"]
        hx, hy, hz = feature["size"]
        material = flat_material(f"traco{index}", srgb_to_linear(feature.get("color", "3e2731")))
        for side in ((-1, 1) if feature.get("mirror") else (1,)):
            x = side * fx
            bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=1)
            piece = bpy.context.object
            piece.name = f"traco-{feature.get('name', index)}{side}"
            piece.data.materials.append(material)
            tilt = Matrix.Rotation(math.radians(feature.get("tilt", 0)) * side, 4, "Y")
            attach(piece, Matrix.Translation((x, surface(x, fz) - feature.get("lift", 0.004), fz)) @ tilt
                   @ Matrix.Diagonal((hx, hy, hz, 1)))
    for obj in bpy.data.objects:  # as peças do rosto vão com o corpo (camada base)
        if obj.parent_bone == head.name and obj.name.startswith(("olho", "brilho", "aro", "ponte", "traco")):
            obj["layer"] = "base"


def head_marks(armature, center_offset: float, rest_world=None) -> callable:
    """Para a cabeça desenhada à mão: onde fica o meio da cabeça na câmera (u, v) e para onde ela olha, em graus
    (`yaw` 0 = de frente para a câmera, 90 = virada para a direita da tela; `pitch` positivo = olhando para cima;
    `roll` = inclinação para o lado). `center_offset`: do pescoço ao meio da cabeça, em metros, na pose de descanso."""
    from bpy_extras.object_utils import world_to_camera_view  # type: ignore

    head = bone(armature, "Head")
    # eixos do mundo na pose de descanso, levados para o espaço do osso (o FBX do Mixamo vem girado)
    # `rest_world`: a orientação do boneco antes de qualquer pose (girar e tombar entram na medida, não na referência)
    base = rest_world if rest_world is not None else armature.matrix_world.to_3x3()
    rest = (base @ head.bone.matrix_local.to_3x3()).normalized().inverted()
    forward_local = rest @ Vector((0, -1, 0))  # o personagem foi feito olhando para -Y
    up_local = rest @ Vector((0, 0, 1))

    def mark() -> list:
        bpy.context.view_layer.update()
        scene, camera = bpy.context.scene, bpy.context.scene.camera
        turn = (armature.matrix_world @ head.matrix).to_3x3().normalized()
        to_camera = camera.matrix_world.to_3x3().inverted()
        fwd = (to_camera @ (turn @ forward_local)).normalized()
        up = (to_camera @ (turn @ up_local)).normalized()
        neck = armature.matrix_world @ head.head
        center = neck + (armature.matrix_world.to_3x3() @ (turn @ up_local)).normalized() * center_offset
        u, v, _ = world_to_camera_view(scene, camera, center)
        yaw = math.degrees(math.atan2(fwd.x, fwd.z))
        pitch = math.degrees(math.asin(max(-1.0, min(1.0, fwd.y))))
        roll = math.degrees(math.atan2(-up.x, up.y))
        return [round(u, 4), round(v, 4), round(yaw, 1), round(pitch, 1), round(roll, 1)]

    return mark


def collapse_progress(spec: dict, frames: list, index: int) -> float:
    """Quanto do desmonte já aconteceu (0 a 1) no quadro `index` de uma ação com `collapse` (onde ele começa)."""
    start = spec.get("collapse")
    if start is None:
        return 0.0
    return max(0.0, (index / max(1, len(frames) - 1) - start) / (1 - start))


def collapse(pieces: list, progress: float) -> None:
    """Armadura vazia sem a alma: cada peça se solta, cai girando e fica no monte, cada uma no seu tempo."""
    bpy.context.view_layer.update()
    middle = sum((o.matrix_world.translation for o in pieces), Vector()) / len(pieces)
    top = max(o.matrix_world.translation.z for o in pieces)
    targets = plant_sword(pieces, progress)
    for index, piece in enumerate(pieces):
        if "sword" in piece:
            continue
        rng = random.Random(1000 + index)
        world = piece.matrix_world.copy()
        location, rotation, scale = world.decompose()
        # as de baixo cedem primeiro: as de cima caem sobre elas
        delay = 0.3 * min(1.0, max(0.0, location.z / top)) + rng.uniform(0.0, 0.08)
        u = min(1.0, max(0.0, (progress - delay) / (0.95 - delay)))
        if u <= 0:
            continue
        spread = Vector((location.x - middle.x, location.y - middle.y, 0))
        end = Vector((location.x, location.y, 0)) + spread * 0.45 + Vector((rng.uniform(-0.2, 0.2), rng.uniform(-0.25, 0.15), 0))
        axis = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.4, 0.4))).normalized()
        turned = Matrix.Rotation(rng.uniform(1.0, 2.2), 3, axis).to_quaternion() @ rotation
        size = [piece.dimensions[i] for i in range(3)]
        thin = size.index(min(size))
        if size[thin] < 0.45 * max(size):  # espada, capa, placas: deitam, com o lado fino para cima
            normal = rotation @ Vector([1.0 if i == thin else 0.0 for i in range(3)])
            turned = normal.rotation_difference(UP if normal.z >= 0 else -UP) @ rotation
        rot = rotation.slerp(turned, u)
        flat = Matrix.LocRotScale(Vector(), rot, scale)
        lowest = min((flat @ v.co).z for v in piece.data.vertices)
        rest_z = -lowest + rng.uniform(0.0, 0.14 if size[thin] >= 0.45 * max(size) else 0.03)  # umas por cima das outras
        where = location.lerp(end, u)
        where.z = location.z + (rest_z - location.z) * u * u  # cai acelerando
        targets.append((piece, Matrix.LocRotScale(where, rot, scale)))
    for piece, matrix in targets:
        piece.matrix_world = matrix
    bpy.context.view_layer.update()


def plant_sword(pieces: list, progress: float) -> list:
    """O espadão não se despedaça: vira de ponta para baixo e finca no chão, na frente do monte."""
    sword = [o for o in pieces if "sword" in o]
    if not sword:
        return []
    tip = next(o for o in sword if "sword_tip" in o)
    grip = sword[0].matrix_world.translation.copy()
    along = tip.matrix_world.translation - grip
    u = min(1.0, max(0.0, (progress - 0.1) / 0.6))
    down = Vector((0.1, 0.05, -1.0)).normalized()
    turn = Matrix.Identity(3).to_quaternion().slerp(along.normalized().rotation_difference(down), u)
    end = Vector((0.35, -0.55, along.length * 0.96))  # a ponta fica enterrada
    where = grip.lerp(end, u * u)
    move = Matrix.Translation(where) @ turn.to_matrix().to_4x4() @ Matrix.Translation(-grip)
    return [(o, move @ o.matrix_world) for o in sword]


def dropped_head(mark: list, progress: float, config: dict) -> list:
    """A cabeça desenhada também cai: desce do pescoço até o chão, fica de pé na frente do monte e a
    chama apaga."""
    from bpy_extras.object_utils import world_to_camera_view  # type: ignore

    scene, camera = bpy.context.scene, bpy.context.scene.camera
    u = min(1.0, max(0.0, (progress - 0.3) / 0.6))
    ground = config["headSprite"].get("ground", [0.0, -0.55, 0.18])
    gu, gv, _ = world_to_camera_view(scene, camera, Vector(ground))
    fall = u * u
    return [
        round(mark[0] + (gu - mark[0]) * u, 4), round(mark[1] + (gv - mark[1]) * fall, 4),
        mark[2], mark[3], 0 if u > 0 else mark[4], 1 if u > 0.5 else 0,
    ]


def lowest_point(armature) -> float:
    bpy.context.view_layer.update()
    return min(min((armature.matrix_world @ b.head).z, (armature.matrix_world @ b.tail).z) for b in armature.pose.bones)


def toon_material(material, shadow: float = 0.5) -> None:
    """Sombra em dois degraus, a partir da cor original (`shadow`: quanto da cor fica no lado escuro)."""
    base = tuple(material.diffuse_color[:3])
    if material.use_nodes:
        shader = next((n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if shader:
            base = tuple(shader.inputs["Base Color"].default_value[:3])
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    diffuse = nodes.new("ShaderNodeBsdfDiffuse")
    to_rgb = nodes.new("ShaderNodeShaderToRGB")
    ramp = nodes.new("ShaderNodeValToRGB")
    emission = nodes.new("ShaderNodeEmission")
    output = nodes.new("ShaderNodeOutputMaterial")
    diffuse.inputs["Color"].default_value = (1, 1, 1, 1)
    ramp.color_ramp.interpolation = "CONSTANT"
    steps = ramp.color_ramp.elements
    steps[0].position, steps[0].color = 0.0, (*[c * shadow for c in base], 1)
    steps[1].position, steps[1].color = 0.45, (*base, 1)
    links.new(diffuse.outputs["BSDF"], to_rgb.inputs["Shader"])
    links.new(to_rgb.outputs["Color"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], emission.inputs["Color"])
    links.new(emission.outputs["Emission"], output.inputs["Surface"])


def flat_material(name: str, color: tuple, cull: bool = False):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    emission = nodes.new("ShaderNodeEmission")
    output = nodes.new("ShaderNodeOutputMaterial")
    emission.inputs["Color"].default_value = (*color, 1)
    links.new(emission.outputs["Emission"], output.inputs["Surface"])
    material.use_backface_culling = cull
    return material


def add_outline(mesh, thickness_m: float) -> None:
    """Contorno por casca invertida: barato e estável de um quadro para o outro."""
    ink = flat_material("contorno", (0.012, 0.008, 0.006), cull=True)
    offset = len(mesh.data.materials)
    mesh.data.materials.append(ink)
    shell = mesh.modifiers.new("contorno", "SOLIDIFY")
    shell.thickness = thickness_m / mesh.matrix_world.to_scale().x
    shell.offset = 1
    shell.use_flip_normals = True
    shell.use_rim = False
    shell.material_offset = offset


def add_placeholder_sword(armature):
    """Lâmina simples na mão direita, para o golpe ler como golpe durante a prova."""
    armature.data.pose_position = "REST"
    bpy.context.view_layer.update()
    hand = bone(armature, "RightHand")
    grip = armature.matrix_world @ ((hand.head + hand.tail) / 2)

    # em pose T o personagem olha para -Y: a lâmina aponta para a frente
    length, half_w, half_t = 0.8, 0.035, 0.012
    corners = [(x, y, z) for x in (-half_t, half_t) for y in (0.05, -length) for z in (-half_w, half_w)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    mesh = bpy.data.meshes.new("espada")
    mesh.from_pydata(corners, [], faces)
    mesh.materials.append(flat_material("lamina", (0.55, 0.6, 0.68)))
    sword = bpy.data.objects.new("espada", mesh)
    bpy.context.scene.collection.objects.link(sword)
    sword.parent = armature
    sword.parent_type = "BONE"
    sword.parent_bone = hand.name
    bpy.context.view_layer.update()
    sword.matrix_world = Matrix.Translation(grip)
    bpy.context.view_layer.update()

    armature.data.pose_position = "POSE"
    return sword, [Vector((0, -length, 0))]


def depth_material():
    """A distância até a câmera em cinza (perto = escuro), para `pixelate.py` achar o que passa na frente do quê."""
    material = bpy.data.materials.new("profundidade")
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    data = nodes.new("ShaderNodeCameraData")
    remap = nodes.new("ShaderNodeMapRange")
    emission = nodes.new("ShaderNodeEmission")
    output = nodes.new("ShaderNodeOutputMaterial")
    remap.inputs["From Min"].default_value = DEPTH_NEAR
    remap.inputs["From Max"].default_value = DEPTH_NEAR + DEPTH_SPAN
    links.new(data.outputs["View Z Depth"], remap.inputs["Value"])
    links.new(remap.outputs["Result"], emission.inputs["Color"])
    links.new(emission.outputs["Emission"], output.inputs["Surface"])
    return material


def render_depth(path: Path, material) -> None:
    """Renderiza o quadro atual só com a profundidade (sem o contorno de casca, que fecharia o modelo)."""
    scene, layer = bpy.context.scene, bpy.context.view_layer
    shells = [m for o in scene.objects for m in o.modifiers if m.name == "contorno" and m.show_render]
    for shell in shells:
        shell.show_render = False
    layer.material_override = material
    scene.view_settings.view_transform = "Raw"
    scene.render.filepath = str(path)
    image = scene.render.image_settings
    image.color_mode, image.color_depth = "BW", "16"  # 8 bits dariam degraus de 1,6 cm: a sombra sairia granulada
    # uma amostra só, sem suavização: na beirada, a média com o fundo inventaria uma distância que não existe
    smooth = scene.render.filter_size, scene.eevee.taa_render_samples
    scene.render.filter_size, scene.eevee.taa_render_samples = 0.01, 1
    bpy.ops.render.render(write_still=True)
    scene.render.filter_size, scene.eevee.taa_render_samples = smooth
    image.color_mode, image.color_depth = "RGBA", "8"
    scene.view_settings.view_transform = "Standard"
    layer.material_override = None
    for shell in shells:
        shell.show_render = True


def setup_scene(size: int) -> None:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("ceu")
    world.color = (0.05, 0.05, 0.05)
    scene.world = world


def add_camera(yaw_deg: float, elevation_deg: float, points: list[Vector], margin: float):
    yaw, elevation = math.radians(yaw_deg), math.radians(elevation_deg)
    # direção do personagem até a câmera: de lado (-X), virada para a frente (-Y)
    toward = Vector(
        (-math.cos(yaw) * math.cos(elevation), -math.sin(yaw) * math.cos(elevation), math.sin(elevation))
    )
    right = (-toward).cross(UP).normalized()
    up = right.cross(-toward).normalized()
    across = [p.dot(right) for p in points]
    along = [p.dot(up) for p in points]
    side = max(max(across) - min(across), max(along) - min(along)) * (1 + margin)
    center = right * (max(across) + min(across)) / 2 + up * (max(along) + min(along)) / 2

    camera = bpy.data.cameras.new("camera")
    camera.type = "ORTHO"
    camera.ortho_scale = side
    holder = bpy.data.objects.new("camera", camera)
    holder.location = center + toward * 10
    holder.rotation_euler = (-toward).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(holder)
    bpy.context.scene.camera = holder

    # luz presa à câmera, vinda de cima e da frente
    for name, energy, direction in (("sol", 3.0, toward + up * 0.9 + right * 0.5), ("preencher", 0.8, toward - right)):
        light = bpy.data.lights.new(name, "SUN")
        light.energy = energy
        lamp = bpy.data.objects.new(name, light)
        lamp.rotation_euler = (-direction.normalized()).to_track_quat("-Z", "Y").to_euler()
        bpy.context.scene.collection.objects.link(lamp)


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--only", default="", help="renderiza só estas camadas (separadas por vírgula)")
    args = parser.parse_args(argv)

    config = json.loads(Path(args.config).read_text(encoding="utf-8"))
    source = REPO / config["source"]
    out = Path(args.out)

    if config.get("characterBlend"):
        # personagem já pronto (material, contorno e esqueleto vêm no .blend; ver hero_rig.py)
        character_path = REPO / config["characterBlend"]
        if not character_path.is_file():
            raise SystemExit(f"erro: arquivo não encontrado: {character_path}")
        bpy.ops.wm.open_mainfile(filepath=str(character_path))
        setup_scene(config.get("renderSize", config["size"]))
        objects = list(bpy.data.objects)
        armature = next((o for o in objects if o.type == "ARMATURE"), None)
        blob = next((o for o in objects if o.type == "EMPTY" and o.name == "slime"), None)
        if armature is None and blob is None:
            raise SystemExit(f"erro: {character_path.name} não tem esqueleto nem gota")
        for pb in armature.pose.bones if armature else []:
            pb.matrix_basis = Matrix.Identity(4)
    else:
        blob = None
        bpy.ops.wm.read_factory_settings(use_empty=True)
        setup_scene(config.get("renderSize", config["size"]))

        character_path = source / config["character"]
        objects = import_fbx(character_path)
        armature = armature_of(objects, character_path)
        meshes = [obj for obj in objects if obj.type == "MESH"]
        if not meshes:
            raise SystemExit(f"erro: {character_path.name} não tem malha")
        for material in {m for mesh in meshes for m in mesh.data.materials if m}:
            toon_material(material)
        for mesh in meshes:
            add_outline(mesh, config.get("outline", 0.008))
    home = armature.location.copy() if armature else Vector()
    if armature:
        armature["base_rot"] = list(armature.rotation_euler)
        bpy.context.view_layer.update()
        rest_world = armature.matrix_world.to_3x3().copy()
        armature.animation_data_clear()
    sword, sword_points = add_placeholder_sword(armature) if config.get("placeholderSword") else (None, [])
    if armature and config.get("face"):
        stylize_face(armature, config.get("bodyObject", "aprendiz"), config["face"])
    scales = dict(config.get("boneScale", {}))
    if config.get("headScale"):
        scales.setdefault("Head", config["headScale"])
    rules = scale_bones(armature, scales) if armature and scales else []

    plan = []
    for name, spec in config["actions"].items():
        if spec.get("blob"):  # gota: sem animação importada, só `frames` quadros da fórmula
            plan.append((name, spec, None, [float(i) for i in range(spec["frames"])]))
            continue
        action = action_from(source / spec["file"])
        frames = sample_frames(
            action, spec.get("fps", 12), spec.get("loop", True), spec.get("pingpong", False), spec.get("span")
        )
        plan.append((name, spec, action, frames))

    # peças rígidas presas aos ossos: as que a derrota pode desmontar (`collapse`)
    pieces = [
        o for o in bpy.data.objects
        if o.type == "MESH" and o.parent is not None and o.parent == armature and o.parent_type == "BONE"
    ]
    rest_basis = {o.name: o.matrix_basis.copy() for o in pieces}

    def place(spec, action, frames, index):
        """Põe o personagem no quadro `index` da ação (animação importada, derrota ou gota)."""
        for piece in pieces:
            piece.matrix_basis = rest_basis[piece.name]
        if spec.get("blob"):
            blob_pose(blob, spec["blob"], index / len(frames))
            return
        progress = index / max(1, len(frames) - 1)
        start = spec.get("topple")
        fall = 0.0 if start is None else max(0.0, (progress - start) / (1 - start))
        pose_at(armature, frames[index], home, spec.get("inPlace", False), fall, spec.get("turn", 0.0))
        falling = collapse_progress(spec, frames, index)
        if falling > 0:
            collapse(pieces, falling)

    if rules:
        # pernas mais curtas: o corpo desce o mesmo tanto, para os pés não flutuarem (medido no primeiro gesto)
        name, spec, action, frames = plan[0]
        apply_action(armature, action)
        drops = []
        for index in range(0, len(frames), max(1, len(frames) // 6)):
            place(spec, action, frames, index)
            for rule in rules:
                rule.mute = True
            before = lowest_point(armature)
            for rule in rules:
                rule.mute = False
            drops.append(lowest_point(armature) - before)
        home.z -= sorted(drops)[len(drops) // 2]

    # uma passada só para medir: a mesma câmera vale para todas as ações
    points: list[Vector] = []
    for name, spec, action, frames in plan:
        if action:
            apply_action(armature, action)
        for index in range(len(frames)):
            place(spec, action, frames, index)
            if blob:
                points.extend(blob_points(blob))
                continue
            for b in armature.pose.bones:
                points.append(armature.matrix_world @ b.head)
                points.append(armature.matrix_world @ b.tail)
            if sword:
                points.extend(sword.matrix_world @ p for p in sword_points)
            if config.get("framePieces"):  # o enquadramento conta as peças (um espadão passa longe dos ossos)
                points.extend(p.matrix_world @ Vector(corner) for p in pieces for corner in p.bound_box)
    add_camera(config.get("yaw", 40), config.get("elevation", 0), points, config.get("margin", 0.1))

    if config.get("outfit"):
        recolor_outfit(bpy.data.materials[config["outfit"].get("material", "desenho")], config["outfit"])
    mark_head = (
        head_marks(armature, config["headSprite"].get("center", 0.12), rest_world) if armature and config.get("headSprite") else None
    )
    mark_eyes = (
        eye_marks(armature, config.get("bodyObject", "aprendiz"), config["eyes"]) if armature and config.get("eyes") else None
    )

    occluder_size = config.get("headSprite", {}).get("occluder")
    occluder = add_head_occluder() if armature and occluder_size else None
    # com `layers`, cada camada vai para a sua pasta e todas usam a mesma pose e a mesma câmera
    layers = [name for name in args.only.split(",") if name] or config.get("layers") or [None]
    depth = depth_material() if config.get("pixel", {}).get("depth") else None
    for name, spec, action, frames in plan:
        if action:
            apply_action(armature, action)
        folders = {}
        for layer in layers:
            folders[layer] = (out / layer / name) if layer else (out / name)
            folders[layer].mkdir(parents=True, exist_ok=True)
            for old in folders[layer].glob("*.png"):
                old.unlink()
        eyes, heads = [], []
        for index in range(len(frames)):
            place(spec, action, frames, index)
            if mark_eyes:
                eyes.append(mark_eyes())
            if mark_head:
                falling = collapse_progress(spec, frames, index)
                heads.append(dropped_head(mark_head(), falling, config) if falling > 0 else mark_head())
            if occluder:
                place_head_occluder(occluder, armature, occluder_size)
            for layer in layers:
                if layer:
                    show_layer(layer, config.get("bodyObject", "aprendiz"))
                bpy.context.scene.render.filepath = str(folders[layer] / f"frame_{index + 1:04d}.png")
                bpy.ops.render.render(write_still=True)
                if depth and layer in (None, "base"):
                    render_depth(out.with_name(out.name + "-depth") / name / f"frame_{index + 1:04d}.png", depth)
        for folder in folders.values():
            meta = {"fps": spec.get("fps", 12), "mirror": spec.get("mirror", False)}
            if eyes:
                meta["eyes"] = eyes  # por quadro: [u, v, quanto o olho está à frente do meio da cabeça]
            if heads:
                meta["head"] = heads  # por quadro: [u, v, yaw, pitch, roll] da cabeça desenhada
            (folder / "meta.json").write_text(json.dumps(meta), encoding="utf-8")
        print(f"QUADROS {name}: {len(frames)}")


if __name__ == "__main__":
    main()
