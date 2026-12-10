# Изгражда 3D моделите на играта в Blender и ги записва в assets/models.glb и assets/models.json (вграден glTF).
# Пуска се без екран:  python3 tools/blender/build_assets.py   (нужен е модулът bpy: pip install bpy)
# С истински лица от MakeHuman:  MH_BASE=.../base.obj MH_TARGETS=.../targets.npz python3 tools/blender/build_assets.py
# Всички мерки са в метри. Blender: Z е нагоре, лицето гледа към -Y (при запис става +Z в играта).
import bpy, bmesh, math, random, os, sys
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'models.glb')
rnd = random.Random(7)

# ───────── помощни ─────────
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj

def mesh_obj(name, verts, faces):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    return link(bpy.data.objects.new(name, me))

def from_bm(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.update()
    return link(bpy.data.objects.new(name, me))

def coords(obj):
    me = obj.data; a = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', a); return a.reshape(-1, 3)

def set_coords(obj, a):
    obj.data.vertices.foreach_set('co', a.reshape(-1)); obj.data.update()

def smooth(obj, on=True):
    for p in obj.data.polygons: p.use_smooth = on

def apply_mods(obj):
    bpy.context.view_layer.objects.active = obj
    for m in list(obj.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)

def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join(); objs[0].name = name; objs[0].data.name = name
    return objs[0]

def uv_sphere(name, r=1.0, seg=64, rings=40):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    return from_bm(name, bm)

def ico(name, r=1.0, sub=3):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    return from_bm(name, bm)

def cyl(name, r1, r2, h, seg=24, rings=1, cap=True):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=h)
    o = from_bm(name, bm)
    if rings > 1:
        m = o.modifiers.new('s', 'SUBDIVISION'); m.levels = 0
    return o

def g(x, s):  # гаусова камбана
    return np.exp(-(x / s) ** 2)

def noise3(p, f=1.0, seed=0):  # гладък шум от синуси, без зависимости
    x, y, z = p[:, 0] * f, p[:, 1] * f, p[:, 2] * f
    s = seed * 1.37
    return (np.sin(x * 1.7 + s) * np.cos(y * 2.3 - s) + np.sin(y * 3.1 + z * 1.3 + s) * 0.6 + np.sin(z * 4.7 + x * 2.9 - s) * 0.35 + np.sin((x + y + z) * 7.3 + s) * 0.18) / 2.1

def metaballs(name, balls, res=0.006, thresh=0.6):
    mb = bpy.data.metaballs.new(name); mb.resolution = res; mb.render_resolution = res; mb.threshold = thresh
    for kind, co, rad, size in balls:
        e = mb.elements.new(); e.co = co; e.radius = rad
        if kind == 'ell':
            e.type = 'ELLIPSOID'; e.size_x, e.size_y, e.size_z = size
        elif kind == 'cap':
            e.type = 'CAPSULE'; e.size_x = size[0]
        else:
            e.type = 'BALL'
    o = link(bpy.data.objects.new(name + '_mb', mb))
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    bpy.data.objects.remove(o)
    out = link(bpy.data.objects.new(name, me)); smooth(out)
    return out

def decimate(obj, ratio):
    m = obj.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; apply_mods(obj)

def raycast_y(obj, x, z):
    bvh = BVHTree.FromObject(obj, bpy.context.evaluated_depsgraph_get())
    hit = bvh.ray_cast(Vector((x, -1.0, z)), Vector((0, 1, 0)))
    return hit[0]

EXPORT = []
def keep(o):
    EXPORT.append(o); return o

# ───────── ГЛАВА: черепът, лицето, ушите и шията ─────────
# Началото е при шията (в играта главата се върти оттам). Лицето е към -Y.
def make_head(name, kind='m'):
    o = uv_sphere(name, 1.0, 72, 48)
    p = coords(o)
    # основна форма: по-тясна отпред назад при жените и децата
    W, D, H = {'m': (0.077, 0.098, 0.118), 'f': (0.072, 0.094, 0.112), 'c': (0.08, 0.095, 0.11)}[kind]
    x, y, z = p[:, 0] * W, p[:, 1] * D, p[:, 2] * H
    zc = 0.17
    # челюст: долната половина се стеснява към брадичката
    low = np.clip(-p[:, 2], 0, 1)
    jaw = {'m': 0.30, 'f': 0.40, 'c': 0.34}[kind]
    x *= 1 - jaw * low ** 1.4
    # тилът е по-изпъкнал, лицето по-плоско
    y = np.where(y < 0, y * (0.92 - 0.06 * np.clip(p[:, 2], 0, 1)), y * 1.04)
    # брадичката излиза напред
    y -= 0.012 * g(p[:, 2] + 0.78, 0.22) * (p[:, 1] < 0)
    front = (y < 0).astype(float) * np.clip(-p[:, 1] * 1.3, 0, 1)
    Z = z  # относително спрямо центъра на черепа
    # вежди (надвеждна дъга)
    y -= front * 0.009 * g(Z - 0.035, 0.012) * g(np.abs(x) - 0.03, 0.028) * (1.2 if kind == 'm' else 0.6)
    # очни кухини
    y += front * 0.007 * g(Z - 0.017, 0.012) * g(np.abs(x) - 0.032, 0.014)
    # скули
    y -= front * 0.005 * g(Z + 0.005, 0.02) * g(np.abs(x) - 0.052, 0.02)
    x += np.sign(x) * 0.004 * g(Z + 0.0, 0.025) * front
    # нос: гръб, връх и ноздри
    nose_len = {'m': 0.052, 'f': 0.044, 'c': 0.036}[kind]
    tz = (Z - (-0.01)) / nose_len  # от върха (0) до основата (1)
    ridge = np.clip(1 - np.abs(tz - 0.5) * 2, 0, 1) ** 0.6
    prof = 0.004 + 0.016 * np.clip(1 - tz, 0, 1.2) * (tz > -0.25)
    y -= front * prof * ridge * g(x, 0.009 + 0.006 * np.clip(1 - tz, 0, 1))
    y -= front * 0.006 * g(Z + 0.012, 0.008) * g(np.abs(x) - 0.012, 0.007)  # ноздри
    # устни
    lips = {'m': 0.0045, 'f': 0.0065, 'c': 0.005}[kind]
    y -= front * lips * g(Z + 0.038, 0.006) * g(x, 0.02)   # горна
    y -= front * lips * 0.9 * g(Z + 0.05, 0.006) * g(x, 0.018)  # долна
    y += front * 0.0025 * g(Z + 0.044, 0.002) * g(x, 0.02)  # линия на устата
    # брадичка
    y -= front * 0.006 * g(Z + 0.078, 0.014) * g(x, 0.022)
    set_coords(o, np.stack([x, y, z + zc], 1))
    smooth(o)
    # уши
    ears = []
    for sx in (-1, 1):
        e = uv_sphere(name + '_ear', 1, 20, 14)
        q = coords(e); q[:, 0] *= 0.009; q[:, 1] *= 0.02; q[:, 2] *= 0.031
        q[:, 0] -= 0.004 * g(q[:, 2], 0.01)  # вдлъбнатина
        q += np.array([sx * (W * 0.985), 0.004, zc + 0.002])
        set_coords(e, q); smooth(e); e.rotation_euler = (0, 0, sx * 0.2); ears.append(e)
    # шия
    n = cyl(name + '_neck', 0.05 if kind != 'f' else 0.043, 0.045 if kind != 'f' else 0.04, 0.13, 28)
    n.location = (0, 0.006, 0.055); smooth(n)
    for e in ears + [n]:
        bpy.context.view_layer.objects.active = e; bpy.ops.object.select_all(action='DESELECT'); e.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    head = join([o] + ears + [n], name)
    return keep(head)

def make_eyes(head, name, kind):
    parts = []
    for sx in (-1, 1):
        x, z = sx * 0.031, 0.17 + 0.017
        hit = raycast_y(head, x, z)
        yy = hit.y + 0.0105 if hit else -0.085
        e = uv_sphere(name + '_w', 0.0115, 20, 14); e.location = (x, yy, z); parts.append(e)
    for o in parts:
        bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
        bpy.ops.object.transform_apply(location=True)
    w = join(parts, name + '_white'); smooth(w); keep(w)
    irs = []
    for sx in (-1, 1):
        x, z = sx * 0.031, 0.17 + 0.017
        hit = raycast_y(head, x, z)
        yy = (hit.y + 0.0105 if hit else -0.085) - 0.0098
        i = uv_sphere(name + '_i', 0.0052, 16, 10); i.scale = (1, 0.45, 1); i.location = (x, yy, z); irs.append(i)
    for o in irs:
        bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
        bpy.ops.object.transform_apply(location=True, scale=True)
    ir = join(irs, name + '_iris'); smooth(ir); keep(ir)
    # клепачи и вежди: тънки дъги над очите
    brows = []
    for sx in (-1, 1):
        bm = bmesh.new()
        pts = []
        for i in range(9):
            t = i / 8; xx = sx * (0.014 + t * 0.036); zz = 0.17 + 0.033 + math.sin(t * math.pi) * 0.004 - t * 0.002
            hit = raycast_y(head, xx, zz); yy = (hit.y - 0.0015) if hit else -0.09
            pts.append((xx, yy, zz))
        vs = []
        for (xx, yy, zz) in pts:
            vs.append(bm.verts.new((xx, yy, zz + 0.0028))); vs.append(bm.verts.new((xx, yy - 0.002, zz - 0.0028)))
        for i in range(8):
            bm.faces.new((vs[2 * i], vs[2 * i + 2], vs[2 * i + 3], vs[2 * i + 1]))
        brows.append(from_bm(name + '_brow', bm))
    keep(join(brows, name + '_brows'))

# коса, брада и мустаци: обвивки, които следват главата
def shell(head, name, sel, off, noise=0.0, seed=1, drop=None):
    o = head.copy(); o.data = head.data.copy(); o.name = name; o.data.name = name; link(o)
    bm = bmesh.new(); bm.from_mesh(o.data)
    bm.verts.ensure_lookup_table(); bm.normal_update()
    kill = [v for v in bm.verts if not sel(v.co)]
    bmesh.ops.delete(bm, geom=kill, context='VERTS')
    for v in bm.verts:
        n = v.normal; k = off + (noise * (math.sin(v.co.x * 260 + seed) * math.sin(v.co.z * 190 - seed) * 0.5 + 0.5) if noise else 0)
        v.co += n * k
        if drop: v.co.z -= drop(v.co)
    bm.to_mesh(o.data); bm.free(); o.data.update(); smooth(o)
    sol = o.modifiers.new('t', 'SOLIDIFY'); sol.thickness = 0.004; sol.offset = -1; apply_mods(o)
    return keep(o)

def make_hair(head, kind, zc=0.17, name=None):
    if kind == 'f':  # дълга коса, видима под булото отпред
        sel = lambda c: (c.z > zc + 0.03 and c.y > -0.075) or (c.y > 0.0 and c.z > zc - 0.09)
    else:
        sel = lambda c: (c.z > zc + 0.045 and c.y > -0.07) or (c.y > 0.02 and c.z > zc - 0.07) or (c.z > zc + 0.0 and abs(c.x) > 0.06 and c.y > -0.035)
    return shell(head, name or 'hair_' + kind, sel, 0.006, 0.006, 3)

def make_beard(head, full=1.0, name='beard', zc=0.17, mouth=None):
    mz = (mouth - zc) if mouth is not None else -0.043
    def sel(c):
        if c.z > zc - 0.002: return False
        if c.y > 0.035: return False
        if abs(c.x) < 0.022 and zc + mz - 0.013 < c.z < zc + mz + 0.013 and c.y < 0: return False  # устата
        if c.z < 0.06: return False
        return True
    def drop(c):  # брадата пада надолу при брадичката
        return max(0.0, (zc - 0.07 - c.z)) * 0.6 * full + (0.012 * full if c.z < zc - 0.06 and c.y < 0 else 0)
    return shell(head, name, sel, 0.007, 0.007 * full, 5, drop)

def make_mustache(head, zc=0.17, mouth=None, name='mustache'):
    bm = bmesh.new()
    top = (mouth + 0.012) if mouth is not None else zc - 0.03
    for sx in (-1, 1):
        prev = None
        for i in range(7):
            t = i / 6; xx = sx * (0.003 + t * 0.026); zz = top - t * 0.012
            hit = raycast_y(head, xx, zz); yy = (hit.y - 0.004) if hit else -0.1
            a = bm.verts.new((xx, yy, zz + 0.004)); b = bm.verts.new((xx, yy - 0.003, zz - 0.004))
            if prev: bm.faces.new((prev[0], a, b, prev[1]))
            prev = (a, b)
    o = from_bm(name, bm)
    sol = o.modifiers.new('t', 'SOLIDIFY'); sol.thickness = 0.004; apply_mods(o); smooth(o)
    return keep(o)

# кърпа за глава (мъже): покрива темето и пада по гърба и раменете
def make_hood(name, kind='m'):
    o = uv_sphere(name, 1.0, 56, 36)
    p = coords(o)
    R = np.array([0.088, 0.106, 0.126]) if kind == 'm' else np.array([0.085, 0.1, 0.122])
    x, y, z = p[:, 0] * R[0], p[:, 1] * R[1], p[:, 2] * R[2]
    # долната половина става завеса към раменете
    lowk = np.clip(-p[:, 2], 0, 1)
    flare = 1 + lowk * (1.9 if kind == 'f' else 1.4)
    x *= flare; y = np.where(y > 0, y * (1 + lowk * 1.2), y * (1 + lowk * 0.4))
    z = np.where(p[:, 2] < 0, z * (2.2 if kind == 'f' else 1.6), z)
    # гънки
    ang = np.arctan2(p[:, 0], p[:, 1])
    fold = np.sin(ang * 11) * 0.006 * lowk + np.sin(ang * 5 + 1) * 0.004 * lowk
    x += np.sin(ang) * fold; y += np.cos(ang) * fold
    set_coords(o, np.stack([x, y, z + 0.175], 1))
    bm = bmesh.new(); bm.from_mesh(o.data)
    # отвор за лицето
    kill = [v for v in bm.verts if v.co.y < -0.02 and abs(v.co.x) < (0.075 if kind == 'm' else 0.07) and v.co.z < 0.175 + (0.06 if kind == 'm' else 0.065)]
    kill += [v for v in bm.verts if v.co.y < -0.05 and v.co.z < 0.1]
    bmesh.ops.delete(bm, geom=list(set(kill)), context='VERTS')
    bm.to_mesh(o.data); bm.free(); o.data.update(); smooth(o)
    sol = o.modifiers.new('t', 'SOLIDIFY'); sol.thickness = 0.005; apply_mods(o)
    return keep(o)

def make_band():  # връв, която държи кърпата на главата
    bpy.ops.mesh.primitive_torus_add(major_radius=1, minor_radius=0.12, major_segments=48, minor_segments=8)
    o = bpy.context.active_object; o.name = 'band'
    p = coords(o); p[:, 0] *= 0.093; p[:, 1] *= 0.11; p[:, 2] = p[:, 2] * 0.09 + 0.235
    set_coords(o, p); smooth(o)
    return keep(o)

# ───────── РЪКА (дясна): от китката надолу, дланта към тялото (-X), палецът напред (-Y) ─────────
def make_hand():
    B = []
    B.append(('ell', (0, 0, -0.045), 0.045, (0.42, 0.88, 1.0)))   # длан
    B.append(('ell', (0, 0, -0.005), 0.034, (0.55, 0.9, 0.8)))     # китка
    fingers = [(-0.024, 0.074, 0.03), (-0.008, 0.082, 0.024), (0.008, 0.078, 0.02), (0.023, 0.064, 0.03)]
    for (fy, L, curl) in fingers:
        for j in range(4):
            t = j / 3
            B.append(('ball', (-0.004 - t * curl * 0.5, fy * (1 - t * 0.12), -0.085 - t * L), 0.0105 - t * 0.0018, None))
    for j in range(4):  # палец
        t = j / 3
        B.append(('ball', (-0.016 - t * 0.008, -0.03 - t * 0.022, -0.04 - t * 0.04), 0.012 - t * 0.002, None))
    o = metaballs('hand', B, res=0.0035, thresh=0.55)
    decimate(o, 0.45); smooth(o)
    return keep(o)

# ───────── СТЪПАЛО и САНДАЛ: от глезена надолу, пръстите напред (-Y) ─────────
def make_foot():
    B = [('ell', (0, 0.0, 0.05), 0.04, (0.7, 0.7, 1.0)),
         ('ell', (0, -0.05, 0.025), 0.05, (0.75, 1.6, 0.5)),
         ('ell', (0, 0.025, 0.025), 0.035, (0.85, 0.9, 0.7))]
    for i, dx in enumerate((-0.022, -0.008, 0.005, 0.016, 0.026)):
        B.append(('ball', (dx, -0.118 + abs(dx) * 0.6, 0.012), 0.011 - i * 0.0008, None))
    o = metaballs('foot', B, res=0.004, thresh=0.6); decimate(o, 0.5)
    if 'foot' not in [e.name for e in EXPORT]: keep(o)
    # подметка и каишки
    bpy.ops.mesh.primitive_cube_add(size=1); s = bpy.context.active_object; s.name = 'sole'
    s.scale = (0.085, 0.26, 0.014); s.location = (0, -0.035, 0.006)
    bpy.ops.object.transform_apply(location=True, scale=True)
    bv = s.modifiers.new('b', 'BEVEL'); bv.width = 0.02; bv.segments = 4; apply_mods(s); smooth(s)
    straps = []
    for (yy, w) in ((-0.075, 0.09), (0.0, 0.085)):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.045, minor_radius=0.004, major_segments=24, minor_segments=6)
        t = bpy.context.active_object; t.scale = (w / 0.09, 0.4, 0.75); t.rotation_euler = (math.pi / 2, 0, 0); t.location = (0, yy, 0.025)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); straps.append(t)
    sandal = join([s] + straps, 'sandal'); keep(sandal)

# ───────── ТОРС: гърди, рамене и деколте (горната дреха) ─────────
def make_torso(kind='m'):
    sw = 0.235 if kind != 'f' else 0.205
    B = [('ell', (0, 0, 1.36), 0.2, (1.1 if kind != 'f' else 1.0, 0.75, 1.15)),
         ('ell', (0, 0.0, 1.22), 0.2, (1.0, 0.72, 0.7)),
         ('ell', (-sw, 0.0, 1.5), 0.085, (1.0, 0.95, 0.75)),
         ('ell', (sw, 0.0, 1.5), 0.085, (1.0, 0.95, 0.75)),
         ('ell', (0, 0.0, 1.52), 0.12, (1.5, 0.8, 0.5))]
    if kind == 'f':
        B += [('ball', (-0.07, -0.07, 1.36), 0.06, None), ('ball', (0.07, -0.07, 1.36), 0.06, None)]
    o = metaballs('torso_' + kind, B, res=0.012, thresh=0.6)
    # гънки по плата
    p = coords(o); ang = np.arctan2(p[:, 0], p[:, 1]); n = np.sin(ang * 13 + p[:, 2] * 20) * 0.003 + np.sin(p[:, 2] * 40 + ang * 3) * 0.002
    p[:, 0] += np.sin(ang) * n; p[:, 1] += np.cos(ang) * n
    set_coords(o, p); decimate(o, 0.5); smooth(o)
    return keep(o)

# ───────── ДРЕХА (долната част): широка, с дълбоки гънки, пада до глезените ─────────
def make_robe():
    seg, rings = 64, 16
    bm = bmesh.new(); verts = []
    for j in range(rings + 1):
        t = j / rings; zz = 1.2 * (1 - t)
        r0 = 0.235 + (0.4 - 0.235) * t ** 0.85
        row = []
        for i in range(seg):
            a = i / seg * math.tau
            fold = (math.sin(a * 9 + t * 0.6) * 0.035 + math.sin(a * 5 + 1.3) * 0.02 + math.sin(a * 17 + 2) * 0.008) * (0.25 + t)
            r = r0 * (1 + fold)
            hem = 0.015 * math.sin(a * 3 + 0.7) * t ** 3
            row.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r * 0.88, zz + hem)))
        verts.append(row)
    for j in range(rings):
        for i in range(seg):
            bm.faces.new((verts[j][i], verts[j][(i + 1) % seg], verts[j + 1][(i + 1) % seg], verts[j + 1][i]))
    o = from_bm('robe', bm); smooth(o)
    sol = o.modifiers.new('t', 'SOLIDIFY'); sol.thickness = 0.008; apply_mods(o)
    bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    return keep(o)

# ───────── РЪКАВ: от рамото надолу, разширява се към китката, с гънки ─────────
def make_sleeve():
    seg, rings = 28, 10; bm = bmesh.new(); vv = []
    for j in range(rings + 1):
        t = j / rings; zz = -0.6 * t; r0 = 0.078 + 0.035 * t ** 1.3
        row = []
        for i in range(seg):
            a = i / seg * math.tau
            r = r0 * (1 + math.sin(a * 6 + t * 5) * 0.06 * t + math.sin(t * 18 + a * 2) * 0.03)
            row.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, zz)))
        vv.append(row)
    for j in range(rings):
        for i in range(seg):
            bm.faces.new((vv[j][i], vv[j][(i + 1) % seg], vv[j + 1][(i + 1) % seg], vv[j + 1][i]))
    o = from_bm('sleeve', bm); smooth(o)
    sol = o.modifiers.new('t', 'SOLIDIFY'); sol.thickness = 0.006; apply_mods(o)
    return keep(o)

# ───────── ДЪРВЕТА ─────────
def branch_tube(name, pts, radii, seg=10):
    bm = bmesh.new(); rings = []
    for k, (p, r) in enumerate(zip(pts, radii)):
        p = Vector(p)
        d = (Vector(pts[min(k + 1, len(pts) - 1)]) - Vector(pts[max(k - 1, 0)])).normalized()
        a = d.orthogonal().normalized(); b = d.cross(a).normalized()
        row = []
        for i in range(seg):
            t = i / seg * math.tau
            jr = r * (1 + 0.12 * math.sin(t * 3 + k * 1.7) + 0.06 * math.sin(t * 7 + k))
            row.append(bm.verts.new(p + (a * math.cos(t) + b * math.sin(t)) * jr))
        rings.append(row)
    for k in range(len(rings) - 1):
        for i in range(seg):
            bm.faces.new((rings[k][i], rings[k][(i + 1) % seg], rings[k + 1][(i + 1) % seg], rings[k + 1][i]))
    bm.faces.new(rings[-1][::-1])
    return from_bm(name, bm)

def make_olive():
    r = random.Random(11)
    parts = []
    # усукан, разклонен ствол
    trunk = []
    for k in range(9):
        t = k / 8
        trunk.append((math.sin(t * 5) * 0.12 + 0.05 * math.sin(t * 13), math.cos(t * 4) * 0.08, t * 1.7))
    parts.append(branch_tube('t0', trunk, [0.24 - 0.1 * (k / 8) + (0.08 if k == 0 else 0) for k in range(9)], 14))
    tips = []
    for bi in range(5):
        a = bi / 5 * math.tau + r.random() * 0.6
        L = 0.9 + r.random() * 0.6
        base = Vector(trunk[-2 + (bi % 2)])
        pts = [tuple(base + Vector((math.cos(a) * L * t, math.sin(a) * L * t, t * (0.7 + r.random() * 0.4) + math.sin(t * 6) * 0.05))) for t in (0, 0.35, 0.7, 1.0)]
        parts.append(branch_tube('b%d' % bi, pts, [0.11, 0.08, 0.05, 0.03], 8)); tips.append(pts[-1])
    for o in parts: smooth(o)
    trunk_o = join(parts, 'olive_trunk'); keep(trunk_o)
    # листата: неравни купове около върховете на клоните
    leaves = []
    for (k, tp) in enumerate(tips + [(0, 0, 2.3), (0.4, 0.3, 2.1), (-0.5, -0.2, 2.2)]):
        for c in range(3):
            l = ico('lv', 0.45 + r.random() * 0.25, 3)
            q = coords(l); q *= 1 + noise3(q, 6, k * 3 + c)[:, None] * 0.25 + 0.1 * np.sin(q[:, 2:3] * 20)
            q[:, 2] *= 0.7
            q += np.array(tp) + np.array([(r.random() - 0.5) * 0.6, (r.random() - 0.5) * 0.6, 0.1 + r.random() * 0.25])
            set_coords(l, q); leaves.append(l)
    lv = join(leaves, 'olive_leaves'); decimate(lv, 0.6)
    for pz in lv.data.polygons: pz.use_smooth = False
    keep(lv)

def make_palm():
    r = random.Random(5); H = 6.0
    pts = [(math.sin(t * 1.4) * 0.35 * t, 0, t * H) for t in [i / 12 for i in range(13)]]
    tr = branch_tube('palm_trunk', pts, [0.26 - 0.1 * (i / 12) for i in range(13)], 12)
    # пръстени от стари листа по ствола
    p = coords(tr); p[:, 0] += 0; rings = (np.sin(p[:, 2] * 22) * 0.5 + 0.5) ** 3 * 0.025
    c = np.array([[math.sin((z / H) * 1.4) * 0.35 * (z / H), 0] for z in p[:, 2]])
    d = p[:, :2] - c; n = np.linalg.norm(d, axis=1, keepdims=True) + 1e-6
    p[:, :2] += d / n * rings[:, None]; set_coords(tr, p); smooth(tr); keep(tr)
    top = Vector(pts[-1])
    fronds = []
    for i in range(14):
        a = i / 14 * math.tau + r.random() * 0.2; up = 0.45 - (i % 3) * 0.3; L = 2.6 + r.random() * 0.8
        bm = bmesh.new(); prev = None
        for k in range(13):
            t = k / 12
            dirv = Vector((math.cos(a), math.sin(a), 0))
            pos = top + dirv * L * t + Vector((0, 0, up * L * t - 1.3 * (t ** 2) * L * 0.45))
            side = Vector((-math.sin(a), math.cos(a), 0))
            w = 0.38 * math.sin(math.pi * min(1, t * 1.15)) + 0.02
            droop = Vector((0, 0, -0.12 * w))
            l = bm.verts.new(pos + side * w + droop); m_ = bm.verts.new(pos + Vector((0, 0, 0.02))); rr = bm.verts.new(pos - side * w + droop)
            if prev:
                bm.faces.new((prev[0], prev[1], m_, l)); bm.faces.new((prev[1], prev[2], rr, m_))
            prev = (l, m_, rr)
        fronds.append(from_bm('fr', bm))
    f = join(fronds, 'palm_fronds')
    # назъбени листенца: нарязваме ръба
    p = coords(f); p[:, 2] += np.sin(p[:, 0] * 60 + p[:, 1] * 60) * 0.03; set_coords(f, p)
    keep(f)

# ───────── СКАЛИ ─────────
def make_rocks():
    for k in range(4):
        o = ico('rock%d' % k, 1.0, 4)
        p = coords(o)
        p *= (1 + noise3(p, 2.2, k * 5)[:, None] * 0.28 + noise3(p, 7, k * 3 + 1)[:, None] * 0.08)
        p[:, 2] *= 0.6 + k * 0.08; p[:, 0] *= 1 + 0.2 * (k % 2)
        # плоски цепнатини
        p[:, 2] = np.where(p[:, 2] < -0.25, -0.25 + (p[:, 2] + 0.25) * 0.2, p[:, 2])
        set_coords(o, p); decimate(o, 0.35)
        for pz in o.data.polygons: pz.use_smooth = False
        keep(o)

# ───────── СЪДОВЕ: стомна, делва, кошница, ведро ─────────
def lathe(name, prof, seg=32):
    bm = bmesh.new(); rows = []
    for (rr, zz) in prof:
        rows.append([bm.verts.new((math.cos(i / seg * math.tau) * rr, math.sin(i / seg * math.tau) * rr, zz)) for i in range(seg)])
    for j in range(len(rows) - 1):
        for i in range(seg):
            bm.faces.new((rows[j][i], rows[j][(i + 1) % seg], rows[j + 1][(i + 1) % seg], rows[j + 1][i]))
    bm.faces.new(rows[0][::-1])
    o = from_bm(name, bm); smooth(o); return o

def make_vessels():
    jar = lathe('jar', [(0.0, 0.0), (0.12, 0.0), (0.2, 0.08), (0.24, 0.22), (0.22, 0.38), (0.14, 0.5), (0.08, 0.56), (0.075, 0.64), (0.095, 0.66), (0.085, 0.68), (0.06, 0.66)])
    for sx in (-1, 1):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.06, minor_radius=0.012, major_segments=16, minor_segments=6)
        h = bpy.context.active_object; h.rotation_euler = (math.pi / 2, 0, 0); h.location = (sx * 0.12, 0, 0.55); h.scale = (0.7, 1, 1.2)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); smooth(h)
        jar = join([jar, h], 'jar')
    keep(jar)
    amph = lathe('amphora', [(0.0, 0.0), (0.03, 0.0), (0.12, 0.12), (0.2, 0.35), (0.19, 0.55), (0.12, 0.7), (0.07, 0.78), (0.065, 0.9), (0.08, 0.92), (0.05, 0.9)])
    keep(amph)
    bk = lathe('basket', [(0.0, 0.0), (0.18, 0.0), (0.22, 0.05), (0.25, 0.2), (0.26, 0.24), (0.24, 0.24)], 48)
    p = coords(bk); a = np.arctan2(p[:, 1], p[:, 0]); w = (np.sin(a * 48) * np.sin(p[:, 2] * 120)) * 0.006
    rr = np.sqrt(p[:, 0] ** 2 + p[:, 1] ** 2) + 1e-6; p[:, 0] += p[:, 0] / rr * w; p[:, 1] += p[:, 1] / rr * w; set_coords(bk, p)
    keep(bk)
    bu = lathe('bucket', [(0.0, 0.0), (0.12, 0.0), (0.13, 0.02), (0.165, 0.25), (0.17, 0.26), (0.16, 0.26)], 24)
    keep(bu)

# ───────── сглобяване ─────────

# ───────── ХОРА ОТ MAKEHUMAN (CC0): истински глави, ръце и стъпала ─────────
# Нужни са base.obj (github.com/makehumancommunity/makehuman, makehuman/data/3dobjs/base.obj)
# и targets.npz (пакетът makehuman от PyPI, makehuman/data/targets.npz). Двата са с лиценз CC0.
# Пътищата се дават с MH_BASE и MH_TARGETS; ако липсват, остават простите глави.
MH_BASE = os.environ.get('MH_BASE', '')
MH_TARGETS = os.environ.get('MH_TARGETS', '')

def mh_load():
    V, groups, cur = [], {}, None
    for l in open(MH_BASE):
        if l.startswith('v '): V.append([float(t) for t in l.split()[1:4]])
        elif l.startswith('g '): cur = l.split()[1]
        elif l.startswith('f '): groups.setdefault(cur, []).append([int(t.split('/')[0]) - 1 for t in l.split()[1:]])
    return np.array(V), groups

def mh_morph(V, T, gender, age, race=(('caucasian', 0.7), ('african', 0.15), ('asian', 0.15))):
    if age < 0.1875: ages = {'baby': (0.1875 - age) / 0.1875, 'child': age / 0.1875}
    elif age < 0.5: ages = {'child': (0.5 - age) / 0.3125, 'young': (age - 0.1875) / 0.3125}
    else: ages = {'young': 1 - (age - 0.5) * 2, 'old': (age - 0.5) * 2}
    V = V.copy()
    def add(name, w):
        k = 'targets/macrodetails/' + name
        if w <= 0 or k + '.index' not in T.files: return
        idx = T[k + '.index'].astype(np.int64)
        if len(idx): V[idx] += T[k + '.vector'].astype(np.float64) * 1e-3 * w
    for gname, gw in (('female', 1 - gender), ('male', gender)):
        for aname, aw in ages.items():
            add('universal-%s-%s-averagemuscle-averageweight' % (gname, aname), gw * aw)
            for rname, rw in race: add('%s-%s-%s' % (rname, gname, aname), rw * gw * aw)
    return V

def mh_joint(V, G, name):
    return V[np.unique(np.concatenate([np.array(f) for f in G[name]]))].mean(0)

def to_bl(P):  # MakeHuman (Y нагоре, лицето към +Z, дециметри) → Blender (Z нагоре, лицето към -Y)
    return np.stack([P[..., 0], -P[..., 2], P[..., 1]], -1)

def sub_mesh(name, V, faces, keep_v):
    fs = [f for f in faces if all(keep_v[i] for i in f)]
    used = sorted({i for f in fs for i in f}); remap = {o: n for n, o in enumerate(used)}
    return mesh_obj(name, V[used], [[remap[i] for i in f] for f in fs])

def mh_head(V0, G, T, name, gender, age, head_h):
    V = mh_morph(V0, T, gender, age)
    J = lambda n: mh_joint(V, G, n)
    top = V[np.unique(np.concatenate([np.array(f) for f in G['body']]))][:, 1].max()
    eye = (J('joint-l-eye') + J('joint-r-eye')) / 2
    # мащаб: височина от брадичката до темето
    body = np.unique(np.concatenate([np.array(f) for f in G['body']]))
    Bv = V[body]; front = Bv[(np.abs(Bv[:, 0]) < 0.3) & (Bv[:, 1] < eye[1]) & (Bv[:, 1] > J('joint-neck')[1])]
    chin_y = front[front[:, 2] > eye[2] - 0.2][:, 1].min() if len(front) else J('joint-jaw')[1]
    s = head_h / (top - chin_y)
    P = to_bl(V) * s
    neck = to_bl(J('joint-neck')) * s
    LIFT = 0.045  # шията е по-дълга от яката на дрехата
    P -= np.array([0, 0, neck[2] + 0.006 - LIFT])
    # центърът на черепа по дълбочина = 0 (по него са нагласени косата и кърпата)
    eyeb = to_bl(eye) * s - np.array([0, 0, neck[2] + 0.006 - LIFT])
    sk = P[body][(P[body][:, 2] > eyeb[2]) & (P[body][:, 2] < eyeb[2] + 0.04)]
    P[:, 1] -= (sk[:, 1].min() + sk[:, 1].max()) / 2
    eyeb = to_bl(eye) * s; eyeb[2] -= neck[2] + 0.006 - LIFT; eyeb[1] = 0
    keep_v = np.zeros(len(P), bool)
    keep_v[body] = (P[body][:, 2] > -0.02) & ~((P[body][:, 2] < 0.095) & (np.abs(P[body][:, 0]) > 0.065))
    h = sub_mesh(name, P, G['body'], keep_v); smooth(h)
    # очи: очните ябълки от помощната мрежа; ирисът е предната шапка
    whites, irises = [], []
    for side in ('l', 'r'):
        ev = np.unique(np.concatenate([np.array(f) for f in G['helper-%s-eye' % side]]))
        c = P[ev].mean(0); r = np.linalg.norm(P[ev] - c, axis=1).mean()
        kv = np.zeros(len(P), bool); kv[ev] = True
        w = sub_mesh(name + '_ew', P, G['helper-%s-eye' % side], kv)
        sd = w.modifiers.new('s', 'SUBSURF'); sd.levels = 2; apply_mods(w); smooth(w); whites.append(w)
        q = coords(w); d = (q - c) / np.linalg.norm(q - c, axis=1)[:, None]
        bm = bmesh.new(); bm.from_mesh(w.data); bm.verts.ensure_lookup_table()
        kill = [v for v in bm.verts if -(v.co - Vector(c)).normalized().y < 0.82]
        bmesh.ops.delete(bm, geom=kill, context='VERTS')
        for v in bm.verts: v.co = Vector(c) + (v.co - Vector(c)) * 1.012
        irises.append(from_bm(name + '_ei', bm))
    kk = {'head_m': 'm', 'head_f': 'f', 'head_c': 'c', 'head_o': 'o'}[name]
    keep(join(whites, 'eyes_%s_white' % kk)); ir = join(irises, 'eyes_%s_iris' % kk); smooth(ir); keep(ir)
    # вежди: дъги над очите, по повърхността на лицето
    brows = []
    for sx in (-1, 1):
        ec = [P[np.unique(np.concatenate([np.array(f) for f in G['helper-%s-eye' % sd_]]))].mean(0) for sd_ in ('l', 'r')]
        ex = max(abs(ec[0][0]), abs(ec[1][0])); ez = ec[0][2]
        bm = bmesh.new(); vs = []
        for i in range(9):
            t = i / 8; xx = sx * (ex - 0.018 + t * 0.036); zz = ez + 0.016 + math.sin(t * math.pi) * 0.004 - t * 0.003
            hit = raycast_y(h, xx, zz); yy = (hit.y - 0.0012) if hit else -0.1
            vs.append(bm.verts.new((xx, yy, zz + 0.0026))); vs.append(bm.verts.new((xx, yy - 0.0018, zz - 0.0026)))
        for i in range(8): bm.faces.new((vs[2 * i], vs[2 * i + 2], vs[2 * i + 3], vs[2 * i + 1]))
        brows.append(from_bm(name + '_brow', bm))
    keep(join(brows, 'eyes_%s_brows' % kk))
    keep(h)
    mouth = (to_bl(J('joint-mouth')) * s)[2] - (neck[2] + 0.006 - LIFT)
    return h, {'zc': eyeb[2] - 0.017, 'mouth': mouth, 's': s, 'V': V, 'P': P}

def mh_hand(V, G, s):
    J = lambda n: to_bl(mh_joint(V, G, n))
    P = to_bl(V)
    w, el = J('joint-l-hand'), J('joint-l-elbow')
    ax = (w - el) / np.linalg.norm(w - el)
    body = np.unique(np.concatenate([np.array(f) for f in G['body']]))
    kv = np.zeros(len(P), bool); kv[body] = (P[body][:, 0] > 0) & (((P[body] - w) @ ax) > -0.25) & (np.linalg.norm(P[body] - w, axis=1) < 2.6)
    a = J('joint-l-finger-3-4') - w; a /= np.linalg.norm(a)
    t = J('joint-l-finger-1-4') - w; t -= a * (t @ a); t /= np.linalg.norm(t)
    Ms = np.stack([a, t, np.cross(a, t)], 1)
    Mt = np.stack([np.array([0, 0, -1.0]), np.array([0, -1.0, 0]), np.array([-1.0, 0, 0])], 1)
    R = Mt @ Ms.T
    Q = ((P - w) @ R.T) * s
    o = sub_mesh('hand', Q, G['body'], kv); smooth(o)
    return keep(o)

def mh_foot(V, G, s):
    P = to_bl(V); an = to_bl(mh_joint(V, G, 'joint-l-ankle'))
    body = np.unique(np.concatenate([np.array(f) for f in G['body']]))
    kv = np.zeros(len(P), bool); kv[body] = (P[body][:, 0] > 0.5) & (P[body][:, 2] < an[2] + 0.35)
    Q = (P - np.array([an[0], 0, 0])) * s
    sel = Q[kv]; Q[:, 2] -= sel[:, 2].min() - 0.004; Q[:, 1] -= sel[:, 1].max() - 0.095
    o = sub_mesh('foot', Q, G['body'], kv); smooth(o)
    return keep(o)

def mh_people():
    V0, G = mh_load(); T = np.load(MH_TARGETS)
    hm, Lm = mh_head(V0, G, T, 'head_m', 1.0, 0.62, 0.232)
    ho, Lo = mh_head(V0, G, T, 'head_o', 1.0, 0.97, 0.228)
    hf, Lf = mh_head(V0, G, T, 'head_f', 0.0, 0.56, 0.218)
    hc, Lc = mh_head(V0, G, T, 'head_c', 0.55, 0.2, 0.25)
    make_hair(hm, 'm', Lm['zc']); make_hair(hf, 'f', Lf['zc']); make_hair(hc, 'c', Lc['zc'])
    make_beard(hm, 1.0, 'beard', Lm['zc'], Lm['mouth']); make_beard(ho, 2.2, 'beard_old', Lo['zc'], Lo['mouth'])
    make_mustache(hm, Lm['zc'], Lm['mouth']); make_mustache(ho, Lo['zc'], Lo['mouth'], 'mustache_old')
    mh_hand(Lm['V'], G, Lm['s'] * 0.97); mh_foot(Lm['V'], G, Lm['s'])

# ───────── ЦЕЛИ ХОРА ОТ MAKEHUMAN: тяло, дреха по формата на тялото, ръце, глава ─────────
# Всичко идва от едно и също тяло, затова няма празнини, а пропорциите са човешки.
# Имената са p_<вид>_<част>; вид: m (мъж), o (старец), f (жена), c (дете).
import json as _json
BODY_KINDS = {'m': (1.0, 0.62, 1.78), 'o': (1.0, 0.97, 1.72), 'f': (0.0, 0.56, 1.64), 'c': (0.55, 0.22, 1.34)}

def seg_dist(P, a, b):
    ab = b - a; t = np.clip(((P - a) @ ab) / max(ab @ ab, 1e-9), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * ab), axis=1)

def rot_to(u, v):  # матрица, която завърта посоката u към v
    u = u / np.linalg.norm(u); v = v / np.linalg.norm(v)
    ax = np.cross(u, v); s = np.linalg.norm(ax); c = u @ v
    if s < 1e-8: return np.eye(3)
    ax /= s; K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
    return np.eye(3) + K * s + K @ K * (1 - c)

def section_mesh(name, rings):  # rings: списък от (z, център xy, радиуси по ъгъл) → тръба
    if rings[0][0] > rings[-1][0]: rings = rings[::-1]  # отдолу нагоре, за да гледат нормалите навън
    n = len(rings[0][2]); verts, faces = [], []
    for (z, c, R) in rings:
        for i in range(n):
            a = 2 * math.pi * i / n
            verts.append((c[0] + math.sin(a) * R[i], c[1] - math.cos(a) * R[i], z))
    for j in range(len(rings) - 1):
        for i in range(n):
            a, b = j * n + i, j * n + (i + 1) % n
            faces.append((a, b, b + n, a + n))
    o = mesh_obj(name, verts, faces); smooth(o); return o

def radii(Q, c, n, fill=True):  # най-далечната точка на тялото във всяка посока
    d = Q[:, :2] - c; ang = np.mod(np.arctan2(d[:, 0], -d[:, 1]), 2 * math.pi); r = np.linalg.norm(d, axis=1)
    bins = (ang / (2 * math.pi) * n).astype(int) % n
    R = np.zeros(n); np.maximum.at(R, bins, r)
    if fill:
        for _ in range(3):  # запълваме празните посоки и вдлъбнатините (между краката)
            R = np.maximum(R, (np.roll(R, 1) + np.roll(R, -1)) * 0.5 * 0.985)
    return R

def put_props(o, **kw):
    for k, v in kw.items(): o[k] = _json.dumps(v)

def gl(p):  # Blender → glTF координати
    return [round(float(p[0]), 4), round(float(p[2]), 4), round(float(-p[1]), 4)]

def mh_body(V0, G, T, K):
    gender, age, height = BODY_KINDS[K]
    V = mh_morph(V0, T, gender, age)
    Jm = lambda n: to_bl(mh_joint(V, G, n))
    body = np.unique(np.concatenate([np.array(f) for f in G['body']]))
    P = to_bl(V)
    ground = Jm('joint-ground')[2]; top = P[body][:, 2].max(); s = height / (top - ground)
    P = (P - np.array([0, 0, ground])) * s
    J = lambda n: (Jm(n) - np.array([0, 0, ground])) * s
    j = {n: J('joint-' + n) for n in ['pelvis', 'spine-3', 'spine-1', 'neck', 'head', 'head-2', 'l-clavicle', 'l-shoulder', 'l-elbow', 'l-hand',
                                       'l-finger-3-4', 'l-finger-1-4', 'l-finger-5-4', 'l-upper-leg', 'l-knee', 'l-ankle', 'l-foot-2',
                                       'r-clavicle', 'r-shoulder', 'r-elbow', 'r-hand', 'r-finger-3-4', 'r-finger-1-4', 'r-finger-5-4', 'r-upper-leg', 'r-knee', 'r-ankle', 'r-foot-2',
                                       'l-eye', 'r-eye', 'mouth', 'jaw']}
    segs = {'trunk': [('pelvis', 'spine-3'), ('spine-3', 'spine-1'), ('spine-1', 'neck'), ('l-clavicle', 'l-shoulder'), ('r-clavicle', 'r-shoulder'), ('l-upper-leg', 'pelvis'), ('r-upper-leg', 'pelvis')],
            'head': [('neck', 'head'), ('head', 'head-2')]}
    for sd in 'lr':
        segs['arm_' + sd] = [(sd + '-shoulder', sd + '-elbow'), (sd + '-elbow', sd + '-hand')]
        segs['hand_' + sd] = [(sd + '-hand', sd + '-finger-3-4'), (sd + '-hand', sd + '-finger-1-4'), (sd + '-hand', sd + '-finger-5-4')]
        segs['leg_' + sd] = [(sd + '-upper-leg', sd + '-knee'), (sd + '-knee', sd + '-ankle')]
        segs['foot_' + sd] = [(sd + '-ankle', sd + '-foot-2')]
    names = list(segs); D = np.full((len(names), len(body)), 9.0)
    for i, nm in enumerate(names):
        for a, b in segs[nm]: D[i] = np.minimum(D[i], seg_dist(P[body], j[a], j[b]))
    lab = np.array(names)[D.argmin(0)]
    L = {nm: body[lab == nm] for nm in names}
    props = {}
    pre = 'p_%s_' % K
    # ── ръце: завъртат се надолу около рамото ──
    zn = j['neck'][2]
    arms = {}
    for sd in 'lr':
        sh = j[sd + '-shoulder']; wr = j[sd + '-hand']
        R3 = rot_to(wr - sh, np.array([0, 0, -1.0]))
        idx = np.concatenate([L['arm_' + sd], L['hand_' + sd]])
        A = (P[idx] - sh) @ R3.T
        AP = np.zeros_like(P); AP[idx] = A
        wz = ((wr - sh) @ R3.T)[2]
        # ръкав: по формата на ръката, по-широк към китката
        armv = (P[L['arm_' + sd]] - sh) @ R3.T
        armv = armv[np.linalg.norm(armv[:, :2], axis=1) < 0.075]
        rings = []; zs = np.linspace(0.035, wz + 0.035, 16)
        for z in zs:
            band = armv[np.abs(armv[:, 2] - z) < 0.03]
            c = np.array([0.0, 0.0]) if len(band) < 5 else band[:, :2].mean(0)
            Rr = radii(band, c, 20) if len(band) >= 5 else np.full(20, 0.05)
            t = (0.035 - z) / (0.035 - wz)
            rings.append((z, c, Rr + 0.012 + 0.03 * t ** 1.5))
        sl = section_mesh(pre + 'sleeve_' + sd, rings); keep(sl)
        # длан с китката (кожа)
        kv = np.zeros(len(P), bool); kv[L['hand_' + sd]] = True
        fore = L['arm_' + sd]; kv[fore[A[:len(fore)][:, 2] < wz + 0.06]] = True
        h = sub_mesh(pre + 'hand_' + sd, AP, G['body'], kv); smooth(h); keep(h)
        props['shoulder_' + sd] = gl(sh)
    # ── дрехата: напречни сечения на тялото (без ръцете), от глезена до шията ──
    cl = np.concatenate([L['trunk'], L['leg_l'], L['leg_r'], L['head']])
    Q = P[cl]
    z_hem = j['l-ankle'][2] + 0.035; z_hip = j['l-upper-leg'][2]; z_w = (j['spine-3'][2] + j['spine-1'][2]) / 2
    z_top = zn + 0.01
    zs = list(np.arange(z_hem, z_top, 0.018)) + [z_top]
    hipband = Q[np.abs(Q[:, 2] - z_hip) < 0.03]
    hc = hipband[:, :2].mean(0); hipR = radii(hipband, hc, 64)
    rings = []
    for z in zs:
        band = Q[np.abs(Q[:, 2] - z) < 0.022]
        if z > zn - 0.05: band = band[np.linalg.norm(band[:, :2] - band[:, :2].mean(0), axis=1) < 0.25]
        c = band[:, :2].mean(0) if len(band) > 8 else hc
        R = radii(band, c, 64) if len(band) > 8 else hipR
        if z < z_hip:  # пола: пада свободно и се разширява към подгъва
            t = (z_hip - z) / (z_hip - z_hem); c = hc
            ang = np.arange(64) / 64 * 2 * math.pi
            folds = 1 + (0.03 * np.sin(ang * 9 + z * 4) + 0.018 * np.sin(ang * 4 + 1)) * t
            R = np.maximum(R, hipR * (1 + 0.28 * t)) * folds
        marg = 0.006 if z > zn - 0.03 else (0.03 if z > z_hip else 0.018)
        if z > z_hip: R = np.convolve(np.concatenate([R[-3:], R, R[:3]]), np.ones(7) / 7, 'valid')  # без релефа на мускулите
        rings.append((z, c, R + marg))
    iw = int(np.argmin([abs(r[0] - z_w) for r in rings]))
    robe = section_mesh(pre + 'robe', rings[:iw + 1]); keep(robe)
    torso = section_mesh(pre + 'torso', rings[iw:]); keep(torso)
    wr = rings[iw]; props['waist'] = [round(float(wr[0]), 4), round(float(wr[2].max()), 4)]
    # ── стъпала (кожа) и подметки ──
    kv = np.zeros(len(P), bool); kv[np.concatenate([L['foot_l'], L['foot_r']])] = True
    for sd in 'lr':
        lg = L['leg_' + sd]; kv[lg[P[lg][:, 2] < j[sd + '-ankle'][2] + 0.03]] = True
    FP = P.copy()  # краката в основната поза са разкрачени: стъпалата отиват под дрехата
    for sd in 'lr':
        fi = np.concatenate([L['foot_' + sd], L['leg_' + sd]]); ax_ = j[sd + '-ankle'][0]
        FP[fi, 0] -= ax_ - np.sign(ax_) * 0.095
    ft = sub_mesh(pre + 'feet', FP, G['body'], kv); smooth(ft); keep(ft)
    soles = []
    for sd in 'lr':
        fv = FP[np.concatenate([L['foot_' + sd]])]
        bpy.ops.mesh.primitive_cube_add(size=1); so = bpy.context.active_object
        mn, mx = fv.min(0), fv.max(0)
        so.scale = (mx[0] - mn[0] + 0.012, mx[1] - mn[1] + 0.014, 0.012); so.location = ((mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, 0.004)
        bpy.ops.object.transform_apply(location=True, scale=True)
        bv = so.modifiers.new('b', 'BEVEL'); bv.width = 0.01; bv.segments = 3; apply_mods(so); soles.append(so)
    keep(join(soles, pre + 'sole'))
    # ── глава: от основата на шията; центърът на черепа по дълбочина е 0 ──
    eye = (j['l-eye'] + j['r-eye']) / 2
    hv = L['head']
    sk = P[hv][(P[hv][:, 2] > eye[2]) & (P[hv][:, 2] < eye[2] + 0.04)]
    cy = (sk[:, 1].min() + sk[:, 1].max()) / 2
    piv = np.array([0.0, cy, zn])
    HP = P - piv
    kv = np.zeros(len(P), bool); kv[hv] = HP[hv][:, 2] > -0.035
    head = sub_mesh(pre + 'head', HP, G['body'], kv); smooth(head); keep(head)
    props['head'] = gl(piv)
    whites, irises = [], []
    for side in ('l', 'r'):
        ev = np.unique(np.concatenate([np.array(f) for f in G['helper-%s-eye' % side]]))
        c = HP[ev].mean(0)
        kv2 = np.zeros(len(P), bool); kv2[ev] = True
        w = sub_mesh(pre + 'ew', HP, G['helper-%s-eye' % side], kv2)
        sd_ = w.modifiers.new('s', 'SUBSURF'); sd_.levels = 2; apply_mods(w); smooth(w); whites.append(w)
        bm = bmesh.new(); bm.from_mesh(w.data); bm.verts.ensure_lookup_table()
        kill = [v for v in bm.verts if -(v.co - Vector(c)).normalized().y < 0.82]
        bmesh.ops.delete(bm, geom=kill, context='VERTS')
        for v in bm.verts: v.co = Vector(c) + (v.co - Vector(c)) * 1.012
        irises.append(from_bm(pre + 'ei', bm))
    keep(join(whites, pre + 'eyew')); ir = join(irises, pre + 'eyei'); smooth(ir); keep(ir)
    ez = (eye - piv)[2]; ex = abs((j['l-eye'] - piv)[0])
    brows = []
    for sx in (-1, 1):
        bm = bmesh.new(); vs = []
        for i in range(9):
            t = i / 8; xx = sx * (ex - 0.018 + t * 0.036); zz = ez + 0.016 + math.sin(t * math.pi) * 0.004 - t * 0.003
            hit = raycast_y(head, xx, zz); yy = (hit.y - 0.0012) if hit else -0.1
            vs.append(bm.verts.new((xx, yy, zz + 0.0026))); vs.append(bm.verts.new((xx, yy - 0.0018, zz - 0.0026)))
        for i in range(8): bm.faces.new((vs[2 * i], vs[2 * i + 2], vs[2 * i + 3], vs[2 * i + 1]))
        brows.append(from_bm(pre + 'brow', bm))
    keep(join(brows, pre + 'brows'))
    zc = ez - 0.017; mouth = (j['mouth'] - piv)[2]
    make_hair(head, 'f' if K == 'f' else 'm', zc, pre + 'hair')
    if K in ('m', 'o'):
        make_beard(head, 1.0 if K == 'm' else 2.2, pre + 'beard', zc, mouth)
        make_mustache(head, zc, mouth, pre + 'must')
    # кърпа / було, нагласени по главата
    hv2 = HP[hv][HP[hv][:, 2] > ez - 0.01]
    cz = ez + 0.012
    Rh = np.array([np.abs(hv2[:, 0]).max() + 0.024, (hv2[:, 1].max() - hv2[:, 1].min()) / 2 + 0.026, hv2[:, 2].max() - cz + 0.024])
    make_hood2(pre + ('veil' if K == 'f' else 'hood'), 'f' if K == 'f' else 'm', cz, Rh)
    if K != 'f': make_band2(pre + 'band', cz, Rh)
    put_props(robe, **props)
    return props

def make_hood2(name, kind, cz, R):
    o = uv_sphere(name, 1.0, 56, 36); p = coords(o)
    x, y, z = p[:, 0] * R[0], p[:, 1] * R[1], p[:, 2] * R[2]
    lowk = np.clip(-p[:, 2], 0, 1)
    x *= 1 + lowk * (1.9 if kind == 'f' else 1.4); y = np.where(y > 0, y * (1 + lowk * 1.2), y * (1 + lowk * 0.4))
    z = np.where(p[:, 2] < 0, z * (2.2 if kind == 'f' else 1.6), z)
    ang = np.arctan2(p[:, 0], p[:, 1]); fold = (np.sin(ang * 11) * 0.006 + np.sin(ang * 5 + 1) * 0.004) * lowk
    x += np.sin(ang) * fold; y += np.cos(ang) * fold
    set_coords(o, np.stack([x, y, z + cz], 1))
    bm = bmesh.new(); bm.from_mesh(o.data)
    kill = [v for v in bm.verts if v.co.y < -0.02 and abs(v.co.x) < R[0] * (0.85 if kind == 'm' else 0.82) and v.co.z < cz + R[2] * 0.48]
    kill += [v for v in bm.verts if v.co.y < -0.05 and v.co.z < cz - 0.075]
    bmesh.ops.delete(bm, geom=list(set(kill)), context='VERTS')
    bm.to_mesh(o.data); bm.free(); o.data.update(); smooth(o)
    sol = o.modifiers.new('t', 'SOLIDIFY'); sol.thickness = 0.004; apply_mods(o)
    return keep(o)

def make_band2(name, cz, R):
    bpy.ops.mesh.primitive_torus_add(major_radius=1, minor_radius=0.12, major_segments=48, minor_segments=8)
    o = bpy.context.active_object; o.name = name
    p = coords(o); p[:, 0] *= R[0] + 0.004; p[:, 1] *= R[1] + 0.004; p[:, 2] = p[:, 2] * 0.09 + cz + R[2] * 0.48
    set_coords(o, p); smooth(o); return keep(o)

def mh_bodies():
    V0, G = mh_load(); T = np.load(MH_TARGETS)
    for K in BODY_KINDS: mh_body(V0, G, T, K)

def main():
    reset()
    MH = MH_BASE and MH_TARGETS and os.path.exists(MH_BASE) and os.path.exists(MH_TARGETS)
    if MH:
        mh_bodies()
    else:
        hm = make_head('head_m', 'm'); make_eyes(hm, 'eyes_m', 'm')
        hf = make_head('head_f', 'f'); make_eyes(hf, 'eyes_f', 'f')
        hc = make_head('head_c', 'c'); make_eyes(hc, 'eyes_c', 'c')
        make_hair(hm, 'm'); make_hair(hf, 'f'); h2 = make_hair(hc, 'c'); h2.name = 'hair_c'
        make_beard(hm, 1.0, 'beard'); make_beard(hm, 2.2, 'beard_old'); make_mustache(hm)
    if not MH:
        make_hood('hood_m', 'm'); make_hood('veil_f', 'f'); make_band()
        make_hand(); make_foot()
        make_torso('m'); make_torso('f')
        make_robe(); make_sleeve()
    make_olive(); make_palm(); make_rocks(); make_vessels()
    # всичко без родители, с приложени трансформации
    bpy.ops.object.select_all(action='DESELECT')
    names = []
    for o in EXPORT:
        if o.name not in bpy.data.objects: continue
        o.select_set(True); names.append(o.name)
        o.data.materials.clear()
    bpy.context.view_layer.objects.active = EXPORT[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_format='GLB', export_apply=True, export_materials='NONE', export_normals=True, export_texcoords=True, export_yup=True, export_extras=True)
    print('EXPORTED', len(names), 'objects:', ', '.join(sorted(names)))
    tris = 0
    for o in EXPORT:
        if o.name in bpy.data.objects: tris += sum(len(pz.vertices) - 2 for pz in o.data.polygons)
    print('triangles total', tris, 'size', os.path.getsize(OUT))
    # Сайтът не сервира .glb, затова записваме и вграден glTF (JSON с base64 буфер)
    import json, struct, base64
    b = open(OUT, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl])
    bl = struct.unpack('<I', b[20 + jl:24 + jl])[0]; data = b[28 + jl:28 + jl + bl]
    j['buffers'][0]['uri'] = 'data:application/octet-stream;base64,' + base64.b64encode(data).decode()
    with open(OUT[:-4] + '.json', 'w') as f: f.write(json.dumps(j, separators=(',', ':')))

main()
