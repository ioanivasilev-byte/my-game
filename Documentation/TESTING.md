# Testing

## Running now

| Check | Command | Covers |
|---|---|---|
| Data | `python3 Tools/validate_data.py` | Overlaps, doors, stairs, locks, chapter order, time targets |
| Data tests | `python3 Tests/test_data.py` | Breaks the data in 10 ways and expects each to be caught |
| Placement tests | `python3 Tests/test_placement.py` | Every door has a wall and leaf; every room is floored and covered; no duplicates |
| Kit | `python Blender/PythonScripts/verify_kit.py` | Every FBX, after re-import |
| By eye | `render_preview.py` | Defects numbers miss |

## Planned in Unreal

| Area | Tests |
|---|---|
| Gameplay | Functional tests per interaction; walk every room; try to leave the world |
| Saving | Save and load at every objective, compare full state |
| House memory | Each variant: collision, navigation, no player or item trapped |
| AI | Every entity warns before attacking; hunts end; no stuck navigation |
| Multiplayer | Two to four clients with 150 ms delay and 2% packet loss; host and client leaving at each stage |
| Performance | Fixed camera path per floor, compared with the previous build |

Playtests start with the vertical slice: at least five people who have not seen the game. Record time per objective and replace the estimates in `campaign.json`.
