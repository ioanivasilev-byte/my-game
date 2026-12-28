# Project Audit

Date: 2026-12-28.

| Question | Finding |
|---|---|
| Existing files | The `main` branch, which this work started from, held only a two-line `README.md` |
| Other branches | Seven `claude/*` branches hold unrelated projects by the owner, about 230 MB in total. The first version of this audit missed them. They were not changed |
| `.uproject`, C++ modules, plugins, assets | None |
| Unreal Engine 5.8 | Not installed in the audited environment |
| Blender | No application, but Blender 5.3.1 works as the `bpy` Python module: modelling, FBX export and Cycles rendering were all tested |
| Owner's computer | Not connected, so its hardware and software are unknown |

## What this means

- Design, data, Blender modelling, export and tests can be done in the cloud.
- Anything Unreal (C++ builds, materials, lighting, AI, multiplayer, packaging) needs a Windows computer with Unreal 5.8. None of it has been started, and no uncompiled Unreal code was added to look like progress.

## Risks

| Risk | Effect | Response |
|---|---|---|
| An 8–10 hour photorealistic game is normally the work of a studio over years | The whole scope may never ship | Finish the vertical slice first, then decide scope from how long it really took |
| Faces, bodies and creature animation cannot reach AAA quality from scripts | Entities look weak | Keep entities mostly unseen or silhouetted; budget for artists, MetaHuman or licensed assets |
| Voice, music and sound need recordings | Horror depends on them | Licensed libraries and voice actors; plan before Chapter 1 |
| Transforming rooms during co-op | Players stuck in walls or out of sync | Fixed variants, switched by the server only while unseen and empty |
| Playtime is an estimate | Campaign could run short | Measure in playtests, chapter by chapter |
