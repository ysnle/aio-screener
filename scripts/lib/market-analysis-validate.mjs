// Market-analysis evidence and validation split out of scripts/fetch-data.mjs: the metric/news evidence the
// shared model may cite, the number/direction/admission validator (validator v3), the structured artifact shape, and
// the retain/reuse rules for a previous verified analysis. Pure: no network and no file I/O. fetch-data.mjs imports
// and re-exports them; genMarketAnalysis (the model call) stays in the producer.
import { round } from './producer-math.mjs';
import { LIST_ITEM_BREAK, analysisLevelsAfterLabels, analysisProse, isNonMetricNumber } from './market-analysis-numbers.mjs';
import { sessionDateInMarket } from '../../src/domain/market/session/session-time.js';
import { buildCloseSeries } from '../../src/domain/briefing/market-read.js';
import { isConditionalNumericSentence } from '../../src/ai/response/publication.js';
import { dayAgrees, sizeWordAgrees } from '../../src/domain/shared/figure-agreement.js';
import { RULES } from '../../src/domain/rules/thresholds.js';
import { readNumber } from '../../src/domain/shared/number.js';
import { stripEvidenceIds } from '../../src/domain/briefing/evidence-text.js';
import { moveMetricByLabel, moveSizeGrades, MOVE_SIZE_HEAD } from './market-analysis-moves.mjs';
import { moveSizeWord } from '../../src/domain/market/session/move-size.js';
import { likelihoodGroundOf } from '../../src/domain/content/likelihood-grounds.js';
import { READING_PROBABILITY, READING_TRADE_INSTRUCTION } from '../../src/ai/reading/reading-core.js';
import { investigationCauseIssues } from './investigation-conclusion.mjs';
import { stripPublisherAttribution } from '../../src/domain/content/publisher-attribution.js';

const MARKET_ANALYSIS_QUOTE_DEFS = [
  { symbol: '^GSPC', metricId: 'market.spx', label: 'SPX', unit: 'index', aliases: ['S&P 500'] },
  { symbol: '^VIX', metricId: 'market.vix', label: 'VIX', unit: 'index', aliases: [] },
  { symbol: '^TNX', metricId: 'market.us10y', label: '10Y', unit: 'index', aliases: ['US 10Y', 'Treasury'] },
  { symbol: 'DX-Y.NYB', metricId: 'market.dxy', label: 'DXY', unit: 'index', aliases: [] },
  { symbol: 'CL=F', metricId: 'market.wti', label: 'WTI', unit: 'USD/barrel', aliases: ['oil'] },
  { symbol: 'GC=F', metricId: 'market.gold', label: 'Gold', unit: 'USD/oz', aliases: [] },
  { symbol: '^KS11', metricId: 'market.kospi', label: 'KOSPI', unit: 'index', aliases: [], zone: 'Asia/Seoul' },
  // Live 2026-10-21: KOSPI +3.3% was read only as "AI 투자심리 회복" — semis, US futures and Asia were not evidence. These come
  // from the snapshot's evidence tier only (snapshotOnly): an id that does not resolve in market-snapshot.json is not cited.
  { symbol: 'SOXX', metricId: 'market.semis', label: 'SOXX', unit: 'USD', aliases: ['반도체 ETF', '반도체ETF'], snapshotOnly: true },
  { symbol: 'ES=F', metricId: 'market.sp500-futures', label: 'ES', unit: 'index', aliases: ['ES=F', 'S&P 500 선물', 'S&P500 선물', 'S&P 선물'], snapshotOnly: true },
  { symbol: 'NQ=F', metricId: 'market.nasdaq100-futures', label: 'NQ', unit: 'index', aliases: ['NQ=F', '나스닥 100 선물', '나스닥100 선물', '나스닥 선물', 'Nasdaq 100 futures'], snapshotOnly: true },
  { symbol: '^N225', metricId: 'market.nikkei', label: 'Nikkei', unit: 'index', aliases: ['Nikkei 225', '닛케이', '닛케이 225', '닛케이225'], zone: 'Asia/Tokyo', snapshotOnly: true },
  { symbol: '^HSI', metricId: 'market.hangseng', label: 'HSI', unit: 'index', aliases: ['Hang Seng', '항셍', '항셍지수'], zone: 'Asia/Hong_Kong', snapshotOnly: true },
];
export const EVIDENCE_TIER_METRIC_IDS = Object.freeze(MARKET_ANALYSIS_QUOTE_DEFS.filter((def) => def.snapshotOnly).map((def) => def.metricId));
/** Tier-0 quotes and the evidence tier (market-snapshot.json `evidenceQuotes`) — every row the reading may cite. */
export function snapshotEvidenceRows(snapshot) {
  return [...(snapshot?.quotes || []), ...(snapshot?.evidenceQuotes || [])];
}
// The completed-close series in history.json for each quote (see buildCompletedCloseBasis).
// SOXX had no series here, so while it traded in session the prompt's own line
// "반도체(SOXX) 11/9 종가 +7.49%" could not be matched to a completed close — session-wording-mismatch:market.semis was the
// most frequent block of the week (24 runs, 10 of the 16 salvages) and it is what dropped the retained reading on 11/10.
const MARKET_ANALYSIS_HISTORY_FIELDS = Object.freeze({ 'market.spx': 'spx', 'market.vix': 'vix', 'market.us10y': 'tnx', 'market.dxy': 'dxy', 'market.wti': 'wti', 'market.gold': 'gold', 'market.kospi': 'kospi', 'market.semis': 'soxx' });
const MARKET_ANALYSIS_MACRO_DEFS = [
  // Audit D9: `basis` tells the model what the number measures, so "CPI 3.7%" is written as a
  // year-over-year rate and NFP as a monthly change in thousands (the validator matches these values in the same units).
  { key: 'cpi', metricId: 'macro.cpi', label: 'CPI', unit: 'percent', basis: '전년 대비, 계절조정 전(NSA)', aliases: [] },
  { key: 'fedRate', metricId: 'macro.fed-rate', label: 'FedRate', unit: 'percent', basis: '실효 연방기금금리 월평균', aliases: ['Fed rate', 'Fed funds'] },
  // 2026-10-19 data audit: FedRate is September's monthly average (3.75) while the target range moved on 9/17 and is
  // 3.75–4.00 as of 10/18; the model had only the lagging number for "where policy is". The daily range's upper bound
  // is its own evidence row.
  { key: 'fedTargetUpper', metricId: 'macro.fed-target-upper', label: 'FedTargetUpper', unit: 'percent', basis: '연준 정책금리 목표 범위 상단(일간 공시, 범위 폭 0.25%p)', aliases: ['Fed target'] },
  { key: 'nfp', blsMetricId: 'nonfarmPayroll', metricId: 'macro.nfp-mom', label: 'NFP', unit: 'thousands', basis: '전월 대비 증감, 천 명(1만 명 = 10천 명)', aliases: ['nonfarm payroll'] },
];

function _validIsoDate(value) {
  return value && Number.isFinite(new Date(value).getTime()) ? new Date(value).toISOString() : null;
}

export function buildMarketAnalysisEvidence(data, options = {}) {
  const evidence = [];
  // The narrative's evidence must be derived from the artifact that actually
  // publishes it. `data.quotes` is stripped by toPublicPayload, so a claim
  // built from it cited a quote plane the published data.json no longer contains —
  // and `MARKET_ANALYSIS_QUOTE_DEFS` duplicated unit/metricId values that disagreed
  // with the canonical snapshot (^TNX was `index` here and `percent` in
  // market-snapshot.json). Prefer the canonical snapshot rows so unit, metricId and
  // evidenceId all resolve inside the published artifact.
  const snapshotQuotes = new Map();
  for (const row of snapshotEvidenceRows(options.snapshot)) {
    if (row && row.instrumentId) snapshotQuotes.set(row.instrumentId, row);
  }
  const quotes = new Map((data?.quotes || []).filter(row => row && row.symbol).map(row => [row.symbol, row]));
  for (const def of MARKET_ANALYSIS_QUOTE_DEFS) {
    const canonical = snapshotQuotes.get(def.symbol) || null;
    if (def.snapshotOnly && !canonical) continue;
    const row = quotes.get(def.symbol);
    const value = Number(canonical ? canonical.value : row?.regularMarketPrice);
    const asOf = _validIsoDate(canonical ? canonical.observedAt : (row?.observedAt || row?.fetchedAt));
    const source = canonical ? canonical.source : row?.source;
    if (!Number.isFinite(value) || !asOf || !source) continue;
    evidence.push({
      evidenceId: canonical?.evidenceId || `market-analysis:${def.symbol}:${asOf}`,
      metricId: def.metricId,
      canonicalMetricId: canonical?.metricId || null,
      label: def.label,
      value,
      unit: canonical?.unit || def.unit,
      observedAt: asOf,
      collectedAt: data?.meta?.generatedAt || null,
      asOf,
      source,
      sourceTier: row?.sourceTier || 'unknown',
      sourceKind: (canonical ? canonical.sourceKind : row?.sourceKind) || 'market-quote',
      allowedUse: (canonical ? canonical.allowedUse : row?.allowedUse) || 'reference-only',
      // An intraday delayed value must not be narrated as a close.
      session: canonical?.session || row?.marketState || null,
      status: 'observed',
    });
  }
  const macro = data?.macro || {};
  const MACRO_FIELD_SOURCE_LABELS = { 'fred-official-primary': 'FRED', 'fred-official-public-csv': 'FRED', 'us-treasury-official-primary': 'U.S. Treasury', 'bea-official-primary': 'BEA', 'bls-official-primary': 'BLS' };
  for (const def of MARKET_ANALYSIS_MACRO_DEFS) {
    const bls = macro._bls?.series?.[def.blsMetricId || def.key];
    const value = Number(macro[def.key]);
    // A BLS series is eligible for the market-standard CPI evidence slot only
    // when its seasonal-adjustment contract matches the slot.  This prevents
    // a legacy SA CUSR payload from masquerading as the NSA release headline.
    const expectedAdjustment = def.key === 'cpi' || def.key === 'coreCpi' ? 'NSA' : null;
    const blsDefinitionMatches = !expectedAdjustment || String(bls?.seasonalAdjustment || '').toUpperCase() === expectedAdjustment;
    const blsMatchesValue = bls?.status === 'ok' && blsDefinitionMatches && readNumber(bls.value) === value;
    const asOf = _validIsoDate(blsMatchesValue ? bls.observedAt : macro[`_asOf_${def.key}`]);
    // v58.71 (pipeline audit): the label follows the field's own source. Every non-BLS value was called 'FRED' (a Treasury,
    // BEA or carried value included), and when the FRED plane itself failed the FedRate/FedTarget rows vanished.
    const fieldSource = MACRO_FIELD_SOURCE_LABELS[macro[`_source_${def.key}`]] || (macro._source === 'fred' ? 'FRED' : null);
    const source = blsMatchesValue ? bls.source : fieldSource;
    if (!Number.isFinite(value) || !asOf || !source) continue;
    evidence.push({
      evidenceId: `market-analysis:${def.metricId}:${asOf}`,
      metricId: def.metricId,
      label: def.label,
      value,
      unit: def.unit,
      basis: def.basis,
      observedAt: asOf,
      collectedAt: data?.meta?.generatedAt || null,
      asOf,
      source,
      sourceTier: blsMatchesValue ? (bls.sourceKind || 'T1_OFFICIAL') : 'T1_OFFICIAL',
      sourceKind: blsMatchesValue ? (bls.sourceKind || 'T1_OFFICIAL') : 'T1_OFFICIAL',
      allowedUse: blsMatchesValue ? (bls.allowedUse || 'macro-evidence-with-observation-date') : 'macro-evidence-with-observation-date',
      status: 'observed',
      freshness: blsMatchesValue ? 'observed' : (macro[`_freshness_${def.key}`] || null),
    });
  }
  const fgValue = Number(data?.fearGreed?.score);
  const fgAsOf = _validIsoDate(data?.fearGreed?.asOf);
  if (Number.isFinite(fgValue) && fgAsOf && data?.fearGreed?._source) {
    evidence.push({
      evidenceId: `market-analysis:fear-greed:${fgAsOf}`,
      metricId: 'sentiment.fear-greed',
      label: 'Fear&Greed',
      value: fgValue,
      unit: 'score',
      observedAt: fgAsOf,
      collectedAt: data?.meta?.generatedAt || null,
      asOf: fgAsOf,
      source: data.fearGreed._source,
      sourceTier: 'public-api',
      sourceKind: 'public-api',
      allowedUse: 'reference-only',
      status: 'observed',
    });
  }
  return evidence;
}

// The first number after a label was taken as the level, so a correct Korean sentence that
// states the move first ("SPX는 0.66% 오른 7,816") failed as metric-value-mismatch on every quote
// and blocked ~70% of market analyses. Within the label's clause, skip change-like numbers (signed,
// %p/bp/포인트, a following up/down verb, or a % on a non-rate level) and compare the first level.
function _analysisNumberAfterLabel(body, labels) {
  const allLabels = [...MARKET_ANALYSIS_QUOTE_DEFS, ...MARKET_ANALYSIS_MACRO_DEFS]
    .flatMap(def => [def.label, ...(def.aliases || [])]);
  return analysisLevelsAfterLabels(body, labels, { allLabels })[0] ?? null;
}

// T03/T08: a verified analysis opened "유가 -6.40%인 코스피는 장중 하락" (-6.40% was
// KOSPI's move) and "금리 -0.08%" (a relative change of the yield, read as -8bp). The validator compared only the
// level after an English label, so Korean names and % moves were never checked. Every mention — English label or the
// Korean name the model actually writes — now has its % move checked against that metric's own changePct, a rate may
// move only in bp, and an in-session value must be written as 장중 with its time.
// Thresholds for the large-move rules in validateMarketAnalysisText (percent change vs the previous close).
export const KOREA_MOVE_MENTION_PCT = RULES.largeMove.attributionKospiPct;
export const LARGE_MOVE_ATTRIBUTION_PCT = RULES.largeMove.attributionUsPct;
// 2026-10-19 data audit: on Monday the S&P 500 row is Friday's close (−1.09%) while HEADLINE_CONTEXT is the weekend
// bundle (Sat 08:00 → Mon 08:00 KST, every item published after that close), so every attempt was blocked for not
// naming a cause no headline in the window could carry. A move asks for attribution only when its session ended
// inside the headline window or within the 12 hours before it opened (the US close before a Korean-morning cut).
export const LARGE_MOVE_WINDOW_LEAD_MS = 12 * 3600000;
// Equity-index sessions inside the headline window (or the 12 hours before it), whatever their size.
function windowSessionMoves(metricEvidence = [], changes = new Map(), data = null) {
  const windowStart = Date.parse(data?.meta?.newsCycleStart || '');
  return (Array.isArray(metricEvidence) ? metricEvidence : []).map((row) => ({ row, move: changes.get(row.evidenceId), observed: Date.parse(row.observedAt || '') })).filter(({ row, move, observed }) => {
    if (row.metricId !== 'market.spx' && row.metricId !== 'market.kospi') return false; // equity indices only (a 1% VIX move is noise)
    if (!Number.isFinite(move)) return false;
    return !Number.isFinite(windowStart) || !Number.isFinite(observed) || observed >= windowStart - LARGE_MOVE_WINDOW_LEAD_MS;
  });
}
function largeMoves(metricEvidence = [], changes = new Map(), data = null) {
  return windowSessionMoves(metricEvidence, changes, data)
    .filter(({ row, move }) => Math.abs(move) >= (row.metricId === 'market.kospi' ? KOREA_MOVE_MENTION_PCT : LARGE_MOVE_ATTRIBUTION_PCT));
}
export function marketAnalysisLargeMove(metricEvidence = [], changes = new Map(), data = null) {
  return largeMoves(metricEvidence, changes, data).length > 0;
}
// After KOSPI −3.73% gave back a two-day rebound, the day's sentence asked whether "exhaustion"
// was building toward recovery — a bottoming frame on a breakdown day. The largest qualifying move now sets the
// direction the sentence's tension has to start from ('down' | 'up' | 'mixed' | null).
// Live 2026-10-21: the 10/20 sentence was written after the US close (S&P 500 +0.28%), yet the KOSPI −3.73% of that
// morning forced "오늘의 하락". Both markets' sessions in the window now set it: a later session of the other market
// that moved the other way (or two large moves in opposite directions) makes the day 'mixed'. A flat later session
// (under FLAT_SESSION_PCT) does not cancel the move; a session with no timestamp is not assumed to be the later one.
const FLAT_SESSION_PCT = 0.05;
export function marketAnalysisLargeMoveDirection(metricEvidence = [], changes = new Map(), data = null) {
  const sessions = windowSessionMoves(metricEvidence, changes, data);
  const large = largeMoves(metricEvidence, changes, data).sort((a, b) => Math.abs(b.move) - Math.abs(a.move));
  if (!large.length) return null;
  const sign = large[0].move < 0 ? -1 : 1;
  if (large.some(({ move }) => Math.sign(move) === -sign)) return 'mixed';
  const reversedLater = sessions.some(({ row, move, observed }) => row.metricId !== large[0].row.metricId
    && Math.abs(move) >= FLAT_SESSION_PCT && Math.sign(move) === -sign
    && Number.isFinite(observed) && Number.isFinite(large[0].observed) && observed > large[0].observed);
  if (reversedLater) return 'mixed';
  return sign < 0 ? 'down' : 'up';
}
// Expertise review 2026-10-19 (macro audit §5-2): REGULAR is a provider's open-market flag, so an in-session price was
// passed to the prompt as a close; PREVIOUS_CLOSE_EXPECTED (venue open, value is the prior close) is a completed close.
export const MARKET_ANALYSIS_CLOSED_SESSIONS = Object.freeze(['MARKET_CLOSED', 'CLOSED_CURRENT', 'COMPLETED', 'CLOSED', 'PREVIOUS_CLOSE_EXPECTED']);
const MARKET_ANALYSIS_MENTIONS = Object.freeze({
  // 2026-10-21 evidence tier. Listed before the cash indices: at one position the first alternative wins, so
  // "S&P 500 선물 +0.6%" is checked against the futures row, never against the S&P 500 close.
  'market.sp500-futures': ['ES=F', 'S&P\\s?500\\s?(?:지수\\s?)?선물', 'S&P\\s?선물', '에스앤피\\s?(?:오백|500)\\s?선물'],
  'market.nasdaq100-futures': ['NQ=F', 'Nasdaq\\s?(?:100\\s?)?futures', '나스닥\\s?(?:100\\s?)?(?:지수\\s?)?선물'],
  'market.semis': ['SOXX', '반도체\\s?ETF'],
  'market.nikkei': ['Nikkei(?:\\s?225)?', '닛케이(?:\\s?225)?(?:\\s?지수)?', '니케이(?:\\s?225)?'],
  'market.hangseng': ['Hang\\s?Seng', '항셍(?:\\s?지수)?'],
  'market.spx': ['S&P\\s?500', 'SPX', 'S&P', '에스앤피\\s?(?:오백|500)'],
  'market.vix': ['VIX', '변동성\\s?지수', '공포\\s?지수'],
  'market.us10y': ['US 10Y', '10Y', 'Treasury', '(?:미(?:국)?\\s?)?(?:10년물|10년\\s?국채|국채\\s?10년물?)(?:\\s?(?:금리|수익률))?',
    // review: a bare 금리 is the 10-year only when no other tenor/kind qualifies it (2년물·실질·정책·기준 금리 are other series).
    '(?<![가-힣])(?<!(?:\\d\\s?(?:년물|년|개월물|개월)|실질|정책|기준|단기|장기|명목|모기지|대출|예금|회사채)\\s?)금리'],
  'market.dxy': ['DXY', '달러\\s?(?:지수|인덱스)'],
  'market.wti': ['WTI', 'oil', '(?<![가-힣])유가', '(?<![가-힣])원유'],
  'market.gold': ['Gold', '(?<![가-힣])금(?:값|\\s?가격|\\s?선물)?(?=[은는이가을를도의과와·,\\s]|$)'],
  'market.kospi': ['KOSPI', '코스피(?!\\s?200)'],
});
const MARKET_ANALYSIS_MENTION_ENTRIES = Object.entries(MARKET_ANALYSIS_MENTIONS).flatMap(([metricId, patterns]) => patterns.map((source) => {
  const latin = /^[A-Za-z]/.test(source);
  return { metricId, latin, source: latin ? `(?<![A-Za-z0-9_.:-])${source}(?![A-Za-z0-9_.:-])` : source };
}));
const MARKET_ANALYSIS_MENTION_RE = new RegExp(MARKET_ANALYSIS_MENTION_ENTRIES.map((entry) => `(${entry.source})`).join('|'), 'gi');

/** Every metric mention with the clause that belongs to it (up to the next mention or the sentence end). */
export function analysisMetricMentions(text) {
  const body = String(text || '').replace(/https?:\/\/\S+/g, ' ').replace(/\[[^\]]*\]/g, ' ');
  const hits = [...body.matchAll(MARKET_ANALYSIS_MENTION_RE)].map((match) => {
    const entry = MARKET_ANALYSIS_MENTION_ENTRIES[match.slice(1).findIndex((group) => group !== undefined)];
    return { metricId: entry.metricId, latin: entry.latin, start: match.index, end: match.index + match[0].length };
  });
  return hits.map((hit, index) => {
    const stop = Math.min(hit.end + 60, hits[index + 1]?.start ?? Infinity);
    const clause = body.slice(hit.end, stop).split(/(?<!\d)[.。](?!\d)|\n|[;；]/)[0];
    const sentenceStart = Math.max(body.lastIndexOf('.', hit.start), body.lastIndexOf('\n', hit.start), body.lastIndexOf('。', hit.start)) + 1;
    const sentenceEnd = body.slice(hit.end).search(/(?<!\d)[.。](?!\d)|\n/);
    // `lead`: the sentence's words before this mention (v60.18 direction check: "압력은 반도체(SOXX) … +6.01%").
    return { ...hit, clause, lead: body.slice(sentenceStart, hit.start), sentence: body.slice(sentenceStart, sentenceEnd < 0 ? body.length : hit.end + sentenceEnd) };
  });
}

// The direction a signed move is called by — the predicate right after the number ("+6.01%로 하락") and a topic
// word that opens the sentence before the metric ("압력은 반도체(SOXX) … +6.01%", the MARKET_DRIVERS slot label copied as
// a subject). Narrow on purpose: 확대/축소 and 폭 compounds ("하락 폭을 줄였다") say nothing about the sign.
// A noun stem counts only as this number's predicate ("하락했다", "약세로", "반등세"), not as a noun of the next phrase
// ("-4.38%로 반등과 유가 하락이 두드러졌습니다" lists the day's moves).
const AS_PREDICATE = String.raw`(?=했|하[였며고는여]|해|세|로|를\s?보|[.,。]|\s*$)`;
const DIRECTION_AFTER_DOWN = new RegExp(String.raw`^\s?(?:으로|로|나|이나|가량|정도|씩)?\s?(?:크게|소폭|다시|더)?\s?(?:(?:하락|급락|폭락|약세)${AS_PREDICATE}|내렸|내린|내려|떨어|밀렸|밀린|밀려|빠졌|빠진)`);
const DIRECTION_AFTER_UP = new RegExp(String.raw`^\s?(?:으로|로|나|이나|가량|정도|씩)?\s?(?:크게|소폭|다시|더)?\s?(?:(?:상승|급등|폭등|반등|강세)${AS_PREDICATE}|올랐|오른|올라|뛰었|뛴|치솟)`);
// The topic qualifies the metric named right after it (no number or comma between), not a later one in the sentence.
const DIRECTION_TOPIC_DOWN = /^\s*(?:압력|하락|급락|약세|부진)\s?(?:은|는|:|：)[^\d,，.;；]{0,14}$/;
const DIRECTION_TOPIC_UP = /^\s*(?:상승|급등|반등|강세)\s?(?:은|는|:|：)[^\d,，.;；]{0,14}$/;
const ANALYSIS_UP = /(?:상승|오른|올라|올랐|급등|반등|강세|높아|뛴|확대)/;
const ANALYSIS_DOWN = /(?:하락|내린|내려|내렸|떨어|급락|약세|낮아|빠진|축소)/;
const RATE_LEVEL_PHRASE = /^\s*(?:에|로|까지|선|대|를|을)?\s*(?:근접|가까|육박|접근|다가|도달|이르|닿|넘|돌파|상회|하회|웃돌|밑돌|수준|부근|안팎)/;

// v57.81 (10/15 07:52 run): VIX's row turned AFTER_HOURS (17.52, +3.85% against 16.87). The prompt keeps in-session rows
// out and REGIME_CONTEXT shows the 10/14 completed close (VIX 16.87, +10.48%), yet the validator compared "VIX +10.48%"
// with the in-session +3.85% — a different session than the one the model was given. For an in-session row the last
// completed close and its own one-session change are an accepted basis too (no 장중 label needed for them). The close
// comes from history.json, one value per market session date: the 10/15 history row repeats the 10/14 US closes
// (cycleEnd 10/14), so "the last two rows" would give a 0% change.
// Live 2026-10-21: the basis keyed each history value by its observedAt date, so WTI's 10/20 settle (stamped at the
// 00:00 ET bar start, carried on the 10/21 row) was read as a 10/20 evening tick and dropped — the basis fell back to
// 10/19 with a 0% change, and "WTI 10/20 종가 -1.80%" from REGIME_CONTEXT was blocked on every run that morning. The
// basis is now the same close series REGIME_CONTEXT prints (buildCloseSeries: fieldMeta.sessionDate, settle-time rank,
// carried-forward rows skipped). Futures and FX trading days end 17:00 ET, so an evening observation belongs to the
// next trade date and that day's settle is already complete.
const ROLLING_SESSION_FIELDS = new Set(['dxy', 'wti', 'gold']);
const NY_HOUR = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', hourCycle: 'h23' });
function observationSessionDate(observedAt, field, zone) {
  const day = sessionDateInMarket(observedAt, zone);
  if (!day || !ROLLING_SESSION_FIELDS.has(field)) return day;
  const ms = Date.parse(observedAt);
  if (!(Number(NY_HOUR.format(new Date(ms))) >= 17)) return day;
  return new Date(Date.parse(`${day}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
}
export function buildCompletedCloseBasis(metricEvidence = [], history = []) {
  const basis = new Map();
  const rows = Array.isArray(history) ? history : [];
  if (!rows.length) return basis;
  for (const row of Array.isArray(metricEvidence) ? metricEvidence : []) {
    if (!row?.session || MARKET_ANALYSIS_CLOSED_SESSIONS.includes(row.session)) continue;
    const field = MARKET_ANALYSIS_HISTORY_FIELDS[row.metricId];
    if (!field) continue;
    const zone = MARKET_ANALYSIS_QUOTE_DEFS.find((def) => def.metricId === row.metricId)?.zone || 'America/New_York';
    const today = observationSessionDate(row.observedAt, field, zone);
    const series = buildCloseSeries(rows, field).filter((point) => !today || point.date < today);
    if (series.length < 2) continue;
    const close = series.at(-1), prior = series.at(-2);
    if (!(prior.value > 0)) continue;
    basis.set(row.evidenceId, { value: close.value, changePct: (close.value / prior.value - 1) * 100, sessionDate: close.date });
  }
  return basis;
}

// The figures the prompt text writes, as whole tokens: "12.53" is not a 2.5, and the parts of a date or a clock time
// ("2026-11-25", "09:30") are not figures.
const CONTEXT_FIGURE = /(?<![\d.,:/]|\d[-−])([+\-−]?)(\d[\d,]*(?:\.\d+)?)(?![\d:/]|[.,]\d|[-−]\d)/g;
function contextFigures(context) {
  return Array.from(String(context || '').matchAll(CONTEXT_FIGURE), ([, sign, digits]) => ({ sign: sign === '+' ? 1 : sign ? -1 : 0, value: Number(digits.replace(/,/g, '')), places: (digits.split('.')[1] || '').length }));
}

/** % moves, bp moves and Korean-name levels checked against each metric's own evidence. */
export function validateAnalysisMetricMentions(text, metricEvidence = [], changes = new Map(), { context = '', closedBasis = new Map() } = {}) {
  const issues = [];
  const written = contextFigures(context);
  // A stated figure the prompt also writes: a prompt figure with at least its decimals that rounds to it (2.53 is a stated
  // 2.5; 2.4 is neither a 2.5 nor a 2.40), with a sign that does not contradict the stated direction.
  const supported = (digits, direction = 0) => {
    const plain = digits.replace(/,/g, '');
    const places = (plain.split('.')[1] || '').length;
    const magnitude = Number(plain), half = 0.5 * 10 ** -places;
    return written.some((figure) => (!direction || !figure.sign || figure.sign === direction) && figure.places >= places && Math.abs(figure.value - magnitude) <= half + 1e-9);
  };
  for (const mention of analysisMetricMentions(text)) {
    const row = metricEvidence.find((item) => item.metricId === mention.metricId);
    if (!row) continue;
    // An invalidation threshold the prompt asks for ("S&P 500이 3% 넘게 하락하면") is a rule,
    // not a reading of today's move — the chat publication guard already reads it this way.
    if (isConditionalNumericSentence(mention.sentence)) continue;
    const rate = row.unit === 'percent';
    const level = Number(row.value);
    const changePct = changes.get(row.evidenceId);
    const toBp = (value, pct) => (Number.isFinite(pct) ? (value - value / (1 + pct / 100)) * 100 : null);
    const bpChange = rate ? toBp(level, changePct) : null;
    const inSession = !!row.session && !MARKET_ANALYSIS_CLOSED_SESSIONS.includes(row.session);
    const closed = inSession ? closedBasis.get(row.evidenceId) || null : null;
    const closedBp = rate && closed ? toBp(closed.value, closed.changePct) : null;
    let usedIntraday = false;
    let levelSeen = false;
    let directionTopicSeen = false; // the opening topic word qualifies the clause's first signed move only
    let previousEnd = -1;
    for (const match of mention.clause.matchAll(/([+\-−±]?)(\d[\d,]*(?:\.\d+)?)\s*(%포인트|%p|bps|bp|포인트|%)?/gi)) {
      const [, sign, digits, suffix = ''] = match;
      const after = mention.clause.slice(match.index + match[0].length, match.index + match[0].length + 14);
      // One date/time/count rule shared with the label-level reader (10월·오후 3시 are not levels).
      if (isNonMetricNumber(mention.clause, match.index, match[0].length) || /^(?:%p|%포인트|포인트)$/i.test(suffix)) continue;
      // review: a multi-period move ("20일 동안 8.2% 하락") or a share ("40%를 차지") is not the one-session change.
      const before = mention.clause.slice(Math.max(0, match.index - 16), match.index);
      // "10월 16일 +5%" is a dated one-session move, not a period — a day of the month does not
      // switch the check off (the prompt asks for dated close moves).
      if (/(?:(?<!월\s?\d?)\d\s?일|\d\s?(?:주|개월|년|거래일|세션)|연초|연간|올해|분기|월간|주간)[^\d]{0,8}$/.test(before) || /^\s*(?:를|을|의|가|이)?\s*(?:차지|비중|비율|확률|가능성|점유)/.test(after)) continue;
      // "변동성지수 +10.48%, 미국 주가지수 -1.11%" — the number after a list comma belongs to the next item.
      if (previousEnd >= 0 && LIST_ITEM_BREAK.test(mention.clause.slice(previousEnd, match.index))) break;
      previousEnd = match.index + match[0].length;
      const magnitude = Number(digits.replace(/,/g, ''));
      if (!Number.isFinite(magnitude)) continue;
      // A direction word attached to a signed move must agree with its sign
      // ("+6.01%로 하락", "압력은 반도체(SOXX) 11/11 종가 +6.01%"). Only the predicate right after the number and the
      // sentence's opening topic are read, so "금리 +10bp 상승이 주가에 하락 압력" is not a contradiction.
      if ((sign === '+' || sign === '-' || sign === '−') && /^(?:%|bps?)$/i.test(suffix)) {
        const signed = sign === '+' ? 1 : -1;
        const stated = DIRECTION_AFTER_UP.test(after) ? 1 : DIRECTION_AFTER_DOWN.test(after) ? -1
          : !directionTopicSeen ? (DIRECTION_TOPIC_UP.test(mention.lead) ? 1 : DIRECTION_TOPIC_DOWN.test(mention.lead) ? -1 : 0) : 0;
        directionTopicSeen = true;
        if (stated && stated !== signed) issues.push(`direction-sign-contradiction:${row.metricId}`);
      }
      // A rate level the text approaches or crosses ("10년물 금리가 5%에 근접한 가운데 주가가 내렸다") is a level: the
      // direction word after it belongs to the next subject, so it is not read as the rate's own change in percent.
      const levelPhrase = rate && suffix === '%' && !sign && RATE_LEVEL_PHRASE.test(after);
      const direction = sign === '-' || sign === '−' ? -1 : sign === '+' ? 1 : levelPhrase ? 0 : ANALYSIS_DOWN.test(after) ? -1 : ANALYSIS_UP.test(after) ? 1 : 0;
      const moved = direction !== 0;
      const stated = direction ? direction * magnitude : magnitude;
      if (/^bps?$/i.test(suffix)) {
        const bpGap = (bp) => (bp == null ? Infinity : direction ? Math.abs(stated - bp) : Math.abs(magnitude - Math.abs(bp)));
        const bpOk = (bp) => bpGap(bp) <= Math.max(1, Math.abs(bp) * 0.25);
        if (rate && bpChange != null && !bpOk(bpChange) && !(closedBp != null && bpOk(closedBp)) && !supported(digits, direction)) issues.push(`metric-change-mismatch:${row.metricId}`);
        continue;
      }
      if (suffix === '%') {
        if (rate) {
          if (moved) issues.push(`rate-change-not-bp:${row.metricId}`);
          else if (!mention.latin && Math.abs(magnitude - level) > 0.15 && !(closed && Math.abs(magnitude - closed.value) <= 0.15) && !supported(digits)) issues.push(`metric-value-mismatch:${row.metricId}`);
          continue;
        }
        if (!Number.isFinite(changePct) && !closed) continue;
        // v57.50 (live 10/13): KOSPI fell 5.46% and the commentary was blocked for "5% 이상 급락", the wording of the
        // news it cited. A bound ("N% 이상/넘게") holds when the move reaches N; an approximation ("약·거의 N%",
        // "N% 가까이/안팎/가량") holds within max(0.5, 10%) of N. The direction must still agree when one is stated.
        const bound = /^\s*(?:이상|넘게|넘는|넘어|초과|웃도)/.test(after);
        const approx = /(?:약|거의|대략|무려)\s*$/.test(before) || /^\s*(?:가까이|가량|안팎|내외|정도|근처)/.test(after);
        const movesLike = (pct) => {
          if (!Number.isFinite(pct)) return false;
          const sameWay = !direction || Math.sign(pct) === direction || pct === 0;
          return bound ? sameWay && Math.abs(pct) >= magnitude - 0.15
            : approx ? sameWay && Math.abs(Math.abs(pct) - magnitude) <= Math.max(0.5, magnitude * 0.1)
              : direction ? Math.abs(stated - pct) <= 0.15 : Math.abs(magnitude - Math.abs(pct)) <= 0.15;
        };
        if (movesLike(changePct)) usedIntraday = usedIntraday || inSession;
        else if (!(closed && movesLike(closed.changePct)) && !supported(digits, direction)) issues.push(`metric-change-mismatch:${row.metricId}`);
        continue;
      }
      if (moved || levelSeen) continue;
      levelSeen = true;
      const tolerance = Math.max(rate ? 0.15 : 0.5, Math.abs(level) * 0.02);
      if (Math.abs(magnitude - level) <= tolerance) usedIntraday = usedIntraday || inSession;
      else if (!(closed && Math.abs(magnitude - closed.value) <= Math.max(rate ? 0.15 : 0.5, Math.abs(closed.value) * 0.02)) && !mention.latin && !supported(digits)) issues.push(`metric-value-mismatch:${row.metricId}`);
    }
    if (usedIntraday && !(/장중/.test(mention.sentence) && /\d{1,2}:\d{2}|\d{1,2}시(?:\s?\d{1,2}분)?/.test(mention.sentence))) issues.push(`intraday-time-missing:${row.metricId}`);
  }
  return [...new Set(issues)];
}

// v59.72 (owner 11/07: keep what to watch, do not ban it): a reader duty ("…여부를 확인해야 합니다") is rewritten to a
// declarative ending ("…확인할 대목입니다"); the prompt does not forbid it and the validator does not block it.
export function softenReaderDuty(text) {
  return String(text ?? '')
    .replace(/(확인|점검|주시)\s*(?:해야\s*합니다|할\s*필요가\s*있습니다)/g, '$1할 대목입니다')
    .replace(/(살펴|지켜)\s*(?:봐야\s*합니다|볼\s*필요가\s*있습니다)/g, '$1볼 대목입니다');
}

// M06: typed admission for the claims the prompt forbids or the evidence can disprove. These are blocking issues.
// v60.24 (owner 2026-11-17: sentence validation should not block; connecting thin evidence and saying so is part of the
// job): an interpretation whose ground is thin is not a fact the data can disprove. A likelihood word without a ground
// kind and a past frequency without a sample are measured as warnings (analysisInterpretationWarnings), never blocked.
// One copy of both patterns for every lane (src/ai/reading/reading-core.js).
const ANALYSIS_TRADE_INSTRUCTION = READING_TRADE_INSTRUCTION;
const ANALYSIS_PROBABILITY = READING_PROBABILITY;
// A likelihood in words stands on one of the ground kinds the prompt names (src/domain/content/likelihood-grounds.js), in
// its own sentence or the one before it. "더 높아 보입니다" is the prompt's own example, so a degree word between the
// particle and the adjective is read too.
const LIKELIHOOD_WORDS = /(?:가능성|확률)(?:이|은|도)?\s?(?:(?:더|더욱|훨씬|조금|다소|상대적으로|가장)\s)?(?:높|낮|크|작|커|적)/;
const REPORTED_LIKELIHOOD = /(?:가능성|확률)(?:이|은|도)?\s?(?:(?:더|더욱|훨씬|조금|다소|상대적으로|가장)\s)?(?:높|낮|크|작|커|적)[가-힣]{0,4}?(?:다는|다고|라는|라고)\s?(?:[가-힣]+\s)?(?:발언|보도|언급|관측|전언|소식|입장|발표)/;
const analysisSentences = (body) => String(body ?? '').replace(/\[[^\]]*\]/g, '').split(/(?<=[.?!。])\s+|\n+/);
/** The sentences whose own likelihood word has no ground kind in that sentence or the one before it. */
function ungroundedLikelihoodSentences(body) {
  const sentences = analysisSentences(body);
  return sentences.filter((sentence, index) => {
    // A likelihood inside an attributed statement ("추가 공격 가능성이 낮다는 발언이 … 거론됐고") is the report's content,
    // not this reading's own forecast.
    const reported = REPORTED_LIKELIHOOD.test(sentence) && /보도|발언|전했|밝혔|말했|따르면|거론/.test(sentence);
    return LIKELIHOOD_WORDS.test(sentence) && !reported && !likelihoodGroundOf(`${sentences[index - 1] || ''} ${sentence}`);
  });
}
/** Interpretation-class warnings: a likelihood in words without its ground kind, a past frequency without a sample size
 *  ("과거엔 대부분 반등"). Measured on the published reading (semanticWarnings); they never block it. */
export function analysisInterpretationWarnings(body) {
  const warnings = [];
  if (ungroundedLikelihoodSentences(body).length) warnings.push('likelihood-qualitative');
  if (analysisSentences(body).some((sentence) => /과거/.test(sentence) && /대부분|대체로|자주|흔히/.test(sentence) && !/\d+\s*(?:번|회|건|차례)|표본/.test(sentence))) warnings.push('frequency-without-sample');
  return warnings;
}
export function validateAnalysisAdmission(body, { changes = new Map(), context = '' } = {}) {
  const issues = [];
  if (ANALYSIS_TRADE_INSTRUCTION.test(body)) issues.push('trade-instruction');
  if (ANALYSIS_PROBABILITY.test(body)) issues.push('probability-claim');
  // Condition counts must be well-formed and, when a regime context was supplied, appear in it.
  for (const match of body.matchAll(/(\d+)\s*\/\s*(\d+)\s*(?:개)?\s*(?:조건|충족)|(?:조건|부합|충족)\s*(\d+)\s*\/\s*(\d+)/g)) { // T06: "현재 조건 충족 n/m" (v57.72 wording; 부합 kept for older text)
    const met = Number(match[1] ?? match[3]); const total = Number(match[2] ?? match[4]);
    if (!(total > 0) || met > total || total > 10) issues.push('condition-count-invalid');
    else if (context && !new RegExp(String.raw`(?:조건\s*${met}\s*/\s*${total}|${met}\s*/\s*${total})`).test(context)) issues.push('condition-count-unsupported');
  }
  // Day-over-day change: a stated "변화/상승/하락 x%" near a label must match the evidence change within 0.15%p.
  for (const match of body.matchAll(/(?:변화율|등락률|상승률|하락률|변화|등락)\s*(?:은|는|이|가|률은)?\s*([+\-−]?\d+(?:\.\d+)?)\s*%/g)) {
    const stated = Number(match[1].replace('−', '-'));
    if (Math.abs(stated) > 25) { issues.push('change-implausible'); continue; }
    // A multi-day change quoted from the regime context (e.g. 20일 변화) is supported by that context.
    const inContext = context && context.includes(String(Math.abs(stated)));
    if (changes.size && !inContext && ![...changes.values()].some((value) => Math.abs(Math.abs(value) - Math.abs(stated)) <= 0.15)) issues.push('change-unsupported');
  }
  return [...new Set(issues)];
}

function analysisContextHasNumber(context, value) {
  if (!context || !Number.isFinite(value)) return false;
  const forms = new Set([String(value), value.toLocaleString('en-US', { maximumFractionDigits: 6 })]);
  return [...forms].some((form) => new RegExp(`(?<![\\d.,-])${form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\d])`).test(context));
}

const ANALYSIS_REFERENCE_LEVEL = /^\s*[(（]?\s*(?:\d+\s*일\s*(?:선|이동평균|평균)|이동평균|이평|고점|저점|평균|전일|직전|지지|저항|대비|52주)/;
const DATED_BASE_BEFORE = /(?:\d{1,2}\/\d{1,2}|\d{1,2}월\s?\d{1,2}일)\s*(?:종가\s*)?$/;
const DATED_BASE_AFTER = /^\s*\)?\s*(?:에서|부터|보다|대비|이후)/;
export function analysisNumberMarkedAsReference(body, value) {
  const forms = new Set([String(value), Number(value).toLocaleString('en-US', { maximumFractionDigits: 6 })]);
  const text = String(body || '');
  for (const form of forms) {
    const pattern = new RegExp(`(?<![\\d.,-])${form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\d])`, 'g');
    let match;
    while ((match = pattern.exec(text))) {
      const before = text.slice(Math.max(0, match.index - 16), match.index);
      if (/(?:일선|이동평균|이평|고점|저점|평균|전일|직전|지지|저항|52주)\s*$|(?:일선|이동평균|고점|저점)\D{0,6}$/.test(before)) return true;
      if (ANALYSIS_REFERENCE_LEVEL.test(text.slice(match.index + match[0].length))) return true;
      // REGIME_CONTEXT now gives a move's dated base ("SOXX는 11/6 136.53에서 +13.8% 오른 뒤", "5거래일 전(11/4
      // 16.61)보다 +5% 높아"); copied verbatim it failed metric-value-mismatch. A dated level the move starts from is a
      // reference; a dated level written as the current one ("S&P 500 11/14 7,650입니다") still is not.
      if (DATED_BASE_BEFORE.test(before) && DATED_BASE_AFTER.test(text.slice(match.index + match[0].length))) return true;
    }
  }
  return false;
}

// A reading attributes a cause when one clause names the news it rests on and does not refuse it in the same
// clause. The prompt asks for a hedge ("가능한 해석 중 하나"), and a hedge after a comma or 지만 ("…가 배경으로 거론됐지만,
// 확정 원인은 확인되지 않았다") is not a refusal of the clause that attributes. "속보"·"뉴스" are the prompt's own labels for
// the post-08:00 headlines. A bare refusal ("보도만으로는 원인을 단정할 수 없다") still does not count.
// NARRATIVE_CONTEXT is attributed as a relay ("리서치 채널 중계에 따르면"), not as a headline.
const ATTRIBUTION_MARKER = /헤드라인|보도|기사|언론|속보|뉴스|중계|according to|headline|reported/i;
const ATTRIBUTION_REFUSAL = /단정할\s?수\s?없|알\s?수\s?없|확인되지\s?않/;
export function analysisAttributesCause(body) {
  return String(body || '').replace(/\[[^\]]*\]/g, '').split(/(?<=[.?!。])\s+|\n+/)
    .some((sentence) => sentence.split(/[,，;；]|(?<=지만|으나|는데|면서)\s/)
      .some((clause) => ATTRIBUTION_MARKER.test(clause) && !ATTRIBUTION_REFUSAL.test(clause)));
}

// The published reading said 「미국은 인공지능 인프라·반도체가 거시 부담에도 주도」 the week the
// Nasdaq-100 fell 3.9% in five sessions and the Russell 2000 slipped under its 200-day line. While the regime context
// carries the leadership-break flag (regime-scenarios renderMarketScenarioContext), a sentence saying semis/AI lead is
// rejected unless it names the recent drop. Narrow on purpose: quoted titles and conditional sentences are not claims.
export const LEADERSHIP_BREAK_FLAG = /주도 영역 이탈\(leadershipBreak\): (?:예|확산 미확인)/; // Weak leaders count too
const LEADER_SUBJECT = /반도체|인공지능|(?<![A-Za-z])AI(?![A-Za-z])|빅테크|대형 기술주/;
const LEADS_CLAIM = /주도|이끌|이끄|견인|앞장/;
const LEADER_DROP_NAMED = /하락|급락|약세|밀리|밀려|밀렸|떨어|꺾이|꺾여|꺾였|조정|낙폭|약해|부진|이탈|[-−]\s?\d/;
const LEADER_CONDITIONAL = /(?:하면|한다면|할\s?경우|는지|인지|일지|할지)/;
const LEADER_REBOUND_REPORTED = /반등|되돌|만회|반전/;
export function leadershipClaimIssues(body, { context = '', leadershipBreak = LEADERSHIP_BREAK_FLAG.test(String(context || '')) } = {}) {
  if (!leadershipBreak) return [];
  const asserted = String(body || '').replace(/\[[^\]]*\]|「[^」]*」|'[^']*'|"[^"]*"/g, '');
  // A reported driver of the day's rebound ("보도에 따르면 AI 설비투자 확대 전망이 반도체 반등을 이끌었다") is the
  // news being attributed, not a claim that the leaders still lead; it is kept apart from the structural claim.
  const claim = asserted.split(/(?<=[.?!。])\s+|\n+/).some((sentence) => LEADER_SUBJECT.test(sentence) && LEADS_CLAIM.test(sentence)
    && !LEADER_DROP_NAMED.test(sentence) && !LEADER_CONDITIONAL.test(sentence)
    && !(ATTRIBUTION_MARKER.test(sentence) && LEADER_REBOUND_REPORTED.test(sentence)));
  return claim ? ['leadership-claim-during-break'] : [];
}

// v57.81 (portfolio/KR audit): the reading said "신용 스프레드 확대가 부담" while the packet's credit axis was 중립. A state
// word for an axis must match the axis state the packet (REGIME_CONTEXT "id: state — …" lines) carries; conditional and
// quoted sentences are not claims. Only 양호/안정 and 부담 are checked — plain descriptions ("낮지만") are left alone.
const AXIS_CLAIMS = Object.freeze([
  // 불안정 is a burden word, not 안정; 신용융자/잔고 is Korean margin debt, not the credit axis; the gap stops
  // at another axis or a contrast, so "하이일드 스프레드와 달리 변동성은 안정" is not a credit claim.
  ['credit', /(?:신용(?!\s?(?:융자|잔고|거래))|스프레드|하이일드|HY)(?:(?!변동성|추세|금리|시장\s?폭|달리|반면)[^.。\n,]){0,14}?(부담|스트레스|불안정|안정|양호)/],
  ['trend', /추세(?:는|가|도)?\s?(양호|부담)/],
  ['volatility', /변동성(?:은|이|도)?\s?(?:지표\s?)?(안정|양호|부담)/],
  ['rates', /(?:장기)?금리(?:는|가|도)?\s?(?:상승이\s?)?(양호|부담)/],
  ['breadth', /시장\s?폭(?:은|이|도)?\s?(양호|부담)/]
]);
// 안정 says the axis is not under stress: it fits 양호 and 중립 alike ("신용·변동성은 안정적" with volatility in its
// ordinary range) and contradicts only 부담. 양호 and the burden words name one state.
const CLAIM_STATE = Object.freeze({ 부담: ['burden'], 스트레스: ['burden'], 불안정: ['burden'], 안정: ['favorable', 'neutral'], 양호: ['favorable'] });
// The rest of the clause says the state is absent ("시장 폭 부담과 신용 또는 변동성 부담이 빠져 있어").
const CLAIM_ABSENT_LATER = /빠져\s?있|빠진|빠졌|없(?:어|으|습|다|는)|부재|미충족|나타나지|확인되지/;
const CLAIM_CONDITIONAL = /(?:하면|한다면|할\s?경우|된다면|되면|는지|인지|수\s?있|지\s?않|아니)/;
// An easing verb after the state word ("스트레스가 완화됐다") reports the state receding, not holding.
const CLAIM_NEGATED = /^\s?(?:조건\s?)?(?:은|는|이|가)?\s?(?:아직\s?)?(?:미충족|충족되지|충족 못|빠[짐져졌]|아님|완화|줄|축소|해소|누그러)/;
export function packetAxisStates(context = '') {
  const states = {};
  for (const match of String(context || '').matchAll(/^(trend|breadth|volatility|rates|credit|commodities|korea): (favorable|neutral|burden|unknown)\b/gm)) states[match[1]] = match[2];
  return states;
}
export function axisStateClaimIssues(body, { context = '' } = {}) {
  const states = packetAxisStates(context);
  if (!Object.keys(states).length) return [];
  const asserted = String(body || '').replace(/\[[^\]]*\]|「[^」]*」|'[^']*'|"[^"]*"/g, '');
  const issues = [];
  for (const sentence of asserted.split(/(?<=[.?!。])\s+|\n+/)) {
    if (CLAIM_CONDITIONAL.test(sentence)) continue;
    for (const [axis, pattern] of AXIS_CLAIMS) {
      const match = sentence.match(pattern);
      // Live 2026-10-21: the packet's own condition labels ("추세 부담 미충족", "신용 안정 미충족", "추세 부담이 아직 빠짐")
      // were read as claims of that state. A state word negated right after it is not a claim.
      if (match && CLAIM_NEGATED.test(sentence.slice(match.index + match[0].length, match.index + match[0].length + 12))) continue;
      if (match && CLAIM_ABSENT_LATER.test(sentence.slice(match.index + match[0].length).split(/[,;，；]/)[0])) continue;
      const claimed = CLAIM_STATE[match?.[1]];
      if (claimed && states[axis] && states[axis] !== 'unknown' && !claimed.includes(states[axis])) issues.push(`axis-state-contradiction:${axis}`);
    }
  }
  return [...new Set(issues)];
}

// A sentence that sets the Korean and US markets side by side while their latest closes are different sessions
// (KOSPI 10/15 vs S&P 500 10/14) names both dates ("10/15", "10월 15일").
const KR_MARKET = /코스피|코스닥|KOSPI|KOSDAQ|한국\s?증시/i;
const US_MARKET = /S&P|에스앤피|나스닥|다우|미국\s?(?:증시|주식|지수|주가)|뉴욕\s?증시/i;
const dateForms = (iso) => {
  const [, m, d] = String(iso || '').split('-').map(Number);
  const pad = (n) => String(n).padStart(2, '0');
  return m && d ? [`${m}/${d}`, `${pad(m)}/${pad(d)}`, `${m}월 ${d}일`, `${m}월${d}일`] : [];
};
export function crossMarketDateIssues(body, { krDate = null, usDate = null } = {}) {
  if (!krDate || !usDate || krDate === usDate) return [];
  const asserted = String(body || '').replace(/\[[^\]]*\]/g, '');
  const missing = asserted.split(/(?<=[.?!。])\s+|\n+/).some((sentence) => KR_MARKET.test(sentence) && US_MARKET.test(sentence)
    // The digits of an index name (S&P 500, 코스피200, 나스닥100) are not a figure.
    && /\d/.test(sentence.replace(/S&P\s?500|코스피\s?200|KOSPI\s?200|나스닥\s?100|NASDAQ\s?100|다우\s?30/gi, ''))
    && !(dateForms(krDate).some((form) => sentence.includes(form)) && dateForms(usDate).some((form) => sentence.includes(form))));
  return missing ? ['cross-market-session-dates-missing'] : [];
}

// v57.81 (themes audit): a theme or sector the packet itself shows down 3% or more over five sessions is not called
// "주도" unless the sentence names that drop. Five-session returns come from the packet only: the sector rotation rows
// (data.rotationHistory weeklyPct) and theme lines carrying "5거래일 x%" (theme-playbook.js context, rotation text).
export const THEME_LEAD_DROP_PCT = -3;
const SECTOR_ETF_WORDS = Object.freeze({
  SOXX: ['반도체'], SMH: ['반도체'], XLK: ['기술주', '정보기술', '기술 섹터', '기술 업종'], IGV: ['소프트웨어'], XLE: ['에너지'], XLF: ['금융'], XLV: ['헬스케어'],
  XLI: ['산업재'], XLY: ['임의소비재', '경기소비재'], XLP: ['필수소비재'], XLU: ['유틸리티'], XLB: ['소재'], XLRE: ['부동산', '리츠'], XLC: ['통신서비스', '통신']
});
function packetFiveSessionMoves({ context = '', data = null } = {}) {
  const moves = [];
  for (const [symbol, row] of Object.entries(data?.rotationHistory?.items || {})) {
    const value = Number(row?.weeklyPct);
    if (row && row.weeklyPct != null && Number.isFinite(value)) moves.push({ names: [symbol, ...(SECTOR_ETF_WORDS[symbol] || [])], value });
  }
  const text = String(context || '');
  const add = (label, raw) => {
    const value = Number(String(raw).replace('−', '-'));
    if (!Number.isFinite(value)) return;
    const names = String(label).split('/').map((part) => part.trim()).filter((part) => part.length >= 2);
    moves.push({ names: [...names, ...names.filter((name) => /(?<![A-Za-z])AI(?![A-Za-z])/.test(name)).map((name) => name.replace(/(?<![A-Za-z])AI(?![A-Za-z])/, '인공지능'))], value });
  };
  for (const match of text.matchAll(/^- \[(?:US|KR)\] ([^:\n]+): [^\n]*?5거래일 ([+\-−]?\d+(?:\.\d+)?)%/gm)) add(match[1], match[2]);
  // "강한 쪽 광통신/포토닉스(+4.8%, 5거래일 -13.8%)": the name is the last word (or two, for "AI 인프라/…") before "(".
  for (const match of text.matchAll(/([가-힣A-Za-z0-9/ ]{2,40})\([^()\n]*?5거래일 ([+\-−]?\d+(?:\.\d+)?)%/g)) {
    const words = match[1].trim().split(/\s+/);
    add(words.at(-1), match[2]);
    if (words.length >= 2 && /^[A-Za-z]{1,4}$/.test(words.at(-2))) add(words.slice(-2).join(' '), match[2]); // "AI 인프라/…"
  }
  return moves;
}
const THEME_LEAD_CONDITIONAL = /(?:다면|하면|되면|할\s?경우|는지|인지|일지|할지)/;
export function themeLeadClaimIssues(body, { context = '', data = null } = {}) {
  const dropped = packetFiveSessionMoves({ context, data }).filter((move) => move.value <= THEME_LEAD_DROP_PCT);
  if (!dropped.length) return [];
  const asserted = String(body || '').replace(/\[[^\]]*\]|「[^」]*」|'[^']*'|"[^"]*"/g, '');
  const issues = [];
  for (const sentence of asserted.split(/(?<=[.?!。])\s+|\n+/)) {
    if (!LEADS_CLAIM.test(sentence) || LEADER_DROP_NAMED.test(sentence) || THEME_LEAD_CONDITIONAL.test(sentence)) continue;
    if (ATTRIBUTION_MARKER.test(sentence) && LEADER_REBOUND_REPORTED.test(sentence)) continue; // a reported rebound driver
    for (const move of dropped) {
      const name = move.names.find((word) => sentence.includes(word));
      if (name) issues.push(`theme-lead-claim-after-5d-drop:${name}`);
    }
  }
  return [...new Set(issues)];
}

// v59.85 (macro/AI review): one rule for "an easing claim contradicts the evidence", shared by the body validator and the
// daily sentence gate. With the screen's core-inflation direction (macro-read coreInflationRead) an easing assertion
// stands only when that direction is 둔화; without it, the v57.69 rule (headline or core CPI year-over-year rose) holds.
export function inflationEasingContradicts(macroNow = {}, direction = null) {
  const state = direction?.state;
  if (state && state !== 'unknown') return state !== 'down';
  return Number(macroNow?.cpiDelta) > 0 || Number(macroNow?.coreCpiDelta) > 0;
}

/** The other side of the same rule: with the direction slowing, split or held, an unqualified "물가 재가속" is not the screen's
 *  reading. Only a known direction blocks it (no year-over-year fallback: a one-month rise is not a re-acceleration). */
export function inflationReaccelContradicts(direction = null) {
  const state = direction?.state;
  return !!state && state !== 'unknown' && state !== 'up';
}
// An unqualified assertion: 물가/인플레이션 as the subject. A named measure ("근원 CPI는 재가속") says which one and is allowed.
// A conditional or scenario sentence ("물가 재가속 경로라면 …", "재가속되고 있는지", "재가속되고 있을 가능성") describes a branch,
// not the present. The marker must sit on the 재가속 predicate itself (its own word and the next one) or in a condition that
// opens the sentence before it ("CPI가 웃돌 경우 물가 재가속 신호…"). A hedge in a later clause ("물가가 재가속되고 있어 금리가
// 더 오를 수 있습니다") qualifies the consequence, not the assertion, so it no longer excuses it.
const CONDITIONAL_PREDICATE_TAIL = /^\S*(?:\s+\S+)?/;
const CONDITIONAL_TAIL_MARKER = /(?:라면|다면|이면|으면|경우|시나리오|가능성|는지|ㄹ지|을지|할지|될지|위험|을\s*수(?:\s|$))/;
const CONDITIONAL_LEAD_MARKER = /(?:라면|다면|이면|으면|면\s|경우|시나리오|만약|만일)/;
function reaccelAssertedUnconditionally(sentence) {
  const match = INFLATION_REACCEL_ASSERTION.exec(sentence);
  if (!match) return false;
  const lead = sentence.slice(0, match.index);
  const tail = sentence.slice(match.index + match[0].length).match(CONDITIONAL_PREDICATE_TAIL)?.[0] || '';
  return !CONDITIONAL_LEAD_MARKER.test(lead) && !CONDITIONAL_TAIL_MARKER.test(match[0] + tail);
}
/** True when a sentence asserts, unconditionally, that inflation is re-accelerating. */
export const assertsInflationReaccel = (text) => String(text || '').split(/(?<=[.!?。])\s+|\n+/)
  .some(reaccelAssertedUnconditionally);
export const INFLATION_REACCEL_ASSERTION = /(?:물가|인플레이션)(?:가|는|이|은)?\s?(?:다시\s?)?(?:재가속|가속|빨라지)(?:되고|하고|고)\s?있|(?:물가|인플레이션)\s?재가속\s?(?:경로|흐름|추세|국면|신호)|(?:물가|인플레이션)(?:가|는|이|은)?\s?(?:다시\s?)?재가속(?:됐|했|되었|하였)/;

export const EVIDENCE_TAG_AS_NOUN = /\[[^\]\n]*\](?:의|과|와|에서|에|으로|로|은|는|이|가|을|를)(?=[\s,.])/;
export function validateMarketAnalysisText(text, data, snapshot = null, { context = '', history = [], inflationDirection = null } = {}) {
  const issues = [];
  // `warnings` never withholds the analysis; it names what the reader must treat
  // carefully. Blocking is reserved for claims that can be wrong (values, units, scale).
  const warnings = [];
  const value = Number(data?.macro?.nfp);
  const body = String(text || '').trim();
  const metricEvidence = buildMarketAnalysisEvidence(data, { snapshot });
  if (!body) issues.push('empty');
  if (PROMPT_SECTION_LABEL.test(body)) issues.push('prompt-label-leak');
  // A citation tag used as a noun leaves a bare particle once the tag is stripped ("이 움직임은 [regime-context]의 …" → "이 움직임은의", 12/9).
  if (EVIDENCE_TAG_AS_NOUN.test(body)) issues.push('evidence-tag-as-noun');
  if (metricEvidence.length < 2) issues.push('metric-evidence-insufficient');
  const changes = new Map(snapshotEvidenceRows(snapshot).filter(row => row?.evidenceId && readNumber(row.changePct) != null) /* v59.49: null is missing, not 0 */.map(row => [row.evidenceId, Number(row.changePct)]));
  const closedBasis = buildCompletedCloseBasis(metricEvidence, history);
  const levelTolerance = (unit, value) => Math.max(unit === 'percent' ? 0.15 : 0.5, Math.abs(Number(value)) * 0.02);
  issues.push(...validateAnalysisAdmission(body, { changes, context }));
  warnings.push(...analysisInterpretationWarnings(body));
  // "a concise Korean market analysis" produced an English analysis *of the Korean
  // market*. The product is Korean; English prose is not publishable.
  // Count prose only — the prompt asks for evidence ids, and tickers (SPX, VIX, DXY, WTI)
  // are Latin by nature, so a Korean answer that cites them was read as English.
  const allMetricLabels = [...MARKET_ANALYSIS_QUOTE_DEFS, ...MARKET_ANALYSIS_MACRO_DEFS]
    .flatMap(def => [def.label, ...(def.aliases || [])]);
  // Remove known metric labels, not arbitrary uppercase English sentences.
  const prose = analysisProse(body, allMetricLabels);
  const hangul = (prose.match(/[가-힣]/g) || []).length;
  const latin = (prose.match(/[A-Za-z]/g) || []).length;
  if (body && latin >= 30 && hangul < latin * 0.6) issues.push('language-not-korean');
  for (const row of metricEvidence) {
    if (!row.session || MARKET_ANALYSIS_CLOSED_SESSIONS.includes(row.session)) continue;
    const label = String(row.label || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const wording = label ? body.match(new RegExp(`${label}((?:(?![.。,]\\s|\\n|이고|이며|[A-Z]{2,}).){0,40})(?:마감|종가|closed|closing|close at)`)) : null;
    if (!wording) continue;
    // "종가" is right when the number it qualifies is the last completed close (or its change), not the in-session value.
    const closed = closedBasis.get(row.evidenceId);
    const tail = body.slice(wording.index + wording[0].length, wording.index + wording[0].length + 16).split(/[,，;；\n]|(?<!\d)[.。](?!\d)/)[0]; // "10/14 종가 16.87"
    const quotesClose = closed && [...`${wording[1]} ${tail}`.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((match) => Number(match[0].replace(/,/g, '')))
      .some((number) => Math.abs(number - closed.value) <= levelTolerance(row.unit, closed.value) || Math.abs(number - Math.abs(closed.changePct)) <= 0.15);
    if (!quotesClose) issues.push(`session-wording-mismatch:${row.metricId}`);
  }
  // Proximity is an ambiguity signal, not a false number: a correct sentence that lists
  // VIX and Fear & Greed together is not a fabrication. The precise guard is
  // `metric-value-mismatch`, which compares the stated number with its own evidence row.
  if (/(?:VIX[\s\S]{0,60}(?:Fear\s*&?\s*Greed|fear\s+and\s+greed)|(?:Fear\s*&?\s*Greed|fear\s+and\s+greed)[\s\S]{0,60}VIX)/i.test(body)) {
    warnings.push('metric-identity-proximity:vix-vs-fear-greed');
  }
  for (const def of [...MARKET_ANALYSIS_QUOTE_DEFS, ...MARKET_ANALYSIS_MACRO_DEFS]) {
    const row = metricEvidence.find(item => item.metricId === def.metricId);
    if (!row) continue;
    const levels = analysisLevelsAfterLabels(body, [def.label, ...(def.aliases || [])], { allLabels: allMetricLabels, unit: row.unit });
    // Tolerance follows the unit the evidence actually carries (canonical snapshot
    // unit when available), not the duplicated def table.
    const tolerance = levelTolerance(row.unit, row.value); // 5% let SPX 7,500 pass for 7,816
    // The same context exception as validateAnalysisMetricMentions (a value quoted from REGIME_CONTEXT), bounded to
    // a whole number so "10" does not pass because "100" or "2026-10" appears somewhere in the context.
    // Review: the exception also needs the text to mark the number as a reference level (moving average, high, prior
    // close …) so a context value written as the current level ("S&P 500 7,650") is still blocked.
    const referenced = (mentioned) => analysisContextHasNumber(context, mentioned) && analysisNumberMarkedAsReference(body, mentioned);
    // An in-session row also accepts its last completed close (buildCompletedCloseBasis).
    const closed = closedBasis.get(row.evidenceId);
    const atClose = (mentioned) => !!closed && Math.abs(mentioned - closed.value) <= levelTolerance(row.unit, closed.value);
    if (levels.some(mentioned => Math.abs(mentioned - Number(row.value)) > tolerance && !atClose(mentioned) && !referenced(mentioned))) issues.push(`metric-value-mismatch:${def.metricId}`);
  }
  // T03/T08: % moves against each metric's own changePct, rates in bp only, Korean metric names, 장중 + time for in-session values.
  issues.push(...validateAnalysisMetricMentions(body, metricEvidence, changes, { context, closedBasis }));
  // PAYEMS delta is stored in thousands. A model may mention NFP without a
  // number, but if it writes one, reject the known 10x forms before publish.
  if (Number.isFinite(value) && /NFP|nonfarm|비농업|고용/i.test(body)) {
    const abs = Math.abs(value);
    const fmt = (n) => String(Math.round(n * 100) / 100).replace(/\.0+$/, '');
    const wrongTenThousand = new RegExp(`\\b${fmt(abs)}\\s*만(?:명)?`, 'i');
    const wrongThousands = new RegExp(`\\b${fmt(abs * 10)}\\s*(?:천|k)\\b`, 'i');
    const wrongPersons = new RegExp(`\\b${fmt(abs * 10000).replace('.', '[.,]?')}\\s*명?\\b`, 'i');
    if (wrongTenThousand.test(body) || wrongThousands.test(body) || wrongPersons.test(body)) {
      issues.push('nfp-scale-mismatch');
    }
  }
  const nfpMention = _analysisNumberAfterLabel(body, ['NFP', 'nonfarm payroll']);
  if (Number.isFinite(value) && Number.isFinite(nfpMention) && Math.abs(nfpMention) > Math.max(1, Math.abs(value)) * 100) {
    issues.push('nfp-scale-mismatch');
  }
  // The causal detector was an English word list, so Korean causal prose
  // ("금리 우려 때문입니다") was never recognised as causal and the attribution disclosure below
  // could not fire for the language most of this product's narrative is written in. The Korean
  // branch is a separate regex on purpose: `\b` is ASCII-anchored and never matches around Hangul,
  // so wrapping both languages in one `\b(?:…)\b` would silently disable the Korean half.
  const causalClaimEn = /\b(?:because|due to|driven by|led by|after|following|amid|risk|supports?|weakened|strengthened)\b/i
    .test(body);
  const causalClaimKo = /(?:때문|원인|이유|영향|배경|여파|기인|인해|인한|따른|우려|주도|견인)/.test(body);
  const causalClaim = causalClaimEn || causalClaimKo;
  // article-level causal evidence is impossible under the declared headline-only
  // rights policy, so its absence is a disclosure, not a refusal. What IS required is
  // attribution — a causal sentence must name the headline it rests on. The value and
  // NFP-scale fabrication checks above stay blocking.
  const causalEvidence = buildMarketAnalysisNewsEvidence(data);
  const headlineContext = buildMarketAnalysisHeadlineContext(data);
  // v57.69 (2026-10-15 crash audit): on 10/14 (S&P 500 -1.11%, KOSPI -5%) the published reading carried no cause at all
  // while the retained headlines named hot CPI and AI selling. On a large move with headlines available, an unattributed
  // reading is flagged. v60.24: naming a cause is interpretation, so the flag is a warning, not a block.
  const largeMove = marketAnalysisLargeMove(metricEvidence, changes, data);
  // v57.75 (AI pipeline audit): the check read the raw body, so a citation id ("[headline:...]") counted as attribution and
  // a sentence that refused to name any cause ("원인으로 단정할 수 없습니다") passed on a −7.8% KOSPI day. It now reads the
  // prose without citation brackets and needs one attributing sentence that is not a refusal.
  const attributed = analysisAttributesCause(body);
  if (headlineContext.length > 0 && !attributed && (largeMove || (causalClaim && causalEvidence.length === 0))) warnings.push('causal-attribution-missing');
  else if (causalClaim && causalEvidence.length === 0 && headlineContext.length === 0) warnings.push('causal-evidence-missing');
  // The reading said 장기금리 하락은 "물가 둔화 경로와 일치" the day CPI rose 3.4% → 3.7%. With headline or core
  // CPI rising, an assertion that inflation is easing is blocked; scenario titles in 「」 and conditionals are not assertions.
  const macroNow = data?.macro || {};
  const inflationRising = inflationEasingContradicts(macroNow, inflationDirection);
  const asserted = body.replace(/「[^」]*」|'[^']*'|"[^"]*"/g, '');
  if (inflationRising && /물가\s?둔화\s?(?:경로|흐름|추세|신호)|물가(?:가|는)?\s?(?:둔화|안정|완화)(?:되고|하고)\s?있|인플레이션(?:이|은)?\s?(?:둔화|완화)(?:되고|하고)\s?있|디스인플레이션\s?(?:경로|흐름|진행)/.test(asserted)) {
    issues.push('inflation-direction-contradicts-evidence');
  }
  if (inflationReaccelContradicts(inflationDirection) && assertsInflationReaccel(asserted)) issues.push('inflation-direction-contradicts-evidence');
  // Live 2026-10-21: core CPI is no longer read as headline CPI (analysisLevelsAfterLabels); it is checked against its own value.
  if (readNumber(macroNow.coreCpi) != null) {
    // v58.71 (pipeline audit; live 10/23 block): REGIME_CONTEXT also carries the 3-month annualised pace ("근원 CPI 3개월
    // 속도 3.4%"), so a level written with that pace label beside it is not the year-over-year value.
    const prose = body.replace(/\[[^\]]*\]/g, ' ');
    const coreLevels = [...prose.matchAll(/(?:근원|core)\s?(?:CPI|소비자물가)(?:는|은|가|이|도)?\s?(?:전년\s?대비\s?)?(\d+(?:\.\d+)?)\s?%(?!p|포인트)/gi)]
      .filter((m) => !/3\s?개월|석\s?달|속도|연율|annuali[sz]ed|3[- ]?month/i.test(prose.slice(Math.max(0, m.index - 12), m.index + m[0].length + 16)))
      .map((m) => Number(m[1]));
    if (coreLevels.some((level) => Math.abs(level - Number(macroNow.coreCpi)) > 0.15)) issues.push('metric-value-mismatch:macro.core-cpi');
  }
  // While REGIME_CONTEXT carries the leadership break, "semis/AI lead" needs the recent drop in the same sentence.
  issues.push(...leadershipClaimIssues(body, { context }));
  // Axis state words follow the packet; a Korea-vs-US comparison across different sessions carries both dates.
  issues.push(...axisStateClaimIssues(body, { context }));
  const krDate = buildCloseSeries(history, 'kospi').at(-1)?.date || null;
  const usDate = buildCloseSeries(history, 'spx').at(-1)?.date || null;
  issues.push(...crossMarketDateIssues(body, { krDate, usDate }));
  // Period mix: the typed facts here are the metrics' one-session changes (METRIC_EVIDENCE and the completed-close basis).
  // A %p equal to the gap of two of them is that session's gap; a %p the context prints otherwise (a from-high gap, a
  // spread) is another window, so comparing it with the session's % moves in one sentence is blocked.
  {
    const day = [...metricEvidence.map((row) => changes.get(row.evidenceId)), ...[...closedBasis.values()].map((row) => row?.changePct)].filter((value) => Number.isFinite(value));
    const windows = day.map((value) => ({ family: 'pct', value: Math.abs(value), window: 'day' }));
    day.forEach((a, i) => day.slice(i + 1).forEach((b) => windows.push({ family: 'pp', value: Math.abs(a - b), window: 'day' })));
    for (const match of String(context || '').matchAll(/(\d+(?:\.\d+)?)\s?%p/g)) windows.push({ family: 'pp', value: Number(match[1]), window: 'context' });
    issues.push(...periodMixIssues(body, windows));
  }
  const breadth = breadthClaimIssues(body, { advancers: sessionAdvancers(history, usDate) });
  issues.push(...breadth.issues, ...placeholderLeakIssues(body));
  warnings.push(...breadth.warnings);
  // v57.81 (themes audit): no "주도" for a theme/sector the packet shows down 3% or more over five sessions.
  issues.push(...themeLeadClaimIssues(body, { context, data }));
  // A KOSPI move of 3% or more (in session or closed) is named — the Korean readers' first question on 10/15.
  if (metricEvidence.some((row) => row.metricId === 'market.kospi' && Math.abs(changes.get(row.evidenceId)) >= KOREA_MOVE_MENTION_PCT)
    && !/코스피|코스닥|KOSPI|KOSDAQ/i.test(body)) issues.push('korea-move-unaddressed');
  issues.push(...priorSessionMoveIssues(body, { context }));
  issues.push(...sessionMoveIssues(body, { context }));
  // The cause follows the investigation's conclusion when the context carries it (investigation-conclusion.mjs). A cause
  // is interpretation: recorded as a warning beside the other causal-attribution warnings, never blocking.
  warnings.push(...investigationCauseIssues(body, { context }));
  issues.push(...moveSizeWordIssues(body, { grades: moveSizeGrades(history) }));
  const afterHoursRead = afterHoursFigureIssues(body, { afterHours: data?.afterHours || null });
  issues.push(...afterHoursRead.issues);
  warnings.push(...afterHoursRead.warnings);
  issues.push(...publishedTextIssues(body));
  issues.push(...noLeadIssues(body, { context }));
  // Naming the reported reasons of a reversal is interpretation, like cause attribution — a warning.
  warnings.push(...reversalDriverIssues(body, { reversal: marketAnalysisReversal(metricEvidence, changes, closedBasis) }));
  return {
    ok: issues.length === 0,
    issues: Array.from(new Set(issues)),
    warnings: Array.from(new Set(warnings)),
    metricEvidence,
    causalEvidenceCount: causalEvidence.length,
    headlineCount: headlineContext.length,
  };
}

// A reading still blocked after its retry loses its offending lines (at most `maxRemoved`), not the whole
// text. Lines are the reading's own lines (the /\n+/ split _marketAnalysisSummary publishes). Each step removes the line
// whose absence leaves strictly the fewest issues (ties: the later line); the result is ok only when the validator then
// finds nothing, so a line the validator requires (a cause on a large-move day, cross-market dates, the scenario line)
// cannot be removed. An order or an invented probability is discarded whole, as before.
const SALVAGE_NEVER = Object.freeze(['trade-instruction', 'probability-claim']);
export function salvageMarketAnalysis(text, validate, { maxRemoved = 2, minLines = 5 } = {}) {
  let lines = String(text || '').split(/\n+/).map((line) => line.trim()).filter(Boolean);
  let current = validate(lines.join('\n'));
  if ((current?.issues || []).some((issue) => SALVAGE_NEVER.includes(issue))) return { ok: false };
  const removed = [];
  while (!current?.ok && removed.length < maxRemoved && lines.length > minLines) {
    let best = null;
    lines.forEach((_, index) => {
      const without = lines.filter((__, at) => at !== index);
      const result = validate(without.join('\n'));
      if (!best || result.issues.length <= best.result.issues.length) best = { index, without, result };
    });
    if (!best || best.result.issues.length >= current.issues.length) break;
    removed.push({ line: lines[best.index], issues: current.issues.filter((issue) => !best.result.issues.includes(issue)) });
    lines = best.without;
    current = best.result;
  }
  if (!current?.ok || (current.issues || []).length) return { ok: false };
  return { ok: true, text: lines.join('\n'), removed, semantic: current };
}

// AI commentary shares the Worker budget with chat and translation.

const MARKET_ANALYSIS_NEWS_HEADLINE_DEPTHS = new Set(['', 'headline', 'headline-only', 'title-only', 'snippet']);

// The news pipeline retains feed headlines and links only. Preserving
// publisher excerpts was rejected on source-rights grounds, so article-level causal
// evidence is never available. P1122 keeps that rights boundary but stops treating its
// absence as a reason to withhold the narrative: directional/causal prose is published
// from the retained headlines plus typed metrics, with explicit attribution and a
// disclosure, instead of being dropped for a body we deliberately never keep.
export const MARKET_ANALYSIS_NEWS_CONTENT_POLICY = Object.freeze({
  schemaVersion: 'news-content-policy.v1',
  retainedDepth: 'headline-only',
  excerptRetention: 'not-permitted-source-rights',
  causalNarrative: 'headline-attributed-with-disclosure',
  rationale: 'RSS feeds grant headline/link reuse only; article bodies are never redistributed. Directional and causal commentary is published from retained headlines and typed metrics with explicit attribution, never as an unsourced assertion.',
});

// Only rows with an explicit non-headline content contract and substantive
// text may support causal/AI market analysis.  RSS title rows deliberately
// remain usable by currentness/discovery surfaces but fail closed here.
// Under MARKET_ANALYSIS_NEWS_CONTENT_POLICY no producer lane sets a non-headline
// depth, so this predicate returns false for every published row by design.
export function isMarketAnalysisNewsEligible(row) {
  const depth = String(row?.contentDepth || '').trim().toLowerCase().replace(/_/g, '-');
  if (MARKET_ANALYSIS_NEWS_HEADLINE_DEPTHS.has(depth)) return false;
  const body = String(row?.content || row?.body || row?.description || row?.summary || row?.excerpt || row?.desc || '').trim();
  return body.length >= 40;
}

export function buildMarketAnalysisNewsEvidence(data) {
  const rows = Array.isArray(data?.news) ? data.news : [];
  const clusters = new Set();
  return rows
    .filter(row => row && row.title && row.source && row.link && _validIsoDate(row.eventTime || row.pubDate) && isMarketAnalysisNewsEligible(row))
    .sort((a, b) => Number(b.score || 0) - Number(a.score || 0))
    .map(row => {
      const observedAt = _validIsoDate(row.eventTime || row.pubDate);
      const clusterId = String(row.independenceKey || row.source || row.topic || 'unknown').toLowerCase();
      if (clusters.has(clusterId)) return null;
      clusters.add(clusterId);
      return {
        evidenceId: `news:${row.link}:${observedAt}`,
        clusterId,
        title: String(row.title).slice(0, 240),
        source: row.source,
        sourceKind: row.sourceKind || 'news-feed',
        contentDepth: String(row.contentDepth || '').trim(),
        evidenceBasis: 'article-content-or-excerpt',
        observedAt,
        collectedAt: data?.meta?.generatedAt || null,
        link: row.link,
        allowedUse: 'causal-reference',
        status: 'observed',
      };
    })
    .filter(Boolean)
    .slice(0, 8);
}

// Retained headlines are not causal evidence, but they are the news material the
// narrative is allowed to cite by name ("헤드라인에 따르면 …"). Keeping them separate from
// `newsEvidence` preserves the rights boundary while giving the model something real to
// attribute instead of forcing an observation-only summary.
// Owner 2026-10-18 (data-pipeline review): the top eight by score were three Korean weekly previews, gold and four oil/
// Hormuz items on 10/18, so the model never saw the AI-funding or memory headlines further down. At most
// HEADLINE_CONTEXT_PER_FEED come from one feed (Korean feeds count as one) before the rest fill by score.
export const HEADLINE_CONTEXT_MAX = 12; // Two more seats for the driver headlines below
export const HEADLINE_CONTEXT_PER_FEED = 2;
export const HEADLINE_CONTEXT_DRIVER_SEATS = 6;
const HEADLINE_DRIVER = new RegExp([
  // the broad market as subject (a single "Spotify Stock Rises" is a mover, not the market)
  String.raw`(?:(?:^|\b(?:u\.s\.|us|global|asian|european|world|chip|tech|bank)\s)stocks|\b(?:wall street|s&p 500|nasdaq|dow|equities|stock market|markets))\b[^|]{0,40}\b(?:rall(?:y|ies|ied)|rebound|u-turn|slump|slide|tumble|plunge|surge|sink|sank|fall|fell|drop|rise|rose|climb|gain|mixed|sell-?off|rout)`,
  String.raw`\b(?:capex|capital spending|ai spending|(?:raises|cuts|lifts|lowers) (?:its )?(?:guidance|forecast))\b`,
  String.raw`^(?:\[[^\]]{1,8}\]\s?)?(?:코스피|코스닥|증시|뉴욕증시)[^|]{0,20}(?:급등|급락|반등|하락|상승|사이드카|출렁)`
].join('|'), 'i');
export function buildMarketAnalysisHeadlineContext(data) {
  const rows = Array.isArray(data?.news) ? data.news : [];
  const seen = new Set();
  const ranked = rows
    .filter(row => row && row.title && row.source && _validIsoDate(row.eventTime || row.pubDate))
    // A tier-3 live blog (The Sunday Guardian) held a seat the wires covered; tier 1-2 rank first.
    .sort((a, b) => (Number(a.tier || 3) <= 2 ? 0 : 1) - (Number(b.tier || 3) <= 2 ? 0 : 1) || Number(b.score || 0) - Number(a.score || 0))
    .filter(row => {
      const key = String(row.link || row.title).slice(0, 120);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const feedOf = (row) => (row.topic === 'kr' ? 'kr' : String(row.feedSource || row.topic || 'general'));
  const perFeed = new Map();
  // Live 2026-10-21: "Stocks Make a U-Turn on Hopes of U.S.-Iran Diplomacy" (WSJ) and "SpaceX says its capex could double
  // this quarter as AI spending grows" sat below two gold items and a 3M deal, so the reading never saw why the market
  // turned. Headlines that describe the market's own move, or a spending/guidance change, take seats first.
  const drivers = ranked.filter((row) => HEADLINE_DRIVER.test(String(row.title))).slice(0, HEADLINE_CONTEXT_DRIVER_SEATS);
  const first = [...drivers];
  const rest = [];
  for (const row of ranked) {
    if (drivers.includes(row)) continue;
    const used = perFeed.get(feedOf(row)) || 0;
    if (used < HEADLINE_CONTEXT_PER_FEED) { perFeed.set(feedOf(row), used + 1); first.push(row); } else rest.push(row);
  }
  const picked = new Set([...first, ...rest].slice(0, HEADLINE_CONTEXT_MAX));
  return ranked
    .filter(row => picked.has(row))
    .map(row => {
      const observedAt = _validIsoDate(row.eventTime || row.pubDate);
      return {
        evidenceId: `headline:${row.link || row.title}:${observedAt}`,
        title: String(row.title).slice(0, 240),
        source: row.source,
        contentDepth: 'headline-only',
        evidenceBasis: 'headline-title',
        observedAt,
        link: row.link || null,
        allowedUse: 'reference',
        status: 'observed',
        ...(row.verification === 'unconfirmed' ? { verification: 'unconfirmed' } : {}),
      };
    });
}

function _marketAnalysisSummary(text) {
  // A markdown heading ("# ... Analysis") is not analysis text and must not become the one-liner.
  return String(text || '').trim().split(/\n+/).map(line => line.trim()).filter((line) => line && !/^#{1,6}\s/.test(line)).join('\n').slice(0, 2400);
}

function _marketAnalysisOneLine(summary) {
  return String(summary || '').split(/\n+/).map(line => line.trim()).filter(Boolean)[0] || '';
}

// The reading's citations travel beside the prose, never inside it. The model cites ids in
// brackets so the validator can check them; the published text is the reader's sentences only, and each sentence keeps
// the ids it cited in `sentences`. Six fixes since X20 widened the browser's stripper for one more bracket shape
// ("[; regime-context]" on 11/8); with no id left in the text there is nothing for a new shape to leak.
const CITATION = /\[([^\]\n]*)\]/g;
const CITED_ID = /[a-z][a-z0-9]*(?:[-_.][a-z0-9]+)+(?::[0-9a-f]{8})?|\b[0-9a-f]{8}\b|headline:[^\s;,\]]+|market-analysis:[^\s;,\]]+/g;
export function citedSentences(text) {
  const out = [];
  for (const line of String(text || '').split(/\n+/)) {
    // A citation follows its sentence's period ("…입니다. [a; b]"): the split keeps it with the sentence before.
    for (const piece of line.split(/(?<=[.!?。](?:\s*\[[^\]\n]*\])?)\s+(?!\[)/)) {
      const ids = [...piece.matchAll(CITATION)].flatMap((match) => match[1].match(CITED_ID) || []);
      const clean = stripEvidenceIds(piece).trim();
      if (clean) out.push({ text: clean, evidenceIds: [...new Set(ids)] });
    }
  }
  return out;
}
export const plainReading = (text) => String(text || '').split(/\n/).map((line) => stripEvidenceIds(line).trim()).filter(Boolean).join('\n');

export function buildStructuredMarketAnalysis({ data, text, model, status, reason, metricEvidence, newsEvidence, semantic }) {
  const evidenceIds = [...metricEvidence, ...newsEvidence].map(row => row.evidenceId);
  // A publisher named in an attribution is taken out here, the one door every published reading passes; it is recorded
  // as a warning and never withholds the reading.
  const repaired = stripPublisherAttribution(text);
  const cited = _marketAnalysisSummary(repaired.text);
  const sentences = citedSentences(cited);
  const summary = plainReading(cited);
  const oneLine = _marketAnalysisOneLine(summary);
  const claims = summary ? [{
    id: 'market-summary-1',
    text: summary,
    claimType: 'summary',
    evidenceIds,
    status: status === 'verified' ? 'validated' : 'blocked',
  }] : [];
  return {
    schemaVersion: 'market-analysis.v2',
    status,
    reason: status === 'verified' ? null : reason || 'analysis-unavailable',
    summary,
    full: summary,
    oneLine,
    regime: { label: status === 'verified' ? 'MODEL_SUMMARY' : 'UNKNOWN', status, evidenceIds: metricEvidence.map(row => row.evidenceId) },
    drivers: status === 'verified' ? [{ label: 'validated summary drivers', evidenceIds }] : [],
    risks: status === 'verified' ? [{ label: 'validated summary risks', evidenceIds }] : [],
    watch: [{ label: status === 'verified' ? 'monitor cited evidence' : 'await validated market analysis', evidenceIds }],
    claims,
    evidenceIds,
    sentences,
    generatedAt: new Date().toISOString(),
    model: model || 'none',
    validatorVersion: 'market-analysis-validator.v3',
    semanticStatus: semantic?.ok && status === 'verified' ? 'verified' : 'blocked',
    semanticIssues: semantic?.issues || [reason || 'analysis-unavailable'],
    metricEvidence,
    newsEvidence,
    headlineContext: buildMarketAnalysisHeadlineContext(data),
    causalEvidenceCount: semantic?.causalEvidenceCount || 0,
    semanticWarnings: [...new Set([...(semantic?.warnings || []), ...(repaired.named ? ['publisher-named'] : [])])],
    newsContentPolicy: MARKET_ANALYSIS_NEWS_CONTENT_POLICY,
    // The narrative is published, but the reader is told what it may and may not
    // rest on and who owns the decision.
    disclosure: status === 'verified'
      ? '헤드라인 제목과 검증된 지표만 사용했습니다. 기사 본문은 출처 권리상 사용하지 않으므로 인과·방향 서술은 헤드라인 귀속 기반의 참고 해석이며, 최종 판단과 책임은 사용자에게 있습니다.'
      : null,
    reason: reason || null,
  };
}

// REGIME_CONTEXT names a completed close that moved 3% in a session or 8% over five (priorSessionMoveLines);
// the reading names that index with the close's date. A text about the next session's rebound alone left out the crash.
// The validator read the model's text with its citations, the page publishes it
// without them (plainReading), and the model had put ids and words inside brackets mid-sentence. Removing them left
// "…+9.35%였으며, 이는입니다." (8006cca6b), "신호입니다(,)." (6cd4c25a6) and "+6.01%(, 5거래일 +3.50%)" (4abfc0caf), all
// published as verified. The published form itself must be well formed: no empty or unbalanced bracket, no stacked
// punctuation, no particle fused to the copula, no sentence ending on a connective.
const MALFORMED_PUBLISHED = Object.freeze([
  /[(（[]\s*[,，;；.。·、:：\s]*[)）\]]/, // an empty or punctuation-only bracket
  /[,，;；]\s*[,，;；.。)）]|[(（]\s*[,，;；.。]/,
  /[가-힣](?:는|을|를)(?:입니다|습니다)|이는\s?(?:입니다|습니다)/,
  /^[\s,，;；.。)）\]]/ // a sentence opening on the tail of a removed bracket
]);
const DANGLING_END = /(?:으며|이며|며|지만|으나|는데|면서)[\s,，]*[.。]?\s*$/;
export function publishedTextIssues(body) {
  for (const line of plainReading(String(body || '')).split('\n')) {
    if ((line.match(/[(（]/g) || []).length !== (line.match(/[)）]/g) || []).length || /[[\]]/.test(line)) return ['published-text-malformed'];
    for (const sentence of line.split(/(?<=[.!?。])\s+/).filter(Boolean)) {
      if (MALFORMED_PUBLISHED.some((pattern) => pattern.test(sentence)) || DANGLING_END.test(sentence)) return ['published-text-malformed'];
    }
  }
  return [];
}

// ---- fact checks shared with the per-screen reading (live audit 2026-12-06, 12/11) -----------------------------------------
// A format placeholder the prompts and repair hints show the model ("M/D", "HH:MM", "YYYY-MM-DD", "x.xx%", "n거래일",
// "n/m") copied into the face: "크게 내렸습니다(M/D 12/10, 5거래일 누적은 …)" was published 12/11. The tokens are the ones
// written in market-analysis-prompt.mjs, market-investigation.mjs and MARKET_ANALYSIS_REPAIR_HINTS.
const PROMPT_PLACEHOLDER = /(?<![A-Za-z0-9])(?:M\/D|HH:MM|YYYY-MM-DD|[+\-−]?x\.xx%?|n\/m)(?![A-Za-z0-9])|(?<![A-Za-z0-9가-힣])n\s?거래일/g;
export function placeholderLeakIssues(body) {
  const found = String(body || '').match(PROMPT_PLACEHOLDER) || [];
  return [...new Set(found.map((token) => `placeholder-leak:${token.trim()}`))];
}

// Period mix (live 12/4 시장 상태: "반도체 -6.4%, 나스닥 100 -2.6%로 빠졌지만 동일가중은 -0.1%에 그쳐, 나스닥 100이 동일가중보다
// 12.3%p 더 내렸습니다" — the 12.3%p was the from-high gap, the % figures one-session changes). Every figure a fact line
// prints comes from a typed claim (src/domain/shared/claim.js) whose `measure` names its window; this table reads the window
// off the measure. A measure not listed (levels, shares, counts) has no window and is never judged.
export const MEASURE_WINDOW = Object.freeze({
  change1d: 'day', oneDayChange: 'day', groupChange1d: 'day', groupMedian1d: 'day', sectorChange1d: 'day',
  change2d: '2d', change5d: '5d', week5d: '5d', change20d: '20d', groupChange1m: '1m', memberMedian1m: '1m',
  fromLongrunHigh: 'high', fromRecordHigh: 'high', fromLongrunHighDepth: 'high', fromHigh52w: 'high', gapPp: 'high',
  fromReboundLow: 'low', fromLow: 'low', fromEpisodeLow: 'low', reboundRise: 'low', sinceLow: 'low', reboundFrom: 'low'
});
// The words that name a window in the text: a figure with its own window word beside it is labelled, not mixed.
const WINDOW_WORD = Object.freeze({
  day: /하루|당일|일간|그날|\d{1,2}\/\d{1,2}|\d{1,2}월\s?\d{1,2}일/, '2d': /2\s?거래일|이틀/, '5d': /5\s?거래일|5일|한\s?주|일주일|주간|닷새/,
  '20d': /20\s?거래일|20일/, '1m': /1\s?개월|한\s?달/, high: /고점/, low: /저점/
});
const CLAIM_FAMILY = Object.freeze({ pct: 'pct', pctSize: 'pct', pp: 'pp' });
const isTypedClaim = (value) => !!value && typeof value === 'object' && typeof value.measure === 'string' && Array.isArray(value.figures);
/** [{ family, value, window }] for every windowed figure of the claims reachable from `sources` (claims, said texts, any object). */
export function claimFigureWindows(...sources) {
  const out = [];
  const seen = new Set();
  const walk = (node, depth) => {
    if (!node || typeof node !== 'object' || seen.has(node) || depth > 12) return;
    seen.add(node);
    if (isTypedClaim(node)) {
      for (const figure of node.figures) {
        const window = MEASURE_WINDOW[node.measure] || MEASURE_WINDOW[figure?.basis];
        const family = CLAIM_FAMILY[figure?.unit];
        const value = readNumber(figure.value);
        if (window && family && value != null) out.push({ family, value: Math.abs(value), window });
      }
      return;
    }
    for (const value of Array.isArray(node) ? node : Object.values(node)) walk(value, depth + 1);
  };
  for (const source of sources) walk(source, 0);
  return out;
}
const MIX_FIGURE = /([+\-−]?)(\d+(?:\.\d+)?)\s?(%p|%\s?포인트|%)(?![가-힣]?\s?(?:이상|이하|미만|초과))/g;
const MIX_CLAUSE_BREAK = /[,，;；]|(?:지만|으나|는데|반면|면서)\s/g;
/** Windows a printed figure can come from: every windowed claim figure of its family that rounds to it (empty: unknown). */
export function figureWindowsOf(windows, family, written, places) {
  const scale = 10 ** places;
  return new Set((windows || []).filter((row) => row.family === family && Math.abs(Math.round(row.value * scale) / scale - written) < 1e-9).map((row) => row.window));
}
const labelled = (text, set) => [...set].some((window) => WINDOW_WORD[window]?.test(text));
/**
 * Two percentages compared in one sentence come from one window. A %p compared ("…보다 12.3%p 더", "격차 … %p") must share
 * a window with the % figures of its sentence; "A%로 … B%보다" compares A and B. Only figures whose window the claims settle
 * are judged, and a figure with its own window word beside it is labelled, not mixed.
 */
export function periodMixIssues(body, windows) {
  if (!windows?.length) return [];
  const issues = [];
  for (const sentence of plainReading(String(body || '')).replace(/\n+/g, ' ').split(/(?<=[.?!。])\s+/)) {
    const figures = [...sentence.matchAll(MIX_FIGURE)].map((match) => {
      const places = (match[2].split('.')[1] || '').length;
      const family = match[3] === '%' ? 'pct' : 'pp';
      return { index: match.index, end: match.index + match[0].length, family, windows: figureWindowsOf(windows, family, Number(match[2]), places),
        before: sentence.slice(Math.max(0, match.index - 12), match.index), after: sentence.slice(match.index + match[0].length, match.index + match[0].length + 4) };
    });
    const clauseStart = (index) => { let start = 0; for (const m of sentence.matchAll(MIX_CLAUSE_BREAK)) if (m.index < index) start = m.index + m[0].length; return start; };
    for (const gap of figures.filter((row) => row.family === 'pp' && row.windows.size)) {
      const clause = sentence.slice(clauseStart(gap.index), gap.end + 6);
      const compared = /보다|대비|격차|차이|앞섰|앞서|뒤처|뒤졌/.test(clause);
      if (!compared || labelled(clause, gap.windows)) continue;
      const others = figures.filter((row) => row.family === 'pct' && row.windows.size);
      if (others.length && others.every((row) => ![...row.windows].some((window) => gap.windows.has(window)))) issues.push('period-mix');
    }
    for (const right of figures.filter((row) => row.family === 'pct' && row.windows.size && /^\s?보다/.test(row.after))) {
      const start = clauseStart(right.index);
      const left = figures.filter((row) => row.family === 'pct' && row.windows.size && row.index >= start && row.index < right.index).at(-1);
      if (!left || labelled(left.before, left.windows) || labelled(right.before, right.windows)) continue;
      if (![...left.windows].some((window) => right.windows.has(window))) issues.push('period-mix');
    }
  }
  return [...new Set(issues)];
}

// Breadth contradiction (live 12/4 뉴스: "AI 반도체 급락이 시장 전체로 번져" while 57% of S&P 500 members rose). A sentence
// that asserts a market-wide fall (or rise) is a fact claim about the day's advancers. The bars are the code's own: the
// majority (more rose than fell, or the reverse) contradicts the claim and blocks; short of that, a share the code would not
// call broad itself (RULES.briefing.deriskAdvanceBelow: "시장 전반의 고른 위험 축소" needs fewer than 30% advancers) warns.
const BROAD_SCOPE = /(?:시장\s?(?:전체|전반)|증시\s?전반|종목\s?(?:전반|대부분|다수)|대부분(?:의)?\s?종목|폭넓게|광범위하게|넓게)/;
const BROAD_VERB = /(?:번지|번져|번졌|번진|확산|퍼지|퍼져|퍼졌|퍼진|함께\s?(?:내|밀|떨어|하락|올|오르|상승)|같이\s?(?:내|밀|떨어|하락|올|오르|상승)|(?:내렸|내린|밀렸|밀린|떨어졌|하락했|올랐|오른|상승했))/;
const BROAD_DOWN_WORD = /하락|급락|약세|내렸|내린|내려|밀렸|밀린|밀려|떨어|매도|폭락|빠졌|빠진|부진/;
const BROAD_UP_WORD = /상승|급등|강세|올랐|오른|올라|반등|뛰었|랠리/;
const BROAD_NEGATED = /지\s?(?:않|못)|않았|않고|않는|보기\s?(?:어렵|이르)|아니|미확인|확인되지|는지|인지|번졌나|일지|할지/;
const BROAD_CONDITIONAL = /(?:하면|이면|되면|라면|다면|으면|경우)/;
export function breadthClaimIssues(body, { advancers = null } = {}) {
  const share = readNumber(advancers);
  if (share == null) return { issues: [], warnings: [] };
  const pct = share <= 1 ? share * 100 : share;
  const issues = [];
  const warnings = [];
  const asserted = plainReading(String(body || '')).replace(/「[^」]*」|“[^”]*”|"[^"]*"/g, ' ').replace(/\n+/g, ' ');
  for (const sentence of asserted.split(/(?<=[.?!。])\s+/)) {
    for (const clause of sentence.split(/[,，;；]|(?<=지만|으나|는데|반면)\s/)) {
      const scope = clause.match(BROAD_SCOPE);
      if (!scope) continue;
      const tail = clause.slice(scope.index + scope[0].length, scope.index + scope[0].length + 24);
      const verb = tail.match(BROAD_VERB);
      if (!verb || BROAD_NEGATED.test(tail.slice(verb.index, verb.index + verb[0].length + 10)) || BROAD_CONDITIONAL.test(clause)) continue;
      const down = BROAD_DOWN_WORD.test(clause) || BROAD_DOWN_WORD.test(sentence.slice(0, sentence.indexOf(clause)));
      const up = BROAD_UP_WORD.test(clause);
      const direction = down && !up ? -1 : up && !down ? 1 : 0;
      if (!direction) continue;
      const against = direction < 0 ? pct : 100 - pct; // the share that moved the other way
      if (against > 50) issues.push(`breadth-contradiction:${direction < 0 ? 'broad-fall' : 'broad-rise'}`);
      else if (against >= RULES.briefing.deriskAdvanceBelow) warnings.push(`breadth-claim-thin:${direction < 0 ? 'broad-fall' : 'broad-rise'}`);
    }
  }
  return { issues: [...new Set(issues)], warnings: [...new Set(warnings)] };
}
/** The S&P 500 advancers share (0–1) of the session `date`, from the history rows' advanceRatio close series; null otherwise. */
export function sessionAdvancers(history = [], date = null) {
  if (!date) return null;
  const row = buildCloseSeries(Array.isArray(history) ? history : [], 'advanceRatio').find((point) => point.date === date);
  return readNumber(row?.value);
}

// The list is in order of size (scripts/lib/market-analysis-moves.mjs), and the
// reading's first two lines carry the first item — its name and its close date. Before, only S&P 500 / 코스피 / WTI were
// checked anywhere in the text, so the opening line could stay on SOXX all week while the 10-year made the week's move.
// v60.19 (one materiality vocabulary): a size word in the reading agrees with the ledger's grade for that metric
// (moveSizeGrades, the prompt's MOVE_SIZE block): 급락 for a move the ledger grades ordinary is blocked, and so is 소폭 for
// one it grades large. Read only where it is unambiguous — a sentence that names exactly one declared metric, is about a
// completed close (no 장중/시간외, and no other date than that close's), on the five-session leg when it says so.
const LARGE_MOVE_WORD = /급등|급락|폭등|폭락|급반등|큰\s?폭(?:으로|의)?\s?(?:상승|하락|올|내|오르|떨어|뛰)|크게\s?(?:올|오르|내리|내렸|내려|떨어|빠지|빠졌|빠져|밀리|밀렸|밀려|뛰|상승|하락)/;
const SMALL_MOVE_WORD = /소폭|약보합|강보합|보합(?:권|세)?/;
const WEEK_LEG = /5\s?거래일|한\s?주|일주일|주간|닷새/;
// Review v60.19 A1: a size word belongs to the metric only as that metric's own predicate — the same clause, after the
// name, with nothing between them but the move's own date, close and number. "엔비디아가 급락했지만 S&P 500은 …",
// "금리 급등 우려에도 S&P 500은 …", "…지난주 급락분을 되돌렸습니다" and "코스닥이 급락한 가운데 코스피는 소폭 …" were
// read as the S&P 500's or the KOSPI's 급락 and blocked a correct reading. Anything else between the name and the word
// (a company, another asset, a 우려/전망 noun, a past period) leaves the sentence unread: a guard for clear contradictions only.
const MOVE_CLAUSE_BREAK = /(?<=[가-힣])(?:지만|가운데|에도|반면|면서|는데|으나)(?=[\s,]|$)|(?<=[가-힣])(?:고|며)\s|[,，;；]/;
const MOVE_NAME_TAIL = /^(?:\s?\([^)]*\))?\s?(?:금리|국채(?:\s?금리)?|수익률|지수|가격)?(?:은|는|이|가|도|의|만)?/;
const MOVE_GAP_TOKEN = /^(?:[+\-−]?[\d.,/:]+(?:%|bp|p|포인트)?(?:로|으로|에|의|가|이|나|만|씩|째)?|종가(?:가|는|로|에|기준)?|하루(?:\s?만에|새|에)?|거래일(?:간|째|동안|만에)?|5거래일(?:간|째|동안|만에)?|한|주|주간|일주일(?:간|동안)?|닷새(?:간|동안)?|동안|만에|기준(?:으로)?|대비|이번|직전|세션|다시|더|또|모두|함께|일제히|연속|이틀|사흘)$/;
function sizeWordBound(clause, nameEnd, word) {
  const rest = clause.slice(nameEnd);
  const match = word.exec(rest);
  if (!match || /^\s?분/.test(rest.slice(match.index + match[0].length))) return false;
  const gap = rest.slice(0, match.index).replace(MOVE_NAME_TAIL, '').trim();
  return !gap || gap.split(/\s+/).every((token) => MOVE_GAP_TOKEN.test(token));
}
function moveNameEnd(clause, row) {
  const label = clause.indexOf(row.label);
  if (label >= 0) return label + row.label.length;
  const match = new RegExp(row.name.source, row.name.flags.replace('g', '')).exec(clause);
  return match ? match.index + match[0].length : -1;
}
export function moveSizeWordIssues(body, { grades = [] } = {}) {
  const issues = [];
  const sentences = String(body || '').replace(/\[[^\]\n]*\]/g, ' ').split(/\n+|(?<=[.!?])\s+/).map((row) => row.trim()).filter(Boolean);
  for (const sentence of sentences) {
    if ((!LARGE_MOVE_WORD.test(sentence) && !SMALL_MOVE_WORD.test(sentence)) || /장중|시간외|선물/.test(sentence)) continue;
    const dates = [...sentence.matchAll(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?!\d)/g)].map((m) => `${String(m[1]).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}`);
    for (const clause of sentence.split(MOVE_CLAUSE_BREAK).filter(Boolean)) {
      const named = grades.filter((row) => row.name.test(clause));
      if (named.length !== 1) continue;
      const row = named[0];
      if (dates.some((md) => !dayAgrees(`--${md}`, row.date))) continue;
      const nameEnd = moveNameEnd(clause, row);
      if (nameEnd < 0) continue;
      const large = sizeWordBound(clause, nameEnd, LARGE_MOVE_WORD), small = sizeWordBound(clause, nameEnd, SMALL_MOVE_WORD);
      const grade = WEEK_LEG.test(clause) ? row.week : row.day;
      if (!grade || (!large && !small)) continue;
      if ((large && !sizeWordAgrees('large', grade)) || (small && !sizeWordAgrees('small', grade))) issues.push(`move-size-word-contradicts-ledger:${row.field}`);
    }
  }
  return issues;
}

// An after-hours percent is a company's print off its regular close (data.json afterHours.rows[].changePct), a figure the
// session-move rules above do not read (a 시간외 sentence is skipped there). A clause that names exactly one row's company
// (its symbol, or a name the row carries) and writes "시간외 … N%" must print that row's change, or its high/low after 한때;
// a mismatch is a fact error and blocks. With no after-hours rows at all the figure has nothing to stand on: a warning.
const AFTER_HOURS_PCT = /([+\-−]?\d+(?:\.\d+)?)\s?%(?!p|포인트)/g;
const DOWN_WORD = /하락|내렸|내려|내린|떨어|빠졌|빠져|밀렸|밀려|급락|약세/;
function writtenPctAgrees(written, value) {
  if (!Number.isFinite(value)) return false;
  const digits = (String(written).split('.')[1] || '').length;
  const step = 10 ** -digits;
  return Math.abs(Math.abs(Number(written)) - Math.abs(value)) <= step / 2 + 1e-9;
}
export function afterHoursFigureIssues(body, { afterHours = null } = {}) {
  const issues = [];
  const warnings = [];
  const rows = (Array.isArray(afterHours?.rows) ? afterHours.rows : []).filter((row) => row?.symbol && readNumber(row.changePct) != null);
  const sentences = String(body || '').replace(/\[[^\]\n]*\]/g, ' ').split(/\n+|(?<=[.!?])\s+/).map((row) => row.trim()).filter(Boolean);
  const namesOf = (row) => [row.symbol, row.name, row.nameKo, row.displayName].filter((name) => typeof name === 'string' && name.trim()).map((name) => name.trim());
  const named = (clause, row) => namesOf(row).some((name) => (/^[A-Z.\-]+$/.test(name) ? new RegExp(`(?<![A-Za-z])${name.replace(/[.\-]/g, '\\$&')}(?![A-Za-z])`).test(clause) : clause.includes(name)));
  for (const sentence of sentences) {
    if (!/시간외/.test(sentence) || !/\d\s?%/.test(sentence)) continue;
    if (!rows.length) { warnings.push('after-hours-figure-ungrounded'); continue; }
    for (const clause of sentence.split(MOVE_CLAUSE_BREAK).filter(Boolean)) {
      const at = clause.indexOf('시간외');
      if (at < 0) continue;
      const hits = rows.filter((row) => named(clause, row));
      if (hits.length !== 1) continue;
      const row = hits[0];
      const value = readNumber(row.changePct);
      const extremes = [readNumber(row.highPct), readNumber(row.lowPct)].filter((item) => item != null);
      for (const match of clause.slice(at).matchAll(AFTER_HOURS_PCT)) {
        const written = match[1].replace('−', '-');
        const signed = /^[+-]/.test(written);
        const before = clause.slice(at, at + match.index);
        const extreme = /한때|고점|저점|최고|최저/.test(before.slice(-12));
        const candidates = extreme ? extremes : [value];
        const agrees = candidates.some((candidate) => writtenPctAgrees(written, candidate)
          && (signed ? Math.sign(Number(written)) === Math.sign(candidate) || Number(written) === 0 : !(DOWN_WORD.test(clause.slice(at)) && candidate > 0)));
        if (!agrees) issues.push(`after-hours-figure-mismatch:${row.symbol}`);
      }
    }
  }
  return { issues: [...new Set(issues)], warnings: [...new Set(warnings)] };
}

export function priorSessionMoveIssues(body, { context = '' } = {}) {
  const line = String(context || '').match(/^직전 완료 세션의 큰 움직임: ([^\n]*?) — /m);
  if (!line) return [];
  const lead = line[1].split(' · ')[0] || '';
  const match = /^(.+?) (\d{1,2})\/(\d{1,2}) 종가/.exec(lead);
  const metric = match ? moveMetricByLabel(match[1]) : null;
  if (!metric) return [];
  const opening = String(body || '').replace(/\[[^\]\n]*\]/g, ' ').split(/\n+/).map((row) => row.trim()).filter(Boolean).slice(0, 2).join('\n');
  const dated = new RegExp(String.raw`(?<![\d/])${match[2]}\/${match[3]}(?!\d)|${match[2]}월\s?${match[3]}일`).test(opening);
  return metric.name.test(opening) && dated ? [] : ['prior-session-move-omitted'];
}

// A one-session move printed under the session's date must be that session's move. Live 2026-11-25: "나스닥100은 11/24
// -2.0%로 동일가중 -0.8%보다 더 내렸고" — the equal weight rose 0.5% that day; -0.8% was its five-session change, a figure
// that is in the packet and so passed the figure check. The packet's session line (시장 이야기 최근 세션: M/D 지수 등락, …)
// is the reference: in a sentence that names that date, an index named there and followed at once by a percentage carries
// the session's value. A figure introduced by its own window (5거래일, 고점 대비 …) or a different instrument
// (반도체(SOXX), the fund beside the SOX index) is not a session move and is not read.
const SESSION_MOVE_LINE = /^시장 이야기 최근 세션: (\d{1,2})\/(\d{1,2}) ([^\n]*?%)\.(?:\s|$)/m;
const OTHER_WINDOW = /거래일|주간|한 주|개월|고점|저점|연초|이후|누적/;
// A sentence that names another date beside the session's is read clause by clause: only the clause holding the session
// date, up to the next date ("12/11 S&P 500은 -2.6%로 내렸고, 12/10 나스닥은 +0.8%" reads the first clause alone).
const ANY_DATE = /(?<![\d/])\d{1,2}\/\d{1,2}(?![\d/])|\d{1,2}월\s?\d{1,2}일/g;
const CLAUSE_EDGE = /[,，;；]\s*|(?<=[가-힣])(?:고|며|지만|으나|는데|반면)\s/g;
function sessionDatePart(sentence, dated) {
  const tokens = [...sentence.matchAll(ANY_DATE)].map((match) => ({ start: match.index, end: match.index + match[0].length, own: dated.test(match[0]) }));
  if (!tokens.some((token) => !token.own)) return sentence;
  const own = tokens.find((token) => token.own);
  const prevOther = [...tokens].reverse().find((token) => !token.own && token.end <= own.start);
  const nextOther = tokens.find((token) => !token.own && token.start >= own.end);
  let start = prevOther ? prevOther.end : 0;
  for (const edge of sentence.matchAll(CLAUSE_EDGE)) if (edge.index + edge[0].length <= own.start && edge.index + edge[0].length > start) start = edge.index + edge[0].length;
  return sentence.slice(start, nextOther ? nextOther.start : sentence.length);
}
export function sessionMoveIssues(body, { context = '' } = {}) {
  const line = SESSION_MOVE_LINE.exec(String(context || ''));
  if (!line) return [];
  const moves = line[3].split(', ').map((part) => /^(.+) ([+\-−]?\d+(?:\.\d+)?)%$/.exec(part.trim())).filter(Boolean)
    .map((match) => ({ label: match[1], value: Number(match[2].replace('−', '-')) }));
  const dated = new RegExp(String.raw`(?<![\d/])${line[1]}\/${line[2]}(?!\d)|${line[1]}월\s?${line[2]}일`);
  const issues = [];
  for (const whole of String(body || '').replace(/\[[^\]\n]*\]/g, ' ').split(/(?<=[.!?。])\s+|\n+/)) {
    if (!dated.test(whole)) continue;
    const sentence = sessionDatePart(whole, dated);
    for (const move of moves) {
      // "반도체(SOX)": the name is read without its index tag; a mention tagged as another instrument is skipped below.
      const [, base, tag = ''] = /^(.*?)(?:\(([^)]+)\))?$/.exec(move.label);
      const name = base.trim().replace(/\s+/g, String.raw`\s?`).replace(/[&]/g, String.raw`\&`);
      const found = new RegExp(String.raw`${name}(?:\s?\(([^)]+)\))?([^\d%+\-−(]{0,8})([+\-−]?\d+(?:\.\d+)?)\s?%(?!p)`, 'g');
      for (const match of sentence.matchAll(found)) {
        const before = sentence.slice(Math.max(0, match.index - 14), match.index);
        if ((match[1] && match[1] !== tag) || OTHER_WINDOW.test(match[2]) || OTHER_WINDOW.test(before)) continue;
        if (Math.abs(Number(match[3].replace('−', '-')) - move.value) > 0.1) { issues.push('session-move-mismatch'); break; }
      }
    }
  }
  return [...new Set(issues)];
}

// The screen said no flow and no central scenario qualified ("보기 이릅니다", "중심 시나리오를
// 정하지 않습니다") while the reading named 「소수 종목 주도」 as the closest flow and a favoured choice. When the context holds
// that verdict, the reading carries it in its own words. v57.88: phrase-level — a bare 이르 also matched 이르면 / 이른바.
// Live 2026-10-21: the context named a flow ('소수 주도 → 동반 약세 전환 확인 중') and a lead scenario, yet every attempt was
// blocked — a scenario's caution line ("…확산이라고 보기 이릅니다") matched the bare phrase. Only the two verdict
// headlines (scenario-outlook / macro-crossroads) count.
export const NO_LEAD_VERDICT = /어느 흐름이라고 보기 이릅니다|중심 시나리오를 정하지 않습니다/;
export function noLeadIssues(body, { context = '' } = {}) {
  if (!NO_LEAD_VERDICT.test(String(context || ''))) return [];
  return /(?:보기|정하기|판단하기|말하기|단정하기)\s?(?:는\s?)?(?:아직\s?)?(?:이르|이릅|이른)|이릅니다|이르다|정하지 않|중심\s?(?:흐름|시나리오)(?:이|가|은|는)?\s?없|핵심 조건(?:이|은|는)?\s?(?:미충족|갖춰지지|충족되지)|판단을 보류/.test(String(body || '')) ? [] : ['no-lead-overstated'];
}

// KOSPI closed 10/20 -3.73% and traded +4.48% the next morning; the reading had to say why it fell and
// why it is rebounding, each from a dated headline. A reversal is a completed close and the next in-session move, both
// past the Korean attribution size and in opposite directions; the reading then attributes at least two sentences.
export function marketAnalysisReversal(metricEvidence = [], changes = new Map(), closedBasis = new Map()) {
  const row = (Array.isArray(metricEvidence) ? metricEvidence : []).find((item) => item.metricId === 'market.kospi' && item.session && !MARKET_ANALYSIS_CLOSED_SESSIONS.includes(item.session));
  const now = row ? changes.get(row.evidenceId) : null;
  const closed = row ? closedBasis.get(row.evidenceId) : null;
  if (!Number.isFinite(now) || !Number.isFinite(closed?.changePct)) return null;
  if (!(Math.abs(now) >= KOREA_MOVE_MENTION_PCT && Math.abs(closed.changePct) >= KOREA_MOVE_MENTION_PCT && Math.sign(now) !== Math.sign(closed.changePct))) return null;
  return { market: 'kospi', closeDate: closed.sessionDate, closeChangePct: closed.changePct, nowChangePct: now, observedAt: row.observedAt };
}
export const REVERSAL_ATTRIBUTED_SENTENCES = 2;
export function reversalDriverIssues(body, { reversal = null } = {}) {
  if (!reversal) return [];
  const attributed = String(body || '').replace(/\[[^\]]*\]/g, '').split(/(?<=[.?!。])\s+|\n+/)
    .filter((sentence) => sentence.split(/[,，;；]|(?<=지만|으나|는데|면서)\s/).some((clause) => ATTRIBUTION_MARKER.test(clause) && !ATTRIBUTION_REFUSAL.test(clause)));
  return attributed.length >= REVERSAL_ATTRIBUTED_SENTENCES ? [] : ['reversal-drivers-missing'];
}

// Retry guidance for the rules that carry no metric id.
const MARKET_ANALYSIS_ISSUE_HELP = Object.freeze({
  'inflation-direction-contradicts-evidence': 'CPI or core CPI rose in the latest release; do not describe inflation as easing — describe the rate move without an inflation-easing claim',
  'korea-move-unaddressed': 'KOSPI moved 3% or more; add one line on it with its change (장중이면 "장중 09:30 KST 기준"처럼 실제 시각)',
  'no-lead-overstated': 'REGIME_CONTEXT says no flow or central scenario qualifies yet; say so first ("아직 중심 흐름·시나리오를 정하기 이르다"), mention the best-matching one only with "핵심 조건 미충족", and do not name a favoured choice',
  'session-move-mismatch': 'a percentage printed for an index under the latest session date must be that session\'s own move from the line "시장 이야기 최근 세션"; a five-session or since-the-high figure must be introduced as such (5거래일 …, 고점 대비 …)',
  'investigation-cause-unconfirmed': 'INVESTIGATION found no report confirming the cause of that session; do not state a cause as fact — attribute it to the headline ("12/10 매체 보도에 따르면 …이 거론됐습니다"처럼 실제 월/일) or mark it as an inference',
  'investigation-cause-contradicted': 'INVESTIGATION confirmed the cause from a report; do not write that the cause was not found — cite the confirmed cause with its outlet and date',
  'prior-session-move-omitted':'REGIME_CONTEXT lists the completed-close moves by size (직전 완료 세션의 큰 움직임); open the reading with the first one — its name, close date (월/일, e.g. 12/10) and change in one of the first two lines, separately from any in-session move',
  'direction-sign-contradiction': 'a direction word contradicts the sign of the move it describes; a positive change is a rise (상승·반등), a negative one a fall (하락·약세) — and do not open a sentence with a slot name such as 압력',
  'evidence-tag-as-noun': 'an evidence tag in square brackets was used as a word of the sentence (a particle follows it directly); name the thing in words and put the tag after the sentence',
  'prompt-label-leak':'a prompt section or slot name (METRIC_EVIDENCE, MARKET_DRIVERS, CLOSE_MOVE, LIVE_MOVE, NEXT_CHECK …) was left in the text; write the content without the label',
  'published-text-malformed': 'citations are deleted before publication and the remaining text was broken (empty brackets, a word fused to 입니다, a dangling 이며/지만); put [id; id] only after a sentence period, ids only, never inside a sentence or inside ( )',
  'axis-state-contradiction': 'a state word (양호/안정/부담) contradicts the axis state in REGIME_CONTEXT; use the packet state for that axis',
  'cross-market-session-dates-missing': 'KOSPI and the US index closed on different sessions; name both dates (월/일, e.g. 12/10) in the sentence that compares them',
  'period-mix': 'a %p gap or a "…보다" comparison put figures of different windows together (a one-session change beside a from-the-high gap); compare figures of the same window, or name the window of each (하루 …, 고점 대비 …)',
  'breadth-contradiction': 'the sentence says the move spread across the whole market, but the advancers share of that session says otherwise; describe it as concentrated or drop the claim',
  'placeholder-leak': 'a format placeholder from the instructions (M/D, HH:MM, YYYY-MM-DD, x.xx%, n거래일, n/m) was copied into the text; write the actual date, time or number, or leave it out',
  'theme-lead-claim-after-5d-drop': 'the packet shows that theme or sector down 3% or more over the last five sessions; do not say it leads (주도) — name its five-session drop in that sentence or describe it as a longer-window lead under pressure',
  'after-hours-figure-mismatch': 'a 시간외 percent must be that company\'s after-hours change in the US_AFTER_HOURS lines (or its high/low after 한때); copy the figure as written there or leave it out',
  'move-size-word-contradicts-ledger': 'a size word disagrees with MOVE_SIZE for that metric: 급등·급락·폭등·폭락·큰 폭·크게 only where MOVE_SIZE grades the move 큰 폭, 소폭·보합 only where it grades it 소폭; for a 보통 move write the direction and the number with no size word',
  'leadership-claim-during-break':'REGIME_CONTEXT says 주도 영역 이탈(leadershipBreak): 예; do not say semiconductors/AI lead — name the recent drop of the leaders (나스닥 100 5거래일 변화) and the Russell 2000 against its 200-day line in that sentence'
});

// What the validator blocked, in terms the model can act on — the issue, the metric's evidence value and change,
// and the level the validator read after the label. Appended once to the retry prompt.
// Review v60.19 A2: a size-word block names the metric and the ledger's grade (`grades`, moveSizeGrades of the run's
// history), so the retry knows which word to drop.
export function describeMarketAnalysisIssues(text, issues = [], metricEvidence = [], changes = new Map(), { grades = [] } = {}) {
  const defs = [...MARKET_ANALYSIS_QUOTE_DEFS, ...MARKET_ANALYSIS_MACRO_DEFS];
  const allLabels = defs.flatMap((def) => [def.label, ...(def.aliases || [])]);
  return [...new Set(issues)].slice(0, 8).map((issue) => {
    const [code, metricId = ''] = String(issue).split(':');
    const row = metricEvidence.find((item) => item.metricId === metricId);
    const help = MARKET_ANALYSIS_ISSUE_HELP[issue] || MARKET_ANALYSIS_ISSUE_HELP[code]; // axis-keyed issues
    if (code === 'move-size-word-contradicts-ledger') {
      const graded = grades.find((item) => item.field === metricId);
      const ledger = graded ? `; ledger grade for ${graded.label}: 하루 ${graded.day ? moveSizeWord(graded.day) : '등급 없음'}${graded.week ? `, 5거래일 ${moveSizeWord(graded.week)}` : ''}` : '';
      return `- ${issue}: ${help}${ledger}`;
    }
    if (!row) return `- ${issue}${help ? `: ${help}` : ''}`;
    const def = defs.find((item) => item.metricId === metricId);
    const read = def ? analysisLevelsAfterLabels(text, [def.label, ...(def.aliases || [])], { allLabels, unit: row.unit }) : [];
    const change = changes.get(row.evidenceId);
    const changeText = Number.isFinite(change)
      ? (row.unit === 'percent' ? `, change ${((row.value - row.value / (1 + change / 100)) * 100).toFixed(1)}bp` : `, change ${change >= 0 ? '+' : ''}${change.toFixed(2)}%`)
      : '';
    return `- ${issue}: evidence ${row.label}=${row.value} ${row.unit}${changeText} (${row.evidenceId})${read.length ? `; the text was read as ${read.join(', ')}` : ''}`;
  }).join('\n');
}

export const MARKET_ANALYSIS_RETAIN_MAX_MS = RULES.marketReading.retainHours * 3600000;
// P1719 (coordinator decision 2026-10-13): when the retry is also blocked, the previous verified analysis is kept for up
// to 12 hours from its own generatedAt. It keeps status/semanticStatus 'verified' (every consumer — client sink,
// meta.marketAnalysisOk, operations status — reads those) and carries `retained` so a surface can say
// "HH:MM 기준 직전 검증본". Older than 12 hours, or never verified, falls through to the blocked fallback.
// v57.75 (AI pipeline audit): a calm overnight reading survived a −7.8% KOSPI session because the retained text was
// never re-checked against this run's data. `revalidate(summary)` (this run's validator) must pass before retaining.
// v57.81 (10/15 crash day): the 05:52Z verified reading said "코스피 장중 14:31 KST 기준 -8.28%". Three minutes later KOSPI
// stood at -8.49%, so re-checking that time-stamped sentence against the new tick failed (metric-change-mismatch:kospi),
// the reading was dropped, and the blocked fallback replaced it; every later run then had no verified reading to keep.
// A retained reading is shown with its own time ("HH:MM 기준 직전 검증본"), so a value/change it quoted for an observation
// that has since been replaced is not an error while the market has moved less than a large move since then (1% for
// the equity indices, 3% otherwise). Every other rule (KOSPI move named, cause attributed, inflation direction) still
// re-runs on this run's data.
export const MARKET_ANALYSIS_RETAIN_DRIFT_PCT = Object.freeze({ equity: RULES.largeMove.attributionUsPct, other: RULES.marketReading.retainDriftOtherPct });
// On CPI day the provider answered 429 from 13:51Z. The 12:51Z reading was kept twice,
// then at 14:51Z the US session opened, SOXX turned in-session, and its correct "반도체(SOXX) 종가 +7.49%" failed
// session-wording-mismatch — the reading was dropped and 25 runs (11 h) showed figures only. These rules judge how a text
// words the session state of an observation at the time it is written; a retained reading is shown with its own time, so
// they are not re-run on it. Rules that new data can contradict (values beyond drift, a new large move left out, an axis
// state, the inflation direction) still are.
// An after-hours print is as of its own time too: a retained reading quoted the print it was written against.
export const RETAINED_AS_OF_ISSUES = Object.freeze(['session-wording-mismatch', 'intraday-time-missing', 'after-hours-figure-mismatch']);
export function retainedReadingIssues(previous, result) {
  const then = new Map((Array.isArray(previous?.metricEvidence) ? previous.metricEvidence : []).map((row) => [row?.metricId, row]));
  const now = new Map((Array.isArray(result?.metricEvidence) ? result.metricEvidence : []).map((row) => [row?.metricId, row]));
  return (Array.isArray(result?.issues) ? result.issues : []).filter((issue) => !RETAINED_AS_OF_ISSUES.includes(String(issue).split(':')[0])).filter((issue) => {
    const metricId = /^metric-(?:value|change)-mismatch:(.+)$/.exec(String(issue))?.[1];
    const before = metricId ? then.get(metricId) : null;
    const after = metricId ? now.get(metricId) : null;
    if (!before || !after || before.evidenceId === after.evidenceId) return true;
    const moved = Math.abs(Number(after.value) / Number(before.value) - 1) * 100;
    // The evidence tier (semis, index futures, Asian indices) is equity too.
    const equity = metricId === 'market.spx' || metricId === 'market.kospi' || EVIDENCE_TIER_METRIC_IDS.includes(metricId);
    const limit = equity ? MARKET_ANALYSIS_RETAIN_DRIFT_PCT.equity : MARKET_ANALYSIS_RETAIN_DRIFT_PCT.other;
    return !(Number.isFinite(moved) && moved < limit);
  }).concat(movedSinceReading(then, now));
}
// A reading that never quoted the S&P 500 or KOSPI survived any move in them (the attribution rule is met by any
// attributed sentence). Once either index has moved a large move since the reading's own evidence (the attribution
// edges: S&P 500 1%, KOSPI 3%), the reading describes another market and is not shown as the current one.
const RETAIN_INDEX_MOVE_PCT = Object.freeze({ 'market.spx': RULES.largeMove.attributionUsPct, 'market.kospi': RULES.largeMove.attributionKospiPct });
function movedSinceReading(then, now) {
  return Object.entries(RETAIN_INDEX_MOVE_PCT).filter(([metricId, limit]) => {
    const before = then.get(metricId), after = now.get(metricId);
    if (!before || !after || before.evidenceId === after.evidenceId) return false;
    const moved = Math.abs(Number(after.value) / Number(before.value) - 1) * 100;
    return Number.isFinite(moved) && moved >= limit;
  }).map(([metricId]) => `market-moved-since-reading:${metricId}`);
}

// A blocked run carries the last verified reading as `lastVerified`, so one blocked run does not lose it for the
// runs after it. `revalidate(summary)` may return a boolean or this run's validator result (drift-filtered above).
export function retainVerifiedMarketAnalysis(previous, { reason, nowMs = Date.now(), revalidate = null } = {}) {
  const candidate = previous?.status === 'verified' ? previous : previous?.lastVerified || null;
  if (!candidate || candidate.status !== 'verified' || candidate.semanticStatus !== 'verified') return null;
  if (Array.isArray(candidate.semanticIssues) && candidate.semanticIssues.length) return null;
  const generatedMs = Date.parse(candidate.generatedAt || '');
  if (!Number.isFinite(generatedMs) || generatedMs > nowMs + 5 * 60000 || nowMs - generatedMs > MARKET_ANALYSIS_RETAIN_MAX_MS) return null;
  if (typeof revalidate === 'function') {
    const result = revalidate(String(candidate.full || candidate.summary || ''));
    if (!result || (typeof result === 'object' && retainedReadingIssues(candidate, result).length)) return null;
  }
  const { lastVerified: _lastVerified, sentence: _sentence, ...reading } = candidate;
  return {
    ...reading,
    retained: { at: new Date(nowMs).toISOString(), from: candidate.generatedAt, reason: String(reason || 'analysis-blocked').slice(0, 300), maxAgeHours: 12 },
  };
}

// What a blocked artifact keeps for the next run — the verified reading itself, never a chain of them.
export function lastVerifiedMarketAnalysis(previous, nowMs = Date.now()) {
  const candidate = previous?.status === 'verified' ? previous : previous?.lastVerified || null;
  if (!candidate || candidate.status !== 'verified' || candidate.semanticStatus !== 'verified') return null;
  const generatedMs = Date.parse(candidate.generatedAt || '');
  if (!Number.isFinite(generatedMs) || nowMs - generatedMs > MARKET_ANALYSIS_RETAIN_MAX_MS) return null;
  const { lastVerified: _lastVerified, retained: _retained, sentence: _sentence, ...reading } = candidate;
  return reading;
}

// The blocked fallback was "SPX=7718.94 index (2026-10-14T20:36:08.000Z)" — a code label and an ISO timestamp on a
// reader's surface. It now names each value in Korean with its session ("10/14 종가", "10/15 14:44 장중").
const MARKET_ANALYSIS_PLAIN_NAMES = Object.freeze({
  'market.spx': 'S&P 500', 'market.vix': 'VIX(변동성 지수)', 'market.us10y': '미국 10년물 금리', 'market.dxy': '달러 지수',
  'market.wti': 'WTI 유가', 'market.gold': '금', 'market.kospi': '코스피', 'macro.cpi': '미국 소비자물가(전년비)',
  'macro.fed-rate': '미국 실효 연방기금금리(월평균)', 'macro.fed-target-upper': '연준 목표 범위 상단', 'macro.nfp-mom': '미국 비농업 고용 증감', 'sentiment.fear-greed': '공포·탐욕 지수',
  'market.semis': '반도체 ETF(SOXX)', 'market.sp500-futures': 'S&P 500 선물', 'market.nasdaq100-futures': '나스닥 100 선물', 'market.nikkei': '닛케이 225', 'market.hangseng': '항셍 지수'
});
const _plainNumber = (value, unit) => {
  const text = Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (unit === 'percent') return `${text}%`;
  if (unit === 'thousands') return `${text}천 명`;
  if (unit === 'USD/barrel' || unit === 'USD/oz') return `${text}달러`;
  if (unit === 'score') return `${text}점`;
  return text;
};
const _partsIn = (iso, zone) => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(iso)).map((part) => [part.type, part.value]));
  return { md: `${Number(parts.month)}/${Number(parts.day)}`, hm: `${parts.hour}:${parts.minute}` };
};
export function plainMarketObservation(row) {
  const name = MARKET_ANALYSIS_PLAIN_NAMES[row?.metricId] || null;
  const ms = Date.parse(row?.observedAt || '');
  if (!name || readNumber(row?.value) == null || !Number.isFinite(ms)) return null;
  const value = _plainNumber(row.value, row.unit);
  if (/^macro\./.test(row.metricId)) {
    const month = new Date(ms).getUTCMonth() + 1;
    return `${name} ${value}(${month}월 기준)`;
  }
  if (row.metricId === 'sentiment.fear-greed') return `${name} ${value}(${_partsIn(row.observedAt, 'Asia/Seoul').md} 기준)`;
  const zone = MARKET_ANALYSIS_QUOTE_DEFS.find((def) => def.metricId === row.metricId)?.zone || 'America/New_York';
  if (!row.session || MARKET_ANALYSIS_CLOSED_SESSIONS.includes(row.session)) return `${name} ${value}(${_partsIn(row.observedAt, zone).md} 종가)`;
  const kst = _partsIn(row.observedAt, 'Asia/Seoul');
  return `${name} ${value}(${kst.md} ${kst.hm} 장중)`;
}
// Every blocked run said "자동 검증을 통과하지 못해", also the 25 runs on 11/10 whose
// provider answered HTTP 429 and never returned a text. The cause is named from the reason; a verified reading under 12 h
// old that was not kept (this run's data contradict it) is named with its time, so the reader knows an earlier one exists.
// The cause is also published (meta.marketAnalysisBlockCause) so the client notice names it instead of a setup step.
// Review v60.19 B6: 'validator-error' (the validator threw) is a pipeline fault, not a reading that failed validation.
export const marketAnalysisBlockCause = (reason) => (String(reason || '') === 'shared-ai-not-configured' ? 'not-configured'
  : /^provider-|^analysis-unavailable$/.test(String(reason || '')) ? 'provider'
    : String(reason || '') === 'validator-error' ? 'pipeline'
      : String(reason || '') === 'metric-evidence-insufficient' ? 'evidence' : 'validation');
export function plainMarketFallbackSummary(metricEvidence = [], { reason = null, lastVerifiedAt = null } = {}) {
  const observed = (Array.isArray(metricEvidence) ? metricEvidence : []).map(plainMarketObservation).filter(Boolean).slice(0, 4).join(' · ');
  if (!observed) return '이번 갱신에는 확인된 지표가 부족해 시장 해석을 보류합니다.';
  const cause = { provider: '이번 갱신에는 AI 해석 제공처가 응답하지 않아', 'not-configured': '공용 AI 연결이 설정되지 않아', pipeline: '이번 갱신의 자동 검증 단계에 오류가 있어' }[marketAnalysisBlockCause(reason)] || '이번 갱신의 시장 해석이 자동 검증을 통과하지 못해';
  const at = Date.parse(lastVerifiedAt || '');
  const earlier = Number.isFinite(at) ? (() => { const kst = _partsIn(new Date(at).toISOString(), 'Asia/Seoul'); return ` ${kst.md} ${kst.hm} KST에 검증된 해석은 그 뒤 지표가 바뀌어 지금 해석으로 쓰지 않습니다.`; })() : '';
  return `${cause} 확인된 지표만 보여 드립니다 — ${observed}.${earlier} 해석은 다음 갱신에서 검증되면 다시 표시됩니다.`;
}

// Every 30-minute refresh used to call the model even when nothing it reads had moved (nights, weekends). A verified,
// un-flagged previous analysis under 12 h old whose metric/news evidence ids and headline ids equal this run's is
// reused as-is (its generatedAt keeps aging, so it still expires at 12 h). Anything else calls as before.

export function reusableMarketAnalysis(previous, { metricEvidence = [], newsEvidence = [], headlineContext = [], narrativeSignature = null, nowMs = Date.now() } = {}) {
  if (!previous || previous.status !== 'verified' || previous.semanticStatus !== 'verified') return null;
  if (Array.isArray(previous.semanticIssues) && previous.semanticIssues.length) return null;
  if (PROMPT_SECTION_LABEL.test(String(previous.full || previous.summary || ''))) return null; // a leaked prompt label is not reused
  const generatedMs = Date.parse(previous.generatedAt || '');
  if (!Number.isFinite(generatedMs) || generatedMs > nowMs + 5 * 60000 || nowMs - generatedMs >= MARKET_ANALYSIS_RETAIN_MAX_MS) return null;
  const idSet = (rows) => JSON.stringify([...new Set((Array.isArray(rows) ? rows : []).map((row) => String(row?.evidenceId || '')))].sort());
  if (!Array.isArray(previous.metricEvidence) || !previous.metricEvidence.length) return null;
  if (idSet(previous.metricEvidence) !== idSet(metricEvidence)) return null;
  if (idSet(previous.newsEvidence) !== idSet(newsEvidence)) return null;
  if (idSet(previous.headlineContext) !== idSet(headlineContext)) return null;
  // A change in the leading narrative themes is new material even when the headline ids are not.
  if (narrativeSignature != null && String(previous.narrativeSignature || '') !== String(narrativeSignature)) return null;
  return previous;
}

// The home's operator note becomes "오늘의 한 문장" — one sentence that names the market's
// tension of the day ("오늘의 하락이 기회인가, 서사의 끝을 알리는 신호인가"). The same model call writes it on its last
// line; it carries no number, ticker or trade instruction, and it is fixed once per day from the 08:00 KST cycle so it
// does not change every 30-minute refresh.
export const MARKET_SENTENCE_LABEL = '오늘의 한 문장:';
// The model sometimes wrote "**오늘의 한 문장:**", "오늘의 한 문장 :" or put the sentence on the next line;
// the strict prefix match missed those and the label leaked into the reading body.
const SENTENCE_LABEL_LINE = /^\s*(?:[-*]\s*)?(?:\*\*|__)?\s*오늘의\s*한\s*문장\s*(?:\*\*|__)?\s*[:：]\s*(?:\*\*|__)?\s*/;
// Live 2026-10-21: the verified reading showed "(METRIC_EVIDENCE: market.index.kospi:…)", "(REGIME_CONTEXT)" and
// "(MARKET_DRIVERS)" — the model cited the prompt's section names, and the page stripped only the id. A cited id becomes
// the bracket citation the page already reads; a bare section name is dropped. Any label left blocks the reading.
// The MARKET_DRIVERS slots were 압력 / 지금 / 확인·반증 — Korean words the model copied
// into the reading as content ("압력은 SOXX +6.01%"). They are ids now, prompt labels like the section names.
export const MARKET_DRIVER_SLOTS = Object.freeze({ close: 'CLOSE_MOVE', live: 'LIVE_MOVE', next: 'NEXT_CHECK' });
export const PROMPT_SECTION_LABEL = new RegExp(String.raw`\b(?:METRIC_EVIDENCE|REGIME_CONTEXT|MARKET_DRIVERS|HEADLINE_CONTEXT|NEWS_EVIDENCE|${MOVE_SIZE_HEAD}|${Object.values(MARKET_DRIVER_SLOTS).join('|')})\b`);
export function normalizePromptLabels(text) {
  return String(text || '')
    .replace(/\s*\(\s*(?:METRIC_EVIDENCE|NEWS_EVIDENCE|HEADLINE_CONTEXT)\s*[:：]\s*([^)]+?)\s*\)/g, (_, ids) => `[${ids}]`)
    .replace(/\s*\(\s*REGIME_CONTEXT\s*\)/g, '[regime-context]')
    .replace(/\s*\(\s*(?:METRIC_EVIDENCE|REGIME_CONTEXT|MARKET_DRIVERS|HEADLINE_CONTEXT|NEWS_EVIDENCE)\s*\)/g, '')
    // v58.65 (live 2026-10-22 23:22Z): the label also arrived bare in prose ("… METRIC_EVIDENCE de7c55ec로 확인된다"), which
    // the parenthesised forms above missed, so the whole reading was blocked. A cited id becomes a bracket citation.
    .replace(/\b(?:METRIC_EVIDENCE|NEWS_EVIDENCE|HEADLINE_CONTEXT)\s*[:：]?\s*([A-Za-z0-9][\w.:-]*[A-Za-z0-9])/g, (_, id) => `[${id}]`)
    .replace(/\bREGIME_CONTEXT\b/g, '[regime-context]')
    .replace(/\s*\b(?:METRIC_EVIDENCE|MARKET_DRIVERS|HEADLINE_CONTEXT|NEWS_EVIDENCE)\b/g, '');
}
// The task line asks for Korean only ("반드시 한국어로만"), and the model read that as
// "no Latin letters": 11/12-11/13 readings wrote 에이아이, 씨엔비씨 and 에스앤피500 beside AI and S&P 500 in other lines and
// on every other screen (9e92f0a1d: 17 times in one reading). The site writes these names in Latin; the spelled-out forms
// are put back here, where the provider's text enters the artifact (body and sentence alike).
const SPELLED_LATIN_TERMS = Object.freeze([
  [/에스앤피\s?(?:500|오백)/g, 'S&P 500'],
  [/에스앤피/g, 'S&P'],
  [/에이아이/g, 'AI'],
  [/씨엔비씨/g, 'CNBC']
]);
export function normalizeSpelledLatinTerms(text) {
  let out = String(text || '');
  for (const [spelled, latin] of SPELLED_LATIN_TERMS) out = out.replace(spelled, latin);
  return out;
}
export function splitMarketSentence(text) {
  const lines = normalizeSpelledLatinTerms(normalizePromptLabels(text)).split('\n');
  const index = lines.findIndex((line) => SENTENCE_LABEL_LINE.test(line));
  if (index < 0) return { body: lines.join('\n'), sentence: null };
  let sentence = lines[index].replace(SENTENCE_LABEL_LINE, '').trim();
  const drop = new Set([index]);
  if (!sentence && index + 1 < lines.length && lines[index + 1].trim()) { sentence = lines[index + 1].trim(); drop.add(index + 1); }
  sentence = sentence.replace(/^(?:\*\*|__)|(?:\*\*|__)$/g, '').trim().replace(/^["“'「]|["”'」]$/g, '').trim();
  return { body: lines.filter((_, i) => !drop.has(i)).join('\n').trim(), sentence: sentence || null };
}
// 부담을 and 매수세 matched 담을 / 매수, silently dropping the day's sentence.
// So did 매도 소진 — the prompt offers the bottom-watch split (소진 대 확인).
const SENTENCE_INSTRUCTION = /(?:사세요|사라(?![지졌진질져])|사야|매수(?!세|\s?(?:소진|압력|우위|심리|신호|물량))|매도(?!세|\s?(?:소진|압력|우위|심리|신호|물량))|팔아|팔세요|(?<![가-힣])담(?:아|을|으세요)|들어가라|들어가세요|비중을\s?(?:늘|줄)|추천|확실히|반드시\s?오른|보장)/;
// v60.02 (owner 2026-11-12 "Judgement allowed"): 매수/매도 as the object or modifier of a state noun assesses the market
// ("주식 매수가 부담스러운 구간", "추격 매수의 비용", "분할 매수하기 좋은 국면"); these phrases are set aside before the
// instruction test, so a bare action word or an imperative elsewhere in the line is still an order.
const SENTENCE_ASSESSMENT = /매수(?:가|는)?\s?부담|매수(?:하기)?\s?(?:좋은|유리한|불리한)\s?(?:구간|국면|상황|시점)|추격\s?매수의\s?비용|매도\s?(?:압력|우위)|현금\s?(?:보유)?(?:가|이)?\s?우위/g;
const sentenceGivesInstruction = (text) => SENTENCE_INSTRUCTION.test(text.replace(SENTENCE_ASSESSMENT, ' '));
// The sentence names no company or index (the card sits above every market), states no likelihood or certainty
// and no policy rescue, and cannot assert easing inflation while CPI is rising.
const SENTENCE_NAMES = /코스피|코스닥|나스닥|다우|에스앤피|S&P|엔비디아|삼성|하이닉스|애플|테슬라|마이크로소프트|알파벳|구글|아마존|메타|브로드컴|TSMC|코어위브/i;
const SENTENCE_CERTAINTY = /가능성|확률|틀림없|분명히|바닥은\s?이미|반등만|받쳐\s?줄|떠받칠|두려워할\s?필요/;
// 2026-10-19 data audit: the 10/18 sentence stayed on the card all of 10/19 although five runs returned verified readings;
// every new candidate was rejected here and nothing said why. The reason is now named so the run log can carry it.
const SENTENCE_DOWN_MOVE = /하락|급락|낙폭|무너|밀려|밀리|꺾|되돌|반납|반등\s?(?:실패|좌절)|재하락|다시\s?(?:내려|흔들|떨어)|흔들|약세|투매|매도세|공포|충격|붕괴|이탈|깨/;
const SENTENCE_UP_MOVE = /상승|급등|반등|오름|올라|되찾|회복|안도|랠리|강세|치솟|돌파|만회/;
export const MARKET_SENTENCE_QUESTION = /[?？]|(?:까요?|는가|인가|나요)[\s.。]*$/;
export function marketSentenceRejectReason(sentence, { inflationRising = false, inflationNotReaccelerating = false, largeMoveDirection = null } = {}) {
  const text = String(sentence || '').replace(/\s+/g, ' ').trim();
  if (!text) return 'missing';
  if (text.length < 12 || text.length > 90) return 'length';
  if (!/[가-힣]/.test(text)) return 'not-korean';
  if (/[0-9%$₩]/.test(text)) return 'number';
  if (/\p{Extended_Pictographic}/u.test(text)) return 'emoji';
  if (sentenceGivesInstruction(text)) return 'instruction';
  // Questions belong in long prose only; the home's one line is a statement, never a question.
  if (MARKET_SENTENCE_QUESTION.test(text)) return 'question';
  // Latin tickers in any case ("nvda", "Nvda") except the word AI.
  if ((text.match(/\b[A-Za-z]{2,5}\b/g) || []).some((word) => word.toUpperCase() !== 'AI')) return 'latin-word';
  if (SENTENCE_NAMES.test(text)) return 'names-company-or-index';
  if (SENTENCE_CERTAINTY.test(text)) return 'certainty';
  if (inflationRising && /물가(?:가|는)?\s?(?:둔화|안정|잡히|꺾|내려)/.test(text) && !/(?:면|라면|다면|는지|ㄹ지|을지|까)[\s?？]*$|인가|일까/.test(text)) return 'inflation-direction';
  if (inflationNotReaccelerating && /(?:물가|인플레이션)(?:가|는|이|은)?\s?(?:다시\s?)?(?:재가속|빨라지|들썩)/.test(text) && !/(?:면|라면|다면|는지|ㄹ지|을지|까)[\s?？]*$|인가|일까/.test(text)) return 'inflation-direction';
  if ((text.match(/[.?!。？！]/g) || []).length > 2) return 'too-many-sentences';
  if (largeMoveDirection === 'down' && !SENTENCE_DOWN_MOVE.test(text)) return 'large-move-missed';
  if (largeMoveDirection === 'up' && !SENTENCE_UP_MOVE.test(text)) return 'large-move-missed';
  // The two markets went opposite ways: a line that names only one side reads one session as the whole day.
  if (largeMoveDirection === 'mixed' && SENTENCE_DOWN_MOVE.test(text) !== SENTENCE_UP_MOVE.test(text)) return 'large-move-one-sided';
  return null;
}
export function validateMarketSentence(sentence, options = {}) {
  return marketSentenceRejectReason(sentence, options) ? null : String(sentence || '').replace(/\s+/g, ' ').trim();
}
export const marketSentenceDay = (nowMs) => new Date(nowMs + 3600000).toISOString().slice(0, 10); // KST date of (now - 08:00)
// The sentence was fixed at the first run after 08:00 KST, before the Korean session — a KOSPI crash at 10:00
// could never change it. A large move (KOSPI 3% or S&P 500 1%, see largeMove) allows one same-day replacement.
export function dailyMarketSentence({ candidate = null, previous = null, nowMs = Date.now(), largeMove = false, largeMoveDirection = null, inflationRising = false, inflationNotReaccelerating = false } = {}) {
  const day = marketSentenceDay(nowMs);
  const sameDay = previous?.day === day && previous?.text;
  if (sameDay && !(largeMove && !previous.replaced)) return previous;
  const text = validateMarketSentence(candidate, { inflationRising, inflationNotReaccelerating, largeMoveDirection: largeMove ? largeMoveDirection : null });
  if (text) return { text, day, generatedAt: new Date(nowMs).toISOString(), source: 'shared-model', ...(sameDay ? { replaced: true } : {}) };
  return previous?.text ? previous : null;
}
