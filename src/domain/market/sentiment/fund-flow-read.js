// 투자 심리 › 자금 흐름과 포지션: what the researched weekly fund-flow rows say together, in one sentence above them —
// where money went in, where it came out, and, when equity and cash/bond funds move opposite ways, which way that leans.
// The rows (domain/research/reference.js) stay the evidence; this is their so-what, never part of the 심리 verdict.
import { shortDate } from '../../content/date-labels.js';
import { APP_READING } from '../../content/value-bands.js';

const valueOf = (row) => row?.value?.claims?.[0]?.figures?.[0]?.value;
// "글로벌 주식형 펀드 주간 자금" → "글로벌 주식형", "글로벌 머니마켓펀드 주간 자금" → "글로벌 머니마켓".
const shortName = (label) => String(label || '').replace(/\s*(?:펀드)?\s*주간 자금$/, '').trim();
const EQUITY = /주식형/;
const SAFE = /머니마켓|채권형/;

// Only the weekly flow rows: an outlook row ("하이일드 채권형 펀드 전망") is an opinion, not money that moved.
const WEEKLY_FLOW = /주간 자금$/;

/**
 * One sentence for the fund-flow rows, or '' with fewer than two signed rows of one week. `rows`: researchReference rows.
 * Rows of different weeks are never one week: the sentence reads the latest week's rows only (12/2 equity beside an 11/18
 * money-market row read as one week).
 */
export function fundFlowRead(rows) {
  const flows = (rows || []).filter((row) => WEEKLY_FLOW.test(String(row?.label || '')) && Number.isFinite(valueOf(row)) && valueOf(row) !== 0);
  const asOf = flows.map((row) => row.asOf).filter(Boolean).sort().at(-1) || null;
  const signed = flows.filter((row) => (row.asOf || null) === asOf);
  if (signed.length < 2) return '';
  const into = signed.filter((row) => valueOf(row) > 0).map((row) => shortName(row.label));
  const out = signed.filter((row) => valueOf(row) < 0).map((row) => shortName(row.label));
  const sides = [into.length ? `들어온 곳은 ${into.join('·')}` : '들어온 곳은 없고', out.length ? `빠진 곳은 ${out.join('·')}` : '빠진 곳은 없습니다'];
  const equityIn = signed.some((row) => EQUITY.test(row.label) && /글로벌/.test(row.label) && valueOf(row) > 0);
  const equityOut = signed.some((row) => EQUITY.test(row.label) && /글로벌/.test(row.label) && valueOf(row) < 0);
  const safeOut = signed.some((row) => SAFE.test(row.label) && valueOf(row) < 0);
  const safeIn = signed.some((row) => SAFE.test(row.label) && valueOf(row) > 0);
  // A week past the refresh window (reference.js row.stale) is told as that week, not as now: on 12/6 the 11/18 week read
  // as current after two sell-offs the figures never saw.
  const stale = signed.some((row) => row.stale);
  // The lean is the app's reading of the rows (review A-05) and says only what the rows show — one fund's money in and
  // another's out the same week — never that money moved from one to the other.
  const lean = stale ? '' : equityIn && safeOut && !safeIn ? ` ${APP_READING}: 주식형에 들어오고 현금성·채권형에서 빠진, 위험을 더 지는 쪽의 한 주입니다.` : equityOut && safeIn && !safeOut ? ` ${APP_READING}: 주식형에서 빠지고 현금성·채권형에 들어온, 위험을 줄이는 쪽의 한 주입니다.` : '';
  const later = stale ? ' 이후 주간 자료는 아직 없습니다.' : '';
  return `${asOf ? `${shortDate(asOf)}까지 한 주, ` : ''}${sides[0]}, ${sides[1]}${out.length ? (stale ? '이었습니다.' : '입니다.') : '.'}${lean}${later}`;
}
