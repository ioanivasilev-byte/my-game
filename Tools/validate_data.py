#!/usr/bin/env python3
"""Validates world, puzzle and campaign data. Exit code 1 on any error. Standard library only.

Checks geometry (grid, overlap, doors on real shared walls, stairs that overlap vertically)
and simulates the campaign with its locks to prove that every objective is reachable in order.
"""
import json, sys
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "Data"
MIN_SHARED_WALL = 4          # one full wall module, so a door module always fits
STACK = ["third", "second", "ground", "basement", "lab"]


def load(data=DATA):
    return tuple(json.loads((data / f"{n}.json").read_text("utf-8")) for n in ("world", "puzzles", "campaign"))


def overlap(a, b):
    return (min(a["x"] + a["w"], b["x"] + b["w"]) - max(a["x"], b["x"]),
            min(a["y"] + a["d"], b["y"] + b["d"]) - max(a["y"], b["y"]))


def shared_wall(a, b):
    """Length of wall two rooms share, or 0 when they only touch at a corner or not at all."""
    ox, oy = overlap(a, b)
    return max(ox, oy) if min(ox, oy) == 0 and max(ox, oy) > 0 else 0


def door_position(a, b, portal=False):
    """(x, y, wall axis) of the door between two rooms, centred on a 4 m module.

    An 8 m portal module is centred on the shared wall instead.
    """
    ox, oy = overlap(a, b)
    x, y = max(a["x"], b["x"]), max(a["y"], b["y"])
    length = max(ox, oy)
    along = length / 2 if portal else (length // 4 - 1) // 2 * 4 + 2
    return (x + along, y, "x") if oy == 0 else (x, y + along, "y")


def reachable(start, links, flags):
    seen, todo = {start}, [start]
    while todo:
        here = todo.pop()
        for l in links:
            if here in (l["a"], l["b"]) and (not l["requires"] or l["requires"] in flags):
                other = l["b"] if here == l["a"] else l["a"]
                if other not in seen:
                    seen.add(other)
                    todo.append(other)
    return seen


def check_world(world):
    err, rooms = [], {r["id"]: r for r in world["rooms"]}
    if len(rooms) != len(world["rooms"]):
        err.append("duplicate room id")
    indoor = [r for r in world["rooms"] if r["floor"] != "exterior"]
    if not 45 <= len(indoor) <= 55:
        err.append(f"{len(indoor)} indoor rooms; target is 45-55")
    for r in indoor:
        if any(r[k] % world["grid"] for k in "xywd"):
            err.append(f"{r['id']} is off the {world['grid']} m grid")
    for r in world["rooms"]:
        for k in ("gameplay", "story", "lighting", "assets"):
            if not r[k]:
                err.append(f"{r['id']} has no {k}")
    solid = [r for r in world["rooms"] if r["id"] != "EX_FOREST"] + [
        {**v, "id": "VOID"} for v in world["voids"]] + [{**a, "id": "ANNEX"} for a in world["annexes"]]
    for i, a in enumerate(solid):
        for b in solid[i + 1:]:
            if min(overlap(a, b)) > 0 and (a["floor"] == b["floor"] or
                                           {a["floor"], b["floor"]} == {"ground", "exterior"}):
                err.append(f"{a['id']} overlaps {b['id']}")
    for l in world["links"]:
        name = f"{l['a']} - {l['b']}"
        if l["a"] not in rooms or l["b"] not in rooms:
            err.append(f"{name}: unknown room")
            continue
        a, b = rooms[l["a"]], rooms[l["b"]]
        if l["type"] in ("door", "secret"):
            level = {"ground" if r["floor"] == "exterior" else r["floor"] for r in (a, b)}
            if len(level) != 1 or shared_wall(a, b) < MIN_SHARED_WALL:
                err.append(f"{name}: no shared wall for a door")
        elif l["type"] == "vertical":
            ox, oy = overlap(a, b)
            floors = ["ground" if r["floor"] == "exterior" else r["floor"] for r in (a, b)]
            adjacent = abs(STACK.index(floors[0]) - STACK.index(floors[1])) == 1
            if min(ox, oy) < 4 or not (adjacent or "exterior" in (a["floor"], b["floor"])):
                err.append(f"{name}: footprints do not stack for a stair or shaft")
        elif "exterior" not in (a["floor"], b["floor"]):
            err.append(f"{name}: a path must touch the exterior")

    # Every vertical link needs one stair whose 4 m cell lies inside both rooms (or a room's annex).
    vertical = sorted((l["a"], l["b"]) for l in world["links"] if l["type"] == "vertical")
    if vertical != sorted((s["a"], s["b"]) for s in world["stairs"]):
        err.append("stairs do not match the vertical links")
    for s in world["stairs"]:
        if s["kind"] == "grand" or not {s["a"], s["b"]} <= rooms.keys():
            continue
        cell = {"x": s["x"], "y": s["y"], "w": 4, "d": 4}
        for rid in (s["a"], s["b"]):
            areas = [rooms[rid]] + [a for a in world["annexes"] if a["room"] == rid]
            if not any(overlap(cell, a) == (4, 4) for a in areas):
                err.append(f"stair {s['a']} - {s['b']} is not inside {rid}")
    return err


def check_campaign(world, puzzles, campaign):
    err, rooms = [], {r["id"] for r in world["rooms"]}
    flags, used = set(), []
    grants = {g for c in campaign["chapters"] for o in c["objectives"] for g in o["grants"]}
    needed = {l["requires"] for l in world["links"] if l["requires"]} | {
        q for c in campaign["chapters"] for o in c["objectives"] for q in o["requires"]}
    err += [f"nothing grants '{f}'" for f in sorted(needed - grants)]
    evidence = {g for g in grants if g.startswith("evidence_")}
    if len(evidence) < campaign["evidence_required_for_truth"]:
        err.append("not enough evidence for The Truth")
    err += [f"nothing grants '{m}'" for m in campaign["evidence_mandatory"] if m not in grants]
    err += [f"'{g}' is granted but never used" for g in sorted(
        grants - needed - evidence)]

    for c in campaign["chapters"]:
        optional_flags = set()
        # Main path first, holding only main-path flags: optional content must never be required.
        for o in [o for o in c["objectives"] if not o["optional"]]:
            here = reachable(campaign["start_room"], world["links"], flags)
            missing = set(o["requires"]) - flags
            if missing:
                err.append(f"{o['id']} needs {sorted(missing)} before they are granted")
            if o["room"] not in here:
                err.append(f"{o['id']}: {o['room']} is not reachable yet")
            flags |= set(o["grants"])
        # The last two objectives may open the next area, so gates are checked before them.
        last = [o for o in c["objectives"] if not o["optional"]][-2:]
        before = flags - {g for o in last for g in o["grants"]}
        early = [r for r in c["unreachable_during"]
                 if r in reachable(campaign["start_room"], world["links"], before)]
        err += [f"chapter {c['chapter']}: {r} can be reached too early" for r in early]
        for o in [o for o in c["objectives"] if o["optional"]]:
            have = flags | optional_flags
            if set(o["requires"]) - have or o["room"] not in reachable(
                    campaign["start_room"], world["links"], have):
                err.append(f"{o['id']} (optional) cannot be done in its chapter")
            optional_flags |= set(o["grants"])
        total = sum(o["minutes"] for o in c["objectives"] if not o["optional"])
        lo, hi = c["target_minutes"]
        if not lo <= total <= hi:
            err.append(f"chapter {c['chapter']}: {total} min is outside {lo}-{hi}")
        used += [o["puzzle"] for o in c["objectives"] if o["puzzle"]]
        err += [f"{o['id']}: unknown room" for o in c["objectives"] if o["room"] not in rooms]

    ids = [p["id"] for p in puzzles]
    err += [f"{p} is used but not defined" for p in set(used) - set(ids)]
    err += [f"{p} must be used exactly once" for p in ids if used.count(p) != 1]
    err += [f"{p['id']} lacks {k}" for p in puzzles for k in ("solution", "clues", "failure", "coop") if not p.get(k)]
    unreachable = rooms - reachable(campaign["start_room"], world["links"], grants)
    err += [f"{r} can never be reached" for r in sorted(unreachable)]
    return err


def main():
    world, puzzles, campaign = load()
    err = check_world(world) + check_campaign(world, puzzles, campaign)
    for e in err:
        print("ERROR", e)
    main_min = sum(o["minutes"] for c in campaign["chapters"] for o in c["objectives"] if not o["optional"])
    opt_min = sum(o["minutes"] for c in campaign["chapters"] for o in c["objectives"] if o["optional"])
    print(f"{len(world['rooms'])} rooms, {len(world['links'])} links, {len(puzzles)} puzzles, "
          f"main {main_min / 60:.1f} h (estimate), optional +{opt_min / 60:.1f} h, {len(err)} errors")
    return bool(err)


if __name__ == "__main__":
    sys.exit(main())
