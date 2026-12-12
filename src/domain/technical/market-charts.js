// v59.64 (owner 2026-11-03: "기술적 분석에서는 차트 분석으로 지수와 대표 핵심 종목들 분석해주고, 설명해주고"): the 기술적
// 분석 screen's readings. Indexes are read from the published closes (history.json, one close per session); core stocks
// from the screener's derived fields. Every word is a rule over those numbers — the trend from where the close sits
// against its 50- and 200-day averages and which way the 50-day is going, momentum from the 14-day RSI (Wilder),
// support and resistance from swing points (a close that is the lowest/highest of five sessions on each side), the
// double top and the six-month support from index-levels.js. Breadth enters only where it changes the reading of a
// trend (owner: "시장 폭만 본다고 해서 의미가 없듯이"). No target, entry or stop is ever named.
import { usThenKorea } from '../market/session/session-time.js';
import { readNumber, signedText } from '../shared/number.js';
import { readRowNumber } from '../../data/contracts/screener.js';
import { sessionCloses, indexLevel } from '../market/indices/index-levels.js';
import { trendOfBars } from './trend-state.js';
import { TREND_PHASE_LABELS, bufferedTrend, trendKey } from './bands.js';
import { rallyAttemptRead, leaderConfirmation, RALLY_INDEX_LABEL } from '../market/regime/rally-attempt.js';
import { FOLLOW_THROUGH_WORDS } from '../content/rebound-words.js';
import { RULES } from '../rules/thresholds.js';
import { rsiWilder, fromYearHigh, weeklyCloses, weinsteinStage, extremeWord } from './definitions.js';
import { analyzeChart } from './chart-analysis.js';
import { verdictTone } from './verdict-tone.js';
import { buildChartScenarios } from './chart-scenarios.js';
import { INDEX_READ_WORDS, CONFIRM_INDEXES, movingAverage, swingPointsOf, standingSwings, indexBoundary, bounceRead, volumeCells, crashDayEvents, crossConfirmation } from './index-read.js';
import { stampDay } from '../shared/session-date.js';
import { closeSessionMarket } from '../market/session/close-series.js';
import { shortDate, shortDate as md, shortDateAgainst } from '../content/date-labels.js';
import { withTopicParticle } from '../content/korean-particle.js';
import { MOVER_BY_SYMBOL } from '../briefing/market-movers.js';

// [field, label, the fund whose daily bars the card draws]. The Korean indexes have no fund here; their cards draw the
// published closes.
// DESIGN §3 names (content/display-names.js): an index by its index name, the semiconductor fund's closes by its symbol.
export const CHART_INDEXES = Object.freeze([['ndx', '나스닥 100', 'QQQ'], ['spx', 'S&P 500', 'SPY'], ['soxx', 'SOXX(ETF)', 'SOXX'], ['rut', '러셀 2000', 'IWM'], ['kospi', '코스피', null], ['kosdaq', '코스닥', null]]);
// The index cards say the words the stock table under them, the 종목 page and the stock
// chart say for the same position (bands.js classifyTrend). '단기 조정' and '하락 속 반등' were this screen's own words for
// what every other screen calls 장기 추세 속 조정 and 장기 추세 아래 반등.
export const TREND_WORDS = Object.freeze({ up: '상승 추세', pullback: '장기 추세 속 조정', breakdown: TREND_PHASE_LABELS.breakdown, rebound: '장기 추세 아래 반등', recovery: TREND_PHASE_LABELS.recovery, down: '하락 추세', unknown: '판단 보류' });

const signed = (value, digits = 1) => signedText(value, digits, '%');
const num = (value) => Math.round(value).toLocaleString('en-US');

export { movingAverage, swingPointsOf };

/** Wilder's 14-day RSI on closes.the shared definition (definitions.rsiWilder) — one RSI on every screen. */
export function rsiOf(closes, period = 14) {
  return rsiWilder((closes || []).map((row) => row.value), period);
}

/** A card's tone from its trend: the classifier's own verdict tone (favorable / neutral / burden, verdict-tone.js). */
// v59.71 (owner 11/07 '가격 움직임과 거래량이 가장 근본'): what the volume said, from the history the producers already
// keep — the S&P 500's distribution days (a close down 0.2% or more on more volume than the session before, last 25
// sessions) and the Nasdaq Composite's rally attempt / follow-through day (a 1.25%+ gain on rising volume). Only the
// indexes whose daily volume the producers read carry a line; the others say nothing rather than guess.
export function indexVolumeRead(history, field) {
  if (field === 'spx') {
    for (let i = (history?.length || 0) - 1; i >= 0; i -= 1) {
      const count = readNumber(history[i]?.distributionDays);
      if (count === null) continue;
      const heavy = count >= RULES.leadership.distributionDaysAt;
      return { date: history[i].date, count, text: `거래량: 최근 25거래일 거래량 실린 하락(분배일) ${count}회${heavy ? ' — 매도 압력이 쌓인 편' : ''}` };
    }
    return null;
  }
  if (field === 'ndx') {
    const rally = rallyAttemptRead(history);
    return rally ? { phase: rally.phase, text: `거래량: ${FOLLOW_THROUGH_WORDS.label} ${rally.state}` } : null;
  }
  return null;
}

/**
 * A year of completed daily closes: the last 252, their highest and lowest close, the 200-day line, and the last close
 * against that line. `fromHigh` is 고점 대비 as everywhere else (definitions.js fromYearHigh, the 52-week intraday high),
 * null below a full year of bars with highs. 기술적 분석's cards (barsChartReading) and the 종목 screen's year line
 * (ticker-year-line.js) read it; null below 60 bars.
 * @returns {null | { series, ma200Series, high, low, close, asOf, fromHigh, ma200, s200 }}
 */
export function yearCloseRead(bars) {
  const valid = (Array.isArray(bars) ? bars : []).filter((bar) => Number.isFinite(bar?.close) && bar.close > 0);
  const closes = valid.map((bar) => ({ date: bar.time, value: bar.close }));
  if (closes.length < 60) return null;
  const ma200Series = closes.length >= 200 ? movingAverage(closes, 200) : [];
  const ma200 = ma200Series.at(-1)?.value ?? null;
  const series = closes.slice(-252);
  const high = series.reduce((best, row) => (row.value > best.value ? row : best));
  const low = series.reduce((best, row) => (row.value < best.value ? row : best));
  const close = series.at(-1).value;
  const fromHigh = fromYearHigh(close, valid.map((bar) => bar.high), valid.map((bar) => bar.low));
  return {
    series, ma200Series: ma200Series.slice(-252), high, low, close, asOf: series.at(-1).date,
    fromHigh: fromHigh?.fullYear ? fromHigh.pct : null, ma200, s200: Number.isFinite(ma200) && ma200 > 0 ? (close / ma200 - 1) * 100 : null
  };
}

/**
 * One index card's reading, from the bars the card draws (owner 2026-11-19: one verdict per index, from the function the
 * stock chart uses). A US card draws its fund's daily OHLC bars, so the trend passes the same ADR buffers the 종목 page and
 * the analysis slot read (trend-state.js trendOfBars); a Korean card, or a US card whose bars did not arrive, draws the
 * published closes, read position-only. `history` adds what only the index itself has — the S&P 500's distribution days
 * and breadth, the Nasdaq's rally attempt, and (on a card drawing the index's own closes) the double top and the six-month
 * low — as numbers in the raw table, never as a sentence. The verdict (lines) is cardVerdict's; `leaders` is
 * the screener's breakout count on its session ({ asOf, breakouts, judged }) the Nasdaq card reads after a follow-through.
 * @param {{ bars: Array<{time:string, close:number, open?:number, high?:number, low?:number, volume?:number}>, field: string,
 *   label: string, symbol?: string|null, positionOnly?: boolean, history?: Array, breadth?: object|null, leaders?: object|null,
 *   money?: (value:number) => string }} input — `money` writes a bar price (a Korean stock in won); dollars by default
 * @returns {null | { field, label, symbol, source, asOf, close, trend, trendWord, tone, rsi, ma50, ma200, s50, s200,
 *   fromHigh, support, resistance, doubleTop, series, ma50Series, ma200Series, facts, numbers, extension, overextension, stage,
 *   scenarios, boundary, volume, bounce, rally, leaders, crash, confirmation, lines }}
 */
export function barsChartReading({ bars, field, label, symbol = null, positionOnly = false, history = [], breadth = null, leaders = null, money: priceText = null } = {}) {
  const list = (Array.isArray(bars) ? bars : []).filter((bar) => Number.isFinite(bar?.close) && bar.close > 0);
  const year = yearCloseRead(list);
  if (!year) return null;
  const closes = list.map((bar) => ({ date: bar.time, value: bar.close }));
  const ma50Series = movingAverage(closes, 50);
  const ma50 = ma50Series.at(-1)?.value ?? null;
  const ma50Before = ma50Series.at(-21)?.value ?? null;
  const { ma200, close, high, fromHigh, s200 } = year;
  const current = trendOfBars(list, { positionOnly });
  const trend = trendKey(current) || 'unknown';
  const trendWord = current?.label || TREND_WORDS.unknown;
  const rsi = rsiOf(closes);
  // The nearest swing high above and swing low below that still stand (index-read.js standingSwings).
  const { highs, lows } = standingSwings(closes);
  const resistance = highs.filter((row) => row.value > close * 1.005).sort((a, b) => a.value - b.value)[0] || null;
  const support = lows.filter((row) => row.value < close * 0.995).sort((a, b) => b.value - a.value)[0] || null;
  const s50 = Number.isFinite(ma50) && ma50 > 0 ? (close / ma50 - 1) * 100 : null;
  // The index's own closes carry its double top and six-month low (index-levels.js); a fund's bars are another price scale.
  const level = positionOnly ? indexLevel(history, field) : null;
  const top = level?.doubleTop || null;
  const money = positionOnly ? num : priceText || ((value) => `$${value.toFixed(2)}`);
  // The index-and-breadth pair is 시장 상태's reading (cross-readings.js): one pair of lines, RULES.breadthCross. Here it is a
  // number and the side of each line it sits on, not a sentence about who carries the index.
  let breadthRow = null;
  if (breadth && Number.isFinite(breadth.above50)) {
    const { broadAbovePct, narrowBelowPct } = RULES.breadthCross;
    const band = breadth.above50 >= broadAbovePct ? `${broadAbovePct}% 이상` : breadth.above50 < narrowBelowPct ? `${narrowBelowPct}% 미만` : `${narrowBelowPct}~${broadAbovePct}%`;
    breadthRow = ['구성 종목 중 50일선 위', `${breadth.above50.toFixed(0)}% (${band})`];
  }
  const facts = [fromHigh == null ? null : `${extremeWord({ basis: 'intraday' })} 대비 ${signed(fromHigh)}`, s50 == null ? null : `50일선 ${signed(s50)}`, s200 == null ? null : `200일선 ${signed(s200)}`].filter(Boolean).join(' · ');
  // The raw table holds what the three lines do not say: the lines' own levels (the boundary's swing, the lower price)
  // are not repeated here.
  const away = (value) => (Number.isFinite(value) ? `${money(value)} (${signed((value / close - 1) * 100)})` : null);
  const verdict = cardVerdict({ list, closes, field, positionOnly, history, leaders, money, away, trendWord, tone: verdictTone(current?.tone), support });
  const numbers = [['종가', money(close)], ['50일선', Number.isFinite(ma50) ? money(ma50) : '—'], ['200일선', Number.isFinite(ma200) ? money(ma200) : '—'],
    [extremeWord({ span: '1년' }), `${money(high.value)} (${md(high.date)})`], ['RSI(14)', rsi === null ? '—' : rsi.toFixed(0)],
    ['50일선 20일 기울기', Number.isFinite(ma50Before) && ma50Before > 0 ? signed((ma50 / ma50Before - 1) * 100) : '—']];
  if (verdict.scenarios?.available) numbers.push(['위 확인 가격', away(verdict.scenarios.resistance) || '—']);
  if (level?.support) numbers.push([extremeWord({ side: 'low', span: '6개월' }), `${num(level.support.value)} (${md(level.support.date)})`]);
  if (top) numbers.push(['쌍봉 목선', `${num(top.neck.value)} (${md(top.first.date)}·${md(top.second.date)} 고점 사이, ${top.state === 'broken' ? '아래로 내려옴' : '근처'})`]);
  if (breadthRow) numbers.push(breadthRow);
  return {
    field, label, symbol, source: positionOnly ? 'closes' : 'bars', asOf: closes.at(-1).date, close, trend, trendWord, tone: verdictTone(current?.tone),
    rsi, ma50, ma200, s50, s200, fromHigh, high, support, resistance, doubleTop: top,
    series: year.series, ma50Series: ma50Series.slice(-252), ma200Series: year.ma200Series,
    facts, numbers, ...verdict
  };
}

export const CARD_LINE_LABELS = Object.freeze({ place: '자리', confirm: '확인', invalid: '무효' });
// The card face's one price line: the close under which the verdict weakens, shown while it is within farPct of the close.
export const CARD_LINE_RULES = Object.freeze({ farPct: 10 });
// A boundary state's verdict tone: a crossing up holds or is being tried; a crossing down, or a failed one, weighs.
const BOUNDARY_TONE = Object.freeze({ attempt: 'favorable', accepted: 'favorable', 'false-break': 'favorable', failed: 'burden', breakdown: 'burden', flipped: 'burden' });
const CROSS_SIDE = Object.freeze({ above: '직전 스윙 고점 위', below: '직전 스윙 저점 아래', inside: INDEX_READ_WORDS.confirmation.inside });

/**
 * The verdict an index card shares with the analysis slot (owner 2026-11-19: one verdict per index, from the function the
 * stock chart uses), in three lines read in one order on every card:
 * - place: the line the close last crossed (indexBoundary) is the head word; without a crossing, the trend word. The trend
 *   word, the 50-day distance in average daily ranges, the 10-day-line bounce and the Nasdaq crash day are its notes.
 * - confirm: the volume (distribution days, up/down-day volume), the 30-week stage, this index's row of the cross-index
 *   confirmation, and on the Nasdaq card the follow-through day and the leaders after it.
 * - invalid: one lower price — the slot's weakness price on a fund's bars, the nearest swing low on closes.
 * Each line is { key, label, head, tone, rows: [label, value][] }; a line with nothing to say is left out. The AI packet
 * (scripts/lib/screen-reading.mjs) reads the same lines in the same order.
 */
function cardVerdict({ list, closes, field, positionOnly, history, leaders, money, away, trendWord, tone, support }) {
  // An index card's 과열 line is the index's (overextension.js); a stock card's is the stock's.
  const analysis = positionOnly ? null : analyzeChart(list, { subject: CHART_INDEXES.some(([key]) => key === field) ? 'index' : 'stock' });
  const usable = analysis?.available ? analysis : null;
  const scenarios = usable ? buildChartScenarios(usable) : null;
  const stage = weinsteinStage(weeklyCloses(list).map((row) => row.close));
  const boundary = indexBoundary(closes);
  const volume = field === 'spx' || (usable && list.some((bar) => bar.volume > 0)) ? volumeCells({ bars: list, pressure: usable?.pressure ?? null, history, field }) : null;
  const bounce = positionOnly ? null : bounceRead(list);
  const rally = field === 'ndx' ? rallyAttemptRead(history) : null;
  const leaderRead = rally ? leaderConfirmation(rally, { history, today: leaders }) : null;
  const crash = field === 'ndx' ? crashDayEvents(sessionCloses(history, 'nasdaq')) : null;
  const confirmation = CONFIRM_INDEXES.some(([key]) => key === field) && history?.length ? crossConfirmation(history) : null;
  const crossRow = confirmation?.state ? confirmation.rows.find((row) => row.field === field) : null;
  const over = usable?.overextension ?? null;
  const line = (key, head, rows, lineTone = 'neutral') => {
    const kept = rows.filter((row) => row && row[1] != null);
    return head || kept.length ? Object.freeze({ key, label: CARD_LINE_LABELS[key], head: head || null, tone: lineTone, rows: Object.freeze(kept) }) : null;
  };
  const place = line('place', boundary?.word || trendWord, [
    boundary ? ['경계선', `${money(boundary.line)}(${md(boundary.lineDate)} 스윙${boundary.role === 'resistance' ? ' 고점' : ' 저점'}), 교차 ${md(boundary.date)}`] : null,
    boundary ? ['이동평균', trendWord] : null,
    ['50일선 대비 변동폭 배수', over ? `${signedText(over.multiple, 1)}배 (${over.word}${over.hot ? `, ${over.hotAt}배 이상` : ''})` : null],
    bounce ? ['10일선 반등', `${bounce.word} ${md(bounce.date)} ${signed(bounce.gainPct)}`] : null,
    crash?.today ? [INDEX_READ_WORDS.crash, `${md(crash.today.date)} ${signed(crash.today.change)}`] : null
  ], boundary ? BOUNDARY_TONE[boundary.state] || 'neutral' : tone);
  const confirm = line('confirm', null, [
    ['분배일 (25거래일)', volume?.distribution ? `${volume.distribution.count}회 (${md(volume.distribution.date)}${volume.distribution.basis === 'index' ? ', 지수 거래량' : ''})` : null],
    ['상승일·하락일 거래량 (20일)', volume?.pressure != null ? `${volume.pressure.toFixed(2)}배 (${volume.tiltWord})` : null],
    ['30주 단계', stage ? `${stage.stage}단계${stage.pullback ? '(30주선 아래 눌림)' : ''}` : null],
    crossRow ? ['지수 상호 확인', `${crossRow.aboveHigh ? CROSS_SIDE.above : crossRow.belowLow ? CROSS_SIDE.below : CROSS_SIDE.inside} (${confirmation.word}, 지수 ${confirmation.rows.length}개)`] : null,
    rally ? [`FTD (${RALLY_INDEX_LABEL})`, `${rally.state}${rally.phase === 'confirmed' && volume?.heavy ? ` — ${INDEX_READ_WORDS.ftdUnderDistribution}` : ''}`] : null,
    // No session record and no screener count is nothing to read: the row stands only on data.
    leaderRead && (leaderRead.state !== 'waiting' || leaderRead.today) ? ['FTD 뒤 주도주 돌파', `${leaderRead.word}${leaderRead.breakouts != null ? ` — ${leaderRead.since}거래일 동안 돌파 ${leaderRead.breakouts}${leaderRead.failed != null ? `, 피벗 아래 복귀 ${leaderRead.failed}` : ''}` : ''}${leaderRead.today ? ` · ${md(leaderRead.today.asOf)} 스크리너 돌파 ${leaderRead.today.breakouts}/${leaderRead.today.judged}` : ''}`] : null
  ]);
  const lower = scenarios?.available ? { value: scenarios.support, basis: '아래 약화 가격' } : support ? { value: support.value, basis: `아래 스윙 저점 (${md(support.date)})` } : null;
  const lowerLine = lower ? line('invalid', away(lower.value), [['기준', lower.basis]], 'burden') : null;
  // A weakening price further than CARD_LINE_RULES.farPct under the close is not the card's line (코스닥 −14.7% read as the
  // next step); it stays a raw-table row (`far`).
  const lowerPct = lower && closes.length ? (lower.value / closes.at(-1).value - 1) * 100 : null;
  const invalid = lowerLine ? Object.freeze({ ...lowerLine, price: money(lower.value), pct: lowerPct, far: Math.abs(lowerPct ?? 0) > CARD_LINE_RULES.farPct }) : null;
  const lines = Object.freeze([place, confirm, invalid].filter(Boolean));
  return { extension: over?.multiple ?? null, overextension: over, stage, scenarios, boundary, volume, bounce, rally, leaders: leaderRead, crash, confirmation: crossRow, lines };
}

/** One index's reading from its published closes (history.json), position-only. */
export function indexChartReading(history, field, label, { breadth = null, leaders = null } = {}) {
  const bars = sessionCloses(history, field).map((row) => ({ time: row.date, close: row.value }));
  const symbol = CHART_INDEXES.find(([key]) => key === field)?.[2] || null;
  return barsChartReading({ bars, field, label, symbol, positionOnly: true, history, breadth, leaders });
}

/** The latest S&P 500 breadth (share of members above their 50/200-day lines) from history.json. */
export function latestBreadth(history) {
  for (let i = (history?.length || 0) - 1; i >= 0; i -= 1) {
    const above50 = readNumber(history[i]?.breadth50); const above200 = readNumber(history[i]?.breadth200);
    if (above50 !== null) return { date: history[i].date, above50, above200 };
  }
  return null;
}

/**
 * The page's close date: the latest completed bar the US index cards draw. The Korean cards close earlier in the day, so
 * during the US session their newer close (11/18) must not date the page while the US cards still draw 11/17; a card on
 * another date says its own. Without a US card, the latest drawn bar.
 */
export function chartsPageBasis(readings) {
  const dates = (list) => list.map((reading) => reading?.asOf).filter(Boolean).sort().at(-1) || null;
  const all = Array.isArray(readings) ? readings : [];
  return dates(all.filter((reading) => closeSessionMarket(reading?.field) === 'US')) || dates(all);
}

/**
 * The close date the 기술적 분석 header names: read from the readings the index cards draw — their own daily bars, which
 * can end a session before or after history.json's closes (the header once read 11/18 over cards drawing 11/17) — and,
 * until a card has settled, from the history closes the cards fall back to.
 */
export function chartsHeaderBasis(drawn, history) {
  return chartsPageBasis(Array.isArray(drawn) && drawn.length ? drawn : indexChartReadings(history || []));
}

export function indexChartReadings(history) {
  const breadth = latestBreadth(history);
  return CHART_INDEXES.map(([field, label]) => indexChartReading(history, field, label, { breadth: field === 'spx' ? breadth : null })).filter(Boolean);
}

// S&P 500 members listed in more than one share class, keyed to one company: a company is one row among the ten.
export const SHARE_CLASS_COMPANY = Object.freeze({ GOOGL: 'Alphabet', GOOG: 'Alphabet', FOXA: 'Fox', FOX: 'Fox', NWSA: 'News Corp', NWS: 'News Corp' });

/** The `count` heaviest S&P 500 weights, one share class per company (the heavier one; the next company fills its place). */
export function topIndexWeights(indexWeights = [], count = 10) {
  const seen = new Set();
  const top = [];
  for (const row of (Array.isArray(indexWeights) ? indexWeights : []).slice().sort((a, b) => (b.weight || 0) - (a.weight || 0))) {
    const sym = String(row?.sym || '').replace('.', '-');
    if (!sym) continue;
    const company = SHARE_CLASS_COMPANY[sym] || sym;
    if (seen.has(company)) continue;
    seen.add(company);
    top.push(sym);
    if (top.length >= count) break;
  }
  return top;
}

/**
 * v60.50 (audit B19): the stock groups' names. The movers are market-day.json's stock moves of their own session (11/20
 * Friday), read on Monday as "오늘 크게 움직인 종목"; the group names that session.
 */
export function stockGroupLabels(day = null) {
  const dates = [...new Set((day?.facts || []).filter((fact) => fact.kind === 'stock-move' && ['lead', 'major'].includes(fact.rank)).map((fact) => String(fact.date || '').slice(0, 10)))]
    .sort().map(shortDate).filter(Boolean);
  return { weight: 'S&P 500 비중 상위', mover: `${dates.length ? dates.join('·') : '최근 거래일'} 크게 움직인 종목` };
}

/**
 * Core stocks: the ten largest S&P 500 weights (one share class per company), then the day's material stock moves
 * (market-day.json, rank lead/major), each read from the screener's own fields. A row the screener has no 50-day distance
 * for is left out.
 */
export function coreStockRows({ screener = null, indexWeights = [], day = null, universe = [] } = {}) {
  // A card reads by the Korean name the other screens use (market-movers.js), else the universe's name.
  const names = new Map((Array.isArray(universe) ? universe : []).map((item) => [item.sym, MOVER_BY_SYMBOL[item.sym]?.nameKo || item.name]));
  const top = topIndexWeights(indexWeights, 10);
  // v59.70 (re-review N7): the same US → Korea order as 오늘's names, no third market.
  const movers = usThenKorea((day?.facts || []).filter((fact) => fact.kind === 'stock-move' && ['lead', 'major'].includes(fact.rank)), (fact) => String(fact.subjects?.[0] || '')).map((fact) => fact.subjects[0]);
  const rows = [];
  const companies = new Set();
  for (const sym of [...top, ...movers]) {
    const company = SHARE_CLASS_COMPANY[sym] || sym;
    if (companies.has(company)) continue;
    companies.add(company);
    const row = screener?.data?.[sym];
    const vs50 = readRowNumber(row, 'pctSma50'); const vs200 = readRowNumber(row, 'pctSma200');
    if (vs50 === null) continue;
    // v59.70 (lens audit, one trend per stock): a stock reads the 종목 page's buffered trend (bands.js, ADR bands and the
    // five-session drop), so the table and the stock page name the same state. The index cards above read the bars they draw
    // (barsChartReading, trend-state.js). NV −8.8% / −1.0% read '추세 이탈' here and '하락 추세' on 종목.
    const buffered = vs200 === null ? null : bufferedTrend(row);
    // '고점 대비' is the 종목·스크리너·테마 field (pctFrom52wHigh, the 52-week intraday high), not the close high.
    const trend = trendKey(buffered) || 'unknown';
    rows.push({ sym, name: names.get(sym) || sym, group: top.includes(sym) ? 'weight' : 'mover', ret1d: readRowNumber(row, 'ret1d'), vs50, vs200,
      fromHigh: readRowNumber(row, 'pctFrom52wHigh'), rsi: readRowNumber(row, 'rsi'), rvol: readRowNumber(row, 'rvol20'), trend, trendWord: buffered?.label || TREND_WORDS.unknown,
      session: stampDay(row?.factorSessionDate) });
  }
  return rows;
}

/**
 * A stock card's close line when its daily bars do not arrive: market-day.json's recent daily returns (`recent.rows[sym]`,
 * dated by `recent.dates[market]`) compounded from 100 at the day before the first. null under five sessions.
 * @returns {null | { series: Array<{date:string, value:number}>, change: number, asOf: string, sessions: number }}
 */
export function recentCloseSeries(recent, sym) {
  const returns = recent?.rows?.[sym];
  const dates = recent?.dates?.[/\.K[SQ]$/i.test(String(sym || '')) ? 'KR' : 'US'];
  if (!Array.isArray(returns) || !Array.isArray(dates) || returns.length !== dates.length) return null;
  let level = 100;
  const series = [];
  returns.forEach((ret, i) => { if (Number.isFinite(ret)) { level *= 1 + ret / 100; series.push({ date: dates[i], value: level }); } });
  if (series.length < 5) return null;
  return { series, change: level - 100, asOf: series.at(-1).date, sessions: series.length };
}

/**
 * The 대표 종목 view's head: how many of the heaviest S&P 500 weights stand under their 50-day line, and which way that
 * leans the index (two figures). '' without the rows.
 */
export function stockGroupSaid(rows) {
  const weights = (Array.isArray(rows) ? rows : []).filter((row) => row?.group === 'weight' && Number.isFinite(row.vs50));
  if (!weights.length) return '';
  const below = weights.filter((row) => row.vs50 < 0).length, total = weights.length;
  if (!below) return '비중 상위 종목이 모두 50일선 위에 있어, 큰 종목이 지수를 받치는 쪽입니다.';
  if (below === total) return '비중 상위 종목이 모두 50일선 아래에 있어, 큰 종목이 지수를 누르는 쪽입니다.';
  const lean = below * 2 > total ? '큰 종목이 지수를 누르는 쪽입니다' : below * 2 < total ? '큰 종목은 대체로 지수를 받치는 쪽입니다' : '큰 종목 안에서도 절반씩 갈립니다';
  // The heaviest drag by name (the two furthest under their 50-day line), so the head says who, not only how many.
  const drag = weights.filter((row) => row.vs50 < 0).sort((a, b) => a.vs50 - b.vs50).slice(0, 2).map((row) => row.sym);
  // The lean is the head's conclusion; the count and the names are the sentence after it.
  return `${lean}. 비중 상위 종목 ${total}개 중 ${below}개가 50일선 아래이고, 지수를 가장 크게 끄는 쪽은 ${drag.join('·')}입니다.`;
}

// The fall and rebound tie sentences live with the story words (the home face reads them without this engine).
export { fallDepthSaid, reboundTieSaid } from '../market/story/fall-rebound-said.js';

/**
 * One stock card's line before its chart: which side of its 50-day line the close sits on and what that does to the index
 * (a weight) and to the stock's own trend read. No figure. '' without the distance.
 */
export function stockCardLine(vs50, group = 'weight') {
  if (!Number.isFinite(vs50)) return '';
  // No figure: the distance is the card's raw table and the screener table; the line says what the side means for the
  // index (a weight) and for the stock's own trend read, which the stock's screen owns (the card links there).
  const under = vs50 < 0;
  if (group === 'weight') return under ? '50일선 아래라 지수를 끄는 쪽이고, 50일선을 되찾기 전까지 이 종목의 추세는 약한 쪽입니다.' : '50일선 위라 지수를 받치고, 이 종목의 추세도 살아 있는 쪽입니다.';
  return under ? '50일선 아래라, 이 움직임이 추세를 바꾸려면 50일선을 되찾아야 합니다.' : '50일선 위라 추세가 살아 있는 쪽입니다.';
}

/**
 * One index card's line before its chart (DESIGN §6.1, a card's reading says what its level means for the verdict): the
 * prior low held or lost, the side of the 50-day line, and the prior high still to clear. At most two figures besides the
 * date. `swing` is this index's crossConfirmation row (index levels, so used only on a card drawing the index's closes);
 * otherwise the card's own nearest swing high and low on the bars it draws. `money` writes a price on the card's scale.
 */
export function cardReadLine(reading, { swing = null, money = num } = {}) {
  if (!reading) return '';
  const own = reading.source === 'closes' && swing;
  const high = own ? swing.swingHigh : reading.resistance;
  const low = own ? swing.swingLow : reading.support;
  const lost = own ? !!swing.belowLow : ['breakdown', 'flipped'].includes(reading.boundary?.state);
  const over = own ? !!swing.aboveHigh : reading.boundary?.state === 'accepted';
  const s50 = Number.isFinite(reading.s50) ? reading.s50 : null;
  const ma = s50 == null ? '' : `50일선 ${s50 < 0 ? '아래' : '위'}(${signed(s50)})`;
  // A card drawn from bars states its boundary against the line that boundary crossed. The standing swing high and low
  // (reading.resistance, reading.support) are other prices: on 12/7 QQQ at 644.16 read "직전 고점(672.16)을 넘어", the
  // crossed line being a lower, earlier high.
  const crossed = !own && Number.isFinite(reading.boundary?.line) ? reading.boundary : null;
  // A line set in another year carries its year ("2025/12/24 고점"): the crossed high can be a year old.
  const lineRef = reading.asOf || crossed?.date || '';
  const lineDay = !crossed ? '' : lineRef ? shortDateAgainst(crossed.lineDate, lineRef) : md(crossed.lineDate);
  if (crossed && lost) return `${lineDay} 저점(${money(crossed.line)}) 아래로 내려가 하락 쪽에 있습니다 — 이 가격을 되찾아야 판정이 나아집니다.`;
  if (crossed && over) {
    const next = high && Number.isFinite(reading.close) && high.value > reading.close && high.value > crossed.line ? high : null;
    return `${lineDay} 고점(${money(crossed.line)}) 위로 올라와 지키고 있습니다${next ? `. 추세가 돌아서려면 직전 고점(${money(next.value)})도 넘어야 합니다` : ' — 반등이 추세로 바뀌는 자리입니다'}${s50 != null && s50 < 0 ? `. 아직 ${ma}입니다` : ''}.`;
  }
  if (lost && low) return `${md(low.date)} 직전 저점(${money(low.value)}) 아래로 내려가 하락 쪽에 있습니다 — 이 가격을 되찾아야 판정이 나아집니다.`;
  if (over && high) return `직전 고점(${money(high.value)})을 넘어 반등이 추세로 바뀌는 자리입니다${s50 != null && s50 < 0 ? `. 다만 아직 ${ma}입니다` : ''}.`;
  const first = s50 == null ? (low ? `${md(low.date)} 직전 저점을 지키고 있지만` : '')
    : s50 < 0 ? `${low ? `${md(low.date)} 직전 저점을 지키고 있지만 ` : ''}${ma}라` : `${ma}로 올라섰지만`;
  const tail = high ? `직전 고점(${money(high.value)})을 넘어야 추세가 돌아섭니다` : '위로 막는 직전 고점은 없습니다';
  return `${first ? `${first}, ` : ''}${tail}.`;
}

/**
 * the US session the stock table's rows were computed on, when it is behind the page's
 * index close `asOf` (the header read "11/17 종가" over rows of 11/16); null when they match or nothing is dated.
 */
export function stockTableSessionBehind(rows, asOf) {
  const day = String(asOf || '').slice(0, 10);
  const latest = (Array.isArray(rows) ? rows : []).filter((row) => row?.session && !/\.K[SQ]$/i.test(String(row.sym || ''))).map((row) => row.session).sort().at(-1) || null;
  return latest && day && latest < day ? latest : null;
}

// The order the opening line counts the states in, strongest first; a word outside it (a buffered state such as 50일선 부근)
// follows in the order the cards show it.
const TREND_ORDER = Object.freeze(['up', 'up-shaken', 'recovery', 'near50', 'unconfirmed', 'pullback', 'rebound', 'breakdown', 'down']);

/**
 * The one state word an index card shows, with its tone: the 자리 line's head (the line the close last crossed, else the
 * trend word). An index card on closes reads its sentence against the standing swing high (`swingRow`, the index's
 * crossConfirmation row): a crossing up of an older, lower line ("돌파 수용", "돌파 시도") over a close still under that
 * high reads against it (러셀 2000, 12/8), so the head is the trend word. The card (market-candles.js), the count line and
 * the AI packet (scripts/lib/screen-reading.mjs) read this.
 */
export function cardHead(reading, swingRow = null) {
  if (!reading) return null;
  const place = reading.lines?.find((line) => line.key === 'place') || null;
  const against = reading.source === 'closes' && !!swingRow && !swingRow.aboveHigh && ['accepted', 'attempt'].includes(reading.boundary?.state);
  return against || !place?.head ? { word: reading.trendWord, tone: reading.tone } : { word: place.head, tone: place.tone || reading.tone };
}

/** Every word a card head can show: the trend words and the boundary states. */
export const CARD_HEAD_WORDS = Object.freeze([...new Set([...Object.values(TREND_WORDS), ...Object.values(INDEX_READ_WORDS.boundary)])]);

const swingRowOf = (confirmation, field) => (confirmation?.rows || []).find((row) => (row.field || row.id) === field) || null;

/**
 * The cards' state words counted, strongest trend first: { total, counts: [[word, n]], heads: [{ label, word }] }. One count
 * for the face's fallback line and the AI packet, so the reading's count sentence is checked against the words the cards show.
 */
export function cardHeadCounts(readings, confirmation = null) {
  const list = (Array.isArray(readings) ? readings : []).filter(Boolean);
  const heads = list.map((r) => ({ label: r.label, trend: r.trend, word: cardHead(r, swingRowOf(confirmation, r.field)).word }));
  const words = [];
  for (const key of [...TREND_ORDER, ...heads.map((h) => h.trend)]) for (const h of heads) if (h.trend === key && !words.includes(h.word)) words.push(h.word);
  return { total: heads.length, counts: words.map((word) => [word, heads.filter((h) => h.word === word).length]), heads: heads.map(({ label, word }) => ({ label, word })) };
}

/** How many of the cards show each state word, strongest trend first (the AI packet's count line). */
export function chartsConclusion(readings, confirmation = null) {
  const { total, counts } = cardHeadCounts(readings, confirmation);
  return total ? `지수 ${total}개 중 ${counts.map(([word, n]) => `${word} ${n}개`).join(', ')}` : '';
}

// The boundary states in plain words for the lead sentence (the card heads keep INDEX_READ_WORDS; their definitions are
// the method fold's).
const LEAD_BOUNDARY = Object.freeze({ 'false-break': '한때 깨졌던 직전 저점을 되찾았습니다', attempt: '앞선 고점을 넘보고 있습니다', accepted: '앞선 고점 하나를 넘어 지키고 있습니다',
  failed: '앞선 고점을 넘다 밀려났습니다', breakdown: '앞선 저점 아래로 내려갔습니다', flipped: '깨진 앞선 저점 아래에 머물러 있습니다' });
const LEAD_CONFIRM = Object.freeze({ up: '지수들이 함께 직전 고점을 넘어 상승이 확인됐습니다.', down: '지수들이 함께 직전 저점을 깨 하락이 확인됐습니다.',
  split: '지수끼리 방향이 갈려 추세는 아직 확인 전입니다.', inside: '어느 지수도 직전 고점을 넘지 못해 추세는 아직 확인 전입니다.' });
// The market verdict (시장 상태's overall label) and what would change it, read from the charts' side.
const LEAD_VERDICT = Object.freeze({ '부담 우세': '직전 고점을 넘는 지수가 나와야 바뀝니다', '다소 부담': '직전 고점을 넘는 지수가 나와야 바뀝니다',
  '혼조': '직전 고점이나 저점을 먼저 넘는 쪽이 정합니다', '다소 양호': '직전 저점이 깨지면 바뀝니다', '양호 우세': '직전 저점이 깨지면 바뀝니다' });

/**
 * The 지수 view's lead: the cross-index confirmation (the head), then what the US index cards agree on — the line each last
 * crossed, grouped, the biggest group first — then the market verdict (`overall`, 시장 상태's label) with what would
 * change it from the charts' side. No figure: the cards carry them.
 */
export function chartsLeadLine(readings, confirmation, overall = null) {
  const us = (Array.isArray(readings) ? readings : []).filter((r) => r && closeSessionMarket(r.field) === 'US');
  const asOf = chartsPageBasis(us);
  const groups = new Map();
  for (const r of us) if (r.asOf === asOf && LEAD_BOUNDARY[r.boundary?.state]) groups.set(r.boundary.state, [...(groups.get(r.boundary.state) || []), r.label]);
  const [state, names] = [...groups.entries()].sort((a, b) => b[1].length - a[1].length)[0] || [];
  const tail = confirmation?.state ? LEAD_CONFIRM[confirmation.state] : '';
  if (!asOf || (!state && !tail)) return '';
  // The cross-index confirmation is the head's conclusion; the line the cards last crossed is the sentence after it.
  const crossed = state ? ` ${withTopicParticle(names.join('·'))} ${LEAD_BOUNDARY[state]}.` : '';
  const verdict = LEAD_VERDICT[overall] ? ` 시장 판정은 '${overall}'이고, ${LEAD_VERDICT[overall]}.` : '';
  return `${md(asOf)} 종가로 ${tail || '추세 확인은 카드별로 다릅니다.'}${crossed}${laggardSaid(us.filter((r) => r.asOf === asOf))}${verdict}`;
}

/**
 * The lead's why: the US index furthest under its 50-day line when it sits at least twice as far as the next one — the
 * index pressing the rest (SOXX 12/2: -13.2% against -5.1% at most). No figure; '' when no index stands out.
 */
function laggardSaid(readings) {
  const placed = readings.filter((r) => Number.isFinite(r.s50));
  const below = placed.filter((r) => r.s50 < 0).sort((a, b) => a.s50 - b.s50);
  const next = below.length ? placed.filter((r) => r !== below[0]).sort((a, b) => a.s50 - b.s50)[0] : null;
  if (below.length && (!next || below[0].s50 <= next.s50 * 2 || next.s50 >= 0)) return ` ${withTopicParticle(below[0].label)} 50일선 아래로 가장 멀리 밀려 있어, 지수를 누르는 쪽입니다.`;
  // No single index stands out: the side of the 50-day line the cards share is the why (12/11: all three under it, the
  // head said only that no swing high was passed).
  if (placed.length < 2) return '';
  if (below.length === placed.length) return ` 지수 ${placed.length}개가 모두 50일선 아래라, 50일선이 반등을 누르는 쪽입니다.`;
  if (!below.length) return ` 지수 ${placed.length}개가 모두 50일선 위라, 50일선이 아래를 받치는 쪽입니다.`;
  return ` 50일선 위 지수 ${placed.length - below.length}개, 아래 ${below.length}개로 갈려 한쪽으로 끌어가는 지수는 없습니다.`;
}

/**
 * The screen's opening line: the cross-confirmation state (index-read.js crossConfirmation) and which indexes stand past
 * their prior swing high or low; the weakest index is a cell of the table under it, not a second sentence.
 */
export function confirmationLine(confirmation) {
  if (!confirmation?.state) return '';
  const side = (names, word) => (names.length ? `${word} ${names.join('·')}` : null);
  const sides = [side(confirmation.above, '직전 스윙 고점 위'), side(confirmation.below, '직전 스윙 저점 아래')].filter(Boolean);
  return `지수 상호 확인: ${confirmation.word}${sides.length ? ` — ${sides.join(' / ')}` : ''} (${shortDate(confirmation.asOf)} 종가, 지수 ${confirmation.rows.length}개)`;
}
