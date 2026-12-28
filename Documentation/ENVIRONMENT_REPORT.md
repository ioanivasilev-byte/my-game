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

Epic's [recommended PC](https://dev.epicgames.com/documentation/unreal-engine/hardware-and-software-specifications-for-unreal-engine?application_version=5.8): Windows 11, quad-core CPU at 2.5 GHz or faster, 32 GB memory, DirectX 12 graphics card with 8 GB or more.

1. Install Unreal Engine 5.8 from the Epic Games Launcher.
2. Install Visual Studio 2026 (recommended) or 2022 version 17.14 or later. In its installer select *Desktop development with C++*, *Game development with C++*, *.NET desktop development* and *.NET Multi-platform App UI development*. Epic's [setup page](https://dev.epicgames.com/documentation/unreal-engine/setting-up-visual-studio-development-environment-for-cplusplus-projects-in-unreal-engine?application_version=5.8) lists the compiler (MSVC 14.50) and Windows SDK (10.0.26100) versions it recommends.
3. Install Git with Git LFS, then clone the working branch into a normal folder:
   `git clone -b claude/fervent-dijkstra-z8ph08 https://github.com/ioanivasilev-byte/my-game.git`
4. Open that folder in a Claude Code session that runs on the computer, not in the cloud, and ask it to start Phase 3 from `PROJECT_STATUS.md`.
5. That session creates the Unreal project, then connects to the editor: enable the `ModelContextProtocol` and `AllToolsets` plugins, run `ModelContextProtocol.StartServer` in the editor console, then `ModelContextProtocol.GenerateClientConfig ClaudeCode`.
