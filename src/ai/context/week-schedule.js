// The week ahead as the screens show it, for the chat: 시장 상태's week list and frame (market-story.js buildMarketStory),
// 오늘's leader reports (leader-earnings.js), the briefing schedule's Korean-time rows (schedule.js buildBriefingSchedule)
// and the event registry's hearings, each row with the owner's own why sentence and the symbols it touches. Nothing here
// decides a date, a weight or a reason; it reads the owners with the same inputs the screens assemble (schedule-inputs.js)
// and joins a row the week list and the briefing schedule both carry into one line.
import { buildMarketStory } from '../../domain/market/story/market-story.js';
import { buildBriefingSchedule } from '../../domain/briefing/schedule.js';
import { leaderAheadItems, remainingLeaderReports } from '../../domain/briefing/leader-earnings.js';
import { sessionContext } from '../../domain/briefing/session-context.js';
import { nextEarningsFor, whenText } from '../../domain/fundamental/earnings-schedule.js';
import { latestReportDay } from '../../domain/entity/stock-report-tie.js';
import { SCHEDULED_EVENTS, activeScheduledEvents, eventCaution } from '../../domain/briefing/scheduled-events.js';
import { outcomeLine } from '../../domain/briefing/watched-outcome.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { isIsoDay, stampDay } from '../../domain/shared/session-date.js';
import { marketInterpretation } from '../../data/selectors/interpretation.js';
import { marketStoryInput } from '../../data/selectors/schedule-inputs.js';
import { briefingScheduleInput } from '../../data/selectors/briefing-schedule-input.js';
import { refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { EARNINGS_CALENDAR, EVENT_BRIEFS, MARKET_DAY } from '../../data/artifact-registry.js';

/** A named company's events are looked for this many days ahead (and its last report brief this many days back). */
export const SYMBOL_EVENT_DAYS = 14;
const DAY_MS = 86400000;

/** Loads the artifacts the week reads (each one the screens also load); a failed load leaves what the page holds. */
export function loadWeekInputs(root) {
  return Promise.all([EVENT_BRIEFS, EARNINGS_CALENDAR, MARKET_DAY].map((artifact) => refreshSharedArtifact(root, artifact).catch(() => null)));
}

const calendarSnapshot = (root) => root?._aioEarningsSnapshot || (Array.isArray(root?.[EARNINGS_CALENDAR.key]?.earnings) ? root[EARNINGS_CALENDAR.key] : null);
const scheduleEarnings = (row) => (row.kind === 'earnings' ? String(row.id).split(':')[1] : null);
const scheduleDate = (row) => String(row.id).split(':').find((part) => isIsoDay(part)) || null;

// The briefing-schedule row that is the same event as a week-list item: a registered event by its id, a release by its
// US date (and whether it is the rate decision), a report by its symbol and date.
function sameScheduleRow(item, schedule, registered, used) {
  if (item.kind === 'earnings') {
    const matches = schedule.filter(row => item.symbols.includes(scheduleEarnings(row)) && scheduleDate(row) === item.date);
    for (const row of matches) used.add(row.id);
    if (item.symbols.length === 1) return matches[0];
    const values = matches.filter(row => row.last).map(row => `${scheduleEarnings(row)} ${row.last}`);
    return { when: matches.every(row => row.when === matches[0].when) ? matches[0]?.when : null, last: values.join(' · ') };
  }
  if (item.kind === 'event') return registered ? schedule.find((row) => row.id === registered.id) || null : null;
  if (item.kind === 'macro') {
    const found = schedule.filter((row) => row.kind === 'macro' && scheduleDate(row) === item.date && row.id.startsWith('macro:us-fomc:') === !!item.fed);
    return found.length === 1 ? found[0] : null;
  }
  return null;
}

/**
 * The week as rows, from the same owners and inputs the screens read.
 * @returns {{ available: boolean, rows: object[], frame: object|null, story: object, leaders: object[], schedule: object[] }}
 *   rows: { source: 'week'|'leaders'|'schedule', kind, date, usWhen, kstWhen, title, why, symbols, caution, checks, last }
 */
export function weekSchedule(root, { nowMs = Date.now() } = {}) {
  const interpretation = marketInterpretation(root, { nowMs });
  const calendar = root?.[EARNINGS_CALENDAR.key] || null;
  const story = buildMarketStory({ ...marketStoryInput(root, interpretation, { briefs: root?.[EVENT_BRIEFS.key] || null, calendar, day: root?.[MARKET_DAY.key] || null, nowMs }), nowMs });
  const schedule = buildBriefingSchedule(briefingScheduleInput(root, { nowMs, earnings: calendarSnapshot(root) }));
  const leaders = leaderAheadItems(calendar, { nowMs });
  const used = new Set();
  const rows = [];
  for (const item of story.available ? story.week : []) {
    if (item.kind === 'daily') { rows.push({ source: 'week', kind: 'daily', date: '', usWhen: item.when, kstWhen: null, title: item.title, why: item.why, symbols: [] }); continue; }
    const registered = item.kind === 'event' ? SCHEDULED_EVENTS.find((event) => event.marketDate === item.date && (event.storyTitle || event.label) === item.title) || null : null;
    const symbols = item.kind === 'earnings' ? item.symbols : [...(registered?.subjects || [])];
    const same = sameScheduleRow({ ...item, symbols }, schedule, registered, used);
    if (same?.id) used.add(same.id);
    rows.push({ source: 'week', kind: item.kind, date: item.date, usWhen: item.when, kstWhen: same?.when || null, title: item.title, why: item.why, symbols,
      caution: item.caution || same?.caution || null, checks: same?.checks || null, last: same?.last || null, result: outcomeLine(item) || null });
  }
  for (const item of remainingLeaderReports(rows, leaders)) {
    const { symbols } = item;
    const same = sameScheduleRow(item, schedule, null, used);
    rows.push({ source: 'leaders', kind: 'earnings', date: item.date, usWhen: item.when, kstWhen: same?.when || null, title: item.title, why: item.why, symbols, last: same?.last || null });
  }
  for (const row of schedule) {
    if (used.has(row.id) || row.passed) continue;
    const registered = SCHEDULED_EVENTS.find((event) => event.id === row.id);
    const sym = scheduleEarnings(row);
    rows.push({ source: 'schedule', kind: row.kind, date: scheduleDate(row) || '', usWhen: null, kstWhen: row.when, title: row.label, why: row.why || '',
      symbols: sym ? [sym] : [...(registered?.subjects || [])], caution: row.caution || null, checks: row.checks || null, last: row.last || null });
  }
  const updates = sessionContext('briefing', { nowMs, calendar, briefs:root?.[EVENT_BRIEFS.key], day:root?.[MARKET_DAY.key], data:{newsIntraday:root?._serverNewsIntraday} });
  return { available: rows.length > 0 || updates.length > 0, rows, updates, frame: story.available ? story.frame : null, story, leaders, schedule };
}

// A company's brief of a report on `date` (event-briefs.json), its headline only.
const briefOf = (briefs, sym, date) => (Array.isArray(briefs?.briefs) ? briefs.briefs : []).find((brief) => brief?.symbol === sym && brief.eventDate === date && brief.headline) || null;

// The owners' own day labels: a release the crossroads already dates in Korean time stands alone, and a day-only Korean
// label ("미국 시간, 시각 미정") adds nothing beside the US day.
const KST_LABEL = /(?<![A-Za-z])KST(?![A-Za-z])|(?<![가-힣])한국 /;
// The week list's events and releases carry the one event dating (schedule.js eventWhen), which already names its zone.
const ZONED = /미국 시간/;
function whenOf(row) {
  if (row.usWhen && (KST_LABEL.test(row.usWhen) || ZONED.test(row.usWhen))) return row.usWhen;
  return [row.usWhen ? `미국 ${row.usWhen}` : null, row.kstWhen && (!row.usWhen || KST_LABEL.test(row.kstWhen)) ? row.kstWhen : null].filter(Boolean).join(' · ');
}

function rowLine(row, briefs) {
  const when = whenOf(row);
  const tags = row.symbols?.length ? ` [${row.symbols.join(', ')}]` : '';
  const headlines = row.symbols?.flatMap(sym => {
    const brief = briefOf(briefs, sym, row.date);
    return brief ? [row.symbols.length > 1 ? `${sym} ${brief.headline}` : brief.headline] : [];
  }).join(' · ');
  // A passed watched item says its result (or that it awaits one) before the question it carried.
  return `- ${when} | ${row.title}${tags}${row.result ? ` — ${row.result}.` : ''} — ${row.why}${row.last ? ` (${row.last})` : ''}${row.caution ? ` ${row.caution}` : ''}${row.checks?.length ? ` 확인: ${row.checks.join(', ')}` : ''}${headlines ? ` 실적 브리프: ${headlines}` : ''}`;
}

/** The week as tool text: the week list with its frame, the leaders' reports, then the rest of the briefing schedule. */
export function weekScheduleText(week, { briefs = null } = {}) {
  if (!week?.available) return '';
  const part = (source) => week.rows.filter((row) => row.source === source);
  const dated = part('week').filter((row) => row.kind !== 'daily');
  const lines = ['【이번 주 일정 — 오늘 다음 일정·시장 상태 주간 목록·브리핑 일정과 같은 자료, 이유 문장은 화면 문장 그대로】'];
  for (const row of week.updates || []) lines.push([row.title, row.fact, row.note, row.url].filter(Boolean).join(' · '));
  if (dated.length) lines.push('시장 상태 주간 목록(미국 날짜 · 한국 시간):', ...dated.map((row) => rowLine(row, briefs)));
  const frame = week.frame;
  if (frame) lines.push(`순서: ${frame.chain.join(' → ')}`, ...frame.criteria.map((item) => `판단 기준 · ${item.label}: ${item.text}`), `대응(조건부, 지시 아님): ${frame.conduct}`);
  const daily = part('week').filter((row) => row.kind === 'daily');
  if (daily.length) lines.push(...daily.map((row) => `매일 확인: ${row.title} — ${row.why}`));
  if (part('leaders').length) lines.push('주도주 다음 실적(10거래일 안, 오늘 화면):', ...part('leaders').map((row) => rowLine(row, briefs)));
  if (part('schedule').length) lines.push('그 밖의 브리핑 일정(7일, 한국 시간):', ...part('schedule').map((row) => rowLine(row, briefs)));
  lines.push('시각 표기: 한국 시간이 적힌 일정은 한국 시간으로 쓰고, 미국 날짜만 있는 일정은 "미국 시간"이라고 밝힌다.');
  return lines.join('\n');
}

/**
 * Each named company's own dated events within SYMBOL_EVENT_DAYS: registered hearings that name it, its next report in the
 * earnings calendar (earnings-schedule.js nextEarningsFor, the stock page's finder), and the brief of a report it made in the
 * last SYMBOL_EVENT_DAYS. One line per company that has any; [] otherwise.
 */
export function symbolEventLines(root, symbols, { nowMs = Date.now(), days = SYMBOL_EVENT_DAYS } = {}) {
  const calendar = root?.[EARNINGS_CALENDAR.key] || null;
  const briefs = root?.[EVENT_BRIEFS.key] || null;
  const events = activeScheduledEvents({ nowMs, days });
  const horizon = nowMs + days * DAY_MS;
  const since = new Date(nowMs - days * DAY_MS).toISOString().slice(0, 10);
  const out = [];
  for (const sym of [...new Set((Array.isArray(symbols) ? symbols : []).map((item) => String(item || '').toUpperCase()).filter(Boolean))]) {
    const parts = events.filter((event) => (event.subjects || []).includes(sym)).map((event) => `${event.label} — ${event.why}. ${eventCaution(event)}`.trim());
    const next = nextEarningsFor(calendar, sym, { nowMs, reportDay: latestReportDay(briefs, sym, { nowMs }) });
    if (next) parts.push(`다음 실적 발표 ${whenText(next)}${Date.parse(`${next.date}T23:59:00Z`) > horizon ? `(${days}일 이후)` : ''}`);
    const recent = (Array.isArray(briefs?.briefs) ? briefs.briefs : []).filter((brief) => brief?.symbol === sym && brief.headline && stampDay(brief.eventDate) && brief.eventDate >= since)
      .sort((a, b) => b.eventDate.localeCompare(a.eventDate))[0];
    if (recent) parts.push(`최근 실적 브리프(${shortDate(recent.eventDate)} 발표): ${recent.headline}`);
    if (parts.length) out.push(`- ${sym} 다가오는 일정(오늘·브리핑 화면과 같은 일정 자료): ${parts.join(' · ')}`);
  }
  return out;
}
