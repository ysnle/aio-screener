// The day's story as five clauses made by rule, so a screen says what the day meant without the AI reading (DESIGN §6.1):
// what (the session's shape, session-read.js), why (the ledger's causes: why-rows.js and cause-topics.js), where (where the
// money left and where it went: the rotation read and the S&P 500's sectors), changed (the 시장 상태 verdict against the
// day, bridges.js) and next (the ledger's next dated event and what it decides). One owner: each screen quotes its own
// clauses (SCREEN_CLAUSES) plus the bridges that name it, so one sentence is not repeated on six screens. A clause whose
// inputs are missing is NOTHING; figures stay on the visuals (no clause carries a number beyond a date).
import { say, NOTHING } from '../../shared/claim.js';
import { RULES } from '../../rules/thresholds.js';
import { withSubjectParticle, withTopicParticle } from '../../content/korean-particle.js';
import { sectorLabel } from '../../screener/sector-label.js';
import { groupSubjectName } from '../../themes/group-name.js';
import { whyRows } from '../day/why-rows.js';
import { groupIndexShare, shareSources } from '../day/group-share.js';
import { CAUSE_TOPICS, causeOf } from '../day/cause-topics.js';
import { moveVerb } from '../session/move-size.js';
import { bridgesOf } from './bridges.js';
import { factReleaseMs, factWhen, nextCheckFact, nextOrder } from '../../briefing/schedule.js'; // face dates in Korean time (one formatter)

export const NARRATIVE_CLAUSES = Object.freeze(['what', 'why', 'reflects', 'kinds', 'tilt', 'where', 'changed', 'changedReason', 'next', 'fork']);

/**
 * Which clauses each screen quotes, in order — each clause on one screen only. 오늘 splits its own across its blocks (head:
 * what; 자금 쏠림: where); 브리핑's 해설 is the why under the hero; 뉴스 the topics the wires ran on; 시장 상태 › 지금 the
 * verdict and what weighs on it. 시장 폭 and 투자 심리 quote no day clause: their heads are their own reads and their
 * bridges. 오늘's 오늘 밤 block quotes `next` under its own first item (home-face.js tonightLead): what the next ranked
 * release decides.
 */
export const SCREEN_CLAUSES = Object.freeze({
  home: Object.freeze(['what']),
  'home-flow': Object.freeze(['where']),
  // 오늘's head already points to the next item (home-face.js paintHeadline); the schedule block says only what it decides.
  'home-ahead': Object.freeze(['fork']),
  'home-why': Object.freeze(['kinds']),
  briefing: Object.freeze(['why', 'reflects']),
  news: Object.freeze(['topics', 'tilt']),
  // 시장 상태's h2 already names the verdict: the line under it says only what weighs on it (changedReason).
  signal: Object.freeze(['changedReason']),
  breadth: Object.freeze([]),
  sentiment: Object.freeze([])
});

const WHY_MAX = 3;

// A row's reason in a few words, as the row itself prints it (why-rows.js `reason`, move-reason.js): a report row's guidance
// word or 실적; a group move's cause ("오픈AI 매출 부진 보도"), else the member's own fitting event it was said under (12/11
// 엔비디아 "계약·제휴 소식에 반도체 동반 상승" counts 계약·제휴); a reported cause of the company's own; a fitting event's
// label. A move with no reason ("뚜렷한 개별 소식 없이") or a bare "보도" with no subject has none here.
function reasonOf(row) {
  const reason = row.reason || {};
  if (reason.kind === 'report') return reason.cause?.topic?.startsWith('guidance') ? reason.cause.word : row.results ? '실적' : '';
  if (reason.cause?.word) return `${reason.cause.word} 보도`;
  if (reason.kind === 'group') return String(reason.items?.[0]?.label || '').split(',')[0].trim();
  if (reason.kind === 'own') { const word = String(reason.word || '').trim(); return word && word !== '보도' ? word : ''; }
  if (reason.kind === 'event') return String(reason.word || '').split(',')[0].trim();
  return '';
}

// A cause is named only when one of its rows is itself a large move (RULES.largeMove.attributionUsPct): 12/11 "큰 움직임
// 뒤에는 마이크로소프트 입장 발표가 있었습니다" named a -0.4% row's event while 브로드컴 +8.7% led.
const LARGE_ROW_PCT = RULES.largeMove.attributionUsPct;
const largeRow = (row) => Number.isFinite(row.change) && Math.abs(row.change) >= LARGE_ROW_PCT;
// The rows grouped by their reason, the group of the largest summed materiality of its large rows first (12/4: NVDA, AVGO,
// AMD, MU under one report outweigh bitcoin and ether under another; weighing by |move| as well put bitcoin's two 24-hour
// moves first). A small row adds no weight, and a group without a large row is left out: it explains no big move.
function causeClusters(rows) {
  const clusters = new Map();
  rows.forEach((row, order) => {
    const reason = reasonOf(row);
    if (!reason) return;
    const key = reason === '실적' ? 'report' : reason;
    if (!clusters.has(key)) clusters.set(key, { reason, labels: [], weight: 0, order, large: false });
    const cluster = clusters.get(key);
    cluster.labels.push(row.label);
    cluster.weight += largeRow(row) ? Number(row.materiality) || 0 : 0;
    cluster.large = cluster.large || largeRow(row);
  });
  return [...clusters.values()].filter((cluster) => cluster.large).sort((a, b) => b.weight - a.weight || a.order - b.order);
}
const namesOf = (labels) => (labels.length > 2 ? `${labels.slice(0, 2).join('·')} 등` : labels.join('·'));

/**
 * why: the session's causes, the top cause first, no figures — each cause with the names it moved ("엔비디아·브로드컴 등
 * 오픈AI 매출 부진 보도"), the reports as one part ("몽고DB·C3AI 실적"), at most WHY_MAX parts.
 */
export function whySaid(rows) {
  const parts = causeClusters(rows).slice(0, WHY_MAX).map((cluster) => `${namesOf(cluster.labels)} ${cluster.reason}`);
  if (!parts.length) return NOTHING;
  return say(`큰 움직임 뒤에는 ${withSubjectParticle(parts.join(', '))} 있었습니다.`);
}

/**
 * kinds: the kinds of cause behind the rows, the top cause first, no names (오늘's 왜 block reads the rows themselves under
 * it): "오픈AI 매출 부진 보도·암호화폐 보안 우려 보도·실적이 주요 변동 종목과 관련해 보도됐습니다."
 */
export function kindsSaid(rows) {
  const clusters = causeClusters(rows);
  // A kind another kind already ends with is the same kind named twice ("앤트로픽 자금 조달·실적·자금 조달", 12/8).
  // The kind is named whole ("계약·제휴", never its first half) and deduped on that whole label.
  const named = [...new Set(clusters.map((cluster) => cluster.reason.trim()).filter(Boolean))];
  const kinds = named.filter((kind) => !named.some((other) => other !== kind && other.endsWith(` ${kind}`))).slice(0, WHY_MAX);
  if (!kinds.length) return NOTHING;
  // The sentence heads the rows under it: when most of them carry no reason ("뚜렷한 개별 소식 없이"), the kinds explain
  // only some of the moves (12/6: "전망 상향·실적이 주요 변동 종목과 관련해 보도됐습니다" over four rows, three without a reason).
  const explained = rows.filter((row) => reasonOf(row)).length;
  // A kind that is itself two reasons joined ("AI 자금 조달 우려와 금리 인상 우려 보도") beside bare kinds reads as one
  // phrase under a dot ("…우려 보도·제품·실적이", 12/10): the list is then set off with commas, the order kept.
  // A kind with its own dot ("계약·제휴") is set off the same way.
  const joined = kinds.join(kinds.some((kind) => /[와과] |·/.test(kind)) ? ', ' : '·');
  return explained * 2 < rows.length
    ? say(`${withTopicParticle(joined)} 일부 종목과 관련된 소식입니다. 나머지는 개별 소식이 확인되지 않았습니다.`)
    : say(`${withSubjectParticle(joined)} 주요 변동 종목과 관련해 보도됐습니다.`);
}

// The day's head: what happened — the groups that moved the index and the S&P 500 beside them ("반도체가 오르며 S&P 500은
// 올랐지만 내린 종목이 더 많았던 날입니다."). A day with a lead-ranked theme has a head; its subject is the theme
// groups that pulled the index most: the group's move times its share of the S&P 500 (group-share.js: the producer's
// `indexWeight`, else the members' published weights or market cap the reader holds), at least HEAD_MIN_INDEX_WEIGHT %
// of the index unless no group is that large. 12/11 the nine-stock crypto theme (-6.48%) headed the day the 50
// semiconductors (+2.58%, SOX +4.2%) lifted the S&P 500 and the Nasdaq 100. With no share at all, member counts weigh
// (HEAD_MIN_MEMBERS) and a group that went against the S&P 500 cannot head: a 28-stock energy fall is not an up day's
// subject. When the index cause is shared, the themes that share it first. When the S&P 500 went the group's way and
// breadth (members up, equal weight) or the Russell 2000 went the other, the head says so in plain words.
// 급등/급락 only for a lead-ranked move past the large-move rule (a group 3%, the index 1%); otherwise 올랐/내렸.
const HEAD_MAX = 45;
const HEAD_MIN_INDEX_WEIGHT = 1;
const HEAD_MIN_MEMBERS = 10;
const FLAT_PCT = 0.05;
const HALF = 0.5;
const GROUP_LARGE_PCT = RULES.largeMove.priorSession1dPct;
const INDEX_LARGE_PCT = RULES.largeMove.dailyDiffIndexPct;
const VERB = Object.freeze({ 급등: ['급등하며', '급등했지만'], 급락: ['급락하며', '급락했지만'], 상승: ['오르며', '올랐지만'], 하락: ['내리며', '내렸지만'] });
const SPX_SAID = Object.freeze({ 급락: '급락한', 급등: '급등한', 하락: '내린', 상승: '오른' });
const SPX_PAST = Object.freeze({ 급락: '급락했', 급등: '급등했', 하락: '내렸', 상승: '올랐' });
const groupName = (fact) => groupSubjectName(fact.label);
const sizeVerb = (fact, largePct) => moveVerb(fact.change, fact.rank === 'lead' && Math.abs(fact.change) >= largePct ? 'large' : 'ordinary');
const priceOf = (facts, asset, asOf) => facts.find((fact) => fact?.kind === 'price' && fact.asset === asset && fact.date === asOf && Number.isFinite(fact.change));
/**
 * The theme groups of `asOf` ordered by how much of the S&P 500 they moved, largest first (the head's subject order).
 * `sources`: group-share.js shareSources({ weights, rows }) — what the reader holds when the facts carry no indexWeight.
 */
export function headGroups(day, asOf, sources = {}) {
  const facts = Array.isArray(day?.facts) ? day.facts : [];
  const themes = facts.filter((fact) => fact?.kind === 'group-move' && fact.date === asOf && String(fact.group || '').startsWith('theme:') && Number.isFinite(fact.change));
  const shares = new Map(themes.map((fact) => [fact, groupIndexShare(fact, sources)?.share]));
  const weighted = themes.some((fact) => Number.isFinite(shares.get(fact)));
  const share = (fact) => (weighted ? Number(shares.get(fact)) || 0 : (fact.members || []).length);
  const spx = priceOf(facts, 'spx', asOf);
  // Counting members measures no share of the index: a group against the index's way is no subject then.
  const eligible = weighted || !spx || Math.abs(spx.change) < FLAT_PCT ? themes : themes.filter((fact) => Math.sign(fact.change) === Math.sign(spx.change));
  const large = eligible.filter((fact) => share(fact) >= (weighted ? HEAD_MIN_INDEX_WEIGHT : HEAD_MIN_MEMBERS));
  const pool = large.length ? large : eligible.filter((fact) => fact.rank === 'lead');
  return pool.map((fact) => ({ fact, pull: Math.abs(fact.change) * share(fact) })).sort((a, b) => b.pull - a.pull).map((row) => row.fact);
}
/** The head; `context`: { weights, rows } for the share (group-share.js) and `advanceRatio` (members up, 0-1). */
export function headOf(day, asOf, { weights = null, rows = null, advanceRatio = null } = {}) {
  const facts = Array.isArray(day?.facts) ? day.facts : [];
  const spx = priceOf(facts, 'spx', asOf);
  if (!spx) return NOTHING;
  const lead = facts.some((fact) => fact?.kind === 'group-move' && fact.date === asOf && String(fact.group || '').startsWith('theme:') && fact.rank === 'lead' && Number.isFinite(fact.change));
  if (!lead) return NOTHING;
  const indexCause = causeOf(day, spx);
  const ordered = headGroups(day, asOf, shareSources({ weights, rows }));
  const shared = indexCause ? ordered.filter((fact) => causeOf(day, fact)?.topic === indexCause.topic) : [];
  const own = (fact) => (indexCause?.groups || []).includes(fact.group) ? 1 : 0;
  const pick = (shared.length ? shared : ordered).map((fact, order) => ({ fact, order })).sort((a, b) => own(b.fact) - own(a.fact) || a.order - b.order).map((row) => row.fact).slice(0, 2);
  if (!pick.length) return NOTHING;
  const side = Math.sign(pick[0].change);
  const groups = pick.filter((fact) => Math.sign(fact.change) === side);
  const groupVerb = sizeVerb(groups[0], GROUP_LARGE_PCT);
  const [withVerb, butVerb] = VERB[groupVerb];
  const flat = Math.abs(spx.change) < FLAT_PCT;
  const spxVerb = sizeVerb(spx, INDEX_LARGE_PCT);
  const together = !flat && Math.sign(spx.change) === side;
  // The broad market against the index, in plain words from computed values: members up (advanceRatio) first, the equal
  // weight next, the Russell 2000 as 소형주.
  const against = (asset) => { const fact = priceOf(facts, asset, asOf); return Boolean(fact && Math.abs(fact.change) >= FLAT_PCT && Math.sign(fact.change) === -side); };
  const fewer = Number.isFinite(advanceRatio) && (side > 0 ? advanceRatio < HALF : advanceRatio > HALF);
  const other = side > 0 ? '내린' : '오른';
  const lags = !together ? [] : [
    fewer ? `${other} 종목이 더 많았던 날입니다.` : null,
    !fewer && against('rsp') ? `같은 비중으로 보면 ${other} 날입니다.` : null,
    against('rut') ? `소형주(러셀 2000)는 ${other} 날입니다.` : null
  ].filter(Boolean);
  const make = (names, lag = null) => (lag
    ? `${withSubjectParticle(names)} ${withVerb} S&P 500은 ${SPX_PAST[spxVerb]}지만 ${lag}`
    : together && groupVerb === spxVerb
    ? `S&P 500과 ${withSubjectParticle(names)} 함께 ${SPX_PAST[spxVerb]}습니다.`
    : `${withSubjectParticle(names)} ${together ? `${withVerb} S&P 500도` : `${butVerb} S&P 500은`} ${flat ? '보합으로 끝난' : SPX_SAID[spxVerb]} 날입니다.`);
  const all = groups.map(groupName).join('·'), first = groupName(groups[0]);
  const variants = [...lags.flatMap((lag) => [make(all, lag), make(first, lag)]), make(all), make(first)];
  return say(variants.find((text) => text.length <= HEAD_MAX) || variants.at(-1));
}

const TILT_SHARE = 0.75;
/**
 * tilt: which way the session's big moves leaned, in words (뉴스's so-what): most down, most up, or mixed. The news is
 * said to have weighed (or helped) only when the rows that lean carry a reason of their own; two causeless falls are only
 * "모두 하락 쪽" — nothing showed a report moved them.
 */
export function tiltSaid(rows) {
  const moved = rows.filter((row) => Number.isFinite(row.change) && row.change !== 0);
  if (moved.length < 2) return NOTHING;
  const down = moved.filter((row) => row.change < 0).length / moved.length;
  // Two moves one way read as "모두"; a share word needs three or more.
  const word = down === 1 || down === 0 ? '모두' : moved.length >= 3 ? '대부분' : null;
  const told = (way) => moved.filter((row) => Math.sign(row.change) === way && reasonOf(row)).length >= 2;
  if (word && down >= TILT_SHARE) return say(told(-1) ? `큰 움직임은 ${word} 하락 쪽이라, 소식이 주가에 부담이 된 날입니다.` : `큰 움직임은 ${word} 하락 쪽이었습니다.`);
  if (word && 1 - down >= TILT_SHARE) return say(told(1) ? `큰 움직임은 ${word} 상승 쪽이라, 소식이 주가에 유리하게 작용한 날입니다.` : `큰 움직임은 ${word} 상승 쪽이었습니다.`);
  // Each tilt fits HEAD_MAX: it is 뉴스 › 주요's head when the day has no lead theme.
  return say('주요 종목과 자산의 상승·하락이 섞여 시장 전체의 방향을 판단하기 어렵습니다.');
}

// Topics of the market rather than of one company's report.
// A generic topic (cause-topics.js: "AI 업계 소식") is no topic of the day: every session's wires run on it.
const MARKET_TOPICS = Object.freeze(['crypto-security', 'quantum', 'ai-revenue', 'export-control', 'liquidation', 'etf-flows', 'regulation', 'hack']);
// One story is one headline however many rows carry it (a held copy beside the fresh one, two lanes of one wire).
const headlineKey = (fact) => String(fact.link || '').trim() || String(fact.title || fact.titleKo || '').trim().toLowerCase().replace(/\s+/g, ' ');
/** The day's report topics the ledger's headlines repeat (two or more distinct stories), the ones no row already names. */
export function topicsSaid(day, asOf, rows) {
  const named = new Set(rows.map((row) => row.cause?.topic).filter(Boolean));
  const seen = new Set();
  const headlines = (Array.isArray(day?.facts) ? day.facts : []).filter((fact) => fact?.kind === 'headline' && fact.date >= asOf)
    .filter((fact) => { const key = headlineKey(fact); if (!key || seen.has(key)) return false; seen.add(key); return true; });
  const words = CAUSE_TOPICS.filter(([topic, re]) => MARKET_TOPICS.includes(topic) && !named.has(topic) && headlines.filter((fact) => re.test(`${fact.title || ''} ${fact.titleKo || ''}`)).length >= 2).map(([, , word]) => word);
  return words.length ? say(`보도가 이어진 주제는 ${words.slice(0, 2).join('·')}입니다.`) : NOTHING;
}

const SECTOR_PULL_PP = 0.1;
const SECTOR_UP_PCT = 1;
const SMALL_CAP_PCT = 0.5;
/** Keep the peer set fixed. Sector contribution and absolute change are not theme-relative returns. */
export function whereOf(opening, day) {
  const asOf = opening?.asOf;
  const win = opening?.rotation?.windows?.find(row => row.id === 'd1');
  if (win?.leaders?.length || win?.laggards?.length) {
    const labels = ids => (ids || []).slice(0, 2).map(id => opening.rotation.labelOf(id));
    return { left: labels(win.laggards), went: labels(win.leaders), basis: 'themes' };
  }
  const split = day?.indexSplit?.date === asOf && Array.isArray(day.indexSplit.sectors) ? day.indexSplit.sectors : [];
  const left = split.filter(row => row.contribution <= -SECTOR_PULL_PP).sort((a, b) => a.contribution - b.contribution).slice(0, 2).map(row => sectorLabel(row.sector));
  const went = split.filter(row => row.change >= SECTOR_UP_PCT).sort((a, b) => b.change - a.change).slice(0, 2).map(row => sectorLabel(row.sector));
  if (left.length || went.length) return { left, went, basis: 'sectors' };
  const price = asset => day?.facts?.find(fact => fact?.kind === 'price' && fact.asset === asset && fact.date === asOf && Number.isFinite(fact.change));
  const rut = price('rut'), spx = price('spx');
  return { left, went, basis: rut && spx && rut.change >= SMALL_CAP_PCT && rut.change > spx.change ? 'small' : null };
}
function whereSaid(where) {
  const left = where.left.join('·'), went = where.went.join('·');
  if (where.basis === 'small') return say('러셀 2000이 올라 S&P 500을 앞섰습니다.');
  if (where.basis === 'sectors') {
    if (left && went) return say(`${withSubjectParticle(left)} S&P 500을 끌어내렸고, ${withTopicParticle(went)} 올랐습니다.`);
    if (left) return say(`${withSubjectParticle(left)} S&P 500을 끌어내렸습니다.`);
    return say(`${withSubjectParticle(went)} 올랐습니다.`);
  }
  if (left && went) return say(`테마 전체보다 ${withTopicParticle(went)} 강했고, ${withTopicParticle(left)} 약했습니다.`);
  if (left) return say(`${withSubjectParticle(left)} 테마 전체보다 약했습니다.`);
  if (went) return say(`${withSubjectParticle(went)} 테마 전체보다 강했습니다.`);
  return NOTHING;
}

// reflects: what the day's price change put on, read against the S&P 500's four-week estimate revisions (the opening's
// earnings read, earnings-read.js — counted, never written by hand). A day against a rising estimate tilt changed the value
// put on the same earnings; one with it moved with the earnings outlook. Even tilt or a flat day says nothing.
const REFLECTS_WORDS = Object.freeze({
  'down:up': '최근 한 달 S&P 500 이익 전망은 상향이 더 많아, 이날 하락은 이익 전망보다 주가에 매기는 값을 낮춘 쪽입니다.',
  'down:down': '최근 한 달 S&P 500 이익 전망도 하향이 더 많아, 이날 하락은 이익 전망이 내려가는 흐름과 함께 갑니다.',
  'up:up': '최근 한 달 S&P 500 이익 전망도 상향이 더 많아, 이날 상승은 이익 전망이 받치는 쪽입니다.',
  'up:down': '최근 한 달 S&P 500 이익 전망은 하향이 더 많아, 이날 상승은 이익보다 주가에 매기는 값을 높인 쪽입니다.'
});
function reflectsSaid(opening) {
  const move = opening?.rows?.spx?.moves?.[1];
  const tilt = opening?.earnings?.tilt;
  if (!Number.isFinite(move) || Math.abs(move) < 0.5 || !tilt) return NOTHING;
  const text = REFLECTS_WORDS[`${move < 0 ? 'down' : 'up'}:${tilt}`];
  return text ? say(text) : NOTHING;
}

/**
 * changed: the verdict and what weighs on it (or holds it up). The day against the verdict is 오늘's bridge (day-verdict).
 * `named: false` (changedReason) ends at the reason, for a screen whose head already names the verdict (시장 상태's h2):
 * "신용·추세가 주가를 누르는 쪽입니다." instead of repeating "판정은 '부담 우세'입니다"; with no named axis it says nothing.
 */
function changedSaid(input, { named = true } = {}) {
  const regime = input.regime;
  if (!regime?.available || !regime.overall || regime.overall === '판정 보류') return NOTHING;
  const up = /양호/.test(regime.overall);
  const names = (regime.axes || []).filter((row) => row?.id !== 'korea' && row.state === (up ? 'favorable' : 'burden') && row.title).map((row) => row.title);
  const side = up ? '주가를 받치는 쪽' : '주가를 누르는 쪽';
  if (!named) return names.length ? say(`${withSubjectParticle(names.join('·'))} ${side}입니다.`) : NOTHING;
  return names.length ? say(`${withSubjectParticle(names.join('·'))} ${side}이라 판정은 '${regime.overall}'입니다.`) : say(`판정은 '${regime.overall}'입니다.`);
}

// What a release family decides, conditional and without figures (scenario words, never an order).
const NEXT_FORKS = Object.freeze([
  [/^upcoming:us-nfp:/, '고용이 예상보다 강하면 금리 부담이, 약하면 경기 걱정이 커질 수 있습니다.'],
  [/^upcoming:us-cpi:/, '물가가 예상보다 높으면 금리 부담이 커질 수 있습니다.'],
  [/^upcoming:us-fed-rate:/, '금리 결정과 앞으로의 경로 설명이 금리 판정을 바꿀 수 있습니다.']
]);
const RANKED = Object.freeze(['lead', 'major']);
/** next: the one '다음 확인' item after the session, not yet past at `nowMs` (schedule.js nextCheckFact). */
export const nextOf = nextCheckFact;
/** The first ranked release with a fork (고용·물가·FOMC) after the session, not yet past: what the rate path turns on. */
export function nextForkOf(day, asOf, nowMs) {
  return (Array.isArray(day?.facts) ? day.facts : []).filter((fact) => fact?.kind === 'upcoming' && RANKED.includes(fact.rank) && fact.date > asOf && !(factReleaseMs(fact) <= nowMs)
    && NEXT_FORKS.some(([re]) => re.test(fact.id))).sort(nextOrder)[0] || null;
}
// What the next item decides, without naming the item itself: its own fork, or (the item is not a release, a hearing) the
// fork of the release after it with that release named.
function forkText(fact, forked = null) {
  if (!fact) return '';
  const fork = NEXT_FORKS.find(([re]) => re.test(fact.id))?.[1] || '';
  const later = !fork && forked && forked.id !== fact.id ? NEXT_FORKS.find(([re]) => re.test(forked.id))?.[1] || '' : '';
  return fork || (later ? `${factWhen(forked)} ${withTopicParticle(forked.label)} ${later}` : '');
}
function nextSaid(fact, forked = null) {
  if (!fact) return NOTHING;
  const fork = forkText(fact, forked);
  return say(`다음 확인은 ${factWhen(fact)} ${fact.label}입니다.${fork ? ` ${fork}` : ''}`);
}
// The fork alone: for a block under a head that already names the next item (오늘's head pointer), so the item is said once.
const forkSaid = (fact, forked = null) => { const text = forkText(fact, forked); return text ? say(text) : NOTHING; };

/**
 * The day narrative. `opening`: market-story.js buildMarketOpening; `day`: market-day.json; `regime`: the 시장 상태
 * regime (market-read.js); `briefs`/`calendar`: event-briefs and the earnings calendar (why-rows.js); `bridge`: extra
 * bridge inputs a screen holds (bridges.js); `advanceRatio`: the session's share of members up; `indexWeights`/`screenerRows`:
 * the S&P 500 weights and screener rows the page holds, for the head's group shares (group-share.js).
 * @returns {{available: boolean, asOf?: string, what, why, where, changed, next, topics, bridges: Array<{id, said}>, rows?: object[]}}
 */
export function dayNarrative({ events, opening = null, day = null, regime = null, briefs = null, calendar = null, nowMs = Date.now(), advanceRatio = null, indexWeights = null, screenerRows = null, bridge = {} } = {}) {
  if (!opening?.available || !opening.asOf) return { available: false, input: {}, what: NOTHING, head: NOTHING, shape: NOTHING, why: NOTHING, kinds: NOTHING, tilt: NOTHING, where: NOTHING, changed: NOTHING, changedReason: NOTHING, reflects: NOTHING, next: NOTHING, fork: NOTHING, topics: NOTHING, bridges: [] };
  const asOf = opening.asOf;
  const own = day?.sessions?.us === asOf ? day : null;
  const nextFact = own ? nextOf(own, asOf, nowMs, events) : null;
  const fork = own ? nextForkOf(own, asOf, nowMs) : null;
  const rows = own ? whyRows(own, { briefs, calendar, nowMs, limit: 6 }) : [];
  // A bridge pairs the day with the verdict: only a verdict of this very session (screen-tie.js regimeOf) — a verdict of
  // another date beside "하루는 버텼지만" pairs two different days.
  const input = { shapeKey: opening.session?.shapeKey || null, advanceRatio, regime: regime?.asOf === asOf ? regime : null, ...bridge };
  const bridges = bridgesOf(input);
  const head = own ? headOf(own, asOf, { weights: indexWeights, rows: screenerRows, advanceRatio }) : NOTHING;
  const shape = opening.session?.shape?.text ? opening.session.shape : NOTHING;
  return {
    available: true, asOf, rows, input,
    // What happened: the head the ledger's lead groups and the index give, else the session's shape.
    what: head.text ? head : shape,
    head, shape,
    why: whySaid(rows),
    kinds: kindsSaid(rows),
    tilt: tiltSaid(rows),
    topics: own ? topicsSaid(own, asOf, rows) : NOTHING,
    where: own ? whereSaid(whereOf(opening, own)) : NOTHING,
    changed: changedSaid({ regime }),
    changedReason: changedSaid({ regime }, { named: false }),
    reflects: reflectsSaid(opening),
    next: nextSaid(nextFact, fork),
    fork: forkSaid(nextFact, fork),
    nextFact,
    bridges
  };
}

/** A screen's clauses as texts, in its order: its own (SCREEN_CLAUSES) — the bridges are the caller's to add. */
export const narrativeFor = (screen, narrative) => (SCREEN_CLAUSES[screen] || []).map((id) => narrative?.[id]?.text || '').filter(Boolean);
