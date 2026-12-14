"""
Passa o esqueleto do Mixamo para o boneco pintado (Fase 10, item 49).

    blender -b --factory-startup -P scripts/action-sprites/hero_rig.py

O Mixamo devolve a casca (de `hero_mixamo.py`) com esqueleto em repouso na pose A em que ela foi enviada, mais um
quadro de animação que a põe em T. As animações do Mixamo esperam o repouso em T. Passos:
1. copia os pesos da casca (pose A) para o boneco pintado, ponto a ponto;
2. leva esqueleto e boneco para a pose T e a grava como o novo repouso.
Entrada: `assets-raw/models/aprendiz.blend` e `assets-raw/mixamo/aprendiz-rig.fbx`.
Saída: `assets-raw/models/aprendiz-rig.blend`.
"""
from __future__ import annotations

import sys
import time
from pathlib import Path

import bpy  # type: ignore
import numpy as np  # type: ignore
from mathutils import Matrix, Vector  # type: ignore
from mathutils.bvhtree import BVHTree  # type: ignore
from mathutils.interpolate import poly_3d_calc  # type: ignore

sys.path.insert(0, str(Path(__file__).resolve().parent))
import blender_render as R  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
MODELS = REPO / "assets-raw" / "models"
RIG_FBX = REPO / "assets-raw" / "mixamo" / "aprendiz-rig.fbx"
MAX_INFLUENCES = 4
STARTED = time.time()


def log(text: str) -> None:
    print(f"[{time.time() - STARTED:6.1f}s] {text}", flush=True)


def coordinates(obj, evaluated: bool = False) -> np.ndarray:
    """Vértices em coordenadas do mundo, (N, 3)."""
    holder = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()) if evaluated else obj
    mesh = holder.to_mesh() if evaluated else obj.data
    flat = np.empty(len(mesh.vertices) * 3, dtype=np.float64)
    mesh.vertices.foreach_get("co", flat)
    if evaluated:
        holder.to_mesh_clear()
    matrix = np.array(obj.matrix_world)
    return flat.reshape(-1, 3) @ matrix[:3, :3].T + matrix[:3, 3]


def transfer_weights(detailed, shell) -> list[dict]:
    """Para cada vértice do boneco pintado, os pesos interpolados da face mais próxima da casca."""
    mesh = shell.data
    mesh.calc_loop_triangles()
    triangles = [tuple(t.vertices) for t in mesh.loop_triangles]
    posed = [Vector(p) for p in coordinates(shell, evaluated=True)]
    tree = BVHTree.FromPolygons(posed, triangles, epsilon=0.0)
    groups = {g.index: g.name for g in shell.vertex_groups}
    shell_weights = [
        {groups[g.group]: g.weight for g in vertex.groups if g.group in groups} for vertex in mesh.vertices
    ]
    result = []
    for point in coordinates(detailed):
        found = tree.find_nearest(Vector(point))
        corners = triangles[found[2]]
        blend = poly_3d_calc([posed[i] for i in corners], found[0])
        mixed: dict[str, float] = {}
        for corner, factor in zip(corners, blend):
            for name, weight in shell_weights[corner].items():
                mixed[name] = mixed.get(name, 0.0) + weight * factor
        top = sorted(mixed.items(), key=lambda item: -item[1])[:MAX_INFLUENCES]
        total = sum(weight for _, weight in top) or 1.0
        result.append({name: weight / total for name, weight in top})
    return result


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    for needed in (MODELS / "aprendiz.blend", RIG_FBX):
        if not needed.is_file():
            raise SystemExit(f"erro: falta {needed}")
    bpy.ops.wm.open_mainfile(filepath=str(MODELS / "aprendiz.blend"))
    detailed = bpy.data.objects["aprendiz"]
    log(f"boneco pintado: {len(detailed.data.vertices)} vértices")

    rig_objects = R.import_fbx(RIG_FBX)
    armature = R.armature_of(rig_objects, RIG_FBX)
    shell = next(obj for obj in rig_objects if obj.type == "MESH")
    # o arquivo chega com o esqueleto já posto em T (pose guardada); o repouso, de fato, é a pose A do boneco
    bpy.context.view_layer.update()  # é a animação que põe o esqueleto em T: só vale depois da atualização
    t_pose = {pb.name: pb.matrix_basis.copy() for pb in armature.pose.bones}
    armature.animation_data_clear()
    for pb in armature.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    log(f"casca em repouso: largura={shell.dimensions.x:.2f} m (boneco: {detailed.dimensions.x:.2f} m)")

    weights = transfer_weights(detailed, shell)
    log("pesos copiados")
    bpy.data.objects.remove(shell, do_unlink=True)

    detailed.vertex_groups.clear()
    for name in sorted({name for mix in weights for name in mix}):
        detailed.vertex_groups.new(name=name)
    for vertex, mix in zip(detailed.data.vertices, weights):
        for name, weight in mix.items():
            detailed.vertex_groups[name].add([vertex.index], weight, "REPLACE")
    skin = detailed.modifiers.new("esqueleto", "ARMATURE")
    skin.object = armature
    outline = [m for m in detailed.modifiers if m.name != skin.name]
    for modifier in outline:  # o contorno só entra depois da deformação
        modifier.show_viewport = modifier.show_render = False
    detailed.parent = armature
    detailed.matrix_parent_inverse = armature.matrix_world.inverted()

    # pose T: deforma o boneco com a animação, grava o resultado nos vértices e firma a pose como repouso
    for pb in armature.pose.bones:
        pb.matrix_basis = t_pose[pb.name]
    bpy.context.view_layer.update()
    in_t = coordinates(detailed, evaluated=True)
    log(f"pose T: largura={np.ptp(in_t[:, 0]):.2f} m")
    inverse = np.array(detailed.matrix_world.inverted())
    local = in_t @ inverse[:3, :3].T + inverse[:3, 3]
    detailed.data.vertices.foreach_set("co", local.ravel())
    detailed.data.update()

    bpy.context.view_layer.objects.active = armature
    for obj in bpy.context.scene.objects:
        obj.select_set(obj is armature)
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.select_all(action="SELECT")
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    armature.animation_data_clear()
    bpy.context.view_layer.update()
    for modifier in outline:
        modifier.show_viewport = modifier.show_render = True
    bpy.context.view_layer.objects.active = detailed
    bpy.ops.object.modifier_move_to_index(modifier=skin.name, index=0)  # a deformação vem antes do contorno

    check = coordinates(detailed, evaluated=True)
    log(f"repouso em T: largura={np.ptp(check[:, 0]):.2f} m")

    for image in bpy.data.images:
        if image.source == "FILE" and not image.packed_file:
            image.pack()
    bpy.ops.wm.save_as_mainfile(filepath=str(MODELS / "aprendiz-rig.blend"))
    log("RIG arquivo=aprendiz-rig.blend")


if __name__ == "__main__":
    main()
