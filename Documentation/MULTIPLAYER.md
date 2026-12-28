# Multiplayer

Design only. Nothing here has been implemented.

**Model:** 1–4 players on a listen server: one player hosts, and the host's game decides everything. Singleplayer runs the same code with one player.

| State | Owner | Sent to clients as |
|---|---|---|
| Movement | Server, with client prediction | Unreal's character movement |
| Doors, drawers, switches | Interactable actor | Replicated state; clients play the animation |
| Inventory | Player state | Visible to its owner only; key items are shared by the team |
| Puzzles | Puzzle actor | Replicated step values, never client results |
| Entities | Server AI | Movement plus a replicated state for sound and animation |
| Room variants | Game state | One small number per room |
| Story flags and evidence | Game state | Replicated set of tags |
| Cinematics | Server starts them | Replicated start time, so late joiners skip ahead |

**Requests:** clients ask, the server checks distance, line of sight and requirements, then acts.

**Sessions:** create, find, join by invitation and leave, using Unreal's online session interface. Local network first, then Steam or Epic Online Services.

**Joining late:** allowed at checkpoints; the client receives current state, not history.

**Losing the connection:** a client returns to the menu with a clear message and can rejoin. If the host leaves, the session ends from the last autosave. Host migration is not built into Unreal and is out of scope for the first release.

**Save ownership:** the campaign belongs to the host. Guests keep achievements and discovered documents only.

**Difficulty:** more players bring stricter hearing and wider puzzles, never more health for enemies.
