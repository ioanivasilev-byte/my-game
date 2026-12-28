#!/usr/bin/env python3
"""Re-imports every exported FBX into a clean scene and checks it. Exit code 1 on any failure."""
import json, sys
from collections import Counter
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_kit import KIT, MATERIALS, OUT


def check(name, want):
    err = []
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="io_scene_fbx")
    bpy.ops.import_scene.fbx(filepath=str(OUT / f"{name}.fbx"))
    bpy.context.view_layer.update()
    ob = bpy.data.objects.get(name)
    if not ob:
        return [f"mesh node '{name}' is missing"]
    pts = [ob.matrix_world @ v.co for v in ob.data.vertices]
    for i in range(3):
        for got, exp in ((min(p[i] for p in pts), want["min"][i]), (max(p[i] for p in pts), want["max"][i])):
            if abs(got - exp) > 0.002:
                err.append(f"size on axis {'XYZ'[i]}: {got:.3f}, expected {exp:.3f}")
    if ob.matrix_world.translation.length > 1e-4 or ob.parent:
        err.append("pivot moved or node is nested")
    if not ob.data.uv_layers:
        err.append("no UVs")
    if any(p.area < 1e-10 for p in ob.data.polygons):
        err.append(f"{sum(p.area < 1e-10 for p in ob.data.polygons)} zero-area triangles")
    slots = [s.material.name if s.material else None for s in ob.material_slots]
    if slots != want["materials"] or set(slots) - set(MATERIALS):
        err.append(f"material slots {slots}")
    uses = Counter(e for p in ob.data.polygons for e in p.edge_keys)
    if bad := sum(n != 2 for n in uses.values()):
        err.append(f"{bad} open or non-manifold edges")
    hulls = [o for o in bpy.data.objects if o.name.startswith("UCX_")]
    if len(hulls) != want["collision_hulls"] or not hulls:
        err.append(f"{len(hulls)} collision hulls, expected {want['collision_hulls']}")
    for h in hulls:
        if not h.name.startswith(f"UCX_{name}_"):
            err.append(f"{h.name} does not match the mesh name")
        me = h.data
        if any((v.co - p.center).dot(p.normal) * h.matrix_world.to_scale().x > 1e-3 for p in me.polygons for v in me.vertices):
            err.append(f"{h.name} is not convex")
    return err


def main():
    manifest = json.loads((OUT / "manifest.json").read_text())
    failed = 0
    if set(manifest) != set(KIT):
        print("manifest does not match the kit; run build_kit.py")
        return 1
    rows = []
    for name, want in manifest.items():
        err = check(name, want)
        failed += bool(err)
        rows.append(f"{'FAIL' if err else 'ok  '} {name:24} {want['triangles']:6} tris {want['collision_hulls']:3} hulls  {'; '.join(err)}")
    print("\n".join(rows))
    print(f"{len(manifest) - failed} of {len(manifest)} modules passed")
    return int(failed > 0)


if __name__ == "__main__":
    sys.exit(main())
