// One owner for (a) the Fed path the 2-year prices against the policy rate and (b) the 10-year's
// direction over a named span of sessions. The same Friday read "금리 경로는 인상 쪽" (매크로 head), "연준이 인하 속도를 어떻게
// 말하느냐" (발표 head), "금리는 올랐지만" (시장 상태, window unnamed), "20거래일 +0.18%p 중립" (금리와 환율) and "10년 금리는
// 큰 방향이 없습니다" (매크로) while the 10-year fell 6bp that day. Every sentence below names its window or its date, and
// the release stakes follow the priced path (a hike lean asks how far the Fed goes, a cut lean how fast).
import { policyPathOf } from '../market/story/cross-market.js';
import { seriesOf } from './macro-read.js';
import { MARKET_WINDOWS, closeChange } from '../market/session/market-windows.js';
import { RULES } from '../rules/thresholds.js';
import { signedText } from '../shared/number.js';
import { shortDate } from '../content/date-labels.js';

/**
 * The 2-year against the target midpoint on the 2-year's own last date: { lean: 'hike'|'hold'|'cut', date, gapPp, said, side }
 * — "2년물(12/3)은 기준금리 중간값보다 0.99%p 높아 추가 인상 쪽을 반영합니다". null without both.
 */
export function fedPathRead(macroHistory) {
  const two = seriesOf(macroHistory, 'dgs2').at(-1);
  const path = two ? policyPathOf(macroHistory, two.date) : null;
  if (!path?.now) return null;
  const gapPp = path.now.gapBp / 100;
  const side = path.lean === 'hike' ? '추가 인상 쪽' : path.lean === 'cut' ? '인하 쪽' : '동결 부근';
  const where = path.lean === 'hold' ? '기준금리 중간값 부근이라' : `기준금리 중간값보다 ${Math.abs(gapPp).toFixed(2)}%p ${gapPp > 0 ? '높아' : '낮아'}`;
  return { lean: path.lean, date: path.now.date, gapPp, side, said: `2년물(${shortDate(path.now.date)})은 ${where} ${side}을 반영합니다` };
}

/** What a scheduled release decides, by the priced path: the stakes clause of a "다음 갈림길" sentence. */
export function releaseStakes(id, lean = 'hold') {
  const key = id === 'us-fed-rate' ? 'us-fomc' : id;
  const hiking = lean === 'hike';
  const prices = hiking ? '추가 인상 압력' : '인하 기대';
  if (key === 'us-fomc') return hiking ? '채권 시장이 추가 인상 쪽을 반영하고 있어, 연준이 인상을 더 이어 갈지를 어떻게 말하느냐가 금리 경로를 정하기 때문입니다.'
    : lean === 'cut' ? '채권 시장이 인하 쪽을 반영하고 있어, 연준이 인하 속도를 어떻게 말하느냐가 금리 경로를 정하기 때문입니다.'
      : '채권 시장이 동결 부근을 반영하고 있어, 연준이 다음 방향을 어떻게 말하느냐가 금리 경로를 정하기 때문입니다.';
  if (key === 'us-nfp') return `고용이 더 식으면 ${hiking ? '추가 인상 압력이 줄고' : '인하 기대가 커지고'}, 버티면 금리 부담이 이어지기 때문입니다.`;
  if (key === 'us-cpi' || key === 'us-pce') return `물가가 다시 오르면 ${hiking ? '추가 인상 압력이 커지고' : `${prices}가 줄고`}, 내려오면 금리 부담이 덜어지기 때문입니다.`;
  return '';
}

/**
 * The 10-year's move over a named window, from the shared close series: `sessions` 1 is '하루' (the last session), else
 * 'N거래일'. { window, sessions, bp, from, to, dir: 'up'|'down'|'flat', said } — "10년 금리 하루 -0.06%p(12/4)". The flat band
 * is the window's own line: RULES.rates.move20dBp over 20 sessions, scaled to √(sessions/20), at least 3bp.
 */
export function tenYearMove(history, sessions = MARKET_WINDOWS.rule, { through = null } = {}) {
  const change = closeChange(history, 'tnx', sessions, { through });
  if (!change) return null;
  const bp = (change.to.value - change.from.value) * 100;
  const line = Math.max(3, RULES.rates.move20dBp * Math.sqrt(sessions / 20));
  const dir = bp >= line ? 'up' : bp <= -line ? 'down' : 'flat';
  const window = sessions === 1 ? '하루' : `${sessions}거래일`;
  const move = signedText(bp / 100, 2, '%p');
  const word = dir === 'up' ? '올랐습니다' : dir === 'down' ? '내렸습니다' : '큰 방향이 없습니다';
  return { window, sessions, bp, from: change.from.date, to: change.to.date, dir, move,
    said: `10년 금리는 ${window}${sessions === 1 ? `(${shortDate(change.to.date)})` : `(${shortDate(change.from.date)}→${shortDate(change.to.date)})`} ${move}${dir === 'flat' ? '로 큰 방향이 없습니다' : `, ${word}`}` };
}
