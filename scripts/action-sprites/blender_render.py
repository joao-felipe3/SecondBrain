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
import sys
from pathlib import Path

import bpy  # type: ignore
from mathutils import Matrix, Vector  # type: ignore

REPO = Path(__file__).resolve().parents[2]
SOURCE_FPS = 30
UP = Vector((0, 0, 1))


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
        pivot = armature.location.copy()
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
    """Liga só os objetos de uma camada (os do equipamento levam a propriedade `layer`); o corpo é a camada `base`."""
    for obj in bpy.data.objects:
        if "layer" in obj:
            obj.hide_render = obj["layer"] != layer
        elif obj.name == body_name:
            obj.hide_render = layer != "base"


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


def lowest_point(armature) -> float:
    bpy.context.view_layer.update()
    return min(min((armature.matrix_world @ b.head).z, (armature.matrix_world @ b.tail).z) for b in armature.pose.bones)


def toon_material(material) -> None:
    """Sombra em dois degraus, a partir da cor original."""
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
    steps[0].position, steps[0].color = 0.0, (*[c * 0.5 for c in base], 1)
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
        armature.animation_data_clear()
    sword, sword_points = add_placeholder_sword(armature) if config.get("placeholderSword") else (None, [])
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

    def place(spec, action, frames, index):
        """Põe o personagem no quadro `index` da ação (animação importada, derrota ou gota)."""
        if spec.get("blob"):
            blob_pose(blob, spec["blob"], index / len(frames))
            return
        progress = index / max(1, len(frames) - 1)
        start = spec.get("topple")
        fall = 0.0 if start is None else max(0.0, (progress - start) / (1 - start))
        pose_at(armature, frames[index], home, spec.get("inPlace", False), fall, spec.get("turn", 0.0))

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
    add_camera(config.get("yaw", 40), config.get("elevation", 0), points, config.get("margin", 0.1))

    if config.get("outfit"):
        recolor_outfit(bpy.data.materials[config["outfit"].get("material", "desenho")], config["outfit"])
    mark_eyes = (
        eye_marks(armature, config.get("bodyObject", "aprendiz"), config["eyes"]) if armature and config.get("eyes") else None
    )

    # com `layers`, cada camada vai para a sua pasta e todas usam a mesma pose e a mesma câmera
    layers = [name for name in args.only.split(",") if name] or config.get("layers") or [None]
    for name, spec, action, frames in plan:
        if action:
            apply_action(armature, action)
        folders = {}
        for layer in layers:
            folders[layer] = (out / layer / name) if layer else (out / name)
            folders[layer].mkdir(parents=True, exist_ok=True)
            for old in folders[layer].glob("*.png"):
                old.unlink()
        eyes = []
        for index in range(len(frames)):
            place(spec, action, frames, index)
            if mark_eyes:
                eyes.append(mark_eyes())
            for layer in layers:
                if layer:
                    show_layer(layer, config.get("bodyObject", "aprendiz"))
                bpy.context.scene.render.filepath = str(folders[layer] / f"frame_{index + 1:04d}.png")
                bpy.ops.render.render(write_still=True)
        for folder in folders.values():
            meta = {"fps": spec.get("fps", 12), "mirror": spec.get("mirror", False)}
            if eyes:
                meta["eyes"] = eyes  # por quadro: [u, v, quanto o olho está à frente do meio da cabeça]
            (folder / "meta.json").write_text(json.dumps(meta), encoding="utf-8")
        print(f"QUADROS {name}: {len(frames)}")


if __name__ == "__main__":
    main()
