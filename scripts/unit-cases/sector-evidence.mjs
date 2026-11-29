// Sector evidence table (테마와 섹터): moving-average shares on three windows, both ends of the 52-week range, and the
// price × estimates cell — facts and fixed state words per sector on one session and one denominator.
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

export default async function run({ load, fail }) {
  const { buildSectorEvidence, priceEstimateCell, priceSideOf } = await load('src/domain/themes/sector-evidence.js');
  const { sectorNearHigh } = await load('src/domain/themes/near-high.js');
  const session = '2026-11-27';
  // 12 tech members (one on an older close), 4 real-estate members (below the ten-member floor).
  const tech = Array.from({ length: 12 }, (_, i) => ({
    sym: `T${i}`, factorSessionDate: i === 11 ? '2026-11-26' : session,
    pctSma20: i < 3 ? 1 : -1, pctSma50: i < 6 ? 2 : -2, pctSma200: i < 9 ? 3 : -3,
    // T0–T3 near the closing high, T4–T6 near the low, T7 on both (a narrow range) counts only as high.
    pctFromCloseHigh52w: i < 4 || i === 7 ? -2 : -30, pctFrom52wLow: (i >= 4 && i <= 7) ? 3 : 40
  }));
  const estate = Array.from({ length: 4 }, (_, i) => ({ sym: `R${i}`, factorSessionDate: session, pctSma20: 1, pctSma50: 1, pctSma200: 1, pctFromCloseHigh52w: 0, pctFrom52wLow: 50 }));
  const etfs = [['SPY', -5], ['XLK', -12], ['XLRE', 1]].map(([sym, ret1m]) => ({ sym, ret1m, factorSessionDate: session }));
  const weights = { rows: [...tech.map((row) => [row.sym, 'Information Technology', 1]), ...estate.map((row) => [row.sym, 'Real Estate', 1])] };
  const rows = [...tech, ...estate, ...etfs];
  const out = buildSectorEvidence({ weights, rows, session, quadrants: { XLK: 'Lagging' }, revisions: [{ sector: 'Information Technology', up: 80, down: 20, count: { up: 7, down: 1, flat: 3, measured: 11, dir: 'up' } }] });
  const xlk = out.sectors.find((row) => row.symbol === 'XLK');
  const xlre = out.sectors.find((row) => row.symbol === 'XLRE');

  // Three windows side by side, each over the 11 members on the session (the older close is not measured).
  const sma = xlk?.sma || {};
  if (sma.pctSma20?.measured !== 11 || sma.pctSma20.hit !== 3 || sma.pctSma50?.hit !== 6 || sma.pctSma200?.hit !== 9 || sma.pctSma200.share !== 82) fail(`sector 20/50/200 shares on one session: ${JSON.stringify(sma)}`);
  if (xlre?.sma.pctSma50.share !== null || xlre.extremes.share !== null || xlre.extremes.lowShare !== null) fail(`a sector under ten measured members has no share: ${JSON.stringify(xlre)}`);

  // Both ends: near the high and near the low never overlap, and the sectors add up to the whole index.
  if (xlk.extremes.near !== 5 || xlk.extremes.low !== 3 || xlk.extremes.measured !== 11) fail(`near-high / near-low counts: ${JSON.stringify(xlk.extremes)}`);
  const all = sectorNearHigh({ weights, rows, session });
  const sum = (key) => Object.values(all.bySector).reduce((total, row) => total + row[key], 0);
  if (sum('near') !== all.total.near || sum('low') !== all.total.low || sum('measured') !== all.total.measured) fail(`sector counts add up to the index: ${JSON.stringify(all)}`);

  // Price × estimates: XLK behind SPY by 7%p with estimates raised → 추정만 강함; XLRE ahead with no sector revision row
  // (below the member floor) gets no cell — an absent revision is not a cut.
  if (xlk.priceSide !== 'behind' || xlk.revision?.dir !== 'up' || xlk.cell !== 'estimates' || xlk.quadrant !== 'Lagging') fail(`price × estimates cell: ${JSON.stringify(xlk)}`);
  if (xlre.priceSide !== 'ahead' || xlre.revision !== null || xlre.cell !== null) fail(`no revision row, no cell: ${JSON.stringify(xlre)}`);
  if (priceEstimateCell('ahead', 'even') !== 'price' || priceEstimateCell('behind', 'down') !== 'neither' || priceEstimateCell('inline', 'up') !== null) fail('a stalled estimate sits on the not-raised side; a move with the index has no cell');
  if (priceSideOf(4) !== 'inline' || priceSideOf(4.5) !== 'ahead' || priceSideOf(null) !== null) fail('the price side uses the shared 1-month relative band');

  // The same function per theme: a theme's US members are the population (Korean listings out), its price side is the
  // members' 1-month median against SPY, its estimates side the members counted (group-revisions.js).
  const { buildThemeEvidence, evidenceHead, themeEvidenceFactLine } = await load('src/domain/themes/sector-evidence.js');
  const est = (up4w, down4w) => ({ asOf: '2026-11-26T00:00:00Z', fwd: { eps: 5, up4w, down4w }, trailing: { eps: 4 } });
  const consensus = { rows: Object.fromEntries(tech.map((row, i) => [row.sym, i < 9 ? est(3, 0) : est(0, 0)])) };
  const memberRows = tech.map((row) => ({ ...row, factorSessionDate: session, ret1m: -15 }));
  const themes = [{ id: 'chips', nameKr: '반도체', subThemes: [{ name: 'a', tickers: tech.slice(0, 6).map((row) => row.sym) }, { name: 'b', tickers: [...tech.slice(6).map((row) => row.sym), '005930.KS'] }] },
    { id: 'thin', nameKr: '소형', subThemes: [{ name: 'c', tickers: ['R0', 'R1'] }] }];
  const themeOut = buildThemeEvidence({ themes, rows: [...memberRows, ...estate, ...etfs], session, consensus, now: Date.parse('2026-11-28T00:00:00Z') });
  const chips = themeOut.themes.find((row) => row.id === 'chips');
  const thin = themeOut.themes.find((row) => row.id === 'thin');
  if (chips?.listed !== 12 || chips.ret1m !== -15 || chips.rel1m !== -10 || chips.priceSide !== 'behind' || chips.revision?.dir !== 'up' || chips.revision.up !== 9 || chips.cell !== 'estimates') fail(`v60.71 a theme row is the sector function on its US members: ${JSON.stringify(chips)}`);
  if (thin?.rel1m !== null || thin.cell !== null || thin.sma.pctSma50.share !== null) fail(`v60.71 a theme under the ten-member floor has no price side and no shares: ${JSON.stringify(thin)}`);
  const head = evidenceHead([{ label: '반도체', cell: 'estimates' }, { label: '금융', cell: 'both' }, { label: '에너지', cell: 'neither' }, { label: '통신', cell: null }]);
  if (head !== '같은 쪽 — 가격·추정 함께 강함 금융, 가격·추정 함께 약함 에너지 · 엇갈림 — 추정만 강함 반도체') fail(`v60.71 the head names where price and estimates agree and where they split: ${head}`);
  if (evidenceHead([{ label: '통신', cell: null }]) !== '') fail('v60.71 no cell, no head');
  if (!themeEvidenceFactLine(themeOut).startsWith('테마 근거') || !themeEvidenceFactLine(themeOut).includes('추정만 강함 — 반도체')) fail(`v60.71 the theme cells reach the AI as one fact line: ${themeEvidenceFactLine(themeOut)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  await run({ root, load: (rel) => import(pathToFileURL(path.join(root, rel)).href), fail: (message) => { throw new Error(message); } });
  console.log('sector-evidence: ok');
}
