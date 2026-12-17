// Round 11 (C3): the 포트폴리오 hero totals for a book the surface leaves without one total — each unit on its own, the
// basis per market ("미국 11/30 종가 · 한국 12/1 종가 기준"), every holding left out named; and the 금리·환율 원/달러
// card's one level formatter and its current-price line (C1).
export default async function run({ load, fail }) {
  const { portfolioHeroTotals, heroBasisText, portfolioDayMoves } = await load('src/domain/portfolio/hero-totals.js');
  const row = (symbol, value, cost, unit, extra = {}) => ({ symbol, listingSymbol: symbol, value, cost, valueUnit: unit, costUnit: unit, ...extra });
  const closed = (sym, amount, pct, date, unit = 'USD') => row(sym, amount, 1, unit, { sourceKind: 'completed-close', closeDate: date, closeChangePct: pct });
  const moves = portfolioDayMoves({ rows: [
    closed('A', 110, 10, '2020-01-03'), closed('B', 180, -10, '2020-01-03'),
    closed('C', 99, -1, '2020-01-02'), closed('D', 200, 0, '2020-01-06', 'KRW'),
    row('E', 100, 1, 'USD', { sourceKind: 'live-quote', dailyPctEligible: true, dailyPct: 5 }),
    closed('F', 100, -100, '2020-01-03'), closed('G', 110, 10, null)
  ] });
  if (moves.groups?.length !== 4 || moves.left.join() !== 'F,G') fail('day contributions must separate currencies, dates and live quotes, naming missing rows');
  const primary = moves.groups?.[0];
  if (primary?.asOf !== '2020-01-03' || Math.abs(primary.pct + 10 / 3) > 1e-8 ||
      Math.abs(primary.rows.reduce((n,r) => n+r.points, 0) - primary.pct) > 1e-8 || primary.top.symbol !== 'B') fail('contributions sum to the prior-value weighted change of that close');
  const mixed = portfolioHeroTotals({ rows: [
    row('MSFT', 1062, 300, 'USD', { sourceKind: 'completed-close', closeDate: '2026-11-30' }),
    row('005930.KS', 760000, 200000, 'KRW', { sourceKind: 'completed-close', closeDate: '2026-12-01' }),
    row('000660.KS', null, 100000, 'KRW', { sourceKind: 'unavailable' })
  ] });
  if (mixed.units.length !== 2 || mixed.units[0].value !== 1062 || mixed.units[1].value !== 760000) fail('hero-totals: each unit totalled on its own');
  if (mixed.units[0].pnl !== 762 || Math.round(mixed.units[1].pnlPct) !== 280) fail('hero-totals: per-unit P&L and return');
  if (mixed.excluded.length !== 1 || mixed.excluded[0].symbol !== '000660.KS' || mixed.excluded[0].reason !== '가격 없음' || !mixed.partial) fail('hero-totals: the unpriced holding is named, never a silent partial');
  if (heroBasisText(mixed.basis) !== '미국 11/30 종가 · 한국 12/1 종가 기준') fail(`hero-totals: one dated close per market when they differ (${heroBasisText(mixed.basis)})`);
  const same = portfolioHeroTotals({ rows: [row('AAPL', 10, 5, 'USD', { sourceKind: 'completed-close', closeDate: '2026-11-30' }), row('NVDA', 20, 25, 'USD', { sourceKind: 'completed-close', closeDate: '2026-11-30' })] });
  if (heroBasisText(same.basis) !== '11/30 종가 기준' || same.units[0].pnl !== 0) fail('hero-totals: one basis without the market word');
  const costElsewhere = portfolioHeroTotals({ rows: [row('AAPL', 10, null, 'USD')] });
  if (costElsewhere.units[0].pnl !== null) fail('hero-totals: a unit with an unknown cost has no P&L');

  const { fxLevelText } = await load('src/domain/macro/rates-fx.js');
  if (fxLevelText('usdkrw', 1325.47) !== '1,325.5원' || fxLevelText('usdkrw', 1325.47, { unit: false }) !== '1,325.5' || fxLevelText('nope', 1) !== null) fail('fx level: one formatter (1,325.47 and 1,325.5 were one close at two precisions)');
  const { fxLiveLine } = await load('src/domain/macro/fx-live-line.js');
  const line = fxLiveLine('usdkrw', { price: 1331.1, pct: 0.4, observedAt: '2026-12-01T15:59:00Z' }, '2026-11-30', Date.parse('2026-12-01T16:30:00Z'));
  if (line !== '지금 1,331.1원, 12/2 00:59 한국 시간 관측, 08:00 기준 대비 +0.40%') fail(`fx live line: the quote with its moment and the 08:00 cut change (${line})`);
  if (fxLiveLine('usdkrw', { price: 1331.1, observedAt: '2026-11-30T15:00:00Z' }, '2026-11-30') !== null) fail('fx live line: a quote not newer than the dated close adds no line');
  if (!/관측$/.test(fxLiveLine('usdkrw', { price: 1331.1, pct: null, observedAt: '2026-12-01T15:59:00Z' }, '2026-11-30') || '')) fail('fx live line: no change without one (null is not 0%)');
  if (!/^1,331\.1원, 12\/2 00:59/.test(fxLiveLine('usdkrw', { price: 1331.1, pct: 0.4, observedAt: '2026-12-01T15:59:00Z' }, '2026-11-30', Date.parse('2026-12-02T02:00:00Z')) || '')) fail('v60.86 fx live line: a quote past the live age limit is not "지금"');
  // A Saturday print (12/5 12:30 KST, inside the age limit an hour later) was the weekend-shut quote: never "지금" (quote-now.js).
  const weekend = fxLiveLine('usdkrw', { price: 1322.7, pct: 0.48, observedAt: '2026-12-05T03:30:00Z' }, '2026-12-04', Date.parse('2026-12-05T04:30:00Z'));
  if (weekend !== '1,322.7원, 12/5 12:30 한국 시간 관측, 08:00 기준 대비 +0.48%') fail(`v60.86 fx live line: a weekend print is not "지금" (${weekend})`);
}
