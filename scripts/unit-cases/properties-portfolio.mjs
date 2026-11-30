// Properties over generated portfolios that mix US and .KS/.KQ positions under a USD/KRW rate r (P2066, P2322, P1684,
// P2761 class: a won amount summed into a dollar total, a missing price or rate valued at 0, a weight on the wrong
// denominator, a verdict that depends on row order or on the account's size). Each property is a function of the
// implementation under test and also runs on a deliberately broken variant that reproduces the historical defect; the
// variant must fail. Failures on the real code that look like defects are recorded in `counterexamples`, not fail().
import { forAll, gen, report, rng } from '../lib/property.mjs';
import { derivePortfolioSurface } from '../../src/domain/portfolio/surface.js';
import { derivePortfolioChecks } from '../../src/domain/portfolio/checks.js';
import { deriveConcentrationRisk } from '../../src/domain/portfolio/concentration.js';
import { holdingBand, sectorBand } from '../../src/domain/portfolio/concentration-bands.js';

export const counterexamples = [];

const NOW = Date.parse('2026-11-30T00:00:00Z');
const US = [['AAPL', 'Technology'], ['MSFT', 'Technology'], ['NVDA', 'Technology'], ['JPM', 'Financial Services'], ['XOM', 'Energy'], ['KO', 'Consumer Defensive']];
const KR = [['005930.KS', 'Technology'], ['000660.KS', 'Technology'], ['035720.KQ', 'Communication Services'], ['005380.KS', 'Consumer Cyclical'], ['247540.KQ', 'Industrials']];
const MISSING = [null, undefined, '', ' ', '—', 'N/A', NaN, Infinity, -Infinity, 0, -5, [], {}, false];
const listingOf = (symbol) => (/\.(KS|KQ)$/.test(symbol) ? 'KRW' : 'USD');
const conv = (from, to, rate) => (from === to ? 1 : from === 'KRW' ? 1 / rate : rate);
const close = (a, b, rel = 1e-9) => a === b || (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= rel * Math.max(1, Math.abs(a), Math.abs(b)));
const BAD_TEXT = /null|undefined|NaN|Infinity/;

// A portfolio: unique symbols, US prices in dollars, KR prices in won, sometimes two holdings with the same value (ties),
// cash in either currency, a declared base currency and the app's USD/KRW close as the only rate.
const portfolio = ({ forceMix = false } = {}) => (r, size = 1) => {
  const pool = [...US.map((x) => [...x, 'USD']), ...KR.map((x) => [...x, 'KRW'])];
  for (let i = pool.length - 1; i > 0; i -= 1) { const j = r.int(0, i); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const n = Math.max(forceMix ? 2 : 1, 1 + r.int(0, Math.round(6 * size)));
  let chosen = pool.slice(0, n);
  if (forceMix && !(chosen.some((x) => x[2] === 'USD') && chosen.some((x) => x[2] === 'KRW'))) {
    chosen = [pool.find((x) => x[2] === 'USD'), pool.find((x) => x[2] === 'KRW'), ...chosen].filter((x, i, all) => all.indexOf(x) === i).slice(0, Math.max(2, n));
  }
  const positions = [];
  for (const [symbol, sector, currency] of chosen) {
    const twin = positions.find((p) => listingOf(p.symbol) === currency);
    if (twin && r.next() < 0.2) { positions.push({ symbol, sector, shares: twin.shares, price: twin.price }); continue; }
    const shares = r.next() < 0.2 ? Math.round(r.next() * 1000) / 100 + 0.01 : r.int(1, 400);
    const price = currency === 'USD' ? Math.round((5 + r.next() * 895) * 100) / 100 : r.int(10, 9000) * 100;
    positions.push({ symbol, sector, shares, price });
  }
  const cashCurrency = r.next() < 0.5 ? 'USD' : 'KRW';
  const cash = r.next() < 0.3 ? null : cashCurrency === 'USD' ? Math.round(r.next() * 200000) / 10 : r.int(0, 30000) * 1000;
  return { base: r.next() < 0.5 ? 'USD' : 'KRW', rate: Math.round((900 + r.next() * 700) * 100) / 100, positions, cash, cashCurrency };
};

function state(p) {
  return {
    readState: 'ready', baseCurrency: p.base, cashKnown: true,
    holdings: p.positions.map(({ symbol, shares, price, sector }) => ({ symbol, shares, price, sector })),
    cashBalances: p.cash == null ? [] : [{ currency: p.cashCurrency, amount: p.cash }]
  };
}

// The real implementation, read into one plain (mutable) view the properties compare.
function realView(p) {
  const cashFx = 'fx' in p ? p.fx : { rate: p.rate, date: '2026-11-27', prevRate: null, label: 'USD/KRW 11/27 종가 기준' };
  const surface = derivePortfolioSurface({ state: state(p), now: NOW, cashFx });
  const checks = derivePortfolioChecks({ surface, assetTypeOf: () => '주식', sectorOf: () => null });
  return {
    positionValue: surface.positionValue, totalAssets: surface.totalAssets, cash: surface.cash,
    valuationState: surface.valuationState, currencyState: surface.currencyState,
    subtotals: surface.currencySubtotals ? surface.currencySubtotals.map((s) => ({ ...s })) : null,
    rows: surface.rows.map((row) => ({ symbol: row.symbol, value: row.value, valueUnit: row.valueUnit, listing: row.listingCurrency })),
    sectors: surface.sectorBreakdown.map(({ name, pct }) => ({ name, pct })),
    checksStatus: checks.status, excluded: checks.excluded,
    holdings: (checks.breakdowns.holdings || []).map((x) => ({ ...x })),
    currencies: (checks.breakdowns.currencies || []).map((x) => ({ ...x })),
    verdicts: Object.fromEntries((checks.checks || []).map((c) => [c.id, { status: c.status, value: c.value, detail: c.detail }]))
  };
}

// Broken variants, each reproducing one historical defect on top of the real view.
const rawValue = (p, symbol) => { const pos = p.positions.find((x) => x.symbol === symbol); return Number(pos.shares) * Number(pos.price); };
const variants = {
  // P2066/P2322: the won leg added to the dollar total as if it were dollars (no conversion).
  krwSummedUnconverted: (p) => {
    const v = realView(p);
    v.rows.forEach((row) => { row.value = rawValue(p, row.symbol); });
    v.positionValue = v.rows.reduce((sum, row) => sum + row.value, 0);
    v.totalAssets = v.positionValue + (v.cash ?? 0);
    v.currencyState = 'converted-with-declared-rates';
    return v;
  },
  // A rate applied in the wrong direction (₩ × r read as $).
  rateInverted: (p) => {
    const v = realView(p);
    v.rows.forEach((row) => { if (row.value != null && row.listing !== p.base) row.value = rawValue(p, row.symbol) / conv(row.listing, p.base, p.rate); });
    return v;
  },
  // Weight on the wrong denominator: invested value plus cash while the list holds the invested part only.
  weightOverTotalAssets: (p) => {
    const v = realView(p);
    const invested = v.holdings.reduce((sum, x) => sum + x.value, 0);
    v.holdings.forEach((x) => { x.pct = x.value / (invested + (v.cash ?? 0)) * 100; });
    return v;
  },
  // A dust filter in absolute base units: a holding under 500 leaves the weights, so the account's size changes them.
  absoluteDustFilter: (p) => {
    const v = realView(p);
    const kept = v.holdings.filter((x) => x.value >= 500);
    const sum = kept.reduce((s, x) => s + x.value, 0);
    v.holdings = kept.map((x) => ({ ...x, pct: x.value / sum * 100 }));
    const top = v.holdings[0];
    if (top && v.verdicts['single-holding']) v.verdicts['single-holding'].status = holdingBand(top.pct);
    return v;
  },
  // The first row read as the largest holding (order-dependent top).
  firstRowIsTop: (p) => {
    const v = realView(p);
    const first = v.rows.find((row) => v.holdings.some((x) => x.name === row.symbol));
    const own = first && v.holdings.find((x) => x.name === first.symbol);
    if (own && v.verdicts['single-holding']) v.verdicts['single-holding'] = { status: holdingBand(own.pct), value: `${own.name} ${own.pct.toFixed(1)}%` };
    return v;
  },
  // P915/P2155: Number(x) || 0 — a missing price or quantity valued at 0 and the total built from the rest.
  missingAsZero: (p) => {
    const v = realView({ ...p, positions: p.positions.map((pos) => ({ ...pos, shares: Number(pos.shares) || 0, price: Number(pos.price) || 0 })) });
    v.rows.forEach((row) => { if (row.value == null) row.value = 0; });
    if (v.rows.every((row) => row.value != null)) {
      v.positionValue = v.rows.reduce((sum, row) => sum + row.value, 0);
      v.totalAssets = v.cash != null ? v.positionValue + v.cash : null;
      v.valuationState = 'complete';
    }
    return v;
  },
  // P1684: a missing rate read as 1 (KRW treated as the base unit).
  missingRateAsOne: (p) => realView({ ...p, fx: { rate: 1, date: '2026-11-27', prevRate: null, label: 'x' } })
};

// ---- properties (each a function of the implementation) ----

// Every position's value equals shares × price × rate into the base, the position total is their sum, the total
// adds converted cash, every summed row is in the base unit, and each currency share holds only its own legs.
// Generalises P2066, P2322 (won summed as dollars), P2761.
const totalConserved = (impl) => (p) => {
  const v = impl(p);
  let expected = 0;
  for (const pos of p.positions) {
    const want = pos.shares * pos.price * conv(listingOf(pos.symbol), p.base, p.rate);
    const row = v.rows.find((x) => x.symbol === pos.symbol);
    if (!row || !close(row.value, want)) return `${pos.symbol} valued ${row?.value} want ${want}`;
    if (v.positionValue != null && row.valueUnit !== p.base) return `${pos.symbol} summed in ${row.valueUnit}, base ${p.base}`;
    expected += want;
  }
  if (!close(v.positionValue, expected)) return `position total ${v.positionValue} want ${expected}`;
  const cash = p.cash == null ? 0 : p.cash * conv(p.cashCurrency, p.base, p.rate);
  if (!close(v.totalAssets, expected + cash)) return `total ${v.totalAssets} want ${expected + cash}`;
  for (const cur of ['USD', 'KRW']) {
    const own = p.positions.filter((pos) => listingOf(pos.symbol) === cur).reduce((s, pos) => s + pos.shares * pos.price * conv(cur, p.base, p.rate), 0);
    const share = v.currencies.find((x) => x.name === cur);
    if (own > 0 && !(share && close(share.value, own))) return `${cur} share ${share?.value} want ${own}`;
  }
  return true;
};

// Weights are shares of the invested part: each in [0, 100], they sum to 100, and each is value / total; the sector
// split (cash included) sums to 100 too. Generalises P2322 (weights on the wrong denominator) and P1252 CON-04.
const weightsSumTo100 = (impl) => (p) => {
  const v = impl(p);
  if (v.checksStatus !== 'current') return `checks ${v.checksStatus}`;
  const sum = v.holdings.reduce((s, x) => s + x.pct, 0);
  if (!(Math.abs(sum - 100) <= 1e-6)) return `holding weights sum ${sum}`;
  if (v.holdings.some((x) => !(x.pct >= 0 && x.pct <= 100 + 1e-9))) return 'a weight outside [0, 100]';
  for (const x of v.holdings) if (!close(x.pct, x.value / v.positionValue * 100, 1e-9)) return `${x.name} weight ${x.pct} vs value share ${x.value / v.positionValue * 100}`;
  const sectorSum = v.sectors.reduce((s, x) => s + x.pct, 0);
  return v.sectors.length === 0 || Math.abs(sectorSum - 100) <= 1e-6 || `sector split sums ${sectorSum}`;
};

// Scaling the rate by k changes only the converted legs: a base-currency leg keeps its value exactly, a foreign leg's
// value scales by k (USD into a KRW base) or 1/k (KRW into a USD base). Generalises P1684, P2066.
const fxScaleOnlyMovesForeignLegs = (impl) => ({ p, k }) => {
  const a = impl(p), b = impl({ ...p, rate: p.rate * k });
  for (const row of a.rows) {
    const other = b.rows.find((x) => x.symbol === row.symbol);
    if (row.listing === p.base) { if (other.value !== row.value) return `${row.symbol} (base unit) moved ${row.value} -> ${other.value}`; continue; }
    const want = row.listing === 'KRW' ? 1 / k : k;
    if (!close(other.value / row.value, want, 1e-9)) return `${row.symbol} ratio ${other.value / row.value} want ${want}`;
  }
  return true;
};

// Scaling every quantity (and cash) by c > 0 leaves every weight, sector share and every concentration verdict
// unchanged. Generalises P2761 (verdict tied to the account's size, not its shape).
const statuses = (v) => Object.fromEntries(Object.entries(v.verdicts).map(([id, x]) => [id, x.status]));
const quantityScaleInvariant = (impl) => ({ p, c }) => {
  const a = impl(p);
  const b = impl({ ...p, cash: p.cash == null ? null : p.cash * c, positions: p.positions.map((pos) => ({ ...pos, shares: pos.shares * c })) });
  if (a.holdings.length !== b.holdings.length) return `holding count ${a.holdings.length} -> ${b.holdings.length}`;
  for (const x of a.holdings) {
    const y = b.holdings.find((h) => h.name === x.name);
    if (!y || !close(x.pct, y.pct, 1e-9)) return `${x.name} weight ${x.pct} -> ${y?.pct}`;
    if (holdingBand(x.pct) !== holdingBand(y.pct)) return `${x.name} band ${holdingBand(x.pct)} -> ${holdingBand(y.pct)}`;
  }
  for (const s of a.sectors) {
    const t = b.sectors.find((x) => x.name === s.name);
    if (!t || !close(s.pct, t.pct, 1e-9) || sectorBand(s.pct) !== sectorBand(t.pct)) return `sector ${s.name} ${s.pct} -> ${t?.pct}`;
  }
  const sa = JSON.stringify(statuses(a)), sb = JSON.stringify(statuses(b));
  return sa === sb || `verdicts ${sa} -> ${sb}`;
};

// Reordering the positions changes nothing: totals, weights, sector shares and every verdict and its printed value.
// Generalises P1625-style order dependence in the portfolio read.
const shuffle = (list, seed) => { const r = rng(seed); const out = [...list]; for (let i = out.length - 1; i > 0; i -= 1) { const j = r.int(0, i); [out[i], out[j]] = [out[j], out[i]]; } return out; };
const orderInvariant = (impl, { verdictText = true } = {}) => ({ p, seed }) => {
  const a = impl(p), b = impl({ ...p, positions: shuffle(p.positions, seed) });
  if (!close(a.positionValue, b.positionValue, 1e-12) || !close(a.totalAssets, b.totalAssets, 1e-12)) return `totals ${a.positionValue}/${a.totalAssets} -> ${b.positionValue}/${b.totalAssets}`;
  for (const x of a.holdings) { const y = b.holdings.find((h) => h.name === x.name); if (!y || !close(x.pct, y.pct, 1e-12)) return `${x.name} weight ${x.pct} -> ${y?.pct}`; }
  for (const s of a.sectors) { const t = b.sectors.find((x) => x.name === s.name); if (!t || !close(s.pct, t.pct, 1e-12)) return `sector ${s.name} ${s.pct} -> ${t?.pct}`; }
  for (const [id, x] of Object.entries(a.verdicts)) {
    const y = b.verdicts[id];
    if (x.status !== y?.status) return `${id} status ${x.status} -> ${y?.status}`;
    if (verdictText && x.value !== y.value) return `${id} value "${x.value}" -> "${y.value}"`;
  }
  return true;
};

// A position with a missing price or quantity is never valued at 0: its row has no value, the totals are withheld,
// the valuation is partial, and the checks count it as excluded instead of weighting it 0 (P915, P2155, P2133, P1252).
const missingNeverZero = (impl) => ({ p, index, field, missing }) => {
  const positions = p.positions.map((pos, i) => (i === index ? { ...pos, [field]: missing } : pos));
  const v = impl({ ...p, positions });
  const symbol = positions[index].symbol;
  const row = v.rows.find((x) => x.symbol === symbol);
  if (!row || row.value != null) return `${symbol} with ${field}=${String(missing)} valued ${row?.value}`;
  if (v.positionValue != null || v.totalAssets != null) return `totals built without ${symbol}: ${v.positionValue}/${v.totalAssets}`;
  if (!['partial', 'unavailable'].includes(v.valuationState)) return `valuation ${v.valuationState}`;
  if (v.holdings.some((x) => x.name === symbol)) return `${symbol} weighted ${v.holdings.find((x) => x.name === symbol).pct}`;
  if (v.checksStatus === 'current' && !(v.excluded >= 1)) return 'excluded count 0';
  for (const [id, x] of Object.entries(v.verdicts)) if (BAD_TEXT.test(`${x.value} ${x.detail || ''}`)) return `${id} prints "${x.value}"`;
  return true;
};

// A USD/KRW mix with no usable rate is held, never summed: no total, checks unavailable, and each currency subtotal
// holds only its own legs in its own unit (P1684, P2066, P1194 "never assume 1").
const missingRateHeld = (impl) => ({ p, fx }) => {
  const v = impl({ ...p, fx });
  if (v.currencyState !== 'mixed-without-conversion') return `currency state ${v.currencyState}`;
  if (v.positionValue != null || v.totalAssets != null) return `total ${v.positionValue}/${v.totalAssets} built without a rate`;
  if (v.checksStatus !== 'unavailable') return `checks ${v.checksStatus}`;
  for (const s of v.subtotals || []) {
    const own = p.positions.filter((pos) => listingOf(pos.symbol) === s.currency).reduce((sum, pos) => sum + pos.shares * pos.price, 0);
    if (!close(s.value, own)) return `${s.currency} subtotal ${s.value} want ${own}`;
  }
  return (v.subtotals || []).length === 2 || `subtotals ${JSON.stringify(v.subtotals)}`;
};

// deriveConcentrationRisk (the penalty ladder model): a missing price/quantity is held (weight null, listed in
// heldItems, status partial), never a 0 weight; weights and penalties are invariant under quantity scaling and order.
const concentrationReal = (positions) => deriveConcentrationRisk({ positions });
const concentrationZeroFill = (positions) => deriveConcentrationRisk({ positions: positions.map((p) => ({ ...p, shares: Number(p.shares) || 0, price: Number(p.price) || 0 })) });
const concentrationHolds = (impl) => ({ positions, index, field, missing, c, seed }) => {
  const broken = positions.map((pos, i) => (i === index ? { ...pos, [field]: missing } : pos));
  const out = impl(broken);
  const item = out.items.find((x) => x.ticker === broken[index].ticker);
  if (item.status === 'ok' || item.weightPct != null) return `${item.ticker} with ${field}=${String(missing)} weighted ${item.weightPct}`;
  if (!out.heldItems.some((x) => x.ticker === item.ticker) || out.status !== 'partial') return `not held: ${out.status}`;
  const a = impl(positions), b = impl(shuffle(positions, seed).map((pos) => ({ ...pos, shares: pos.shares * c })));
  for (const x of a.items) {
    const y = b.items.find((t) => t.ticker === x.ticker);
    if (!close(x.weightPct, y.weightPct, 1e-9) || x.concentrationPenalty !== y.concentrationPenalty) return `${x.ticker} ${x.weightPct}/${x.concentrationPenalty} -> ${y.weightPct}/${y.concentrationPenalty}`;
  }
  return true;
};

export default async function run({ fail }) {
  const results = [];
  const mixed = portfolio({ forceMix: true });
  const any = portfolio();
  const RUNS = 250;

  // [name, property factory, generator, broken variant name or impl, runs]
  const cases = [
    ['total equals the sum of converted legs', totalConserved, mixed, 'krwSummedUnconverted'],
    ['weights sum to 100 on the invested part', weightsSumTo100, any, 'weightOverTotalAssets'],
    ['rate scaling moves only the foreign legs', fxScaleOnlyMovesForeignLegs, gen.record({ p: mixed, k: gen.pick([2, 0.5, 1.1, 0.9, 1.37, 3]) }), 'rateInverted'],
    ['quantity scaling keeps weights and verdicts', quantityScaleInvariant, gen.record({ p: any, c: gen.pick([2, 0.5, 4, 3, 10, 0.1, 7.3]) }), 'absoluteDustFilter'],
    ['position order changes nothing (status)', (impl) => orderInvariant(impl, { verdictText: false }), gen.record({ p: any, seed: gen.int(1, 1e6) }), 'firstRowIsTop'],
    ['a missing price or quantity is never valued at 0', missingNeverZero, (r, size) => {
      const p = any(r, size);
      if (p.positions.length < 2) {
        const [symbol, sector] = US.find(([s]) => !p.positions.some((pos) => pos.symbol === s));
        p.positions.push({ symbol, sector, shares: 10, price: 60 });
      }
      // A quantity of 0 is a real zero holding (valued 0 by contract); a price of 0 is no price (firstPositive).
      const field = r.pick(['price', 'shares']);
      return { p, index: r.int(0, p.positions.length - 1), field, missing: r.pick(field === 'shares' ? MISSING.filter((x) => x !== 0) : MISSING) };
    }, 'missingAsZero'],
    ['a USD/KRW mix without a rate is held', missingRateHeld, gen.record({ p: mixed, fx: gen.pick([null, undefined, { rate: null }, { rate: '' }, { rate: NaN }, { rate: 0 }, { rate: -1 }, { rate: 'N/A' }, {}]) }), 'missingRateAsOne']
  ];
  for (const [name, property, generator, variant] of cases) {
    results.push(forAll(name, generator, property(realView), { runs: RUNS }));
    const caught = forAll(`${name} [variant ${variant}]`, generator, property(variants[variant]), { runs: RUNS });
    if (!caught) results.push(`variant ${variant} not caught by "${name}"`);
  }

  // Full order invariance including the printed verdict text: two holdings of exactly equal value tie-break by name
  // (checks.js shares()), so the top holding printed does not depend on row order.
  results.push(forAll('position order changes nothing (printed verdicts)', gen.record({ p: any, seed: gen.int(1, 1e6) }), orderInvariant(realView), { runs: RUNS }));
  if (!forAll('[variant firstRowIsTop] printed', gen.record({ p: any, seed: gen.int(1, 1e6) }), orderInvariant(variants.firstRowIsTop), { runs: RUNS })) results.push('variant firstRowIsTop not caught by the printed-order property');

  // Concentration model.
  const concGen = (r, size) => {
    const n = 2 + r.int(0, Math.round(6 * size));
    const positions = Array.from({ length: n }, (_, i) => ({ ticker: `T${i}`, shares: r.int(1, 500), price: Math.round((1 + r.next() * 999) * 100) / 100 }));
    return { positions, index: r.int(0, n - 1), field: r.pick(['price', 'shares']), missing: r.pick([null, undefined, '', NaN, 'N/A']), c: r.pick([2, 0.5, 10, 3]), seed: r.int(1, 1e6) };
  };
  results.push(forAll('concentration holds a missing price and is scale/order invariant', concGen, concentrationHolds(concentrationReal), { runs: 400 }));
  if (!forAll('concentration [variant zeroFill]', concGen, concentrationHolds(concentrationZeroFill), { runs: 400 })) results.push('variant concentrationZeroFill not caught');
  // P2141 class on the real model: a blank-text quantity or price (' ', also [] or false) is held, never valued at 0
  // (concentration.js numericField reads through readNumber).
  results.push(forAll('concentration holds a blank-text field', (r, size) => ({ ...concGen(r, size), missing: r.pick([' ', '\t', [], false]) }), concentrationHolds(concentrationReal), { runs: 200 }));

  report(fail, results);
}
