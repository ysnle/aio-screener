// Market reading lane: regime/scenario context for the prompt, headline translation and the verified market analysis.
// Split out of scripts/fetch-data.mjs (pipeline redesign, 2026-10-19); fetch-data.mjs keeps the run order and re-exports
// every name it exported before.
import { eventHeadlines, insideWindow, marketReviewKey, rebindSentences } from '../lib/ai-cadence.mjs';
import { sessionNoticeText, sessionNotices } from '../../src/domain/market/session/session-notice.js';
import { readFile } from 'node:fs/promises';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { RULES } from '../../src/domain/rules/thresholds.js';
import { earningsMoment } from '../../src/domain/fundamental/earnings-moment.js';
import { SHARED_AI_MODEL, requestSharedAnalysis, resolveSharedAiConfig } from '../lib/ai-shared-analysis.mjs';
import { buildCloseSeries, SEMIS_EVIDENCE_LABEL } from '../../src/domain/briefing/market-read.js';
import { completedSessionMoves, formatCompletedMove, inSessionMoves, moveSizeGrades, moveSizeLine, signedMove } from '../lib/market-analysis-moves.mjs';
import { nextRejectionLog } from '../lib/market-analysis-rejections.mjs';
import { buildMarketFlow } from '../../src/domain/market/regime/market-flow.js';
import { HEADLINE_GLOSSARY_PAIRS } from '../../src/domain/briefing/headline-terms.js';
import { expandScreenerArtifact } from '../../src/data/screener-extended.js';
import { loadThemeMaps } from '../build-scenario-state.mjs';
import { readNarrativeContext } from '../lib/narrative-context.mjs';
import { investigationFactLines, investigationSignature } from '../lib/investigation-conclusion.mjs';
import { renderMarketScenarioModel } from '../../src/domain/market/regime/regime-scenarios.js';
import { renderScenarioOutlookContext } from '../../src/domain/market/regime/scenario-outlook.js';
import { renderMacroCrossroadsContext } from '../../src/domain/scenarios/macro-crossroads.js';
import { buildCrossAssetRelations, relationContextLines } from '../../src/domain/macro/cross-asset-breaks.js';
import { branchDecisionFrame, decisionFrameContext } from '../../src/domain/scenarios/decision-frame.js';
import { renderMarketGuideContext } from '../../src/domain/guide/market-guide.js';
import { POLITICAL_EVENTS } from '../../src/domain/briefing/schedule.js';
import { indexLevels, levelValue, levelsRead } from '../../src/domain/market/indices/index-levels.js';
import { buildMarketOpening, openingFactLines } from '../../src/domain/market/story/market-story.js';
import { buildKrInvestorFlowView } from '../../src/domain/market/korea/kr-investor-flows.js';
import { interpretationFromArtifacts, marketAnalysisRegimeInput as regimeInputFromArtifacts } from '../lib/market-interpretation-inputs.mjs'; // One interpretation pipeline
import { NEWS_INTRADAY_MAX, stripColumnLabel, stripTranslatedColumnLabel } from '../lib/news-selection.mjs';
import { buildMarketAnalysisPrompt, buildMarketAnalysisRetryPrompt, inflationDirectionLine } from '../lib/market-analysis-prompt.mjs';
import { afterHoursContextLines, afterHoursSignature } from './after-hours.mjs';
import { earningsContextLines, earningsContextSignature, readEventBriefs, cashflowContextLines, readBigtechCashflow, usableBigtechCashflow } from './earnings-context.mjs';
import { marketReadingFundingLines } from '../../src/domain/themes/ai-funding-chain.js';
import { softenReaderDuty, salvageMarketAnalysis, inflationEasingContradicts, inflationReaccelContradicts, EVIDENCE_TIER_METRIC_IDS, KOREA_MOVE_MENTION_PCT, MARKET_ANALYSIS_CLOSED_SESSIONS, snapshotEvidenceRows, buildCompletedCloseBasis, marketAnalysisReversal, marketAnalysisLargeMove, marketAnalysisLargeMoveDirection, marketSentenceDay, marketSentenceRejectReason, dailyMarketSentence, MARKET_SENTENCE_LABEL, splitMarketSentence, buildMarketAnalysisEvidence, buildMarketAnalysisHeadlineContext, buildMarketAnalysisNewsEvidence, buildStructuredMarketAnalysis, describeMarketAnalysisIssues, marketAnalysisBlockCause, retainVerifiedMarketAnalysis, reusableMarketAnalysis, validateMarketAnalysisText, lastVerifiedMarketAnalysis, plainMarketFallbackSummary, MARKET_DRIVER_SLOTS } from '../lib/market-analysis-validate.mjs';
import { HIST, EARNINGS_CALENDAR_OUT, REPO_ROOT } from './paths.mjs';
// The rejected attempts of this run (scripts/lib/market-analysis-rejections.mjs) go outside the repository: in CI to
// $RUNNER_TEMP, which refresh-data.yml uploads as a short-retention Actions artifact. Rejected AI text stays out of
// every published artifact and out of the repository. A missing log starts afresh; a failed write never fails the reading.
// Review v60.19 B2: the path is read when the log is written ($RUNNER_TEMP in Actions), and the producer writes it by
// default — production always passes `request`, so tying the log to "no request" meant it was never written. A path
// inside the repository is refused (rejected AI text never enters the tree).
export const marketAnalysisRejectionsPath = () => join(process.env.RUNNER_TEMP || tmpdir(), 'market-analysis-rejections.json');
export const MARKET_ANALYSIS_REJECTIONS_OUT = marketAnalysisRejectionsPath();
export function appendMarketAnalysisRejections(attempts, run, path = marketAnalysisRejectionsPath()) {
  const inside = relative(resolve(REPO_ROOT), resolve(path));
  if (!inside.startsWith('..') && !isAbsolute(inside)) { console.warn(`[fetch-data] marketAnalysis rejection log refused inside the repository: ${path}`); return; }
  let previous = null;
  try { previous = JSON.parse(readFileSync(path, 'utf8')); } catch { /* first log */ }
  try { writeFileSync(path, `${JSON.stringify(nextRejectionLog(previous, attempts, run), null, 1)}\n`); } catch (error) { console.warn(`[fetch-data] marketAnalysis rejection log not written: ${error?.message || error}`); }
}
import { coreInflationRead } from '../../src/domain/macro/macro-read.js';
import { readNumber } from '../../src/domain/shared/number.js';
import { leaderEarningsFactLines } from '../../src/domain/briefing/leader-earnings.js';
import { readHistoryRows as expandHistoryRows } from '../../src/domain/market/indices/history-rows.js';

// Plain Korean values with their session ("10/14 종가"), never "SPX=… (ISO)"; the last verified reading rides along
// as `lastVerified` so the next run can still keep it (retainVerifiedMarketAnalysis).
// The summary names the cause it has — a provider that did not answer is not "검증을 통과하지 못해" —
// and, when a verified reading under 12 h old was not kept because this run's data contradict it, says so with its time.
// `contradicted`: the caller re-checked that reading against this run's data and it failed.
function buildMarketAnalysisFallback(data, reason, metricEvidence = buildMarketAnalysisEvidence(data), newsEvidence = buildMarketAnalysisNewsEvidence(data), { previous = null, nowMs = Date.now(), contradicted = false } = {}) {
  const lastVerified = lastVerifiedMarketAnalysis(previous, nowMs);
  const summary = plainMarketFallbackSummary(metricEvidence, { reason, lastVerifiedAt: contradicted ? lastVerified?.generatedAt || null : null });
  const fallback = buildStructuredMarketAnalysis({ data, text: summary, model: 'none', status: 'blocked', reason, metricEvidence, newsEvidence, semantic: { ok: false, issues: [reason], causalEvidenceCount: 0 } });
  return lastVerified ? { ...fallback, lastVerified } : fallback;
}

// The published narrative read only levels, so it filled its lines with statements such as
// "the two indicators are different indicators". It now receives the same deterministic regime,
// scenario and likelihood reading the 시장 상태 screen shows (same domain modules, same completed
// closes in history.json), and is asked to connect change -> meaning -> path -> what to check.
// The screen's credit axis reads the 20-session HY change from macro-history; the narrative must get
// the same series or it calls credit 'favorable' while the screen says 'neutral'.
function readPublishedMacroHistory() { return readPublished('macro-history.json'); }

// v59.85 (macro/AI review): the INFLATION_DIRECTION line states the screen's core-inflation direction (macro-read coreInflationRead:
// core PCE and core CPI 3-month pace against year-over-year — the quadrant, 물가 axis and chapter read the same flag), not a cpiDelta guess.
export function marketAnalysisInflationDirection(data, macroHistory = readPublishedMacroHistory()) {
  try {
    return coreInflationRead({ macro: data?.macro || {}, mh: macroHistory }).direction || null; // the one shared core-inflation direction
  } catch (_) { return null; }
}

// The run's own clock (nowMs) when the caller has one, so a live run reads the session admission at its own moment; a
// fixture without one reads at the artifacts' time (market-interpretation-inputs.mjs artifactClock).
export function marketAnalysisRegimeInput(data, history = [], macroHistory = readPublishedMacroHistory(), { nowMs = null } = {}) {
  return regimeInputFromArtifacts(data, history, macroHistory, Number.isFinite(nowMs) ? { nowMs } : {});
}

// The screener (several MB), theme maps and consensus are read once per file version, not on every call.
const FILE_MEMO = new Map();
function readJsonOnce(file, load = () => JSON.parse(readFileSync(file, 'utf8'))) {
  let version = null;
  try { version = statSync(file).mtimeMs; } catch (_) { return null; }
  const held = FILE_MEMO.get(file);
  if (held && held.version === version) return held.value;
  let value = null;
  try { value = load(); } catch (_) {}
  FILE_MEMO.set(file, { version, value });
  return value;
}
/**
 * The published artifacts the market reading reads beside `data` and `history`, by public-data file name. The one
 * reader is a parameter of the functions below: a dated fixture check passes its own (or `() => null`), so a 10/21
 * fixture never reads today's scenario state, calendar or screener (two such checks broke on 12/4's files).
 */
export function readPublished(name) { return readJsonOnce(`${REPO_ROOT}/public-data/${name}`); }

// One shared interpretation (scripts/lib/market-interpretation-inputs.mjs), the same stages the screens
// and scenario-state.json read. v59.70 (R8): the same screener (S&P 500 breadth, index weights, theme stages) and consensus
// inputs as the screens. v60.31: shared by the market reading's regime context and the per-screen readings
// (scripts/producer/screen-readings.mjs), so both read the one interpretation the screens draw.
export function publishedMarketInterpretation(data, history = [], published = readPublished, { nowMs = null } = {}) {
  const input = marketAnalysisRegimeInput(data, history, published('macro-history.json'), { nowMs });
  const state = published('scenario-state.json');
  const interpretation = interpretationFromArtifacts({ data, history, macroHistory: input.macroHistory, calendar: published('macro-calendar.json'), outcomes: published('scenario-outcomes.json'), previous: state,
    screener: published('screener.json'), themeMaps: readJsonOnce(`${REPO_ROOT}/content/registries/themes.json`, () => loadThemeMaps(REPO_ROOT)),
    consensus: published('consensus-estimates.json'), nowMs: input.now });
  return { input, state, interpretation };
}

export function buildMarketAnalysisRegimeContext(data, history = [], { published = readPublished, nowMs = null } = {}) {
  try {
    const { input, state, interpretation } = publishedMarketInterpretation(data, history, published, { nowMs });
    const { regime, scenarios, outlook } = interpretation;
    if (!regime?.available) return '';
    // The axes carry no sentence — title, state label and their evidence rows (판정 사유 among them). The line keeps
    // its `id: state` head: packetAxisStates (market-analysis-validate.mjs) reads the axis states from it.
    const axes = (regime.axes || []).map((axis) => `${axis.id}: ${axis.state} (${axis.title} ${axis.verdictLabel})${axis.evidence?.length ? ` — ${axis.evidence.map(([label, value]) => `${label} ${value}`).join('; ')}` : ''}`).join('\n');
    // The trend state with the SOXX (v59.70 proxy) / Russell 2000 evidence rows and the leadership-break
    // flag travel as their own lines, so the narrative cannot call the trend 양호 or say semis lead while the flag is on.
    const trend = (regime.axes || []).find((axis) => axis.id === 'trend');
    const trendLine = trend ? `추세 판정: ${trend.stateLabel || trend.state}${trend.testing ? ' (50일선 시험 구간)' : ''}${trend.capped ? ' (SOXX·러셀 2000 동반 약세로 중립 상한)' : ''} · 근거: ${(trend.evidence || []).map(([label, value]) => `${label} ${value}`).join('; ')}` : '';
    const leadership = regime.leadership;
    const leadershipLine = leadership?.break ? `주도 영역 이탈(leadershipBreak): 예 — ${leadership.summary}. 반도체·AI가 지금도 주도한다고 쓰지 말고, 최근 하락을 함께 적을 것.`
      // Leaders weak without market-wide confirmation is not "아니오" — the narrative must not say they still lead.
      : leadership?.state === 'weak' ? `주도 영역 이탈(leadershipBreak): 확산 미확인 — ${leadership.summary}. 반도체·AI가 지금도 주도한다고 쓰지 말고, 최근 하락을 함께 적을 것.`
      : leadership?.state === 'holding' ? '주도 영역 이탈(leadershipBreak): 아니오.' : '주도 영역 이탈(leadershipBreak): 확인 불가.';
    const conflicts = (regime.conflicts || []).length ? `엇갈리는 신호: ${regime.conflicts.join(' ')}` : '';
    // The semiconductor drawdown travels on its own line so the day's tension is weighed against oil and
    // rates by the size of the move, not by how many headlines a topic got.
    const semisRow = (trend?.evidence || []).find(([label]) => label === SEMIS_EVIDENCE_LABEL);
    const semisLine = semisRow ? `반도체·AI 주도주: SOXX ${semisRow[1]} — 오늘의 긴장을 고를 때 이 하락폭을 유가·금리 변화와 같은 기준(움직임의 크기와 판정 변화)으로 비교할 것.` : '';
    // The validator rejects a Korea-vs-US sentence without both session dates when they differ; the packet says so.
    const krDate = buildCloseSeries(input.history, 'kospi').at(-1)?.date || null;
    const sessions = krDate && regime.asOf && krDate !== regime.asOf ? `세션 기준일: 미국 ${regime.asOf.slice(5).replace('-', '/').replace(/^0/, '').replace('/0', '/')} · 한국 ${krDate.slice(5).replace('-', '/').replace(/^0/, '').replace('/0', '/')} — 두 시장을 한 문장에서 함께 말하면 두 날짜(12/10처럼 월/일)를 모두 적을 것.` : '';
    // The opening read the screens lead with (주도주 · 시장 전체 · 진단, market-story.js), as typed
    // lines ahead of the tally, so the reading tells the same story in the same order.
    const longrun = published('index-longrun.json');
    // The latest session's ledger, filing summaries and after-close prints as published (each is used only on its own session).
    const opening = buildMarketOpening({ history: input.history, macroHistory: input.macroHistory || null, longrun, through: regime.asOf,
      day: published('market-day.json'), briefs: published('event-briefs.json'), afterHours: published('data.json')?.afterHours || null, flows: buildKrInvestorFlowView(published('kr-investor-flows.json'), { loadState: 'ok' }), regime, events: interpretation.events || [], earnings: interpretation.indexEarnings || null });
    const story = [...openingFactLines(opening), ...leaderEarningsFactLines(published('earnings-calendar.json'), { nowMs: Date.parse(`${regime.asOf}T21:00:00Z`) })].map((line) => `시장 이야기 ${line}`);
    return [...story, `종합: ${regime.overall} (양호 ${regime.counts?.favorable ?? '-'} · 부담 ${regime.counts?.burden ?? '-'})`, sessions, priorSessionMoveLines(input.history), trendLine, leadershipLine, semisLine, marketFlowContext(data, input.history, input.now, { screener: published('screener.json') }), conflicts, axes,
      renderMarketScenarioModel(scenarios), renderScenarioOutlookContext(outlook), marketAnalysisCrossroadsContext(interpretation, state)].filter(Boolean).join('\n');
  } catch (error) {
    return '';
  }
}

// "the screens show the surface" — the packet carried the indices and the semiconductor drop
// but not where the money went. The same money-flow reading 오늘 and 시장 상태 draw (domain/market/regime/market-flow.js): sector
// ETFs, the 10-year yield, fear, the strongest and weakest sub-themes and the sectors whose sub-themes split.
export function marketFlowContext(data, history = [], nowMs = Date.now(), { screener = undefined, themes = null } = {}) {
  try {
    // `screener`: undefined reads the published file; null is "none" (a fixture's empty published set).
    const scr = screener === undefined ? readPublished('screener.json') : screener;
    const rows = scr ? Object.entries(expandScreenerArtifact(scr)?.data || {}).map(([sym, row]) => ({ sym, ...row })) : null;
    const flow = buildMarketFlow({ rotationHistory: data?.rotationHistory || null, macro: data?.macro || null, history, themes: themes || loadThemeMaps().usThemes, rows, nowMs });
    if (!flow?.available) return '';
    const t = flow.themes?.available ? flow.themes : null;
    return [`자금 흐름(미국 ${mdOf(flow.session)} 종가): ${flow.label} — ${flow.line}. ${flow.read}`,
      t ? [t.strongLine, t.weakLine, t.splitLines.length ? `같은 업종 안에서 갈린 곳: ${t.splitLines.slice(0, 4).join(' / ')}` : '',
        // The AI-chain sub-themes whose own members split (MU up, SNDK·WDC·STX down on 10/23)
        t.memberSplitLines?.length ? `같은 테마 안에서 갈린 종목: ${t.memberSplitLines.slice(0, 3).join(' / ')}` : ''].filter(Boolean).join(' · ') : '',
      '— 지수의 움직임이 어느 업종·테마에 몰렸고 돈이 어디로 옮겨갔는지(버틴 쪽과 밀린 쪽)를 직전 완료 세션을 쓰는 줄에서 한 번 쓸 것. 업종 이동을 정치·선거 같은 원인으로 단정하지 말 것; 원인은 HEADLINE_CONTEXT 보도로만 붙인다.'].filter(Boolean).join('\n');
  } catch (_) {
    return '';
  }
}

// On the session after KOSPI's -7.6% close the commentary spoke only of the next morning's
// in-session rebound — METRIC_EVIDENCE carries the latest observation, so the completed crash close never reached the
// prompt. A completed close that moved 3% in a session or 8% over five sessions travels as its own dated line.
// one-session changes only across consecutive sessions on each market's calendar, five-session
// changes across exactly five, and a US close older than the latest S&P 500 close is left out (completedSessionMove).
// The fixed five-asset list with fixed edges let SOXX lead every reading while the
// 10-year yield rose 29bp in five sessions. The declared registry (scripts/lib/market-analysis-moves.mjs) adds the
// 10-year, gold and the dollar, sizes each move against its own volatility (one and five sessions) and lists the moves
// largest first; the reading opens with the first one (validator: priorSessionMoveIssues).
export const PRIOR_SESSION_MOVE_1D_PCT = RULES.largeMove.priorSession1dPct;
export const PRIOR_SESSION_MOVE_5D_PCT = RULES.largeMove.priorSession5dPct;
export const PRIOR_SESSION_MOVE_HEAD = '직전 완료 세션의 큰 움직임';
export function priorSessionMoveLines(history = []) {
  const lines = completedSessionMoves(history).map(formatCompletedMove);
  return lines.length ? `${PRIOR_SESSION_MOVE_HEAD}: ${lines.join(' · ')} — 움직임 크기 순이다. 이후 장중 반등·하락과 별개로, 해석의 첫 줄은 맨 앞 움직임으로 열고 그 종가 변화를 날짜(12/10처럼 월/일)와 함께 첫 두 줄 안에 쓸 것.` : '';
}

// The reading anchored on KOSPI's 10/20 close (-3.73%) and never said why the market fell or why it was
// rebounding +4.48% that morning, though the headlines were in the packet. MARKET_DRIVERS sets the order — the pressure
// with its reported reasons, the current move with its reported reasons, and what would confirm or deny it — and names
// the next large-cap earnings, so "does the follow-through reach semis and big tech" has dates to check against.
const mdOf = (date) => String(date || '').slice(5).replace('-', '/').replace(/^0/, '').replace('/0', '/');
const signedPct = (value) => `${value >= 0 ? '+' : ''}${Number(value).toFixed(2)}%`;
export const NEXT_EARNINGS_MIN_WEIGHT = 0.3; // S&P 500 index weight in percent
export function nextEarningsLine(calendar, afterDate, { max = 6 } = {}) {
  const rows = (Array.isArray(calendar?.earnings) ? calendar.earnings : [])
    .filter((row) => row?.symbol && afterDate && String(row.date || '') > afterDate && Number(row.indexWeight) >= NEXT_EARNINGS_MIN_WEIGHT && row.epsActual == null);
  const date = rows.map((row) => row.date).sort()[0];
  if (!date) return '';
  const when = { bmo: true, amc: true };
  // Round 8: each moment in the owner wording (earnings-moment.js): the US day and session, then the Korean day.
  const moment = (day, hour) => earningsMoment({ date: day, hour: when[hour] ? hour : null })?.text || mdOf(day);
  const day = rows.filter((row) => row.date === date).sort((a, b) => Number(b.indexWeight) - Number(a.indexWeight)).slice(0, max);
  const groups = ['bmo', 'amc', null].map((hour) => [hour, day.filter((row) => (when[row.hour] ? row.hour : null) === hour).map((row) => row.symbol)]).filter(([, symbols]) => symbols.length);
  // The first session alone (10/27 KO·V) let the reading call 10/27 the large-cap day while MSFT·GOOGL
  // (10/28) and AMZN (10/29) carry the week; the heaviest reports of the next seven days follow, dated.
  const weekEnd = new Date(Date.parse(`${date}T00:00:00Z`) + 7 * 86400000).toISOString().slice(0, 10);
  const later = rows.filter((row) => row.date > date && row.date <= weekEnd).sort((a, b) => Number(b.indexWeight) - Number(a.indexWeight)).slice(0, 4)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || Number(b.indexWeight) - Number(a.indexWeight));
  const laterText = later.map((row) => `${moment(row.date, row.hour)} ${row.symbol}`).join(', ');
  return `다음 대형주 실적: ${groups.map(([hour, symbols]) => `${moment(date, hour)} ${symbols.join('·')}`).join(' / ')}${laterText ? ` / 이어서 비중이 큰 실적: ${laterText}` : ''}`;
}
// v58.72 (live review 10/23): with no market in session the fallback read "장중 큰 움직임 없음", and the 16:27 KST reading
// wrote "장중 큰 움직임은 없고" on a day KOSPI fell 4% intraday and closed +0.30%. The packet has no completed session's
// intraday range, so the fallback says only that no session is open now and forbids the claim.
export const NO_SESSION_ROW_NOW = '지금 진행 중인 장의 장중 값 없음 — 가장 최근 완료 종가로 쓰고, 완료된 세션의 장중 등락은 이 자료에 없으니 "장중 큰 움직임이 없었다"고 쓰지 말 것(장중 흐름은 그 날짜 헤드라인이 전할 때만 헤드라인에 귀속해 쓴다)';
// The week of the Israeli election the reading named only FOMC and earnings. Scheduled
// elections inside the next week travel with the confirm/deny row, dated in KST (the briefing schedule's own list).
export function upcomingPoliticalLine(nowMs = Date.now(), days = 7) {
  const rows = POLITICAL_EVENTS.map((event) => ({ ...event, atMs: Date.parse(event.atKst) }))
    .filter((event) => Number.isFinite(event.atMs) && event.atMs >= nowMs && event.atMs <= nowMs + days * 86400000);
  return rows.length ? `정치 일정: ${rows.map((event) => `${mdOf(event.atKst.slice(0, 10))} KST ${event.label}`).join(' / ')}` : '';
}
// The reading named the next confirmation ("11/27 확정 종가") without knowing 11/26 was a US closure and 11/27 a 13:00 ET
// session. The exchange calendar's next few days are stated as schedule, in the same line as the other dated events.
export function sessionScheduleLine(nowMs = Date.now()) {
  const said = sessionNoticeText(sessionNotices(nowMs));
  return said ? `거래소 일정: ${said}` : '';
}
// The reading said nothing about where the indexes sit on their charts (Nasdaq-100 more than
// 10% off its high, semiconductors 11% under the 50-day line, the July low as support). Rules over the closes only
// (src/domain/market/indices/index-levels.js); the line names no price target.
export function chartLevelsLine(history = []) {
  const levels = indexLevels(history);
  return levels.length ? `차트 위치: ${levels.map(levelValue).join(' · ')}. ${levelsRead(levels)}` : '';
}
// The three slots were labelled 압력 / 지금 / 확인·반증, and the model copied the
// label into the reading ("압력은 SOXX 11/11 종가 +6.01%" on the week's largest up day). The slots carry ids that are not
// Korean words (MARKET_DRIVER_SLOTS; the validator blocks an id left in the text as prompt-label-leak), and each move is
// described by its own sign.
export function marketDriversContext({ history = [], reversal = null, intradayRows = [], earningsLine = '', eventsLine = '', levelsLine = '' } = {}) {
  const prior = completedSessionMoves(history).map(formatCompletedMove).join(' · ');
  const kst = (iso) => new Date(Date.parse(iso) + 9 * 3600000).toISOString().slice(11, 16);
  const now = reversal
    ? `코스피 ${mdOf(reversal.closeDate)} 종가 ${signedPct(reversal.closeChangePct)} 뒤 장중 ${kst(reversal.observedAt)} KST 기준 ${signedPct(reversal.nowChangePct)} — 직전 완료 세션과 반대 방향`
    : '';
  const intraday = intradayRows.map((row) => `${row.label} 장중 ${kst(row.observedAt)} KST 기준 ${signedMove(row.change, row.unit)}`).join(' · ');
  const { close, live, next } = MARKET_DRIVER_SLOTS;
  return [
    `MARKET_DRIVERS (해석의 뼈대 — 아래 세 칸을 이 순서로 채운다. 칸 이름 ${close}·${live}·${next}은 본문에 쓰지 않는다. 숫자는 METRIC_EVIDENCE·REGIME_CONTEXT·KOREA_LARGE_INTRADAY_MOVE와 아래 장중 값만 쓴다. 움직임은 부호대로 쓴다: 오른 값은 상승·반등, 내린 값은 하락·약세):`,
    `- ${close} (직전 완료 세션, 움직임 크기 순 — 첫 줄은 맨 앞 움직임으로 연다): ${prior || '직전 완료 세션의 큰 움직임 없음 — 가장 최근 완료 종가의 변화'} — 이 움직임에 대해 보도된 이유를 서로 다른 것으로 2~3개 쓴다. 이유마다 "10/20 WSJ 보도에 따르면 …"처럼 HEADLINE_CONTEXT 헤드라인의 날짜(M/D, date= 값)와 출처를 같은 문장에 붙이고, 그 이유가 무엇을 거쳐 어느 쪽(반도체·대형 기술주, 금리, 유가, 신용 등)에 닿았는지 한 구절로 잇는다.`,
    `- ${live} (지금 진행 중인 장): ${[now, intraday].filter(Boolean).join(' · ') || NO_SESSION_ROW_NOW} — 이 움직임에 대해 보도된 이유를 1~3개, 같은 형식(날짜·출처)으로 쓴다. 장중 움직임의 이유는 08:00 이후 장중 속보(잠정)나 그 직전 미국 장 마감 뒤 헤드라인에서만 고르고 잠정이면 "잠정"을 쓴다. 완료 세션의 이유와 지금 장의 이유를 한 문장에 섞지 않는다.`,
    `- ${next} (확인·반증): ${[earningsLine || '다음 대형주 실적 일정 미수집', eventsLine, levelsLine].filter(Boolean).join(' / ')} — 지금 움직임이 이어지려면 무엇이 확인돼야 하고(예: 실적과 설비투자 전망이 반도체·대형 기술주로 이어지는지, 유가·신용이 같은 방향인지) 무엇이 나오면 되돌림으로 보는지 쓴다. 매매 지시·목표가 없이.`,
    '보도된 이유가 헤드라인에 없으면 지어내지 말고 "보도된 이유 미수집"이라고 쓴다. 헤드라인은 원인을 확정하지 않는다 — 한 가지 해석으로 쓴다.'
  ].join('\n');
}

// The narrative looks forward with the same branches the 거시 screen draws — the next official
// releases, each branch's chain, its three likelihood lines and the reader's choices with their opportunity cost.
export function marketAnalysisCrossroadsContext(interpretation, state = null) {
  try {
    // The previous refresh's scenario state (scripts/build-scenario-state.mjs runs after this producer) adds the
    // automated record — what changed, how the latest releases scored — and every theme's stage under the same branches.
    // The shared market guide (the 오늘 card) so the narrative explains with the same synthesis.
    const { crossroads, guide } = interpretation || {};
    if (!crossroads) return '';
    // The same decision-frame line chat gets (src/ai/context/market-content.js), not a second wording.
    const frameText = (item) => decisionFrameContext(branchDecisionFrame(item, { cash: crossroads?.cash }));
    const relationLines = relationContextLines(buildCrossAssetRelations(interpretation.inputs?.history || []));
    return [renderMacroCrossroadsContext(crossroads, { state, frameText, relationLines }), scenarioStateThemeLines(state), guide ? renderMarketGuideContext(guide) : ''].filter(Boolean).join('\n');
  } catch (_) { return ''; }
}

export function scenarioStateThemeLines(state) {
  const themes = Array.isArray(state?.themes) ? state.themes : [];
  if (!themes.length) return '';
  const byKey = new Map(themes.map((row) => [`${row.market}:${row.id}`, row]));
  // v57.81 (themes audit): each named theme carries its stage window and its last five sessions beside the month, so the
  // narrative cannot call a theme leading from the month while the week broke (validator: themeLeadClaimIssues).
  const signedPct = (value) => `${value >= 0 ? '+' : ''}${Number(value).toFixed(1)}%`;
  const named = (keys = []) => keys.map((key) => byKey.get(key)).filter(Boolean).map((row) => `${row.label}(${row.market === 'KR' ? '3개월' : '6개월'}·1개월 기준 · 1개월 ${signedPct(row.ret1m)}${Number.isFinite(row.ret5d) ? ` · 5거래일 ${signedPct(row.ret5d)}` : ''})`).slice(0, 6).join(', ');
  const h = state.highlights || {};
  // v57.75 (crash audit): theme returns lag the macro read by a session when the theme producer has not run yet; the
  // header says so, so the model does not present them as today's moves.
  const themeAsOf = state.basis?.themeAsOf || null, macroAsOf = state.basis?.macroAsOf || null;
  const lag = themeAsOf && macroAsOf && themeAsOf < macroAsOf ? ` — 거시 기준일 ${macroAsOf}보다 오래된 값, 최근 세션 움직임 반영 전이므로 오늘의 움직임으로 쓰지 마라` : '';
  // KR themes close a session after the US ones; the header prints each market's date and the stage rule.
  const byMarket = state.basis?.themeAsOfByMarket || null;
  const dates = byMarket && (byMarket.US || byMarket.KR) ? [byMarket.US ? `미국 ${byMarket.US}` : '', byMarket.KR ? `한국 ${byMarket.KR}` : ''].filter(Boolean).join(' · ') : (themeAsOf || '기준일 미확인');
  return [`【테마 시나리오 — 모든 테마를 같은 규칙으로(${dates} 확정 종가, 직전 갱신${lag}) · 단계는 6개월(한국 3개월)·1개월 수익률을 같은 기간 지수와 비교하고 최근 5거래일로 점검】`, state.rotation?.text ? `가격 기준 강약 이동: ${state.rotation.text}` : '',
    h.structuralPullbacks?.length ? `긴 추세 속 조정 + 중심 시나리오에서 역풍 아님: ${named(h.structuralPullbacks)}` : '',
    h.headwindLeaders?.length ? `거시 부담에도 주도: ${named(h.headwindLeaders)}` : '',
    h.tailwindLaggards?.length ? `거시 수혜인데 약세: ${named(h.tailwindLaggards)}` : ''].filter(Boolean).join('\n');
}

async function readHistoryRows() {
  try {
    return expandHistoryRows(JSON.parse(await readFile(HIST, 'utf8'))); // R2
  } catch (_) { return []; }
}

// Review (news trust): every browser re-translated the same English headlines through the shared AI budget, and on a
// rate limit fell back to machine translation ("금 회사 - Kitco AM 보고서"). Headlines are translated once here: titles
// already translated last run are reused, only new English titles go in one bounded request, and anything that does not
// come back as a Korean line keeps no titleKo (the browser then translates as before). A failure never blocks the cycle.
export const HEADLINE_TRANSLATION_MAX = 30; // titles a request
// The 08:00 bundle went from about 50 new English titles to about 130 (v60.62 lanes, v60.63 wires); at one request a run
// the last of them stayed English for three hours of the Korean morning. A run keeps asking the free model, a request at
// a time, up to this many titles; the shared (paid) model is still asked for the first request only.
export const HEADLINE_TRANSLATION_RUN_MAX = 150;
const hasHangul = (text) => /[가-힣]/.test(String(text || ''));
// The free model returned Korean lines with Thai, Hanja or Kana mixed in, and any one Hangul syllable
// passed. A translation is kept only when it carries no other script and at least two Hangul syllables; a cached
// translation from an earlier run is held to the same test so a bad one is not reused forever.
// The free translation model ends a headline as running prose ("…승인하고 있다", "…이라고 말하고 있다"). A headline
// states the event: the progressive ending is cut to the verb's noun, and "말하고 있다" becomes "밝혀".
export const headlineStyle = (ko) => String(ko || '')
  .replace(/(이라고|라고|다고) 말하고 있다[.]?$/, '$1 밝혀')
  .replace(/([가-힣]{2,})하고 있다[.]?$/, (all, stem) => (stem.endsWith('말') ? all : stem));

export const isCleanKoreanTitle = (text) => {
  const value = String(text || '');
  return (value.match(/[가-힣]/g) || []).length >= 2 && !/[฀-๿぀-ヿ㐀-䶿一-鿿Ѐ-ӿ؀-ۿ�]/.test(value);
};
// "Anthropic and Nscale in talks for second multibillion-dollar deal" came back as "인간형 AI와
// Nscale, 2번째 수천억 달러 규모 거래" — the company name read as an adjective and the size inflated a hundredfold. A
// translation must keep each named company (Korean or Latin spelling) and must not scale billions up.
const HEADLINE_NAMES = Object.freeze([
  [/\bAnthropic\b/i, /앤트로픽|앤스로픽|Anthropic/i], [/\bOpenAI\b/i, /오픈\s?AI|OpenAI/i], [/\bNvidia\b/i, /엔비디아|Nvidia/i],
  [/\bCoreWeave\b/i, /코어위브|CoreWeave/i], [/\bNscale\b/i, /엔스케일|Nscale/i], [/\bxAI\b/, /\bxAI\b|엑스AI/i]
]);
// "$45 billion" also came back as "4,500억 달러" (450억): every 억/조 amount in the Korean line must equal one stated in the title.
// Dollar amounts only, in units of 억 (1 million = 0.01억); "1조 2,000억 달러" is one amount.
const titleAmounts = (title) => [...String(title || '').matchAll(/\$\s?(\d+(?:\.\d+)?)\s*(?<![A-Za-z])(million|billion|bn|trillion)\b/gi)]
  .map((m) => Number(m[1]) * (/^t/i.test(m[2]) ? 10000 : /^m/i.test(m[2]) ? 0.01 : 10));
const koreanAmounts = (ko) => [...String(ko || '').matchAll(/(?:(\d[\d,]*(?:\.\d+)?)\s*조\s*)?(?:(\d[\d,]*(?:\.\d+)?)\s*억\s*)?(?:(\d[\d,]*)\s*만\s*)?달러/g)]
  .filter((m) => m[1] || m[2] || m[3]).map((m) => [m[1], m[2], m[3]].map((v) => Number(String(v || '0').replace(/,/g, ''))))
  .map(([jo, eok, man]) => jo * 10000 + eok + man / 10000);
// v58.72 (live review 10/23): "Bessent dismisses AI bubble fears" came back as "... AI 버블 우려 bác함" (Vietnamese). An
// accented Latin word is kept only when the source title has it too (Nestlé, Société Générale).
const ACCENTED_WORD = /[A-Za-zÀ-ɏḀ-ỿ]*[À-ɏḀ-ỿ][A-Za-zÀ-ɏḀ-ỿ]*/g;
// v58.74 (text audit, news translation): the free model turned "Treasury Haven" into "재정 예금 안정성" and "Bearish Euro
// Bets" into "유로 매도 건으로 상승". A market term in the title must come back as its market word; a title that fails
// keeps no titleKo, so the browser translates it with the shared model instead of showing a wrong meaning.
const HEADLINE_TERMS = Object.freeze([
  [/\bTreasur(?:y|ies)\b(?!\s+(?:Secretary|Department))/, /국채|미 국채|재무부/], [/\bhaven\b/i, /안전/], [/\bFed\b/, /연준|연방준비/],
  [/\bbearish\b/i, /약세|하락|매도|비관/], [/\bbullish\b/i, /강세|상승|매수|낙관/], [/\bselloff\b|\bsell-off\b/i, /매도|급락|하락/],
  // v58.75 (persona review): "guidance" came back as 지침/안내; a company outlook is 가이던스 or 전망.
  [/\bguidance\b/i, /가이던스|전망/],
  // "Bearish Euro Bets" passed as "유로 매도 건으로 상승" (매도 satisfied the bearish term); a bet is a 베팅/포지션.
  [/\b(?:bearish|bullish)\b(?:\s+\S+){0,2}\s+bets?\b/i, /(?:약세|강세|하락|상승|매도|매수|숏|롱)\s*(?:베팅|포지션)|공매도/],
  // v59.56 (text-quality audit): 'high junk' came back as '고위 자산'·'상승' — a junk/high-yield credit word must stay a credit word.
  [/\bjunk\b|\bhigh[- ]yield\b/i, /정크|하이일드|투기\s*등급|고위험\s*(?:채|회사채|등급)/]
]);
// v58.75 (persona review): the shared model is told the market words up front (the validator above only rejects a miss
// afterwards). The free Workers AI path takes no instructions; its misses fall to this prompt through the validator.
export const HEADLINE_GLOSSARY = HEADLINE_GLOSSARY_PAIRS.map(([en, ko]) => `${en} → ${ko}`).join(', '); // shared with the browser's after-translation fixes
// The one judge of a headline's Korean title, for the news bundle (fetch-data.mjs) and the day ledger
// (build-market-day.mjs) alike: { ok, reason }. A title written in Korean is its own title; otherwise the translation must
// pass every rule above, and the first rule it fails is the reason (a failed title is marked titleKoFailed and the screens
// show the ledger's event words or the original with its mark).
export const KOREAN_TITLE_REASONS = Object.freeze(['missing', 'few-hangul', 'other-script', 'unfinished-verb', 'market-term', 'accented-word', 'company-name', 'scaled-amount', 'amount-mismatch', 'person-name', 'direction-flip', 'number-missing', 'no-change-flip', 'comparison-word', 'hedge-dropped', 'attribution-dropped', 'price-yield']);
// Live audit 2026-12-06: "Nvidia CEO Huang told House lawmakers …" came back as "엔비디아 CEO 황정음, …" — a surname alone
// expanded to another real person's full name. A romanized East Asian surname maps to one Hangul syllable; a Korean-order
// full name in the translation (that syllable and two more, as one word) needs the source to carry a given name after the
// surname ("Lee Jae-myung" → 이재명, "Xi Jinping" → 시진핑). A Western-order name ("Jensen Huang") is written 젠슨 황, never
// as one three-syllable word, so it supports none.
const HEADLINE_SURNAMES = Object.freeze([
  [/\b(?:Huang|Hwang)\b/, '황'], [/\bKim\b/, '김'], [/\b(?:Lee|Yi|Rhee)\b/, '이'], [/\bPark\b/, '박'], [/\bChoi\b/, '최'], [/\b(?:Chung|Jung|Jeong)\b/, '정'],
  [/\bCho\b/, '조'], [/\bKang\b/, '강'], [/\b(?:Yoon|Yun)\b/, '윤'], [/\b(?:Jang|Chang|Zhang)\b/, '장'], [/\bLim\b/, '임'], [/\bShin\b/, '신'],
  [/\bAhn\b/, '안'], [/\bXi\b/, '시'], [/\bWang\b/, '왕'], [/\bLi\b/, '리'], [/\bLin\b/, '린']
]);
// Two-syllable endings that follow a surname syllable without making a name (황에게, 김에서, 황대표 …).
const NAME_PARTICLE_TAIL = /^(?:에게|에서|으로|처럼|까지|부터|보다|한테|이라|이며|이고|마저|조차|하고|에도|에는|과의|와의|으로서|대표|회장|사장|의장|총리|주석|장관|총재|박사|교수)$/;
function unsupportedPersonName(source, text) {
  for (const [surname, syllable] of HEADLINE_SURNAMES) {
    const at = source.match(new RegExp(`${surname.source}(?:\\s+([A-Z][a-z]+(?:-[a-z]+)?))?`));
    if (!at) continue;
    const koreanOrder = !!at[1] && !/^(?:CEO|Says?|Told|Is|Was|And|To|In|On|For|Of|At|Said)$/i.test(at[1]);
    if (koreanOrder) continue;
    const word = new RegExp(`(?<![가-힣])${syllable}([가-힣]{2})(?:[은는이가을를의도와과]?)(?![가-힣])`, 'g');
    if ([...text.matchAll(word)].some((match) => !NAME_PARTICLE_TAIL.test(match[1]))) return true;
  }
  return false;
}
// "US suffers surprise job losses in November" came back as "예상 외의 실업자 증가" — the losses (down) became an increase
// (up). A title whose direction words all point one way must not come back with only the opposite direction.
const SOURCE_UP = /\b(?:rise[sn]?|rising|rose|gain(?:s|ed|ing)?|jump(?:s|ed|ing)?|surge[sd]?|surging|soar(?:s|ed|ing)?|rall(?:y|ies|ied|ying)|climb(?:s|ed|ing)?|higher(?!-)|increase[sd]?|increasing|hike[sd]?|boost(?:s|ed)?|raise[sd]?|grow(?:s|ing)?|grew|more\s+jobs)\b/i;
const SOURCE_DOWN = /\b(?:fall(?:s|ing)?|fell|drop(?:s|ped|ping)?|decline[sd]?|declining|slump(?:s|ed)?|plunge[sd]?|plunging|tumble[sd]?|tumbling|sink(?:s|ing)?|sank|slide[s]?|sliding|slid|loss(?:es)?|lose[s]?|losing|lost|lower(?:s|ed)?(?!-)|decrease[sd]?|shrink(?:s|ing)?|shrank|cut(?:s|ting)?|fewer|slow(?:s|ed|ing|down)?|weak(?:er|ens?|ened)?|sell-?off|plummet(?:s|ed)?|slash(?:es|ed)?)\b/i;
const KOREAN_UP = /상승|올라|오른|올랐|오르|급등|폭등|강세|증가|(?<!오)늘|확대|상회|웃돌|넘어|인상|성장|개선|회복|반등|최고|상향|급증|뛰|치솟|랠리|호조|돌파|높/;
const KOREAN_DOWN = /하락|떨어|내려|내린|내렸|내리|밀려|밀리|밀린|밀렸|급락|폭락|약세|감소|줄|축소|손실|적자|잃|상실|하회|미달|밑돌|못\s?미|부진|둔화|약화|인하|감원|해고|삭감|낮|후퇴|위축|추락|매도|빠져|빠지|빠진|하향|최저|침체|악화|꺾|타격|급감|실직|일자리\s?(?:감소|손실)/;
function directionFlipped(source, text) {
  const up = SOURCE_UP.test(source), down = SOURCE_DOWN.test(source);
  if (up === down) return false; // no direction, or both: nothing one-way to flip
  return up ? KOREAN_DOWN.test(text) && !KOREAN_UP.test(text) : KOREAN_UP.test(text) && !KOREAN_DOWN.test(text);
}
// A Korean outlet's own title keeps the press's one-character Hanja abbreviations (美 증시, 中 수출, 반도체株, KB證); four stored
// Korean titles were marked failed for 美 alone. Those characters are not another script in a source title.
const PRESS_HANJA = /[美中日韓北英獨佛株銀證]/g;
const isKoreanSource = (title) => isCleanKoreanTitle(String(title || '').replace(PRESS_HANJA, ''));
// `translation`: judge `ko` as a translation even when the source title is Korean (isFaithfulKoreanTitle).
export function judgeKoreanTitle(title, ko, { translation = false } = {}) {
  if (!translation && isKoreanSource(title)) return { ok: true, reason: 'source-korean' };
  const text = String(ko || '');
  if (!text.trim()) return { ok: false, reason: 'missing' };
  if ((text.match(/[가-힣]/g) || []).length < 2) return { ok: false, reason: 'few-hangul' };
  if (!isCleanKoreanTitle(text)) return { ok: false, reason: 'other-script' };
  // A dictionary-form verb left mid-headline ('소식통은 말하다') is an unfinished translation, not a title.
  if (/(?:말하|밝히|전하|보도하)다(?=\s|[,.·]|$)/.test(text)) return { ok: false, reason: 'unfinished-verb' };
  const source = String(title || '');
  if (!HEADLINE_TERMS.every(([en, kr]) => !en.test(source) || kr.test(text))) return { ok: false, reason: 'market-term' };
  if ((text.match(ACCENTED_WORD) || []).some((word) => !source.includes(word))) return { ok: false, reason: 'accented-word' };
  if (!HEADLINE_NAMES.every(([en, kr]) => !en.test(source) || kr.test(text))) return { ok: false, reason: 'company-name' };
  if (/multi-?billion|\bbillions?\b/i.test(source) && !/trillion/i.test(source) && /수천억|수조/.test(text)) return { ok: false, reason: 'scaled-amount' };
  const stated = titleAmounts(title);
  if (stated.length && !koreanAmounts(ko).every((amount) => stated.some((value) => Math.abs(amount - value) <= value * 0.01))) return { ok: false, reason: 'amount-mismatch' };
  if (unsupportedPersonName(source, text)) return { ok: false, reason: 'person-name' };
  if (directionFlipped(source, text)) return { ok: false, reason: 'direction-flip' };
  const meaning = meaningDamage(source, text);
  if (meaning) return { ok: false, reason: meaning };
  return { ok: true, reason: 'translated' };
}

// The meaning a translation must keep beyond its words (2026-12 news audit: "BoE expected to hold rates at 4.25%" came
// back as "4.25% 인상 전망", "almost $3 billion" as "30억 달러 이상", "could come if" as "단행", "Analysts say …" with the
// speaker gone, "Treasury prices fall" as "국채 금리 하락"). A failed pair keeps the original title on the screens.
//  - figures: every percent and decimal level of the source is printed in the Korean (amounts have their own check);
//  - no change: a hold/keep/steady/unchanged source with no move word of its own is not a rise or a cut in Korean;
//  - comparison: "almost/nearly/under" is not "이상/넘", "over/at least/more than" is not "거의/미만/이하";
//  - hedge: a may/could/expected/plans/considers source keeps a hedge word in Korean, never a done deed;
//  - attribution: a source that names who says it keeps a speaker or a reporting word in Korean;
//  - price and yield: a bond's price and its yield move opposite ways, so a price word is not a yield word.
const SOURCE_PERCENT = /(\d+(?:\.\d+)?)\s?(?:%|(?<![A-Za-z])(?:percent|pct)\b)/gi;
const SOURCE_LEVEL = /(?<![$€£¥\d.,])(\d{1,3}(?:,\d{3})*\.\d+)(?![\d.,])(?!\s*(?:%|percent|pct|billion|million|trillion|bn|mn|[bmkt]\b))/gi;
const NO_CHANGE = /\b(?:holds?|held|holding|keeps?|kept|steady|unchanged|pause[sd]?|pausing|on hold|stand pat|flat)\b/i;
const KOREAN_NO_CHANGE = /동결|유지|보합|그대로|멈|중단|변동\s?없|제자리|횡보/;
const KOREAN_MOVE = /인상|인하|상승|하락|올|내렸|내린|내려|급등|급락/;
const SOURCE_BELOW = /\b(?:almost|nearly|just under|less than|under|close to|up to)\b/i;
const SOURCE_ABOVE = /\b(?:over|more than|above|at least|exceed(?:s|ed|ing)?|topp?(?:s|ed|ing)?)\b/i;
const KOREAN_ABOVE = /이상|초과|넘|웃돌|상회/;
const KOREAN_BELOW = /거의|가까이|육박|미만|이하|밑돌|하회|최대/;
const SOURCE_HEDGE = /\b(?:may|might|could|would|expected to|expects?|likely|unlikely|plans? to|planning|considers?|considering|weighs?|mulls?|eyes|set to|poised to|reportedly|in talks|talks to|nears?|if|possible|potential(?:ly)?|risks?|threatens?|aims? to|proposes?|proposal)\b/i;
const KOREAN_HEDGE = /가능|전망|예상|검토|계획|추진|보도|수\s?있|수도|듯|우려|관측|저울|모색|협상|논의|만약|경우|예정|방침|노려|주시|위험|위협|목표|제안|임박|근접|앞두|하면|이면|땐|때|기대|조짐|할지|될지|일지|을지|어떻게|\?/;
const SOURCE_SPEAKER = /\b(?:says?|said|according to|told|warns?|warned|claims?|claimed|reportedly|sources?|reports?\s*$)\b|\b(?:WSJ|Bloomberg|Reuters|FT|CNBC|Axios|The Information)\s+(?:says|reports?)\b|^[A-Z][\w.&'-]*(?:\s[A-Z][\w.&'-]*){0,3}\s*:/;
// A speaker printed as the title's subject ("JP모건의 …, 연준 1월 인상") or after a dash keeps the attribution too.
const KOREAN_SPEAKER_FORM = /^[^,]{2,40},\s|\s[-–—]\s\S/;
const KOREAN_SPEAKER = /따르면|보도|밝혔|밝혀|밝힌|말했|말한|라고|이라고|이라며|라며|전했|경고|주장|언급|발언|소식통|관계자|애널|분석가|전문가|[“”"‘’']|:|의하면|지적|평가|예상|전망|관측|진단|\bCEO\b|회장|총재|의장|장관|대통령|대변인|측/;
const PRICE_WORD = /\b(?:treasur(?:y|ies)|bonds?|gilts?|bunds?|notes?)\b[^.]{0,20}\bprices?\b|\bprices?\s+of\s+(?:treasur|bond|gilt)/i;
function koreanSideNear(text, subject) {
  const match = new RegExp(`${subject}\\s?(?:은|는|이|가|도)?\\s?(상승|하락|급등|급락|올|오르|내리|내려|떨어|오른|내린)`).exec(text);
  if (!match) return 0;
  return /상승|급등|올|오르|오른/.test(match[1]) ? 1 : -1;
}
const numbersIn = (text) => new Set([...String(text).matchAll(/\d+(?:[.,]\d+)*/g)].map((m) => m[0].replace(/,/g, '')).map((value) => String(Number(value))));
function meaningDamage(source, text) {
  const shown = numbersIn(text);
  const want = [...[...source.matchAll(SOURCE_PERCENT)].map((m) => m[1]), ...[...source.matchAll(SOURCE_LEVEL)].map((m) => m[1].replace(/,/g, ''))];
  if (want.some((value) => !shown.has(String(Number(value))))) return 'number-missing';
  if (NO_CHANGE.test(source) && !SOURCE_UP.test(source) && !SOURCE_DOWN.test(source) && KOREAN_MOVE.test(text) && !KOREAN_NO_CHANGE.test(text)) return 'no-change-flip';
  const below = SOURCE_BELOW.test(source), above = SOURCE_ABOVE.test(source);
  if ((below && !above && KOREAN_ABOVE.test(text) && !KOREAN_BELOW.test(text)) || (above && !below && KOREAN_BELOW.test(text) && !KOREAN_ABOVE.test(text))) return 'comparison-word';
  if (SOURCE_HEDGE.test(source) && !KOREAN_HEDGE.test(text)) return 'hedge-dropped';
  if (SOURCE_SPEAKER.test(source) && !KOREAN_SPEAKER.test(text) && !KOREAN_SPEAKER_FORM.test(text)) return 'attribution-dropped';
  const price = PRICE_WORD.test(source), yieldWord = /\byields?\b/i.test(source);
  if (price && !yieldWord && /금리|수익률/.test(text) && !/가격/.test(text)) return 'price-yield';
  if (yieldWord && !price && /가격/.test(text) && !/금리|수익률/.test(text)) return 'price-yield';
  const priceSide = koreanSideNear(text, '가격'), rateSide = koreanSideNear(text, '(?:금리|수익률)');
  if (/국채|채권/.test(text) && priceSide && rateSide && priceSide === rateSide) return 'price-yield';
  return null;
}
// A translation that passes the judge on its own (the source title's language aside).
export const isFaithfulKoreanTitle = (title, ko) => judgeKoreanTitle(title, ko, { translation: true }).ok;
// v59.74 (site QA 11/7: '… market eyes Fed policy : Finance : JKN' was translated with its feed tail): trailing
// ' : Section : Outlet' / ' | Outlet' segments are the feed's labels, not the headline, and are not sent for translation.
export const headlineForTranslation = (title) => stripColumnLabel(title).replace(/(?:\s+[:|]\s+[A-Z][\w.&'-]*(?:\s[A-Z][\w.&'-]*){0,2}){1,3}$/, '').trim().slice(0, 300);
export async function translateHeadlines(items, { previous = [], request = null, translate = null } = {}) {
  const list = (Array.isArray(items) ? items : []).filter(item => typeof item?.title === 'string' && item.title.trim());
  const known = new Map();
  for (const item of [...(Array.isArray(previous) ? previous : []), ...list]) {
    if (typeof item?.title === 'string' && item.titleKo && isFaithfulKoreanTitle(item.title, item.titleKo)) {
      known.set(stripColumnLabel(item.title), stripTranslatedColumnLabel(item.title, item.titleKo));
    }
  }
  let reused = 0;
  const groups = new Map();
  const reuse = (item, ko) => {
    if (!ko || ko.length > 200 || !isFaithfulKoreanTitle(item.title, ko)) return false;
    item.titleKo = ko;
    reused++;
    return true;
  };
  for (const item of list) {
    if (hasHangul(item.title) || item.titleKo) continue;
    // Use the full key. Two long titles can share the first 300 characters sent to the model.
    const key = stripColumnLabel(item.title);
    if (!key || reuse(item, known.get(key))) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const queue = Array.from(groups.values(), group => group[0]).slice(0, HEADLINE_TRANSLATION_RUN_MAX);
  const take = () => queue.splice(0, HEADLINE_TRANSLATION_MAX);
  let last = await translateHeadlineBatch(take(), { request, translate });
  const total = { ...last };
  while (queue.length && last.provider === 'workers-ai' && last.translated > 0) {
    last = await translateHeadlineBatch(take(), { translate });
    total.translated += last.translated;
    total.pending += last.pending;
    if (last.provider !== 'workers-ai') total.freeReason = last.freeReason || last.reason;
  }
  for (const [first, ...duplicates] of groups.values()) {
    if (!first.titleKo) continue;
    const ko = stripTranslatedColumnLabel(first.title, first.titleKo);
    for (const item of duplicates) if (!item.titleKo) reuse(item, ko);
  }
  return { ...total, reused };
}
async function translateHeadlineBatch(pending, { request = null, translate = null } = {}) {
  const reused = 0;
  const accept = (strings, targets = pending) => {
    let count = 0;
    targets.forEach((item, index) => {
      const ko = headlineStyle(typeof strings[index] === 'string' ? strings[index].replace(/\s+/g, ' ').trim() : '');
      if (isFaithfulKoreanTitle(item.title, ko) && ko.length <= 200) { item.titleKo = ko; count += 1; }
    });
    return count;
  };
  // Workers AI first (free daily allowance on the Worker). Every title is judged on its own, so the ones that pass are
  // kept whatever the batch's yield; only the titles still without a Korean title go to the shared model. (The whole
  // free batch used to be dropped under 80%, so a day with no shared-model credit published no translation at all.)
  let freeReason = null;
  let freeKept = 0;
  if (pending.length && typeof translate === 'function') {
    let free = null;
    try { free = await translate(pending.map((item) => headlineForTranslation(item.title))); } catch (_) { free = null; }
    if (Array.isArray(free?.translations) && free.translations.length === pending.length) {
      const translated = accept(free.translations);
      if (translated >= Math.ceil(pending.length * 0.8)) return { reused, translated, pending: pending.length, provider: 'workers-ai', model: free.model || null, reason: null };
      freeKept = translated;
      freeReason = free.reason || 'workers-ai-low-yield';
    } else freeReason = free?.reason || 'workers-ai-unavailable';
  }
  const rest = pending.filter((item) => !item.titleKo);
  const kept = freeKept ? { provider: 'workers-ai' } : {};
  if (!rest.length || typeof request !== 'function') return { reused, translated: freeKept, pending: pending.length, ...kept, reason: rest.length ? 'no-request' : null, ...(freeReason ? { freeReason } : {}) };
  const prompt = ['다음 영어 금융 뉴스 헤드라인을 자연스러운 한국어 기사 제목으로 옮겨라. 고유명사·티커·숫자는 그대로 두고, 뜻을 더하거나 빼지 마라.',
    `시장 용어는 다음처럼 옮긴다: ${HEADLINE_GLOSSARY}.`,
    `출력은 JSON 문자열 배열 하나만, 입력과 같은 순서로 정확히 ${rest.length}개.`,
    JSON.stringify(rest.map((item) => headlineForTranslation(item.title)))].join('\n');
  let result = null;
  try { result = await request(prompt); } catch (_) { result = null; }
  const text = String(result?.text || '');
  let parsed = null;
  try { parsed = JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1)); } catch (_) { parsed = null; }
  if (!Array.isArray(parsed) || parsed.length !== rest.length) return { reused, translated: freeKept, pending: pending.length, ...kept, reason: result?.reason || 'unparsed', ...(freeReason ? { freeReason } : {}) };
  return { reused, translated: freeKept + accept(parsed, rest), pending: pending.length, provider: 'shared-ai', reason: null, ...(freeReason ? { freeReason } : {}) };
}

function readEarningsCalendar() {
  try { return JSON.parse(readFileSync(EARNINGS_CALENDAR_OUT, 'utf8')); } catch (_) { return null; }
}

export async function genMarketAnalysis(data, snapshot = null, { windowMs = 0, previous = null, request = null, nowMs = Date.now(), history = null, narrative = null, earnings = undefined, eventBriefs = undefined, bigtechCashflow = undefined, fundingInputs = undefined, published = readPublished, recordRejections = appendMarketAnalysisRejections, validator = validateMarketAnalysisText } = {}) {
  const metricEvidence = buildMarketAnalysisEvidence(data, { snapshot });
  const newsEvidence = buildMarketAnalysisNewsEvidence(data);
  const keep = { previous, nowMs }; // Every fallback carries the last verified reading forward
  if (metricEvidence.length < 2) return buildMarketAnalysisFallback(data, 'metric-evidence-insufficient', metricEvidence, newsEvidence, keep);
  const narrativeContext = narrative || readNarrativeContext({ nowMs }); // `narrative` is a fixture seam
  // 2026-10-19 data audit: a reading reused across the 08:00 KST day boundary carries no sentence candidate, so the new
  // day's sentence could not be written until the evidence happened to change. The first run of a day whose sentence
  // is still yesterday's writes afresh once (a reading generated earlier that same day is reusable again).
  const sentenceDayOpen = previous?.sentence?.day !== marketSentenceDay(nowMs) && marketSentenceDay(Date.parse(previous?.generatedAt || '') || 0) !== marketSentenceDay(nowMs);
  const headlineContext = buildMarketAnalysisHeadlineContext(data);
  // A new after-hours move (whole-percent key) reopens the reading, like a new narrative theme does.
  const afterHoursKey = afterHoursSignature(data?.afterHours);
  // The reports whose sessions closed on the latest US close (event-briefs.json) reopen the reading the same way.
  // `history`/`eventBriefs` are fixture seams; the close date comes from the published history like the prompt's.
  const briefsInput = eventBriefs === undefined ? readEventBriefs() : eventBriefs;
  const historyEarly = history || await readHistoryRows();
  const earningsCloseDate = buildCloseSeries(historyEarly, 'spx').at(-1)?.date || null;
  const earningsKey = earningsContextSignature(briefsInput, earningsCloseDate);
  // The market investigation's conclusion on the same US close (this run's, data.marketInvestigation): the reading names
  // causes as the investigation does. Another session's or a missing investigation gives no lines and changes nothing.
  const investigationLines = investigationFactLines(data?.marketInvestigation, { session: earningsCloseDate });
  const investigationKey = investigationSignature(investigationLines);
  // The dated schedule the prompt states (the next large-cap report, elections, exchange closures): a corrected or removed
  // row is new material, so it reopens the reading and clears a blocked attempt's key, as a new theme does. Built from the
  // same lines the prompt prints, so a file's write time alone changes nothing.
  const earningsInput = earnings === undefined ? readEarningsCalendar() : earnings;
  const scheduleLines = [nextEarningsLine(earningsInput, earningsCloseDate), upcomingPoliticalLine(nowMs), sessionScheduleLine(nowMs)].filter(Boolean).join(' / ');
  const scheduleKey = scheduleLines ? createHash('sha1').update(scheduleLines).digest('hex').slice(0, 12) : '';
  const alerts = eventHeadlines((Array.isArray(data?.newsIntraday) ? data.newsIntraday : []).slice(0, NEWS_INTRADAY_MAX));
  const alertKey = alerts.length ? createHash('sha256').update(JSON.stringify(alerts)).digest('hex').slice(0, 16) : '';
  const inputSignature = [narrativeContext.signature || '', alertKey ? 'alerts:' + alertKey : '', afterHoursKey ? `ah:${afterHoursKey}` : '', earningsKey ? `er:${earningsKey}` : '', investigationKey, scheduleKey ? `sk:${scheduleKey}` : ''].filter(Boolean).join('|') || narrativeContext.signature;
  const reused = sentenceDayOpen ? null : reusableMarketAnalysis(previous, { metricEvidence, newsEvidence, headlineContext, narrativeSignature: inputSignature, nowMs });
  if (reused) {
    console.log(`[fetch-data] marketAnalysis evidence and headlines unchanged — reusing verified analysis from ${reused.generatedAt} (no AI call)`);
    return reused;
  }
  // v58.71 (pipeline audit): a blocked attempt kept the old signature, so unchanged inputs never matched the reuse check and
  // every 30-minute run (nights and weekends too) spent two model calls on the same material for up to 12 h. The blocked
  // attempt's inputs (evidence, news, headlines, themes, sentence day) are kept as a key; the same key does not call again.
  const evidenceIds = (rows) => [...new Set((Array.isArray(rows) ? rows : []).map((row) => String(row?.evidenceId || '')))].sort().join(',');
  const attemptKey = createHash('sha1').update([evidenceIds(metricEvidence), evidenceIds(newsEvidence), evidenceIds(headlineContext), String(inputSignature || ''), marketSentenceDay(nowMs)].join('|')).digest('hex').slice(0, 16);
  if (previous?.blockedAttemptKey === attemptKey) {
    const reason = previous.retained?.reason || previous.reason || 'analysis-blocked';
    const again = retainVerifiedMarketAnalysis(previous, { reason, nowMs });
    console.log(`[fetch-data] marketAnalysis inputs unchanged since the blocked attempt — no AI call (${again ? 'retained' : 'fallback'})`);
    return { ...(again || buildMarketAnalysisFallback(data, reason, metricEvidence, newsEvidence, keep)), blockedAttemptKey: attemptKey };
  }
  // `request` is a fixture seam (ci contract); production always uses the shared Worker.
  if (!request && !resolveSharedAiConfig()) return buildMarketAnalysisFallback(data, 'shared-ai-not-configured', metricEvidence, newsEvidence, keep);
  const ask = request || requestSharedAnalysis;
  // A thrown provider failure (timeout, network) went straight to the plain fallback and never tried the
  // previous verified reading. Every failure after this point goes through retainOrFallback; until the validator context
  // exists it can only fall back (a reading is never kept without being re-checked against this run's data).
  let retainOrFallback = (reason) => buildMarketAnalysisFallback(data, reason, metricEvidence, newsEvidence, keep);
  try {
    const changeOf = new Map(snapshotEvidenceRows(snapshot).filter(row => row?.evidenceId && readNumber(row.changePct) != null).map(row => [row.evidenceId, Number(row.changePct)]));
    // T08: the briefing shows completed closes, and the commentary under it opened with KOSPI/WTI/DXY/gold
    // in-session moves. Only completed-session values reach the prompt; in-session rows stay out (the validator still
    // requires 장중 + time if one appears). T03: a rate's change is given in bp — its changePct is a relative change of
    // the yield (-0.08% of 5.24% is -0.4bp), which the model wrote as "금리 -0.08%".
    const promptEvidence = metricEvidence.filter((row) => !row.session || MARKET_ANALYSIS_CLOSED_SESSIONS.includes(row.session));
    const changeText = (row) => {
      if (!changeOf.has(row.evidenceId)) return '';
      const pct = changeOf.get(row.evidenceId);
      if (row.unit === 'percent') { const bp = (row.value - row.value / (1 + pct / 100)) * 100; return ` change=${bp >= 0 ? '+' : ''}${bp.toFixed(1)}bp vs previous close`; }
      return ` change=${pct >= 0 ? '+' : ''}${pct.toFixed(2)}% vs previous close`;
    };
    const evidenceLines = promptEvidence.slice(0, 24).map(row => `- ${row.evidenceId} ${row.label}=${row.value} ${row.unit}${row.basis ? ` (${row.basis})` : ''}${changeText(row)} observedAt=${row.observedAt} session=${row.session || 'n/a'} source=${row.source}`).join('\n');
    // v57.69 (2026-10-15 crash audit): KOSPI fell over 5% in session and the commentary, built from completed closes only,
    // never mentioned it. A Korean move of 3% or more in session is offered on its own, labelled 장중 with its KST time.
    const kstTime = (iso) => new Date(Date.parse(iso) + 9 * 3600000).toISOString().slice(11, 16);
    const koreaIntradayLines = metricEvidence
      .filter((row) => row.metricId === 'market.kospi' && row.session && !MARKET_ANALYSIS_CLOSED_SESSIONS.includes(row.session) && Math.abs(changeOf.get(row.evidenceId)) >= KOREA_MOVE_MENTION_PCT)
      .map((row) => `- ${row.evidenceId} ${row.label}=${row.value} ${row.unit}${changeText(row)} 장중 ${kstTime(row.observedAt)} KST 기준(지연 값) session=${row.session}`).join('\n');
    // Live 2026-10-21: KOSPI +3.3% was explained only as "AI 투자심리 회복" while Nasdaq 100 futures were +0.99% — US index
    // futures trade around the clock, so they are in session at every run and never reached the closed-only evidence.
    // The evidence tier's in-session rows (futures, Asian indices mid-session) are offered with 장중 + KST time.
    const crossMarketIntradayLines = metricEvidence
      .filter((row) => EVIDENCE_TIER_METRIC_IDS.includes(row.metricId) && row.session && !MARKET_ANALYSIS_CLOSED_SESSIONS.includes(row.session) && changeOf.has(row.evidenceId))
      .map((row) => `- ${row.evidenceId} ${row.label}=${row.value} ${row.unit}${changeText(row)} 장중 ${kstTime(row.observedAt)} KST 기준(지연 값) session=${row.session}`).join('\n');
    // The same completed closes feed REGIME_CONTEXT and the validator's completed-close basis for in-session rows.
    const historyRows = historyEarly; // `history` is a fixture seam (a dated test must not read rows published after it)
    const regimeContext = buildMarketAnalysisRegimeContext(data, historyRows, { published, nowMs });
    // The after-hours lines are part of the packet the validator checks numbers against.
    const afterHoursLines = afterHoursContextLines(data?.afterHours);
    const earningsLines = earningsContextLines(briefsInput, earningsCloseDate);
    // SEC quarterly cash flow (hyperscaler total + the night's big-tech reporters); `bigtechCashflow` is a fixture seam.
    const cashflowLines = cashflowContextLines(bigtechCashflow === undefined ? readBigtechCashflow() : bigtechCashflow, briefsInput, earningsCloseDate, { nowMs });
    const inflationDirection = marketAnalysisInflationDirection(data, published('macro-history.json')); // The screen's core-inflation direction, one read for prompt and gates
    // The AI funding chain (automated links + researched rows, each dated) and the other researched rows, given beside the
    // session schedule; the validator sees the same lines so a quoted CDS or yield is a known figure.
    // fundingInputs: undefined reads the published files; null pins the lane empty (fixtures and the model check).
    const funding = fundingInputs === undefined ? { macroHistory: published('macro-history.json'), research: published('research-reference.json') } : fundingInputs;
    const fundingLines = funding ? marketReadingFundingLines({ cashflow: usableBigtechCashflow(bigtechCashflow === undefined ? readBigtechCashflow() : bigtechCashflow, { nowMs }),
      macroHistory: funding.macroHistory || null, research: funding.research || null, nowMs }).join(' / ') : '';
    const validate = (body) => validator(body, data, snapshot, { context: [regimeContext, afterHoursLines, earningsLines, cashflowLines, fundingLines, ...investigationLines].filter(Boolean).join('\n'), history: historyRows, inflationDirection });
    // A large equity move (KOSPI 3% / S&P 500 1%) lets the day's sentence be replaced once (dailyMarketSentence).
    // Computed before the prompt so the first attempt is told a cause must be attributed (the validator blocks
    // an unattributed reading on such a day; before, only the retry was told and both 10/15 05:55Z/07:52Z attempts failed).
    const largeMove = marketAnalysisLargeMove(metricEvidence, changeOf, data); // Same rule and headline window as the validator
    const largeMoveDirection = marketAnalysisLargeMoveDirection(metricEvidence, changeOf, data);
    const newsLines = newsEvidence.map(row => `- ${row.evidenceId} ${row.title} [${row.source}] observedAt=${row.observedAt}`).join('\n');
    // Each headline carries its KST date (date=M/D) so a reason can be cited with the day it was reported.
    const kstDay = (iso) => { const ms = Date.parse(iso || ''); return Number.isFinite(ms) ? mdOf(new Date(ms + 9 * 3600000).toISOString().slice(0, 10)) : '날짜 미상'; };
    const headlineLines = buildMarketAnalysisHeadlineContext(data).map(row => `- ${row.evidenceId} ${row.verification === 'unconfirmed' ? '[미확인 보도] ' : ''}${row.title} [${row.source}] date=${kstDay(row.observedAt)} observedAt=${row.observedAt}`).join('\n');
    // post-08:00 headlines are the only news on a Korean session's events before the next bundle; they are
    // labelled provisional so the model does not present them as settled.
    const intradayLines = (Array.isArray(data?.newsIntraday) ? data.newsIntraday : []).slice(0, NEWS_INTRADAY_MAX)
      .filter((row) => row && row.title && row.publishedAt)
      .map((row) => `- [08:00 이후 장중 속보(잠정)] ${row.title} [${row.source || 'unknown'}] date=${kstDay(row.publishedAt)} publishedAt=${row.publishedAt}`).join('\n');
    const reversal = marketAnalysisReversal(metricEvidence, changeOf, buildCompletedCloseBasis(metricEvidence, historyRows));
    // Oil moved -2.6% in session on the Iran-talks headlines, so in-session oil was offered at ±2%. v60.18: it
    // was the only in-session row, and on 11/11 the reading said the US session had no data with the S&P 500 +1.44%. The
    // declared registry offers every in-session metric that reaches its own materiality (the S&P 500 always).
    const intradayRows = inSessionMoves(metricEvidence, changeOf, historyRows, { closedSessions: MARKET_ANALYSIS_CLOSED_SESSIONS });
    const usCloseDate = buildCloseSeries(historyRows, 'spx').at(-1)?.date || null;
    const usCloseAt = usCloseDate ? `${mdOf(usCloseDate)} 16:00 ET` : null;
    const driversContext = marketDriversContext({ history: historyRows, reversal, intradayRows, earningsLine: nextEarningsLine(earningsInput, usCloseDate), eventsLine: [upcomingPoliticalLine(nowMs), sessionScheduleLine(nowMs), fundingLines].filter(Boolean).join(' / '), levelsLine: chartLevelsLine(historyRows) });
    const inflationLine = inflationDirectionLine(data?.macro || {}, { direction: inflationDirection }); // INFLATION_DIRECTION on the screen's direction
    const model = SHARED_AI_MODEL;
    const sizeGrades = moveSizeGrades(historyRows);
    const prompt = buildMarketAnalysisPrompt({ inflationLine, regimeContext, evidenceLines, koreaIntradayLines, intradayLines, usCloseAt, afterHoursLines, earningsLines,
      cashflowLines, crossMarketIntradayLines, newsLines, headlineLines, driversContext, narrativeText: narrativeContext.text, largeMove, largeMoveDirection,
      moveSizeText: moveSizeLine(sizeGrades), investigationLines: investigationLines.join('\n') }); // The ledger's size grades; the validator reads the same
    // The retained text is re-checked against this run's data — on 10/15 a reading verified before the crash
    // ("원화 강세", easing inflation) would otherwise be re-served for 12 h after the evidence turned.
    // The full result goes back so a value quoted for an observation that has since moved a little is not fatal
    // (retainedReadingIssues), and a provider failure keeps the verified reading too instead of the plain fallback.
    // Live 2026-10-21: every run after 08:00 KST was blocked on the body, so the reading was retained without a sentence
    // candidate (marketSentenceReject: no-new-candidate) and the 10/20 sentence stayed all morning. The sentence has its own
    // gate (marketSentenceRejectReason); a candidate from a blocked attempt that passes it still opens the new day.
    const inflationRising = inflationEasingContradicts(data?.macro || {}, inflationDirection);
    const inflationNotReaccelerating = inflationReaccelContradicts(inflationDirection);
    let passingSentence = null;
    const noteSentence = (candidate) => {
      if (candidate && !marketSentenceRejectReason(candidate, { inflationRising, inflationNotReaccelerating, largeMoveDirection: largeMove ? largeMoveDirection : null })) passingSentence = candidate;
    };
    retainOrFallback = (reason) => {
      const carry = passingSentence ? { sentenceCandidate: passingSentence, largeMove, largeMoveDirection } : {};
      const retained = retainVerifiedMarketAnalysis(previous, { reason, nowMs, revalidate: (summary) => validator(summary, data, snapshot, { context: regimeContext, history: historyRows, inflationDirection }) });
      if (retained) {
        console.warn(`[fetch-data] marketAnalysis retained previous verified analysis from ${retained.retained.from}`);
        return { ...retained, ...carry };
      }
      return { ...buildMarketAnalysisFallback(data, reason, metricEvidence, newsEvidence, { ...keep, contradicted: true }), ...carry };
    };
    const reviewKey = marketReviewKey({ metricEvidence, changeOf, closedSessions: MARKET_ANALYSIS_CLOSED_SESSIONS,
      intradayRows, largeMoveDirection, inflationLine, newsEvidence, headlineContext,
      materialIntraday: largeMove || intradayRows.some(row => !row.always) ? intradayLines : '',
      inputSignature, cashflowLines, fundingLines });
    // Never slide the generation clock. A changed live print in the same move band
    // still has to pass the full validator, then bind the claims to today's evidence.
    if (!sentenceDayOpen && previous?.reviewKey === reviewKey && previous.model === model
      && previous.status === 'verified' && previous.semanticStatus === 'verified' && !previous.semanticIssues?.length
      && !previous.retained && !previous.blockedAttemptKey && previous.full && insideWindow(previous, nowMs, windowMs)) {
      const checked = validate(previous.full);
      const sentences = rebindSentences(previous, metricEvidence, newsEvidence, headlineContext);
      if (sentences && checked.ok && !checked.issues?.length && (!checked.text || checked.text === previous.full)) {
        return { ...buildStructuredMarketAnalysis({ data, text: previous.full, model, status: 'verified',
          reason: null, metricEvidence, newsEvidence, semantic: checked }), generatedAt: previous.generatedAt,
          sentences, reviewKey, narrativeSignature: inputSignature, narrativeThemes: previous.narrativeThemes };
      }
    }
    const result = await ask(prompt);
    if (!result.text) return retainOrFallback(result.reason || 'provider-empty');
    let { body: text, sentence: sentenceCandidate } = splitMarketSentence(result.text);
    noteSentence(sentenceCandidate);
    let semantic = validate(text);
    // The rejected text goes to the Actions log (400 chars) and, whole, to this run's rejection log outside the
    // repository (an Actions artifact), never into a published file. `recordRejections` defaults to that writer; a unit
    // fixture turns it off explicitly (`recordRejections: null`) or passes its own.
    const rejected = [];
    const logRejected = (attempt, body, issues) => {
      rejected.push({ attempt, issues, text: body });
      console.warn(`[fetch-data] marketAnalysis ${attempt} blocked: ${issues.join(',').slice(0, 300)} :: ${String(body || '').replace(/\s+/g, ' ').slice(0, 400)}`);
    };
    let salvaged = null;
    // Try the existing fully revalidated repair before re-sending the entire market packet.
    for (let attempt = 1; !semantic.ok && attempt <= 2; attempt++) {
      logRejected('attempt-' + attempt, text, semantic.issues);
      const rescue = salvageMarketAnalysis(text, validate);
      if (rescue.ok) {
        salvaged = { removed: rescue.removed.length, issues: [...new Set(rescue.removed.flatMap(row => row.issues))] };
        text = rescue.text;
        semantic = rescue.semantic;
        break;
      }
      if (attempt === 2) break;
      const retryPrompt = buildMarketAnalysisRetryPrompt(prompt, describeMarketAnalysisIssues(text, semantic.issues, metricEvidence, changeOf, { grades: sizeGrades }));
      const retry = await ask(retryPrompt).catch(() => ({ text: null }));
      if (!retry.text) break;
      ({ body: text, sentence: sentenceCandidate } = splitMarketSentence(retry.text));
      noteSentence(sentenceCandidate);
      semantic = validate(text);
    }
    if (rejected.length && typeof recordRejections === 'function') recordRejections(rejected, { nowMs, inputKey: attemptKey, contextKey: createHash('sha1').update(String(regimeContext || '')).digest('hex').slice(0, 16) });
    if (!text || !semantic.ok) return { ...retainOrFallback(semantic.issues.join(',')), blockedAttemptKey: attemptKey };
    return { ...buildStructuredMarketAnalysis({ data, text: softenReaderDuty(semantic.text || text), model, status: 'verified', reason: null, metricEvidence, newsEvidence, semantic }), ...(salvaged ? { salvaged } : {}), sentenceCandidate, largeMove, largeMoveDirection,
      reviewKey, narrativeSignature: inputSignature, narrativeThemes: narrativeContext.themes.map(({ id, label, telegramCount, recentCount, tickerCount }) => ({ id, label, telegramCount, recentCount, tickerCount })) };
  } catch (error) {
    // Review v60.19 B6: retainOrFallback re-runs the validator on the kept reading; when the validator itself threw, it
    // throws again here and fetch-data has no guard, so one validator bug failed the whole refresh. That second throw
    // takes the plain fallback, named as a pipeline fault (validator-error → the 'pipeline' notice), not a provider one.
    try {
      return retainOrFallback(error?.name === 'AbortError' ? 'provider-timeout' : 'provider-error');
    } catch (validatorError) {
      console.warn(`[fetch-data] marketAnalysis validator threw (${String(validatorError?.message || validatorError).slice(0, 200)}); plain fallback`);
      return buildMarketAnalysisFallback(data, 'validator-error', metricEvidence, newsEvidence, keep);
    }
  }
}

// Publishes one run's market analysis into data.json (split out of fetch-data.mjs main, pipeline redesign 2026-10-19).
export function applyMarketAnalysis(data, marketAnalysis, { previous = null, nowMs = Date.now() } = {}) {
  if (marketAnalysis) {
    // One sentence a day — kept from the earlier run of the same 08:00 KST day, else this run's validated line.
    const { sentenceCandidate = null, largeMove = false, largeMoveDirection = null, ...analysis } = marketAnalysis;
    const sentenceDirection = marketAnalysisInflationDirection(data);
    const inflationRising = inflationEasingContradicts(data.macro || {}, sentenceDirection);
    const inflationNotReaccelerating = inflationReaccelContradicts(sentenceDirection);
    data.marketAnalysis = { ...analysis, sentence: dailyMarketSentence({ candidate: sentenceCandidate, previous: previous?.sentence || null, nowMs, largeMove, largeMoveDirection, inflationRising, inflationNotReaccelerating }) };
    // 2026-10-19 data audit: a day's sentence that never replaced yesterday's left no trace; the run now records why.
    data.meta.marketSentenceReject = data.marketAnalysis.sentence?.day === marketSentenceDay(nowMs) ? null
      : (!('sentenceCandidate' in marketAnalysis) ? 'no-new-candidate' : marketSentenceRejectReason(sentenceCandidate, { inflationRising, inflationNotReaccelerating, largeMoveDirection: largeMove ? largeMoveDirection : null }));
    if (data.meta.marketSentenceReject) console.warn(`[fetch-data] daily sentence not replaced: ${data.meta.marketSentenceReject}${sentenceCandidate ? ` :: ${String(sentenceCandidate).slice(0, 120)}` : ''}`);
    // The outage clock the watchdog reads (aiReadingOutage): since when no run wrote a fresh verified reading. A retained
    // reading is verified prose but this run's attempt failed, so the clock keeps running under it.
    if (marketAnalysis.status === 'verified' && !marketAnalysis.retained) delete data.marketAnalysis.blockedSince;
    else data.marketAnalysis.blockedSince = previous?.blockedSince || new Date(nowMs).toISOString();
    data.meta.marketAnalysisOk = marketAnalysis.status === 'verified';
    // A retained previous verification is still verified prose, but this run's attempt was blocked.
    data.meta.marketAnalysisRetained = marketAnalysis.retained || null;
    data.meta.marketAnalysisSemanticOk = marketAnalysis.status === 'verified' && marketAnalysis.semanticStatus === 'verified' && Array.isArray(marketAnalysis.metricEvidence) && marketAnalysis.metricEvidence.length >= 2 && (!marketAnalysis.semanticIssues || marketAnalysis.semanticIssues.length === 0);
    data.meta.marketAnalysisEvidenceCount = Array.isArray(marketAnalysis.metricEvidence) ? marketAnalysis.metricEvidence.length : 0;
    data.meta.marketAnalysisNewsEvidenceCount = Array.isArray(marketAnalysis.newsEvidence) ? marketAnalysis.newsEvidence.length : 0;
    // Retain the exact blocked reason, never substitute a credentials/budget guess.
    data.meta.marketAnalysisReason = marketAnalysis.status === 'verified' ? null : marketAnalysis.reason;
    data.meta.marketAnalysisBlockCause = marketAnalysis.status === 'verified' ? null : marketAnalysisBlockCause(marketAnalysis.reason);
  } else {
    data.meta.marketAnalysisOk = false;
    data.meta.marketAnalysisSemanticOk = false;
    data.meta.marketAnalysisEvidenceCount = 0;
    data.meta.marketAnalysisNewsEvidenceCount = 0;
    data.meta.marketAnalysisReason = 'analysis-unavailable';
    data.meta.marketAnalysisBlockCause = marketAnalysisBlockCause('analysis-unavailable');
  }
  return data;
}
