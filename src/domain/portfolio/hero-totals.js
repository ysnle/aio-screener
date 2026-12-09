// The 포트폴리오 hero totals when the surface makes no single total (round 11, item C3). derivePortfolioSurface sums one
// unit only and leaves the total null for a book that mixes units without a base currency, or that has a holding with no
// price yet — so #pf-total-value, #pf-total-pnl and #pf-total-pnl-pct read "—" beside a table that priced the rest.
// Here each unit is totalled on its own (never one sum across units: the base-currency setting does that), from the
// values the surface already holds (a live quote, else the listing's dated completed close), with:
//   - the basis per market: "11/30 종가" for the US rows and "12/1 종가" for the KRX rows when they differ, 실시간 시세
//     for rows valued on a quote;
//   - every holding left out named, with the reason (no price yet, a cost in another unit), never a silent partial sum.
// Pure: formatting is the page's.
const KRX = /\.K[SQ]$/i;
const marketOf = (row) => (KRX.test(String(row?.listingSymbol || row?.symbol || '')) ? 'KR' : 'US');
const MARKET_WORD = Object.freeze({ US: '미국', KR: '한국' });

/**
 * @param {object} surface derivePortfolioSurface's result
 * @returns {{ units: Array<{ unit: string, value: number, cost: number|null, pnl: number|null, pnlPct: number|null, count: number }>,
 *   basis: Array<{ market: string, word: string, kind: 'close'|'quote', date: string|null }>, excluded: Array<{ symbol: string, reason: string }>,
 *   partial: boolean }|null} null when nothing is priced
 */
export function portfolioHeroTotals(surface) {
  const rows = Array.isArray(surface?.rows) ? surface.rows : [];
  if (!rows.length) return null;
  const units = new Map();
  const excluded = [];
  const closeDates = { US: new Set(), KR: new Set() };
  const quoted = { US: 0, KR: 0 };
  for (const row of rows) {
    const unit = row.valueUnit || row.currency || row.listingCurrency || null;
    if (row.value == null || !unit) { excluded.push({ symbol: row.listingSymbol || row.symbol, reason: row.value == null ? '가격 없음' : '통화 미확인' }); continue; }
    const market = marketOf(row);
    if (row.sourceKind === 'completed-close' && row.closeDate) closeDates[market].add(String(row.closeDate).slice(0, 10));
    else quoted[market] += 1;
    const entry = units.get(unit) || { unit, value: 0, cost: 0, costKnown: true, count: 0 };
    entry.value += row.value;
    entry.count += 1;
    // A cost in another unit than the value has no conversion here: that unit's P&L waits (the surface's own rule).
    const costUnit = row.costUnit || unit;
    if (row.cost == null || costUnit !== unit) entry.costKnown = false;
    else entry.cost += row.cost;
    units.set(unit, entry);
  }
  if (!units.size) return { units: [], basis: [], excluded, partial: true };
  const basis = [];
  for (const market of ['US', 'KR']) {
    for (const date of [...closeDates[market]].sort()) basis.push({ market, word: MARKET_WORD[market], kind: 'close', date });
    if (quoted[market]) basis.push({ market, word: MARKET_WORD[market], kind: 'quote', date: null });
  }
  return {
    units: [...units.values()].map(({ unit, value, cost, costKnown, count }) => {
      const pnl = costKnown ? value - cost : null;
      return Object.freeze({ unit, value, cost: costKnown ? cost : null, pnl, pnlPct: pnl != null && cost > 0 ? (pnl / cost) * 100 : null, count });
    }),
    basis,
    excluded,
    partial: excluded.length > 0
  };
}

/** "미국 11/30 종가 · 한국 12/1 종가 기준" (one date per market; the market word only when the markets' bases differ). */
export function heroBasisText(basis = []) {
  const md = (date) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
  const label = (item) => (item.kind === 'close' ? `${md(item.date)} 종가` : '실시간 시세');
  const words = basis.map(label);
  if (!words.length) return '';
  if (new Set(words).size === 1) return `${words[0]} 기준`;
  return `${basis.map((item) => `${item.word} ${label(item)}`).join(' · ')} 기준`;
}

/**
 * 오늘 변화 (DESIGN §4 포트폴리오): each priced holding's day P&L in its own unit and its contribution to the book's day
 * move, in percentage points of the book before the move, read in one unit (a book that mixes units is read on one of
 * them, the rest in `left`; a converted row carries an FX move this does not split). Null without a moving row. Pure.
 * @returns {{ unit: string, pnl: number, pct: number, rows: Array<{ symbol: string, pct: number, pnl: number, points: number }>,
 *   top: object, left: string[] }|null}
 */
export function portfolioDayMoves(surface) {
  const moved = [];
  const left = [];
  for (const row of Array.isArray(surface?.rows) ? surface.rows : []) {
    const unit = row.valueUnit || row.currency || row.listingCurrency || null;
    const symbol = row.listingSymbol || row.symbol;
    // The table's rule (portfolio.js 하루 등락): a live quote's change with a stated basis, else the change of the completed
    // close the row is valued on.
    const own = row.dailyPctEligible === true && Number.isFinite(row.dailyPct) ? row.dailyPct
      : row.sourceKind === 'completed-close' && Number.isFinite(row.closeChangePct) ? row.closeChangePct : null;
    const pct = own != null && own > -100 && !row.convertedFrom ? own : null;
    if (!(row.value > 0) || !unit || pct == null) { left.push(symbol); continue; }
    moved.push({ symbol, unit, pct, pnl: row.value - row.value / (1 + pct / 100), before: row.value / (1 + pct / 100) });
  }
  const units = new Set(moved.map((row) => row.unit));
  if (!units.size) return null;
  // A book that mixes units is read on one of them (its rows add up only in one unit): the declared base currency when it
  // moved, else the unit with the most moving holdings, dollars first on a tie. The other unit's holdings are `left`, so
  // the head says what it covers (portfolio.js scope). A mixed book had no head at all (12/8, US and Korean holdings).
  if (units.size > 1) {
    const count = (unit) => moved.filter((row) => row.unit === unit).length;
    const base = surface?.declaredBaseCurrency;
    const unit = units.has(base) ? base : [...units].sort((a, b) => count(b) - count(a) || (b === 'USD') - (a === 'USD'))[0];
    for (const row of moved.filter((item) => item.unit !== unit)) left.push(row.symbol);
    moved.splice(0, moved.length, ...moved.filter((row) => row.unit === unit));
  }
  const before = moved.reduce((sum, row) => sum + row.before, 0);
  if (!(before > 0)) return null;
  const pnl = moved.reduce((sum, row) => sum + row.pnl, 0);
  const rows = moved.map(({ symbol, pct, pnl: own }) => Object.freeze({ symbol, pct, pnl: own, points: (own / before) * 100 }))
    .sort((a, b) => b.points - a.points);
  const top = rows.reduce((best, row) => (Math.abs(row.points) > Math.abs(best.points) ? row : best), rows[0]);
  return { unit: moved[0].unit, pnl, pct: (pnl / before) * 100, rows, top, left };
}
