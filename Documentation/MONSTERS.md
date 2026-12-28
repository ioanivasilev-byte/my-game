# Entities

Shared rules: a sound or light cue always comes before danger, no entity can enter a room marked as safe, and only one entity may hunt at a time. The server runs all AI. Numbers are starting values for playtesting.

## The Memory (primary)

Anton's remains: a tall figure assembled from pieces of the room it is in.

- **States:** Observe → Investigate → Stalk → Hunt → Attack → Disappear
- **Senses:** sight 18 m, hearing strong; flashlights are visible to it at double range
- **Strengths:** opens doors, causes blackouts, remembers hiding places used more than twice
- **Weakness:** loses its shape near true evidence of the past; showing it a family photograph ends a hunt once per encounter
- **Warning:** nearby clocks stop, then a low hum
- **Escape:** break sight for 8 seconds, or cross into a preserved room

## The Mourner (secondary)

Elena, veiled, always near music.

- **States:** Appear → Grieve → Follow → Accuse → Fade
- **Rule:** peaceful until a player runs, shines a light on her face, or takes something she is mourning
- **Weakness:** the lullaby calms her
- **Warning:** a single piano note, breath in cold air

## The Hollow Child (secondary)

Not Sofia herself, but her fear, given a body.

- **States:** Hide → Peek → Dart → Ambush → Flee
- **Senses:** almost blind, hears very well (crouching is nearly silent)
- **Strengths:** fast, uses vents, beds and small spaces
- **Weakness:** steady light makes it flee; thrown objects distract it
- **Warning:** giggling that stops

## The Watcher (secondary)

Inspector Voss, who only ever watched.

- **States:** Observe → Hold → Vanish → Deceive
- **Rule:** never attacks. While it is watched, the house changes elsewhere; while it is ignored, it moves closer and The Memory learns where the players are
- **Weakness:** in co-op, two players looking from different angles make it vanish at once; alone, holding its gaze for 5 seconds does the same
- **Warning:** the feeling of a held breath: room sound drops by half

## Implementation

Each entity gets an AI Controller, Behavior Tree and Blackboard using AI Perception. EQS picks hiding, stalking and vantage points. An encounter director on the server limits pressure: after a hunt, at least 4 minutes pass before the next unscripted one.
