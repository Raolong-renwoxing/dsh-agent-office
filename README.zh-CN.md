<div align="center">

# 🏀 DSH Agent Office（硅谷 AI 工作室）

**把你的 DeepSeek Harness 智能体团队，变成一座会呼吸的 3D 硅谷极客工作室。**

[![Release](https://img.shields.io/github/v/release/Raolong-renwoxing/dsh-agent-office?label=下载%20Release&color=f5cf76)](https://github.com/Raolong-renwoxing/dsh-agent-office/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-34d399.svg)](package.json)

**[English](README.md)** · **简体中文** · **[한국어](README.ko.md)** · **[日本語](README.ja.md)**

</div>

一边看 AI 团队写代码、跑测试、翻阅代码库，一边看他们空闲时去喝手冲咖啡、跑步撸铁、打半场篮球——全程 **1080p 微缩手办画质**、**360° 自由旋转**，并且完全基于 CPU 轻量运行，不抢占显卡资源。

---

## 📸 实景一览

### 🌙 硅谷深夜模式
![硅谷深夜模式工作室](docs/images/studio-night-1080p.png)

### ☀️ 加州暖阳白昼模式
![加州暖阳白昼模式工作室](docs/images/studio-daylight-1080p.png)

### 🔍 放大查看微缩手办与实时动态
轻点任意工程师或工位，左下角即刻弹出实况卡片，查看他此刻正在做什么、在想什么。

![微距特写与实况检视卡](docs/images/studio-closeup-1080p.png)

---

## 🌟 工作室里有什么

- **🏀 室内半场篮球场**：轻点东南角篮筐或篮球，就能来一记高抛物线空心三分球！没有任务时，你的 Agent 们也会自己走到场边投篮放松。
- **🏋️ 极客迷你健身区**：西南角配备智能跑步机、奥林匹克杠铃卧推架与哑铃架，点一下就能触发跑步或卧推 PR 动画。
- **🐾 招财猫、橘猫与手冲咖啡吧**：轻点陶瓷招财猫祈福、摸摸打盹的小橘猫、去咖啡吧冲一杯瑰夏咖啡提速，或者拨弄一下龟背竹叶片。
- **🧩 拖入你的 `.vox` 桌面手办**：直接把任意 **MagicaVoxel `.vox`** 模型文件拖进画面里，就能作为专属摆件放进工作室地板。
- **☀️ 昼夜光影一键切换**：点击墙壁灯具或右上角 `☀️ / 🌙`，随时在「深夜湾区夜景」和「加州阳光 Loft」之间切换。
- **🪶 轻快不挑电脑**：旋转视角时自动保持丝滑高帧率，停手瞬间自动锐化为 **1080p 微缩手办级细节**，普通轻薄本也能流畅运行。

---

## 📦 一分钟快速安装（无需自己编译）

1. 前往 [**Releases 页面**](https://github.com/Raolong-renwoxing/dsh-agent-office/releases) 下载最新的 **`dsh-agent-office-v*.zip`** 并解压。
2. 运行安装脚本：
   - **Windows**：直接双击 **`install.bat`**
   - **macOS / Linux**：终端执行 `./install.sh`（或 `node install.mjs`）
3. 重启 **DSH Desktop**，在对话顶栏或左侧栏点击 **像素工坊** 即可全屏开启！

> 安装前提：本机已安装 **Node.js 22+**，且至少打开过一次 **DSH Desktop**。

---

## 🎮 操控指南

| 操作 | 效果 |
| --- | --- |
| **右键拖拽** / **`Q` `E`** / **`←` `→`** | 360° 旋转俯仰观察工作室 |
| **左键拖拽** | 移动画面视角 |
| **鼠标滚轮** | 放大微距欣赏手办细节 / 缩小看全景 |
| **双击画面** 或 **`R`** | 一键复位默认视角 |
| **左键点击物品/人物** | 投篮、健身、冲咖啡、撸猫或检视实时任务详情 |
| **拖入 `.vox` 文件** | 导入你的自定义 3D 体素摆件 |

---

<details>
<summary>🛠️ 开发者说明：从源码构建与预览</summary>

```bash
git clone https://github.com/Raolong-renwoxing/dsh-agent-office.git
cd dsh-agent-office
npm install
npm run build
npm test
npm run preview      # 启动独立预览：http://127.0.0.1:4173
npm run release:pack # 生成可供分发的 .tgz 与一键安装 .zip
```

</details>

## 📄 开源协议

[MIT](package.json)
