// The briefing page's native owner. It fills the report's rule-built slots — the reading that stands in for the AI
// paragraph, the five-session points, 섹터와 자산 and 다음 확인 포인트 with the schedule — and hands the report's figures
// (hero, headline, lines, sequence, week, fine print) to the lazily loaded briefing-report.js.
import { releaseZoneBar, releaseReading } from './release-zone-bar.js';
import { coalescedRepaint } from '../behaviors/coalesced-repaint.js';
import { releaseZones } from '../../domain/macro/release-zones.js';
import { alignInput } from '../../domain/briefing/market-read.js';
import { aheadTitle, buildBriefingSchedule, eventWhen } from '../../domain/briefing/schedule.js';
import { ensureResearchSnapshots } from './research-snapshots.js';
import { refreshSharedArtifact, sharedArtifactIsStale } from '../../data/shared-artifacts.js';
import { briefingFlow } from '../../domain/market/story/page-flow.js';
import { renderNextSteps } from './page-flow.js';
import { crossroadsForRoot } from './scenario-nav.js';
import { el } from './dom.js';
import { asOfChip } from './section-frame.js';
import { moveNewsList, moveNewsRows, symbolNames } from './move-news.js';
import { renderSectorMoves } from './sector-moves.js';
import { shortDate } from '../../domain/content/date-labels.js';
export { collectMarketInputs } from '../../data/selectors/market-inputs.js';
import { marketInterpretation, screenerRowsForRoot } from '../../data/selectors/interpretation.js';
import { buildEarningsWeek } from '../../domain/briefing/event-guide.js';
import { historyWaitText } from './data-state.js';
import { liveBasis } from '../../domain/market/day/live-basis.js';
import { MACRO_HISTORY, EVENT_BRIEFS, EARNINGS_CALENDAR, MARKET_DAY } from '../../data/artifact-registry.js';
import { signedText } from '../../domain/shared/number.js';
import { moveStrip } from './sector-moves.js';
import { weekFriday } from '../../domain/briefing/briefing-report.js';
import { briefingScheduleInput } from '../../data/selectors/briefing-schedule-input.js';
import { SCHEDULED_EVENTS, dayOnlyOf } from '../../domain/briefing/scheduled-events.js';
import { watchedPhase, earningsOutcome, eventOutcome, releaseOutcome, outcomeLine } from '../../domain/briefing/watched-outcome.js';
import { macroReleasesFor } from '../../domain/briefing/macro-releases.js';
import { koreaQuoteChip } from './daily-loop.js';
import { buildKoreaIndexSeries } from '../../domain/market/regime/regime-scenarios.js';
import { koreaAssetMove } from '../../domain/briefing/korea-asset-basis.js';

/**
 * The schedule's passed rows with their outcome (watched-outcome.js): a report's result or awaiting line, a release's
 * printed figures, a registered event's record; and a registered event the schedule's six-hour grace already dropped,
 * kept until the first session trading on it closes. A row the owner has nothing for stays "예정 시각 지남".
 */
export function withOutcomes(schedule, root, nowMs) {
  const briefs = root?.[EVENT_BRIEFS.key] || null;
  const afterHours = root?._aioAfterHours || null;
  const calendar = root?._aioEarningsSnapshot || root?.[EARNINGS_CALENDAR.key] || null;
  let releases = null;
  const outcomeOf = (row) => {
    const [kind, id, date, hour] = String(row.id).split(':');
    if (row.kind === 'earnings' && kind === 'earnings') return earningsOutcome({ symbol: id, date, hour: hour === 'unknown' ? null : hour }, { briefs, afterHours, calendar });
    if (row.kind === 'macro' && kind === 'macro') return releaseOutcome({ id, date }, releases ||= macroReleasesFor(root, { nowMs }));
    const registered = SCHEDULED_EVENTS.find((event) => event.id === row.id);
    return registered ? eventOutcome(registered) : null;
  };
  const rows = schedule.map((row) => (row.passed ? { ...row, outcome: outcomeOf(row) } : row));
  const kept = SCHEDULED_EVENTS.filter((event) => !schedule.some((row) => row.id === event.id) && event.marketDate && watchedPhase(Date.parse(event.atKst), event.marketDate, nowMs) === 'passed')
    .map((event) => ({ id: event.id, kind: 'event', eventKind: event.kind, atMs: Date.parse(event.atKst), when: eventWhen({ atMs: Date.parse(event.atKst), dayOnly: dayOnlyOf(event) }).label,
      label: event.label, why: event.why, passed: true, status: 'time-passed', outcome: eventOutcome(event) }));
  const out = [...kept, ...rows].sort((a, b) => a.atMs - b.atMs);
  out.omittedEarnings = schedule.omittedEarnings;
  return out;
}



// v58.75 (persona review): "왜 움직였나" — after the sector line, the session's named movers (the stocks and themes 오늘
// shows) with the headline that named each the same day. No movers, no block.
// The face is never folded and says only what was confirmed (DESIGN §1.6): the movers with a same-day headline (at most
// five); a move no report covered is not listed.
export function renderMoveNews(doc, root, store, flow) {
  const sector = doc.getElementById('briefing-sector-moves');
  if (!sector) return;
  const rows = moveNewsRows(root, store, flow).filter((row) => row.headline);
  let block = doc.getElementById('briefing-move-news');
  if (!rows.length) { if (block) block.hidden = true; return; }
  if (!block) {
    block = el(doc, 'div', null, 'briefing-move-news');
    block.id = 'briefing-move-news';
    sector.append(block);
  }
  const head = el(doc, 'h3', `움직인 이유, 종목·테마 ${rows.length}곳 `, 'briefing-move-news-title');
  // Date chip; what the list compares is its hover.
  head.append(asOfChip(doc, `${shortDate(flow.session)} 종가`, '미국 종가, 같은 업종·테마 안에서 갈린 종목과 테마. 보도는 그 세션 안에 나와 움직임의 방향을 말한 기사이며 원인을 확정하지는 않습니다.'));
  block.replaceChildren(head, moveNewsList(doc, root, rows, { max: 5 }));
  block.hidden = false;
}

// v59.55 (visual review): 다음 확인 포인트's picture — the next 7 Korean days as columns, each naming its official releases
// (FOMC, CPI, jobs…) and how many of the listed reports fall on it. The same schedule rows as the folded 7-day list below;
// the strip only places them in time. Today is marked; a passed time is dimmed.
export function weekStripDays(schedule = [], nowMs = Date.now(), days = 7) {
  const kstDay = (ms) => new Date(ms + 9 * 3600000).toISOString().slice(0, 10);
  const start = Date.parse(`${kstDay(nowMs)}T00:00:00Z`);
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(start + index * 86400000).toISOString().slice(0, 10);
    const rows = schedule.filter((row) => Number.isFinite(row?.atMs) && kstDay(row.atMs) === date);
    return {
      date,
      today: index === 0,
      weekday: new Date(`${date}T00:00:00Z`).getUTCDay(),
      events: rows.filter((row) => row.kind !== 'earnings').map((row) => ({ label: row.label, major: !!row.major || row.kind === 'macro', passed: !!row.passed })),
      earnings: rows.filter((row) => row.kind === 'earnings').length
    };
  });
}

// `after`: the last date the report's 이번 주 rows already carry; the strip starts after it, so no day is listed twice.
// v60.85 (14-1 follow-up): the strip is the schedule fold's first table, not part of the section's face.
function renderWeekStrip(doc, schedule, nowMs, after = '') {
  const anchor = doc.getElementById('briefing-schedule-rows');
  if (!anchor) return;
  let strip = doc.getElementById('briefing-week');
  if (!strip) {
    strip = el(doc, 'ol', null, 'briefing-week');
    strip.id = 'briefing-week';
    strip.setAttribute('aria-label', '앞으로 7일 공식 일정, 한국 시간');
    anchor.insertAdjacentElement('beforebegin', strip);
  }
  // A Saturday or Sunday with no release and no report was a blank '—' column; it is left out.
  const days = weekStripDays(schedule, nowMs).filter((day) => day.date > after && !((day.weekday === 0 || day.weekday === 6) && !day.today && !day.events.length && !day.earnings));
  strip.hidden = !days.some((day) => day.events.length || day.earnings);
  strip.replaceChildren(...days.map((day) => {
    const li = el(doc, 'li', null, `briefing-week-day${day.today ? ' is-today' : ''}${day.weekday === 0 || day.weekday === 6 ? ' is-weekend' : ''}`);
    li.append(el(doc, 'span', `${shortDate(day.date)} ${WEEKDAY[day.weekday]}${day.today ? ', 오늘' : ''}`, 'briefing-week-date'));
    for (const event of day.events) li.append(el(doc, 'span', event.label, `briefing-week-event${event.major ? ' is-major' : ''}${event.passed ? ' is-passed' : ''}`));
    // The schedule keeps each date's heaviest S&P 500 reports (perDay), so this counts those, not every report.
    if (day.earnings) li.append(Object.assign(el(doc, 'span', `주요 실적 ${day.earnings}곳`, 'briefing-week-earnings'), { title: 'S&P 500 비중이 큰 실적 발표만 셉니다. 전체 건수는 아래 날짜별 실적 목록에 있습니다.' }));
    if (!day.events.length && !day.earnings) li.append(el(doc, 'span', '일정 없음', 'briefing-week-none'));
    return li;
  }));
}

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
function mySymbols(root, store) {
  let watched = [];
  try { watched = typeof root?._aioWatchlistGet === 'function' ? root._aioWatchlistGet() || [] : []; } catch (_) { watched = []; }
  const holdings = store?.getState?.()?.portfolio?.holdings;
  const norm = (list) => new Set(list.map((symbol) => String(symbol || '').trim().toUpperCase()).filter(Boolean));
  return { watched: norm(Array.isArray(watched) ? watched : []), held: norm(Array.isArray(holdings) ? holdings.map((row) => row?.symbol || row?.sym) : []) };
}

// v58.75 (persona review): the collected earnings week (1,000+ reports) was visible only in the 재무 공시 developer grid.
// The 7-day schedule now says how many reports the week holds and opens a native list — per US date and session, largest
// market value first, consensus EPS and revenue, watched and held names marked. The legacy grid stays as it is.
function renderEarningsWeek(doc, root, store, snapshot) {
  const section = doc.getElementById('briefing-schedule');
  if (!section) return;
  let box = doc.getElementById('briefing-earnings-week');
  const earnings = Array.isArray(snapshot?.earnings) ? snapshot.earnings : [];
  if (!earnings.length) { if (box) box.hidden = true; return; }
  const { watched, held } = mySymbols(root, store);
  const week = buildEarningsWeek({ earnings, weekStart: snapshot.weekStart, weekEnd: snapshot.weekEnd, rows: screenerRowsForRoot(root, store),
    names: symbolNames(root), watched, held });
  if (!week.total) { if (box) box.hidden = true; return; }
  if (!box) {
    box = el(doc, 'div', null, 'briefing-earnings-week');
    box.id = 'briefing-earnings-week';
    section.insertAdjacentElement('afterend', box); // Beside the schedule fold, not a fold inside it
  }
  const wasOpen = !!box.querySelector('details')?.open;
  const range = week.weekStart && week.weekEnd ? `${shortDate(week.weekStart)}~${shortDate(week.weekEnd)} ` : '';
  // The count is the fold's own label (a lead line over a one-line fold stood as an extra row of the section).
  const fold = el(doc, 'details', null, 'sx-disclosure briefing-earnings-fold');
  fold.dataset.foldKind = 'raw-table';
  fold.open = wasOpen;
  fold.append(el(doc, 'summary', `${range ? range : '이번 주 '}실적 발표 ${week.total.toLocaleString('en-US')}건(S&P 500 ${week.sp500}건${watched.size || held.size ? `, 관심·보유 ${week.mine.length}건` : ''}), 날짜별 큰 기업 순`));
  for (const day of week.days) {
    const weekday = WEEKDAY[new Date(`${day.date}T12:00:00Z`).getUTCDay()];
    // v59.55 (flow 7): a day is a label inside the one fold, not one of eight page headings.
    fold.append(el(doc, 'p', `${shortDate(day.date)}(${weekday}) 미국, ${day.count}건`, 'briefing-earnings-day'));
    for (const session of day.sessions) {
      const group = el(doc, 'div', null, 'briefing-earnings-session');
      group.append(el(doc, 'div', `${session.label} ${session.count}건${session.hidden > 0 ? `, 큰 순 ${session.rows.length}건 표시` : ''}`, 'briefing-earnings-session-head'));
      const ul = el(doc, 'ul', null, 'briefing-earnings-list');
      for (const row of session.rows) {
        const li = el(doc, 'li', null, `briefing-earnings-row${row.watched || row.held ? ' is-mine' : ''}`);
        li.append(el(doc, 'b', row.symbol, 'briefing-earnings-sym'));
        const facts = [row.name, row.eps != null ? `EPS 예상 ${row.eps.toFixed(2)}` : null, row.revenue ? `매출 예상 ${row.revenue}` : null, row.reported ? '발표 완료' : null].filter(Boolean).join(', ');
        li.append(el(doc, 'span', facts, 'briefing-earnings-facts'));
        if (row.held || row.watched) li.append(el(doc, 'span', row.held ? '보유' : '관심', 'briefing-earnings-tag'));
        ul.append(li);
      }
      group.append(ul);
      fold.append(group);
    }
  }
  fold.append(el(doc, 'p', '예상치는 수집한 실적 일정 자료의 컨센서스이며, 발표 시각은 회사가 알린 장 전·장 마감 후 구분만 있습니다.', 'briefing-event-meta'));
  if (snapshot.source) fold.title = `일정·예상치: ${snapshot.source}`;
  box.replaceChildren(fold);
  box.hidden = false;
}

// The checks under the next release's gauge: what the tape itself asks to confirm, three at most.
const BRIEFING_CHECKS = 2;

// The next release as a fork — the release on top, one branch per leading scenario.
function forkNode(doc, split) {
  const li = el(doc, 'li', null, 'briefing-check-fork');
  const node = el(doc, 'div', null, 'briefing-check-fork__node');
  node.append(el(doc, 'span', split.when, 'briefing-check-fork__when'), el(doc, 'span', split.name, 'briefing-check-fork__name'));
  li.append(node);
  // The gauge says what it measures and where the last print sits (release-zone-bar.js releaseReading, the band owner's
  // words), so the band names and edges are not read bare.
  if (split.zone?.latest) {
    const reading = releaseReading(split.zone);
    if (reading) li.append(el(doc, 'p', `지난 발표 ${reading}`, 'briefing-check-fork__reading'));
    li.append(releaseZoneBar(doc, split.zone, { compact: true }));
  }
  if (split.sides.length) {
    const list = el(doc, 'ul', null, 'briefing-check-fork__branches');
    list.append(...split.sides.map((side) => {
      const row = el(doc, 'li', null, 'briefing-check-fork__branch');
      // Each branch is the scenario's condition, said as one ("시나리오 달러 급등 쪽이면 기준금리 인상"), never a forecast.
      row.append(doc.createTextNode('시나리오 '), el(doc, 'strong', side.title), doc.createTextNode(` 쪽이면 ${side.text}`));
      return row;
    }));
    li.append(list);
  }
  return li;
}

const TONIGHT_HOURS = 12;
const TONIGHT_ROWS = 2;
/** The schedule's items still ahead within the next twelve hours ("오늘 밤"), in time order, at most two. */
export function tonightRows(schedule, nowMs = Date.now()) {
  return (Array.isArray(schedule) ? schedule : []).filter((row) => Number.isFinite(row?.atMs) && row.atMs >= nowMs && row.atMs - nowMs <= TONIGHT_HOURS * 3600000 && row.label)
    .sort((a, b) => a.atMs - b.atMs).slice(0, TONIGHT_ROWS);
}

export function renderBriefingRead({ documentRef: doc, root, store = null, nowMs = Date.now() }) {
  const page = doc?.getElementById('page-briefing');
  if (!page) return;
  // The credit axis needs the 20-session HY change; load it like 시장 상태 does and redraw once it lands.
  if (sharedArtifactIsStale(root, MACRO_HISTORY.key, MACRO_HISTORY)) {
    // Each render while the file loads joins it; the arrival repaints once (behaviors/coalesced-repaint.js).
    const again = coalescedRepaint(page, 'briefing-read', () => { if (page.classList?.contains('active')) renderBriefingRead({ documentRef: doc, root, store }); });
    refreshSharedArtifact(root, MACRO_HISTORY).then(({ changed }) => { if (changed) again(); }).catch(() => {});
  }
  const interpretation = marketInterpretation(root);
  const read = interpretation.marketRead || { available: false, statements: [], drivers: [] }; // The shared read
  // The saved copies close the last section (오늘 밤과 다음 확인), not an eighth block of their own.
  ensureResearchSnapshots({ documentRef: doc, root, host: doc.getElementById('briefing-checks') || page, kind: 'briefing', collect: () => ({
    kind: 'briefing', sessionDate: read.asOf, publishedAt: root._serverDataMeta?.generatedAt || null,
    version: root.AIO?.version || null, headline: read.headline || (read.available ? '두드러진 교차 신호 없음' : null),
    interpretation: read.headlineReading, facts: read.facts || [],
    checks: read.checks || [], source: 'AIO 종가 기록, 정규화된 신용·금리 관측', sourceRevision: root._serverDataMeta?.cycleId || null
  }) });

  // 1. Schedule
  // One request at a time; a failed or empty response clears the flag so a later render can
  // retry (after a minute), and a late response re-renders only while the briefing is the open page.
  const lastTry = Number(root._aioBriefingEarningsRequestedAt) || 0;
  if (!root._aioEarningsSnapshot && typeof root._fetchEarningsCalendarSnapshot === 'function' && !root._aioBriefingEarningsRequested && nowMs - lastTry >= 60000) {
    root._aioBriefingEarningsRequested = true;
    root._aioBriefingEarningsRequestedAt = nowMs;
    Promise.resolve(root._fetchEarningsCalendarSnapshot()).then((snap) => {
      if (snap && !root._aioEarningsSnapshot) root._aioEarningsSnapshot = snap;
    }).catch(() => {}).finally(() => {
      root._aioBriefingEarningsRequested = false;
      if (root._aioEarningsSnapshot && page.classList?.contains('active')) renderBriefingRead({ documentRef: doc, root, store });
    });
  }
  // One input assembly with the chat's `week` (schedule-inputs.js).
  const schedule = withOutcomes(buildBriefingSchedule(briefingScheduleInput(root, { nowMs })), root, nowMs);
  // The section title from the clock (schedule.js aheadTitle): '오늘 밤' only while a row is still ahead today in Korea.
  const checksTitle = doc.getElementById('briefing-checks-title');
  if (checksTitle) checksTitle.textContent = aheadTitle({ tonight: schedule.some((row) => row.today && !row.passed) }, '확인');
  // The strip starts the day after this week's rows end (their Friday, plus the Korean Saturday an evening release lands on).
  const friday = weekFriday(read.asOf);
  renderWeekStrip(doc, schedule, nowMs, friday ? new Date(Date.parse(`${friday}T12:00:00Z`) + 86400000).toISOString().slice(0, 10) : '');
  const scheduleRows = doc.getElementById('briefing-schedule-rows');
  if (scheduleRows) {
    scheduleRows.replaceChildren(...(schedule.length ? schedule.map((row) => {
      const item = el(doc, 'div', null, `briefing-event${row.today ? ' is-today' : ''}${row.passed ? ' is-passed' : ''}`);
      item.dataset.kind = row.kind;
      item.dataset.eventId = row.id;
      if (row.sourceTitle) item.title = row.sourceTitle;
      const when = el(doc, 'span', row.outcome ? row.when : row.status === 'received' ? `${row.when}, 발표 완료` : row.status === 'time-passed' ? `${row.when}, 발표됨` : row.when, 'briefing-event-when');
      const body = el(doc, 'div', null, 'briefing-event-body');
      body.append(el(doc, 'span', row.label, 'briefing-event-label'));
      // A passed item's result line (watched-outcome.js), the same words 오늘 and 시장 상태 print.
      if (row.outcome) { item.dataset.phase = row.outcome.phase; body.append(el(doc, 'span', outcomeLine(row.outcome), 'briefing-event-meta briefing-event-result')); }
      const meta = [row.why && !String(row.when || '').includes(row.why) ? row.why : null, row.comparisonBasis, row.last].filter(Boolean).join(', ');
      if (meta) body.append(el(doc, 'span', meta, 'briefing-event-meta'));
      // A hearing: how far reports of it can be trusted, then what to look at afterwards.
      if (row.caution) body.append(el(doc, 'span', row.caution, 'briefing-event-meta briefing-event-caution'));
      if (row.checks?.length) body.append(el(doc, 'span', `확인: ${row.checks.join(' · ')}`, 'briefing-event-meta'));
      item.append(when, body);
      return item;
    }) : [el(doc, 'div', '7일 안에 예정된 주요 일정이 없습니다.', 'briefing-empty')]));
    // Say how many reports the S&P-weight cut left out, instead of dropping them silently.
    if (schedule.omittedEarnings > 0) scheduleRows.append(Object.assign(el(doc, 'div', `나머지 실적 발표 ${schedule.omittedEarnings}건은 아래 이번 주 실적 목록에 있습니다.`, 'briefing-event-meta'), { title: '실적 발표는 S&P 500 비중이 큰 것(날짜마다 상위 2곳 포함)만 시간순으로 보여 줍니다.' }));
  }
  renderEarningsWeek(doc, root, store, root._aioEarningsSnapshot);

  // 2. 해설 is the day narrative's (briefing-report.js over day-narrative.js); this read only says the history is still loading.
  const headline = doc.getElementById('briefing-read-headline');
  if (headline && !read.available) headline.textContent = historyWaitText(root);
  doc.getElementById('briefing-read-reading')?.replaceChildren();
  // 이번 주's sentences under the day bars are the report chunk's (briefing-report.js weekSaid: two sentences at most).

  // 2b. The day's sectors as one line with a link to 테마와 섹터, then the named movers and their same-day headlines.
  renderSectorMoves({ documentRef: doc, root, host: doc.getElementById('briefing-sector-moves'), nowMs });
  renderMoveNews(doc, root, store, interpretation?.flow);

  // 3. Drivers — one line and a link to 매크로 (bars here repeated the price rows of 오늘 and 매크로); the
  // per-asset numbers are the raw table. The axis readings left with the bars: 시장 상태 and 매크로 own them.
  // The KOSPI on 오늘's 한국장 basis (daily-loop.js koreaQuoteChip, korea-asset-basis.js): the intraday value while a later
  // Korean session runs and agrees with the close, else the close with its date once that session has opened.
  const krChip = koreaQuoteChip({ live: root?._liveData?.['^KS11'] || null, closes: buildKoreaIndexSeries(root?._aioHistory || [], 'kospi', { nowMs }) });
  const assetMoves = ledgerSessionMoves(read.moves || [], root?.[MARKET_DAY.key]).map((row) => (row.label === '코스피' ? koreaAssetMove(row, krChip, nowMs) : row));
  renderMovesLine(doc, doc.getElementById('briefing-drivers-line'), [...assetMoves, ...liveMoves(root?.[MARKET_DAY.key], nowMs)]);
  const drivers = doc.getElementById('briefing-driver-rows');
  const observedOn = Object.fromEntries((read.facts || []).map((fact) => {
    const alignment = fact.observedAt ? alignInput(fact.observedAt, read.asOf) : null;
    return [fact.label, alignment && alignment.status !== 'aligned' ? shortDate(alignment.date) : null];
  }));
  if (drivers) {
    drivers.replaceChildren(...(read.drivers || []).filter((row) => row.values.length).map((row) => {
      const box = el(doc, 'div', null, 'briefing-driver');
      box.dataset.axis = row.id;
      box.append(el(doc, 'div', row.title, 'briefing-driver-title'));
      const values = el(doc, 'div', null, 'briefing-driver-values');
      for (const [label, value] of row.values) {
        const pair = el(doc, 'span', null, 'briefing-driver-value');
        const ownDay = observedOn[label];
        pair.append(el(doc, 'span', label, 'briefing-driver-key'), doc.createTextNode(` ${value}${ownDay ? `, ${ownDay} 기준` : ''}`));
        values.append(pair);
      }
      box.append(values);
      if (row.context) box.append(el(doc, 'div', row.context, 'briefing-driver-context'));
      return box;
    }));
  }

  // 4. Next checks — the next release drawn as a fork, then what the tape itself asks to confirm.
  const checks = doc.getElementById('briefing-check-list');
  if (checks) {
    // Dated releases live in the schedule right below (with their 'why'); repeating them here read
    // the same CPI line twice. Checks are what the tape itself asks to confirm, plus one pointer to the next release.
    // v59.51 (area H): the next release has one selector, the scenario model's nextEvent (the screen's own pick from the
    // schedule could name another release). It is named with what each of the two leading branches needs from it.
    const items = [...(read.checks || [])];
    let split = null;
    let xr = null;
    try {
      xr = interpretation?.crossroads || crossroadsForRoot(root, { nowMs });
      const event = xr?.nextEvent;
      const sideOf = (item) => { const trigger = item.triggers.find((row) => row.id === event.id); return trigger ? { title: item.title.split(' — ')[0], text: trigger.text } : null; };
      let sides = event ? (xr.items || []).filter((item) => item.id === xr.leadId || item.id === xr.altId).map(sideOf).filter(Boolean) : [];
      // The next release may test branches other than the lead and the alternative (11/10 CPI vs a growth/AI tie);
      // its own branches are named then, at most three.
      if (event && !sides.length) sides = (xr.items || []).map(sideOf).filter(Boolean).slice(0, 3);
      const [, m, d] = String(event?.date || '').split('-').map(Number);
      if (event) split = { when: event.when || (m && d ? `${m}/${d}` : ''), name: event.name, sides, zone: releaseZones(event.id, root._aioMacroHistory || null) };
    } catch (_) { split = null; }
    // Tonight first (DESIGN §4 브리핑 6): the schedule's items of the next twelve hours, then the next release's fork, then
    // the tape's own checks. The dated rows below stay the raw table.
    const tonight = tonightRows(schedule, nowMs).filter((row) => !(split && xr?.nextEvent?.id && String(row.id).includes(xr.nextEvent.id)));
    // A row past midnight in Korea is tomorrow's small hours, not tonight ("오늘 밤 04:00", the FOMC decision).
    const kstDay = (ms) => Math.floor((ms + 9 * 3600000) / 86400000);
    const tonightWord = (row) => (kstDay(row.atMs) > kstDay(nowMs) ? '내일' : '오늘 밤');
    const lines = [...tonight.map((row) => el(doc, 'li', `${tonightWord(row)} ${row.when.replace(/^\d+\/\d+\([^)]*\)\s*/, '')} ${row.label}`, 'briefing-check-tonight')),
      ...(split ? [forkNode(doc, split)] : []), ...items.slice(0, BRIEFING_CHECKS).map((text) => el(doc, 'li', text))];
    checks.replaceChildren(...(lines.length ? lines : [el(doc, 'li', '특별히 확인할 변화가 없습니다.')]));
    // v60.85 (14-1 follow-up): the branch lists of the next events and the themes each path favours are 시장 상태 ›
    // 시나리오's and 테마's; this section keeps tonight, the next release's gauge and three checks, then one link.
    doc.getElementById('briefing-xr-themes')?.remove();
    if (split) {
      const go = el(doc, 'button', '예상과 결과 갈래 전체 → 시장 상태 › 시나리오', 'flow-next-link briefing-branches-link');
      go.type = 'button';
      go.id = 'briefing-xr-themes';
      go.addEventListener('click', () => globalThis._aioShowPageView?.('page-signal', 'story', { byReader: true }));
      checks.insertAdjacentElement('afterend', go);
    }
  }
  // I21: the checks and asset groups continue to the screens that explain them (#briefing-next, hidden while empty).
  renderNextSteps(doc, doc.getElementById('briefing-next'), briefingFlow({ read }).next);
  page.dataset.aioBriefingRenderer = 'native-read';
  // The report's figures load with their own chunk (the opening read and the chart), so the news screen does not carry them.
  const rerender = () => { if (page.classList?.contains('active')) renderBriefingRead({ documentRef: doc, root, store }); };
  import('./briefing-report.js').then(({ renderBriefingReport }) => renderBriefingReport({ documentRef: doc, root, store, interpretation, read, schedule, nowMs, rerender })).catch(() => {});
  if (typeof root._aioRenderMarketAnalysisSinks === 'function') {
    try { root._aioRenderMarketAnalysisSinks(); } catch (_) {}
  }
}

// One owner per fact: 1·5-day bars here repeated the price rows of 오늘 and 매크로. The section
// says the session's strongest and weakest priced asset (the dollar and the won have no good or bad side and stay out)
// and the 10-year yield's move, each dated, then links to 매크로.
// A row closed on another date than the line's first row names it — in the sentence and on the strip's ticks alike (the
// strip printed "코스피 +1.2%", the 12/1 move, under "11/30 종가 1일").
const movedName = (row, base) => `${row.label}${row.basis ? `(${row.basis})` : row.asOf && base && row.asOf !== base ? `(${shortDate(row.asOf)})` : ''}`;
// A 24-hour asset's live move against the close, from the ledger (market-day facts.js basis 'live'): its own basis words
// ("12/2 종가 대비 지금, 22:40 관측"; past the "지금" age the moment's day instead, live-basis.js), never read as a close.
export function liveMoves(day, nowMs = Date.now()) {
  return (Array.isArray(day?.facts) ? day.facts : []).filter((fact) => fact?.kind === 'price' && fact.basis === 'live' && Number.isFinite(fact.change))
    .map((fact) => ({ label: fact.label, unit: '%', asOf: fact.date, d1: fact.change, d5: null, basis: liveBasis(fact, nowMs).text }));
}
// The read's move rows by the day ledger's asset ids (market-day facts.js `asset`).
const LEDGER_ASSET = Object.freeze({ 'S&P 500': 'spx', 'WTI': 'wti', '금': 'gold', '코스피': 'kospi', '달러 지수': 'dxy', '원/달러': 'usdkrw', '미 10년물': 'tnx' });
/**
 * A row whose close is older than the line's session (the first row's date) takes the day ledger's move of that session
 * when the ledger has it: 12/11 morning the row printed "금(12/9) +0.1%" — the last close the history held — beside the
 * ledger's 12/10 gold move. A row on its own later basis (a Korean session) or with no ledger value keeps its date.
 */
export function ledgerSessionMoves(moves = [], day = null) {
  const base = moves[0]?.asOf || null;
  const facts = Array.isArray(day?.facts) ? day.facts : [];
  if (!base || !facts.length) return moves;
  return moves.map((row) => {
    if (!row?.asOf || row.asOf >= base) return row;
    const fact = facts.find((item) => item?.kind === 'price' && item.asset === LEDGER_ASSET[row.label] && item.date === base && item.basis !== 'live' && Number.isFinite(item.change));
    return fact ? { ...row, asOf: base, d1: fact.change, d5: null } : row;
  });
}

export function movesLine(moves = []) {
  const base = moves[0]?.asOf || null;
  const name = (row) => movedName(row, base);
  const priced = moves.filter((row) => row.unit === '%' && !row.neutral && Number.isFinite(row.d1)).sort((a, b) => b.d1 - a.d1);
  const rate = moves.find((row) => row.unit === 'bp' && Number.isFinite(row.d1));
  const parts = priced.length > 1 ? [`가장 강한 ${name(priced[0])} ${fmtMove(priced[0].d1, '%')}`, `가장 약한 ${name(priced.at(-1))} ${fmtMove(priced.at(-1).d1, '%')}`]
    : priced.map((row) => `${name(row)} ${fmtMove(row.d1, '%')}`);
  // The rate is its own sentence, so no sentence carries more than three figures (DESIGN 2026-12-02 §5).
  const lead = parts.length ? `${base ? `${shortDate(base)} 종가` : '최근 종가'}, ${parts.join(', ')}.` : '';
  const after = rate ? `${lead ? '' : `${base ? `${shortDate(base)} 종가` : '최근 종가'} `}${name(rate)} ${fmtMove(rate.d1, 'bp')}.` : '';
  return [lead, after].filter(Boolean).join(' ');
}

// One row: the label, one tick per priced asset on one scale (weakest and strongest named, each with its own basis when
// other) and the link. The section's one sentence is the sector row's; the 10-year is the head's chip.
function renderMovesLine(doc, node, moves) {
  if (!node) return;
  const text = movesLine(moves);
  node.hidden = !text;
  if (!text) { node.replaceChildren(); return; }
  const link = el(doc, 'button', '매크로에서 보기', 'flow-next-link');
  link.type = 'button';
  link.dataset.action = 'showPage';
  link.dataset.arg = 'macro';
  const line = el(doc, 'p', null, 'br-row__text');
  line.append(link);
  node.replaceChildren(el(doc, 'span', '자산', 'br-row__label'), moveStrip(doc, movesStripItems(moves), { name: '자산' }), line);
}

/** The strip's ticks: each priced asset's one-session move, named as the sentence names it (with its own date when other). */
export const movesStripItems = (moves = []) => moves.filter((row) => row.unit === '%' && !row.neutral && Number.isFinite(row.d1))
  .map((row) => ({ label: movedName(row, moves[0]?.asOf || null), value: row.d1 }));

function fmtMove(value, unit) {
  if (!Number.isFinite(value)) return '—';
  // A move that rounds to zero is printed unsigned (원/달러 -0.03% once read "-0.0%"); the shared formatter owns that rule.
  return signedText(value, unit === 'bp' ? 0 : 1, unit);
}
