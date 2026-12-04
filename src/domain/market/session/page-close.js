// One date per page (owner 2026-11-30, "Cut taglines, helper text and secondary labels"): the topbar chip names the
// close every screen reads ("11/27 종가 기준"). A line on a screen repeats a close date only when it is a different day
// (an older basis, a stale reading); during the US regular session the topbar shows the live clock, so dates stay.
import { latestCompletedUsSession } from './market-calendar.js';
import { shortDate } from '../../content/date-labels.js';
import { buildCloseSeries, closeSessionMarket } from './close-series.js';
import { MARKET_INSTRUMENTS } from '../../instruments/market-instruments.js';

/** The ISO day the topbar names as the close, or null while the US session is open or the calendar is unknown. */
export function pageCloseDate(nowMs = Date.now()) {
  const session = latestCompletedUsSession(nowMs, { requirePrevious: false });
  return session && !session.inSession ? session.date : null;
}

/** True when `date` (ISO day or timestamp) is the close the topbar already names. */
export function isPageClose(date, nowMs = Date.now()) {
  const page = pageCloseDate(nowMs);
  return !!page && String(date || '').slice(0, 10) === page;
}

// The US index closes the faces read (MARKET_INSTRUMENTS index rows with a history column on the US clock).
const US_CLOSES = MARKET_INSTRUMENTS.filter((item) => item.field && item.kind === 'index' && closeSessionMarket(item.field) === 'US');

// How long after the US close the collected closes may still be arriving: the provider settles the Nasdaq 100 and SOX
// hours after the S&P 500 (measured: first own-session row 3.4–4.4 h after the close). Past it a missing close is a delay.
export const CLOSE_SETTLE_MS = 6 * 3600000;

/**
 * The latest completed US close while history.json does not hold it for every index column, or null:
 * { date, state, arrived, pending } (instrument labels). `arriving` within CLOSE_SETTLE_MS of the close; `delayed` after
 * it — the data has not collected that close (2026-12-02: every refresh failed for 16 hours and 오늘 read "12/1 미국 종가
 * 기준" beside a 12/2 topbar chip with no word of the delay). The latest completed session counts during the next US
 * session too (the topbar shows the live clock then, and the missing close is still missing). While other columns have
 * the close, a column that also lacks the session before has stopped, not "arriving", and is not named; when no column
 * has the close, the collection itself is behind and stays named however long it takes.
 */
export function pendingClose(history, nowMs = Date.now()) {
  const session = latestCompletedUsSession(nowMs, { requirePrevious: false });
  if (!session?.date || !Array.isArray(history) || !history.length) return null;
  const { date, closeMs, previousDate } = session;
  const arrived = [], behind = [];
  for (const item of US_CLOSES) {
    const last = buildCloseSeries(history, item.field).at(-1)?.date;
    if (last) (last >= date ? arrived : behind).push({ label: item.label, last });
  }
  const pending = (arrived.length ? behind.filter((item) => !previousDate || item.last >= previousDate) : behind).map((item) => item.label);
  if (!pending.length) return null;
  const elapsed = nowMs - (Number.isFinite(closeMs) ? closeMs : Date.parse(`${date}T21:00:00Z`));
  return { date, state: elapsed > CLOSE_SETTLE_MS ? 'delayed' : 'arriving', arrived: arrived.map((item) => item.label), pending };
}

/**
 * The words for pendingClose, or '':
 *   arriving — "11/30 종가 반영 중(S&P 500 등 4개 반영, 나스닥 100·반도체 지수 대기)", "12/3 종가 반영 중(미국 지수 6개 대기)";
 *   delayed, no column — "12/2 미국 종가 수집 지연"; delayed, some columns — "12/2 종가 수집 지연(나스닥 100·반도체 지수)".
 */
export function pendingCloseText(history, nowMs = Date.now()) {
  const p = pendingClose(history, nowMs);
  if (!p) return '';
  const waiting = waitingWords(p.pending);
  if (p.state === 'delayed') return p.arrived.length ? `${shortDate(p.date)} 종가 수집 지연(${waiting})` : `${shortDate(p.date)} 미국 종가 수집 지연`;
  return `${shortDate(p.date)} 종가 반영 중(${p.arrived.length ? `${p.arrived[0]}${p.arrived.length > 1 ? ` 등 ${p.arrived.length}개` : ''} 반영, ` : ''}${waiting} 대기)`;
}

// At most two names on one line (a 390px phone header); more are a count — "미국 지수 6개".
const shortLabel = (label) => (/반도체/.test(label) ? '반도체 지수' : label);
const waitingWords = (labels) => (labels.length > 2 ? `미국 지수 ${labels.length}개` : labels.map(shortLabel).join('·'));

// The columns a face head needs for a session: its sentence is the S&P 500 and the Nasdaq 100 (market-story.js openingAt).
const HEAD_LABELS = US_CLOSES.filter((item) => ['spx', 'ndx'].includes(item.field)).map((item) => item.label);

/**
 * The close the face heads (오늘, 브리핑) stand on while pendingClose names one still coming in: `landed` once the S&P 500
 * and the Nasdaq 100 hold it — the head moves to it and the other columns wait in their own cells ("12/3 미국 종가 기준 ·
 * 반도체 지수 대기", 2026-12-04: the SOX close came 3 hours after the others) — else the head stays on the close before and
 * the header says the new one is arriving or delayed (pendingCloseText). null when every column has the close.
 */
export function headClose(history, nowMs = Date.now()) {
  const p = pendingClose(history, nowMs);
  if (!p) return null;
  return { date: p.date, landed: HEAD_LABELS.length > 0 && HEAD_LABELS.every((label) => p.arrived.includes(label)), waiting: p.pending, state: p.state };
}

/** The head's header while a close is coming in: "12/3 미국 종가 기준 · 반도체 지수 대기" once it landed, else ''. */
export function headCloseLabel(history, nowMs = Date.now()) {
  const head = headClose(history, nowMs);
  return head?.landed ? `${shortDate(head.date)} 미국 종가 기준 · ${waitingWords(head.waiting)} 대기` : '';
}

/** The topbar chip's word for a close the data has not collected ("12/2 미국 종가 수집 지연"), '' while it is arriving or in. */
export function closeCollectionDelayText(history, nowMs = Date.now()) {
  return pendingClose(history, nowMs)?.state === 'delayed' ? pendingCloseText(history, nowMs) : '';
}

/**
 * "11/26 미국 종가 기준" for a close other than the topbar's, '' for the topbar's own close or no date. With `history`, a
 * label older than the latest completed close names why ("11/27 미국 종가 기준 · 11/30 종가 반영 중(…)",
 * "12/1 미국 종가 기준 · 12/2 미국 종가 수집 지연").
 */
export function otherCloseLabel(date, label = '미국 종가 기준', nowMs = Date.now(), history = null) {
  const base = date && !isPageClose(date, nowMs) && shortDate(date) ? `${shortDate(date)} ${label}` : '';
  const p = base && history ? pendingClose(history, nowMs) : null;
  const pending = p && String(date).slice(0, 10) < p.date ? pendingCloseText(history, nowMs) : '';
  return pending ? `${base} · ${pending}` : base;
}
