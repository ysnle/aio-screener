// 뉴스 › 주요's lede under its head (the head is the day narrative's news clause, story-tie.js): what the session's reports
// gave as the reason of the index move, and the next dated item to watch. The reason has one owner, the day ledger
// (newsReasonSaid); only a session the ledger names no cause for quotes a wire headline's cause clause ("미국 주가,
// 인플레이션과 엔비디아, AI 자금 조달 우려로 하락하다"), said as the headline's. 브리핑 owns the schedule, so the next item is
// one line with a link there.
import { say, NOTHING } from '../shared/claim.js';
import { withObjectParticle } from '../content/korean-particle.js';
import { factWhen, nextCheckFact } from '../briefing/schedule.js';
import { sessionIndexCause } from '../market/day/cause-topics.js';

// A headline about one market subject: the subject, then "<cause>(으)로 <move>" or "<cause>에 <move>". The whole US market
// is the index subject; another asset's own words name it (asset-day lines: "유가, 이란 … 퇴진으로 하락"). A rise is said
// with its own verbs too (반등·랠리): 12/11 "미국 증시, 유가 급락에 반등" gave no reason because only falls and "(으)로" read.
const MOVE_WORDS = '하락|상승|급락|급등|약세|강세|반등|반락|랠리|미끄러|떨어|올라|내려';
const headlineRe = (subject) => new RegExp(`^(?:${subject})\\s*[,:]?\\s*(.+?)\\s*(?:으로|로|에)\\s*(${MOVE_WORDS})`);
const INDEX_SUBJECT = '(?:미국|뉴욕|美|월가)?\\s*(?:주가|증시|주식 시장|주식시장|주식|주요 지수)(?:\\s*오늘)?';
export const HEADLINE_SUBJECTS = Object.freeze({
  index: INDEX_SUBJECT, wti: '(?:국제\\s*)?(?:유가|원유)', gold: '(?:국제\\s*)?(?:금값|금 가격|금(?=[\\s,:]))', btc: '비트코인', tlt: '(?:미\\s*)?(?:국채|장기채)', kospi: '코스피'
});
const DOWN_WORDS = /하락|급락|약세|미끄러|떨어|내려|반락/;
const CAUSE_MAX = 30;

/**
 * The reported reason of one subject's move on the session: { cause, down, title } from the highest-scored headline of
 * the session whose Korean title has the cause clause, or null. `subject`: a HEADLINE_SUBJECTS key; `change`: when given,
 * a headline pointing the other way is not this move's.
 */
export function reportedCause(day, asOf, { subject = 'index', change = null } = {}) {
  const re = headlineRe(HEADLINE_SUBJECTS[subject] || HEADLINE_SUBJECTS.index);
  const headlines = (Array.isArray(day?.facts) ? day.facts : []).filter((fact) => fact?.kind === 'headline' && fact.date >= asOf && fact.titleKo)
    .sort((a, b) => Number(b.score || 0) - Number(a.score || 0));
  for (const fact of headlines) {
    const m = String(fact.titleKo).trim().match(re);
    const cause = m?.[1]?.replace(/[,\s]+$/, '').trim();
    const down = DOWN_WORDS.test(m?.[2] || '');
    if (Number.isFinite(change) && change !== 0 && down !== change < 0) continue;
    if (cause && cause.length >= 4 && cause.length <= CAUSE_MAX) return { cause, down, title: fact.titleKo };
  }
  return null;
}

/** The reported reason of the session's index move (reportedCause on the whole US market). `asOf`: the US session day. */
export const reportedIndexCause = (day, asOf) => reportedCause(day, asOf, { subject: 'index' });

/** "기사 제목은 하락 이유로 …을 꼽았습니다.": a reported reason said as the headlines', never as the day's cause. */
export const reportedCauseSaid = (reason, titles = '지수 기사 제목') => (reason ? say(`${titles}은 ${reason.down ? '하락' : '상승'} 이유로 ${withObjectParticle(reason.cause)} 꼽았습니다.`) : NOTHING);

/** The next dated item after the session: the one '다음 확인' selector (schedule.js nextCheckFact). null without one. */
export function newsNextItem(day, asOf, nowMs, events) { return nextCheckFact(day, asOf, nowMs, events); }
const itemName = (fact) => (fact.event === 'earnings' ? `${fact.label} 실적` : fact.label);

/**
 * The reason line: the day ledger's index cause when the session has one (cause-topics.js sessionIndexCause, the cause
 * 오늘, 브리핑, 종목 and 한국 print — A-01: 뉴스 alone said "인플레이션과 엔비디아, AI 자금 조달 우려" from one wire title), else
 * the cause clause of the top market headline, said as a headline count, not as the day's cause.
 */
export function newsReasonSaid(day, asOf) {
  const ledger = sessionIndexCause(day, asOf);
  if (ledger) return say(`보도가 꼽은 지수 ${ledger.change < 0 ? '하락' : '상승'} 이유는 ${ledger.word}입니다.`);
  const reported = reportedCauseSaid(reportedIndexCause(day, asOf));
  return reported.text ? say(reported.text + ' 기사 제목만으로는 지수에 미친 영향을 가늠하기 어렵습니다.') : NOTHING;
}

/** The lede lines: [{ id, label, said }] — the reported reason, then the next item. Each absent without its input. */
export function newsHeadLines(day, { events, nowMs = Date.now() } = {}) {
  const asOf = day?.sessions?.us;
  if (!asOf) return [];
  const reason = newsReasonSaid(day, asOf);
  const coverageOnly = !reason.text && Array.isArray(day.facts) && day.facts.some(fact => fact?.kind === 'headline' && fact.date === asOf);
  const meaning = coverageOnly ? say('보도 빈도만으로는 지수 등락에 미친 영향을 판단하기 어렵습니다.') : reason;
  const next = newsNextItem(day, asOf, nowMs, events);
  // An earnings time reads "한국 12/15(화) 아침"; the line drops the country word the other 다음 lines do not carry.
  const when = next ? factWhen(next).replace(/^한국\s+/, '') : '';
  return [
    meaning.text ? { id: 'news-why', label: '', said: meaning } : null,
    next ? { id: 'news-next', label: '', said: say(`다음 확인은 ${when ? `${when} ` : ''}${itemName(next)}입니다.`), fact: next } : null
  ].filter((line) => line && line.said !== NOTHING && line.said.text);
}
