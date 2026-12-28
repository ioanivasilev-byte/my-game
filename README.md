# The House That Remembers

A first-person psychological horror game for 1–4 players, set in a Gothic mansion that rewrites its rooms from memory. Planned for Unreal Engine 5.8 on Windows.

**Current state: pre-production.** The design, the mansion layout and a Blender kit exist and are tested. There is no Unreal project yet, so nothing is playable. See [PROJECT_STATUS.md](PROJECT_STATUS.md).

![Grand Entrance, rendered in Blender from the exported modules](Documentation/Renders/entrance.jpg)

## Where things are

| Path | Contents |
|---|---|
| `Data/` | Rooms, connections, puzzles and campaign. The source of truth for the design |
| `Tools/` | Validates the data, generates documents and places every module of the mansion |
| `Blender/PythonScripts/` | Builds, verifies and renders the modular kit |
| `Blender/Mansion/Export/` | 29 FBX modules with collision, ready to import |
| `Documentation/` | Design and technical documents. Start with [GDD.md](Documentation/GDD.md) |
| `Tests/` | Automated tests for the data and the generated mansion |

## Commands

```bash
python3 Tools/validate_data.py
```

```bash
python3 -m unittest discover Tests
```

To rebuild the kit you need Python 3.13 and `pip install -r requirements.txt`, or an installed Blender 5:

```bash
python Blender/PythonScripts/build_kit.py
```

```bash
python Blender/PythonScripts/verify_kit.py
```
