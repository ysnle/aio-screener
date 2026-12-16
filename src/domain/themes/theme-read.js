// 테마 읽기: the sentences the 테마와 섹터 screen says about a theme and about the day's money, each built from typed claims
// by one rule, so the summary, the scenario view, the theme detail and the chat print the same sentence and the screen still
// says what happened and why with the AI reading empty.
// - themeReadSaid: one theme in one sentence from three inputs, all over the same month — price direction (the members'
//   one-month median, the theme's one face figure), estimate revisions (members leaning up and down over four weeks,
//   group-revisions.js's member rule through theme-criteria.js revisionCounts) and the rate state (the 10-year's
//   20-session move against the theme's rate-sensitive exposure). The revisions clause always reads the price direction:
//   rising estimates under a falling price say what presses the price, not "the price move has rising estimates with it".
//   A session's event explains only that session (themeDayOwnMove), never the month.
// - themeFlowSaid: the session's money — the group it left and the group it went to, only when they stood apart from the
//   all-theme reference — and whether the longer windows agree.
// - themeScenarioSaid (theme-scenario-said.js, re-exported): the lead macro scenario, the themes it burdens and favours, and
//   whether the month's returns agreed — its own module because the boot playbook prints it.
// Pure; no figure is printed except from a claim.
import { claim, say, sayJoin, NOTHING } from '../shared/claim.js';
import { displayedPct, finiteNumber as finite, median } from '../shared/number.js';
import { shortDate } from '../content/date-labels.js';
import { stampDay } from '../shared/session-date.js';
import { withAndParticle, withSubjectParticle, withTopicParticle } from '../content/korean-particle.js';
import { ROTATION_GROUPS, ROTATION_RULES } from '../market/rotation/rotation-read.js';
import { groupReason } from '../market/day/move-reason.js';
import { monthWindowName, themeMedianName } from '../content/display-names.js';
import { RULES } from '../rules/thresholds.js';
import { firstOfSessionsEndingAt } from '../market/session/market-calendar.js';
import { fitsHead } from '../content/head-sentence.js';
import { APP_READING } from '../content/value-bands.js';

export { themeScenarioSaid } from './theme-scenario-said.js';

export const THEME_READ_RULES = Object.freeze({
  // A one-month median inside ±flatPct is "거의 그대로", neither rise nor fall.
  flatPct: 1,
  // The exposure tags whose stocks a rising 10-year rate presses (exposures.js: 할인율 민감, 금리 민감 배당).
  rateSensitive: Object.freeze(['growth', 'yield']),
  // A member that is not a named leader is representative of the theme's session only when its own move is this large (%).
  eventMovePct: 5
});
const R = THEME_READ_RULES;

const direction = (value) => (finite(value) == null ? null : value >= R.flatPct ? 'up' : value <= -R.flatPct ? 'down' : 'flat');

/**
 * The rate state a theme sits under: the 시장 상태 rates axis (market-read.js; the same verdict 오늘, 매크로 and the
 * chain say: 부담 or 우호) on a theme whose exposure is rate-sensitive. A 10-year fall that comes with falling stocks
 * (the axis's growth-scare hold) is no tailwind. null otherwise.
 */
export function themeRateState(regime = null, tags = []) {
  if (!(tags || []).some((tag) => R.rateSensitive.includes(tag))) return null;
  const axis = (regime?.axes || []).find((row) => row?.id === 'rates');
  if (axis?.state === 'burden') return Object.freeze({ dir: 'up', name: '금리 부담' });
  if (axis?.state === 'favorable' && !axis.growthScare) return Object.freeze({ dir: 'down', name: '금리 하락' });
  return null;
}

// A 왜 row's event in a few words: a report row is the company's 실적 반응; an unnamed regulatory event keeps its topic
// ("의회 청문회 규제·조사" → 의회 청문회); anything else is the row's first event as the ledger says it.
// A row whose move was its group's (why-rows.js `reason.kind` 'group', move-reason.js) names the group's cause, not the
// member ("오픈AI 매출 부진 보도"), and none when the group had none; a reported cause of its own keeps the member's name.
function eventName(row) {
  const reason = row?.reason;
  if (reason?.kind === 'group') {
    if (reason.cause?.word) return { name: `${reason.cause.word} 보도`, results: false, group: true };
    // The member's own fitting event the group move was said under (move-reason.js `lead`: 12/11 브로드컴 "실적 발표 소식에
    // 반도체 동반 상승") is that company's reason, never the group's.
    const fit = reason.items?.[0]?.label;
    return fit ? { name: `${row.label} ${fit}`, word: fit, results: false } : null;
  }
  if (reason?.kind === 'own' && reason.cause?.word) return { name: `${row.label} ${reason.cause.word} 보도`, word: `${reason.cause.word} 보도`, results: false };
  const first = String(row?.what?.text || '').split(', ')[0].trim();
  if (row?.results && (!first || /실적/.test(first))) return { name: `${row.label} 실적 반응`, word: '실적 반응', results: true };
  if (!first) return null;
  const topics = /\s규제·조사$/.test(first) ? first.replace(/\s+규제·조사$/, '').split('·')[0] : '';
  return { name: `${row.label} ${topics || first}`, word: topics || first, results: false };
}

/**
 * The theme's event of the session explained, from that session's 왜 rows (why-rows.js whyRows: company events, scheduled
 * events, a report before the session with the move it drew). A row qualifies when (a) its move is the session's own
 * close-to-close change (a reaction quoted with its own word, 장전 or 시간외, is the next session's), (b) it is a member's
 * and that member is representative — a named leader, or a member whose own move is at least eventMovePct — and (c) its
 * move points the way `dir` says. A cause two members share wins, else the largest move. { name, move, results } or null: no qualifying row, no cause.
 * With `day` and `group` ('theme:ai_infra') the ledger's group move of that group decides first (move-reason.js groupReason,
 * the cause 오늘 and 브리핑 give the same group): 12/4 the 요약 head blamed 오라클's credit report for AI 인프라's fall
 * because its rotation group leaves out the chips, so no second member shared 오픈AI 매출 부진. A cause only one member
 * has is returned with `member: true` and its `word`: it is that company's reason, never the group's.
 */
export function themeEventCause(rows = [], { members = [], leaders = [], dir = 0, day = null, group = null } = {}) {
  const inTheme = new Set((members || []).map((sym) => String(sym).toUpperCase()));
  const lead = new Set((leaders || []).map((sym) => String(sym).toUpperCase()));
  const ledger = day && group && dir ? groupReason(day, group, { change: dir }) : null;
  if (ledger) {
    const name = `${ledger.word} 보도`;
    const withIt = (Array.isArray(rows) ? rows : []).filter((row) => row?.sym && inTheme.has(String(row.sym).toUpperCase()) && row.reason?.kind === 'group' && row.reason.cause?.word === ledger.word)
      .sort((a, b) => (lead.has(String(b.sym).toUpperCase()) - lead.has(String(a.sym).toUpperCase())) || Math.abs(b.change) - Math.abs(a.change));
    return Object.freeze({ name, word: name, move: ledger.fact.change, results: false, group: true, member: false, who: withIt[0]?.label || null });
  }
  const qualified = (Array.isArray(rows) ? rows : [])
    .filter((row) => row?.sym && inTheme.has(String(row.sym).toUpperCase()) && !row.basis && finite(row.change) != null && Math.sign(row.change) === Math.sign(dir) && dir !== 0)
    .filter((row) => lead.has(String(row.sym).toUpperCase()) || Math.abs(row.change) >= R.eventMovePct)
    .map((row) => ({ row, said: eventName(row) }))
    .filter(({ said }) => said);
  // A cause two or more members share names the group's day over one member's own story (12/4: 오픈AI 매출 부진 보도 on
  // 엔비디아 and 브로드컴, not 오라클's credit report though 오라클 fell most); the largest move decides within each.
  const shared = new Map();
  for (const { said } of qualified) shared.set(said.name, (shared.get(said.name) || 0) + 1);
  const best = qualified.sort((a, b) => ((shared.get(b.said.name) >= 2) - (shared.get(a.said.name) >= 2)) || Math.abs(b.row.change) - Math.abs(a.row.change))[0];
  if (!best) return null;
  // A group cause names a member that moved with it, a named leader first (엔비디아 over the larger AMD move).
  const named = best.said.group ? (Array.isArray(rows) ? rows : []).find((row) => row?.sym && lead.has(String(row.sym).toUpperCase()) && row.reason?.kind === 'group' && row.reason.cause?.word && `${row.reason.cause.word} 보도` === best.said.name) : null;
  return Object.freeze({ name: best.said.name, word: best.said.word || best.said.name, move: best.row.change, results: best.said.results, group: !!best.said.group,
    member: !best.said.group && (shared.get(best.said.name) || 0) < 2, who: (named || best.row).label });
}

/**
 * A theme's one-month window by its sessions' dates ("11/10~12/10 한 달", display-names.js monthWindowName): the rows'
 * ret1m spans RULES.recentReturns.monthSessions sessions ending at `asOf` on `market`'s calendar. Every theme surface that
 * prints a theme's month (the read, the stage list, the stage table) names it so, beside the rotation's dated 20 sessions.
 */
export function themeMonthWindow(asOf, market = 'US') {
  const end = stampDay(asOf);
  const first = end ? firstOfSessionsEndingAt(end, RULES.recentReturns.monthSessions, market) : null;
  return monthWindowName(first ? shortDate(first) : '', end ? shortDate(end) : '');
}

/**
 * The claims one theme's sentence is built from: { price, revisions, rates }, each null when absent.
 * @param {{ subject: string, ret1m?: number|null, asOf?: string|null, revisions?: {up:number, down:number}|null,
 *   rates?: {dir:'up'|'down', name:string}|null }} input
 */
export function themeReadClaims({ subject, ret1m = null, asOf = null, revisions = null, rates = null } = {}) {
  const price = finite(ret1m) == null ? null : { dir: direction(ret1m), claim: claim({ subject, measure: 'memberMedian1m', asOf, figures: [{ value: ret1m, unit: 'pct', basis: 'memberMedian1m', label: '한 달' }] }) };
  const rev = revisions && finite(revisions.up) != null && finite(revisions.down) != null
    ? { dir: revisions.dir || (revisions.up > revisions.down ? 'up' : revisions.down > revisions.up ? 'down' : 'even'),
      claim: claim({ subject, measure: 'membersRevising4w', asOf, figures: [{ value: revisions.up, unit: 'level', digits: 0, basis: 'membersUp4w', label: '상향 우위 종목' }, { value: revisions.down, unit: 'level', digits: 0, basis: 'membersDown4w', label: '하향 우위 종목' }] }) }
    : null;
  return { price, revisions: rev, rates: rates || null };
}

/**
 * One theme in one sentence (at most three figures: the month and the two revision counts). NOTHING without the price.
 * The only cause named is one measured over the same month and pushing the same way as the price: the rate state (the
 * 10-year's 20-session move) on a rate-sensitive theme. A session's member event never explains the month (12/8: "11/9~12/8
 * 한 달 -2.6% — 실적보다 마이크론 AI 칩 자금 조달·자본이 누르는 쪽" named one stock's unconfirmed report of one day as
 * twenty sessions' reason); the day's event is the 왜 block's day line (themeDayOwnMove). Without a same-month cause the
 * sentence says only what the revisions rule out and leaves the reason open.
 */
export function themeReadSaid(input) {
  const { price, revisions, rates } = themeReadClaims(input);
  if (!price) return NOTHING;
  const sameWay = (dir) => [rates && (dir === 'down' ? rates.dir === 'up' : rates.dir === 'down') ? rates : null].filter(Boolean);
  const pushing = price.dir === 'flat' ? [] : sameWay(price.dir);
  const cause = pushing.map((one) => one.name).join('·');
  const rev = revisions ? say('상향 {r}종목·하향 {r.1}종목', { r: revisions.claim }) : null;
  const m = price.claim;
  // The month names its sessions' dates the way the session tiles name theirs ("12/4 하루" beside "11/5~12/4 한 달",
  // display-names.js monthWindowName): the 테마 안 갈림 line under it compounds 20 sessions (11/6~12/4) of the same members.
  // With the theme's name and member count the month is said by its group and basis (themeMedianName), the way 종목's
  // month line and the session tiles say theirs.
  const window = themeMonthWindow(input?.asOf, /^theme:KR:/.test(String(input?.subject || '')) ? 'KR' : 'US');
  const span = input?.name && input?.count > 1 ? withTopicParticle(themeMedianName(input.name, input.count, window)) : `주가는 ${window}`;
  if (!rev) {
    if (!cause) return say('{s} {m}입니다.', { s: span, m });
    return say(price.dir === 'down' ? '{s} {m}이고, {c} 누르는 쪽입니다.' : '{s} {m}이고, {c} 끌어올린 쪽입니다.', { s: span, m, c: withSubjectParticle(cause) });
  }
  if (price.dir === 'flat') {
    return say('{s} {m}로 거의 그대로이고, 이익 전망은 {w}({rev}).', { s: span, m, rev, w: revisions.dir === 'up' ? '상향이 더 많습니다' : revisions.dir === 'down' ? '하향이 더 많습니다' : '오르내림이 비슷합니다' });
  }
  if (price.dir === 'down') {
    if (revisions.dir === 'up') return say('이익 전망은 오르는데({rev}) {s} {m}입니다 — {tail}.', { s: span, rev, m, tail: !cause ? '이익 전망이 누른 하락은 아닙니다' : `실적보다 ${withSubjectParticle(cause)} 누르는 쪽입니다` });
    if (revisions.dir === 'down') return say('{s} {m}이고 이익 전망도 내려갑니다({rev}). {app}: 실적이 꺾이는 하락입니다.', { s: span, m, rev, app: APP_READING });
    return say('{s} {m}이고 이익 전망은 오르내림이 비슷합니다({rev}){tail}.', { s: span, m, rev, tail: cause ? ` — ${withSubjectParticle(cause)} 누르는 쪽입니다` : '' });
  }
  if (revisions.dir === 'up') return say('{s} {m}이고 이익 전망도 함께 오릅니다({rev}). {app}: 실적이 받치는 상승입니다.', { s: span, m, rev, app: APP_READING });
  if (revisions.dir === 'down') return say('{s} {m}인데 이익 전망은 내려갑니다({rev}). {app}: 실적 근거가 약한 상승입니다.', { s: span, m, rev, app: APP_READING });
  return say('{s} {m}이고 이익 전망은 오르내림이 비슷합니다({rev}).', { s: span, m, rev });
}

/**
 * The 왜 block's reading of the four-week revisions: the counts and what they say about earnings, without contradicting
 * the cause the head names (a report reaction is an earnings matter, so the counts then only say the estimates hold).
 */
export function themeRevisionRead(counts, event = null) {
  const up = finite(counts?.up), down = finite(counts?.down);
  if (up == null || down == null || up + down <= 0) return '';
  // What the counts say (the estimates hold, lean neither way) follows a dash; what they say about the price is the app's
  // reading and is labelled so (review A-05).
  const counted = `4주 동안 이익 전망을 올린 종목이 ${up}개, 내린 종목이 ${down}개입니다`;
  if (up >= down * 2 && !event?.results) return `${counted}. ${APP_READING}: 실적 쪽은 받치고 있어 주가를 움직이는 것은 실적 밖의 일입니다.`;
  if (down >= up * 2) return `${counted}. ${APP_READING}: 실적 전망이 꺾이고 있어 주가 약세에 실적 근거가 있습니다.`;
  return `${counted} — ${up >= down * 2 ? '이익 전망은 받치고 있습니다' : '실적 전망은 어느 쪽으로도 기울지 않았습니다'}.`;
}

// The one-session band: a group or a theme stands apart from its session only past the rotation read's one-session lead
// line against the all-theme reference (ROTATION_RULES d1 leadPp, 1.5%p — the line that makes 요약's 앞선 곳/뒤처진 곳).
// Inside it the session is the market's, not the group's: no money left it and no cause of its own is said.
export const DAY_BAND_PP = ROTATION_RULES.windows.find((win) => win.id === 'd1').leadPp;

/**
 * The all-theme reference of one US session: the median one-session return of every non-Korean member the ledger
 * carries (rotation-read.js cells.market on the one-session window). null without the session on the ledger's dates.
 */
export function universeDayMedian(recent, session) {
  const at = Array.isArray(recent?.dates?.US) ? recent.dates.US.indexOf(session) : -1;
  if (at < 0 || !recent?.rows) return null;
  const values = Object.entries(recent.rows).filter(([sym]) => !/\.K[SQ]$/.test(sym))
    .map(([, rets]) => (Array.isArray(rets) ? finite(rets[at]) : null)).filter((value) => value != null);
  return values.length >= ROTATION_RULES.minMembers ? median(values) : null;
}

/**
 * Whether a theme's session move is its own, so a session cause may be said of it: at least DAY_BAND_PP from the
 * reference and the same way as the move (without a reference, from zero). 12/8: 반도체 -0.2% against -0.0% is not.
 */
export function themeDayOwnMove(move, reference = null) {
  if (finite(move) == null || move === 0) return false;
  const gap = finite(reference) == null ? move : move - reference;
  return Math.sign(gap) === Math.sign(move) && Math.abs(gap) >= DAY_BAND_PP;
}

const groupClaim = (read, win, id) => claim({ subject: `rotation:${id}`, measure: 'groupMedian1d', asOf: read.asOf,
  figures: [{ value: win.cells[id].median, unit: 'pct', basis: 'groupMedian1d', label: read.labelOf(id) }] });

/**
 * 테마와 섹터 › 요약's head: where the session's money left and where it went (the groups furthest behind and ahead of the
 * all-theme reference, two figures), then whether five sessions tell the same story (no figure). NOTHING without the
 * one-session read. Money "left" a group only past the one-session line (DAY_BAND_PP behind the reference) and "went" to
 * one only past it the other way; otherwise the head says who moved (withinBandHead).
 * `causeOf(groupId, dir)` names the session's member event of a group (themeEventCause's name, or null); the group the
 * money left is then said with it, so the head carries its why without another figure.
 */
export function themeFlowSaid(read, { causeOf = null } = {}) {
  const day = read?.windows?.find((win) => win.id === 'd1');
  if (!day?.state || !Number.isFinite(day.cells?.market?.median)) return NOTHING;
  const d = shortDate(read.asOf);
  const ids = ROTATION_GROUPS.map((spec) => spec.id).filter((id) => day.cells[id]).sort((a, b) => day.rel[b] - day.rel[a]);
  if (ids.length < 2) return NOTHING;
  if (day.state.startsWith('together')) {
    // Every group one way: the group furthest that way carried the session (its cause first, leaderWhy).
    const up = day.state === 'together-up';
    return sayJoin([say(up ? '{d} 모든 묶음이 올랐습니다.' : '{d} 모든 묶음이 내렸습니다.', { d }), leaderWhy(read, day, up ? ids[0] : ids.at(-1), causeOf)].filter(Boolean), ' ');
  }
  const top = ids[0], bottom = ids.at(-1);
  // The weakest group stood apart only when it is behind the reference past the one-session line (behind(): the line
  // rotation-read.js draws its laggards with). 12/8: 반도체 -0.2% against 테마 종목 전체 -0.0% was said as "반도체에서
  // 돈이 빠졌습니다" and given 마이크론's report as its why; inside the line the head leads with the groups that moved and
  // names no cause.
  if (!behind(day, bottom)) return sayJoin([withinBandHead(read, day, { d, ids, bottom }), ahead(day, top) ? leaderWhy(read, day, top, causeOf) : null, withinBandTail(read, day, top)].filter(Boolean), ' ');
  const way = Math.sign(day.cells[bottom]?.median ?? 0) || -1;
  const found = typeof causeOf === 'function' ? causeOf(bottom, way) : null;
  // A group's cause names the group's move; a cause only one member had is said as that company's, after the head.
  const member = found && typeof found === 'object' && found.member && found.who && found.word ? found : null;
  const cause = member ? null : (typeof found === 'object' && found ? found.name : found) || null;
  const head = flowHead(read, day, { d, top, bottom, cause, ids });
  const own = member ? say(`{w} ${/(보도|반응)$/.test(member.word) ? member.word : `${member.word} 소식`}에 ${way < 0 ? '내렸습니다' : '올랐습니다'}.`, { w: withTopicParticle(member.who) }) : null;
  // Without a cause of the group the money left, another falling group's own cause (the ledger's group move, never one
  // member's) says why the day fell, if the ledger has one.
  const other = !cause && !member && typeof causeOf === 'function' ? otherGroupCause(read, day, ids, { top, bottom, causeOf }) : null;
  const week = read.windows.find((win) => win.id === 's5');
  const month = read.windows.find((win) => win.id === 's20');
  // With no cause in the ledger, a session every group moved the same way is said with the groups that led that way over
  // five sessions (12/10: every group fell, 반도체·AI 인프라 led the five-session fall) — the move's carriers, not a guess.
  const together = !cause && !member && !other ? sameWayLed(read, day, ids, week) : null;
  // No cause on the falling side (12/11: 그 밖 응용 소프트웨어 -1.7% beside 반도체 +2.6%, a mixed day): the group ahead says
  // why it moved, or that it carried the session.
  const leader = !cause && !member && !other && !together && ahead(day, top) ? leaderWhy(read, day, top, causeOf) : null;
  const name = read.labelOf(bottom);
  const tail = week?.leaders?.includes(bottom) ? say('5거래일로 보면 {g} 아직 테마 전체보다 위에 있어, 약세로 단정하기 어렵습니다. 격차가 줄어드는지 봅니다.', { g: withSubjectParticle(name) })
    : month?.laggards?.includes(bottom) ? say('{g} 20거래일 수익률도 테마 전체보다 낮아 하루만의 약세로 보기 어렵습니다. 최근 5거래일 격차가 줄어드는지 확인할 때입니다.', { g: withTopicParticle(name) })
      : say('하루만으로 약세가 이어질지 판단하기 어렵습니다. 5거래일 수익률도 뒤처지는지 봅니다.');
  return sayJoin([head, own, other, together, leader, tail].filter(Boolean), ' ');
}

/**
 * Why the group ahead of the reference moved: its ledger cause (themeEventCause through `causeOf`), a member's own event
 * said as that company's, else that the group carried the session — a fact of the day bars, no cause invented.
 */
function leaderWhy(read, day, top, causeOf) {
  const way = Math.sign(day.cells[top]?.median ?? 0);
  if (!way) return null;
  const name = read.labelOf(top);
  const found = typeof causeOf === 'function' ? causeOf(top, way) : null;
  const verb = way < 0 ? '내렸습니다' : '올랐습니다';
  if (found && typeof found === 'object' && found.member && found.who && found.word) {
    return say(`{g} 안에서는 {w} ${/(보도|반응)$/.test(found.word) ? found.word : `${found.word} 소식`}에 ${verb}.`, { g: name, w: withSubjectParticle(found.who) });
  }
  const cause = (typeof found === 'object' && found ? found.name : found) || null;
  if (cause) return say(`{g} {c} 영향으로 ${verb}.`, { g: withTopicParticle(name), c: cause });
  return say(`하루 흐름은 {g} 이끌었습니다.`, { g: withSubjectParticle(name) });
}

/**
 * "묶음이 모두 내린 날이고, 5거래일 하락은 반도체·AI 인프라가 이끌었습니다.": when every group and the reference moved one
 * way on the session, the groups past the five-session line that way (the s5 window's laggards on a fall, leaders on a
 * rise) whose own five-session median went that way too, furthest first, at most two. null otherwise.
 */
function sameWayLed(read, day, ids, week) {
  const values = [...ids, 'market'].map((id) => day.cells[id]?.median);
  if (!values.every(Number.isFinite)) return null;
  const way = values.every((value) => value < 0) ? -1 : values.every((value) => value > 0) ? 1 : 0;
  if (!way || !week) return null;
  const side = way < 0 ? week.laggards || [] : week.leaders || [];
  const led = ids.filter((id) => side.includes(id) && Math.sign(week.cells?.[id]?.median ?? 0) === way && Number.isFinite(week.rel?.[id]))
    .sort((a, b) => way * (week.rel[b] - week.rel[a])).slice(0, 2);
  if (!led.length) return null;
  return say(`묶음이 모두 ${way < 0 ? '내린' : '오른'} 날이고, 5거래일 ${way < 0 ? '하락' : '상승'}은 {g} 이끌었습니다.`, { g: withSubjectParticle(led.map((id) => read.labelOf(id)).join('·')) });
}

// A group ahead of / behind the all-theme reference past the one-session line (the d1 window's leaders and laggards).
const ahead = (day, id) => Number.isFinite(day.rel?.[id]) && day.rel[id] >= DAY_BAND_PP;
const behind = (day, id) => Number.isFinite(day.rel?.[id]) && day.rel[id] <= -DAY_BAND_PP;
// The groups that print the same one-day value as `id` (one decimal), named together: a superlative ("가장 크게 내렸습니다")
// over one of two groups both at -5.5% picks one of a tie.
const tiedLabel = (read, day, id, ids = []) => {
  const value = displayedPct(day.cells[id]?.median);
  return [id, ...ids.filter((other) => other !== id && Number.isFinite(day.cells[other]?.median) && displayedPct(day.cells[other].median) === value)].map((one) => read.labelOf(one)).join('·');
};
const firstFitting = (variants) => variants.find((v) => fitsHead(say(v[0], v[1]).text)) || variants.at(-1);
const pickHead = (variants) => { const [head, slots, rest] = firstFitting(variants); return sayJoin([say(head, slots), ...(rest ? [say(rest[0], rest[1])] : [])], ' '); };
// The particle a label takes, for a figure set between the label and its particle ("사이버보안(+4.9%)이").
const particleOf = (fn, word) => fn(word).slice(word.length);

/**
 * The head when no group fell behind the reference past the one-session line: the groups ahead of it past the line
 * (at most two, furthest first) lead the sentence and the weakest group is said as close to the reference — no from→to
 * transfer and no cause. Without a group ahead the groups stayed together. `ids`: the groups, furthest ahead first.
 */
function withinBandHead(read, day, { d, ids, bottom }) {
  const lead = ids.filter((id) => id !== bottom && ahead(day, id));
  if (!lead.length) return say('{d} 묶음 모두 테마 종목 전체와 차이가 작았습니다. 한쪽으로 끌어간 묶음은 없었습니다.', { d });
  const top = lead[0];
  const to = tiedLabel(read, day, top, ids), from = tiedLabel(read, day, bottom, ids);
  const b = groupClaim(read, day, top), a = groupClaim(read, day, bottom);
  const up = (day.cells[top]?.median ?? 0) > 0;
  const second = up ? lead.slice(1).find((id) => (day.cells[id]?.median ?? 0) > 0) : null;
  // The weakest group inside the line is close to the reference; past it (every group ahead) it is ahead too.
  const weakest = `가장 약한 {from}도 {a}로 테마 종목 전체${ahead(day, bottom) ? '보다 앞섰습니다' : '와 차이가 작았습니다'}.`;
  const flat = [weakest, { from, a }];
  if (!up) return pickHead([['{d} {to} 가장 덜 내렸습니다({b}).', { d, to: withSubjectParticle(to), b }, flat]]);
  if (!second) return pickHead([['{d} {to}만 앞서 올랐습니다({b}).', { d, to, b }, flat]]);
  const next = read.labelOf(second), c = groupClaim(read, day, second);
  return pickHead([
    ['{d} {to}({b}){p} {next}({c}){q} 앞서 올랐습니다.', { d, to, b, p: particleOf(withAndParticle, to), next, c, q: particleOf(withSubjectParticle, next) }, flat],
    ['{d} {to} 가장 크게 올랐습니다({b}).', { d, to: withSubjectParticle(to), b }, [`{next}도 {c}로 뒤를 이었고, ${weakest}`, { next, c, from, a }]]
  ]);
}

/** What to check next after a within-band head: whether the group ahead also leads over five sessions. */
function withinBandTail(read, day, top) {
  if (!ahead(day, top)) return say('뚜렷한 우세가 없어 5거래일 수익률에서 차이가 벌어지는지 봅니다.');
  const week = read.windows.find((win) => win.id === 's5');
  return week?.leaders?.includes(top) ? say('{g} 5거래일 수익률도 테마 전체보다 높아 하루만의 강세로 보기 어렵습니다. 격차가 더 벌어지는지 봅니다.', { g: withTopicParticle(read.labelOf(top)) })
    : say('하루 차이만으로 추세를 판단하기 어렵습니다. 5거래일 수익률도 테마 전체를 앞서는지 봅니다.');
}

/**
 * The head of themeFlowSaid when the weakest group fell behind the reference past the line, by the signs of the two
 * ends: money left one group for another only when the receiving group rose and stood ahead past the same line; when it
 * fell too it fell less (12/7: "사이버보안에서 돈이 빠지고(-6.7%) 엔터프라이즈 SaaS로 갔습니다(-1.3%)"), and when every
 * group rose the weakest rose less. The first sentence fits HEAD_MAX_CHARS for any label and date; what does not fit
 * (the cause, the second group) opens the next sentence.
 */
function flowHead(read, day, { d, top, bottom, cause, ids = [] }) {
  const from = tiedLabel(read, day, bottom, ids), to = tiedLabel(read, day, top, ids);
  const a = groupClaim(read, day, bottom), b = groupClaim(read, day, top);
  const topUp = (day.cells[top]?.median ?? 0) > 0 && ahead(day, top);
  const bottomDown = (day.cells[bottom]?.median ?? 0) < 0;
  const c = cause ? { c: cause } : {};
  const pick = pickHead;
  if (day.cells[bottom]?.median === 0 || day.cells[top]?.median === 0) {
    const flat = bottomDown ? to : from, moving = bottomDown ? from : to;
    return say(`{d} {flat} 보합이고 {moving} ${bottomDown ? '내렸습니다' : '올랐습니다'}({value}).`,
      { d, flat: withTopicParticle(flat), moving: withTopicParticle(moving), value: bottomDown ? a : b });
  }
  if (bottomDown && (day.cells[top]?.median ?? 0) > 0) {
    const down = withTopicParticle(from), up = withTopicParticle(to);
    const reason = cause ? ['{g} {c} 영향으로 내렸습니다.', { g: down, c: cause }] : null;
    if (!topUp) return pick([['{d} {from} 내렸습니다({a}).', { d, from: down, a }, reason]]);
    return pick([
      ['{d} {from} 내렸고({a}) {to} 올랐습니다({b}).', { d, from: down, a, to: up, b }, reason],
      ['{d} {from} 내렸습니다({a}).', { d, from: down, a }, cause
        ? ['{g} {c} 영향으로 내렸고, {to} 올랐습니다({b}).', { g: down, c: cause, to: up, b }]
        : ['{to} 올랐습니다({b}).', { to: up, b }]]
    ]);
  }
  if (bottomDown) {
    const less = ['{to} {b}로 가장 덜 내려, 상대적으로 버틴 쪽입니다.', { to: withTopicParticle(to), b }];
    return pick([
      [`{d} ${cause ? '{c} 영향으로 ' : ''}{from} 가장 크게 내렸고({a}) {to} 덜 내렸습니다({b}).`, { d, ...c, from: withSubjectParticle(from), a, to: withTopicParticle(to), b }],
      [`{d} ${cause ? '{c} 영향으로 ' : ''}{from} 가장 크게 내렸습니다({a}).`, { d, ...c, from: withSubjectParticle(from), a }, less],
      ['{d} {from} 가장 크게 내렸습니다({a}).', { d, from: withSubjectParticle(from), a }, cause ? ['{g} {c} 영향으로 내렸고, {to} {b}로 가장 덜 내려 상대적으로 버틴 쪽입니다.', { g: withTopicParticle(from), c: cause, to: withTopicParticle(to), b }] : less]
    ]);
  }
  return pick([
    ['{d} {to} 가장 크게 올랐고({b}) {from} 덜 올랐습니다({a}).', { d, to: withSubjectParticle(to), b, from: withTopicParticle(from), a }],
    ['{d} {to} 가장 크게 올랐습니다({b}).', { d, to: withSubjectParticle(to), b }, ['{from} {a}로 가장 덜 올랐습니다.', { from: withTopicParticle(from), a }]]
  ]);
}

/**
 * The first falling group behind the reference past the one-session line (furthest behind first, the two ends excluded)
 * whose session move the ledger gives a cause; a group inside the line has no move of its own to explain.
 */
function otherGroupCause(read, day, ids, { top, bottom, causeOf }) {
  for (const id of [...ids].reverse()) {
    if (id === top || id === bottom || !((day.cells[id]?.median ?? 0) < 0) || !behind(day, id)) continue;
    const found = causeOf(id, -1);
    const name = found && typeof found === 'object' ? (found.member ? null : found.name) : found;
    if (name) return say('{g} {c} 영향으로 내렸습니다.', { g: withTopicParticle(read.labelOf(id)), c: name });
  }
  return null;
}

