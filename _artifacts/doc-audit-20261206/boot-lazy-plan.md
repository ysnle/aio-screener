# Boot lazy-load plan (2026-12-06, HEAD 4029e2dec, v60.89)

Read-only measurement. No source, budget or git state changed. Browser suites not run (machine shared).

## Evidence commands

- `node scripts/ci-boot-bundle-budget-check.mjs`: ok; boot module set 106 files, 1,418,399 raw / 539,315 gzip (budget 1,425,000 / 540,000; headroom 685 B gzip, 6,601 B raw). Classic boot scripts 701,402 / 228,685 (budget 708,500 / 231,000).
- Per-chunk and per-input sizes: an esbuild build with `esmBundleOptions` + `bootOutputs` from `scripts/lib/pages-bundle-config.mjs`, gzip level 9, same as the gate. Scratch scripts (outside the repo): `measure.mjs`, `dom.mjs` (static import graph, what leaves boot when one module goes), `cf.mjs`/`cf3.mjs` (counterfactual: stub the named modules and rebuild the real boot set, then re-measure gzip).
- The savings below are counterfactual rebuilds, not estimates. A real cut also adds a small loader stub and splits one chunk, so expect a few hundred bytes less saved per cut.
- Post-boot lazy JS budget (`postBootLazyBudget.rawBytes` 535,000, measured 529,260 locally in v60.85, and CI reads about 0.9 KB higher) counts same-origin JS fetched within 6.5 s on the signal route (`scripts/ci-boot-interaction-check.mjs:16,419-421`). Moving code out of boot only helps visitors when that code does not load inside that window. Otherwise the bytes just move to the lazy budget, which has about 4.8 KB of CI headroom.

## What every visitor downloads before first paint (gzip)

| Part | gzip | Notes |
|---|---:|---|
| ESM boot set (budget gate) | 539,315 | 106 chunks |
| Classic defer scripts | 228,685 | aio-core 108,153, aio-data 57,438, aio-kr-data 17,839, aio-workspace 17,780, aio-pages 17,768, aio-ui 9,707 |
| index.html | 95,415 | 370,071 raw |
| Inlined stylesheet | 82,276 | 528,662 raw |
| Data on every route | | data.json 86 K, history.json 205 K, screener.json 464 K, screener-universe 24 K (gzip -6) |

The screener artifact (464 KB gzip) loads on every route. bootstrap.js:781 and :825 run syncScreenerAfterCriticalData on every route, because home reads screener rows (theme groups, breadth, KR themes). That artifact is larger than any JS cut below.

## Boot composition (top 25 output chunks, gzip level 9)

| gzip | raw | inputs | main inputs (bytes in output) |
|---:|---:|---:|---|
| 202,729 | 566,768 | 139 | app/bootstrap.js entry: news/selection-keywords 107,625; app/bootstrap 30,196; news/selection 28,457 |
| 42,870 | 119,785 | 12 | briefing/market-read 93,499; credit-read 5,390; composite-fear-greed 3,825 |
| 36,189 | 97,194 | 14 | scenarios/theme-playbook 21,186; regime-scenarios 15,806; macro/rates-fx 15,039 |
| 27,239 | 72,056 | 5 | scenarios/macro-crossroads 55,425; exposures 11,327; cross-asset-relations 4,125 |
| 22,355 | 56,073 | 3 | knowledge/concept-core 47,132; glossary-bridge 4,408; concept-surfaces 4,334 |
| 16,745 | 44,863 | 2 | macro/macro-read 35,954; liquidity-growth 8,170 |
| 11,105 | 30,666 | 3 | screener/factor-ranks 24,349; factor-weights 2,908; data/screener-extended 2,833 |
| 10,194 | 23,571 | 4 | ai/research/evidence 9,519; ui/components/term-marks 8,562; screener/setup-profile 3,855 |
| 9,388 | 27,624 | 3 | data/providers/screener 23,424; publication-set 2,644 |
| 9,230 | 22,932 | 2 | guide/lessons 21,223; scenario-lead 1,458 |
| 8,294 | 23,700 | 2 | data/contracts/screener 21,623; fundamental/period 1,543 |
| 7,559 | 24,280 | 3 | data/price-store 20,487; atomic-quote 2,957 |
| 6,010 | 16,327 | 2 | fundamental/sec-report 8,609; sec-earnings 7,413 |
| 5,653 | 12,004 | 2 | briefing/schedule 10,044; scheduled-events 1,682 |
| 5,484 | 15,489 | 1 | ui/components/live-quote-sinks |
| 5,324 | 14,869 | 5 | screener/screen-engine 11,272; saved-screens 1,402; conditional-evidence 1,125 |
| 4,870 | 9,484 | 1 | news/stories |
| 4,060 | 11,279 | 1 | session/market-calendar |
| 4,047 | 8,405 | 2 | themes/group-strength; kr-themes |
| 3,251 | 7,013 | 2 | themes/recent-check; rrg |
| 3,176 | 6,943 | 1 | ai/policy/conduct |
| 2,994 | 15,369 | 1 | research/reference-index |
| 2,973 | 7,168 | 2 | data/artifact-cache; platform/http |
| 2,906 | 6,300 | 2 | macro/macro-signals; shared/latch |
| 2,864 | 6,887 | 1 | shared/claim |

## Measured cuts (saved from boot set gzip / raw)

| Set | gzip | raw |
|---|---:|---:|
| S1 news selection, whole (`domain/news/selection.js` + keywords) | 55,574 | 137,296 |
| S1' news selection, classifyTopic + sentiment stay in boot | 48,474 | 122,822 |
| S2a screener ranking + screen engine (factor-ranks, factor-weights, screen-engine, saved-screens, storage/screener-runs, setup-profile, reference-index, conditional-evidence, evidence-lineage, overall-rank) | 22,154 | 68,787 |
| S2b S2a + data/orchestrators/screener | 26,556 | 83,240 |
| S2c whole screener pipeline incl. provider | 40,971 | 125,448 |
| S3 glossary concept data (concept-core, screen-term-marked, concept-surfaces) | 22,462 | 56,161 |
| S4 chat-only helpers + sec-report (ai/research/evidence, ai/policy/conduct, chat-tickers, answer-visual-choice, policy-lines, sec-fundamentals, sec-report) | 17,070 | 40,761 |
| S4a sec-report alone (needs two constants moved) | 6,560 | 17,368 |
| S5 market-guide + lessons | 12,662 | 33,005 |
| S6 page-sources + lens-registry | 7,509 | 17,474 |
| S7 theme-playbook | 8,039 | 23,999 |
| S8 term-marks + term-tooltip | 5,303 | 11,893 |
| **S1' + S3 + S4** | **87,925** | **219,744** |
| S1 + S3 + S4 | 94,985 | 234,218 |
| S1' + S3 + S4 + S2a | 110,118 | 288,523 |

S5, S6, S7 and S8 are needed on home or every route (home-face.js:435 reads `interpretation.guide`, and page sources and term marks render on every page shown). Cutting them only moves bytes into the lazy window and saves the visitor nothing. Not recommended.

## Ranked candidates

### 1. S1' news ranking and selection: 48.5 KB gzip. Mechanical with one contract

- Today: `src/app/compatibility-globals.js:18,82` installs `installNewsSelection` (`src/app/news-selection-entry-points.js:28`), which imports `domain/news/selection.js` -> `selection-keywords.js` (107,625 B in output). `src/data/providers/telegram-direct.js:7` imports `isBlacklistedNewsText`.
- Callers:
  - `js/aio-data.js:2447,2451` server backstop calls scoreItem and classifyTopic, guarded by typeof. They run only when a row lacks score or topic, and today 105/105 rows in data.json carry both.
  - `js/aio-data.js:3720,3728` `fetchAllNews` calls `_aioNewsDedupeKey`, `scoreItem` and `classifyTopic` without guards. It starts 8 s after boot (`src/app/boot-sequence.js:62`) and returns early at :3482-3486 while the server news is fresh.
  - `js/aio-core.js:1428-1429,1485-1486` news signal calls classifyTopic and getSentimentFromText, guarded. It reads `it.topic` first.
  - `js/aio-core.js:2377` calls getNewsSelectionAudit, market-news only and guarded.
  - `src/ui/pages/news.js:1012` buildNewsSurfaceModel (lazy page).
  - `src/ui/chat/panel.js:1013` classifyTopic, and the panel's Telegram ranking uses `AIO.telegramQueryRelevance`.
- Cut:
  1. Move `classifyTopic` + `TOPIC_KEYWORDS` into a small boot module, e.g. `domain/news/topic.js`.
  2. Install `getSentimentFromText` from `classifyNewsTextStance` (`domain/news/scoring.js`, already in boot).
  3. `installNewsSelection` installs only `_getBriefingWindowKST`, classifyTopic, getSentimentFromText and an idempotent `AIO.loadNewsSelection()` (import() of a new `news-selection-install.js` that sets the remaining globals).
  4. Call it from:
     - the news routes: `bootstrap.js:605-606` createLazyPage loader becomes `Promise.all([import('../ui/pages/news.js'), loadNewsSelection()])`;
     - `fetchAllNews`, awaited after the fresh-server early return at aio-data.js:3482, so the Telegram filter at telegram-direct.js:27 runs after the load;
     - the chat panel load (`src/app/chat-globals.js` or chat-loader `alongside`);
     - the backstop, only when a row lacks score or topic.
- Mechanism to reuse: the `legacy-screen-bridges.js:30` `loadX ||= import()` pattern, `createLazyPage` (`src/app/router.js:39`), chat-loader `alongside` (`src/app/chat-loader.js:12`).
- What breaks if cut naively:
  - aio-data.js:3720/3728 throw (no typeof guard).
  - The news signal (aio-core.js:1486) falls back to `it.sentiment` without the sentiment shim.
  - The backstop silently writes score 50 or topic 'general' if a producer row ever lacks them.
  - These checks read the source text: `scripts/ci-data-pipeline-contract-check.mjs:407`, `scripts/unit-cases/runtime-modules.mjs:16`, `scripts/ci-architecture-contract-check.mjs:304`. `scripts/ci-news-ranking-check.mjs` and `scripts/fixtures/expect/news-selection.cases.mjs` import selection.js, which is fine if the exports stay there.
- Lazy window: none on the signal route (first use is 8 s or later, or a news route, or chat). The visitor saves the download outright while server news is fresh.
- Verify: `node scripts/ci-boot-bundle-budget-check.mjs` (add selection.js and selection-keywords.js to `lazyOnlyInputs`, then lower `bootModuleBudget` to measured + 1%), `node scripts/ci-news-ranking-check.mjs`, `node scripts/ci-architecture-contract-check.mjs`, `node scripts/ci-data-pipeline-contract-check.mjs`, `qa-runner contracts`, then (browser) `node scripts/ci-boot-interaction-check.mjs` in isolation and the news and briefing browser groups.
- Decision needed: only whether the backstop may await the load (recommended) or keep the 50/'general' fallback.

### 2. S3 glossary concept data: 22.5 KB gzip. Mechanical

- Today: `src/app/compatibility-globals.js:1,187` -> `src/ui/knowledge/glossary-bridge.js:8,11,12` imports CONCEPT_CORE, SCREEN_TERM_MARKED and CONCEPT_SURFACES statically.
- They are only used:
  - when `js/aio-glossary.js` has arrived (`_aioGlossaryAugment` :119, called from `src/app/classic-loader.js:21`, which already awaits its promise);
  - in `_aioGlossaryFull` :125;
  - in `_aioGlossaryEntryParts` :140, called by the glossary modal after load.
- The glossary itself loads only on intent (`classic-loader.js:36-45`).
- Cut: move `mergeConceptCore`, `screenConceptForName`, `screensForEntry`, `glossaryEntryParts` and the three data imports into e.g. `ui/knowledge/glossary-merge.js`. `_aioGlossaryAugment` and `_aioGlossaryFull` `await import()` it, like the existing `deferred()` at :118. Install `_aioGlossaryEntryParts` after that import resolves, before `aio:glossaryReady`.
- What breaks if cut naively:
  - `_aioGlossaryEntryParts` is synchronous and the modal calls it (`src/ui/knowledge/glossary-modal.js:72`). It must be installed before glossaryReady.
  - `scripts/ci-glossary-vocabulary-check.mjs:121` and `scripts/ci-knowledge-corpus-check.mjs:744` import `mergeConceptCore`/`screensForEntry`/`normalize` from glossary-bridge.js. Keep re-exports or update the import path.
  - `scripts/ci-search-surface-contract.mjs:52` reads the glossary-bridge source.
  - `architecture/route-owners.json` lists glossary-bridge.
- Lazy window: none (loads on hover or focus, and immediately only under webdriver without `__aioUserBoot`).
- Verify: boot budget check (+ lazyOnlyInputs for concept-core), `ci-glossary-vocabulary-check`, `ci-knowledge-corpus-check`, `ci-search-surface-contract`, then the browser glossary/term-mark case in `ci-boot-interaction-check.mjs:416-418`.

### 3. S4 chat-only helpers and sec-report: 17.1 KB gzip. Mechanical

- `compatibility-globals.js:36-40,68,163-176` install describeSharedConnection, formatSecResearchEvidence, chooseAnswerVisuals, buildChatPolicyLines, resolveChatTickers and setChatConsent.
- `bootstrap.js:90,143,1216-1223` export the AI research evidence and conduct functions through AIO_ARCH (`src/legacy/compatibility-facade.js:410-419`).
- Readers are all in the chat chunk: `src/ui/chat/panel.js:941,2170`, `src/ai/response/request-pipeline.js:116`, `src/ai/policy/action-permission.js:35` and `src/ai/tools/stock-tools.js:147-149`. The one classic reader is `js/aio-ui.js:96-98` (`_aioQueryNamesCompany`), which runs only from chat model selection.
- Cut:
  1. Move these installs into `src/app/chat-globals.js`, which is the established place: its header says the chat-only window.AIO helpers left compatibility-globals in v59.48.
  2. Move `SEC_REFERENCE_TURNOVER_BOUNDS` and `SEC_MARGIN_HOLD_ABOVE_PCT` (imported at `src/data/providers/screener.js:10`) to a small constants module so `domain/fundamental/sec-report.js` and sec-earnings leave boot (6.6 KB of the 17.1 KB). Other importers of those constants: `sec-normalize.js`, `trailing-year.js`.
- Keep in boot: describeSharedConnection (`src/data/providers/shared-ai-transport.js:129` is in boot, under 0.5 KB) and setChatConsent, used by the consent toggle at :163.
- What breaks:
  - AIO_ARCH loses research and conduct members until chat loads. `js/aio-qa-audits.js` and `js/aio-tests.js` may read them; they load under webdriver, which also loads chat.
  - These checks import the paths or read their source: `ci-ai-intelligence-contract-check.mjs`, `ci-ai-chat-reliability-contract-check.mjs`, `ci-native-search-check.mjs`, `scripts/fixtures/pipeline-semantics/ai.mjs`. `architecture/layer-dependencies.json` and `boot-budget.json` mention answer-visual-choice.
- Lazy window: none, because the chat chunk loads on AI control intent. `ci-boot-interaction-check.mjs:410` already fails if chat files load earlier.
- Verify: boot budget check, the AI contract checks above, `qa-runner contracts`, then the browser-ai groups.

### 4. S2a screener ranking and screen engine: 22.2 KB gzip, 68.8 KB raw. Needs a design decision

- Today: `bootstrap.js:63-67,79-80` import computeFactorRanks, deriveFactorWeights, screen-engine, saved-screens and screener-runs. Other boot uses:
  - `bootstrap.js:212` builds `defaultSavedScreens` synchronously at app creation;
  - `:499-517` runScreenerDefinition and previewScreenerDefinition (preview is synchronous; the screener page reads it at :627-628);
  - `:535-556` passes the orchestrator `ranker`;
  - `:1183-1193,1255-1256` AIO_ARCH exports;
  - `src/app/trader-profiles.js:33` (guarded).
- `src/data/orchestrators/screener.js:3-11` imports setup-profile, screen-engine, reference-index, conditional-evidence and evidence-lineage. It runs ranking (:83), setup profiles (:108), overall rank (:113) and the default screen run (:135) on every sync. That sync runs on every route after critical data (`bootstrap.js:761,781,825`).
- No boot module, and no home or market lazy module found by grep, reads `setupProfile`, `screenStatus`, `factorScores`, `quantSignal`, `overallRank` or `screenRank`. Only stock and chat files do: `src/domain/entity/stock-read.js`, `out-of-universe-read.js`, `src/data/on-demand-symbol.js`, `src/ai/context/technical-lines.js`.
- Option A (mechanical, no visitor saving): `sync()` is already async, so `await import()` the ranking modules inside it. This frees 22 KB of boot budget. The chunk still loads on every route within the 6.5 s window, which adds about 69 KB raw to the post-boot lazy budget and needs that budget raised. The visitor downloads the same bytes.
- Option B (recommended, needs a decision):
  - Publish rows unranked (rank null, as orchestrator.js:106 already does for unranked rows) on routes outside ROWS_FIRST_ROUTES (`src/app/critical-data-gate.js:13`) plus ticker, fundamental and chat. Rank on the first visit to those routes or on chat load.
  - Screener page loader: `Promise.all` with the engine import.
  - `defaultSavedScreens` and `previewScreenerDefinition` go behind the same loader.
  - This saves the download and also the ranking CPU (below) on home and market visits.
- Decision: is a two-phase screener store (rows first, ranks on demand) acceptable? Which routes count as rank consumers needs a runtime check of every consumer of `store.screener.rows`.
- Source-text checks to update: `scripts/ci-screener-workbench-contract.mjs:194,341`, `ci-screener-extended-contract-check.mjs`, `ci-screener-market-fixture.mjs`, `ci-screener-presentation-check.mjs`, `ci-esm-core-unit-check.mjs`, `architecture/shared-primitive-baseline.json`.
- Verify: boot budget, the screener contract checks, `ci-screener-workbench-contract`, browser screener/ticker/portfolio/themes groups, boot-interaction check (lazy window must not grow under B).

### Not recommended or not measurable here

- S5, S6, S7 and S8 (above): first-paint needs on home or every route.
- Classic scripts: `js/aio-workspace.js` (17,780 gzip: portfolio, backtest, watchlist, journal) and `js/aio-kr-data.js` (17,839: KR themes, KR_STOCK_DB at :543 and KR_THEME_MAP at :766) look mostly route-only. Their headers say other runtimes read their globals at evaluation time, and a classic file is registered in six places (`js/aio-pages.js` header). Moving them is a design decision. Not measured as counterfactuals.
- Owner-level data cut: screener.json (464 KB gzip) on home. Home needs only theme-group strength, breadth and KR theme rows. A producer-side home projection would save more than every JS cut here combined. This is a data-contract decision.

## Totals

- Safe and mechanical: S1' + S3 + S4 = **87,925 B gzip** (219,744 raw). None of it loads inside the 6.5 s signal-route window, so the post-boot lazy budget is unaffected.
- With S2a under option B: 110,118 B gzip.
- Ratchet after landing: lower `bootModuleBudget` to measured + 1% and add the moved inputs to `lazyOnlyInputs`. Never raise the 589,700 ceiling.

## Boot long tasks inferred statically

1. **`src/data/orchestrators/screener.js:62` `normalizeScreener` (`src/data/normalize/screener.js:9-203`) runs as one synchronous pass over all 1,155 core rows.** Measured in Node on this machine on real `public-data/screener.json`:
   - 507 ms cold and 754 ms on the second run, including GC;
   - CPU profile: 342 ms self time in the per-row object literal at normalize/screener.js:10, plus 187 ms GC.
   - It runs on every route after critical data. It is not chunked, unlike orchestrator.js:77 and :104 (ROW_CHUNK 100). It is a plausible part of the "first interpretation build" long task that the v60.76 profile attributed to history landing. Cheap fix: map rows in `mapInChunks`.
   - Main copy costs: fieldReadiness.fields Object.fromEntries (:164), fieldObservations clones (:167).
2. `orchestrator.js:83` computeFactorRanks: 89-108 ms in Node, synchronous over 1,155 rows. Expect several hundred ms on a 4x-throttled phone. Removed from home under S2a option B.
3. `orchestrator.js:113` withOverallRanks takes 17 ms, `:135` runScreen 44 ms and `:143` the merge map. All synchronous.
4. `src/data/providers/screener.js` row derivation: 900-1,100 ms total in Node, but it yields 89 times (about 12 ms per slice). Not a long task.
5. `js/aio-data.js:2521` history: `r.json()` of 4,352,210 B, then `readHistoryRows` (`src/domain/market/indices/history-rows.js:35-40`) expands 15,593 fieldMeta entries over 420 rows. Node: 27 ms parse + 18 ms expand. Then `aio:historyLoaded` triggers the interpretation build (`src/data/selectors/interpretation.js:110`). The prior profile put that at about 0.9 s on a phone; it cannot be split statically. fieldMeta is 3.95 MB of the file (the open producer item).
6. Module evaluation: the 107 KB keyword literals and `keywordMatcher(NEWS_BLACKLIST_KW)` at `src/domain/news/selection.js:16` evaluate at boot today. S1 removes both from boot evaluation.
7. `js/aio-data.js:2447` backstop scoreItem per row: skipped while producer rows carry score and topic (105/105 today). If a producer change drops score, about 105 synchronous scoreItem calls run when data.json lands.

Regressions to watch: option A of S2a, or any cut that preloads a chunk inside 6.5 s, increases post-boot lazy bytes, not long tasks. Chunking item 1 is the one change here likely to lower the phone max long task further.

## Not determinable statically

- The real main-thread duration of item 1 in a browser at 4x CPU, and whether it or the interpretation build is the 1.06 s phone task. This needs `ci-boot-interaction-check.mjs` phone profile or a CDP profile.
- Whether any lazy home or market component reads ranking fields under other names, which S2a option B must confirm at runtime.
- The exact post-boot lazy bytes after each cut. That needs the browser gate in isolation, with the CI offset of about +0.9 KB.
- Counterfactuals stub modules, so the loader code and chunk-split overhead of a real cut are not included (expect a few hundred bytes per cut).
