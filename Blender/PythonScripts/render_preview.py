#!/usr/bin/env python3
"""Renders previews from the exported FBX files (never from the source meshes), using Cycles on the CPU.

    python render_preview.py kit|entrance|cutaway OUT.png [samples] [--textures DIR]

Preview materials are only for checking the models. The game's materials are made in Unreal.
"""
import argparse, json, math, sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
EXPORT = ROOT / "Blender" / "Mansion" / "Export"
# material: (Poly Haven texture, metres per tile, saturation, value, plain colour, roughness, metallic)
LOOK = {
    "M_Stone_Wall": ("large_sandstone_blocks", 5.0, .55, .8, (.17, .17, .165), .9, 0),
    "M_Stone_Trim": ("grey_plaster_03", 2.0, .45, .62, (.30, .29, .26), .85, 0),
    "M_Stone_Floor": ("monastery_stone_floor", 3.0, .6, .8, (.10, .09, .085), .7, 0),
    "M_Wood_Dark": ("dark_wood", 1.2, .6, .28, (.05, .028, .016), .6, 0),
    "M_Plaster": ("grey_plaster_03", 3.0, .4, .55, (.32, .30, .27), .9, 0),
    "M_Slate_Roof": ("roof_slates_02", 2.0, .4, .3, (.06, .065, .075), .7, 0),
    "M_Iron_Aged": (None, 1, 1, 1, (.035, .033, .032), .5, .9),
    "M_Gold_Antique": (None, 1, 1, 1, (.45, .28, .09), .4, 1),
    "M_Candle_Wax": (None, 1, 1, 1, (.75, .66, .48), .5, 0),
    "M_Carpet_Runner": (None, 1, 1, 1, (.09, .008, .010), .95, 0),
    "M_Glass_Dusty": (None, 1, 1, 1, (.35, .42, .45), .35, 0),
}


def material(name, tex):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    slug, tile, sat, val, col, rough, metal = LOOK[name]
    out, b = n.new("ShaderNodeOutputMaterial"), n.new("ShaderNodeBsdfPrincipled")
    l.new(b.outputs[0], out.inputs[0])
    b.inputs["Base Color"].default_value = (*col, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if name == "M_Glass_Dusty":
        mix, clear = n.new("ShaderNodeMixShader"), n.new("ShaderNodeBsdfTransparent")
        clear.inputs[0].default_value = (.75, .85, .9, 1)
        mix.inputs[0].default_value = .3
        l.new(clear.outputs[0], mix.inputs[1]); l.new(b.outputs[0], mix.inputs[2]); l.new(mix.outputs[0], out.inputs[0])
    if slug and tex and (tex / f"{slug}_diff.jpg").exists():
        uv, mp = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (1 / tile,) * 3
        l.new(uv.outputs["UV"], mp.inputs[0])

        def img(kind, data=True):
            t = n.new("ShaderNodeTexImage")
            t.image = bpy.data.images.load(str(tex / f"{slug}_{kind}.jpg"), check_existing=True)
            if data:
                t.image.colorspace_settings.name = "Non-Color"
            l.new(mp.outputs[0], t.inputs[0])
            return t.outputs[0]

        hsv = n.new("ShaderNodeHueSaturation")
        hsv.inputs["Saturation"].default_value, hsv.inputs["Value"].default_value = sat, val
        l.new(img("diff", False), hsv.inputs["Color"]); l.new(hsv.outputs[0], b.inputs["Base Color"])
        l.new(img("rough"), b.inputs["Roughness"])
        nm = n.new("ShaderNodeNormalMap")
        l.new(img("nor_gl"), nm.inputs["Color"]); l.new(nm.outputs[0], b.inputs["Normal"])
    return m


class Scene:
    def __init__(self, tex, samples, res, exposure=0.0):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.preferences.addon_enable(module="io_scene_fbx")
        s = self.s = bpy.context.scene
        s.render.engine = "CYCLES"
        s.cycles.samples, s.cycles.use_denoising, s.cycles.max_bounces = samples, True, 6
        s.render.resolution_x, s.render.resolution_y = res
        s.view_settings.view_transform, s.view_settings.exposure = "AgX", exposure
        s.world = bpy.data.worlds.new("World")
        s.world.use_nodes = True
        self.tex, self.meshes = tex, {}

    def sky(self, colour, strength):
        bg = self.s.world.node_tree.nodes.get("Background")
        bg.inputs[0].default_value, bg.inputs[1].default_value = (*colour, 1), strength

    def mesh(self, asset):
        if asset not in self.meshes:
            before = set(bpy.data.objects)
            bpy.ops.import_scene.fbx(filepath=str(EXPORT / f"{asset}.fbx"))
            new = [o for o in bpy.data.objects if o not in before]
            ob = next(o for o in new if o.name.split(".")[0] == asset)
            me = ob.data
            me.transform(ob.matrix_world)
            for i, slot in enumerate(me.materials):
                me.materials[i] = material(slot.name.split(".")[0], self.tex)
            for o in new:
                bpy.data.objects.remove(o)
            self.meshes[asset] = me
        return self.meshes[asset]

    def put(self, asset, loc, yaw=0):
        o = bpy.data.objects.new(asset, self.mesh(asset))
        o.location, o.rotation_euler.z = loc, math.radians(yaw)
        self.s.collection.objects.link(o)
        return o

    def light(self, kind, loc, energy, colour, size=.05, target=None):
        d = bpy.data.lights.new(kind, kind)
        d.energy, d.color = energy, colour
        if kind == "AREA":
            d.size = size
        elif kind == "SUN":
            d.angle = size
        else:
            d.shadow_soft_size = size
        o = bpy.data.objects.new(kind, d)
        o.location = loc
        if target is not None:
            o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        self.s.collection.objects.link(o)

    def shoot(self, loc, target, lens, path, ortho=None):
        c = bpy.data.cameras.new("cam")
        c.lens, c.clip_end = lens, 500
        if ortho:
            c.type, c.ortho_scale = "ORTHO", ortho
        o = bpy.data.objects.new("cam", c)
        o.location = loc
        o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        self.s.collection.objects.link(o)
        self.s.camera = o
        self.s.render.filepath = str(Path(path).resolve())
        bpy.ops.render.render(write_still=True)


def kit(a):
    s = Scene(a.textures, a.samples, (2400, 1350))
    s.sky((.5, .55, .6), .9)
    s.light("SUN", (0, 0, 10), 3, (1, .95, .85), .1, (10, 14, 0))
    man = json.loads((EXPORT / "manifest.json").read_text())
    names = sorted(man, key=lambda k: man[k]["max"][2] - man[k]["min"][2])
    x, y, row = 0, 0, 0
    for k in names:
        w = man[k]["max"][0] - man[k]["min"][0]
        if x + w > 48:
            x, y = 0, y + 9
        s.put(k, (x - man[k]["min"][0], y, -man[k]["min"][2]))
        x += w + 1.2
    s.shoot((24, -36, 24), (24, y / 2, 1.5), 29, a.out)


def entrance(a):
    s = Scene(a.textures, a.samples, (1920, 1080), 1.0)
    s.sky((.02, .035, .06), .6)
    opened = {"SM_Portal_Leaf_L": 38, "SM_Portal_Leaf_R": -22}
    for p in json.loads((ROOT / "Data" / "placement.json").read_text()):
        if not (12 <= p["x"] <= 36 and -1 <= p["y"] <= 25 and 0 <= p["z"] <= 5):
            continue
        yaw = p["yaw"] + (opened.get(p["asset"], 0) if p["y"] == 8 else 0)
        s.put(p["asset"], (p["x"], p["y"], p["z"]), yaw)
    s.put("SM_Umbrella_Stand", (26.9, 6.9, 0))
    s.put("SM_Bench", (27.35, 4.6, 0), -90)
    s.put("SM_Table_Long", (20.75, 5.1, 0), 90)
    warm = (1, .52, .2)
    for x in (21.6, 26.4):
        s.put("SM_Sconce", (x, 7.79, 1.9))
        for d in (-.13, .13):
            s.light("POINT", (x + d, 7.60, 2.12), 9, warm, .02)
    s.put("SM_Chandelier", (24, 4, 4.45))
    s.light("POINT", (24, 4, 3.35), 40, warm, .35)
    s.light("AREA", (24, 14.5, 9.5), 900, (.35, .5, .8), 3, (24, 11, 0))      # moonlight in the hall
    s.light("AREA", (24, .5, 3.9), 25, (.35, .5, .8), 2, (24, 5, 0))
    s.shoot((22.3, .75, 1.65), (24.7, 8, 1.95), 19, a.out)


def cutaway(a):
    s = Scene(a.textures, a.samples, (2000, 1700), 1.0)
    s.sky((.35, .45, .6), .55)
    s.light("SUN", (0, 0, 30), 2.2, (1, .85, .65), .05, (12, 18, 0))
    skip = {"SM_Vault_8x8"}
    # Each storey is lifted away from the one below so all interiors are visible.
    lift = {-5: -14, 0: 0, 5: 14, 10: 28}
    for p in json.loads((ROOT / "Data" / "placement.json").read_text()):
        if p["z"] in lift and p["asset"] not in skip and not p.get("cap"):
            s.put(p["asset"], (p["x"], p["y"], lift[p["z"]]), p["yaw"])
    s.shoot((95, -75, 85), (24, 16, 9), 50, a.out, ortho=92)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("shot", choices=("kit", "entrance", "cutaway"))
    ap.add_argument("out")
    ap.add_argument("samples", nargs="?", type=int, default=64)
    ap.add_argument("--textures", type=Path)
    args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv and sys.argv[1:2] != ["--"] and "blender" in sys.argv[0] else None)
    globals()[args.shot](args)
