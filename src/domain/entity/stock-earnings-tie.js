// 종목 머리의 이익 전망 줄: the stock's price move set beside its earnings outlook — the four-week estimate revisions, the
// expected change of the next four quarters' EPS over the last four, whether the month's price moved with or against
// those revisions, and the next report date. The consensus row is read through consensusView (its age, basis-gap and
// coverage rules) and the price-against-revisions judgement is consensus-read.js priceVersusRevisions, the same one the
// 재무 흐름 consensus point prints; the date is earnings-schedule.js reportDueFor (the next report, else the one awaiting its result). A missing part is left out. Estimates
// from before the latest report (consensusView preReport) are named as such instead of read. Pure.
import { claim, say, sayJoin, NOTHING } from '../shared/claim.js';
import { consensusView, priceVersusRevisions } from '../fundamental/consensus-read.js';
import { buildPricedInRead, PRICED_IN_MEANING } from '../fundamental/priced-in.js';
import { awaitingText, reportDueFor, whenText } from '../fundamental/earnings-schedule.js';
import { shortDate } from '../content/date-labels.js';
import { kstShortDate } from '../content/kst-stamp.js';
import { APP_READING } from '../content/value-bands.js';

// By the existing judgement's two directions (price, revisions). `reading`: the sentence says what the pair means (an
// interpretation, labelled APP_READING on the face, review A-05); without it the sentence only restates the two directions.
const MEANINGS = Object.freeze({
  'down|up': { text: '주가는 내렸지만 전망은 올라가는 중이라, 내린 것은 이익이 아니라 주가에 붙는 값입니다.', reading: true },
  'down|down': { text: '주가와 이익 전망이 함께 내려가는 중입니다.', reading: false },
  'up|down': { text: '주가는 올랐는데 전망은 내려가는 중이라, 값 부담이 커지는 쪽입니다.', reading: true },
  'up|up': { text: '주가와 이익 전망이 함께 올라가는 중입니다.', reading: false }
});
const readingOf = (text, reading) => say(reading ? `${APP_READING}: ${text}` : text);

/**
 * The line, or null when there is no fresh consensus row or nothing left to say.
 * @param {{ symbol: string, row: object, estimate: object|null, calendar?: object|null, nowMs?: number, reportDay?: string|null }} input
 *   `row`: the stock's screener row; `estimate`: its consensus-estimates.json row; `calendar`: earnings-calendar.json;
 *   `reportDay`: the latest earnings brief's day (stock-report-tie.js latestReportDay).
 * @returns {{ text: string, claims: object[] }|null}
 */
export function stockEarningsTie({ symbol, row, estimate, calendar = null, nowMs = Date.now(), reportDay = null } = {}) {
  const sym = String(symbol || '').toUpperCase();
  if (!sym) return null;
  const view = consensusView(row, estimate, { now: nowMs, reportDay, calendar });
  if (!view) return null;
  // The report evening (time passed, no result yet) is said, not dropped: the finder alone falls silent then.
  const due = reportDueFor(calendar, sym, { nowMs, reportDay });
  const date = due?.kind === 'next' ? say('다음 실적 {when}.', { when: whenText(due) })
    : due?.kind === 'awaiting' ? say('실적 {a}.', { a: awaitingText(due) }) : NOTHING;
  if (view.preReport) {
    const pre = say('이익 전망: {r} 발표 전 예상치({a} 기준).', { r: shortDate(view.reportDay), a: kstShortDate(view.fetchedAt) });
    return { ...sayJoin([pre, date], ' '), parts: { pre, date } };
  }
  const subject = `consensus:${sym}`;
  const count = (measure, value, basis, label) => claim({ subject, measure, asOf: view.asOf, figures: [{ value, unit: 'level', digits: 0, basis, label }] });
  // No revision either way reads as that, not as two zero counts (the 재무 흐름 point says the same).
  const revisions = !view.revisionsKnown ? NOTHING
    : !view.up4w && !view.down4w ? say('최근 4주 추정치 수정 없음')
    : say('최근 4주 상향 {u}건·하향 {d}건', { u: count('revisionsUp4w', view.up4w, 'up4w', '4주 상향'), d: count('revisionsDown4w', view.down4w, 'down4w', '4주 하향') });
  const growth = view.growth != null
    ? say('향후 4개 분기 EPS 예상은 직전 4개 분기보다 {g}', { g: claim({ subject, measure: 'growth', asOf: view.asOf, figures: [{ value: view.growth, unit: 'pct', digits: 0, basis: 'growth', label: '예상 이익' }] }) })
    : NOTHING;
  const outlook = sayJoin([revisions, growth], ', ');
  const { revDir, priceDir } = priceVersusRevisions(row, view);
  // A price state of priced-in.js (far below the high, estimates not cut, …) is the reading; the month's direction speaks
  // only when that read has nothing to say, so 개요 and 쟁점과 전망 never read one move two ways.
  // Every priced-in state is a reading of the price against the estimates, so it always carries the label.
  const priced = PRICED_IN_MEANING[buildPricedInRead(row, estimate, { now: nowMs })?.state] || null;
  const pair = view.revisionsKnown ? MEANINGS[`${priceDir}|${revDir}`] : null;
  const meaning = priced ? readingOf(priced, true) : pair ? readingOf(pair.text, pair.reading) : NOTHING;
  const said = sayJoin([outlook.text ? say('이익 전망: {o}.', { o: outlook }) : NOTHING, meaning, date], ' ');
  // `parts`: the same pieces apart, for a face that sets the counts as figures and the date as its own line (종목 개요).
  return said.text ? { ...said, parts: { revisions, growth, meaning, date } } : null;
}
