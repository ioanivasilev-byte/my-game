# Technical Architecture

The data and Blender parts exist. The Unreal part is a design that has not been built.

## Data flow

```
world.json ──► build_placement.py ──► placement.json ──► Unreal level
     │                                                      ▲
     ├──► validate_data.py (geometry, locks, campaign)      │
     └──► generate_docs.py (documents, plans)     FBX kit ──┘
```

Validation plays the campaign in order with its locks, holding only main-path items. It fails if an objective is unreachable, a key sits behind its own door, a chapter can be entered early, or a stair does not line up.

## Unreal modules

One game module to start, `HouseRemembers`, with folders per system. Splitting it into several modules can wait until build times justify it.

| System | Main classes | Notes |
|---|---|---|
| Player | `AHouseCharacter`, `AHousePlayerController`, `AHousePlayerState` | Enhanced Input |
| Interaction | `IInteractable`, `UInteractionComponent` | Client traces, server validates |
| Inventory | `UInventoryComponent`, `UItemDefinition` (data asset) | Replicated list |
| Puzzles | `APuzzleBase`, `UPuzzleDefinition` | IDs match `puzzles.json` |
| House memory | `UHouseMemoryComponent` on the game state, `URoomDefinition` | Room IDs match `world.json` |
| Story | `UCampaignSubsystem` | Gameplay Tags hold flags such as `power_ground` |
| Entities | `AEntityBase`, `UEncounterDirector` | Behavior Trees |
| Saving | `UHouseSaveGame` | Versioned; written by the host only |

C++ holds rules, networking and saving. Blueprints hold presentation, timing and per-room scripting.

## World

One persistent level. Each floor is a streamed sub-level, and each room variant is a separate streamed layer. World Partition is only worth testing for the grounds; the house is about 48 × 32 m and gains nothing from it.

## Rendering

Lumen, Nanite and Virtual Shadow Maps for the high setting. The low setting must run without hardware ray tracing. Candle and flashlight shadows are the main cost: at most four shadow-casting lights may affect one view. Target 60 fps at 1440p on the recommended PC, which is still to be chosen.

## Saving

Saved: chapter, flags, evidence, inventory, puzzle steps, room variants, checkpoint, decisions. Written to a temporary file and then swapped, with one backup kept.
