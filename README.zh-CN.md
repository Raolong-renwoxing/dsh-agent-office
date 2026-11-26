<div align="center">

# 🏀 DSH Agent Office (`dsh-plugin-agent-foundry`)

**DeepSeek Harness 硅谷 AI 极客工作室可视化插件 —— 纯 CPU 真 1080p 微缩 3D 手办渲染引擎**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](package.json)
[![Pure CPU](https://img.shields.io/badge/Render-纯CPU真1080p-f5cf76.svg)](#核心特性)
[![Tests](https://img.shields.io/badge/Tests-13%2F13%20通过-34d399.svg)](#本地开发与预览)

**[English](README.md)** · **简体中文** · **[한국어](README.ko.md)** · **[日本語](README.ja.md)**

</div>

将 **DeepSeek Harness (DSH Desktop)** 中正在运行的多智能体实时任务流，映射为一座可 360° 自由旋转、1:1 实况联动的 **硅谷旗舰 AI 工作室**：内置室内半场篮球场、极客健身区、三屏电动升降工位、液冷算力终端以及原生 MagicaVoxel `.vox` 微缩 3D 手办摆件——全程 **100% 纯 CPU 渲染（零 WebGL / 零 GPU / 零第三方 3D 库依赖）**。

---

## 📸 实机画面展示

### 🌙 硅谷深夜极客工作室（真 1080p 微缩手办模式）
![硅谷深夜极客工作室 1080p](docs/images/studio-night-1080p.png)

### ☀️ 加州暖阳白昼模式
![加州暖阳白昼模式 1080p](docs/images/studio-daylight-1080p.png)

### 🔍 微距放大与实况检视卡片
![真 1080p 微距放大与实况检视卡](docs/images/studio-closeup-1080p.png)

---

## ✨ 核心特性

### 1. 纯 CPU 真 `1920×1080` 微缩 3D 手办引擎
- **双分辨率自适应管线**：静止观赏时自动输出真 **`1920×1080`** 微缩树脂手办画质（`renderScale = 2`）；当 360° 拖拽旋转或切换倾角时瞬间切至 `960×540` 保证丝滑流畅，停手约 `0.12s` 后无缝回归 **`1080p`**。
- **静态预烘焙 + 不相交脏矩形局部刷新**：地板、球场标线、窗外光束、墙体与静止家具一次性烘焙缓存；每帧仅对移动中的工程师、篮球抛物线轨迹及发光体合并脏矩形做局部重绘与上传。
- **手办级曲面光影与材质**：离线烘焙 26 邻域体素环境光遮蔽（AO）、`3×3×3` 平滑曲面法线、12 阶 Oklab 感知渐变与陶瓷/金属 Blinn-Phong 高光点、4×4 Bayer 抖动斜向投影及 Sel-Out 渗线描边。

### 2. 100% 实况 DSH 事件强绑定（无回放、无模拟假数据）
- 宿主插件（`src/host/index.ts`）通过 SSE 实时聚合主会话与子智能体树事件（`turn/*`、`step/*`、`tool/call`、`tool/result`、`todo/write`、`team/task`、`job/*`、`approval/*`、`compaction/*`、`request/context`、`agent/assistant-stream`）。
- **硅谷工作室空间映射**：
  - **中央原木升降主工位**：绑定主工程师实时思考与流式输出速率。
  - **北侧 Loft 独立工位**：子智能体加入时推开玻璃门入驻工作。
  - **原木黑钢代码库档案柜**：动态生成并高亮实时读写的仓库目录扇区。
  - **液冷 GPU / CI 算力终端**：映射 `shell` / 终端 / 测试命令执行火花与液冷流光。
  - **全息云端 API 枢纽与卫星全网基站**：映射外部 `mcp__*` 工具及网页检索调用。
  - **无框玻璃 Sprint 敏捷白板**：1:1 实时同步 `todo/write` 与 `team/task`。
  - **玻璃刷卡安全门禁 & 记忆压缩舱**：实时对应高危操作人工审批拦截与上下文压缩流程。

### 3. 室内半场篮球场、极客健身区与 `.vox` 摆件生态
- **东南角室内半场篮球场**：金枫木条纹地板、勇士蓝三秒区、三分弧线、钢化玻璃篮球架与 3D 橘色篮球。支持 **点击篮筐或篮球触发真实 3D 高抛物线空心入网（Swish）与回弹**，工程师待命空闲时也会主动上场打半场。
- **西南角极客健身区**：防滑拼接地垫搭配 **智能电动跑步机**（点击启动动态跑带与心率大屏）、**奥林匹克杠铃卧推架**（红蓝配重片点击推举）以及 **三层哑铃架与壶铃**。
- **MagicaVoxel `.vox` 原生支持**：内置零依赖 `.vox` v150 二进制解析/序列化器，默认搭载 `34×30×42` **陶瓷招财猫** 与 `36×36×44` **镂空龟背竹**，并支持将本地任意 `.vox` 模型文件 **直接拖入画布** 作为工作室桌面手办。

---

## 🎮 操控与快捷键

| 操作 | 交互方式 |
| --- | --- |
| **360° 旋转视角** | `鼠标右键拖拽`、`Shift + 拖拽`、`Q` / `E` 或 `←` / `→` |
| **平移画布** | `鼠标左键拖拽` |
| **微距缩放** | `鼠标滚轮` |
| **一键归位视角** | `双击画布` 或按 `R` |
| **关闭实况检视卡** | `Esc` |
| **工作室趣味互动** | 轻点工程师、工站、篮球/篮筐投篮、跑步机、卧推杠铃、手冲咖啡吧、招财猫、龟背竹、橘猫或壁灯（切换昼夜光影） |
| **导入自定义模型** | 将 `.vox` 文件直接拖放至窗口内 |

---

## 🚀 本地开发与预览

运行环境要求：**Node.js >= 22**

```bash
# 安装依赖
npm install

# TypeScript 类型检查
npm run typecheck

# 构建宿主插件 (lib/index.js)、客户端插件 (lib/client.js) 及独立预览包
npm run build

# 运行全量单元测试（13 项全部通过）
npm test

# 启动独立实时预览服务（http://127.0.0.1:4173）
npm run preview
```

---

## 📦 安装到 DSH Desktop

```bash
# 先执行演练模式检查变更计划（不会修改 ~/.dsh 文件）
node scripts/install-dsh.mjs --profile desktop --dry-run

# 正式打包并安装到 DSH desktop 配置中
node scripts/install-dsh.mjs --profile desktop
```

安装完成后重启 **DSH Desktop**，在会话顶栏或左侧导航栏点击 **像素工坊** 即可全屏进入硅谷 AI 极客工作室。

---

## 📄 开源协议

[MIT](package.json)
