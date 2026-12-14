"""
Gera o arquivo que vai para o esqueleto automático do Mixamo (Fase 10, item 49).

    blender -b --factory-startup -P scripts/action-sprites/hero_mixamo.py

O boneco pintado é feito de muitas peças sobrepostas, o que o Mixamo não aceita bem. Aqui sai uma casca única,
cinza e sem textura, com o mesmo formato. Os pesos dela são depois transferidos para o boneco pintado.
Entrada: `assets-raw/models/aprendiz.blend` (de `hero_model.py`). Saída: `assets-raw/models/aprendiz-mixamo.fbx`.
"""
from __future__ import annotations

import sys
from pathlib import Path

import bmesh  # type: ignore
import bpy  # type: ignore

MODELS = Path(__file__).resolve().parents[2] / "assets-raw" / "models"
VOXEL = 0.006  # m: fino o bastante para os dedos não grudarem uns nos outros
TARGET_FACES = 24000


def islands(bm) -> list[list]:
    seen: set = set()
    groups = []
    for start in bm.verts:
        if start in seen:
            continue
        seen.add(start)
        group, stack = [], [start]
        while stack:
            vert = stack.pop()
            group.append(vert)
            for edge in vert.link_edges:
                other = edge.other_vert(vert)
                if other not in seen:
                    seen.add(other)
                    stack.append(other)
        groups.append(group)
    return sorted(groups, key=len, reverse=True)


def apply(obj, kind: str, **settings) -> None:
    modifier = obj.modifiers.new(kind.lower(), kind)
    for name, value in settings.items():
        setattr(modifier, name, value)
    bpy.ops.object.modifier_apply(modifier=modifier.name)


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    source = MODELS / "aprendiz.blend"
    if not source.is_file():
        raise SystemExit(f"erro: rode antes o hero_model.py (falta {source})")
    bpy.ops.wm.open_mainfile(filepath=str(source))

    hero = bpy.data.objects["aprendiz"]
    hero.modifiers.clear()  # sem o contorno
    for obj in bpy.context.scene.objects:
        obj.select_set(obj is hero)
    bpy.context.view_layer.objects.active = hero
    hero.name = "aprendiz_casca"
    hero.data.materials.clear()
    while hero.data.uv_layers:
        hero.data.uv_layers.remove(hero.data.uv_layers[0])

    apply(hero, "REMESH", mode="VOXEL", voxel_size=VOXEL, use_smooth_shade=True)

    # sobras soltas (miolo oco, lascas) confundem o esqueleto automático
    bm = bmesh.new()
    bm.from_mesh(hero.data)
    extra = [vert for group in islands(bm)[1:] for vert in group]
    bmesh.ops.delete(bm, geom=extra, context="VERTS")
    bm.to_mesh(hero.data)
    bm.free()

    apply(hero, "DECIMATE", ratio=min(1.0, TARGET_FACES / len(hero.data.polygons)))

    bm = bmesh.new()
    bm.from_mesh(hero.data)
    open_edges = sum(1 for edge in bm.edges if len(edge.link_faces) != 2)
    parts = len(islands(bm))
    bm.free()
    height = hero.dimensions.z
    print(f"CASCA faces={len(hero.data.polygons)} pecas={parts} arestas_abertas={open_edges} altura={height:.2f}m")

    out = MODELS / "aprendiz-mixamo.fbx"
    bpy.ops.export_scene.fbx(filepath=str(out), use_selection=True, object_types={"MESH"}, add_leaf_bones=False)
    bpy.ops.wm.save_as_mainfile(filepath=str(MODELS / "previa" / "casca.blend"))
    print(f"CASCA arquivo={out.name} {out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
