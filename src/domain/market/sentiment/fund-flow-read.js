// 투자 심리 › 자금 흐름과 포지션: what the researched weekly fund-flow rows say together, in one sentence above them —
// where money went in, where it came out, and, when equity and cash/bond funds move opposite ways, which way that leans.
// The rows (domain/research/reference.js) stay the evidence; this is their so-what, never part of the 심리 verdict.
import { shortDate } from '../../content/date-labels.js';

const valueOf = (row) => row?.value?.claims?.[0]?.figures?.[0]?.value;
// "글로벌 주식형 펀드 주간 자금" → "글로벌 주식형", "글로벌 머니마켓펀드 주간 자금" → "글로벌 머니마켓".
const shortName = (label) => String(label || '').replace(/\s*(?:펀드)?\s*주간 자금$/, '').trim();
const EQUITY = /주식형/;
const SAFE = /머니마켓|채권형/;

/** One sentence for the fund-flow rows, or '' with fewer than two signed rows. `rows`: researchReference rows. */
export function fundFlowRead(rows) {
  const signed = (rows || []).filter((row) => Number.isFinite(valueOf(row)) && valueOf(row) !== 0);
  if (signed.length < 2) return '';
  const asOf = signed.map((row) => row.asOf).filter(Boolean).sort().at(-1);
  const into = signed.filter((row) => valueOf(row) > 0).map((row) => shortName(row.label));
  const out = signed.filter((row) => valueOf(row) < 0).map((row) => shortName(row.label));
  const sides = [into.length ? `들어온 곳은 ${into.join('·')}` : '들어온 곳은 없고', out.length ? `빠진 곳은 ${out.join('·')}` : '빠진 곳은 없습니다'];
  const equityIn = signed.some((row) => EQUITY.test(row.label) && /글로벌/.test(row.label) && valueOf(row) > 0);
  const equityOut = signed.some((row) => EQUITY.test(row.label) && /글로벌/.test(row.label) && valueOf(row) < 0);
  const safeOut = signed.some((row) => SAFE.test(row.label) && valueOf(row) < 0);
  const safeIn = signed.some((row) => SAFE.test(row.label) && valueOf(row) > 0);
  const lean = equityIn && safeOut && !safeIn ? ' 현금성·채권 자금이 주식으로 옮겨 가는 쪽입니다.' : equityOut && safeIn && !safeOut ? ' 주식에서 현금성·채권으로 물러나는 쪽입니다.' : '';
  return `${asOf ? `${shortDate(asOf)}까지 한 주, ` : ''}${sides[0]}, ${sides[1]}${out.length ? '입니다.' : '.'}${lean}`;
}
