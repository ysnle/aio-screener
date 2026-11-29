// What followed past cases, as one record: the count, how many ended above zero, the R7 quantiles, the mean, the sample
// deviation and the standard error of the mean. Every past-frequency reading (VIX bands, price temperature, a stock's own
// chart signals) takes its numbers from here, so a median, a share or an error bar is the same arithmetic on every
// screen. The values are unrounded: the artifact writer or the screen rounds once, where it prints.
import { mean, quantileSorted, stdev } from './number.js';

/**
 * @param {number[]} outcomes one outcome per case (finite numbers; others are dropped)
 * @param {{ independent?: number|null }} [options] how many independent windows the mean rests on — the case count for
 *   non-overlapping windows (the default); n / horizon when every overlapping day is a case (about n / h independent ones)
 * @returns {{ n, up, upShare, mean, median, p05, p10, p25, p75, p90, sd, nEff, se }} — null fields for an empty sample;
 *   sd and se need two cases
 */
export function outcomeFrequency(outcomes, { independent = null } = {}) {
  const sorted = (Array.isArray(outcomes) ? outcomes : []).filter(Number.isFinite).sort((a, b) => a - b);
  const n = sorted.length;
  const q = (p) => quantileSorted(sorted, p);
  const up = sorted.filter((value) => value > 0).length;
  const sd = stdev(sorted, { sample: true });
  const nEff = n ? (Number.isFinite(independent) ? independent : n) : 0;
  return { n, up, upShare: n ? up / n : null, mean: mean(sorted), median: q(0.5), p05: q(0.05), p10: q(0.1), p25: q(0.25), p75: q(0.75), p90: q(0.9),
    sd, nEff, se: sd == null ? null : sd / Math.sqrt(Math.max(1, nEff)) };
}
