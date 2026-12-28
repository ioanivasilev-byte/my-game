#!/usr/bin/env python3
"""Turns Data/world.json into module placements for the whole mansion shell: Data/placement.json.

Each entry is {asset, x, y, z, yaw, room, link?}. Units are metres and degrees, Z up, x east, y north
(right-handed, as in Blender). For Unreal multiply by 100, negate y and negate yaw.
"""
import json
from collections import Counter
from validate_data import DATA, door_position, load

G, STOREY = 4, 5


def build(world):
    rooms = {r["id"]: r for r in world["rooms"]}
    out = []

    def put(asset, x, y, z, yaw=0, room=None, **extra):
        out.append({"asset": asset, "x": x, "y": y, "z": z, "yaw": yaw, "room": room, **extra})

    cells = {}                                 # floor -> {(x, y): room id or "VOID"}
    for f in world["floors"]:
        if f == "exterior":
            continue
        c = cells[f] = {}
        areas = [(r, r["id"]) for r in world["rooms"] if r["floor"] == f]
        areas += [(v, "VOID") for v in world["voids"] if v["floor"] == f]
        areas += [(a, a["room"]) for a in world["annexes"] if a["floor"] == f]
        for a, rid in areas:
            for x in range(a["x"], a["x"] + a["w"], G):
                for y in range(a["y"], a["y"] + a["d"], G):
                    c[x, y] = rid

    doors, portals = {}, {}
    for l in world["links"]:
        if l["type"] == "vertical" or (l["type"] == "path" and "GF_" not in l["a"] + l["b"]):
            continue
        a, b = rooms[l["a"]], rooms[l["b"]]
        if l["type"] == "path":
            continue                           # outside doors reached by a path are listed below
        x, y, along = door_position(a, b, l.get("portal"))
        floor = b["floor"] if a["floor"] == "exterior" else a["floor"]
        (portals if l.get("portal") else doors)[floor, x, y, along] = l
    # Paths that end at a wall of the house: greenhouse to conservatory, well to kitchen.
    for l in world["links"]:
        if l["type"] == "path" and l["b"].startswith("GF_"):
            r = rooms[l["b"]]
            key = ("ground", r["x"], r["y"] + 2, "y") if rooms[l["a"]]["x"] < r["x"] else ("ground", r["x"] + 2, r["y"] + r["d"], "x")
            doors[key] = l

    holes = set()                              # floor cells opened for a stair arriving from below
    for s in world["stairs"]:
        lower, upper = sorted((rooms[s["a"]], rooms[s["b"]]), key=lambda r: world["floors"][r["floor"]]["z"])
        z = world["floors"][lower["floor"]]["z"]
        if s["kind"] == "grand":
            put("SM_Stair_Grand", s["x"], s["y"], z, 0, lower["id"])
        elif s["kind"] in ("spiral", "ladder"):
            asset = "SM_Stair_Spiral" if s["kind"] == "spiral" else "SM_Ladder"
            put(asset, s["x"] + 1.4, s["y"] + 1.4, z, 0, lower["id"])
            holes.add((upper["floor"], s["x"], s["y"]))
    open_air = {r["id"] for r in world["rooms"] if r.get("open_air")}
    grand = [(s["x"], s["y"] + 7.5) for s in world["stairs"] if s["kind"] == "grand"]

    for f, c in cells.items():
        z, daylight = world["floors"][f]["z"], f not in ("basement", "lab")
        for (x, y), rid in c.items():
            if rid != "VOID":
                put("SM_Floor_Stairwell_4x4" if (f, x, y) in holes else "SM_Floor_4x4", x + 2, y + 2, z, 0, rid)
        for x in range(min(k[0] for k in c), max(k[0] for k in c) + 2 * G, G):
            for y in range(min(k[1] for k in c), max(k[1] for k in c) + 2 * G, G):
                for along, other, px, py, yaw in (("x", (x, y - G), x + 2, y, 0), ("y", (x - G, y), x, y + 2, 90)):
                    here, there = c.get((x, y)), c.get(other)
                    if here == there:
                        continue
                    rid = here if here not in (None, "VOID") else there
                    if {here, there} == {"VOID", "2F_GALLERY"}:
                        for d in (-1, 1):
                            qx, qy = (px + d, py) if along == "x" else (px, py + d)
                            if not any(abs(qx - gx) < 2 and qy == gy for gx, gy in grand):
                                put("SM_Railing_2m", qx, qy, z, yaw, "2F_GALLERY")
                        continue
                    if None in (here, there) and rid in open_air:
                        for d in (-1, 1):
                            put("SM_Railing_2m", px + d * (along == "x"), py + d * (along == "y"), z, yaw, rid)
                        continue
                    if door := doors.pop((f, px, py, along), None):
                        put("SM_Wall_Door_4m", px, py, z, yaw, rid)
                        ox, oy = (-0.755, 0) if along == "x" else (0, -0.755)
                        if door["type"] == "secret":
                            continue           # hidden doors get a bespoke disguise, not a visible leaf
                        put("SM_Door_Leaf", px + ox, py + oy, z, yaw, rid, link=f"{door['a']}|{door['b']}", requires=door["requires"])
                        continue
                    near = [k for k in portals if k[0] == f and k[3] == along and
                            (abs(k[1] - px) == 2 and k[2] == py if along == "x" else abs(k[2] - py) == 2 and k[1] == px)]
                    if near:
                        k = near[0]
                        if (px < k[1]) if along == "x" else (py < k[2]):
                            l = portals[k]
                            put("SM_Wall_Portal_8m", k[1], k[2], z, yaw, rid)
                            for asset, d in (("SM_Portal_Leaf_L", -1.555), ("SM_Portal_Leaf_R", 1.555)):
                                ox, oy = (d, 0) if along == "x" else (0, d)
                                put(asset, k[1] + ox, k[2] + oy, z, yaw, rid, link=f"{l['a']}|{l['b']}", requires=l["requires"])
                        continue
                    outside = (None in (here, there) and "VOID" not in (here, there)) or here in open_air or there in open_air
                    if outside and daylight and rid != "3F_SEALED":
                        put("SM_Wall_Window_4m", px, py, z, yaw, rid)
                    else:
                        put("SM_Wall_4m", px, py, z, yaw, rid if rid != "VOID" else "GF_HALL")
        # Close every cell that has nothing built on top of it.
        above = {"basement": "ground", "ground": "second", "second": "third"}.get(f)
        for (x, y), rid in c.items():
            if rid not in open_air and (x, y) not in cells.get(above, {}):
                put("SM_Floor_4x4", x + 2, y + 2, z + STOREY, 0, rid if rid != "VOID" else "GF_HALL", cap=True)
        # Piers hide the joints wherever walls meet or turn.
        for x in range(min(k[0] for k in c), max(k[0] for k in c) + 2 * G, G):
            for y in range(min(k[1] for k in c), max(k[1] for k in c) + 2 * G, G):
                q = [c.get(k) for k in ((x, y), (x - G, y), (x - G, y - G), (x, y - G))]
                if not (q[0] == q[1] and q[2] == q[3] or q[0] == q[3] and q[1] == q[2]):
                    put("SM_Corner_Pier", x, y, z, 0, next(r for r in q if r and r != "VOID"))
    if doors:
        raise ValueError(f"doors that are not on any wall: {list(doors)}")
    for x, y in ((20.5, .5), (27.5, .5), (20.5, 7.5), (27.5, 7.5)):
        put("SM_Column_Vault", x, y, 0, 0, "GF_ENTRANCE")
    put("SM_Vault_8x8", 24, 4, 0, 0, "GF_ENTRANCE")
    return out


def main():
    world = load()[0]
    out = build(world)
    text = "[\n" + ",\n".join(json.dumps(p) for p in out) + "\n]\n"
    (DATA / "placement.json").write_text(text, "utf-8")
    print(f"{len(out)} placements:", dict(Counter(p["asset"] for p in out).most_common()))


if __name__ == "__main__":
    main()
