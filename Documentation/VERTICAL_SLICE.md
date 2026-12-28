# Vertical Slice

About 15 minutes, for one or two players, in the Grand Entrance, Guest Room, Security Room and Main Hall.

**Story:** arrive in the storm → explore the entrance → restore power → The Watcher appears in the lit hall → return to the Guest Room, which has changed: the photograph now shows you.

| Requirement | In the slice | Done when |
|---|---|---|
| Mansion entrance | Grand Entrance from the Blender kit | Placed from `placement.json`, lit, 60 fps on the test PC |
| Fully modelled Blender room | Grand Entrance, after the detail pass | Matches the approved render |
| Character and flashlight | Walk, run, crouch, light | Works for host and client |
| Interactive door | `SM_Door_Leaf` | Opens in sync, blocks sight and sound |
| Inventory | Fuse, batteries, photograph | Pick up, inspect, use; survives loading |
| Puzzle | The Dead Panel | Solvable alone and with two |
| AI encounter | The Watcher in the Main Hall | Same position for both players |
| Room transformation | Guest Room | Never changes while seen or occupied |
| Audio | Storm, room tone, footsteps on stone and wood | Silence is part of the mix |
| Multiplayer | Two players on a local network | Full playthrough with no desync |
| Save and load | Checkpoint after the power returns | Every item above restores correctly |

In the full game the fuse is in the Study and the first transformation is in Guest Bedroom A. The slice moves both to keep it to four rooms.
