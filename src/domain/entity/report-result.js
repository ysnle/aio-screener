// The result against the estimate in the one wording every screen and the chat print (resultPlain). Split from
// stock-report-tie.js so 오늘's "왜" rows read the wording without the report lookups (event briefs, consensus quarter,
// calendar), which load with the stock screens. stock-report-tie.js re-exports it. Pure.
import { claim } from '../shared/claim.js';
import { resultVerdict, surpriseSide, printsPct } from '../briefing/reaction-read.js';

export const pctClaim = (subject, measure, value, asOf, label) => claim({ subject, measure, asOf, figures: [{ value, unit: 'pct', basis: measure, label }] });
export const subjectOf = (report) => `stock:${String(report?.symbol || '').toUpperCase()}`;
export const dayOf = (report) => String(report?.eventDate || '').slice(0, 10);

/** Each side's surprise %: a brief's on the briefing's basis (reaction-read.js resultVerdict), a calendar report's own. */
export function sidesOf(report) {
  const pcts = report?.kind === 'calendar' ? { revenuePct: report.revenuePct, epsPct: report.epsPct }
    : resultVerdict(report?.figures || [], { provisional: report?.status === 'provisional' });
  return [['매출', '이', pcts.revenuePct, 'revenueSurprise', 'revenue'], ['EPS', '가', pcts.epsPct, 'epsSurprise', 'eps_diluted']]
    .filter(([, , pct]) => pct != null).map(([label, particle, pct, measure, metric]) => ({ label, particle, pct, measure, metric, side: surpriseSide(pct) }));
}

/**
 * The result against the estimate in the one wording every screen and the chat print (DESIGN §6.2: 오늘 and 종목 used to
 * say "예상보다 0.2% 높음" and "예상 부합" for one figure). Per side, the reaction-read.js rule: ±1% is 예상과 비슷 with the
 * figure beside it, beyond it the size and direction ("매출이 예상보다 5.1% 높음"), beyond ±100% the word alone.
 * `figures: false` prints the words only (a table beside the sentence holds the percentages). "(잠정)" after a provisional brief.
 * @returns {{ text: string, claims: object[], good: boolean, bad: boolean }}
 */
export function resultPlain(report, { figures = true } = {}) {
  const sides = sidesOf(report);
  const asOf = dayOf(report) || null;
  const claims = [];
  const parts = sides.map(({ label, particle, pct, measure, side }) => {
    const shown = figures && printsPct(pct);
    if (shown) claims.push(pctClaim(subjectOf(report), measure, pct, asOf, label));
    const size = `${Math.abs(pct).toFixed(1)}%`;
    if (side === 'inline') return `${label}${particle} 예상과 비슷${shown ? `(${pct >= 0 ? '+' : '-'}${size})` : ''}`;
    if (!shown) return `${label}${particle} 예상${side === 'beat' ? (printsPct(pct) ? '보다 높음' : '을 크게 웃돎') : (printsPct(pct) ? '보다 낮음' : '을 크게 밑돎')}`;
    return `${label}${particle} 예상보다 ${size} ${side === 'beat' ? '높음' : '낮음'}`;
  });
  const kinds = sides.map((side) => side.side);
  const text = parts.length ? `${parts.join(', ')}${report?.status === 'provisional' ? '(잠정)' : ''}` : '';
  return { text, claims, good: kinds.includes('beat') && !kinds.includes('miss'), bad: kinds.includes('miss') && !kinds.includes('beat') };
}
