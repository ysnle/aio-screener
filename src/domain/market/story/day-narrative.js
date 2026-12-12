// The day's story as five clauses made by rule, so a screen says what the day meant without the AI reading (DESIGN §6.1):
// what (the session's shape, session-read.js), why (the ledger's causes: why-rows.js and cause-topics.js), where (where the
// money left and where it went: the rotation read and the S&P 500's sectors), changed (the 시장 상태 verdict against the
// day, bridges.js) and next (the ledger's next dated event and what it decides). One owner: each screen quotes its own
// clauses (SCREEN_CLAUSES) plus the bridges that name it, so one sentence is not repeated on six screens. A clause whose
// inputs are missing is NOTHING; figures stay on the visuals (no clause carries a number beyond a date).
import { say, NOTHING } from '../../shared/claim.js';
import { withSubjectParticle, withTopicParticle } from '../../content/korean-particle.js';
import { sectorLabel } from '../../screener/sector-label.js';
import { whyRows } from '../day/why-rows.js';
import { CAUSE_TOPICS, causeOf } from '../day/cause-topics.js';
import { moveVerb } from '../session/move-size.js';
import { bridgesOf } from './bridges.js';
import { factWhen, nextCheckFact } from '../../briefing/schedule.js'; // face dates in Korean time (one formatter)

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

// A row's reason in a few words, from the one reason owner (why-rows.js `reason`, move-reason.js): a reported cause (its
// own, or its group's: 12/4 NVDA −7.8% under the AI chips' "오픈AI 매출 부진" report, not a same-day Amazon deal), a report
// row's guidance word or 실적, else its fitting event's label. A move with no reason ("뚜렷한 개별 소식 없이") has none here.
function reasonOf(row) {
  const reason = row.reason || {};
  if (reason.kind === 'report') return reason.cause?.topic?.startsWith('guidance') ? reason.cause.word : row.results ? '실적' : '';
  if (reason.cause?.word) return `${reason.cause.word} 보도`;
  if (reason.kind === 'event') return String(reason.word || '').split(',')[0].trim();
  return '';
}

// The rows grouped by their reason, the group of the largest summed materiality first (12/4: NVDA, AVGO, AMD, MU under one
// report outweigh bitcoin and ether under another) — the day's top cause is the one most of its large moves share.
function causeClusters(rows) {
  const clusters = new Map();
  rows.forEach((row, order) => {
    const reason = reasonOf(row);
    if (!reason) return;
    const key = reason === '실적' ? 'report' : reason;
    if (!clusters.has(key)) clusters.set(key, { reason, labels: [], weight: 0, order });
    const cluster = clusters.get(key);
    cluster.labels.push(row.label);
    cluster.weight += Number(row.materiality) || 0;
  });
  return [...clusters.values()].sort((a, b) => b.weight - a.weight || a.order - b.order);
}
const namesOf = (labels) => (labels.length > 2 ? `${labels.slice(0, 2).join('·')} 등` : labels.join('·'));

/**
 * why: the session's causes, the top cause first, no figures — each cause with the names it moved ("엔비디아·브로드컴 등
 * 오픈AI 매출 부진 보도"), the reports as one part ("몽고DB·C3AI 실적"), at most WHY_MAX parts.
 */
function whySaid(rows) {
  const parts = causeClusters(rows).slice(0, WHY_MAX).map((cluster) => `${namesOf(cluster.labels)} ${cluster.reason}`);
  if (!parts.length) return NOTHING;
  return say(`큰 움직임 뒤에는 ${withSubjectParticle(parts.join(', '))} 있었습니다.`);
}

/**
 * kinds: the kinds of cause behind the rows, the top cause first, no names (오늘's 왜 block reads the rows themselves under
 * it): "오픈AI 매출 부진 보도·암호화폐 보안 우려 보도·실적이 그날 큰 움직임의 이유였습니다."
 */
export function kindsSaid(rows) {
  const clusters = causeClusters(rows);
  // A kind another kind already ends with is the same kind named twice ("앤트로픽 자금 조달·실적·자금 조달", 12/8).
  const named = [...new Set(clusters.map((cluster) => cluster.reason.split('·')[0].trim()).filter(Boolean))];
  const kinds = named.filter((kind) => !named.some((other) => other !== kind && other.endsWith(` ${kind}`))).slice(0, WHY_MAX);
  if (!kinds.length) return NOTHING;
  // The sentence heads the rows under it: when most of them carry no reason ("뚜렷한 개별 소식 없이"), the kinds explain
  // only some of the moves (12/6: "전망 상향·실적이 그날 큰 움직임의 이유였습니다" over four rows, three without a reason).
  const explained = clusters.reduce((sum, cluster) => sum + cluster.labels.length, 0);
  // A kind that is itself two reasons joined ("AI 자금 조달 우려와 금리 인상 우려 보도") beside bare kinds reads as one
  // phrase under a dot ("…우려 보도·제품·실적이", 12/10): the list is then set off with commas, the order kept.
  const joined = kinds.join(kinds.some((kind) => /[와과] /.test(kind)) ? ', ' : '·');
  return explained * 2 < rows.length
    ? say(`${withTopicParticle(joined)} 일부 움직임의 이유였고, 나머지는 뚜렷한 개별 소식이 없었습니다.`)
    : say(`${withSubjectParticle(joined)} 그날 큰 움직임의 이유였습니다.`);
}

// The day's head: what happened, in the ledger's own size words (move-size.js moveVerb on the facts' materiality rank) —
// the groups that led the move and the S&P 500 beside them ("AI 인프라·반도체가 급락하며 S&P 500도 내린 날입니다."). The
// groups are the lead-ranked themes; when the index carries a cause, the themes that share it, the cause's own groups
// first. No lead theme: no head (the session's shape stands). HEAD_MAX characters at most (content/head-sentence.js).
const HEAD_MAX = 45;
const RANK_GRADE = Object.freeze({ lead: 'large', major: 'ordinary', minor: 'ordinary', context: 'small' });
const FLAT_PCT = 0.05;
const groupName = (fact) => String(fact.label || '').split('/')[0].trim();
export function headOf(day, asOf) {
  const facts = Array.isArray(day?.facts) ? day.facts : [];
  const spx = facts.find((fact) => fact?.kind === 'price' && fact.asset === 'spx' && fact.date === asOf && Number.isFinite(fact.change));
  if (!spx) return NOTHING;
  const indexCause = causeOf(day, spx);
  const lead = facts.filter((fact) => fact?.kind === 'group-move' && fact.date === asOf && String(fact.group || '').startsWith('theme:') && fact.rank === 'lead' && Number.isFinite(fact.change));
  const shared = indexCause ? lead.filter((fact) => causeOf(day, fact)?.topic === indexCause.topic) : [];
  const own = (fact) => (indexCause?.groups || []).includes(fact.group) ? 1 : 0;
  const pick = (shared.length ? shared : lead).sort((a, b) => own(b) - own(a) || (b.materiality || 0) - (a.materiality || 0)).slice(0, 2);
  if (!pick.length) return NOTHING;
  const side = Math.sign(pick[0].change);
  const groups = pick.filter((fact) => Math.sign(fact.change) === side);
  const verb = moveVerb(groups[0].change, 'large');
  const flat = Math.abs(spx.change) < FLAT_PCT;
  const spxVerb = moveVerb(spx.change, RANK_GRADE[spx.rank] || 'ordinary');
  const spxSaid = flat ? '보합으로 끝난' : { 급락: '급락한', 급등: '급등한', 하락: '내린', 상승: '오른' }[spxVerb];
  const together = !flat && Math.sign(spx.change) === side;
  const make = (names) => `${withSubjectParticle(names)} ${together ? `${verb}하며 S&P 500도` : `${verb}했지만 S&P 500은`} ${spxSaid} 날입니다.`;
  const both = make(groups.map(groupName).join('·'));
  return say(both.length <= HEAD_MAX ? both : make(groupName(groups[0])));
}

const TILT_SHARE = 0.75;
/** tilt: which way the session's big moves leaned, in words (뉴스's so-what): most down, most up, or mixed. */
export function tiltSaid(rows) {
  const moved = rows.filter((row) => Number.isFinite(row.change) && row.change !== 0);
  if (moved.length < 2) return NOTHING;
  const down = moved.filter((row) => row.change < 0).length / moved.length;
  // Two moves one way read as "모두"; a share word needs three or more.
  const word = down === 1 || down === 0 ? '모두' : moved.length >= 3 ? '대부분' : null;
  if (word && down >= TILT_SHARE) return say(`큰 움직임은 ${word} 하락 쪽이라, 소식이 주가에 부담이 된 날입니다.`);
  if (word && 1 - down >= TILT_SHARE) return say(`큰 움직임은 ${word} 상승 쪽이라, 소식이 주가에 유리하게 작용한 날입니다.`);
  // Each tilt fits HEAD_MAX: it is 뉴스 › 주요's head when the day has no lead theme.
  return say('큰 움직임은 오른 쪽과 내린 쪽이 섞여, 한쪽으로 부담이 쏠리지 않았습니다.');
}

// Topics of the market rather than of one company's report.
// A generic topic (cause-topics.js: "AI 업계 소식") is no topic of the day: every session's wires run on it.
const MARKET_TOPICS = Object.freeze(['crypto-security', 'quantum', 'ai-revenue', 'export-control', 'liquidation', 'etf-flows', 'regulation', 'hack']);
/** The day's report topics the ledger's headlines repeat (two or more), the ones no row already names. */
function topicsSaid(day, asOf, rows) {
  const named = new Set(rows.map((row) => row.cause?.topic).filter(Boolean));
  const headlines = (Array.isArray(day?.facts) ? day.facts : []).filter((fact) => fact?.kind === 'headline' && fact.date >= asOf);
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
// A US-dated event is past once its US day has ended (about 14:00 the next day in Korea).
const pastMs = (date) => Date.parse(`${date}T23:59:59-05:00`);
/** next: the one '다음 확인' item after the session, not yet past at `nowMs` (schedule.js nextCheckFact). */
export function nextOf(day, asOf, nowMs) { return nextCheckFact(day, asOf, nowMs); }
/** The first ranked release with a fork (고용·물가·FOMC) after the session, not yet past: what the rate path turns on. */
export function nextForkOf(day, asOf, nowMs) {
  return (Array.isArray(day?.facts) ? day.facts : []).filter((fact) => fact?.kind === 'upcoming' && RANKED.includes(fact.rank) && fact.date > asOf && !(pastMs(fact.date) < nowMs)
    && NEXT_FORKS.some(([re]) => re.test(fact.id))).sort((a, b) => a.date.localeCompare(b.date))[0] || null;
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
 * bridge inputs a screen holds (bridges.js); `advanceRatio`: the session's share of members up.
 * @returns {{available: boolean, asOf?: string, what, why, where, changed, next, topics, bridges: Array<{id, said}>, rows?: object[]}}
 */
export function dayNarrative({ opening = null, day = null, regime = null, briefs = null, calendar = null, nowMs = Date.now(), advanceRatio = null, bridge = {} } = {}) {
  if (!opening?.available || !opening.asOf) return { available: false, input: {}, what: NOTHING, head: NOTHING, shape: NOTHING, why: NOTHING, kinds: NOTHING, tilt: NOTHING, where: NOTHING, changed: NOTHING, changedReason: NOTHING, reflects: NOTHING, next: NOTHING, fork: NOTHING, topics: NOTHING, bridges: [] };
  const asOf = opening.asOf;
  const own = day?.sessions?.us === asOf ? day : null;
  const rows = own ? whyRows(own, { briefs, calendar, nowMs, limit: 6 }) : [];
  const input = { shapeKey: opening.session?.shapeKey || null, advanceRatio, regime, ...bridge };
  const bridges = bridgesOf(input);
  const head = own ? headOf(own, asOf) : NOTHING;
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
    next: nextSaid(own ? nextOf(own, asOf, nowMs) : null, own ? nextForkOf(own, asOf, nowMs) : null),
    fork: forkSaid(own ? nextOf(own, asOf, nowMs) : null, own ? nextForkOf(own, asOf, nowMs) : null),
    nextFact: own ? nextOf(own, asOf, nowMs) : null,
    bridges
  };
}

/** A screen's clauses as texts, in its order: its own (SCREEN_CLAUSES) — the bridges are the caller's to add. */
export const narrativeFor = (screen, narrative) => (SCREEN_CLAUSES[screen] || []).map((id) => narrative?.[id]?.text || '').filter(Boolean);
