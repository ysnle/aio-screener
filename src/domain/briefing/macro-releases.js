// v59.44 (owner 2026-10-29, news by weight): the official monthly releases that came out in the last two days — PCE,
// CPI, the jobs report, retail sales — read from the same macro board 거시 shows (src/domain/macro/indicators.js), so
// 오늘 can lead with them beside the FOMC brief. Observed values only; no consensus is compared here
// (the ledger's release forecasts, from channel signals, are read by the cause model: market/day/day-cause.js).
import { buildMacroBoard, MACRO_GROUPS } from '../macro/indicators.js';
import { componentValue, releaseReading } from '../macro/release-reading.js';
import { releaseAtMs } from './schedule.js';

const DAY = 86400000;
export const MACRO_RELEASE_TITLES = Object.freeze({ 'us-pce': 'PCE 물가', 'us-cpi': '소비자물가(CPI)', 'us-nfp': '고용보고서', 'us-retail': '소매판매' });
// Board items carry their release dates but not the calendar id; the registry has it.
const RELEASE_OF = Object.freeze(Object.fromEntries(MACRO_GROUPS.flatMap((group) => group.items.map((item) => [item.id, item.release || null]))));

const kstDay = (ms) => new Date(ms + 9 * 3600000).toISOString().slice(0, 10);

// A CPI month whose year-ago index does not exist (no October 2025 print) has no year-over-year figure, so the board
// keeps the previous month; the release itself is in the index history, and its month-over-month change is shown.
function cpiMonthOverMonth(macroHistory, due, held = null) {
  const items = [['cpiIndex', 'CPI 전월 대비'], ['coreCpiIndex', '근원 CPI 전월 대비']].map(([field, label]) => {
    const rows = (macroHistory?.series?.[field]?.observations || []).filter(([, value]) => Number.isFinite(value));
    const [last, prev] = [rows.at(-1), rows.at(-2)];
    if (!last || !prev || !prev[1]) return null;
    const gap = (Date.parse(due) - Date.parse(last[0])) / DAY; // the print published on `due` is for the month before it
    if (!(gap > 28 && gap < 62) || (Date.parse(last[0]) - Date.parse(prev[0])) / DAY > 32) return null;
    const change = (last[1] / prev[1] - 1) * 100;
    return { period: last[0], label, valueText: `${change > 0 ? '+' : ''}${change.toFixed(2)}%`, deltaText: null, targetText: null };
  }).filter(Boolean);
  if (!items.length) return null;
  // The board's reason (indicators.js previousReleaseReason) — the card and this block say the same thing, as the card's
  // fold note: a "계산하지 않습니다" sentence on the figure line was face text about a missing comparator.
  if (held?.kind === 'comparator-gap') items.at(-1).note = held.sentence;
  return { period: items[0].period, items: items.map(({ period, ...item }) => item) };
}

/** Releases whose publication day (the board's `release.last`) is within `days` of now (KST), newest first. */
export function recentMacroReleases(input, { nowMs = Date.now(), days = 2 } = {}) {
  const board = buildMacroBoard(input);
  const today = kstDay(nowMs);
  const earliest = kstDay(nowMs - days * DAY);
  const byRelease = new Map();
  const published = (id, date) => {
    const at = releaseAtMs(id, date);
    return Number.isFinite(at) && at <= nowMs;
  };
  for (const item of board.groups.flatMap((group) => group.items)) {
    const id = RELEASE_OF[item.id];
    const day = item.release?.last;
    if (!MACRO_RELEASE_TITLES[id] || item.status !== 'observed' || !day || day < earliest || day > today || !published(id, day)) continue;
    const scheduled = (Array.isArray(input?.schedules?.[id]) ? input.schedules[id] : []).filter((date) => date > day).sort()[0] || null;
    const row = byRelease.get(id) || { id, title: MACRO_RELEASE_TITLES[id], date: day, period: item.asOf, next: item.release.next || scheduled, items: [] };
    row.items.push({ label: item.label, valueText: item.valueText, deltaText: item.deltaText || null, targetText: item.targetText || null });
    byRelease.set(id, row);
  }
  // A release the official calendar says is out but the board does not hold yet is still
  // listed. The release owner (release-reading.js) says whether its figures are in the official series (then they are the
  // card), still arriving ('pending', for PENDING_NOTICE_MAX_MS) or not received ('missing', with its date) — a retail
  // "figures coming" notice stood 18 days (11/17 → 12/5).
  const readingOf = (id) => releaseReading(id, { macroHistory: input?.macroHistory || null, day: input?.day || null, history: input?.history || [], schedules: input?.schedules || {}, nowMs });
  for (const id of Object.keys(MACRO_RELEASE_TITLES)) {
    const due = (Array.isArray(input?.schedules?.[id]) ? input.schedules[id] : []).filter((date) => date >= earliest && date <= today && published(id, date)).sort().pop();
    if (!due || (byRelease.has(id) && byRelease.get(id).date >= due)) continue;
    const cpiHeld = board.groups.flatMap((group) => group.items).find((item) => item.id === 'cpi')?.held || null;
    const month = id === 'us-cpi' ? cpiMonthOverMonth(input?.macroHistory, due, cpiHeld) : null;
    const reading = readingOf(id);
    const own = reading?.date === due ? reading : null;
    byRelease.set(id, month ? { id, title: MACRO_RELEASE_TITLES[id], date: due, period: month.period, next: null, items: month.items }
      : own?.state === 'in' ? { id, title: MACRO_RELEASE_TITLES[id], date: due, period: own.period, next: own.next?.date || null, items: own.components.map((c) => ({ label: c.label, valueText: componentValue(c), deltaText: null, targetText: null })) }
        : { id, title: MACRO_RELEASE_TITLES[id], date: due, period: null, next: null, items: [], ...(own?.state === 'missing' ? { missing: true } : { pending: true }) });
  }
  // Each card carries its release reading (components against forecast and previous, the reconciled read, the release-day
  // market and the next date) when the owner has one for the same release day.
  for (const row of byRelease.values()) {
    const reading = readingOf(row.id);
    if (reading?.date === row.date && reading.state === 'in') { row.reading = reading; row.next = row.next || reading.next?.date || null; }
  }
  return [...byRelease.values()].sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * 매크로 › 발표's cards: the jobs report first (the release the rates read waits on), the rest newest first; an item's
 * target gap ("목표 2%보다 0.8%p 높음") leaves the face line for the card's raw rows (`raw`: [label, text]), so a figure
 * line carries the value and its change only.
 */
export function macroReleaseCards(releases = []) {
  const rank = (row) => (row.id === 'us-nfp' ? 0 : 1);
  const gap = (item) => /^목표 /.test(String(item.targetText || ''));
  return [...releases].sort((a, b) => rank(a) - rank(b)).map((row) => ({ ...row,
    items: (row.items || []).map((item) => (gap(item) ? { ...item, targetText: null } : item)),
    raw: (row.items || []).filter(gap).map((item) => [item.label, item.targetText]) }));
}

/** The same read from the page globals 오늘, 뉴스 and 거시 share (the server macro cut, the calendar, the official schedules). */
export function macroReleasesFor(root, options = {}) {
  return recentMacroReleases({ macro: root?._aioServerMacro || null, macroHistory: root?._aioMacroHistory || null, releases: root?.AIO_MACRO_CALENDAR?.releases || {}, schedules: root?.AIO_MACRO_OFFICIAL_SCHEDULES || {}, day: root?._aioMarketDay || null, history: root?._aioHistory || [] }, { nowMs: Date.now(), ...options });
}
