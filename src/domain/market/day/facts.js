// Phase 1 (owner 2026-11-03: "예를 들어 설명하는 걸 그대로 옮기지 말고 구조적으로 파악해서 분석하고 연결"): one
// ledger of what happened in the last day, built from the artifacts the producers already publish, in one shape every
// screen and the AI reading can select from by its own role. A fact is a move (an index, an asset, a stock, a group) or
// an event (a headline, a reported quarter, a deal, an analyst action, a release, a dated event). Nothing here names a
// company, a date or a level by hand: what is unusual is decided by the size of a move against its own recent
// volatility, and what a move is linked to is decided by shared subjects (the same ticker, a member of the same group)
// or a shared topic. A move with no subject link is kept and marked unexplained instead of being given a guessed cause.
import { readNumber, surprisePct } from '../../shared/number.js';
import { isoDay } from '../../shared/session-date.js';
import { readRowNumber } from '../../../data/contracts/screener.js';
import { median as medianOf } from '../../themes/theme-medians.js';
import { recentReturnsLedger } from './recent-returns.js';
import { buildCloseSeries, closeSessionMarket } from '../session/close-series.js';
import { historyFieldMeta } from '../indices/history-meta.js';
import { countOpenSessionsBetween } from '../session/market-calendar.js';
import { companyMatcher } from '../../briefing/news-picks.js';
import { SCHEDULED_EVENTS, eventCaution } from '../../briefing/scheduled-events.js';
import { releaseAtMs } from '../../briefing/schedule.js';
import { EVENT_NAMES } from '../../scenarios/macro-crossroads.js';
import { RULES } from '../../rules/thresholds.js';
import { sessionStep, sessionStepSd, spanStepSd, materialityRank } from '../session/move-size.js';
import { channelRoleOf } from '../../news/channel-claims.js';
import { WORD_TOPICS } from './word-topics.js';
import { leaderSet, companyEventFacts, companyDisplayName } from './company-events.js';
import { marketInstrument } from '../../instruments/market-instruments.js';
import { LIVE_NOW_MAX_AGE_MS } from './live-basis.js';
import { causeRecord, causeDeadline, causeOpening, inTime } from './cause-topics.js';
import { capShareMap, groupIndexShare } from './group-share.js';

export const MARKET_DAY_VERSION = 'market-day.v1';
const HOUR = 3600000;
const DAY = 24 * HOUR;

// Prices and levels read from history.json (session-keyed closes). `unit` bp means the field is a yield in percent.
// v59.70 (lens plan step 7): `unit` names the change, not the value — 4.123 with unit 'bp' is a 4.123% level that moved in
// bp. Each price fact also carries valueUnit ('%' level, 'level' price or index) and changeUnit ('bp' or 'pct'); `unit`
// stays for artifacts already published and their readers.
export const ASSETS = Object.freeze([
  ['spx', 'S&P 500', 'index', ['equity-us']], ['ndx', '나스닥 100', 'index', ['equity-us', 'ai-semis']],
  ['soxx', 'SOXX(ETF)', 'index', ['ai-semis']], ['rut', '러셀 2000', 'index', ['equity-us', 'small-caps']],
  ['rsp', '동일가중', 'index', ['equity-us', 'breadth']], ['kospi', '코스피', 'index', ['korea']],
  ['kosdaq', '코스닥', 'index', ['korea']], ['vix', 'VIX', 'volatility', ['volatility']],
  ['tnx', '미국 10년 금리', 'rate', ['rates'], 'bp'], ['dxy', '달러지수', 'fx', ['fx']], ['usdkrw', '원/달러', 'fx', ['fx', 'korea']],
  ['usdjpy', '엔/달러', 'fx', ['fx']], ['wti', 'WTI 유가', 'commodity', ['energy']], ['brent', '브렌트 유가', 'commodity', ['energy']],
  ['gold', '금', 'commodity', ['metals']], ['silver', '은', 'commodity', ['metals']], ['btc', '비트코인', 'crypto', ['crypto']],
  ['eth', '이더리움', 'crypto', ['crypto']]
].map(([field, label, kind, topics, unit = 'pct']) => Object.freeze({ field, label, kind, topics, unit })));

// FRED series (macro-history.json, observations [[day, value]]); every one is a percent level, read in bp.
export const MACRO_SERIES = Object.freeze([
  ['hyOas', '하이일드 스프레드', ['credit']], ['cccOas', 'CCC 스프레드', ['credit']], ['igOas', '투자등급 스프레드', ['credit']],
  ['dgs2', '미국 2년 금리', ['rates']], ['realYield10', '10년 실질금리', ['rates']], ['breakeven10', '10년 기대인플레', ['rates', 'inflation']]
].map(([id, label, topics]) => Object.freeze({ id, label, topics })));

// A news feed topic (scripts/lib/news-selection.mjs) as the ledger's topics; the headline's own words add more below.
const NEWS_TOPICS = Object.freeze({ macro: ['macro'], semi: ['ai-semis'], geo: ['geopolitics', 'energy'], fxbond: ['rates', 'fx'], credit: ['credit'],
  energy: ['energy'], crypto: ['crypto'], healthcare: ['healthcare'], korea: ['korea'], kr: ['korea'], equity: ['equity-us'], analyst: ['equity-us'], earnings: ['earnings'] });

// The size scale (session step, its sd, the tiers) lives in ../session/move-size.js, shared with every sentence that names
// a size; priceMove reads the sd for the session that just closed (the series before that close), the in-session AI
// reading for the open session.
const MOVE = RULES.moveMateriality;
export { sessionStep, sessionStepSd, materialityRank };
const round = (value, digits = 2) => (Number.isFinite(value) ? Number(value.toFixed(digits)) : null);
const stampOf = (row) => Date.parse(row?.publishedAt || row?.pubDate || row?.datetime || row?.eventTime || '');
const topicsOf = (text, base = []) => [...new Set([...base, ...WORD_TOPICS.filter(([, re]) => re.test(text)).map(([topic]) => topic)])];

/**
 * A change and how unusual it is (RULES.moveMateriality): the last step against the standard deviation of the sdSessions
 * steps before it (z), and the weekSessions cumulative change against that sd·√weekSessions (zWeek). The
 * cumulative leg counts (weekCounts) while the last step goes the same way — the move is still extending; a
 * week made by one earlier day and given back today is that earlier day's story. Exported for every reader that ranks a
 * price move by size (the AI reading's 큰 움직임 list), so the scale lives in one place.
 * @param {{date:string,value:number}[]} series session closes, oldest first
 * @param {'pct'|'bp'} unit
 */
export function priceMove(series, unit) {
  if (!Array.isArray(series) || series.length < MOVE.minSteps + 2) return null;
  const last = sessionStep(unit, series.at(-2).value, series.at(-1).value);
  const sd = spanStepSd(series, 1, unit);
  const n = MOVE.weekSessions;
  const week = series.length > n ? sessionStep(unit, series.at(-1 - n).value, series.at(-1).value) : null;
  const sdWeek = spanStepSd(series, n, unit); // the five-session leg on the steps before it, as every grade
  const zWeek = sdWeek && week != null ? week / (sdWeek * Math.sqrt(n)) : null;
  const weekCounts = zWeek != null && last !== 0 && Math.sign(last) === Math.sign(week);
  // four decimals: a one-decimal print must not round twice
  return { change: round(last, 4), week: round(week, 4), z: sd ? round(last / sd) : null, zWeek: round(zWeek), weekCounts };
}

/** The larger of the session's and the counted five-session |z| — the size a price fact is ranked by — and which leg it is. */
export function priceMoveSize(move) {
  const day = Math.abs(move?.z ?? 0), week = move?.weekCounts ? Math.abs(move.zWeek ?? 0) : 0;
  return week > day ? { size: week, leg: 'week' } : { size: day, leg: 'day' };
}

/** Points 0-100 for a price move (core gauges in full, others × secondaryShare) and its tier. */
export function priceMateriality(move, asset) {
  return clamp(priceMoveSize(move).size * MOVE.pointsPerSd * (MOVE.coreGauges.includes(asset) ? 1 : MOVE.secondaryShare));
}

// The producer's provisional close (scripts/producer/history.mjs): the 17:00 ET halt print written before the settle.
const PROVISIONAL_CLOSE = 'provisional-session-close';
const provisionalCloseOn = (history, field, date) => history.some((row) => typeof row?.[field] === 'number'
  && historyFieldMeta(row, field)?.observationRelation === PROVISIONAL_CLOSE && historyFieldMeta(row, field).sessionDate === date);

// A 24-hour instrument (closeSessionMarket null: bitcoin) keeps trading after its daily bucket, so the day's close is known
// only after the UTC day ends; on 12/3 bitcoin fell 12% by 13:40Z while the ledger still held the 12/2 close (-1.3%).
// The quote snapshot's latest observation (market-snapshot.json) stands in for the open bucket when its move against the
// last daily close is beyond the usual daily range (|z| >= unusualZ on the same sd as a close): basis 'live', with its
// observation time and the close it is measured from, never called a close. A move inside the usual range waits for the close.
export const LIVE_OBSERVATION_MAX_AGE_MS = LIVE_NOW_MAX_AGE_MS;
/** field -> { value, observedAt, date } for the snapshot's 24-hour instruments observed in the last six hours, at or before nowMs. */
export function liveObservations(snapshot, nowMs) {
  const out = new Map();
  for (const quote of Array.isArray(snapshot?.quotes) ? snapshot.quotes : []) {
    const field = marketInstrument(String(quote?.instrumentId || ''))?.field;
    const at = Date.parse(quote?.observedAt || '');
    const value = readNumber(quote?.value);
    if (!field || closeSessionMarket(field) !== null || value === null || !(value > 0) || !Number.isFinite(at) || at > nowMs || at < nowMs - LIVE_OBSERVATION_MAX_AGE_MS) continue;
    out.set(field, { value, observedAt: new Date(at).toISOString(), date: new Date(at).toISOString().slice(0, 10) });
  }
  return out;
}
/** The open bucket's move (priceMove over the closes plus the observation) when it is the bucket right after the last close and unusual. */
function liveMove(series, observation, unit) {
  const last = series.at(-1);
  if (!observation || !last || Date.parse(`${observation.date}T00:00:00Z`) - Date.parse(`${last.date}T00:00:00Z`) !== DAY) return null;
  const move = priceMove([...series, { date: observation.date, value: observation.value }], unit);
  return move && Math.abs(move.z ?? 0) >= MOVE.unusualZ ? move : null;
}

function priceFacts(history, usSession = null, live = new Map()) {
  const out = [];
  const rows = Array.isArray(history) ? history : [];
  for (const asset of ASSETS) {
    const series = buildCloseSeries(rows, asset.field, { includeProvisional: true });
    const observation = live.get(asset.field);
    const open = observation ? liveMove(series, observation, asset.unit) : null;
    if (open) {
      // One price fact per asset: the open bucket's move replaces the last close's, which it is measured from.
      out.push({ id: `price:${asset.field}:${observation.date}`, kind: 'price', asset: asset.field, label: asset.label, assetKind: asset.kind, date: observation.date,
        value: round(observation.value, 2), unit: asset.unit, valueUnit: 'level', changeUnit: asset.unit, ...open, topics: asset.topics, subjects: [], weight: priceMoveSize(open).size,
        basis: 'live', observedAt: observation.observedAt, closeDate: series.at(-1).date, closeValue: round(series.at(-1).value, 2) });
      continue;
    }
    const move = priceMove(series, asset.unit);
    if (!move) continue;
    const last = series.at(-1);
    // A day move is one session. A close the producer carried forward drops out of the series,
    // and the step over the gap (WTI 10/30→11/3, 나스닥100 the same) read as that day's -7.7% / -0.7%; no fact then.
    // A 24-hour instrument's session is the calendar day: counted on the NYSE calendar, bitcoin's Saturday and Sunday
    // closes were zero sessions from the day before and the fact left the ledger every weekend (12/5: -5.2%, absent).
    const market = closeSessionMarket(asset.field);
    const steps = market ? countOpenSessionsBetween(series.at(-2).date, last.date, market) : Math.round((Date.parse(`${last.date}T00:00:00Z`) - Date.parse(`${series.at(-2).date}T00:00:00Z`)) / DAY);
    if (steps !== 1) continue;
    out.push({ id: `price:${asset.field}:${last.date}`, kind: 'price', asset: asset.field, label: asset.label, assetKind: asset.kind, date: last.date,
      value: round(last.value, asset.unit === 'bp' ? 3 : 2), unit: asset.unit, valueUnit: asset.unit === 'bp' ? '%' : 'level', changeUnit: asset.unit, ...move, topics: asset.topics, subjects: [], weight: priceMoveSize(move).size,
      // Futures and the dollar index settle hours after the stock close, so on the morning after session D their last
      // close is still D-1. That move belongs to the previous day's account: it stays listed with its own date, below the day's leads.
      ...(usSession && closeSessionMarket(asset.field) === 'US' && last.date < usSession ? { sessionBehind: usSession } : {}),
      // Before the settle the producer may record the halt print instead (0.2-0.7% off the settle): the same day's move,
      // marked provisional and kept below the day's leads like a session-behind close.
      ...(provisionalCloseOn(rows, asset.field, last.date) ? { provisional: true } : {}) });
  }
  return out;
}

function macroFacts(macroHistory) {
  const out = [];
  for (const series of MACRO_SERIES) {
    const rows = (macroHistory?.series?.[series.id]?.observations || []).map(([date, value]) => ({ date, value: readNumber(value) })).filter((row) => row.value !== null);
    const move = priceMove(rows, 'bp');
    if (!move) continue;
    const last = rows.at(-1);
    out.push({ id: `price:${series.id}:${last.date}`, kind: 'price', asset: series.id, label: series.label, assetKind: 'macro', date: last.date,
      value: round(last.value, 3), unit: 'bp', valueUnit: '%', changeUnit: 'bp', ...move, topics: series.topics, subjects: [], weight: priceMoveSize(move).size });
  }
  return out;
}

// A stock move is kept when it is large for the stock itself (|1-day| at least 4% and 1.5 times its average daily range)
// on a name liquid enough to matter, or when it moved the S&P 500 by 5bp or more (index weight % x return %): NVDA -3% is
// -23bp of the index and matters more than a small cap's -20%. The 30 by materiality.
/** { ret, z, indexBp, dollarVolume } when the row's one-day move passes the rule above, else null. `indexWeight` in %. */
export function notableStockMove(row, indexWeight = 0) {
  const ret = readRowNumber(row, 'ret1d'); const adr = readRowNumber(row, 'adrPct'); const dollarVolume = readRowNumber(row, 'dollarVolume30d');
  if (ret === null || !(adr > 0) || !(dollarVolume >= 2e8)) return null;
  const z = ret / adr;
  const indexBp = indexWeight * ret; // weight in %, return in % -> basis points of the index
  return (Math.abs(ret) >= 4 && Math.abs(z) >= 1.5) || Math.abs(indexBp) >= 5 ? { ret, z, indexBp, dollarVolume } : null;
}
function stockFacts(screener, universe, themesBySymbol, indexWeights, namesBySymbol = new Map()) {
  const rows = [];
  const session = screener?.factorSessionDateByMarket?.US || null;
  for (const item of universe) {
    const row = screener?.data?.[item.sym];
    if (/\.K[SQ]$/.test(item.sym) || item.sector === 'ETF') continue; // an ETF is a price, not a company
    const indexWeight = indexWeights.get(item.sym) || 0;
    const move = notableStockMove(row, indexWeight);
    if (!move) continue;
    const { ret, z, indexBp, dollarVolume: dv } = move;
    rows.push({ id: `stock:${item.sym}:${session}`, kind: 'stock-move', subjects: [item.sym], label: namesBySymbol.get(item.sym) || item.sym, sector: item.sector || null,
      themes: themesBySymbol.get(item.sym) || [], date: session, change: round(ret), week: round(readRowNumber(row, 'ret5d')), z: round(z), rvol: round(readRowNumber(row, 'rvol20')),
      indexWeight: indexWeight || null, indexBp: indexWeight ? round(indexBp, 1) : null, dollarVolume30d: dv, topics: [], weight: Math.abs(z) });
  }
  return rows;
}

// A group (a theme of the app's map, or a GICS-style sector) moved when the median member moved 2% or more and at least
// 70% of its members with a 1-day return moved the same way. A moved theme carries `parts`: each of its sub-themes with
// three or more returns, as { name, change (median), members } — where inside the theme the move was largest.
function groupFacts(screener, universe, themes, indexWeights = new Map()) {
  const session = screener?.factorSessionDateByMarket?.US || null;
  // A row kept from an earlier session (its factorSessionDate differs) has no return for this one.
  const retOf = (sym) => { const row = screener?.data?.[sym]; return row?.factorSessionDate && session && row.factorSessionDate !== session ? null : readRowNumber(row, 'ret1d'); };
  const groups = [
    ...themes.map((theme) => ({ id: `theme:${theme.id}`, label: theme.nameKr, members: theme.leaders || [], subThemes: theme.subThemes || [] })),
    ...[...new Set(universe.map((item) => item.sector).filter(Boolean))].map((sector) => ({ id: `sector:${sector}`, label: sector, members: universe.filter((item) => item.sector === sector && !/\.K[SQ]$/.test(item.sym)).map((item) => item.sym) }))
  ];
  const shares = { weights: indexWeights, caps: indexWeights.size ? new Map() : capShareMap(Object.entries(screener?.data || {}).map(([sym, row]) => ({ sym, ...row }))) };
  const out = [];
  for (const group of groups) {
    const moves = group.members.map((sym) => [sym, retOf(sym)]).filter(([, ret]) => ret !== null);
    if (moves.length < 4) continue;
    const median = medianOf(moves.map(([, ret]) => ret));
    const same = moves.filter(([, ret]) => Math.sign(ret) === Math.sign(median)).length / moves.length;
    if (Math.abs(median) < 2 || same < 0.7) continue;
    const lead = [...moves].sort((a, b) => Math.sign(median) * (b[1] - a[1])).slice(0, 3);
    const parts = (group.subThemes || []).map((sub) => ({ name: sub.name, rets: (sub.tickers || []).map((sym) => [sym, retOf(sym)]).filter(([, ret]) => ret !== null) }))
      .filter((sub) => sub.name && sub.rets.length >= 3).map((sub) => ({ name: sub.name, change: round(medianOf(sub.rets.map(([, ret]) => ret))), members: sub.rets.map(([sym]) => sym) }));
    // The group's share of the S&P 500 (%), by the resolver the reader uses (group-share.js): how much of the index its
    // move can carry (day-narrative.js headGroups picks the head's subject by it).
    const resolved = groupIndexShare({ members: moves.map(([sym]) => sym) }, shares);
    const indexWeight = resolved ? round(resolved.share) : null;
    out.push({ id: `group:${group.id}:${session}`, kind: 'group-move', group: group.id, label: group.label, date: session, change: round(median), share: round(same * 100, 0), ...(indexWeight == null ? {} : { indexWeight }),
      members: moves.map(([sym]) => sym), leaders: lead.map(([sym, ret]) => ({ sym, change: round(ret) })), ...(parts.length ? { parts } : {}), subjects: [], topics: [], weight: Math.abs(median) / 2 });
  }
  return out.sort((a, b) => b.weight - a.weight).slice(0, 16);
}

/**
 * The S&P 500's one-session move split by sector: each sector's index weight, its contribution in percentage points
 * (weight x member return) and its weighted average return. `coverage` is the index weight that had a return.
 * @returns {{index: 'spx', date: string, coverage: number, total: number, sectors: {sector: string, weight: number, contribution: number, change: number}[]}|null}
 */
export function indexSplitOf(screener, indexWeights) {
  const date = screener?.factorSessionDateByMarket?.US || null;
  const bySector = new Map();
  for (const row of Array.isArray(indexWeights) ? indexWeights : []) {
    const weight = readNumber(row?.weight), ret = readRowNumber(screener?.data?.[String(row?.sym || '').replace('.', '-')], 'ret1d');
    if (!(weight > 0) || ret === null || !row.sector) continue;
    const sum = bySector.get(row.sector) || { weight: 0, points: 0 };
    sum.weight += weight; sum.points += weight * ret / 100;
    bySector.set(row.sector, sum);
  }
  const sectors = [...bySector].map(([sector, sum]) => ({ sector, weight: round(sum.weight, 1), contribution: round(sum.points), change: round(sum.points / sum.weight * 100) }))
    .sort((a, b) => a.contribution - b.contribution);
  if (!date || !sectors.length) return null;
  return { index: 'spx', date, coverage: round(sectors.reduce((sum, row) => sum + row.weight, 0), 1), total: round([...bySector.values()].reduce((sum, row) => sum + row.points, 0)), sectors };
}

// A quarter is reported once its brief exists (event-briefs, the company's own release or filing), even while the
// calendar row still has no actuals: the calendar fills them a day or more later, and "실적 예정" beside the brief of the
// same report reads as two quarters. A brief dated from the day before the calendar date on counts (an after-close
// report is often listed under the next morning).
export function briefedEarnings(briefs) {
  const out = new Map();
  for (const brief of Array.isArray(briefs?.briefs) ? briefs.briefs : []) {
    if (brief?.kind && brief.kind !== 'earnings') continue;
    const sym = String(brief?.symbol || '').toUpperCase();
    if (!sym || !isoDay(brief?.eventDate)) continue;
    out.set(sym, [...(out.get(sym) || []), brief.eventDate]);
  }
  return out;
}
const reportedByBrief = (briefed, symbol, date) => {
  const from = new Date(Date.parse(`${date}T12:00:00Z`) - DAY).toISOString().slice(0, 10);
  const to = new Date(Date.parse(`${date}T12:00:00Z`) + 7 * DAY).toISOString().slice(0, 10);
  return (briefed.get(String(symbol).toUpperCase()) || []).some((day) => day >= from && day <= to);
};
function earningsFacts(calendar, nowMs, namesBySymbol, briefs = null) {
  const out = [];
  const briefed = briefedEarnings(briefs);
  for (const row of Array.isArray(calendar?.earnings) ? calendar.earnings : []) {
    const at = Date.parse(`${row?.date}T12:00:00Z`);
    if (!row?.symbol || !Number.isFinite(at)) continue;
    const reported = readNumber(row.epsActual) !== null || readNumber(row.revenueActual) !== null;
    if (!reported && reportedByBrief(briefed, row.symbol, row.date)) continue;
    const surprise = surprisePct;
    const weight = readNumber(row.indexWeight) || 0;
    if (reported && at >= nowMs - 3 * DAY && at <= nowMs + DAY) {
      out.push({ id: `earnings:${row.symbol}:${row.date}`, kind: 'earnings', subjects: [row.symbol], label: namesBySymbol.get(row.symbol) || row.symbol, date: row.date, hour: row.hour || null,
        epsSurprise: surprise(row.epsActual, row.epsEstimate), revenueSurprise: surprise(row.revenueActual, row.revenueEstimate), indexWeight: weight || null, topics: ['earnings'], weight: 1 + weight });
    } else if (!reported && at >= nowMs - 12 * HOUR && at <= nowMs + 7 * DAY && (weight >= 0.3 || namesBySymbol.has(row.symbol))) {
      out.push({ id: `upcoming:earnings:${row.symbol}:${row.date}`, kind: 'upcoming', event: 'earnings', subjects: [row.symbol], label: namesBySymbol.get(row.symbol) || row.symbol,
        date: row.date, hour: row.hour || null, indexWeight: weight || null, topics: ['earnings'], weight: weight });
    }
  }
  // Reported quarters: the index-weighted ones and every one whose stock moved (moved is added by the caller), at most 30.
  const upcoming = out.filter((fact) => fact.kind === 'upcoming').sort((a, b) => b.weight - a.weight).slice(0, 15);
  return [...out.filter((fact) => fact.kind === 'earnings'), ...upcoming];
}

// A held event of the previous ledger whose registry row is gone (the registry drops a row once it expires) still explains
// the sessions inside the window: the ledger keeps its own past, so a cause never depends on the registry holding the row.
function heldEventFacts(previous, nowMs, registered) {
  const since = nowMs - 2 * DAY;
  return (Array.isArray(previous?.facts) ? previous.facts : [])
    .filter((fact) => fact?.kind === 'event' && String(fact.id || '').startsWith('event:') && !registered.has(fact.event)
      && Date.parse(`${fact.date}T23:59:59Z`) >= since)
    .map((fact) => ({ id: fact.id, kind: 'event', event: fact.event, label: fact.label, date: fact.date, why: fact.why,
      subjects: [...(fact.subjects || [])], topics: [...(fact.topics || ['politics'])], weight: Number(fact.weight) >= 70 ? 3 : 1 }));
}

function scheduleFacts(macroCalendar, nowMs, previous = null) {
  const out = heldEventFacts(previous, nowMs, new Set(SCHEDULED_EVENTS.map((event) => event.id)));
  const alias = { 'us-fomc': 'us-fed-rate' };
  // The calendar lists the FOMC under both ids (us-fomc and us-fed-rate, the same dates): one fact per id and date.
  const listed = new Set();
  for (const [rawId, dates] of Object.entries(macroCalendar?.schedules || {})) {
    const id = alias[rawId] || rawId;
    for (const date of Array.isArray(dates) ? dates : []) {
      if (listed.has(`${id}:${date}`)) continue;
      listed.add(`${id}:${date}`);
      // A release is listed until its own release time; 13:30 UTC only for an id without a known clock.
      const at = releaseAtMs(id, date) ?? Date.parse(`${date}T13:30:00Z`);
      if (!EVENT_NAMES[id] || !(at > nowMs && at <= nowMs + 10 * DAY)) continue;
      out.push({ id: `upcoming:${id}:${date}`, kind: 'upcoming', event: id, label: EVENT_NAMES[id], date, subjects: [],
        topics: id === 'us-nfp' ? ['jobs', 'rates'] : ['us-ppi', 'us-cpi', 'us-pce'].includes(id) ? ['inflation', 'rates'] : ['rates', 'macro'], weight: 2 });
    }
  }
  for (const event of SCHEDULED_EVENTS) {
    const at = Date.parse(event.atKst);
    if (!(at >= nowMs - 2 * DAY && at <= nowMs + 10 * DAY)) continue;
    out.push({ id: `event:${event.id}`, kind: at <= nowMs ? 'event' : 'upcoming', event: event.id, label: event.storyTitle || event.label, date: event.marketDate || event.atKst.slice(0, 10),
      // The caution travels with the fact: a reader of a closed session's reports sees that they are unconfirmed.
      why: [event.why, eventCaution(event)].filter(Boolean).join(' '), subjects: [...(event.subjects || [])], topics: [...(event.topics || ['politics'])], weight: event.major ? 3 : 1 });
  }
  return out;
}

const SIGNAL_TOPICS = { deal: ['deal'], pt: ['analyst'], macro: ['macro'], retail: ['positioning'] };
// Every fact read from a channel signal says so in its src, with the channel's role (telegram-digest.json sourceCatalog),
// so a reader can mark it as an unverified channel claim (src/domain/news/channel-claims.js).
function signalFacts(signals, nowMs, channels = []) {
  const since = new Date(nowMs - 2 * DAY).toISOString().slice(0, 10);
  const out = [];
  const analyst = new Map();
  const src = (post) => ({ kind: 'telegram', post, channel: channelRoleOf(post, channels) });
  for (const signal of Array.isArray(signals) ? signals : []) {
    if (!signal?.kind || String(signal.date || '') < since) continue;
    if (signal.kind === 'deal') {
      out.push({ id: `deal:${signal.acquirer}:${signal.target}`, kind: 'deal', subjects: [signal.acquirer, signal.target], acquirer: signal.acquirer, target: signal.target, date: signal.date,
        payment: signal.payment, ratio: signal.ratio, valueUsd: signal.valueUsd, premiumPct: signal.premiumPct, topics: ['deal'], weight: 3, src: src(signal.post) });
    } else if (signal.kind === 'pt' && signal.ticker) {
      const row = analyst.get(signal.ticker) || { raise: 0, cut: 0, other: 0, date: signal.date, roles: new Set() };
      row[signal.direction === 'raise' ? 'raise' : signal.direction === 'cut' ? 'cut' : 'other'] += 1;
      if (String(signal.date) > row.date) row.date = signal.date;
      row.roles.add(channelRoleOf(signal.post, channels));
      analyst.set(signal.ticker, row);
    } else if (signal.kind === 'macro') {
      out.push({ id: `release:${signal.key}`, kind: 'release', label: signal.name, date: signal.date, actual: signal.actual, forecast: signal.forecast, previous: signal.previous, unit: signal.unit,
        surprise: signal.surprise, subjects: [], topics: topicsOf(`${signal.name} ${signal.nameEn || ''}`, SIGNAL_TOPICS.macro), weight: 2, src: src(signal.post) });
    } else if (signal.kind === 'retail') {
      out.push({ id: `positioning:${signal.key}`, kind: 'positioning', label: '서학개미 순매수', date: signal.date, side: signal.side, leveragedLongShare: signal.leveragedLongShare,
        inverseShare: signal.inverseShare, top: (signal.top || []).slice(0, 3).map((row) => row.name), subjects: [], topics: ['positioning'], weight: 1, src: src(signal.post) });
    }
  }
  for (const [ticker, row] of analyst) {
    const roles = [...row.roles].filter(Boolean);
    out.push({ id: `analyst:${ticker}:${row.date}`, kind: 'analyst', subjects: [ticker], date: row.date, raises: row.raise, cuts: row.cut, others: row.other, topics: ['analyst'], weight: (row.raise + row.cut) / 2,
      src: { kind: 'telegram', channel: roles.length === 1 ? roles[0] : null } });
  }
  return out;
}

// Headlines of the selected bundle (data.json news + newsIntraday) since headlineSinceMs. A headline names a company
// only through companyMatcher (its ticker as a word or its proper name); the topic is the feed's plus the words'.
// The window opens with the session the ledger shows, not with the clock: 36 hours before now, or noon UTC of the day
// before the latest closed session when that is earlier. On Sunday 12/6 a 36-hour window opened at 12/4 23:34Z, after
// the 12/4 close, so the reports the fall was attributed to on Saturday (OpenAI revenue short of target) had left the
// ledger and every screen read "뚜렷한 개별 소식 없이" for the same session.
export function headlineSinceMs(nowMs, session = null) {
  const anchor = Date.parse(`${session || ''}T00:00:00Z`) - 12 * HOUR;
  return Number.isFinite(anchor) ? Math.min(nowMs - 36 * HOUR, anchor) : nowMs - 36 * HOUR;
}
// The news bundle is one 24-hour cycle, so a session's reports leave data.json a day after they ran. The previous
// ledger's headline facts inside the window that were linked to a move (the reports a cause was read from) are held
// until the next session closes and moves the window: at most HELD_HEADLINES, outside the fresh headlines' cap of 50.
const HELD_HEADLINES = 30;
function heldHeadlineFacts(previous, sinceMs, nowMs, fresh) {
  const have = new Set(fresh.map((fact) => fact.id));
  const titles = new Set(fresh.map((fact) => fact.title));
  // The same address under another id (a feed that re-issued its guid) is the same report: one URL counts once.
  const addresses = new Set(fresh.map((fact) => linkKey(fact.src?.link)).filter(Boolean));
  const linked = new Set((Array.isArray(previous?.links) ? previous.links : []).map((link) => link?.from));
  return (Array.isArray(previous?.facts) ? previous.facts : [])
    .filter((fact) => fact?.kind === 'headline' && fact.title && linked.has(fact.id) && !have.has(fact.id) && !titles.has(fact.title) && !addresses.has(linkKey(fact.src?.link)) && Date.parse(fact.at) >= sinceMs && Date.parse(fact.at) <= nowMs)
    .sort((a, b) => (b.materiality || 0) - (a.materiality || 0)).slice(0, HELD_HEADLINES)
    .map(({ materiality, rank, explains, cause, explainedBy, ...fact }) => ({ ...fact, held: true,
      weight: fact.src?.kind === 'company-news' ? 1 : (readNumber(fact.score) || 0) / 50 }));
}
const matchersOf = (universe) => universe.filter((item) => !/\.K[SQ]$/.test(item.sym)).map((item) => [item.sym, companyMatcher(item.sym, item.name)]).filter(([, re]) => re);
const linkKey = (link) => String(link || '').trim().toLowerCase().replace(/[?#].*$/, '').replace(/\/+$/, '') || null;
function headlineFacts(news, matchers, nowMs, sinceMs = nowMs - 36 * HOUR) {
  const seen = new Set();
  const out = [];
  for (const row of Array.isArray(news) ? news : []) {
    const at = stampOf(row);
    const key = linkKey(row?.link) || row?.title;
    if (!row?.title || !Number.isFinite(at) || at < sinceMs || at > nowMs + HOUR || seen.has(key)) continue;
    seen.add(key);
    const subjects = matchers.filter(([, re]) => re.test(row.title)).map(([sym]) => sym).slice(0, 4);
    out.push({ id: `headline:${row.guid || row.sourceArticleId || row.link || row.title}`.slice(0, 120), kind: 'headline', title: row.title, titleKo: row.titleKo || null, at: new Date(at).toISOString(), date: new Date(at).toISOString().slice(0, 10),
      subjects, topics: topicsOf(row.title, NEWS_TOPICS[row.topic] || []), wordTopics: topicsOf(row.title), tier: readNumber(row.tier), score: readNumber(row.score),
      src: { kind: 'news', source: row.source || null, link: row.link || null }, weight: (readNumber(row.score) || 0) / 50 });
  }
  return out.sort((a, b) => b.weight - a.weight).slice(0, 150);
}

// The screener's per-company headlines (screener.json newsMemo, "[MM-DD] title · [MM-DD] title", stamped newsTs) for the
// stocks that moved: the bundle keeps 40 market-wide rows, so a company's own story ("Marvell To Buy Lumentum …") was
// often only here. Each title carries its own time: the producer's newsMemoAt minute, else the title's own "[MM-DD]"
// (a KST day, so a date-only stamp: cause-topics.js inTime reads it as the whole day). The row's newsTs is the bundle's
// newest item, never stamped on every title (a two-day-old title read as today's). A title older than 36 hours is not
// today's reason.
const KST_MS = 9 * HOUR;
export function memoTitleTimes(row, nowMs) {
  const exact = Array.isArray(row?.newsMemoAt) ? row.newsMemoAt : [];
  const newest = Date.parse(row?.newsTs || row?.newsObservedAt || '');
  const year = new Date((Number.isFinite(newest) ? newest : nowMs) + KST_MS).getUTCFullYear();
  return String(row?.newsMemo || '').split(' · ').map((part, i) => {
    const day = /^\[(\d{2})-(\d{2})\]\s*/.exec(part);
    const title = part.replace(/^\[\d{2}-\d{2}\]\s*/, '').trim();
    const at = Date.parse(exact[i] || '');
    if (Number.isFinite(at)) return { title, at, dateOnly: false };
    if (!day) return { title, at: null, dateOnly: false };
    // The KST day as an instant: its midnight KST. A December title read in January belongs to the year before.
    let start = Date.parse(`${year}-${day[1]}-${day[2]}T00:00:00Z`) - KST_MS;
    if (Number.isFinite(start) && start > nowMs + DAY) start = Date.parse(`${year - 1}-${day[1]}-${day[2]}T00:00:00Z`) - KST_MS;
    return { title, at: Number.isFinite(start) ? start : null, dateOnly: true };
  }).filter((item) => item.title);
}
function memoFacts(screener, symbols, nowMs, matchers = []) {
  const out = [];
  for (const sym of symbols) {
    const row = screener?.data?.[sym];
    if (!row?.newsMemo) continue;
    memoTitleTimes(row, nowMs).slice(0, 2).forEach(({ title, at, dateOnly }, i) => {
      // A title with no date of its own is not datable, so it is not a report of this 36-hour span.
      const last = dateOnly ? at + DAY - 1 : at;
      if (!Number.isFinite(at) || last < nowMs - 36 * HOUR || at > nowMs + HOUR) return;
      const iso = new Date(at).toISOString();
      out.push({ id: `memo:${sym}:${i}:${iso.slice(0, 10)}`, kind: 'headline', title, at: iso, date: dateOnly ? new Date(at + KST_MS).toISOString().slice(0, 10) : iso.slice(0, 10), ...(dateOnly ? { dateOnly: true } : {}),
        subjects: [...new Set([sym, ...matchers.filter(([, re]) => re.test(title)).map(([other]) => other)])].slice(0, 4), topics: topicsOf(title, ['equity-us']), wordTopics: topicsOf(title), tier: null, score: null, src: { kind: 'company-news', sources: (row.newsMemoSources || []).slice(0, 2) }, weight: 1 });
    });
  }
  return out;
}

// A report filed after the session's close (CRM, SNOW on 12/2) is priced first outside the regular session: the brief's
// latest-trade reaction (event-briefs reaction.basis 'latest-trade') against the stock's average daily range is its size,
// on the same scale as a reported stock move (ownMateriality). The extended print is the brief's own, dated by extendedAt.
function briefFacts(briefs, nowMs, screener = null) {
  return (Array.isArray(briefs?.briefs) ? briefs.briefs : [])
    .filter((brief) => brief?.symbol && Date.parse(`${brief.eventDate}T12:00:00Z`) >= nowMs - 3 * DAY)
    .map((brief) => {
      const reaction = brief.reaction || {};
      const extendedAt = Date.parse(reaction.extendedAt || '');
      const pct = reaction.basis === 'latest-trade' && Number.isFinite(extendedAt) && extendedAt <= nowMs ? readNumber(reaction.extendedPct) : null;
      const adr = readRowNumber(screener?.data?.[brief.symbol] || null, 'adrPct');
      const extended = pct !== null && pct !== 0 ? { pct, at: new Date(extendedAt).toISOString(), z: adr > 0 ? round(pct / adr) : null } : null;
      return { id: `brief:${brief.id}`, kind: 'brief', subjects: [brief.symbol], label: brief.nameKo || brief.symbol, date: brief.eventDate, briefId: brief.id, briefKind: brief.kind || null,
        headline: brief.headline || null, ...(extended ? { extended } : {}),
        topics: ['earnings'], weight: 1, src: { kind: brief.source?.kind || 'official', title: brief.source?.title || null } };
    });
}

// The price a group's earnings depend on (theme ids of js/aio-pages.js THEME_MAP, sectors of screener-universe.json).
// Rates-sensitive groups are left out: utilities and real estate fall with higher yields, so their sign is reversed.
export const GROUP_DRIVERS = Object.freeze({ 'theme:energy': 'wti', 'sector:Energy': 'wti', 'theme:crypto': 'btc', 'theme:semiconductor': 'soxx', 'theme:photonics': 'soxx', 'theme:ai_infra': 'soxx' });

const MOVE_KINDS = new Set(['price', 'stock-move', 'group-move']);
const CAUSE_KINDS = new Set(['headline', 'earnings', 'brief', 'deal', 'analyst', 'release', 'event']);

// A price report from a local market outside the US and Korea — an Indian exchange's gold rate (MCX), a Tokyo, Hong Kong,
// Shanghai, Sydney or European index close — is that market's own reading of a move, not a cause of a global asset's.
// It keeps a link through a company it names, never a topic link: "MCX gold drops 1.29%" shares only the metals topic
// with gold's own move and was raised to that move's share of the day.
export const LOCAL_VENUE_REPORT = /\b(?:mcx|ncdex|nse|bse|sensex|nifty(?: 50)?|nikkei(?: 225)?|topix|hang seng|shanghai composite|csi 300|asx(?: 200)?|ftse(?: 100)?|dax|cac 40|stoxx(?: 600)?|shanghai gold exchange)\b|\b(?:gold|silver) rates?\b/i;
const topicCause = (cause) => cause.kind !== 'analyst' && !(cause.kind === 'headline' && LOCAL_VENUE_REPORT.test(cause.title || ''));

/**
 * Links, each { from: cause id, to: move id, basis }:
 *  - subject: the cause names the moved stock;
 *  - member: the cause names a member of the moved group (or a stock the deal joins);
 *  - peer: two stock moves the same way inside one theme (one story moving a chain);
 *  - topic: a cause on the moved asset's topic (prices of indexes and assets only; weaker, never "explains" a stock).
 */
const LINK_SEATS_IN_TIME = 12;
function linkFacts(facts) {
  const links = [];
  const moves = facts.filter((fact) => MOVE_KINDS.has(fact.kind));
  const causes = facts.filter((fact) => CAUSE_KINDS.has(fact.kind));
  for (const move of moves) {
    const own = move.kind === 'stock-move' ? move.subjects : move.kind === 'group-move' ? move.members : [];
    const hits = [];
    // A report published after the move's session cannot be its cause (cause-topics.js causeDeadline), so it does not take
    // one of the move's five link seats from one that can: on Sunday the weekend's recaps held all five of the chip
    // index's seats and the session's own reports, still in the ledger, linked to nothing.
    const deadline = causeDeadline(move);
    const opening = causeOpening(move);
    const late = (cause) => (cause.kind === 'headline' && !inTime(cause, deadline, opening) ? 1 : 0);
    for (const cause of causes) {
      // A group is linked through the members that led it (its three largest moves the group's way), not any of its
      // hundreds of members: a sector of 300 names would otherwise absorb every report of the day.
      const named = cause.subjects?.some((sym) => (move.kind === 'group-move' ? move.leaders.some((lead) => lead.sym === sym) : own.includes(sym)));
      if (named) { hits.push({ from: cause.id, to: move.id, basis: move.kind === 'stock-move' ? 'subject' : 'member', w: cause.weight + 2, late: late(cause) }); continue; }
      if (move.kind === 'price' && topicCause(cause) && cause.topics?.some((topic) => move.topics.includes(topic))) hits.push({ from: cause.id, to: move.id, basis: 'topic', w: cause.weight, late: late(cause) });
    }
    // The cause is the topic most linked reports share (causeTopicOf), so the in-time reports are not cut to five: with
    // five seats one crypto story tied one OpenAI story for the chip index and table order decided. Late ones only fill up to five.
    const ranked = hits.sort((a, b) => a.late - b.late || b.w - a.w);
    const onTime = ranked.filter((hit) => !hit.late).slice(0, LINK_SEATS_IN_TIME);
    links.push(...[...onTime, ...ranked.filter((hit) => hit.late).slice(0, Math.max(0, 5 - onTime.length))].map(({ w, late: _late, ...link }) => link));
  }
  // driver: a group whose earnings run on one price (energy producers on crude, miners on bitcoin, chip names on the chip
  // index) moved the same way as that price, which itself moved at least one of its standard deviations.
  const prices = new Map(moves.filter((move) => move.kind === 'price').map((move) => [move.asset, move]));
  const driverOf = (groupIds) => groupIds.map((id) => GROUP_DRIVERS[id]).find(Boolean);
  for (const move of moves.filter((m) => m.kind !== 'price')) {
    const ids = move.kind === 'group-move' ? [move.group] : [...move.themes.map((id) => `theme:${id}`), `sector:${move.sector}`];
    const price = prices.get(driverOf(ids));
    if (price && price.id !== move.id && Math.abs(price.z ?? 0) >= 1 && Math.sign(price.change) === Math.sign(move.change)) links.push({ from: price.id, to: move.id, basis: 'driver' });
  }
  const stocks = moves.filter((move) => move.kind === 'stock-move');
  for (let i = 0; i < stocks.length; i += 1) for (let j = i + 1; j < stocks.length; j += 1) {
    const [a, b] = [stocks[i], stocks[j]];
    if (Math.sign(a.change) === Math.sign(b.change) && a.themes.some((theme) => b.themes.includes(theme))) links.push({ from: a.id, to: b.id, basis: 'peer' });
  }
  for (const group of moves.filter((move) => move.kind === 'group-move')) {
    for (const stock of stocks) if (group.members.includes(stock.subjects[0]) && Math.sign(group.change) === Math.sign(stock.change)) links.push({ from: stock.id, to: group.id, basis: 'member' });
  }
  return links;
}

// Threads: facts joined by subject, member and peer links (topic links are too broad to join a story). Each thread is
// ranked by the weight of its moves and named by its largest move.
function threadsOf(facts, links) {
  const parent = new Map(facts.map((fact) => [fact.id, fact.id]));
  const find = (id) => { while (parent.get(id) !== id) { parent.set(id, parent.get(parent.get(id))); id = parent.get(id); } return id; };
  for (const link of links) if (link.basis !== 'topic' && parent.has(link.from) && parent.has(link.to)) parent.set(find(link.from), find(link.to));
  const groups = new Map();
  for (const fact of facts) { const root = find(fact.id); if (!groups.has(root)) groups.set(root, []); groups.get(root).push(fact); }
  return [...groups.values()].filter((members) => members.length >= 2 && members.some((fact) => MOVE_KINDS.has(fact.kind)))
    .map((members) => {
      const moves = members.filter((fact) => MOVE_KINDS.has(fact.kind)).sort((a, b) => b.weight - a.weight);
      return { id: `thread:${moves[0].id}`, lead: moves[0].id, facts: members.map((fact) => fact.id), weight: round(moves.reduce((sum, fact) => sum + fact.weight, 0)),
        kinds: [...new Set(members.map((fact) => fact.kind))] };
    })
    .sort((a, b) => b.weight - a.weight).slice(0, 12);
}

// ── Materiality (owner 2026-11-03: "경중을 따져서 중요한 데이터는 중요한 곳에 … 쓸모없는 정보를 중요한 것처럼 하지 말아줘") ──
// Each fact gets 0–100 from what it is worth to the market, never from how loudly it is written:
//  - a price: its move against its own volatility (the session, or the five-session leg while it still extends), a core
//    gauge (the index, the 10-year, the dollar, oil, gold, HY spread, VIX, KOSPI) counting fully and a secondary one at
//    70% (RULES.moveMateriality);
//  - a stock: the larger of its own surprise (|z| scaled by liquidity) and its pull on the S&P 500 (index bp);
//  - a group: its median move times how one-sided it was; a reported quarter: index weight and surprise; a deal: its
//    size; an upcoming item: index weight, or the release's standing (jobs, CPI, FOMC, PCE) or a major dated event;
//  - a headline or report: its source tier, raised to part of the largest move it is linked to (a story is as important
//    as what it moved). Machine-written stock-page items are noise and leave the ledger;
//  - what a price explains: a price that drives a group or a stock the same way that day (GROUP_DRIVERS, the driver
//    link) is raised to part of the largest move it drives, by the same rule as a story. Index weight reaches it through
//    that move (a stock's pull on the S&P 500 in index bp). On 11/11 the chip index (+6.01%, z 1.85) ranked below the
//    dollar (z 2.11) while the chip groups it drives led the day; its own z said nothing of what it moved.
// Tiers (RULES.moveMateriality.tiers): lead >= 60, major >= 35, minor >= 15, below that the fact is context only.
const MAJOR_RELEASES = new Set(['us-nfp', 'us-cpi', 'us-fed-rate', 'us-pce']);
export const HEADLINE_NOISE = /\b(?:stock forecasts?|price, chart|tokenized (?:stock|bstock)s?|price \([A-Z]+\/USD\) today|outperforms competitors|underperforms (?:\w+ )?when compared to competitors|(?:sells|buys) \$[\d,]+ (?:in|of|worth)|executes (?:sale|purchase) of|position in|stake (?:raised|lowered|trimmed|boosted)|shares (?:sold|bought|acquired) by|stock quote|stock price today|should you buy)\b/i;
const clamp = (value) => Math.max(0, Math.min(100, Math.round(value)));
const nearness = (fact, nowMs) => { const days = (Date.parse(`${fact.date}T12:00:00Z`) - nowMs) / DAY; return days <= 2 ? 1 : Math.max(1 / 3, 1 - (days - 2) / 12); };
function ownMateriality(fact, nowMs) {
  switch (fact.kind) {
    case 'price': return priceMateriality(fact, fact.asset);
    case 'stock-move': {
      // A move on the first session after the company's own report is that report's reaction, not a thin name's noise: its
      // size counts in full (MDB -19.4%, z 3.3, $0.5B a day: 21 points, below a 3bp rate move, before this).
      const liquidity = fact.reportReaction ? 1 : Math.max(0.3, Math.min(1, Math.log10((fact.dollarVolume30d || 1e8) / 1e8) / 2));
      return clamp(Math.max(Math.abs(fact.z) * 18 * liquidity, Math.abs(fact.indexBp || 0) * 3));
    }
    case 'group-move': return clamp(Math.abs(fact.change) * 10 * (fact.share / 100));
    case 'earnings': return clamp(15 + 6 * (fact.indexWeight || 0) + Math.min(15, Math.abs(fact.epsSurprise || 0) / 2));
    case 'deal': return clamp(fact.valueUsd >= 5e10 ? 75 : fact.valueUsd >= 1e10 ? 60 : 40);
    // An upcoming item counts fully inside two days and fades to a third by ten days out.
    case 'upcoming': return clamp((fact.event === 'earnings' ? 15 + 6 * (fact.indexWeight || 0) + (fact.movingNow ? 25 : 0) : MAJOR_RELEASES.has(fact.event) ? 65 : fact.weight >= 3 ? 70 : 35) * nearness(fact, nowMs));
    case 'event': return clamp(fact.weight >= 3 ? 70 : 35);
    case 'release': return 45;
    case 'positioning': return 30;
    case 'analyst': return clamp(8 * ((fact.raises || 0) + (fact.cuts || 0)));
    // A report priced outside the session: its extended move against the stock's daily range, as a reported stock move.
    case 'brief': return clamp(Math.max(20, Math.abs(fact.extended?.z ?? 0) * 18));
    // A leader's own event: more reports, more weight; a filing on record adds its own.
    case 'company-event': return clamp(20 + 8 * Math.min(4, fact.corroboration || 0) + (fact.reports?.official ? 10 : 0));
    case 'headline': return fact.tier === 1 ? 25 : fact.tier === 2 ? 18 : fact.src?.kind === 'company-news' ? 15 : 10;
    default: return 10;
  }
}
const SHARE_OF_MOVE = { subject: 0.8, member: 0.7, driver: 0.8, topic: 0.4 };
// Credit flows from a move to what explains it: an event, or the price that drives it. Never from one move to a peer.
const explainsLink = (cause, link) => !MOVE_KINDS.has(cause.kind) || (cause.kind === 'price' && link.basis === 'driver');
// A dated event or release of an earlier session is that session's story: on the 12/2 session the 12/1 "젠슨 황 하원 비공개
// 조사" (a major scheduled event, 70) led 오늘의 핵심 above MDB -19.4% on its own report. It stays listed, below the leads.
const SESSION_DATED_KINDS = new Set(['event', 'release']);
function scoreMateriality(facts, links, nowMs, usSession = null) {
  const byId = new Map(facts.map((fact) => [fact.id, fact]));
  for (const fact of facts) { fact.materiality = ownMateriality(fact, nowMs); delete fact.explains; }
  // Own points first for every fact, then the raise, read from the moves' own points (a raised price never raises again).
  const own = new Map(facts.map((fact) => [fact.id, fact.materiality]));
  for (const link of links) {
    const cause = byId.get(link.from); const move = byId.get(link.to);
    if (!cause || !move || !SHARE_OF_MOVE[link.basis] || !explainsLink(cause, link)) continue;
    const raised = clamp(own.get(move.id) * SHARE_OF_MOVE[link.basis]);
    if (raised <= cause.materiality) continue;
    cause.materiality = raised;
    if (cause.kind === 'price') cause.explains = { id: move.id, basis: link.basis, points: own.get(move.id), own: own.get(cause.id) };
  }
  for (const fact of facts) {
    const priorSession = !!usSession && SESSION_DATED_KINDS.has(fact.kind) && !!fact.date && fact.date < usSession;
    if (fact.sessionBehind || fact.provisional || priorSession) fact.materiality = Math.min(fact.materiality, MOVE.tiers.major - 1);
    fact.rank = materialityRank(fact.materiality);
  }
}

/**
 * The cause a move without reports of its own carries from the move it sits in, marked `via` (the fact it came from), so
 * a reader tells a company's own story from its group's (12/4: two of fifteen movers carried a cause — "AI 업계 소식" —
 * while the chip index, the groups and AMD, MU, the S&P 500 fell under the same OpenAI revenue reports). Same way only:
 *  (1) a stock or a group takes the cause of the price it runs on (the driver link: chip names on the chip index);
 *  (2) a group still without one takes the topic at least two of its same-way member moves carry;
 *  (3) a stock still without one takes its same-way group's;
 *  (4) a US index (S&P 500, 나스닥100, 러셀2000, 동일가중) ranked minor or above takes the topic that carries the most
 *      materiality among the session's same-way ranked stock and group moves.
 * Never a cause no linked headline names: every record here is a topic some report of the session stated.
 */
const RANKED_CAUSE = Object.freeze(['lead', 'major', 'minor']);
const INDEX_INHERIT = Object.freeze(['spx', 'ndx', 'rut', 'rsp']);
const INDEX_INHERIT_SHARE = 1 / 3;
export function inheritCauses(facts, links, usSession) {
  const byId = new Map(facts.map((fact) => [fact.id, fact]));
  const same = (a, b) => Number.isFinite(a?.change) && Number.isFinite(b?.change) && a.change !== 0 && Math.sign(a.change) === Math.sign(b.change);
  const take = (fact, from) => { fact.cause = { ...from.cause, via: from.cause.via || from.id }; };
  const linkedFrom = (fact, basis) => links.filter((link) => link.to === fact.id && link.basis === basis).map((link) => byId.get(link.from)).filter(Boolean);
  const movers = facts.filter((fact) => fact.kind === 'stock-move' || fact.kind === 'group-move');
  for (const fact of movers) if (!fact.cause) {
    const driver = linkedFrom(fact, 'driver').find((price) => price.kind === 'price' && price.cause && same(price, fact));
    if (driver) take(fact, driver);
  }
  for (const group of movers.filter((fact) => fact.kind === 'group-move' && !fact.cause)) {
    const members = linkedFrom(group, 'member').filter((stock) => stock.kind === 'stock-move' && stock.cause && same(stock, group));
    const counts = new Map();
    for (const stock of members) counts.set(stock.cause.topic, [...(counts.get(stock.cause.topic) || []), stock]);
    const top = [...counts.values()].sort((a, b) => b.length - a.length)[0];
    if (top?.length >= 2) take(group, top[0]);
  }
  // A theme only: a sector of hundreds of names is no story of each of them; and a stock on the first session after its own
  // report answers that report (UiPath −8.5% 12/4), not its group's news.
  for (const stock of movers.filter((fact) => fact.kind === 'stock-move' && !fact.cause && !fact.reportReaction)) {
    const group = links.filter((link) => link.from === stock.id && link.basis === 'member').map((link) => byId.get(link.to))
      .filter((row) => row?.kind === 'group-move' && String(row.group || '').startsWith('theme:') && row.cause && same(row, stock)).sort((a, b) => (b.materiality || 0) - (a.materiality || 0))[0];
    if (group) take(stock, group);
  }
  for (const index of facts.filter((fact) => fact.kind === 'price' && INDEX_INHERIT.includes(fact.asset) && !fact.cause && fact.date === usSession && RANKED_CAUSE.includes(fact.rank))) {
    const weight = new Map();
    for (const move of movers) if (move.cause && move.date === usSession && RANKED_CAUSE.includes(move.rank) && same(move, index)) {
      const row = weight.get(move.cause.topic) || { points: 0, move };
      row.points += move.materiality || 0;
      weight.set(move.cause.topic, row);
    }
    const top = [...weight.values()].sort((a, b) => b.points - a.points)[0];
    // The topic speaks for the index only when it carries a real share of what moved with it: on 12/10 one mover of 31
    // (the crypto group, 양자 암호 위험) carried a cause and every US index took it for a Fed-and-funding sell-off.
    const moved = movers.filter((move) => move.date === usSession && RANKED_CAUSE.includes(move.rank) && same(move, index)).reduce((sum, move) => sum + (move.materiality || 0), 0);
    if (top && top.points >= moved * INDEX_INHERIT_SHARE) take(index, top.move);
  }
  // (5) A Korean index (코스피, 코스닥) ranked minor or above, still without a cause of its own session's reports, on the
  //     first KRX session after a US session whose index moved past RULES.largeMove.attributionUsPct the same way: the US
  //     session's cause, said as following that move (`follows`). 12/4 (-5.0%/-5.9%), 12/8 and 12/11 carried no Korean
  //     cause line while the screens said "한국장이 이 하락 뒤 처음 열립니다". Neither applies: no cause.
  const usIndex = ['ndx', 'spx'].map((asset) => facts.find((fact) => fact.kind === 'price' && fact.asset === asset && fact.date === usSession && fact.cause
    && Number.isFinite(fact.change) && Math.abs(fact.change) >= RULES.largeMove.attributionUsPct)).find(Boolean);
  if (!usIndex) return;
  for (const index of facts.filter((fact) => fact.kind === 'price' && KR_INDEX_INHERIT.includes(fact.asset) && !fact.cause && !fact.basis && RANKED_CAUSE.includes(fact.rank)
    && same(fact, usIndex) && countOpenSessionsBetween(usSession, fact.date, 'KR') === 1)) {
    index.cause = { ...usIndex.cause, via: usIndex.id, follows: { market: 'us', session: usSession, asset: usIndex.asset } };
  }
}
const KR_INDEX_INHERIT = Object.freeze(['kospi', 'kosdaq']);

// The session each market's ledger reads. The screener's factor session named it alone, so the 12/3 13:44Z run (screener
// last refreshed 12/2 22:31Z, then held by the lookahead stall) wrote sessions.kr 2026-12-02 beside its own 12/3 KOSPI and
// KOSDAQ closes, and the investigation leads (leads.js onLatestSession) dropped the +3.2% KOSPI session. A market's session
// is the latest of its movers' session (the screener's, kept as moverSessions) and its index closes in this ledger.
const INDEX_SESSION_ASSETS = Object.freeze({ us: Object.freeze(['spx', 'ndx']), kr: Object.freeze(['kospi', 'kosdaq']) });
/** { sessions, moverSessions } per market ('us', 'kr') from the ledger's price facts and the screener. */
export function ledgerSessions(facts, screener) {
  const moverSessions = { us: screener?.factorSessionDateByMarket?.US || null, kr: screener?.factorSessionDateByMarket?.KR || null };
  const latest = (market) => [moverSessions[market], ...(Array.isArray(facts) ? facts : [])
    .filter((fact) => fact?.kind === 'price' && INDEX_SESSION_ASSETS[market].includes(fact.asset) && !fact.provisional && !fact.basis).map((fact) => fact.date)]
    .filter(Boolean).sort().at(-1) || null;
  return { sessions: { us: latest('us'), kr: latest('kr') }, moverSessions };
}

/**
 * @param {object} input
 * @param {object[]} input.history history.json rows
 * @param {object} input.screener screener.json ({ data, factorSessionDateByMarket })
 * @param {object[]} input.universe screener-universe.json `universe` ({ sym, name, sector })
 * @param {object[]} input.news data.json news + newsIntraday
 * @param {object[]} input.signals telegram-digest.json signals
 * @param {object[]} input.channels telegram-digest.json sourceCatalog ({ channel, role })
 * @param {object} input.calendar earnings-calendar.json
 * @param {object} input.briefs event-briefs.json
 * @param {object} input.macroHistory macro-history.json
 * @param {object} input.macroCalendar macro-calendar.json
 * @param {object[]} input.themes the theme map ({ id, nameKr, leaders })
 * @param {object} input.krThemeMap js/aio-kr-data.js KR_THEME_MAP ({ id: [{ code }] }) — the Korean names `recent` holds
 * @param {object[]} input.indexWeights sp500-weights.json rows ({ sym, weight in % })
 * @param {object} [input.snapshot] market-snapshot.json — the 24-hour instruments' latest observations (liveObservations)
 * @param {object} [input.previous] the last market-day.json — its held events outlive their registry rows (heldEventFacts)
 */
export function buildMarketDay({ history = [], screener = null, universe = [], news = [], signals = [], channels = [], calendar = null, briefs = null, macroHistory = null,
  macroCalendar = null, themes = [], krThemeMap = {}, indexWeights = [], krWeights = null, koreanNames = {}, companyGraph = null, snapshot = null, previous = null, nowMs = Date.now() } = {}) {
  const themesBySymbol = new Map();
  for (const theme of themes) for (const sym of theme.leaders || []) themesBySymbol.set(sym, [...(themesBySymbol.get(sym) || []), theme.id]);
  // One printed name per company (company-events.js companyDisplayName: Korean name, else the ticker).
  const namesBySymbol = new Map(universe.map((item) => [item.sym, companyDisplayName(item.sym, koreanNames)]));
  const weights = new Map((Array.isArray(indexWeights) ? indexWeights : []).map((row) => [String(row.sym || '').replace('.', '-'), readNumber(row.weight) || 0]));
  const matchers = matchersOf(universe);
  // The session the headline window opens with: the screener's US session, else the one the previous ledger showed.
  const sinceMs = headlineSinceMs(nowMs, screener?.factorSessionDateByMarket?.US || previous?.sessions?.us || null);
  const candidates = [
    ...priceFacts(history, screener?.factorSessionDateByMarket?.US || null, liveObservations(snapshot, nowMs)), ...macroFacts(macroHistory), ...stockFacts(screener, universe, themesBySymbol, weights, namesBySymbol), ...groupFacts(screener, universe, themes, weights),
    ...briefFacts(briefs, nowMs, screener), ...signalFacts(signals, nowMs, channels), ...scheduleFacts(macroCalendar, nowMs, previous), ...headlineFacts(news, matchers, nowMs, sinceMs)
  ];
  const moved = new Set(candidates.filter((fact) => fact.kind === 'stock-move').flatMap((fact) => fact.subjects)
    .concat(candidates.filter((fact) => fact.kind === 'group-move').flatMap((fact) => fact.leaders.map((lead) => lead.sym))));
  candidates.push(...memoFacts(screener, [...moved], nowMs, matchers));
  candidates.push(...heldHeadlineFacts(previous, sinceMs, nowMs, candidates.filter((fact) => fact.kind === 'headline')));
  // The leaders' own events (company-events.js), one record per company, event and day across news, channels and filings.
  // The AI set's unlisted labs name the listed companies the company graph links to them (companyGraph).
  candidates.push(...companyEventFacts({ koreanNames, leaders: leaderSet({ themes, indexWeights, krWeights }), news, signals, briefs, screener, universe, graph: companyGraph, nowMs }));
  const reported = earningsFacts(calendar, nowMs, namesBySymbol, briefs);
  candidates.push(...reported.filter((fact) => fact.kind === 'upcoming'),
    ...reported.filter((fact) => fact.kind === 'earnings' && (fact.indexWeight >= 0.1 || moved.has(fact.subjects[0]))));
  // A report due from a company that is already moving (its stock or a group it leads) is the next test of that move.
  for (const fact of candidates) if (fact.kind === 'upcoming' && fact.event === 'earnings' && moved.has(fact.subjects[0])) fact.movingNow = true;
  // A stock move on the first session after the company's own report (event-briefs reaction.firstDate) is its reaction.
  const firstReactions = new Set((Array.isArray(briefs?.briefs) ? briefs.briefs : []).filter((brief) => brief?.kind === 'earnings' && brief.symbol && brief.reaction?.firstDate)
    .map((brief) => `${String(brief.symbol).toUpperCase()}|${brief.reaction.firstDate}`));
  for (const fact of candidates) if (fact.kind === 'stock-move' && firstReactions.has(`${fact.subjects[0]}|${fact.date}`)) fact.reportReaction = true;
  const noise = candidates.filter((fact) => fact.kind === 'headline' && HEADLINE_NOISE.test(fact.title));
  let facts = candidates.filter((fact) => !noise.includes(fact));
  const usSession = ledgerSessions(facts, screener).sessions.us;
  scoreMateriality(facts, linkFacts(facts), nowMs, usSession);
  // The most material of the open-ended kinds are kept; every price, group, event and upcoming item stays.
  const CAPS = { 'stock-move': 30, headline: 50, earnings: 30, analyst: 15 };
  const kept = new Set();
  // Headlines: at most two per company, so four rewrites of one story do not fill the list.
  const perSubject = new Map();
  for (const [kind, cap] of Object.entries(CAPS)) {
    facts.filter((fact) => fact.kind === kind && !fact.held).sort((a, b) => b.materiality - a.materiality).filter((fact) => {
      if (kind !== 'headline' || !fact.subjects.length) return true;
      if (fact.subjects.some((sym) => (perSubject.get(sym) || 0) >= 2)) return false;
      for (const sym of fact.subjects) perSubject.set(sym, (perSubject.get(sym) || 0) + 1);
      return true;
    }).slice(0, cap).forEach((fact) => kept.add(fact.id));
  }
  facts = facts.filter((fact) => !CAPS[fact.kind] || fact.held || kept.has(fact.id));
  const links = linkFacts(facts);
  scoreMateriality(facts, links, nowMs, usSession);
  // explainedBy: how a move is tied to a reason — its own news (subject/member) or the price it runs on (driver). A move
  // with neither is kept and says so; a peer or topic link alone explains nothing.
  for (const fact of facts) if (fact.kind === 'stock-move' || fact.kind === 'group-move') {
    fact.explainedBy = [...new Set(links.filter((link) => link.to === fact.id && ['subject', 'member', 'driver'].includes(link.basis)).map((link) => link.basis))];
  }
  // A move's or event's cause as data (cause-topics.js): the topic its linked headlines name, in plain words, with the
  // report and the stocks and groups it touches. None when no linked headline names a topic.
  // A price inside its usual range (rank context) needs no reason.
  for (const fact of facts) if (['price', 'stock-move', 'group-move', 'event', 'brief'].includes(fact.kind) && !(fact.kind === 'price' && fact.rank === 'context')) {
    const cause = causeRecord(fact, facts, links);
    if (cause) fact.cause = cause;
  }
  inheritCauses(facts, links, usSession);
  for (const fact of facts) { if (fact.kind === 'price') { fact.unusual = Math.abs(fact.z ?? 0) >= MOVE.unusualZ; fact.sizedBy = priceMoveSize(fact).leg; } fact.weight = fact.materiality; }
  facts.sort((a, b) => b.materiality - a.materiality);
  // The last 20 sessions' daily returns of the names the story can compare "since the low" (recent-returns.js).
  const recent = recentReturnsLedger(screener, { themes, krThemeMap });
  return {
    schemaVersion: MARKET_DAY_VERSION, generatedAt: new Date(nowMs).toISOString(),
    ...ledgerSessions(facts, screener),
    rules: 'materiality 0-100 (lead>=60, major>=35, minor>=15); price z = last step / sd of the 60 before, or the 5-session change / (sd x sqrt 5) while the last step goes the same way (the larger counts); stock move |1d|>=4% and >=1.5x ADR on $200M+ volume, or >=5bp of the S&P 500; group median >=2% with 70% same sign; headlines since the latest session (36h at least); machine-written stock-page items dropped',
    counts: Object.fromEntries([...new Set(facts.map((fact) => fact.kind))].map((kind) => [kind, facts.filter((fact) => fact.kind === kind).length])),
    dropped: { noise: noise.length },
    indexSplit: indexSplitOf(screener, indexWeights),
    ...(recent ? { recent } : {}),
    facts, links, threads: threadsOf(facts, links)
  };
}
