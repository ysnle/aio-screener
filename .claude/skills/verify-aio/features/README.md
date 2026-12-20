# AIO verification map

This directory is the maintained source for verifying what an AIO Screener user can see and do. Read this index before driving, then use the matching feature file as the recipe. `drive <id>` in `scripts/verify-aio.mjs` implements each file's `Driving` section; when they disagree, the map is the spec and the script is the drift to fix.

## Baseline preconditions

- Instance launched by this skill: `node .claude/skills/verify-aio/scripts/verify-aio.mjs launch` (default `http://127.0.0.1:8791/`).
- `doctor` reports PASS for state, pid, port owner, served version = checkout `version.json`, and the versioned shell title.
- Data is the checkout's `public-data/` snapshot (US close basis); nothing is seeded or mutated except the portfolio drive's own browser storage.
- Every drive opens a fresh browser context, so there is no carry-over between features.
- `check` passes (map <-> driver parity) before any live pass.

## 기록 검수

- 제보 녹음이나 영상을 받으면 재현할 동작, 기준 시각과 입력 환경을 확인한다. 음성 단서로 구간을 좁히고 전후 화면·숫자·단위·기준일을 비교한다. 구간을 나누면 원본 기준 시각으로 환산한다. 화자나 판독이 불확실하면 미상으로 둔다.
- 소리가 있는 자료는 동기화와 발화 맥락을 확인한다. 분석 근거는 시각과 관찰된 변화로 남기고, 비밀·계좌·보유 정보는 인용이나 공유 자료에서 제외한다. 재생할 수 없는 트랙은 미검증으로 표시한다.
- 전환 결함은 `drive <feature> --video --run <새 ID>`로 재현한다. 로컬 녹화에는 소리가 없다. 처음부터 끝까지 재생해 로딩 중 이전 종목 노출, 깜빡임, 초점 손실, 차트 이동과 가림을 확인한다. 의심 구간은 프레임 단위로 보고 같은 동작을 수정 후 다시 검수한다.
- 녹화 성공은 시각적 합격을 증명하지 않는다. 프레임 표본만 본 경우 그 한계를 밝힌다. 녹화 중 측정치는 성능 비교에서 제외한다.

## Driving conventions

- Navigate as a user: sidebar item by its visible label, then hub tab by its visible label. Deep links (`#<route>`) are a secondary entry point only.
- Prefer ids, `aria-label`, `data-action` and visible text over DOM position or coordinates.
- Wait for an observable state (active page id, filled text, row count), never a fixed sleep.
- Desktop viewport is 1440x1000; `--viewport phone` is 390x844 and opens the sidebar via the hamburger before each nav click.

## Proof and skip reporting

- Every step records the action and the resulting state in `report.json`, with a screenshot per step.
- Mutation proof (portfolio) re-reads the stored value from a second view and after a reload.
- `—` in a numeric slot is the app's honest missing state; report it as missing, not as a verified value.
- Report an unreachable sub-feature with the attempted command and the unmet prerequisite (usually the Pages origin for Worker/provider calls).
- Do not report a feature as verified through a different entry point than the one named.

## Feature entry contract

Each feature file has an H1, one paragraph of user-visible behavior, then exactly: `Sub-features`, `How to get to it (user POV)`, `Driving it with verify-aio`, `Gotchas`.

## Features

- [오늘](./today.md) — dashboard verdict, briefing and news tabs.
- [시장 상태](./market.md) — market verdict, breadth and sentiment in the 시장과 매크로 hub.
- [매크로](./macro.md) — the same hub's macro topics, releases, and rates/FX tabs.
- [기술적 분석](./charts.md) — index charts on completed closes and representative stocks.
- [테마와 섹터](./themes.md) — sector rotation list and inline theme detail.
- [종목](./stock.md) — ticker search and the same company across 요약/차트/재무 공시.
- [스크리너](./screener.md) — ranked rows and text search.
- [포트폴리오](./portfolio.md) — add a holding and keep it across reload.
- [리서치 라이브러리](./learn.md) — 개념·분석, 산업 지도, 대가 보유 종목 (탭 이름은 `src/ui/knowledge/research-shell.js` RESEARCH_PAGES에서 읽는다).
- [용어 사전](./glossary.md) — open, search, close.
- [AI 도우미 패널](./ai-panel.md) — open, chips, Enter send (degraded path locally), Esc close.
- [공통 셸](./shell.md) — 도움말 guide, dark/light switch kept across reload, deep links.
