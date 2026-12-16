// 테마와 섹터 › 한국's head: the US semiconductor session read from the Korean theme list's seat — whether the stages under
// it already carry that session. The session pair itself (미국 반도체 → 코스피, foreign flows) is 시장 상태 › 한국's
// (korea-session-link.js); this view says its own angle of the same fact and links there, so no sentence is printed on
// both views. Fixed words; every figure is a claim. The head lines stay within HEAD_MAX_CHARS (content/head-sentence.js)
// for a two-digit move and two-digit dates.
import { claim, say, NOTHING } from '../shared/claim.js';
import { shortDate } from '../content/date-labels.js';
import { krDayName, nextKrSession } from '../market/korea/korea-session-link.js';

const semisClaim = (us) => claim({ subject: 'sox', measure: 'change1d', asOf: us.date, figures: [{ value: us.move, unit: 'pct', basis: 'change1d', label: '반도체(SOX)' }] });

export const KOREA_THEME_TIE_WORDS = Object.freeze({
  pending: '한국 테마 단계는 {usDay} 미국 반도체 {m}를 아직 담지 않았습니다.',
  pendingNext: '{nd} 장에서 반도체 테마부터 단계가 바뀌는지 볼 차례입니다.',
  delayed: '한국 테마는 {last} 종가 기준으로 {krDay} 장을 아직 반영하지 않았습니다.',
  reflected: '한국 테마는 {usDay} 미국 반도체 {m}를 {krDay} 장에 담았습니다.'
});

/**
 * The head lines from koreaSessionLink's result: [{ id, label, said }] — pending: what the stages do not carry yet and the
 * Korean session that first trades on it; reflected: the US session the stages already carry. [] without the link.
 */
export function koreaThemeTie(link, themeClose = null) {
  if (!link?.us || !link?.kr || !Number.isFinite(link.us.move)) return [];
  const W = KOREA_THEME_TIE_WORDS;
  const slots = { usDay: shortDate(link.us.date), krDay: shortDate(link.kr.date), m: semisClaim(link.us) };
  if (themeClose === '') return [];
  if (themeClose && themeClose < link.kr.date) {
    return [{ id: 'korea-theme-delayed', label: '', said: say(W.delayed, { last: shortDate(themeClose), krDay: slots.krDay }) }];
  }
  if (link.state !== 'pending') return [{ id: 'korea-theme-reflected', label: '', said: say(W.reflected, slots) }];
  const next = nextKrSession(link.kr.date);
  return [
    { id: 'korea-theme-pending', label: '', said: say(W.pending, slots) },
    next ? { id: 'korea-theme-next', label: '', said: say(W.pendingNext, { nd: krDayName(next) }) } : null
  ].filter((line) => line && line.said !== NOTHING && line.said.text);
}
