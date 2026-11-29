# 아키텍처 엔트로피 감소 — 진행·작업 풀·확인 대기

브랜치 `arch-entropy-20261129` (worktree `.claude/worktrees/arch-entropy-20261129`, 기준 v60.72 `106c26776`).
버전 올림·`record-fix`는 이 브랜치에서 하지 않는다(AGENTS: 통합 때 한 번). 새 검사는 다음 릴리스 v60.73을 인용한다.
결정 기록은 `architecture/adr-0004-*.md`부터. 이 파일은 라운드마다 고친다.

## 진행

| 라운드 | 내용 | 상태 | 재발 방지 |
|---|---|---|---|
| 1 | 계층 의존 계약: 순환 3, domain→data 3, data→ai 1, ui→app 37 제거 | 커밋 `bdc892b34` | `layer-dependencies.json` + 아키텍처 게이트(그래프 기반, 음성 대조 포함) |
| 2 | 호출자 없는 코드 삭제(A1·A2·G1~G5, 뒤따라 호출자를 잃은 `_aioDecisionEsc`·`requireFn`): 약 530줄 감소 | 커밋 `8744e08aa` | 구조 게이트의 선언만 남은 함수 검사, decomp·patch-comment 래칫을 줄어든 값으로 기록 |
| 3 | 통계 한 벌(A6·A7·A8 일부): 중앙값 16곳·평균 5곳 → `shared/number.js`, 정배열 판정 2·낱말표 3 → `technical/ma-order.js` | 커밋 `f3b83fc09` | 아키텍처 게이트 "one median"(본문 지문, 음성 대조), 단위 검사 |
| 4 | UI 판정을 domain으로(C1·C2): `entryTiming`·`factorScoreBand` → `domain/screener/entry-timing.js`, `evidenceMethodText` → `domain/themes/sector-evidence.js` | 커밋 `4e3983318` | verdictLiteral 래칫 178 → 169로 기록 |
| 5 | 사본 정리(진행 중): 같은 순서 `el` 사본 3곳 → `ui/components/dom.js`(A5 완료, 빠른 게이트만 통과 — 영향 범위 QA 미실행) | 일부 커밋 | — |

### 이어받기 (2026-11-29, 모델 교체 시점)

- 다음 순서: A4(원자적 쓰기 사본 — `qa-runner.mjs:53`, `masters-managers-store.mjs:76`, `verify-refresh-candidate.mjs:108`, `ci-syntax-check.mjs:81` → `scripts/lib/atomic-write.mjs`; `record-fix.mjs:422`의 다중 파일 교체와 `sec-fundamentals-store.mjs:53` 복원은 의미가 달라 남긴다) → A9 → C3·C4 → D2 → D1.
- 라운드 끝마다: 손댄 파일 `node --check`, 아키텍처·단위·부팅 예산·래칫 게이트, 그다음 `qa-runner affected --files <쉼표 목록> --keep-going`(약 25분, 백그라운드; 도는 동안 작업 트리를 고치지 않는다). QA가 덮어쓴 `_artifacts/*report*.json`은 `git restore _artifacts`로 되돌린다.
- 인자 순서가 바뀐 `el`(className, text) 사본 4곳(`market-investigation`, `screener-ai-conditions`, `subject-reading`, `analysis-frames`)은 `dom.js` 주석대로 의도된 것이라 남겼다.
- 버전 올림·`record-fix`·push·병합 금지(통합 때 소유자 확인). 기록은 `_artifacts/pending-records/arch-entropy/`에 덧붙인다.

## 작업 풀 (조사 2026-11-29, 순위는 값/위험)

출처: 임포트 그래프 실측과 읽기 전용 조사 5건(레거시, 데이터, 스크립트, UI, 도메인). "읽음"은 양쪽 본문을 읽은 것, "grep"은 전수 검색, "추정"은 미확인.

### A. 동작이 같고 지우기만 하면 되는 것 (먼저)

| # | 무엇 | 위치 | 확인 |
|---|---|---|---|
| A1 | 호출자 0인 `AIO_Cache`(약 90줄)와 틀린 주석 | `src/data/quality/freshness-engine.js:141-232`, `js/aio-qa-audits.js:3400` | grep — **완료(2라운드)** |
| A2 | 추적되는 임시 파일 | `scripts/.tmp-bootmap.mjs` | grep(저장소 전체 0건) — **완료(2라운드)** |
| A3 | 참조 없는 일회성 스크립트 | `performance-hunt`, `recover-masters-holdings-from-shards`, `reconcile-atlas-taxonomy`, `universe-review-evidence`, `codemod-color-roles`, `prune-unreferenced-css` | grep; 삭제는 되돌릴 수 있음(git) |
| A4 | 원자적 쓰기 로컬 사본 5 | `qa-runner.mjs:48`, `masters-managers-store.mjs:76`, `verify-refresh-candidate.mjs:106` 등 → `lib/atomic-write.mjs` | 일부 읽음 |
| A5 | `el` 사본(인자 순서 같은 3) | `channel-data.js:7`, `feedback-form.js:22`, `portfolio-trade-journal.js:11` → `ui/components/dom.js` | grep; feedback-form은 0 표기 차이 — **완료(5라운드, 같은 순서 3곳)** |
| A6 | 본문이 같은 정배열 함수 2 | `briefing/market-read.js:77 maOrder` = `technical/chart-layers.js:212 orderOf` | 읽음 — **완료(3라운드)** |
| A7 | 중앙값 사본 10 | 정본 `themes/theme-medians.js:4` → `shared`로; 빈 입력 NaN/null 차이 | 읽음 — **완료(3라운드, src 16곳; scripts 3곳은 남김)** |
| A8 | 평균 사본 7, 상관 3(분모 0일 때 0 대 null) | → `shared/number.js` | 읽음; 상관은 포트폴리오 숫자가 바뀔 수 있음 — **평균 5곳 완료(3라운드); 모양이 다른 창 평균과 상관 3벌은 남김(Q2)** |
| A9 | 얕은 별칭 `artifactFetcher`, 경로 우회 `loadArtifactUrl`(ui 3곳) | `data/artifact-registry.js:111-117` | grep |
| A10 | 내보낸 저장 키를 문자열로 다시 쓰는 곳 약 15 | `aio_watchlists`, `aio_vault_salt`, `aio_quota_*`, `aio_cf_worker_url`, `aio_portfolio_*` | grep |

### B. 한 사실 한 주인 (화면 숫자가 바뀔 수 있어 동일성 시험 먼저)

| # | 무엇 | 위치 | 차이 |
|---|---|---|---|
| B1 | 대형주 대 동일가중 20거래일 격차 3벌 | `regime/cross-readings.js:30,47`, `breadth/breadth-markers.js:24,61`, `regime/regime-scenarios.js:84-93` | 행 순번 대 달력 세션, 날짜 일치 검사 유무 |
| B2 | 과거 빈도 통계 4벌 | `sentiment/market-temperature.js:92`, `signal/stress-outcomes.js:27,40`, `scenarios/analogs.js:63-69`, `technical/signal-history.js:12-41` | 중앙값 정의, 반올림, 표준오차, 겹치는 창 여부 |
| B3 | n거래일 수익률 사본 4 + 이름 충돌 `sessionPointBack` 2 | 정본 `market/session/market-windows.js:10` | 행 순번 대 달력 |
| B4 | 1년 고점 대비 낙폭 4벌 | `market-read.js:46`, `stock-falls.js:36`, `depth-readouts.js:52`, `definitions.js:144` | 365일 대 252봉, 종가 대 장중 고가 |
| B5 | 백분위·분위수 4벌 | 정본 `shared/percentile.js` | 자기 포함 여부(±1%p) |
| B6 | AI가 원시값에서 다시 계산 5곳 | `ai/context/technical-lines.js:54`, `close-basis-evidence.js:81,90`, `ai/analysis/sector.js:16,26`, `technical.js:18`, `ai/tools/market-tools.js:264` | 반올림·세션 공백 처리 |
| B7 | 이름만 같은 다른 계산(합치지 않고 이름 구분) | 정배열 정의 4종, `stockBondCorrelation` 2, 상승 종목 비율 10일(EMA 대 창 평균) | — |
| B8 | 세션 종료 16:15 고정 | `screener/price-factors.js:389` → `market-calendar` | 조기 폐장일 |

### C. UI가 판정·문장을 만드는 곳 (domain으로)

| # | 무엇 | 위치 |
|---|---|---|
| C1 | `entryTiming`·`factorScoreColor` | `ui/pages/screener/model.js:231-259` → `domain/screener/row-presentation.js` (verdictLiteral 7) — **완료(4라운드)** |
| C2 | `evidenceMethodText` | `ui/components/evidence-table.js:19` → `domain/themes/recent-check.js` — **완료(4라운드, sector-evidence.js로)** |
| C3 | 테마 대 벤치마크 판정 | `ui/pages/themes/detail.js:816-818, 59` |
| C4 | 재무 해석 문장과 임계값 | `ui/components/fundamental-analysis-cards.js:193,220,384` (verdictLiteral 7) |
| C5 | 부호 퍼센트 로컬 래퍼 32(약 25파일), M/D 날짜 표기 약 15 | → `number.js`, `content/date-labels.js shortDate`; 빈 값 표기 차이 보존 |

### D. 데이터 접근 한 벌로

| # | 무엇 | 위치 | 위험 |
|---|---|---|---|
| D1 | 아티팩트 로딩 스택 둘 + raw fetch | `providers/screener.js:293`, `providers/entity.js:30`, `market-snapshot-loader.js:60`, `server-data.js:170`, `operator-note.js:16` → `loadArtifact` | 중간(동시 로드·abort·부트 prefetch) |
| D2 | inFlight+실패 유예+TTL+검증 5벌 | `shared-artifacts.js:40`, `company-profiles.js:44,72`, `us-listings.js:60`, `knowledge/load-capabilities.js:8` | 낮음~중간 |
| D3 | 타임아웃·abort 연결 9벌 | `platform/http.js:56` 등 → platform 헬퍼 하나 | 중간 |
| D4 | provider→normalize→orchestrator→slice→selector 5층의 얕은 조각 | `providers/{analysis,market,sentiment}.js`, `orchestrators/*` 4개 같은 11줄, 1줄 selector 3 | 낮음; market 슬라이스 독자 없음은 추정 |
| D5 | 실패 반환 모양 약 10가지 | data 공개 함수 | 중간 |
| D6 | 신선도 사본 3 | `server-data.js:7`, `quality/freshness.js:3`, `daily-chart-bars.js:9` | 배지 문구 |

### E. 스크립트·검사

| # | 무엇 | 위치 |
|---|---|---|
| E1 | Yahoo 일봉 받기 9벌(시간대 처리 차이) | `build-scenario-outcomes.mjs:32`, `build-stress-outcomes.mjs:19`, `backtest-factors-longrun.mjs:86` … |
| E2 | 시간 제한·재시도 fetch 23파일 | → `lib/http-fetch.mjs` |
| E3 | `readJson` 30, 파일 순회 31, 루트 찾기 247 | 공용 모듈 없음 |
| E4 | 겹치는 게이트 | viewport-matrix ↔ responsive-browser(가로 넘침), data-refresh-audit ↔ data-lineage-audit(나이 정책), market-snapshot-contract ↔ market-session-model(미국 지수 두 번) |

### F. 폴더 경계 (잘못된 폴더의 모듈)

- `briefing/market-read.js`가 시장 원시 함수를 품음(`hyDelta20Bp`, `alignMarketInputs`, `sessionChanges` …; market 13파일이 임포트) → `market/session`, `market/credit`.
- `market/interpretation/concepts.js`는 공용 어휘(macro 7파일) → `shared`.
- `market/regime/macro-crossroads.js`는 이름부터 macro의 판정.
- `screener/setup-profile.js EXTENSION_BANDS`, `screener/market-scope.js`, `price-factors.js _calcVCPServer` → technical·instruments.
- CSS: `responsive.css` 본문이 `soft-ui.css`(18)·`v2-today.css`(17)를 덮어씀; `layer(legacy)` 안 죽은 선언.

### G. 레거시 `js/` 삭제 후보 (호출자 grep 전수; 이름을 조립하는 동적 호출은 미확인)

| # | 무엇 | 위치 | 남은 고정 |
|---|---|---|---|
| G1 | `AIO_PAGE_ACTION_HUBS` + `_aioRenderPageActionHub`(그리는 화면 없음) | `aio-core.js:3785-3914, 3978` | `ci-page-decision-reference-check.mjs:10` 표식 — **완료** |
| G2 | 시각 리포트 묶음 5함수 + CSS(화면 진입점 0) | `aio-core.js:4968-5114`, `index.html:2576-2579` | `aio-tests.js` T842, 자가점검 `aio-core.js:8396` — **완료** |
| G3 | `setSectorPerfView` 브리지(마크업 없음) | `src/ui/components/sector-perf-view.js`, `legacy-screen-bridges.js:24` | `ci-runtime-contract-check:430` — **완료(전역 `_sectorPerfView`는 rrg-view.js가 쓰고 aio-pages.js가 읽어 남김)** |
| G4 | `_rrgViewMode`, `collectPriceHistory`+`_priceHistory`(쓰기만), `_refineQuotaByUsage`의 `_real*`, `window.isFetching=false`(효과 없음) | `aio-pages.js:526, 437, 710-720`, `aio-ui.js:254`, `aio-core.js:2967` | T810 — **완료(`_priceHistory`를 읽는 스파크라인과 T810은 남김)** |
| G5 | `_aioFoldDensePageControls`의 죽은 분기 | `aio-core.js:3929-3943` | — — **완료** |
| G6 | `_aioOpenTechnicalAnalysis` → `aioOpenMarketChart` | `aio-core.js:1880, 1953, 2949` | — |
| G7 | escape 사본 `_escHtmlSafe`·`_aioDecisionEsc` → `src/ui/html.js` | `aio-workspace.js:1013`, `aio-core.js:3203` | `'` 처리 차이 |
| G8 | 현재 종목 전역 둘 `_currentTickerSym`/`_currentTickerId` | `aio-core.js:13966, 14121`, `runtime-readers.js:360,652,718` | 중간 위험 |
| G9 | 대화 기록 저장소 둘, 펄스 바 작성, 라우트 해시 해석기 둘, 테마 선택 상태 | `aio-workspace.js:1420`, `aio-pages.js:61, 600`, `aio-ui.js:566` | 중간~높음, 별도 설계 |
| G10 | `scripts/dump-rrg-fixtures.mjs`는 지워진 `calcLiveRS`를 기다린다(죽은 스크립트 추정); `_aioFetchAllNewsForce`는 이름과 달리 `isFetching` 잠금을 건너뛰지 않는다(잠재 결함) | `scripts/`, `js/aio-data.js` | 미확인 — 다음 라운드 |

## 확인 대기 (소유자 결정)

| # | 무엇 | 왜 묻는가 |
|---|---|---|
| Q1 | 저장소 게이트웨이로 저장 키 통일(D군 `platform/storage.js`) | 게이트웨이 접두 `aio:`가 기존 `aio_` 키와 달라 옮기면 사용자 브라우저 데이터를 잃는다. 이전 코드가 필요한 파괴적 마이그레이션 |
| Q2 | B군 통합으로 화면 숫자가 바뀌는 항목(B1~B5, A8 상관) | 어느 정의를 정본으로 삼을지는 제품 판단(예: 252봉 대 365일) |

## 문서와 코드의 어긋남 (발견한 것)

- `architecture/adr-0003` §3: 통계 정본을 `shared/stats.js`로 적지만 실제는 `shared/number.js`. 로딩 정본을 `loadJsonArtifact` 하나로 적지만 http 스택과 raw fetch가 남아 있다. 추세 정본 `trend-state.js`에 정배열 판정이 없다. "숫자 포맷 공용 모듈 없음"이라 적지만 `number.js signedText`가 정본 역할.
- `freshness-engine.js` 주석 "모든 localStorage 캐시는 이 API 경유" — 호출자 0.
- `platform/storage.js` 주석 "New code uses this gateway" — data 계층 사용처 0.
- `dom.js` 주석: 순서가 바뀐 `el`만 남겼다고 하나 같은 순서 사본 3개가 남아 있다.
- `architecture/baseline.json`은 v53.97 관측값이다(현재 측정은 게이트 출력의 `current`).
- `architecture/README.md`: 호환층·`AIO_ARCH` 설명은 맞으나 계층 의존 규칙의 정본을 가리키지 않았다(ADR-0004 추가).
