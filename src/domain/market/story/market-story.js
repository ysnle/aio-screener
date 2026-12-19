// v59.55 (owner 11/1, "결과만 보여주고 있어"): 시장 상태's opening read — what moved over the last week of US sessions, which
// reports moved it, whether rates, credit, oil, gold and Korea confirm the same story, and what in the coming week would
// change it. Every sentence is chosen by a rule over the closes (history.json), FRED (macro-history.json), the earnings
// briefs (event-briefs.json) and the earnings calendar; nothing here names a date, a company or a level by hand except
// SCHEDULED_EVENTS.
import { MOVER_BY_SYMBOL } from '../../briefing/market-movers.js';
import { readNumber, signedText, pctChange } from '../../shared/number.js';
import { RULES } from '../../rules/thresholds.js';
import { earningsFilterMs, releaseAtMs, eventWhen } from '../../briefing/schedule.js';
import { earningsMoment } from '../../fundamental/earnings-schedule.js';
import { policyCycle } from '../../macro/macro-signals.js';
import { seriesOf, sahmGap, claimsTrend } from '../../macro/macro-read.js';
import { claim, say, sayJoin, NOTHING } from '../../shared/claim.js';
import { withSubjectParticle } from '../../content/korean-particle.js';
import { faceUnits } from '../../content/face-terms.js';
import { readIndexLongrun, risesInFalls, LONGRUN_DEFINITION } from '../indices/long-run.js';
import { fallFrame, stageOf } from './fall-frame.js';
import { episodeOf, reboundOf, reboundStanceSaid } from './rebound.js';
import { reboundQualityOf, reboundCheckLines } from './rebound-quality.js';
import { rallyAttemptRead } from '../regime/rally-attempt.js';
import { FOLLOW_THROUGH_WORDS } from '../../content/rebound-words.js';
import { sessionPointBack } from '../session/close-series.js';
import { sessionStep } from '../session/move-size.js';
import { shortDate, shortDateAgainst } from '../../content/date-labels.js';
import { SCHEDULED_EVENTS as REGISTRY, eventCaution, dayOnlyOf } from '../../briefing/scheduled-events.js';
import { watchedPhase, earningsOutcome, eventOutcome, releaseOutcome } from '../../briefing/watched-outcome.js';
import { indexLevels, levelValue, levelsRead } from '../indices/index-levels.js';
import { historyFieldMeta } from '../indices/history-meta.js';
import { buildCloseSeries, closeSessionMarket, alignInput, isUsable } from '../session/close-series.js';
import { MARKET_WINDOWS, closeChange, fieldWindowChange, windowLabel } from '../session/market-windows.js';
import { windowPeak } from '../session/window-peak.js';
import { countOpenSessionsBetween } from '../session/market-calendar.js';
import { creditJudgement, creditReading, cccTailLine } from '../../briefing/credit-reading.js';
import { hyWindowName } from '../credit/credit-read.js';
import { spreadBp, spreadMoveBp } from '../credit/credit-units.js';
import { lagWindow } from '../session/lag-span.js';
import { vixBand } from '../sentiment/narrative.js';
import { sessionReadOf } from './session-read.js';
import { seriesName } from '../../content/display-names.js';
import { sessionAdvanceRatio } from './session-shape.js';
import { crossMarketRows } from './cross-market.js';
import { reboundTrackOf, reboundLadderOf, REBOUND_TRACK_INDEXES } from './rebound-track.js';
import { earningsReadOf } from './earnings-read.js';
import { sessionCatalysts, sessionDivergences } from '../day/day-cause.js';
import { koreaBigMoveSaid } from '../korea/korea-session-link.js';
import { DAY_READ_WORDS } from '../../content/day-read-words.js';
import { rotationReadOf, rotationLineSaid, rotationReboundSaid, rotationFacts, narrativeOf } from '../rotation/rotation-read.js';

// The rotation line's label on the faces (오늘, 브리핑, 시장 상태).
export const ROTATION_LABEL = '기간별 테마 강약';

// One week, the same window as the verdict table's 5거래일 전 / 5일 변화 columns. The bars, the lead
// sentence and every badge below read STORY_SESSIONS; the move thresholds are sized to that window (they were set for 15).
export const STORY_SESSIONS = MARKET_WINDOWS.week;
export const STORY_RULE = Object.freeze({
  flatPct: 1, leaderMovePct: 2, leaderGapPct: 2, // concentration: |move| under flatPct is flat; NDX ±leaderMovePct with RSP leaderGapPct apart is narrow
  oilPct: 5, goldPct: 3, koreaSemisPct: 3 // oil and gold moves, KOSPI tracking SOXX (the leadership proxy)
});
// A quiet ten-year can hide two legs that cancel (real +12bp, breakeven -11bp): an offset when the legs point opposite
// ways and either passed the rate line on its own. One rule for the week here and the 20 sessions of the 매크로 chapter.
export const ratesLegsOffset = (real, be) => real.bp * be.bp < 0 && Math.max(Math.abs(real.bp), Math.abs(be.bp)) >= RULES.crossAsset.rate20dBp;

// Dated events no collected calendar carries. v59.62: read from the one registry (briefing/scheduled-events.js); this
// file kept its own copy of the midterm, so a moved or added date had to be written twice.
// storyEventsOf takes a registry so a fixture can hold an entry the live registry has dropped after its expiry.
export const storyEventsOf = (registry) => Object.freeze(registry.filter((event) => event.marketDate && event.storyWhy)
  .map((event) => Object.freeze({ date: event.marketDate, title: event.storyTitle || event.label, why: event.storyWhy,
    // The registry's KST moment, or its US day when the clock is unknown — as the briefing schedule dates the same entry.
    at: eventWhen({ atMs: Date.parse(event.atKst), dayOnly: dayOnlyOf(event) }),
    access: event.access || null, caution: eventCaution(event), ai: (event.topics || []).includes('ai-semis'), atMs: Date.parse(event.atKst), outcome: eventOutcome(event) })));
export const SCHEDULED_EVENTS = storyEventsOf(REGISTRY);
// A dated release in the one event dating (schedule.js eventWhen): Korean time when its clock is known, else its US day.
const releaseWhen = (event) => eventWhen({ atMs: Number.isFinite(event.atMs) ? event.atMs : releaseAtMs(event.id, event.date) }) || { date: event.date, label: dayLabel(event.date) };

const NON_AI_LAYERS = new Set(['ai-adopter', 'ai-exposed', 'limited']);
const REPORT_WEIGHT_MIN = 1; // % of the S&P 500 — a smaller report outside the mover list does not change the week's read
// v59.74 (weekly outlook review 11/7): a week with no report at 1% left the list empty while CSCO 0.64% and AMAT 0.46%
// reported; the two heaviest at this floor fill an empty week (Moderna 0.1% stays out).
const REPORT_WEIGHT_FALLBACK = 0.3;
const WEEK_ITEMS_MAX = 7;
const FED_LOOKAHEAD_DAYS = 7; // a rate decision up to this many days past the week-ahead window is still listed
// The biggest single session of the window is named when the S&P 500 moved at least this much (11/5 -4.4% was
// missing from a lead that read only the five-session totals), and a session with this small a share of advancing
// members is named as a broad sell-off even when the week's equal-weight total stayed small.
const BIG_DAY_PCT = 2;
const BROAD_SELL_ADVANCE = 0.25;
const DAYS = ['일', '월', '화', '수', '목', '금', '토'];

const weekday = (date) => { const day = new Date(`${date}T12:00:00Z`).getUTCDay(); return day >= 1 && day <= 5; };
export function dayLabel(date) {
  const [, m, d] = String(date || '').split('-').map(Number);
  return m && d ? `${m}/${d}(${DAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]})` : '';
}
const pctText = (value, digits = 1) => signedText(value, digits, '%');
const bpText = (value) => signedText(value, 0, 'bp');

// The US sessions: weekday rows with an S&P 500 close (weekend rows carry Friday forward). A
// weekday row written before that day's close carries the prior close (fieldMeta.spx.sessionDate is the earlier day),
// so it is not a session — counting it made "10/12 → 11/2, 15거래일" out of the 14 sessions 10/12 → 10/30.
function usSessions(history) {
  return (Array.isArray(history) ? history : []).filter((row) => row?.date && weekday(row.date) && readNumber(row.spx) !== null
    && (!historyFieldMeta(row, 'spx')?.sessionDate || historyFieldMeta(row, 'spx').sessionDate === row.date));
}

// Each leg is `sessions` sessions of its own market (fieldWindowChange): a US field ends at the story's US close, a KRX
// field at its own last KRX close (a US-dated cut read the KOSPI 11/20 → 11/30 as +7.2% while the 한국 tab's five KRX
// sessions to 12/1 were +5.6%). A leg that ends on another day than the label prints that day (legUntil).
function leg(history, field, sessions, asOf, nowMs) {
  const change = fieldWindowChange(history, field, sessions, { through: asOf, nowMs });
  return change ? { from: change.from.value, to: change.to.value, fromDate: change.from.date, toDate: change.to.date, pct: change.pct } : null;
}
const closeOn = (date) => claim({ subject: 'story-leg', measure: 'close', asOf: date });
const legUntil = (toDate, asOf) => (toDate && toDate !== asOf ? say(' {c.date}까지', { c: closeOn(toDate) }).text : '');

function macroAt(series, date) {
  let hit = null;
  for (const [day, value] of series?.observations || []) if (day <= date && readNumber(value) !== null) hit = { date: day, value: Number(value) };
  return hit;
}
function macroSpan(macroHistory, id, from, to) {
  const series = macroHistory?.series?.[id];
  const start = macroAt(series, from); const end = macroAt(series, to);
  if (!start || !end || start.date === end.date) return null;
  return { from: start.value, to: end.value, fromDate: start.date, toDate: end.date, bp: (end.value - start.value) * 100 };
}

const MOVE_ROWS = Object.freeze([
  ['ndx', seriesName('ndx'), 'equity'], ['spx', seriesName('spx'), 'equity'], ['rsp', seriesName('rsp'), 'equity'], ['soxx', seriesName('soxx'), 'equity'],
  ['kospi', '코스피', 'equity'], ['kosdaq', '코스닥', 'equity'], ['tlt', '미국 장기 국채', 'other'], ['wti', 'WTI 유가', 'other'],
  ['gold', '금', 'other'], ['btc', '비트코인', 'other']
]);

// Where the move sat: a cap-weighted index far from its equal-weight twin is a move carried by the largest names.
function concentrationOf(m) {
  const ndx = m.ndx?.pct; const rsp = m.rsp?.pct; const spx = m.spx?.pct;
  if (![ndx, rsp, spx].every(Number.isFinite)) return { kind: 'unknown' };
  const { flatPct, leaderMovePct, leaderGapPct } = STORY_RULE;
  if (Math.max(Math.abs(ndx), Math.abs(spx), Math.abs(rsp)) < flatPct) return { kind: 'flat' };
  if (ndx <= -leaderMovePct && rsp - ndx >= leaderGapPct) return { kind: 'narrow-down' };
  if (ndx >= leaderMovePct && ndx - rsp >= leaderGapPct) return { kind: 'narrow-up' };
  return { kind: spx < 0 ? 'broad-down' : 'broad-up' };
}

// The ten-year move split into the real yield and breakeven inflation (FRED DFII10 + T10YIE ≈ DGS10).
// The 10-year line is the market close series every other screen reads (history tnx, the
// 5거래일 column of the verdict table); the FRED legs only split it into real yield and inflation expectations.
// The 10-year window is the rates axis's own: `sessions` closes back from the 10-year's last close on or before `to`,
// read only while that close is within the axis's lag. A 10-year two sessions behind the S&P 500 therefore prints the
// axis's 5-session change dated by its own close, and the FRED legs split that same span of sessions.
function tenYearSpan(history, sessions, to) {
  const change = closeChange(history, 'tnx', sessions, { through: to });
  if (!change || !isUsable(alignInput(change.to.date, to))) return null;
  return { from: change.from.value, to: change.to.value, fromDate: change.from.date, toDate: change.to.date, pct: change.pct };
}

export function ratesOf(macroHistory, history, from, to, sessions) {
  const market = tenYearSpan(history, sessions, to);
  if (market) { from = market.fromDate; to = market.toDate; }
  // The three FRED legs are cut at the last date all three have (the real yield posts a day after the others), so
  // the split is one window: "10년 +0.08%p = 실질 +0.12%p + 기대인플레 -0.02%p" mixed a real yield to 12/2 with a breakeven
  // to 12/3 and did not add up. `split` names that window when it is not the 10-year's own.
  const common = ['dgs10', 'realYield10', 'breakeven10'].map((id) => macroAt(macroHistory?.series?.[id], to)?.date || '').sort()[0] || null;
  const cut = common && common < to ? common : to;
  const fred = macroSpan(macroHistory, 'dgs10', from, cut);
  const ten = market ? { ...market, bp: (market.to - market.from) * 100 } : fred;
  const real = macroSpan(macroHistory, 'realYield10', from, cut);
  const be = macroSpan(macroHistory, 'breakeven10', from, cut);
  if (!ten || !fred || !real || !be) return null;
  // The legs must share their start and end; otherwise there is no decomposition sentence.
  if (real.fromDate !== be.fromDate || real.toDate !== be.toDate || fred.fromDate !== real.fromDate || fred.toDate !== real.toDate) return { ten, real, be, fred, kind: 'undivided', split: null };
  const split = real.fromDate !== ten.fromDate || real.toDate !== ten.toDate ? { fromDate: real.fromDate, toDate: real.toDate, bp: fred.bp } : null;
  // Flat vs moved and the direction follow the printed ten-year span; the real/breakeven shares split the FRED total,
  // so they are read only when that total moved as far and the same way as the printed span.
  const moved = ten.bp; const d = fred.bp;
  let kind = ratesLegsOffset(real, be) ? 'offset' : 'flat';
  if (Math.abs(moved) >= 10) {
    if (Math.abs(d) < 10 || Math.sign(d) !== Math.sign(moved)) kind = 'undivided';
    else {
      const realShare = real.bp / d; const beShare = be.bp / d;
      if (moved < 0) kind = realShare >= 0.6 ? 'growth-fear' : beShare >= 0.6 ? 'inflation-relief' : 'mixed';
      else kind = realShare >= 0.6 ? 'real-up' : beShare >= 0.6 ? 'inflation-fear' : 'mixed';
    }
  }
  return { ten, real, be, fred, kind, split };
}

// The spread legs are the story's own window (the observation in force at its first close → the last one on or before its
// last close, dated by that observation). The axis's five-observation delta ended 11/27 but started 11/19, so the story
// printed 3.52 → 3.68% (+16bp) under 11/20 → 11/30 while the window was 3.76 → 3.68% (-8bp); that delta stays on the axis row.
function creditOf(macroHistory, from, to, sessions) {
  // lag-span.js owns the window and its face name: "이야기 구간(11/20 → 11/27)", never "5거래일".
  const hy = lagWindow(macroHistory, 'hyOas', { from, to });
  if (!hy) return null;
  const ccc = lagWindow(macroHistory, 'cccOas', { from, to });
  const C = RULES.credit;
  // The reading is told the story's own window, so its sentence says which way that window moved and which basis the
  // verdict reads ("최근 이야기 구간 -12bp로 좁아졌지만, 판정 근거는 20거래일 변화입니다") beside the row's own figures.
  const judgement = creditJudgement(macroHistory, hy.toDate || to || null, { span: { label: hy.label, bp: hy.bp } });
  // The weak tail is CCC's own record (cccTailLine), floored at the axis's five-session widening line.
  const cccTail = !!(ccc && ccc.bp >= cccTailLine(macroHistory, sessions, C.widen5dBp, hy.toDate || to || null));
  const kind = judgement?.state === 'burden' ? 'stress'
    // lowerRated (CCC ahead of HY over 60 sessions) keeps the axis off 양호, so the story does not call it calm either.
    : (judgement?.hy20 != null && judgement.hy20 >= C.widen20dBp) || hy.bp >= C.widenWatch5dBp ? 'widening' : cccTail || judgement?.lowerRated ? 'weak-tail' : 'calm';
  return { hy, ccc, kind, judgement, cccTail };
}
const RATE_READ = Object.freeze({
  // The split names what moved the yield (real yield vs breakeven), so each read says it as the cause: "때문이라".
  // A yield fall is a bond price that rose: said as the bond being strong, never as money moving into it.
  'growth-fear': '대부분 실질금리 하락 때문이라 물가 안도보다 성장 걱정 속에 안전자산인 국채가 강했던 쪽입니다',
  'inflation-relief': '대부분 기대인플레 하락 때문이라 물가 안도 쪽입니다',
  // The week read 기대인플레 하락 → 물가 안도 while 1년 중 위치 and 금리와 신용 on the same page called the same fall
  // a flight to safety, because high yield widened with it. A fall in yields beside widening spreads is read the way those cards read it.
  flight: '기대인플레 하락이 컸지만 하이일드 스프레드가 함께 벌어져, 물가 안도보다 경기·신용 걱정 속 국채가 강했던 쪽으로 읽습니다',
  'real-up': '대부분 실질금리 상승 때문이라 긴축 부담 쪽입니다',
  'inflation-fear': '대부분 기대인플레 상승 때문이라 물가 걱정 쪽입니다',
  mixed: '실질금리와 기대인플레가 함께 움직여 한쪽으로 읽기 어렵습니다',
  undivided: '실질금리·기대인플레로 나눠 읽을 수 없습니다',
  flat:'큰 변화가 없습니다'
});
// A decomposition is said over its own window: when the legs end (or start) on other dates than the 10-year's span, the
// sentence names that window ("11/4→12/2 기준으로는 …") instead of attributing the 10-year's own move to them.
const splitSpan = (rates) => (rates.split ? `${dayLabel(rates.split.fromDate).split('(')[0]}→${dayLabel(rates.split.toDate).split('(')[0]} 기준으로는 ` : '');
const rateRead = (rates) => (rates.kind === 'offset'
  ? `${splitSpan(rates)}실질금리 ${bpText(rates.real.bp)}를 기대인플레 ${bpText(rates.be.bp)}가 상쇄한 ${rates.split ? '모양이라' : '결과로'}, ${rates.real.bp > 0 ? '할인율 부담은 커진 쪽입니다' : '물가 기대는 오른 쪽입니다'}`
  : rates.split && !['flat', 'undivided'].includes(rates.kind) ? `${splitSpan(rates)}${RATE_READ[rates.kind]}` : RATE_READ[rates.kind]);

/** One brief per reported company in the window: its first-session reaction, the reported reason and a capex line. */
export function earningsMovers(briefs, { from, to } = {}) {
  const rows = [];
  for (const brief of Array.isArray(briefs?.briefs) ? briefs.briefs : []) {
    const first = brief?.reaction?.firstDate; const pct = Number(brief?.reaction?.firstPct);
    if (brief?.kind !== 'earnings' || !first || first <= from || first > to || !Number.isFinite(pct)) continue;
    const reason = (brief.reasons?.points || []).map((point) => String(point?.text || '').trim()).find((text) => text && !/(찾지 못|확인하지 못|확인되지 않|알 수 없|근거가 없)/.test(text)) || null;
    const capex = (brief.guidance || []).find((item) => /(자본\s?지출|설비\s?투자|capex|capital expenditure)/i.test(`${item?.label || ''} ${item?.quote || ''}`));
    rows.push({ symbol: brief.symbol, name: brief.nameKo || MOVER_BY_SYMBOL[brief.symbol]?.nameKo || brief.symbol, date: first, pct,
      core: brief.tier === 1 || MOVER_BY_SYMBOL[brief.symbol]?.tier === 1, ai: !!brief.layer && !NON_AI_LAYERS.has(brief.layer), korea: /\.K[SQ]$/.test(String(brief.symbol)),
      reason, capex: capex ? `${capex.label} ${String(capex.value || '').replace(/approximately\s*/i, '약 ').replace(/\s*billion/gi, 'B')}`.trim() : null });
  }
  const seen = new Set();
  return rows.sort((a, b) => Number(b.core) - Number(a.core) || Math.abs(b.pct) - Math.abs(a.pct))
    .filter((row) => (seen.has(row.symbol) ? false : seen.add(row.symbol)));
}

// The window's largest S&P 500 session, its Nasdaq-100 move, the share of advancing members and a fixed event
// (SCHEDULED_EVENTS) dated in the window before it. Order in time only — the event is not named as the cause.
export function biggestDay(history, { from, to, events = SCHEDULED_EVENTS } = {}) {
  const spx = buildCloseSeries(history, 'spx', { market: 'US' }).filter((p) => readNumber(p.value) !== null);
  const ndx = new Map(buildCloseSeries(history, 'ndx', { market: 'US' }).filter((p) => readNumber(p.value) !== null).map((p) => [p.date, Number(p.value)]));
  const ndxDates = [...ndx.keys()].sort();
  let best = null;
  for (let i = 1; i < spx.length; i++) {
    const day = spx[i]; const prev = spx[i - 1];
    if (day.date <= from || day.date > to) continue;
    // A missing close (collection gap, no backfill) leaves neighbours several sessions apart; that span is not a day.
    if (countOpenSessionsBetween(prev.date, day.date, 'US') !== 1) continue;
    const pct = pctChange(Number(day.value), Number(prev.value));
    if (pct == null) continue;
    if (!best || Math.abs(pct) > Math.abs(best.pct)) best = { date: day.date, prevDate: prev.date, pct };
  }
  if (!best || Math.abs(best.pct) < BIG_DAY_PCT) return null;
  // The Nasdaq-100 move only over the same two sessions; a held (carried) close on the day before is not compared.
  const nIdx = ndxDates.indexOf(best.date);
  const ndxPct = nIdx > 0 && ndxDates[nIdx - 1] === best.prevDate ? (ndx.get(best.date) / ndx.get(best.prevDate) - 1) * 100 : null;
  const dayRow = (Array.isArray(history) ? history : []).find((candidate) => candidate?.date === best.date);
  const advance = readNumber(dayRow?.advanceRatio);
  const before = events.filter((event) => event.date > from && event.date < best.date).at(-1) || null;
  return { ...best, ndxPct, advance, before };
}

function bigDayText(day) {
  if (!day) return '';
  const lead = day.before ? `${dayLabel(day.before.date).split('(')[0]} ${day.before.title} 뒤 ` : '';
  const parts = [`S&P 500 ${pctText(day.pct)}`];
  if (Number.isFinite(day.ndxPct)) parts.push(`나스닥 100 ${pctText(day.ndxPct)}`);
  const breadth = day.advance === null ? '' : day.pct < 0 && day.advance <= BROAD_SELL_ADVANCE
    ? `, 오른 종목 ${Math.round(day.advance * 100)}%뿐인 전면 매도였습니다` : day.pct > 0 && day.advance >= 1 - BROAD_SELL_ADVANCE
      ? `, 구성 종목 ${Math.round(day.advance * 100)}%가 오른 전면 반등이었습니다` : `, 오른 종목 ${Math.round(day.advance * 100)}%였습니다`;
  return `가장 큰 하루는 ${lead}${dayLabel(day.date)} ${parts.join(', ')}${breadth || '였습니다'}.`;
}

function lead({ drivers, rates, asOf = null, bigDay = null }) {
  const parts = [];
  if (bigDay) parts.push(bigDayText(bigDay));
  // Same direction as the index on the session after its report; the index contribution is not measured here, so the
  // sentence does not say the name led the move.
  if (drivers.length) parts.push(`실적 다음 날 ${drivers.map((row) => `${row.name} ${pctText(row.pct)}`).join(', ')}로 지수와 같은 방향이었습니다.`);
  const tail = [];
  // The split comes from FRED, a session behind the closes; the span is named when it ends earlier.
  const tenSpan = rates && asOf && rates.ten.toDate < asOf ? `(${dayLabel(rates.ten.toDate).split('(')[0]}까지) ` : '';
  // The lead is face text: the 10-year move in %p (face-terms.js); the raw table's rate row keeps bp.
  // One sentence with its reading: the card's face keeps the lead's first sentence, and the split form's bare
  // "10년 금리는 +0.23%p입니다." stood there without what drove it (12/3 fixture).
  if (rates && rates.kind !== 'flat') tail.push(faceUnits(rates.split ? `10년 금리는 ${tenSpan}${bpText(rates.ten.bp)} ${rates.ten.bp >= 0 ? '올랐고' : '내렸고'}, ${rateRead(rates)}` : `10년 금리 ${tenSpan}${bpText(rates.ten.bp)}는 ${rateRead(rates)}`));
  if (tail.length) parts.push(`${tail.join('. ')}.`);
  return parts.join(' ');
}

// One line per asset: what it did and whether it agrees with the equity story.
function confirmations({ moves, rates, credit, history, asOf, sessions, nowMs }) {
  const rows = [];
  // The FRED legs end on their own last observation, which can sit a session behind the 10-year close.
  const fredUntil = rates ? legUntil(rates.real.toDate, rates.ten.toDate) : '';
  if (rates) rows.push({ id: 'rates', label: '금리', value: `10년${legUntil(rates.ten.toDate, asOf)} ${rates.ten.from.toFixed(2)} → ${rates.ten.to.toFixed(2)}% (${bpText(rates.ten.bp)}) · 실질 ${bpText(rates.real.bp)} · 기대인플레 ${bpText(rates.be.bp)}${fredUntil ? ` (${fredUntil.trim()})` : ''}`,
    read: `${rateRead(rates)}.${moves.tlt ? ` 장기 국채는 ${pctText(moves.tlt.pct)}입니다.` : ''}` });
  if (credit) {
    const tail = credit.ccc ? ` · CCC ${bpText(credit.ccc.bp)}` : '';
    // The read is the one credit reading (credit-reading.js) and the value is in its unit (bp, credit-units.js): the row
    // printed "3.77 → 3.65% (-12bp)" beside "+35bp 벌어져 경계 쪽으로" with no word on which window the verdict reads.
    const read = creditReading(credit.judgement);
    rows.push({ id: 'credit', label: '신용', value: `하이일드 ${credit.hy.label} ${spreadBp(credit.hy.from * 100)} → ${spreadBp(credit.hy.to * 100)} (${spreadMoveBp(credit.hy.bp)})${tail}`, read });
  }
  if (moves.wti) {
    const p = moves.wti.pct;
    rows.push({ id: 'oil', label: '유가', value: `WTI${legUntil(moves.wti.toDate, asOf)} $${moves.wti.from.toFixed(1)} → $${moves.wti.to.toFixed(1)} (${pctText(p)})`,
      read: p >= STORY_RULE.oilPct ? '물가 경로에 부담입니다. 다음 달 헤드라인 물가에 먼저 들어옵니다.' : p <= -STORY_RULE.oilPct ? '물가 부담은 줄지만 수요 둔화 신호일 수 있습니다.' : '물가 경로를 바꿀 만큼 움직이지 않았습니다.' });
  }
  if (moves.gold) {
    // One peak reader with 매크로 (six months of sessions): 90 history rows counted weekend rows and named a 9/3 peak.
    const peak = windowPeak(history, 'gold', MARKET_WINDOWS.half, { through: moves.gold.toDate });
    const fromPeak = peak ? pctChange(moves.gold.to, peak.value) : null;
    const dollar = leg(history, 'dxy', sessions, asOf, nowMs);
    const p = moves.gold.pct;
    const realDown = rates && rates.real.bp < -5;
    let read = '실질금리·달러와 크게 어긋나지 않았습니다.';
    const G = STORY_RULE.goldPct;
    if (p <= -G && realDown && dollar && Math.abs(dollar.pct) < 1.5) read = '실질금리가 내렸고 달러도 그대로인데 빠져 금리·달러로는 설명되지 않습니다. 많이 오른 자산부터 파는 포지션 정리일 수 있습니다(추정).';
    else if (p <= -G && rates && rates.real.bp > 5) read = '실질금리 상승과 같은 방향의 하락입니다.';
    else if (p >= G) read = '주식과 반대로 오르면 안전자산 수요, 같이 오르면 달러 약세 쪽입니다.';
    rows.push({ id: 'gold', label: '금', value: `$${Math.round(moves.gold.to).toLocaleString('en-US')}${legUntil(moves.gold.toDate, asOf)} (${pctText(p)}${Number.isFinite(fromPeak) && fromPeak <= -5 ? `, ${windowLabel(MARKET_WINDOWS.half)} ${say('고점({c.date})', { c: closeOn(peak.date) }).text} 대비 ${pctText(fromPeak)}` : ''})`, read });
  }
  if (moves.kospi) {
    const krw = leg(history, 'usdkrw', sessions, asOf, nowMs);
    const soxx = moves.soxx?.pct;
    const parts = [`코스피${legUntil(moves.kospi.toDate, asOf)} ${pctText(moves.kospi.pct)}`, moves.kosdaq ? `코스닥${legUntil(moves.kosdaq.toDate, asOf)} ${pctText(moves.kosdaq.pct)}` : null, krw ? `원/달러${legUntil(krw.toDate, asOf)} ${pctText(krw.pct)}` : null].filter(Boolean);
    let read = '미국과 다른 길을 갔습니다. 한국 쪽 요인을 따로 봐야 합니다.';
    if (Number.isFinite(soxx) && Math.abs(moves.kospi.pct - soxx) < STORY_RULE.koreaSemisPct && Math.abs(soxx) >= STORY_RULE.koreaSemisPct) read = `${windowLabel(MARKET_WINDOWS.week)}로는 SOXX(${pctText(soxx)})와 비슷한 폭이라, 이 기간 한국은 미국 반도체와 같이 움직였습니다.`;
    else if (Number.isFinite(moves.spx?.pct) && Math.sign(moves.kospi.pct) === Math.sign(moves.spx.pct)) read = '미국과 같은 방향으로 움직였습니다.';
    if (krw && Math.abs(krw.pct) < 1.5) read += ' 원화는 안정적입니다.';
    else if (krw && krw.pct >= 1.5) read += ' 원화 약세가 함께 와 외국인 이탈 여부를 봐야 합니다.';
    rows.push({ id: 'korea', label: '한국', value: parts.join(' · '), read });
  }
  const vix = leg(history, 'vix', sessions, asOf, nowMs); const fg = leg(history, 'fg', sessions, asOf, nowMs);
  if (vix) rows.push({ id: 'mood', label: '심리', value: [`VIX${legUntil(vix.toDate, asOf)} ${vix.from.toFixed(1)} → ${vix.to.toFixed(1)}`, fg ? `공포·탐욕${legUntil(fg.toDate, asOf)} ${Math.round(fg.from)} → ${Math.round(fg.to)}` : null].filter(Boolean).join(' · '),
    // The band is narrative.vixBand (18/25/32, RULES.volatility); a 30/20 ladder here called 25.6 '경계' on its own edges.
    read: vix.to >= RULES.volatility.calmBelow ? `VIX ${vix.to.toFixed(1)}는 ${vixBand(vix.to).label}입니다.` : vix.to - vix.from >= 3 ? `VIX가 ${(vix.to - vix.from).toFixed(1)} 올랐지만 ${vixBand(vix.to).label}입니다.` : '조용한 편입니다.' });
  return rows;
}

// What in the coming week would change the read: the collected next release, the heaviest reports and fixed events.
// The rate-path words follow the policy cycle (macro-signals policyCycle), as the release bands do: in a hiking cycle a hot
// print answers how high and how long, not how soon a cut comes.
const releaseWhy = (event, story, hiking = false) => (event.id === 'us-nfp'
  ? (story.rates?.kind === 'growth-fear' ? '실업률이 오르면 금리 하락이 성장 걱정으로 굳고, 버티면 이번 하락은 업종 조정에 그칩니다.'
    : hiking ? '고용이 식으면 추가 인상 압력이 줄고, 강하면 높은 금리가 더 오래 갑니다.' : '고용이 식으면 금리 인하 기대가 커지고, 강하면 금리 부담이 다시 커집니다.')
  : /\b(?:cpi|pce)\b/.test(String(event.id)) ? (hiking ? '근원 물가가 다시 오르면 추가 인상 압력이 커지고, 식으면 인상이 멈출 근거가 됩니다.' : '근원 물가가 다시 오르면 금리 인하 기대가 줄어듭니다.')
    : event.id === 'us-fed-rate' ? '금리 결정과 함께 앞으로의 경로 발언을 봅니다.'
      : event.id === 'us-ppi' ? '생산자가 받는 가격이 오르면 물가 압력이 커질 수 있습니다. 소비자 가격에 그대로 반영되지는 않습니다.'
      : event.id === 'us-retail' ? '소비가 버티는지, 성장 걱정이 소비로 번지는지 봅니다.' : '결과에 따라 지금 시나리오가 바뀔 수 있습니다.');

// v59.74 (weekly outlook review 11/7): every collected release in the window is listed (crossroads.events), not only the
// one that decides the tied branches — that rule skipped the 11/10 CPI for the 11/17 retail sales, which fell outside the
// eight days, and the list had no release at all. `storySymbols` (symbol → story label, from the market-day narratives)
// lets a report the stories are about onto the list whatever its index weight (CoreWeave, outside the S&P 500).
export function weekAhead({ calendar, nextEvent, decidingEvent = null, events = [], storySymbols = null, story, nowMs, macroHistory = null, days = 8, briefs = null, afterHours = null, macroReleases = [], scheduled = SCHEDULED_EVENTS }) {
  const out = [];
  // A watched item whose moment passed stays until the first session trading on it closes (watched-outcome.js), as a
  // result row — or awaiting its result — with the question it carried (`why`) kept beside the answer.
  const passed = (atMs, date) => watchedPhase(atMs, date, nowMs) === 'passed';
  // A report line past its moment: each company's outcome; the line is a result once every company's brief is in.
  const reportOutcome = (rows, nameOf) => {
    if (!(earningsFilterMs(rows[0]) <= nowMs)) return {};
    const read = rows.map((row) => ({ row, ...earningsOutcome({ symbol: row.symbol, date: row.date, hour: row.hour || null }, { briefs, afterHours, calendar }) }));
    return { phase: read.every((item) => item.phase === 'result') ? 'result' : 'awaiting',
      outcome: read.length === 1 ? read[0].said : sayJoin(read.map((item) => say('{n} {s}', { n: nameOf(item.row), s: item.said })), '; ') };
  };
  const hiking = policyCycle(seriesOf(macroHistory, 'fedTargetUpper')).hiking;
  const horizon = nowMs + days * 86400000;
  // An item belongs to the week ahead from the reader's own day — the KST date. A US event dated
  // 11/3 (the midterm vote) is over by 11/4 KST; the old 12-hour grace on a UTC day kept it at the top of '다음 주'.
  const kstToday = new Date(nowMs + 9 * 3600000).toISOString().slice(0, 10);
  const inside = (date) => { const ms = Date.parse(`${date}T23:59:00Z`); return Number.isFinite(ms) && String(date) >= kstToday && ms <= horizon; };
  // A US release or report carries an ET date; with a known clock it is 'next' until that moment, not until KST midnight
  // (an FOMC at 14:00 ET is 04:00 KST the next day; a CPI at 22:30 KST is over before the KST day ends).
  const ahead = (atMs, date) => (Number.isFinite(atMs) ? atMs > nowMs && atMs <= horizon : inside(date));
  // A report leaves the list at the same moment the briefing schedule drops it (one clock table, an unknown hour included).
  const reportAt = (row) => earningsFilterMs(row);
  const aiLed = story.concentration.kind === 'narrow-down' || story.concentration.kind === 'narrow-up';
  // An event on the AI chain says where its result lands now: on the index while the leaders carry it, else on the group.
  for (const event of scheduled) {
    const done = Number.isFinite(event.atMs) && event.atMs <= nowMs && passed(event.atMs, event.date);
    if (!done && !inside(event.date)) continue;
    if (done) { out.push({ kind: 'event', date: event.date, day: event.at?.date || event.date, when: event.at?.label || dayLabel(event.date), title: event.title, why: event.why, access: event.access, caution: event.caution, ai: event.ai, phase: event.outcome.phase, outcome: event.outcome.said }); continue; }
    const reach = !event.ai ? '' : aiLed ? ' 지금은 대형 기술주가 지수를 끌고 있어 결과가 지수로 바로 옮겨 옵니다.' : ' 영향은 반도체 업종에서 먼저 드러납니다.';
    out.push({ kind: 'event', date: event.date, day: event.at?.date || event.date, when: event.at?.label || dayLabel(event.date), title: event.title, why: `${event.why}${reach}`, access: event.access, caution: event.caution, ai: event.ai });
  }
  const releases = [...(Array.isArray(events) ? events : []), ...[nextEvent, decidingEvent].filter(Boolean)];
  const seenRelease = new Set();
  for (const event of releases) {
    const atMs = event?.date && event.id ? (Number.isFinite(event.atMs) ? event.atMs : releaseAtMs(event.id, event.date)) : NaN;
    const released = Number.isFinite(atMs) && atMs <= nowMs && passed(atMs, event.date) ? releaseOutcome(event, typeof macroReleases === 'function' ? macroReleases(event) : macroReleases) : null;
    if (!event?.date || !event.id || (!released && !ahead(atMs, event.date)) || seenRelease.has(`${event.id}|${event.date}`)) continue;
    seenRelease.add(`${event.id}|${event.date}`);
    if (released) { const at = releaseWhen(event); out.push({ kind: 'macro', fed: event.id === 'us-fed-rate', date: event.date, day: at.date, when: at.label, title: event.name, why: releaseWhy(event, story, hiking), phase: released.phase, outcome: released.said }); continue; }
    const decides = decidingEvent && decidingEvent.id === event.id && decidingEvent.date === event.date;
    const at = releaseWhen(event);
    out.push({ kind: 'macro', fed: event.id === 'us-fed-rate', date: event.date, day: at.date, when: at.label, title: event.name,
      why: `${releaseWhy(event, story, hiking)}${decides ? ' 지금 맞서는 시나리오를 가르는 발표입니다.' : ''}` });
  }
  // The next rate decision is where the window's releases lead, so it is listed when it falls just past that horizon.
  const fedNext = releases.filter((event) => event?.id === 'us-fed-rate' && event.date && !seenRelease.has(`${event.id}|${event.date}`))
    .map((event) => ({ event, atMs: releaseAtMs(event.id, event.date) })).filter(({ atMs }) => atMs > horizon && atMs <= horizon + FED_LOOKAHEAD_DAYS * 86400000)
    .sort((a, b) => a.atMs - b.atMs)[0];
  if (fedNext) {
    const jobs = out.some((item) => item.kind === 'macro' && /고용/.test(item.title));
    const at = releaseWhen(fedNext.event);
    out.push({ kind: 'macro', fed: true, date: fedNext.event.date, day: at.date, when: at.label, title: fedNext.event.name,
      why: `${jobs ? '그 전에 나오는 고용 결과가 이 결정의 근거가 됩니다. ' : ''}${releaseWhy(fedNext.event, story, hiking)}` });
  }
  const aiStory = aiLed;
  // v59.70 (step 3 screen audit): a quiet week listed Moderna 0.1% as "대형 기술주 쏠림이 이어질지 가르는 실적" — the line's
  // sentence followed the market's story, not the company, and any weight qualified. A report is on the list when its
  // index weight is at least REPORT_WEIGHT_MIN or it is on the market-mover list; the AI sentence needs a mover on the line.
  const pending = (Array.isArray(calendar?.earnings) ? calendar.earnings : [])
    .filter((row) => row?.symbol && row.date && (readNumber(row.epsActual) === null && ahead(reportAt(row), row.date) || reportAt(row) <= nowMs && passed(reportAt(row), row.date)));
  const byWeight = (a, b) => (Number(b.indexWeight) || 0) - (Number(a.indexWeight) || 0);
  let reports = pending.filter((row) => Number(row.indexWeight) >= REPORT_WEIGHT_MIN || (MOVER_BY_SYMBOL[row.symbol] && Number(row.indexWeight) > 0)).sort(byWeight).slice(0, 3);
  if (!reports.length) reports = pending.filter((row) => Number(row.indexWeight) >= REPORT_WEIGHT_FALLBACK).sort(byWeight).slice(0, 2);
  // A confirmed issuer sharing the same slot can be read alongside the lead, without displacing another session.
  reports = reports.concat(pending.filter((row) => row.scheduleSource && Number(row.indexWeight) > 0 && !reports.includes(row)
    && reports.some((lead) => lead.date === row.date && lead.hour === row.hour))).sort(byWeight);
  const storyOf = (row) => (storySymbols instanceof Map ? storySymbols.get(row.symbol) : null);
  const storyReports = pending.filter((row) => storyOf(row) && !reports.includes(row)).slice(0, 2);
  // Reports in the same session are one line: "AAPL · PLTR 실적 (S&P 500 비중 AAPL 7.7% · PLTR 0.7%)" — each weight inside its label.
  const sessionsOf = new Map();
  for (const row of reports) {
    const key = `${row.date}|${row.hour || ''}`;
    if (!sessionsOf.has(key)) sessionsOf.set(key, []);
    sessionsOf.get(key).push(row);
  }
  const slotOf = (row) => ({ bmo: 0, dmh: 1, amc: 2 })[row.hour] ?? 1;
  const fallbackWeek = !reports.some((row) => Number(row.indexWeight) >= REPORT_WEIGHT_MIN || MOVER_BY_SYMBOL[row.symbol]);
  // only the session with the largest
  // summed weight is the largest; the next says it is the next-largest of the period. The sessions are ranked by that sum.
  const sessionWeight = (rows) => rows.reduce((sum, row) => sum + (Number(row.indexWeight) || 0), 0);
  const byLoad = [...sessionsOf.values()].sort((a, b) => sessionWeight(b) - sessionWeight(a));
  const fallbackWhy = (rows) => (byLoad.indexOf(rows) === 0 ? '이 기간 S&P 500 실적 가운데 비중이 가장 커, 같은 업종의 가이던스 판단에 바로 쓰입니다.'
    : `이 기간 S&P 500 실적 가운데 ${byLoad.indexOf(rows) + 1}번째로 비중이 큰(${sessionWeight(rows).toFixed(1)}%) 발표입니다. 같은 업종의 가이던스를 함께 확인합니다.`);
  for (const rows of [...sessionsOf.values()].sort((a, b) => a[0].date.localeCompare(b[0].date) || slotOf(a[0]) - slotOf(b[0]))) {
    const { date, hour } = rows[0];
    // v59.56 (text review): one naming rule per line — Korean names only when every company on it has one, otherwise
    // tickers for all ('애플 · PLTR' mixed the two; no Korean name is guessed for a company outside the mover list).
    const allKo = rows.every((row) => MOVER_BY_SYMBOL[row.symbol]?.nameKo);
    const nameOf = (row) => (allKo ? MOVER_BY_SYMBOL[row.symbol].nameKo : row.symbol);
    const moment = earningsMoment({ date, session: hour });
    out.push({ kind: 'earnings', date, day: moment?.day || date, slot: moment?.slot ?? slotOf(rows[0]), when: moment?.text || dayLabel(date),
      names: rows.map(nameOf).join(' · '), symbols: rows.map((row) => row.symbol),
      title: `${rows.map(nameOf).join(' · ')} 실적 (S&P 500 비중 ${rows.length === 1 ? `${Number(rows[0].indexWeight).toFixed(1)}%`
        : rows.map((row) => `${nameOf(row)} ${Number(row.indexWeight).toFixed(1)}%`).join(' · ')})`,
      // Two report days printed the same sentence; the later one says it continues the question.
      // A mover with its own reason on the list (market-movers.js aheadWhy) says that, whatever the week's story.
      why: MOVER_BY_SYMBOL[rows[0].symbol]?.aheadWhy ? MOVER_BY_SYMBOL[rows[0].symbol].aheadWhy : !(aiStory && rows.some((row) => MOVER_BY_SYMBOL[row.symbol]))
        ? (fallbackWeek ? fallbackWhy(rows)
          : rows.reduce((sum, row) => sum + Number(row.indexWeight), 0) >= REPORT_WEIGHT_MIN ? '지수 비중이 커서 결과가 지수 방향에 바로 들어옵니다.' : '주도주 목록에 든 회사라 같은 업종 판단에 바로 쓰입니다.')
        : out.some((item) => item.kind === 'earnings' && item.ai) ? '앞 실적에서 나온 AI 투자 대비 수익 판단이 이어지는지, 다른 회사 가이던스로 한 번 더 확인합니다.'
          : '대형 기술주 쏠림이 이어질지 가르는 실적입니다. 가이던스가 AI 투자 대비 수익에 대한 의문을 키우는지 줄이는지 봅니다.',
      ai: aiStory && rows.some((row) => MOVER_BY_SYMBOL[row.symbol]), ...reportOutcome(rows, nameOf) });
  }
  for (const row of storyReports) {
    const moment = earningsMoment({ date: row.date, session: row.hour });
    out.push({ kind: 'earnings', date: row.date, day: moment?.day || row.date, slot: moment?.slot ?? slotOf(row), when: moment?.text || dayLabel(row.date),
      names: row.symbol, symbols: [row.symbol], title: `${row.symbol} 실적`, story: storyOf(row),
      why: `지금 많이 오가는 '${storyOf(row)}' 이야기의 당사자입니다. 그 이야기가 숫자로 맞는지 이 실적에서 확인합니다.`, ...reportOutcome([row], (item) => item.symbol) });
  }
  // One day's reports in session order — 장 전 before 장 마감 후 (QCOM after the close was listed first). Items sort by
  // the day they print in Korean time (`day`: a timed event's or a known-session report's KST day), like weekFrame groups.
  out.sort((a, b) => (a.day || a.date).localeCompare(b.day || b.date) || (a.slot ?? 1) - (b.slot ?? 1));
  // A daily item names its last observation — FRED's ICE spreads post a business day behind the closes.
  if (story.credit?.kind !== 'calm' && story.credit) out.push({ kind: 'daily', date: '', when: '매일', title: `${story.credit.ccc ? 'CCC · ' : ''}하이일드 스프레드 (${dayLabel(story.credit.hy.toDate).split('(')[0]} 관측)`, asOf: story.credit.hy.toDate, why: '약한 등급부터 계속 벌어지면 주가 조정이 신용 경계로 바뀝니다.' });
  if (story.moves.wti && story.moves.wti.pct >= STORY_RULE.oilPct) out.push({ kind: 'daily', date: '', when: '매일', title: `유가 (${dayLabel(story.moves.wti.toDate).split('(')[0]} 종가)`, asOf: story.moves.wti.toDate, why: '더 오르면 물가 경로와 금리 인하 기대가 함께 바뀝니다.' });
  return out.slice(0, WEEK_ITEMS_MAX);
}

/**
 * Which week the list's dated items fall in, from the reader's KST day (Monday-first weeks): '이번 주', '다음 주', or
 * '이번 주·다음 주' when they span both. A Tuesday list of this week's hearings was headed "다음 주 판단을 바꿀 일정".
 */
export function weekWordOf(week, nowMs) {
  const monday = (date) => { const t = Date.parse(`${date}T12:00:00Z`); return t - ((new Date(t).getUTCDay() + 6) % 7) * 86400000; };
  const thisWeek = monday(new Date(nowMs + 9 * 3600000).toISOString().slice(0, 10));
  const offsets = new Set((Array.isArray(week) ? week : []).filter((item) => item.kind !== 'daily' && (item.day || item.date))
    .map((item) => Math.round((monday(item.day || item.date) - thisWeek) / (7 * 86400000))));
  if (!offsets.size) return '이번 주';
  if ([...offsets].every((offset) => offset <= 0)) return '이번 주';
  if ([...offsets].every((offset) => offset >= 2)) return '앞으로';
  if ([...offsets].every((offset) => offset >= 1)) return '다음 주';
  return '이번 주·다음 주';
}

// The week as one sequence: the order the results arrive in, what each kind of result is judged by, and how to move
// through it. Built from the kinds on the list, so a week without a hearing or a rate decision does not mention one.
const RUN_UP_PCT = 3; // a five-session Nasdaq-100 move this large is said to be partly in the price already
export function weekFrame(week, story) {
  // The sequence ahead: a passed item (a result row) is not a step still to come.
  const dated = (Array.isArray(week) ? week : []).filter((item) => item.kind !== 'daily' && item.date && !item.phase);
  if (dated.length < 2) return null;
  const some = (test) => dated.some(test);
  const criteria = [];
  if (some((item) => item.kind === 'event' && item.access)) criteria.push({ label: '청문회', text: `보도 제목이 아니라 발언 원문과 그날 종가.${some((item) => item.access === 'closed') ? ' 비공개 자리의 전언은 공식 발표 전까지 근거로 쓰지 않습니다.' : ''}` });
  if (some((item) => item.kind === 'earnings')) criteria.push({ label: '실적', text: '지난 분기 숫자보다 다음 분기 가이던스, 그리고 발표 뒤 첫 거래일 종가.' });
  if (some((item) => item.kind === 'macro' && !item.fed)) criteria.push({ label: '지표', text: '수치 하나보다 발표 뒤 2년물 금리와 달러가 가는 방향.' });
  if (some((item) => item.fed)) criteria.push({ label: 'FOMC', text: '결정 자체보다 앞으로의 경로 발언과 발표 뒤 금리 반응.' });
  const ndx = story?.moves?.ndx?.pct;
  const priced = !Number.isFinite(ndx) || Math.abs(ndx) < RUN_UP_PCT ? ''
    : ndx > 0 ? ` 나스닥 100이 5거래일 동안 ${RUN_UP_PCT}% 넘게 오른 뒤라 좋은 결과는 일부 값에 들어 있고, 실망에는 더 크게 움직일 수 있습니다.`
      : ` 나스닥 100이 5거래일 동안 ${RUN_UP_PCT}% 넘게 내린 뒤라 나쁜 결과는 일부 값에 들어 있습니다.`;
  // One step per US date, in the list's order: "12/1 하원 비공개 조사 · 마벨 실적 → 12/3 상원 공개 청문회".
  const days = new Map();
  // Grouped by the day the list prints (a timed event's KST day), so the chain and the list name the same date.
  for (const item of dated) { const day = item.day || item.date; days.set(day, [...(days.get(day) || []), item.kind === 'earnings' && item.names ? `${item.names} 실적` : item.title.split(' (')[0]]); }
  return { chain: [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, names]) => `${shortDate(date)} ${names.join(' · ')}`), criteria,
    conduct: `결과가 며칠 간격으로 이어집니다. 결과 전에 비중을 크게 바꾸기보다 각 결과가 종가로 확인된 뒤 나눠서 움직이는 쪽이 맞습니다.${priced}` };
}

/**
 * @param {object} input
 * @param {object[]} input.history history.json rows
 * @param {object} [input.macroHistory] macro-history.json
 * @param {object} [input.briefs] event-briefs.json
 * @param {object} [input.calendar] earnings-calendar.json
 * @param {object} [input.nextEvent] the crossroads' next release ({ id, name, date, when })
 * @param {object} [input.decidingEvent] v59.74: the later release that settles the branches in play, when it differs
 * @param {object[]} [input.events] v59.74: every collected release (crossroads.events)
 * @param {Map} [input.storySymbols] v59.74: symbol → market-day story label
 */
export function buildMarketStory({ history = [], macroHistory = null, briefs = null, calendar = null, nextEvent = null, decidingEvent = null, events = [], storySymbols = null, nowMs = Date.now(), sessions = STORY_SESSIONS, afterHours = null, macroReleases = [] } = {}) {
  const rows = usSessions(history);
  if (rows.length <= sessions) return { available: false };
  const asOf = rows.at(-1).date; const start = sessionPointBack(rows, sessions)?.date;
  if (!start) return { available: false };
  const moves = {};
  for (const [id] of MOVE_ROWS) { const s = leg(history, id, sessions, asOf, nowMs); if (s) moves[id] = s; }
  if (!moves.spx || !moves.ndx) return { available: false };
  const concentration = concentrationOf(moves);
  const rates = ratesOf(macroHistory, history, start, asOf, sessions);
  const credit = creditOf(macroHistory, start, asOf, sessions);
  if (rates?.kind === 'inflation-relief' && credit && credit.kind !== 'calm') rates.kind = 'flight';
  const reported = earningsMovers(briefs, { from: start, to: asOf });
  const direction = Math.sign(moves.ndx.pct);
  const drivers = reported.filter((row) => row.core && !row.korea && Math.abs(row.pct) >= 3 && Math.sign(row.pct) === direction).slice(0, 3);
  const story = { available: true, asOf, start, sessions, concentration, rates, credit, moves };
  story.bars = MOVE_ROWS.filter(([id]) => moves[id]).map(([id, label, group]) => ({ id, label, group, pct: moves[id].pct, asOf: moves[id].toDate }));
  story.bigDay = biggestDay(history, { from: start, to: asOf });
  story.lead = lead({ drivers, rates, asOf, bigDay: story.bigDay });
  story.checks = confirmations({ moves, rates, credit, history, asOf, sessions, nowMs });
  // The table: every index-moving core name, then the four largest other moves of 8% or more.
  story.earnings = [...reported.filter((row) => row.core).slice(0, 8),
    ...reported.filter((row) => !row.core && Math.abs(row.pct) >= 8).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)).slice(0, 4)];
  story.week = weekAhead({ calendar, nextEvent, decidingEvent, events, storySymbols, story, nowMs, macroHistory, briefs, afterHours, macroReleases });
  story.frame = weekFrame(story.week, story);
  story.weekWord = weekWordOf(story.week, nowMs);
  // Where the indexes sit on their charts (index-levels.js) — distance from the high, the 50/200-day lines, the
  // support below and a double top at or through its neck. Not a cross-asset check, so it is its own block.
  const levels = indexLevels(history);
  story.levels = levels.length ? { rows: levels.map((level) => ({ id: level.field, label: level.label, value: levelValue(level).replace(`${level.label} `, '') })), read: levelsRead(levels) } : null;
  return story;
}

// ---- v60.50: the opening read ---------------------------------------------------------------------------
// "부담 우세" counts six indicators; on the 11/20 crash it was the whole explanation. The opening says the fall in parts,
// separately: 주도주 (AI·반도체 and the Nasdaq — how far they fell, and where that ranks), 시장 전체 (S&P 500, Dow, equal
// weight — how much less), 진단 (a rule-decided state word from the gap between the two and from credit, with what would
// flip it). What the price reflects is the AI reading's (PRODUCT.md principle 5), fed openingFactLines(). Every figure is a
// claim (shared/claim.js); a size word ("가장 큰", "이후 가장 깊은") appears only when the record or the long-run tables
// (indices/long-run.js, public-data/index-longrun.json) make it true. '반도체(SOX)' is the Philadelphia Semiconductor index (SOX,
// the long-run table's index; `full` names it in the folds), not the SOXX fund the verdict's leadership axis and the 오늘
// index card read. One Nasdaq on the face: the Nasdaq-100 (the diagnosis's index, and the long-run table's).
//
// The face, in three layers (owner 2026-11-23, "간편하면서 직관적인 문구"): the lede — one plain sentence of stage words and
// the diagnosis in everyday words, at most one number; the bars — each index's fall from its closing high on one scale
// with the 조정 and 약세장 lines; the diagnosis line — the state word, its one reason and what flips it. The record
// sentences are one small line under it; every figure behind them is in the table fold and the AI facts.
export const OPENING_INDEXES = Object.freeze([
  // The label carries the index name, so SOX reads apart from the fund on 기술적 분석's index card (반도체(SOXX)).
  Object.freeze({ id: 'sox', label: '반도체(SOX)', full: '반도체(SOX) 필라델피아 지수', topic: '는', part: 'leaders', longrun: 'sox' }),
  Object.freeze({ id: 'ndx', label: '나스닥 100', topic: '은', part: 'leaders', longrun: 'ndx' }),
  Object.freeze({ id: 'spx', label: 'S&P 500', topic: '은', part: 'broad', longrun: 'spx' }),
  Object.freeze({ id: 'dow', label: '다우', topic: '는', part: 'broad', longrun: null }),
  Object.freeze({ id: 'rsp', label: '동일가중', topic: '은', part: 'broad', longrun: null }),
  Object.freeze({ id: 'kospi', label: '코스피', topic: '는', part: 'korea', longrun: 'kospi' })
]);
export const DIAGNOSIS_WORDS = Object.freeze({ unwind: '쏠림 되돌림', recession: '침체형', stress: '금융 불안형', hold: '판단 보류' });
const OPENING_MOVES = Object.freeze([1, 2, 5]);
const yearOf = (date) => String(date || '').slice(0, 4);
const yearMonth = (date) => `${yearOf(date)}년 ${Number(String(date).slice(5, 7))}월`;

// The largest n-session move of the record so far on its side (a fall or a rise): every earlier window is smaller.
function recordLargest(series, n, value) {
  if (!value || series.length <= n + 1) return false;
  const side = Math.sign(value);
  for (let i = n; i < series.length - 1; i += 1) if ((pctChange(series[i].value, series[i - n].value) ?? 0) * side >= value * side) return false;
  return true;
}
const sideWord = (value) => (value < 0 ? '하락' : '상승');

function longrunRead(longrun, index, horizon, series, date) {
  if (!longrun || !index) return null;
  const read = readIndexLongrun(longrun, { index, horizon, recent: series.map((point) => [point.date, point.value]) });
  // A table newer than the session read (a replay of an earlier day) is not that day's standing.
  return read && read.liveThrough === date ? read : null;
}

/** One index's facts at `through`: 1/2/5-session moves, the fall from its closing high, and its standing. */
function openingRow(history, spec, through, longrun) {
  const market = closeSessionMarket(spec.id) || 'US';
  const series = buildCloseSeries(history, spec.id, { through, market }).filter((point) => readNumber(point.value) !== null && Number(point.value) > 0)
    .map((point) => ({ date: point.date, value: Number(point.value) }));
  if (series.length < 6) return null;
  const last = series.at(-1);
  const moves = {};
  for (const n of OPENING_MOVES) { const back = sessionPointBack(series, n, market); if (back) moves[n] = sessionStep('pct', back.value, last.value); }
  const high = series.reduce((best, point) => (point.value >= best.value ? point : best), series[0]);
  const day = longrunRead(longrun, spec.longrun, 1, series, last.date);
  const week = longrunRead(longrun, spec.longrun, 5, series, last.date);
  const deep = day?.drawdown || null;
  // With the long-run table the high is the running closing high of decades; without it, the record's (history.json).
  // `trough`: the deepest close since that high — a fall that reached a stage stays in it until a new high (no flicker
  // across the line from one session to the next).
  const low = series.filter((point) => point.date >= high.date).reduce((min, point) => Math.min(min, point.value), high.value);
  const fall = deep ? { value: deep.depth, trough: deep.trough.depth, high: deep.high.date, basis: 'fromLongrunHigh' }
    : { value: pctChange(last.value, high.value), trough: pctChange(low, high.value), high: high.date, basis: 'fromRecordHigh' };
  const at = (n) => claim({ subject: spec.id, measure: `change${n}d`, asOf: last.date, figures: [{ value: moves[n], unit: 'pct', basis: `change${n}d`, label: spec.label }] });
  const stage = stageOf(fall.value);
  return {
    ...spec, asOf: last.date, from: series[0].date, prevDate: sessionPointBack(series, 1, market)?.date || null, moves, fall, stage, day, week, deep, episode: episodeOf(series, fall.high),
    record: { day: recordLargest(series, 1, moves[1]), week: recordLargest(series, 5, moves[5]) },
    claims: {
      ...Object.fromEntries(OPENING_MOVES.filter((n) => Number.isFinite(moves[n])).map((n) => [n, at(n)])),
      fall: claim({ subject: spec.id, measure: fall.basis, word: stage?.word || null, asOf: last.date,
        compare: stage ? { threshold: stage.threshold, relation: stage.relation, digits: 0 } : null,
        figures: [{ value: fall.value, unit: 'pct', basis: fall.basis, label: spec.label }] })
    }
  };
}

const fallSaid = (row, asOf) => say('고점({hd}) 대비 {fall}', { hd: shortDateAgainst(row.fall.high, asOf), fall: row.claims.fall });

/**
 * The one standing sentence an index earns, if any — computed, never written by hand. With the long-run table: the fall
 * from the high against past falls as deep (drawdown.since), a one-session fall among the ten largest since the table
 * starts, or a five-session fall larger than any in over a year. Without it: the largest one- or five-session fall of the
 * record (history.json, named with its first date).
 */
function standingSaid(row, { prefer = 'fall', skipDeep = false } = {}) {
  if (!row) return NOTHING;
  const lab = row.label;
  const yearAgo = `${Number(yearOf(row.asOf)) - 1}${row.asOf.slice(4)}`;
  const deepSince = !skipDeep && row.deep?.inRange && row.fall.value < 0
    ? (row.deep.since
      ? say('{lab} 고점 대비 하락은 {when} 저점({then}) 이후 가장 깊습니다.', { lab, when: yearMonth(row.deep.since.trough),
        then: claim({ subject: row.id, measure: 'longrunEpisode', asOf: row.asOf, figures: [{ value: row.deep.since.depth, unit: 'pct', basis: 'episodeDepth', label: lab }] }) })
      : say('{lab} 고점 대비 하락은 {from}년 이후 가장 깊습니다.', { lab, from: yearOf(row.day?.from) }))
    : NOTHING;
  // A one- or five-session rise is placed as a fall is (the 11/23 rebound: 기록 중 가장 큰 하루 상승).
  const weekMove = row.week?.move;
  const weekSince = weekMove?.inTail && (!weekMove.since || weekMove.since.date < yearAgo)
    ? say('{lab} 5거래일 {d5}는 {when} 이후 가장 큰 주간 {w}입니다.', { lab, d5: row.claims[5], w: sideWord(weekMove.pct), when: weekMove.since ? yearMonth(weekMove.since.date) : `${yearOf(row.week.from)}년` })
    : NOTHING;
  const dayMove = row.day?.move;
  const dayRank = dayMove?.inTail && dayMove.rank <= 10
    ? say(dayMove.rank === 1 ? '{lab} 하루 {d1}는 {from}년 이후 가장 큰 하루 {w}입니다.' : '{lab} 하루 {d1}는 {from}년 이후 {rank}번째로 큰 하루 {w}입니다.',
      { lab, d1: row.claims[1], w: sideWord(dayMove.pct), from: yearOf(row.day.from), rank: String(dayMove.rank) })
    : NOTHING;
  const recordDay = !row.day && row.record.day ? say('{lab} 하루 {d1}는 기록({from} 이후) 중 가장 큰 하루 {w}입니다.', { lab, d1: row.claims[1], w: sideWord(row.moves[1]), from: row.from }) : NOTHING;
  const recordWeek = !row.week && row.record.week ? say('{lab} 5거래일 {d5}는 기록({from} 이후) 중 가장 큰 주간 {w}입니다.', { lab, d5: row.claims[5], w: sideWord(row.moves[5]), from: row.from }) : NOTHING;
  const order = prefer === 'week' ? [weekSince, deepSince, dayRank, recordWeek, recordDay] : [deepSince, dayRank, weekSince, recordDay, recordWeek];
  return order.find((piece) => piece.text) || NOTHING;
}

// "반도체 지수(SOX)는 11/20 하루 -10.7%, 고점(6/22) 대비 -42.5%로 약세장입니다." The 2- and 5-session moves are in the table.
/**
 * 시장 상태 › 한국's second line under the run head: where the KOSPI's close stands against its high, one sentence with
 * one figure (the run, the day and the record comparisons are the head's and the raw fold's). NOTHING above the high.
 */
export function koreaPlaceSaid(opening) {
  const row = opening?.rows?.kospi;
  if (!row || !(row.fall?.value < 0) || !row.claims?.fall) return NOTHING;
  // In plain words (12/3: "고점(6/22) 대비 -39.5%로 약세장" → "6/22 고점보다 아직 39.5% 아래, 약세장 안의 반등"): the size with
  // its side, and on a rising session what the stage means for that rise.
  const fall = row.claims.fall;
  const size = claim({ ...fall, figures: fall.figures.map((figure) => ({ ...figure, unit: 'pctSize' })) });
  const rising = Number.isFinite(row.moves?.[1]) && row.moves[1] > 0;
  const slots = { lab: row.label, topic: row.topic, hd: shortDateAgainst(row.fall.high, row.asOf), size, st: fall };
  return row.stage ? say(`{lab}{topic} {hd} 고점보다 아직 {size} 아래라, ${rising ? '{st.word} 안의 반등입니다' : '{st.word}입니다'}.`, slots)
    : say('{lab}{topic} {hd} 고점보다 아직 {size} 아래입니다.', slots);
}

function indexSentence(row, { date = true } = {}) {
  const day = Number.isFinite(row.moves[1]) ? say(date ? '{d} 하루 {m}, ' : '하루 {m}, ', { d: shortDate(row.asOf), m: row.claims[1] }) : NOTHING;
  const slots = { lab: row.label, topic: row.topic, day, fall: fallSaid(row, row.asOf), st: row.claims.fall };
  return row.stage ? say('{lab}{topic} {day}{fall}로 {st.word}입니다.', slots) : say('{lab}{topic} {day}{fall}입니다.', slots);
}

/** The growth lines the 매크로 screen reads (RULES.growth): the Sahm gap and initial claims over their one-year low. */
function growthAt(macroHistory, asOf) {
  const upTo = (id) => seriesOf(macroHistory, id).filter((row) => row.date <= asOf);
  const sahm = sahmGap(upTo('unemployment'));
  const claimsRead = claimsTrend(upTo('initialClaims'));
  const G = RULES.growth;
  return { sahm, claims: claimsRead, weak: (sahm?.value ?? -Infinity) >= G.sahmRecessionAt || (claimsRead?.aboveLow ?? -Infinity) >= G.claimsRiseAbovePct };
}

/**
 * The diagnosis — one rule, in this order: 금융 불안형 when the high-yield spread is at or over the credit axis's stress line;
 * 침체형 when the growth lines turned (Sahm, claims) and the fall is broad (the Nasdaq-100 / equal-weight gap under
 * unwindGapPp, or under broadBelowPct of members over their 50-day line); 쏠림 되돌림 when the Nasdaq-100 fell at least
 * unwindGapPp more than the equal weight; 판단 보류 otherwise. Nothing is diagnosed ('none') until one of the two has closed
 * correctionPct below its high since that high (the fall stays diagnosed until a new high). `fast`: the spread widened the credit axis's five-session line (the "아직은" caveat).
 */
export function diagnoseFall({ ndx, rsp, credit = null, growth = null, breadth50 = null }) {
  const S = RULES.story, C = RULES.credit;
  if (!ndx || !rsp) return null;
  const gap = rsp.fall.value - ndx.fall.value;
  const base = { gap, credit, growth, breadth50, fast: !!credit && Number.isFinite(credit.hy5) && credit.hy5 >= C.widen5dBp };
  if (Math.min(ndx.fall.trough ?? ndx.fall.value, rsp.fall.trough ?? rsp.fall.value) > -S.correctionPct) return { ...base, state: 'none' };
  const broad = gap < S.unwindGapPp || (Number.isFinite(breadth50) && breadth50 < S.broadBelowPct);
  const state = credit && credit.hyBp >= C.stressAtBp ? 'stress' : growth?.weak && broad ? 'recession' : gap >= S.unwindGapPp ? 'unwind' : 'hold';
  return { ...base, state, word: DIAGNOSIS_WORDS[state] };
}

// The spread level against the credit axis's stress line; `speed` adds its five-session change (printed only then).
function hyClaim(j, { speed = false } = {}) {
  const C = RULES.credit;
  return claim({ subject: 'hy', measure: 'level', asOf: j.date, compare: { threshold: C.stressAtBp, relation: j.hyBp >= C.stressAtBp ? 'atLeast' : 'below' },
    figures: [{ value: j.hyBp, unit: 'spread', basis: 'level', label: '신용 스프레드' }, ...(speed && Number.isFinite(j.hy5) ? [{ value: j.hy5, unit: 'bp', basis: 'change5d', label: hyWindowName(j, 5) }] : [])] });
}

// ---- the lede ------------------------------------------------------------------------------------------------------------
const SEVERITY = Object.freeze({ 'pre-correction': 0, correction: 1, 'bear-edge': 2, bear: 3 });
const severity = (row) => SEVERITY[row.stage?.word || 'pre-correction'];
// The diagnosis in everyday words (the lede); the state word itself is the diagnosis line's.
const DIAGNOSIS_PLAIN = Object.freeze({ unwind: '쏠림이 되돌려지는 하락입니다', recession: '경기 침체 우려가 반영되는 하락입니다',
  stress: '신용 시장이 흔들리는 하락입니다', hold: '어떤 하락인지는 판단을 미룹니다' });

/** The stage claim an index's fall earns, 조정 전 included, under the name the lede prints ('시장 전체' is the S&P 500). */
function stageClaim(row, label = row.label) {
  const stage = row.stage || { word: 'pre-correction', threshold: -RULES.story.correctionPct, relation: 'above' };
  return claim({ subject: row.id, measure: row.fall.basis, word: stage.word, asOf: row.asOf, compare: { threshold: stage.threshold, relation: stage.relation, digits: 0 },
    figures: [{ value: row.fall.value, unit: 'pct', basis: row.fall.basis, label }] });
}

// The lede's one number: the deepest staged leader's fall as a size ("고점에서 43% 내린"), or — when the long-run table
// places that fall — the since instead ("2022년 10월 이후 가장 깊은 하락으로"). Never both.
const depthClaim = (row) => { const basis = `${row.fall.basis}Depth`; return claim({ subject: row.id, measure: basis, asOf: row.asOf, figures: [{ value: -row.fall.value, unit: 'share', basis, label: row.label }] }); };
function carrierSaid(row) {
  if (row.deep?.inRange && row.fall.value < 0) return say('{when} 이후 가장 깊은 하락으로 ', { when: row.deep.since ? yearMonth(row.deep.since.trough) : `${yearOf(row.day?.from)}년` });
  return say('고점에서 {depth} 내린 ', { depth: depthClaim(row) });
}

/**
 * "반도체는 고점에서 43% 내린 약세장이고 나스닥 100은 약세장 문턱입니다. 시장 전체는 조정에 그쳐, 쏠림이 되돌려지는 하락입니다."
 * Leaders' stages, then the S&P 500's stage against theirs (그쳐: less; 도: the same; 가: deeper), then the diagnosis in
 * everyday words; with no diagnosis the stages alone.
 */
function ledeSaid(leaders, spx, d) {
  const staged = leaders.filter((row) => row.stage);
  const carrier = staged.length ? staged.reduce((a, b) => (b.fall.value < a.fall.value ? b : a)) : null;
  const stagePiece = (row) => say('{lead}{st.word}', { lead: row === carrier ? carrierSaid(row) : row.stage ? '' : '아직 ', st: stageClaim(row) });
  const [a, b] = leaders;
  const first = b
    ? say('{a}{ta} {pa}이고 {b}{tb} {pb}입니다.', { a: a.label, ta: a.topic, pa: stagePiece(a), b: b.label, tb: severity(a) === severity(b) ? '도' : b.topic, pb: stagePiece(b) })
    : say('{a}{ta} {pa}입니다.', { a: a.label, ta: a.topic, pa: stagePiece(a) });
  if (!spx) return first;
  const top = Math.max(...leaders.map(severity));
  const slots = { st: stageClaim(spx, '시장 전체'), p: severity(spx) < top ? '는' : severity(spx) === top ? '도' : '가', yet: spx.stage ? '' : '아직 ' };
  if (!d || d.state === 'none') return sayJoin([first, say('시장 전체{p} {yet}{st.word}입니다.', slots)], ' ');
  const plain = DIAGNOSIS_PLAIN[d.state];
  const second = severity(spx) < top
    ? say(spx.stage ? '시장 전체는 {st.word}에 그쳐, {plain}.' : '시장 전체는 {st.word}에 머물러, {plain}.', { ...slots, plain })
    : say('시장 전체{p} {st.word}이고, {plain}.', { ...slots, plain });
  return sayJoin([first, second], ' ');
}

// ---- the rebound (rebound.js decides the state; these say it) ------------------------------------------------------------
const levelClaim = (row, measure, value) => claim({ subject: row.id, measure, asOf: row.asOf, figures: [{ value, unit: 'level', digits: 0, basis: measure, label: row.label }] });
// A line's distance from the close, signed: "종가 대비 +1.6%" is a line 1.6% over the close.
// The distance from the last close to a line in plain words: "지금보다 8.5% 아래" (the size; the word carries the side).
const gapClaim = (row, measure, line) => {
  const value = (line / row.episode.close - 1) * 100;
  return say(`지금보다 {g} ${value < 0 ? '아래' : '위'}`, { g: claim({ subject: row.id, measure, asOf: row.asOf, figures: [{ value, unit: 'pctSize', basis: measure, label: row.label }] }) });
};
const hasLines = (...rows) => rows.every((row) => row?.episode?.ma50 != null && row.episode.ma200 != null);

/**
 * 반등 시도: "반도체는 하루 14% 반등했지만 고점 대비로는 아직 34% 아래, 약세장입니다. S&P 500과 나스닥 100이 모두 200일선
 * 아래라 추세 전환은 아직 확인 전입니다." — the deepest staged leader's bounce off its own low (하루 when that low is the
 * session before) and its fall, then the two centre indexes against their 200-day lines. 추세 회복: one sentence.
 */
function reboundLedeSaid(leaders, { spx, ndx }, rebound, ladder = null) {
  // The deepest staged leader that rebounded as far as the rule's own line, else the Nasdaq-100 (the index the rule reads).
  const staged = leaders.filter((row) => row.stage && row.episode?.bounce >= RULES.story.reboundPct);
  const carrier = staged.length ? staged.reduce((a, b) => (b.fall.value < a.fall.value ? b : a)) : ndx;
  const e = carrier.episode;
  // The bounce day itself says 하루; every later session counts from the dated low ("저점(11/20)에서 15% 올라왔지만").
  const slots = { lab: carrier.label, topic: carrier.topic, d: shortDate(e.low.date), depth: depthClaim(carrier),
    up: claim({ subject: carrier.id, measure: 'fromEpisodeLow', asOf: carrier.asOf, figures: [{ value: e.bounce, unit: 'share', basis: 'fromEpisodeLow', label: carrier.label }] }),
    st: carrier.stage ? say(', {s.word}', { s: stageClaim(carrier) }) : NOTHING };
  if (rebound.state === 'recovered') {
    const both = [spx, ndx].every((row) => row.episode.close > row.episode.ma50);
    return say(both ? '{lab}{topic} 저점({d})에서 {up} 올라 고점 대비 {depth} 아래까지 왔고, S&P 500과 나스닥 100은 50일선과 200일선을 모두 되찾았습니다.'
      : '{lab}{topic} 저점({d})에서 {up} 올라 고점 대비 {depth} 아래까지 왔고, S&P 500과 나스닥 100은 200일선 위를 지키고 있습니다.', slots);
  }
  const first = say(e.low.date === carrier.prevDate ? '{lab}{topic} 하루 {up} 반등했지만 고점 대비로는 아직 {depth} 아래{st}입니다.'
    : '{lab}{topic} 저점({d})에서 {up} 올라왔지만 고점 대비로는 아직 {depth} 아래{st}입니다.', slots);
  if (!hasLines(spx, ndx)) return first;
  // A session on which the Nasdaq-100 or the S&P 500 crossed one of its lines says their whole ladder (rebound-track.js):
  // "나스닥 100: 20일선 회복(12/1), 50일선·200일선 아래; S&P 500: 20일선·50일선·200일선 위."
  if (['ndx', 'spx'].some((id) => ladder?.crossedOn?.includes(id))) {
    const ladderRows = ['ndx', 'spx'].map((id) => ladder.rows.find((row) => row.id === id)).filter(Boolean);
    return sayJoin([first, say('{list}. 추세 전환은 아직 확인 전입니다.', { list: sayJoin(ladderRows.map((row) => say('{lab}: {l}', { lab: row.label, l: row.linesSaid })), '; ') })], ' ');
  }
  const under = [spx, ndx].filter((row) => row.episode.close <= row.episode.ma200);
  const second = under.length === 2 ? say('S&P 500과 나스닥 100이 모두 200일선 아래라 추세 전환은 아직 확인 전입니다.')
    : under.length === 1 ? say('{a}{ta} 200일선 위지만 {b}{tb} 아래라 추세 전환은 아직 확인 전입니다.', { a: (under[0] === spx ? ndx : spx).label, ta: (under[0] === spx ? ndx : spx).topic, b: under[0].label, tb: under[0].topic })
      : say('S&P 500과 나스닥 100이 200일선 위지만 50일선 아래라 추세 전환은 아직 확인 전입니다.');
  return sayJoin([first, second], ' ');
}

/**
 * The follow-through day once it has happened after the low ("11/27 바닥 확인일이 나왔습니다."), as the rally-attempt read
 * counts it (rally-attempt.js, on the Composite's closes and volume as the screener producer stores them; history.json has
 * no index volume, so it is not counted on the Nasdaq-100). Not a condition row: a fact of the state.
 */
function followThroughSaid(rebound, history, asOf) {
  const rally = rebound.state === 'failed' ? null : rallyAttemptRead(history, { through: asOf });
  if (rally?.phase !== 'confirmed' || !(rally.ftdDate >= rebound.low.date)) return NOTHING;
  // A signal whose gain has been given back is said with that, not as a standing confirmation (rally-attempt.js `eroded`).
  return rally.eroded
    ? say(`{d} ${FOLLOW_THROUGH_WORDS.index} ${FOLLOW_THROUGH_WORDS.name}가 나왔지만, {on} 종가가 신호 전날 종가 아래로 내려와 그 뒤 오른 폭을 모두 내줬습니다.`, { d: shortDate(rally.ftdDate), on: shortDate(rally.erodedOn) })
    : say(`{d} ${FOLLOW_THROUGH_WORDS.index} ${FOLLOW_THROUGH_WORDS.name}가 나왔습니다.`, { d: shortDate(rally.ftdDate) });
}

/**
 * The face's rebound paragraph (its label the state word), on 오늘 and 시장 상태 alike: the conditions — the low that
 * withdraws the read and the 200-day levels (their distances are 시장 상태's row) — then the stance. A failed rebound
 * says the stance alone: it already names the broken low.
 */
function reboundLineSaid(rebound, { spx, ndx }, ftd, stance) {
  if (rebound.state === 'failed') return stance;
  const slots = { lab: ndx.label, d: shortDate(rebound.low.date), low: levelClaim(ndx, 'episodeLow', rebound.low.value) };
  const lines = hasLines(spx, ndx) ? say('200일선은 S&P 500 {s}, 나스닥 100 {n}입니다.', { s: levelClaim(spx, 'ma200', spx.episode.ma200), n: levelClaim(ndx, 'ma200', ndx.episode.ma200) }) : NOTHING;
  const fail = rebound.state === 'recovered' ? NOTHING : say('{lab}이 {d} 종가({low}) 아래로 마감하면 반등 실패입니다.', slots);
  return sayJoin([ftd, fail, lines, stance], ' ');
}

/**
 * The rebound's rows for 시장 상태's 다음에 확인할 가격 조건, which its owner (market-read.js priceChecks) puts ahead of
 * the axes' checks: the low with its distance, then the 200- and 50-day lines.
 */
function reboundChecks(rebound, { spx, ndx }) {
  const low = levelClaim(ndx, rebound.state === 'failed' ? 'reboundFrom' : 'episodeLow', rebound.low.value);
  const lowGap = gapClaim(ndx, rebound.state === 'failed' ? 'toReboundFrom' : 'toEpisodeLow', rebound.low.value);
  const out = [rebound.state === 'failed'
    ? say('{lab}이 {d} 종가 {low} 위로 되돌아오는지({g})', { lab: ndx.label, d: shortDate(rebound.low.date), low, g: lowGap })
    : say('{lab}이 {d} 종가 {low} 위를 지키는지({g}) — 아래로 마감하면 반등 실패', { lab: ndx.label, d: shortDate(rebound.low.date), low, g: lowGap })];
  if (hasLines(spx, ndx)) {
    // One row per index: the table marks each index's 200-day line on its own, so a row naming both "위로 마감하는지" sat
    // beside a table showing S&P 500 already above (12/3). An index above keeps it, one below has to close above it; the
    // 50-day step rides on the last row (the list shows three rows: the low and the two lines).
    [spx, ndx].forEach((row, i) => {
      const slots = { lab: withSubjectParticle(row.label), x: levelClaim(row, 'ma200', row.episode.ma200), g: gapClaim(row, 'toMa200', row.episode.ma200) };
      const tail = i === 1 && rebound.state !== 'recovered' ? ' — 두 지수가 50일선까지 되찾으면 추세 회복' : '';
      out.push(row.episode.close > row.episode.ma200
        ? say(`{lab} 200일선({x}) 위를 지키는지({g})${tail || ' — 아래로 마감하면 다시 판단'}`, slots)
        : say(`{lab} 200일선({x}) 위로 마감하는지({g})${tail}`, slots));
    });
  }
  return { said: out, texts: out.map((piece) => piece.text) };
}

/**
 * Under the record line on a rebound: how often one-session rises this large came inside a fall, from the long-run tables
 * (long-run.js risesInFalls; nothing without them, or when their tail is cut above the line).
 */
function riseFrequencySaid(longrun, ndx) {
  const read = longrun ? risesInFalls(longrun, ndx.longrun, RULES.story.reboundPct) : null;
  if (!read?.total) return NOTHING;
  const count = (value, basis) => claim({ subject: `longrun:${ndx.id}`, measure: basis, asOf: read.through, figures: [{ value, unit: 'count', basis, label: ndx.label }] });
  return say('{from}년 이후 {lab}이 하루 {min} 이상 오른 날 {n} 가운데 {m}가 고점에서 {dd} 넘게 내린 하락 구간 안이었습니다.', {
    from: read.from.slice(0, 4), lab: ndx.label, n: count(read.total, 'risesOver'), m: count(read.inside, 'risesInFalls'),
    min: claim({ subject: 'story-rule', measure: 'reboundPct', asOf: read.through, figures: [{ value: read.minPct, unit: 'share', basis: 'reboundPct', label: '하루' }] }),
    dd: claim({ subject: 'longrun-rule', measure: 'drawdownMinPct', asOf: read.through, figures: [{ value: LONGRUN_DEFINITION.drawdownMinPct, unit: 'share', basis: 'drawdownMinPct', label: '고점에서' }] }) });
}

// ---- the diagnosis line --------------------------------------------------------------------------------------------------
/**
 * "나스닥 100이 고점 대비로 동일가중보다 12.7%p 더 내렸고 신용 스프레드는 352bp(11/19), 5거래일 +32bp로 빠르게 확대 중. 450bp를 넘으면
 * 금융 불안형." — the state word is the line's label; one reason, the spread (its speed only when it widened the credit
 * axis's five-session line), and one flip condition.
 */
function diagnosisLineSaid(d, { ndx, asOf, breadth = null }) {
  if (!d || d.state === 'none') return NOTHING;
  const S = RULES.story;
  const gap = claim({ subject: 'leader-gap', measure: 'gapPp', asOf, compare: { threshold: S.unwindGapPp, relation: d.gap >= S.unwindGapPp ? 'atLeast' : 'below', digits: 0 },
    figures: [{ value: d.gap, unit: 'pp', basis: 'gapPp', label: ndx.label }] });
  const hy = d.credit ? hyClaim(d.credit, { speed: d.fast }) : null;
  const slots = { gap, hy, lab: ndx.label,
    at: hy && d.credit.date !== asOf ? say('({d})', { d: shortDate(d.credit.date) }) : NOTHING,
    fast: hy?.figures[1] ? say(', {hy.1.label} {hy.1}로 빠르게 확대 중', { hy }) : NOTHING };
  const spread = hy ? say('{hy.label}는 {hy}{at}{fast}', slots) : NOTHING;
  if (d.state === 'stress') return say('{hy.label}가 {hy}{at}로 금융 불안 기준({hy.threshold}) 위{fast}. {hy.threshold} 아래로 돌아오면 다시 판단.', slots);
  if (d.state === 'unwind') {
    const why = hy ? say('{lab}이 고점 대비로 동일가중보다 {gap} 더 내렸고 {spread}.', { ...slots, spread }) : say('{lab}이 고점 대비로 동일가중보다 {gap} 더 내렸습니다.', slots);
    return sayJoin([why, hy ? say('{hy.threshold}를 넘으면 금융 불안형.', slots) : say('격차가 {gap.threshold} 아래로 줄면 다시 판단.', slots)], ' ');
  }
  if (d.state === 'recession') {
    const sahm = d.growth?.sahm && d.growth.sahm.value >= RULES.growth.sahmRecessionAt ? d.growth.sahm : null;
    const job = sahm ? say('실업률 3개월 평균이 1년 저점보다 {s} 높습니다.', { s: claim({ subject: 'unemployment', measure: 'sahm', asOf: sahm.date, figures: [{ value: sahm.value, unit: 'pp', basis: 'sahm', label: '실업률' }] }) })
      : say('실업수당 청구가 1년 저점보다 {c} 많습니다.', { c: claim({ subject: 'initialClaims', measure: 'aboveLow', asOf: d.growth.claims.date, figures: [{ value: d.growth.claims.aboveLow, unit: 'pct', basis: 'aboveLow', label: '실업수당 청구' }] }) });
    const wide = d.gap < S.unwindGapPp || !breadth ? say('동일가중도 {lab}만큼 내렸고(격차 {gap})', slots)
      : say('50일선 위 종목이 {b}{b.word}이고', { b: claim({ subject: 'breadth50', measure: 'above50', asOf, word: 'only-below', compare: { threshold: S.broadBelowPct, relation: 'below' }, figures: [{ value: breadth, unit: 'share', basis: 'above50', label: '50일선 위 종목' }] }) });
    return sayJoin([say('{wide} ', { wide }), job, hy ? say(' {spread}, {hy.threshold}를 넘으면 금융 불안형.', { ...slots, spread }) : NOTHING], '');
  }
  return sayJoin([say('{lab}과 동일가중의 격차가 {gap}로 작고 고용에 침체 신호가 없습니다.', slots),
    hy && d.fast ? say(' {spread}.', { ...slots, spread }) : NOTHING, say(' 격차가 {gap.threshold}를 넘으면 쏠림 되돌림.', slots)], '');
}

/** The bars' model: each index's fall from its closing high on one scale, with the 조정 and 약세장 lines. */
const BAR_INDEXES = Object.freeze(['sox', 'ndx', 'spx', 'dow', 'rsp']);
function barsOf(rows) {
  return fallFrame(BAR_INDEXES.filter((id) => rows[id]).map((id) => {
    const row = rows[id];
    return { id, label: row.label, part: row.part, value: row.fall.value, high: row.fall.high, valueText: say('{f}', { f: row.claims.fall }).text,
      stage: row.stage ? say('{f.word}', { f: row.claims.fall }).text : null };
  }));
}

// ---- v60.50 기술적 분석: this fall among the index's past falls (the long-run tables only) ---------------------------------
const STANDING_INDEXES = Object.freeze(['ndx', 'spx', 'sox', 'kospi']);
/**
 * "나스닥 100의 이번 하락은 1985년 이후 고점에서 10% 이상 내린 35번 가운데 12번째로 깊습니다. 약세장 기준(-20%)까지 0.2%p
 * 남았습니다." — one line per index whose fall from its running closing high is in the long-run tables' episode range,
 * and its episodes: this one, then the past ones at least as deep (newest first, `limit`). Nothing without the tables.
 */
export function fallStandings(opening, { limit = 5 } = {}) {
  if (!opening?.available || !opening.longrun) return [];
  const S = RULES.story;
  return STANDING_INDEXES.map((id) => opening.rows[id]).filter((row) => row?.deep?.inRange && row.day).map((row) => {
    const deep = row.deep;
    const rank = deep.comparable.length + 1, total = deep.past + 1;
    const lab = row.full || row.label;
    const min = claim({ subject: row.id, measure: 'episodeMin', asOf: row.asOf, figures: [{ value: LONGRUN_DEFINITION.drawdownMinPct, unit: 'share', basis: 'episodeMin', label: '고점에서' }] });
    const place = rank === 1 ? say('가장 깊습니다.') : say('{rank}번째로 깊습니다.', { rank: String(rank) });
    const lead = say('{lab}의 이번 하락은 {from}년 이후 {min.label} {min} 이상 내린 {total}번 가운데 {place}',{ lab, from: yearOf(row.day.from), min, total: String(total), place });
    const edge = row.stage?.word === 'bear-edge'
      ? say(' {line.label}({line})까지 {gap} 남았습니다.', {
        line: claim({ subject: 'story-rule', measure: 'bearPct', asOf: row.asOf, figures: [{ value: -S.bearPct, unit: 'pct', digits: 0, basis: 'bearPct', label: '약세장 기준' }] }),
        gap: claim({ subject: row.id, measure: 'toBearPp', asOf: row.asOf, figures: [{ value: row.fall.value + S.bearPct, unit: 'pp', basis: 'toBearPp', label: '약세장 기준' }] }) })
      : NOTHING;
    const episode = (e, current = false) => ({ peak: e.peak, trough: e.trough, depth: e.depth, sessions: e.sessions, regained: e.regained || null, current });
    const episodes = [episode({ peak: deep.high.date, trough: deep.trough.date, depth: deep.depth, sessions: deep.sessions }, true), ...deep.comparable.slice(0, limit).map((e) => episode(e))];
    // The strip: each episode's fall on the opening's bar frame, named by its high's month (this one: 이번), its sessions
    // from the high to the low in the small slot.
    const bars = fallFrame(episodes.map((e) => ({ id: e.current ? 'current' : e.peak, label: e.current ? '이번' : say('{m} 고점', { m: yearMonth(e.peak) }).text, part: e.current ? 'leaders' : 'broad', value: e.depth,
      valueText: say('{d}', { d: claim({ subject: row.id, measure: e.current ? 'fromLongrunHigh' : 'episodeDepth', asOf: row.asOf, figures: [{ value: e.depth, unit: 'pct', basis: 'episodeDepth', label: lab }] }) }).text,
      stage: Number.isFinite(e.sessions) ? say('{n}거래일', { n: String(e.sessions) }).text : null })));
    return { id: row.id, label: lab, asOf: row.asOf, rank, total, said: sayJoin([lead, edge], ''), episodes, bars };
  });
}

/**
 * The opening read at the S&P 500's last session close (or `through`).
 * @param {{history?: object[], macroHistory?: object|null, longrun?: object|null, through?: string|null, regime?: object|null, events?: object[]}} input
 *   `regime`: the 시장 상태 regime (interpretation.regime) whose axis states the cross-market rows take, read only when it is
 *   of the same session; `events`: the collected release calendar (interpretation.events) the rates row names the next
 *   inflation release from; `day`: market-day.json (the session's gathered moves, catalysts and divergences); `flows`: the
 *   KOSPI investor flows (kr-investor-flows.js buildKrInvestorFlowView), read only on a large KOSPI session's line.
 * @returns {{available: boolean, asOf?: string, rows?: object, lines?: Array<{id:string, label:string, said:{text:string, claims:object[]}}>,
 *   bars?: {bars: object[], scale: number, marks: object[]}, diagnosis?: object|null, rebound?: object|null, korea?: object, table?: object[], standings?: object[], longrun?: boolean, cross?: object[]}}
 *   `catalysts`: the ledger's headlines linked to this session (day/day-cause.js; their line sits under the session line);
 *   `divergences`: the session's cross-asset divergences (day/day-cause.js; AI facts only).
 *   `lines`: the face's text — the session lines, on a rebound the confirmation head (its tally) and one 'cross' line per
 *   check (rebound-quality.js reboundCheckLines), the lede, the diagnosis line (its label the state word), the rebound's
 *   conditions line (its label the rebound word; it ends with the stance), the one small record line. `cross`: the
 *   other markets' state rows (cross-market.js) the AI facts and the briefing's fine print read.
 *   `rebound.checks.texts`: 시장 상태's rows for 다음에 확인할 가격 조건; `rebound.stance`: what each stance costs in this state
 *   (the face's paragraph and the guide); `rebound.quality`: whether other markets confirm it from its low (rebound-quality.js;
 *   its tally heads the confirmation lines). `track`: the rebound session by session
 *   since its low (rebound-track.js; null without a rebound).
 */
export function buildMarketOpening(input = {}) {
  const read = openingAt(input);
  if (read.available || input.through) return read;
  // A provider can hold an index at its previous close for hours after the bell (2026-11-30: the S&P 500 had its close at
  // 21:41Z, the Nasdaq 100 and SOX were still carried forward at 23:21Z, and the face had no opening at all). The opening
  // is then read at the session before, under that session's date, without the inputs that belong to the newer session.
  const prior = usSessions(input.history || []).at(-2)?.date;
  if (!prior) return read;
  const held = openingAt({ ...input, through: prior, day: null, afterHours: null, briefs: null, regularMoves: null, regime: null, earnings: null });
  return held.available ? { ...held, pendingSession: usSessions(input.history).at(-1).date } : read;
}

function openingAt({ history = [], macroHistory = null, longrun = null, through = null, day = null, afterHours = null, briefs = null, regularMoves = null, regime = null, events = [], earnings = null, flows = null, path = null, themes = [] } = {}) {
  const asOf = through || usSessions(history).at(-1)?.date || null;
  if (!asOf) return { available: false };
  const rows = {};
  for (const spec of OPENING_INDEXES) {
    const row = openingRow(history, spec, spec.part === 'korea' ? null : asOf, longrun);
    if (row && (spec.part === 'korea' || row.asOf === asOf)) rows[spec.id] = row;
  }
  if (!rows.ndx || !rows.spx) return { available: false };
  const judged = macroHistory ? creditJudgement(macroHistory, asOf) : null;
  const breadthPoint = buildCloseSeries(history, 'breadth50', { through: asOf }).at(-1);
  const breadth = breadthPoint?.date === asOf ? readNumber(breadthPoint.value) : null;
  const diagnosis = diagnoseFall({ ndx: rows.ndx, rsp: rows.rsp, credit: judged && Number.isFinite(judged.hyBp) ? judged : null,
    growth: macroHistory ? growthAt(macroHistory, asOf) : null, breadth50: breadth });
  const leaders = [rows.sox, rows.ndx].filter(Boolean);
  // Inside a fall the rebound read (rebound.js) leads on a rebound; a failed one keeps the fall's lede.
  const rebound = reboundOf(rows);
  // Each tracked index on its 20-, 50- and 200-day lines since the low, with its up-streak (rebound-track.js): the tracker's
  // row set, the AI facts, and the lede's second sentence on a session that crossed a line.
  const trackSpecs = OPENING_INDEXES.filter((spec) => REBOUND_TRACK_INDEXES.includes(spec.id));
  const ladder = rebound ? reboundLadderOf({ history, rows, low: rebound.low, asOf, indexes: trackSpecs }) : null;
  const reboundLede = rebound && rebound.state !== 'failed' ? reboundLedeSaid(leaders, rows, rebound, ladder) : NOTHING;
  const lede = reboundLede.text ? reboundLede : ledeSaid(leaders, rows.spx, diagnosis);
  const ledeSince = leaders.find((row) => row.deep?.inRange && lede.text.includes(' 이후 가장 깊은 하락으로'));
  // The small record line: at most one standing per group, never the since the lede already carries.
  const leaderRecord = leaders.map((row) => standingSaid(row, { skipDeep: row === ledeSince })).find((piece) => piece.text) || NOTHING;
  // On a rebound the record line ends with how often rises this large came inside a fall (long-run tables only).
  const frequency = rebound && rebound.state !== 'failed' ? riseFrequencySaid(longrun, rows.ndx) : NOTHING;
  const records = sayJoin([leaderRecord, standingSaid(rows.spx, { prefer: 'week' }), frequency], ' ');
  if (rebound) Object.assign(rebound, { checks: reboundChecks(rebound, rows), stance: reboundStanceSaid(rebound), quality: reboundQualityOf(rebound, { history, macroHistory, through: asOf, day }) });
  // The latest session first (session-read.js), then where the fall stands.
  // The head moves to a session once the S&P 500 and the Nasdaq 100 hold it (page-close.js headClose); a SOX close still
  // carried from the session before is named as not yet in, never read as this session's (2026-12-04 09:16 KST).
  const semisPending = !rows.sox && buildCloseSeries(history, 'sox', { through: asOf }).length > 0;
  const session = sessionReadOf({ rows, asOf, rebound, day, afterHours, briefs, regularMoves, advanceRatio: sessionAdvanceRatio(history, asOf), semisPending });
  // Whether the markets beside the index confirm the session, after it and before the fall's standing. On a rebound its
  // tally heads the rows (each row carries its own check's mark), so the confirmation is said in one place.
  const quality = rebound?.quality || null;
  const cross = crossMarketRows({ history, macroHistory, regime, events, asOf, quality });
  const ftd = rebound ? followThroughSaid(rebound, history, asOf) : NOTHING;
  const ftdEroded = !!rebound && rebound.state !== 'failed' && !!rallyAttemptRead(history, { through: asOf })?.eroded;
  // The rebound followed session by session since its low (시장 상태 prints it; 기술적 분석 and 오늘 link there with its head).
  const track = reboundTrackOf({ history, rows, rebound, asOf, ftd, ftdEroded, indexes: trackSpecs, ladder });
  // Under the diagnosis: whether the earnings the price rests on moved (the interpretation's index-earnings stage).
  // The headlines the ledger linked to this session's moves, under the session line; the divergences go to the AI facts.
  const catalysts = sessionCatalysts(day, asOf);
  const divergences = sessionDivergences(day, asOf);
  const earningsRead = earningsReadOf({ earnings, spx: rows.spx, diagnosis, fallSaid: (row) => fallSaid(row, asOf) });
  // Which theme groups led the equal-weight reference and which trailed, over fixed windows (rotation-read.js), from the
  // ledger's per-stock returns; the since-the-low window only on a live rebound.
  const rotation = day?.sessions?.us === asOf ? rotationReadOf({ themes, recent: day?.recent || null, asOf, low: rebound && rebound.state !== 'failed' ? rebound.low?.date : null }) : null;
  // The software-displacement story is a cause candidate only where a collected headline of the ledger states it.
  if (rotation) rotation.narrative = narrativeOf((Array.isArray(day?.facts) ? day.facts : []).filter((fact) => fact?.kind === 'headline').flatMap((fact) => [fact.title, fact.titleKo]));
  const lines = [
    { id: 'session', label: '', said: session?.said || NOTHING },
    // The session's 5-minute path (session-path.js, read where the page fetched the bars), only for this session.
    { id: 'path', label: path?.asOf === asOf ? path.label : '', said: path?.asOf === asOf && path.said?.text ? path.said : NOTHING },
    { id: 'catalysts', label: DAY_READ_WORDS.catalysts.label, said: catalysts.said },
    { id: 'gathered', label: session?.gathered?.label || '', said: session?.gathered?.said || NOTHING },
    { id: 'rotation', label: rotation?.word ? ROTATION_LABEL : '', said: rotationLineSaid(rotation) },
    { id: 'rotation-rebound', label: '', said: rotationReboundSaid(rotation, rebound) },
    { id: 'spread', label: session?.spread?.label || '', said: session?.spread?.said || NOTHING },
    { id: 'split', label: session?.split?.label || '', said: session?.split?.said || NOTHING },
    { id: 'after-hours', label: session?.afterHours?.label || '', said: session?.afterHours?.said || NOTHING },
    // On a rebound, whether each other market confirms it from its low (with the regime of this session, as the state rows);
    // the states those markets carry are 시장 상태's rows.
    { id: 'cross-head', label: cross.length && quality ? quality.word : '', said: cross.length && quality ? quality.said : NOTHING },
    ...(cross.length ? reboundCheckLines(quality) : []).map((line) => ({ id: 'cross', ...line })),
    { id: 'lede', label: '', said: lede },
    { id: 'diagnosis', label: diagnosis && diagnosis.state !== 'none' ? diagnosis.word : '', said: diagnosisLineSaid(diagnosis, { ndx: rows.ndx, asOf, breadth }) },
    { id: 'earnings', label: earningsRead?.word || '', said: earningsRead?.said || NOTHING },
    { id: 'watch', label: rebound?.word || '', said: rebound ? reboundLineSaid(rebound, rows, ftd, rebound.stance) : NOTHING },
    { id: 'records', label: '', said: records }
  ].filter((line) => line.said.text);
  const korea = rows.kospi ? sayJoin([indexSentence(rows.kospi), standingSaid(rows.kospi),
    koreaBigMoveSaid({ history, flows, kr: { date: rows.kospi.asOf, move: rows.kospi.moves[1] } })], ' ') : NOTHING;
  // Every standing an index earns (the face shows at most one per group; the AI facts carry all of them).
  const standings = ['sox', 'ndx', 'spx', 'dow', 'rsp'].map((id) => standingSaid(rows[id], { prefer: id === 'spx' ? 'week' : 'fall' })).filter((piece) => piece.text);
  // The full grid for the raw-table fold and the AI facts: every index's 1/2/5-session moves and fall from the high.
  const table = OPENING_INDEXES.filter((spec) => rows[spec.id]).map((spec) => {
    const row = rows[spec.id];
    const cells = OPENING_MOVES.filter((n) => row.claims[n]).map((n) => say(n === 1 ? '하루 {m}' : '{n}거래일 {m}', { n: String(n), m: row.claims[n] }));
    return { id: spec.id, part: spec.part, said: say('{lab}, {d}: {cells}, {fall}', { lab: spec.full || row.label, d: shortDate(row.asOf), cells: sayJoin(cells, ', '), fall: fallSaid(row, row.asOf) }) };
  });
  return { available: true, asOf, rows, lines, bars: barsOf(rows), diagnosis, rebound, session, catalysts: catalysts.items, divergences, cross, track, earnings: earningsRead, korea, table, standings, rotation, longrun: !!longrun };
}

/**
 * The opening as typed facts for an AI reading or the chat (the text the screens print, and the rule word). `kind` is the
 * part of the market's story a fact belongs to, said here where the line is written so no reader regroups it by wording:
 * what (what happened, each market its own close), cause (the chain the screens state), confirm (the other markets),
 * rebound (the rebound read), korea, open (not yet confirmed). The chat's 흐름 block groups by it (market-flow.js).
 */
export const OPENING_FACT_KINDS = Object.freeze(['what', 'rotation', 'cause', 'confirm', 'rebound', 'korea', 'open']);
export function openingFacts(opening) {
  if (!opening?.available) return [];
  const d = opening.diagnosis;
  const said = (id) => opening.lines.find((line) => line.id === id)?.said.text || '';
  const reboundRule = say('나스닥 100 종가, 저점 대비 {p} 규칙', { p: claim({ subject: 'story-rule', measure: 'reboundPct', asOf: opening.asOf,
    figures: [{ value: RULES.story.reboundPct, unit: 'pct', digits: 0, basis: 'reboundPct', label: '반등 기준' }] }) });
  const fact = (kind, text) => (text ? { kind, text } : null);
  return [
    fact('what', said('session') ? `최근 세션: ${said('session')}` : ''),
    fact('what', said('path') ? `최근 세션 장중 흐름(ETF 5분봉): ${said('path')}` : ''),
    fact('cause', said('catalysts') ? `${DAY_READ_WORDS.catalysts.fact}: ${said('catalysts')}` : ''),
    ...(opening.divergences || []).map((row) => fact('confirm', `${DAY_READ_WORDS.divergence.fact}: ${row.said.text}`)),
    fact('rebound', opening.track ? `반등 추적: ${opening.track.said.text}` : ''),
    fact('what', said('gathered') ? `최근 세션에 ${opening.session.gathered.label}: ${said('gathered')}` : ''),
    fact('rebound', said('spread') ? `반등 저점 뒤 갈린 곳: ${said('spread')}` : ''),
    // Which theme groups led and trailed the equal-weight reference by window, with membership and the cause boundary.
    ...rotationFacts(opening.rotation, { narrative: opening.rotation?.narrative || null }).map((text) => fact('rotation', text)),
    fact('rotation', said('rotation-rebound') ? `반등과 강약 순위: ${said('rotation-rebound')}` : ''),
    fact('what', said('split') ? `최근 세션 S&P 500 업종별 기여: ${said('split')}` : ''),
    fact('what', said('after-hours') ? `최근 세션 ${opening.session.afterHours.label}(시간외 잠정값): ${said('after-hours')}` : ''),
    // The cross-market rows: the state word is rule-decided (the 시장 상태 axis, the dollar leg), the clause a fixed word.
    ...(opening.cross || []).flatMap((row) => [
      fact('confirm', `다른 시장 ${row.label}(상태어는 규칙으로 정함, 바꾸지 말 것): ${row.word} — ${row.said.text}${row.since ? ` · 반등 저점 뒤 ${row.since.mark}` : ''} — 지금 뜻: ${row.meaning}`),
      fact('confirm', row.path ? `다른 시장 금리 경로(2년물로 어림한 값이라 기간·위험 프리미엄이 섞임, 인상·인하 횟수 아님): ${row.path.word} — ${row.path.said.text} — 지금 뜻: ${row.path.meaning}` : ''),
      fact('confirm', row.path?.breakdown?.text ? `금리 차 변화의 두 요인 — ${row.path.breakdown.text}` : ''),
      fact('confirm', row.next ? `다른 시장 금리 다음 확인(수집된 발표 일정): ${row.next.said.text}` : '')
    ]),
    fact('cause', said('lede') ? `요약: ${said('lede')}` : ''),
    fact('cause', said('diagnosis') ? `진단: ${d.word} — ${said('diagnosis')}` : ''),
    fact('cause', d && d.state !== 'none' ? `진단 상태어(규칙으로 정함, 바꾸지 말 것): ${d.word}` : ''),
    // Revision counts trail the price, so the packet says what they are before the model reads them as a forecast.
    fact('cause', opening.earnings ? `이익 대 주가(S&P 500 구성 종목의 4주 추정치 수정 건수, 주가보다 늦게 움직임; 상태어는 규칙으로 정함): ${opening.earnings.word} — ${opening.earnings.said.text}` : ''),
    // The rebound state, its line and its conditions (not the follow-through day: it is counted on the Composite):
    // each line names the index and rule, so the model cannot merge it with the Composite's 반등 확인 신호(FTD).
    fact('rebound', said('watch') ? `반등(${reboundRule.text}): ${opening.rebound.word} — ${said('watch')}` : ''),
    fact('rebound', opening.rebound ? `반등 상태어(나스닥 100 규칙으로 정함, 바꾸지 말 것): ${opening.rebound.word}` : ''),
    // The lines (simple 20/50/200-session means of closes; the date is the session after the low that last crossed it) and
    // the up-streaks, the tracker's row set.
    fact('rebound', opening.track?.ladder ? `반등 추적 이동평균선·연속 상승(20·50·200일 단순 평균, 종가 기준, 괄호 날짜는 저점 뒤 마지막으로 선을 넘은 세션): ${opening.track.ladder.said.text}. ${opening.track.ladder.read.text}` : ''),
    ...(opening.rebound?.checks?.said || []).map((piece) => fact('open', `반등 가격 조건(나스닥 100·S&P 500): ${piece.text}`)),
    fact('rebound', opening.rebound ? `반등 대응(조건부, 지시 아님): ${opening.rebound.stance.text}` : ''),
    // The same cross-market checks the face prints under the rebound (rebound-quality.js); the word is rule-decided.
    fact('confirm', opening.rebound?.quality ? `반등의 다른 시장 확인(저점과 최근 종가를 같은 거래일끼리 비교, 원인 단정 아님): ${opening.rebound.quality.word} — ${opening.rebound.quality.said.text}` : ''),
    ...(opening.rebound?.quality?.items || []).map((piece) => fact('confirm', `반등의 다른 시장 항목: ${piece.text}`)),
    fact('what', opening.korea?.text ? `한국: ${opening.korea.text}` : ''),
    ...opening.standings.map((piece) => fact('what', `기록 비교: ${piece.text}`)),
    ...opening.table.map((row) => fact('what', `지수 낙폭: ${row.said.text}`))
  ].filter(Boolean);
}

/** The opening's fact lines as text (openingFacts without the kinds), for the AI reading and the investigation. */
export function openingFactLines(opening) {
  return openingFacts(opening).map((item) => item.text);
}
