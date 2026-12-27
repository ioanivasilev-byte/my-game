"""Blender (bpy) step of the gun models: python bake.py <rawdir> <outdir> <id> [size]
Reads every shape a gun is built from (export.cjs), cuts the slots into the metal, softens the edges, lays out
one texture per gun and bakes into it: R shade in the corners, G rubbed edges, B dirt in the crevices.
Writes <id>.npz (triangles with normals, both uv sets, part and material) and <id>.png."""
import sys, json, base64, math, time
import numpy as np, bpy, bmesh
from mathutils import Vector

raw, out, gid = sys.argv[1:4]
SIZE = int(sys.argv[4]) if len(sys.argv) > 4 else 1536
T0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
shapes = json.load(open(f'{raw}/{gid}.json'))
PARTS = ['body', 'mag', 'bolt', 'slide', 'pump', 'cover']
MATS = sorted({s['mat'] for s in shapes})
mats = {m: bpy.data.materials.new(m) for m in MATS}


def bm_of(p):
    bm = bmesh.new()
    v = [bm.verts.new(q) for q in p.reshape(-1, 3).tolist()]
    for i in range(0, len(v), 3):
        try: bm.faces.new(v[i:i + 3])
        except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-6)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges)
    loose = [x for x in bm.verts if not x.link_faces]
    if loose: bmesh.ops.delete(bm, geom=loose, context='VERTS')
    return bm


def closed(bm): return all(len(e.link_faces) == 2 for e in bm.edges)


def obj_of(bm, name):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    return o


def applied(o):
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
    return o


items, slots = [], []
for s in shapes:
    p = np.frombuffer(base64.b64decode(s['p']), np.float32).copy()
    if not len(p): continue
    q = p.reshape(-1, 3); lo, hi = q.min(0), q.max(0)
    it = dict(part=s['part'], at=np.array(s['at']), mat=s['mat'], p=p, lo=lo, hi=hi)
    d = hi - lo
    # painted-on slots reach right across the gun: they become real ones
    across = s['mat'] == 'dark' and d[0] > 0.004 and abs(lo[0] + hi[0]) < 1e-4 and d[0] > 0.0028 and min(d[1], d[2]) < 0.03 and max(d[1], d[2]) < 0.3 and d[0] > min(d[1], d[2])
    (slots if across else items).append(it)

cut = kept = 0
targets = [i for i in items if i['mat'] not in ('dark', 'brass')]
for i in items: i['bm'] = bm_of(i['p'])
for i in targets:
    i['vol'] = abs(i['bm'].calc_volume()) if closed(i['bm']) else 0
for sl in slots:
    d = sl['hi'] - sl['lo']; short = min(d[1], d[2])
    depth = min(0.0035, max(0.0005, short * 0.55)); w = d[0] / 2
    hits = [i for i in targets if i['part'] == sl['part'] and i['vol'] and (i['hi'][1:] > sl['lo'][1:]).all() and (i['lo'][1:] < sl['hi'][1:]).all() and i['hi'][0] > w - depth and i['hi'][0] <= w + 0.0012]
    sl['used'] = bool(hits)
    for i in hits:
        i.setdefault('cuts', []).append((sl, w, depth))
    if not hits: kept += 1; sl['bm'] = bm_of(sl['p']); items.append(sl)

for i in targets:
    if not i.get('cuts'): continue
    before = i['bm'].copy()
    bmesh.ops.recalc_face_normals(i['bm'], faces=i['bm'].faces)
    o = obj_of(i['bm'], 'a')
    c = bmesh.new()
    for sl, w, depth in i['cuts']:
        for side in (-1, 1):
            t = sl['p'].reshape(-1, 3).copy(); f = np.clip(t[:, 0] / w * 0.5 + 0.5, 0, 1)
            a, b = w - depth, w + 0.004
            t[:, 0] = side * (a + (b - a) * f)
            k = bm_of(t.ravel()); bmesh.ops.recalc_face_normals(k, faces=k.faces)
            me = bpy.data.meshes.new('t'); k.to_mesh(me); k.free(); c.from_mesh(me)
    co = obj_of(c, 'c')
    m = o.modifiers.new('b', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = co; m.solver = 'EXACT'; m.use_self = True; m.use_hole_tolerant = True
    applied(o)
    r = bmesh.new(); r.from_mesh(o.data); v = abs(r.calc_volume())
    ok = len(r.faces) > 4 and 0.35 * i['vol'] < v < i['vol'] * 1.0001
    if ok: before.free(); i['bm'] = r; cut += len(i['cuts'])
    else:
        r.free(); i['bm'] = before
        for sl, *_ in i['cuts']:
            if sl.get('back'): continue
            sl['back'] = True; sl['bm'] = bm_of(sl['p']); items.append(sl); kept += 1
    bpy.data.objects.remove(o); bpy.data.objects.remove(co)

# ---- soften the edges, one shape at a time
objs = []
for i in items:
    bm = i['bm']; d = np.sort(i['hi'] - i['lo'])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=3e-6)
    if closed(bm): bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.dissolve_limit(bm, angle_limit=0.004, verts=bm.verts, edges=bm.edges, delimit={'NORMAL'})
    w = min(0.0007, 0.14 * float(d[0]))
    if i['mat'] != 'dark' and w > 0.00006:
        wide = lambda x: math.radians(28) < x.calc_face_angle(0) and x.calc_length() > 0.006 and min(f.calc_area() / max(e.calc_length() for e in f.edges) for f in x.link_faces) > 0.0032
        e = [x for x in bm.edges if len(x.link_faces) == 2 and (x.calc_face_angle(0) > math.radians(52) or wide(x)) and x.calc_length() > w * 0.8]
        if e: bmesh.ops.bevel(bm, geom=e, offset=w, offset_type='OFFSET', segments=1, profile=0.5, affect='EDGES', clamp_overlap=True)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges)
    lay = bm.faces.layers.int.new('part'); idx = PARTS.index(i['part']); mi = MATS.index(i['mat'])
    for f in bm.faces: f[lay] = idx; f.material_index = mi; f.smooth = True
    for e in bm.edges: e.smooth = not (len(e.link_faces) != 2 or e.calc_face_angle(0) > math.radians(56))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(i['at']))
    o = obj_of(bm, 's')
    objs.append(o)
for o in objs:
    for m in MATS: o.data.materials.append(mats[m])
    o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.join()
o = bpy.context.view_layer.objects.active
# ---- what lies buried inside is never seen: faces from which no ray gets out go (each moving part on its own, as it may be taken out)
from mathutils.bvhtree import BVHTree
me = o.data; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.faces.ensure_lookup_table(); bm.normal_update(); lay = bm.faces.layers.int['part']
ga = np.pi * (3 - np.sqrt(5)); fib = [Vector((math.cos(ga * i) * math.sqrt(1 - ((i + 0.5) / 56) ** 2), math.sin(ga * i) * math.sqrt(1 - ((i + 0.5) / 56) ** 2), (i + 0.5) / 56)) for i in range(56)][::-1]
gone = []
for k in {f[lay] for f in bm.faces}:
    fs = [f for f in bm.faces if f[lay] == k]
    tree = BVHTree.FromPolygons([v.co for v in bm.verts], [[v.index for v in f.verts] for f in fs])
    for f in fs:
        n = f.normal
        if n.length < 0.5: gone.append(f); continue
        q = n.to_track_quat('Z', 'Y'); c = f.calc_center_median(); vs = [v.co for v in f.verts]
        pts = [c] + [c.lerp(v, 0.92) for v in vs] + [c.lerp((a + b) / 2, 0.92) for a, b in zip(vs, vs[1:] + vs[:1])]
        if f.calc_area() > 2e-4: pts += [c.lerp(v, 0.5) for v in vs]
        dirs = [q @ d for d in fib]
        if not any(tree.ray_cast(p_ + n * 2e-5, d)[0] is None for p_ in pts for d in dirs): gone.append(f)
g0 = len(bm.faces); bmesh.ops.delete(bm, geom=gone, context='FACES'); nrm = None
bm.to_mesh(me); bm.free(); print(gid, 'hidden', len(gone), 'of', g0, f'{time.time()-T0:.0f}s', flush=True)

wn = o.modifiers.new('w', 'WEIGHTED_NORMAL'); wn.keep_sharp = True; wn.weight = 100; wn.mode = 'FACE_AREA'
bpy.ops.object.modifier_apply(modifier='w')
me = o.data
print(gid, f'cut {cut} kept {kept} tris', sum(len(p.vertices) - 2 for p in me.polygons), f'{time.time()-T0:.0f}s', flush=True)

# ---- lay out: what is near the eye gets more of the texture
me.uv_layers.new(name='bake')
bm = bmesh.new(); bm.from_mesh(me); uv = bm.loops.layers.uv['bake']; bm.faces.ensure_lookup_table(); bm.normal_update()
# charts grow from the largest face across edges until the surface has turned away from it, then lie down flat:
# nothing folds over itself (Blender's own smart projection overlapped small parts)
seen = set(); nx = 0.0
# needles have no direction of their own to speak of: they go along with their neighbour
thin = set()
for f in bm.faces:
    long = max(1e-9, max(e.calc_length() for e in f.edges)); high = 2 * f.calc_area() / long
    if high < 1.8e-4 or (high < 1.6e-3 and high < long * 0.008): thin.add(f.index)
for f0 in sorted(bm.faces, key=lambda f: -f.calc_area()):
    if f0.index in seen: continue
    n = f0.normal.copy(); isl, st = [], [f0]; seen.add(f0.index)
    while st:
        f = st.pop(); isl.append(f)
        for e in f.edges:
            if len(e.link_faces) != 2: continue
            for g in e.link_faces:
                if g.index not in seen and g.material_index == f0.material_index and (g.index in thin or f.index in thin and g.normal.dot(n) > 0.62 or g.normal.dot(n) > 0.62 and g.normal.dot(f.normal) > 0.5): seen.add(g.index); st.append(g)
    z = sum(f.calc_center_median().z for f in isl) / len(isl)
    k = 1.5 if z > -0.25 else 1.5 + (0.75 - 1.5) * min(1, (-0.25 - z) / 0.4)
    if MATS[f0.material_index] in ('dark', 'brass'): k *= 0.3
    t = (Vector((0, 0, 1)) if abs(n.z) < 0.9 else Vector((0, 1, 0))); t = (t - n * t.dot(n)).normalized(); b_ = n.cross(t)
    pts = {}
    for f in isl:
        for l in f.loops: c = l.vert.co; pts[l] = (c.dot(t) * k, c.dot(b_) * k)
    x0 = min(v[0] for v in pts.values()); y0 = min(v[1] for v in pts.values()); x1 = max(v[0] for v in pts.values())
    for l, v in pts.items(): l[uv].uv = (v[0] - x0 + nx, v[1] - y0)
    nx += x1 - x0 + 0.01
gl = bm.faces.layers.int.new('thin')
for f in bm.faces: f[gl] = f.index in thin
bm.to_mesh(me); bm.free()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=2.6 / SIZE, shape_method='AABB')
bpy.ops.object.mode_set(mode='OBJECT')

# ---- bake
img = bpy.data.images.new('b', SIZE, SIZE, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
for m in mats.values():
    nt = m.node_tree; nt.nodes.clear(); N = lambda t, **k: [n := nt.nodes.new('ShaderNode' + t), [setattr(n, a, b) for a, b in k.items()]][0]
    L = lambda a, b: nt.links.new(a, b)
    def math_(op, a, b=0.0, c=0.0, clamp=False):
        n = N('Math', operation=op, use_clamp=clamp)
        for j, x in enumerate((a, b, c)):
            if hasattr(x, 'node'): L(x, n.inputs[j])
            else: n.inputs[j].default_value = x
        return n.outputs[0]
    def ao(dist, inside=False):
        n = N('AmbientOcclusion', samples=10, inside=inside); n.inputs['Distance'].default_value = dist * 100; return n.outputs['AO']
    bev = N('Bevel', samples=8); bev.inputs['Radius'].default_value = 0.16
    geo = N('NewGeometry'); dot = N('VectorMath', operation='DOT_PRODUCT'); L(bev.outputs[0], dot.inputs[0]); L(geo.outputs['True Normal'], dot.inputs[1])
    edge = math_('MULTIPLY', math_('SUBTRACT', 1.0, dot.outputs['Value']), 5.0, clamp=True)
    # seen from inside, the walls close in only at an outer edge
    convex = math_('MULTIPLY', math_('SUBTRACT', 0.97, ao(0.004, True)), 2.4, clamp=True)
    near = ao(0.007)
    col = N('CombineColor')
    L(math_('POWER', ao(0.06), 1.1), col.inputs[0])
    L(math_('MULTIPLY', edge, math_('MULTIPLY', convex, near), clamp=True), col.inputs[1])
    L(math_('SUBTRACT', 1.0, near, clamp=True), col.inputs[2])
    em = N('Emission'); L(col.outputs[0], em.inputs[0]); mo = N('OutputMaterial'); L(em.outputs[0], mo.inputs[0])
    t = N('TexImage', image=img); nt.nodes.active = t
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 10; sc.cycles.use_denoising = False
sc.render.threads_mode = 'FIXED'; sc.render.threads = int(sys.argv[5]) if len(sys.argv) > 5 else 4
sc.render.bake.margin = 6; sc.render.bake.use_clear = True
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
# the needles are left out of the picture; the margin closes over them
bo = o.copy(); bo.data = me.copy(); sc.collection.objects.link(bo); bm = bmesh.new(); bm.from_mesh(bo.data); gl = bm.faces.layers.int['thin']
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[gl]], context='FACES'); bm.to_mesh(bo.data); bm.free()
o.hide_render = True; o.select_set(False); o0, o = o, bo; o.select_set(True); bpy.context.view_layer.objects.active = o
# a hundred times larger: at a millimetre the rays would hit the very face they start from
o.scale = (100, 100, 100); bpy.context.view_layer.update()
bpy.ops.object.bake(type='EMIT')
px = np.empty(SIZE * SIZE * 4, np.float32); img.pixels.foreach_get(px)
np.save(f'{out}/{gid}_px.npy', (np.clip(px.reshape(SIZE, SIZE, 4)[::-1, :, :3], 0, 1) * 255 + 0.5).astype(np.uint8))

# ---- triangles
me.calc_loop_triangles()
nt_ = len(me.loop_triangles); li = np.empty(nt_ * 3, np.int32); me.loop_triangles.foreach_get('loops', li)
vi = np.empty(nt_ * 3, np.int32); me.loop_triangles.foreach_get('vertices', vi)
pi = np.empty(nt_, np.int32); me.loop_triangles.foreach_get('polygon_index', pi)
P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
Nn = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', Nn); Nn = Nn.reshape(-1, 3)
U = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['bake'].data.foreach_get('uv', U); U = U.reshape(-1, 2)
part = np.empty(len(me.polygons), np.int32); me.attributes['part'].data.foreach_get('value', part)
mi = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', mi)
at = {s['part']: s['at'] for s in shapes}
np.savez(f'{out}/{gid}.npz', p=P[vi], n=Nn[li], uv=U[li], part=part[pi], mat=mi[pi], parts=PARTS, mats=MATS, at=np.array([at.get(k, [0, 0, 0]) for k in PARTS]))
print(gid, 'done', nt_, 'tris', f'{time.time()-T0:.0f}s')
