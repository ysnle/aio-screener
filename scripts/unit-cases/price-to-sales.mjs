// v60.85 PSR (owner 2026-12-01): a loss-making company's valuation reading. One cap owner (price-to-sales.js quotedMarketCap)
// for the 시총 line and the PSR, the 재무 한눈에 four-quarter revenue, nothing annualised, no KRW cap, the unfiled-report mark,
// the theme peer table's PSR column and the chat's named-stock row.
export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const pts = await load('src/domain/fundamental/price-to-sales.js');
  const { keyMetricsLine } = await load('src/ui/components/company-analysis.js');
  const { buildThemePeers } = await load('src/domain/fundamental/analysis-read.js');
  const sq = await load('src/ai/context/screener-query.js');
  const now = Date.parse('2026-12-01T13:00:00Z');
  const ends = ['2025-10-31', '2026-01-31', '2026-04-30', '2026-07-31'];
  const quarters = (netIncome, revenue = 1e9) => ends.map((periodEnd) => ({ periodEnd, revenue, netIncome, derived: false }));
  const base = { sym: 'AAA', currency: 'USD', factorSessionDate: '2026-11-30', referenceMarketCap: { billions: 40 } };
  const tail = 'PSR 10.0배(최근 4개 분기 매출, 2026.7.31까지)';

  const profitable = keyMetricsLine({ ...base, pe: 25 }, null, { now, quarters: quarters(1e8) });
  // Round 8 (owner): the head prints PSR only when no trailing PER prints (psrLeadsHead): a loss, or PER above 200.
  ok(profitable === `시총 약 400억 달러(11/30 종가), 최근 회계연도 PER 25.0배`, `round 8 a profitable row's head carries its PER, not PSR: ${profitable}`);
  const rich = keyMetricsLine({ ...base, pe: 450 }, null, { now, quarters: quarters(1e8) });
  ok(rich === `시총 약 400억 달러(11/30 종가), 최근 회계연도 PER 200배 초과(이익이 작아 의미 낮음), ${tail}`, `round 8 a PER above the meaningful max keeps PSR on the head: ${rich}`);
  ok(pts.psrLeadsHead([null]) && pts.psrLeadsHead([-3]) && pts.psrLeadsHead([250]) && !pts.psrLeadsHead([25]) && !pts.psrLeadsHead([250, 40]) && pts.psrLeadsHead([]), 'round 8 psrLeadsHead: no printable trailing PER, PSR leads');
  const loss = keyMetricsLine(base, null, { now, quarters: quarters(-2e8) });
  ok(loss === `시총 약 400억 달러(11/30 종가), ${tail}`, `v60.85 a loss-making row prints PSR as its only multiple: ${loss}`);
  ok(pts.priceToSalesView(base, quarters(1e8).slice(1), { nowMs: now }) === null, 'v60.85 fewer than four quarters gives no PSR (never annualised)');
  ok(pts.priceToSalesView({ ...base, sym: '000000.KS', currency: 'KRW' }, quarters(1e8), { nowMs: now }) === null, 'v60.85 a KRW listing has no cap, so no PSR');
  ok(pts.priceToSalesView({ ...base, referenceMarketCap: null }, quarters(1e8), { nowMs: now }) === null, 'v60.85 no cap, no PSR');
  ok(pts.priceToSalesView(base, quarters(1e8), { nowMs: Date.parse('2027-06-01T00:00:00Z') }) === null, 'v60.85 a quarter run past PS_REVENUE_MAX_AGE_DAYS is not set against today\'s price');
  const unfiled = pts.priceToSalesView(base, quarters(1e8), { reportDay: '2026-11-30', nowMs: now });
  ok(unfiled?.unfiled === '11/30 발표 분기 미반영' && pts.priceToSalesText(unfiled) === 'PSR 10.0배(최근 4개 분기 매출, 2026.7.31까지, 11/30 발표 분기 미반영)', `v60.85 a report after the last filed quarter carries 재무 한눈에's mark: ${pts.priceToSalesText(unfiled)}`);
  ok(pts.priceToSalesView(base, quarters(1e8), { reportDay: '2026-08-27', nowMs: now })?.unfiled === null, 'v60.85 the report of the filed quarter is no unfiled mark');
  ok(pts.priceToSalesText(pts.priceToSalesView(base, quarters(1e8, 1e7), { nowMs: now })) === 'PSR 200배 초과(매출이 작아 의미 낮음)(최근 4개 분기 매출, 2026.7.31까지)', 'v60.85 a tiny revenue reads as not meaningful, like PER above 200');

  // The 시총 line and the PSR read one cap: a displayable live cap wins over the reference cap in both.
  const liveRow = { ...base, mcap: 50, _mcapObservedAt: '2026-12-01T05:00:00Z' };
  const live = pts.priceToSalesView(liveRow, quarters(1e8), { nowMs: now });
  const liveLine = keyMetricsLine(liveRow, null, { now, quarters: quarters(1e8) });
  ok(live?.cap.basis === 'live' && live.cap.billions === 50 && pts.quotedMarketCap(liveRow).billions === 50 && /^시총 약 500억 달러\(12\/1 14:00 시세\), .*PSR 12\.5배/.test(liveLine || ''), `v60.85 cap equality between the 시총 line and PSR: ${liveLine}`);

  // The theme peer table: each row's PSR on its own cap and quarters, the median among peers.
  const series = [{ periodEnd: '2025-07-31', revenue: 3e9, netIncome: -1e8 }, { periodEnd: '2026-07-31', revenue: 4e9, netIncome: -1e8 }];
  const caps = { OWN: 40, P1: 20, P2: 60, P3: 100 };
  const rows = Object.entries(caps).map(([sym, billions]) => ({ ...base, sym, name: sym, referenceMarketCap: { billions } }));
  const peers = buildThemePeers({ symbol: 'OWN', themes: [{ id: 'sec', name: 'Security', subThemes: [{ name: '사이버보안', tickers: Object.keys(caps) }] }], rows,
    seriesFor: () => series, quartersFor: () => quarters(-1e8), now });
  const ps = Object.fromEntries((peers?.rows || []).map((row) => [row.sym, row.ps]));
  ok(ps.OWN === 10 && ps.P1 === 5 && ps.P2 === 15 && ps.P3 === 25, `v60.85 theme peers carry PSR per company: ${JSON.stringify(ps)}`);

  // The chat's named-stock row prints the PSR the screen prints.
  const screened = sq.runScreen({ symbols: ['AAA'] }, { rows: [base], priceToSales: (row) => pts.priceToSalesView(row, quarters(-1e8), { nowMs: now }) });
  ok(sq.formatScreenResult(screened).includes(`PER 미확인 · ${tail}`), `v60.85 the chat's named row carries PSR: ${sq.formatScreenResult(screened).split('\n').find((line) => line.includes('AAA ('))}`);
}
