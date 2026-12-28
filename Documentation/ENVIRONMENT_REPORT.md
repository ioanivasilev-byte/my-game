# Environment Report

Measured on 2026-12-28 in the cloud session.

| Item | Result |
|---|---|
| System | Linux, 4 CPU cores, 15 GB memory, no GPU |
| Python | 3.13.18 |
| Blender | `bpy` 5.3.1 from PyPI. `download.blender.org` is blocked by the network settings but is not needed |
| Compilers | GCC 13.3, Clang 18.1, CMake, Ninja |
| Git LFS, ffmpeg | Available |
| Unreal Engine, Visual Studio | Missing |
| Textures | Poly Haven (CC0) downloads work. ambientCG search works, its downloads are blocked |

## Automation

| Tool | How it is driven | Status |
|---|---|---|
| Blender | Python scripts, no window | Working |
| Unreal Editor | Unreal 5.8's experimental MCP server lets Claude operate the running editor | Not tested; needs the owner's computer |
| Unreal builds | Unreal's command-line build tools | Not tested; needs the owner's computer |

## Setting up the Windows computer

1. Install Unreal Engine 5.8 from the Epic Games Launcher.
2. Install the Visual Studio version and components listed in the [5.8 release notes](https://dev.epicgames.com/documentation/unreal-engine/unreal-engine-5-8-release-notes?lang=en-US).
3. Install Git with Git LFS, and clone this repository.
4. Open the folder in Claude Code on that computer and ask it to start Phase 3 from `PROJECT_STATUS.md`.
5. When the Unreal project exists, enable the `ModelContextProtocol` and `AllToolsets` plugins, start the server with `ModelContextProtocol.StartServer` in the editor console, and create Claude's connection file with `ModelContextProtocol.GenerateClientConfig ClaudeCode`.
