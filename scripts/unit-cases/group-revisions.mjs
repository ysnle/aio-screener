// Price × estimates is one rule: the stock page's member rule decides each listing, and a sector, a theme or an AI layer
// only counts the members (src/domain/themes/group-revisions.js). The sector evidence table, the index card's sector rows
// and the rotation line read that one count, so a sector never hears '가격·추정 함께 약함' in the table and
// '상향 우위' in the sentence.
export default async function run({ load, fail }) {
  const ok = (cond, msg, detail) => { if (!cond) fail(detail === undefined ? msg : `${msg}: ${JSON.stringify(detail)}`); };
  const { groupRevisions } = await load('src/domain/themes/group-revisions.js');
  const { memberRevision } = await load('src/domain/fundamental/consensus-limits.js');
  const { buildIndexEarnings } = await load('src/domain/market/indices/index-earnings.js');
  const { buildSectorEvidence } = await load('src/domain/themes/sector-evidence.js');
  const { rotationFlow } = await load('src/domain/market/story/page-flow.js');
  const now = Date.parse('2026-11-28T00:00:00Z');
  const session = '2026-11-27';
  const est = (up4w, down4w) => ({ asOf: '2026-11-26T00:00:00Z', fwd: { eps: 5, up4w, down4w }, trailing: { eps: 4 } });
  const row = (sym, more = {}) => ({ sym, valuationPrice: 100, factorSessionDate: session, ret1m: -2, pctSma20: 1, pctSma50: 1, pctSma200: 1, pctFromCloseHigh52w: -20, pctFrom52wLow: 30, ...more });

  // The member rule: net 2 either way is a direction, one revision is flat, no counts is not measured.
  const { priceVersusRevisions, consensusView } = await load('src/domain/fundamental/consensus-read.js');
  ok(memberRevision(est(3, 1), now) === 'up' && memberRevision(est(2, 1), now) === 'flat', 'v60.71 a member leans only past the net revision floor');
  for (const [up4w, down4w] of [[3, 1], [2, 1], [0, 4], [1, 3]]) {
    const stock = priceVersusRevisions(row('A'), consensusView(row('A'), est(up4w, down4w), { now })).revDir || 'flat';
    ok(memberRevision(est(up4w, down4w), now) === stock, 'v60.71 a group member gets the stock page own direction', { up4w, down4w, stock });
  }
  ok(memberRevision({ asOf: '2026-11-26T00:00:00Z', fwd: { eps: 5 }, trailing: { eps: 4 } }, now) === null, 'v60.71 a member without revision counts is not measured');
  ok(memberRevision({ ...est(5, 0), asOf: '2026-10-01T00:00:00Z' }, now) === null, 'v60.71 a member past the stock card consensus age limit is not measured');

  // One member with 60 raises against nine members cut by 3 each: the summed counts lean up (60 vs 27), the members do not.
  const tech = Array.from({ length: 10 }, (_, i) => `T${i}`);
  const consensus = { rows: Object.fromEntries(tech.map((sym, i) => [sym, i === 0 ? est(60, 0) : est(0, 3)])) };
  const rows = [...tech.map((sym) => row(sym)), row('SPY', { ret1m: 2 }), row('XLK', { ret1m: -6 })];
  const weights = { rows: tech.map((sym) => [sym, 'Information Technology', 10]) };
  const counted = groupRevisions({ symbols: tech, consensus, now, minMeasured: 8 });
  ok(counted.up === 1 && counted.down === 9 && counted.measured === 10 && counted.dir === 'down', 'v60.71 a group counts its members, not their summed revisions', counted);
  ok(groupRevisions({ symbols: tech.slice(0, 3), consensus, now, minMeasured: 8 }).dir === null, 'v60.71 a group under its floor has no direction');
  ok(groupRevisions({ symbols: ['GOOG', 'GOOGL'], consensus: { rows: { GOOG: est(4, 0), GOOGL: est(4, 0) } }, now }).measured === 1, 'v60.71 a dual share class counts once');

  const earnings = buildIndexEarnings({ rows, weights, consensus, now });
  const sector = earnings.sectors.find((entry) => entry.sector === 'Information Technology');
  ok(sector?.up === 60 && sector.down === 27 && sector.count.dir === 'down', 'v60.71 the index sector row keeps the summed counts as figures and the member count as its direction', sector);
  const evidence = buildSectorEvidence({ weights, rows, session, quadrants: { XLK: 'Lagging' }, revisions: earnings.sectors });
  const xlk = evidence.sectors.find((entry) => entry.symbol === 'XLK');
  const flow = rotationFlow({ groups: { Leading: [{ symbol: 'XLE', label: '에너지' }], Improving: [], Weakening: [], Lagging: [{ symbol: 'XLK', label: '기술' }] }, revisions: earnings.sectors });
  ok(xlk.cell === 'neither' && !/상향 우위/.test(flow.read), 'v60.71 the table and the rotation line give a sector the same estimates side', { cell: xlk.cell, read: flow.read });

  // Flip the members: eight of ten raised. The table says 추정만 강함 and the sentence names the split, on the same counts.
  const raised = { rows: Object.fromEntries(tech.map((sym, i) => [sym, i < 8 ? est(3, 0) : est(0, 3)])) };
  const up = buildIndexEarnings({ rows, weights, consensus: raised, now });
  const upCell = buildSectorEvidence({ weights, rows, session, quadrants: { XLK: 'Lagging' }, revisions: up.sectors }).sectors.find((entry) => entry.symbol === 'XLK');
  const upFlow = rotationFlow({ groups: { Leading: [{ symbol: 'XLE', label: '에너지' }], Improving: [], Weakening: [], Lagging: [{ symbol: 'XLK', label: '기술' }] }, revisions: up.sectors });
  ok(upCell.cell === 'estimates' && /상향 8종목·하향 2종목으로 상향 우위인데 상대강도는 후행/.test(upFlow.read), 'v60.71 a raised sector trailing on price is 추정만 강함 in the table and the split in the sentence', { cell: upCell.cell, read: upFlow.read });
}
