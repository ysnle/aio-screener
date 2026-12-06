// ADR-0003 S4 (C's open item): the chat's technical block quotes the 차트 screen's own reading. It used to download a
// second OHLCV series (fetchOHLCVWithFallback, 260 bars) and recompute RSI, MACD, the moving-average stack, a "Stage",
// VCP, Fibonacci, a volume profile, divergences and an extension heat through the legacy technical snapshot, each
// with its own labels (e.g. '50일선 이탈(추세 훼손)', '상단 재진입(소진주의)'), so the AI could name the bars the chart
// draws differently from the chart. Now: the same completed daily bars (src/data/daily-chart-bars.js: the chart's
// bars, with an index's, rate's, currency's, commodity's or coin's close settled to the close the screens show), the same
// analysis (analyzeChart, buildChartLayers) and the same words (chart-read.js chartFactSheet). This module only
// formats; it judges nothing.
import { analyzeChart, benchmarkFieldFor, STOCK_PATTERN_EVIDENCE } from '../../domain/technical/chart-analysis.js';
import { buildCloseSeries } from '../../domain/briefing/market-read.js';
import { buildChartLayers, BASE_MA } from '../../domain/technical/chart-layers.js';
import { chartFactSheet, bandedRsi, priceVsAverage } from '../../domain/technical/chart-read.js';
import { chartLevelMap, levelMapView, rangeWithDates, setupCoachRead } from '../../domain/technical/chart-coach-read.js';
import { entryTiming } from '../../domain/screener/entry-timing.js';
import { deriveScreenerSetupProfile } from '../../domain/screener/setup-profile.js';
import { rsiWilder } from '../../domain/technical/definitions.js';
import { PATTERN_LEVEL_KINDS } from '../../domain/technical/price-levels.js';
import { chartSubjectOf, subjectReads } from '../../domain/technical/chart-subject.js';
import { formatScreenerPrice } from '../../domain/instruments/listing-market.js';
import { marketInstrument, priceUnitOf } from '../../domain/instruments/market-instruments.js';
import { signedText, readNumber } from '../../domain/shared/number.js';
import { isIsoDay } from '../../domain/shared/session-date.js';
import { readRowNumber } from '../../data/contracts/screener.js';
import { loadCompletedDailyBars } from '../../data/daily-chart-bars.js';
import { closeBasisLine } from '../../data/settled-daily-bars.js';
import { krDayChangeOn } from '../../data/quote-basis.js';
import { EARNINGS_CALENDAR, EVENT_BRIEFS } from '../../data/artifact-registry.js';
import { latestReportDay } from '../../domain/entity/stock-report-tie.js';
import { refreshSharedArtifact, sharedArtifactState } from '../../data/shared-artifacts.js';
import { readMarketRegime } from '../../data/selectors/interpretation.js';
import { stockLensReading } from '../../data/selectors/stock-lens.js';
import { requestFiscalHistory } from '../../data/sec-fiscal-history.js';
import { buildEarningsSchedule } from '../../domain/fundamental/analysis-read.js';
import { screenRowFor } from './stock-trend-line.js';

const MAX_SYMBOLS = 3;
const LOAD_TIMEOUT_MS = 6000;
const isKrSymbol = (symbol) => /\.(KS|KQ)$/i.test(symbol) || symbol === '^KS11' || symbol === '^KQ11';
const isAbort = (error) => error && (error.name === 'AbortError' || error.code === 'ABORTED');

export const TECHNICAL_BLOCK_HELD = '기술 데이터 수신 대기';

function heldBlock(symbol) {
  return `━━ [${symbol} 기술적 데이터] ━━\n차트 화면과 같은 일봉을 받지 못해 기술 지표를 계산하지 않았다. 추측 금지, "${TECHNICAL_BLOCK_HELD}"로 답하라.`;
}

/**
 * RSI as one number: the screener row's value only when its session is the chart's last bar (then it is the number the
 * 종목 page shows), else the chart's own RSI on the same bars — the block's header promises the chart's completed bars.
 */
function statedRsi(symbol, bars, row) {
  const rowRsi = row ? readRowNumber(row, 'rsi', 'display') : null;
  const rowSession = row && isIsoDay(String(row.factorSessionDate || '').slice(0, 10)) ? String(row.factorSessionDate).slice(0, 10) : null;
  const useRow = rowRsi != null && rowSession != null && rowSession === bars.at(-1)?.time;
  const reading = bandedRsi(useRow ? rowRsi : rsiWilder(bars.map((bar) => bar.close)));
  if (!reading) return null;
  const basis = useRow ? `${rowSession} 종가, 스크리너 값` : `${bars.at(-1).time} 종가, 차트 일봉`;
  return `RSI(14) ${reading.value.toFixed(1)} (${basis}) ${reading.word}`;
}

/** The day change: a KRX listing only against the verified previous KRX close, otherwise the chart's last two bars. */
function dayChangeText({ symbol, analysis, krDayChange }) {
  if (isKrSymbol(symbol)) {
    const kr = typeof krDayChange === 'function' ? krDayChange(symbol, analysis.asOf, analysis.last.close) : null;
    if (!kr) return '전일 대비 미확인 — 직전 거래소 종가를 검증하지 못함, 등락률을 만들지 말 것';
    return `${signedText(kr.pct, 2)}%, ${kr.basis === 'screener-reconciled-session-change' ? `${analysis.asOf} 거래소 종가 기준 1일 변화` : `거래소 종가 기준 직전 ${kr.basisDate} 대비`}`;
  }
  return analysis.dayChangePct != null ? `${signedText(analysis.dayChangePct, 2)}%` : '전일 대비 미확인';
}

/**
 * The 차트 screen's analysis, base layers and level map for one symbol's completed bars, built the way the screen builds
 * them (the same comparison index, the same chartLevelMap), so every level the chat prints is one the screen draws.
 */
export function symbolChartRead({ symbol, bars, history = [] }) {
  // The chart's comparison index (S&P 500, KOSPI or KOSDAQ closes from the app's history), so relative strength matches.
  // The same comparison as the screen's (benchmarkFieldFor): none for a rate, currency, commodity, coin or the S&P 500
  // itself, the S&P 500 for another index. The subject is the chart's own (chart-subject.js), so the chat and the screen
  // read one kind for a symbol.
  const field = benchmarkFieldFor(symbol);
  const analysis = analyzeChart(bars || [], { benchmark: field ? buildCloseSeries(history || [], field) : [], benchmarkLabel: field === 'kosdaq' ? 'KOSDAQ' : field === 'kospi' ? 'KOSPI' : 'S&P 500', subject: chartSubjectOf(symbol) });
  if (!analysis.available) return { analysis };
  const levels = chartLevelMap(analysis);
  return { analysis, layers: buildChartLayers(analysis.bars), levels, view: levelMapView(symbol, levels), range: rangeWithDates(analysis) };
}

const distance = (level, close) => (level > 0 && close > 0 ? (level / close - 1) * 100 : null);
const LEVEL_MA = [20, 50, 200];

/**
 * Levels as prices, dated by the completed bar: the 20/50/200-day lines with the close's distance, the 52-week range
 * with the session of each end, the latest confirmed swing low and high, the average daily range, the nearest mapped
 * levels, and how far the close is from the prices where the chart's reading changes.
 */
export function levelLines({ read, price, short = false, instrument = false }) {
  const { analysis, layers, levels, view, range } = read || {};
  if (!analysis?.available) return [];
  const close = analysis.last.close;
  const pctText = (value) => (value == null ? '' : `${signedText(value, 1)}%`);
  const adrText = (pct) => (pct != null && levels?.adrPct > 0 ? `ADR ${(Math.abs(pct) / levels.adrPct).toFixed(1)}배` : '');
  const lines = [];
  const ma = LEVEL_MA.map((period) => [period, readNumber(layers?.ma?.[period]?.at(-1))]).filter(([, value]) => value != null);
  if (ma.length) lines.push(`• 가격 레벨(${analysis.asOf} 종가 ${price(close)} 기준): ${ma.map(([period, value]) => `${period}일선 ${price(value)}(종가가 ${pctText(priceVsAverage(close, value)?.pct)})`).join(', ')}`);
  const ends = [];
  if (range?.high) ends.push(`고점 ${price(range.high.price)}${range.high.time ? ` (${range.high.time})` : ''}, 종가에서 ${pctText(distance(range.high.price, close))}`);
  if (range?.low) ends.push(`저점 ${price(range.low.price)}${range.low.time ? ` (${range.low.time})` : ''}, 종가에서 ${pctText(distance(range.low.price, close))}`);
  if (ends.length) lines.push(`• ${range.label} 범위(장중): ${ends.join(' / ')}`);
  const swing = [];
  if (view?.swingLowBelow) swing.push(`직전 스윙 저점 ${price(view.swingLowBelow.price)} (${view.swingLowBelow.time}, ${pctText(distance(view.swingLowBelow.price, close))})`);
  if (view?.swingHighAbove) swing.push(`종가 위 직전 스윙 고점 ${price(view.swingHighAbove.price)} (${view.swingHighAbove.time}, ${pctText(distance(view.swingHighAbove.price, close))})`);
  if (swing.length) lines.push(`• 스윙 지점(좌우 ${levels.rules.swingSpan}봉으로 확정, 레벨 지도와 같은 규칙): ${swing.join(' / ')}`);
  if (levels?.available) lines.push(`• 하루 평균 변동폭: ADR ${levels.adrPct.toFixed(2)}%${readNumber(levels.atr) != null ? `, ATR ${price(levels.atr)}` : ''}`);
  if (view) {
    // An instrument's levels are named without a company's pattern kinds; a level that was only a pattern level is left out.
    const kindsOf = (level) => (instrument ? level.kinds.filter((kind) => !PATTERN_LEVEL_KINDS.includes(kind)) : level.kinds);
    const item = (level) => `${price(level.price)}(${kindsOf(level).join('·')}, ${pctText(level.pct)})`;
    const take = short ? 2 : 3;
    const listed = (levels) => levels.filter((level) => kindsOf(level).length).slice(0, take).map(item).join(', ');
    lines.push(`• 레벨 지도(차트 화면 '가격 레벨 지도'와 같은 함수, 관찰할 가격대): 위 ${listed(view.resistanceCandidates) || '없음(최근 고점 위)'} / 아래 ${listed(view.supportCandidates) || '없음'}`);
  }
  // What each conditional path costs from today's close: a line above the close is the price where a reclaim would be
  // confirmed (waiting costs that distance); a level below is where the structure would break.
  const marks = [];
  const sma50 = readNumber(layers?.ma?.[50]?.at(-1));
  if (sma50 != null) {
    const pct = distance(sma50, close);
    marks.push(sma50 > close ? `50일선 ${price(sma50)} 회복을 확인하고 보면 종가보다 ${pctText(pct)}(${adrText(pct)}) 위에서 확인된다` : `50일선 ${price(sma50)} 아래 마감은 추세 약화 신호이며 종가에서 ${pctText(pct)}(${adrText(pct)})`);
  }
  if (view?.swingLowBelow) {
    const pct = distance(view.swingLowBelow.price, close);
    marks.push(`직전 스윙 저점 ${price(view.swingLowBelow.price)} 아래 마감은 저점 구조가 깨지는 첫 가격이며 종가에서 ${pctText(pct)}(${adrText(pct)})`);
  }
  if (marks.length) lines.push(`• 조건별 거리(매매 지시 아님): ${marks.join('; ')}`);
  return lines;
}

/** The trend tool's one level line: the 50/200-day lines, the 52-week ends, the latest swing low and the ADR as prices. */
export function levelSummary({ symbol, read, currency = null }) {
  const { analysis, layers, levels, view, range } = read || {};
  if (!analysis?.available) return '';
  const price = (value) => formatScreenerPrice(value, priceUnitOf(symbol, currency));
  const close = analysis.last.close;
  const parts = [50, 200].map((period) => [period, readNumber(layers?.ma?.[period]?.at(-1))]).filter(([, value]) => value != null)
    .map(([period, value]) => `${period}일선 ${price(value)}(종가가 ${signedText(priceVsAverage(close, value)?.pct, 1)}%)`);
  if (range?.high && range?.low) parts.push(`${range.label} 고점 ${price(range.high.price)}(${range.high.time})·저점 ${price(range.low.price)}(${range.low.time})`);
  if (view?.swingLowBelow) parts.push(`직전 스윙 저점 ${price(view.swingLowBelow.price)}(${view.swingLowBelow.time})`);
  if (levels?.available) parts.push(`ADR ${levels.adrPct.toFixed(2)}%`);
  return parts.length ? `가격 레벨(차트 일봉 ${analysis.asOf} 종가 ${price(close)} 기준): ${parts.join(', ')}` : '';
}

/** levelSummary for one symbol from its completed daily bars ('' when the bars do not arrive in time). */
export async function chatLevelSummary(symbol, { root = globalThis, timeoutMs = LOAD_TIMEOUT_MS } = {}) {
  const data = await withTimeout(loadCompletedDailyBars(root, symbol).catch(() => null), timeoutMs);
  if (!data?.bars?.length) return '';
  try { return levelSummary({ symbol, read: symbolChartRead({ symbol, bars: data.bars, history: root?._aioHistory || [] }), currency: data.payload?.meta?.currency || null }); } catch (_) { return ''; }
}

const MET = (met) => (met === true ? '충족' : met === false ? '미충족' : '확인 불가');

/** The setup coach (the 차트 screen's '셋업 읽기'), the screener's entry-timing label and setup profile, in a few lines. */
export function setupLines({ symbol, read, row = null, regime = null, earnings = null, short = false }) {
  const lines = [];
  const coach = read?.analysis?.available ? setupCoachRead(symbol, read.analysis, { regime, earnings }) : null;
  if (coach?.lifecycle) lines.push(`• 셋업 읽기(차트 화면과 같은 함수): ${coach.lifecycle.headline}`);
  if (coach?.checklist) lines.push(`• 돌파 전 점검표: ${coach.checklist.headline} ${coach.checklist.items.map((item) => `${item.label} ${MET(item.met)}${short ? '' : `(${item.value})`}`).join(', ')}`);
  if (coach?.alignment) lines.push(`• 주봉·일봉: ${coach.alignment.headline} — ${coach.alignment.reading}`);
  if (!short && coach?.pastBreakouts) lines.push(`• 이 종목의 과거 돌파: ${coach.pastBreakouts}`);
  if (row) {
    const [entry] = entryTiming(row);
    const profile = row.setupProfile || deriveScreenerSetupProfile(row);
    const day = String(row.factorSessionDate || '').slice(0, 10);
    const multiple = readNumber(profile?.extension?.multiple);
    lines.push(`• 스크리너 판정(${day || '기준일 미확인'} 종가, 스크리너 표와 같은 규칙): 진입 시점 칸 '${entry}', 셋업 프로필 '${profile?.label || '미확인'}'${multiple != null ? `, 50일선에서 ADR ${signedText(multiple, 1)}배` : ''}${short ? '' : ` — ${profile?.explanation || ''}`}`);
  }
  return lines;
}

/**
 * One symbol's block from its completed daily bars.
 * @param {{ symbol: string, bars: object[], droppedLive?: boolean, payload?: object|null, row?: object|null,
 *   krDayChange?: Function|null }} input
 * `regime`, `earnings` and `lensFor(levelView)` add the setup coach's market and earnings items and the stock lens;
 * `setup: false` leaves out the setup lines (market charts); `short` leaves out the long chip and evidence lists when several symbols share one result.
 */
export function technicalBlock({ symbol, bars, droppedLive = false, payload = null, basis = null, row = null, krDayChange = null, history = [], regime = null, earnings = null, lensFor = null, setup = true, short = false }) {
  const read = symbolChartRead({ symbol, bars, history });
  const { analysis } = read;
  if (!analysis.available) return heldBlock(symbol);
  const currency = priceUnitOf(symbol, payload?.meta?.currency || null);
  const price = (value) => formatScreenerPrice(value, currency);
  const { layers } = read;
  const sheet = chartFactSheet({ analysis, layers, currency });
  const lines = [`━━ [${symbol} 기술적 데이터, 일봉 ${sheet.bars}봉, 차트 화면과 같은 완료 봉 기준${droppedLive ? ', 진행 중인 오늘 봉 제외' : ''}] ━━`];
  const rsi = statedRsi(symbol, analysis.bars, row);
  lines.push(`• 종가 ${price(analysis.last.close)} (${analysis.asOf}, ${dayChangeText({ symbol, analysis, krDayChange })})${rsi ? `, ${rsi}` : ''}`);
  // A company's block leads with its breakout-pattern reading (template, contraction, pivot, strength against its index).
  // An instrument has no such pattern: its block states the trend from the same averages and leaves the pattern rows out
  // (2026-12-01 live: 원/달러 read "VCP 셋업 조건이 성립하지 않습니다 … 6개월 수익률이 S&P 500보다 낮음").
  // An index fund (SPY, QQQ) is read as its index, as on the screen.
  const instrument = !subjectReads(chartSubjectOf(symbol)).setup;
  if (basis) lines.push(`• ${closeBasisLine(basis)}`);
  if (instrument) {
    const rows = new Map(sheet.evidence);
    const trend = [['일봉', rows.get('일봉 이동평균')], ['주봉(10·30주)', rows.get('주봉 추세 (10·30주)')]].filter(([, value]) => value && value !== '—' && value !== '기록 부족');
    if (trend.length) lines.push(`• 추세 읽기: ${trend.map(([label, value]) => `${label} ${value}`).join(', ')}`);
    if (analysis.state === 'downtrend' && analysis.flip) lines.push(`• 전환 조건: ${analysis.flip}`);
  } else if (sheet.reading) {
    lines.push(`• 차트 읽기(${sheet.stateLabel}): ${sheet.reading.headline}`);
    if (sheet.reading.why) lines.push(`• 근거: ${sheet.reading.why}`);
    if (sheet.reading.flip) lines.push(`• 전환 조건: ${sheet.reading.flip}`);
  }
  const ma = layers.available ? BASE_MA.map((period) => [period, readNumber(layers.ma[period]?.at(-1))]).filter(([, value]) => value != null) : [];
  if (ma.length && !short) lines.push(`• 이동평균: ${ma.map(([period, value]) => `${period}일 ${price(value)}`).join(', ')} — ${sheet.structure.map(([label, value]) => `${label} ${value}`).join(', ')}`);
  lines.push(...levelLines({ read, price, short, instrument }));
  if (setup && !instrument) lines.push(...setupLines({ symbol, read, row, regime, earnings, short }));
  if (typeof lensFor === 'function') {
    let lens = null;
    try { lens = lensFor(read.view); } catch (_) { lens = null; }
    lines.push(...lensLines(lens, { short }));
  }
  // The RSI card and chip are left out (RSI is stated once above, as the number the screen pages show), and so are the two
  // moving-average chips the structure rows already state.
  const cards = sheet.cards.filter((card) => card.id !== 'rsi');
  if (cards.length && !short) lines.push(`• 차트 카드: ${cards.map((card) => `${card.name} ${card.value}${card.detail ? ` (${card.detail})` : ''}`).join('; ')}`);
  const chips = sheet.chips.filter((chip) => !['rsi', 'ma-short', 'ma-long'].includes(chip.id));
  if (chips.length && !short) lines.push(`• 차트 표시: ${chips.map((chip) => `${chip.text}${chip.title ? ` (${chip.title})` : ''}`).join('; ')}`);
  const evidence = sheet.evidence.filter(([label, value]) => value && value !== '—' && !(instrument && STOCK_PATTERN_EVIDENCE.includes(label)));
  if (evidence.length && !short) lines.push(`• 근거 목록: ${evidence.map(([label, value]) => `${label} ${value}`).join('; ')}`);
  if (payload) lines.push(`• 데이터: ${payload.transport || payload.sourceKind || '시세 제공처'}${payload.allowedUse ? `, ${payload.allowedUse}` : ''}`);
  if (!short) lines.push(TECHNICAL_FOOTER);
  return lines.join('\n');
}

const TECHNICAL_FOOTER = '※ 위는 차트 화면이 같은 일봉으로 보여 주는 값과 문구다. 조건부 시나리오는 위 가격(어느 가격에서 읽기가 바뀌는지, 지금 종가에서 얼마나 먼지)으로 쓴다. 지지·저항·추세 무효화 조건을 설명하되, 매매 지시·손절가·목표가로 전환하지 말고 학습데이터 추측을 금지한다.';

/** The stock lens (재무 공시 '이 기업을 보는 렌즈'): thesis conditions and break signals, peer standing, what to watch. */
export function lensLines(lens, { short = false } = {}) {
  if (!lens) return [];
  const list = (items, max) => (Array.isArray(items) ? items.filter(Boolean).slice(0, max).join(' / ') : '');
  const lines = [];
  const t = lens.thesis || {};
  if (t.priced) lines.push(`• 종목 렌즈 — 가격이 가정하는 것: ${t.priced}`);
  if (t.conditions?.length) lines.push(`• 논지가 맞으려면: ${list(t.conditions, short ? 2 : 4)}`);
  if (t.breaks?.length) lines.push(`• 논지가 틀렸다는 신호: ${list(t.breaks, short ? 2 : 4)}`);
  if (lens.strengths?.length || lens.weaknesses?.length) lines.push(`• 동종 대비${lens.peers?.theme ? `(${lens.peers.theme})` : ''}: 강점 ${list(lens.strengths, 2) || '없음'}; 약점 ${list(lens.weaknesses, 2) || '없음'}`);
  if (!short && lens.watch?.length) lines.push(`• 계속 볼 것: ${list(lens.watch, 4)}`);
  if (!short && lens.marketLink) lines.push(`• 시황 연결: ${lens.marketLink}`);
  return lines;
}

function withTimeout(promise, ms) {
  let timer = null;
  return Promise.race([promise, new Promise((resolve) => { timer = setTimeout(() => resolve(null), ms); })]).finally(() => clearTimeout(timer));
}

/**
 * What the setup checklist and the stock lens read beyond the bars, asked for through the same owners the screens use:
 * the earnings calendar, the SEC fiscal history and each US symbol's SEC record. Resolves with the records by symbol;
 * anything that does not arrive leaves its item unknown, as on the screen.
 */
async function stockReadInputs(root, list) {
  const us = list.filter((symbol) => !isKrSymbol(symbol) && !marketInstrument(symbol));
  const fiscal = new Promise((resolve) => {
    try { requestFiscalHistory(root, resolve, 'chat-technicals'); } catch (_) { resolve(); }
    if (!root?._aioSecFiscalHistoryRequested) resolve();
  });
  const [records] = await Promise.all([
    us.length && typeof root?.AIO?.readPublicFundamentals === 'function' ? Promise.resolve(root.AIO.readPublicFundamentals(us)).catch(() => null) : null,
    us.length ? refreshSharedArtifact(root, EARNINGS_CALENDAR).catch(() => null) : null,
    // The earnings briefs: a report the consensus row has not caught up with is still the last report.
    us.length ? refreshSharedArtifact(root, EVENT_BRIEFS).catch(() => null) : null,
    fiscal
  ]);
  return records || {};
}

/**
 * The chat's technical block for up to three symbols ('' when none). An abort from the chat's signal propagates; any
 * other load failure becomes that symbol's held block.
 */
export async function chatTechnicalBlock(symbols, { root = globalThis, signal = null, autoMarket = false } = {}) {
  const list = (Array.isArray(symbols) ? symbols : []).map((symbol) => String(symbol || '').toUpperCase()).filter(Boolean).slice(0, MAX_SYMBOLS);
  if (!list.length) return '';
  const reads = !autoMarket;
  const [loaded, funds] = await Promise.all([
    Promise.all(list.map((symbol) => withTimeout(loadCompletedDailyBars(root, symbol, { signal }).catch((error) => {
      if (isAbort(error)) throw error;
      return null;
    }), LOAD_TIMEOUT_MS))),
    reads ? withTimeout(stockReadInputs(root, list), LOAD_TIMEOUT_MS) : null
  ]);
  const krDayChange = krDayChangeOn(root);
  let regime = null;
  try { regime = reads ? readMarketRegime(root) : null; } catch (_) { regime = null; }
  const short = list.length > 1;
  const blocks = list.map((symbol, index) => {
    const data = loaded[index];
    if (!data?.bars?.length) return heldBlock(symbol);
    // The 차트 screen's checklist reads the same earnings schedule (stock-chart-coach.js checklistBlock); none for a KRX listing.
    // An index, currency, commodity or coin has no earnings date, setup checklist or stock lens: its block is levels and trend only.
    const company = reads && subjectReads(chartSubjectOf(symbol)).setup;
    const earnings = company && !isKrSymbol(symbol) ? buildEarningsSchedule({ symbol, calendar: root?.[EARNINGS_CALENDAR.key] || null, calendarState: sharedArtifactState(root, EARNINGS_CALENDAR.key),
      reportDay: latestReportDay(root?.[EVENT_BRIEFS.key] || null, symbol) }) : null;
    const lensFor = company ? (view) => stockLensReading(root, symbol, { fundamentals: funds?.[symbol] || null, levels: view }) : null;
    try {
      return technicalBlock({ symbol, ...data, row: screenRowFor(root, symbol)?.row || null, krDayChange, history: root?._aioHistory || [], regime, earnings, lensFor, setup: company, short });
    } catch (_) { return heldBlock(symbol); }
  });
  return `\n\n【${autoMarket ? '시장 대표 차트' : '종목'} 기술적 실측 데이터 (차트 화면 일봉 판정)】\n${blocks.join('\n\n')}${short ? `\n${TECHNICAL_FOOTER}` : ''}\n`;
}
