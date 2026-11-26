<div align="center">

# 🏀 DSH Agent Office

**DeepSeek Harness の AI エージェントたちが働く、3D シリコンバレー・スタジオ。**

[![Release](https://img.shields.io/github/v/release/Raolong-renwoxing/dsh-agent-office?label=Release%20ダウンロード&color=f5cf76)](https://github.com/Raolong-renwoxing/dsh-agent-office/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-34d399.svg)](package.json)

**[English](README.md)** · **[简体中文](README.zh-CN.md)** · **[한국어](README.ko.md)** · **日本語**

</div>

AI チームがコードを調べたりテストを走らせたりする様子はもちろん、合間にエスプレッソを淹れたり、ジムで筋トレをしたり、ハーフコートで 3 ポイントシュートを決めたりする姿まで、**くっきりとした 1080p 3D 画質**＆**360° 自由回転**で楽しめます。重い GPU 負荷なしで軽快に動作します。

---

## 📸 スタジオの風景

### 🌙 シリコンバレー・ナイトモード
![Silicon Valley Night Mode Studio](docs/images/studio-night-1080p.png)

### ☀️ カリフォルニア・デイライトモード
![California Sunlight Daylight Mode Studio](docs/images/studio-daylight-1080p.png)

### 🔍 ズーム＆ライブインスペクタ
エンジニアやデスクをクリックすると、現在の作業内容や思考ステータスがカードでひと目でわかります。

![Macro Close-Up & Live Inspector](docs/images/studio-closeup-1080p.png)

---

## 🌟 スタジオの楽しみ方

- **🏀 屋内ハーフコートバスケ**: 南東のゴールやボールをクリックして 3 ポイントシュート！待機中のエージェントも自動でコートに出てシュート練習を始めます。
- **🏋️ ミニジムエリア**: 南西のトレッドミルやベンチプレス台をクリックすると、ワークアウトアニメーションが発動します。
- **🐾 看板猫＆エスプレッソバー**: ハンドドリップコーヒーを淹れたり、トラ猫や陶器の招き猫をなでたり、モンステラの葉を揺らしたりできます。
- **🧩 自分だけの `.vox` フィギュアを飾る**: **MagicaVoxel `.vox`** ファイルを画面にドラッグ＆ドロップするだけで、スタジオの床にそのまま配置できます。
- **☀️ 昼夜ライトをワンクリック切替**: ウォールライトや `☀️ / 🌙` ボタンで「ナイトモード」と「カリフォルニアの陽射しモード」を切り替えられます。
- **🪶 ノート PC でも軽快**: 360° 回転中は滑らかに追従し、カメラを止めると自動的に **1080p フィギュア画質** へシャープに切り替わります。

---

## 📦 1 分かんたんインストール（ビルド不要）

1. [**Releases**](https://github.com/Raolong-renwoxing/dsh-agent-office/releases) から最新の **`dsh-agent-office-v*.zip`** をダウンロードして解凍します。
2. インストーラーを実行します：
   - **Windows**：**`install.bat`** をダブルクリック
   - **macOS / Linux**：`./install.sh` を実行（または `node install.mjs`）
3. **DSH Desktop** を再起動し、ヘッダーまたはサイドバーの **像素工坊** をクリックして起動してください！

> 必要環境：**Node.js 22 以上**、および **DSH Desktop** を 1 回以上起動済みであること。

---

## 🎮 操作方法

| 操作 | 機能 |
| --- | --- |
| **右ドラッグ** / **`Q` `E`** / **`←` `→`** | 360° カメラ回転 |
| **左ドラッグ** | カメラ移動 |
| **マウスホイール** | フィギュアの拡大・縮小 |
| **ダブルクリック** または **`R`** | 視点リセット |
| **オブジェクトをクリック** | シュート、ジム運動、コーヒー抽出、猫タッチ、作業詳細表示 |
| **`.vox` をドロップ** | オリジナルの 3D ボクセルモデルを追加 |

---

<details>
<summary>🛠️ 開発者向け：ソースからのビルド＆プレビュー</summary>

```bash
git clone https://github.com/Raolong-renwoxing/dsh-agent-office.git
cd dsh-agent-office
npm install
npm run build
npm test
npm run preview      # http://127.0.0.1:4173 でプレビュー
npm run release:pack # release/ に配布用 .tgz と .zip を生成
```

</details>

## 📄 ライセンス

[MIT](package.json)
