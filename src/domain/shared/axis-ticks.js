// The one round-tick rule of every value axis: the trend charts (src/ui/components/trend-chart.js re-exports axisDomain)
// and the RRG scatter (src/domain/themes/rrg.js rrgAxisDomain, which reads only the round step, nice-step.js, so the boot
// bundle does not carry the axis rule). Pure, no DOM.

import { niceStep } from './nice-step.js';

export { niceStep };

/** Every multiple of `step` from `from` to `to` (inclusive, float noise trimmed). */
export function ticksOf(from, to, step) {
  const out = [];
  for (let tick = from; tick <= to + step / 1000; tick += step) out.push(Number(tick.toFixed(10)));
  return out;
}

// The value axis, the one tick rule for every trend chart (the 종목 year line, the index cards' close lines, 시장 폭,
// 투자 심리, 매크로, 포트폴리오). 12/4 replay: the SOXX card's price ~138 drew on a 0-400 axis (a flat line) and 나스닥 100
// on 20,000-40,000, so the domain is the drawn range — the line, its averages and its level lines — padded by AXIS_PAD of
// that range, never stretched to a zero a price line does not reach. The ticks are the round values
// inside it, AXIS_TICKS.min to AXIS_TICKS.max of them, at the finest round step that keeps the count at or under the
// max, so the first and last tick sit within one step of the low and the high. When the round values just outside the
// data (half the pad) hold it at AXIS_FILL of the height or more, they are the domain's ends, so the high has a tick
// above it. The old ceiling of three left NVDA's year (110-243) with $150 and $200 only, the high 239 read against nothing.
export const AXIS_PAD = 0.08;
export const AXIS_FILL = 0.75;
export const AXIS_TICKS = Object.freeze({ min: 3, max: 5 });
const NICE_UNITS = [1, 2, 2.5, 5];
export function axisDomain(values, { maxTicks = AXIS_TICKS.max } = {}) {
  const list = (Array.isArray(values) ? values : []).filter(Number.isFinite);
  if (!list.length) return null;
  let min = Math.min(...list), max = Math.max(...list);
  if (max === min) { max += Math.abs(max) * 0.01 || 1; min -= Math.abs(min) * 0.01 || 1; }
  const pad = (max - min) * AXIS_PAD;
  // A series that never goes below zero is not drawn below it.
  const floor0 = (value) => (min >= 0 && value < 0 ? 0 : value);
  const lo = floor0(min - pad), hi = max + pad;
  const cap = Math.max(AXIS_TICKS.min, Math.min(AXIS_TICKS.max, maxTicks));
  // Round steps from a tenth of the span upward; the first that fits under the cap is the finest that does. A step that
  // fits with fewer than AXIS_TICKS.min ticks gives way to the finer one before it (a short strip's cap of four).
  let finer = null;
  const pick = (result) => (result.ticks.length < AXIS_TICKS.min && finer ? finer : result);
  for (let power = 10 ** Math.floor(Math.log10((hi - lo) / 10)); power < (hi - lo) * 100; power *= 10) {
    for (const unit of NICE_UNITS) {
      // A quarter step under 10 (2.5, 0.25) prints as a rounded label on a whole-number axis ("3" for 2.5).
      if (unit === 2.5 && power < 10) continue;
      const step = unit * power;
      const roundLo = Math.floor(floor0(min - pad / 2) / step + 1e-9) * step, roundHi = Math.ceil((max + pad / 2) / step - 1e-9) * step;
      const round = ticksOf(roundLo, roundHi, step);
      if (round.length <= cap && (max - min) / (roundHi - roundLo) >= AXIS_FILL) return pick({ lo: roundLo, hi: roundHi, step, ticks: round });
      const inner = ticksOf(Math.ceil(lo / step - 1e-9) * step, hi, step);
      if (inner.length <= cap) return pick({ lo, hi, step, ticks: inner });
      if (inner.length >= AXIS_TICKS.min) finer = { lo, hi, step, ticks: inner };
    }
  }
  const step = niceStep(hi - lo, 2);
  return { lo, hi, step, ticks: ticksOf(Math.ceil(lo / step - 1e-9) * step, hi, step) };
}
