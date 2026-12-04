// A held stock's move on the ledger's latest session (public-data/market-day.json stock-move facts, else the company-event
// fact of that session). The ledger keeps only the moves that stood out against the stock's own volatility and the days
// with a company event, so a holding with neither moved as usual and gets no "why" line. Pure: holdings arrive as listing symbols and nothing about them leaves this function.
import { marketOfSymbol } from '../market/session/session-time.js';
import { reportMoment } from '../briefing/event-briefs.js';

/**
 * @param {object|null} day market-day.v1
 * @param {string[]} symbols listing symbols (105560.KS, NVDA)
 * @returns {Map<string, {symbol:string, date:string, change:number, label:string}>} symbol → its move on the basis session
 */
export function holdingMoveFacts(day, symbols) {
  const moves = new Map();
  const facts = Array.isArray(day?.facts) ? day.facts : [];
  if (!facts.length || !Array.isArray(symbols) || !symbols.length) return moves;
  const wanted = new Set(symbols.map((symbol) => String(symbol || '').toUpperCase()).filter(Boolean));
  // A company event on the basis session (an earnings report, a deal) carries the day's move too: MRVL's report day moved
  // it +6% without the move standing out against its own volatility, and the row said nothing while the 종목 head named the
  // cause. A stock-move fact comes first; a company event fills in a holding without one.
  for (const kind of ['stock-move', 'company-event']) for (const fact of facts) {
    if (fact?.kind !== kind || !Number.isFinite(fact.change)) continue;
    const symbol = String(fact.subjects?.[0] || '').toUpperCase();
    if (!wanted.has(symbol) || moves.has(symbol)) continue;
    // The basis session is the ledger's own for the listing's market; an older fact is another session's move.
    const session = day.sessions?.[marketOfSymbol(symbol) === 'KR' ? 'kr' : 'us'];
    if (!session || fact.date !== session) continue;
    moves.set(symbol, { symbol, date: fact.date, change: fact.change, label: String(fact.label || '') });
  }
  return moves;
}

/**
 * The company's report after the close of `session` (an earnings brief of that day published after the close), or null.
 * A report after the close is no reason for that session's regular move (why-rows.js keeps the same order): its line is
 * its own, "장 마감 뒤 실적 · 시간외 +0.6%", and a headline published after the close beside it is about the report.
 */
export function afterCloseReport(briefs, symbol, session, { calendar = null } = {}) {
  const sym = String(symbol || '').toUpperCase();
  const brief = (Array.isArray(briefs?.briefs) ? briefs.briefs : []).find((row) => row?.kind === 'earnings' && row.symbol === sym && String(row.eventDate || '').slice(0, 10) === session);
  return brief && reportMoment(brief, calendar) === 'amc' ? brief : null;
}

/** The report shown as the reason for a holding's move: none when it was published after a close the company reported after. */
export const holdingReason = (hit, afterClose) => (hit && !(hit.recap && afterClose) ? hit : null);
