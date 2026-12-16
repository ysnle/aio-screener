// The one extracted fact a news card carries, joined from facts the pipeline already extracted — never read off the
// headline. Sources, first match wins:
//   1. the company's own release brief (event-briefs.json) for an issuer the card names, published within a day and a
//      half of the article — 수치 when the brief kept figures, 보도 when it kept only its headline;
//   2. the earnings calendar's estimate/actual line the page matched to the headline — 수치;
//   3. the moves the market-day ledger links the article to by subject or member, or the stock move of the one issuer
//      the card names (news-story-link.js) — 수치;
//   4. the issuer's next report inside the next ten US sessions (earnings-calendar.json) — 일정.
// No join, no line.
import { faceUnits } from '../content/face-terms.js';
import { newsStoryLinks } from '../briefing/news-story-link.js';
import { koreanReleaseText, latestBriefFor, provisionalWaiting, reportReaction } from '../briefing/event-briefs.js';
import { resultSaid } from '../briefing/reaction-read.js';
import { reactionSaid } from '../briefing/earnings-summary.js';
import { stockReportMeaning } from '../entity/stock-report-tie.js';
import { kstMinute } from '../content/kst-stamp.js';
import { LEADER_EARNINGS_SESSIONS } from '../briefing/leader-earnings.js';
import { nextEarningsFor, whenText } from '../fundamental/earnings-schedule.js';
import { shortDate } from '../content/date-labels.js';

export const ARTICLE_FACT_KINDS = Object.freeze({ report: '보도', figure: '수치', schedule: '일정' });
const HOUR = 3600000;
const BRIEF_REACH_MS = 36 * HOUR;

const publishedMs = (item) => Date.parse(item?.pubDate || item?.publishedAt || item?.eventTime || '') || null;

/**
 * `(item, { issuers, earningsText }) => { kind, text, source } | null` over one set of published artifacts.
 * `issuers` are the card's resolved symbols; `earningsText` is the calendar line the page already matched to the title.
 */
function reportFact(brief, afterHours) {
  const reaction = reactionSaid(brief, afterHours).text;
  const r = reportReaction(brief.reaction || null, afterHours, brief.symbol, { reportDay: String(brief.eventDate || '').slice(0, 10) });
  const at = reaction && r?.basis === 'latest-trade' ? kstMinute(r.extendedAt) : '';
  const meaning = String(stockReportMeaning(brief, { afterHours, withReaction: false })?.text || '').replace(/\.$/, '');
  const text = [reaction ? `${reaction}${at ? `, ${at} 체결` : ''}` : '', meaning].filter(Boolean).join(' · ');
  return { text, summary: resultSaid(brief).text || meaning || text };
}

export function articleFactReader({ day = null, briefs = null, calendar = null, afterHours = null, nowMs = Date.now() } = {}) {
  const movesOf = newsStoryLinks(day);
  return (item, { issuers = [], earningsText = '' } = {}) => {
    if (!item) return null;
    const symbols = [...new Set((Array.isArray(issuers) ? issuers : []).map((symbol) => String(symbol || '').trim().toUpperCase()).filter((symbol) => /^[A-Z0-9][A-Z0-9.^=-]{0,11}$/.test(symbol)))];
    const at = publishedMs(item);
    if (briefs && at) {
      for (const symbol of symbols) {
        // The latest brief published before the article's next day and at most a day and a half before it.
        const brief = latestBriefFor(briefs, symbol, { nowMs: Math.min(nowMs, at + BRIEF_REACH_MS - HOUR), days: (2 * BRIEF_REACH_MS) / (24 * HOUR) });
        const published = Date.parse(brief?.publishedAt || brief?.eventDate || '');
        if (!brief?.headline || provisionalWaiting(brief) || !Number.isFinite(published) || Math.abs(published - at) > BRIEF_REACH_MS) continue;
        // A report reads as the price's answer (event-briefs.js reportReaction, with a latest trade's time) and the result in
        // the words 종목 uses (stock-report-tie.js stockReportMeaning), never the release's own headline.
        const report = brief.kind === 'earnings' ? reportFact(brief, afterHours) : '';
        if (report?.text) return { kind: ARTICLE_FACT_KINDS.figure, ...report, source: 'brief' };
        const kind = Array.isArray(brief.figures) && brief.figures.length ? ARTICLE_FACT_KINDS.figure : ARTICLE_FACT_KINDS.report;
        return { kind, text: koreanReleaseText(brief.headline), source: 'brief' };
      }
    }
    if (earningsText) return { kind: ARTICLE_FACT_KINDS.figure, text: String(earningsText), source: 'earnings' };
    const tie = movesOf(item, { issuers: symbols });
    if (tie?.moves?.length) {
      // The moves are a session's closes, the article may be a day later: the line carries the session when the moves share one.
      const sessions = [...new Set(tie.moves.map((move) => move.said.claims?.[0]?.asOf).filter(Boolean))];
      // One shared session leads the line; moves of different sessions (a US close and the Korean one after it) each carry theirs.
      const when = sessions.length === 1 ? `${shortDate(sessions[0])} ` : '';
      const dated = (move) => (sessions.length > 1 && move.said.claims?.[0]?.asOf ? `${shortDate(move.said.claims[0].asOf)} ${move.said.text}` : move.said.text);
      return { kind: ARTICLE_FACT_KINDS.figure, text: `관련 움직임 ${when}${tie.moves.map(dated).map(faceUnits).join(' · ')}`, source: 'ledger' };
    }
    if (calendar) {
      for (const symbol of symbols) {
        const next = nextEarningsFor(calendar, symbol, { nowMs, sessions: LEADER_EARNINGS_SESSIONS });
        if (next) return { kind: ARTICLE_FACT_KINDS.schedule, text: `${symbol} 실적 발표 ${whenText(next)}`, source: 'calendar' };
      }
    }
    return null;
  };
}
