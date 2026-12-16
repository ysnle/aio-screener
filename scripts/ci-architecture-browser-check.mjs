import { chromium } from 'playwright';
import { scenarioOutcomeFingerprints } from '../src/domain/scenarios/outcome-fingerprints.js';
import { closeAll, startLocalServer, freePort } from './lib/browser-gate.mjs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { ROUTE_IDS } from '../src/app/routes.js';
import { isRecognizedSourceKind } from '../src/data/contracts/source-kind.js';
import { PORTFOLIO_SURFACE_MODEL_VERSION } from '../src/domain/portfolio/surface.js';
import { DESKTOP_PRIMARY_VIEWPORT } from './desktop-qa-config.mjs';

// Chart provenance is asserted against the canonical source-kind contract rather
// than a hand-maintained list. A chart may declare an explicit non-tier sentinel
// or any recognized tier/alias, so a canonical tier like T3_PUBLIC_DELAYED can
// never fail this gate merely because the list was not extended in lockstep with
// src/data/contracts/source-kind.js.
const NON_TIER_CHART_KINDS = new Set(['unavailable', 'live', 'derived']);
const chartKindAllowed = (kind) => NON_TIER_CHART_KINDS.has(String(kind || '').trim().toLowerCase()) || isRecognizedSourceKind(kind);

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const port = (Number(process.env.AIO_ARCH_TEST_PORT) || await freePort());
const baseUrl = `http://127.0.0.1:${port}/index.html`;

const server = await startLocalServer(port, { label: 'architecture-browser/server' });
let browser;
const errors = [];
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: DESKTOP_PRIMARY_VIEWPORT });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // RM-05: the 17-route round trip visits routes (macro/fxbond/etc.) the original smaller test
    // sequence never reached, each with their own [AIO:api] health tracker that escalates
    // warn→error after enough blocked-network attempts — expected and harmless offline, matching
    // the existing proxy-primary allowance generalized to any tracked API name.
    if (message.type() === 'error' && !/net::ERR_FAILED/.test(message.text()) && !/^\[AIO:api\] [\w-]+: warn → error/.test(message.text())) errors.push(message.text());
  });
  const waitForTopbar = async (needle, label, timeout = 30000) => {
    try {
      await page.waitForFunction((expected) => document.getElementById('live-quote-ts')?.textContent?.includes(expected), needle, { timeout });
    } catch (error) {
      const diagnostic = await page.evaluate(() => {
        const el = document.getElementById('live-quote-ts');
        return {
          text: el?.textContent || '',
          title: el?.getAttribute('title') || '',
          className: el?.dataset?.currentness || '',
          snapshotMeta: window._aioMarketSnapshotMeta || null,
          serverMeta: window._serverDataMeta || null,
          readyState: document.readyState
        };
      });
      throw new Error(`${label} topbar did not reach ${JSON.stringify(needle)}: ${JSON.stringify(diagnostic)}; cause=${error.message}`);
    }
  };
  const dispatchMarketSnapshot = async (detail) => page.evaluate((payload) => {
    // aio-data retains metadata on window while the core page bus renders the
    // document event; publish on both targets to mirror the production bridge.
    document.dispatchEvent(new CustomEvent('aio:marketSnapshot', { detail: payload }));
    window.dispatchEvent(new CustomEvent('aio:marketSnapshot', { detail: payload }));
  }, detail);
  await page.route('**/*', (route) => route.request().url().startsWith(`http://127.0.0.1:${port}/`) ? route.continue() : route.abort());
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
  try {
    await page.waitForFunction(() => typeof window.AIO_ARCH === 'object' && typeof window.showPage === 'function', { timeout: 30000 });
  } catch (error) {
    console.error(JSON.stringify({ waitError: error.message, errors, runtime: await page.evaluate(() => ({ arch: typeof window.AIO_ARCH, showPage: typeof window.showPage, readyState: document.readyState, scripts: [...document.scripts].map((script) => script.src || 'inline').slice(-8) })) }));
    throw error;
  }

  const boot = await page.evaluate(() => ({
    status: window.AIO_ARCH.status,
    navigationInstalled: window.showPage?.__aioArchitectureNavigation === true,
    hasNavigate: typeof window.AIO_ARCH.navigate === 'function',
    summaryBlocked: window.AIO_ARCH.getSentimentSummary().blocked,
    state: window.AIO_ARCH.getState()
  }));
  if (boot.status !== 'MIGRATION_IN_PROGRESS') throw new Error(`unexpected architecture status: ${boot.status}`);
  if (!boot.navigationInstalled || !boot.hasNavigate) throw new Error(`typed navigation facade not installed: ${JSON.stringify(boot)}`);
  if (!boot.summaryBlocked) throw new Error('offline sentiment must remain blocked');
  // The server fallback can paint before the canonical quote bridge publishes. Exercise the next revision only after both.
  await page.waitForFunction(() => window._aioMarketSnapshotMeta?.marketSnapshotPublished === true && typeof window._aioReapplyBridgedSnapshot === 'function');
  await waitForTopbar('서버 ', 'initial snapshot', 15000);
  const quoteTopbar = await page.evaluate(() => {
    const el = document.getElementById('live-quote-ts');
    return {
      text: el?.textContent || '',
      duplicate: !!document.getElementById('live-quote-ts-topbar'),
      className: el?.dataset?.currentness || '',
      title: el?.getAttribute('title') || ''
    };
  });
  // One slot, one vocabulary — a server snapshot is 종가/지난 시세, never live.
  if (!/^서버 .+, 시세 16종$/.test(quoteTopbar.text) || !/^(close|stale)$/.test(quoteTopbar.className) || !/실시간 시세가 아닌/.test(quoteTopbar.title) || quoteTopbar.duplicate) {
    throw new Error(`snapshot quote topbar must stay reference-only while external providers are blocked: ${JSON.stringify(quoteTopbar)}`);
  }

  // A snapshot identity/count alone must never make an unpublished or degraded
  // payload look decision-ready. Exercise the fail-closed boundary in-browser,
  // then restore the published fixture so the remaining route checks observe
  // the normal reference snapshot state.
  await dispatchMarketSnapshot({
    revision: 'browser-fixture-unpublished',
    count: 16,
    generatedAt: '2026-09-05T00:00:00.000Z',
    marketSnapshotPublished: false,
    status: 'degraded'
  });
  await page.evaluate(() => window._aioReapplyBridgedSnapshot());
  await waitForTopbar('스냅샷 미게시', 'unpublished snapshot');
  const unpublishedQuoteTopbar = await page.evaluate(() => {
    const el = document.getElementById('live-quote-ts');
    return { text: el?.textContent || '', title: el?.getAttribute('title') || '' };
  });
  if (!/스냅샷 미게시/.test(unpublishedQuoteTopbar.text) || !/판단에 사용하지 않음/.test(unpublishedQuoteTopbar.title)) {
    throw new Error(`unpublished snapshot must fail closed in the visible topbar: ${JSON.stringify(unpublishedQuoteTopbar)}`);
  }
  await dispatchMarketSnapshot({
    revision: 'browser-fixture-published',
    count: 16,
    generatedAt: '2026-09-05T00:00:00.000Z',
    latestObservedAt: '2026-09-05T00:00:00.000Z',
    marketSnapshotPublished: true,
    status: 'published'
  });
  await waitForTopbar('서버 ', 'published snapshot restore');

  await page.evaluate(() => {
    const observedAt = '2026-09-24T12:00:00Z';
    const treasury = {
      observedAt,
      source: 'U.S. Treasury Daily Par Yield Curve Rates XML Feed',
      sourceKind: 'T1_OFFICIAL',
      cutId: 'us-treasury-daily:2026-09-24',
      values: { dgs2: 4.85, dgs5: 4.99, dgs10: 5.11, dgs20: 5.45, dgs30: 5.4, t10y2y: 0.26 }
    };
    window._serverDataMeta = window._serverDataMeta || {};
    window._serverDataMeta.treasury = treasury;
    window.DATA_SNAPSHOT = window.DATA_SNAPSHOT || {};
    window.DATA_SNAPSHOT.tnx2y = 4.85;
    window.DATA_SNAPSHOT.tnx = 5.11;
    window.DATA_SNAPSHOT.t10y2y = 0.26;
    window.DATA_SNAPSHOT._fieldTs = window.DATA_SNAPSHOT._fieldTs || {};
    window.DATA_SNAPSHOT._fieldTs.macro_dgs2 = observedAt;
    window._live2Y = 4.85;
    window._live10Y = 5.11;
    window._fredData = { DGS2: { value: 4.85, observedAt }, DGS10: { value: 5.11, observedAt }, T10Y2Y: { value: 0.26, observedAt, unit: 'percentage-point', source: treasury.source } };
    // The 거시 boards read the published data.json macro block (official cut + monthly releases).
    window._aioServerMacro = { dgs2: 4.85, dgs5: 4.99, dgs10: 5.11, dgs20: 5.45, dgs30: 5.4, t10y2y: 0.26, _asOf_dgs2: '2026-09-24', _asOf_dgs5: '2026-09-24', _asOf_dgs10: '2026-09-24', _asOf_dgs20: '2026-09-24', _asOf_dgs30: '2026-09-24',
      cpi: 3.1, _asOf_cpi: '2026-12-01', _source_cpi: 'bls-official-primary', pce: 2.9, _asOf_pce: '2026-12-01', corePce: 2.8, _asOf_corePce: '2026-12-01', unemployment: 4.2, unemploymentDelta: 0.1, _asOf_unemployment: '2026-09-01',
      fedTargetLower: 3.75, fedTargetUpper: 4, _asOf_fedTargetLower: '2026-09-24', realYield10: 2.1, _asOf_realYield10: '2026-09-24', hyOAS: 3.1, _asOf_hyOAS: '2026-09-24' };
  });

  await page.evaluate(() => window.showPage('sentiment'));
  await page.waitForFunction(() => document.getElementById('page-sentiment')?.dataset.aioArchitectureRoute === 'sentiment');
  const sentimentRoute = await page.evaluate(() => ({
    active: window.AIO_ARCH.router.active(),
    storeRoute: window.AIO_ARCH.getState().route,
    // The five-card board replaced the overall badge; the page publishes its own state.
    state: document.getElementById('page-sentiment')?.dataset.aioArchitectureState,
    renderer: document.getElementById('page-sentiment')?.dataset.aioArchitectureRenderer,
    boardRenderer: document.getElementById('page-sentiment')?.dataset.aioSentimentBoardRenderer || null,

    badge: !!document.getElementById('sent-overall-badge')
  }));
  if (sentimentRoute.active !== 'sentiment' || sentimentRoute.storeRoute !== 'sentiment' || !['blocked', 'observed'].includes(sentimentRoute.state) || sentimentRoute.renderer !== 'native' || sentimentRoute.boardRenderer !== 'native' || sentimentRoute.badge) throw new Error(`sentiment lifecycle failed (P1586 + v59.51 + v59.70: three published-source cards (put/call retired) + the self-computed composite; high yield lives on the credit board): ${JSON.stringify(sentimentRoute)}`);

  if (await page.evaluate(() => !!document.getElementById('sent-skew-value'))) throw new Error('retired SKEW sink reappeared');

  await page.evaluate(() => window.AIO_ARCH.navigate('guide'));
  await page.waitForFunction(() => document.getElementById('page-guide')?.dataset.aioArchitectureRoute === 'guide');
  const guideRoute = await page.evaluate(async () => {
    // v59.51: 'VCP' lived only in the retired screen map; VIX is in the rule table generated from RULES.
    // v59.70 (wave2-f S23): the guide is searched through the command search's 도움말 scope.
    await window._aioOpenCommandSearch({ scope: 'guide', query: 'VIX' });
    await window._aioCommandSearch.run('VIX');
    const result = document.getElementById('aio-command-results');
    const found = {
      visible: document.getElementById('aio-command-search')?.open === true,
      resultButtons: result?.querySelectorAll('[role="option"][data-kind="guide"]').length || 0
    };
    window._aioCommandSearch.close();
    return {
      active: window.AIO_ARCH.router.active(),
      renderer: document.getElementById('page-guide')?.dataset.aioArchitectureRenderer,
      capabilityManifest: document.getElementById('page-guide')?.dataset.aioCapabilityManifest,
      capabilityAudit: document.getElementById('page-guide')?.dataset.aioCapabilityAudit,
      capabilityStatus: document.getElementById('guide-capability-status')?.dataset.aioCapabilityStatus,
      ...found
    };
  });
  if (guideRoute.active !== 'guide' || guideRoute.renderer !== 'native' || guideRoute.capabilityManifest !== 'wave4.capability.v1' || guideRoute.capabilityAudit !== 'pass' || guideRoute.capabilityStatus !== 'pass' || !guideRoute.visible || guideRoute.resultButtons < 1) throw new Error(`guide lifecycle/search/capability failed: ${JSON.stringify(guideRoute)}`);

  await page.evaluate(() => window.AIO_ARCH.navigate('market-news'));
  await page.waitForFunction(() => document.getElementById('page-market-news')?.dataset.aioArchitectureRoute === 'market-news');
  const marketRoute = await page.evaluate(() => ({
    renderer: document.getElementById('page-market-news')?.dataset.aioArchitectureRenderer || null,
    feedRenderer: document.getElementById('live-news-feed')?.dataset.aioNewsRenderer || null
  }));
  await page.evaluate(() => {
    window.__aioNewsXssExecuted = false;
    const windowInfo = window._getBriefingWindowKST?.();
    const windowMidpoint = windowInfo
      ? (new Date(windowInfo.start).getTime() + new Date(windowInfo.end).getTime()) / 2
      : Date.now();
    const now = new Date(windowMidpoint).toISOString();
    window._allNewsItems = [{
      newsId: 'browser-news-entity-p1205',
      title: '네비우스 &#036;NBIS 한글 안전 뉴스의 &#60;img src=x onerror="window.__aioNewsXssExecuted=true"&#62; &amp;#036;DOUBLE',
      summary: ' &#036;NBIS 한글 &#60;script>window.__aioNewsXssExecuted=true<&#47;script>',
      source: 'Browser Fixture',
      link: 'https://example.test/nebius?x=1&amp;y=2',
      pubDate: now,
      fetchedAt: now,
      score: 100,
      topic: 'equity',
      country: 'us',
      contentDepth: 'summary',
      sourceTier: 1
    }];
    window._serverDataMeta = window._serverDataMeta || {};
    window._serverDataMeta.generatedAt = now;
    window._serverDataMeta.newsCycleEnd = new Date(Date.now() + 3600000).toISOString();
    document.dispatchEvent(new CustomEvent('aio:newsUpdated', { detail: { fixture: 'news-entity-p1205' } }));
  });
  // A top-scored item renders in the important list (and is excluded from the full feed).
  // Arrivals are accepted explicitly so they do not replace the reader's focused card.
  await page.waitForFunction(() => document.querySelector('[data-news-updates]')?.hidden === false);
  await page.locator('[data-news-updates]').click();
  await page.waitForFunction(() => document.getElementById('page-market-news')?.textContent?.includes('네비우스 $NBIS'));
  const newsEntityRoute = await page.evaluate(() => {
    const card = [...document.querySelectorAll('#page-market-news .news-item-card')].find((node) => node.textContent.includes('네비우스'));
    return {
      text: card?.textContent || '',
      imgCount: card?.querySelectorAll('img').length || 0,
      scriptCount: card?.querySelectorAll('script').length || 0,
      onerrorCount: card?.querySelectorAll('[onerror]').length || 0,
      doubleDecoded: (card?.textContent || '').includes('$DOUBLE'),
      xssExecuted: window.__aioNewsXssExecuted === true
    };
  });
  if (!newsEntityRoute.text.includes('네비우스 $NBIS 한글 안전') || newsEntityRoute.imgCount || newsEntityRoute.scriptCount || newsEntityRoute.onerrorCount || newsEntityRoute.doubleDecoded || newsEntityRoute.xssExecuted) throw new Error(`news text entity/XSS contract failed: ${JSON.stringify(newsEntityRoute)}`);
  // P2834 (checked on news.js source text only until now): the filter panel belongs to 전체 뉴스. A search that matches no
  // article empties that list, while 중요 뉴스 keeps its story and the breaking note never says a filter is on. Before that
  // fix the important pool read the filtered list, so the NBIS story left 중요 뉴스 with the search.
  const importantHasNbis = () => page.evaluate(() => (document.getElementById('news-important-list')?.textContent || '').includes('네비우스'));
  if (!(await importantHasNbis())) throw new Error('news filter fixture: the top-scored NBIS story must open in 중요 뉴스');
  const searchFeed = (value) => page.evaluate((text) => { const input = document.getElementById('news-filter-query'); input.value = text; input.dispatchEvent(new Event('search')); }, value);
  await searchFeed('zzqx-no-article-matches');
  // The 전체 뉴스 status line saying 필터 적용 is the proof the search was applied and the page repainted.
  await page.waitForFunction(() => /필터 적용|검색 결과/.test(document.getElementById('market-news-count')?.textContent || ''));
  const filteredNews = await page.evaluate(() => ({
    important: (document.getElementById('news-important-list')?.textContent || '').includes('네비우스'),
    feedCards: document.querySelectorAll('#live-news-feed .news-item-card').length,
    breaking: document.getElementById('news-intraday-title')?.textContent || null
  }));
  await searchFeed('');
  await page.waitForFunction(() => !/필터 적용/.test(document.getElementById('market-news-count')?.textContent || ''));
  if (!filteredNews.important || filteredNews.feedCards || /필터 적용/.test(filteredNews.breaking || '')) throw new Error(`v60.86 a 전체 뉴스 filter must not reach 중요 뉴스 or the breaking list: ${JSON.stringify(filteredNews)}`);
  // v61.04: 전체 뉴스's search covers both lanes. A story only in the later rows is found by its Korean title and its
  // original title and marked 이후 속보; the 중요 story is found too, marked 마감 묶음; nothing found names both ranges.
  {
    const saved = await page.evaluate(() => {
      const before = { intraday: window._serverNewsIntraday, cycleEnd: window._serverDataMeta.newsCycleEnd };
      const nowMs = Date.now();
      window._serverDataMeta.newsCycleEnd = new Date(nowMs - 3600000).toISOString();
      window._serverNewsIntraday = [{ title: 'Fixture Halia acquisition agreed', titleKo: '픽스처할리아 인수 합의', link: 'https://example.test/halia', source: 'Browser Fixture', publishedAt: new Date(nowMs - 600000).toISOString(), topic: 'equity', market: 'us', score: 60, provisional: true }];
      window.__aioSavedNewsLanes = before;
      return true;
    });
    const laneOf = (text) => page.evaluate((words) => [...document.querySelectorAll('#live-news-feed .news-item-card')].filter((card) => card.textContent.includes(words)).map((card) => card.dataset.newsLane || ''), text);
    const searched = async (value, words) => { await searchFeed(value); await page.waitForFunction((w) => /검색 결과/.test(document.getElementById('market-news-count')?.textContent || '') && (!w || document.getElementById('live-news-feed')?.textContent.includes(w)), words, { timeout: 5000 }).catch(() => {}); return laneOf(words); };
    const byKorean = await searched('픽스처할리아', '픽스처할리아');
    const byOriginal = await searched('Fixture Halia', '픽스처할리아');
    const important = await searched('네비우스', '네비우스');
    await searchFeed('zzqx-no-article-matches');
    await page.waitForFunction(() => /검색 결과/.test(document.getElementById('market-news-count')?.textContent || ''));
    const emptyText = await page.evaluate(() => document.querySelector('#live-news-feed .nws-empty')?.textContent || '');
    await page.evaluate(() => { const before = window.__aioSavedNewsLanes; window._serverNewsIntraday = before.intraday; window._serverDataMeta.newsCycleEnd = before.cycleEnd; delete window.__aioSavedNewsLanes; });
    await searchFeed('');
    await page.waitForFunction(() => !/필터 적용|검색 결과/.test(document.getElementById('market-news-count')?.textContent || ''));
    if (!saved || byKorean.join() !== 'later' || byOriginal.join() !== 'later' || important.join() !== 'closed' || !/마감 묶음/.test(emptyText) || !/이후 속보/.test(emptyText)) {
      throw new Error(`v61.04 전체 뉴스 search must find later rows by Korean and original title (이후 속보), the 중요 story (마감 묶음), and name both ranges when empty: ${JSON.stringify({ byKorean, byOriginal, important, emptyText })}`);
    }
  }
  // A server backstop item from an older cycle stays stale; only the latest cycle is trusted.
  const backstopCycle = await page.evaluate(() => {
    const contract = { newsCyclePolicy: 'kst-0800-completed-24h', windowHours: 24 };
    const nowMs = Date.now();
    const item = (cycleEndAgoH, pubAgoH) => ({ title: 'backstop fixture', source: 'Reuters', link: 'https://example.test/b', score: 80, topic: 'equity', contentDepth: 'summary', summary: 'x'.repeat(60),
      pubDate: new Date(nowMs - pubAgoH * 3600000).toISOString(), _serverBackstop: true, newsCyclePolicy: contract.newsCyclePolicy,
      newsCycleStart: new Date(nowMs - (cycleEndAgoH + 24) * 3600000).toISOString(), newsCycleEnd: new Date(nowMs - cycleEndAgoH * 3600000).toISOString() });
    const old = window._aioNormalizeNewsItem('market-news', item(30, 43.2), contract, nowMs, null);
    const latest = window._aioNormalizeNewsItem('market-news', item(2, 10), contract, nowMs, null);
    return { oldTrusted: old.serverCycleTrusted, oldStatus: old.verificationStatus, latestTrusted: latest.serverCycleTrusted };
  });
  if (backstopCycle.oldTrusted || backstopCycle.oldStatus !== 'stale' || !backstopCycle.latestTrusted) throw new Error(`P1403 server backstop cycle trust wrong: ${JSON.stringify(backstopCycle)}`);
  await page.evaluate(() => window.AIO_ARCH.navigate('macro'));
  await page.waitForFunction(() => document.getElementById('page-macro')?.dataset.aioArchitectureRoute === 'macro');
  // 거시 경제 is one native indicator board; the storyline, regime pill, curve canvas and 2Y/2s10s sinks are retired.
  // A group's cards are built when it first opens, so the reader's tap on 물가 comes first.
  // v60.71: the release cards are the 물가 chapter's raw table, and each axis row is the head of its chapter.
  const readMacroRoute = () => page.evaluate(() => { const fold = document.querySelector('#macro-chapters [data-chapter="inflation"] details.macro-group-fold'); if (fold) fold.open = true; const card = (pattern) => [...document.querySelectorAll('#macro-chapters [data-chapter="inflation"] .macro-stat')].find((node) => pattern.test(node.querySelector('.macro-stat-label')?.textContent || ''))?.textContent || ''; return {
    pageExists: !!document.getElementById('page-macro'),
    renderer: document.getElementById('page-macro')?.dataset.aioArchitectureRenderer || null,
    macroRenderer: document.getElementById('page-macro')?.dataset.aioMacroRenderer || null,
    boardRenderer: document.getElementById('macro-board')?.dataset.aioMacroBoardRenderer || null,
    cpiCard: card(/^CPI/),
    pceCards: card(/^PCE/) + card(/^근원 PCE/),
    impactAxes: [...document.querySelectorAll('#macro-chapters .mx-ch__axis')].map((node) => node.dataset.axis).filter((id) => id !== 'volatility'),
    headRows: [...document.querySelectorAll('#macro-axes .mx-heads__row')].map((node) => node.dataset.chapter),
    regimeLabel: document.querySelector('#macro-regime .macro-regime-label')?.textContent || '',
    rawLiveSinkCount: document.querySelectorAll('#page-macro [data-live-price], #page-macro [data-live-chg]').length,
    nativeLiveSinkCount: document.querySelectorAll('#page-macro[data-aio-architecture-renderer="native"] [data-live-price], #page-macro[data-aio-architecture-renderer="native"] [data-live-chg]').length,
    retired: ['macro-storyline', 'macro-regime-pill', 'yieldCurveChart', 'macro-2y-value', 'macro-spread-value', 'thermometer-fill', 'macro-scenario-sum'].filter((id) => document.getElementById(id))
  }; });
  // A data refresh repaints the board and closes the group, so the tap and the read are one step, repeated until the card is there.
  let macroRoute = await readMacroRoute();
  for (let tries = 0; !macroRoute.cpiCard && tries < 40; tries += 1) { await page.waitForTimeout(250); macroRoute = await readMacroRoute(); }
  if (macroRoute.boardRenderer !== 'native' || !/3\.1%/.test(macroRoute.cpiCard) || !/12월분/.test(macroRoute.cpiCard) /* v60.11: the snapshot month is later than any pinned history month, so the card reads the snapshot (a newer history month wins since v60.10) */ || !/목표 2%보다 0\.9%p 높음.*목표 2%보다 0\.8%p 높음/.test(macroRoute.pceCards) || macroRoute.impactAxes.join(',') !== 'credit,growth,inflation,rates,policy,commodities' || macroRoute.headRows[0] !== 'credit' || !macroRoute.regimeLabel.trim() || macroRoute.retired.length || macroRoute.rawLiveSinkCount !== macroRoute.nativeLiveSinkCount) throw new Error(`P1425/P1426 거시 경제 board failed: ${JSON.stringify(macroRoute)}`);

  // QA-CRED-05/P1264: 공유 Worker만 있는 환경에서 (a) 매크로의 FRED 계열 값은 출처 라벨과 함께
  // 표시되고, (b) 개인 키를 실은 URL은 공유 Worker로 중계되지 않으며 PRIVATE_ROUTE_REQUIRED
  // 사유 힌트로 거부된다 — 릴레이 2순위 배선이 개인 키를 공유 Worker에 넘기지 않는다는 것을
  // 브라우저에서 확인한다.
  // Half (a) read #macro-2y-value, retired above, so it was skipped on every run; source
  // names also moved off the numbers into the folded 데이터 출처. Only the live half (b) is asserted.
  const cred05 = await page.evaluate(async () => {
    let failure = null;
    try {
      await window.fetchViaProxy('https://api.stlouisfed.org/fred/series/observations?series_id=DGS2&api_key=PERSONAL_KEY', { timeout: 1500, parseJson: true });
    } catch (err) {
      failure = { code: (err && err.code) || null, hint: (err && err.hint) || '' };
    }
    return { failure };
  });
  if (!cred05.failure || cred05.failure.code !== 'PRIVATE_ROUTE_REQUIRED' || !/개인 키/.test(cred05.failure.hint) || !/공유 Worker/.test(cred05.failure.hint)) {
    throw new Error(`QA-CRED-05 a credential-bearing URL must be rejected with PRIVATE_ROUTE_REQUIRED and a reason hint under shared-worker-only routing: ${JSON.stringify(cred05)}`);
  }

  await page.evaluate(() => window.AIO_ARCH.navigate('fxbond'));
  await page.waitForFunction(() => document.getElementById('page-fxbond')?.dataset.aioArchitectureRoute === 'fxbond');
  // 금리와 환율 = official curve, real yield/breakeven/credit, dollar/won/yen/10Y close-basis cards.
  const fxbondRoute = await page.evaluate(() => ({
    pageExists: !!document.getElementById('page-fxbond'),
    renderer: document.getElementById('page-fxbond')?.dataset.aioArchitectureRenderer || null,
    fxbondRenderer: document.getElementById('page-fxbond')?.dataset.aioFxbondRenderer || null,
    boardRenderer: document.getElementById('page-fxbond')?.dataset.aioRatesBoardRenderer || null,
    yields: [...document.querySelectorAll('#rates-yields .rates-yield-value')].map((node) => node.textContent),
    spreads: document.getElementById('rates-spreads')?.textContent || '',
    curveFact: document.getElementById('rates-curve-fact')?.textContent || '',
    // The face names the curve's movement; the level sentence ("…%p 높습니다") is the raw line under it.
    curveRaw: document.getElementById('rates-spread-3m')?.textContent || '',
    impactAxes: [...document.querySelectorAll('#rates-axes .macro-axis')].map((node) => node.dataset.axis),
    fxCards: [...document.querySelectorAll('#rates-fx-grid .trend-card')].map((node) => node.dataset.metric),
    rawLiveSinkCount: document.querySelectorAll('#page-fxbond [data-live-price], #page-fxbond [data-live-chg]').length,
    nativeLiveSinkCount: document.querySelectorAll('#page-fxbond[data-aio-architecture-renderer="native"] [data-live-price], #page-fxbond[data-aio-architecture-renderer="native"] [data-live-chg]').length,
    retired: ['fxbond-risk-pill', 'yc-inversion-badge', 'carry-score-bar', 'cam-verdict-text', 'sc-2s10s', 'fxbond-tnx-trend', 'koreaCurveChart'].filter((id) => document.getElementById(id))
  }));
  // The same measure must read the same on every screen (P1428). v60.85: the home F&G chip left 오늘, so 투자 심리 is
  // the one screen printing the day change; the shared rule table below is what both read.
  const rulesShared = await page.evaluate(async () => {
    const { RULES } = await import(new URL('src/domain/rules/thresholds.js', document.baseURI).href);
    return RULES.credit.stressAtBp === 450 && RULES.credit.widen5dBp === 25;
  });
  if (!rulesShared) throw new Error('P1428 shared rule table missing or changed without updating the guide');
  if (fxbondRoute.boardRenderer !== 'native' || !['4.85%', '4.99%', '5.11%', '5.45%', '5.40%'].every(((at) => (v) => (at = fxbondRoute.yields.indexOf(v, at) + 1) > 0)(0)) || fxbondRoute.yields.length > 12 /* P1685 key tenors in order; v58.56 curve carries up to 11 maturities */ || !/\+0\.26%p/.test(fxbondRoute.spreads) || !/\+0\.41%p/.test(fxbondRoute.spreads) || !/^곡선 움직임: /.test(fxbondRoute.curveFact) || !/0\.26%p 높습니다/.test(fxbondRoute.curveRaw) ||fxbondRoute.impactAxes.join(',') !== 'korea' /* P1505: duplicated macro axes removed */ || fxbondRoute.fxCards.join(',') !== 'usdkrw,dxy,usdjpy' /* the won leads (the decomposition above reads it), the dollar index as its first factor; no 10-year close card */ || fxbondRoute.retired.length || fxbondRoute.rawLiveSinkCount !== fxbondRoute.nativeLiveSinkCount) throw new Error(`P1425 금리와 환율 board failed: ${JSON.stringify(fxbondRoute)}`);
  // v60.19 (Codex audit fx-refresh-focus): a normal refresh re-render rebuilds the 자산군 section; the reader's window and
  // focus survive it (the window on the section host, focus through behaviors/focus-continuity.js installed after boot).
  const assetRefresh = await page.evaluate(async () => {
    window.showPage?.('fxbond');
    for (let waited = 0; !document.getElementById('page-fxbond')?.classList.contains('active') && waited < 3000; waited += 50) await new Promise((resolve) => setTimeout(resolve, 50));
    window._aioShowPageView?.('page-fxbond', 'assets');
    await new Promise((resolve) => setTimeout(resolve, 100));
    const before = document.querySelector('#rates-assets .sx-seg button[data-window="m1"]');
    if (!before) return { missing: true };
    before.click();
    // The window's summary is the view's headline sentence (the shared .rates-headline), not a caption line.
    // When the day's cross-asset event leads (assetsDayLine), head-rank.js moves the window's ranking into the head's lede.
    const summary = () => { const head = document.querySelector('#rates-assets .rates-headline'); const lede = head?.nextElementSibling?.matches?.('[data-head-lede]') ? head.nextElementSibling : null; return `${head?.textContent || ''} ${lede?.textContent || ''}`.trim(); };
    const summaryBefore = summary();
    before.focus();
    const focusedBefore = document.activeElement === before;
    document.dispatchEvent(new Event('aio:refresh:done'));
    window.dispatchEvent(new Event('aio:refresh:done'));
    for (let waited = 0; before.isConnected && waited < 3000; waited += 50) await new Promise((resolve) => setTimeout(resolve, 50));
    await new Promise((resolve) => setTimeout(resolve, 50));
    const pressed = document.querySelector('#rates-assets .sx-seg button[aria-pressed="true"]');
    return { focusedBefore, rebuilt: !before.isConnected, pressed: pressed?.dataset.window || null, focused: document.activeElement === pressed, active: document.activeElement?.tagName, summaryBefore, summaryAfter: summary() };
  });
  if (!assetRefresh.rebuilt || assetRefresh.pressed !== 'm1' || !assetRefresh.focused) throw new Error(`v60.19 자산군 window or focus lost on a refresh re-render: ${JSON.stringify(assetRefresh)}`);
  // The head may open with the day's cross-asset event (assetsDayLine); the window's ranking follows it.
  if (!assetRefresh.summaryBefore.includes('최근 1개월') || !assetRefresh.summaryAfter.includes('최근 1개월')) throw new Error(`v60.21 자산군 요약이 선택 기간과 다릅니다: ${JSON.stringify(assetRefresh)}`);
  await page.evaluate(() => window.AIO_ARCH.navigate('breadth'));
  await page.waitForFunction(() => document.getElementById('page-breadth')?.dataset.aioArchitectureRoute === 'breadth');
  // The breadth page is the native trend-card board (ten dated series in three groups + one judgement).
  const breadthRoute = await page.evaluate(() => ({
    pageExists: !!document.getElementById('page-breadth'),
    renderer: document.getElementById('page-breadth')?.dataset.aioArchitectureRenderer || null,
    breadthRenderer: document.getElementById('page-breadth')?.dataset.aioBreadthRenderer || null,
    boardRenderer: document.getElementById('page-breadth')?.dataset.aioBreadthBoardRenderer || null,
    state: document.getElementById('breadth-state')?.textContent || '',
    retired: ['breadth-signal-val', 'breadth-diag-text', 'breadth-mcclellan-summary', 'bp-50ma-chart'].filter((id) => document.getElementById(id))
  }));
  await page.evaluate(() => window.AIO_ARCH.navigate('themes'));
  await page.waitForFunction(() => document.getElementById('page-themes')?.dataset.aioArchitectureRoute === 'themes');
  const themesRoute = await page.evaluate(() => ({
    pageExists: !!document.getElementById('page-themes'),
    renderer: document.getElementById('page-themes')?.dataset.aioArchitectureRenderer || null,
    themesRenderer: document.getElementById('rrg-quadrant-cards')?.dataset.aioThemesRenderer || null,
    rrgStatusRenderer: document.getElementById('rrg-chart-status')?.dataset.aioRrgStatusRenderer || null,
    rrgStatusText: document.getElementById('rrg-chart-status')?.textContent || '',
    rrgChartRenderer: document.getElementById('rrg-canvas')?.dataset.aioRrgChartRenderer || null,
    rrgCanvasSize: [document.getElementById('rrg-canvas')?.width || 0, document.getElementById('rrg-canvas')?.height || 0],
    performanceNarrativeRetired: !document.getElementById('sector-perf-analysis'), // 섹터 흐름 분석 box retired
    rrgCanvasCssWidth: document.getElementById('rrg-canvas')?.getBoundingClientRect().width || 0,
    rrgFrameWidth: document.getElementById('rrg-canvas-frame')?.clientWidth || 0,
    rrgCanvasInAdvancedFold: !!document.getElementById('rrg-canvas')?.closest('.aio-page-advanced-toggle'),
    performanceBarsRenderer: document.getElementById('sector-perf-bars')?.dataset.aioThemePerformanceBarsRenderer || null,
    performanceBarsRowCount: document.querySelectorAll('#sector-perf-bars [data-theme-performance-row]').length,
    performanceBarsText: document.getElementById('sector-perf-bars')?.textContent || '',
    rawPrimarySinkCount: document.querySelectorAll('#page-themes #rrg-quadrant-cards, #page-themes #rrg-rotation-read').length,
    nativePrimarySinkCount: document.querySelectorAll('#page-themes[data-aio-architecture-renderer="native"] #rrg-quadrant-cards[data-aio-themes-renderer="native"], #page-themes[data-aio-architecture-renderer="native"] #rrg-rotation-read').length,
    quadrantCount: document.querySelectorAll('#page-themes #rrg-quadrant-cards [data-theme-quadrant]').length
  }));
  await page.evaluate(() => window.showThemeDetail?.(window.THEME_MAP?.[0]?.id || 'defense'));
  const themeDetailInvocation = await page.evaluate(() => ({
    showThemeDetailType: typeof window.showThemeDetail,
    themeMapFirst: window.THEME_MAP?.[0]?.id || null,
    panelDisplay: document.getElementById('theme-detail-panel')?.style.display || null,
    panelRenderer: document.getElementById('theme-detail-panel')?.dataset.aioThemeDetailPanelRenderer || null,
    hostHidden: document.getElementById('theme-detail-native-summary')?.hidden ?? null,
    stateSelectedId: window.AIO_ARCH?.getState?.()?.themes?.selectedId || null,
    stateDetail: window.AIO_ARCH?.getState?.()?.themes?.selectedDetail || null
  }));
  if (themesRoute.renderer !== 'native' || themesRoute.themesRenderer !== 'native' || themesRoute.rrgStatusRenderer !== 'native' || !themesRoute.rrgStatusText.trim() || themesRoute.rrgChartRenderer !== 'native' || themesRoute.rrgCanvasSize[0] < 300 || themesRoute.rrgCanvasSize[1] < 180 || !themesRoute.performanceNarrativeRetired || themesRoute.rrgCanvasInAdvancedFold || (themesRoute.rrgFrameWidth > 0 && themesRoute.rrgCanvasCssWidth > themesRoute.rrgFrameWidth + 1) || themesRoute.performanceBarsRenderer !== 'native' || !themesRoute.performanceBarsText.trim() || themesRoute.nativePrimarySinkCount !== themesRoute.rawPrimarySinkCount) throw new Error(`themes native primary/chart/status/cycle/narrative/bars boundary failed: ${JSON.stringify(themesRoute)}`);
  if (themeDetailInvocation.showThemeDetailType !== 'function') throw new Error(`theme-detail invocation unavailable: ${JSON.stringify(themeDetailInvocation)}`);
  if (themeDetailInvocation.panelDisplay !== 'block' || themeDetailInvocation.panelRenderer !== 'native') throw new Error(`theme-detail native panel state did not open: ${JSON.stringify(themeDetailInvocation)}`);
  if (themeDetailInvocation.hostHidden !== false) throw new Error(`theme-detail native summary did not open: ${JSON.stringify(themeDetailInvocation)}`);
  await page.waitForFunction(() => {
    const host = document.getElementById('theme-detail-native-summary');
    return host && !host.hidden && host.textContent.trim().length > 0;
  });
  const themeDetailRoute = await page.evaluate(() => ({
    panelExists: !!document.getElementById('theme-detail-panel'),
    panelRenderer: document.getElementById('theme-detail-panel')?.dataset.aioThemeDetailPanelRenderer || null,
    panelDisplay: document.getElementById('theme-detail-panel')?.style.display || null,
    nativeSummaryExists: !!document.getElementById('theme-detail-native-summary'),
    nativeSummaryHidden: document.getElementById('theme-detail-native-summary')?.hidden ?? true,
    nativeSummaryText: document.getElementById('theme-detail-native-summary')?.textContent || '',
    nativeCompositionExists: !!document.getElementById('theme-detail-native-composition'),
    nativeCompositionHidden: document.getElementById('theme-detail-native-composition')?.hidden ?? true,
    nativeCompositionText: document.getElementById('theme-detail-native-composition')?.textContent || '',
    nativeLeadersExists: !!document.getElementById('theme-detail-native-leaders'),
    nativeLeadersHidden: document.getElementById('theme-detail-native-leaders')?.hidden ?? true,
    nativeLeaderCardCount: document.querySelectorAll('#theme-detail-native-leaders [data-action="showTicker"]').length,
    nativePlaybookExists: !!document.getElementById('theme-detail-native-playbook'), // v60.85: the five same-day panels left the detail (the head's member median and the chips carry the day)
    legacyContentExists: !!document.getElementById('theme-detail-legacy-content'),
    legacyContentEmpty: (document.getElementById('theme-detail-legacy-content')?.textContent || '').trim().length === 0,
    renderer: document.getElementById('page-themes')?.dataset.aioArchitectureRenderer || null
  }));
  if (!themeDetailRoute.panelExists || themeDetailRoute.panelRenderer !== 'native' || themeDetailRoute.panelDisplay !== 'block' || !themeDetailRoute.nativeSummaryExists || themeDetailRoute.nativeSummaryHidden || !themeDetailRoute.nativeCompositionExists || themeDetailRoute.nativeCompositionHidden || !themeDetailRoute.nativeCompositionText.trim() || !themeDetailRoute.nativeLeadersExists || themeDetailRoute.nativeLeadersHidden || themeDetailRoute.nativeLeaderCardCount < 1 || !themeDetailRoute.nativePlaybookExists || !themeDetailRoute.legacyContentExists || !themeDetailRoute.legacyContentEmpty || themeDetailRoute.renderer !== 'native') throw new Error(`theme-detail native panel/summary/composition/leaders/playbook/retired-legacy boundary failed: ${JSON.stringify(themeDetailRoute)}`);
  await page.evaluate(() => window.closeThemeDetail?.());
  await page.evaluate(() => window.showTicker('NVDA'));
  await page.waitForFunction(() => document.getElementById('page-ticker')?.dataset.aioArchitectureRoute === 'ticker');
  await page.waitForFunction(() => document.getElementById('ticker-hero-name')?.textContent === 'NVDA', { timeout: 10000 });
  const tickerRoute = await page.evaluate(() => ({
    pageExists: !!document.getElementById('page-ticker'),
    renderer: document.getElementById('page-ticker')?.dataset.aioArchitectureRenderer || null,
    rawPrimarySinkCount: document.querySelectorAll('#page-ticker #ticker-hero-name, #page-ticker #ticker-hero-fullname, #page-ticker #ticker-hero-price, #page-ticker #ticker-hero-chg').length,
    nativePrimarySinkCount: document.querySelectorAll('#page-ticker[data-aio-architecture-renderer="native"] #ticker-hero-name, #page-ticker[data-aio-architecture-renderer="native"] #ticker-hero-fullname, #page-ticker[data-aio-architecture-renderer="native"] #ticker-hero-price, #page-ticker[data-aio-architecture-renderer="native"] #ticker-hero-chg').length,
    primaryValues: ['ticker-hero-name', 'ticker-hero-fullname', 'ticker-hero-price', 'ticker-hero-chg'].map((id) => document.getElementById(id)?.textContent || null),
    pnlRenderer: document.getElementById('ticker-hero-value')?.dataset.aioTickerPnlRenderer || null,
    pnlText: document.getElementById('ticker-hero-value')?.textContent || '',
    pnlParentRenderer: document.getElementById('ticker-hero-pnl')?.dataset.aioTickerPnlRenderer || null,
    extensionRenderer: document.getElementById('ticker-hero-ext')?.dataset.aioTickerExtensionRenderer || null,
    extensionDisplay: document.getElementById('ticker-hero-ext')?.style.display || '',
    extensionText: document.getElementById('ticker-hero-ext')?.textContent || '',
    retiredCandleSection: !!document.getElementById('ticker-candle-symbol') || !!document.getElementById('realtime-pattern-indicator'),
    subject: String(window._aioLastOpenedSymbol || '').toUpperCase(),
    searchBeforeRead: (() => { const search = document.getElementById('ticker-search-open'); const read = document.getElementById('ticker-company'); /* v60.31: the company overview is the reading */ return !!(search && read && (search.compareDocumentPosition(read) & Node.DOCUMENT_POSITION_FOLLOWING)); })(),
  }));
  // 종목 is company analysis (개요, 재무 공시); its price chart is 기술적 분석's analysis slot (ci-chart-scale drives it).
  await page.waitForFunction(() => /재무 한눈에/.test(document.getElementById('ticker-company')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
  tickerRoute.companyOverview = await page.evaluate(() => !document.getElementById('ticker-company')?.hidden && /재무 한눈에/.test(document.getElementById('ticker-company')?.textContent || ''));
  if (!tickerRoute.companyOverview) throw new Error(`v60.31 ticker company overview failed: ${JSON.stringify(tickerRoute)}`);
  const tickerLayout = await page.evaluate(() => ({
    innerTabs: document.querySelectorAll('#page-ticker [data-ticker-tab]').length,
    // 개요, 쟁점과 전망 and 사업 (the business account and value chain moved off 개요) are views of the ticker page, each a hub tab.
    hubTabs: [...document.querySelectorAll('#aio-hub-tabs .aio-hub-tab')].map((tab) => [tab.dataset.arg, tab.dataset.hubView].filter(Boolean).join(':')),
    // The 차트 tab is retired; the subject line links to 기술적 분석 instead.
    chartLink: document.querySelector('#aio-hub-tabs .aio-hub-subject-chart')?.dataset.action || ''
  }));
  if (tickerLayout.innerTabs !== 0 || tickerLayout.hubTabs.join(',') !== 'ticker:overview,ticker:outlook,ticker:business,fundamental' || tickerLayout.chartLink !== 'aioOpenMarketChart') throw new Error(`P1430 ticker summary layout failed: ${JSON.stringify(tickerLayout)}`);
  // The 종목 reading and its theme line are retired; a theme opened from another screen (showThemeDetail, the
  // knowledge views' theme links) still hands the detail over to 테마 lazily. NVDA's own leader theme is the fixture.
  const relatedThemeId = await page.evaluate(() => (window.THEME_MAP || []).find((theme) => (theme.leaders || []).includes('NVDA'))?.id || null);
  if (!relatedThemeId) throw new Error('no THEME_MAP theme lists NVDA as a leader');
  await page.evaluate((themeId) => window.showThemeDetail(themeId), relatedThemeId);
  await page.waitForFunction((themeId) => {
    const pageNode = document.getElementById('page-themes');
    const panel = document.getElementById('theme-detail-panel');
    const summary = document.getElementById('theme-detail-native-summary');
    return pageNode?.classList.contains('active')
      && panel?.style.display === 'block'
      && panel?.dataset.currentTheme === themeId
      && summary?.hidden === false
      && /구성 기준(일 미검증| \d{4}-\d{2}-\d{2})/.test(document.querySelector('#page-themes .thp-summary-title')?.title || '') /* P1588: reviewed membership states its date (hover) */;
  }, relatedThemeId, { timeout: 10000 });
  const tickerThemeBridge = await page.evaluate((themeId) => ({
    requestedThemeId: themeId,
    activePage: document.querySelector('.page.active')?.id || null,
    panelThemeId: document.getElementById('theme-detail-panel')?.dataset.currentTheme || null,
    summaryText: document.getElementById('theme-detail-native-summary')?.textContent || '',
    pendingThemeId: window._aioOpenThemeDetailOnThemes || null
  }), relatedThemeId);
  if (tickerThemeBridge.activePage !== 'page-themes' || tickerThemeBridge.panelThemeId !== relatedThemeId || tickerThemeBridge.pendingThemeId !== null || !/' 단계입니다|지금 단계를 매기지 않았습니다/.test(tickerThemeBridge.summaryText) /* the summary opens on the theme's stage sentence */) throw new Error(`ticker-to-theme lazy route handoff failed: ${JSON.stringify(tickerThemeBridge)}`);
  // The options route is retired; its old hash must alias to sentiment instead of a stub page.
  // QA-ROUTE-19 / R666
  const optionsRetired = await page.evaluate(() => ({ pageGone: !document.getElementById('page-options'), routeGone: !(window.AIO_ALL_ROUTE_PAGE_IDS || []).includes('options'), alias: window.AIO_ROUTE_REGISTRY?.canonical?.options || null }));
  if (!optionsRetired.pageGone || !optionsRetired.routeGone || optionsRetired.alias !== 'sentiment') throw new Error(`options retirement failed: ${JSON.stringify(optionsRetired)}`);
  await page.evaluate(() => window.AIO_ARCH.navigate('fundamental'));
  await page.waitForFunction(() => document.getElementById('page-fundamental')?.dataset.aioArchitectureRoute === 'fundamental');
  const fundamentalRoute = await page.evaluate(() => ({
    pageExists: !!document.getElementById('page-fundamental'),
    renderer: document.getElementById('page-fundamental')?.dataset.aioArchitectureRenderer || null,
    rawPrimarySinkCount: document.querySelectorAll('#page-fundamental #fund-data-status').length,
    nativePrimarySinkCount: document.querySelectorAll('#page-fundamental[data-aio-architecture-renderer="native"] #fund-data-status').length,
    statusValue: document.getElementById('fund-data-status')?.textContent || null,
    sourceKind: document.getElementById('fund-data-status')?.getAttribute('data-source-kind') || null,
    reportRenderer: document.getElementById('page-fundamental')?.dataset.aioFundamentalReportRenderer || null,
    reportModel: document.getElementById('page-fundamental')?.dataset.aioSecReportModel || null,
    reportTitle: document.getElementById('fund-native-sec-title')?.textContent || '',
    reportMeta: document.getElementById('fund-native-sec-meta')?.textContent || '',
    reportMetaTitle: document.getElementById('fund-native-sec-meta')?.title || '',
    reportCoverage: document.getElementById('fund-native-sec-coverage')?.textContent || '',
    reportGridRenderer: document.getElementById('fund-native-sec-grid')?.dataset.aioSecReportRenderer || null,
    reportMetricCount: document.querySelectorAll('#fund-native-sec-grid > div').length
  }));
  await page.evaluate(() => window.AIO_ARCH.navigate('portfolio'));
  await page.waitForFunction(() => document.getElementById('page-portfolio')?.dataset.aioArchitectureRoute === 'portfolio');
  const portfolioRoute = await page.evaluate(() => ({
    pageExists: !!document.getElementById('page-portfolio'),
    renderer: document.getElementById('page-portfolio')?.dataset.aioArchitectureRenderer || null,
    heroRenderer: document.getElementById('pf-total-value')?.dataset.aioPortfolioHeroRenderer || null,
    heroValue: document.getElementById('pf-total-value')?.textContent || '',
    heroPnl: document.getElementById('pf-total-pnl')?.textContent || '',
    tableRenderer: document.getElementById('pf-positions-tbody')?.dataset.aioPortfolioTableRenderer || null,
    surfaceRenderer: document.getElementById('page-portfolio')?.dataset.aioPortfolioSurface || null,
    surfaceModel: document.getElementById('page-portfolio')?.dataset.aioPortfolioSurfaceModel || null,
    holdingCountRenderer: document.getElementById('pf-holding-count')?.dataset.aioPortfolioSurfaceRenderer || null,
    // The sector card, exposure column and position donut are retired; pin their absence.
    retiredSurfaces: ['pf-sector-breakdown', 'pf-exposure-current', 'pf-exposure-rule', 'pf-position-donut'].filter((id) => document.getElementById(id)),
    tableRowCount: document.querySelectorAll('#pf-positions-tbody tr').length,
    rawPrimarySinkCount: document.querySelectorAll('#page-portfolio #pf-analysis-status').length,
    nativePrimarySinkCount: document.querySelectorAll('#page-portfolio[data-aio-architecture-renderer="native"] #pf-analysis-status').length,
    statusValue: document.getElementById('pf-analysis-status')?.textContent || null,
    sourceKind: document.getElementById('pf-analysis-status')?.getAttribute('data-source-kind') || null,
    surfaceUse: document.getElementById('page-portfolio')?.dataset.aioPortfolioSurfaceUse || null
  }));
  if (portfolioRoute.renderer !== 'native' || portfolioRoute.heroRenderer !== 'native' || !portfolioRoute.heroValue.trim() || !portfolioRoute.heroPnl.trim() || portfolioRoute.tableRenderer !== 'native' || portfolioRoute.surfaceRenderer !== 'native' || portfolioRoute.surfaceModel !== PORTFOLIO_SURFACE_MODEL_VERSION || portfolioRoute.surfaceUse !== 'reference-only' || portfolioRoute.holdingCountRenderer !== 'native' || portfolioRoute.retiredSurfaces.length) throw new Error(`portfolio hero/table/summary native surface failed (v59.51: sector/exposure/donut retired): ${JSON.stringify(portfolioRoute)}`);
  const portfolioMath = await page.evaluate(async () => {
    const { createPortfolioPage } = await import('/src/ui/pages/portfolio.js');
    function project(portfolio, liveData = {}) {
      const doc = document.implementation.createHTMLDocument('isolated portfolio fixture');
      doc.body.innerHTML = '<section id="page-portfolio"><span id="pf-total-value"></span><span id="pf-total-pnl"></span><span id="pf-daily-chg"></span><span id="pf-daily-pct"></span><table><tbody id="pf-positions-tbody"></tbody></table></section>';
      const store = { getState: () => ({ portfolio }), subscribe: () => () => {} };
      const dispose = createPortfolioPage({ root: { _liveData: liveData }, documentRef: doc, store }).mount();
      const result = { value: doc.getElementById('pf-total-value').textContent, pnl: doc.getElementById('pf-total-pnl').textContent, daily: doc.getElementById('pf-daily-chg').textContent, pct: doc.getElementById('pf-daily-pct').textContent, cells: [...doc.querySelectorAll('td')].map((cell) => cell.textContent) };
      dispose();
      return result;
    }
    return {
      missing: project({ holdings: [{ symbol: 'ABC', shares: 10, avgCost: null, price: 110 }], cash: 0 }),
      daily: project({ holdings: [{ symbol: 'ABC', shares: 10, avgCost: 80, price: 110, dailyPct: 10 }], cash: 0 }),
      live: project({ holdings: [{ symbol: 'ABC', shares: 10, avgCost: 80, price: 100 }], cash: 100, totals: { totalValue: 1000, totalAssets: 1100 } }, { ABC: { price: 200, pct: 0, dailyPct: 0, changeBasis: 'previous-close', observedAt: new Date(Date.now() - 1000).toISOString(), source: 'runtime-test-provider', sourceKind: 'LIVE', sourceTier: 'T2_LICENSED', rightsId: 'runtime-test-rights', revisionId: 'runtime-test-r1', allowedUse: 'decision', allowedUseCeiling: 'decision', quality: { status: 'live', freshness: 'live', timestampValid: true, ageMs: 1000, freshnessMs: 15 * 60 * 1000 } } })
    };
  });
  if (portfolioMath.missing.pnl !== '—' || portfolioMath.missing.cells[5] !== '매수가 없음' /* v59.51: empty cells name why */ || portfolioMath.daily.daily !== '—' || portfolioMath.daily.pct !== '—' || portfolioMath.live.value !== '$2,100' || portfolioMath.live.pnl !== '+$1,200' || portfolioMath.live.daily !== '$0' || !portfolioMath.live.cells.includes('$200.00')) throw new Error('portfolio valuation regression: ' + JSON.stringify(portfolioMath));
  // Owner 2026-11-19 ("탭 없애고 연결"): the 종목 › 차트 tab is retired; `technical` is a derived view that opens 기술적 분석,
  // whose page holds the one analysis slot (stock-chart.js) after its two views (replaces the 2026-10-18 chart-first
  // order on the 차트 tab). The 0-100 health score and the retired 차트 tab blocks must stay gone.
  await page.evaluate(() => window.AIO_ARCH.navigate('technical'));
  await page.waitForFunction(() => document.getElementById('page-charts')?.dataset.aioArchitectureRoute === 'charts' && document.getElementById('page-charts')?.classList.contains('active'));
  // The slot is the 종목 분석 view and draws when that view is first shown.
  await page.evaluate(() => window._aioShowPageView?.('page-charts', 'analysis'));
  await page.waitForFunction(() => document.getElementById('stock-chart-section')?.dataset.aioStockChart === 'installed', null, { timeout: 15000 }).catch(() => {});
  const technicalRoute = await page.evaluate(() => {
    window.computeMarketHealth?.();
    const pageNode = document.getElementById('page-charts');
    return {
      renderer: pageNode?.dataset.aioArchitectureRenderer || null,
      technicalShellEmpty: document.getElementById('page-technical')?.childElementCount === 0,
      slots: document.querySelectorAll('#stock-chart-section').length,
      slotOnCharts: !!pageNode?.querySelector(':scope > #stock-chart-section'),
      hubChartTab: !!document.querySelector('#aio-hub-tabs [data-arg="technical"]'),
      retiredScore: !!document.getElementById('health-score-display') || !!document.getElementById('health-components'),
      stockChartForm: document.getElementById('stock-chart-section')?.dataset.aioStockChart || null, // Install state moved off the retired form
      retiredTechnicalBlocks: ['stock-chart-form', 'vis-technical', 'tech-indicators-live', 'mtf-analysis', 'pattern-signals', 'institutional-technical-brief', 'tv-chart-technical', 'kr-health-val', 'tech-regime-summary'].filter((id) => document.getElementById(id)),
      candleTitle: document.getElementById('stock-chart-title')?.textContent || '',
      retiredCandle: !!document.getElementById('tech-candle-chart')
    };
  });
  if (technicalRoute.renderer !== 'native' || !technicalRoute.technicalShellEmpty || technicalRoute.slots !== 1 || !technicalRoute.slotOnCharts || technicalRoute.hubChartTab || technicalRoute.retiredScore || technicalRoute.stockChartForm !== 'installed' || technicalRoute.retiredTechnicalBlocks.length || !technicalRoute.candleTitle.trim() || technicalRoute.retiredCandle) throw new Error(`2026-11-19 technical → charts analysis slot surface failed: ${JSON.stringify(technicalRoute)}`);
  await page.evaluate(() => window.AIO_ARCH.navigate('signal'));
  await page.waitForFunction(() => document.getElementById('page-signal')?.dataset.aioArchitectureRoute === 'signal');
  // Check actual paint with live quote state present. A failed async renderer used to leave the cross-market link empty.
  await page.evaluate(() => { window._liveData ||= {}; });
  await page.waitForFunction(() => document.querySelector('#regime-board [data-axis]'));
  await page.evaluate(() => {
    const watch = document.getElementById('regime-watch-title');
    (watch.closest('section').hidden ? document.getElementById('regime-rebound') : watch).scrollIntoView();
  });
  await page.waitForFunction(() => document.querySelector('#regime-cross-list [data-arg="breadth"]'), null, { timeout: 15000 });
  // The 시장 상태 screen is the native six-axis regime board; the legacy signal dashboard
  // writer must not overwrite it (fence), and every axis states evidence and a flip condition.
  await page.waitForFunction(() => document.querySelectorAll('#regime-board [data-axis]').length >= 6, null, { timeout: 30000 });
  const signalRoute = await page.evaluate(() => {
    const primarySelectors = '#regime-overall, #regime-basis, #regime-board';
    const overall = document.getElementById('regime-overall');
    const before = overall?.textContent || '';
    if (overall) overall.textContent = 'NATIVE-FENCE';
    window.refreshSignalDashboard?.();
    const fenceValue = { overall: overall?.textContent || '' };
    if (overall) overall.textContent = before;
    const axes = [...document.querySelectorAll('#regime-board [data-axis]')];
    return {
      pageExists: !!document.getElementById('page-signal'),
      renderer: document.getElementById('page-signal')?.dataset.aioArchitectureRenderer || null,
      signalRenderer: document.getElementById('page-signal')?.dataset.aioSignalRenderer || null,
      regimeRenderer: document.getElementById('page-signal')?.dataset.aioRegimeRenderer || null,
      rawPrimarySinkCount: document.querySelectorAll(`#page-signal ${primarySelectors}`).length,
      nativePrimarySinkCount: document.querySelectorAll(`#page-signal[data-aio-architecture-renderer="native"] ${primarySelectors}`).length,
      // P1628 · v60.31 (안 A): the flip condition is the row's second line on the face; the evidence rows are that axis's group
      // in the one raw-table fold (#regime-raw).
      // One cell per factor: the flip condition is the distance chip on the face ("중립까지 -3%p") with the condition as its
      // hover; the 상태가 바뀌는 조건 row stays in the raw table.
      axes: axes.map((node) => { const dist = node.querySelector('.ind-row__dist'); return { id: node.dataset.axis, state: node.dataset.state, flip: !!(dist?.textContent.trim() && dist.title.trim()), evidence: document.querySelectorAll(`#regime-raw [data-raw-axis="${node.dataset.axis}"] td`).length }; }),
      retired: ['score-gauge-val', 'score-adjustments-container', 'sig-sw-btn', 'entry-check-summary'].filter((id) => document.getElementById(id)),
      overall: before,
      fenceValue
    };
  });
  if (signalRoute.renderer !== 'native' || signalRoute.signalRenderer !== 'native' || signalRoute.regimeRenderer !== 'native'
    || signalRoute.rawPrimarySinkCount !== 3 || signalRoute.nativePrimarySinkCount !== 3 || signalRoute.fenceValue.overall !== 'NATIVE-FENCE'
    || signalRoute.retired.length || !signalRoute.overall.trim()
    || signalRoute.axes.length < 6 || signalRoute.axes.some((row) => row.state !== 'unknown' && (!row.evidence || !row.flip)))
    throw new Error(`P1392 signal regime board failed: ${JSON.stringify(signalRoute)}`);
  // P1352 → v58.52: the pulse never shows a fabricated number. It shows the 시장 상태 verdict (or 판정 보류) and no longer reads
  // the retired swing score, so a throwing computeTradingScore changes nothing.
  const pulseSemantics = await page.evaluate(() => {
    const originalSummary = window._aioMarketRegimeSummary, originalScore = window.computeTradingScore;
    const outcomes = [];
    try {
      window.computeTradingScore = () => { throw new Error('v58.52 the pulse must not call the retired score'); };
      for (const summary of [null, { available: true, overall: '판정 보류' }, { available: true, overall: '부담 우세', counts: { burden: 4, favorable: 0 }, asOf: '2026-10-19' }]) {
        window._aioMarketRegimeSummary = () => summary;
        window.updateMarketPulse();
        outcomes.push({ text: document.getElementById('mp-signal-score')?.textContent, label: document.getElementById('mp-signal-label')?.textContent });
      }
    } finally { window._aioMarketRegimeSummary = originalSummary; window.computeTradingScore = originalScore; window.updateMarketPulse(); }
    return outcomes;
  });
  if (pulseSemantics[0].text !== '판정 보류' || pulseSemantics[0].label !== '종가 기록 대기' || pulseSemantics[1].text !== '판정 보류' || pulseSemantics[2].text !== '부담 우세' || pulseSemantics[2].label !== '부담 4, 양호 0, 10/19 종가' || pulseSemantics.some((row) => /^\d+$/.test(row.text || ''))) throw new Error(`P1352/v58.52 pulse must show the regime verdict, never a number: ${JSON.stringify(pulseSemantics)}`);
  await page.evaluate(() => window.AIO_ARCH.navigate('home'));
  await page.waitForFunction(() => document.getElementById('page-home')?.dataset.aioArchitectureRoute === 'home');
  const homeRoute = await page.evaluate(() => {
    // The retired-score cards (#home-trading-signal, #home-quality-*) left the DOM; the hero is the home verdict.
    const primarySelectors = '#home-hero-total, #home-hero-headline, #home-hero-desc';
    const ids = ['home-hero-total', 'home-hero-headline', 'home-hero-desc'];
    const before = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)?.textContent || '']));
    ids.forEach((id) => { const element = document.getElementById(id); if (element) element.textContent = 'NATIVE-FENCE'; });
    window._aioRenderHomeHero?.();
    window.refreshHomeDashboard?.();
    const fenceValue = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)?.textContent || '']));
    ids.forEach((id) => { const element = document.getElementById(id); if (element) element.textContent = before[id]; });
    return {
      pageExists: !!document.getElementById('page-home'),
      renderer: document.getElementById('page-home')?.dataset.aioArchitectureRenderer || null,
      homeRenderer: document.getElementById('page-home')?.dataset.aioHomeRenderer || null,
      rawPrimarySinkCount: document.querySelectorAll(`#page-home ${primarySelectors}`).length,
      nativePrimarySinkCount: document.querySelectorAll(`#page-home[data-aio-architecture-renderer="native"] ${primarySelectors}`).length,
      retiredScoreCards: ['home-fg-score', 'home-vix-value', 'home-kospi-chip', 'home-day', 'home-trading-grid', 'home-trading-signal', 'home-quality-score', 'home-quality-label', 'home-quality-meter', 'home-risk-regime-badge'].filter((id) => document.getElementById(id)),
      values: before,
      fenceValue
    };
  });
  if (homeRoute.renderer !== 'native' || homeRoute.homeRenderer !== 'native' || homeRoute.rawPrimarySinkCount !== 3 || homeRoute.nativePrimarySinkCount !== 3 || homeRoute.retiredScoreCards.length || Object.values(homeRoute.fenceValue).some((value) => value !== 'NATIVE-FENCE')) throw new Error(`home native summary/retired-card (v60.85: F&G, VIX, KOSPI chips and 오늘의 핵심 left 오늘)/fence failed: ${JSON.stringify(homeRoute)}`);
  await page.evaluate(() => window.AIO_ARCH.navigate('briefing'));
  await page.waitForFunction(() => document.getElementById('page-briefing')?.dataset.aioArchitectureRoute === 'briefing');
  // P1431 (supersedes P1389 order): the connected read first (conclusion), then drivers, next checks, and the schedule.
  const briefingSummary = await page.evaluate(() => {
    const schedule = document.getElementById('briefing-schedule');
    const read = document.getElementById('briefing-read');
    const checks = document.getElementById('briefing-check-list');
    return { native: document.getElementById('page-briefing')?.dataset.aioBriefingRenderer,
      readFirst: !!schedule && !!read && !!(read.compareDocumentPosition(schedule) & Node.DOCUMENT_POSITION_FOLLOWING),
      // v60.86: the head is the page's first block and carries the why; no second reading block repeats it.
      headFirst: !!read && !!document.getElementById('briefing-hero') && !!(read.compareDocumentPosition(document.getElementById('briefing-hero')) & Node.DOCUMENT_POSITION_FOLLOWING),
      headline: document.getElementById('briefing-read-headline')?.textContent || '',
      heads: document.querySelectorAll('#page-briefing #briefing-read-headline, #page-briefing .br-hero__shape').length,
      drivers: document.querySelectorAll('#briefing-driver-rows [data-axis]').length,
      checks: checks?.textContent || '', retired: ['briefing-decision-summary', 'briefing-market-strip', 'briefing-live-news-list'].filter((id) => document.getElementById(id)) };
  });
  if (briefingSummary.native !== 'native-read' || !briefingSummary.readFirst || !briefingSummary.headFirst || briefingSummary.heads !== 1 || !briefingSummary.headline.trim()
    || briefingSummary.retired.length || /매수|매도|BUY|SELL/.test(briefingSummary.checks + briefingSummary.headline))
    throw new Error(`P1389 briefing read failed: ${JSON.stringify(briefingSummary)}`);
  const contentRoutes = await page.evaluate(({ market, macro, fxbond, breadth, themes, themeDetail, ticker, fundamental, portfolio, technical, signal, home }) => ({
    active: window.AIO_ARCH.router.active(),
    // market-news and briefing must expose native primary-feed markers; secondary AI digest
    // content remains a compatibility/narrative boundary.
    marketRenderer: market.renderer,
    marketFeedRenderer: market.feedRenderer,
    briefingRenderer: document.getElementById('page-briefing')?.dataset.aioArchitectureRenderer || null,
    briefingSlice: document.getElementById('page-briefing')?.dataset.aioArchitectureSlice || null,
    briefingFeedRenderer: document.getElementById('page-briefing')?.dataset.aioBriefingRenderer || null, // The read replaces the feed
    macroRenderer: macro.renderer,
    macroPrimaryRenderer: macro.macroRenderer,
    fxbondRenderer: fxbond.renderer,
    fxbondPrimaryRenderer: fxbond.fxbondRenderer,
    breadthRenderer: breadth.renderer,
    breadthPrimaryRenderer: breadth.breadthRenderer,
    technicalRenderer: technical.renderer,
    technicalSlot: technical.stockChartForm, // the retired page-technical renderer stamp is replaced by the charts slot install state
    themesRenderer: themes.renderer,
    themesPrimaryRenderer: themes.themesRenderer,
    themeDetailNativeSummary: themeDetail.nativeSummaryExists && !themeDetail.nativeSummaryHidden,
    tickerRenderer: ticker.renderer,
    fundamentalRenderer: fundamental.renderer,
    portfolioRenderer: portfolio.renderer
    ,signalRenderer: signal.renderer
    ,signalHeroRenderer: signal.signalRenderer
    ,homeRenderer: home.renderer
    ,homeSummaryRenderer: home.homeRenderer
  }), { market: marketRoute, macro: macroRoute, fxbond: fxbondRoute, breadth: breadthRoute, themes: themesRoute, themeDetail: themeDetailRoute, ticker: tickerRoute, fundamental: fundamentalRoute, portfolio: portfolioRoute, technical: technicalRoute, signal: signalRoute, home: homeRoute });
  if (contentRoutes.active !== 'briefing' || contentRoutes.marketRenderer !== 'native' || contentRoutes.marketFeedRenderer !== 'native' || contentRoutes.briefingRenderer !== 'native' || contentRoutes.briefingSlice !== 'news' || contentRoutes.briefingFeedRenderer !== 'native-read' || contentRoutes.macroRenderer !== 'native' || contentRoutes.macroPrimaryRenderer !== 'native' || contentRoutes.fxbondRenderer !== 'native' || contentRoutes.fxbondPrimaryRenderer !== 'native' || contentRoutes.breadthRenderer !== 'native' || contentRoutes.technicalRenderer !== 'native' || contentRoutes.technicalSlot !== 'installed' || contentRoutes.signalRenderer !== 'native' || contentRoutes.signalHeroRenderer !== 'native' || contentRoutes.homeRenderer !== 'native' || contentRoutes.homeSummaryRenderer !== 'native' || contentRoutes.themesRenderer !== 'native' || contentRoutes.themesPrimaryRenderer !== 'native' || !contentRoutes.themeDetailNativeSummary || contentRoutes.tickerRenderer !== 'native' || contentRoutes.fundamentalRenderer !== 'native' || contentRoutes.portfolioRenderer !== 'native' /* v58.76: the macro live-price sinks were the retired developer-only KR index cards */ || fxbondRoute.nativeLiveSinkCount < 1 || themesRoute.rawPrimarySinkCount !== 2 || themesRoute.nativePrimarySinkCount !== 2 || tickerRoute.rawPrimarySinkCount !== 4 || tickerRoute.nativePrimarySinkCount !== 4 || tickerRoute.retiredCandleSection || tickerRoute.subject !== 'NVDA' || !tickerRoute.searchBeforeRead || tickerRoute.pnlRenderer !== 'native' || tickerRoute.pnlParentRenderer !== 'native' || tickerRoute.extensionRenderer !== 'native' || fundamentalRoute.rawPrimarySinkCount !== 1 || fundamentalRoute.nativePrimarySinkCount !== 1 || fundamentalRoute.reportRenderer !== 'native' || fundamentalRoute.reportModel !== 'sec-report.v3' || !fundamentalRoute.reportTitle.trim() || !fundamentalRoute.reportMeta.trim() || !`${fundamentalRoute.reportMeta} ${fundamentalRoute.reportMetaTitle}`.includes('PIT') || !fundamentalRoute.reportCoverage.trim() || fundamentalRoute.reportGridRenderer !== 'native' || portfolioRoute.rawPrimarySinkCount !== 1 || portfolioRoute.nativePrimarySinkCount !== 1 || portfolioRoute.tableRenderer !== 'native') throw new Error(`content route lifecycle failed: ${JSON.stringify({ contentRoutes, macroRoute, fxbondRoute, breadthRoute, technicalRoute, signalRoute, homeRoute, themesRoute, themeDetailRoute, tickerRoute, optionsRetired, fundamentalRoute, portfolioRoute })}`);

  if (breadthRoute.boardRenderer !== 'native' || !breadthRoute.state.trim() || breadthRoute.retired.length) throw new Error(`P1395 breadth board failed: ${JSON.stringify(breadthRoute)}`);

  // RM-05 item 2: two full 17-route A→B→...→A laps, asserting no resource accumulation between
  // lap 1 and lap 2. Two laps (not one before/after snapshot) because window._aioTimerRegistry
  // legitimately grows on first-ever visit to a route that registers a named recurring timer —
  // that is expected, not a leak. Only growth on the SECOND lap (every route already visited
  // once) is a genuine signal. Deliberately observable-proxy based (canvas count for the
  // chart-owning route, the legacy named-timer registry size, and browserErrors) rather than a
  // full listener census — Chromium has no production-safe "list all listeners" API; CDP's
  // getEventListeners would work but adds a real maintenance cost this gate does not yet justify.
  // root-caused an intermittent false positive here — js/aio-data.js:6630 calls
  // startDataScheduler() (which registers the 'dataStatus' timer) via a flat, non-jittered
  // setTimeout(fn, 15000) at boot, decoupled from route navigation entirely. If the two laps'
  // combined wall-clock time happens to straddle that 15s mark, 'dataStatus' appears "new" between
  // the lap1 and lap2 snapshots even though no route was involved — not a leak, a boot-timing race
  // in this gate's own measurement window. Waiting for that one boot-delayed timer to exist before
  // lap 1 starts makes both snapshots observe a stable post-boot state, which is what this
  // assertion was always supposed to compare.
  await page.waitForFunction(() => window._aioTimerRegistry && 'dataStatus' in window._aioTimerRegistry, { timeout: 40000 }); // The alerts-check timer left with the retired price alerts
  const ROUTE_IDS_FOR_ROUNDTRIP = ROUTE_IDS;
  async function traverseAllRoutes() {
    for (const route of ROUTE_IDS_FOR_ROUNDTRIP) {
      await page.evaluate((r) => window.AIO_ARCH.navigate(r), route);
      // theme-detail is a derived inline surface whose canonical owner is
      // the themes page. The compatibility facade intentionally replays that
      // canonical route, so the round-trip wait must assert the owner mount and
      // the visible native detail panel rather than the retired standalone page.
      // `technical` is the same kind of derived view since owner 2026-11-19: it opens 기술적 분석.
      const canonicalRoute = route === 'theme-detail' ? 'themes' : route === 'technical' ? 'charts' : route;
      await page.waitForFunction((r) => document.getElementById(`page-${r}`)?.dataset.aioArchitectureRoute === r, canonicalRoute);
      const verticalMarker = await page.evaluate((r) => {
        const page = document.getElementById(`page-${r}`);
        const contract = window.AIO_ARCH.getVerticalSliceContract?.(r);
        return { marker: page?.dataset.aioVerticalSlice || null, expected: contract?.id || null, required: page?.dataset.aioVerticalSliceRequired || null, state: page?.dataset.aioVerticalSliceState || null };
      }, canonicalRoute);
      if (!verticalMarker.marker || verticalMarker.marker !== verticalMarker.expected || !verticalMarker.required && canonicalRoute !== 'guide' && canonicalRoute !== 'principles' && canonicalRoute !== 'masters' && canonicalRoute !== 'atlas' || !['loaded', 'partial', 'blocked', 'empty', 'stale-reference'].includes(verticalMarker.state)) throw new Error(`vertical slice marker failed for ${route}: ${JSON.stringify(verticalMarker)}`);
      if (route === 'theme-detail') {
        await page.waitForFunction(() => {
          const panel = document.getElementById('theme-detail-panel');
          const summary = document.getElementById('theme-detail-native-summary');
          return !!panel && panel.style.display !== 'none' && !!panel.dataset.currentTheme
            && !!summary && !summary.hidden && (summary.textContent || '').trim().length > 40;
        });
      }
    }
  }
  const snapshot = () => page.evaluate(() => ({
    canvases: document.querySelectorAll('canvas').length,
    timers: window._aioTimerRegistry ? Object.keys(window._aioTimerRegistry).length : null
  }));
  // A round-trip failure used to discard the page errors collected above, so the report
  // named the symptom ("marker is null") without the cause (the mount that threw). Attach
  // them so the next reader does not have to re-derive it.
  try {
    await traverseAllRoutes();
  } catch (error) {
    if (errors.length) error.message += ` | page errors: ${errors.join(' | ')}`;
    throw error;
  }
  const afterLap1 = await snapshot();
  await traverseAllRoutes();
  const afterLap2 = await snapshot();
  if (errors.length) throw new Error(`browser errors during 20-route round trip: ${errors.join(' | ')}`);
  if (afterLap2.canvases !== afterLap1.canvases) throw new Error(`canvas count changed between lap 1 and lap 2 of the full route round trip: ${afterLap1.canvases} -> ${afterLap2.canvases}`);
  if (afterLap1.timers != null && afterLap2.timers != null && afterLap2.timers > afterLap1.timers) throw new Error(`legacy timer registry grew between lap 1 and lap 2 of the full route round trip: ${afterLap1.timers} -> ${afterLap2.timers}`);
  const roundTripEvidence = { routes: ROUTE_IDS_FOR_ROUNDTRIP.length, afterLap1, afterLap2 };

  // P787 browser evidence: the home summary remains native after a complete route round trip.
  await page.evaluate(() => window.AIO_ARCH.navigate('home'));
  await page.waitForFunction(() => document.getElementById('page-home')?.dataset.aioArchitectureRoute === 'home');
  const homeSurface = await page.evaluate(() => ({
    renderer: document.getElementById('page-home')?.dataset.aioArchitectureRenderer || null,
    homeRenderer: document.getElementById('page-home')?.dataset.aioHomeRenderer || null,
    heroTotal: document.getElementById('home-hero-total')?.textContent ?? null,
    headline: document.getElementById('home-hero-headline')?.textContent ?? null
  }));
  if (homeSurface.renderer !== 'native' || homeSurface.homeRenderer !== 'native') throw new Error(`home renderer marker regressed after round trip: ${JSON.stringify(homeSurface)}`);
  // The home card shows the regime label (the 0-100 score was retired), never a number.
  if (!['판정 대기', '양호 우세', '다소 양호', '혼조', '다소 부담', '부담 우세'].includes(homeSurface.heroTotal || '')) throw new Error(`home hero regime label invalid: ${JSON.stringify(homeSurface)}`);

  await page.evaluate(() => window.showPage('sentiment'));
  await page.waitForFunction(() => document.getElementById('page-sentiment')?.dataset.aioArchitectureRoute === 'sentiment');
  // The lower chart loads on approach. Its slot is empty before the import,
  // so scroll the history card into view, then require the actual chart.
  await page.evaluate(() => window.showPage('signal'));
  await page.locator('#regime-history').scrollIntoViewIfNeeded();
  await page.locator('#regime-radar-host svg[role="img"]').waitFor({ state: 'visible' });
  if (errors.length) throw new Error(`browser errors: ${errors.join(' | ')}`);
  // A late history record changes the story's evidence while the reader is inside its disclosure.
  const storyPage = await browser.newPage({ viewport: DESKTOP_PRIMARY_VIEWPORT, serviceWorkers: 'block' });
  let releaseHistory;
  const heldHistory = new Promise((resolve) => { releaseHistory = resolve; });
  try {
    await storyPage.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
    await storyPage.route('**/*', (route) => route.request().url().startsWith(`http://127.0.0.1:${port}/`) ? route.continue() : route.abort());
    // This tests focus across a repaint. The weekly artifact can legitimately
    // have an older definition, in which case it must not trigger that repaint.
    // Deliver a current, empty record without relabelling any published figures.
    await storyPage.route('**/public-data/scenario-outcomes.json*', async (route) => {
      await heldHistory;
      const fingerprints = scenarioOutcomeFingerprints();
      await route.fulfill({ json: { schemaVersion: fingerprints.schema, generatedAt: new Date().toISOString(), fingerprints, branches: {} } });
    });
    await storyPage.goto(`${baseUrl}#signal?view=story`, { waitUntil: 'domcontentloaded' });
    // The top stories are unfolded (no .mk-narr__more fold). What the reader can be inside is a story's link
    // to its scenario; the late record repaints the section and must keep that keyboard focus on the same control.
    const link = storyPage.locator('#regime-narratives .mk-narr__story .mk-narr__scenario [data-focus-key]').first();
    await link.focus();
    const before = await link.evaluate((node) => ({
      key: node.dataset.focusKey,
      signature: document.getElementById('regime-narratives')?.dataset.signature || '',
      focused: document.activeElement === node,
      pending: !window._aioScenarioOutcomes
    }));
    if (!before.key || !before.focused || !before.pending) throw new Error(`v60.22 story late-record fixture did not reach a focused story link while the record was pending: ${JSON.stringify(before)}`);
    releaseHistory();
    await storyPage.waitForFunction(() => {
      const outcomes = window._aioScenarioOutcomes;
      return outcomes?.generatedAt && document.getElementById('regime-narratives')?.dataset.signature?.includes(outcomes.generatedAt);
    });
    const preserved = await storyPage.evaluate(({ key, signature }) => {
      const section = document.getElementById('regime-narratives');
      const active = document.activeElement;
      return { repainted: section?.dataset.signature !== signature, kept: Boolean(active && section?.contains(active) && active.dataset.focusKey === key) };
    }, before);
    if (!preserved.repainted) throw new Error('v60.22 fixture: the late outcome record did not repaint the stories');
    if (!preserved.kept) throw new Error('v60.22 the updated outcome record removed keyboard focus from the reader\'s story link');
  } finally {
    releaseHistory();
    await storyPage.close();
  }
  console.log(JSON.stringify({ ok: true, boot, quoteTopbar, sentimentRoute, guideRoute, contentRoutes, macroRoute, fxbondRoute, breadthRoute, technicalRoute, signalRoute, homeRoute, themesRoute, themeDetailRoute, tickerRoute, optionsRetired, fundamentalRoute, portfolioRoute, homeSurface, roundTripEvidence, routeRoundTrip: true, lateStoryDisclosure: true, browserErrors: 0 }));
} finally {
  await closeAll({ browser, server });
}
