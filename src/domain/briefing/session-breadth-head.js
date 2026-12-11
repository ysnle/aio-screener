// 브리핑's head when the day narrative has none of its own: the session's direction with how widely it ran — the share of
// tracked stocks that moved the session's way (history.json advanceRatio) and the US sector ETFs (sector-moves.js) — in
// words, no figure (the chips beside the head carry them). The size word is the S&P 500's own graded word (briefing-report.js
// dayWord: '큰 폭' only when the move grades large on its own recent volatility). 12/10: "S&P 500 기준 하락이었습니다." for a
// -2.9% day with 6% of stocks up and no sector up. Pure.
import { shortDate } from '../content/date-labels.js';
import { withAndParticle, withSubjectParticle } from '../content/korean-particle.js';

/** Share of stocks on the session's side for "거의 모든 종목" and for "종목 대부분". */
export const BREADTH_WORDS = Object.freeze({ nearlyAll: 0.9, most: 2 / 3 });
/** Fewer current sector rows than this and the sector count says nothing (sector-moves.js shows its line from six). */
export const SECTOR_MIN_ROWS = 6;

/**
 * `direction`: 'up' | 'down'; `word`: the S&P 500's day word (dayWord); `advanceRatio`: 0-1, the session's share up;
 * `sectors`: { count, up } of the same session. Returns the sentence, or '' when neither breadth reading holds.
 */
export function breadthHead({ asOf, direction, word = '', advanceRatio = null, sectors = null } = {}) {
  if (!asOf || !['up', 'down'].includes(direction)) return '';
  const down = direction === 'down';
  const share = Number.isFinite(advanceRatio) ? (down ? 1 - advanceRatio : advanceRatio) : null;
  const stocks = share == null ? '' : share >= BREADTH_WORDS.nearlyAll ? '거의 모든 종목' : share >= BREADTH_WORDS.most ? '종목 대부분' : '';
  const allSectors = sectors && sectors.count >= SECTOR_MIN_ROWS && (down ? sectors.up === 0 : sectors.up === sectors.count) ? '모든 섹터' : '';
  if (!stocks && !allSectors) return '';
  const who = stocks && allSectors ? `${withAndParticle(allSectors)} ${withSubjectParticle(stocks)}` : withSubjectParticle(stocks || allSectors);
  const large = /^큰 폭/.test(String(word || ''));
  const verb = down ? (large ? '크게 내렸습니다' : '내렸습니다') : (large ? '크게 올랐습니다' : '올랐습니다');
  return `${shortDate(asOf)} 미국 정규장은 ${who} 함께 ${verb}.`;
}
