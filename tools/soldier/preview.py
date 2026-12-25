import bpy, math, numpy as np
def show(objs, out, views=((-0.5, 1.15, 4.6, 0.95), (math.pi - 0.6, 1.15, 4.6, 0.95), (-0.45, 1.68, 1.05, 1.66)), res=(560, 900)):
    s = bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for v, f, c in objs:
        me = bpy.data.meshes.new('m'); me.from_pydata([(p[0], -p[2], p[1]) for p in v], [], [tuple(int(i) for i in t) for t in f]); me.polygons.foreach_set('use_smooth', [True] * len(f))
        o = bpy.data.objects.new('o', me); s.collection.objects.link(o); m = bpy.data.materials.new('x'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = .7; me.materials.append(m)
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.6, .65, .7, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
    l = bpy.data.lights.new('l', 'SUN'); l.energy = 3.5; lo = bpy.data.objects.new('l', l); lo.rotation_euler = (.7, .3, .6); s.collection.objects.link(lo)
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); s.collection.objects.link(co); s.camera = co; cam.lens = 60; cam.sensor_fit = 'VERTICAL'
    s.render.engine = 'CYCLES'; s.cycles.samples = 12; s.cycles.use_denoising = True; s.render.resolution_x, s.render.resolution_y = res; s.render.threads_mode = 'AUTO'
    from mathutils import Vector
    from PIL import Image
    ims = []
    for k, (a, y, d, ty) in enumerate(views):
        co.location = (math.sin(a) * d, math.cos(a) * d, y); t = Vector((0, 0.0, ty)); co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
        s.render.filepath = f'{out}_{k}.png'; bpy.ops.render.render(write_still=True); ims.append(Image.open(s.render.filepath).convert('RGB'))
    sh = Image.new('RGB', (sum(i.width for i in ims), ims[0].height)); x = 0
    for i in ims: sh.paste(i, (x, 0)); x += i.width
    sh.save(out + '.png')
