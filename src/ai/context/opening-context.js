// The opening read (market-story.js buildMarketOpening) as the chat's context block: the screen's fact lines, led by a
// line naming the newer session when a leader index is still held at its previous close (`pendingSession`), so the chat
// does not read the session before as the latest one.
import { OPENING_INDEXES, openingFacts } from '../../domain/market/story/market-story.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { signedText } from '../../domain/shared/number.js';

/** The opening's typed facts (market-story.js openingFacts), led by the pending-session line, which is 'open'. */
export function openingContextFacts(opening) {
  const facts = openingFacts(opening);
  if (!facts.length || !opening.pendingSession) return facts;
  return [{ kind: 'open', text: `최근 세션 ${shortDate(opening.pendingSession)}의 주도 지수(나스닥 100·S&P 500) 종가가 아직 다 들어오지 않았다 — 아래 줄은 ${shortDate(opening.asOf)} 종가 기준이며 ${shortDate(opening.pendingSession)} 움직임이 아니다.` }, ...facts];
}
export function openingContextLines(opening) {
  return openingContextFacts(opening).map((item) => item.text);
}

// The screens' headline indexes (OPENING_INDEXES: the 오늘, 브리핑 and 시장 상태 heads), each with its own session date. The
// chat's close rows also list the Nasdaq Composite and the SOXX fund; an answer about "어제 미국장, 오늘 한국장" named
// those (나스닥 종합 +1.45%, SOXX +2.86%) while every screen said 나스닥 100 +1.3% and SOX +2.7%.
const HEADLINE_IDS = Object.freeze(['sox', 'ndx', 'spx', 'kospi']);
export function headlineMovesBlock(opening) {
  if (!opening?.available) return '';
  const pieces = OPENING_INDEXES.filter((spec) => HEADLINE_IDS.includes(spec.id) && Number.isFinite(opening.rows?.[spec.id]?.moves?.[1]))
    .map((spec) => { const row = opening.rows[spec.id]; return `${spec.full || row.label} ${shortDate(row.asOf)} 종가 하루 ${signedText(row.moves[1], 1, '%')}`; });
  return pieces.length ? `화면 머리 지수(오늘·브리핑·시장 상태 머리와 같은 지수·값·날짜, 시장마다 자기 종가 날짜): ${pieces.join(', ')}. 미국장·한국장의 하루 움직임은 이 지수와 값으로 말한다. 나스닥 종합·SOXX·러셀 2000·다우 같은 다른 지수는 덧붙일 때만 이름과 날짜를 밝혀 쓴다.` : '';
}

// The block the chat carries every turn is the 흐름 block (market-flow.js buildMarketFlow): these lines, grouped.
