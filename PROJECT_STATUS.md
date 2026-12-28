# Project Status

Last updated: 2026-12-28

**Phase:** 1 done, 2 built and verified in Blender. Nothing is playable; there is no Unreal project yet.

## Completed

- Environment audit, design documents and roadmap.
- 59 areas (51 indoor), 78 connections, 11 puzzles and five chapters as validated data.
- 29 FBX modules with collision.
- Generated shell for all five levels, 1050 module placements.

## Build and tests

| Check | Result |
|---|---|
| Data validation | 0 errors |
| Data and placement tests | 18 of 18 pass |
| Kit re-import check | 29 of 29 modules pass |
| Unreal build | Not run: engine not available |
| Import of the kit into Unreal | Not tested |

## Known issues

- The kit is clean and geometric: no damage, carving or sculpted edges yet.
- The laboratory shell uses the Gothic kit until its own kit exists.
- Roofs are flat slabs. The pitched roof, tower and buttresses are modelled but not placed.
- Secret doors are open archways with no disguise. The elevator and the well shaft have no geometry.
- Only the Grand Entrance has a vault and props, and the props are placed only in the preview render.
- The exterior has a layout but no models.
- Playtime (8.8 h main, 2.3 h optional) is an estimate, not a measurement.

## Next

1. Owner has a Windows PC. Its hardware and installed software are not checked yet, and cloud sessions cannot reach it. Follow `Documentation/ENVIRONMENT_REPORT.md`, then work in a session on that PC and audit it first.
2. On that PC: create the Unreal 5.8 C++ project in `UnrealProject/`, import one module, then the kit, then place the shell.
3. Possible without Unreal: guest bedroom set and its changed variant, then the detail pass on the entrance.
