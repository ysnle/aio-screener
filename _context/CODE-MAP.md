---
verified_by: historical navigation map; current sizes and versions belong to generated CURRENT-STATE.md. 2026-11-04 rescan (grep -n on origin/main 432ac3eb) covers the v59.69 shell boundaries, the 20 route DOM starts, the 20-route table and the current runtime anchors, and checks that every referenced repo path exists (8 removed paths marked); other line tables are dated history.
last_verified: 2026-11-04
confidence: high
auto_refresh: true
target_version: version.json
size_table_policy: historical-snapshot
target_file: v2/** + content/registries/*.json + src/**/*.js + scripts/**/*.mjs + worker/*.js
personal_provider_boundary: v1 classic browser shell (`index.html`, `js/*`, `sw.js`, `_artifacts/*`) retired; registries extracted to `content/registries/*.json` and `scripts/lib/manual-reference-expiry.mjs`.
target_lines: refreshed after P892 gate
current_override: P958 keeps user-supplied market commentary reference-only, blocks missing macro transmission variables rather than substituting proxies, composes cancellation/focus ownership, and separates screener factor/SEC provenance; P950 detail-loading boundary and SEC/knowledge review gates remain active
current_checkpoint: P963 correlated public-AI browser request plus ticker empty-state/accessibility truth, route-owned native hydration, cancellation/focus ownership, full-row semantic separation, bounded LRU reuse and failed-detail recovery
---

> **현재 코드베이스 구조 (v1 브라우저 셸 퇴역 이후)**:
> - **`v2/` (React/TypeScript 모노레포 — 프로덕션 앱 & 스냅샷 파이프라인)**:
>   - `v2/apps/web/`: Vite + React SPA (`pages/{Today,Market,Screener,Stock,Portfolio,Library}Page.tsx` 및 하위 모듈 `pages/{stock,market,screener,portfolio}/`, `components/{masters,ai}/`)
>   - `v2/apps/pipeline/`: `public-data/` + `content/registries/*.json` → v2 immutable snapshot 변환기 (`convert-v1.ts` 및 `src/lib/*-builder.ts`)
>   - `v2/packages/{contracts,domain}/`: Zod 스냅샷 스키마·순수 도메인 계산(레짐·스크리너·포트폴리오·기술적 분석·시장온도)
>   - `v2/apps/worker/`: 차세대 Worker 대기 코드
> - **`content/registries/*.json`**: 기존 `js/*.js`에서 분리된 순수 JSON 레지스트리(`glossary.json`, `kr-market.json`, `manual-references.json`, `news-tickers.json`, `screener-db.json`, `themes.json`, `ticker-names.json`)
> - **`src/` (생존 400개 ESM 모듈)**: 라이브 데이터 프로듀서(`scripts/`), Cloudflare Worker(`worker/`, `cloudflare-worker-proxy.js`), 계약 검증 게이트가 직접 사용하는 도메인·데이터·AI 계약 모듈
> - **`scripts/` & `worker/`**: GitHub Actions 데이터 수집/빌드/검증 파이프라인, `scripts/lib/manual-reference-expiry.mjs`, 라이브 Cloudflare Worker
> - **퇴역 완료**: `index.html`, `js/*`, `sw.js`, `offline.html`, `og-image.svg`, `public-artifact-manifest.json`, `_artifacts/*`, v1 브라우저 전용 `src/` 모듈(~630개)
>
> 아래 v54.57~v59.69 섹션은 역사적 감사 문맥으로 보존되며, 현재 버전·파일 크기는 생성된 [CURRENT-STATE.md](CURRENT-STATE.md)를 우선한다.

> **v54.57 당시 기록 (P761~P964)**: v53.7 KR 5페이지 통합 이후의 ESM architecture/data-plane 경계, native macro transmission and AI inference/deal-loop reference lenses, explicit `REFERENCE`/`BLOCKED` promotion boundaries, and the P954~P964 research-integration, cancellation, focus, screener-provenance, route-ownership, ticker empty-state, portfolio missingness, theme-detail interaction, visible-surface hygiene, correlated browser-request verification and workspace-governance rules are reflected. 아래 historical 표는 감사 문맥이며 수정 전에는 생성된 CURRENT-STATE와 현재 `rg -n` 결과를 우선한다.

> 현재 버전·파일 크기는 [CURRENT-STATE.md](CURRENT-STATE.md)를 사용한다. 아래 v54.57 표와 후속 함수 위치는 과거 탐색 자료이며 현재 코드 검증 완료를 뜻하지 않는다. 실제 수정 범위는 함수명 검색으로 다시 찾는다.

## Historical file-size table (v54.57, 2026-08-23)

| File | Lines | Verification |
|------|------:|--------------|
| `index.html` | 28,618 | `ReadAllLines` |
| `js/aio-core.js` | 27,513 | `ReadAllLines` |
| `js/aio-data.js` | 16,526 | `ReadAllLines` |
| `js/aio-ui.js` | 4,354 | `ReadAllLines` |
| `src/ui/chat/panel.js` | 7,067 | `ReadAllLines` |
| `js/aio-tests.js` | 9,123 | `ReadAllLines` |
| `js/aio-qa-audits.js` | 4,308 | `ReadAllLines` |
| `src/ui/pages/guide.js` | 131 | native guide search/jump/capability lifecycle module |
| `src/ui/pages/screener.js` | 1,190 | native screener table/filter/profile/watchlist/position renderer + provenance and research setup labels |
| `src/data/providers/screener.js` | 242 | screener artifact + identity-universe provider + coverage/provenance metadata |
| `src/data/normalize/screener.js` | 100 | screener row/metadata/setup-profile normalization |
| `src/data/orchestrators/screener.js` | 100 | screener state orchestration + factor-rank/setup-profile wiring |
| `src/domain/screener/setup-profile.js` | 114 | reference-only relative-strength pullback, support/200SMA stretch, volume-evidence, and climax setup labels |
| `src/ui/pages/news.js` | 320 | native market-news and briefing primary feed renderers; legacy AI digest boundary |
| `src/ui/pages/market.js` | 514 | native macro/fxbond/breadth slice controller: live-quote and KR snapshot cells, macro transmission evidence lens; delegates the 거시 boards to `src/ui/components/macro-board.js` (P1425) |
| `src/ui/components/macro-board.js` | 192 | P1425 거시 경제 indicator board and 금리 · 환율 board (official curve SVG, level cards, close-basis trend cards); domain in `src/domain/macro/indicators.js` and `src/domain/macro/rates-fx.js` |
| `src/ui/pages/themes.js` | 1,117 | native bounded RRG quadrant/rotation-read renderer plus accessible theme-detail triggers, theme-detail summary/composition/leaders/temperature/spread/breadth-health/subtheme-gap/benchmark/insights, RRG chart lifecycle and AI inference/deal-loop reference lens; deeper legacy-only surfaces remain bounded |
| `src/domain/ai/inference-efficiency.js` | 105 | reference-only inference efficiency axes, workload fit, architecture archetypes, AI deal-map nodes/role-level edges and public proxy resolver |
| `src/domain/macro/macro-read.js` | 312 | P1426 거시 read: growth (Sahm, payroll trend, claims), inflation (core PCE vs 2%, 3-month pace) and policy (2Y vs policy rate, real policy rate) axes; rates/oil-dollar/credit shared with 시장 상태; growth×inflation regime; oil→inflation→policy→rates→valuation chain. Replaces the retired transmission lens (`transmission.js`). |
| `src/domain/macro/volatility.js` | 95 | v59.74 매크로 › 변동성 장: VIX(시장 상태와 같은 선)·VIX9D·VIX3M 기간구조, VVIX·MOVE·SKEW 1년 기록 안 위치, 채권 vs 주식 변동성 출처 판독; 금리와 환율 MOVE 카드가 같은 판독을 읽는다 |
| `src/ui/pages/analysis.js` | 164 | native home/signal decision surfaces with fail-closed input states (the technical branch left with the 차트 tab, owner 2026-11-19) |
| `src/ui/pages/charts.js` | 177 | 기술적 분석 page, three views (시장 지수 / 대표 종목 / 종목 분석): search, 시장 지수 cards, 대표 종목 cards per group (`#charts-weight-grid`, `#charts-mover-grid`) with the screener table as a raw-table fold, the one analysis slot as the 종목 분석 view (`installStockChart` when that view is first shown or a request arrives), `aio:chartRequested`/`aio:pageShown` request consumption |
| `src/ui/components/market-candles.js` | 224 | `createChartCards`: one card part for both card views — index specs (`INDEX_CARD_SPECS`: US ETF daily candles, KR close lines) and stock specs (lazy: every card's bars load once its view is drawn, a ResizeObserver on the grid; four requests in flight at most; no bars → one no-value line); verdict from `barsChartReading` |
| `src/domain/technical/market-charts.js` | 256 | `CHART_INDEXES`, `yearCloseRead` (a year of closes, high/low, 200-day line; shared with the 종목 year line), `barsChartReading`/`indexChartReading` (trend word from `trend-state.js` `trendOfBars`, same as the slot), `chartsConclusion`, stock table rows |
| `src/ui/components/stock-chart.js` | 679 | the analysis slot singleton (`stock-chart-*` ids, `__aioStockChartInstance`; shell order head → `#stock-chart-reading` (reading `#stock-chart-read`, trend strip `#stock-chart-mtf`) → `#stock-chart-intervals` → chart card (canvas, legend, `#stock-chart-reads`, `#stock-chart-controls`) → `#stock-chart-evidence`): `installStockChart`, `showChartSubject` (a reader's pick opens the slot's view via `_aioShowViewOf`), `openMarketChart` (old `technical` callers land here; an open 기술적 분석 hears `aio:chartRequested`) |
| `src/ui/components/ticker-year-line.js` | 65 | 종목 머리's 1년 종가 선 under the price: `loadCompletedDailyBars` (기술적 분석's loader) → `yearCloseRead` → `createTrendChart` (height, marks); click opens 기술적 분석's 종목 분석 |
| `src/ui/components/stock-chart-controls.js` | 68 | the chart's display controls: 표시 설정 opener (`#stock-chart-controls-open`, open state `aio:chart-controls-open-v1`), chips mirroring the pressed toggles (`#stock-chart-active`), panel slots `controlSlot(doc, 'layers'|'draw'|'compare'|'reads')` that the layer, drawing and compare modules fill |
| `src/ui/components/stock-chart-layers.js` | 433 | MA/volume-profile/level layers, `recentLogicalRange` (last bar left of the profile), in-plot price tags (`axisLabelVisible: false`), `layers.geometry()` |
| `src/ui/pages/entity.js` | 836 | native ticker hero/activity/navigation, the 종목 개요 (`renderOverview` → `src/ui/components/company-overview.js`: 사업 · 밸류체인 안의 자리 · 재무 한눈에, and the 쟁점과 전망 view `#ticker-outlook` — `#page-ticker` `data-view=overview|outlook`, `page-views.css`, shown as 종목 hub tabs by `route-hubs.js` `viewTabs`; facts from `src/domain/entity/company-overview.js`; only a 1년 종가 선 under the price (`ticker-year-line.js`), chart analysis is 기술적 분석's), the reader's notes section, fundamental SEC status/summary, `sec-report.v2` core report renderer and the latest earnings brief on 재무 공시 |
| `src/ui/pages/portfolio.js` | 386 | native portfolio state, positive-only holdings/summary/allocation surfaces, and position-allocation chart lifecycle with explicit unavailable state |
| `src/data/runtime-readers.js` | 353 | canonical read-only runtime boundary plus 16-route field observation catalog |
| `js/aio-glossary.js` | 322 | glossary |

| `src/ai/intent/taxonomy.js` | 83 | AIQ-1 typed intent taxonomy/routing |
| `src/ai/entity/resolver.js` | 51 | AIQ-1 entity alias/ticker resolution |
| `src/ai/time/market-session.js` | 132 | AIQ-1 current-question market session evidence (the pure calendar names are re-exported from the domain module) |
| `src/domain/market/session/market-calendar.js` | 210 | pure NYSE/KRX calendar: registered holidays and half-days, latest completed US/KR session (`eodConfirmed`), holiday-aware session counts; imports nothing |
| `src/ai/evidence/graph.js` | 28 | AIQ-2 evidence graph/completeness boundary (파일 없음 — 2026-11-04 재스캔) |
| `src/ai/analysis/causal.js` | 24 | AIQ-4 temporal/cross-asset causal attribution primitive |
| `src/ai/policy/suitability.js` | 10 | AIQ-2 action/suitability permission boundary |
| `src/ai/orchestrator/question-planner.js` | 72 | AIQ-1 typed intent/entity/time/evidence plan |
| `src/ai/orchestrator/answer-orchestrator.js` | 39 | AIQ-0 single chat dispatch boundary |
| `src/ai/orchestrator/capability-planner.js` | 22 | AIQ-2 read-only capability selection |
| `src/ai/response/claim-ledger.js` | 81 | AIQ-3 AnswerPlan/ClaimLedger validation |
| `src/ai/response/renderer.js` | 21 | AIQ-3 deterministic response projection |
| `src/ai/analysis/company.js` | 30 | AIQ-4 company quality/valuation engine |
| `src/ai/analysis/macro-fx.js` | 22 | AIQ-4 macro/FX transmission engine |
| `src/ai/analysis/registry.js` | 20 | AIQ-4 intent-to-domain analysis registry |
| `src/ai/operations/control-plane.js` | 20 | AIQ-6 canary/feedback/drift/rollback contract (파일 없음 — 2026-11-04 재스캔) |

> The historical v52.66 table below is retained for audit context. Use this current
> file-size table first, then confirm any detailed line anchor with `rg -n` before editing.

# AIO v53.11 CODE-MAP

### ARX-09~16 native boundary additions (2026-07-19)

`src/state/{slices,selectors}` contains entity, portfolio, screener, and
analysis slices. Their commands/providers/normalizers/orchestrators live under
`src/app/commands` and `src/data/{providers,normalize,orchestrators}`.
Pure models are under `src/domain/{market,macro,technical,portfolio,screener,news,instruments,...}`. Since v59.88 (ADR-0003 S7)
`src/domain/market/` is split by subject: `session/` (exchange calendar, session time, windows, close series, quote
currentness), `indices/` (history rows, index levels and earnings, benchmarks, sector map), `breadth/`, `korea/`,
`regime/` (axes, scenarios, leadership, lean, flow), `story/` (market story, synthesis, timeline, page flow), `day/`,
`signal/`, `sentiment/` and `interpretation/`. Ticker identity (name resolution, nicknames, question words, symbol
folding, instrument registry, 13F CUSIP crosswalk) is `src/domain/instruments/`; company stories stay in `entity/`;
AI contracts are under `src/ai/{context,retrieval,provider,websearch,response}`;
privacy/release/retirement contracts are `src/storage/*` and
`architecture/{asset-manifest,retirement-manifest}.json`.

### RM-03 P755~P759 domain owners (2026-07-22)

`src/domain/macro/treasury-curve.js`, `src/domain/portfolio/concentration.js`,
`src/domain/screener/factor-ranks.js`, and `src/domain/technical/stage.js` own
the extracted pure formulas. Their legacy callers retain only explicit input
resolution and compatibility projection; `src/domain/{macro/model,news/claims,technical/indicators}.js`
are retired; `src/domain/portfolio/risk.js` is live (portfolio risk estimates and MWR display). `ci-domain-parity-check.mjs` covers five factor-ranks fixtures,
including a real 873-row screener capture.

### ARX-10 P760 native screener cutover (2026-07-22)

`src/data/providers/screener.js` now joins `public-data/screener.json` with
`public-data/screener-universe.json`; normalization and orchestration feed the
canonical `computeFactorRanks` model into `data/screener` state. The native
`src/ui/pages/screener.js` is the entry file; its modules under `src/ui/pages/screener/` (page, filters, table, inspector, workbench, views, validation-tab, model) own the 22-column table, readiness/KPIs, filters,
tabs, factor/backtest panels, profile, watchlist, and position controls.
`js/aio-data.js` and `js/aio-core.js` retain only documented compatibility
storage/projection boundaries for non-cut-over consumers. Route ownership is
now lifecycle/renderer/data native for screener; chart/narrative remain legacy
or not applicable. Use `rg -n` before further edits because ARX-10 retired
legacy screener helpers and shifted all downstream anchors.

### v53.91 reference setup and evidence overlay (2026-08-09)

`src/domain/screener/setup-profile.js` is a pure, fail-closed research overlay.
It does not replace `computeFactorRanks` or create a trading decision: it consumes
native screener row evidence and labels relative-strength pullbacks, 200SMA
support proximity, 200SMA extension/climax risk, and volume-data availability.
It also exposes the TradingView winner-screen evidence contract (ADR, 52-week-low
distance, dollar liquidity, and EMA relationships) as nullable fields; missing
fields yield `winnerFilter: unavailable` rather than a pass.
`src/data/providers/screener.js` preserves memo/RVOL/benchmark fields, the
orchestrator attaches the profile, and `src/ui/pages/screener.js` renders the
labels/search terms with an explicit research-only tooltip. Missing RVOL or
benchmark-relative-strength remains visible as missing evidence.

### P761-P780 continuation (2026-07-22)

- `src/domain/market/signal/trading-score.js` owns the `signal-from-trading-score.v1` decision envelope; `src/domain/signal/decision.js`, `src/domain/market/model.js`, and `src/domain/screener/ranking.js` are retired.
- `src/domain/screener/factor-weights.js` owns neutral/risk-on/risk-off/profile weight resolution. `src/app/trader-profiles.js:_aioFactorWeights` (moved out of js/aio-data.js in v59.40) is a storage/profile bridge only.
- `src/app/bootstrap.js:getScreenerRows` is the native screener read API. `_aioGetCanonicalScreenerRows()` is the legacy compatibility adapter used by portfolio, ticker, fundamental, chat, watchlist, and audit consumers.
- `SCREENER_DB` remains the curated identity/memo and legacy data-pipeline compatibility boundary. Its direct non-route reads and runtime factor projection were retired; remaining work is to migrate the identity/memo producers and remove the remaining compatibility surface when their consumers are cut over.
- P765 removed the missed legacy `_aioRenderQuantReadiness` DOM writer/call; native screener now owns `screener-readiness-note` without an AG-DOM-WRITER exception.
- P766 moved the remaining non-route screener helper readers and the compatibility facade to the canonical native row API; `SCREENER_DB` is now a fallback/enrichment boundary for the still-open data pipeline only.
- P767 synchronized the data-pipeline contract with the native backtest disclosure and fail-closed quant-readiness audit after the retired legacy readiness renderer was removed.
- P768 made the native provider/orchestrator the sole runtime `screener.json` fetch owner, added `getScreenerState()`/`aio:nativeScreenerReady`, preserved breadth in native metadata, and removed `_aioApplyServerScreener` bulk factor projection. The legacy bridge now updates metadata/breadth only; identity/memo and Telegram overlays remain explicit compatibility producers.
- P769 made the native `news.js` module the sole primary `market-news` feed DOM owner, removed legacy `renderFeed()` plus direct feed loading/error/count/progressive writers, and retained filter/translation handlers only as explicit invalidation/input compatibility boundaries. Briefing and its secondary rewrite surface remain open.
- P770 made the same native module the sole primary `briefing` feed DOM owner for `briefing-live-news-list`, count, completed 08:00 KST timestamp, and reveal control. P771 transferred the bounded `macro` primary quote/FRED metric surface to `market.js`; P772 transferred the `fxbond` primary live quote/MOVE snapshot surface; P773 transferred the bounded `breadth` current 5/20/50SMA cards and advance-ratio surface using native screener metadata first, with explicit legacy fallback fences. Secondary curve/chart/risk/narrative ids remain explicit legacy boundaries. Route renderer ownership is 8/17.
- P774 removed declaration-only legacy news/briefing/screener functions and only-dependent sparkline helpers after the primary-feed cutovers; P775 transferred only the themes RRG quadrant cards and rotation-read surface to native `themes.js`. RRG chart/status and `theme-detail` remain explicitly legacy-owned secondary boundaries. Route renderer ownership is 9/17.
- P776 confirmed `theme-detail` is a canonical derived inline view: `showPage('theme-detail')` redirects to `themes` and `showThemeDetail()` owns the live inline panel. The unreferenced static-page `renderPageThemeDetail()` declaration was removed and its absence is asserted by the derived-route retirement contract.
- P777 transferred only the ticker hero primary surface to `entity.js` and removed the four primary writes from `showTicker()`; fundamentals/options and ticker overview/candle/entry surfaces remain explicit legacy boundaries. The shared accessibility initializer now preserves explicit title IDs, preventing `ticker-hero-name` from being rewritten as `page-ticker-label`.
- P778 transferred only the options replacement-metric values (VIX/PCR/SKEW) to `entity.js` from normalized evidence, fenced shared quote/snapshot/PCR writers, and removed the direct legacy PCR ID writer. The options page remains explicitly reference-only without an options-chain/Greeks provider; native renderer ownership is now 11/17 and legacy renderer ownership 6/17.
- P779 transferred only the fundamental SEC annual-data availability/source badge (`fund-data-status`) to `entity.js` from normalized `sec-fundamentals.json` evidence. The full SEC/FMP/Yahoo/Finnhub report, charts, and AI narrative remain legacy-owned; native renderer ownership is now 12/17 and legacy renderer ownership 5/17.
- P780 transferred only the portfolio readiness/status text (`pf-analysis-status`) to `portfolio.js` from the native portfolio slice. The encrypted Vault/CRUD/table/totals/prices/risk/chart surfaces remain legacy-owned; native renderer ownership is now 13/17 and legacy renderer ownership 4/17.
- P786 transferred only the signal score/decision hero (`score-gauge-val`, `score-decision-badge`, `score-decision-sub`) to `analysis.js` from `signal-presentation.v1`; the legacy signal canvas/factor/execution/risk/timestamp/narrative widgets and home summary remain explicit secondary boundaries. Native renderer ownership is now 15/17 and legacy renderer ownership 2/17.
- P787 transferred only the home score/decision aggregate (`home-hero-total`, `home-hero-headline`, `home-hero-desc`, `home-trading-signal`) to `analysis.js` from the same `signal-presentation.v1`; quality meter, Fear & Greed, regime, factor detail, chart, and narrative remain explicit legacy secondary boundaries. Native renderer ownership is now 16/17 and legacy renderer ownership 1/17. Since v60.50 `home-hero-desc` and `regime-opening` are written only by `src/ui/components/market-story.js` (the opening read); the static shell's first paint writes its own `home-hero-first`, which CSS hides once the native read is painted.
- P788 added a bounded native theme-detail summary (`#theme-detail-native-summary`) fed by the explicit selection event, while `showThemeDetail()` writes the legacy body only to `#theme-detail-legacy-content`. Full detail composition, breadth, deep-analysis narrative, chart, and data ownership remain explicitly open; renderer ownership remains 16/17 native and 1/17 legacy.
- P789 moved theme-detail subtheme composition, constituent chips, and fail-closed breadth into `#theme-detail-native-composition` with normalized quote evidence; the legacy subtheme/breadth DOM writer is fenced while detailed leader cards and deep-analysis narrative remain explicit legacy boundaries.
- P790 moved theme-detail detailed leader cards, price, and change into `#theme-detail-native-leaders`; the legacy leader-card writer is fenced while deep-analysis narrative and chart/data surfaces remain explicit secondary boundaries.
- P791 moved the first dynamic theme-temperature diagnosis into `#theme-detail-native-temperature`; performance-spread, breadth-health, benchmark, deep narrative, chart, and data sections remain separate legacy boundaries.
- P792 moved leader performance spread and strongest/weakest constituent readout into `#theme-detail-native-spread`; breadth-health, subtheme gap, benchmark, deep narrative, chart, and data sections remain separate legacy boundaries.
- P793 moved the breadth-health interpretation into `#theme-detail-native-breadth-health`; subtheme gap, benchmark, deep narrative, chart, and data sections remain separate legacy boundaries.
- P794 moved the subtheme performance gap into `#theme-detail-native-subtheme-gap`; benchmark, deep narrative, chart, and data sections remain separate legacy boundaries.
- P795 moved the selected-theme versus ETF/composite-base comparison into `#theme-detail-native-benchmark`; theme insights, chart, and data sections remain separate legacy boundaries.

### P831~P832 bounded secondary ownership (2026-07-27)

- `src/domain/portfolio/surface.js` owns the finite-safe portfolio summary/allocation/exposure derivation; `src/ui/pages/portfolio.js` owns its DOM sinks and `sw.js` publishes the module. Portfolio risk cards, history charts, AI workbench, and narrative remain separate.
- `src/domain/portfolio/risk.js` (P1182/E4) owns the composition snapshot (`createCompositionSnapshot`), the declared risk path (`deriveRiskEstimate`: exposure mode/weight basis/cash/RF/sample + estimate id) and the account-performance hold (`assessAccountPerformance`); `js/aio-workspace.js` `refreshPortfolioRisk`/`_renderRiskMetrics` are its classic-shell consumers, and `src/app/bootstrap.js` performs the window bindings. TWR/MWR engine, cash-return/currency inputs, and actual-history/strategy paths remain unwired (fail-closed).
- `src/domain/fundamental/sec-report.js` owns the official SEC annual-fact projection and freshness classification; `src/ui/pages/entity.js` owns the filing metadata/coverage/metric child surface. Mixed-source fundamental report sections, charts, and AI narrative remain separate.

## Native ESM and data-plane additions (v53.11)

| ARX-06 news state/writer | `src/state/slices/news.js`, `src/state/selectors/news.js`, `src/app/commands/news.js`, `src/data/providers/news.js`, `src/data/normalize/news.js`, `src/data/orchestrators/news.js` | producer cache -> normalized `data/news` state -> native market-news/briefing renderer |
| ARX-07 market pages | `src/ui/pages/market.js` | macro/fxbond/breadth read runtime quotes directly; runtime events + the `marketSnapshot` slice are the render signal (the market slice had no reader and was removed) |
| ARX-08 themes slice | `src/state/slices/themes.js`, `src/state/selectors/themes.js`, `src/data/providers/themes.js`, `src/data/normalize/themes.js`, `src/data/orchestrators/normalized-sync.js` (shared with analysis/portfolio), `src/ui/pages/themes.js` | RRG/theme read model -> normalized theme state -> bounded native quadrant/rotation-read surface; chart/status and detail remain legacy |

| Area | Files | Contract |
|---|---|---|
| AR-06 inference | `src/ai/inference.js`, `src/ai/policy/evidence-use.js` | direction/range/confidence/sourceCount/sourceUrls/observedWindow; exact current numeric search values blocked |
| AR-07 canonical data | `src/data/contracts/market-snapshot.js`, `src/data/market-snapshot-loader.js`, `src/data/contracts/operations.js`, `src/data/contracts/reconciliation.js`, `src/data/contracts/source-registry.js` | Tier 0/LKG/operations/22-category reconciliation/source-capability registry |
| AR-07 producer | `scripts/build-market-snapshot.mjs`, `scripts/build-operations-status.mjs`, `scripts/build-reconciliation-status.mjs`, `worker/data-plane.js` | durable publish + independent fast-plane preflight |
| ARX-03 state boundary | `src/state/slices/sentiment.js`, `src/state/selectors/sentiment.js`, `src/app/commands/sentiment.js` | typed `data/sentiment` reducer, selector-only UI reads, command-owned dispatch |
| ARX-02 data writer | `src/data/runtime-readers.js` readSentiment, `src/data/normalize/sentiment.js`, `src/data/orchestrators/sentiment.js` | provider → normalize → freshness/evidence → state command |
| AR-09 boundary | `src/legacy/compatibility-facade.js`, `src/app/bootstrap.js`, `scripts/ci-architecture-browser-check.mjs` | typed navigation facade and lifecycle ownership during migration |

## v59.69 rescan (2026-11-04, origin/main 432ac3eb)

Line numbers are not recorded here because they move every release. Each row below names an id or symbol and the
command that finds it; run that command and read only the region it returns.

### Shell/script boundaries

| Anchor | Content |
|--------|---------|
| `grep -n '__aioBootPrefetch' index.html`, `grep -n 'aio-font-css' index.html` | first-paint `data.json`/`history.json` preload and connection-aware font loader |
| `grep -n '<style>' index.html` (first hit) to `grep -n '</style>' index.html` (first hit) | main CSS |
| `grep -n '<body' index.html` to `grep -n 'dompurify@' index.html` | body shell + 20 route DOM (inline islands: `grep -n '<script>' index.html`) |
| `grep -n 'dompurify@' index.html` | DOMPurify CDN |
| `grep -n 'coordinateChartDependency' index.html` | CDN failure fallback (on-demand chart library loader) |
| `grep -n 'defer></script>' index.html` | `aio-workspace/kr-data/pages/core/data/ui` defer loaders (`?v=` cachebuster) |
| `grep -n '#ai-panel{' index.html` | footer support CSS (AI side panel styles) |
| `grep -n 'src/app/bootstrap.js' index.html` | `src/app/bootstrap.js` (native ESM entry) |

### Active route DOM starts (20)

Find all 20 with `grep -n 'id="page-' index.html`. Route order: `page-home`, `page-signal`, `page-breadth`,
`page-sentiment`, `page-briefing`, `page-technical`, `page-macro`, `page-charts`, `page-fxbond`, `page-fundamental`,
`page-themes`, `page-theme-detail`, `page-portfolio`, `page-ticker`, `page-market-news`, `page-screener`,
`page-principles`, `page-masters`, `page-atlas`, `page-guide`.

`page-technical` is an empty shell since owner 2026-11-19: `technical` is a derived view of `charts` (`grep -n 'page-technical' index.html`). `page-options` has no DOM (retired v56.79; `#options` is a sentiment alias). Route authority: `src/app/routes.js` `ROUTE_IDS` (20).

### Current high-value runtime anchors

| Symbol | Location (file + search string) |
|--------|----------|
| `APP_VERSION` | `js/aio-core.js` — `grep -n 'const APP_VERSION' js/aio-core.js` |
| `AIO_MANUAL_REFERENCE` / `DATA_SNAPSHOT` | `js/aio-core.js` — `grep -n 'const AIO_MANUAL_REFERENCE\|const DATA_SNAPSHOT' js/aio-core.js` |
| `applyDataSnapshot` | `js/aio-core.js` — `grep -n 'function applyDataSnapshot' js/aio-core.js` |
| `computeTradingScore` | `src/app/score-entry-points.js` — `grep -n 'function computeTradingScore' src/app/score-entry-points.js` (installed as a global; no longer defined in `js/aio-core.js`) |
| `AIO_PAGE_CONTRACTS` materialization | `js/aio-core.js` — `grep -n 'AIO_PAGE_CONTRACTS =\|function _buildContracts' js/aio-core.js` |
| `destroyPageCharts` / `showPage` | `js/aio-core.js` — `grep -n 'function destroyPageCharts\|function showPage' js/aio-core.js` |
| `showTicker` / 종목 openers | `src/app/navigation.js` (installed from `src/app/bootstrap.js`); recorded navigation behaviour `scripts/fixtures/navigation/`, case `scripts/unit-cases/navigation.mjs` |
| `data-action` / `data-on-*` / `data-close-on-outside` dispatch | `src/ui/actions/dispatcher.js` (installed by its own entry `src/ui/actions/entry.js`, whose module tag in index.html runs after the classic defer scripts and before `src/app/bootstrap.js`; second bundle entry in `scripts/lib/pages-bundle-config.mjs`); names resolve only through `src/ui/actions/registry.js` — `grep -rn 'registerActions(' src` for src owners, `src/ui/actions/classic-actions.js` for js/ globals; gate `scripts/ci-action-registry-check.mjs` |
| `fetchLiveQuotes` / `applyLiveQuotes` | `src/data/quote-demand.js` — `grep -n 'root.fetchLiveQuotes =' src/data/quote-demand.js`; `src/app/data-engine-globals.js` — `grep -n 'export function applyLiveQuotes' src/app/data-engine-globals.js` (price state `src/data/price-store.js` `writeQuoteBatch`; quote cells `src/ui/components/live-quote-sinks.js` `paintQuote`/`paintQuoteBatch`/`applyLiveDataToDom`; recorded behaviour `scripts/fixtures/price-store/`) |
| quote and chart providers | `src/data/providers/live-quotes.js` (`fetchLiveQuotesOnce`, `planQuoteGroups`, `fetchKrDynamicData`), `yahoo-chart.js` (`fetchYahooChartData`), `live-symbols.js`; `src/data/quality/quote-cross-source.js`, `atomic-quote.js`; window names from `src/app/data-engine-globals.js`; recorded answers `scripts/fixtures/quote-providers/` |
| `_aioApplyNativeScreenerState` | `js/aio-data.js` — `grep -n 'function _aioApplyNativeScreenerState' js/aio-data.js` (`_aioComputeFactorRanks` 퇴역 2026-10-17 — native orchestrator가 유일한 랭킹) |
| native sentiment page (legacy `initBreadthPage` 삭제 v57.60) | `src/ui/pages/sentiment.js` — `grep -n 'export function createSentimentPage' src/ui/pages/sentiment.js` |
| 투자 심리 안 A face (v60.31: rows `#sentiment-card-grid`, `#sentiment-raw`, `#sentiment-method`) | `src/ui/components/sentiment-board.js` — `grep -n 'export function renderSentimentBoard' src/ui/components/sentiment-board.js`; cards/tally/counter in `src/domain/market/sentiment/sentiment-model.js` — `grep -n 'export function buildSentimentModel\|export function sentimentCounter' src/domain/market/sentiment/sentiment-model.js` |
| 시장 폭 안 A face (v60.31: `.bb-rows`, `#breadth-markers`, `#breadth-raw`, `#breadth-method`) | `src/ui/components/breadth-board.js` — `grep -n 'export function renderBreadthBoard' src/ui/components/breadth-board.js`; row bands/counter in `src/domain/market/breadth/breadth-face.js` — `grep -n 'export function measureFace\|export function breadthCounter' src/domain/market/breadth/breadth-face.js` |
| `CHAT_CONTEXTS` / `chatSendUnified` (per-page `chatSend` 삭제 v57.62) | `src/ui/chat/panel.js` — `grep -n 'const CHAT_CONTEXTS\|function chatSendUnified' src/ui/chat/panel.js` |

### Report, setup, research and move-cause modules (2026-11-26)

| Symbol | Location (file + search string) |
|--------|----------|
| 리서치 기준값 (hand-researched lane; data `public-data/research-reference.json`, gate `scripts/ci-research-reference-check.mjs`) | `src/domain/research/reference.js` — `grep -n 'export function researchReference\|export function researchReferenceProblems\|export function researchFactLines' src/domain/research/reference.js`; words `src/domain/research/words.js` `RESEARCH_WORDS`; load `src/data/research-reference.js` — `grep -n 'export function requestResearchReference\|export function researchReferenceView' src/data/research-reference.js`; paint `src/ui/components/research-reference.js` — `grep -n 'export function paintResearchSection\|export function researchReferenceBlock' src/ui/components/research-reference.js` |
| 뉴스 filter panel (`#news-filter-region` … `#news-filter-sort`) | `src/domain/news/feed-filter.js` — `grep -n 'export function applyFeedFilter\|export function feedFacets\|export function feedTiles' src/domain/news/feed-filter.js`; state `src/ui/components/news-controls.js` `setNewsFeedFilter`; paint `grep -n 'function renderFeedPanel' src/ui/pages/news.js`; per-article facts `src/domain/news/article-facts.js` `articleFactReader` |
| Setup board (trend template + pivot setups on 시장 폭 / 테마) | `src/domain/technical/trend-template.js` — `grep -n 'export function trendTemplateChecks' src/domain/technical/trend-template.js`; `src/domain/technical/setup-board.js` — `grep -n 'export function buildSetupBoard\|export function rowSetup\|export function setupText' src/domain/technical/setup-board.js` (setupText is also the chat screen tool's per-row line); view `src/ui/components/setup-board-view.js` — `grep -n 'export function renderBreadthSetup\|export function renderThemesSetup' src/ui/components/setup-board-view.js`; words `src/domain/content/setup-board-words.js` |
| 브리핑 report (`#briefing-report`, `#briefing-hero`, `#briefing-sequence`, `#briefing-week-section`, `#briefing-fine`) | `src/domain/briefing/briefing-report.js` — `grep -n 'export function reportHero\|export function sessionSequence\|export function weekRows\|export function finePrint' src/domain/briefing/briefing-report.js`; paint `src/ui/components/briefing-report.js` — `grep -n 'export function renderBriefingReport' src/ui/components/briefing-report.js`; words `src/domain/content/briefing-report-words.js` |
| AI funding chain (테마) | `src/domain/themes/ai-funding-chain.js` — `grep -n 'export function aiFundingChain\|export function marketReadingFundingLines' src/domain/themes/ai-funding-chain.js`; inputs (one loader for the screens and the chat) `src/data/funding-chain.js` — `grep -n 'export function fundingChainInputs\|export function loadFundingChainInputs' src/data/funding-chain.js`; view `src/ui/components/ai-funding-chain.js` — `grep -n 'export function fundingChainBlock\|export function fundingChainFor' src/ui/components/ai-funding-chain.js`; chat: `macro` tool topic `ai-funding` — `grep -n 'async function fundingTopic' src/ai/tools/market-tools.js`; words `src/domain/content/funding-chain-words.js` |
| Day cause (release vs. sector candidates, catalysts, divergences) | `src/domain/market/day/day-cause.js` — `grep -n 'export function dayCause\|export function sessionCatalysts\|export function sessionDivergences' src/domain/market/day/day-cause.js`; words `src/domain/content/day-read-words.js` |
| 매크로 주제별 판정 (자금 배관·고용 단계·기대인플레) | `grep -n 'export function plumbingRead' src/domain/macro/funding-plumbing.js`; `grep -n 'export function laborLadder\|export function unemploymentSplit' src/domain/macro/labor-ladder.js`; `grep -n 'export function expectationsAnchor' src/domain/macro/expectations-anchor.js`; chapters `src/domain/macro/macro-chapters.js` |
| 자산 간 관계 판정 (금리와 환율·발표 뒤 반응) | `grep -n 'export function crossAssetVerdicts\|export function eventRateResponse\|export function yenDecomposition' src/domain/macro/cross-asset-relations.js`; paint `src/ui/components/rate-hub.js` `crossAssetRows` |
| 판정 한 모양 (화면 칩과 AI 사실 줄이 같은 목록; 자료 없는 판정은 '수집 대기' 행) | `grep -n 'export const' src/domain/shared/verdict.js`; AI 줄: `grep -rn 'export function macroVerdictLines\|export function sectorEvidenceFactLine\|export function cashChainFactLines' src/domain` |
| 기저율 한 모양 (표본 수·기간·결과 정의; 판정에 쓰지 않음) · 원인 판정 머리 · 가격 × 추정 근거 표 · 시장 폭 약화 신호(v60.72: 시장 폭 머리) | `grep -n 'export' src/domain/shared/base-rate.js`; `grep -n 'export function causeBoard' src/domain/market/day/day-cause.js`; `grep -n 'export function build\|FactLine' src/domain/themes/sector-evidence.js`; `grep -n 'export' src/domain/market/breadth/breadth-markers.js` |
| 평소 관계와 어긋난 곳 (금리와 환율 자산군 카드·AI 사실 줄, 부팅 밖) | `grep -n 'export function buildCrossAssetRelations\|export function relationFactLines\|export function crossAssetLegsText' src/domain/macro/cross-asset-breaks.js`; paint `src/ui/components/macro-board.js` `relationsBlock` |
| 변동성 상태·급등락 비율 (투자 심리·시장 폭·오늘) | `grep -n 'export function volatilityState\|export function rangeStateOf' src/domain/market/sentiment/volatility-state.js`; `grep -n 'export function moverRatios' src/domain/market/breadth/movers.js` |
| 지수 카드 판정 (기술적 분석 시장 지수) | `grep -n 'export function indexBoundary\|export function crossConfirmation\|export function bounceRead' src/domain/technical/index-read.js` |
| 테마 근거 탭·AI 공급망 층 | `grep -n 'export function buildSectorEvidence' src/domain/themes/sector-evidence.js`; `grep -n 'export function aiLayerRead' src/domain/themes/ai-layer-read.js`; `grep -n 'export function capexPace' src/domain/themes/ai-capex-quarters.js`; paint `src/ui/components/ai-chain-flow.js` |
| 기업 현금 사슬 (재무 공시)·보유 종목 상태 (포트폴리오) | `grep -n 'export function fcfBridge\|export function dilutionRead\|export function runwayRead' src/domain/fundamental/cash-chain.js`; `grep -n 'export function holdingTrendState\|export function holdingPlan' src/domain/portfolio/holding-state.js` |
| 긴 화면의 목차 (h2 구획으로 건너뛰기, 지금 구획 표시; 시장 폭·재무 공시, 화면은 `bag.add(attachSectionIndex(page))` 한 줄, 짧은 이름은 제목의 `data-index-label`) | `grep -n 'export function attachSectionIndex' src/ui/navigation/section-index.js`; 모양 `grep -n 'section-index' src/ui/styles/page-views.css`; 검사 `scripts/ci-screen-tasks-browser-check.mjs` `index` |
| 도메인 단위 검사 묶음 | `scripts/unit-cases/*.mjs` (`export default async function run({ root, load, fail })`), `scripts/ci-esm-core-unit-check.mjs`가 끝에서 모두 돌린다 |
| Holding move causes (포트폴리오) and linked move news | `src/domain/portfolio/holding-moves.js` — `grep -n 'export function holdingMoveFacts' src/domain/portfolio/holding-moves.js`; `src/ui/components/portfolio-move-cause.js` `holdingCauseRow`; `src/ui/components/move-news.js` — `grep -n 'export function moveNewsList\|export function moveNewsRows' src/ui/components/move-news.js` |
| Publisher suffix strip on headlines | `src/domain/content/publisher-attribution.js` — `grep -n 'export function stripPublisherAttribution' src/domain/content/publisher-attribution.js` |
| Provisional session close (history lane) | producer `grep -n 'export function provisionalCloseTargets' scripts/producer/history.mjs`; read side `grep -n 'export function isProvisionalHistoryValue' src/domain/market/session/history-session.js`; series opt-in `grep -n 'includeProvisional' src/domain/market/session/close-series.js` |

> 목적: 현재 모듈화된 AIO 코드를 전체 재읽기 없이 부분 탐색하기 위한 line 범위 맵.
> 원칙: 작업 전 이 파일에서 담당 파일과 범위를 찾고, 실제 수정 전 `grep -n`/부분 Read로 한 번 더 확인한다.
> 2026-07-02: v50.60(2026-06-16) 이후 60버전 미재스캔 상태였음 — 전면 재측정. 이전 버전의 line 번호는
> 신뢰하지 말 것(예: page-home이 4044→5227로 이동, CSS가 3693→4888줄로 성장).
> **2026-07-10(WO-8/P669)**: v51.90 이후 §1 파일 크기 표와 frontmatter만 `wc -l` 실측으로 갱신. **§2 이하 개별 함수·섹션의 line
> 범위는 이번에 재검증하지 않음** — v51.90 이후 여러 버전에 걸쳐 늘어난 변경(WO-6 evidence 시스템,
> WO-4 viewport 계측 등)으로 세부 범위가 부정확할 수 있음. 특정 함수를 찾을 때는 이 문서의 line
> 번호를 최종 확인 없이 신뢰하지 말고 `grep -n`으로 먼저 재확인할 것(confidence: medium으로 하향
> 표시한 이유).
> **2026-07-13(v52.66)**: `js/aio-core.js` 드리프트 +519줄 뒤 §1 파일 크기 표만 재실측 갱신(아이보리 리디자인 signal/briefing 페이지 재구축, P681/P682).
> §2 이하는 이번에도 재검증하지 않음 — 위 P669 메모와 동일 제약 유지.
> **2026-07-16(v53.3/P716)**: 퇴역 feedback·breadth·macro·technical 경로 1,400여 줄을 제거한 뒤
> §1 파일 크기와 §2의 모든 script/style/22-route 시작점을 전면 재측정했다. §3 이하의 함수별 line은
>
> **2026-07-16(v53.4/P717~P718)**: 정적 스냅샷·기계식 일정·합성 시세·퇴역 시나리오 소비자를 제거한 뒤
> §1 파일 크기, §2 script/style/22-route, 현재 데이터 계약 앵커를 다시 전면 재측정했다.
> 변경이 누적될 수 있으므로 함수명 검색을 최종 근거로 사용한다.

---

## v57.62 structure pass (2026-10-14)

Producer: `scripts/fetch-data.mjs` is the run order only (`main()` + the lane switch). Lanes live in `scripts/producer/` (2026-10-19 pipeline redesign): `source-planes.mjs` (the plane registry: collector, failure fallback, fresh statuses via `planeFresh`), `macro-merge.mjs`, `receipts.mjs`, `ai-usage.mjs` (meta.aiUsage: requests, failure codes and outcome per AI step), `run-meta.mjs`, `quotes.mjs`, `fred.mjs`, `kr-exchange.mjs`, `history.mjs`, `screener.mjs`, `screener-extended.mjs`, `screener-breadth.mjs`, `macro-history.mjs`, `market-narrative.mjs`, `screen-readings.mjs` (v60.31: per-screen AI readings → data.json `screenReadings`; packets, prompt and validator in `scripts/lib/screen-reading.mjs` `SCREEN_READING_SCREENS`; screen side `src/data/server-screen-readings.js` + `src/ui/components/screen-reading.js` into `#<screen>-screen-reading`), `after-hours.mjs` (v59.25: amc reporters' after-hours moves for the reading), `paths.mjs`. Pure blocks live in `scripts/lib/factors.mjs`, `macro-sources.mjs`, `news-selection.mjs`, `market-analysis-validate.mjs`, with shared `producer-http.mjs` / `producer-math.mjs`. fetch-data re-exports every name it exported before. `scripts/ci-producer-dry-run.mjs` runs all three lanes end to end on a stubbed network. Gates read producer text through `scripts/lib/producer-source.mjs` `readProducerSource()`. App: `src/app/compatibility-globals.js` `installCompatibilityGlobals(root)` holds the window.* block from bootstrap; `src/domain/screener/row-presentation.js` holds the screener row helpers (the page re-exports them). Chat: only the unified panel path (`chatSendUnified`) remains in `src/ui/chat/panel.js`. AI ledger: searched answers settle from usage in `worker/ai-budget.mjs` `verifiedAiCharge`.

## v57.60 structure pass (2026-10-14)

Shared modules (import these instead of re-declaring): `src/ui/components/dom.js` (`el(doc, tag, text, className)`), `src/domain/content/date-labels.js` (`shortDate`), `src/domain/shared/number.js` (`finiteNumber`, no coercion), `src/data/selectors/market-inputs.js` (`collectMarketInputs`; re-exported by `briefing-read.js`). Split-outs: `src/domain/portfolio/return-stats.js` (backtest statistics), `src/ui/components/ai-infrastructure-lens.js` (themes; 삭제 v58.76–77, 54bc802b), `src/domain/masters/holdings-format.js` (masters registry/formatters). Tooling: `scripts/lib/browser-gate.mjs` (`startLocalServer`, `closeAll`, `withBrowserGate`); `qa-pipeline.json` gate `weight`. Removed from legacy js: breadth DOM cluster (`updateBreadthBars`, `initBreadthPage`, McClellan UI, `_aioBreadthCanvasRender`), dead VIX/news-sentiment/conclusion/options/FRED sinks; `AIO_PAGE_SEQUENTIAL_AUDIT_REGISTRY` lives in `js/aio-qa-audits.js`. Line numbers in the older sections below are historical.

## 1. 현재 파일 구조

> **파일별 현재 줄 수는 여기에 적지 않는다.** 이 표는 v53~v55 사이에 실제 값과 500~2,500줄까지
> 어긋난 채 방치됐고, 그 사이 크기 검사는 `size_table_policy`로 꺼져 있어 아무도 몰랐다.
> 현재 값의 단일 원천은 생성물 [`CURRENT-STATE.md`](./CURRENT-STATE.md)이고, 상한·래칫은
> `architecture/decomposition-hotspots.json` + `scripts/ci-decomp-hotspot-check.mjs`가 강제한다
> (R620/P1127). 두 곳에 적으면 반드시 한쪽이 썩는다(R619).

| 파일 | 역할 (줄 수는 CURRENT-STATE.md) |
|------|------|
| `index.html` | HTML shell, 메인 CSS, **20개** route DOM, 초기화용 inline 11블록, 외부 모듈 로드 |
| `js/aio-core.js` | 버전, 상태/감사/계약/증거 레이어, DATA_SNAPSHOT, 페이지 라우터, 매매 알고리즘 핵심, OPEX 만기 정본 |
| `js/aio-data.js` | API/서버 데이터, quote·previous-close 파이프라인, 뉴스, 스케줄러, identity-only 스크리너 |
| `js/aio-ui.js` | 활성 차트/렌더러, breadth UI, LLM quota UI, 교육 레이어 (sentiment renderer는 `src/ui/pages/sentiment.js`) |
| `src/ui/chat/panel.js` | evidence-first CHAT_CONTEXTS, data preflight, Claude/Perplexity, 응답 파이프라인 |
| `js/aio-tests.js` | CI/로컬 브라우저 회귀 테스트 전용(110그룹). Pages·service worker 배포 대상에서 제외 |
| `js/aio-qa-audits.js` | P1329/R673 자기 감사·QA 기계(aio-core에서 분리). `AIO.loadQaAudits()`로 자동화 브라우저·?qa=1·상세 감사 모드·운영자 자가 진단 위젯·`AIO.loadTests()`에서만 로드. Pages·service worker 배포 제외 |
| `js/aio-glossary.js` | 용어사전 데이터 리터럴 |
| `js/aio-pages.js` | **P1133으로 index.html 인라인 블록 D에서 추출한 페이지 렌더러** — 신호 대시보드, 기업분석 진입 트리거(실적 일정 렌더러는 v59.59에 `src/ui/components/earnings-calendar.js`, 스냅샷 리더는 `src/data/earnings-calendar-snapshot.js`; P1425: FX/채권·크로스에셋 렌더러 삭제), RRG/섹터/테마 맵, `showThemeDetail` 네이티브 브리지, 가격 이력·RRG 하이드레이션, ETF/서브테마 그리드. `defer`로 로드되며 `index.html`의 `data-action` 위임이 그대로 호출한다 |
| `js/aio-workspace.js` | **P1136으로 index.html 인라인 블록 A에서 추출한 사용자 상태·워크스페이스 계층** — 포트폴리오(`updatePortfolioSummary`/`refreshPortfolioPrices`/`refreshPortfolioRisk`/`exportPortfolio`/`importPortfolio`), 백테스트 랩(`_aioRenderPortfolioBacktestLab`/`runPortfolioBacktestLab`), 워치리스트(`getWatchlists`/`createWatchlist`/`switchWatchlist`/`addToWatchlist`), 투자 일지·채팅 이력(`PF_JOURNAL_KEY`/`CHAT_HISTORY_LS`/`CHAT_DEFAULT_CHIPS`), 공용 헬퍼(`showToast`/`_escHtmlSafe`). **`defer` 그룹의 첫 번째** — core·data·ui가 자기 평가 시점에 이 전역들을 읽는다(P1136/R622) |
| ~~`js/aio-macro-tech.js`~~ | **퇴역(2026-10-17 레거시 통합)** — P1135로 인라인 블록 B에서 추출된 뒤 남아 있던 `computeMarketHealth` 호환 wrapper와 채팅 칩 덮어쓰기만 있었다. 0-100 시장 건강도 모델(`src/domain/market/health.js`)과 함께 삭제했고, 종목 판단 게이트는 `window._aioMarketRegimeSummary().sufficient`(시장 상태 6축 판정 충분성)를 읽는다. 칩은 `js/aio-workspace.js` `CHAT_DEFAULT_CHIPS`에 한 번만 선언한다. |
| `js/aio-kr-data.js` | **P1134로 index.html 인라인 블록 C에서 추출한 KR/SEC 데이터 플레인** — KR 테마 카드·심층분석(`initKoreaThemes`/`showKrThemeDetail`), KR 수급(`fetchKrSupplyData`/`updateKrSupplyDOM`), VKOSPI 동적 수집·이력(`fetchVkospiDynamic`/`AIO_VKOSPI_HIST_KEY`), KR 투자자 TOP10과 캐시, `KR_STOCK_DB`/`KR_THEME_MAP`/`_KR_SECTOR_MAP`, SEC 공시·재무(`fetchSECFilings`/`fetchSECFinancials`). 렌더러가 아니라 수집·정규화 계층이다 |

---

## 2. index.html 구조

| 범위 | 내용 |
|------|------|
| 1 ~ 5,988 | head: meta/preload/SEO + 메인 CSS (`<style>` 47~5,987 = 5,941줄) |
| 5,989 ~ 13,010 | body shell + **20개** route DOM; 페이지 내부 inline 3개(5,998~6,030 · 7,806~7,827 · 8,874~8,880) + 고아 micro `<style>` 2개(10,365~10,367 · 10,455~10,458) |
| 13,012 ~ 13,016 | Chart.js·DOMPurify·Lightweight Charts CDN (async, SRI) |
| 13,017 ~ 13,108 | CDN 지연 폴백 초기화 + `window.Chart` 오프라인 stub + 5초 2차 CDN 타이머 |
| 13,115 ~ 13,117 | `aio-core/data/ui` defer 로드 |
| 13,120 ~ 15,730 | inline runtime 블록 A (2,611줄) |
| 15,732 | `src/ui/chat/panel.js` defer 로드 |
| 15,734 ~ 16,909 | inline runtime 블록 B (1,176줄) |
| 16,911 ~ 20,385 | inline runtime 블록 C (3,475줄) |
| 20,386 ~ 24,135 | inline runtime 블록 D (3,750줄) |
| 24,178 ~ 24,357 | inline runtime 블록 E (180줄) |
| 24,368 | `js/aio-glossary.js` defer 로드 |
| 24,371 ~ 27,478 | inline runtime 블록 F (3,108줄) |
| 27,516 ~ 27,555 | AI 사이드 패널 `<style>` (메인 CSS에서 21,500줄 떨어져 있음) |
| 27,560 ~ 28,567 | inline runtime 블록 G (1,008줄) |
| 28,571 | `src/app/bootstrap.js` ESM 로드 |

> 인라인 JS는 블록 A~G **15,308줄** + 소형 4블록 **154줄** = 약 **15,460줄**이다. 이는
> index.html 전체의 54%로, 이 파일이 "셸"이라는 전제를 무효화한다. (2026-09-19 이전 기록의
> 14,870줄은 13,738행의 주석 안에 있는 `<script>` 문자열을 블록 시작으로 오인한 측정 오류였다.)

> 현재 `<script>`는 외부 runtime 6개(CDN 3 + `defer` 5 + ESM `bootstrap.js` 1), inline 11개
> (페이지 내부 3 + CDN 폴백 1 + runtime 7)다. `defer` 5개는 로드 순서가 곧 의존 순서이며,
> 모든 inline 클래식 블록은 `defer`보다 **먼저** 실행된다(파싱 시점). 테스트 번들은
> HTML·Pages artifact·service worker에 포함하지 않는다.
> 정확한 재탐색은 `rg -n "<script|</script>|<style|</style>" index.html`을 사용한다.
> 수정 전에는 항상 `rg -n`으로 확인한다.

### 20개 route 페이지 DOM 시작점

2026-11-04 실측값은 위 "v59.69 rescan" 절의 "Active route DOM starts (20)" 표 하나에만 둔다(같은 표가 두 곳에 있어 한쪽만 낡았다). `page-charts`(기술적 분석, v59.64)가 들어왔고 `page-options`는 DOM이 없다.

> 한국 5라우트(`page-kr-*`)는 v53.7/P725에서 퇴역해 **DOM이 0개**다(`AIO_ROUTE_REGISTRY`
> `REMOVED`). `principles`·`masters`·`atlas`·`guide`는 정적 shell(hero + `data-*-content`
> 컨테이너)이며 본문은 ESM lazy page가 hydration한다. 라우트 권위 목록은
> `src/app/routes.js`의 `ROUTE_IDS`(20)이고, `js/aio-core.js`의 `ROUTE_PAGE_IDS`도 같은
> 20개 집합을 **다른 순서로** 중복 보유한다(3단계에서 단일 원천화 대상).

### v53.4 현재 데이터 계약 핵심 앵커

| 대상 | 위치 |
|------|------|
| `SCREENER_DB_META` / identity-only `SCREENER_DB` | `js/aio-data.js:10`, `js/aio-data.js:16` |
| native screener metadata/breadth bridge | `js/aio-data.js:4864` (`_aioApplyNativeScreenerState`) |
| static seed orphan 감사 | `js/aio-core.js:9789` (`getStaticSeedFallbackAudit`) |
| cell-level data lineage 감사 | `js/aio-core.js:16665` (`getDataLineageAudit`) |
| `APP_VERSION` | `js/aio-core.js:19929` |
| 공식 수동 reference 레지스트리 | `js/aio-core.js:20880` (`AIO_MANUAL_REFERENCE`) |
| explicit-null `DATA_SNAPSHOT` | `js/aio-core.js:20908` |
| 정적 데이터 정책 | `js/aio-core.js:20978` (`AIO_STATIC_DATA_POLICY`) |
| live-only narrative engine | `js/aio-core.js:21045` (`NARRATIVE_ENGINE`) |
| 매매점수 런타임 입력 | `js/aio-core.js:21919` (`computeTradingScore`) |
| 22-route page contract | `js/aio-core.js:23653` (`AIO_PAGE_CONTRACTS`) |
| 페이지 전환 | `js/aio-core.js:25874` (`showPage`) |
| evidence-first 채팅 context factory/map | `src/ui/chat/panel.js:385`, `src/ui/chat/panel.js:418` |
| 22-category CI 계약 | `scripts/ci-static-data-contract-check.mjs` |

---

## 3. 핵심 상수/함수 위치

### `js/aio-core.js` — 매매 알고리즘 핵심 (v51.98 Phase 3 A3로 index.html 인라인에서 이관됨)

> **2026-07-02 진단 A3 해소(v51.98)**: 이 앱의 중심 알고리즘이 모듈이 아닌 index.html 인라인에 있어
> `js/*.js` 쪽 5곳이 `typeof computeTradingScore === 'function'` 방어 호출로 역참조하던 구조적 역전을
> 정리 — 4개 함수를 `_ldSafe`(이미 이 파일에 있던 주 의존성) 바로 뒤로 이관했다. 기존 `typeof` 방어
> 호출(aio-core.js/aio-data.js/aio-ui.js)은 전역 함수명이라 그대로 유효(오히려 aio-core.js가 제일
> 먼저 로드되므로 더 일찍 true가 됨). 순수 재배치 + 확정 죽은 코드 1건 삭제(computeTradingScore의
> HY스프레드 4순위 DOM 텍스트 파싱 폴백, A5 발견) — 알고리즘 로직/가중치 자체는 무변경. 이관 전/후
> 스냅샷 diff(다양한 mode 인자)로 동작 불변성 실측 확인. `_context/BUG-POSTMORTEM.md` P594,
> `_context/FABLE-SYSTEM-DIAGNOSIS-2026-07-02.md` §7 Phase 3 A3 참조.

> 아래 line 열은 `js/aio-core.js`가 27,513줄이던 때(v54.57)의 값이다. 2026-11-30 현재 파일은 12,257줄이라 줄 번호는 맞지 않는다 — 함수명을 `grep -n`으로 찾는다.

| 항목 | line | 비고 |
|------|-----:|------|
| `computeTradingScore` | 20068 | 매매점수(5서브스코어+7보정, 캐시 TTL 20s). 검증 하네스는 `scripts/backtest-trading-score.mjs`(v52.2)로 존재하나 표본 극히 작음(`statisticallyMeaningful: false`) — 재튜닝 근거 아님, §4 표 참조 |
| `getScoreAdvice` | 20236 | 점수→행동 문구 매핑 |
| `computeExecutionWindow` | 20245 | 실행 타이밍 점수(breakout/pullback/followthru/leader) |
| `classifyMarketRegime` | 20307 | 시장 레짐 분류(UPTREND/DOWNTREND/CHOP) |
| `_aioMarkChartCanvases` | 313 | LightweightCharts 내부 canvas `aria-hidden` 처리 |
| `_aioRegisterTimer` | 449 | 타이머 레지스트리, 중복 등록 정리 |
| `_aioPageBus` | 481 | 페이지 이벤트 라우팅 허브 |
| ~~`_aioOnce`~~ / ~~`_aioGlobalRegistry`~~ | — | 둘 다 삭제됨(제품 호출자 0건; 2026-11-30 `grep` 0건) |
| `_aioFiniteNum` / `_aioSafeDiv` | 795 / 801 | NaN/Infinity/분모 0 통합 방어 |
| `_aioLRU` | 813 | score/ticker regex 등 용량 제한 캐시 |
| `getPageUXAudit` | 4836 | Page Focus Brief UX 감사 |
| `getStaticDataGovernanceAudit` | 11889 | 정적 데이터 거버넌스 감사 |
| `getAutoOpsReadiness` | 12467 | 운영 준비도 통합(evidence matrix/news/truth 포함) |
| `getAutoFreshnessPlan` | 13501 | 페이지별 자동 freshness 계획 |
| `chartDataGate` | 13789 | 차트 NaN/null 방어 |
| `safeLS` / `safeLSGet` / `safeLSGetSync` | 14224 / 14237 / 14250 | 암호화 localStorage |
| `calcTechnicalSnapshot` | 16987 | OHLCV 스냅샷 엔진 |
| `_calcRSILast`(Wilder) / `_calcRSISeries` / `_calcRSIDivergence` | 16586 / 16798 / 16822 | **Wilder식 RSI** — v51.91(P584/R265)에서 서버 `_rsi14`(fetch-data.mjs:695)도 Cutler식→Wilder식으로 단일화 완료(진단 C1 해소, 2026-07-06 재확인) |
| `_calcVCP` | 16716 | 클라이언트 VCP — `src/domain/technical/vcp.js` `_calcVCPServer`(생산자·브라우저 공용)에 위임 |
| `AIO_EVENT_RISK_CONTEXT` / `calcBlowoffTopChecklist` | 17193 / 17350 | event risk + blow-off top checklist |
| `calcDataQuality` / `calcAIInfraHeat` | 17513 / 17566 | 데이터품질·AI인프라열 (매도압력·포지션리스크는 v60.72 삭제) |
| `APP_VERSION` | 17670 | R1 버전 단일 소스 (`v51.90`) |
| `getDataPipelineAudit` | 18237 | source→transport→scheduler→store→analysis→render audit |
| `getOperationalHealth` | 18440 | 운영/SW/API/cache/freshness/pipeline 자체 진단 |
| **DATA_SNAPSHOT** | 18620 ~ 18898 | 시장 데이터 SSOT 리터럴. `/data-refresh` 수동 카테고리(ISM·AAII·KR 지표 등)의 저장소이기도 함 |
| `applyDataSnapshot` | 19600 | snapshot → DOM, 키별 오류 격리 |
| `_ldSafe` | 20047 | liveData + snapshot fallback |
| `getLiveCoverage` | 18108 | core live quote coverage |
| `destroyPageCharts` | 22841 | 페이지 이탈 차트 정리 |
| `showPage` | 23313 | SPA 페이지 전환 |
| `_calcPortfolioVaR` | 23704 | 보수적 historical VaR |

#### evidence-first 레이어 (`js/aio-core.js`, 21387~22687대 밀집)

| 항목 | line | 비고 |
|------|-----:|------|
| `recordCrossSourceQuote` | 20535 | source-family별 시세 기록(R196) |
| `getCrossSourceQuoteValidation` | 20573 | 교차 소스 불일치 검증 |
| `getDataTruthAudit` | 20798 | DataTruthGate 감사(R195) |
| `getMarketSituationReferenceSnapshot` | 21164 | 현재 시장 레짐 기준 스냅샷 |
| `collectCritical10MarketContentInventory` | 21189 | critical-10 가시 콘텐츠 전수 인벤토리 |
| `getCritical10ContentEvidenceMatrix` | `rg -n`으로 확인 | `buildEvidenceStore` 기반 현행 경로만 유지. v49.112 폐기 구현과 전용 status helper는 삭제. |
| `_buildContracts` | 21630 | 22페이지 계약 빌더 |
| `AIO_PAGE_CONTRACTS` | 21652 | window 노출(빌더 결과 캐시) |
| `applyPageContractCompatibility` | 21665 | 계약→호환 맵 파생 |
| `AIO_SOURCE_ADAPTER_REGISTRY` | 21778 | 소스 어댑터 레지스트리 |
| `AIO_TEXT_SURFACE_CONTRACTS` | 21845 | 텍스트 표면 계약(R204) |
| `applyTextSurfaceHygiene` / `getTextSurfaceAudit` | 21982 / 22012 | 텍스트 표면 위생 적용/감사 |
| `buildEvidenceStore` | 22133 | evidenceId 분류 스토어 |
| `getAllPageContentEvidenceMatrix` | 22352 | 22페이지 전체 증거 매트릭스(현행 단일 소스) |
| `getTradingDecisionInputEvidence` | 22452 | 트레이딩 결정 증거 게이트(R201) |
| `getTradingDecisionLogicAudit` | 22474 | 트레이딩 로직 감사 |
| `runEvidenceDeploymentGate` | 22609 | **배포 게이트 — 계약 기대값 기반 strict/warn 산출** |

> 뉴스 채점·제외·선별(`scoreItem` / `classifyTopic` / 키워드 목록 / `AIO_NEWS_SURFACE_CONTRACTS` / `buildNewsSurfaceModel` / `getNewsSurfaceAudit`)은 v59.42에 `src/domain/news/selection.js`(목록 `selection-keywords.js`, 단일 키워드 규칙 `keyword-match.js`)로 옮겼다. 창 이름은 `src/app/news-selection-entry-points.js`가 유지한다.

### `js/aio-data.js`

| 항목 | line | 비고 |
|------|-----:|------|
| **SCREENER_DB_META** / **SCREENER_DB** | 10 / 19 | 정적 스크리너 시드(881 심볼). 서버 `getScreenerSymbols()`가 이 파일을 정규식 파싱(진단 B6, 취약) |
| `DATA_APIS` | 2510 | API registry |
| `fetchFinnhubEarningsCalendar` | 3771 | 어닝 일정 |
| `fetchBreadthData` | 3860 | breadth 근사(AV movers + RSP/SPY 비율). MMFI/MMTW/MMFD %aboveMA는 선언만·실 fetch 미구현 |
| `REFRESH_SCHEDULE` | 4017 | 자동 갱신 스케줄 |
| `_runScheduledTask` | 4107 | task promise timeout |
| `getRefreshSchedulerAudit` | 4461 | 스케줄러 진단 |
| `runScheduledRefresh` | 4760 | 수동 강제 갱신 |
| `ensureFreshDataForUse` | 4906 | page/chat selective freshness preflight |
| `AIO_NEWS_SOURCES` | 3613 | 브라우저 텔레그램 채널 7곳(v59.42: RSS 78개 퇴역 — 뉴스는 서버 `scripts/lib/news-selection.mjs` NEWS_FEEDS) |
| `KNOWN_TICKERS` | 7577 | 티커 Set |
| `_aioGetCurrentHomeWeeklyNews` | 4939 | HOME 고정 뉴스 freshness filter |
| `computeNewsSentimentScore` / `computeNewsRiskSignals` | `src/app/score-entry-points.js` (v59.41) | 뉴스 감성/리스크 — js/aio-core.js의 computeTradingScore가 소비 |
| `fetchOneFeed` | 5095 | 단일 피드 fetch(텔레그램 rsshub 폴백만) |
| `fetchAllNews` | 5228 | 서버 뉴스 번들 적용(P1756) · 번들이 낡았을 때만 텔레그램 폴백 |
| `fetchLiveQuotes` | 13212 | live quote pipeline + core coverage guard + cross-source 기록 |
| `renderBriefingFeed` | 4994 | 브리핑 입력 무효화 신호만(렌더는 `src/ui/pages/news.js`) |
| `vixToPercentile` | 14286 | VIX percentile 로그 외삽 |
| `toggleSignalMode` | 16184 | signal UI mode state |
| ~~`_aioFactorWeights`~~ | 이동 (v59.40) | `src/app/trader-profiles.js`로 옮겼다. storage/profile 입력을 pure `factor-weights.v1`에 연결하는 호환 브릿지 |
| ~~`_aioComputeFactorRanks`~~ | 퇴역 (2026-10-17) | 같은 행을 두 번째로 랭킹하던 legacy wrapper. rank·factorScores는 native screener orchestrator가 canonical row에 싣는다 |
> P763 correction: deterministic factor-weight math moved to `src/domain/screener/factor-weights.js`; `_aioFactorWeights` now resolves compatibility inputs and bridges the pure result only.
| `computeFactorRanks` | `src/domain/screener/factor-ranks.js:105` | 순수 7팩터 랭킹: 섹터 z-score·winsorize·활성 factor·percentile rank. global/DOM/storage 접근 없음 |
| `runScreen` / `formatScreenResult` / `readScreenSentence` / `screenerInput` / `buildDiversifiedRecommendationRows` / `buildScreenerAiContext` | `src/ai/context/screener-query.js` | v60.41 채팅 스크리너 엔진: 구조화 조건(CUSTOM_CONDITIONS id·CAP_BUCKETS·섹터/테마/지수)을 스크리너 화면과 같은 조건 판독기(`src/domain/screener/condition-read.js`)로 실행. screen 도구(`src/ai/tools/market-tools.js`)가 채우고, 도구 없는 턴만 문장 경로(parseConditionText + 범위어). 분산 비교 표본(R211)은 별도. `src/app/chat-globals.js`가 `_aioRunScreen`·`_aioBuildScreenerAiContext`로 바인딩. 검사 `scripts/ci-chat-screen-tool-check.mjs` |
| `composeLeanPrompt` / `namedStockRows` | `src/ai/prompt/lean-prompt.js` | v60.42 모든 채팅 턴의 지시문: 역할 줄(범위·수치·판단 틀·행동·표현), 화면의 시장 판정·확정 종가, 질문에 나온 종목의 스크리너 행. `chatSendUnified`(src/ui/chat/panel.js)가 여기에 화면 주제, 질문으로 고른 도메인 블록(시나리오·판단 틀), 개인 턴, 대화 기억, 원칙·모드·출력 계약을 붙인다. 시세·기술 지표·재무·뉴스·통합 리서치는 미리 싣지 않고 도구(`src/ai/tools/`, 모든 턴에 제공)로 읽는다. 검사 `scripts/ci-chat-screen-tool-check.mjs`, 조립 fixture `scripts/fixtures/chat-prompt-assembly.mjs` |
| `rankSectorPeriod` / `sectorPeriodMode` / `themeMembersFor` / `themeItemLabel` / `usCloseSession` / `viewItems` | `src/data/selectors/theme-flow.js` | v60.41 테마 화면 섹터 막대(기간·순서·SPY 대비)와 테마 구성 종목의 한 주인. 테마 화면(`src/ui/pages/themes/sectors.js`·`rrg.js`·`theme-playbook-view.js`)과 채팅 money_flow 도구(`src/ai/tools/market-tools.js`, 섹터 순위 + 플레이북 단계 + 테마 구성 종목)가 같이 읽는다. 검사 `scripts/ci-chat-screen-tool-check.mjs` |

> 2026-07-21 재확인(직접 grep, ARX 재진입 세션): `_aioFactorWeights`/`_aioComputeFactorRanks` 좌표를 15871/15947(export
> 16082)으로 정정했다 — 이전 좌표(15829/15905, v50.60 이관)는 여러 세대에 걸쳐 재확인 없이 그대로 옮겨 다녀 자기모순
> 상태로 방치돼 있었다(`_context/ARCHITECTURE-REMEDIATION-HANDOFF-2026-07-19.md` RM-06 §0.1이 지목). **진단 C2 재평가(같은 날, Fable
> 어드바이저 교차검증)**: "라이브·서버 모델 불일치"라는 기존 서술 자체가 부정확했다 — fetch-data.mjs의 4팩터 서브셋 검증은
> v51.91/P586에서 이미 의도적으로 결정된 것이고(docstring에 사유 명시), 그 4개 가중치가 라이브 NEUTRAL 서브셋 재정규화값과
> 여전히 일치함을 직접 계산으로 확인했다 — 즉 "어느 산식이 정본인가"는 이미 답이 나와 있는 질문이며 새 제품 결정이 필요 없다.
> P759에서 `_aioComputeFactorRanks` 7팩터 계산 자체는 `src/domain/screener/factor-ranks.js`로 추출됐고 legacy wrapper는 projection만 남겼다. P760/ARX-10에서 native provider가 screener artifact와 identity universe를 결합하고 native orchestrator가 `computeFactorRanks`를 호출하도록 승격했으므로 native screener state의 rank는 더 이상 구조적으로 null이 아니다. `_aioFactorWeights` browser profile/regime dependency와 non-cut-over compatibility projection은 후속 retirement 범위로 남겼다.
> (Fable이 최초 커밋 전 상태로 계산했던 1차 정정을 다시 잡아냄 — 좌표 정정 작업은 코드 삭제 순서 이후에 마지막으로 재확인할 것).

### `js/aio-ui.js`

| 항목 | line | 비고 |
|------|-----:|------|
| `_aioGetKstDateParts` | 11 | KST 날짜 조각 (`AIO.getKstDateParts`) |
| `LLM_MODELS` | 113 | 모델 설정·쿼리 복잡도 |
| `updateQuotaBadge` | 290 | AI 쿼터 배지 |
| `ghPollOnce` | 458 | GitHub version polling (운영자 설정) |
| `_aioHashRouteId` (js/aio-core.js) | — | 첫 화면 id만; 주소 문법은 `src/platform/route-hash.js` `splitRouteHash`, 지식 라우트 문맥은 `knowledge-route-state.js` `syncKnowledgeRouteContext` |
| `toggleTheme` | 1357 | 테마 전환 |

> 2026-11-02 (roadmap 11, v59.59): 용어 사전 모달은 `src/ui/knowledge/glossary-modal.js`, 새로고침 진행 패널과 `globalRefresh`는 `src/ui/components/refresh-progress.js`로 옮겼다(둘 다 `src/app/legacy-screen-bridges.js`가 설치). 키보드 단축키와 ? 도움말 모달은 `src/ui/navigation/screen-shortcuts.js`(bootstrap 설치). 기존 표의 `LLM_BUDGET`·Institutional Technical Brief·`_renderFund*`·`AIO_PAGE_FUNDAMENTALS` 행은 이미 삭제된 코드였다. 줄 번호는 이 날짜 기준이며 다음 ±500줄 변화 때 재스캔한다.

`src/ui/pages/sentiment.js`가 sentiment 카드·상태·차트와 resource bag lifecycle을 소유한다. `js/aio-ui.js`에는 sentiment legacy renderer/init/chart registry를 두지 않는다.

### `src/ui/chat/panel.js`

| 항목 | line | 비고 |
|------|-----:|------|
| `CHAT_CONTEXTS` | 64 | AI persona/context |
| `_fetchTechnicalDataForChat` / `_aioTechnicalSymbolsForChat` | 2322 / 2400 | OHLCV 기술지표 주입 + 무티커 기술 질문 시장 대표 프록시 라우팅(R213) |
| `AIO_CHAT_SOURCE_REGISTRY` | 2479 | 채팅 데이터 출처 레지스트리 |
| `AIO_CHAT_PIPELINE_REGISTRY` | 2513 | AIO 전용 통합 답변 파이프라인 레지스트리 |
| `_fetchDeepCompareData` | 3081 | 심층 기업 비교 데이터 |
| `_classifyChatIntent` | 3672 | 의도 분류 |
| `_aioChatAnswerPolicy` | 3700 | 일반/스크리너/단순 종목/매매 판단 답변 정책 분리(R212) |
| `_buildAioIntegratedAnswerContext` | 3777 | 현재 시장+정량+정성+페이지 연결 계약(R214) |
| `_googleSearch` | 4208 | Google CSE fallback |


> 2026-11-02: `fundamentalSearch`는 `src/ui/components/fundamental-search.js`(`src/app/legacy-screen-bridges.js`가 설치)로 옮겼고, `_fmtNum`·`_renderFund*` alias는 aio-chat.js에 없다. `_renderFund*` 렌더러는 v59.51에 삭제됐고 기업 보고서는 `src/ui/pages/entity.js`가 그린다.

---

## 4. 빠른 작업 참조

| 작업 | 우선 파일/범위 |
|------|----------------|
| R1 버전 동기화 | `index.html` `<title>`·badge `id="app-version-badge"`, `js/aio-core.js` `APP_VERSION`, `version.json`, `sw.js` `SW_VERSION`, `CHANGELOG.md` + `index.html` 캐시버스터 `?v=` (반드시 `node scripts/bump-version.mjs <버전>`) |
| 매매 알고리즘 수정 | `src/app/score-entry-points.js` `computeTradingScore`(전역 설치), 모델 `src/domain/market/signal/trading-score.js` `computeTradingScoreModel` — **v51.98 Phase 3 A3로 모듈화됨**(§3 참조) |
| 배포 게이트/evidence 감사 | `js/aio-core.js` `getDeploymentGateAudit`, `js/aio-qa-audits.js` `runEvidenceDeploymentGate` |
| 데이터 진실성/교차소스 | `js/aio-qa-audits.js` `getDataTruthAudit`, `src/data/quality/quote-cross-source.js` `scheduleQuoteCrossSourceValidation` |
| DATA_SNAPSHOT 갱신 | `js/aio-core.js` `DATA_SNAPSHOT`·`applyDataSnapshot`, freshness/pipeline audit `js/aio-qa-audits.js` `auditAllFreshness`·`getDataPipelineAudit` |
| 뉴스 채점·제외·선별 | `src/domain/news/selection.js` (목록 `selection-keywords.js`, 규칙 `keyword-match.js`; 창 이름 `src/app/news-selection-entry-points.js`) — 수집·번역·티커는 `js/aio-data.js` |
| RSI/기술지표 (서버·클라 이중 구현, 공식은 v51.91에 단일화됨 — 진단 C1 해소) | `src/domain/screener/price-factors.js` `_rsi14`(Wilder) — 서버(`scripts/lib/factors.mjs`가 이 모듈을 가져옴)와 브라우저가 같은 모듈을 쓴다 |
| 팩터 랭킹/백테스트 (진단 C2 — 의도적 live 7팩터 vs server 4팩터 서브셋, P759 domain 추출 완료) | `src/domain/screener/factor-ranks.js` `computeFactorRanks`; 서버 `scripts/lib/factors.mjs` `backtestFactors`는 look-ahead/data-coverage 사유로 모멘텀/추세/저변동/kalman 4팩터만 사용 |
| 페이지 전환/init 가드 | `js/aio-core.js` `destroyPageCharts`·`showPage`, 각 page init 함수 |
| sentiment 차트 | `src/ui/pages/sentiment.js` |
| LLM 모델/쿼터 | `js/aio-ui.js` `LLM_MODELS`·`getModelConfig`·`getQuota`·`updateQuotaBadge`·`consumeLLMQuery` |
| Claude 채팅/웹검색/preflight | `src/ui/chat/panel.js` `chatSendUnified`·`_shouldUseClaudeWebSearch`·`_aioPrepareAIResearch` |
| 기업 분석 UI | `src/ui/pages/entity.js`, `src/ui/components/fundamental-search.js` |
| 포트폴리오 DOM | `index.html` `id="page-portfolio"` |
| browser unit tests (CI 헤드리스 상설화됨, Phase 2 B5 — `.github/workflows/ci.yml` `headless-tests` job, report-only) | `js/aio-tests.js`, 로더는 `js/aio-core.js` 내(`AIO.loadTests()`), CI 러너는 `scripts/ci-headless-tests.mjs` |
| glossary | `js/aio-glossary.js`(로더 `src/app/classic-loader.js` `loadGlossary`), `index.html` `id="glossary-modal"` |
| 데이터 파이프라인(서버) | `scripts/fetch-data.mjs` — Yahoo 1차 + 핵심 ETF 20종 한정 Twelve Data 2차 폴백(Phase 2 B1, `TWELVE_DATA_API_KEY` 필요, 지수/선물/FX/KR 확장은 미검증 스코프 제외; `scripts/producer/quotes.mjs` `collectVerifiedQuotes`), `scripts/producer/screener.mjs` `getScreenerUniverse()`는 `public-data/screener-universe.json`을 직접 읽음(Phase 2 B6, `scripts/sync-screener-universe.mjs`가 `js/aio-data.js`의 `SCREENER_DB`에서 생성·CI가 drift 검증 — 정규식 파싱 제거 완료. 클라 비동기 부팅 로드는 Phase 3 A2로 보류) |
| FRED_SERIES(서버) | `scripts/lib/macro-sources.mjs` `FRED_SERIES` — Phase 2 B2(v51.97)로 `housingStarts`(HOUST)/`retailSales`(RSAFS)/`usWageGrowth`(CES0500000003) 추가, `scripts/producer/fred.mjs` `fetchFred()`에 `scale`(단위 변환)·`mom_pct`(전월비%) kind 신설. `consConf`(Conf. Board)는 의도적 제외 — FRED 무료 시리즈 없음, UMCSENT(미시간대)와 혼동 금지(R274/P593). 한국 CPI(FRED 릴레이)는 보류(신선도 미검증 + KOSIS 직접경로 우위) |
| 매매점수 검증 하네스(Phase 3 C3, v52.2) | `scripts/backtest-trading-score.mjs`(신규) — `src/domain/market/signal/trading-score.js` `computeTradingScoreModel`을 가져와 `public-data/history.json`으로 매일 재구성 점수 vs forward 5/21일 SPX 수익률 계산, `public-data/score-backtest-history.json`에 날짜별 upsert 누적(`updateBacktestHistory` P586과 동일 패턴). `scripts/fetch-data.mjs` `main()`이 `updateHistory()` 뒤에 `scoreBacktestDue`일 때 `runTradingScoreBacktest`로 호출. **현재 표본 극히 작음**(fg 데이터 24/201일뿐이라 5일forward n=19·21일forward n=3, `statisticallyMeaningful: false`) — 재튜닝 근거 아님, 인프라만(P599 참조). |

---

## 5. 검증 메모

- **v51.90 재스캔 (2026-07-02, Sonnet 5 — Fable 5 진단 Phase 0 A6b)**: v50.60(2026-06-16) 이후 **60버전 미재스캔** 상태였음(자체 규칙 "±500줄 리팩토링 시 재스캔" 위반 확정 — 진단 A6b). 전체 grep 재실측. 22페이지 시작점 전부 이동(page-home 4044→5227, CSS 3693→4888줄 +1195). `getCritical10ContentEvidenceMatrix`가 `_deadV49112_`로 개명된 사실 반영. inline runtime을 8블록으로 정정(구 CODE-MAP은 2블록으로 과단순화).
- **v50.4 핵심 축(과거 이력, 유지)**: v49.108(DataTruthGate)→109(cross-source)→110~112(critical-10 surface/situation/matrix)→50.0(EvidenceStore+21페이지 계약)→50.1(trading gate)→50.2(news surface)→50.3(text surface)→50.4(정적 캘린더 분리). 배포 게이트는 `AIO.runEvidenceDeploymentGate({strict})` 단일 진입점.
- **알려진 데이터 획득 갭(미해결)**: B계층 breadth %aboveMA(`fetchBreadthData` MMFI/MMTW/MMFD 선언만·실 fetch 미구현). C계층 CPI/PCE/NFP/AAII/NAAIM/SKEW/MOVE는 fetch 함수 0건·`/data-refresh` 스킬(WebSearch) 수동 갱신 — `_context/FABLE-SYSTEM-DIAGNOSIS-2026-07-02.md` §4 B2 참조.
- **구조적 이슈 현황(2026-07-06 FABLE-ARCH-DIAGNOSIS 재확인, 진단 문서 자체가 스캔 시점 스냅샷임에 주의)**: (1) index.html 인라인 알고리즘↔모듈 역참조 — ✅ 해소(v51.98 Phase 3 A3, computeTradingScore 등 aio-core.js로 이관, §3 참조). (2) 서버·클라 RSI 공식 상이 — ✅ 해소(v51.91, 위 표 참조). (3) 백테스트(4팩터)≠라이브 랭킹(7팩터+레짐 가중) — ⬜ 미해소(진단 C2, 잔존). (4) js/aio-tests.js 900+ 테스트가 CI 미실행 — ⚠️ 부분 해소(`ci.yml`의 `headless-tests` job이 매 push 실행하나 `continue-on-error: true`로 report-only, deploy 게이트 미편입 — 진단 B5/E-1). 상세는 `_context/FABLE-ARCH-DIAGNOSIS-2026-07-06.md`(현행) 및 `_context/FABLE-SYSTEM-DIAGNOSIS-2026-07-02.md`(이전) 참조.
- `.claude/commands`와 `.claude/hooks`는 **2026-05-18(커밋 09d2200) 이후로 GitHub-tracked** — 구버전 CODE-MAP의 "GitHub-tracked checkout에는 없다" 서술은 stale였음(정정).
- 큰 구조 변경 뒤에는 이 파일의 line 번호를 반드시 재스캔한다. **다음 재스캔 트리거**: index.html 또는 js 모듈 어느 한 파일이라도 ±500줄 변경 시, 또는 3개월 경과 시(자동 staleness 방지).
- **2026-07-06 targeted correction (P626, `_context/FABLE-ARCH-DIAGNOSIS-2026-07-06.md` Phase 0-4)**: 이 파일 자체가 v51.90 스캔 기준으로 "미해결"이라 적어둔 진단 C1(RSI)이 실제로는 v51.91에 이미 해소됐음을 실측 확인(§3 표 2곳 + §5 구조적 이슈 목록 정정) — 진단 문서의 "미해결" 표기는 스캔 시점 스냅샷이며, 해소 커밋이 그 표기를 갱신하지 않으면 이렇게 낡는다는 실사례. **주의**: 이번 정정은 C1/C3 문구 3곳 + `fetchKrDynamicData`/orphan 5함수 삭제(index.html -296줄, §2/§3의 관련 line 번호는 미재확인) 타깃 수정만이며, 전체 재스캔이 아니다. 헤더의 `target_version: v51.90`은 실제 v52.19 대비 29버전 stale — ±500줄 트리거는 이번 삭제(-296줄) 단독으론 미충족하나 다음 대규모 변경 전 전체 재스캔 권장.
> **v53.8 (P727) 재스캔 완료**: v53.7의 KR 5페이지 통합과 v53.8의 fxbond 고아 렌더 경로 제거를 반영해 파일 크기, script/style 경계, 17-route DOM 시작점, 핵심 runtime anchor를 다시 측정했다. 세부 함수 line은 편집 전 `rg -n`으로 최종 확인한다.
>
> **P1129 정정 (2026-09-19)**: 위 "17-route"와 문서 다른 곳의 "22-route"는 둘 다 틀렸고 실제는 **20개**다. KR 5라우트가 v53.7에서 퇴역한 뒤에도 이 문서는 그 5개를 계속 라우트로 세고 있었고, `principles`/`masters`/`atlas` 3개는 어디에도 없었다. §1의 파일 크기 표도 실제 값과 500~2,500줄 어긋나 있었는데, `size_table_policy: historical-snapshot` 때문에 크기 검사가 꺼져 있어 드러나지 않았다. 지금은 §1이 크기를 적지 않고 `CURRENT-STATE.md`를 가리키며, 상한·래칫은 `ci-decomp-hotspot-check.mjs`가 7개 파일에 대해 강제한다.
> **v53.46 (P837 current packet)**: reference analysis protocols remain source-labelled as REFERENCE, SEC refresh rotates untried candidates before cooled-down retries, and fast-plane smoke distinguishes propagation/bootstrap from a real failure.
