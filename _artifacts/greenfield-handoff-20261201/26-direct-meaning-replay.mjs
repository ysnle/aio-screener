import { isDeepStrictEqual } from 'node:util';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { correctionEpisodes, correctionReading } from '../src/domain/scenarios/correction-base-rates.js';
import { buildScenarioOutcomes } from '../scripts/build-scenario-outcomes.mjs';
import { atomicWriteJsonSync } from '../scripts/lib/atomic-write.mjs';
import { outsideDataRoot } from '../scripts/lib/data-publish-sets.mjs';
import { newsTickerReaders, readNewsTickerTables } from '../scripts/lib/news-ticker-seeds.mjs';
import { fileURLToPath } from 'node:url';
import { annualizedQuarterlySeries, monthlyYoySeries, netLiquiditySeries } from '../src/domain/macro/liquidity-growth.js';
import { hyperscalerQuarters } from '../src/domain/themes/ai-capex-quarters.js';
import { buildReferenceTickerMap, resolveExactTicker, referenceTickerOf, normalizeCusip } from '../src/domain/instruments/ticker-exact.js';
import { articleTickers } from '../src/domain/news/article-tickers.js';
import { formatKrw, parseUsdAmount, parseUsdPerShare, releaseSession } from '../src/domain/briefing/event-briefs.js';
import { convertCashBalances } from '../src/domain/portfolio/cash.js';
import { readCashBalances, PORTFOLIO_CASH_KEY } from '../src/data/portfolio-cash.js';
import { safeSourceUrl, businessProfileFor } from '../src/domain/entity/business-profiles.js';
import { dcfValue } from '../src/domain/fundamental/analysis-read.js';
import { detectSplitSuspects } from '../src/domain/masters/corporate-actions.js';
import { finiteNumber, readNumber, pearson, quantileSorted, surprisePct } from '../src/domain/shared/number.js';
import { latchedState } from '../src/domain/shared/latch.js';
import { createEvidenceRegistry } from '../src/domain/knowledge/evidence.js';
import { historyFieldLast, pageLensReads } from '../src/domain/narrative/lens-registry.js';
import { selectScreenLessons } from '../src/domain/guide/lessons.js';
import { auditCapabilityClaims } from '../src/domain/content/capability-manifest.js';
import { researchReference } from '../src/domain/research/reference.js';
import { pageCloseDate, otherCloseLabel } from '../src/domain/market/session/page-close.js';
import { isDecisionEligibleSourceKind, isReferenceEligibleSourceKind } from '../src/data/contracts/source-kind.js';
import { splitAnswerText } from '../src/ai/response/answer-envelope.js';
import { createOpenAiReceiptObserver } from '../worker/openai-usage.mjs';
import { splitRouteHash } from '../src/platform/route-hash.js';
import { createStorageGateway } from '../src/platform/storage.js';
import { parseRouteDeepLink, routeDeepLinkHash } from '../src/app/router.js';
import { createSelector } from '../src/state/memoize.js';
import { rankingPopulationExclusion } from '../src/domain/screener/factor-ranks.js';
import { recentDrop } from '../src/domain/technical/bands.js';

const results = [];
const asset = (path) => JSON.parse(readFileSync(new URL(`../public-data/${path}`, import.meta.url), 'utf8'));
const round = (n) => typeof n === 'number' ? Number(n.toFixed(8)) : n;
function check(id, unit, input, expected, actualValue) {
  try {
    const actual = actualValue();
    results.push({ id, unit, input, expected, actual, match: isDeepStrictEqual(actual, expected) });
  } catch (error) {
    results.push({ id, unit, input, expected, error: String(error), match: false });
  }
}

const caseCloses = (...values) => values.map((close, index) => [`2026-06-${String(index + 1).padStart(2, '0')}`, close]);
const correction = (values) => correctionEpisodes(caseCloses(...values)).episodes.map(({ bear, sessionsToDepth }) => ({ bear, sessionsToDepth }));
check('SCN-01', 'scenarios/correction-base-rates.js:correctionEpisodes', [100, 93, 100], [{ bear: false, sessionsToDepth: 1 }], () => correction([100, 93, 100]));
check('SCN-02', 'scenarios/correction-base-rates.js:correctionEpisodes', [100, 92, 80, 100], [{ bear: true, sessionsToDepth: 1 }], () => correction([100, 92, 80, 100]));
check('SCN-03', 'scenarios/correction-base-rates.js:correctionEpisodes', [[100, 92.99, 100], [100, 92, 79.99, 100], [100, 93.01, 100]], [[{ bear: false, sessionsToDepth: 1 }], [{ bear: true, sessionsToDepth: 1 }], []], () => [[100, 92.99, 100], [100, 92, 79.99, 100], [100, 93.01, 100]].map(correction));
check('SCN-04', 'scenarios/correction-base-rates.js:correctionEpisodes', [100, 91], [0, true], () => { const value = correctionEpisodes(caseCloses(100, 91)); return [value.episodes.length, Boolean(value.open)]; });
check('SCN-05', 'scripts/build-scenario-outcomes.mjs:buildScenarioOutcomes', '10 sequential exact 7% corrections and recoveries', [10, 0], () => {
  const values = Array.from({ length: 10 }, () => [100, 93]).flat().concat(100);
  const value = buildScenarioOutcomes({ nasdaq: caseCloses(...values) }).corrections;
  return value == null ? null : [value.n, value.bear];
});
check('SCN-06', 'scenarios/correction-base-rates.js:correctionReading', 'current 93 against published high 100', [true, true], () => {
  const rates = { rule: { depthPct: 7, bearPct: 20, fastSessions: 28 }, high: { close: 100, date: '2026-06-01' }, n: 10, bear: 2, fastN: 5, fastBear: 1, from: '1986-01-02' };
  const value = correctionReading(rates, { close: 93, closeDate: '2026-06-02' });
  return [value.open, value.inCorrection];
});

const points = (...rows) => rows.map(([date, value]) => ({ date, value }));
const series = (rows) => annualizedQuarterlySeries(points(...rows)).map((row) => round(row.value));
for (const [id, rows, expected] of [
  ['MAC-01', [['2026-01-01', 100], ['2026-02-01', 102]], []],
  ['MAC-02', [['2026-01-01', 100], ['2026-01-01', 102]], []],
  ['MAC-03', [['2026-04-01', 100], ['2026-01-01', 102]], []],
  ['MAC-04', [['2025-10-01', 100], ['2026-01-01', 102]], [8.243216]],
  ['MAC-05', [['2025-10-01', 100], ['2026-04-01', 102]], []],
]) check(id, 'macro/liquidity-growth.js:annualizedQuarterlySeries', rows, expected, () => series(rows));
check('MAC-06', 'macro/liquidity-growth.js:monthlyYoySeries', [['2024-02-29', 100], ['2025-02-01', 112]], [12], () => monthlyYoySeries(points(['2024-02-29', 100], ['2025-02-01', 112])).map((row) => round(row.value)));
const liquidity = (date) => netLiquiditySeries({ series: {
  fedBalanceSheet: { observations: [['2026-06-10', 8000000]] }, treasuryAccount: { observations: [[date, 500000]] }, reverseRepo: { observations: [['2026-06-10', 200]] },
} }).map((row) => row.value);
check('MAC-07', 'macro/liquidity-growth.js:netLiquiditySeries', 'Fed 8,000,000m; TGA 500,000m; RRP 200bn, TGA lag 7d/8d/future 1d', [[7300], [], []], () => ['2026-06-03', '2026-06-02', '2026-06-11'].map(liquidity));

const capex = (endsA, endsB) => hyperscalerQuarters([
  { symbol: 'AAA', quarters: endsA.map((end) => ({ end, ocf: 10, capex: 6 })) },
  { symbol: 'BBB', quarters: endsB.map((end) => ({ end, ocf: 20, capex: 9 })) },
], ['AAA', 'BBB']);
check('THM-01', 'themes/ai-capex-quarters.js:hyperscalerQuarters', { anchors: ['2026-03-31', '2026-06-30'], secondIssuer: ['2026-05-16'] }, 1, () => capex(['2026-03-31', '2026-06-30'], ['2026-05-16']).length);
check('THM-02', 'themes/ai-capex-quarters.js:hyperscalerQuarters', { anchors: ['2026-03-31', '2026-06-30'], secondIssuer: ['2026-02-28', '2026-05-31'] }, [['2026-03-31', 15], ['2026-06-30', 15]], () => capex(['2026-03-31', '2026-06-30'], ['2026-02-28', '2026-05-31']).map((row) => [row.end, row.fcf]));

const referenceRow = (tickerReference, cusipNormalized = '123456789') => ({ cusipNormalized, tickerReference, issuerCanonical: 'Example Common' });
const crosswalk = (records) => resolveExactTicker({ titleOfClass: 'COM', reference: buildReferenceTickerMap({ records }).get('123456789') });
check('ID-01', 'instruments/ticker-exact.js:buildReferenceTickerMap', ['AAA', 'BBB'], [null, null], () => [crosswalk([referenceRow('AAA'), referenceRow('BBB')]), crosswalk([referenceRow('BBB'), referenceRow('AAA')])]);
check('ID-02', 'instruments/ticker-exact.js:resolveExactTicker', 'same mapping, cross-source conflict, preferred share', ['AAA', null, null], () => [crosswalk([referenceRow('AAA'), referenceRow('AAA')]), resolveExactTicker({ titleOfClass: 'COM', reference: { ticker: 'AAA' }, figi: { s: 'EXACT', t: 'BBB' } }), resolveExactTicker({ titleOfClass: 'PREFERRED', figi: { s: 'EXACT', t: 'AAA' } })]);
const article = (title) => articleTickers({ title }, { knownTickers: new Set(['HEI-A', 'HEI', 'ARM', 'NVDA', 'COO']) });
check('NEWS-01', 'news/article-tickers.js:articleTickers', '$HEI-A shares rise', ['HEI-A'], () => article('$HEI-A shares rise'));
check('NEWS-02', 'news/article-tickers.js:articleTickers', ['HEI-A shares rise', 'Former FTX COO joins NVDA', '$ARM shares rise', 'ARM of a crane'], [['HEI-A'], ['NVDA'], ['ARM'], []], () => ['HEI-A shares rise', 'Former FTX COO joins NVDA', '$ARM shares rise', 'ARM of a crane'].map(article));
const newsTables = readNewsTickerTables(fileURLToPath(new URL('../', import.meta.url)));
check('NEWS-03', 'scripts/lib/news-ticker-seeds.mjs:newsTickerReaders', '$HEI-A shares rise, HEI-A absent from the actual news symbol list', [], () => newsTickerReaders(newsTables).tickers({ title: '$HEI-A shares rise' }));

check('BRF-01', 'briefing/event-briefs.js:parseUsdPerShare', '-$-0.12', null, () => parseUsdPerShare('-$-0.12'));
check('BRF-02', 'briefing/event-briefs.js:parseUsdPerShare', ['$(0.12)', '$1.23', '-$0.12', '$0.12 to $0.15'], [-0.12, 1.23, -0.12, null], () => ['$(0.12)', '$1.23', '-$0.12', '$0.12 to $0.15'].map(parseUsdPerShare));
check('BRF-03', 'briefing/event-briefs.js:parseUsdAmount/formatKrw', ['$5 billion', '$5 billion to $6 billion', '$1,902,418', '104,615,483 million KRW'], [5000000000, null, null, '104.62조원'], () => [parseUsdAmount('$5 billion'), parseUsdAmount('$5 billion to $6 billion'), parseUsdAmount('$1,902,418'), formatKrw(104615483, 1000000)]);
check('BRF-04', 'briefing/event-briefs.js:formatKrw', [null, 0], [null, '0원'], () => [formatKrw(null), formatKrw(0)]);
check('BRF-05', 'briefing/event-briefs.js:releaseSession', 'date-only 11/27 and 17:59Z/18:00Z around NY 13:00 half-day close', [['2026-11-27', false], ['2026-11-27', false], ['2026-11-27', true]], () => [releaseSession('2026-11-27T00:00:00Z', { dateOnly: true }), releaseSession('2026-11-27T17:59:00Z'), releaseSession('2026-11-27T18:00:00Z')].map((row) => [row.releaseDate, row.afterClose]));

const cash = (balances) => { const value = convertCashBalances({ balances, target: 'USD' }); return [value.ok, value.invalid, value.total]; };
check('PF-01', 'portfolio/cash.js:convertCashBalances', { currency: 'USD', amount: true }, [false, 1, null], () => cash([{ currency: 'USD', amount: true }]));
check('PF-02', 'portfolio/cash.js:convertCashBalances', ['USD 100 + KRW bad', 'USD 100 + KRW 200 without FX', 'USD 100 + KRW 0'], [[false, 1, null], [false, 0, null], [true, 0, 100]], () => ['bad', 200, 0].map((amount) => cash([{ currency: 'USD', amount: 100 }, { currency: 'KRW', amount }])));
check('PF-03', 'portfolio/cash.js:convertCashBalances', { amount: 100, target: 'USD' }, [false, null], () => { const value = convertCashBalances({ balances: [{ amount: 100 }], target: 'USD' }); return [value.ok, value.total]; });
check('PF-04', 'data/portfolio-cash.js:readCashBalances→portfolio/cash.js', { USD: true }, [false, 0, null], () => { const storage = { getItem: (key) => key === PORTFOLIO_CASH_KEY ? '{"USD":true}' : null }; return cash(readCashBalances(storage).balances); });
check('PF-05', 'data/portfolio-cash.js:readCashBalances', { USD: 0 }, [true, [{ currency: 'USD', amount: 0 }]], () => { const value = readCashBalances({ getItem: (key) => key === PORTFOLIO_CASH_KEY ? '{"USD":0}' : null }); return [value.known, value.balances]; });

check('ENT-01', 'entity/business-profiles.js:businessProfileFor', 'a different issuer profile and exact issuer without a profile', [null, 'unavailable'], () => { const value = businessProfileFor('AAA', { market: 'US' }, { businessProfile: { symbol: 'BBB', description: 'other', sourceUrl: 'https://example.org/filing' } }); return [value.description, value.descriptionStatus]; });
check('ENT-02', 'entity/business-profiles.js:safeSourceUrl', ['https://example.org/filing', 'http://example.org/filing', 'https://name@example.org/filing'], ['https://example.org/filing', null, null], () => ['https://example.org/filing', 'http://example.org/filing', 'https://name@example.org/filing'].map(safeSourceUrl));
check('FIN-01', 'fundamental/analysis-read.js:dcfValue', { fcf: 100, g: 0, r: 0.1, terminal: 0, years: 1 }, 1000, () => round(dcfValue(100, 0, .1, 0, 1)));
check('FIN-02', 'fundamental/analysis-read.js:dcfValue', { fcf: 100, g: 0, r: 0.1, terminal: 0.1, years: 1 }, null, () => dcfValue(100, 0, .1, .1, 1));

const splitRow = { cusipNormalized: '123456789', reportPeriod: '2026-03-31', shares: 200, priorShares: 100, value: 1000, priorValue: 1000 };
const votes = (...ids) => detectSplitSuspects(ids.map((managerId) => ({ ...splitRow, managerId })));
check('MST-01', 'masters/corporate-actions.js:detectSplitSuspects', '2x shares, 0.5x price, 3 distinct or same filer IDs', [{ shareRatio: 2, priceRatio: 0.5, filers: 3 }, null], () => [votes('A', 'B', 'C').get('123456789|2026-03-31'), votes('A', 'A', 'A').get('123456789|2026-03-31') ?? null]);
check('NUM-01', 'shared/number.js:finiteNumber/readNumber', ['12', ' ', true, 0], [null, 12, null, null, 0], () => [finiteNumber('12'), readNumber('12'), readNumber(' '), readNumber(true), readNumber(0)]);
check('NUM-02', 'shared/number.js:quantileSorted/pearson/surprisePct', 'R7 90th; constant pair; loss -0.25 vs -0.50; zero basis', [28, null, 50, null], () => [quantileSorted([10, 20, 30], .9), pearson([1, 1, 1], [2, 4, 6]), surprisePct(-.25, -.50), surprisePct(1, 0)]);
check('RULE-01', 'shared/latch.js:latchedState', 'enter >= 25; exit <= 18; 25, 20, then optionally 18', [{ on: true, since: 'a' }, { on: false, since: null }], () => [points(['a', 25], ['b', 20]), points(['a', 25], ['b', 20], ['c', 18])].map((rows) => latchedState(rows, (row) => row.value >= 25, (row) => row.value <= 18)));
check('IS-01', 'knowledge/evidence.js:createEvidenceRegistry', 'same ID and URL, conflicting permissions', ['allowedUse', null], () => { const one = { id: 'q', url: 'https://example.org' }; const value = createEvidenceRegistry([{ ...one, allowedUse: 'REFERENCE_ONLY' }], [{ ...one, allowedUse: 'DECISION' }]); return [value.conflicts[0]?.field, value.resolve('missing')]; });
check('CONTENT-01', 'content/capability-manifest.js:auditCapabilityClaims', 'unregistered capability with no claim mode', [false, ['unknown-capability', 'claim-mode-missing']], () => { const value = auditCapabilityClaims({ claims: [{ capability: 'no-capability', text: '관측' }] }); return [value.ok, value.issues[0]?.issues]; });
check('NAR-01', 'narrative/lens-registry.js:historyFieldLast', 'one market field carried forward from March 1 to March 2', '2026-03-01', () => historyFieldLast([{ date: '2026-03-01', spy: 100 }, { date: '2026-03-02', spy: 100, fieldMeta: { spy: { sessionDate: '2026-03-01' } } }], 'spy').date);
check('NAR-02', 'narrative/lens-registry.js:historyFieldLast', 'three rows, one explicitly carried original observation, two copies', 1, () => historyFieldLast([{ date: '2026-03-02', spy: 100 }, ...['2026-03-03', '2026-03-04'].map((date) => ({ date, spy: 100, fieldMeta: { spy: { sessionDate: '2026-03-02' } } }))], 'spy').count);
check('GUIDE-01', 'guide/lessons.js:selectScreenLessons', 'single-stock technical page, 2 items', [['breakout-without-volume', null], ['extended-entry', null]], () => selectScreenLessons('technical', {}, { limit: 2 }).map((row) => [row.id, row.reason]));
check('RES-01', 'research/reference.js:researchReference', 'not loaded, failed, schema mismatch, empty valid', ['loading', 'unavailable', 'unavailable', 'empty'], () => [researchReference(null).state, researchReference(null, { loadState: 'failed' }).state, researchReference({ rows: [] }).state, researchReference({ schemaVersion: 'research-reference.v1', groups: [] }).state]);
check('MKT-01', 'market/session/page-close.js:pageCloseDate/otherCloseLabel', ['2026-07-06T15:00Z', '2026-07-06T21:00Z', 'older close 2026-07-02'], [null, '2026-07-06', '7/2 미국 종가 기준'], () => [pageCloseDate(Date.parse('2026-07-06T15:00Z')), pageCloseDate(Date.parse('2026-07-06T21:00Z')), otherCloseLabel('2026-07-02', undefined, Date.parse('2026-07-06T21:00Z'))]);
check('DATA-01', 'data/contracts/source-kind.js:isDecisionEligibleSourceKind', ['T1_OFFICIAL', 'T2_LICENSED', 'unregistered', 'T4_UNVERIFIED'], [true, true, false, false], () => ['T1_OFFICIAL', 'T2_LICENSED', 'unregistered', 'T4_UNVERIFIED'].map(isDecisionEligibleSourceKind));
check('DATA-02', 'data/contracts/source-kind.js:isReferenceEligibleSourceKind', ['T1_OFFICIAL', 'T4_REFERENCE', 'unregistered'], [true, true, false], () => ['T1_OFFICIAL', 'T4_REFERENCE', 'unregistered'].map(isReferenceEligibleSourceKind));
check('AI-01', 'ai/response/answer-envelope.js:splitAnswerText', ['sentence + partial marker', 'sentence + truncated JSON', 'sentence + complete metadata'], [['끝났다.', 'missing'], ['끝났다.', 'incomplete'], ['끝났다.', 'ok']], () => ['끝났다. 남은 문장 [AI_ANSW', '끝났다. [AI_ANSWER_META]{"claims":', '끝났다. [AI_ANSWER_META]{"claims":[]}[/AI_ANSWER_META]'].map((value) => { const result = splitAnswerText(value, { unfinished: true }); return [result.body, result.metaState]; }));
check('AI-02', 'worker/openai-usage.mjs:createOpenAiReceiptObserver', 'UTF-8 byte chunks, complete / max output / canceled / truncated tail', [15, 15, null, null], () => {
  const frame = (type, reason) => `data: ${JSON.stringify({ type, response: { text: '한글', usage: { total_tokens: 15 }, incomplete_details: { reason } } })}\r\n\r\n`;
  return [frame('response.completed'), frame('response.incomplete', 'max_output_tokens'), frame('response.incomplete', 'cancelled'), frame('response.completed').trimEnd()].map((source) => {
    const reader = createOpenAiReceiptObserver('text/event-stream; charset=utf-8');
    for (const byte of new TextEncoder().encode(source)) reader.push(Uint8Array.of(byte));
    return reader.finish()?.usage?.total_tokens ?? null;
  });
});
check('NAV-01', 'platform/route-hash.js:splitRouteHash', '#ticker/BRK-B?note=a%2Bb&tag=x&tag=y', ['ticker', 'BRK-B', 'a+b', ['x', 'y']], () => { const value = splitRouteHash('#ticker/BRK-B?note=a%2Bb&tag=x&tag=y'); return [value.route, value.arg, value.params.get('note'), value.params.getAll('tag')]; });
check('NAV-02', 'app/router.js:parseRouteDeepLink/routeDeepLinkHash', 'update view on a path-form instrument link, and an unknown route', [['ticker', 'BRK-B', 'issues'], null], () => { const value = parseRouteDeepLink(routeDeepLinkHash('#ticker/BRK-B?view=summary', 'ticker', 'view', 'issues')); return [[value.routeId, value.entityId, value.view], parseRouteDeepLink('#not-a-route')]; });
check('PLATFORM-01', 'platform/storage.js:createStorageGateway', 'all Web Storage calls denied', ['fallback', false, false], () => { const deny = () => { throw new Error('denied'); }; const store = createStorageGateway({ storage: { getItem: deny, setItem: deny, removeItem: deny } }); return [store.get('a', 'fallback'), store.set('a', 'b'), store.remove('a')]; });
check('STATE-01', 'state/memoize.js:createSelector', 'same selected array, changed unrelated field; then a fresh array', [true, false, 2], () => { let calls = 0; const select = createSelector([(state) => state.rows], (rows) => { calls++; return { size: rows.length }; }); const rows = [1]; const a = select({ rows, busy: true }); const b = select({ rows, busy: false }); const c = select({ rows: [1], busy: false }); return [a === b, b === c, calls]; });

check('SCREEN-01', 'screener/factor-ranks.js:rankingPopulationExclusion', 'ETF, SIC 6770, expanded stocks 999,999 / 1,000,000 USD, pinned 8% / 1%', ['fund', 'spac', 'illiquid', null, 'pinned'], () => [{ assetType: 'ETF' }, { sic: '6770' }, { universeTier: 'extended', dollarVolume30d: 999999 }, { universeTier: 'extended', dollarVolume30d: 1000000 }, { vol: 8, adrPct: 1 }].map(rankingPopulationExclusion));
check('TECH-01', 'technical/bands.js:recentDrop', 'just on and below −2×ADR; ADR=0', [[-2, false], [-2, true], null], () => [{ ret5d: -4, adrPct: 2 }, { ret5d: -4.001, adrPct: 2 }, { ret5d: -4, adrPct: 0 }].map((row) => { const read = recentDrop(row); return read && [read.multiple, read.broken]; }));
check('OPS-01', 'scripts/lib/atomic-write.mjs:atomicWriteJsonSync', 'write two revisions to one temporary fixture path', [{ revision: 2 }, ['release.json']], () => {
  const dir = new URL('./direct-fixture/', import.meta.url), target = new URL('release.json', dir);
  mkdirSync(dir, { recursive: true });
  for (const revision of [1, 2]) atomicWriteJsonSync(target, { revision });
  return [JSON.parse(readFileSync(target, 'utf8')), readdirSync(dir).sort()];
});
check('OPS-02', 'scripts/lib/data-publish-sets.mjs:outsideDataRoot', ['public-data/data.json', 'public-data-old/data.json', 'src/app.js'], ['public-data-old/data.json', 'src/app.js'], () => outsideDataRoot(['public-data/data.json', 'public-data-old/data.json', 'src/app.js']));

const referenceMaster = asset('masters/security-master-reference.json');
const byCusip = new Map();
for (const record of referenceMaster.records || []) {
  const ticker = referenceTickerOf(record), cusip = normalizeCusip(record.cusipNormalized);
  if (!ticker || !cusip) continue;
  if (!byCusip.has(cusip)) byCusip.set(cusip, new Set());
  byCusip.get(cusip).add(ticker);
}
const bigTech = asset('bigtech-cashflow.json'), realGdp = asset('macro-history.json').series.realGdp;
const gdpPeriods = realGdp.observations.map(([date]) => { const [y, m] = date.split('-').map(Number); return y * 4 + Math.floor((m - 1) / 3); });
const capexPicks = new Map();
const allCapex = bigTech.hyperscalers.members.map((id) => bigTech.issuers.find((row) => row.symbol === id));
for (const anchor of allCapex[0].quarters) {
  const picks = allCapex.map((row) => row.quarters.filter((q) => Math.abs(Date.parse(q.end) - Date.parse(anchor.end)) <= 46 * 86400000));
  if (picks.every((rows) => rows.length === 1)) picks.forEach(([q], i) => { const key = `${allCapex[i].symbol}/${q.end}`; capexPicks.set(key, (capexPicks.get(key) ?? 0) + 1); });
}
const publishedHistory = asset('history.json');
const h = Array.isArray(publishedHistory) ? publishedHistory : publishedHistory.rows;
const carried = Object.fromEntries(['spx', 'vix', 'fg', 'kospi'].map((field) => {
  const withValue = (h ?? []).filter((row) => readNumber(row[field]) !== null);
  const unique = new Set(withValue.map((row) => String(row.fieldMeta?.[field]?.sessionDate || row.date).slice(0, 10)));
  return [field, { filledRows: withValue.length, datedObservations: unique.size, countedByApp: historyFieldLast(h, field)?.count ?? 0 }];
}));
check('NAR-03', 'narrative/lens-registry.js:pageLensReads', 'pinned 420 rows of published history, rendered source coverage for signal', ['S&P 500 종가 301거래일', 'VIX 종가 301거래일', '코스피 종가 293거래일'], () => {
  const byId = Object.fromEntries(pageLensReads('signal', { history: h, nowMs: Date.parse('2026-12-01T14:00:00Z') }).map((item) => [item.id, item.scope]));
  return [byId.trend, byId.volatility, byId.korea];
});
const sampleTickers = ['HEI', 'HEI-A', 'BRK', 'BRK-B', 'LEN', 'LEN-B'];
const publishedRates = asset('scenario-outcomes.json').corrections;
const liveInputs = {
  referenceRecords: referenceMaster.records.length, referenceUniqueCusips: byCusip.size, referenceConflicts: [...byCusip].filter(([, symbols]) => symbols.size > 1).map(([cusip, symbols]) => [cusip, [...symbols]]),
  gdpRows: gdpPeriods.length, gdpRepeatedOrBackwards: gdpPeriods.filter((p, i) => i && p <= gdpPeriods[i - 1]).length,
  capexMembers: allCapex.length, capexPublishedAlignedQuarters: hyperscalerQuarters(bigTech.issuers).length, capexUniqueRowReuse: [...capexPicks].filter(([, count]) => count > 1),
  historyRows: h?.length ?? 0, carried,
  shellTickerSamples: Object.fromEntries(sampleTickers.map((symbol) => [symbol, newsTables.knownTickers.includes(symbol)])),
  publishedRates: { from: publishedRates.from, to: publishedRates.to, n: publishedRates.n, bear: publishedRates.bear, fastN: publishedRates.fastN, fastBear: publishedRates.fastBear },
};
const summary = { cases: results.length, matched: results.filter((item) => item.match).length, mismatched: results.filter((item) => !item.match).length };
const payload = { source: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', productVersion: '60.84', summary, liveInputs, results };
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(payload, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ summary, liveInputs, divergences: results.filter((item) => !item.match) }, null, 2));
