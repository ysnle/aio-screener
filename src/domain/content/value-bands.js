// Typed bands: the word a face sentence puts beside a value is chosen from that value, never fixed in the template.
// 12/10 replay (review A-03): 시장 폭 said "종목 절반 이상이 함께 내린 날" with 94% of members down, the 시나리오 card asked
// "SOXX가 50일선 위를 지키는지" with SOXX 17.6% under it, and 가격 온도 said "가격이 1년 범위 위쪽이어도" at 48% of the range.
// Each word below is a function of the number it describes; a sentence takes the word from here and the number from a claim.
import { withSubjectParticle, withObjectParticle } from './korean-particle.js';

/**
 * A share of a group (0-100, %): 일부 · 절반 안팎 · 대부분 · 거의 전부. `min` is inclusive. A share is the members'
 * count, so the words speak of members ("종목 대부분"), not of a size.
 */
export const SHARE_BANDS = Object.freeze([
  Object.freeze({ id: 'nearlyAll', min: 95, word: '거의 전부', of: (noun) => `거의 모든 ${noun}` }),
  Object.freeze({ id: 'most', min: 65, word: '대부분', of: (noun) => `${noun} 대부분` }),
  Object.freeze({ id: 'half', min: 40, word: '절반 안팎', of: (noun) => `${noun} 절반 안팎` }),
  Object.freeze({ id: 'some', min: -Infinity, word: '일부', of: (noun) => `일부 ${noun}` })
]);

const finitePct = (pct) => (typeof pct === 'number' && Number.isFinite(pct) && pct >= 0 && pct <= 100 ? pct : null);

/** The band of a share (0-100), or null when the share is not a percentage. */
export function shareBand(pct) {
  const value = finitePct(pct);
  return value == null ? null : SHARE_BANDS.find((band) => value >= band.min);
}
/** The bare share word ("43%로 절반 안팎입니다"); '' without a share. */
export const shareWord = (pct) => shareBand(pct)?.word || '';
/** The members a share stands for, with no particle ("하락은 일부 종목에 몰렸습니다"); '' without a share. */
export const shareOf = (pct, noun = '종목') => shareBand(pct)?.of(noun) || '';
/** The same as a subject ("종목 대부분이 함께 내린 날입니다"); '' without a share. */
export const shareSubject = (pct, noun = '종목') => (shareBand(pct) ? withSubjectParticle(shareOf(pct, noun)) : '');

/** A rule's share threshold in words: 50 is 절반, any other line keeps its number ("구성 종목 절반 이상이 50일선 위"). */
export const thresholdShareWord = (pct) => (pct === 50 ? '절반' : `${pct}%`);

/**
 * Where a value sits against a line (a moving average, a prior low): 'above' at or over it, 'below' under it, null when
 * either is missing. The check a face asks of the line follows the side: a line that is held is watched for holding, a
 * line already lost for being taken back.
 */
export function lineSide(value, line) {
  return typeof value === 'number' && typeof line === 'number' && Number.isFinite(value) && Number.isFinite(line) && line > 0 ? (value >= line ? 'above' : 'below') : null;
}
export const LINE_WATCH_WORDS = Object.freeze({ above: '위를 지키는지', below: '되찾는지' });
/**
 * "SOXX가 50일선 위를 지키는지" above the line, "SOXX가 50일선을 되찾는지" under it; '' when the side is unknown, so a
 * check is never asked of a side the reader cannot see.
 */
export function lineWatch(subject, lineLabel, value, line) {
  const side = lineSide(value, line);
  if (!side) return '';
  return side === 'above' ? `${withSubjectParticle(subject)} ${lineLabel} ${LINE_WATCH_WORDS.above}` : `${withSubjectParticle(subject)} ${withObjectParticle(lineLabel)} ${LINE_WATCH_WORDS.below}`;
}

/**
 * A position in a range (0-100: (close − low) ÷ (high − low)): the bottom third 아래쪽, the top third 위쪽, between
 * 가운데쯤 — the thirds the 금리 axis already reads the 10-year's year range by ("수준은 1년 범위 상단 3분의 1").
 */
export const RANGE_BANDS = Object.freeze([
  Object.freeze({ id: 'upper', min: 200 / 3, word: '위쪽' }),
  Object.freeze({ id: 'middle', min: 100 / 3, word: '가운데쯤' }),
  Object.freeze({ id: 'lower', min: -Infinity, word: '아래쪽' })
]);
/** The band of a range position (0-100), or null. */
export function rangeBand(pct) {
  const value = finitePct(pct);
  return value == null ? null : RANGE_BANDS.find((band) => value >= band.min);
}
export const rangeWord = (pct) => rangeBand(pct)?.word || '';

/** A change against a dead zone: 'up' at or over +flat, 'down' at or under −flat, 'flat' inside; null without a value. */
export function moveBand(value, flat) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return value >= flat ? 'up' : value <= -flat ? 'down' : 'flat';
}

/**
 * The label that marks the app's own reading in a face sentence ("앱 판단: …"), so an interpretation is never read as a
 * reported fact (review A-05). The one owner: credit sentences (briefing/credit-reading.js), theme, fund-flow and
 * earnings-outlook readings all import it.
 */
export const APP_READING = '앱 판단';
