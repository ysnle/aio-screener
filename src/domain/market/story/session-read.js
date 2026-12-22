// What the latest completed US session did, said before the fall's standing: the leaders' and the broad market's one-session
// moves and what their signs say together, how much of a rebound's gain the session gave back, where the move gathered
// (the ledger's theme groups and its most material stocks, market-day.json), and what the companies that reported after
// the close did in extended trading (data.json afterHours). Every part is computed from the session's own data and is
// absent when its data is: a quiet session says only its moves. No cause is asserted here — why it happened is the
// investigation's and the AI reading's question, and they read these same lines (openingFactLines).
import { RULES } from '../../rules/thresholds.js';
import { claim, say, sayJoin, NOTHING } from '../../shared/claim.js';
import { shortDate } from '../../content/date-labels.js';
import { kstMinute } from '../../content/kst-stamp.js';
import { readNumber } from '../../shared/number.js';
import { resultSaid } from '../../briefing/reaction-read.js';
import { reportReaction, latestTradeWord } from '../../briefing/brief-read.js';
import { sectorLabel } from '../../screener/sector-label.js';
import { reboundSpreadOf } from './rebound-spread.js';
import { sessionShape, sessionParticipation, PARTICIPATION_HALF } from './session-shape.js';
import { moverCauses, sessionCatalysts } from '../day/day-cause.js';

const R = RULES.sessionRead;
const dayClaim = (row) => row?.claims?.[1] || null;
const pctClaim = (subject, measure, value, asOf, label) => claim({ subject, measure, asOf, figures: [{ value, unit: 'pct', basis: measure, label }] });

/**
 * The session's shape and participation (session-shape.js, the rule and advance ratio 시장 폭's tie reads) as one closing
 * clause, with its key — the shape, `narrow-<side>` when the move was the leaders' alone, `split-up` / `split-down` on a
 * quiet Nasdaq-100 day the semiconductors and the equal weight split (splitSaid). day-narrative.js and bridges.js read the key.
 */
function shapeOf(ndx, rsp, advanceRatio, sox = null, semisPending = false) {
  const lead = ndx.moves[1];
  const shape = sessionShape(lead, rsp?.moves?.[1]);
  // The split clause needs the semiconductors' own close: while it is still being collected the head says so.
  if (!shape) {
    if (semisPending) return { key: null, said: say('반도체 지수는 집계 전입니다.') };
    const split = splitSaid(sox, ndx, rsp, advanceRatio);
    return { key: split.text ? `split-${rsp.moves[1] > 0 ? 'up' : 'down'}` : null, said: split };
  }
  const side = lead < 0 ? 'down' : 'up';
  if (sessionParticipation(shape, advanceRatio) === 'narrow') return { key: `narrow-${side}`, said: say(`${lead < 0 ? '하락' : '상승'}이 주도주에 몰린 날입니다.`) };
  if (shape.startsWith('leaders-more-')) return { key: shape, said: say(lead < 0 ? '주도주가 시장 전체보다 더 내렸습니다.' : '주도주가 시장 전체보다 더 올랐습니다.') };
  // A broad session right after one the leaders carried: the move spread, which is the thing a reader of the day before
  // was told to watch for (12/4 leaders -2.6% against the equal weight -0.1%, 12/7 -1.6% against -0.9%).
  if (previousShape(ndx, rsp)?.startsWith(`leaders-`) && previousShape(ndx, rsp).endsWith(side)) {
    return { key: shape, said: say(lead < 0 ? '직전 세션에는 주도주가 더 내렸는데, 이번에는 시장 전체가 함께 내렸습니다.' : '직전 세션에는 주도주가 더 올랐는데, 이번에는 시장 전체가 함께 올랐습니다.') };
  }
  return { key: shape, said: say(lead < 0 ? '주도주와 동일가중 지수가 함께 내렸습니다.' : '주도주와 동일가중 지수가 함께 올랐습니다.') };
}
// The shape of the session before, by the same rule: its one-session moves come out of the 1- and 2-session moves.
function previousShape(ndx, rsp) {
  const prior = (row) => { const one = row?.moves?.[1], two = row?.moves?.[2]; return Number.isFinite(one) && Number.isFinite(two) ? ((1 + two / 100) / (1 + one / 100) - 1) * 100 : null; };
  return sessionShape(prior(ndx), prior(rsp));
}
const shapeSaid = (...args) => shapeOf(...args).said;

/**
 * A session the Nasdaq-100 rule calls quiet (under RULES.sessionRead.movePct) can still split: the semiconductors (the
 * leaders' own index) moved at least movePct one way, the Nasdaq-100 and the equal weight closed on opposite sides at least
 * leadGapPp apart, and most members went the equal weight's way. 12/2: 반도체(SOX) -2.6%, 나스닥 100 -0.6%, 동일가중 +0.5%,
 * 65% of members up — the opening printed only the four moves.
 */
function splitSaid(sox, ndx, rsp, advanceRatio) {
  const semis = sox?.moves?.[1], lead = ndx?.moves?.[1], rest = rsp?.moves?.[1];
  if (![semis, lead, rest].every(Number.isFinite) || Math.abs(semis) < R.movePct || semis * rest >= 0 || lead * rest >= 0 || Math.abs(lead - rest) < R.leadGapPp) return NOTHING;
  if (Number.isFinite(advanceRatio) && (rest > 0 ? advanceRatio < PARTICIPATION_HALF : advanceRatio > PARTICIPATION_HALF)) return NOTHING;
  return say(rest > 0 ? '주도주는 내렸지만 종목 다수는 올라, 시장 전체는 버틴 날입니다.' : '주도주는 올랐지만 종목 다수는 내려, 상승이 주도주에 그친 날입니다.');
}

// The head of a day with no shape (the Nasdaq-100 inside the move line, no split): the semiconductors when they alone
// passed the line, else the quiet index day. No figures; the cards carry them.
function quietSaid(rows) {
  const semis = rows.sox?.moves?.[1], lead = rows.ndx?.moves?.[1];
  if (!Number.isFinite(lead) || Math.abs(lead) >= R.movePct) return NOTHING;
  const spx = rows.spx?.moves?.[1];
  if (Number.isFinite(spx) && Math.abs(spx) >= R.movePct) {
    const rounded = Number(lead.toFixed(1));
    const verb = spx < 0 ? '내렸습니다.' : '올랐습니다.';
    if (Math.sign(rounded) === Math.sign(spx)) return say('S&P 500이 나스닥 100보다 더 ' + verb);
    const other = rounded === 0 ? '보합이었고' : rounded < 0 ? '내렸지만' : '올랐지만';
    return say('나스닥 100은 ' + other + ' S&P 500은 ' + verb);
  }
  const band = `나스닥 100은 ${R.movePct}% 안에서 움직인 날입니다.`;
  if (Number.isFinite(semis) && Math.abs(semis) >= R.movePct) return say(`반도체가 앞서 ${semis > 0 ? '올랐고' : '내렸고'}, ${band}`);
  return say(`나스닥 100의 등락 폭이 ${R.movePct}% 미만이기 때문에 방향을 단정하기 어렵습니다.`);
}

// The headline while the semiconductors' close is still being collected and the leaders-against-the-market rule cannot
// be read: which way the leaders' index and the equal weight went, in words (the cards carry the figures), and the wait.
// "나스닥 100은 내렸고 동일가중은 올랐습니다. 반도체 지수는 집계 전입니다."
function pendingShapeSaid(ndx, rsp) {
  const way = (value) => (Number(value.toFixed(1)) > 0 ? '올랐' : Number(value.toFixed(1)) < 0 ? '내렸' : '보합이었');
  const lead = ndx.moves[1], rest = rsp?.moves?.[1];
  const said = Number.isFinite(rest) ? `나스닥 100은 ${way(lead)}고 동일가중은 ${way(rest)}습니다.` : `나스닥 100은 ${way(lead)}습니다.`;
  return say(`${said} 반도체 지수는 집계 전입니다.`);
}

// A one-session move that rounds to 0.0% is 보합, printed with the two digits that show its side ("S&P 500 보합(-0.04%)").
const FLAT_DIGITS = 2;
/** The one sign-and-decimal rule for a session move: one decimal, two when one would print 0.0% (브리핑's chips read it too). */
export const sessionMoveDigits = (value) => (Number.isFinite(value) && Number(value.toFixed(1)) === 0 && value !== 0 ? FLAT_DIGITS : 1);
function moveSaid(row) {
  const c = dayClaim(row);
  const value = c?.figures?.[0]?.value;
  if (!Number.isFinite(value) || Number(value.toFixed(1)) !== 0) return say('{lab} {m}', { lab: row.label, m: c });
  return say('{lab} 보합({m})', { lab: row.label, m: { ...c, figures: c.figures.map((figure, index) => (index ? figure : { ...figure, digits: FLAT_DIGITS })) } });
}

/** "11/24 반도체 -8.3%, 나스닥 100 -2.0%, S&P 500 -0.5%, 동일가중 +0.3%. 하락이 주도주에 몰린 날입니다." */
function movesSaid(rows, asOf, advanceRatio, semisPending = false) {
  const parts = ['sox', 'ndx', 'spx', 'rsp'].map((id) => rows[id]).filter((row) => dayClaim(row)).map(moveSaid);
  if (!parts.length) return NOTHING;
  return sayJoin([say('{d} {list}.', { d: shortDate(asOf), list: sayJoin(parts, ', ') }), shapeSaid(rows.ndx, rows.rsp, advanceRatio, rows.sox, semisPending)], ' ');
}

/**
 * The share of a rebound's gain (its low to its highest close since) the close has given back, for an index that fell
 * this session and whose highest close since the low came before it. A session that rose gave nothing back.
 */
function givenBack(row) {
  const e = row?.episode;
  if (!e?.peak || !e.low || e.peak.date === row.asOf || !(e.peak.value > e.low.value) || !(row.moves?.[1] < 0)) return null;
  return { share: (e.peak.value - e.close) / (e.peak.value - e.low.value) * 100, rise: (e.peak.value / e.low.value - 1) * 100, peak: e.peak };
}
function giveBackSaid(rows, rebound) {
  if (!rebound || rebound.state === 'failed') return NOTHING;
  const read = [rows.sox, rows.ndx].filter(Boolean).map((row) => ({ row, back: givenBack(row) }))
    .filter((item) => item.back && item.back.share >= R.giveBackMinShare);
  if (!read.length || !read.some((item) => item.back.share >= R.giveBackShare) || !read.some((item) => item.row.moves[1] <= -R.movePct)) return NOTHING;
  // Each rise is measured from the index's own episode low; one date heads the sentence only when the lows share it,
  // else each piece names its own (SOX and NDX lows of different days were dated by the rebound's one low).
  const lows = [...new Set(read.map(({ row }) => row.episode.low.date))];
  const shared = lows.length === 1 ? lows[0] : null;
  const piece = ({ row, back }) => say(shared ? '{lab} {rise} 중 {s}' : `{lab}(${shortDate(row.episode.low.date)} 저점 뒤) {rise} 중 {s}`, { lab: row.label, rise: pctClaim(row.id, 'reboundRise', back.rise, row.asOf, row.label), s: claim({ subject: row.id, measure: 'reboundGivenBack', asOf: row.asOf,
    figures: [{ value: back.share, unit: 'share', digits: 0, basis: 'reboundGivenBack', label: row.label }] }) });
  return shared ? say('{d} 저점 뒤 오른 폭 가운데 {list}를 되돌렸습니다.', { d: shortDate(shared), list: sayJoin(read.map(piece), ', ') })
    : say('저점 뒤 오른 폭 가운데 {list}를 되돌렸습니다.', { list: sayJoin(read.map(piece), ', ') });
}

const factsOn = (day, asOf) => (Array.isArray(day?.facts) && day?.sessions?.us === asOf ? day.facts.filter((fact) => fact?.date === asOf) : []);
const byMateriality = (a, b) => Number(b.materiality || 0) - Number(a.materiality || 0);

// The sub-theme whose median went furthest past its theme's, the theme's way: "반도체 -8.4%(메모리/스토리지 -11.0%)".
function furthestPart(fact) {
  const way = Math.sign(fact.change);
  return (Array.isArray(fact.parts) ? fact.parts : []).filter((part) => part?.name && Number.isFinite(part.change) && way * (part.change - fact.change) >= R.partGapPp)
    .sort((a, b) => way * (b.change - a.change))[0] || null;
}

/** Where the session's move gathered: the theme groups and the most material stocks on the index's side, then one group against it. */
function gatheredOf(day, asOf, direction) {
  const facts = factsOn(day, asOf);
  const sided = (fact) => Number.isFinite(fact.change) && Math.sign(fact.change) === direction;
  const themes = facts.filter((fact) => fact.kind === 'group-move' && String(fact.id).startsWith('group:theme:') && R.ranks.includes(fact.rank));
  const groups = themes.filter(sided).sort(byMateriality).slice(0, R.groupsMax);
  const names = facts.filter((fact) => fact.kind === 'stock-move' && fact.subjects?.[0] && sided(fact)).sort(byMateriality).slice(0, R.namesMax);
  const against = themes.filter((fact) => Number.isFinite(fact.change) && Math.sign(fact.change) === -direction).sort(byMateriality)[0] || null;
  if (!groups.length && !names.length) return null;
  const wholeSaid = (fact) => say('{lab} {m}', { lab: fact.label, m: pctClaim(fact.id, 'groupChange1d', fact.change, asOf, fact.label) });
  const groupSaid = (fact) => {
    const whole = wholeSaid(fact);
    const part = furthestPart(fact);
    return part ? say('{whole}({name} {m})', { whole, name: part.name, m: pctClaim(`${fact.id}/${part.name}`, 'groupChange1d', part.change, asOf, part.name) }) : whole;
  };
  // A named mover carries the headline the cause model attributed to it (day-cause.js moverCauses), and nothing without one.
  // A cause the 촉매 line above already prints (sessionCatalysts) is not repeated.
  const causes = names.length ? moverCauses(day, asOf) : new Map();
  const onFace = new Set(names.length ? sessionCatalysts(day, asOf).items.map((item) => item.id) : []);
  const nameSaid = (fact) => {
    const move = say('{sym} {m}', { sym: fact.subjects[0], m: pctClaim(`stock:${fact.subjects[0]}`, 'change1d', fact.change, asOf, fact.subjects[0]) });
    const cause = causes.get(fact.subjects[0]);
    if (cause && onFace.has(cause.id)) return move;
    return cause ? say('{move}({cause})', { move, cause: cause.said }) : move;
  };
  const said = sayJoin([
    groups.length ? say('테마로는 {list}.', { list: sayJoin(groups.map(groupSaid), ', ') }) : NOTHING,
    names.length ? say('큰 종목으로는 {list}.', { list: sayJoin(names.map(nameSaid), ', ') }) : NOTHING,
    against ? say('반대로 {g}.', { g: groupSaid(against) }) : NOTHING
  ], ' ');
  return { label: direction < 0 ? '내린 곳' : '오른 곳', said, groups: groups.map((fact) => fact.label), top: groups.length ? wholeSaid(groups[0]) : null, names: names.map((fact) => fact.subjects[0]) };
}

/**
 * Why the S&P 500 moved less (or more) than its leaders: the sector that pulled hardest the index's way, what every other
 * sector added up to, and the sectors that went the other way (market-day.json indexSplit). The equal weight and the Dow
 * hold less of that one sector, which is the whole of the difference on a day the rest of the index rose.
 */
function splitOf(day, asOf, spx) {
  const split = day?.indexSplit, move = spx?.moves?.[1];
  if (split?.date !== asOf || !Array.isArray(split.sectors) || !(split.coverage >= R.splitCoverage) || !Number.isFinite(move) || !move || Math.abs(split.total - move) > R.splitGapPp) return null;
  const way = Math.sign(move);
  const lead = [...split.sectors].sort((a, b) => way * (b.contribution - a.contribution))[0];
  if (!lead || way * lead.contribution <= 0) return null;
  const rest = split.total - lead.contribution;
  const points = (subject, value, label) => claim({ subject, measure: 'indexContribution', asOf, figures: [{ value, unit: 'pp', basis: 'indexContribution', label }] });
  const share = claim({ subject: `sector:${lead.sector}`, measure: 'indexWeight', asOf, figures: [{ value: lead.weight, unit: 'share', digits: 0, basis: 'indexWeight', label: sectorLabel(lead.sector) }] });
  const pull = way < 0 ? ['끌어내렸고', '끌어올렸습니다', '끌어내렸습니다'] : ['끌어올렸고', '끌어내렸습니다', '끌어올렸습니다'];
  const against = split.sectors.filter((row) => row !== lead && way * row.change <= -R.splitAgainstPct && row.weight >= R.splitAgainstWeight)
    .sort((a, b) => way * (a.contribution - b.contribution)).slice(0, R.splitAgainstMax);
  const said = sayJoin([
    say(`{lab} {m} 가운데 {sec}(비중 {w})이 {a} ${pull[0]}, 나머지 업종은 합쳐 {b} ${way * rest < 0 ? pull[1] : pull[2]}.`, { lab: spx.label, m: dayClaim(spx), sec: sectorLabel(lead.sector), w: share,
      a: points(`sector:${lead.sector}`, lead.contribution, sectorLabel(lead.sector)), b: points('spx:rest', rest, '나머지 업종') }),
    against.length ? say(way < 0 ? '{list}가 올랐습니다.' : '{list}가 내렸습니다.', { list: sayJoin(against.map((row) => say('{sec} {m}', { sec: sectorLabel(row.sector), m: pctClaim(`sector:${row.sector}`, 'sectorChange1d', row.change, asOf, sectorLabel(row.sector)) })), ', ') }) : NOTHING,
    way * rest < 0 ? say('동일가중과 다우는 {sec} 비중이 작아 그만큼 덜 움직였습니다.', { sec: sectorLabel(lead.sector) }) : NOTHING
  ], ' ');
  return { label: '지수 안에서', said, lead: lead.sector, against: against.map((row) => row.sector) };
}

// An after-hours extreme the last print did not hold: " 한때 +12.4%까지 올랐다가 +0.9%" reads as "시간외 +0.9%, 한때 +12.4%".
// The extremes are the after-hours artifact's; beside a later print (event-briefs.js reportReaction chose the brief's) one
// is said only while it is still beyond that print by the same thresholds, on its own side.
function fadeSaid(row, asOf) {
  const last = Number(row.extendedPct);
  const beyond = (extreme, measure) => (measure === 'afterHoursHigh' ? extreme > last : extreme < last);
  const pick = (extreme, measure) => (readNumber(extreme) != null && beyond(extreme, measure) && Math.abs(extreme) >= R.afterHoursSwingPct && Math.abs(extreme - last) >= R.afterHoursFadePp
    ? say(', 한때 {x}', { x: pctClaim(`stock:${row.symbol}`, measure, Number(extreme), asOf, row.symbol) }) : NOTHING);
  const up = pick(row.highPct, 'afterHoursHigh'), down = pick(row.lowPct, 'afterHoursLow');
  // The larger departure from the last print is the one said.
  if (up.text && down.text) return Math.abs(row.highPct - last) >= Math.abs(row.lowPct - last) ? up : down;
  return up.text ? up : down;
}

/**
 * The companies that reported after this session's close, by index weight: the extended-hours move off the regular close
 * and, beside it, the regular session's own move when the ledger or `regularMoves` (symbol -> % on this session, from the
 * screener rows of the same session) has it. Provisional prints (the artifact says so).
 */
function afterHoursOf(afterHours, briefs, day, asOf, regularMoves) {
  if (afterHours?.sessionDate !== asOf || !Array.isArray(afterHours.rows)) return null;
  const nameOf = new Map((Array.isArray(briefs?.briefs) ? briefs.briefs : []).filter((row) => row?.symbol && row.nameKo).map((row) => [row.symbol, row.nameKo]));
  const regular = new Map([...Object.entries(regularMoves || {}), ...factsOn(day, asOf).filter((fact) => fact.kind === 'stock-move').map((fact) => [fact.subjects?.[0], fact.change])]);
  const rows = afterHours.rows.filter((row) => row?.symbol && readNumber(row.changePct) != null)
    .sort((a, b) => (Number(b.indexWeight) || 0) - (Number(a.indexWeight) || 0)).slice(0, R.afterHoursMax);
  if (!rows.length) return null;
  // Each company's report brief of this session (its result clause) and its one reaction (event-briefs.js reportReaction:
  // the later of the brief's latest trade and this artifact's last print, with that print's moment).
  const briefOf = (sym) => (Array.isArray(briefs?.briefs) ? briefs.briefs : []).find((brief) => brief?.kind === 'earnings' && brief.symbol === sym && brief.eventDate === asOf) || null;
  const reads = rows.map((row) => {
    const brief = briefOf(row.symbol);
    const reaction = reportReaction(brief?.reaction || null, afterHours, row.symbol, { reportDay: asOf });
    return { row, brief, reaction, atMs: Date.parse(reaction?.extendedAt || '') };
  });
  // One moment for the list when its prints are within an hour (the latest named), else each print names its own.
  const times = reads.map((read) => read.atMs).filter(Number.isFinite);
  const apart = times.length > 1 && Math.max(...times) - Math.min(...times) > 3600000;
  const piece = ({ row, brief, reaction }) => {
    const name = nameOf.get(row.symbol) ? `${nameOf.get(row.symbol)}(${row.symbol})` : row.symbol;
    const subject = `stock:${row.symbol}`;
    const session = regular.get(row.symbol);
    // The result in the one wording (reaction-read.js resultSaid): revenue and EPS each against its own estimate.
    const result = brief ? resultSaid(brief, { asOf }) : NOTHING;
    const closed = reaction?.basis === 'close' && Number.isFinite(reaction.firstPct);
    const move = closed ? say(' 첫 거래일 {a}', { a: pctClaim(subject, 'reportReactionFirst', reaction.firstPct, asOf, row.symbol) })
      : say(' {w} {a}', { w: latestTradeWord(reaction), a: pctClaim(subject, 'afterHoursChange', Number(reaction.extendedPct), asOf, row.symbol) });
    const fade = closed ? NOTHING : fadeSaid({ ...reaction, symbol: row.symbol }, asOf);
    // The print's own moment sits on the print; with no extreme between, it shares one bracket with the regular move.
    const stamp = apart && !closed && kstMinute(reaction.extendedAt) ? `${kstMinute(reaction.extendedAt)} 체결` : '';
    const regularMove = Number.isFinite(session) ? say('정규장 {r}', { r: pctClaim(subject, 'change1d', session, asOf, row.symbol) }) : NOTHING;
    const lead = sayJoin([say('{name}', { name }), result.text ? say(' {r}에', { r: result }) : NOTHING, move], '');
    const notes = (parts) => (parts.some((part) => part.text) ? say('({n})', { n: sayJoin(parts, ', ') }) : NOTHING);
    return fade.text ? sayJoin([lead, notes([say(stamp)]), fade, notes([regularMove])], '') : sayJoin([lead, notes([say(stamp), regularMove])], '');
  };
  const at = apart || !times.length ? '' : kstMinute(new Date(Math.max(...times)).toISOString());
  return { label: '장 마감 뒤 실적', said: say(`{list}. 시간외 가격은 ${at ? `${at} 체결까지의 ` : ''}잠정값입니다.`, { list: sayJoin(reads.map(piece), ', ') }), symbols: rows.map((row) => row.symbol) };
}

/**
 * The session read of the opening's rows.
 * @param {{rows: object, asOf: string, rebound?: object|null, day?: object|null, afterHours?: object|null, briefs?: object|null, regularMoves?: object|null, advanceRatio?: number|null}} input
 *   `advanceRatio`: the session's share of members up (session-shape.js sessionAdvanceRatio), the participation input.
 * @returns {{said: object, moves: object, gathered: object|null, split: object|null, afterHours: object|null}|null} `said`: the session's own
 *   sentence(s); `moves`: its first sentence only (the indexes' moves and their shape); `gathered`, `split` and `afterHours`: { label, said } face lines, each null without its data
 *   (`gathered.top`: the first group's own move, the line 오늘 links to 테마와 섹터 with).
 */
export function sessionReadOf({ rows, asOf, rebound = null, day = null, afterHours = null, briefs = null, regularMoves = null, advanceRatio = null, semisPending = false } = {}) {
  if (!rows?.ndx || !Number.isFinite(rows.ndx.moves?.[1])) return null;
  const moves = movesSaid(rows, asOf, advanceRatio, semisPending);
  if (!moves.text) return null;
  const direction = Math.abs(rows.ndx.moves[1]) >= R.movePct ? Math.sign(rows.ndx.moves[1]) : 0;
  const pending = semisPending && !sessionShape(rows.ndx.moves[1], rows.rsp?.moves?.[1]);
  const shaped = pending ? { key: null, said: pendingShapeSaid(rows.ndx, rows.rsp) } : shapeOf(rows.ndx, rows.rsp, advanceRatio, rows.sox, semisPending);
  return {
    said: sayJoin([moves, giveBackSaid(rows, rebound)], ' '),
    // The moves alone: the one-line summary a screen without its own story line shows beside a link to 오늘.
    moves,
    // The shape alone (leaders against the broad market, no figures): the headline 오늘 and 브리핑 lead with, the moves
    // going to their index cards. A quiet day has no shape clause in the moves line, but the head still says what it was.
    shape: shaped.said.text ? shaped.said : quietSaid(rows),
    shapeKey: shaped.key,
    gathered: direction ? gatheredOf(day, asOf, direction) : null,
    split: direction ? splitOf(day, asOf, rows.spx) : null,
    spread: reboundSpreadOf({ day, asOf, rebound, index: rows.sox }),
    afterHours: afterHoursOf(afterHours, briefs, day, asOf, regularMoves)
  };
}
