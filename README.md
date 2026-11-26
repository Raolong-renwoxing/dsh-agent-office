# 智体工坊 · Agent Foundry (`dsh-plugin-agent-foundry`)

An ambitious 2D procedural geometric micro-factory visualization, live tactical command center, and event-sourced replay theater plugin for **DeepSeek Harness (DSH Desktop)**.

## Features

- **Minimalist Procedural Geometric Micro-Factory**: 100% crisp high-DPI Canvas 2D rendering (*Mini Metro × Shapez 2 × Teenage Engineering* precision). Automatically syncs with DSH Dark (*Obsidian Blueprint*) and Light (*Archival Drafting Paper*) themes.
- **Dual Native DSH Surfaces**:
  - **Right-Hand Mini Sandbox** (`sidebar.right.pane.tab` + chat header trigger): live situational awareness beside your conversation.
  - **Fullscreen Tactical Command Center** (`main` panel + `sidebar.panellist`): one-click expansion with Fleet & Director Rail, Telemetry Inspector Drawer, and StarCraft-style Replay Scrubber.
- **Spatialized Runtime Truth**:
  - **Cortex Reactor**: 24-bar radial live token-velocity waveform driven by `agent/assistant-stream`.
  - **Workspace Sectors**: dynamically generated from real file paths touched by tools, showing thermal heat trails for file-thrashing diagnosis.
  - **Tool & MCP Manifold**: Shell Forge, Web Radar, Delivery Dock, and dynamic `mcp__*` external portals with concurrent drone fan-out.
  - **Context Hydraulic Press**: visualizes `compaction/start → prune → summary → end` events by crushing orbiting memory shards into a compressed Summary Core.
  - **Interactive Security Gate**: real `PendingApproval` bridge allowing you to stamp **准奏 ALLOW** or **驳回 REJECT** directly on the factory canvas.
  - **God-Hand Control Bar**: send real `steer` (paper-plane course correction), `queue` (sticky-note follow-up), or emergency `cancel`.
- **Event-Sourced Replay & WebM Recording**: scrub any live or cold `sessionQuery` session (`0.5x..16x`) with colored timeline markers, and export `.webm` clips straight from the canvas.
- **Procedural 8-Bit Harmonic Soundscape**: zero-asset Web Audio API synthesizer with persistent mute toggle.

## Development & Preview

```bash
npm.cmd install
npx.cmd tsc --noEmit
node scripts/build.mjs
node --test tests/*.test.mjs
node scripts/preview-server.mjs
```

Open `http://127.0.0.1:4173` for the Standalone Interactive Preview Studio (includes both Split Chat + Mini Sandbox and Fullscreen Command Center with 4 Director Scenarios & Live FX Trigger Deck).

## Installing into DSH Desktop

```bash
# Preview changes without modifying ~/.dsh
node scripts/install-dsh.mjs --profile desktop --dry-run

# Install into your desktop profile
node scripts/install-dsh.mjs --profile desktop
```
