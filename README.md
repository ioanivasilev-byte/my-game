# BLACKOUT — Tactical Operations

A realistic, browser-based tactical first-person shooter built with **Three.js, TypeScript, Vite and React**.

Fight across two maps in five game modes against AI squads — or **online with friends**.

## Maps

* **ABANDONED CITY** — an Eastern-European district of prefab panel blocks, a brick apartment house, shops,
  a pedestrian underpass, a warehouse, a factory, garages and ruins. Large, with many routes.
* **RAIL DEPOT** — a freight yard: five tracks full of box, tank, flat and hopper wagons, a derailed boxcar,
  a station platform, a footbridge over the tracks, a signal box, a locomotive shed with a gallery,
  a loading-dock warehouse, a container yard and fuel tanks. Tighter and faster.

Pick the map under **PLAY** (offline) or in the room lobby (online — the host chooses).

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
```

Production build: `npm run build` then `npm run preview`.

A WebGL2-capable browser is required (Chrome, Edge, Firefox). A discrete GPU is recommended for the High and
Ultra presets.

## Controls

| Key | Action |
| --- | --- |
| W A S D | Move |
| Shift | Sprint |
| Ctrl / C | Crouch (C is handy because Ctrl+W closes browser tabs) |
| Space | Jump |
| Right mouse | Aim down sights / scope |
| Left mouse | Fire |
| R | Reload |
| 1 / 2 | Primary / secondary (mouse wheel and Q also swap) |
| 3 / G | Throw frag grenade |
| V | Knife |
| H | Smoke grenade (AI cannot see through smoke) |
| T | Weapon light (on by default at night) |
| 4 / 5 / 6 | Killstreaks: UAV (3 kills), airstrike (5), attack helicopter (7) |
| E (hold) | Plant / defuse bomb, buy at Survival stations |
| Tab | Scoreboard |
| Esc | Pause menu |

## Game modes

* **Team Deathmatch** — 5 v 5, first to **30 eliminations** or the leader after **10:00**.
* **Domination** — hold flags A / B / C; every owned flag scores. First to 150.
* **Search & Destroy** — no respawns. Attackers plant the bomb at site A or B, defenders defuse. First to 4 rounds, sides swap.
* **Survival** — co-op waves of increasingly tough enemies; earn money and buy weapons, armor and ammo at wall stations.
* **Gun Game** — every kill promotes you to the next weapon; a knife kill demotes the victim.
* AI difficulty: Recruit / Regular / Veteran.
* You redeploy 5 s after death, at the safest blue spawn point (away from and out of sight of enemies).
* Victory / defeat screen with personal stats (K/D, headshots, accuracy, damage, MVP), restart or menu.

## Online multiplayer

Rooms with 5-letter codes, up to 8 players. The room host runs the bots and the match rules; every other player
simulates their own soldier and the host keeps everyone in sync over WebSocket. Empty slots are filled by bots.
Modes: co-op versus AI (all players on blue) or players versus players (pick blue or red in the lobby).

**How to play:** PLAY → type your callsign → **CREATE ROOM** → send the code to your friends → they open the
same address, go to PLAY and **JOIN** with the code → the host presses **START MATCH**.

**Connection — Supabase Realtime (default).** Rooms, the room list and all game messages go through a Supabase
project (`.env`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY` — the publishable key, safe in the browser). Nothing to
host: every copy of the game, wherever it runs (`npm run dev` on each friend's computer, Vercel, Render…), meets in
the same lobby. Each player sends about 10 batched updates a second; a free Supabase project allows 100 realtime
events a second, which comfortably covers 2–3 human players (bots are free).

**Connection — own relay (optional).** Build with `VITE_NET=ws` to use the Node relay instead (`server/relay.mjs`,
WebSocket on `/ws`): it runs inside `npm run dev` and in `npm start`; `render.yaml` deploys it on Render.
Everybody then has to open the same server.

## Progression

* **XP and levels** (1–40) saved in the browser: kills, medals, wins and challenges give XP. Weapons unlock by level
  (VX-9 at 2, M-12 at 4, RS-338 at 6).
* **Attachments** unlock with kills per weapon and are visible on the gun: extended mag, suppressor (quiet shots,
  no muzzle flash), vertical grip (less recoil), tactical laser (better hip fire). Up to three at once.
* **Camos:** Woodland, Urban, Digital, Tiger and Gold — earned with kills and headshots per weapon.
* **Challenges** (ARMORY → CAREER) with XP rewards; the end screen shows XP gained, level-ups and unlocks.

## Features

**Graphics**
* PBR materials with CC0 photo-scanned textures (albedo, normal, AO/roughness/metalness) from Poly Haven.
* HDR sky with image-based lighting, a dusk sun casting shadows that follow the player, exponential fog.
* Pooled dynamic point lights for street lamps, fires and interiors (count limited per quality preset).
* Post-processing: GTAO ambient occlusion, bloom, ACES tone mapping, SMAA, and a colour grade with vignette,
  film grain, chromatic aberration, damage and low-health effects.
* Particles: muzzle smoke, impact sparks/dust per surface, blood, tracers, explosions, fire, drifting dust.
* Bullet holes and scorch decals, shattering windows, explosive barrels with chain reactions.

**World** — every building is modelled with real wall thickness, door and window openings, stairs and slabs.
Enterable interiors include the brick apartment house (two floors, collapsed floor, breached walls),
three shops (grocery, pharmacy, café), the warehouse with mezzanine office, the factory hall with control room,
open garages, a ruined building and the underpass. Procedural sedans and a burned bus, containers, fences,
playground, dead trees and GLTF props provide cover.

**Player** — acceleration-based movement, sprint, crouch (with low-ceiling check), jump, fall damage,
footsteps that depend on the surface, head bob, weapon sway, landing dip, recoil with recovery, health + armor
with regeneration.

**Weapons** — KV-12 assault rifle, VX-9 SMG, RS-338 bolt-action sniper (scope overlay), M-12 pump shotgun
(shell-by-shell reload), P-17 pistol, and frag grenades. Each has its own fire rate, damage falloff, spread,
recoil pattern, magazine, reload animation, procedurally modelled first-person model and synthesized sound.

**AI** — a finite state machine (patrol, investigate, engage, take cover, flank, evade grenade) with
perception (field of view, line of sight, awareness build-up), hearing (gunfire, explosions, footsteps),
team intel sharing, squad leaders, cover selection from the navigation graph, burst fire with reaction time and
aim error, reloading and grenade throws. Navigation uses an automatically generated multi-floor nav graph and A*.

**Optimization** — static geometry merged per material and per 32 m chunk (few draw calls, frustum-culled),
instanced rendering for windows, balconies, trees, rubble, sandbags and props, LOD for vehicles and soldiers,
uniform-grid collision queries, and Low / Medium / High / Ultra presets (resolution scale, shadow map size and
distance, AO, bloom, SMAA, light count, particle density, anisotropy, draw distance).

**Audio** — fully procedural Web Audio: per-weapon gunshots with distance filtering and urban reverb, 3D HRTF
positioning, reload/bolt/pump mechanics, surface-dependent footsteps and impacts, bullet whizz, explosions,
glass, hit markers, ambient city wind and distant sounds, tinnitus muffling, and generative menu music.

## Project structure

```
src/
  core/      Engine (renderer + post FX), Game (match orchestration), Director (main loop & phases),
             Input, Settings, Store, math, types
  player/    First-person controller
  weapons/   Weapon data, procedural weapon models, viewmodel animation, player weapon system
  enemies/   Soldier model (procedural, IK-animated) and Bot AI
  world/     City map, structures, collision world, navigation graph, materials, props, vehicles, atmosphere
  combat/    Hitscan ballistics, grenades, visual effects
  systems/   Team Deathmatch rules, operators, particle system
  ui/        React screens: loading, main menu, operators, armory, settings, HUD, pause, end screen
  audio/     Procedural audio engine
  assets/    Asset manifest, loader, procedural textures
public/assets/  CC0 textures, models and HDRI
```

## Credits

All textures, the HDRI (*Industrial Sunset 02 Puresky*) and the props (barrel, road barrier, crates, boxes,
tyre, trash bag, street lamp, utility box, covered car) are from [Poly Haven](https://polyhaven.com) and are
licensed **CC0**. Weapons, vehicles, buildings, sounds and music are generated procedurally in code.

The guns (`public/assets/guns/`) are this project's own shapes (`src/weapons/WeaponModels.ts`), finished in Blender by the
scripts in `tools/weapons/`: `export.cjs` → `bake.py` → `unpack.py` → `pack.mjs`. After changing a gun's shape, run them again for it.

The soldiers (`public/assets/soldier/`) are built by the scripts in `tools/soldier/` from the **CC0** base mesh, skins, clothes
and gloves of the [MakeHuman community](https://static.makehumancommunity.org/). Vest, helmets, pouches and other gear are modelled by
the scripts; all movement is computed in code.

The trees and shrubs (`public/assets/trees/`) are baked by `tools/trees/` from **CC0** scans by [Poly Haven](https://polyhaven.com).

The animals (`public/assets/animals/`, baked by `tools/animals/`) are built on these models, all licensed
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); coats, poses and sizes were changed (also listed in the game: SETTINGS → Who made the 3D models):

- Goat: ["goat animation"](https://sketchfab.com/3d-models/6efcfd71eb54471da0ddeccc79336d80) by dinomaster
- Cow: ["Cow"](https://sketchfab.com/3d-models/99d333e3b4e4470a8d7d38436489c001) by Josué Boisvert
- Chicken: ["Chicken"](https://sketchfab.com/3d-models/98830a78e8c54354a7fbe5ca8346fbf9) by pooiloui2
- Pigeon: ["pigeon - 3dModel - Free"](https://sketchfab.com/3d-models/e3ee02557a7d43a59ac030f5292aa2d3) by velvel
- Pigeon in flight: ["Свободная 3д модель голубя со скилетом"](https://sketchfab.com/3d-models/b541d3a39e0c457eabbb4ddfa801d953) by HAMSTERXP
- Crow: ["Crow"](https://sketchfab.com/3d-models/d5a9b0df4da3493688b63ce42c8a83e2) by Alexei Ostapenko
- Seagull: ["Seagull"](https://sketchfab.com/3d-models/dc42ffc81c86480e9e7f7752fa134174) by Dayvable

## Playing on a phone

Open the game in the phone's browser and turn the phone sideways (landscape). Touch devices get on-screen controls automatically (`?touch=1` forces them on a desktop, `?touch=0` turns them off):

- **Left side**: drag anywhere for the movement stick (push to the edge to sprint).
- **Right side**: drag to look around.
- **FIRE** (right, plus a second one on the left): hold to shoot, drag while holding to aim.
- **AIM**, **CROUCH**, **JUMP**, **RELOAD**, and a row with weapon swap, frag, smoke, knife, use, flashlight and night vision (NVG, night only).
- Killstreak buttons appear when a streak is ready; **SCORE** and **II** (pause) are at the top.

Phones start on Low graphics quality; change it in SETTINGS.

## Seeing in the dark

- **N** toggles night-vision goggles on night maps (green amplified image).
- Teammates always have a name and chevron over their heads, in their team colour.
- An enemy under your crosshair (with a clear line of sight) gets a red name tag and the crosshair turns red; it turns blue over a teammate.

## Performance

- **Dynamic resolution** (Settings, on by default) lowers the render resolution when the frame rate drops under ~50 FPS and raises it again when there is headroom. Turn it off to pick a fixed **render scale** (50–100%). **Show FPS** displays the frame rate and the current scale.
- Detailed scanned props (barriers, lamps, crates) switch to simplified versions beyond a short distance, and are grouped per map area so off-screen ones are skipped.
- Soldiers are drawn as one skinned mesh per material (about 15 draw calls instead of 50), and static decor such as cars is merged per material.
- Phones use the same presets tuned for mobile GPUs: no ambient occlusion, native screen density on Ultra (2x on the other presets), image sharpening (adjustable under SHARPNESS), fewer dynamic lights, smaller shadow maps and range, bigger merge chunks.
