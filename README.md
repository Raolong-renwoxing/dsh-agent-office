<div align="center">

# 🏀 DSH Agent Office (`dsh-plugin-agent-foundry`)

**Silicon Valley AI Agent Studio for DeepSeek Harness — Pure-CPU True 1080p Miniature 3D Voxel Figurine Engine**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](package.json)
[![Pure CPU](https://img.shields.io/badge/Render-Pure%20CPU%201080p-f5cf76.svg)](#key-highlights)
[![Tests](https://img.shields.io/badge/Tests-13%2F13%20Passing-34d399.svg)](#development--preview)

**English** · **[简体中文](README.zh-CN.md)** · **[한국어](README.ko.md)** · **[日本語](README.ja.md)**

</div>

Transform **DeepSeek Harness (DSH Desktop)** live agent execution into a full-screen, 360°-rotatable **Silicon Valley AI Engineering Studio** — featuring an indoor half-court basketball arena, mini gym, standing multi-monitor engineering bays, liquid-cooled compute pods, and native MagicaVoxel `.vox` figurines rendered **100% on CPU (zero WebGL / zero GPU / zero external 3D dependencies)**.

---

## 📸 Visual Showcase

### 🌙 Silicon Valley Night Mode (True 1080p Figurine Mode)
![Silicon Valley Night Mode Studio 1080p](docs/images/studio-night-1080p.png)

### ☀️ California Sunlight Daylight Mode
![California Sunlight Daylight Mode Studio 1080p](docs/images/studio-daylight-1080p.png)

### 🔍 Macro Close-Up & Live Entity Inspector (`实况检视`)
![True 1080p Close-Up Figurine & Inspector Card](docs/images/studio-closeup-1080p.png)

---

## ✨ Key Highlights

### 1. Pure-CPU True `1920×1080` Miniature 3D Figurine Engine
- **Adaptive Dual-Resolution Pipeline**: Renders settled views in true **`1920×1080`** miniature resin figurine quality (`renderScale = 2`), and drops smoothly to `960×540` during active `360°` camera orbit/tilt for fluid responsiveness before snapping cleanly back to `1080p`.
- **Static Pre-Bake + Disjoint Dirty-Rect Partial Updates**: Architecture, flooring, court markings, lighting, and stationary equipment are baked once; per-frame updates only composite merged dirty bounding boxes for moving characters, basketball arcs, and glowing indicators.
- **Tactile Material Lighting**: Combines offline-baked 26-neighbor Voxel Ambient Occlusion, `3×3×3` smoothed surface normals, 12-band perceptual Oklab ramps with Blinn-Phong ceramic/metal specular highlights, directional Bayer-dithered cast shadows, and Sel-Out depth contours.

### 2. 100% Live DSH Runtime Binding (Zero Mock / Zero Replay)
- Directly aggregates parent + child subagent event streams over SSE from the in-process Host plugin (`turn/*`, `step/*`, `tool/call`, `tool/result`, `todo/write`, `team/task`, `job/*`, `approval/*`, `compaction/*`, `request/context`, `agent/assistant-stream`).
- **Silicon Valley Studio Mapping**:
  - **Center Standing Battlestation & Nordic Rug**: Main Engineer real-time thinking & token streaming telemetry.
  - **North Loft Standing Pods**: Active delegated subagents spawned through the glass studio door.
  - **Oak & Steel Code Repo Credenzas**: Real repository sectors touched by file read/write tools.
  - **Liquid-Cooled GPU / CI Compute Pod**: Live shell / terminal / test command executions.
  - **Holographic API Cloud Hub & Satellite Uplink**: External `mcp__*` servers and web/browser tools.
  - **Frameless Glass Sprint Whiteboard**: Synchronized 1:1 with `todo/write` and `team/task`.
  - **Biometric Security Turnstile & Memory Compressor Pod**: Real human-in-the-loop approval gates and context compaction cycles.

### 3. Half-Court Basketball, Mini Gym & `.vox` Figurine Support
- **Southeast Indoor Half-Court Basketball (`半场篮球场`)**: Golden maple strips, painted blue key, 3-point arc, tempered-glass hoop, and 3D parabolic basketball shooting physics. Click the basketball or backboard anytime to launch a swish shot, or watch idle engineers step onto the court for pickup hoops.
- **Southwest Geek Mini Gym (`极客健身区`)**: Motorized treadmill (animated running belt & heart-rate screen), Olympic barbell power rack with red/blue bumper plates, and 3-tier dumbbell rack with kettlebell.
- **MagicaVoxel `.vox` Built-Ins & Drag-and-Drop**: Includes a built-in zero-dependency v150 `.vox` parser/serializer (`34×30×42` Ceramic Lucky Cat & `36×36×44` Perforated Monstera), plus drag-and-drop support for any custom `.vox` file directly onto the studio floor.

---

## 🎮 Controls & Shortcuts

| Action | Control |
| --- | --- |
| **Orbit 360°** | `Right-Click Drag`, `Shift + Drag`, `Q` / `E`, or `←` / `→` |
| **Pan View** | `Left-Click Drag` |
| **Macro Zoom (Inspect Figurines)** | `Mouse Wheel` |
| **Reset Camera** | `Double-Click` or `R` |
| **Close Entity Card** | `Esc` |
| **Interact with Studio** | Click engineers, stations, basketball/hoop, treadmill, barbell rack, coffee bar, Lucky Cat, Monstera, office ginger cat, or wall sconces (theme toggle) |
| **Import Custom Model** | Drag & drop any `.vox` file onto the canvas |

---

## 🚀 Development & Preview

Requirements: **Node.js >= 22**

```bash
# Install dependencies
npm install

# Type-check TypeScript
npm run typecheck

# Build Host plugin (lib/index.js), DSH Client plugin (lib/client.js), and preview bundle
npm run build

# Run test suite (13 tests)
npm test

# Start standalone live preview server at http://127.0.0.1:4173
npm run preview
```

---

## 📦 Installing into DSH Desktop

```bash
# Dry-run first to inspect planned changes under ~/.dsh without modifying files
node scripts/install-dsh.mjs --profile desktop --dry-run

# Pack and install into your DSH desktop profile
node scripts/install-dsh.mjs --profile desktop
```

After installation, restart **DSH Desktop** and click **像素工坊** in the conversation header or sidebar to launch the full-screen Silicon Valley Agent Office.

---

## 📁 Project Structure

```text
├── assets/vox/             # Binary MagicaVoxel .vox hero models (Lucky Cat, Monstera)
├── docs/images/            # README verification screenshots (Night, Daylight, Close-Up)
├── scripts/
│   ├── build.mjs           # esbuild bundler for host, client, and standalone preview
│   ├── generate-vox.mjs    # Procedural Ultra-HD .vox asset generator
│   ├── install-dsh.mjs     # Local DSH Desktop profile installer
│   └── preview-server.mjs  # Standalone HTTP + SSE live preview server
├── src/
│   ├── client/             # DSH Client UI slot integration & SSE store
│   ├── engine/
│   │   ├── audio.ts        # Zero-asset Web Audio procedural soundscape
│   │   ├── pixel/          # Silicon Valley palette & spatial room zoning
│   │   └── voxel/          # Pure-CPU 1080p voxel rasterizer, Oklab ramps, models & renderer
│   ├── host/               # DSH Host plugin & session tree SSE aggregator
│   ├── preview/            # Standalone preview entry
│   ├── shared/             # Pure live event normalizer & state folder
│   └── ui/                 # Floating glass HUD & live entity inspector components
├── tests/                  # Unit tests (fold, host SSE, studio zoning, 1080p dirty-rect parity)
├── cordis.patch.yml        # DSH bundle patch manifest
└── package.json
```

## 📄 License

[MIT](package.json)
