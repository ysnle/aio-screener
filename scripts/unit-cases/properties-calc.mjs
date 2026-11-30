// Metamorphic properties of the return statistics, the shared mean/median/deviation/correlation helpers, the earnings
// surprise and the 13F corporate-action reading. Each property is a function of the implementation under test; it runs
// on the real code and on a deliberately broken variant that reproduces the historical defect, which it must catch.
// A property that fails on the real code because of a defect is recorded in `counterexamples` instead of failing the run.
import { forAll, gen, report, rng } from '../lib/property.mjs';
import { mean, median, quantile, stdev, pearson, surprisePct } from '../../src/domain/shared/number.js';
import { _calcSharpe, _calcMaxDrawdown, _calcDailyReturns, _calcPortfolioVaR, _calcCorrelationMatrix } from '../../src/domain/portfolio/return-stats.js';
import { detectSplitSuspects, annotateCorporateActions, corporateActionOf } from '../../src/domain/masters/corporate-actions.js';

/** Defects found on the real code: { name, input, observed, expected, cause }. */
export const counterexamples = [];

const close = (a, b, rel = 1e-9) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(a), Math.abs(b));
const shuffled = (values, seed) => { const r = rng(seed); const out = [...values]; for (let i = out.length - 1; i > 0; i -= 1) { const j = r.int(0, i); [out[i], out[j]] = [out[j], out[i]]; } return out; };

export default async function run({ fail }) {
  const results = [];
  const mustCatch = (variant, message) => { if (!message) results.push(`variant ${variant} not caught`); };

  // ── 5. Sharpe (P1841, P2041) ────────────────────────────────────────────────────────────────────────────────────
  // With a zero risk-free rate the ratio is invariant to scaling every return by c > 0 and flips sign under c < 0 (the
  // risk-free leg is subtracted per period, so scaling holds only at rf = 0); a higher risk-free rate never raises it.
  const sharpeProperty = (sharpe) => ({ returns, c, rf, periods }) => {
    const base = sharpe(returns, 0, periods);
    if (base == null) return true; // flat or short sample: no ratio, by contract
    const scaled = sharpe(returns.map((r) => r * c), 0, periods);
    if (scaled == null || !close(scaled, base, 1e-7)) return `observed ${scaled} after scaling by ${c}; expected ${base}`;
    const flipped = sharpe(returns.map((r) => -r), 0, periods);
    if (!close(flipped, -base, 1e-9)) return `observed ${flipped} for negated returns; expected ${-base}`;
    const low = sharpe(returns, rf, periods), high = sharpe(returns, rf + 0.02, periods);
    return low >= high - 1e-12 || `observed ${high} at rf ${rf + 0.02} above ${low} at rf ${rf}; expected non-increasing in rf`;
  };
  const sharpeInputs = gen.record({ returns: gen.array(gen.float(-0.05, 0.06), 10, 60), c: gen.pick([0.01, 0.1, 0.5, 2, 10, 100]), rf: gen.pick([0, 0.01, 0.045, -0.005, 0.2]), periods: gen.pick([252, 252 / 5, 12, undefined]) });
  results.push(forAll('Sharpe scale-invariant and falls with rf', sharpeInputs, sharpeProperty(_calcSharpe), { runs: 600 }));
  // Variant: computed on returns stored as percent with two decimals (a rank computed on the rounded value).
  mustCatch('rounded-return Sharpe', forAll('variant rounded-return Sharpe', sharpeInputs, sharpeProperty((rs, rf, p) => _calcSharpe(rs.map((r) => Math.round(r * 1e4) / 1e4), rf, p)), { runs: 600 }));
  // Variant: the risk-free rate added instead of subtracted.
  mustCatch('rf sign', forAll('variant rf sign', sharpeInputs, sharpeProperty((rs, rf, p) => _calcSharpe(rs, -rf, p)), { runs: 600 }));

  // ── 5. Max drawdown (P1860, P2460) ──────────────────────────────────────────────────────────────────────────────
  // The drawdown is reported as a positive loss fraction (mdd in [0, 1) for returns above -100%; the brief's "≤ 0" is
  // this sign convention flipped). It equals the brute-force largest fall from any earlier peak, is 0 for a non-decreasing
  // path, its peak is not after its trough, and returns derived from prices make it invariant to scaling all prices by c.
  const drawdownProperty = ({ mdd, returnsOf }) => ({ prices, c, rising }) => {
    const path = rising ? [...prices].sort((a, b) => a - b) : prices;
    const returns = returnsOf(path);
    const out = mdd(returns);
    if (returns.length < 2) return out === null || `observed ${JSON.stringify(out)} for ${returns.length} returns; expected null`;
    const cum = [1];
    for (const r of returns) cum.push(cum[cum.length - 1] * (1 + r));
    let worst = 0;
    for (let i = 0; i < cum.length; i += 1) for (let j = i + 1; j < cum.length; j += 1) worst = Math.max(worst, 1 - cum[j] / cum[i]);
    if (!(out.mdd >= 0 && out.mdd < 1)) return `observed mdd ${out.mdd}; expected in [0, 1)`;
    if (!close(out.mdd, worst, 1e-9)) return `observed mdd ${out.mdd}; expected the largest fall ${worst}`;
    if (rising && out.mdd !== 0) return `observed mdd ${out.mdd} on a non-decreasing path; expected 0`;
    if (out.peakIdx > out.troughIdx) return `observed peak ${out.peakIdx} after trough ${out.troughIdx}`;
    const scaled = mdd(returnsOf(path.map((p) => p * c)));
    return close(scaled.mdd, out.mdd, 1e-9) || `observed mdd ${scaled.mdd} after scaling prices by ${c}; expected ${out.mdd}`;
  };
  const drawdownInputs = gen.record({ prices: gen.array(gen.float(5, 500), 2, 40), c: gen.pick([0.001, 0.37, 3, 1000]), rising: gen.bool() });
  const real = { mdd: _calcMaxDrawdown, returnsOf: (prices) => _calcDailyReturns(prices) };
  results.push(forAll('max drawdown is the largest fall', drawdownInputs, drawdownProperty(real), { runs: 800 }));
  // Variant: the fall measured from the starting value, not from the running peak.
  const fromStart = (returns) => { const out = _calcMaxDrawdown(returns); if (!out) return out; let cum = 1, worst = 0; for (const r of returns) { cum *= 1 + r; worst = Math.max(worst, 1 - cum); } return { ...out, mdd: worst }; };
  mustCatch('drawdown from start', forAll('variant drawdown from start', drawdownInputs, drawdownProperty({ ...real, mdd: fromStart }), { runs: 800 }));
  // Variant: price changes taken in price units, not as returns (two units on one comparison).
  mustCatch('absolute price change', forAll('variant absolute price change', drawdownInputs, drawdownProperty({ ...real, returnsOf: (prices) => prices.slice(1).map((p, i) => (p - prices[i]) / 1000) }), { runs: 800 }));

  // ── 5. Pearson (P2041) ──────────────────────────────────────────────────────────────────────────────────────────
  // Symmetric, inside [-1, 1] (1e-12 slack for floating noise; the contract does not clamp), unchanged by a positive
  // affine map of either side and negated by a negative scale. The correlation matrix is symmetric with a unit diagonal.
  const pearsonProperty = (corr) => ({ pairs, a, b, flip }) => {
    const xs = pairs.map(([x]) => x), ys = pairs.map(([, y]) => y);
    const r = corr(xs, ys);
    if (r == null) return true;
    if (corr(ys, xs) !== r) return `observed ${corr(ys, xs)} swapped vs ${r}; expected symmetric`;
    if (!(r >= -1 - 1e-12 && r <= 1 + 1e-12)) return `observed ${r}; expected in [-1, 1]`;
    const scale = flip ? -a : a;
    const mapped = corr(xs.map((x) => scale * x + b), ys);
    return mapped != null && close(mapped, flip ? -r : r, 1e-7) || `observed ${mapped} after x → ${scale}x + ${b}; expected ${flip ? -r : r}`;
  };
  const pearsonInputs = gen.record({ pairs: gen.array(gen.tuple(gen.float(-100, 100), gen.float(-100, 100)), 3, 30), a: gen.pick([0.1, 0.5, 2, 7.3, 10]), b: gen.pick([0, 1, -50, 1000]), flip: gen.bool() });
  results.push(forAll('pearson symmetric, bounded, affine-invariant', pearsonInputs, pearsonProperty(pearson), { runs: 1000 }));
  // Variant: an uncentred cosine (no mean removed), the shape of a hand-rolled correlation.
  const cosine = (xs, ys) => { let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < xs.length; i += 1) { sxy += xs[i] * ys[i]; sxx += xs[i] ** 2; syy += ys[i] ** 2; } return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null; };
  mustCatch('uncentred correlation', forAll('variant uncentred correlation', pearsonInputs, pearsonProperty(cosine), { runs: 1000 }));
  results.push(forAll('correlation matrix symmetric with unit diagonal', gen.array(gen.array(gen.float(-0.05, 0.05), 3, 20), 2, 5), (series) => {
    const map = Object.fromEntries(series.map((list, i) => [`T${i}`, list]));
    const { matrix } = _calcCorrelationMatrix(map);
    for (let i = 0; i < matrix.length; i += 1) {
      if (matrix[i][i] !== 1) return `observed diagonal ${matrix[i][i]}`;
      for (let j = 0; j < matrix.length; j += 1) {
        const v = matrix[i][j];
        if (v !== matrix[j][i]) return `observed ${v} vs ${matrix[j][i]} at ${i},${j}; expected symmetric`;
        if (v != null && !(v >= -1 - 1e-12 && v <= 1 + 1e-12)) return `observed ${v}; expected in [-1, 1]`;
      }
    }
    return true;
  }, { runs: 300 }));

  // ── 5. Deviation, mean, median, quantile (P2041) ────────────────────────────────────────────────────────────────
  // stdev is non-negative, scale-equivariant (|c|·sd) and shift-invariant even far from zero (both population and sample).
  const stdevProperty = (sd) => ({ values, c, shift, sample }) => {
    const base = sd(values, { sample });
    if (base == null) return values.length < (sample ? 2 : 1) || `observed null for ${values.length} values`;
    if (!(base >= 0)) return `observed ${base}; expected ≥ 0`;
    const scaled = sd(values.map((v) => v * c), { sample });
    if (!close(scaled, Math.abs(c) * base, 1e-9)) return `observed ${scaled} after scaling by ${c}; expected ${Math.abs(c) * base}`;
    const moved = sd(values.map((v) => v + shift), { sample });
    return Math.abs(moved - base) <= 1e-6 * Math.max(1, base) || `observed ${moved} after shifting by ${shift}; expected ${base}`;
  };
  const stdevInputs = gen.record({ values: gen.array(gen.float(-100, 100), 1, 30), c: gen.pick([-3, -0.5, 0.01, 2, 1000]), shift: gen.pick([0, 1, -1e4, 1e6, 1e8]), sample: gen.bool() });
  results.push(forAll('stdev scale-equivariant and shift-invariant', stdevInputs, stdevProperty(stdev), { runs: 1000 }));
  // Variant: the one-pass E[x²] − E[x]² deviation (cancellation far from zero).
  const onePass = (values, { sample = false } = {}) => { const n = values.length; if (n < (sample ? 2 : 1)) return null; const m = mean(values); const sq = mean(values.map((v) => v * v)); return Math.sqrt(Math.max(0, (sq - m * m) * n / (sample ? n - 1 : n))); };
  mustCatch('one-pass deviation', forAll('variant one-pass deviation', stdevInputs, stdevProperty(onePass), { runs: 1000 }));

  // mean, median and every quantile ignore the order of their input (callers pass dated, unsorted lists).
  const orderProperty = ({ med, avg, q }) => ({ values, seed, p }) => {
    const other = shuffled(values, seed);
    if (med(other) !== med(values)) return `observed median ${med(other)} after reordering; expected ${med(values)}`;
    if (!close(avg(other), avg(values), 1e-12)) return `observed mean ${avg(other)} after reordering; expected ${avg(values)}`;
    return q(other, p) === q(values, p) || `observed quantile ${q(other, p)} after reordering; expected ${q(values, p)}`;
  };
  const orderInputs = gen.record({ values: gen.array(gen.oneOf(gen.float(-1e3, 1e3), gen.pick([0, -0, 1, 1, 2])), 1, 25), seed: gen.int(1, 1e6), p: gen.float(0, 1) });
  results.push(forAll('mean, median, quantile ignore order', orderInputs, orderProperty({ med: median, avg: mean, q: quantile }), { runs: 1000 }));
  // Variant: the middle element of the list as given (no sort).
  mustCatch('unsorted median', forAll('variant unsorted median', orderInputs, orderProperty({ med: (v) => v[Math.floor(v.length / 2)], avg: mean, q: quantile }), { runs: 1000 }));

  // ── 5. Earnings surprise (P2041, P2460) ─────────────────────────────────────────────────────────────────────────
  // Null exactly when a value is missing or the estimate is zero (the documented refusal; a negative or near-zero estimate
  // is measured against its size, not refused); else within 0.05 of (actual − estimate) / |estimate| in percent, with the
  // sign of actual − estimate unless it rounds to zero.
  const surpriseProperty = (surprise) => ({ actual, estimate }) => {
    const out = surprise(actual, estimate);
    const a = typeof actual === 'string' && actual.trim() ? Number(actual) : actual, e = typeof estimate === 'string' && estimate.trim() ? Number(estimate) : estimate;
    const missing = typeof a !== 'number' || !Number.isFinite(a) || typeof e !== 'number' || !Number.isFinite(e) || e === 0;
    if (missing) return out === null || `observed ${out} for ${actual}/${estimate}; expected null`;
    const want = (a - e) / Math.abs(e) * 100;
    if (typeof out !== 'number' || Math.abs(out - want) > 0.05 + 1e-9 * Math.abs(want)) return `observed ${out} for ${a}/${e}; expected ${want} to 0.1`;
    if (out === 0) return Math.abs(want) <= 0.05 + 1e-9 || `observed 0 for ${want}; expected a sign`;
    return Math.sign(out) === Math.sign(a - e) || `observed ${out} for ${a} against ${e}; expected the sign of ${a - e}`;
  };
  const eps = gen.oneOf(gen.near([0, 1, -1, 2.5, -0.3], { spread: 3 }), gen.pick([0, -0, 1e-9, -1e-9, 0.01, -0.01, 0.0001, null, undefined, '', '2.52', 'x', NaN, Infinity]));
  results.push(forAll('surprisePct sign and refusal', gen.record({ actual: eps, estimate: eps }), surpriseProperty(surprisePct), { runs: 2000 }));
  // Variant: divided by the signed estimate (a beat on a loss estimate reads as a miss).
  mustCatch('signed-base surprise', forAll('variant signed-base surprise', gen.record({ actual: eps, estimate: eps }), surpriseProperty((a, e) => {
    const x = Number(a), y = Number(e); return a == null || e == null || a === '' || e === '' || !Number.isFinite(x) || !Number.isFinite(y) || y === 0 ? null : Math.round((x - y) / y * 1000) / 10; }), { runs: 2000 }));

  // VaR: a non-negative loss, non-decreasing in the confidence, scaling with the returns (c > 0).
  const varProperty = (vaR) => ({ base, shift, c }) => {
    const returns = base.map((r) => r + shift);
    const v90 = vaR(returns, 0.9), v95 = vaR(returns, 0.95), v99 = vaR(returns, 0.99);
    if (returns.length < 10) return v95 === null || `observed ${v95} for ${returns.length} returns; expected null`;
    if (!(v90 >= 0 && v95 >= 0 && v99 >= 0)) return `observed ${v90}/${v95}/${v99}; expected ≥ 0`;
    if (!(v90 <= v95 && v95 <= v99)) return `observed ${v90}/${v95}/${v99}; expected non-decreasing in confidence`;
    return close(vaR(returns.map((r) => r * c), 0.95), c * v95, 1e-12) || `observed ${vaR(returns.map((r) => r * c), 0.95)} after scaling by ${c}; expected ${c * v95}`;
  };
  const varInputs = gen.record({ base: gen.array(gen.float(-0.08, 0.08), 5, 80), shift: gen.pick([0, 0, 0.1, -0.1]), c: gen.pick([0.5, 2, 10]) });
  results.push(forAll('VaR non-negative, monotone, scale-equivariant', varInputs, varProperty(_calcPortfolioVaR), { runs: 800 }));
  // Variant: the tail value without the floor at zero (an all-gain sample read as a negative loss).
  mustCatch('unfloored VaR', forAll('variant unfloored VaR', varInputs, varProperty((rs, conf) => { if (!rs || rs.length < 10) return null; const s = [...rs].sort((x, y) => x - y); return -s[Math.max(1, Math.ceil(s.length * (1 - conf) - 1e-9)) - 1]; }), { runs: 800 }));

  // ── 6. Corporate actions (P2251, P1917, P2456, P2458) ───────────────────────────────────────────────────────────
  // A split shared by every filer (shares × k, price ÷ k, k forward or reverse, each filer trading a little and the
  // market drifting) is read as SPLIT_SUSPECT on every share comparison, never as a real increase or decrease, and the
  // split-adjusted value is preserved (priceRatio × k is the market drift).
  const holdingsRows = ({ filers, k, drift, trades, prior, price }) => Array.from({ length: filers }, (_, f) => {
    const priorShares = prior[f], shares = priorShares * k * (1 + trades[f]);
    const action = shares > priorShares ? 'INCREASED' : shares < priorShares ? 'REDUCED' : 'UNCHANGED';
    return { key: `m${f}|C1`, managerId: `m${f}`, reportPeriod: '2026-09-30', cusip: 'C1', shareType: 'SH', action, priorShares, shares, priorValue: priorShares * price, value: shares * (price / k) * drift };
  });
  const splitProperty = (detect) => (input) => {
    const rows = holdingsRows(input);
    const suspects = detect(rows);
    const found = suspects.get('C1|2026-09-30');
    if (!found) return `observed no split for k=${input.k}; expected SPLIT_SUSPECT`;
    if (!close(found.priceRatio * input.k, input.drift, 1e-9)) return `observed price ratio ${found.priceRatio} for k=${input.k}; expected ${input.drift / input.k}`;
    const read = annotateCorporateActions(rows, suspects).map(corporateActionOf);
    return read.every((action) => action === 'SPLIT_SUSPECT') || `observed ${read.join(',')}; expected every row SPLIT_SUSPECT`;
  };
  const filerArray = (item) => gen.array(item, 6, 6);
  const splitInputs = gen.record({ filers: gen.int(3, 6), k: gen.pick([2, 3, 4, 5, 10, 20, 1 / 2, 1 / 10]), drift: gen.float(0.85, 1.18), trades: filerArray(gen.float(-0.2, 0.2)),
    prior: filerArray(gen.int(100, 5e6)), price: gen.float(1, 2000) });
  results.push(forAll('a consistent split is never a trade', splitInputs, splitProperty((rows) => detectSplitSuspects(rows)), { runs: 800 }));
  // Variant: forward splits only (a reverse split read as every filer selling).
  mustCatch('forward-only split', forAll('variant forward-only split', splitInputs, splitProperty((rows) => { const m = detectSplitSuspects(rows); for (const [key, v] of m) if (v.shareRatio < 1) m.delete(key); return m; }), { runs: 800 }));

  // A real change in position with no matching price move (every filer doubling or halving, the market drifting) is never
  // read as a split; the filed action stands.
  const tradeProperty = (detect) => (input) => {
    const rows = holdingsRows({ ...input, k: 1, trades: input.trades });
    const suspects = detect(rows);
    if (suspects.size) return `observed a split for trades ${input.trades.slice(0, input.filers).join(',')}; expected none`;
    const read = annotateCorporateActions(rows, suspects).map(corporateActionOf);
    return read.every((action) => action === null) || `observed ${read.join(',')}; expected the filed actions`;
  };
  const tradeInputs = gen.record({ filers: gen.int(3, 6), drift: gen.float(0.85, 1.18), trades: filerArray(gen.pick([1, 2, 4, 9, -0.5, -0.9, 0.5, 0, 0.1])),
    prior: filerArray(gen.int(100, 5e6)), price: gen.float(1, 2000) });
  results.push(forAll('a real trade is never a split', tradeInputs, tradeProperty((rows) => detectSplitSuspects(rows)), { runs: 800 }));
  // Variant: decided on the share ratio alone (P2456: a split read as 증가, and the converse, a doubling read as a split).
  const sharesOnly = (rows) => { const ratios = rows.map((r) => r.shares / r.priorShares); const m = new Map(); const mid = median(ratios); if (mid >= 1.5 || mid <= 0.67) m.set('C1|2026-09-30', { shareRatio: mid, priceRatio: 1, filers: rows.length }); return m; };
  mustCatch('share-ratio-only split', forAll('variant share-ratio-only split', tradeInputs, tradeProperty(sharesOnly), { runs: 800 }));

  report(fail, results);
}
