// 뉴스 › 주요's lede under its head (the head is the day narrative's news clause, story-tie.js): what the session's reports
// gave as the reason of the index move, and the next dated item to watch. The reason is the news screen's own angle — a
// wire headline about the whole market ("미국 주가, 인플레이션과 엔비디아, AI 자금 조달 우려로 하락하다"), its cause clause
// quoted, never a cause the screen guesses. 브리핑 owns the schedule, so the next item is one line with a link there.
import { say, NOTHING } from '../shared/claim.js';
import { withObjectParticle } from '../content/korean-particle.js';
import { factWhen } from '../briefing/schedule.js';

// A headline about the whole US market: its subject is the market, then "<cause>(으)로 <move>".
const INDEX_HEADLINE = /^(?:미국|뉴욕|美|월가)?\s*(?:주가|증시|주식|주식시장|주요 지수)\s*[,:]?\s*(.+?)\s*(?:으로|로)\s*(하락|상승|급락|급등|약세|강세|미끄러|떨어|올라|내려)/;
const DOWN_WORDS = /하락|급락|약세|미끄러|떨어|내려/;
const RANKED = Object.freeze(['lead', 'major']);
const CAUSE_MAX = 30;

/**
 * The reported reason of the session's index move: { cause, down, title } from the highest-scored market headline of the
 * session whose Korean title has the cause clause, or null. `asOf`: the US session day.
 */
export function reportedIndexCause(day, asOf) {
  const headlines = (Array.isArray(day?.facts) ? day.facts : []).filter((fact) => fact?.kind === 'headline' && fact.date >= asOf && fact.titleKo)
    .sort((a, b) => Number(b.score || 0) - Number(a.score || 0));
  for (const fact of headlines) {
    const m = String(fact.titleKo).trim().match(INDEX_HEADLINE);
    const cause = m?.[1]?.replace(/[,\s]+$/, '').trim();
    if (cause && cause.length >= 4 && cause.length <= CAUSE_MAX) return { cause, down: DOWN_WORDS.test(m[2]), title: fact.titleKo };
  }
  return null;
}

// A US-dated item is past once its US day has ended (day-narrative.js nextOf, the same line).
const pastMs = (date) => Date.parse(`${date}T23:59:59-05:00`);
/** The next dated item after the session: the first lead or major one, else the first of any rank. null without one. */
export function newsNextItem(day, asOf, nowMs) {
  const open = (Array.isArray(day?.facts) ? day.facts : []).filter((fact) => fact?.kind === 'upcoming' && fact.label && fact.date > asOf && !(pastMs(fact.date) < nowMs))
    .sort((a, b) => a.date.localeCompare(b.date) || Number(b.materiality || 0) - Number(a.materiality || 0));
  return open.find((fact) => RANKED.includes(fact.rank)) || open[0] || null;
}
const itemName = (fact) => (fact.event === 'earnings' ? `${fact.label} 실적` : fact.label);

/** The lede lines: [{ id, label, said }] — the reported reason, then the next item. Each absent without its input. */
export function newsHeadLines(day, { nowMs = Date.now() } = {}) {
  const asOf = day?.sessions?.us;
  if (!asOf) return [];
  const reason = reportedIndexCause(day, asOf);
  const next = newsNextItem(day, asOf, nowMs);
  // An earnings time reads "한국 12/15(화) 아침"; the line drops the country word the other 다음 lines do not carry.
  const when = next ? factWhen(next).replace(/^한국\s+/, '') : '';
  return [
    reason ? { id: 'news-why', label: '', said: say(`보도는 지수 ${reason.down ? '하락' : '상승'} 이유로 ${withObjectParticle(reason.cause)} 꼽았습니다.`) } : null,
    next ? { id: 'news-next', label: '', said: say(`다음 확인은 ${when ? `${when} ` : ''}${itemName(next)}입니다.`), fact: next } : null
  ].filter((line) => line && line.said !== NOTHING && line.said.text);
}
