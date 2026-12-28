#!/usr/bin/env python3
"""Builds the Gothic modular kit and exports one FBX per module plus manifest.json.

    python build_kit.py                       (with the bpy package from PyPI)
    blender -b --factory-startup -P build_kit.py

Conventions: metres, Z up, 4 m grid, 5 m storeys, walls run along X and are centred on the grid line,
pivots at floor level. UVs are in metres (1 UV unit = 1 m), so tiling is set once per material.
Every visual shell is closed. Collision hulls are named UCX_<mesh>_NN and are convex.
"""
import json, math
from pathlib import Path

import bpy
import bmesh  # must follow bpy, which registers it
from mathutils import Matrix, Vector

OUT = Path(__file__).resolve().parent.parent / "Mansion" / "Export"
WALL, TRIM, FLOOR, WOOD, IRON, GOLD, GLASS, PLASTER, SLATE, WAX, CARPET = MATERIALS = [
    "M_Stone_Wall", "M_Stone_Trim", "M_Stone_Floor", "M_Wood_Dark", "M_Iron_Aged",
    "M_Gold_Antique", "M_Glass_Dusty", "M_Plaster", "M_Slate_Roof", "M_Candle_Wax", "M_Carpet_Runner"]
STOREY, THICK, SLAB = 5.0, 0.4, 0.3
SPRING = 2.2                                  # height at which vaults start


class Mod:
    """Collects closed shells and collision hulls for one module."""

    def __init__(self):
        self.verts, self.faces, self.mats, self.hulls = [], [], [], []

    def add(self, verts, faces, mat, xf=None):
        base = len(self.verts)
        self.verts += [(xf @ Vector(v)) if xf else Vector(v) for v in verts]
        self.faces += [[i + base for i in f] for f in faces]
        self.mats += [mat] * len(faces)

    def box(self, lo, hi, mat, collide=False, xf=None):
        (a, b, c), (d, e, f) = lo, hi
        v = [(x, y, z) for x in (a, d) for y in (b, e) for z in (c, f)]
        self.add(v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat, xf)
        if collide:
            self.hull(v, xf)

    def hull(self, pts, xf=None):
        self.hulls.append([(xf @ Vector(p)) if xf else Vector(p) for p in pts])

    def extrude(self, polys, y0, y1, mat, xf=None):
        """Extrudes 2D (x, z) polygons that share exact vertices into one closed shell."""
        index, pts, faces, edges = {}, [], [], {}
        for poly in polys:
            ids = []
            for p in poly:
                k = (round(p[0], 5), round(p[1], 5))
                if k not in index:
                    index[k] = len(pts)
                    pts.append(p)
                if not ids or ids[-1] != index[k]:
                    ids.append(index[k])
            if ids[0] == ids[-1]:
                ids.pop()
            if len(ids) < 3:
                continue
            faces.append(ids)
            for a, b in zip(ids, ids[1:] + ids[:1]):
                edges.setdefault(frozenset((a, b)), []).append((a, b))
        n = len(pts)
        out = [list(f) for f in faces] + [[i + n for i in reversed(f)] for f in faces]
        out += [[a, a + n, b + n, b] for uses in edges.values() if len(uses) == 1 for a, b in uses]
        self.add([(x, y0, z) for x, z in pts] + [(x, y1, z) for x, z in pts], out, mat, xf)

    def lathe(self, profile, mat, at=(0, 0, 0), sides=16):
        """Revolves (radius, z) points around a vertical axis. Radii must be above zero."""
        v = [(at[0] + r * math.cos(2 * math.pi * i / sides), at[1] + r * math.sin(2 * math.pi * i / sides), at[2] + z)
             for r, z in profile for i in range(sides)]
        f = [[j * sides + i, j * sides + (i + 1) % sides, (j + 1) * sides + (i + 1) % sides, (j + 1) * sides + i]
             for j in range(len(profile) - 1) for i in range(sides)]
        f += [list(range(sides))[::-1], [(len(profile) - 1) * sides + i for i in range(sides)]]
        self.add(v, f, mat)

    def bar(self, a, b, r, mat, sides=8):
        """Round bar between two points."""
        a, b = Vector(a), Vector(b)
        xf = Matrix.Translation(a) @ (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
        n = (b - a).length
        v = [(r * math.cos(2 * math.pi * i / sides), r * math.sin(2 * math.pi * i / sides), z)
             for z in (0, n) for i in range(sides)]
        f = [[i, (i + 1) % sides, (i + 1) % sides + sides, i + sides] for i in range(sides)]
        self.add(v, f + [list(range(sides))[::-1], list(range(sides, 2 * sides))], mat, xf)

    def ring(self, c, r0, r1, y0, y1, mat, n=28):
        """Flat circular ring in the XZ plane."""
        p = lambda r, i: (c[0] + r * math.cos(2 * math.pi * i / n), c[1] + r * math.sin(2 * math.pi * i / n))
        self.extrude([[p(r0, i), p(r1, i), p(r1, i + 1), p(r0, i + 1)] for i in range(n)], y0, y1, mat)


# ---------------------------------------------------------------- arches

def arch(a, spring, r, n=12, grow=0.0):
    """Pointed arch from left to right: half width a, arc radius r > a. grow offsets it outward."""
    cx, r2 = r - a, r + grow
    end = math.acos(-cx / r2)                 # angle at which the left arc meets the centre line
    left = [(cx + r2 * math.cos(math.pi + (end - math.pi) * i / n),
             spring + r2 * math.sin(math.pi + (end - math.pi) * i / n)) for i in range(n + 1)]
    left[-1] = (0.0, left[-1][1])
    return left + [(-x, z) for x, z in left[-2::-1]]


def wall_opening(m, width, a, spring, r, sill=0.0):
    """Wall with a pointed opening, plinth and collision."""
    pts, w, h, t = arch(a, spring, r), width / 2, STOREY, THICK / 2
    polys = [[(-w, 0), (-a, 0)] + ([(-a, sill)] if sill else []) + [(-a, spring), (-a, h), (-w, h)]]
    polys.append([(-x, z) for x, z in reversed(polys[0])])
    polys += [[p, q, (q[0], h), (p[0], h)] for p, q in zip(pts, pts[1:])]
    if sill:
        polys += [[(p[0], 0), (q[0], 0), (q[0], sill), (p[0], sill)] for p, q in zip(pts, pts[1:])]
    m.extrude(polys, -t, t, WALL)
    e = 0.05
    for s in (-1, 1):
        x0, x1 = sorted((s * w, s * (0 if sill else a + 0.2)))
        for y in (-1, 1):
            y0, y1 = sorted((y * t, y * (t + e)))
            m.box((x0, y0, 0), (x1, y1, 0.45), TRIM)
        x0, x1 = sorted((s * w, s * a))
        m.hull([(x, y, z) for x in (x0, x1) for y in (-t, t) for z in (0, h)])
    if sill:
        m.hull([(x, y, z) for x in (-a, a) for y in (-t, t) for z in (0, sill)])
    # The arch head is not convex, so it is covered by a few hulls that follow the curve.
    step = 4
    for i in range(0, len(pts) - 1, step):
        p, q = pts[i], pts[i + step]
        m.hull([(x, y, z) for x, z in (p, q, (q[0], h), (p[0], h)) for y in (-t, t)])


def moulding(m, a, spring, r, sill=0.0, mat=TRIM):
    """Two-step moulded surround that lines the opening."""
    t = THICK / 2
    for g0, g1, out in ((-0.03, 0.12, 0.10), (0.10, 0.24, 0.06)):
        inner = [(-a - g0, sill)] + arch(a, spring, r, grow=g0) + [(a + g0, sill)]
        outer = [(-a - g1, sill)] + arch(a, spring, r, grow=g1) + [(a + g1, sill)]
        m.extrude([[inner[i], inner[i + 1], outer[i + 1], outer[i]] for i in range(len(inner) - 1)],
                  -t - out, t + out, mat)


DOOR = (0.8, 2.1, 1.6)                        # half width, spring height, arc radius
PORTAL = (1.6, 2.3, 2.0)
ARCHWAY = (1.4, 2.2, 1.8)
WINDOW = (0.8, 2.7, 1.6)
SILL = 1.1


def top_at(spec, x):
    a, spring, r = spec
    return spring + math.sqrt(max(0, r * r - (-abs(x) + a - r) ** 2))


# ---------------------------------------------------------------- walls

def wall(width):
    m = Mod()
    t = THICK / 2
    m.box((-width / 2, -t, 0), (width / 2, t, STOREY), WALL, True)
    for y in (-1, 1):
        y0, y1 = sorted((y * t, y * (t + 0.05)))
        m.box((-width / 2, y0, 0), (width / 2, y1, 0.45), TRIM)
    return m


def wall_with(spec, width, sill=0.0):
    m = Mod()
    wall_opening(m, width, *spec, sill)
    moulding(m, *spec, sill)
    return m


def wall_window():
    m = wall_with(WINDOW, 4, SILL)
    a, spring, r = WINDOW
    t = THICK / 2
    m.box((-a - 0.3, -t - 0.16, SILL - 0.12), (a + 0.3, t + 0.16, SILL + 0.02), TRIM)
    d = 0.06                                  # tracery half depth
    m.box((-0.05, -d, SILL), (0.05, d, spring + 0.1), TRIM)
    for s in (-1, 1):
        inner = [(x + s * a / 2, z) for x, z in arch(a / 2, spring - 0.1, a * 0.62, 8, -0.05)]
        outer = [(x + s * a / 2, z) for x, z in arch(a / 2, spring - 0.1, a * 0.62, 8, 0.03)]
        m.extrude([[inner[i], inner[i + 1], outer[i + 1], outer[i]] for i in range(len(inner) - 1)], -d, d, TRIM)
    c = (0, spring + 0.72)
    m.ring(c, 0.27, 0.34, -d, d, TRIM)
    for i in range(4):
        q = math.pi / 4 + i * math.pi / 2
        m.ring((c[0] + 0.14 * math.cos(q), c[1] + 0.14 * math.sin(q)), 0.10, 0.135, -d * 0.8, d * 0.8, TRIM, 16)
    pane = [(-a, SILL)] + arch(a, spring, r) + [(a, SILL)]
    m.extrude([pane], -0.006, 0.006, GLASS)
    z = SILL + 0.35
    while z < spring:
        m.box((-a, -0.015, z - 0.012), (a, 0.015, z + 0.012), IRON)
        z += 0.35
    for x in (-0.6, -0.4, -0.2, 0.2, 0.4, 0.6):
        m.box((x - 0.008, -0.012, SILL), (x + 0.008, 0.012, spring), IRON)
    m.hull([(x, y, z) for x, z in pane[::3] + [pane[-1]] for y in (-0.05, 0.05)])
    return m


def door_leaf(spec, half=0):
    """Plank door hung on its pivot. half: 0 single leaf, -1 left leaf, 1 right leaf of a pair."""
    m, (a, spring, r) = Mod(), spec
    gap = 0.045                               # clears the moulding, which projects 0.03 into the opening
    lo, hi = {0: (-a + gap, a - gap), -1: (-a + gap, -0.005), 1: (0.005, a - gap)}[half]
    top = lambda x: top_at(spec, x) - gap * 1.6
    off = -hi if half == 1 else -lo           # hinge line at x = 0
    planks = round((hi - lo) / 0.19)

    def strip(x0, x1, y0, y1, mat, lift=0.0):
        xs = [x0 + (x1 - x0) * i / 4 for i in range(5)]
        m.extrude([[(p + off, 0.02), (q + off, 0.02), (q + off, top(q) - lift), (p + off, top(p) - lift)]
                   for p, q in zip(xs, xs[1:])], y0, y1, mat)

    w = (hi - lo) / planks
    for i in range(planks):
        strip(lo + i * w + 0.004, lo + (i + 1) * w - 0.004, -0.04, 0.04, WOOD)
    for i in range(planks * 2):               # thin core closes the gaps between planks
        strip(lo + i * w / 2, lo + (i + 1) * w / 2, -0.02, 0.02, WOOD, 0.01)
    side = -1 if half == 1 else 1
    span = hi - lo
    for z in (0.45, 1.25, 2.05):
        x0, x1 = sorted((side * 0.01, side * span * 0.86))
        m.box((x0, -0.052, z - 0.045), (x1, 0.052, z + 0.045), IRON)
        for i in range(planks):
            for y in (-0.052, 0.052):
                x = side * (i + 0.5) * w
                if abs(x) < span * 0.84:
                    m.box((x - 0.018, min(y, y * 1.3), z - 0.018), (x + 0.018, max(y, y * 1.3), z + 0.018), IRON)
    hx = side * (span - 0.12)
    for y in (-0.075, 0.075):
        m.ring((hx, 1.02), 0.055, 0.075, y - 0.01, y + 0.01, IRON, 20)
        m.box((hx - 0.03, min(y, 0), 1.08), (hx + 0.03, max(y, 0), 1.14), IRON)
    xs = [lo + span * i / 6 for i in range(7)]
    if half == 0:                             # apex is inside the leaf, so split there to stay convex
        xs = [lo, lo / 2, 0, hi / 2, hi]
    shape = [(xs[0] + off, 0.02), (xs[-1] + off, 0.02)] + [(x + off, top(x)) for x in xs]
    m.hull([(x, y, z) for x, z in shape for y in (-0.05, 0.05)])
    return m


# ---------------------------------------------------------------- structure

def column(height, spread=1.0):
    m = Mod()
    s = spread
    m.box((-0.32 * s, -0.32 * s, 0), (0.32 * s, 0.32 * s, 0.18), TRIM)
    m.lathe([(0.31 * s, 0.18), (0.33 * s, 0.22), (0.33 * s, 0.27), (0.27 * s, 0.32), (0.27 * s, 0.36), (0.30 * s, 0.40), (0.24 * s, 0.46)], TRIM, sides=24)
    m.lathe([(0.17 * s, 0.4), (0.17 * s, height - 0.4)], TRIM, sides=20)
    for i in range(8):
        q = math.pi / 8 + i * math.pi / 4
        m.lathe([(0.055 * s, 0.4), (0.055 * s, height - 0.36)], TRIM, (0.18 * s * math.cos(q), 0.18 * s * math.sin(q), 0), 10)
    m.lathe([(0.21 * s, height - 0.42), (0.25 * s, height - 0.38), (0.22 * s, height - 0.34), (0.23 * s, height - 0.26),
             (0.32 * s, height - 0.12), (0.34 * s, height - 0.10)], TRIM, sides=24)
    m.box((-0.34 * s, -0.34 * s, height - 0.1), (0.34 * s, 0.34 * s, height), TRIM)
    m.hull([(x, y, z) for x in (-0.32 * s, 0.32 * s) for y in (-0.32 * s, 0.32 * s) for z in (0, height)])
    return m


def floor(w, d):
    m = Mod()
    m.box((-w / 2, -d / 2, -SLAB), (w / 2, d / 2, 0), FLOOR, True)
    return m


def floor_stairwell():
    """4 x 4 slab with a 2.6 m square hole in its -X -Y corner for the spiral stair or ladder."""
    m = Mod()
    m.box((0.6, -2, -SLAB), (2, 2, 0), FLOOR, True)
    m.box((-2, 0.6, -SLAB), (0.6, 2, 0), FLOOR, True)
    return m


def vault(size, rise):
    """Quadripartite rib vault: two pointed barrels that intersect, ribs on groins and edges."""
    m, a, n = Mod(), size / 2, 24
    r = a * 1.1
    peak = math.sqrt(r * r - (r - a) ** 2)
    f = lambda t: SPRING + rise * math.sqrt(max(0, r * r - (-abs(t) + a - r) ** 2)) / peak
    # Sample tightly near the walls, where the curve is steepest.
    ts = [a * math.sin(math.pi / 2 * (i / (n // 2) - 1)) for i in range(n + 1)]
    top = STOREY - SLAB
    v = [(x, y, max(f(x), f(y))) for y in ts for x in ts] + [(x, y, top) for y in ts for x in ts]
    k, g = n + 1, (n + 1) ** 2
    faces = []
    for j in range(n):
        for i in range(n):
            q = [j * k + i, j * k + i + 1, (j + 1) * k + i + 1, (j + 1) * k + i]
            # Split along the groin so the crease stays crisp.
            faces += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] if (i < n // 2) == (j < n // 2) else [[q[0], q[1], q[3]], [q[1], q[2], q[3]]]
            faces.append([p + g for p in q])
    rim = [i for i in range(k)] + [i * k + n for i in range(1, k)] + [n * k + i for i in range(n - 1, -1, -1)] + [i * k for i in range(n - 1, 0, -1)]
    faces += [[p, q, q + g, p + g] for p, q in zip(rim, rim[1:] + rim[:1])]
    m.add(v, faces, PLASTER)
    for ang, stretch, off in ((45, math.sqrt(2), 0), (-45, math.sqrt(2), 0), (0, 1, a - 0.2), (0, 1, 0.2 - a), (90, 1, a - 0.2), (90, 1, 0.2 - a)):
        xf = Matrix.Rotation(math.radians(ang), 4, "Z") @ Matrix.Translation((0, off, 0))
        for half, drop in ((0.10, 0.07), (0.05, 0.14)):
            m.extrude([[(p * stretch, f(p) - drop), (q * stretch, f(q) - drop), (q * stretch, f(q) + 0.05), (p * stretch, f(p) + 0.05)]
                       for p, q in zip(ts, ts[1:])], -half, half, TRIM, xf)
    m.lathe([(0.05, -0.30), (0.13, -0.25), (0.2, -0.14), (0.2, 0.0)], GOLD, (0, 0, SPRING + rise))
    m.hull([(x, y, z) for x in (-a, a) for y in (-a, a) for z in (SPRING + rise - 0.05, top)])
    return m


def stair_grand():
    """4 m wide, 25 steps of 0.2 x 0.3 m. Starts at the pivot and climbs along +Y."""
    m = Mod()
    for i in range(25):
        y, z = i * 0.3, (i + 1) * 0.2
        m.box((-1.8, y, max(0, z - 0.75)), (1.8, y + 0.32 if i < 24 else y + 0.3, z), TRIM)
        m.box((-1.0, y - 0.012, z - 0.19), (1.0, y + 0.3, z + 0.012), CARPET)
    for s in (-1, 1):
        x0, x1 = sorted((s * 1.8, s * 2.0))
        side = [(0, 0), (1.05, 0), (7.5, 4.3), (7.5, 5.15), (0, 0.15)]
        xf = Matrix(((0, 1, 0, 0), (1, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
        m.extrude([side], x0, x1, TRIM, xf)
        for i in range(13):
            y = 0.2 + i * 0.58
            z = 0.15 + y / 7.5 * 5.0
            m.lathe([(0.06, 0), (0.045, 0.1), (0.07, 0.3), (0.04, 0.6), (0.06, 0.8)], TRIM, (s * 1.9, y, z), 10)
        rail = [(-0.05, 0.91), (7.5, 5.95), (7.5, 6.09), (-0.05, 1.05)]
        m.extrude([rail], min(s * 1.8, s * 2.0), max(s * 1.8, s * 2.0), WOOD, xf)
        m.hull([(x, y, z) for x in (x0, x1) for y, z in ((0, 0), (0, 1.05), (7.5, 4.3), (7.5, 6.09))])
        m.box((min(s * 1.75, s * 2.05), -0.3, 0), (max(s * 1.75, s * 2.05), 0.0, 1.25), TRIM, True)
    m.hull([(x, y, z) for x in (-1.8, 1.8) for y, z in ((0, 0), (0.3, 0.2), (7.5, 5.0), (7.5, 4.2), (0, 0.02))])
    return m


def stair_spiral():
    """Radius 1.2 m, one storey in 25 steps and 1.25 turns. Pivot at the centre of the pole."""
    m, r = Mod(), 1.2
    m.lathe([(0.12, 0), (0.12, STOREY + 1.0)], TRIM)
    step = math.radians(450 / 25)
    for i in range(25):
        q0, q1, z = i * step, (i + 1.25) * step, (i + 1) * 0.2
        arc = [(r * math.cos(q0 + (q1 - q0) * k / 4), r * math.sin(q0 + (q1 - q0) * k / 4)) for k in range(5)]
        base = [(0.08 * math.cos(q0), 0.08 * math.sin(q0)), *arc, (0.08 * math.cos(q1), 0.08 * math.sin(q1))]
        n = len(base)
        v = [(x, y, z - 0.2) for x, y in base] + [(x, y, z) for x, y in base]
        m.add(v, [list(range(n))[::-1], list(range(n, 2 * n))] + [[k, (k + 1) % n, (k + 1) % n + n, k + n] for k in range(n)], TRIM)
        m.hull(v)
        x, y = 1.13 * math.cos((q0 + q1) / 2), 1.13 * math.sin((q0 + q1) / 2)
        m.bar((x, y, z), (x, y, z + 0.92), 0.012, IRON, 6)
        q2 = (q0 + q1) / 2 + step
        if i < 24:
            m.bar((x, y, z + 0.92), (1.13 * math.cos(q2), 1.13 * math.sin(q2), z + 1.12), 0.022, IRON)
    m.hull([(x, y, z) for x in (-0.09, 0.09) for y in (-0.09, 0.09) for z in (0, STOREY + 1)])
    return m


def ladder():
    m = Mod()
    for x in (-0.25, 0.25):
        m.box((x - 0.03, -0.03, 0), (x + 0.03, 0.03, STOREY + 1), IRON)
    for i in range(19):
        m.bar((-0.25, 0, 0.3 + i * 0.3), (0.25, 0, 0.3 + i * 0.3), 0.016, IRON)
    m.hull([(x, y, z) for x in (-0.28, 0.28) for y in (-0.04, 0.04) for z in (0, STOREY + 1)])
    return m


def railing():
    m = Mod()
    m.box((-1, -0.11, 0), (1, 0.11, 0.12), TRIM)
    m.box((-1, -0.13, 0.98), (1, 0.13, 1.1), TRIM)
    for i in range(5):
        c = -0.8 + i * 0.4
        inner = [(x + c, z) for x, z in arch(0.2, 0.62, 0.24, 6, -0.035)]
        polys = [[(p[0], p[1]), (q[0], q[1]), (q[0], 0.99), (p[0], 0.99)] for p, q in zip(inner, inner[1:])]
        polys = [[(c - 0.2, 0.11), (inner[0][0], 0.11), inner[0], (inner[0][0], 0.99), (c - 0.2, 0.99)], *polys,
                 [(inner[-1][0], 0.11), (c + 0.2, 0.11), (c + 0.2, 0.99), (inner[-1][0], 0.99), inner[-1]]]
        m.extrude(polys, -0.06, 0.06, TRIM)
    m.hull([(x, y, z) for x in (-1, 1) for y in (-0.13, 0.13) for z in (0, 1.1)])
    return m


def corner_pier():
    m = Mod()
    m.box((-0.3, -0.3, 0), (0.3, 0.3, STOREY), TRIM, True)
    m.box((-0.36, -0.36, 0), (0.36, 0.36, 0.45), TRIM)
    return m


def buttress():
    """Stepped exterior buttress. Stands against a wall face at y = 0 and projects along -Y."""
    m = Mod()
    xf = Matrix(((0, 1, 0, 0), (-1, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
    m.extrude([[(0, 0), (1.2, 0), (1.2, 2.2), (0.8, 2.8), (0.8, 3.9), (0.35, 4.6), (0.35, 5), (0, 5)]], -0.35, 0.35, TRIM, xf)
    m.hull([(x, -d, z) for x in (-0.35, 0.35) for d, z in ((0, 0), (1.2, 0), (1.2, 2.2), (0.35, 5), (0, 5))])
    return m


def roof():
    """Steep slate slope, 4 m wide, covers 4 m of depth and rises 5 m. Eaves at y = 0, climbs along +Y."""
    m = Mod()
    xf = Matrix(((0, 1, 0, 0), (1, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
    prof = [(-0.4, -0.5), (4, 5), (4, 5.25), (-0.4, -0.25)]
    m.extrude([prof], -2, 2, SLATE, xf)
    m.hull([(x, y, z) for x in (-2, 2) for y, z in prof])
    return m


def tower_spire():
    m = Mod()
    m.lathe([(2.4, 0), (2.4, 0.3), (2.25, 0.35), (2.25, 1.0)], TRIM, sides=8)
    m.lathe([(2.5, 0.95), (0.06, 10)], SLATE, sides=8)
    m.lathe([(0.1, 9.7), (0.16, 9.9), (0.05, 10.1), (0.03, 11.2)], IRON)
    ring = [(2.5 * math.cos(math.pi / 4 * i), 2.5 * math.sin(math.pi / 4 * i)) for i in range(8)]
    m.hull([(x, y, 0) for x, y in ring] + [(x, y, 0.95) for x, y in ring] + [(0, 0, 10)])
    return m


# ---------------------------------------------------------------- furniture and props

def bench():
    m = Mod()
    m.box((-1, -0.22, 0.42), (1, 0.24, 0.48), WOOD)
    m.box((-1, 0.2, 0.48), (1, 0.25, 1.15), WOOD)
    for x in (-0.98, 0.90):
        m.box((x, -0.24, 0), (x + 0.08, 0.26, 0.68), WOOD)
        m.extrude([[(x, 0.68), (x + 0.08, 0.68), (x + 0.08, 1.15), (x + 0.04, 1.3), (x, 1.15)]], 0.18, 0.26, WOOD)
    for i in range(7):
        c = -0.75 + i * 0.25
        inner, outer = ([(x + c, z) for x, z in arch(0.1, 0.85, 0.12, 6, g)] for g in (-0.005, 0.02))
        m.extrude([[inner[k], inner[k + 1], outer[k + 1], outer[k]] for k in range(len(inner) - 1)], 0.17, 0.21, WOOD)
    m.hull([(x, y, z) for x in (-1, 1) for y in (-0.24, 0.26) for z in (0, 0.48)])
    m.hull([(x, y, z) for x in (-1, 1) for y in (0.18, 0.26) for z in (0.48, 1.3)])
    return m


def table():
    m = Mod()
    m.box((-1.5, -0.5, 0.72), (1.5, 0.5, 0.79), WOOD)
    m.box((-1.4, -0.42, 0.60), (1.4, 0.42, 0.72), WOOD)
    for x in (-1.25, 1.25):
        for y in (-0.32, 0.32):
            m.lathe([(0.06, 0), (0.07, 0.06), (0.04, 0.12), (0.08, 0.32), (0.04, 0.5), (0.06, 0.62)], WOOD, (x, y, 0), 14)
    m.box((-1.25, -0.04, 0.12), (1.25, 0.04, 0.2), WOOD)
    m.hull([(x, y, z) for x in (-1.5, 1.5) for y in (-0.5, 0.5) for z in (0.6, 0.79)])
    for x in (-1.25, 1.25):
        m.hull([(x + i, y, z) for i in (-0.08, 0.08) for y in (-0.4, 0.4) for z in (0, 0.6)])
    return m


def candle(m, x, y, z, h=0.16):
    m.lathe([(0.02, 0), (0.055, 0.02), (0.06, 0.035)], IRON, (x, y, z), 12)
    m.lathe([(0.019, 0), (0.019, h), (0.012, h + 0.004)], WAX, (x, y, z + 0.03), 10)


def chandelier():
    """Hangs from its pivot at the ceiling."""
    m = Mod()
    m.lathe([(0.10, -0.06), (0.10, 0)], IRON)
    m.bar((0, 0, -1.25), (0, 0, 0), 0.014, IRON)
    n = 32
    for r, z, count in ((0.75, -1.5, 12), (0.42, -1.05, 6)):
        ring = [[(R * math.cos(2 * math.pi * i / n), R * math.sin(2 * math.pi * i / n), zz) for i in range(n)]
                for R, zz in ((r - 0.02, z), (r + 0.02, z), (r + 0.02, z + 0.07), (r - 0.02, z + 0.07))]
        v = [p for loop in ring for p in loop]
        m.add(v, [[a * n + i, a * n + (i + 1) % n, ((a + 1) % 4) * n + (i + 1) % n, ((a + 1) % 4) * n + i]
                  for a in range(4) for i in range(n)], IRON)
        for i in range(count):
            q = 2 * math.pi * i / count
            candle(m, r * math.cos(q), r * math.sin(q), z + 0.07)
        for i in range(6):
            q = 2 * math.pi * i / 6
            m.bar((r * math.cos(q), r * math.sin(q), z + 0.05), (0, 0, z + 0.62), 0.009, IRON, 6)
    m.lathe([(0.02, -1.62), (0.07, -1.55), (0.04, -1.45), (0.03, -0.4)], GOLD)
    m.hull([(0.8 * math.cos(math.pi / 4 * i), 0.8 * math.sin(math.pi / 4 * i), z) for i in range(8) for z in (-1.62, -0.75)])
    return m


def sconce():
    """Wall light. Pivot on the wall face; projects along -Y."""
    m = Mod()
    m.extrude([[(-0.06, -0.2), (0.06, -0.2), (0.06, 0.12), (0, 0.24), (-0.06, 0.12)]], -0.02, 0, IRON)
    for x in (-0.13, 0.13):
        m.bar((0, -0.015, -0.08), (x, -0.16, -0.05), 0.010, IRON)
        m.bar((x, -0.16, -0.055), (x, -0.16, 0.02), 0.010, IRON)
        candle(m, x, -0.16, 0.01, 0.12)
    m.hull([(x, y, z) for x in (-0.19, 0.19) for y in (-0.22, 0) for z in (-0.2, 0.24)])
    return m


def umbrella_stand():
    m = Mod()
    m.lathe([(0.17, 0), (0.18, 0.03), (0.15, 0.06), (0.15, 0.5), (0.17, 0.54)], IRON, sides=20)
    for i, (x, y) in enumerate(((0.05, 0.04), (-0.06, 0.03), (0.02, -0.07), (-0.02, 0.08))):
        tip = (x * 2.2, y * 2.2, 0.92 + 0.03 * i)
        m.bar((x, y, 0.45), tip, 0.028, WOOD, 10)
        m.bar(tip, (tip[0] * 1.1, tip[1] * 1.1, tip[2] + 0.1), 0.012, WOOD)
    m.hull([(x, y, z) for x in (-0.18, 0.18) for y in (-0.18, 0.18) for z in (0, 0.95)])
    return m


KIT = {
    "SM_Wall_4m": lambda: wall(4), "SM_Wall_2m": lambda: wall(2),
    "SM_Wall_Door_4m": lambda: wall_with(DOOR, 4), "SM_Wall_Archway_4m": lambda: wall_with(ARCHWAY, 4),
    "SM_Wall_Window_4m": wall_window, "SM_Wall_Portal_8m": lambda: wall_with(PORTAL, 8),
    "SM_Door_Leaf": lambda: door_leaf(DOOR), "SM_Portal_Leaf_L": lambda: door_leaf(PORTAL, -1),
    "SM_Portal_Leaf_R": lambda: door_leaf(PORTAL, 1),
    "SM_Corner_Pier": corner_pier, "SM_Column_Vault": lambda: column(3.05), "SM_Column_5m": lambda: column(STOREY, 1.3),
    "SM_Floor_4x4": lambda: floor(4, 4), "SM_Floor_2x2": lambda: floor(2, 2), "SM_Floor_Stairwell_4x4": floor_stairwell,
    "SM_Vault_4x4": lambda: vault(4, 2.35), "SM_Vault_8x8": lambda: vault(8, 2.35),
    "SM_Stair_Grand": stair_grand, "SM_Stair_Spiral": stair_spiral, "SM_Ladder": ladder, "SM_Railing_2m": railing,
    "SM_Buttress": buttress, "SM_Roof_4m": roof, "SM_Tower_Spire": tower_spire,
    "SM_Bench": bench, "SM_Table_Long": table, "SM_Chandelier": chandelier, "SM_Sconce": sconce,
    "SM_Umbrella_Stand": umbrella_stand,
}
BEVEL = {"SM_Door_Leaf", "SM_Portal_Leaf_L", "SM_Portal_Leaf_R", "SM_Bench", "SM_Table_Long", "SM_Stair_Grand", "SM_Railing_2m"}


def to_object(name, m):
    me = bpy.data.meshes.new(name)
    me.from_pydata(m.verts, [], m.faces)
    used = [k for k in MATERIALS if k in m.mats]
    for k in used:
        me.materials.append(bpy.data.materials.get(k) or bpy.data.materials.new(k))
    me.polygons.foreach_set("material_index", [used.index(k) for k in m.mats])
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if name in BEVEL:
        edges = [e for e in bm.edges if e.is_manifold and e.calc_face_angle(0) > math.radians(50)]
        bmesh.ops.bevel(bm, geom=edges, offset=0.006, segments=1, affect="EDGES", clamp_overlap=True)
    uv = bm.loops.layers.uv.new("UVMap")
    bm.normal_update()
    for f in bm.faces:                        # box projection in metres
        axis = max(range(3), key=lambda i: abs(f.normal[i]))
        u, v = [(1, 2), (0, 2), (0, 1)][axis]
        for loop in f.loops:
            loop[uv].uv = (loop.vert.co[u], loop.vert.co[v])
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(35))
    objs = [ob]
    for i, pts in enumerate(m.hulls, 1):
        hm = bpy.data.meshes.new(f"UCX_{name}_{i:02d}")
        bm = bmesh.new()
        for p in pts:
            bm.verts.new(p)
        res = bmesh.ops.convex_hull(bm, input=bm.verts)
        bmesh.ops.delete(bm, geom=list({g for g in res["geom_interior"] + res["geom_unused"] if isinstance(g, bmesh.types.BMVert)}), context="VERTS")
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(hm)
        bm.free()
        ho = bpy.data.objects.new(hm.name, hm)
        bpy.context.collection.objects.link(ho)
        objs.append(ho)
    return objs


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for name, make in KIT.items():
        bpy.ops.wm.read_factory_settings(use_empty=True)
        s = bpy.context.scene.unit_settings
        s.system, s.scale_length = "METRIC", 1.0
        bpy.ops.preferences.addon_enable(module="io_scene_fbx")
        objs = to_object(name, make())
        me = objs[0].data
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.export_scene.fbx(filepath=str(OUT / f"{name}.fbx"), use_selection=True, object_types={"MESH"},
                                 mesh_smooth_type="FACE", use_mesh_modifiers=True, use_tspace=True, add_leaf_bones=False,
                                 bake_anim=False, path_mode="STRIP", axis_forward="-Z", axis_up="Y")
        lo = [round(min(v.co[i] for v in me.vertices), 4) for i in range(3)]
        hi = [round(max(v.co[i] for v in me.vertices), 4) for i in range(3)]
        manifest[name] = {"min": lo, "max": hi, "triangles": len(me.polygons), "collision_hulls": len(objs) - 1,
                          "materials": [k.name for k in me.materials]}
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n")
    print(f"Exported {len(manifest)} modules to {OUT}")


if __name__ == "__main__":
    main()
