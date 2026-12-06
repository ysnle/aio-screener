// The daily chart's level map and setup reading as one call on the chart analysis (analyzeChart). The 차트 screen
// (stock-chart.js, stock-chart-coach.js) and the chat's technicals tool both read these, so a level or a checklist count
// the chat states is the one the screen draws for the same bars. Pure functions, no DOM.
import { buildPriceLevels } from './price-levels.js';
import { rangeExtremesOf } from './definitions.js';
import { subjectReads } from './chart-subject.js';
import { setupFacts, setupLifecycle, breakoutChecklist, timeframeAlignment, pastBreakouts, pastBreakoutsText } from './setup-coach.js';

/** The level map with the chart's own pivot and contraction low, so the table and the drawn pivot agree. */
export function chartLevelMap(analysis) {
  if (!analysis?.available) return { available: false, reason: 'no-analysis' };
  return buildPriceLevels(analysis.bars, { pivot: analysis.pivot, contractionLow: analysis.vcp?.contractions?.at(-1)?.low ?? null, pattern: subjectReads(analysis.subject).setup });
}

/** The level map as plain data for a reader that is not the chart (null when the map is unavailable). */
export function levelMapView(symbol, levels) {
  if (!levels?.available) return null;
  const pick = (level) => ({ price: level.price, low: level.low, high: level.high, kinds: [...level.kinds], pct: level.pct, adrMultiple: level.adrMultiple, reactions: level.reactions });
  return { symbol, asOf: levels.asOf, close: levels.close, adrPct: levels.adrPct, atr: levels.atr, resistanceCandidates: levels.above.map(pick), supportCandidates: levels.below.map(pick),
    swingLowBelow: levels.swingLowBelow, swingHighAbove: levels.swingHighAbove || null, pivot: levels.pivot, contractionLow: levels.contractionLow, base: levels.base,
    note: '관찰할 가격대이며 지지·저항 보장이나 매매 가격 제안이 아님' };
}

/** The 52-week (or shorter) intraday range with the session that set each end. */
export function rangeWithDates(analysis) {
  if (!analysis?.available) return null;
  const bars = analysis.bars;
  const range = rangeExtremesOf(bars.map((bar) => bar.high), bars.map((bar) => bar.low));
  if (!range) return null;
  return { label: analysis.rangeLabel, high: { price: range.high, time: bars[range.highIndex]?.time || null }, low: { price: range.low, time: bars[range.lowIndex]?.time || null } };
}

/**
 * The setup coach: life-cycle stage, pre-breakout checklist, weekly/daily agreement and this stock's past breakouts.
 * `regime` is readMarketRegime's result, `earnings` buildEarningsSchedule's (null for a Korean listing).
 */
export function setupCoachRead(symbol, analysis, { regime = null, earnings = null } = {}) {
  if (!analysis?.available) return null;
  const facts = setupFacts(analysis);
  return { symbol, asOf: analysis.asOf, facts, lifecycle: setupLifecycle(analysis, facts), checklist: breakoutChecklist(analysis, { regime, earnings, facts }),
    alignment: timeframeAlignment(analysis), pastBreakouts: pastBreakoutsText(pastBreakouts(analysis)) };
}
