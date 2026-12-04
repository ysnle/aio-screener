// One judgement of a session's shape and participation, read by 오늘's session line (session-read.js) and each screen's
// story tie (screen-tie.js). The shape is the leaders (Nasdaq-100) against the equal weight on RULES.sessionRead's lines;
// participation is whether the move was carried by at least half of the members. 11/30: Nasdaq-100 up, equal weight
// -0.3%, 38% of members up — 오늘 said "상승이 주도주에 몰린 날" while 시장 폭 said "상승을 받치는 종목이 넓습니다".
import { RULES } from '../../rules/thresholds.js';
import { buildCloseSeries } from '../session/close-series.js';
import { readNumber } from '../../shared/number.js';

const R = RULES.sessionRead;
// Half the members: under it on an up day (over it on a down day) the move was not the market's.
export const PARTICIPATION_HALF = 0.5;

/** @returns {'leaders-down'|'leaders-up'|'leaders-more-down'|'leaders-more-up'|'broad-down'|'broad-up'|null} */
export function sessionShape(lead, rest) {
  if (!Number.isFinite(lead) || !Number.isFinite(rest) || Math.abs(lead) < R.movePct) return null;
  const side = lead < 0 ? 'down' : 'up';
  if (lead * rest <= 0) return `leaders-${side}`;
  if (Math.abs(lead) - Math.abs(rest) >= R.leadGapPp) return `leaders-more-${side}`;
  return `broad-${side}`;
}

/** The share of members that rose in the `asOf` session (history.json advanceRatio, 0-1), or null without that session's. */
export function sessionAdvanceRatio(history, asOf) {
  const point = asOf ? buildCloseSeries(history, 'advanceRatio', { through: asOf }).at(-1) : null;
  return point?.date === asOf ? readNumber(point.value) : null;
}

/**
 * 'narrow' when fewer than half of the members moved with the session (advance ratio, 0-1), 'broad' otherwise; without the
 * ratio, the equal weight's sign decides (a leaders-only shape is narrow). null without a shape.
 */
export function sessionParticipation(shape, advanceRatio = null) {
  if (!shape) return null;
  const up = shape.endsWith('-up');
  if (Number.isFinite(advanceRatio)) return (up ? advanceRatio < PARTICIPATION_HALF : advanceRatio > PARTICIPATION_HALF) ? 'narrow' : 'broad';
  return shape === 'leaders-up' || shape === 'leaders-down' ? 'narrow' : 'broad';
}
