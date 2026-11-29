// The one moving-average order rule (정배열·역배열). It imports nothing: the boot-time market reading and the chart
// modules both read it, and the chart's other trend code must not ride into the boot set with it.

/**
 * Order of a list of levels given fastest first (price, 5, 10, 20 or 20, 50, 100, 200): 'up' (정배열) when every step
 * falls, 'down' (역배열) when every step rises, else 'mixed'; null when a level is missing. Strict on both sides — equal
 * neighbours are neither (a flat line is 혼조, not a downtrend). Which levels make a "short" or "long" order is the caller's.
 */
export function maOrder(values) {
  if (values.some((value) => typeof value !== 'number' || !Number.isFinite(value))) return null;
  const steps = values.slice(1).map((value, index) => values[index] - value);
  return steps.every((step) => step > 0) ? 'up' : steps.every((step) => step < 0) ? 'down' : 'mixed';
}

export const MA_ORDER_WORD = Object.freeze({ up: '정배열', down: '역배열', mixed: '혼조' });
