"""Checks the generated mansion shell against the world data."""
import json, sys, unittest
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "Tools"))
from build_placement import build
from validate_data import load


class PlacementTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.world = load()[0]
        cls.out = build(cls.world)
        cls.rooms = {r["id"]: r for r in cls.world["rooms"]}

    def test_committed_file_is_current(self):
        self.assertEqual(json.loads((ROOT / "Data" / "placement.json").read_text()), self.out,
                         "run Tools/build_placement.py")

    def test_only_kit_modules_are_used(self):
        kit = json.loads((ROOT / "Blender/Mansion/Export/manifest.json").read_text())
        self.assertLessEqual({p["asset"] for p in self.out}, set(kit))

    def test_every_door_link_has_a_leaf_in_a_wall(self):
        want = Counter(f"{l['a']}|{l['b']}" for l in self.world["links"] if l["type"] == "door")
        got = {p["link"] for p in self.out if "link" in p}
        self.assertLessEqual(set(want), got)
        # Secret doors get an opening but no visible leaf.
        openings = sum(p["asset"] == "SM_Wall_Door_4m" for p in self.out)
        leaves = sum(p["asset"] == "SM_Door_Leaf" for p in self.out)
        self.assertEqual(openings - leaves, sum(l["type"] == "secret" for l in self.world["links"]))

    def test_no_duplicate_modules(self):
        seen = Counter((p["asset"], p["x"], p["y"], p["z"], p["yaw"]) for p in self.out)
        self.assertEqual([], [k for k, n in seen.items() if n > 1])

    def test_every_room_is_fully_floored(self):
        area = Counter()
        for p in self.out:
            if p["asset"].startswith("SM_Floor") and not p.get("cap"):
                area[p["room"]] += 16
        for r in self.world["rooms"]:
            if r["floor"] != "exterior":
                annex = sum(a["w"] * a["d"] for a in self.world["annexes"] if a["room"] == r["id"])
                self.assertEqual(r["w"] * r["d"] + annex, area[r["id"]], r["id"])

    def test_every_indoor_cell_is_covered(self):
        slabs = {(p["x"], p["y"], p["z"]) for p in self.out if p["asset"].startswith("SM_Floor")}
        for r in self.world["rooms"]:
            if r["floor"] == "exterior" or r.get("open_air"):
                continue
            z = self.world["floors"][r["floor"]]["z"] + (10 if r["id"] == "GF_HALL" else 5)
            for x in range(r["x"] + 2, r["x"] + r["w"], 4):
                for y in range(r["y"] + 2, r["y"] + r["d"], 4):
                    under_gallery = r["id"] == "GF_HALL" and (x, y, 5) in slabs
                    self.assertTrue((x, y, z) in slabs or under_gallery, f"{r['id']} is open above ({x}, {y})")


if __name__ == "__main__":
    unittest.main()
