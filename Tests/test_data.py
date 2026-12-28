"""Each test breaks valid data in one way and expects the validator to notice."""
import copy, sys, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "Tools"))
from validate_data import check_campaign, check_world, door_position, load


class DataTests(unittest.TestCase):
    def setUp(self):
        self.world, self.puzzles, self.campaign = copy.deepcopy(load())

    def room(self, rid):
        return next(r for r in self.world["rooms"] if r["id"] == rid)

    def objective(self, title):
        return next(o for c in self.campaign["chapters"] for o in c["objectives"] if o["title"] == title)

    def expect(self, text):
        err = check_world(self.world) + check_campaign(self.world, self.puzzles, self.campaign)
        self.assertTrue(any(text in e for e in err), f"expected '{text}' in {err}")

    def test_shipped_data_is_valid(self):
        self.assertEqual([], check_world(self.world) + check_campaign(self.world, self.puzzles, self.campaign))

    def test_overlapping_rooms(self):
        self.room("GF_STUDY")["w"] = 12
        self.expect("GF_LIVING overlaps GF_STUDY")

    def test_room_in_hall_void(self):
        self.room("2F_HIDDEN")["w"] = 8
        self.expect("2F_HIDDEN overlaps VOID")

    def test_door_without_shared_wall(self):
        self.world["links"].append({"a": "GF_STUDY", "b": "GF_KITCHEN", "type": "door", "requires": None})
        self.expect("GF_STUDY - GF_KITCHEN: no shared wall")

    def test_stair_that_does_not_stack(self):
        self.room("BS_STORAGE")["x"] = 48
        self.expect("GF_SERVANT - BS_STORAGE: footprints do not stack")

    def test_doors_are_centred_on_a_wall_module(self):
        rooms = {r["id"]: r for r in self.world["rooms"]}
        for l in self.world["links"]:
            if l["type"] in ("door", "secret"):
                a, b = rooms[l["a"]], rooms[l["b"]]
                x, y, along = door_position(a, b, l.get("portal"))
                t = (x if along == "x" else y) % 4
                self.assertEqual(0 if l.get("portal") else 2, t, l)

    def test_unobtainable_key(self):
        self.objective("Find the library key in the piano")["grants"] = []
        self.expect("nothing grants 'library_key'")

    def test_key_behind_its_own_door(self):
        self.objective("Find the library key in the piano")["room"] = "GF_LIBRARY"
        self.expect("GF_LIBRARY is not reachable yet")

    def test_main_path_depending_on_optional_content(self):
        self.objective("Solve Three Voices")["optional"] = True
        self.expect("needs ['basement_key'] before")

    def test_sequence_break(self):
        next(l for l in self.world["links"] if l["requires"] == "attic_key")["requires"] = None
        self.expect("chapter 2: 3F_ATTIC can be reached too early")

    def test_core_opens_too_early(self):
        for l in self.world["links"]:
            if l["requires"] == "core_access":
                l["requires"] = None
        self.expect("chapter 4: LB_CORE can be reached too early")

    def test_puzzle_never_used(self):
        self.objective("Solve The Family Clock")["puzzle"] = None
        self.expect("P_FAMILY_CLOCK must be used exactly once")


if __name__ == "__main__":
    unittest.main()
