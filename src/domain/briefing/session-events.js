// The session's events: for one US session, the scheduled releases and decisions that came out on it and on the session
// before (the FOMC decision of event-briefs.json kind 'fomc', the monthly releases with the release owner's verdict —
// release-reading.js — and the tier-1 earnings briefs), each with a reading built by rule from facts the artifacts
// already hold. No AI call and no figure of its own: every number in a reading is a brief's checked figure, a close of
// history.json, a series of macro-history.json or a market-day.json fact. A reading whose inputs are missing is left out
// (the event keeps its mark and title).
// 12/9–12/10 (owner 2026-12-11): the FOMC raised after a hold and Broadcom reported the same evening, and 12/10's CPI day
// fell -2.9% with 6% of stocks up; 브리핑 and 오늘 named neither event and 뉴스 › 발표 printed the figures without a reading.
// Readers: 브리핑 (event block, week strip), 오늘 (head pointer), 뉴스 › 발표 (the card's reading line). Lazy: never boot.
import { buildCloseSeries } from '../market/session/close-series.js';
import { sessionStep } from '../market/session/move-size.js';
import { seriesOf } from '../macro/macro-read.js';
import { policyPathOf } from '../market/story/cross-market.js';
import { sidesOf } from '../entity/report-result.js';
import { printsPct, nextQuarterGuide, guidanceMidpoint, quarterRevenueFigure } from './reaction-read.js';
import { shortDate } from '../content/date-labels.js';
import { withSubjectParticle, withTopicParticle, withObjectParticle } from '../content/korean-particle.js';
import { signedText } from '../shared/number.js';
import { isIsoDay } from '../shared/session-date.js';
import { nextCheckFact } from './schedule.js';

/** Which event leads a window: a rate decision moves every price, a monthly release the rate path, a report its group. */
export const EVENT_WEIGHT = Object.freeze({ fomc: 3, release: 2, earnings: 1 });
/** A same-day index move inside this band is read as 보합 (no reaction to the event worth a word). */
export const EVENT_FLAT_PCT = 0.3;
/** A report's first-day move this far from its group's move that day is its own (버텼다 / 뒤처졌다), else it went with it. */
export const REPORT_GROUP_GAP_PP = 3;
/** A release-day index move at least this large with the 10-year inside the release owner's quiet band is not the print's. */
export const RELEASE_BIG_INDEX_PCT = 1;
/** The release owner's quiet band for the 10-year on a release day (release-reading.js RATE_DAY_MOVE_BP). */
export const RELEASE_QUIET_BP = 3;

const ACTION_WORDS = Object.freeze({ hike: '인상', cut: '인하', hold: '동결' });
const RELEASE_MARKS = Object.freeze({ 'us-ppi': 'PPI', 'us-cpi': 'CPI', 'us-pce': 'PCE', 'us-nfp': '고용', 'us-retail': '소매판매' });
const RELEASE_SUBJECT = Object.freeze({ 'us-ppi': '생산자물가', 'us-cpi': '물가 수치', 'us-pce': '물가 수치', 'us-nfp': '고용 수치', 'us-retail': '소비 수치' });
const RELEASES_LINK = Object.freeze({ route: 'market-news', view: 'releases' });
const dayOf = (value) => String(value || '').slice(0, 10);
const addDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const pct1 = (value) => signedText(value, Math.abs(value) < 0.1 ? 2 : 1, '%');
const pp2 = (value) => `${signedText(value, 2, '%p')}`;
const level2 = (value) => value.toFixed(2);

// ---- facts read off the artifacts -----------------------------------------------------------------------------------------
/** One session's close-to-close change of a history field (% or bp), with the date; null without both closes. */
export function sessionMove(history, field, date, unit = 'pct') {
  const series = buildCloseSeries(Array.isArray(history) ? history : [], field, { through: date });
  const last = series.at(-1), prev = series.at(-2);
  return last && prev && last.date === date ? { date, value: sessionStep(unit, prev.value, last.value) } : null;
}

/** The US session before `date` in the close history (the S&P 500's own dates), or null. */
export function priorSession(history, date) {
  const series = buildCloseSeries(Array.isArray(history) ? history : [], 'spx', { through: date });
  const index = series.findIndex((row) => row.date === date);
  return index > 0 ? series[index - 1].date : null;
}

// "4-1/4" → 4.25, "3-3/4" → 3.75, "4" → 4: the statement's own way of writing a rate.
function statementRate(text) {
  const m = String(text || '').trim().match(/^(\d+)(?:-(\d)\/(\d))?$/);
  return m ? Number(m[1]) + (m[2] ? Number(m[2]) / Number(m[3]) : 0) : null;
}
const STEP_WORDS = Object.freeze({ '1/4': 0.25, '1/2': 0.5, '3/4': 0.75 });

/**
 * The FOMC brief as typed facts: the action (the statement's verb), its step, the new range, the decision before it (the
 * target range's upper bound around that statement's date, macro-history.json), the vote, the dot-plot median when a
 * transcript point gives it, and the 2-year against the target midpoint the session before the decision (cross-market.js
 * policyPathOf — the one policy-path gap the site reads). Missing inputs are null, never guessed.
 */
export function fomcFacts(brief, { macroHistory = null } = {}) {
  if (brief?.kind !== 'fomc' || !isIsoDay(dayOf(brief.eventDate))) return null;
  const date = dayOf(brief.eventDate);
  const figures = Array.isArray(brief.figures) ? brief.figures : [];
  const rate = figures.find((row) => row?.metric === 'policy_rate_range') || null;
  const verb = String(rate?.quote || '').match(/decided to (raise|lower|maintain)\b/i)?.[1]?.toLowerCase() || null;
  const action = { raise: 'hike', lower: 'cut', maintain: 'hold' }[verb] || null;
  const stepText = String(rate?.quote || '').match(/by (\d\/\d|\d+(?:\.\d+)?) percentage point/i)?.[1] || null;
  const step = stepText ? STEP_WORDS[stepText] ?? Number(stepText) : null;
  const bounds = String(rate?.value || '').match(/^\s*([\d/-]+)\s+to\s+([\d/-]+)\s+percent/i);
  const range = bounds ? { lower: statementRate(bounds[1]), upper: statementRate(bounds[2]) } : null;
  // The decision before: the upper bound the day after that statement against the day before it.
  const upper = seriesOf(macroHistory, 'fedTargetUpper');
  const prevDate = dayOf(brief.previousSource?.date);
  const onOrBefore = (d) => upper.filter((row) => row.date <= d).at(-1) || null;
  const before = isIsoDay(prevDate) ? onOrBefore(addDays(prevDate, -1)) : null;
  const after = isIsoDay(prevDate) ? onOrBefore(addDays(prevDate, 1)) : null;
  const previous = before && after && after.date >= prevDate ? { date: prevDate, action: after.value > before.value ? 'hike' : after.value < before.value ? 'cut' : 'hold' } : null;
  const vote = String(figures.find((row) => row?.metric === 'vote')?.value || '').match(/^(\d+)-(\d+)$/);
  // The dot-plot median: a checked transcript point that names the dot plot, its horizon and one rate.
  const dotPoint = (brief.callPoints?.points || []).map((point) => String(point?.text || '')).find((text) => /점도표/.test(text) && /(내년|올해|\d{4}년)\s*말/.test(text) && /\d+(?:\.\d+)?%/.test(text));
  const dot = dotPoint ? { value: Number(dotPoint.match(/(\d+(?:\.\d+)?)%/)[1]), horizon: dotPoint.match(/(내년|올해|\d{4}년)\s*말/)[0].replace(/\s+/g, ' ') } : null;
  const path = macroHistory ? policyPathOf(macroHistory, addDays(date, -1))?.now || null : null;
  return { date, action, step: Number.isFinite(step) ? step : null, range: range?.lower != null && range?.upper != null ? range : null, previous,
    vote: vote ? { for: Number(vote[1]), against: Number(vote[2]) } : null, dot,
    priced: path && path.date < date ? { date: path.date, gapPp: path.gapBp / 100, lean: path.lean } : null };
}

// ---- readings --------------------------------------------------------------------------------------------------------
/**
 * The FOMC decision read by rule: was it priced (the 2-year against the midpoint before the decision, cross-market.js lean),
 * how the S&P 500 took it that session, and where the dot plot leaves the path. { kind, title, text, facts } or null
 * without an action.
 */
// The session after a decision the same day did not move: the index's move, when it was no flat day and the ledger's own
// reason of that move names the rate path (cause-topics.js rate-hike / inflation, as topic or paired topic). 12/9's hike
// read "보합에 그쳤습니다" while the next session's -2.9% carried 금리 인상 우려 as its reason, and nothing tied the two.
const RATE_CAUSE_TOPICS = Object.freeze(['rate-hike', 'inflation', 'rate-cut']);
const FOLLOW_MIN_PCT = 1;
function rateFollowThrough(history, day, date) {
  const series = buildCloseSeries(Array.isArray(history) ? history : [], 'spx', {});
  const index = series.findIndex((row) => row.date === date);
  const next = index >= 0 ? series[index + 1] : null;
  if (!next) return null;
  const move = sessionMove(history, 'spx', next.date);
  const fact = (Array.isArray(day?.facts) ? day.facts : []).find((row) => row?.kind === 'price' && row.asset === 'spx' && row.date === next.date);
  const cause = fact?.cause;
  if (!move || Math.abs(move.value) < FOLLOW_MIN_PCT || !cause?.word || ![cause.topic, cause.also].some((topic) => RATE_CAUSE_TOPICS.includes(topic))) return null;
  return { date: next.date, change: move.value, word: cause.word };
}

export function fomcReading(brief, { history = [], macroHistory = null, day = null, asOf = null } = {}) {
  const facts = fomcFacts(brief, { macroHistory });
  if (!facts?.action) return null;
  const word = ACTION_WORDS[facts.action];
  const step = facts.action !== 'hold' && facts.step ? `${facts.step.toFixed(2)}%p ` : '';
  const range = facts.range ? `, ${level2(facts.range.lower)}~${level2(facts.range.upper)}%` : '';
  const tail = [facts.previous ? `${shortDate(facts.previous.date)} ${ACTION_WORDS[facts.previous.action]} 뒤` : '',
    facts.vote ? `${facts.vote.for}-${facts.vote.against}${facts.vote.against === 0 ? ' 전원 찬성' : ''}` : ''].filter(Boolean).join(', ');
  const title = `FOMC ${step}${word}${range}${tail ? `(${tail})` : ''}`;
  const spx = sessionMove(history, 'spx', facts.date);
  const flat = spx && Math.abs(spx.value) < EVENT_FLAT_PCT;
  // A decision of a session before the face's names its own date ("12/9 결정일"), never "당일" under another day's head.
  const when = isIsoDay(asOf) && isIsoDay(facts.date) && facts.date < asOf ? `${shortDate(facts.date)} 결정일` : '당일';
  const sameDay = !spx ? '' : flat ? `${when} S&P 500 영향은 보합(${pct1(spx.value)})에 그쳤습니다` : `${when} S&P 500은 ${pct1(spx.value)}였습니다`;
  // Priced: the 2-year leaned the decision's way before it (policyLean 'hike' / 'cut' / 'hold').
  let kind = 'decision';
  let first = '';
  if (facts.priced) {
    const gap = pp2(facts.priced.gapPp);
    const priced = facts.priced.lean === facts.action;
    kind = priced ? 'priced' : 'surprise';
    first = priced
      ? `결정 전 2년물이 기준금리 중간값보다 ${gap.replace(/^[+-]/, '')} ${facts.priced.gapPp >= 0 ? '높아' : '낮아'} ${withTopicParticle(word)} 이미 가격에 있었`
      : `결정 전 2년물은 기준금리 중간값 대비 ${gap}로 ${withObjectParticle(word)} 반영하지 않아 예상 밖 결정이었`;
  }
  const sentence1 = first && sameDay ? `${first}고, ${sameDay}.` : first ? `${first}습니다.` : sameDay ? `${sameDay}.` : '';
  // The dot plot against the new range: above it leaves room for more of the same, below it points the other way.
  let sentence2 = '';
  if (facts.dot && facts.range) {
    const dot = `점도표 중간값은 ${facts.dot.horizon} ${facts.dot.value}%로`;
    sentence2 = facts.dot.value > facts.range.upper ? `${dot} 지금 범위보다 높아 추가 인상 여지를 남겼습니다.`
      : facts.dot.value < facts.range.lower ? `${dot} 지금 범위보다 낮아 인하 쪽 경로입니다.`
        : `${dot} 지금 범위 안이라 동결 경로입니다.`;
  }
  const follow = flat ? rateFollowThrough(history, day, facts.date) : null;
  const sentence3 = follow ? `다음 거래일(${shortDate(follow.date)}) S&P 500은 ${pct1(follow.change)}였고, 보도가 꼽은 이유는 ${follow.word}입니다.` : '';
  const text = [sentence1, sentence2, sentence3].filter(Boolean).join(' ');
  return { kind, title, text, facts: { ...facts, spx, follow } };
}

// The theme group the day ledger moved the company with on `date` (market-day.json group-move whose members hold it): the
// company's own first theme (its stock-move fact's `themes`, else the first theme its company events name — AVGO's is
// theme:semiconductor), else the heaviest such group; without the ledger of that session the S&P 500's close that day.
function sameDayBenchmark(symbol, date, { day = null, history = [] } = {}) {
  const facts = Array.isArray(day?.facts) ? day.facts : [];
  const groups = facts.filter((fact) => fact?.kind === 'group-move' && fact.date === date && String(fact.group || '').startsWith('theme:')
    && Array.isArray(fact.members) && fact.members.includes(symbol) && Number.isFinite(fact.change));
  const ownTheme = facts.find((fact) => fact?.kind === 'stock-move' && fact.subjects?.[0] === symbol && Array.isArray(fact.themes) && fact.themes.length)?.themes?.[0]
    || facts.filter((fact) => fact?.kind === 'company-event' && fact.subjects?.[0] === symbol).flatMap((fact) => fact.why || []).find((key) => String(key).startsWith('theme:'))?.slice(6) || null;
  const group = groups.find((fact) => fact.group === `theme:${ownTheme}`)
    || groups.sort((a, b) => Number(b.materiality || 0) - Number(a.materiality || 0))[0];
  if (group) return { label: group.label, value: group.change, basis: 'group' };
  const spx = sessionMove(history, 'spx', date);
  return spx ? { label: 'S&P 500', value: spx.value, basis: 'index' } : null;
}

/**
 * A report read by rule: revenue against the estimate (report-result.js, ±1% 비슷), the next quarter's revenue guide
 * against this quarter's revenue, and the first session's move against its group that day. { kind, title, text, facts }
 * or null when the brief has neither a result nor a guide.
 */
export function earningsReading(brief, { history = [], day = null, calendar = null } = {}) {
  if (brief?.kind !== 'earnings') return null;
  const name = brief.nameKo || brief.symbol;
  const sides = sidesOf(brief);
  const side = sides.find((row) => row.metric === 'revenue') || sides[0] || null;
  // The result as a verb stem ("매출은 예상 대비 -0.4%로 비슷했", "매출은 예상보다 1.4% 낮았"): '고' joins the guide, '습니다' ends it.
  const subject = side ? `${side.label}${side.particle === '이' ? '은' : '는'}` : '';
  const stem = !side ? '' : side.side === 'inline' ? `${subject} 예상${printsPct(side.pct) ? ` 대비 ${pct1(side.pct)}로` : '과'} 비슷했`
    : `${subject} 예상보다 ${printsPct(side.pct) ? `${Math.abs(side.pct).toFixed(1)}% ` : ''}${side.side === 'beat' ? '높았' : '낮았'}`;
  const next = nextQuarterGuide(brief, calendar);
  // This quarter's revenue against the guide's centre: both read by reaction-read.js (the quarter's own row, never the
  // full-year one; "X plus or minus Y" centred on X), the same pair 종목 실적 요약 prints.
  const revenue = quarterRevenueFigure(brief);
  const reported = revenue ? guidanceMidpoint(String(revenue.value).split(/;\s*/)[0]) : null;
  const centre = next?.row ? guidanceMidpoint(next.row.value) : null;
  const guidePct = centre && reported ? (centre / reported - 1) * 100 : null;
  const guide = guidePct == null ? '' : `다음 분기 매출 전망은 이번 분기보다 ${Math.abs(guidePct).toFixed(0)}% ${guidePct >= 0 ? '높습니다' : '낮습니다'}`;
  if (!stem && !guide) return null;
  const head = stem && guide ? `${stem}고, ${guide}.` : guide ? `${guide}.` : `${stem}습니다.`;
  // The first regular session's close against the group the ledger moved it with that day.
  const reaction = brief.reaction?.basis === 'close' && isIsoDay(dayOf(brief.reaction.firstDate)) && Number.isFinite(brief.reaction.firstPct) ? brief.reaction : null;
  const bench = reaction ? sameDayBenchmark(String(brief.symbol || '').toUpperCase(), reaction.firstDate, { day, history }) : null;
  let kind = 'report';
  let move = '';
  if (reaction) {
    const own = pct1(reaction.firstPct);
    const at = `첫 거래일(${shortDate(reaction.firstDate)})`;
    if (bench) {
      const gap = reaction.firstPct - bench.value;
      const group = `${withSubjectParticle(bench.label)} ${pct1(bench.value)}일 때`;
      // 버텼다 only against a falling benchmark, 더 약했다 only against a falling or flat one: the words follow both moves.
      const benchDown = bench.value <= -EVENT_FLAT_PCT;
      kind = gap >= REPORT_GROUP_GAP_PP ? (benchDown ? 'held' : 'led') : gap <= -REPORT_GROUP_GAP_PP ? (bench.value >= EVENT_FLAT_PCT ? 'trailed' : 'lagged') : 'with-group';
      move = { held: `${at} ${group} ${own}로 버텼습니다.`, led: `${at} ${group} ${own}로 크게 앞섰습니다.`, lagged: `${at} ${group} ${own}로 더 약했습니다.`,
        trailed: `${at} ${group} ${own}로 뒤처졌습니다.`, 'with-group': `${at} ${own}로, 같은 날 ${withSubjectParticle(bench.label)} ${pct1(bench.value)}였던 것과 비슷했습니다.` }[kind];
    } else move = `${at} 주가는 ${own}였습니다.`;
  }
  return { kind, title: `${name} 실적`, text: [head, move].filter(Boolean).join(' '),
    facts: { revenue: side, guidePct, reaction: reaction ? { date: reaction.firstDate, pct: reaction.firstPct } : null, bench } };
}

/**
 * A monthly release read against the market that day (release-reading.js reading: kindWord, reaction). The 10-year inside
 * the owner's quiet band while the S&P 500 moved RELEASE_BIG_INDEX_PCT or more: the move is not read as the print's.
 * `asOf`: the face's session. A release of an earlier date is said in the past with its date inside the sentence: 12/11's
 * face (S&P 500 +0.3%) read "…S&P 500은 -2.9%여서, 이날 하락은…" of 12/10's CPI day under its own head.
 */
export function releaseEventReading(release, { asOf = null } = {}) {
  if (!release?.id || !RELEASE_MARKS[release.id] || release.state !== 'in') return null;
  const month = release.period ? `${Number(String(release.period).slice(5, 7))}월 ` : '';
  const title = `${month}${release.name}${release.kindWord ? ` ${release.kindWord}` : ''}`;
  const r = release.reaction || null;
  if (!r || !Number.isFinite(r.tnxBp)) return { kind: 'release', title, text: '', facts: { reaction: null } };
  const tnx = signedText(r.tnxBp / 100, 2, '%p');
  const spx = Number.isFinite(r.spxPct) ? r.spxPct : null;
  const quiet = Math.abs(r.tnxBp) < RELEASE_QUIET_BP;
  let kind = 'release';
  let text;
  const date = dayOf(release.date);
  const earlier = isIsoDay(asOf) && isIsoDay(date) && date < asOf;
  const on = earlier ? `${shortDate(date)} ${release.name} 발표일에 ` : '';
  if (quiet && spx != null && Math.abs(spx) >= RELEASE_BIG_INDEX_PCT) {
    kind = 'not-the-print';
    const way = spx < 0 ? '하락' : '상승';
    text = earlier
      ? `${on}10년 금리는 ${tnx}로 거의 그대로였고 S&P 500은 ${pct1(spx)}였습니다. 그날 ${withObjectParticle(way)} ${RELEASE_SUBJECT[release.id]}만으로 설명하기는 어렵습니다.`
      : `10년 금리는 하루 ${tnx}로 거의 그대로인데 S&P 500은 ${pct1(spx)}여서, 이날 ${way}은 ${RELEASE_SUBJECT[release.id]} 영향만으로 보기 어렵습니다.`;
  } else {
    kind = quiet ? 'quiet' : r.tnxBp > 0 ? 'rates-up' : 'rates-down';
    text = earlier
      ? `${on}10년 금리는 ${tnx}${release.reactionSaid ? `, ${release.reactionSaid}` : ''}였${spx != null ? `고 S&P 500은 ${pct1(spx)}였` : ''}습니다.`
      : `10년 금리는 하루 ${tnx}${release.reactionSaid ? `, ${release.reactionSaid}` : ''}${spx != null ? `. S&P 500은 ${pct1(spx)}였습니다` : ''}.`;
  }
  return { kind, title, text, facts: { reaction: r } };
}

// ---- the window ------------------------------------------------------------------------------------------------------
function eventOf(kind, date, { id, mark, reading, title, briefId = null, asOf = null }) {
  // `earlier`: an event of a session before the face's; it ranks below the session's own (topEvent).
  return { id, kind, date, earlier: !!asOf && date < asOf, mark, title: reading?.title || title, reading: reading?.text ? { kind: reading.kind, text: reading.text } : null, briefId, weight: EVENT_WEIGHT[kind], link: RELEASES_LINK };
}

/**
 * Every event dated `from` to `to` (US dates, inclusive): the FOMC briefs, the monthly releases (`releases`: release-reading.js
 * releaseReadings, figures in hand) and the tier-1 earnings briefs. Date order, the heaviest first within a day.
 */
export function eventsBetween({ from, to, briefs = null, releases = [], history = [], macroHistory = null, day = null, calendar = null } = {}) {
  if (!isIsoDay(from) || !isIsoDay(to)) return [];
  const inside = (date) => isIsoDay(date) && date >= from && date <= to;
  const list = Array.isArray(briefs?.briefs) ? briefs.briefs : [];
  const out = [];
  for (const brief of list) {
    const date = dayOf(brief?.eventDate);
    if (!inside(date)) continue;
    if (brief.kind === 'fomc') {
      const reading = fomcReading(brief, { history, macroHistory, day, asOf: to });
      out.push(eventOf('fomc', date, { id: brief.id, mark: `FOMC${reading?.facts?.action ? ` ${ACTION_WORDS[reading.facts.action]}` : ''}`, reading, title: 'FOMC 금리 결정', briefId: brief.id, asOf: to }));
    } else if (brief.kind === 'earnings' && brief.tier === 1) {
      const reading = earningsReading(brief, { history, day, calendar });
      out.push(eventOf('earnings', date, { id: brief.id, mark: `${brief.nameKo || brief.symbol} 실적`, reading, title: `${brief.nameKo || brief.symbol} 실적`, briefId: brief.id, asOf: to }));
    }
  }
  for (const release of Array.isArray(releases) ? releases : []) {
    if (!inside(dayOf(release?.date)) || release.state !== 'in' || !RELEASE_MARKS[release.id]) continue;
    out.push(eventOf('release', dayOf(release.date), { id: `release:${release.id}:${dayOf(release.date)}`, mark: release.id === 'us-ppi' && release.figures ? release.name + ' · ' + release.figures : RELEASE_MARKS[release.id], reading: releaseEventReading(release, { asOf: to }), title: release.name, asOf: to }));
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || b.weight - a.weight);
}

/** The session `asOf` and the session before it: { asOf, prior, events } (events of both dates, eventsBetween order). */
export function sessionEvents({ asOf, history = [], ...rest } = {}) {
  if (!isIsoDay(asOf)) return { asOf: null, prior: null, events: [] };
  const prior = priorSession(history, asOf);
  return { asOf, prior, events: eventsBetween({ from: prior || asOf, to: asOf, history, ...rest }) };
}

/** The event that leads the window: the session's own before an earlier session's, then the heaviest kind, the later one
 *  on a tie. null when the span has no event. */
export function topEvent(events = []) {
  return [...events].sort((a, b) => (a.earlier === true) - (b.earlier === true) || b.weight - a.weight || b.date.localeCompare(a.date))[0] || null;
}

/** date → the marks of that date's events ("FOMC 인상", "브로드컴 실적"), for the week strip. */
export function eventMarksByDate(events = []) {
  const out = new Map();
  for (const event of events) out.set(event.date, [...(out.get(event.date) || []), event.mark]);
  return out;
}

/** The next scheduled check after the session: the one '다음 확인' selector (schedule.js nextCheckFact). */
export function nextCheck(day, asOf, nowMs) { return nextCheckFact(day, asOf, nowMs); }

/** One brief's reading (뉴스 › 발표's card line): the FOMC rule or the report rule, null for other kinds or missing inputs. */
export function briefReading(brief, context = {}) {
  const reading = brief?.kind === 'fomc' ? fomcReading(brief, context) : brief?.kind === 'earnings' ? earningsReading(brief, context) : null;
  return reading?.text ? reading : null;
}
