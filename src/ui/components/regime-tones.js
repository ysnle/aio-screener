// The tones the 시장 상태 face gives a change, pure so a unit case reads them without a DOM.
// 1. A factor whose state changed in five sessions: the chip says both states ("12/3 부담 → 지금 중립") and is coloured by
//    whether the state now is better or worse than then, never by an arrow alone (12/11 review C-01: "↑ 12/3 부담" in green
//    printed the state it left, read as "went up to 부담").
// 2. The rebound's stage bar: a stage met while the rally holds is the favourable tone; once the follow-through's gain is
//    given back (rally-stages.js `eroded`) or the rebound failed (rebound-track.js `fail.met`), the stages met stay drawn as
//    reached in a neutral tone and the stage that gave way takes the warning tone with its word (C-02).
import { STATE_LABELS } from '../../domain/shared/market-vocabulary.js';
import { FOLLOW_THROUGH_WORDS } from '../../domain/content/rebound-words.js';

// unknown has no rank: a change into or out of 확인 불가 is neither better nor worse.
const STATE_RANK = Object.freeze({ favorable: 2, neutral: 1, burden: 0 });

/**
 * The chip of a factor whose state changed since `then` (M/D), or null when it did not.
 * @returns {{ text: string, tone: 'better'|'worse'|'neutral', title: string } | null}
 */
export function stateChangeChip(prevState, nowState, then) {
  if (!prevState || !nowState || prevState === nowState) return null;
  const was = STATE_LABELS[prevState] || prevState, now = STATE_LABELS[nowState] || nowState;
  const a = STATE_RANK[prevState], b = STATE_RANK[nowState];
  const tone = a == null || b == null ? 'neutral' : b > a ? 'better' : 'worse';
  const word = tone === 'better' ? '나아짐' : tone === 'worse' ? '나빠짐' : '';
  return { text: `${then} ${was} → 지금 ${now}`, tone, title: `5거래일 전(${then}) ${was} → 지금 ${now}${word ? `, ${word}` : ''}` };
}

/**
 * Each stage's tone on the bar: 'met' (reached, the rally holds), 'held' (reached, but the rally gave way), 'broke' (the stage
 * that gave way; `word` says how), 'unmet' or 'unknown'. `failed`: the tracked rebound closed under its low.
 * @returns {Array<{ id: string, tone: string, word: string }>}
 */
export function stageTones(ladder, { failed = false } = {}) {
  const stages = ladder?.stages || [];
  const gaveWay = failed || !!ladder?.eroded;
  // The stage that gave way: the ladder's position (the follow-through that gave its gain back); a failed rebound that is
  // back at 하락 failed its 랠리 시도.
  const broke = !gaveWay ? null : ladder?.at && (ladder.at !== 'decline' || !failed) ? ladder.at : 'attempt';
  const word = failed ? FOLLOW_THROUGH_WORDS.failed : FOLLOW_THROUGH_WORDS.eroded;
  return stages.map((row) => {
    if (row.id === broke) return { id: row.id, tone: 'broke', word };
    if (!row.known) return { id: row.id, tone: 'unknown', word: '' };
    if (!row.met) return { id: row.id, tone: 'unmet', word: '' };
    return { id: row.id, tone: gaveWay ? 'held' : 'met', word: '' };
  });
}
