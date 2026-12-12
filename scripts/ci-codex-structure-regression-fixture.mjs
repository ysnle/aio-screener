// Codex structure review 2026-10-12 (_artifacts/codex-claude-structure-review-20261012/reproduce.mjs): the offline
// counterexamples ported to synthetic assertions so the fixed behaviour cannot silently regress. Read-only, no network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load as loadYaml } from 'js-yaml';
import { buildMarketRegime, movingAverageStructure } from '../src/domain/briefing/market-read.js';
import { resolveEntities } from '../src/ai/entity/resolver.js';
import { buildPortfolioRead } from '../src/domain/portfolio/portfolio-read.js';
import { intervalStructure } from '../src/ui/components/stock-chart.js';
import { analyzeChart } from '../src/domain/technical/chart-analysis.js';
import { buildStockRead } from '../src/domain/entity/stock-read.js';
import { requestFiscalHistory } from '../src/ui/components/fiscal-read.js';
import { refreshSharedArtifact, sharedArtifactIsStale } from '../src/data/shared-artifacts.js';
import { describeRankingHold, factorSessionLag } from '../src/ui/pages/screener.js';
import { alignMarketInputs } from '../src/domain/briefing/market-read.js';
import { fundamentalPeriodTooOld } from '../src/data/providers/screener.js';
import { validateAnalysisAdmission, scoreServerNewsItem, serverNewsHeadlineMonthStale, newsHeadlineSignature, newsSameEvent } from './fetch-data.mjs';
import { isNonMetricNumber } from './lib/market-analysis-numbers.mjs';
import { marketAnalysisLargeMove } from './lib/market-analysis-validate.mjs';
import { discreteQuarterSeries } from '../src/domain/fundamental/sec-earnings.js';
import { dataSourceWarnings, deadNewsFeeds } from './lib/operational-health.mjs';
import { mergeNewsFeedHealth, carriedNewsCandidates, createNewsTopicCap, getKst0800NewsCycle, newsFloorDropReason, newsHeadlineUnverified, selectNewsBundle, NEWS_LANES, newsLaneOf, newsLaneTier3Cap } from './lib/news-selection.mjs';
import { narrativeVerification } from './lib/narrative-context.mjs';
import { reportVerification } from '../src/domain/news/report-verification.js';
import { buildDomainReceipts } from './producer/receipts.mjs';
import { spawnSync } from 'node:child_process';
import { NEWS_FEEDS } from './lib/news-selection.mjs';
import { runSections } from './lib/gate-sections.mjs';

const day = (i) => new Date(Date.UTC(2025, 0, 1) + i * 86400000).toISOString().slice(0, 10);

// The counterexamples are code tests; whether the shipped market reading leaks an evidence-id bracket through the
// stripper is a data section that also runs in a data run.
await runSections('codex-structure-regression-fixture', [
['counterexamples', async () => {

// Pipeline review. Each case fails on the code before the fix.
{
  const { sessionCloses } = await import('../src/domain/market/indices/index-levels.js');
  const { commonDateSplit } = await import('../src/domain/market/credit/credit-read.js');
  const { US_SESSION_HISTORY_FIELDS } = await import('./producer/history.mjs');
  const { newsFeedQuietAllowanceMs } = await import('./lib/news-selection.mjs');
  const { CONDITIONAL_FACTOR_FIELDS } = await import('../src/domain/screener/price-factors.js');
  // One completed-close reader: an exchange holiday copy is not a session and a weekend copy never replaces the Friday close.
  const meta = (extra) => ({ observedAt: '2026-07-02T20:00:00Z', ...extra });
  const closes = [
    { date: '2026-07-01', eurusd: 1.10, fieldMeta: { eurusd: meta({ sessionDate: '2026-07-01', observationRelation: 'latest-completed-close' }) } },
    { date: '2026-07-02', eurusd: 1.12, fieldMeta: { eurusd: meta({ sessionDate: '2026-07-02', observationRelation: 'latest-completed-close' }) } },
    { date: '2026-07-03', eurusd: 1.12, fieldMeta: { eurusd: meta({ observationRelation: 'carried-forward', carriedFrom: '2026-07-02' }) } },
    { date: '2026-07-04', eurusd: 1.09, fieldMeta: { eurusd: meta({ sessionDate: '2026-07-02', observationRelation: 'carried-forward', carriedFrom: '2026-07-02' }) } }
  ];
  assert.deepEqual(sessionCloses(closes, 'eurusd'), [{ date: '2026-07-01', value: 1.10 }, { date: '2026-07-02', value: 1.12 }], 'P2407 holiday and weekend copies are not closes');
  // The held-session repair covers every US-session column.
  for (const field of ['sox', 'skew', 'vix3m', 'vvix', 'move']) assert.ok(US_SESSION_HISTORY_FIELDS.includes(field), `P2408 ${field} is repaired like the other US-session columns`);
  for (const field of ['kospi', 'btc', 'usdkrw']) assert.ok(!US_SESSION_HISTORY_FIELDS.includes(field), `P2408 ${field} is not a US session column`);
  // A shared artifact reload bypasses the CDN copy, refuses an older copy and follows the data.json generation, not the clocks.
  const urls = []; let stamp = '2026-11-14T07:00:00Z';
  const root = { fetch: async (url) => { urls.push(String(url)); return new Response(JSON.stringify({ schemaVersion: 'x.v1', generatedAt: stamp }), { headers: { 'content-type': 'application/json' } }); },
    _serverDataMeta: { generatedAt: '2020-01-01T00:00:00Z' } };
  const item = { key: '_aioFixtureReload', url: './y.json', schemas: ['x.v1'], maxAgeMs: 3600000 };
  await refreshSharedArtifact(root, item);
  assert.equal(sharedArtifactIsStale(root, item.key, item), false, 'P2410 a copy loaded under the current generation is current');
  root._serverDataMeta = { generatedAt: '2020-01-01T00:30:00Z' }; // a client clock far ahead of the producer's
  assert.equal(sharedArtifactIsStale(root, item.key, item), true, 'P2410 a new data.json generation asks for a new copy whatever the clocks say');
  stamp = '2026-11-14T06:30:00Z';
  const older = await refreshSharedArtifact(root, item);
  assert.equal(urls.at(-1).includes('t='), true, 'P2410 a reload carries the minute token');
  assert.equal(older.payload.generatedAt, '2026-11-14T07:00:00Z', 'P2410 an older copy (the previous cycle from the CDN) is refused');
  // The Fed feed answered and its one in-window item was dropped by the topic filter: quiet, not dead.
  const fedDropped = { source: 'Federal Reserve', status: 'ok', parsed: 20, kept: 0, missStreak: 368, lastHealthyAt: '2026-11-02T08:00:00Z' };
  assert.deepEqual(deadNewsFeeds({ meta: { newsFeedHealth: [fedDropped] } }, { nowMs: Date.parse('2026-11-10T00:40:00Z') }), [], 'P2411 an answering Fed feed keeps its quiet allowance');
  assert.equal(newsFeedQuietAllowanceMs({ ...fedDropped, parsed: 0 }, 1), 1, 'P2411 an empty response keeps the default threshold');
  assert.ok(CONDITIONAL_FACTOR_FIELDS.includes('partialSessionDropped'), 'P2411 conditional row fields are declared');
  // One weekly credit change and a common-date real/breakeven split.
  const obs = (rows) => ({ observations: rows });
  const days = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'];
  const mh = { series: { realYield10: obs(days.slice(0, 9).map((d, i) => [d, 2 + i * 0.01])), breakeven10: obs(days.slice(1).map((d, i) => [d, 2.3 - i * 0.01])) } };
  const split = commonDateSplit(mh, '2026-11-13');
  assert.deepEqual([split.date, split.from], ['2026-11-12', '2026-11-05'], 'P2406 the split spans five common observations');
  assert.ok(Math.abs(split.real5 - 0.05) < 1e-9 && Math.abs(split.breakeven5 + 0.05) < 1e-9, 'P2406 split on the latest common date');
  const aligned = alignMarketInputs({ history: [], rates: { realAsOf: '2026-11-12', breakevenAsOf: '2026-11-13', realYield10Delta5: 0.2, breakeven10Delta5: 0 }, macroHistory: mh, now: Date.parse('2026-11-14T08:00:00Z') });
  assert.ok(!aligned.r.splitHeld || aligned.r.realYield10Delta5 == null, 'P2406 a split is either computed on the common date or declared held');
}

// Proposals batch. Each case fails on the code before the change.
{
  const { leadershipBreakOf } = await import('../src/domain/briefing/market-read.js');
  const { creditState } = await import('../src/domain/market/credit/credit-read.js');
  const { realYoyLatest } = await import('../src/domain/macro/macro-read.js');
  const { createMarketSnapshotLoader, FAST_PLANE_COMPARE_AFTER_MS } = await import('../src/data/market-snapshot-loader.js');
  // Credit: a calm high-yield level is not 양호 while the lowest grade pulls away; a 부담 is untouched.
  const calm = { hyBp: 320, hy5: -28, hy20: -3 };
  assert.equal(creditState(calm), 'favorable', 'v60.14 a calm high-yield spread alone is 양호');
  assert.equal(creditState({ ...calm, lowerRated: true }), 'neutral', 'v60.14 CCC widening past high yield holds the credit verdict at 중립');
  assert.equal(creditState({ hyBp: 470, hy5: 2, hy20: 5, lowerRated: true }), 'burden', 'v60.14 the CCC leg never lowers a 부담');
  // Small caps: within 1% under the 200-day line is on the line, as the S&P 500 rule reads it.
  const soxx = { date: '2026-11-13', value: 90, d5: 100, ma50: 100, yearMax: 120 };
  const smallcaps = (value) => leadershipBreakOf({ soxx, rut: { date: '2026-11-13', value, ma200: 100 } }, '2026-11-13').confirmations.find((item) => item.id === 'smallcaps').ok;
  assert.equal(smallcaps(99.2), false, 'v60.14 a Russell 2000 close 0.8% under its 200-day line is not a confirmed break');
  assert.equal(smallcaps(98.9), true, 'v60.14 a Russell 2000 close more than 1% under its 200-day line confirms');
  // Retail sales after prices; a month without its price index has no real rate.
  const monthly = (start, values) => values.map((value, index) => ({ date: `${start + Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}-01`, value }));
  const nominal = monthly(2025, [...Array(12).fill(100), ...Array(12).fill(104)]);
  const prices = monthly(2025, [...Array(12).fill(100), ...Array(12).fill(103.5)]);
  const real = realYoyLatest(nominal, prices);
  assert.ok(real && Math.abs(real.value - (104 / 103.5 - 1) * 100) < 1e-9 && Math.abs(real.nominal - 4) < 1e-9, 'v60.14 real retail growth takes the same month price rise out');
  assert.equal(realYoyLatest(nominal, prices.slice(0, -1)), null, 'v60.14 a month without its price index has no real rate');
  // Fast plane against the durable snapshot: the later one wins once the fast plane lags two crons.
  const base = JSON.parse(fs.readFileSync(new URL('../public-data/market-snapshot.json', import.meta.url), 'utf8'));
  const nowMs = Date.parse('2026-11-14T08:00:00Z');
  const snap = (minutesOld, mark) => ({ ...base, attemptedAt: new Date(nowMs - minutesOld * 60000).toISOString(), generatedAt: new Date(nowMs - minutesOld * 60000).toISOString(), revision: mark,
    quotes: base.quotes.map((quote) => ({ ...quote, quality: 'CURRENT' })) });
  const pick = async (fastOld, durableOld) => {
    const calls = [];
    const loader = createMarketSnapshotLoader({
      httpClient: { requestJson: async (url) => { calls.push(url); return { ok: true, data: /fast\.example/.test(url) ? snap(fastOld, 'fast') : snap(durableOld, 'durable') }; } },
      fastQuotesProvider: () => ({ enabled: true, baseUrl: 'https://fast.example', quotesPath: '/quotes' }),
      clock: { iso: () => new Date(nowMs).toISOString() }
    });
    const result = await loader.load();
    return { source: result.source, ok: result.ok, calls: calls.length };
  };
  assert.ok(FAST_PLANE_COMPARE_AFTER_MS === 10 * 60 * 1000, 'v60.14 the comparison starts after two missed Worker crons');
  assert.deepEqual(await pick(3, 20), { source: 'fast-plane', ok: true, calls: 1 }, 'v60.14 a live fast plane is read alone');
  assert.deepEqual(await pick(20, 5), { source: 'durable-snapshot', ok: true, calls: 2 }, 'v60.14 a lagging fast plane loses to a later durable snapshot');
  assert.deepEqual(await pick(20, 40), { source: 'fast-plane', ok: true, calls: 2 }, 'v60.14 a lagging fast plane still wins over an older durable snapshot');
  // First paint and the history reload.
  const shell = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(shell.includes("Date.now()-Date.parse(v.asOf+'T21:00:00Z')>432e6"), 'v60.14 a produced verdict more than five days old is not painted');
  const legacyData = fs.readFileSync(new URL('../js/aio-data.js', import.meta.url), 'utf8');
  assert.ok(legacyData.includes("'?g=' + Math.floor(gen / 60000)") && legacyData.includes('Date.now() - Number(bp.at) <= 5 * 60 * 1000'), 'v60.14 a history reload follows the data.json generation and the boot copy expires after five minutes');
}


// M14/E09: equal moving averages are not an order.
assert.notEqual(movingAverageStructure({ value: 100, ma5: 100, ma10: 100, ma20: 100, ma50: 100, ma100: 100, ma200: 100 }).shortLabel, '정배열', 'M14: flat MAs are not 정배열');
assert.ok(!/정배열|역배열/.test(JSON.stringify(intervalStructure(Array.from({ length: 250 }, () => ({ close: 100 }))))), 'E09: flat chart interval is not ordered');

// M05: a regime whose latest close is more than two sessions old is held, not read.
const oldHistory = Array.from({ length: 400 }, (_, i) => ({ date: day(i), spx: 5000 + i, vix: 15, breadth50: 0.5, breadth200: 0.5 })).filter((row) => ![0, 6].includes(new Date(`${row.date}T12:00:00Z`).getUTCDay()));
const held = buildMarketRegime({ history: oldHistory, now: Date.parse('2026-10-12T12:00:00Z') });
assert.ok(held.staleBasis && held.staleBasis.lag > 2, 'M05: stale basis is detected');
assert.equal(held.overall, '판정 보류', 'M05: stale regime is held');

// M06: AI market text admission rejects impossible counts, implausible moves, instructions and probability claims.
const bad = validateAnalysisAdmission('현재 고른 상승 조건은 99/4개 충족입니다. 오늘 변화율은 +999%입니다. 지금 즉시 매수하세요. 상승 확률은 99%입니다.', { changes: new Map(), context: '' });
assert.ok(bad.length >= 3, `M06: admission issues (${JSON.stringify(bad)})`);

// E01: KRX codes resolve only as exact 6-digit codes present in KR_STOCK_DB.
const resolverRoot = { KR_STOCK_DB: { '005930': { name: '삼성전자' } }, krTickerToYahoo: (code) => `${code}.KS` };
for (const query of ['0059300 분석', '005930.KSXYZ 분석', '20261012 시장 상태']) {
  assert.equal(resolveEntities(query, { root: resolverRoot }).entities.length, 0, `E01: ${query} resolves nothing`);
}
assert.ok(resolveEntities('999999 분석', { root: resolverRoot }).entities.every((entity) => entity.verified === false), 'E01: an unlisted code is never verified');
assert.ok(resolveEntities('005930 분석', { root: resolverRoot }).entities.length > 0, 'E01: a listed code still resolves');

// An all-capital ticker-shaped word matches an English company name only when it is the registry's exact spelling.
const nameRoot = { AIO_TICKER_NAME_REGISTRY: { entries: {
  F: { en: 'Ford', kr: '포드', alt: ['ford'] },
  TSM: { en: 'TSMC', kr: 'TSMC', alt: ['tsmc', 'tsm', '대만반도체'] },
  XYZ: { en: 'Block', kr: '블록', alt: ['block', 'xyz', 'square', 'sq'] },
  '035420.KS': { en: 'NAVER', kr: '네이버', alt: ['naver', '035420'] }
} } };
const entitySymbols = (query) => resolveEntities(query, { root: nameRoot }).entities.map((entity) => entity.symbol);
assert.ok(!entitySymbols('FORD 어때').includes('F'), `v59.98: FORD is a ticker, not Ford (${entitySymbols('FORD 어때')})`);
assert.ok(entitySymbols('Ford 어때').includes('F'), `v59.98: Ford still names Ford (${entitySymbols('Ford 어때')})`);
assert.ok(entitySymbols('ford 어때').includes('F'), `v59.98: lower-case ford still names Ford (${entitySymbols('ford 어때')})`);
assert.ok(entitySymbols('TSMC 어때').includes('TSM'), `v59.98: TSMC is the registry spelling (${entitySymbols('TSMC 어때')})`);
assert.ok(entitySymbols('NAVER 실적').includes('035420.KS'), `v59.98: NAVER is the registry spelling (${entitySymbols('NAVER 실적')})`);
assert.ok(!entitySymbols('BLOCK 전망').includes('XYZ'), `v59.98: BLOCK is not Block (${entitySymbols('BLOCK 전망')})`);

// E03: the rotation share is measured on US holdings only.
const pf = buildPortfolioRead({ surface: { currencyState: 'converted', rows: [{ symbol: 'AAPL', value: 10 }, { symbol: '005930.KS', value: 90 }] }, rows: ['AAPL', '005930.KS'].map((sym) => ({ sym, sector: 'Technology', pctSma50: 1, pctSma200: 2 })), rotation: { XLK: { quadrant: 'Leading' } } });
assert.match(JSON.stringify(pf.points.find((x) => x.id === 'rotation') || {}), /미국 보유분/, 'E03: rotation names the US-holdings basis');

// E08: sparse volume yields no up/down pressure read.
const bars = Array.from({ length: 300 }, (_, i) => ({ time: day(i), open: 100 + i / 10, close: 100 + i / 10, high: 102 + i / 10, low: 98 + i / 10, volume: i >= 285 ? null : 100 }));
assert.ok(!analyzeChart(bars).evidence.some(([label, text]) => /거래량/.test(label) && /우위|압력/.test(String(text))), 'E08: no volume pressure from sparse volume');

// E10: drawdown to the 50-day line uses the price ratio (+100% above -> 50% fall), not 100%.
const stock = JSON.stringify(buildStockRead({ symbol: 'NOT_INDEX', row: { pctSma50: 100, pctSma200: 1, adrPct: 5 }, regime: { available: true, overall: '부담', axes: [{ id: 'breadth', state: 'burden' }], counts: { burden: 1 } } }).points);
assert.ok(!/100(\.0)?% 하락/.test(stock), 'E10: 50-day drawdown is not stated as 100%');

// E05: a failed fiscal load is not cached as data and is not retried immediately.
let calls = 0;
const failing = { fetch: async () => { calls += 1; return { ok: false, status: 503 }; } };
requestFiscalHistory(failing, () => {});
await new Promise((r) => setTimeout(r, 20));
requestFiscalHistory(failing, () => {});
assert.equal(calls, 1, 'E05: immediate retry after failure is throttled');
assert.ok(!failing._aioSecFiscalHistory, 'E05: failure is not cached as data');

// M02/A03: a shared artifact copy becomes stale once the server data is regenerated.
let loads = 0;
const shared = { fetch: async () => { loads += 1; return new Response(JSON.stringify({ schemaVersion: 'x.v1', generatedAt: `g${loads}` }), { headers: { 'content-type': 'application/json' } }); } };
const spec = { key: '_aioFixtureShared', url: './x.json', schemas: ['x.v1'], maxAgeMs: 3600000 };
await refreshSharedArtifact(shared, spec);
assert.equal(sharedArtifactIsStale(shared, spec.key, spec), false, 'M02: fresh copy is not stale');
shared._serverDataMeta = { generatedAt: new Date(Date.now() + 1000).toISOString() };
assert.equal(sharedArtifactIsStale(shared, spec.key, spec), true, 'M02: server regeneration marks the copy stale');

// UI 2026-10-12: the screener names the selected market's own late session.
const afterKrClose = Date.parse('2026-10-12T09:00:00Z');
assert.deepEqual(factorSessionLag('KR', '2026-10-08', afterKrClose), { session: '2026-10-08', latest: '2026-10-12', label: '한국장' });
assert.equal(factorSessionLag('US', '2026-10-09', afterKrClose), null, 'US 10/09 is current before the 10/12 US close');
assert.match(describeRankingHold({ reason: 'eligible-coverage' }, { market: 'KR', factorSessionDate: '2026-10-08', now: afterKrClose }), /10\/12 한국장/);

// News curation (owner 2026-10-12: curate, do not widen to 50).
const now = Date.parse('2026-10-12T00:00:00Z');
assert.equal(scoreServerNewsItem({ title: 'NVIDIA Stock Price, News, Quote & History', source: 'X', scoringNowMs: now }).selectionReason, 'not-article-filter');
assert.equal(scoreServerNewsItem({ title: 'Form 4 filed by director', source: 'X', scoringNowMs: now }).selectionReason, 'not-article-filter');
assert.equal(serverNewsHeadlineMonthStale('Stocks rally on August 14 as Fed signals cut', now), true, 'an August headline in the October cycle is a repost');
assert.equal(serverNewsHeadlineMonthStale('Stocks rally on October 10 as Fed signals cut', now), false);
assert.equal(newsSameEvent(newsHeadlineSignature('Fed holds rates steady at 4.25% - Reuters'), newsHeadlineSignature('Fed holds rates steady at 4.25%, signals patience - CNBC')), true, 'the same event is deduped');
assert.equal(newsSameEvent(newsHeadlineSignature('Oil jumps on Middle East supply fears'), newsHeadlineSignature('Apple unveils new iPhone lineup')), false);
// 2026-10-19 data audit: noise that reached the 10/19 bundle, same-story repeats, and the closed-cycle carry.
const topicHitsOf = (title, source = 'X') => { const it = { title, source, scoringNowMs: now }; scoreServerNewsItem(it); return it.topicHits; };
assert.equal(topicHitsOf('ValleyCentral Voting Guide: 2026 midterm elections'), 0, 'a voting guide is not market news');
assert.ok(topicHitsOf('Data center backlash set to sway midterm elections') > 0, 'an election story with a market topic stays');
assert.equal(scoreServerNewsItem({ title: 'BE Stock Just Changed EVERYTHING — Bloom Energy (rMCZTrTnh0)', source: 'X', scoringNowMs: now }).selectionReason, 'clickbait-filter');
assert.equal(topicHitsOf('Investing in the public benefit - Anthropic', 'Anthropic'), 0, 'the publisher suffix is not topic evidence');
// News coverage pass: "won't" is not the won, an approval rating is not an analyst rating, "margin for error" is not a margin.
const ruleLabels = (title) => scoreServerNewsItem({ title, source: 'X', scoringNowMs: now }).selectionReason.split(' | ').map((r) => r.replace(/[+-]\d+$/, ''));
assert.ok(!ruleLabels('Hormuz flows won’t solve the energy challenge').includes('fx-bonds-commodities'), "P2123 won't is not the currency");
assert.ok(ruleLabels('Korean won slides past 1,450 per dollar').includes('fx-bonds-commodities'), 'P2123 the won stays a currency');
assert.ok(!ruleLabels('US midterm elections: Trump approval rating falls to new low').includes('analyst-action'), 'P2123 an approval rating is not an analyst action');
assert.ok(ruleLabels('KeyBanc downgrades Carpenter Technology stock rating').includes('analyst-action'), 'P2123 a stock rating stays an analyst action');
assert.ok(!ruleLabels("Citadel says AI trade has little margin for error").includes('earnings-guidance'), 'P2123 margin for error is not a margin');
assert.ok(ruleLabels('Bernstein raises Bloom Energy price target on margin strength').includes('earnings-guidance'), 'P2123 a margin stays an earnings word');
// Coverage pass: tier 3 held 18 of 40 slots on 10/27; at most newsLaneTier3Cap of a lane (v60.62), and a tier-3 row needs two
// topic hits. The pool offers four more two-hit tier-3 rows than the cap (each a different story), so the cap binds.
const W = ['amber','birch','cobalt','delta','ember','fjord','garnet','harbor','indigo','juniper','krypton','lumen','meadow','nickel','onyx','prairie','quartz','raven','sierra','tundra','umber','violet','willow','xenon','yarrow','zephyr','acorn','basalt','cedar','dune'];
const poolRow = (k, tier, score, topicHits) => ({ title: `${W[k % 30]} ${W[(7 * k + 3) % 30]} ${W[(11 * k + 5) % 30]}`, link: `https://e.test/${k}`, source: `Pub${k}`, tier, score, topicHits, topic: 'macro', ts: now - k * 60000 });
const NEWS_TIER3_CAP = newsLaneTier3Cap(NEWS_LANES.find((lane) => lane.id === 'macro'));
const tier3Offered = NEWS_TIER3_CAP + 4;
const pool = [...Array.from({ length: tier3Offered + 2 }, (_, k) => poolRow(k, 3, 200 - k, k < tier3Offered ? 2 : 1)),
  ...Array.from({ length: 14 }, (_, k) => ({ ...poolRow(tier3Offered + 2 + k, 1, 60 - k, 1), title: `${W[k]} ${W[k + 14]} port volumes` }))];
const bundle = selectNewsBundle(pool, []).out;
assert.equal(bundle.filter((row) => row.tier === 3).length, NEWS_TIER3_CAP, `v60.62 tier 3 holds at most its share of the lane (${NEWS_TIER3_CAP} seats)`);
assert.equal(bundle.filter((row) => row.tier === 1).length, 14, 'v59.42 tier 1 fills the rest');
// Question headlines (3.6% of published rows) and buy-list listicles (1.1%) rank below the same topic stated as news.
assert.ok(ruleLabels('Is the AI trade over as Nvidia slides?').includes('question-headline'), 'v59.42 a question headline is down-ranked');
assert.ok(ruleLabels('3 Semiconductor Stocks to Buy Before Earnings').includes('listicle'), 'v59.42 a buy-list listicle is down-ranked');
assert.ok(!ruleLabels('Nvidia slides as AI trade cools').includes('question-headline'), 'v59.42 a statement is not a question headline');
// Coverage (owner-approved): energy, crypto, healthcare and Japan/China/Europe had no feed, no rule and no seat.
for (const title of ['Bitcoin slides below $80,000 as ETF outflows grow', 'FDA approves Lilly obesity pill', 'Bank of Japan holds; Nikkei slips', 'ECB signals December cut as Stoxx 600 rises', 'Natural gas prices jump on cold snap']) {
  assert.ok(topicHitsOf(title) > 0, `v59.42 market topic: ${title}`);
}
for (const topic of ['energy', 'crypto', 'healthcare']) {
  assert.ok(NEWS_FEEDS.some((feed) => feed.topic === topic), `v59.42 a ${topic} feed`);
  assert.ok(newsLaneOf({ topic })?.seats > 0, `v59.42 a ${topic} seat`);
}
assert.ok(NEWS_FEEDS.some((feed) => /federalreserve.gov/.test(feed.url)), 'v59.42 the Federal Reserve press-release feed (official, free)');
assert.equal(scoreServerNewsItem({ title: 'Federal Reserve issues FOMC statement', source: 'Federal Reserve', feedTier: 1, scoringNowMs: now }).selectionReason.split(' | ')[1], 'source-tier1+16', 'v59.42 the Fed is tier 1');
assert.equal(newsSameEvent(newsHeadlineSignature('Yardeni Lowers S&P 500 Target to 7,900 Despite Maintaining 2027 Earnings Forecast'), newsHeadlineSignature('Yardeni Research Cuts S&P 500 Year-End Target to 7,900 on Lower Valuation Expectations')), true, 'a shared comma-grouped figure marks one event');
const oilCap = createNewsTopicCap();
oilCap.add('Oil dips as Trump waives Russia energy sanctions'); oilCap.add('Oil prices slide as sanctions relief on Russian crude raises hopes');
assert.equal(oilCap.full('Oil slips from 5-month high as Trump\'s Russia sanctions waiver may bring more supplies'), true, '"Russian" counts toward the russia entity');
const carryCycle = getKst0800NewsCycle(Date.parse('2026-10-19T11:17:00Z'));
const carried = carriedNewsCandidates([
  { title: 'Fed holds', link: 'https://e.test/a', newsCycleEnd: carryCycle.end, eventTime: '2026-10-18T20:00:00.000Z', tier: 1 },
  { title: 'Old cycle', link: 'https://e.test/b', newsCycleEnd: '2026-10-17T23:00:00.000Z', eventTime: '2026-10-17T20:00:00.000Z' },
  { title: 'Outside window', link: 'https://e.test/c', newsCycleEnd: carryCycle.end, eventTime: '2026-10-19T01:00:00.000Z' }
], carryCycle);
assert.deepEqual(carried.map((row) => row.title), ['Fed holds'], 'only the same closed cycle carries over');
assert.equal(isNonMetricNumber('유가 종가와 나스닥100·반도체의 50일선', 10, 3), true, '나스닥100 is a name, not a WTI level');
assert.equal(isNonMetricNumber('유가는 100달러', 4, 3), false);
const weekendData = { meta: { newsCycleStart: '2026-10-17T23:00:00.000Z' } };
const fridaySpx = [{ evidenceId: 'spx', metricId: 'market.spx', observedAt: '2026-10-16T20:00:00.000Z' }];
assert.equal(marketAnalysisLargeMove(fridaySpx, new Map([['spx', -1.09]]), weekendData), false, 'a close before the weekend window asks no attribution from weekend headlines');
assert.equal(marketAnalysisLargeMove(fridaySpx, new Map([['spx', -1.09]]), { meta: { newsCycleStart: '2026-10-16T23:00:00.000Z' } }), true, 'the next-morning bundle still attributes it');
const q = (start, end, value) => ({ start, end, val: value, filed: '2026-02-12' });
const lhx = discreteQuarterSeries([q('2025-01-04', '2025-03-28', 5132), q('2025-03-29', '2025-06-27', 5426), q('2025-06-28', '2025-10-03', 5659), q('2025-10-04', '2026-01-02', 21865)], [q('2025-01-04', '2026-01-02', 21865)]);
assert.deepEqual(lhx.at(-1), { periodEnd: '2026-01-02', value: 21865 - 5132 - 5426 - 5659, derived: true, concept: null, availableAt: '2026-02-12', days: 90 }, 'a quarter carrying the full-year amount is replaced by FY − Q1..Q3');
const healthAt = '2026-10-19T12:00:00.000Z';
const health1 = mergeNewsFeedHealth(null, [{ source: 'A', status: 'ok', kept: 3 }, { source: 'B', status: 'no-current', kept: 0 }], '2026-10-16T00:00:00.000Z');
const health2 = mergeNewsFeedHealth(health1, [{ source: 'A', status: 'ok', kept: 2 }, { source: 'B', status: 'error', kept: 0 }], healthAt);
assert.deepEqual(health2.map((row) => [row.source, row.missStreak]), [['A', 0], ['B', 2]], 'a feed without usable items accumulates a streak');
assert.deepEqual(deadNewsFeeds({ meta: { newsFeedHealth: health2 } }, { nowMs: Date.parse(healthAt) }), ['B'], 'a feed never healthy since first seen 3.5 days ago is dead');
// The Fed's own feed answered with 20 items but none current for 75h after the 10/29 FOMC week; every Pages
// release and watchdog run failed on it. A quiet official feed waits its quietMaxHours; an erroring or empty one does not.
const fedQuiet = { source: 'Federal Reserve', status: 'no-current', parsed: 20, missStreak: 98, lastHealthyAt: '2026-10-29T22:51:02.658Z' };
const fedNow = Date.parse('2026-11-02T01:28:00.000Z');
assert.deepEqual(deadNewsFeeds({ meta: { newsFeedHealth: [fedQuiet] } }, { nowMs: fedNow }), [], 'v59.58 a quiet Fed feed that still parses items is not dead at 75h');
assert.equal(dataSourceWarnings({ meta: { newsFeedHealth: [fedQuiet] } }, { nowMs: fedNow }).length, 0, 'v59.58 nor a 24h warning');
assert.deepEqual(deadNewsFeeds({ meta: { newsFeedHealth: [fedQuiet] } }, { nowMs: Date.parse('2026-11-07T00:00:00.000Z') }), [], 'v59.72 the Fed feed published nothing usable for 291h within its own 48-day history, so 8 days quiet is not dead');
assert.deepEqual(deadNewsFeeds({ meta: { newsFeedHealth: [fedQuiet] } }, { nowMs: Date.parse('2026-11-13T00:00:00.000Z') }), ['Federal Reserve'], 'v59.72 past its 336h allowance it is dead');
assert.deepEqual(deadNewsFeeds({ meta: { newsFeedHealth: [{ ...fedQuiet, status: 'error', parsed: 0 }] } }, { nowMs: fedNow }), ['Federal Reserve'], 'v59.58 an erroring Fed feed keeps the 72h gate');
assert.deepEqual(deadNewsFeeds({ meta: { newsFeedHealth: [{ ...fedQuiet, source: 'Google News - Wires' }] } }, { nowMs: fedNow }), ['Google News - Wires'], 'v59.58 a quiet Google query keeps the 72h gate');
assert.equal(dataSourceWarnings({ meta: { marketSentenceReject: 'latin-word' }, marketAnalysis: { sentence: { day: '2026-10-18' } } }, { nowMs: Date.parse(healthAt) }).length, 1, 'a rejected new-day sentence is named');
// 2026-10-19 pipeline redesign: feed records accumulate, an idle feed is named with its drop reasons, and one rumour rule
// labels the news bundle and the narrative context alike.
assert.deepEqual(health2.map((row) => [row.source, row.runs, row.keptTotal]), [['A', 2, 5], ['B', 2, 0]], 'feed runs and kept articles accumulate');
const idle = Array.from({ length: 28 }).reduce((prev) => mergeNewsFeedHealth(prev, [{ source: 'C', status: 'ok', kept: 1, selected: 0, dropped: { 'low-quality-source': 9 } }], healthAt), null);
assert.doesNotMatch(dataSourceWarnings({ meta: { newsFeedHealth: idle } }, { nowMs: Date.parse(healthAt) + 86400000 }).join('\n'), /"C" placed no article/, 'a day of refreshes is not yet an idle feed (the check is a week in time, not a run count)');
assert.match(dataSourceWarnings({ meta: { newsFeedHealth: idle } }, { nowMs: Date.parse(healthAt) + 8 * 86400000 }).join('\n'), /"C" placed no article in 28 runs .*low-quality-source 9/, 'a feed that never places an article for a week is named with why');
assert.equal(newsFloorDropReason({ tier: 4, score: 50, topicHits: 2 }), 'low-quality-source');
assert.equal(newsFloorDropReason({ tier: 2, score: 0, selectionReason: 'clickbait-filter' }), 'clickbait-filter');
assert.equal(newsFloorDropReason({ tier: 2, score: 40, topicHits: 0 }), 'no-market-topic');
for (const [text, level] of [['CoreWeave weighs debt sale, people familiar say', 'unconfirmed'], ['삼성전자 매각설 확산', 'rumor'], ['업계 관계자들이 전했다', 'unconfirmed'], ['Market Chatter: Oracle', 'rumor'], ['Nvidia beats estimates', 'reported'],
  // 건설·시설·증설 end in 설 and are not rumours; "알려졌다" marks a report unconfirmed only as the hearsay clause.
  ['AI 데이터센터 건설 확산에 전력주 강세', 'reported'], ['반도체 시설 확산', 'reported'], ['파운드리 증설 제기', 'reported'], ['위기설 확산에 은행주 약세', 'rumor'], ['합병 설 돌아', 'rumor'],
  ['삼성전자, 3분기 영업이익 12조로 알려졌다', 'reported'], ['연준 금리 인하 소식이 전해졌다', 'reported'], ['엔비디아가 인수를 검토 중인 것으로 알려졌다', 'unconfirmed'], ['감산에 합의했다고 전해졌다', 'unconfirmed']]) {
  assert.equal(reportVerification(text), level, `report verification: ${text}`);
  assert.equal(narrativeVerification(text), level, `narrative context uses the shared rule: ${text}`);
  assert.equal(newsHeadlineUnverified(text), level !== 'reported', `news bundle uses the shared rule: ${text}`);
}

// A KRX close aligns to the latest completed KRX session, not the US basis (10/12 -3.6% was shown as 10/8).
const krHistory = [
  { date: '2026-10-08', spx: 100, kospi: 6625.93, fieldMeta: { spx: { observedAt: '2026-10-08T20:00:00Z' }, kospi: { observedAt: '2026-10-08T06:30:00Z' } } },
  { date: '2026-10-09', spx: 101, kospi: 6625.93, fieldMeta: { spx: { observedAt: '2026-10-09T20:00:00Z' }, kospi: { observedAt: '2026-10-08T06:30:00Z' } } },
  { date: '2026-10-12', spx: 101, kospi: 6384.24, fieldMeta: { spx: { observedAt: '2026-10-09T20:00:00Z' }, kospi: { observedAt: '2026-10-12T06:30:00Z' } } }
];
const krAligned = alignMarketInputs({ history: krHistory, now: Date.parse('2026-10-12T09:00:00Z') });
assert.equal(krAligned.basis, '2026-10-09');
assert.equal(krAligned.s.kospi?.date, '2026-10-12', 'P1651: KOSPI uses its own completed session');
// Fundamentals whose period ended over 15 months before the session are held.
assert.equal(fundamentalPeriodTooOld('2019-12-31', '2026-10-09'), true);
assert.equal(fundamentalPeriodTooOld('2025-12-31', '2026-10-09'), false);
const chat = fs.readFileSync(new URL('../src/ui/chat/panel.js', import.meta.url), 'utf8');
assert.ok(!/가격·비중·손절·목표 범위도 근거와 사용자 조건이 있으면 분석할 수 있/.test(chat), 'P1652: chat contract forbids trade instructions');
assert.ok(!/v49\.75 구조:/.test(chat), 'P1652: no developer structure badge under answers');
const core = fs.readFileSync(new URL('../js/aio-core.js', import.meta.url), 'utf8');
assert.ok(core.includes('(?:headline:|market-analysis:'), 'P1651: whole citation brackets are stripped from AI text');
{
  // Codex audit F11: run the real stripper on the inputs that leaked (a comma list of dotted ids on the briefing)
  // instead of only checking that part of the regex exists; ordinary brackets, parentheses and links survive.
  const { stripEvidenceIds: strip } = await import('../src/domain/briefing/evidence-text.js');
  assert.equal(strip('지수가 올랐습니다 [market.index.spx, market.index.kospi]. 다음'), '지수가 올랐습니다. 다음', 'v57.83: a comma list of evidence ids is removed');
  assert.equal(strip('단일 [market.index.spx] 해시 [90b7eec7] 출처 [headline:https://x.com/a] 끝'), '단일 해시 출처 끝', 'v57.83: single ids, hashes and headline citations are removed');
  assert.equal(strip('정상 [참고] (S&P 500) (node.js) 링크 [텍스트](https://a.b) 2.5%'), '정상 [참고] (S&P 500) (node.js) 링크 [텍스트](https://a.b) 2.5%', 'v57.83: ordinary brackets, parentheses and links are kept');
  assert.equal(strip('S&P 500 -1.21%([market.index.spx:75cea69c]); 헤드라인'), 'S&P 500 -1.21%; 헤드라인', 'v58.72: an id wrapped in parentheses leaves no empty "()"');
  assert.equal(strip('한 해석입니다.; regime-context]\n해석이 가능합니다.;]\n읽힙니다.]'), '한 해석입니다.\n해석이 가능합니다.\n읽힙니다.', 'v59.99: the tail of a bracket whose opening was removed is debris');
  assert.equal(strip('비용이 커집니다 [향후 시나리오] [테마 시나리오].'), '비용이 커집니다.', 'v59.99: a packet section named as a source is removed');
  assert.equal(strip('정상 [참고] 문장입니다.\n배열 a[0] 값'), '정상 [참고] 문장입니다.\n배열 a[0] 값', 'v59.99: balanced ordinary brackets stay');
  assert.equal(strip('갈림길입니다 [[regime-context]]. 약해집니다 [[regime-context];].'), '갈림길입니다. 약해집니다.', 'v58.74: a doubled bracket around an id leaves no "[]" or "[;]"');
  // v59.84 (live briefing 2026-11-08 "[; regime-context]"): every mix of ";"/"," separators and empty slots around ids is
  // removed; enumerate the shapes instead of pinning one string.
  for (const open of ['', '; ', ', ', ';; ']) for (const sep of [', ', '; ', ';', ' ; ; ']) for (const close of ['', ';', ' ,']) {
    const input = `읽기입니다. [${open}market.index.spx:75cea69c${sep}regime-context${close}] 다음`;
    assert.equal(strip(input), '읽기입니다. 다음', `v59.84: evidence list ${JSON.stringify(input)} leaves no residue`);
  }
  assert.ok(core.includes("window._aioStripEvidenceIds(txt)"), 'v57.83: the legacy analysis sink uses the native stripper (P1847)');
}

// AI is always on, web search is automatic, one AI panel.
const shell = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
assert.ok(!/id="llm-switch-track"/.test(shell), 'P1653: no AI ON/OFF switch');
const aioUi1653 = fs.readFileSync(new URL('../js/aio-ui.js', import.meta.url), 'utf8');
assert.ok(!/llm-switch-track|function getLLMState\(/.test(aioUi1653), 'v57.77: no AI ON/OFF state read or switch-track writer in js/aio-ui.js'); // text-pin-ok: retirement absence
assert.ok(!/id="chat-home-inp"|id="chat-theme-detail-inp"/.test(shell), 'P1653: no per-page inline chat inputs');
assert.ok(/pageQuestions\(documentRef\)/.test(fs.readFileSync(new URL('../src/ui/panels/ask-panel.js', import.meta.url), 'utf8')), 'P1653: page prompts route to the top AI panel (v59.68: the screen\'s questions are the panel\'s chips)');
const connections = fs.readFileSync(new URL('../src/ui/panels/connections.js', import.meta.url), 'utf8');
assert.ok(!/aio-web-search-toggle/.test(connections), 'P1653: no web search toggle');
const shellJs = fs.readFileSync(new URL('../src/ui/components/responsive-shell.js', import.meta.url), 'utf8');
assert.ok(!/documentElement\.style\.setProperty\('--aio-visual/.test(shellJs), 'P1653: keyboard viewport events do not restyle the whole document');

// Free official data lanes.
const { netLiquiditySeries } = await import('../src/domain/macro/liquidity-growth.js');
const week = (i) => new Date(Date.UTC(2026, 0, 7) + i * 7 * 86400000).toISOString().slice(0, 10);
const liq = netLiquiditySeries({ series: { fedBalanceSheet: { observations: [[week(0), 6600000], [week(1), 6610000]] }, treasuryAccount: { observations: [[week(0), 800000], [week(1), 800000]] }, reverseRepo: { observations: [[week(0), 200], [week(1), 200]] } } });
assert.equal(liq.at(-1).value, 6610 - 800 - 200, 'P1654: net liquidity = Fed assets - TGA - RRP in USD billions');
const { mergeMacroSchedules } = await import('../src/data/macro-calendar.js');
assert.deepEqual(mergeMacroSchedules({ 'us-cpi': ['2026-12-10'] }, { 'us-cpi': ['2026-12-10', '2027-01-13', 'bad'] })['us-cpi'], ['2026-12-10', '2027-01-13'], 'P1654: produced release dates extend the schedule');

// One research transport — the shared Worker web search; no browser-side Google/Perplexity keys.
assert.ok(!/aio_google_cse_key_input/.test(shell) && !/_googleSearch|_aiWebSearch/.test(chat), 'P1655: personal search path removed');
// History keeps completed-close evidence; pre-open index prints are not closes.
const { usPreOpenIndexPrint } = await import('./fetch-data.mjs');
assert.equal(usPreOpenIndexPrint('^VIX', '2026-10-12T11:01:01Z'), true, 'P1656: Monday 07:01 ET VIX is a pre-open print');
assert.equal(usPreOpenIndexPrint('^VIX', '2026-10-09T20:15:01Z'), false, 'P1656: the 16:15 ET VIX close stays a close');
// Read as behaviour — the same session's completed record is kept; a record of another session is not that close.
const { mergeBackfillBars } = await import('./producer/history.mjs');
const kept = [{ date: '2026-10-09', vix: 19.1, fieldMeta: { vix: { valueBasis: 'completed-close', sessionDate: '2026-10-09', observedAt: '2026-10-09T20:15:01Z' } } }];
mergeBackfillBars(kept, { '2026-10-09': { vix: 18.7, fieldMeta: { vix: { sessionDate: '2026-10-09' } } } }, ['vix']);
assert.equal(kept[0].vix, 19.1, 'P1656: backfill does not overwrite completed-close evidence');

// Each market indicator's principle is one research-library note; every address the screens
// link to resolves, and every indicator that used to teach on a screen has one.
const { INDICATOR_NOTES } = await import('../src/domain/content/indicator-notes.js');
const { lessonById: frameById } = await import('../src/domain/knowledge/learning-core.js');
const libraryLessons = new Set(JSON.parse(fs.readFileSync(new URL('../public-data/principles/lesson-library.json', import.meta.url), 'utf8')).lessons.map((row) => row.id));
for (const id of ['trend', 'breadth', 'volatility', 'rates', 'credit', 'commodities', 'growth', 'inflation', 'policy', 'korea', 'liquidity', 'fg', 'aaii', 'term', 'composite', 'curve', 'assets']) {
  const target = INDICATOR_NOTES[id];
  const resolves = !!target && !!(target.node ? frameById(target.node) : libraryLessons.has(target.lesson));
  assert.equal(resolves, true, `v60.31 ${id} principle note resolves`);
}
assert.ok(!/추가 근거와 출처/.test(fs.readFileSync(new URL('../src/ui/components/market-regime.js', import.meta.url), 'utf8')), 'P1660: no evidence-dump fold title');
// Past outcomes by VIX band replace the failed composite score.
const { buildStressOutcomes, stressBandOf } = await import('../src/domain/market/signal/stress-outcomes.js');
const days = Array.from({ length: 120 }, (_, i) => new Date(Date.UTC(2020, 0, 1) + i * 86400000).toISOString().slice(0, 10));
const stress = buildStressOutcomes(days.map((d, i) => [d, 100 + i]), days.map((d, i) => [d, i < 60 ? 35 : 12]), { horizons: [21] });
assert.equal(stressBandOf(14.8).id, 'calm'); assert.equal(stressBandOf(30).id, 'stress');
assert.equal(stress.bands.find((b) => b.id === 'stress').episodes, 1, 'P1661: a run of days in one band is one episode');
assert.equal(stress.bands.find((b) => b.id === 'stress').horizons[21].hitRate, 100, 'P1661: rising series is all up');
assert.equal(stress.bands.find((b) => b.id === 'calm').horizons[21].n, 39, 'P1661: no forward window past the last close');

// The market screens link to the library through the one link renderer and carry no teaching blocks.
for (const file of ['sentiment-board.js', 'breadth-board.js', 'market-regime.js', 'macro-board.js', 'stress-outcomes.js']) {
  const source = fs.readFileSync(new URL(`../src/ui/components/${file}`, import.meta.url), 'utf8');
  const linksOnly = source.includes('principleLink(') && !source.includes('전문가 해석') && !source.includes('다른 축과의 연결');
  assert.equal(linksOnly, true, `v60.31 ${file} links its principle note and teaches nothing itself`);
}

// A product-surface edit outside the knowledge routes does not pull the knowledge browser shard; viewport gates run pages together.
const qaManifest = JSON.parse(fs.readFileSync(new URL('../architecture/qa-pipeline.json', import.meta.url), 'utf8'));
const surfaceRule = qaManifest.impactRules.find((rule) => rule.patterns.includes('src/ui/**'));
assert.ok(surfaceRule && !surfaceRule.groups.includes('browser-knowledge') && surfaceRule.groups.includes('browser-viewport'), 'P1664: src/ui edits select viewport but not the knowledge shard');
for (const file of ['ci-responsive-browser-check.mjs', 'ci-viewport-matrix-check.mjs']) assert.ok(RegExp('Promise\\.all\\((RESPONSIVE_QA_VIEWPORTS|VIEWPORTS)\\.map').test(fs.readFileSync(new URL(`./${file}`, import.meta.url), 'utf8')), `P1664: ${file} runs viewports together`);
// The watchdog's own previous run is a warning, and a missing Worker dispatch token triggers a data-plane redeploy.
assert.ok(/selfObservation = mode === 'watchdog' && id === 'watchdog'/.test(fs.readFileSync(new URL('./ci-external-pipeline-check.mjs', import.meta.url), 'utf8')), 'P1665: watchdog does not latch on its own failure');
assert.ok(/scheduler-dispatch-token-missing/.test(fs.readFileSync(new URL('../.github/workflows/deploy-data-plane.yml', import.meta.url), 'utf8')), 'P1665: missing dispatch token repairs the Worker');
// The producer job alone holds the refresh lock; waiting for CI/Pages runs in a separate job, and the watchdog follows each Pages deploy.
for (const file of ['refresh-data.yml', 'refresh-screener.yml']) {
  const wf = loadYaml(fs.readFileSync(new URL(`../.github/workflows/${file}`, import.meta.url), 'utf8'));
  // refresh-data.yml gains a read-only `cadence` job ahead of the producer; it holds no lock and writes nothing.
  const producer = Object.entries(wf.jobs).find(([name]) => !['converge', 'cadence'].includes(name));
  assert.ok(!wf.concurrency && producer[1].concurrency?.group === 'refresh-data' && wf.jobs.converge?.concurrency?.group === 'live-convergence', `P1666: ${file} convergence does not hold the refresh lock`);
  assert.ok(!producer[1].steps.some((step) => /ensure-live-convergence/.test(step.run || '')), `P1666: ${file} producer does not wait for Pages`);
}
const watchdogWf = loadYaml(fs.readFileSync(new URL('../.github/workflows/data-watchdog.yml', import.meta.url), 'utf8'));
assert.ok((watchdogWf.on || watchdogWf[true]).workflow_run?.workflows?.includes('Deploy GitHub Pages'), 'P1666: watchdog follows each Pages deploy');

// One reason for "why is this figure the previous release", decided where the board is assembled
// and rendered by the card chip and the '최근 공식 발표' block. The October CPI index was collected, but October 2025 was
// never published, so the year-over-year stays on September — the card read '이번 수집 실패, 직전 발표값'.
{
  const { buildMacroBoard } = await import('../src/domain/macro/indicators.js');
  const { recentMacroReleases } = await import('../src/domain/briefing/macro-releases.js');
  const months = Array.from({ length: 26 }, (_, i) => new Date(Date.UTC(2024, 8 + i, 1)).toISOString().slice(0, 10)).filter((date) => date !== '2025-10-01');
  const index = (base) => ({ frequency: 'monthly', observations: months.map((date, i) => [date, base * 1.003 ** i]) });
  const macroHistory = { schemaVersion: 'macro-history.v1', series: { cpiIndexNsa: index(310), coreCpiIndexNsa: index(320), cpiIndex: index(311), coreCpiIndex: index(321) } };
  const macro = { cpi: 3.7, _asOf_cpi: '2026-09-01', _source_cpi: 'last-known-good', _originSource_cpi: 'fred-official-primary', _freshness_cpi: 'stale-reference',
    coreCpi: 2.6, _asOf_coreCpi: '2026-09-01', _source_coreCpi: 'last-known-good', _originSource_coreCpi: 'fred-official-primary', _freshness_coreCpi: 'stale-reference', _comparatorGapSeries: ['cpi', 'coreCpi'] };
  const schedules = { 'us-cpi': ['2026-10-14', '2026-11-10'] };
  const cpiCard = (input) => buildMacroBoard(input).groups.find((group) => group.id === 'inflation').items.find((item) => item.id === 'cpi');
  const gap = cpiCard({ macro, macroHistory, schedules });
  assert.equal(gap.held?.kind, 'comparator-gap', 'v60.18 a comparator-gap CPI is held for that reason, not as a failed fetch');
  assert.equal(gap.held.chip, '10월분은 1년 전 같은 달 지수가 없어 9월분 표시', `v60.18 the CPI chip names the collected month and the one shown: ${gap.held.chip}`);
  assert.ok(!/last-known-good/.test(gap.meta), `v60.18 a kept value names its source, never the merge marker: ${gap.meta}`);
  const failed = cpiCard({ macro: { ...macro, _comparatorGapSeries: [] }, macroHistory, schedules });
  assert.equal(failed.held?.kind, 'fetch-failed', 'v60.18 without a comparator gap a stale-reference value is a failed fetch');
  const release = recentMacroReleases({ macro, macroHistory, schedules }, { nowMs: Date.parse('2026-11-10T14:30:00Z') }).find((row) => row.id === 'us-cpi');
  assert.equal(release?.items.at(-1)?.note, gap.held.sentence, 'v60.18 the 최근 공식 발표 block reads the board\'s reason (v60.86: as the card\'s fold note, off the figure line)');
  assert.ok(!release?.items.some((item) => item.targetText === gap.held.sentence), 'v60.86 the comparator-gap reason is not on the figure line');
  // The same class on the 통화정책 axis: a 부담 decided by the real policy rate is headed by that rate.
  const { buildMacroRead } = await import('../src/domain/macro/macro-read.js');
  const policy = buildMacroRead({ macro: { fedTargetUpper: 4, fedTargetLower: 3.75, dgs2: 3.9, corePce: 1.5 } }).axes.find((row) => row.id === 'policy');
  assert.ok(policy.state === 'burden' && policy.headline === '실질 기준금리 2.4%', `v60.18 a real-rate 부담 is headed by the real rate: ${policy.state} ${policy.headline}`);
}

// Expert review 2026-10-13 (거시 · 금리, M03-M06/M12-M14/M16/M18/M22, M01 consumers): synthetic counterexamples.
{
  const { buildLiquidityGrowthGroups, brentWtiCheck } = await import('../src/domain/macro/liquidity-growth.js');
  const { derivedThreeMonth } = await import('../src/domain/macro/rates-fx.js');
  const { observationSessionsBack: sessionPointBack } = await import('../src/domain/market/session/close-series.js');
  const { buildMacroRead } = await import('../src/domain/macro/macro-read.js');
  const month = (i) => new Date(Date.UTC(2024, i, 1)).toISOString().slice(0, 10);
  const wk = (i) => new Date(Date.UTC(2026, 6, 1) + i * 7 * 86400000).toISOString().slice(0, 10);
  const day = (i) => new Date(Date.UTC(2026, 7, 3) + i * 86400000).toISOString().slice(0, 10);
  const weekdays = Array.from({ length: 70 }, (_, i) => day(i)).filter((d) => ![0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay()));
  const mh = { schemaVersion: 'macro-history.v1', series: {
    ppiFinalDemand: { frequency: 'monthly', observations: Array.from({ length: 26 }, (_, i) => [month(i), 140 * 1.004 ** i]) },
    realGdp: { frequency: 'quarterly', observations: Array.from({ length: 10 }, (_, i) => [month(i * 3), 22000 * 1.005 ** i]) },
    jobOpenings: { frequency: 'monthly', observations: Array.from({ length: 12 }, (_, i) => [month(i + 14), 7000 + i * 50]) },
    fedBalanceSheet: { frequency: 'weekly', observations: Array.from({ length: 10 }, (_, i) => [wk(i), 6700000 + (i % 2) * 90000]) },
    treasuryAccount: { frequency: 'weekly', observations: Array.from({ length: 10 }, (_, i) => [wk(i), 900000]) },
    reverseRepo: { frequency: 'daily', observations: Array.from({ length: 10 }, (_, i) => [wk(i), 1]) },
    sofr: { frequency: 'daily', observations: weekdays.map((d) => [d, 3.87]) },
    // Both bounds of one date (fed-target-range.js); the old upper − 0.25 width is no longer assumed.
    fedTargetUpper: { frequency: 'daily', observations: [[day(0), 4]] },
    fedTargetLower: { frequency: 'daily', observations: [[day(0), 3.75]] },
    brent: { frequency: 'daily', observations: weekdays.map((d, i) => [d, 90 * (i < weekdays.length - 10 ? 1 : 1.25)]) }
  } };
  const lastWeekday = weekdays.at(-1);
  // The Brent comparison reads Brent futures closes from history (same contract type as WTI), not FRED spot.
  const history = weekdays.map((d, i) => ({ date: d, spx: 6000, wti: 85, brent: 90 * (i < weekdays.length - 10 ? 1 : 1.25) }));
  const referenceMs = Date.parse(`${lastWeekday}T00:00:00Z`) + 2 * 86400000;
  const items = Object.fromEntries(buildLiquidityGrowthGroups(mh, { history, referenceMs }).flatMap((g) => g.items).map((item) => [item.id, item]));
  const ppi = items.ppiFinalDemand;
  assert.ok(ppi.series.every((p) => Math.abs(p.value - (1.004 ** 12 - 1) * 100) < 1e-6), 'M03: the PPI line draws year-over-year %, not the index level');
  assert.equal(ppi.format(ppi.series[0].value), '+4.9%', 'M03/M16: the PPI range uses the value format');
  assert.ok(items.realGdp.series.every((p) => Math.abs(p.value - (1.005 ** 4 - 1) * 100) < 1e-6), 'M04: GDP draws annualized quarterly growth');
  assert.equal(items.realGdp.period, '26년 2분기', 'M04/M13: a 2026-04-01 GDP observation is 26년 2분기, not 4/1');
  assert.equal(items.jobOpenings.period, '2월분', 'M13: a monthly card names its month');
  assert.match(items.jobOpenings.format(9368), /^937만 건$/, 'M16 (v57.91 만 단위): the JOLTS range keeps the 만 건 unit');
  // The liquidity cards are the 자금 배관 chapter's rows (macro-chapters.js): net liquidity with its 4-week change, SOFR against the target range of its own date.
  const { buildMacroChapters } = await import('../src/domain/macro/macro-chapters.js');
  const plumbingRows = new Map(buildMacroChapters({ macroHistory: mh, history }).chapters.find((chapter) => chapter.id === 'plumbing').detail);
  assert.ok(!('netLiquidity' in items) && !('sofr' in items), 'v60.69: the liquidity cards are not drawn a second time beside the 자금 배관 chapter');
  assert.match([...plumbingRows].find(([name]) => name.startsWith('순유동성'))[1], /조 달러, 4주 [+-]?[0-9.,]+억 달러$/, 'v60.69 M05/M16: net liquidity keeps 조 달러 and states its 4-week change');
  assert.match(plumbingRows.get('목표 범위 3.75–4.00% 대비 SOFR'), /^범위 안, 상단 −13bp$/, 'M22/v60.16: SOFR inside the target range says how far under the upper bound it sits');
  assert.equal(buildLiquidityGrowthGroups(mh, { history, referenceMs: referenceMs + 6 * 86400000 }).flatMap((g) => g.items).find((i) => i.id === 'brent').stale, true, 'M14: a daily series 8 days old is stale');
  assert.ok(/ 현물 기준$/.test(items.brent.period) && items.brent.basis === 'spot' && /선물 종가와 숫자가 다를 수/.test(items.brent.reading)
    && Object.values(items).filter((i) => / 현물 기준$/.test(i.period || '')).length === 1, 'v57.81: the spot Brent card names its basis and date on its face, and only that card');
  const oil = brentWtiCheck(mh, history);
  assert.ok(oil.diverges && oil.basis === 'futures' && Math.round(oil.spread) === 28 && /보류/.test(oil.sentence), 'M06: Brent up 25% with WTI flat is flagged with the same-day spread');
  const spotOnly = brentWtiCheck(mh, history.map(({ brent, ...row }) => row));
  assert.ok(spotOnly.basis === 'spot' && spotOnly.spread == null && !spotOnly.diverges && /비교하거나/.test(spotOnly.sentence), 'P1726: spot Brent is never set against the WTI future (no spread, no divergence)');
  const read = buildMacroRead({ macroHistory: mh, history, rateFx: { wti20: -8 } });
  const { buildMacroChain } = await import('../src/domain/macro/macro-chain.js');
  const oilNode = buildMacroChain({ macroHistory: mh, history, rateFx: { wti20: -8 } }).nodes.find((n) => n.id === 'oil');
  assert.ok(oilNode.impact === 'unknown' && /브렌트/.test(oilNode.value), 'M06: the WTI oil node is not coloured favourable while Brent spikes');
  assert.ok(read.axes.find((a) => a.id === 'commodities').caveat, 'M06: the oil/dollar axis carries the Brent caveat');
  // M01 consumers: a Sunday row is not a session, so "1 session back" from Monday is Friday.
  const withSunday = [{ date: '2026-10-08', value: 1 }, { date: '2026-10-09', value: 2 }, { date: '2026-10-11', value: 3 }, { date: '2026-10-12', value: 4 }];
  assert.equal(sessionPointBack(withSunday, 1).date, '2026-10-09', 'M01: session count skips a weekend row');
  assert.equal(derivedThreeMonth({ series: { t10y3m: { observations: [['2026-10-09', 0.99]] } } }, { asOf: '2026-10-09', value: 5.24 }).value, 4.25, 'M22: 3-month = 10-year − T10Y3M on the same date');
  assert.equal(derivedThreeMonth({ series: { t10y3m: { observations: [['2026-10-08', 0.99]] } } }, { asOf: '2026-10-09', value: 5.24 }), null, 'M22: no 3-month point across dates');
  // M12/M18: a growth direction 5천 명 past its cut is 근소, and a neutral growth axis names the slow payrolls.
  const payrolls = [100000, 100080, 100160, 100240, 100290, 100340, 100392].map((v, i) => [month(i + 20), v]);
  const unemployment = Array.from({ length: 16 }, (_, i) => [month(i + 11), 4.1]);
  const corePceIndex = Array.from({ length: 16 }, (_, i) => [month(i + 11), 100 * 1.0025 ** i]);
  const macroRead = buildMacroRead({ macroHistory: { schemaVersion: 'macro-history.v1', series: { payrolls: { observations: payrolls }, unemployment: { observations: unemployment }, corePceIndex: { observations: corePceIndex } } } });
  assert.ok(macroRead.regime.near?.growth && macroRead.regime.inputs[1][3].endsWith('(근소)'), 'M12: a direction within half a rule step is 근소');
  assert.match(macroRead.regime.timing, /고용 26년 3월/, 'M12: the quadrant names the month it reads');
  // the cause is the axis's 판정 사유 row (fixed vocabulary, figures in parentheses), not a sentence.
  const growthReason = String(macroRead.axes.find((a) => a.id === 'growth').evidence.find((row) => row[0] === '판정 사유')?.[1] || '');
  assert.match(growthReason, /일자리 3개월 평균 기준 미만 .\+5\.1만 명, 기준 10만 명/, 'M18 (v58.74 one people unit): the neutral growth reason names its cause');
}

console.log('codex-structure-regression-fixture: OK');
// Pipeline redesign: the news receipt counts feeds on every axis, so a feed that stopped answering shows as
// a failure even while its earlier articles are carried (before, 29 articles were "updated" out of 12 feeds).
{
  const [first, second] = NEWS_FEEDS.map((feed) => feed.source);
  const bundle = Object.assign([{ feedSource: first }, { feedSource: first }, { feedSource: second }], { carriedCount: 1, feedHealth: [{ source: first, status: 'ok', kept: 4 }, { source: second, status: 'error', kept: 0 }] });
  const receipt = buildDomainReceipts({ previousMeta: null, attemptedAt: '2026-10-19T00:00:00Z', generatedAt: '2026-10-19T00:00:00Z', symbolCount: 0, quotes: [], failed: [], news: bundle, previousNews: [], fredSeriesIds: [], fredFetchedKeys: [], fredFailedSeries: [], planes: { bls: null, bea: null, treasury: null, aaii: null, putCall: null } }).news;
  assert.deepEqual([receipt.counts.eligible, receipt.counts.updated, receipt.counts.retained], [NEWS_FEEDS.length, 1, 1], 'news receipt: feeds answered vs feeds only carried');
  assert.equal(receipt.publication.status, 'PARTIAL', 'a feed that did not answer makes the news receipt partial');
  assert.match(receipt.publication.basis, /3 article\(s\), 2 collected this run/);
}
// Pipeline redesign: a data CI run that settles after its own 12-minute convergence wait fails the next
// awaiting cycle (before, only the 6-hour freshness watchdog saw it). Runs the real driver against a stubbed API.
{
  const stub = `data:text/javascript,${encodeURIComponent(`globalThis.fetch = async (url) => { const u = new URL(url); const json = (b) => new Response(JSON.stringify(b), { status: 200 });
    if (u.pathname.endsWith('/actions/workflows/ci.yml/runs')) return json({ workflow_runs: u.searchParams.get('head_sha') ? [{ id: 50, head_sha: 'new', status: 'in_progress' }]
      : [{ id: 50, head_sha: 'new', status: 'in_progress' }, { id: 49, head_sha: 'old', status: 'completed', conclusion: process.env.PREV }] });
    return new Response('', { status: 404 }); };`)}`;
  const converge = (prev) => spawnSync(process.execPath, ['--import', stub, 'scripts/ensure-live-convergence.mjs', '--await-sha', 'new', '--timeout-min', '0.005', '--poll-ms', '5'],
    { env: { PATH: process.env.PATH, GH_TOKEN: 'fixture', GITHUB_REPOSITORY: 'fixture/repo', PREV: prev }, encoding: 'utf8', timeout: 30000 });
  const failed = converge('failure');
  assert.equal(failed.status, 1, `an earlier data revision whose CI settled red fails the awaiting cycle: ${failed.stdout}${failed.stderr}`);
  assert.match(failed.stdout, /previous data revision old settled with a failed CI run 49/);
  assert.equal(converge('success').status, 0, 'an earlier green data revision leaves the awaiting cycle green');
  // Pipeline audit OPS-02: a timed-out or approval-blocked CI run is a failed attestation; a cancelled one is not.
  assert.equal(converge('timed_out').status, 1, 'P2052 an earlier data revision whose CI timed out fails the awaiting cycle');
  assert.equal(converge('action_required').status, 1, 'P2052 an earlier data revision whose CI needs approval fails the awaiting cycle');
  assert.equal(converge('cancelled').status, 0, 'P2052 a cancelled earlier run stays green');
}
// A commit from another producer while the awaited revision's CI ran: the driver hands Pages the newest attested head,
// not the revision Pages would refuse as stale. A head whose CI has not attested leaves the awaited revision.
{
  const stub = `data:text/javascript,${encodeURIComponent(`globalThis.fetch = async (url) => { const u = new URL(url); const json = (b) => new Response(JSON.stringify(b), { status: 200 });
    const done = (id, sha) => ({ id, head_sha: sha, status: 'completed', conclusion: 'success' });
    if (u.pathname.endsWith('/commits/main')) return json({ sha: process.env.HEAD });
    if (u.pathname.endsWith('/actions/workflows/ci.yml/runs')) { const sha = u.searchParams.get('head_sha'); return json({ workflow_runs: sha === 'new' ? [done(50, 'new')] : sha === 'newer' && process.env.NEWER === 'attested' ? [done(60, 'newer')] : sha === 'newer' ? [{ id: 60, head_sha: 'newer', status: 'in_progress' }] : [] }); }
    if (u.pathname.endsWith('/artifacts')) return json({ artifacts: [{ name: 'aio-release-attestation', expired: false }] });
    return new Response('', { status: 404 }); };`)}`;
  const follow = (head, newer) => JSON.parse(spawnSync(process.execPath, ['--import', stub, 'scripts/ensure-live-convergence.mjs', '--await-sha', 'new', '--timeout-min', '0.005', '--poll-ms', '5', '--dry-run', '--json'],
    { env: { PATH: process.env.PATH, GH_TOKEN: 'fixture', GITHUB_REPOSITORY: 'fixture/repo', HEAD: head, NEWER: newer }, encoding: 'utf8', timeout: 30000 }).stdout);
  const moved = follow('newer', 'attested');
  assert.deepEqual([moved.targetSha, moved.ciRunId, moved.actions[0]?.inputs?.expected_sha], ['newer', 60, 'newer'], 'v61.04 a head that moved while CI ran is the revision handed to Pages');
  const still = follow('new', 'attested');
  assert.deepEqual([still.targetSha, still.ciRunId], ['new', 50], 'v61.04 an unmoved head hands over the awaited revision');
  const pending = follow('newer', 'running');
  assert.deepEqual([pending.targetSha, pending.ciRunId], ['new', 50], 'v61.04 a moved head without an attested run leaves the awaited revision');
}
}, 'code'],
['shipped-reading', async () => {
  const { stripEvidenceIds: strip } = await import('../src/domain/briefing/evidence-text.js');
  const data = JSON.parse(fs.readFileSync(new URL('../public-data/data.json', import.meta.url), 'utf8'));
  const texts = [];
  const walk = (o) => { if (typeof o === 'string') texts.push(o); else if (o && typeof o === 'object') Object.values(o).forEach(walk); };
  walk(data.marketAnalysis || {});
  const leaks = texts.map(strip).filter((t) => /\[[\s;,]*[a-z][a-z0-9]*(?:[-_.][a-z0-9]+)+[^\]\n]*\]/.test(t));
  assert.deepEqual(leaks.map((t) => t.slice(0, 80)), [], 'v59.84: no evidence-id bracket survives the stripper in the shipped market reading');
  console.log('codex-structure-regression-fixture: shipped reading OK');
}, 'data'],
]);
