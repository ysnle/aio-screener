import type { BreadthIndexCard, ScreenReading } from '@aio/contracts';

// Older snapshots attached history deltas to a separate universe's level.
export function consistentBreadth(card: BreadthIndexCard, axisValue: number | null | undefined) {
  return card.id !== 'sp500' || (axisValue != null && card.sma50Pct === axisValue);
}

// Only the 50-day series determines the state. Hold prose that assigns a
// numerical switch to the long-term series or to a joint condition.
export function supportsBreadthReading(reading: ScreenReading | undefined) {
  if (!reading || reading.status !== 'verified' || (reading.validUntil && reading.validUntil <= Date.now())) return false;
  return !reading.text.split(/[.!?。\n]/).some(sentence =>
    /200일/.test(sentence) && /(?:40|45|60)\s*%/.test(sentence)
    && /판정|중립|양호|부담|회복하면|돌아서|바뀝/.test(sentence));
}
