// v60.86 (12/4 replay): the ledger printed "Advanced Micro Devices" and "Ulta Beauty" beside "엔비디아". One owner names a
// company on a ledger fact: its Korean name, else its ticker — never the universe's English legal name.
export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { companyDisplayName } = await load('src/domain/market/day/company-events.js');
  ok(companyDisplayName('NVDA') === '엔비디아', 'v60.86 a mover reads by its Korean name');
  ok(companyDisplayName('ULTA', { ULTA: '울타뷰티' }) === '울타뷰티', 'v60.86 the shared ticker-name registry names a non-mover');
  ok(companyDisplayName('ZZZZ', {}) === 'ZZZZ', 'v60.86 without a Korean name the ticker, not an English legal name');
  const { buildMarketDay } = await load('src/domain/market/day/facts.js');
  const session = '2026-12-04';
  const row = { ret1d: -8.0, adrPct: 3, dollarVolume30d: 5e9, ret5d: -9, rvol20: 2, factorSessionDate: session };
  const day = buildMarketDay({
    screener: { factorSessionDateByMarket: { US: session }, data: { AMD: row, ULTA: { ...row, ret1d: 5.9 }, QQQQ: { ...row, ret1d: 6.2 } } },
    universe: [{ sym: 'AMD', name: 'Advanced Micro Devices', sector: 'Technology' }, { sym: 'ULTA', name: 'Ulta Beauty', sector: 'Consumer' }, { sym: 'QQQQ', name: 'Some Long Legal Name Inc.', sector: 'Consumer' }],
    koreanNames: { AMD: 'AMD', ULTA: '울타뷰티' }, nowMs: Date.parse('2026-12-05T12:00:00Z')
  });
  const labels = Object.fromEntries((day.facts || []).filter((fact) => fact.kind === 'stock-move').map((fact) => [fact.subjects[0], fact.label]));
  ok(labels.AMD === 'AMD' && labels.ULTA === '울타뷰티' && labels.QQQQ === 'QQQQ', `v60.86 stock-move labels use the one name owner (${JSON.stringify(labels)})`);
}
