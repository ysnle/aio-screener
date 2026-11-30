// Return statistics of src/domain/portfolio/return-stats.js: Sharpe, max drawdown and the legacy Pearson read, on fixed
// return series (these cases ran in the browser suite as copies of the same pure functions).
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const near = (a, b, tol = 0.001) => typeof a === 'number' && Math.abs(a - b) <= tol;
  const { _calcSharpe, _calcMaxDrawdown, _pearsonCorr } = await load('src/domain/portfolio/return-stats.js');
  const flat = (r, n) => Array.from({ length: n }, () => r);
  const alt = (n, even, odd) => Array.from({ length: n }, (_, i) => (i % 2 === 0 ? even : odd));

  ok(_calcSharpe(flat(0.005, 20), 0) === null, 'v60.75 Sharpe of a zero-variance series is null');
  ok(_calcSharpe([0.01, 0.02, -0.01, 0.03, 0.02, 0.01, -0.02, 0.01, 0.02], 0.043) === null, 'v60.75 Sharpe needs ten returns');
  const high = alt(60, 0.02, 0.01);
  ok(_calcSharpe(high, 0.043) > 0, 'v60.75 positive excess return gives a positive Sharpe');
  ok(_calcSharpe(high) === null, 'v60.75 Sharpe without a risk-free rate is null, not an invented one');
  const mix = Array.from({ length: 40 }, (_, i) => (i % 3 === 0 ? -0.02 : -0.01));
  ok(_calcSharpe(mix, 0.043) < 0, 'v60.75 negative excess return gives a negative Sharpe');
  ok(Math.abs(_calcSharpe(alt(50, 0.02, -0.01), 0)) > 0.01, 'v60.75 Sharpe is annualised');
  ok(_calcSharpe(flat(1e-15, 20), 0) === null, 'v60.75 Sharpe of a near-zero spread is null');
  const spike = flat(0, 30); spike[0] = 100;
  const shSpike = _calcSharpe(spike, 0);
  ok(shSpike === null || Number.isFinite(shSpike), 'v60.75 one extreme return keeps Sharpe finite');

  const dd = _calcMaxDrawdown([0.10, -0.30, 0.05]);
  ok(dd && near(dd.mdd, (1.1 - 0.77) / 1.1, 0.01) && dd.peakIdx <= dd.troughIdx, `v60.75 max drawdown is the peak-to-trough fall, peak first: ${JSON.stringify(dd)}`);
  ok(_calcMaxDrawdown(flat(0.01, 30)).mdd < 0.001, 'v60.75 a steady rise has no drawdown');
  ok(_calcMaxDrawdown([]) === null && _calcMaxDrawdown([0.01]) === null, 'v60.75 fewer than two returns is no drawdown sample');
  const symDd = _calcMaxDrawdown(alt(50, 0.01, -0.01));
  ok(symDd.mdd >= 0 && symDd.mdd <= 1, 'v60.75 drawdown stays within [0, 1]');
  ok(_calcMaxDrawdown(flat(0, 20)).mdd === 0, 'v60.75 all-zero returns have zero drawdown');

  const a = [1, 2, 3, 4, 5];
  ok(near(_pearsonCorr(a, a), 1) && near(_pearsonCorr(a, [5, 4, 3, 2, 1]), -1), 'v60.75 Pearson is 1 with itself and -1 reversed');
  ok(_pearsonCorr(a, [3, 3, 3, 3, 3]) === 0 && _pearsonCorr([], []) === 0 && _pearsonCorr([1, 2, 3], [1, 2]) === 0, 'v60.75 the legacy Pearson read is 0 for constant, empty or mismatched input');
  const r = _pearsonCorr([0.01, -0.02, 0.03, -0.01, 0.02, 0.01, -0.03, 0.02, 0.01, -0.02], [0.02, -0.01, 0.01, 0.03, -0.01, 0.02, 0.01, -0.02, 0.03, -0.01]);
  ok(r >= -1 && r <= 1, 'v60.75 Pearson stays within [-1, 1]');
  ok(_pearsonCorr([1], [1]) === 0, 'v60.75 Pearson of one point is 0');
  const nearConst = alt(20, 1 + 1e-14, 1 - 1e-14);
  ok(Number.isFinite(_pearsonCorr(nearConst, nearConst)), 'v60.75 a near-zero denominator still gives a finite Pearson');
  ok(_pearsonCorr([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [2, 4, 5, 4, 5, 7, 8, 9, 10, 12]) > 0.8, 'v60.75 a positive linear relation reads above 0.8');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  await run({ root, load: (rel) => import(pathToFileURL(path.join(root, rel)).href), fail: (msg) => { throw new Error(msg); } });
  console.log('unit-cases return-stats: PASS');
}
