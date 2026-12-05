import { median } from '../themes/theme-medians.js'; // v59.70 (R9)
import { finiteNumber as finite, signedText } from '../shared/number.js';
import { windFor, WIND_LABELS } from './exposures.js';
import { ABOVE50_FLOOR } from './theme-playbook.js';
import { isIsoDay, hasLeadingIsoDay } from '../shared/session-date.js';
import { readRowNumber } from '../../data/contracts/screener.js';
import { AXIS_LABELS, STATE_LABELS } from '../shared/market-vocabulary.js';
import { whenText, earningsMoment } from '../fundamental/earnings-schedule.js';
import { groupRevisions } from '../themes/group-revisions.js';
import { memberRevision } from '../fundamental/consensus-limits.js';

// Boundary contract: member numbers are read through the screener readiness contract, not row[key].
const value = (row, key) => readRowNumber(row, key, 'calculation');
const shown = (row, key) => readRowNumber(row, key, 'display');

export const THEME_CRITERIA_RULES = Object.freeze({
  extensionAtr: 5, // 50일선 거리 ÷ 하루 평균 변동폭(중앙값) — 이 배수 이상이면 과열
  weekSurgePct: 10, // 구성 종목 1주 수익률 중앙값 — 이 값 이상이면 단기 급등
  minMembers: 3, // 중앙값·전망 수를 세는 최소 종목 수
  nearHighPct: -15, // 주도주: 52주 고점에서 이 범위 안
  thinUsd: 20e6, // 30일 평균 거래대금(달러 환산)이 이보다 적으면 유동성 낮음
  macroMoves: Object.freeze({ tnx: 0.2, wti: 8, dxy: 2 }), // 20거래일 변화: 10년물 0.2%p, 유가 8%, 달러지수 2%
  macroSessions: 20
});
const R = THEME_CRITERIA_RULES;
// The markets whose listings a criterion's source covers. The consensus (consensus-estimates.json) and the earnings
// calendar (earnings-calendar.json) carry US listings only, so a Korean theme is counted out of the four criteria that
// apply to it ("3/4"), not left with two that can never be checked ("3/6, 미확인 2").
export const CRITERIA_MARKETS = Object.freeze({ revisions: Object.freeze(['US']), catalyst: Object.freeze(['US']) });
const appliesTo = (id, market) => !CRITERIA_MARKETS[id] || CRITERIA_MARKETS[id].includes(market || 'US');

const pct = (value, digits = 1) => (finite(value) == null ? '—' : `${signedText(value, digits)}%`);
const md = (iso) => (hasLeadingIsoDay(String(iso || '')) ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '');
const shortTitle = (title) => String(title || '').split(' — ')[0];

/** Members: [{ sym, label?, row }] with published screener rows. Medians the criteria and roles share. */
export function themeMemberStats(members = []) {
  const rows = members.map((member) => member?.row).filter(Boolean);
  const ext = rows.map((row) => { const p50 = value(row, 'pctSma50'); return p50 != null && finite(row.adrPct) > 0 ? p50 / row.adrPct : null; });
  return {
    count: rows.length,
    ret1m: median(rows.map((row) => value(row, 'ret1m'))), ret3m: median(rows.map((row) => value(row, 'ret3m'))), ret5d: median(rows.map((row) => row.ret5d)),
    ret6m: median(rows.map((row) => value(row, 'ret6m'))),
    // v59.45 (P8-THEME-01): how many members each median actually stands on (a row without the return is not a sample).
    ret1mCount: rows.filter((row) => value(row, 'ret1m') != null).length, ret3mCount: rows.filter((row) => value(row, 'ret3m') != null).length,
    ret6mCount: rows.filter((row) => value(row, 'ret6m') != null).length,
    ret5dCount: rows.filter((row) => finite(row.ret5d) != null).length,
    extension: median(ext), extensionCount: ext.filter((value) => value != null).length
  };
}

/** A calendar row's report is out at `nowMs`: its moment (earnings-moment.js atMs) has come, else its US day is before today's. */
export function earningsPassed(row, nowMs = Date.now()) {
  const at = earningsMoment(row)?.atMs;
  return Number.isFinite(at) ? at <= nowMs : String(row?.date || '') < new Date(nowMs).toISOString().slice(0, 10);
}

/**
 * The members' reports in the published calendar week, split by the clock: `past` (out, latest first) and `ahead` (still to
 * come, soonest first). null = no calendar. One split for the criteria, the member roles and the detail's 실적 발표 lines,
 * so a report that came out never reads as upcoming in one place and as a result in another.
 */
export function themeEarnings(calendar, symbols = [], { nowMs = Date.now() } = {}) {
  if (!Array.isArray(calendar?.earnings)) return null;
  const wanted = new Set(symbols.map((symbol) => String(symbol).toUpperCase()));
  const rows = calendar.earnings.filter((row) => wanted.has(String(row?.symbol || '').toUpperCase()) && isIsoDay(String(row?.date || '')))
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.symbol).localeCompare(String(b.symbol)));
  return { past: rows.filter((row) => earningsPassed(row, nowMs)).reverse(), ahead: rows.filter((row) => !earningsPassed(row, nowMs)) };
}

/** Upcoming earnings of the members inside the published calendar week (themeEarnings ahead). null = no calendar. */
export const upcomingEarnings = (calendar, symbols = [], options = {}) => themeEarnings(calendar, symbols, options)?.ahead ?? null;

/**
 * Four-week estimate revisions as members (themes/group-revisions.js, the rule the sector table, the AI layers and the
 * stock page use): { up, down, dir, covered, total } — members leaning up, members leaning down, the group's side, members
 * measured and members listed. Summed analyst counts (431 vs 69) let one heavily covered member outvote the theme. null
 * below minMembers measured.
 */
export function revisionCounts(consensus, symbols = [], { nowMs = Date.now() } = {}) {
  const group = groupRevisions({ symbols, consensus, now: nowMs, minMeasured: R.minMembers });
  if (!group?.dir) return null;
  return { up: group.up, down: group.down, dir: group.dir, covered: group.measured, total: group.listed };
}

// A report's moment is the one earnings wording (earnings-schedule.js whenText: US day and session, Korean day when known).

/**
 * The six theme criteria. Returns { headline, items: [{ id, label, met, value, principle }], met, known, total, unmet, countText }.
 * `benchmark` is the market's marketWindowReturns() result (ret1m/ret3m/ret6m, name); `regime` readMarketRegime(); `lead` the
 * crossroads lead item ({ title }); `nowMs` the clock a report is judged out or ahead on.
 */
export function themeCriteria({ row = null, members = [], benchmark = null, consensus = null, calendar = null, regime = null, lead = null, nowMs = Date.now() } = {}) {
  if (!row) return null;
  const stats = themeMemberStats(members);
  const symbols = members.map((member) => member.sym);
  const items = [];
  // 1. 다기간 상대강도. A Korean theme row carries no 6-month median (its stage reads 3개월·1개월), so the 6-month leg is the
  // members' own median when enough of them carry the return.
  const own = (key) => finite(row[key]) ?? (key === 'ret6m' && stats.ret6mCount >= R.minMembers ? stats.ret6m : null);
  const gaps = ['ret1m', 'ret3m', 'ret6m'].map((key) => (own(key) != null && finite(benchmark?.[key]) != null ? own(key) - benchmark[key] : null));
  const known = gaps.filter((gap) => gap != null);
  items.push({ id: 'relative', label: '다기간 상대강도 같은 방향', principle: '1·3·6개월이 모두 시장보다 앞서야 강세가 한 기간의 반짝 반등이 아니라 이어지는 흐름입니다.',
    met: known.length < 3 ? null : known.every((gap) => gap > 0),
    value: known.length ? `${['1개월', '3개월', '6개월'].map((label, index) => `${label} ${gaps[index] == null ? '—' : `${signedText(gaps[index], 1)}%p`}`).join(', ')}(${benchmark?.name || '시장'} 대비)` : '미확인' });
  // 2. 참여 폭
  const above = finite(row.above50);
  items.push({ id: 'breadth', label: '참여 폭', principle: `구성 종목 ${ABOVE50_FLOOR}% 이상이 50일선 위에 있어야 소수 대형주가 아니라 테마 전체가 움직이는 것입니다.`,
    met: above == null ? null : above >= ABOVE50_FLOOR, value: above == null ? '미확인' : `50일선 위 ${above}%` });
  // 3. 이익 전망 방향
  const rev = revisionCounts(consensus, symbols, { nowMs });
  items.push({ id: 'revisions', label: '이익 전망 방향', principle: '가격이 오를 때 애널리스트 이익 전망도 올라가야 강세에 실적 근거가 붙습니다.',
    met: rev ? rev.dir === 'up' : null, value: rev ? `최근 4주 상향 우위 ${rev.up}종목, 하향 우위 ${rev.down}종목(전망 확인 ${rev.covered}/${rev.total}종목)` : consensus ? `전망이 있는 종목 ${R.minMembers}개 미만` : '미확인' });
  // 4. 촉매
  const due = upcomingEarnings(calendar, symbols, { nowMs });
  const span = calendar?.weekStart && calendar?.weekEnd ? `${md(calendar.weekStart)}~${md(calendar.weekEnd)}` : '달력 주간';
  items.push({ id: 'catalyst', label: '촉매(다가오는 실적·일정)', principle: '실적 같은 일정이 가까이 있어야 흐름이 확인되거나 꺾입니다. 결과가 어느 쪽일지는 미리 알 수 없습니다.',
    met: due == null ? null : due.length > 0, value: due == null ? '미확인' : due.length ? `${span} 실적 ${due.length}건(${due.slice(0, 3).map((item) => `${item.symbol} ${whenText(item)}`).join('; ')}${due.length > 3 ? ' 외' : ''})` : `${span} 실적 예정 없음` });
  // 5. 과열 아님
  const heatKnown = stats.extensionCount >= R.minMembers && stats.ret5dCount >= R.minMembers && stats.ret5d != null;
  items.push({ id: 'heat', label: '과열 아님', principle: `50일선에서 하루 평균 변동폭의 ${R.extensionAtr}배 넘게 멀어지거나 1주 ${R.weekSurgePct}% 넘게 오르면 되돌림이 잦습니다.`,
    met: heatKnown ? stats.extension < R.extensionAtr && stats.ret5d < R.weekSurgePct : null,
    value: heatKnown ? `50일선 거리 = 하루 변동폭의 ${signedText(stats.extension, 1)}배, 1주 ${pct(stats.ret5d)}(구성 종목 중앙값)` : '미확인' });
  // 6. 시황·선두 시나리오 적합
  const wind = row.wind?.lead || null;
  const state = regime?.overall && regime.overall !== '판정 보류' ? `시장 상태 '${regime.overall}'` : null;
  items.push({ id: 'fit', label: '시황·선두 시나리오 적합', principle: '선두 거시 시나리오가 이 테마의 성격에 부담이면 강세가 거시 바람을 거슬러 가는 것이라 더 쉽게 꺾입니다.',
    met: wind ? wind === 'tail' || wind === 'none' : null,
    value: wind ? `선두 시나리오${lead?.title ? ` '${shortTitle(lead.title)}'` : ''}에서 ${WIND_LABELS[wind] || wind}${state ? `, ${state}` : ''}` : '미확인' });
  const applied = items.filter((item) => appliesTo(item.id, row.market));
  const metCount = applied.filter((item) => item.met === true).length;
  const knownCount = applied.filter((item) => item.met != null).length;
  const unmet = applied.filter((item) => item.met === false).map((item) => item.label);
  const countText = `${applied.length}개 중 ${metCount}개 충족(가능성 아님)${knownCount < applied.length ? `, 확인 가능 ${knownCount}개` : ''}`;
  return { headline: `${countText}${unmet.length ? ` — 미충족: ${unmet.join(', ')}` : ''}`, items: applied, met: metCount, known: knownCount, total: applied.length, unmet, countText };
}

// 2026-11-18 (테마 시나리오 table read 미국 헬스케어 "4/6" while its detail read "6개 중 5개"): a criterion whose data is
// missing is not an unmet one, so the short count names the unchecked ones and a sort never ranks a half-checked count
// against a fully checked one.
/** The table cell's count: "5/6", or "4/6, 미확인 2" while some criteria cannot be checked; '—' without criteria. */
export function criteriaCellText(criteria) {
  if (!criteria) return '—';
  const unknown = criteria.total - criteria.known;
  return `${criteria.met}/${criteria.total}${unknown > 0 ? `, 미확인 ${unknown}` : ''}`;
}

/** Sort comparator by criteria met (dir 'desc' | 'asc'): fully checked rows first, then the rest, each by count. */
export function compareCriteria(a, b, dir = 'desc') {
  const full = (c) => !!c && c.known === c.total;
  if (full(a) !== full(b)) return full(a) ? -1 : 1;
  return ((b?.met ?? -1) - (a?.met ?? -1)) * (dir === 'asc' ? -1 : 1);
}

export const MEMBER_ROLES = Object.freeze({
  leader: Object.freeze({ label: '주도', name: '주도주', rule: `1개월·3개월 모두 테마 중앙값 이상, 50일선 위, 52주 고점에서 ${-R.nearHighPct}% 안`,
    pro: '시장이 이미 인정한 강세라 테마가 이어지면 가장 먼저 반영됩니다.', con: '많이 오른 만큼 테마가 식을 때 되돌림 폭이 클 수 있습니다.' }),
  laggard: Object.freeze({ label: '후발', name: '후발주', rule: '3개월은 테마 중앙값보다 뒤지지만 50일선 위를 지킴',
    pro: '추세는 살아 있고 덜 올라 따라잡을 여지가 있습니다.', con: '뒤처진 데는 실적·사업 구성 같은 이유가 있을 수 있어 끝내 따라오지 않기도 합니다.' }),
  dropout: Object.freeze({ label: '이탈', name: '이탈주', rule: '50일선 아래이고 1개월·3개월 모두 테마 중앙값 미만',
    pro: '테마가 다시 살아날 때 이유(실적·수주)가 바뀌었는지 확인할 대상이 됩니다 — 많이 내렸다는 사실만으로는 싸다는 근거가 아닙니다.', con: '테마 안에서 힘이 빠지는 쪽이라 50일선 아래 하락 추세가 이어지기 쉽습니다.' })
});

/** Roles per member: Map sym -> { role, upRevision, thin, earnings }. Roles need minMembers measured members. */
export function memberRoles(members = [], { consensus = null, calendar = null, nowMs = Date.now() } = {}) {
  const stats = themeMemberStats(members);
  const due = upcomingEarnings(calendar, members.map((member) => member.sym), { nowMs }) || [];
  const dueOf = new Map(due.map((item) => [String(item.symbol).toUpperCase(), item]));
  const out = new Map();
  const measured = stats.ret1mCount >= R.minMembers && stats.ret3mCount >= R.minMembers && stats.ret1m != null && stats.ret3m != null;
  for (const member of members) {
    const row = member.row;
    const r1 = value(row, 'ret1m'), r3 = value(row, 'ret3m'), p50 = value(row, 'pctSma50'), high = finite(row?.pctFrom52wHigh);
    let role = null;
    if (measured && r1 != null && r3 != null && p50 != null) {
      if (r1 >= stats.ret1m && r3 >= stats.ret3m && p50 > 0 && high != null && high >= R.nearHighPct) role = 'leader';
      else if (p50 < 0 && r1 < stats.ret1m && r3 < stats.ret3m) role = 'dropout';
      else if (p50 >= 0 && r3 < stats.ret3m) role = 'laggard';
    }
    const lean = consensus?.rows?.[member.sym] ? memberRevision(consensus.rows[member.sym], nowMs) : null;
    const dollar = value(row, 'dollarVolume30d');
    const earning = dueOf.get(member.sym) || null;
    out.set(member.sym, { role, upRevision: lean ? lean === 'up' : null,
      thin: dollar != null && dollar < R.thinUsd, dollar, earnings: earning ? whenText(earning) : null });
  }
  return { roles: out, stats, measured };
}

/** One example line per role: up to three members with their 3개월 and 50일선 values, flags for liquidity and earnings. */
export function roleExamples(members = [], roles) {
  const lines = {};
  for (const key of Object.keys(MEMBER_ROLES)) {
    const picked = members.filter((member) => roles.get(member.sym)?.role === key).sort((a, b) => (key === 'dropout' ? value(a.row, 'ret3m') - value(b.row, 'ret3m') : value(b.row, 'ret3m') - value(a.row, 'ret3m'))).slice(0, 3);
    lines[key] = picked.map((member) => {
      const info = roles.get(member.sym);
      const flags = [info.upRevision ? '전망 상향 우위' : null, info.thin ? '거래대금 적음' : null, info.earnings ? `실적 ${info.earnings}` : null].filter(Boolean);
      return `${member.label || member.sym}(3개월 ${pct(shown(member.row, 'ret3m'))}, 50일선 ${pct(shown(member.row, 'pctSma50'))}${flags.length ? `, ${flags.join(', ')}` : ''})`;
    });
  }
  return lines;
}

/** Macro axes that moved over the last `macroSessions` sessions, with the registry branch each move belongs to. */
export function macroMoves(history = [], regime = null) {
  const rows = Array.isArray(history) ? history : [];
  const moves = [];
  const series = (key) => rows.filter((row) => finite(row?.[key]) != null);
  const spec = [['tnx', '10년물 금리', (a, b) => b - a, (d) => `${signedText(d, 2)}%p`, ['reheat', 'softland']], ['wti', '유가(WTI)', (a, b) => (b / a - 1) * 100, (d) => pct(d), ['oilshock', null]], ['dxy', '달러지수', (a, b) => (b / a - 1) * 100, (d) => pct(d), ['dollarsurge', null]]];
  for (const [key, label, diff, text, [upBranch, downBranch]] of spec) {
    const list = series(key);
    if (list.length <= R.macroSessions) continue;
    const change = diff(list[list.length - 1 - R.macroSessions][key], list[list.length - 1][key]);
    if (Math.abs(change) < R.macroMoves[key]) continue;
    moves.push({ axis: key, label, change, text: `${label} ${text(change)}`, branch: change > 0 ? upBranch : downBranch, asOf: list[list.length - 1].date || null });
  }
  const credit = (regime?.axes || []).find((axis) => axis.id === 'credit');
  if (credit?.state === 'burden') moves.push({ axis: 'credit', label: AXIS_LABELS.credit, change: null, text: `${AXIS_LABELS.credit} '${credit.stateLabel || STATE_LABELS.burden}'`, branch: 'creditstress', asOf: null });
  return moves;
}

// A theme's '왜' is one sentence (src/domain/themes/theme-read.js themeReadSaid): price direction × estimate revisions ×
// the representative stock's event × the rate state, from macroMoves and revisionCounts above.

/** Which crossroads branches favour or burden this theme (the conditional scenarios), titles shortened. */
export function themeScenarioSplit(tags = [], crossroads = null) {
  const items = Array.isArray(crossroads?.items) ? crossroads.items : [];
  const pick = (kind) => items.filter((item) => windFor(tags, item) === kind).map((item) => shortTitle(item.title));
  return { favorable: pick('tail'), unfavorable: pick('head') };
}
