# Legacy classic scripts inventory (js/ minus aio-core.js)

Worktree: `C:\Projects\AIO\.claude\worktrees\arch-entropy-20261129` at 61f789b64 (v60.73). Read-only survey, 2026-11-30.
Evidence tags: **read** (I read the lines), **grep** (search/count result), **guess** (inference not verified).
Caller counts come from a word-boundary count script over `src/**/*.js`, `js/*.js`, `index.html`, `scripts/**` (scratchpad `callers.mjs`); a count of 0 outside the file is the DEAD evidence.

## 0. Files and line counts (grep: `wc -l js/*`)

| File | Lines | Boot load | Pages artifact | SW |
|---|---:|---|---|---|
| js/aio-core.js | 13,834 | (out of scope) | | |
| js/aio-tests.js | 7,925 | never in prod; `AIO.loadTests()` (aio-core.js:2752) injects `<script>` | **excluded** (pages-deploy.yml:199 copies only 7 js files; ci-release-revision-check.mjs:97 asserts exclusion) | not cached; 404 in prod |
| js/aio-data.js | 6,219 | `<script defer>` index.html:4869 | yes | runtime cache-first for `?v=<version>` (sw.js:38-41); not precached |
| js/aio-qa-audits.js | 5,688 | lazy: `AIO.loadQaAudits()` (aio-core.js:2734); auto when `navigator.webdriver`, `?qa=1`/`?aioAudit=1`, or `localStorage.aio_audit_mode==='detailed'` (aio-core.js:2750); audit widget (aio-core.js:9275); `loadTests()` | **excluded** (same allowlist) | 404 in prod (scripts/live-user-journey.mjs:50 ignores that 404) |
| js/aio-workspace.js | 1,552 | `<script defer>` index.html:4865 (first) | yes | runtime ?v= |
| js/aio-kr-data.js | 1,380 | `<script defer>` index.html:4866 | yes | runtime ?v= |
| js/aio-ui.js | 1,053 | `<script defer>` index.html:4870 (last) | yes | runtime ?v= |
| js/aio-pages.js | 863 | `<script defer>` index.html:4867 | yes | runtime ?v= |
| js/aio-glossary.js | 424 | lazy: src/app/classic-loader.js:26-45 (pointer/focus intent, glossary/search open; immediately under webdriver) | yes | runtime ?v= |

Boot order is fixed by architecture/runtime-script-order.json (workspace -> kr-data -> pages -> core -> data -> ui), gated by scripts/ci-structural-check.mjs (read). sw.js precaches only `index.html`, version/public-config json and `src/app/bootstrap.js` (sw.js:29-35, read). Deploy minifies each classic file separately (pages-deploy.yml:230-233, read).

## 1. Totals by class

| File | OWNER | BRIDGE | DUPLICATE | DEAD | TEST/QA |
|---|---:|---:|---:|---:|---:|
| aio-data.js | 5,550 | 388 | 0 | 281 | 0 |
| aio-workspace.js | 1,385 | 135 | 11 | 21 | 0 |
| aio-kr-data.js | 1,380 | 0 | 0 | 0 | 0 |
| aio-ui.js | 970 | 55 | 28 | 0 | 0 |
| aio-pages.js | 641 | 196 | 0 | 26 | 0 |
| aio-glossary.js | 424 | 0 | 0 | 0 | 0 |
| aio-tests.js | 0 | 0 | 0 | 0 | 7,925 |
| aio-qa-audits.js | 0 | 0 | 0 | 0 | 5,688 |
| **Total (25,104)** | **10,350** | **774** | **39** | **328** | **13,613** |

Pattern (read, many places): the classic files are not mostly duplicates. The ESM side was built as pure pieces (renderers, stores, policies) that the classic controllers call through window names (`src/app/compatibility-globals.js`, `src/app/portfolio-screen-bridges.js`, `src/app/legacy-screen-bridges.js`), and ESM modules in turn call classic globals (`applyFredToUI`, `applyLiveQuotes`, `_aioFetchLiveQuotesOnce`, `fetchAllNews`, `_aioLoadServerTelegramDigest`). The dependency runs both ways.

## 2. aio-data.js (6,219)

| Lines | n | Purpose | Class | Evidence / target layer |
|---|---:|---|---|---|
| 1-15 | 15 | header, SCREENER_DB_META | OWNER | data |
| 16-1269 | 1,254 | SCREENER_DB identity universe literal | OWNER | data. SSOT: scripts/sync-screener-universe.mjs:19 says the JSON mirror `public-data/screener-universe.json` is generated FROM this source; scripts/fetch-telegram-digest.mjs:274 regex-reads this file. At runtime only a pre-publication fallback (src/data/screener-row-policy.js:13-15 `bundled-compat`) (read) |
| 1270-1293 | 24 | `_aioGetCanonicalScreenerRows` | BRIDGE | -> `AIO_ARCH.resolveScreenerRows` (src/data/screener-row-policy.js:25); 42 src refs (grep) |
| 1294-1541 | 248 | Telegram digest normalize/overlay/apply/load | OWNER | data. Loaded by src/data/server-data-loader.js:286 (read) |
| 1542-1812 | 271 | Telegram per-page feed renderer | DEAD (users) | `_aioInjectTelegramFeed` empties the container unless `body.aio-dev-mode` (1794-1797, read); public path never builds HTML |
| 1813-2119 | 307 | screener sort state + SCR_KEYWORD_ALIASES | OWNER | data; read by src/ai/context/screener-query.js:407, src/ui/pages/screener/page.js:63 (grep) |
| 2120-2217 | 98 | `_aioFetchYahooChartData` Yahoo v8 chart via fetchViaProxy | OWNER | data provider; only implementation (no v8 fetcher in src, grep). Callers: src/ui/components/home-index-strip.js:217, stock chart, backtest lab, compatibility-globals.js:224 |
| 2218-2264 | 47 | COUNTRY_FLAG (all ''), DATA_APIS, `fetchWithTimeout`, `_scrSignalLabel` | BRIDGE | fetchWithTimeout -> `window._aioPersonalProviderTransport` (2253-2255, read) |
| 2265-2325 | 61 | OHLCV normalize, `fetchOHLCVWithFallback` | OWNER | data; read by src/ai/context/technical-lines.js (grep) |
| 2326-2378 | 53 | FRED_SERIES registry | OWNER | data/contracts |
| 2379-2549 | 171 | `applyFredToUI` (data-snap writer) | OWNER | ui; called by src/data/server-data-loader.js:121 (grep) |
| 2550-2559 | 10 | `fetchBreadthData` | DEAD | body only checks screener breadth and returns (read); still scheduled (src/app/refresh-scheduler.js:241) |
| 2560-2762 | 203 | forceRefreshAllData, ensureFreshDataForUse, chat freshness audit/preflight | OWNER | app (refresh orchestration); src/ui/chat/panel.js:2131 calls `ensureFreshChatAnswerData` |
| 2763-2840 | 78 | SW version query + controller-change reload, snapshot meta, cleanupProxyCache | OWNER | platform; cleanupProxyCache called by src/app/boot-sequence.js (grep) |
| 2841-2882 | 42 | `_aioApplyNativeScreenerState` | BRIDGE | native screener state -> legacy META/breadth |
| 2883-2909 | 27 | official-references.json loader | OWNER | data |
| 2910-3012 | 103 | news summary + server news backstop -> newsCache | OWNER | data (live news path) |
| 3013-3088 | 76 | data.json poll timer, history.json loader, `_aioHistorySeries`, boot phase | OWNER | data |
| 3089-3128 | 40 | AIO_NEWS_SOURCES (6 TG feeds), pictograph strip, escHtml/escUrl | OWNER | platform (escHtml: 31 src refs, grep) |
| 3129-3367 | 239 | KNOWN_TICKERS, KR_TICKER_MAP | OWNER | data; handed to src/domain/news/article-tickers.js via `_aioNewsSymbolLists` (3718) |
| 3368-3719 | 352 | translation cache, getDisplayTitle/Summary/Tickers, news Korean insight | OWNER | domain/news; src/ui/pages/news.js:250,750 read by name |
| 3720-3800 | 81 | load-more, HOME_WEEKLY_NEWS (always []), market-analysis scope, `renderBriefingFeed` stub, getTimeAgo | BRIDGE | renderBriefingFeed only notifies native (3793-3797, read) |
| 3801-3994 | 194 | news fetch state, RSS `fetchOneFeed`, extractOriginalSource | OWNER | data (fallback). extractOriginalSource used by src/data/providers/telegram-direct.js:141 |
| 3995-4378 | 384 | `fetchAllNews` | OWNER | data; skipped while server bundle < 2 h old (4010-4014, read) |
| 4379-4574 | 196 | LIVE_SYMBOLS, fetchKrDynamicData, quote grouping | OWNER | data |
| 4575-4951 | 377 | `_aioFetchLiveQuotesOnce` (CoinGecko, Naver, Yahoo groups) | OWNER | data provider behind src/data/quote-demand.js:72 |
| 4952-5067 | 116 | quote cross-source validation | OWNER | data/quality |
| 5068-5127 | 60 | applyStaticFallbacks, hardcoded-fallback audit | OWNER | data |
| 5128-5393 | 266 | live sink helpers, `applyLiveDataToDom`, verify/repair bindings | OWNER | ui; src/ui/pages/analysis.js:87, refresh-scheduler.js:604,659 |
| 5394-5542 | 149 | atomic quote normalize/select, VIX badge | OWNER | data |
| 5543-6012 | 470 | `applyLiveQuotes` | OWNER | data (quote store) + ui (DOM); called by src/data/server-data-loader.js:212, quote-basis.js:96, bootstrap.js:155 |
| 6013-6025 | 13 | updateScreenerFromLiveData | OWNER | data |
| 6026-6056 | 31 | `_aioApplyScreenerBreadth` | BRIDGE | -> `_aioScreenerBreadth` (src/domain/market/breadth/screener-breadth.js) |
| 6057-6094 | 38 | toggleSignalMode | BRIDGE | -> AIO_ARCH.signalScoreMode |
| 6095-6164 | 70 | refreshHomeDashboard + page-bus subscriptions | BRIDGE | forwards to `_aioRenderMarketAnalysisSinks`, `_aioRenderHomeVix` |
| 6165-6219 | 55 | `_applyFearGreedScore` | BRIDGE | -> AIO_ARCH.ingestSentiment |

## 3. aio-workspace.js (1,552)

| Lines | n | Purpose | Class | Evidence / target |
|---|---:|---|---|---|
| 1-21 | 21 | header, `getApiKey(){return ''}` | DEAD | constant stub (20); callers get '' |
| 22-64 | 43 | 30 s loading-text watchdog | OWNER | ui |
| 65-381 | 317 | portfolio store, vault opt-out, assumptions, ledger/FX declarations | OWNER | storage (uses src/data/portfolio-ledger.js via `_pfPortfolioLedger`) |
| 382-465 | 84 | PIN lock/unlock/setup/reset | OWNER | storage |
| 466-623 | 158 | position entry/edit/remove form | OWNER | ui |
| 624-753 | 130 | confirm/prompt modals, clear all | OWNER | ui |
| 754-1014 | 261 | renderPortfolio, refresh prices/ledger perf/risk | OWNER | app controller calling src renderers (portfolio-screen-bridges.js:71-90, read) |
| 1015-1066 | 52 | runPortfolioBacktestLab (fetch 10y charts + KRW=X, call AIO.buildPortfolioBacktestLab) | OWNER | app (read) |
| 1067-1154 | 88 | journal, `_aioBuildPortfolioActionPrompt`, `_aioPortfolioAsk` | OWNER | ai |
| 1155-1199 | 45 | export/import backup | BRIDGE | -> `_pfPortfolioBackup` (src/data/portfolio-backup.js) |
| 1200-1221 | 22 | get/saveWatchlists, active id | BRIDGE | -> `window._aioWatchlistStore` (src/data/watchlist-store.js:75-85) (read) |
| 1222-1340 | 119 | watchlist create/rename/delete/switch/add/remove | OWNER | ui |
| 1341-1351 | 11 | showToast fallback | DUPLICATE | src/ui/behaviors/toast.js:14 (`_aioToast`) is used once loaded (1342, read) |
| 1352-1419 | 68 | watchlist view bridge, pfShownAtLoad | BRIDGE | -> `_aioRenderWatchlist` |
| 1420-1513 | 94 | chat history store, saveChatEntry | OWNER | storage (src/ui/chat/panel.js:2398, chat-sessions.js:91 wrap it) |
| 1514-1552 | 39 | `_getThemeNews` | OWNER | domain/news (used by aio-kr-data.js:568) |

## 4. aio-kr-data.js (1,380) - all OWNER

| Lines | n | Purpose | Target |
|---|---:|---|---|
| 1-127 | 127 | KR theme filters, move band, empty catalysts (48-50), quote-coverage eval, page-bus wiring | ui (catalyst stubs are DEAD but tiny) |
| 128-358 | 231 | initKoreaThemes, card renderer (#kr-theme-container exists, index.html:3580) | ui |
| 359-602 | 244 | perf bars (#kr-theme-perf-bars 3592), detail panel (#kr-theme-detail-panel 3605), deep analysis | ui |
| 603-825 | 223 | KR_STOCK_DB | data (30 src refs incl. src/data/providers/naver-kr.js:53) |
| 826-1059 | 234 | KR_THEME_MAP | data (27 src refs; scripts/build-scenario-state.mjs:52 parses source text) |
| 1060-1107 | 48 | runtime weights, krTickerToYahoo | domain |
| 1108-1224 | 117 | dynamicTickerLookup | domain (21 test refs) |
| 1225-1380 | 156 | KR themes analysis text (#kr-themes-analysis-text 3599) | ui |

## 5. aio-pages.js (863)

| Lines | n | Purpose | Class | Evidence / target |
|---|---:|---|---|---|
| 1-42 | 42 | signal mode state, initSignalDashboard | OWNER | app |
| 43-57 | 15 | refreshSignalDashboard | BRIDGE | only calls snapshot bindings + pulse (read) |
| 58-141 | 84 | updateMarketPulse (#market-pulse-bar, index.html:2891) + bus | OWNER | ui |
| 142-180 | 39 | fundamental init | BRIDGE | -> window.loadEarningsCalendar (src/ui/components/earnings-calendar.js) |
| 181-439 | 259 | RRG_SECTORS/SUBSECTORS, THEME_MAP, THEME_INDEX, ALL_RRG_ETFS | OWNER | data (THEME_MAP: 77 src refs; scripts/build-scenario-state.mjs:51 and producer/market-narrative.mjs:117 parse this file's source) |
| 440-522 | 83 | composite/theme perf, sector up-share | OWNER | domain |
| 523-589 | 67 | weekly sector Yahoo 5d fetch | OWNER | data; triggered on themes entry (843-845), result read by src/app/bootstrap.js:435 |
| 590-699 | 110 | showThemeDetail / closeThemeDetail | BRIDGE | dispatches aio:themeDetailShown to native panel |
| 700-805 | 106 | SUB_THEMES, KR_SUB_THEMES + indexes | OWNER | data (read by aio-core symbol lists 8275-8345) |
| 806-831 | 26 | KR_INSIGHT_MAP, THEME_INSIGHTS={}, KR_THEME_NARRATIVES={} | DEAD | frozen empty objects (822, 830); the map only keys into the empty narratives |
| 832-863 | 32 | themes page bus | BRIDGE | dispatches aio:themesViewChanged |

## 6. aio-ui.js (1,053)

| Lines | n | Purpose | Class | Evidence / target |
|---|---:|---|---|---|
| 1-32 | 32 | KST date parts | OWNER | platform (AIO.getKstDateParts export used only by tests) |
| 33-81 | 49 | DOMContentLoaded core init (version badge, snapshot, data engine start) | OWNER | app |
| 82-232 | 151 | LLM_MODELS, `_detectQueryComplexity`, getModelConfig, route readiness | OWNER | ai (src/ui/chat/panel.js:737,2262,2266 call them) |
| 233-373 | 141 | quota count, quota badge, key-status restore, date labels | OWNER | ui |
| 374-546 | 173 | GitHub raw version.json polling + update banner (#gh-repo-url 2750, #update-banner 2856) | OWNER | platform; idle unless a repo is saved |
| 547-574 | 28 | initFromHash | DUPLICATE | src/app/bootstrap.js:160 resolveInitialRoute also opens the hash route (index.html:2646 comment) |
| 575-766 | 192 | a11y DOM patching after load | OWNER | ui |
| 767-821 | 55 | page diagram renderer | BRIDGE | only calls refreshSignalDashboard |
| 822-937 | 116 | storage-key cleanup, loading watchdog, scroll-top | OWNER | ui |
| 938-957 | 20 | getNextBOK, a11y up/down indicators | OWNER | domain / ui |
| 958-991 | 34 | theme toggle/restore | OWNER | ui |
| 992-1029 | 38 | service-worker registration | OWNER | platform |
| 1030-1053 | 24 | unload timers, disclaimer hook, 30 s a11y timer | OWNER | app |

## 7. aio-glossary.js (424) - OWNER data

1-350 `GLOSSARY` literal (read by src/ui/knowledge/glossary-modal.js etc.); 351-424 `GLOSSARY_FIGURE_SOURCES` (src/ui/knowledge/glossary-bridge.js, scripts/ci-runtime-contract-check.mjs). Already lazy and never parsed at boot. Target: a data artifact or ESM data module.

## 8. aio-tests.js (7,925) - TEST/QA

- 1-115 harness (`_assert`, fixtures); 116-7671 test groups (G001-G111, 110 entries, registry 7673-7781, read); 7834-7925 `runGroupContractSelfTest`, `getTestGroupRegistry`, `runTests`, `getTestResults`.
- 1,037 `_assert*` calls (grep); 95 `.toString()` calls that assert on function source text (grep).

**Who runs it**
- No user-visible button. Console or `AIO.loadTests()` (aio-core.js:2752), which loads qa-audits, then the chat, then this file.
- CI: `scripts/ci-headless-tests.mjs` (Playwright, external network aborted) -> `AIO.loadTests()` -> `AIO.runTests()`. qa-pipeline group `browser-unit` (architecture/qa-pipeline.json:2487-2516), CI matrix `.github/workflows/ci.yml:193`. Skip list `_context/gate-baseline-skip-list.json` `knownFailures: []`, so every failure blocks (read).
- Static gates that read this file's text: ci-runtime-contract-check.mjs:43 (10 `/T\d+/.test(tests)` checks), ci-structural-check.mjs:22 (3), ci-data-pipeline-contract-check.mjs:405 (1), ci-semantic-review-check.mjs:19, ci-market-session-contract-check.mjs:21-62 (needs the T75 label), ci-qa-pipeline-contract-check.mjs:830-837 (group registry shape), ci-assertion-trace-check.mjs:87; exclusions in ci-control-char-check, ci-inline-style-ratchet, ci-architecture-contract-check:531/875, dead-code.mjs, prune-unreferenced-css (grep).

## 9. aio-qa-audits.js (5,688) - TEST/QA

Sections (heads, read): 1-774 AI SLO/golden/coverage/certification/governance audits; 775-988 ticker registry + theme composition; 989-1247 data-action, var-hoist, shell-asset audits; 1248-1941 chat/ticker/geo/quant/snapshot/page-purpose/staleness/weights/table audits; 1942-2020 a11y + dev-marker; 2021-2284 `getAutoOpsReadiness`; 2285-2911 page freshness/deep audits, declutter, content truth, XSS, KR mapping, lineage, external deps; 2912-3188 operator audit-widget renderer; 3189-3705 freshness/pipeline/static policy/critical-10/route IA; 3706-4075 TAM policy + sequential audit registry data; 4076-4669 P1329 QA-only callables moved from core; 4670-5688 v59.70 moved audits (incl. 5547 `getElementLineageInventory`, 5681 `getCritical10HumanSurfaceAudit`).

**Who runs it**
- Every Playwright session (webdriver auto-load), `?qa=1`, detailed audit mode, the operator audit widget (aio-core.js:9272-9277, with a fallback message when the bundle is missing), and loadTests.
- Browser gate that calls it directly: scripts/ci-critical10-human-surface-check.mjs:50 (qa-pipeline.json:2915). Most of its 109 top-level functions are called only from aio-tests.js (callers.mjs counts).
- Production code calls it under a `typeof` guard, so in production those calls return null: src/app/refresh-scheduler.js:603,621,629,729; src/data/public-readiness.js:71; js/aio-data.js:2575 (grep).
- Static gates concatenate its source with aio-core.js and regex it: 15 scripts use `read('js/aio-core.js') + read('js/aio-qa-audits.js')` (ci-runtime-contract, ci-architecture-contract, ci-ai-*, ci-data-pipeline, ci-structural, ...) (grep). ci-qa-surface-boundary-check.mjs:33-35 requires five named audits to stay here.
- Possibly unused inside QA (0 refs in tests/scripts/other js): getNumericGuidelineAudit (754), getShellAssetIntegrityAudit (1178), assertAnalysisFrameworkCoverage (1288), getOperationalDataContractAudit (3450), getStaticContentLifecycleAudit/getNamedEntityAudit (5219/5238, 1 other-js ref each). Not verified whether they are reached through the named-audit registry (`_aioRunNamedAuditForPage` 2422) (guess).

**Q3: could they leave the shipped app without losing a check?**
They already are out of it: neither file is in the Pages artifact and the SW never caches them. What they still cost the shipped app is the loader and the guarded call sites. Deleting them from the repo **would** lose checks:
- the ~1,037 behavioural assertions in browser-unit, the only CI that exercises the classic window runtime end to end;
- the 14+ static checks that look for T-ids or audit source text;
- ci-critical10-human-surface-check.
Overlap with node gates is partial. ci-esm-core-unit-check.mjs, ci-quant-reference-check.mjs and ci-review-integrity-unit-check.mjs cover the src statistics that G001-G007 exercise (grep `calcDailyReturns`). The 95 `.toString()` source assertions and the window-global integration tests have no node twin (guess, based on the shapes I read). The tests and audits have to be moved to ESM gates first.

## 10. aio-data.js fetch paths: live vs superseded

| Path | Status | Feeds |
|---|---|---|
| `_aioFetchLiveQuotesOnce` 4586 (CoinGecko direct then CF Worker, Naver KR, Yahoo groups) | **LIVE**: the only provider fetch behind src/data/quote-demand.js:72-82 `fetchLiveQuotes` | every price on 홈, 시장 (charts/macro/fxbond), 테마, 종목, 포트폴리오, 스크리너 live columns; scheduler `quotes` (refresh-scheduler.js:239) |
| `applyLiveQuotes` 5543 | **LIVE** sink, also fed by data.json quotes (server-data-loader.js:211) | `_liveData`, DATA_SNAPSHOT, data-live-price / data-snap DOM |
| `_aioFetchYahooChartData` 2130 | **LIVE**, only implementation | 홈 index strip (home-index-strip.js:217), 종목 chart, 포트폴리오 backtest lab + KRW=X, technical engine, OHLCV fallback (technical-lines.js) |
| `_aioLoadServerTelegramDigest` 1517 (telegram-digest.json) | **LIVE**, invoked by src/data/server-data-loader.js:286 | 뉴스 channel facts, screener memo overlay |
| `_aioLoadHistory` 3040 (history.json, uses src boot prefetch) | **LIVE** | VIX badge, KR previous-close basis, history series readers; 30-min reload 3020-3030 |
| `_aioLoadOfficialReferences` 2895 | **LIVE** after each data.json apply | 매크로 한국 official references (BOK rate, KR CPI) |
| `_aioApplyNewsBackstop` 2928 (data.json news bundle) | **LIVE**, the production news path | 뉴스 / briefing (market-news page entry 6133) |
| `fetchAllNews` 3995 + `fetchOneFeed` 3864 (6 TG feeds via rsshub/proxies, rss2json) | **Fallback**: returns early while the server bundle is < 2 h old (4010-4014). The comment there says it always failed in production | 뉴스 only when the bundle is stale |
| `fetchKrDynamicData` 4571 -> Naver (src/data/providers/naver-kr.js) | LIVE wrapper | 테마 한국 cards, 매크로 entry (aio-kr-data.js:116) |
| `fetchBreadthData` 2551 | **DEAD** no-op | none (breadth comes from screener.json / native) |
| `data.json` itself | superseded: owned by src/data/server-data-loader.js (`_aioLoadServerData`) | n/a |
| FRED live, BOK/KOSIS, put/call, option chains, IDB news cache | already retired or moved to src (comments 2374-2377, 2840, 6212) (read) | n/a |

Outside aio-data: aio-pages.js:538-588 weekly sector Yahoo 5d fetch, **LIVE** on 테마 entry (1주 view via bootstrap.js:435).

## 11. Obstacles to removal

1. **The source files are data SSOT for producers and gates.** SCREENER_DB in aio-data.js generates public-data/screener-universe.json (sync-screener-universe.mjs:19). THEME_MAP (aio-pages.js) and KR_THEME_MAP (aio-kr-data.js) are parsed as source text by scripts/build-scenario-state.mjs:51-52 and scripts/producer/market-narrative.mjs:117. fetch-telegram-digest.mjs:274 regex-reads aio-data.js. 62 scripts name these files. The catalogs must become JSON or ESM data first, and every reader must be repointed.
2. **The dependency runs both ways.** ESM calls classic globals (`applyFredToUI`, `applyLiveQuotes`, `_aioFetchLiveQuotesOnce`, `fetchAllNews`, `_aioLoadServerTelegramDigest`, `renderPortfolio`, `refreshPortfolioRisk`), and classic controllers call ESM through window. 30+ src files read `KR_STOCK_DB`, `THEME_MAP` and `SCREENER_DB` off `window`. index.html wires `data-action` names (filterKrThemes, addToWatchlist, _aioAddFxLeg, toggleTheme, ...) to classic functions. Boot order is pinned (runtime-script-order.json). Removal is a per-subsystem move of the controller into src/app plus the window contract, not a file deletion.
3. **The test harness is classic.** aio-tests.js (1,037 assertions, 95 of them on source text) and aio-qa-audits.js run only as window scripts. 15+ static gates concatenate and regex the classic sources (`core + qa-audits`, `/T\d+/.test(tests)`). Moving code to ESM breaks them, either by failing or by silently passing against stale text. The checks need ESM or node equivalents before or alongside each move.

Smaller items found: COUNTRY_FLAG holds only empty strings (aio-data.js:2229); HOME_WEEKLY_NEWS is always `[]` (3728) yet still read by refresh-scheduler.js:385; `getApiKey` is a constant '' stub (aio-workspace.js:20).
