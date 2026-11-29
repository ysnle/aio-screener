// A conditional base rate as one record: the event that starts the count, the outcome as the source defines it (an
// open-to-high move is not a close), the sample and how many met the outcome (a count, or the share the source wrote),
// the period, and any sub-period the source split out beside it. A figure without a sample count or an outcome
// definition is not a record: baseRate returns null and nothing is shown. Records are shown in the method fold beside
// the stage they belong to and never change the verdict on the face. Pure.

const text = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);
const count = (value) => (Number.isInteger(value) && value > 0 ? value : null);
const pct = (value) => (Number.isFinite(value) && value >= 0 && value <= 100 ? value : null);

function sample({ period, cases, hits = null, sharePct = null }) {
  const n = count(cases);
  const met = Number.isInteger(hits) && hits >= 0 && n != null && hits <= n ? hits : null;
  const share = met == null ? pct(sharePct) : null;
  return n != null && text(period) && (met != null || share != null) ? Object.freeze({ period: text(period), cases: n, hits: met, sharePct: share }) : null;
}

/**
 * @param {{ id: string, event: string, outcome: string, period: string, cases: number, hits?: number, sharePct?: number,
 *   subperiods?: Array<{ period: string, cases: number, hits?: number, sharePct?: number }> }} input — `id` is the source's
 *   bookmark id
 * @returns {null | { id, event, outcome, period, cases, hits, sharePct, subperiods }}
 */
export function baseRate({ id, event, outcome, subperiods = [], ...whole } = {}) {
  const main = sample(whole);
  if (!text(id) || !text(event) || !text(outcome) || !main) return null;
  const parts = (Array.isArray(subperiods) ? subperiods : []).map(sample);
  if (parts.some((part) => part == null)) return null;
  return Object.freeze({ id: text(id), event: text(event), outcome: text(outcome), ...main, subperiods: Object.freeze(parts) });
}

/** "117회 중 75%" or "36회 중 14회": the sample as the source counted it. */
export function sampleText({ cases, hits, sharePct }) {
  return hits != null ? `${cases}회 중 ${hits}회` : `${cases}회 중 ${sharePct}%`;
}

/** One record as a raw-table row: [event, outcome · sample (period) · sub-periods]. */
export function baseRateRow(record) {
  if (!record) return null;
  const parts = record.subperiods.map((part) => `${part.period} ${sampleText(part)}`);
  return [record.event, [`${record.outcome}: ${sampleText(record)} (${record.period})`, ...parts].join(' · ')];
}

/** The same record as one fact line for the AI packet: the event, the outcome definition, every sample with its period. */
export function baseRateFactLine(record) {
  const row = baseRateRow(record);
  return row ? `기저율(원문 집계, 판정에 쓰지 않음) ${row[0]} — ${row[1]}` : null;
}
