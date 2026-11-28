#!/usr/bin/env node
// v59.70 (S16/L6, PLAN perf-legacy 2026-11-04): 포트폴리오's first screen is three native sections — ① 지금 구성과 S&P 500
// (the shared trend chart, from the published closes), ② 보유 종목, ③ 노출 (one stacked bar) — and the page folds into
// three: 기록, 점검, 설정. The old benchmark chart (js/aio-ui.js updateBenchmarkChart: Yahoo per holding behind 새로고침)
// and calculateRR are gone, and js/aio-ui.js writes no portfolio id beyond the two it still owns.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => { try { return readFileSync(join(root, file), 'utf8'); } catch { return ''; } };
const failures = [];
const check = (label, ok, detail = '') => { if (!ok) failures.push(`${label}${detail ? ` — ${detail}` : ''}`); };

const html = read('index.html');
const start = html.indexOf('<div class="page" id="page-portfolio">');
const end = html.indexOf('<div class="page" id="page-ticker"', start);
const block = start >= 0 && end > start ? html.slice(start, end) : '';
check('v59.70 portfolio block found in index.html', !!block);
const ui = read('js/aio-ui.js');

// 1. The client-side Yahoo benchmark and the legacy plan check are gone: js/aio-ui.js, run in a sandbox, defines neither.
const legacy = (() => {
  const stub = () => new Proxy(function () {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => '' : stub()), apply: () => stub(), construct: () => stub() });
  const sandbox = { console: { log() {}, warn() {}, error() {}, info() {} }, setTimeout() {}, setInterval() {}, clearTimeout() {}, clearInterval() {}, addEventListener() {}, removeEventListener() {}, document: stub(), navigator: stub(), localStorage: stub(), sessionStorage: stub(), location: stub() };
  sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox;
  try { vm.runInNewContext(ui, sandbox, { filename: 'js/aio-ui.js' }); } catch { /* top-level wiring past the definitions may throw in the sandbox */ }
  return sandbox;
})();
check('v59.70 js/aio-ui.js loads in the sandbox', typeof legacy.renderPortfolioTechnicalRisk === 'function');
check('v59.70 js/aio-ui.js no longer defines updateBenchmarkChart (Yahoo per holding behind 새로고침)', typeof legacy.updateBenchmarkChart === 'undefined');
check('v59.70 js/aio-ui.js no longer defines calculateRR', typeof legacy.calculateRR === 'undefined');
check('v59.70 the page has no 새로고침 benchmark button or calculateRR action', !/data-action="(updateBenchmarkChart|calculateRR)"/.test(block));

// 2. js/aio-ui.js writes no portfolio id except the two listed in route-owners legacyWriterEvidence.
const ids = new Set([...block.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));
const ALLOWED = new Set(['pf-technical-risk', 'pf-total-value', 'pf-total-pnl']);
const touched = [...new Set([...ui.matchAll(/getElementById\('([^']+)'\)|querySelector(?:All)?\('#([\w-]+)/g)].map((match) => match[1] || match[2]))]
  .filter((id) => ids.has(id) || /^(rr-|pf-benchmark)/.test(id));
const extra = touched.filter((id) => !ALLOWED.has(id));
check('v59.70 js/aio-ui.js writes no portfolio id beyond pf-technical-risk and the hero aria-live hook', extra.length === 0, extra.join(', '));
// 'pf-total-value'/'pf-total-pnl' are read from an array literal, not getElementById('…'); list them in the evidence.
const owners = JSON.parse(read('architecture/route-owners.json'));
const portfolio = owners.routes?.portfolio || {};
check('v59.70 route-owners: portfolio chartOwner is native', portfolio.chartOwner === 'native');
check('v59.70 route-owners: chartNativeRoutes include portfolio', (owners.counts?.chartNativeRoutes || []).includes('portfolio') && owners.counts?.chartNative === (owners.counts?.chartNativeRoutes || []).length);
check('v59.70 route-owners: the remaining aio-ui portfolio writers are named', (portfolio.legacyWriterEvidence || []).some((line) => /renderPortfolioTechnicalRisk/.test(line)));

// 3. Three first-screen sections, each with its visual; the chart and the bar are native components.
const firstIds = ['pf-value-trend', 'pf-holdings-table-section', 'pf-exposure-bar'];
const positions = firstIds.map((id) => block.indexOf(`id="${id}"`));
check('v59.70 first screen: ① chart, ② holdings, ③ exposure in that order', positions.every((at) => at > 0) && positions[0] < positions[1] && positions[1] < positions[2], positions.join(','));
check('v59.70 ② holdings table stays in the first screen', /id="pf-positions-tbody"/.test(block));


// 4. Exactly three folds on the page body, titled 기록 · 점검 · 설정; no other static fold outside the entry form.
const folds = [...block.matchAll(/<details[^>]*data-pf-fold="(\w+)"[^>]*>\s*<summary>([^<]+)<\/summary>/g)].map((match) => [match[1], match[2]]);
check('v59.70 three folds: 기록, 점검, 설정', folds.length === 3 && folds.map(([, title]) => title.split(' — ')[0]).join(',') === '기록,점검,설정', JSON.stringify(folds));
const otherDetails = (block.match(/<details\b/g) || []).length - folds.length - (block.match(/<details class="pf-entry-optional">/g) || []).length;
check('v59.70 no other fold in the page body (the add form\'s optional fields excepted)', otherDetails === 0, String(otherDetails));

// 5. The pure model: a book that doubled while the index rose 10% over the year reads +100% vs +10%.
const load = async (file) => { try { return await import(pathToFileURL(join(root, file)).href); } catch { return {}; } };
const { buildBenchmarkTrend = () => ({}) } = await load('src/domain/portfolio/benchmark-trend.js');
const returns = { AAA: { ret12m: 100, ret6m: 50, ret3m: 20, ret1m: 10, ret5d: 2, ret1d: 1 }, BBB: { ret12m: null, ret6m: 10, ret3m: 5, ret1m: 2, ret5d: 1, ret1d: 0 } };
const index = { ret12m: 10, ret6m: 5, ret3m: 3, ret1m: 1, ret5d: 0.5, ret1d: 0.1 };
const dates = { 252: '2025-11-03', 126: '2026-05-04', 63: '2026-08-03', 21: '2026-10-03', 5: '2026-10-27', 1: '2026-11-02' };
const full = buildBenchmarkTrend({ holdings: [{ symbol: 'AAA', value: 900 }, { symbol: 'BBB', value: 100 }], returnOf: (symbol, key) => returns[symbol][key], indexReturnOf: (key) => index[key], dateOf: (n) => dates[n], asOf: '2026-11-03' });
check('v59.70 model: the 1-year window reads the 90% of value that has it, names the rest', full.available && full.window === '1년' && Math.abs(full.bookPct - 100) < 1e-9 && Math.abs(full.indexPct - 10) < 1e-9 && full.missing.join() === 'BBB' && Math.abs(full.coveredShare - 0.9) < 1e-9 && full.points.length === 7, JSON.stringify({ window: full.window, book: full.bookPct, index: full.indexPct, missing: full.missing }));
const thin = buildBenchmarkTrend({ holdings: [{ symbol: 'AAA', value: 100 }, { symbol: 'BBB', value: 900 }], returnOf: (symbol, key) => returns[symbol][key], indexReturnOf: (key) => index[key], dateOf: (n) => dates[n], asOf: '2026-11-03' });
check('v59.70 model: under 80% coverage the chart starts at the longest window all of the book can read', thin.available && thin.window === '6개월' && thin.missing.length === 0, JSON.stringify({ window: thin.window }));
// The book's return is in the base currency: a USD holding in a KRW-base book compounds its return with USD/KRW.
const usdRow = { ret12m: null, ret6m: null, ret3m: 10, ret1m: 2, ret5d: 1, ret1d: 0.5 };
const krwBook = buildBenchmarkTrend({ holdings: [{ symbol: 'USD1', value: 1000 }], returnOf: (symbol, key) => usdRow[key], indexReturnOf: (key) => index[key], dateOf: (n) => dates[n], asOf: '2026-11-03', fxReturnOf: () => 5 });
check('v59.97 model: a KRW-base book of one USD holding (+10% local, USD/KRW +5%) reads +15.5% over 3 months', krwBook.available && krwBook.window === '3개월' && Math.abs(krwBook.bookPct - 15.5) < 0.05, JSON.stringify({ window: krwBook.window, book: krwBook.bookPct }));
const noFx = buildBenchmarkTrend({ holdings: [{ symbol: 'USD1', value: 1000 }], returnOf: (symbol, key) => usdRow[key], indexReturnOf: (key) => index[key], dateOf: (n) => dates[n], asOf: '2026-11-03', fxReturnOf: () => null });
check('v59.97 model: a converted holding without a currency move for the window is not covered', noFx.available === false && noFx.reason === 'coverage', JSON.stringify(noFx));
const usdReturns = { AAA: returns.AAA, CCC: { ret12m: 30, ret6m: -10, ret3m: 8, ret1m: -4, ret5d: 1.5, ret1d: -0.5 } };
const usdBook = buildBenchmarkTrend({ holdings: [{ symbol: 'AAA', value: 600 }, { symbol: 'CCC', value: 400 }], returnOf: (symbol, key) => usdReturns[symbol][key], indexReturnOf: (key) => index[key], dateOf: (n) => dates[n], asOf: '2026-11-03' });
const usdPinned = [0, 38.959212, 43.225504, 58.323744, 61.648247, 63.910164, 64.556962];
check('v59.97 model: a book in one currency keeps the same line as before the currency move was added', usdBook.available && usdBook.points.length === usdPinned.length && usdBook.points.every((point, i) => Math.abs(point.bookPct - usdPinned[i]) < 1e-5), JSON.stringify(usdBook.points?.map((point) => point.bookPct)));
// The index is in dollars: in a won book it carries the same currency move, so an index fund shows no gap.
const spyKrw = buildBenchmarkTrend({ holdings: [{ symbol: 'SPY', value: 100 }], returnOf: () => 10, indexReturnOf: () => 10, dateOf: (n) => dates[n], asOf: '2026-11-03', fxReturnOf: () => 8, indexFxReturnOf: () => 8 });
check('v60.16 model: a KRW-base book that is all SPY (+10%, USD/KRW +8%) reads book and index +18.8% with no gap', spyKrw.available && Math.abs(spyKrw.bookPct - 18.8) < 1e-9 && Math.abs(spyKrw.indexPct - 18.8) < 1e-9 && Math.abs(spyKrw.gapPp) < 1e-9, JSON.stringify({ book: spyKrw.bookPct, index: spyKrw.indexPct, gap: spyKrw.gapPp }));
check('v60.16 model: an index without a currency move for the window is not drawn in the wrong currency', buildBenchmarkTrend({ holdings: [{ symbol: 'SPY', value: 100 }], returnOf: () => 10, indexReturnOf: () => 10, dateOf: (n) => dates[n], asOf: '2026-11-03', fxReturnOf: () => 8, indexFxReturnOf: () => null }).available === false);
check('v59.70 model: no holdings is the empty state, missing inputs the loading state', buildBenchmarkTrend({ holdings: [] }).reason === 'empty' && buildBenchmarkTrend({ holdings: [{ symbol: 'AAA', value: 1 }] }).reason === 'loading');

// 5b. The component models: ① holds on mixed currency and waits for data; ③ splits the book by sector.
const { portfolioValueTrend = () => ({}) } = await load('src/ui/components/portfolio-value-trend.js');
const fetchCalls = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (...args) => { fetchCalls.push(args); return Promise.reject(new Error('offline')); };
check('v59.70 ① holds a mixed-currency book and waits while the closes are missing', portfolioValueTrend({ surface: { currencyState: 'mixed-without-conversion', rows: [] }, rowOf: () => null }).reason === 'currency' && portfolioValueTrend({ surface: { rows: [{ symbol: 'AAA', value: 1 }] }, rowOf: () => null }).reason === 'loading');
// A KRW-base book converted from USD: the component reads the USD/KRW close move over each window from the history.
const weekdays = [];
for (let day = new Date('2026-11-03T12:00:00Z'); weekdays.length < 320; day = new Date(day.getTime() - 86400000)) {
  if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6) weekdays.unshift(day.toISOString().slice(0, 10));
}
const fxHistory = weekdays.map((date, i) => ({ date, spx: 6000, usdkrw: i >= weekdays.length - 10 ? 1050 : 1000 }));
const usdRows = { SPY: { factorSessionDate: '2026-11-03', ...index }, USD1: { ret12m: 30, ret6m: 20, ret3m: 10, ret1m: 4, ret5d: 1, ret1d: 0.5 } };
const converted = portfolioValueTrend({ surface: { currencyState: 'converted-with-declared-rates', baseCurrency: 'KRW', rows: [{ symbol: 'USD1', value: 1000, convertedFrom: 'USD' }] }, rowOf: (symbol) => usdRows[symbol] || null, history: fxHistory });
const at3m = converted.points?.find((point) => point.label === '3개월');
const book3m = at3m ? ((1 + converted.bookPct / 100) / (1 + at3m.bookPct / 100) - 1) * 100 : null;
check('v59.97 ① a KRW-base book of one USD holding reads its 3-month return with the USD/KRW move (+15.5%, not +10.0%) and says so', converted.available && book3m != null && Math.abs(book3m - 15.5) < 0.05 && converted.fxIncluded === true, JSON.stringify({ available: converted.available, reason: converted.reason, book3m, fxIncluded: converted.fxIncluded }));
// v60.19 (Codex numbers audit P2463 follow-up): the currency leg spans the price leg's own two sessions. With the
// basis-day USD/KRW close missing, 11/11→11/12 FX beside 11/12→11/13 prices read +21% for both at 100% coverage.
{
  const days = ['2026-11-06', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'];
  const legHistory = (fxEnd) => days.map((date) => ({ date, spx: 6000, ...(date === '2026-11-13' ? (fxEnd ? { usdkrw: 1100 } : {}) : { usdkrw: date === '2026-11-12' ? 1100 : 1000 }) }));
  const legRows = { SPY: { factorSessionDate: '2026-11-13', ret1d: 10 }, AAA: { factorSessionDate: '2026-11-13', ret1d: 10 } };
  const legSurface = { currencyState: 'converted-with-declared-rates', baseCurrency: 'KRW', rows: [{ symbol: 'AAA', value: 1000, convertedFrom: 'USD' }] };
  const missingEnd = portfolioValueTrend({ surface: legSurface, rowOf: (symbol) => legRows[symbol] || null, history: legHistory(false) });
  const alignedEnd = portfolioValueTrend({ surface: legSurface, rowOf: (symbol) => legRows[symbol] || null, history: legHistory(true) });
  check('v60.19 ① price and USD/KRW legs on the same two dates: a missing basis-day FX close withholds the converted figure (stated), the aligned control reads +10%',
    missingEnd.available === false && missingEnd.reason === 'fx-date' && missingEnd.fxAsOf === '2026-11-12'
      && alignedEnd.available && Math.abs(alignedEnd.bookPct - 10) < 1e-9 && Math.abs(alignedEnd.indexPct - 10) < 1e-9 && alignedEnd.coveredShare === 1,
    JSON.stringify({ missingEnd, aligned: { book: alignedEnd.bookPct, index: alignedEnd.indexPct } }));
}
{ // v60.70: a holding whose row ends on another close than the index is left out and named, not drawn at the index date.
  const days = ['2026-11-06', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'];
  const history = days.map((date) => ({ date, spx: 6000 }));
  const rowsOn = { SPY: { factorSessionDate: '2026-11-13', ret1d: 1 }, KR1: { factorSessionDate: '2026-11-12', ret1d: 10 }, US1: { factorSessionDate: '2026-11-13', ret1d: 2 } };
  const surfaceOf = (rows) => ({ currencyState: 'declared-single', baseCurrency: 'USD', rows });
  const alone = portfolioValueTrend({ surface: surfaceOf([{ symbol: 'KR1', value: 1000 }]), rowOf: (symbol) => rowsOn[symbol] || null, history });
  const mixed = portfolioValueTrend({ surface: surfaceOf([{ symbol: 'KR1', value: 100 }, { symbol: 'US1', value: 900 }]), rowOf: (symbol) => rowsOn[symbol] || null, history });
  check('v60.70 ① a holding on another close date than the index is not compared at the index date',
    alone.available === false && alone.reason === 'session-date' && alone.offDate?.[0]?.join() === 'KR1,2026-11-12'
      && mixed.available && Math.abs(mixed.bookPct - 2) < 1e-9 && mixed.missing.join() === 'KR1' && mixed.offDate[0][0] === 'KR1',
    JSON.stringify({ alone, mixed: { book: mixed.bookPct, missing: mixed.missing, offDate: mixed.offDate } }));
}
const spyRows = { SPY: { factorSessionDate: '2026-11-03', ...index } };
const spyWon = portfolioValueTrend({ surface: { currencyState: 'converted-with-declared-rates', baseCurrency: 'KRW', rows: [{ symbol: 'SPY', value: 1000, convertedFrom: 'USD' }] }, rowOf: (symbol) => spyRows[symbol] || null, history: fxHistory });
const spyUsd = portfolioValueTrend({ surface: { currencyState: 'declared-single', baseCurrency: 'USD', rows: [{ symbol: 'SPY', value: 1000 }] }, rowOf: (symbol) => spyRows[symbol] || null, history: fxHistory });
const wonOnly = portfolioValueTrend({ surface: { currencyState: 'undeclared-single-basis-assumed', baseCurrency: null, valuationCurrency: 'KRW', rows: [{ symbol: 'KR1', value: 1000 }] }, rowOf: (symbol) => (symbol === 'KR1' ? { ret12m: 0, ret6m: 0, ret3m: 0, ret1m: 0, ret5d: 0, ret1d: 0 } : spyRows[symbol] || null), history: fxHistory });
check('v60.16 ① S&P 500 is compared in the book\'s currency: an all-SPY won book has no gap, a dollar book is unchanged, a won-only book reads the index in won',
  spyWon.available && Math.abs(spyWon.gapPp) < 1e-9 && spyWon.indexFxIncluded === true && Math.abs(spyWon.indexPct - ((1.10 * 1.05) - 1) * 100) < 1e-6
  && spyUsd.available && Math.abs(spyUsd.indexPct - 10) < 1e-9 && spyUsd.indexFxIncluded === false
  && wonOnly.available && Math.abs(wonOnly.indexPct - 15.5) < 1e-6,
  JSON.stringify({ won: [spyWon.bookPct, spyWon.indexPct, spyWon.gapPp], usd: spyUsd.indexPct, wonOnly: wonOnly.indexPct }));
check('v59.70 ① and the model read no network', fetchCalls.length === 0, String(fetchCalls.length));
globalThis.fetch = realFetch;
const { portfolioExposure = () => ({}) } = await load('src/ui/components/portfolio-exposure-bar.js');
const sectors = ['Tech', 'Tech', 'Energy', 'Health', 'Utilities', 'Materials', 'Industrials', 'ETF'];
const exp = portfolioExposure({ surface: { rows: sectors.map((sector, i) => ({ symbol: `S${i}`, sector, value: i === 0 ? 300 : 100 })) } });
check('v59.70 ③ five sectors and 기타, largest holding and sector named', exp.available && exp.segments?.length === 6 && exp.segments.at(-1).label === '기타' && exp.topSymbol === 'S0' && exp.topSector?.label === 'Tech' && Math.abs(exp.topSector.pct - 40) < 1e-9 && Math.abs(exp.segments.reduce((sum, row) => sum + row.pct, 0) - 100) < 1e-9, JSON.stringify(exp));
check('v59.70 ③ an empty book draws no bar', portfolioExposure({ surface: { rows: [] } }).reason === 'empty');

// 6. The plan check keeps its refusal rules in the native module.
const { planCheckLines = () => ({}) } = await load('src/ui/components/portfolio-plan-check.js');
const plan = planCheckLines({ entry: 100, stop: 90, target: 130, amount: 1000, total: 10000 });
check('v59.70 plan check: risk -10.0%, reward 3.00배, loss 1.0% of capital', plan.lines?.[0]?.includes('-10.0%') && plan.lines?.[1]?.includes('3.00배') && plan.lines?.[2]?.includes('전체 자본의 1.0%'), JSON.stringify(plan));
check('v59.70 plan check: a stop above entry and a 1e20 amount are refused', !!planCheckLines({ entry: 100, stop: 110 }).refused && !!planCheckLines({ entry: 100, stop: 90, amount: 1e20 }).refused);

if (failures.length) {
  console.error(`Portfolio native chart check FAIL (${failures.length})`);
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
console.log('Portfolio native chart check OK: native ① chart, three first-screen sections, three folds, no aio-ui benchmark/plan writers.');
