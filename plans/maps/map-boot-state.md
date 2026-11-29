# AIO dual runtime: boot, screen, shared-state and storage maps

Worktree: `C:\Projects\AIO\.claude\worktrees\arch-entropy-20261129` (HEAD 61f789b64, v60.73). Read-only survey, 2026-11-30.
Evidence tags: **read** (I read the code), **grep** (pattern scan, counts approximate), **ran** (command output), **guess** (inference, not verified).

---

## A. Boot sequence

### A1. Document order (index.html, 5,021 lines) — read

| # | Line | Kind | What it does | Before first paint? |
|---|------|------|--------------|---------------------|
| 1 | 5 | CSP meta | `script-src 'self'` + 9 sha256 hashes (8 inline scripts exist), `style-src 'unsafe-inline'`. Any inline-script edit needs a new hash. (ran: 9 hashes) | yes |
| 2 | 7 | `<link rel=preload as=style>` responsive.css | | yes |
| 3 | 8 | inline script, 504 B | `window.__aioBootPrefetch`: starts `fetch(data.json?t=<minute>)` and `fetch(history.json)` (priority high); consumed once by `src/data/boot-prefetch.js` (`takeBootPrefetch`). | yes (fetch only) |
| 4 | 37 | inline script, 512 B | Adds the Pretendard CSS link unless saveData/2g/3g; starts `window._aioTodayVerdict = fetch(today-verdict.json)`. | yes |
| 5 | 38–2601 | inline `<style>`, 168,175 B | `@layer legacy` shell CSS (the whole pre-soft-ui shell). Render-blocking. | yes |
| 6 | 2602 | `<link rel=stylesheet>` `src/ui/styles/responsive.css` | Render-blocking. | yes |
| 7 | 2604 | inline script, 173 B | Reads `localStorage.aio_theme`, adds `body.dark-theme`. | yes |
| 8 | 2613–2678 | inline script, 3,939 B | Boot loader overlay (`window.AIO_BOOT`), closes at DOMContentLoaded+2rAF, `aio:liveDataReceived`, or 3 s. Installs a capturing click handler that holds `[data-action]` taps until `window._aioCoreDispatch` exists; `showPage` taps write the hash immediately; held taps replay after DOMContentLoaded. Exposes `window._aioHoldTap`. | yes |
| 9 | 2887 | inline script, 833 B | `window._aioMountDisclaimer` + mounts the first-visit disclaimer unless `aio_disclaimer_ack_v1==='1'`. | yes |
| 10 | 2914 | inline script, 198 B | Sets `#aio-hub-tabs[data-pending]` (CLS hold) for non-hub routes. | yes |
| 11 | 3019 | inline script, 1,378 B | When `_aioTodayVerdict` resolves, paints the home hero (`#home-hero-total`, `#regime-overall`, counts, date label) from today-verdict.json if under 5 days old. This is the static first verdict paint. | async, usually before modules |
| 12 | 3124–3145 | inline script, 1,919 B | `window._aioRenderBriefingDateLine` + immediate call (briefing date line). | yes |
| 13 | 4834 | `<script async>` DOMPurify 3.4.16 (jsDelivr, SRI) | Whenever it lands. | n/a |
| 14 | 4835–4857 | inline script, 1,781 B | `window._aioEnsureChartLibrary('lwc')`: lightweight-charts 4.2.0 (unpkg, SRI) on demand; prefetches when hash is `#charts`/`#technical`. | yes |
| 15 | 4865 | `defer` `js/aio-workspace.js?v=60.73` | Must run first (R622): user state, portfolio/vault shell, watchlist CRUD, confirm modal, chat history (`saveChatEntry`). | no (deferred) |
| 16 | 4866 | `defer` `js/aio-kr-data.js` | KR themes/sectors, KR quote seeding into `_liveData`. | no |
| 17 | 4867 | `defer` `js/aio-pages.js` | Page renderers kept: theme detail, signal dashboard timer, sector weekly cache. | no |
| 18 | 4868 | `defer` `js/aio-core.js` (13,834 lines) | `data-action` click delegation (`window[action]`, line 1626–1701, sets `_aioCoreDispatch`), `showPage`/`showTicker`, `AIO.state`, `_aioSetLiveData`, `applyDataSnapshot`, vault `safeLS`, `tryAcquireAIQuota`, ~194 `AIO.*` members. | no |
| 19 | 4869 | `defer` `js/aio-data.js` | `applyLiveQuotes`, server data meta, news fetch (`newsCache`, `isFetching`), history load, `[data-live-price]` painters. | no |
| 20 | 4870 | `defer` `js/aio-ui.js` | DOMContentLoaded handlers (see A2), SW registration on `load`. | no |
| 21 | 4966–5008 | inline `<style>`, 5,228 B | AI side panel CSS. | yes (render-blocking but late in body) |
| 22 | 5018 | `<script type=module src=./src/app/bootstrap.js>` | ESM entry. Module scripts run after all earlier defer scripts, in document order. | no |

Inline blocks total: 8 scripts (11,237 B) + 2 styles (173,403 B). (ran: node parse of index.html)

### A2. Execution order after parsing — read (+ HTML-spec guess where noted)

1. The six classic defer scripts run in order (workspace, kr-data, pages, core, data, ui). Their top-level code defines ~650 top-level functions/vars (grep: 362 `function`, 116 `var`, 49 top-level `let/const`) and registers DOMContentLoaded handlers. aio-core installs the `data-action` delegate.
2. `src/app/bootstrap.js` evaluates. At module top level (`typeof window !== 'undefined'`):
   - `installCompatibilityGlobals(window)` (`src/app/compatibility-globals.js:67`): vault crypto, proxy transport, Naver US/KR and Telegram collectors, IDB news cache, news selection, refresh scheduler (needs aio-data fetchers), server-data loader, public readiness, **boot sequence** (`initV20DataEngine`, `src/app/boot-sequence.js`), trader profiles, score entry points, **validation stores** (`PriceStore`, `MacroStore`, `SnapshotStore`), API health, freshness engine, status surfaces, ~67 window assignments, glossary loader, lazy `legacy-screen-bridges.js` import.
   - `installChatLoader(...)` (AI panel lazy).
3. `boot()` (bootstrap.js:1262–1275): readyState is `interactive` when a module runs after parsing (guess, HTML spec), so it runs immediately: `createAIOArchitecture` (store, providers, orchestrators, 20 lazy route modules, `createLifecycleRouter`) then `start()`:
   - sync: interpretation store, color theme, load-failure notice, deletes retired `aio_*_key` entries, connection/ask panels, responsive shell, `syncSentimentProjection()`, `syncAnalysis.sync()`, event wiring, `installLayers`, lazy `after-boot.js`, page views, hub tabs, scroll memory, shell overlays, shortcuts, `router.start()` + initial `transition()`, `legacy.installNavigation(router)` (wraps classic `showPage`), snapshot load (waits up to 3 s for public-config).
   - deferred 2,300 ms then one task per tick: news, themes, entity (only if a ticker/fundamental route seen), portfolio, screener (after the critical-data gate).
4. DOMContentLoaded (classic handlers, order of registration):
   - `js/aio-ui.js:35` handler #1: `AIO._bindCore()`, translation cache restore, storage probe (`_ls_test`), `applyStaticFallbacks()`, `applyDataSnapshot()` (seeds `_liveData` from `DATA_SNAPSHOT`), `fetchAllNews` at 3 s, **`initV20DataEngine()`**: `_aioLoadServerData()` (data.json), 30-min polling, `_aioLoadHistory()`, operator note, IDB news, quotes at 2.5 s (waits on `__AIO_ARCH_RUNTIME__.ready` up to 8 s), breadth at 5 s, news at 8 s, `startDataScheduler()` at 15 s, health log at 20 s.
   - aio-ui #2 (keys/quota), #3 (GitHub polling), plus handlers in aio-core (1703, 1820, 2048, 4828, 8552, 9629, 13335), aio-pages (131, 163, 837), aio-kr-data (113), aio-workspace (1367, 1386). Boot loader closes; held taps replay.
5. `window.load`: `js/aio-ui.js:997–1028` registers `./sw.js` (`updateViaCache:'none'`) unless `aio_sw_disabled==='1'`.

First paint = static HTML + inline CSS + responsive.css + the inline verdict/date scripts, under the boot-loader overlay; no classic or module code runs before it (read; run-5 comments in index.html say the same).

### A3. Boot budget gate — ran `node scripts/ci-boot-bundle-budget-check.mjs`

The gate bundles `src/` with esbuild exactly as the Pages deploy does (`scripts/lib/pages-bundle-config.mjs`, entry `app/bootstrap`, splitting on) and measures the statically reachable boot module set; separately it minifies each classic boot script (`CLASSIC_BOOT_SCRIPTS` = the 6 defer scripts; `aio-glossary.js` is on-demand). Budgets live in `architecture/boot-budget.json`.

| Set | Measured raw / gzip | Budget raw / gzip | Headroom raw / gzip | Owner ceiling |
|-----|---------------------|-------------------|---------------------|---------------|
| Boot ESM module set (94 files) | 1,351,703 / 512,086 | 1,356,000 / 513,000 | **4,297 / 914** | 1,581,500 / 589,700 |
| Classic boot scripts (6, minified) | 944,590 / 307,937 | 968,000 / 316,500 (target 960,000 raw) | 23,410 / 8,563 | — |

Classic per file (raw/gzip): aio-core 497,444/163,940; aio-data 259,000/79,131; aio-workspace 57,742/18,241; aio-kr-data 53,513/18,754; aio-pages 51,414/18,134; aio-ui 25,477/9,737.
Not measured by the gate: the two inline `<style>` blocks (173 KB raw) and inline scripts; `src/ui/chat/panel.js` and `js/aio-glossary.js` (post-boot). Migration consequence: moving classic code into ESM boot modules spends ESM headroom (only ~4.3 KB raw / 0.9 KB gzip) unless the same bytes leave the classic set or are made lazy; the budget note forbids raising without a written reason.

---

## B. Screen ownership

### B1. Registry vs. code

`architecture/route-owners.json` (read/ran): 20 routes, all `lifecycleOwner/rendererOwner/dataOwner = native`; chart native 15 (5 n/a); narrative native only on sentiment, charts, macro, fxbond, theme-detail; `narrativeOwner: legacy` on home, signal, breadth, briefing, fundamental, themes, portfolio, ticker, market-news, screener, technical. Every route loads its module by `route-dynamic-import` (technical is a derived view of charts).

What the registry does not show (read):
- **Navigation is hybrid on every route.** Classic `showPage` (`js/aio-core.js:13620`) toggles `.page.active`, nav state, history push/replace, title, focus, `PAGES[id].init`, fires `aio:pageShown`; `src/legacy/compatibility-facade.js:245–286` wraps it as `architectureShowPage`, which calls the classic function first, then `router.transition()`. `showTicker` (`js/aio-core.js:13799`) is classic and is called back by `src/app/router.js:237`.
- **All page DOM is static in index.html** (20 `#page-*` sections); native modules fill it.

DOM-id writer scan (grep: ids inside each `#page-*` section referenced by `getElementById`/`querySelector('#…')` in classic files vs `src/`):

| Route | ids | ref by classic | ref by src | classic-only | Classic parts (file) |
|-------|-----|----|----|----|----|
| home | 38 | 2 | 25 | 1 | `#llm-quota` (aio-ui, dev-mode only); 12 `[data-live-price]` cells painted by `js/aio-data.js:5257/5332` |
| signal | 34 | 1 | 19 | 0 | — |
| breadth, sentiment, briefing, macro, ticker, screener, principles, masters, atlas, technical, theme-detail | — | 0 | all | 0 | native only (screener 107 ids, briefing 43) |
| charts | 23 | 1 | 12 | 0 | shared id with aio-data |
| fxbond | 21 | 0 | 11 | 0 | 8 `[data-live-price]` cells (aio-data painter; native market.js fences them) |
| fundamental | 16 | 1 | 13 | 0 | — |
| **themes** | 54 | 10 | 41 | 6 | **KR themes block** by `js/aio-kr-data.js` (`kr-theme-container`, `kr-theme-perf-bars`, `kr-themes-analysis-text`, `kr-theme-detail-content`, `filterKrThemes/filterKrSector`); `theme-detail-legacy-content` by `js/aio-pages.js showThemeDetail` |
| **portfolio** | 133 | 29 | 44 | 25 | **lock screen, PIN, entry form, import, assumptions inputs** by `js/aio-workspace.js` (17) and `js/aio-core.js` (12) |
| market-news | 39 | 3 | 19 | 3 | `news-stale-banner`, `news-stale-age`, `last-fetch-time` (aio-data, aio-ui) |
| shell (outside pages) | 47 | 20 | 8 | 18 | topbar live badge/quote ts, theme toggle, breadcrumb, GH sync, audit widget (aio-ui, aio-core, aio-pages); confirm modal (aio-workspace), scroll-top, version badge (these sit after `#page-guide` in the DOM, so the raw scan files them under guide) |

Summary: 14 routes rendered by `src/ui` alone; 4 by both (themes, portfolio, market-news, home/fxbond quote cells); 0 by classic alone; navigation, ticker selection, the data-action dispatcher and shell chrome are classic on all 20.

### B2. Inline handlers — grep

- `on*=` attributes: **0** in index.html, **0** in `src/ui` templates, 0 in classic templates (two hits in aio-core are comments). CSP forbids them.
- The equivalent is `data-action="<global>"` (+ `data-on-change`, `data-on-enter`, `data-close-on-outside`) dispatched by `js/aio-core.js:1645` as `window[action](args)`. Every such attribute is a dependency on a `window` function.
  - index.html: 133 (`data-action` 115, `data-on-change` 13, `data-on-enter` 4, `data-close-on-outside` 1).
  - `src/ui` template strings: 37 literal (28 distinct globals).
  - classic templates (6 boot files + glossary): 16 literal.
  - Templates that build the action name from a variable are not counted.

### B3. 20 most-referenced handler globals (index.html + src/ui + classic) and definition site — grep

| # | Global | Refs | Defined at |
|---|--------|------|-----------|
| 1 | showPage | 31 | `js/aio-core.js:13620` (+ wrapped by `src/legacy/compatibility-facade.js:286`) |
| 2 | showTicker | 8 | `js/aio-core.js:13799` |
| 3 | _aioOpenCommandSearch | 5 | `src/app/compatibility-globals.js:354`, replaced by `src/ui/navigation/command-search.js:447` |
| 4 | filterKrThemes | 5 | `js/aio-kr-data.js:27` |
| 5 | filterKrSector | 5 | `js/aio-kr-data.js:90` |
| 6 | _aioSavePortfolioAssumption | 5 | `js/aio-core.js:8585` |
| 7 | _aioGuideJump | 4 | **no global**: `src/ui/pages/guide.js:140` listens itself; the classic dispatcher logs `missing` |
| 8 | chatFromChip | 4 | `src/ui/chat/panel.js:1584` (exported via `Object.assign(window,…)` at 2533) |
| 9 | _aioEarnCalWeekShift | 4 | `src/app/legacy-screen-bridges.js:96` |
| 10 | showThemeDetail | 3 | `js/aio-pages.js:595` |
| 11 | setRRGView | 3 | `src/app/legacy-screen-bridges.js:27` → `src/ui/components/rrg-view.js:6` |
| 12 | addToWatchlist | 3 | `js/aio-workspace.js:1288` |
| 13 | openGlossary | 3 | stub `src/app/compatibility-globals.js:339`, real `src/ui/knowledge/glossary-modal.js:197` |
| 14 | _aioNextSiblingToggle | 3 | `js/aio-core.js:2957` |
| 15 | unlockPortfolio | 3 | `js/aio-workspace.js:391` |
| 16 | _aioCloseGlossary | 3 | `src/ui/knowledge/glossary-modal.js:202` |
| 17 | toggleAIPanel | 2 | `src/ui/chat/panel.js:1646` |
| 18 | aioOpenMarketChart | 2 | `src/app/bootstrap.js:991` |
| 19 | _aioSaveCashBalance | 2 | `src/app/compatibility-globals.js:306` |
| 20 | chatSendUnified / closeConfirmModal / toggleTheme / closeKbdHelp / _aioTooltipToggle (2 each) | 2 | `src/ui/chat/panel.js:1860` / `js/aio-workspace.js:677` / `js/aio-ui.js:963` / `src/ui/navigation/screen-shortcuts.js:132` / `js/aio-core.js:2060` |

Split of the top 20: 10 classic-defined, 10 src-defined (several only after a lazy module loads: panel, glossary modal, command search, legacy bridges); those reach the user only through the inline tap-holder (`_aioHoldTap`) when clicked early.

---

## C. Shared-state ownership

Scan method (grep, node regex over `js/aio-{workspace,kr-data,pages,core,data,ui,glossary}.js`, all `src/**/*.js`, inline index.html scripts): writes are `window|root|globalThis|rootRef|runtimeRoot .X =|||=|??=`, `Object.assign(window,{…})`, `Object.defineProperty(window,'X')`, and bare writes to classic top-level names; member writes (`window._liveData[sym] = …`) were grepped separately. Totals: classic assigns 303 distinct window names, src assigns 472 (99 src files), 19 names are assigned on both sides; 42 names are written from 2+ files.

Note on bare globals: classic top-level `let/const` (49 of them, e.g. `let isFetching`, `let newsCache`, `let prevPage`, `const LIVE_SYMBOLS`) are global lexical bindings, not `window` properties. A module sees them only by bare name (`src/app/boot-sequence.js:32` does `newsCache = cached`), and `window.X` reads/writes hit a different slot (`LIVE_SYMBOLS` is copied to `window.LIVE_SYMBOLS` at `js/aio-data.js:4565`; `prevPage` has a defineProperty shim at `js/aio-core.js:13373`).

### C1. Multi-writer values (worst first)

Reader counts are occurrences of the bare name (grep, approximate, minus writes).

| Name | Holds | Writers (file:line) | Readers js / src | Proposed single owner |
|------|-------|--------------------|-----------------|---------------|
| `_liveData` (+ entries) | per-symbol quote record (price, pct, source, ts, allowedUse, basis, observedAt…) | `js/aio-core.js:9732-9733` (`_aioSetLiveData`), `js/aio-core.js:11146-11153` (`applyDataSnapshot` seed), `js/aio-data.js:5545-5813` (`applyLiveQuotes`, ~20 field writes), `js/aio-kr-data.js:1145-1146, 1191-1192`, `js/aio-workspace.js:843`, `src/data/quality/validation-stores.js:80-81` (`PriceStore.set`), `src/data/entity-summary.js:84-89`; indirectly `src/legacy/market-snapshot-bridge.js:24` via `_aioSetLiveData` | ~123 / ~55 | `PriceStore` in `src/data/quality/validation-stores.js` (already the gated writer; aio-core comment 13426 says the 9 direct paths were meant to move to it) |
| `_dataSource` (+ entries) | per-symbol provenance | `js/aio-core.js:9756, 11113`, `js/aio-data.js:5549`, `src/data/quality/validation-stores.js:106` | ~27 / ~2 | same PriceStore |
| `_quoteTimestamps` | per-symbol quote ts | `js/aio-data.js:5546`, `src/data/quality/validation-stores.js:103-105` | 5 / 6 | same PriceStore |
| `_aioChartRequest` | one-shot "open this symbol in 기술적 분석" mailbox | `js/aio-core.js:1883`, `src/app/bootstrap.js:993`, `src/app/router.js:255`, `src/ui/components/stock-chart.js:672,688`, `src/ui/pages/charts.js:209-210`, `src/ui/pages/screener/inspector.js:610` | 1 / 5 | `src/ui/components/stock-chart.js` (`openMarketChart` as the only setter) or a router `chartSymbol` param |
| `_currentTickerId` | AI-context entity symbol | `js/aio-core.js:13652, 13815` (`showPage`/`showTicker`), `src/app/router.js:244`, `src/ui/components/fundamental-search.js:15` | 2 / 32 | `src/data/stock-subject-store.js` (already holds `aio_stock_subject`) driven by router commits |
| `AIO.state._currentTickerSym` | company loaded on the 요약 screen (comment at aio-core 13810: can differ from `_currentTickerId`) | `js/aio-core.js:13653, 13812`; read by `src/app/router.js:232` | 4 / 1 | merge into the same subject store (two symbols for "current stock" today) |
| `_currentTickerName` | display name | `js/aio-core.js:13816`, `src/ui/components/fundamental-search.js:16` | 0 / 7 | same subject store |
| `showPage` | navigation function | `js/aio-core.js:13744`, `src/legacy/compatibility-facade.js:286, 303` (wrap/restore) | 30 / 96 | `src/app/router.js` (typed navigate) |
| `_serverDataMeta` | data.json meta (revisions, rotation history, snapshot revision) | `js/aio-data.js:2902`, `src/data/server-data-loader.js:113, 172` | 23 / 75 | `src/data/server-data-loader.js` |
| `_fredData` | FRED series from data.json | `src/data/server-data-loader.js:112`, `src/data/quality/validation-stores.js:211` | 3 / 8 | server-data-loader |
| `newsCache` (bare `let`, aio-data:3816) + `window._allNewsItems` | current news list | `js/aio-data.js:2980-2981, 4297-4298`, `src/app/boot-sequence.js:32-33` | 24 / 22 | `src/data/orchestrators/news.js` (or `src/storage/news-cache.js` for the IDB copy) |
| `_lastFetch` | per-feed last fetch time | `js/aio-data.js:6035`, `src/data/quality/freshness-engine.js:220` | 11 / 6 | freshness-engine |
| `_currentThemeId` + `_aioOpenThemeDetailOnThemes` | selected theme / pending open | `js/aio-pages.js:606, 607, 614, 615, 630`, `src/ui/pages/themes.js:54`, `js/aio-core.js:13641` | 4 / 19 | `src/ui/navigation/theme-detail.js` |
| `LIVE_SYMBOLS` | quote request list | `js/aio-data.js:4381` (const) + `4565` (window copy), `js/aio-core.js:11246` | 11 / 0 | the live-symbol registry (`AIO.registerLiveSymbol`, `js/aio-core.js:11242`) moved beside `src/data/quote-demand.js` |
| `AIO_CROSS_SOURCE_QUOTE_CACHE` | cross-provider quote cache | `js/aio-core.js:11408, 11436`, `js/aio-data.js:4977` | 6 / 0 | same quote module |
| `_aioQuotePending` | quotes parked until quote-basis loads | `js/aio-data.js:5559`, `src/app/bootstrap.js:154` | 1 / 2 | `src/data/quote-basis.js` |
| `AIO_MACRO_OFFICIAL_SCHEDULES` | release calendar | `js/aio-core.js:7154`, `src/data/macro-calendar.js:73` | 5 / 10 | macro-calendar |
| `_signalInterval` (bare `var`), `_signalMode` | signal timer / mode mirror | `js/aio-pages.js:25-26, 38`, `js/aio-core.js:13414`, `js/aio-data.js:6086` | 3+1 / 0+1 | refresh-scheduler / `getSignalScoreMode` in bootstrap (already the stated single writer) |
| `_sectorPerfView` (bare `var`) | sector bars scope | `js/aio-pages.js:527`, `src/ui/components/rrg-view.js:8` | 1 / 1 | rrg-view |
| `openGlossary`, `_aioOpenCommandSearch`, `_aioCommandSearchIsOpen`, `fundamentalSearch`, `_fundAnalysisData`, `_aio*Pending` (Glossary, FundSearch, EarnCal, Watchlist, PortfolioRisk) | stub-then-real function pairs and their pending mailboxes | stubs in `src/app/compatibility-globals.js:335-355`, `js/aio-workspace.js:900, 1357`, `js/aio-pages.js:151`; real in the lazy module (`glossary-modal.js:197`, `command-search.js:447`, `legacy-screen-bridges.js:85-97`, `portfolio-screen-bridges.js:84-90`) | small | the lazy module behind one `ensure()` loader (pattern repeated ~7 times) |
| `saveChatEntry`, `getChatState`, `aiChipClick` | chat glue functions, decorated in a chain | `js/aio-workspace.js:1490` (function), `src/ui/components/chat-sessions.js:91` (wraps), `src/ui/components/ai-profile.js:58` (wraps again), `src/ui/chat/panel.js:2533` | 1 / 7-13 | `src/ai/session/chat-sessions.js` |
| `AIO` namespace | 283 distinct members, 290 writes from 15 files (`js/aio-core.js` 194, `src/app/chat-globals.js` 27, `compatibility-globals.js` 18, `aio-data.js` 12, `bootstrap.js` 9…); members written from two files: `AIO.diag` (aio-core, news-selection-entry-points), `AIO.quoteBasis` (bootstrap, quote-basis) | `window.AIO = window.AIO || {}` in 20 files | 919 / 807 | `exposeArchitecture` (`src/legacy/compatibility-facade.js:333`) as the one installer |
| `AIO.state.*` | `prevPage`, `_lastPageShownFire`, `_currentTickerSym`, `_aioPopstateRegistered`, `tickerReturnRoute` (aio-core), `_scrSortCol/_scrSortAsc` (`js/aio-data.js:1818-1819`), `knowledgeRouteContext` (`src/ui/navigation/knowledge-route-state.js:101`) | 3 files | — | router (route/prev), subject store, screener page |

Single-writer items the brief asked about (grep):
- `isFetching`: `let` in `js/aio-data.js:3818`, written only in aio-data (3999, 4025, 4371). One owner already; a global lexical, invisible to `window`. Owner on migration: the news fetch module.
- Quota counters: storage keys `aio_quota_<provider>` written by `window.AIO.tryAcquireAIQuota` (`js/aio-core.js:705-722`, with `window._aioQuotaLocks`) and by `bumpApiCounter` (`src/data/api-quota.js:26-30`). Because `tryAcquireAIQuota` always returns `handled:true`, the src fallback write path never runs while aio-core is loaded (read). Only `rss2json` still calls it (`js/aio-data.js:3876-3881`). `llm_quota` (unprefixed) is a separate key (aio-ui). Owner: `src/data/api-quota.js`.
- `_aioHistory` (1 writer, `js/aio-data.js:3047`; 104 src reads), `SCREENER_DB` (1 writer, aio-data:16), `_spxMA` (bootstrap only), `_lastFG` (aio-data only): single writer, but a classic writer feeding many src readers.

---

## D. Browser storage ownership

Scan: 137 `aio_`/`aio:` string literals (grep; ~60 of them are `aio:` event names, not storage). Non-prefixed keys: `llm_quota`, `_ls_test`. IndexedDB: `AIOScreenerNewsCache` v1 and legacy `AIOScreenerDB` (read-only migration) in `src/storage/news-cache.js:10-53`; `aio-screener-runs` v1 in `src/storage/screener-runs.js:10`; `aio-keys-backup` deleted at `js/aio-core.js:9141`. Cache Storage: see the SW below.

### D1. User-created data (losing it loses the user's work)

| Key | Stores | Writers / readers | Constant? |
|-----|--------|-------------------|-----------|
| `aio_portfolio_data` | holdings (plaintext, or `aio_enc::` AES-GCM when the vault is unlocked) | write `js/aio-workspace.js:121,125` (`localStorage.setItem` / `safeLS`), backup restore `js/aio-workspace.js:435`; vault lists `js/aio-core.js:8761, 8936-8940`, `src/storage/financial-security.js:6`; read `src/data/runtime-readers.js` via `getPortfolioData` | `PF_STORAGE_KEY` (workspace:68), `PERSONAL_KEYS` (financial-security:6), `_AIO_PORTFOLIO_VAULT_KEYS` (core:8761): three copies of the list |
| `aio_portfolio_ledger`, `aio_portfolio_fx_legs`, `aio_portfolio_trades` | account ledger, FX legs, trade journal/principles | `js/aio-workspace.js:191-235` through `src/data/portfolio-declarations-store.js` (`create` with classic `safeLS` as `secureSet`); same three key lists | `PF_LEDGER_KEY`/`PF_FX_KEY`/`PF_TRADES_KEY` (classic `var`) |
| `aio_portfolio_journal_v1` | journal notes (read for AI prompt, backup) | read `js/aio-workspace.js:1071`; writer not found (grep) | `PF_JOURNAL_KEY` |
| `aio_portfolio_cash_balances` (+ legacy `aio_portfolio_cash`, `aio_portfolio_cash_currency`) | cash per currency | `src/data/portfolio-cash.js` (via `window._pfPortfolioCash`, `_aioSaveCashBalance` in compatibility-globals:265-318); `js/aio-workspace.js` | `PORTFOLIO_CASH_KEY`, `LEGACY_CASH_KEY` |
| `aio_portfolio_base_currency`, `_cash_return`, `_rf`, `_risk_path`, `_rebalance_policy` | declared assumptions | `src/data/portfolio-assumptions.js` (keys) + classic form writer `js/aio-core.js:8585` | `PORTFOLIO_ASSUMPTION_KEYS` |
| `aio_vault_salt`, `aio_vault_verify_v1`, values prefixed `aio_enc::` | PIN vault (PBKDF2 salt, verify sentinel, ciphertexts) | `src/storage/financial-security.js:52-65`, `src/storage/vault-crypto.js`, `js/aio-core.js` (`safeLS`, `_AioVault`), `js/aio-workspace.js`, `src/ui/components/portfolio-shell-controls.js` | `VAULT_SALT_KEY`, `VERIFY_KEY`, `ENCRYPTED_VALUE_PREFIX` |
| `aio_portfolio_pin` (legacy plaintext PIN, removed on migrate), `aio_portfolio_vault_optout` | | `js/aio-workspace.js:69-70, 401-409`, `src/ui/pages/portfolio.js` | `PF_PIN_KEY`, `PF_VAULT_OPTOUT_KEY` |
| `aio_watchlists`, `aio_watchlist_active`, legacy `aio_watchlist` | named watchlists, active id, old star list | `src/data/watchlist-store.js:7-9` (one store; classic CRUD in aio-workspace goes through `window._aioWatchlistStore`); schema validator `js/aio-core.js:9003` | `WATCHLISTS_KEY`, `ACTIVE_WATCHLIST_KEY`, `LEGACY_STAR_KEY` |
| `aio_chat_history` | **chat store 1**: redacted summaries (q 200 / a 300 chars, 50 entries, 30 days) | `js/aio-workspace.js:1420-1501` (`saveChatEntry`, still called: `src/ui/components/chat-sessions.js:102` calls the original); read `src/ui/chat/panel.js:1362` | `CHAT_HISTORY_LS` (classic const) |
| `aio_chat_sessions_v1`, `aio_chat_active_session` | **chat store 2**: full transcripts (40 sessions x 80 turns, 500k chars) | `src/ai/session/chat-sessions.js:7-8, 82`, wrapped by `src/ui/components/chat-sessions.js:91` | `SESSIONS_KEY`, `ACTIVE_KEY` |
| `aio_chat_history_enabled` | consent for both stores ('1'/'0'/missing) | `src/ai/session/chat-sessions.js:9, 20-23` (decline deletes both stores + reader notes); read `js/aio-core.js:4399` | `CONSENT_KEY` |
| `aio_chat_pending_v1`, `aio_reader_notes_v1` | unsent turn; notes the reader gave the assistant | `src/ai/session/pending-turn.js:5`, `src/ai/session/reader-notes.js:7` | yes |
| `aio_ai_profile_v2` | answer personalization profile | `src/ai/session/user-profile.js:6`; storage-event listener `js/aio-core.js:1901` | `PROFILE_KEY` |
| `aio_subject_readings_v1`, `aio_subject_reading_auto_v1` | saved stock readings | `src/storage/subject-readings.js:6` | `STORE_KEY` |
| `aio:chart-my-lines-v1`, `aio:chart-plan-v1` | user-drawn chart lines, trade plan | `src/ui/components/stock-chart-drawings.js:11`, `stock-chart-coach.js:247` via `createStorageGateway()` | yes |
| `aio:research-snapshots:v1` | saved research snapshots | `src/data/research-snapshots.js:3` (direct localStorage, not the gateway) | `RESEARCH_SNAPSHOT_KEY` |
| IDB `aio-screener-runs` | saved screener runs (replayable) | `src/storage/screener-runs.js` via bootstrap `getScreenerArchive` | literal |
| `aio_alerts_v1` | price alerts | only a storage-event listener at `js/aio-core.js:1904`; no writer found (grep) | no |
| `aio_ai_feedback`, `aio_last_backup_at` | answer thumbs; last backup time | `js/aio-workspace.js` (`_aiFeedback`, 1165); `src/app/portfolio-screen-bridges.js` | no |

### D2. Settings (user choices, small, survivable but noticed)

`aio_theme` (inline index.html:2604 + `js/aio-ui.js`), `aio_disclaimer_ack_v1` (inline 2887 only), `aio_trader_profile` (`src/app/trader-profiles.js:13-38`), `aio_signal_score_mode` (`src/domain/market/signal/mode.js`, read/written in bootstrap:333-340), `aio_screener_universe_scope`, `aio_screener_extended_count` (`src/data/screener-extended.js`), `aio_sidebar_collapsed` (`src/data/shell-prefs.js`), `aio_stock_subject` (`src/data/stock-subject-store.js:3`), `aio_user_prefs` (`js/aio-core.js:9013`), `aio_analysis_level`, `aio_beginner`, `aio_gh_repo` (`js/aio-ui.js`), `aio_cf_worker_url`/`aio_cf_worker_input` (aio-core, aio-data, aio-ui, `src/data/providers/proxy-transport.js`, `shared-ai-transport.js`, index.html; in the sensitive set), `aio_full_view`, `aio_audit_mode`, `aio_debug`, `aio_sw_disabled`, consents `aio_portfolio_ai_consent_v1`, `aio_portfolio_journal_ai_consent_v1` (`js/aio-core.js:4355-4370`, localStorage or sessionStorage in public-PC mode), `aio_ai_learn_enabled`, gateway prefs `aio:chart-drawing-pref-v1`, `aio:chart-layer-pref-v1`, `aio:chart-style-v1`, `aio:research_read`, `aio:research_shelf_sort`.

### D3. Rebuildable caches / counters / session flags

`aio_cached_quotes` (aio-core, aio-data), `aio_proxy_cache_*` (`js/aio-data.js`), `aio_proxy_v2_*` (`src/data/providers/proxy-transport.js`), `aio_tc` (translation cache), `aio_news_sent_hist` (news sentiment history), `aio_quota_*` (C, two writers), `aio_api_usage_v1`, `aio_llm_usage`, `llm_quota`, `aio_ai_learned_v1`, `aio_ai_answer_quality_v1`, IDB `AIOScreenerNewsCache`. sessionStorage: `aio_regime_drift_dismissed` (`js/aio-core.js:2232-2235`), `aio_sw_controller_reload_v1` (`js/aio-data.js:2777-2797`), public-PC vault copies of `_AIO_SENSITIVE_KEYS` (cleared on unload, `js/aio-core.js:9431-9435`). Dead keys removed at every boot (`src/app/bootstrap.js:721-726`): 4 search keys + 11 personal API keys.

### D4. The `platform/storage.js` gateway (read)

`createStorageGateway` (`src/platform/storage.js`, `aio:` prefix) is **not unused**: 5 product modules import it (`stock-chart-coach.js`, `stock-chart-drawings.js`, `stock-chart-layers.js`, `stock-chart-strategies.js`, `src/ui/knowledge/research-shell.js`) plus `scripts/ci-storage-migration-check.mjs` and the architecture contract check. Its header says the older `aio_<name>` keys keep their names because users hold data under them. So the code has two key grammars (`aio_` for ~70 legacy keys, `aio:` for 8 gateway/new keys, and `aio:research-snapshots:v1` uses the `aio:` spelling without the gateway). Constants: the src owners export constants; classic keys are mostly inline literals or classic `var`/`const`, and the vault key list exists three times.

---

## E. Constraints any migration must respect

Returning user's saved data (read):
- Key names and value shapes in D1 are the contract: renaming `aio_*` keys (e.g. to the `aio:` gateway) loses data unless a copy-then-dual-read migration ships. The vault adds: ciphertext prefix `aio_enc::`, the salt/verify keys, the same key list in three places, and the PIN-unlock path in classic `safeLS`/`_AioVault` (`js/aio-core.js`) with crypto in `src/storage/vault-crypto.js` + `financial-security.js`. Plaintext-vs-encrypted is decided at write time by vault state.
- Legacy migrations still in code must survive: `aio_watchlist` → `aio_watchlists`, `aio_portfolio_cash` → `_cash_balances`, `aio_portfolio_pin` → vault, IDB `AIOScreenerDB` → `AIOScreenerNewsCache`.
- Both chat stores are live and consent-coupled; declining deletes both plus `aio_reader_notes_v1`.
- Public-PC mode moves consents and sensitive keys to sessionStorage.

First paint (read):
- Paint depends only on inline CSS + `responsive.css` + 8 CSP-hashed inline scripts; editing or moving any inline script changes its sha256 and needs the CSP meta updated.
- The boot-prefetch handoff (`__aioBootPrefetch` → `takeBootPrefetch`) and `_aioTodayVerdict` must keep their names or the first verdict paint and data.json reuse are lost.
- Taps before the scripts run rely on `_aioHoldTap` + `_aioCoreDispatch` + `data-action` → `window[name]`; removing the classic dispatcher needs a replacement dispatcher installed as early, and every `data-action` value (186 literal) must stay resolvable.
- ESM boot headroom is 4,297 raw / 914 gzip bytes; anything moved into the static boot graph must be paid for or made lazy.
- `boot()` waits for nothing: classic defer scripts must have run before `bootstrap.js` evaluates (it calls classic fetchers inside `installRefreshScheduler`, reads `DATA_SNAPSHOT`, wraps `showPage`), and `initV20DataEngine` is defined by the module but called from a classic DOMContentLoaded handler.

Service worker (read, `sw.js`):
- Precache on install: `./`, `index.html`, `offline.html`, `version.json`, `public-config.json`, `src/app/bootstrap.js`; `skipWaiting` + `clients.claim`.
- `js/*.js?v=<SW_VERSION without v>` is cache-first in `aio-shell-<version>-<code hash>`; other `/js/` and `/src/` same-origin requests are network-first (`no-cache`) with cache fallback; hashed chunks `src/chunks/<name>-<HASH8>.js` are cache-first in `aio-chunks` (survives versions, cleared over 600 entries).
- `OFFLINE_BOOT` (null in the repo, filled by the deploy) binds the offline document to exact sha256 of shell files and chunk list; renaming or splitting boot files changes that contract.
- Data: `aio-data-<version>` with TTLs (quotes 15 min, news 30 min, core artifacts 1 h, reference 24 h).
- `bump-version` must keep `SW_VERSION`, script `?v=`, and APP_VERSION in sync (R1), or classic scripts drop out of cache-first.

## F. Mismatches between the brief/docs and the code

1. The brief calls `src/platform/storage.js` unused; 5 product modules use it (D4).
2. `architecture/route-owners.json` says renderer native on all 20 routes; themes (KR block, legacy theme detail), portfolio (lock/PIN/entry/import) and market-news (stale banner) still have classic-only DOM writers, and navigation is classic `showPage` on every route.
3. `route-owners.json` openItems cite `js/aio-data.js:16609` / `16811`, but aio-data.js is 6,219 lines (stale line numbers).
4. `src/data/api-quota.js` header says the shared atomic quota answers first "when it handles the provider"; the classic implementation always handles, so the module's own counter path is dead in the app.
5. `_aioGuideJump` is used as a `data-action` but is no window function; the classic dispatcher logs a `missing` warning on every click while `guide.js` handles it.
6. `src/app/boot-sequence.js` comment: compatibility-globals installs it "before DOMContentLoaded"; true, but nothing guarantees the classic `_aioLoadServerData`/`newsCache` exist at call time beyond script order.
