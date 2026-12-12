// The round step of every value axis (axis-ticks.js owns the axis rule; the RRG scatter, a boot module, reads only this).
/** The round step (1, 2, 2.5, 5, 10 × a power of ten) that cuts `range` into about `target` parts. */
export function niceStep(range, target = 4) {
  const raw = range / target;
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / power;
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 2.5 ? 2.5 : unit <= 5 ? 5 : 10) * power;
}
