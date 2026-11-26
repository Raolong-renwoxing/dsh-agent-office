<div align="center">

# 🏀 DSH Agent Office (`dsh-plugin-agent-foundry`)

**DeepSeek Harness를 위한 실리콘밸리 AI 에이전트 스튜디오 — 100% 순수 CPU True 1080p 미니어처 3D 복셀 피규어 엔진**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](package.json)
[![Pure CPU](https://img.shields.io/badge/Render-순수CPU%201080p-f5cf76.svg)](#주요-기능)
[![Tests](https://img.shields.io/badge/Tests-13%2F13%20통과-34d399.svg)](#로컬-개발-및-미리보기)

**[English](README.md)** · **[简体中文](README.zh-CN.md)** · **한국어** · **[日本語](README.ja.md)**

</div>

**DeepSeek Harness (DSH Desktop)** 의 실시간 에이전트 실행 흐름을 360° 회전 가능한 **실리콘밸리 하이테크 스튜디오**로 시각화하는 플러그인입니다. 실내 하프코트 농구장, 미니 짐, 멀티 모니터 스탠딩 데스크, 수랭 컴퓨트 포드, MagicaVoxel `.vox` 피규어까지 **GPU·WebGL·외부 3D 라이브러리 없이 100% CPU**만으로 렌더링합니다.

---

## 📸 스크린샷 미리보기

### 🌙 실리콘밸리 나이트 모드 (True 1080p 피규어 모드)
![Silicon Valley Night Mode Studio 1080p](docs/images/studio-night-1080p.png)

### ☀️ 캘리포니아 선라이트 데이라이트 모드
![California Sunlight Daylight Mode Studio 1080p](docs/images/studio-daylight-1080p.png)

### 🔍 매크로 클로즈업 & 실시간 엔티티 인스펙터
![True 1080p Close-Up Figurine & Inspector Card](docs/images/studio-closeup-1080p.png)

---

## ✨ 주요 기능

### 1. 순수 CPU True `1920×1080` 미니어처 3D 피규어 엔진
- **듀얼 해상도 적응형 파이프라인**: 정지 상태에서는 진정한 **`1920×1080`** 레진 피규어 화질(`renderScale = 2`)로 렌더링하고, 360° 회전·기울기 조작 중에는 즉시 `960×540`으로 전환해 부드러운 프레임을 유지한 뒤 정지 후 약 `0.12초` 만에 `1080p`로 복귀합니다.
- **정적 씬 프리베이크 + 비겹침 더티 렉트(Dirty-Rect) 부분 업데이트**: 바닥, 농구 코트 라인, 창문 햇살, 벽면 및 고정 가구를 사전 베이크하고 매 프레임 움직이는 에이전트와 농구공 궤적의 병합된 바운딩 박스만 부분 갱신합니다.
- **피규어 질감 라이팅**: 오프라인 26-이웃 복셀 AO, `3×3×3` 스무딩 표면 노멀, 12단계 Oklab 그라디언트 및 세라믹/메탈 Blinn-Phong 스페큘러 하이라이트, Sel-Out 외곽선 처리를 제공합니다.

### 2. 100% 실시간 DSH 런타임 바인딩 (리플레이·가상 목업 없음)
- 호스트 플러그인(`src/host/index.ts`)이 SSE로 부모 세션과 서브에이전트 이벤트 트리를 실시간 집계합니다.
- **스튜디오 공간 매핑**:
  - **중앙 스탠딩 워크스테이션**: 메인 엔지니어의 실시간 추론 및 토큰 스트리밍 속도 반영.
  - **북쪽 로프트 서브 데스크**: 유리 출입문을 열고 합류하는 서브에이전트 작업 공간.
  - **오크 & 스틸 코드 저장소 선반**: 실제 파일 읽기/쓰기 경로에 따라 동적으로 생성·강조 표시.
  - **수랭 GPU / CI 컴퓨트 포드**: `shell` / 터미널 / 테스트 명령 실행.
  - **홀로그램 API 클라우드 허브 & 위성 업링크**: `mcp__*` 연동 및 웹 검색 도구.
  - **프레임리스 글래스 Sprint 보드**: `todo/write` 및 `team/task`와 1:1 동기화.
  - **생체인식 보안 게이트 & 메모리 압축 포드**: 승인 대기(`approval/*`) 및 컨텍스트 압축(`compaction/*`) 시각화.

### 3. 하프코트 농구장, 미니 짐 & `.vox` 커스텀 피규어
- **하프코트 농구장(남동쪽)**: 메이플 원목 바닥, 블루 페인트 존, 3점 슛 아크, 강화유리 백보드, 3D 포물선 슛 물리 애니메이션을 지원합니다. 골대나 농구공을 클릭해 클린 슛(Swish)을 쏘거나 대기 중인 에이전트가 직접 경기하는 모습을 볼 수 있습니다.
- **미니 짐(남서쪽)**: 전동 러닝머신(움직이는 트랙 & 심박수 모니터), 레드/블루 범퍼 플레이트가 장착된 올림픽 바벨 파워랙, 3단 덤벨 랙 & 케틀벨을 클릭해 인터랙션할 수 있습니다.
- **MagicaVoxel `.vox` 기본 내장 및 드래그 앤 드롭**: 내장된 도자기 복고양이(`34×30×42`)와 몬스테라(`36×36×44`) 외에도 로컬 `.vox` 파일을 캔버스에 끌어다 놓아 바로 전시할 수 있습니다.

---

## 🎮 조작 및 단축키

| 동작 | 조작 방법 |
| --- | --- |
| **360° 카메라 회전** | `우클릭 드래그`, `Shift + 드래그`, `Q` / `E`, 또는 `←` / `→` |
| **화면 이동 (팬)** | `좌클릭 드래그` |
| **확대 / 축소** | `마우스 휠` |
| **카메라 초기화** | `더블클릭` 또는 `R` |
| **인스펙터 카드 닫기** | `Esc` |
| **오브젝트 인터랙션** | 엔지니어, 작업 스테이션, 농구공/골대, 러닝머신, 바벨 랙, 에스프레소 바, 복고양이, 몬스테라, 치즈 고양이, 벽등(테마 전환) 클릭 |
| **커스텀 모델 불러오기** | `.vox` 파일을 캔버스로 드래그 앤 드롭 |

---

## 🚀 로컬 개발 및 미리보기

필수 요구 사항: **Node.js >= 22**

```bash
# 패키지 설치
npm install

# TypeScript 타입 검사
npm run typecheck

# 호스트/클라이언트 플러그인 및 프리뷰 번들 빌드
npm run build

# 전체 단위 테스트 실행 (13개 통과)
npm test

# 독립 실행형 라이브 프리뷰 서버 실행 (http://127.0.0.1:4173)
npm run preview
```

---

## 📦 DSH Desktop 설치

```bash
# ~/.dsh 파일을 수정하지 않고 변경 사항 미리보기
node scripts/install-dsh.mjs --profile desktop --dry-run

# DSH desktop 프로필에 패키징 및 설치
node scripts/install-dsh.mjs --profile desktop
```

설치 후 **DSH Desktop**을 재시작하고 대화 상단 바 또는 사이드바에서 **像素工坊**을 클릭해 전체 화면 스튜디오를 실행하세요.

---

## 📄 라이선스

[MIT](package.json)
