<div align="center">

# 🏀 DSH Agent Office

**Turn your AI coding agents into a living 3D Silicon Valley studio inside DeepSeek Harness.**

[![Release](https://img.shields.io/github/v/release/Raolong-renwoxing/dsh-agent-office?label=Download%20Release&color=f5cf76)](https://github.com/Raolong-renwoxing/dsh-agent-office/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-34d399.svg)](package.json)

**English** · **[简体中文](README.zh-CN.md)** · **[한국어](README.ko.md)** · **[日本語](README.ja.md)**

</div>

Watch your AI team think, browse files, run tests, take coffee breaks, hit the gym, and shoot half-court 3-pointers — all in **crisp 1080p 3D** with full **360° camera rotation**, running smoothly on your CPU with zero GPU drain.

---

## 📸 Inside the Studio

### 🌙 Silicon Valley Night Mode
![Silicon Valley Night Mode Studio](docs/images/studio-night-1080p.png)

### ☀️ California Sunlight Daylight Mode
![California Sunlight Daylight Mode Studio](docs/images/studio-daylight-1080p.png)

### 🔍 Zoom In & Inspect Every Engineer
Click any character or station to peek at live status, active tasks, and real-time thoughts in the floating inspector card.

![Macro Close-Up & Live Inspector](docs/images/studio-closeup-1080p.png)

---

## 🌟 What You Can Do

- **🏀 Play Half-Court Basketball**: Click the hoop or basketball in the southeast court to launch a 3-point swish shot! When your agents finish their tasks, they'll wander over for a pickup game too.
- **🏋️ Hit the Mini Gym**: Click the smart treadmill or Olympic barbell rack in the southwest corner to kick off a workout while your agents take a breather.
- **🐾 Studio Mascots & Espresso Bar**: Pull a pour-over espresso shot, pet the napping ginger cat, pat the ceramic **Lucky Cat** for a fortune, or tap the Monstera plants.
- **🧩 Bring Your Own 3D Desk Toys (`.vox`)**: Drag and drop any **MagicaVoxel `.vox`** file straight onto the screen to place it on your studio floor.
- **☀️ Switch Lighting Anytime**: Click the wall lights or the `☀️ / 🌙` button to toggle between **Silicon Valley Night** and **California Daylight**.
- **🪶 Laptop-Friendly Performance**: Engineered cleanly for CPU — stays butter-smooth while rotating 360° and sharpens automatically to **1080p miniature figurine detail** when settled.

---

## 📦 1-Minute Install (No Coding Required)

1. Go to [**Releases**](https://github.com/Raolong-renwoxing/dsh-agent-office/releases) and download the latest **`dsh-agent-office-v*.zip`**.
2. Unzip the folder:
   - **Windows**: Double-click **`install.bat`**
   - **macOS / Linux**: Run `./install.sh` (or `node install.mjs`)
3. Restart **DSH Desktop** and click **像素工坊** in the top bar or sidebar to jump right into your studio!

> Requires **Node.js 22+** and **DSH Desktop** already opened at least once.

---

## 🎮 Controls

| Control | What it does |
| --- | --- |
| **Right-Click Drag** / **`Q` `E`** / **`←` `→`** | Orbit 360° around the studio |
| **Left-Click Drag** | Pan camera |
| **Mouse Wheel** | Zoom in close to inspect figurines |
| **Double-Click** or **`R`** | Reset camera view |
| **Left-Click Object** | Shoot hoops, work out, brew coffee, inspect agents & tasks |
| **Drag & Drop `.vox`** | Add your own custom 3D voxel model |

---

<details>
<summary>🛠️ For Developers: Build & Preview from Source</summary>

```bash
git clone https://github.com/Raolong-renwoxing/dsh-agent-office.git
cd dsh-agent-office
npm install
npm run build
npm test
npm run preview      # Standalone preview at http://127.0.0.1:4173
npm run release:pack # Build .tgz and installer .zip into release/
```

</details>

## 📄 License

[MIT](package.json)
