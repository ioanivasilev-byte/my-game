# Blender Pipeline

![Modular kit](Renders/kit.jpg)

## Flow

`build_kit.py` makes 29 modules and exports FBX → `verify_kit.py` re-imports and checks them → `build_placement.py` places them from `world.json` → `render_preview.py` renders the result for a person to look at.

## Standards

| Topic | Rule |
|---|---|
| Scale | Metres, 4 m grid, 5 m storeys, 0.4 m walls centred on grid lines |
| Pivots | Floor level and centred. Door leaves pivot on the hinge, lights on their mounting point |
| Openings | Doors 1.6 m wide, portals 3.2 m, windows start at 1.1 m |
| UVs | One UV unit is one metre, so tiling is set once per material |
| Collision | Convex `UCX_` hulls. The grand stair uses a smooth ramp |
| Mesh | Closed shells, triangulated on export |
| Materials | 11 shared slots, such as `M_Stone_Wall` and `M_Wood_Dark` |

`verify_kit.py` checks size, pivot, UVs, closed edges, zero-area triangles, material slots, and the naming and convexity of every hull.

## Importing into Unreal

Not tested yet. On the first import:

1. Import `SM_Wall_Door_4m` alone. Check that it is 400 × about 60 × 500 units and that walking through the opening works.
2. Check that Unreal used the supplied `UCX_` hulls. The newer importer [ignored them in earlier 5.x versions](https://issues.unrealengine.com/issue/UE-239476). If it does so here, set `Interchange.FeatureFlags.Import.FBX` to false to use the older importer.
3. Import the rest, enable Nanite on the stone and wood modules, and keep glass as a normal mesh.
4. Place modules from `Data/placement.json`: multiply positions by 100, negate Y, negate yaw.

## Production plan

| Stage | Assets | Status |
|---|---|---|
| A. Shell kit | Walls, openings, doors, floors, vaults, stairs, roof, tower | Built. Roof, tower, buttress and 4 m vault are not placed yet |
| B. Entrance props | Bench, table, chandelier, sconce, umbrella stand | Built |
| C. Detail pass | Sculpted stone edges, damaged variants, carved ornaments, gargoyles | Next. The current models are clean and geometric, a base rather than final art |
| D. Vertical slice | Guest bedroom set and its changed variant, fuse panel, photograph | Planned |
| E. Room sets | Library, music room, kitchen, chapel, morgue and others, by chapter | Planned |
| F. Laboratory kit | Concrete, steel and cable modules. The lab uses the Gothic kit as a stand-in today | Planned |
| G. Entities | Sculpt, rig, animation | Planned; needs an artist or licensed base |

## Textures

`python3 Tools/fetch_textures.py DIR 2k` downloads the CC0 Poly Haven textures used in the previews. They are not stored in the repository.
