// The one caption of a quote strip that sits beside blocks dated by a close: what moment its values are. A strip row is
// either the close of the screen's card date (its value equals that session's close at the printed decimals) or a later
// observation — a live quote, or the server snapshot's last value. 오늘's strip printed WTI 83.81 · VIX 20.57 (12/1
// 21:41 KST) under index cards and a 시장 상태 that read 11/30 closes (WTI 82.40, VIX 21.96) with nothing on the face
// saying the two were different moments. The words are the quote-currentness vocabulary (quote-currentness.js: 실시간,
// 지난 시세, 종가) with the Korean-time stamp of kst-stamp.js kstMinute. Pure.
import { kstMinute } from '../../content/kst-stamp.js';
import { shortDate } from '../../content/date-labels.js';
import { say } from '../../shared/claim.js';

const LIVE_MAX_MS = 20 * 60000; // quote-currentness.js: a live observation at most this old reads 실시간
const RANGE_MIN_MS = 3600000; // rows further apart than this name their range, not one moment

/**
 * @param {{ rows: Array<{ label: string, value: number|null, close?: number|null, observedMs?: number|null, live?: boolean }>,
 *   closeDate?: string|null, digits?: number, nowMs?: number }} input
 *   `close`: the row's close on `closeDate` (the screen's card date); `digits`: the decimals the strip prints.
 * @returns {{ kind: 'close'|'live'|'snapshot'|'none', text: string, claims: object[], fromMs: number|null, toMs: number|null }}
 */
export function quoteStripBasis({ rows = [], closeDate = null, digits = 2, nowMs = Date.now() } = {}) {
  const shown = (Array.isArray(rows) ? rows : []).filter((row) => Number.isFinite(row?.value));
  const printed = (value) => Number(Number(value).toFixed(digits));
  const atClose = (row) => !!closeDate && Number.isFinite(row.close) && printed(row.value) === printed(row.close);
  const later = shown.filter((row) => !atClose(row));
  const closed = shown.filter(atClose);
  if (!shown.length) return { kind: 'none', text: '', claims: [], fromMs: null, toMs: null };
  if (!later.length) return { kind: 'close', ...say('{d} 종가', { d: shortDate(closeDate) }), fromMs: null, toMs: null };
  const times = later.map((row) => row.observedMs).filter(Number.isFinite);
  const fromMs = times.length ? Math.min(...times) : null;
  const toMs = times.length ? Math.max(...times) : null;
  const live = later.every((row) => row.live && Number.isFinite(row.observedMs) && nowMs - row.observedMs <= LIVE_MAX_MS);
  // One moment (the oldest row's) unless the rows are more than an hour apart; then the range, the day said once.
  const from = fromMs != null ? kstMinute(new Date(fromMs).toISOString()) : '';
  const to = toMs != null ? kstMinute(new Date(toMs).toISOString()) : '';
  const stamp = !from ? '' : toMs - fromMs > RANGE_MIN_MS ? `${from}~${to.split(' ')[0] === from.split(' ')[0] ? to.split(' ')[1] : to} KST` : `${from} KST`;
  const moment = say(stamp ? '{w} {s}' : '{w} 시각 미확인', { w: live ? '실시간' : '지난 시세', s: stamp });
  const rest = closed.length ? say(' · {d} 종가: {names}', { d: shortDate(closeDate), names: closed.map((row) => row.label).join(', ') }) : say('');
  return { kind: live ? 'live' : 'snapshot', text: `${moment.text}${rest.text}`, claims: [], fromMs, toMs };
}
