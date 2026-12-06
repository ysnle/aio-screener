// 테마 읽기: the sentences the 테마와 섹터 screen says about a theme and about the day's money, each built from typed claims
// by one rule, so the summary, the scenario view, the theme detail and the chat print the same sentence and the screen still
// says what happened and why with the AI reading empty.
// - themeReadSaid: one theme in one sentence from four inputs — price direction (the members' one-month median, the theme's
//   one face figure), estimate revisions (members leaning up and down over four weeks, group-revisions.js's member rule
//   through theme-criteria.js revisionCounts), the representative stock's event of the session and
//   the rate state (the 10-year's 20-session move against the theme's rate-sensitive exposure). The revisions clause always
//   reads the price direction: rising estimates under a falling price say what presses the price, not "the price move has
//   rising estimates with it".
// - themeFlowSaid: the session's money — the group it left and the group it went to — and whether the longer windows agree.
// - themeScenarioSaid (theme-scenario-said.js, re-exported): the lead macro scenario, the themes it burdens and favours, and
//   whether the month's returns agreed — its own module because the boot playbook prints it.
// Pure; no figure is printed except from a claim.
import { claim, say, sayJoin, NOTHING } from '../shared/claim.js';
import { finiteNumber as finite } from '../shared/number.js';
import { shortDate } from '../content/date-labels.js';
import { stampDay } from '../shared/session-date.js';
import { withDirectionParticle, withSubjectParticle, withTopicParticle } from '../content/korean-particle.js';
import { ROTATION_GROUPS } from '../market/rotation/rotation-read.js';
import { groupReason } from '../market/day/move-reason.js';
import { monthWindowName, themeMedianName } from '../content/display-names.js';
import { RULES } from '../rules/thresholds.js';
import { firstOfSessionsEndingAt } from '../market/session/market-calendar.js';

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
  if (reason?.kind === 'group') return reason.cause?.word ? { name: `${reason.cause.word} 보도`, results: false, group: true } : null;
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
 * The claims one theme's sentence is built from: { price, revisions, event, rates }, each null when absent.
 * @param {{ subject: string, ret1m?: number|null, asOf?: string|null, revisions?: {up:number, down:number}|null,
 *   event?: {name:string, move:number|null, results?:boolean}|null, rates?: {dir:'up'|'down', name:string}|null }} input
 */
export function themeReadClaims({ subject, ret1m = null, asOf = null, revisions = null, event = null, rates = null } = {}) {
  const price = finite(ret1m) == null ? null : { dir: direction(ret1m), claim: claim({ subject, measure: 'memberMedian1m', asOf, figures: [{ value: ret1m, unit: 'pct', basis: 'memberMedian1m', label: '한 달' }] }) };
  const rev = revisions && finite(revisions.up) != null && finite(revisions.down) != null
    ? { dir: revisions.dir || (revisions.up > revisions.down ? 'up' : revisions.down > revisions.up ? 'down' : 'even'),
      claim: claim({ subject, measure: 'membersRevising4w', asOf, figures: [{ value: revisions.up, unit: 'level', digits: 0, basis: 'membersUp4w', label: '상향 우위 종목' }, { value: revisions.down, unit: 'level', digits: 0, basis: 'membersDown4w', label: '하향 우위 종목' }] }) }
    : null;
  const moved = event?.name ? { name: event.name, results: !!event.results, dir: finite(event.move) == null ? null : event.move > 0 ? 'up' : event.move < 0 ? 'down' : null } : null;
  return { price, revisions: rev, event: moved, rates: rates || null };
}

/**
 * One theme in one sentence (at most three figures: the month and the two revision counts). NOTHING without the price.
 * The causes named are only those pushing the same way as the price: the rate state on a rate-sensitive theme and the
 * representative stock's event of the session whose move went that way. A report reaction is never named in the clause
 * that sets earnings aside ("실적보다 …").
 */
export function themeReadSaid(input) {
  const { price, revisions, event, rates } = themeReadClaims(input);
  if (!price) return NOTHING;
  const sameWay = (dir) => [rates && (dir === 'down' ? rates.dir === 'up' : rates.dir === 'down') ? rates : null, event?.dir === dir ? event : null].filter(Boolean);
  const pushing = price.dir === 'flat' ? [] : sameWay(price.dir);
  const cause = pushing.map((one) => one.name).join('·');
  const reported = pushing.some((one) => one.results);
  const rev = revisions ? say('상향 {r}종목·하향 {r.1}종목', { r: revisions.claim }) : null;
  const m = price.claim;
  // The month names its sessions' dates the way the session tiles name theirs ("12/4 하루" beside "11/5~12/4 한 달",
  // display-names.js monthWindowName): the 테마 안 갈림 line under it compounds 20 sessions (11/6~12/4) of the same members.
  // With the theme's name and member count the month is said by its group and basis (themeMedianName), the way 종목's
  // month line and the session tiles say theirs.
  const end = stampDay(input?.asOf);
  const first = end ? firstOfSessionsEndingAt(end, RULES.recentReturns.monthSessions, /^theme:KR:/.test(String(input?.subject || '')) ? 'KR' : 'US') : null;
  const window = monthWindowName(first ? shortDate(first) : '', end ? shortDate(end) : '');
  const span = input?.name && input?.count > 1 ? withTopicParticle(themeMedianName(input.name, input.count, window)) : `주가는 ${window}`;
  if (!rev) {
    if (!cause) return say('{s} {m}입니다.', { s: span, m });
    return say(price.dir === 'down' ? '{s} {m}이고, {c} 누르는 쪽입니다.' : '{s} {m}이고, {c} 끌어올린 쪽입니다.', { s: span, m, c: withSubjectParticle(cause) });
  }
  if (price.dir === 'flat') {
    return say('{s} {m}로 거의 그대로이고, 이익 전망은 {w}({rev}).', { s: span, m, rev, w: revisions.dir === 'up' ? '상향이 더 많습니다' : revisions.dir === 'down' ? '하향이 더 많습니다' : '오르내림이 비슷합니다' });
  }
  if (price.dir === 'down') {
    if (revisions.dir === 'up') return say('이익 전망은 오르는데({rev}) {s} {m}입니다 — {tail}.', { s: span, rev, m, tail: !cause ? '실적 밖의 요인이 누르는 쪽입니다' : reported ? `${withSubjectParticle(cause)} 누르는 쪽입니다` : `실적보다 ${withSubjectParticle(cause)} 누르는 쪽입니다` });
    if (revisions.dir === 'down') return say('{s} {m}이고 이익 전망도 내려갑니다({rev}) — 실적이 꺾이는 하락입니다.', { s: span, m, rev });
    return say('{s} {m}이고 이익 전망은 오르내림이 비슷합니다({rev}){tail}.', { s: span, m, rev, tail: cause ? ` — ${withSubjectParticle(cause)} 누르는 쪽입니다` : '' });
  }
  if (revisions.dir === 'up') return say('{s} {m}이고 이익 전망도 함께 오릅니다({rev}) — 실적이 받치는 상승입니다.', { s: span, m, rev });
  if (revisions.dir === 'down') return say('{s} {m}인데 이익 전망은 내려갑니다({rev}) — 실적 근거가 약한 상승입니다.', { s: span, m, rev });
  return say('{s} {m}이고 이익 전망은 오르내림이 비슷합니다({rev}).', { s: span, m, rev });
}

/**
 * The 왜 block's reading of the four-week revisions: the counts and what they say about earnings, without contradicting
 * the cause the head names (a report reaction is an earnings matter, so the counts then only say the estimates hold).
 */
export function themeRevisionRead(counts, event = null) {
  const up = finite(counts?.up), down = finite(counts?.down);
  if (up == null || down == null || up + down <= 0) return '';
  const tail = up >= down * 2 ? (event?.results ? '이익 전망은 받치고 있습니다' : '실적 쪽은 받치고 있어, 주가를 움직이는 것은 실적 밖의 일입니다')
    : down >= up * 2 ? '실적 전망이 꺾이고 있어, 주가 약세에 실적 근거가 있습니다' : '실적 전망은 어느 쪽으로도 기울지 않았습니다';
  return `4주 동안 이익 전망을 올린 종목이 ${up}개, 내린 종목이 ${down}개입니다 — ${tail}.`;
}

const groupClaim = (read, win, id) => claim({ subject: `rotation:${id}`, measure: 'groupMedian1d', asOf: read.asOf,
  figures: [{ value: win.cells[id].median, unit: 'pct', basis: 'groupMedian1d', label: read.labelOf(id) }] });

/**
 * 테마와 섹터 › 요약's head: where the session's money left and where it went (the groups furthest behind and ahead of the
 * all-theme reference, two figures), then whether five sessions tell the same story (no figure). NOTHING without the
 * one-session read. `causeOf(groupId, dir)` names the session's member event of a group (themeEventCause's name, or
 * null); the group the money left is then said with it, so the head carries its why without another figure.
 */
export function themeFlowSaid(read, { causeOf = null } = {}) {
  const day = read?.windows?.find((win) => win.id === 'd1');
  if (!day?.state || !Number.isFinite(day.cells?.market?.median)) return NOTHING;
  const d = shortDate(read.asOf);
  const ids = ROTATION_GROUPS.map((spec) => spec.id).filter((id) => day.cells[id]).sort((a, b) => day.rel[b] - day.rel[a]);
  if (ids.length < 2) return NOTHING;
  if (day.state.startsWith('together')) {
    return say(day.state === 'together-up' ? '{d} 묶음이 모두 함께 올라 돈이 한쪽으로 몰리지 않았습니다.' : '{d} 묶음이 모두 함께 내려 한쪽에서 다른 쪽으로 옮겨 간 날은 아닙니다.', { d });
  }
  const top = ids[0], bottom = ids.at(-1);
  const way = Math.sign(day.cells[bottom]?.median ?? 0) || -1;
  const found = typeof causeOf === 'function' ? causeOf(bottom, way) : null;
  // A group's cause names the group's move; a cause only one member had is said as that company's, after the head.
  const member = found && typeof found === 'object' && found.member && found.who && found.word ? found : null;
  const cause = member ? null : (typeof found === 'object' && found ? found.name : found) || null;
  const head = say(`{d} ${cause ? '{c} 영향으로 ' : ''}{from}에서 돈이 빠지고({a}) {to} 갔습니다({b}).`, { d, ...(cause ? { c: cause } : {}), from: read.labelOf(bottom), a: groupClaim(read, day, bottom), to: withDirectionParticle(read.labelOf(top)), b: groupClaim(read, day, top) });
  const own = member ? say(`{w} ${/(보도|반응)$/.test(member.word) ? member.word : `${member.word} 소식`}에 ${way < 0 ? '내렸습니다' : '올랐습니다'}.`, { w: withTopicParticle(member.who) }) : null;
  const week = read.windows.find((win) => win.id === 's5');
  const month = read.windows.find((win) => win.id === 's20');
  const name = read.labelOf(bottom);
  const tail = week?.leaders?.includes(bottom) ? say('5거래일로 보면 {g} 아직 테마 전체보다 위에 있어, 하루짜리 되돌림인지 지켜볼 자리입니다.', { g: withSubjectParticle(name) })
    : month?.laggards?.includes(bottom) ? say('{g} 20거래일로도 뒤처져 있어 빠지는 흐름이 이어지는 쪽이고, 그 흐름이 돌아서는지가 다음 확인할 것입니다.', { g: withTopicParticle(name) })
      : say('하루짜리 움직임인지, 5거래일 흐름으로 이어지는지가 다음 확인할 것입니다.');
  return sayJoin(own ? [head, own, tail] : [head, tail], ' ');
}

