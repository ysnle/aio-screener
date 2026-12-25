// Unit cases for screener rate-of-change, 20-session trend, and MA breadth health models.
import { buildScreenerBreadthModel, buildStockTrendModel } from '../../src/domain/screener/trend-read.js';

export default async function run({ load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };

  // 1. Stock trend model: multi-horizon ROC, compounded 20-day series, MA/margin shifts, factual reading.
  const dates = ['2026-12-12', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'];
  const stock = buildStockTrendModel({
    sym: 'NVDA',
    factorSessionDate: '2026-12-18',
    ret1d: 2.5,
    ret5d: 10.7,
    ret1m: -6.3,
    ret3m: -37.8,
    ret6m: -32.1,
    rets: [-2.0, 4.0, -1.0, 5.0, 2.5],
    pctSma20: 1.3,
    pctSma50: -18.9,
    pctSma200: -29.0,
    sma200Rise21Pct: -2.4,
    rvol20: 1.8,
    margin: 62.5,
    _marginPriorFyMedian: 36.2,
    _marginPriorFyYears: 5
  }, { dates });

  ok(stock.available === true, 'stock trend model is available');
  ok(stock.roc.length === 5 && stock.roc[0].key === 'ret1d' && stock.roc[4].key === 'ret6m', 'all five ROC windows are populated', JSON.stringify(stock.roc));
  ok(stock.daily.length === 5 && stock.daily[0].date === '2026-12-12' && stock.daily[4].date === '2026-12-18', 'daily series aligns with retDates', JSON.stringify(stock.daily));
  // Compounded: 0.98 * 1.04 * 0.99 * 1.05 * 1.025 - 1 = +8.6003% -> 8.6%
  ok(stock.dailySummary?.upDays === 3 && stock.dailySummary?.downDays === 2 && stock.dailySummary?.periodCum === 8.6,
    'cumulative return compounds daily returns accurately', JSON.stringify(stock.dailySummary));
  ok(stock.marginShift?.deltaPp === 26.3, 'margin shift computes exact pp delta vs prior FY median', JSON.stringify(stock.marginShift));
  ok(stock.reading.includes('중기 하락 뒤 단기 반등') && stock.reading.includes('200일선 21일 기울기') && stock.reading.includes('+26.3%p'),
    'stock reading summarizes momentum divergence, slope and margin shift', stock.reading);
  ok(!/(매수|매도|진입가|손절|목표가)/.test(stock.reading), 'stock reading contains no trade orders (R697/R698)', stock.reading);

  // Missing fields stay absent, never coerced to zero.
  const empty = buildStockTrendModel({ sym: 'EMPTY' });
  ok(empty.available === false && empty.roc.length === 0 && empty.daily.length === 0 && empty.reading === '', 'missing inputs leave stock trend unavailable', JSON.stringify(empty));

  // 2. Screener breadth model: filtered MA breadth, US history deltas + streak, horizon medians.
  const rows = [
    { factorSessionDate: '2026-12-18', pctSma20: 5, pctSma50: 4, pctSma200: 12, ret5d: 3.0, ret1m: 6.0, ret3m: 15.0 },
    { factorSessionDate: '2026-12-18', pctSma20: 1, pctSma50: 2, pctSma200: -5, ret5d: 1.0, ret1m: -2.0, ret3m: -10.0 },
    { factorSessionDate: '2026-12-18', pctSma20: -4, pctSma50: -3, pctSma200: -12, ret5d: -2.0, ret1m: -5.0, ret3m: -12.0 },
    { factorSessionDate: '2026-12-18', pctSma20: null, pctSma50: null, pctSma200: null, ret5d: null, ret1m: null, ret3m: null }
  ];
  const history = [
    { date: '2026-12-08', breadth20: 40, breadth50: 45, breadth200: 48, spx: 7000 },
    { date: '2026-12-09', breadth20: 42, breadth50: 44, breadth200: 47, spx: 7020 },
    { date: '2026-12-10', breadth20: 44, breadth50: 43, breadth200: 46, spx: 7040 },
    { date: '2026-12-11', breadth20: 45, breadth50: 44, breadth200: 46, spx: 7050 },
    { date: '2026-12-12', breadth20: 46, breadth50: 45, breadth200: 47, spx: 7080 },
    { date: '2026-12-15', breadth20: 48, breadth50: 46, breadth200: 47, spx: 7100 },
    { date: '2026-12-16', breadth20: 50, breadth50: 47, breadth200: 48, spx: 7120 },
    { date: '2026-12-17', breadth20: 52, breadth50: 48.5, breadth200: 49, spx: 7200 },
    { date: '2026-12-18', breadth20: 60, breadth50: 57.7, breadth200: 51, spx: 7300 }
  ];
  const usBreadth = buildScreenerBreadthModel(rows, { history, market: 'US', rangeDays: 63, basis: '2026-12-18' });
  const b50 = usBreadth.maBars.find((bar) => bar.id === 'd50');
  const b200 = usBreadth.maBars.find((bar) => bar.id === 'd200');
  ok(b50?.above === 2 && b50?.measured === 3 && b50?.pct === 66.7, 'filtered 50-day breadth excludes null rows', JSON.stringify(b50));
  ok(b200?.above === 1 && b200?.measured === 3 && b200?.pct === 33.3, 'filtered 200-day breadth counts accurately', JSON.stringify(b200));
  ok(b50?.history?.delta1d === 9.2 && b50?.history?.delta5d === 13.7, 'US breadth computes 1-day and 5-day pp deltas', JSON.stringify(b50?.history));
  ok(usBreadth.reading.includes('48.5% → 57.7%') && usBreadth.reading.includes('+9.2%p') && usBreadth.reading.includes('가장 높습니다'),
    'breadth reading states delta and streak clearly', usBreadth.reading);

  // KR market does not attach US breadth history curves.
  const krBreadth = buildScreenerBreadthModel(rows, { history, market: 'KR', rangeDays: 63, basis: '2026-12-18' });
  ok(krBreadth.hasHistory === false && krBreadth.series.length === 0 && krBreadth.maBars.length === 3, 'KR market keeps filtered MA bars without misattributing US history');

  // 3. Normalizer keeps scalar ROC/MA fields while obeying v60.55 (browser screener rows do not carry 1,100 rets arrays).
  const { normalizeScreener } = await load('src/data/normalize/screener.js');
  const [norm] = normalizeScreener({ rows: [{ sym: 'NVDA', ret1d: 2.5, ret5d: 10.7, pctSma50: -18.9, rets: [-1.5, 2.5, 0.5] }] }).rows;
  ok(!('rets' in norm) && norm.ret1d === 2.5 && norm.ret5d === 10.7 && norm.pctSma50 === -18.9, 'normalizeScreener preserves ROC/MA fields and omits rets per v60.55', JSON.stringify(norm));
}
