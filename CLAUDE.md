# The House That Remembers

First-person co-op horror game. Target: Unreal Engine 5.8, C++ first, Windows. Read `PROJECT_STATUS.md` before starting and update it, and `Documentation/CHANGELOG.md`, at the end of each session.

## Sources of truth
- `Data/world.json`, `puzzles.json`, `campaign.json` are edited by hand.
- Generated, never edit: `Data/placement.json`, `Blender/Mansion/Export/*`, and in `Documentation/`: `ROOM_DATABASE`, `ARCHITECTURAL_LAYOUT`, `WORLD_MAP`, `PUZZLES`, `CHAPTERS`, `Plans/`.

## After changing data
`python3 Tools/validate_data.py && python3 Tools/build_placement.py && python3 Tools/generate_docs.py && python3 -m unittest discover Tests`

## After changing the kit
`python Blender/PythonScripts/build_kit.py && python Blender/PythonScripts/verify_kit.py` (needs `bpy`, see `requirements.txt`), then look at a render: `render_preview.py entrance out.png 12 --textures DIR`. Numeric checks have missed visible defects before.

## Rules
- The other `claude/*` branches in this repository are separate projects. Never merge, change or delete them.
- 4 m grid, 5 m storeys, metres, Z up. Names: `SM_`, `M_`, `BP_`, `DA_`; collision `UCX_<mesh>_NN`.
- To Unreal: multiply by 100, negate Y, negate yaw.
- The server owns all game state. Every puzzle must be solvable alone. Optional content is never required by the main path.
- Never report something as working unless it was built and run. Ask before deleting or replacing the owner's files.
