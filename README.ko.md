<div align="center">

# 🏀 DSH Agent Office

**DeepSeek Harness AI 에이전트들이 살아 숨 쉬는 3D 실리콘밸리 스튜디오.**

[![Release](https://img.shields.io/github/v/release/Raolong-renwoxing/dsh-agent-office?label=Release%20다운로드&color=f5cf76)](https://github.com/Raolong-renwoxing/dsh-agent-office/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-34d399.svg)](package.json)

**[English](README.md)** · **[简体中文](README.zh-CN.md)** · **한국어** · **[日本語](README.ja.md)**

</div>

AI 에이전트가 코드를 읽고, 테스트를 돌리고, 잠깐 쉬는 동안 커피를 내리고 러닝머신을 뛰며 하프코트에서 3점 슛을 던지는 모습을 **선명한 1080p 3D 미니어처 화질**과 **360° 자유 회전**으로 감상하세요. 별도의 GPU 부담 없이 가볍게 동작합니다.

---

## 📸 스튜디오 둘러보기

### 🌙 실리콘밸리 나이트 모드
![Silicon Valley Night Mode Studio](docs/images/studio-night-1080p.png)

### ☀️ 캘리포니아 선라이트 모드
![California Sunlight Daylight Mode Studio](docs/images/studio-daylight-1080p.png)

### 🔍 확대 보기 & 실시간 상태 카드
에이전트나 작업 스테이션을 클릭하면 지금 수행 중인 작업과 실시간 생각을 카드로 바로 확인할 수 있습니다.

![Macro Close-Up & Live Inspector](docs/images/studio-closeup-1080p.png)

---

## 🌟 즐길 거리 & 주요 매력

- **🏀 실내 하프코트 농구장**: 남동쪽 농구공이나 백보드를 클릭해 시원한 3점 클린 슛(Swish)을 쏴보세요! 작업이 없을 때는 에이전트도 직접 코트에 나와 슛을 던집니다.
- **🏋️ 미니 짐 (피트니스 존)**: 남서쪽 코너의 러닝머신이나 바벨 랙을 클릭하면 운동 애니메이션과 함께 에너지를 충전합니다.
- **🐾 마스코트 & 에스프레소 바**: 핸드드립 에스프레소를 내리거나, 낮잠 자는 치즈 고양이·도자기 복고양이를 쓰다듬고, 몬스테라 화분을 톡톡 건드려 보세요.
- **🧩 나만의 `.vox` 피규어 추가**: **MagicaVoxel `.vox`** 파일을 화면으로 드래그 앤 드롭하면 내 책상 장식으로 바로 배치됩니다.
- **☀️ 낮/밤 조명 즉시 전환**: 벽면 조명이나 `☀️ / 🌙` 버튼을 눌러 야경 모드와 따스한 햇살 모드를 오갈 수 있습니다.
- **🪶 가벼운 노트북 호환**: 360° 회전할 때는 부드럽게, 멈추면 자동으로 **1080p 피규어 디테일**로 또렷해집니다.

---

## 📦 1분 간편 설치 (빌드 필요 없음)

1. [**Releases**](https://github.com/Raolong-renwoxing/dsh-agent-office/releases)에서 최신 **`dsh-agent-office-v*.zip`** 파일을 다운로드해 압축을 풉니다.
2. 설치 스크립트를 실행합니다:
   - **Windows**: **`install.bat`** 더블클릭
   - **macOS / Linux**: `./install.sh` 실행 (또는 `node install.mjs`)
3. **DSH Desktop**을 재시작한 뒤 상단 또는 사이드바의 **像素工坊**을 클릭해 스튜디오를 열어보세요!

> 사전 조건: **Node.js 22+** 설치 및 **DSH Desktop** 1회 이상 실행

---

## 🎮 조작 방법

| 조작 | 설명 |
| --- | --- |
| **우클릭 드래그** / **`Q` `E`** / **`←` `→`** | 360° 시점 회전 |
| **좌클릭 드래그** | 화면 이동 |
| **마우스 휠** | 피규어 확대 / 전체 보기 축소 |
| **더블클릭** 또는 **`R`** | 카메라 시점 초기화 |
| **오브젝트 클릭** | 농구 슛, 운동, 커피 추출, 고양이 쓰다듬기, 작업 상세 보기 |
| **`.vox` 파일 드래그** | 커스텀 3D 복셀 모델 불러오기 |

---

<details>
<summary>🛠️ 개발자용: 소스에서 빌드 및 미리보기</summary>

```bash
git clone https://github.com/Raolong-renwoxing/dsh-agent-office.git
cd dsh-agent-office
npm install
npm run build
npm test
npm run preview      # http://127.0.0.1:4173 미리보기 실행
npm run release:pack # release/ 폴더에 배포용 .tgz 및 .zip 생성
```

</details>

## 📄 라이선스

[MIT](package.json)
