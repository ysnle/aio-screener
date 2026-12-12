// 오늘's "가장 큰 움직임" line (C-18): the head tells the US session, so a larger session that closed after it (12/11 KOSPI
// -5.36% under a 12/10 S&P 500 head) was not on the phone's first screen. The day ledger (market-day.json) owns the
// ranking: its price facts dated after the head's session, ranked lead or major, the most material first. A percentage
// move only; a rate or spread fact is the 금리와 환율 screen's.
import { claim, say, NOTHING } from '../../shared/claim.js';
import { shortDate } from '../../content/date-labels.js';

const RANKED = Object.freeze(['lead', 'major']);

/** The ledger's most material ranked price fact dated after `asOf`, or null. */
export function latestMoveFact(day, asOf) {
  if (!asOf) return null;
  return (Array.isArray(day?.facts) ? day.facts : [])
    .filter((fact) => fact?.kind === 'price' && fact.date > asOf && RANKED.includes(fact.rank) && fact.label && (fact.changeUnit || fact.unit) === 'pct' && Number.isFinite(fact.change))
    .sort((a, b) => Number(b.materiality || 0) - Number(a.materiality || 0) || b.date.localeCompare(a.date))[0] || null;
}

/** "이후 가장 큰 움직임: 12/11 코스피 -5.36%" (two decimals, the 한국장 cells' print), NOTHING without a fact. */
export function latestMoveSaid(day, asOf) {
  const fact = latestMoveFact(day, asOf);
  if (!fact) return { fact: null, said: NOTHING };
  const c = claim({ subject: fact.asset, measure: 'change1d', asOf: fact.date, figures: [{ value: fact.change, unit: 'pct', digits: 2, basis: 'change1d', label: fact.label }] });
  return { fact, said: say('이후 가장 큰 움직임: {d} {l} {c}', { d: shortDate(fact.date), l: fact.label, c }) };
}
