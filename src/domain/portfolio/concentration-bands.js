// ADR-0003 S4: the concentration bands every portfolio surface states (점검 card, criteria list, exposure panel, sector
// card), on RULES.portfolio. One holding and one sector are read here; a screen receives the band word and the basis
// text, never the number. Kept apart from concentration.js (the boot-time penalty ladder) so the boot set does not carry
// the band sentences the 포트폴리오 route alone renders.
import { RULES } from '../rules/thresholds.js';
import { readNumber as finite } from '../shared/number.js';
import { holdingTiersOver } from './concentration.js';

const BANDS = RULES.portfolio;
const [REFERENCE_PCT, SECOND_PCT, ATTENTION_PCT] = BANDS.holdingPct;

export const HOLDING_BAND_BASIS = `${REFERENCE_PCT}~${ATTENTION_PCT}% 참고, ${ATTENTION_PCT}% 초과 주의`;
export const SECTOR_BAND_NOTE = `내부 구간 ${BANDS.sectorOver}% 초과`;
export const HOLDING_LINE_PCT = ATTENTION_PCT;
export const HOLDING_REFERENCE_PCT = REFERENCE_PCT;
export const SECTOR_LINE_PCT = BANDS.sectorOver;
// The effective number of holdings (1 / Σw²) of a book held in equal parts at the first holding tier: 10% each is 10.
export const EFFECTIVE_N_LINE = 100 / REFERENCE_PCT;

/** One holding's share (percent of the invested part): 'attention' above the line, 'info' above the first tier, else 'ok'. */
export function holdingBand(pct) {
  const tiers = holdingTiersOver(pct);
  if (tiers == null) return null;
  return tiers >= 3 ? 'attention' : tiers >= 1 ? 'info' : 'ok';
}

/** The tier sentence for a single-holding share (strictly above each tier, as the 점검 card has always said it); null without a share. */
export function holdingTierText(input) {
  const tiers = holdingTiersOver(input);
  if (tiers == null) return null;
  return TIER_TEXT[Math.min(tiers, TIER_TEXT.length - 1)];
}
// Indexed by the number of tiers passed (holdingTiersOver).
const TIER_TEXT = Object.freeze([
  `가장 큰 종목도 투자금의 ${REFERENCE_PCT}% 이하입니다.`,
  `한 종목이 ${REFERENCE_PCT}%를 넘습니다(참고 구간).`,
  `한 종목이 ${SECOND_PCT}%를 넘습니다(참고 구간).`,
  `한 종목이 투자금의 ${ATTENTION_PCT}%를 넘습니다 — 이 종목 하나의 급락이 계좌 전체를 좌우할 수 있는 수준입니다.`
]);

/** One sector's share (percent): 'over' the line, 'near' it, or 'within'. */
export function sectorBand(pct) {
  const value = finite(pct);
  if (value == null) return null;
  return value > BANDS.sectorOver ? 'over' : value > BANDS.sectorNear ? 'near' : 'within';
}
