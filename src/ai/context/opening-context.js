// The opening read (market-story.js buildMarketOpening) as the chat's context block: the screen's fact lines, led by a
// line naming the newer session when a leader index is still held at its previous close (`pendingSession`), so the chat
// does not read the session before as the latest one.
import { openingFactLines } from '../../domain/market/story/market-story.js';
import { shortDate } from '../../domain/content/date-labels.js';

export function openingContextLines(opening) {
  const lines = openingFactLines(opening);
  if (!lines.length || !opening.pendingSession) return lines;
  return [`최근 세션 ${shortDate(opening.pendingSession)}의 주도 지수(나스닥 100·S&P 500) 종가가 아직 다 들어오지 않았다 — 아래 줄은 ${shortDate(opening.asOf)} 종가 기준이며 ${shortDate(opening.pendingSession)} 움직임이 아니다.`, ...lines];
}

/** The block the chat's screen basis carries every turn ('' without an opening). */
export function openingContextBlock(opening) {
  const lines = openingContextLines(opening);
  return lines.length ? `시장 이야기 (화면 머리말과 같은 사실 — 진단 상태어는 바꾸지 말 것):\n${lines.map((line) => `- ${line}`).join('\n')}` : '';
}
