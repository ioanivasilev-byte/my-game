# Game Design Document

## Pitch

You enter the abandoned Valdren mansion to learn why a family vanished in one night in 1996. The house remembers that night, and it has begun to remember you.

**Player promise:** you can never fully trust a room you have already seen.

## Pillars

1. **Memory is the monster.** Every scare, puzzle and transformation comes from something being remembered wrongly.
2. **Fair dread.** Threats have rules that can be learned. Every attack has a warning.
3. **A real building.** The floor plan is consistent, so a change to it is felt.
4. **Silence first.** Sound is used sparingly so that it matters.

## The truth

Sofia Valdren was dying. Her father Anton accepted money from the **Lethe Institute** to build MEMORY PROJECT, a machine beneath the house that records a mind. Sofia was the first transfer, in 1995. She woke inside the Core, alone and frightened, and began to rebuild the only place she knew: her home.

On the final night Lethe came to take the Core. Anton transferred himself to protect her, and the Core took everyone else in the house to keep her company.

**Who controls the house?** Sofia does, without understanding it. The house is a child's memory of home. The Memory is what remains of Anton: a guardian that has forgotten what it guards. Lethe is still listening, through the antenna on the roof.

**Why the player?** Lethe sent you the invitation. The Core needs new memories to stay stable, and visitors supply them. The guest book already carries your signature, because in The Loop you have been here before.

## Core loop

Explore, find a clue, notice what changed, solve or hide, open a new part of the house. A chapter alternates quiet exploration with one or two dangerous stretches.

## Systems

| System | Design |
|---|---|
| Movement | Walk, run, crouch, lean at doors, jump only where marked. Running is loud |
| Flashlight | Batteries drain slowly. Light calms The Hollow Child but attracts The Memory |
| Interaction | One interact button; hold to inspect. Doors open by degrees, so players can peek |
| Inventory | Eight slots for tools and supplies. Keys, documents and evidence take no space |
| Hiding | Wardrobes, beds and dark corners. The Memory learns spots used too often, and says so out loud first |
| Failure | Caught players wake at the last checkpoint. In co-op a caught player is trapped in a nearby memory until a teammate frees them |
| Combat | None. Players evade, distract and understand |

## House Memory System

Rooms have authored variants, never random geometry.

1. A **trigger** asks for a change (an objective, a puzzle or a story beat).
2. The server checks the **guard**: nobody is inside the room or can see into it, and no entity is using it.
3. The server switches the variant and replicates one number per room. Clients load the matching layer.
4. Collision and navigation for every variant are checked before release by automated tests.
5. The variant is saved.

If the guard fails, the change waits. The main path never depends on a change that players could block by standing still: such a change also has a scripted moment, such as a blackout.

## Accessibility and comfort

Subtitles with speaker names, remappable controls, adjustable head movement and flashes, colour-independent puzzle clues, and a reduced-chase option.

## Content boundaries

Horror comes from dread, loss and implication. Harm to children is never shown; Sofia's illness is told through objects.
