// The quarters the research channels relay (telegram-digest.json `signals`, kind 'earnings') as 뉴스 › 발표's 시장 신호
// rows, and the tally the card's sentence prints. 12/11: the card read "실적은 예상 상회 7곳, 하회 0곳" while 발표's own
// summaries above it, read from the filings, put Costco, Adobe and Lululemon below the estimate. Two rules:
//   - one owner per report: a quarter a checked brief (event-briefs.json) already summarises is that brief's, so the
//     channel rows and their tally leave it out (발표 prints it, from the filing);
//   - the tally is counted from the rows' own verdicts, one class per row: 상회 (a beat, no miss), 하회 (a miss, no beat),
//     엇갈림 (a beat and a miss), 부합 (neither). A mixed quarter is never counted as either side.
import { VERDICT } from './channel-lines.js';

const DAY_MS = 86400000;
// A channel post relays a quarter on its report day or the days after it (a Korean morning post on an after-close report).
const RELAY_DAYS = 4;

/** The one class of a quarter from its two sides ('beat' | 'miss' | 'inline' | null each). */
export function quarterClass(revenue, eps) {
  const sides = [revenue, eps];
  const beat = sides.includes('beat'), miss = sides.includes('miss');
  if (beat && miss) return 'mixed';
  if (beat) return 'beat';
  if (miss) return 'miss';
  return sides.includes('inline') ? 'inline' : null;
}

export const QUARTER_CLASS_WORD = Object.freeze({ beat: '상회', miss: '하회', mixed: '엇갈림', inline: '부합' });

/** True when `briefs` holds an earnings brief of `signal`'s ticker dated within the relay window before the post. */
export function hasCheckedBrief(signal, briefs) {
  const sym = String(signal?.ticker || '').toUpperCase();
  const at = Date.parse(`${String(signal?.date || '').slice(0, 10)}T00:00:00Z`);
  if (!sym || !Number.isFinite(at)) return false;
  return (Array.isArray(briefs?.briefs) ? briefs.briefs : []).some((brief) => {
    if (brief?.kind !== 'earnings' || String(brief.symbol || '').toUpperCase() !== sym) return false;
    const day = Date.parse(`${String(brief.eventDate || '').slice(0, 10)}T00:00:00Z`);
    return Number.isFinite(day) && at - day >= -DAY_MS && at - day <= RELAY_DAYS * DAY_MS;
  });
}

/**
 * The signals the channel card may print: every signal except an earnings quarter a checked brief owns. Other kinds pass
 * unchanged, so the card's target-price, release and retail rows are untouched.
 */
export function channelSignalsOwned(signals, briefs = null) {
  const list = Array.isArray(signals) ? signals : [];
  if (!briefs) return list;
  return list.filter((signal) => signal?.kind !== 'earnings' || !hasCheckedBrief(signal, briefs));
}

/** The earnings rows of `signals` (newest first) with their class, and the tally counted from those same rows. */
export function channelEarnings(signals) {
  const rows = (Array.isArray(signals) ? signals : []).filter((signal) => signal?.kind === 'earnings')
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    .map((signal) => ({ signal, cls: quarterClass(signal.revenue, signal.eps) }));
  const tally = { beat: 0, miss: 0, mixed: 0, inline: 0, total: rows.length };
  for (const row of rows) if (row.cls) tally[row.cls] += 1;
  return { rows, tally };
}

/** The tally clause: "실적은 예상 상회 3곳, 하회 1곳, 엇갈림 1곳" — 엇갈림 and 부합 only when some row is one. */
export function tallyClause(tally) {
  if (!tally?.total) return '';
  const parts = [`예상 상회 ${tally.beat}곳`, `하회 ${tally.miss}곳`, ...(tally.mixed ? [`엇갈림 ${tally.mixed}곳`] : []), ...(tally.inline ? [`부합 ${tally.inline}곳`] : [])];
  return `실적은 ${parts.join(', ')}`;
}

/** One row as the fold prints it: its two sides, the class only when the sides disagree. */
export function earningsRowText(signal) {
  const cls = quarterClass(signal?.revenue, signal?.eps);
  const name = `${signal?.ticker || signal?.name || ''}${signal?.ticker && signal?.name ? ` (${signal.name})` : ''}`;
  return `${name}, 매출 ${VERDICT[signal?.revenue] || '—'}, EPS ${VERDICT[signal?.eps] || '—'}${cls === 'mixed' ? ', 엇갈림' : ''}${signal?.guidance ? `, 가이던스 ${signal.guidance === 'raise' ? '상향' : '하향'}` : ''}`;
}
