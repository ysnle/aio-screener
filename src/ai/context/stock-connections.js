// The chat's 연결 block for one company: why it moved and how it stands, from the same owners the 종목 header reads
// (src/ui/components/ticker-context.js) — the last session's move with its date, against its primary theme's median and
// its own market index (stock-session-tie.js), the headline that named it that session (company-move.js, the pick 오늘,
// 브리핑 and 종목 show), the latest report line (stock-report-tie.js, the brief 재무 공시 shows), the earnings outlook
// (stock-earnings-tie.js), the next report (analysis-read.js buildEarningsSchedule), the themes that list it with their
// stage and since when (theme-stage-history.js), and whether its researched story predates a newer report
// (company-story.js storyFreshness). The model explains these links; it does not invent them. `buildStockConnections`
// is pure; `stockConnectionsFor` reads the page's records for it. Loaded with the chat, never at boot.
import { screenRowFor } from './stock-trend-line.js';
import { interpretationStore, latestMarketInterpretation, screenerRowsForRoot } from '../../data/selectors/interpretation.js';
import { themeInterpretation } from '../../data/selectors/theme-interpretation.js';
import { companyMoveHeadline, headlineText } from '../../state/selectors/company-move.js';
import { themeCatalogFor, stockThemes } from '../../domain/entity/primary-theme.js';
import { stockSessionTie } from '../../domain/entity/stock-session-tie.js';
import { latestReportFor, reportDayFor, stockReportLine } from '../../domain/entity/stock-report-tie.js';
import { sameQuarterFilingOf } from '../../domain/fundamental/consensus-read.js';
import { stockEarningsTie } from '../../domain/entity/stock-earnings-tie.js';
import { buildEarningsSchedule } from '../../domain/fundamental/analysis-read.js';
import { themeStageDays, stageRun } from '../../domain/scenarios/theme-stage-history.js';
import { themeMarketOf } from '../../domain/scenarios/theme-stage.js';
import { THEME_STATES } from '../../domain/scenarios/analogs.js';
import { companyReports, storyFreshness, storyToday } from '../../domain/entity/company-story.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { kstMinute } from '../../domain/content/kst-stamp.js';
import { signedText, readNumber } from '../../domain/shared/number.js';
import { consensusRowFor, requestConsensusEstimates } from '../../data/consensus-estimates.js';
import { companyStoryFor } from '../../data/company-profiles.js';
import { refreshSharedArtifact, sharedArtifactState } from '../../data/shared-artifacts.js';
import { loadCompletedDailyBars } from '../../data/daily-chart-bars.js';
import { EARNINGS_CALENDAR, EVENT_BRIEFS, SCENARIO_STATE } from '../../data/artifact-registry.js';
import { marketOpeningFor } from './market-flow.js';

export const CONNECTION_STAGE_DAYS = 20;
const HEADLINE_MAX = 140;
const stageName = (state) => (THEME_STATES[state] ? THEME_STATES[state].split(' (')[0] : '판정 보류');
const day = (value) => String(value || '').slice(0, 10);

/**
 * The block's lines from parts already read. Every part may be missing; a missing part says nothing, except the headline,
 * whose absence is itself a fact for a "why" question.
 * @param {{ symbol: string, name?: string, row?: object|null, tie?: object|null, headline?: {text:string, at:string}|null,
 *   report?: {text:string, day:string}|null, laterFiling?: string|null, earnings?: object|null, schedule?: object|null,
 *   themes?: Array<{label:string, market:string, stage:string|null, sessions:number|null, from:string|null, atLeast:boolean, basis:string|null}>,
 *   story?: {state:string, researchedAt:string|null, newReport:string|null, newQuarterEnd:string|null}|null }} parts
 * @returns {{ lines: string[], text: string, session: string|null }}
 */
export function buildStockConnections({ symbol, name = '', row = null, tie = null, headline = null, report = null, laterFiling = null, earnings = null, schedule = null, themes = [], story = null } = {}) {
  const sym = String(symbol || '').toUpperCase();
  const session = day(row?.factorSessionDate) || null;
  const move = readNumber(row?.ret1d);
  const lines = [];
  if (session && move != null) lines.push(`직전 거래일(${shortDate(session)} 종가) ${sym} 하루 ${signedText(move, 1, '%')}${tie?.text ? `. ${tie.text}` : ''}`);
  if (session && move != null) lines.push(headline?.text
    ? `그 거래일에 ${sym}를 다룬 헤드라인(원인 후보, ${headline.at} KST): "${headline.text.slice(0, HEADLINE_MAX)}"`
    : `그 거래일에 ${sym}의 움직임을 다룬 헤드라인은 앱이 모은 뉴스에 없다 — 같은 날 지수·테마 움직임과 실적 일정을 원인 후보로 본다.`);
  if (report?.text) lines.push(`최근 실적: ${report.text}`);
  if (laterFiling) lines.push(`최근 실적 관련 공시 ${shortDate(laterFiling.day)}는 ${shortDate(laterFiling.of)} 발표 분기의 후속 공시이며 새 실적 발표가 아니다.`);
  if (earnings?.text) lines.push(earnings.text);
  if (schedule?.text) lines.push(`일정: ${schedule.text}`);
  const staged = themes.filter((theme) => theme?.label);
  if (staged.length) lines.push(`속한 테마: ${staged.map((theme) => {
    const where = theme.market === 'KR' ? '한국' : '미국';
    if (!theme.stage) return `${theme.label}(${where}, 단계 판정 보류)`;
    const run = theme.sessions ? (theme.atLeast ? `${theme.sessions}거래일 이상` : `${theme.sessions}거래일째${theme.from ? `, 그 전 '${stageName(theme.from)}'` : ''}`) : '';
    return `${theme.label}(${where}, 단계 '${stageName(theme.stage)}'${run ? ` ${run}` : ''}${theme.basis ? `, ${shortDate(theme.basis)} 종가` : ''})`;
  }).join(' · ')}`);
  if (story?.state === 'stale') lines.push(`조사된 기업 분석(${shortDate(story.researchedAt)} 조사)은 ${story.newReport ? `${shortDate(story.newReport)} 새 실적 발표` : `${shortDate(story.newQuarterEnd)}에 끝난 분기 공시`} 이전 자료다 — 사업부 수치는 그 전 기준.`);
  if (!lines.length) return { lines, text: '', session };
  const title = `【연결 — ${sym}${name && name !== sym ? ` ${name}` : ''}, 종목 화면 머리와 같은 사실. 원인은 후보로 말한다】`;
  return { lines, text: [title, ...lines.map((line) => `- ${line}`)].join('\n'), session };
}

// A theme row of the playbook (themeInterpretation().playbook.themes) with its recorded stage run.
function themeStage(root, playbook, theme, market) {
  const row = (playbook?.themes || []).find((item) => item.market === market && item.id === theme.id) || null;
  if (!row) return { label: theme.label, market, stage: null, sessions: null, from: null, atLeast: false, basis: null };
  const run = stageRun(themeStageDays(root?.[SCENARIO_STATE.key], row, CONNECTION_STAGE_DAYS));
  return { label: theme.label, market, stage: row.state || null, sessions: run && run.state === row.state ? run.sessions : null, from: run?.from?.state ?? null, atLeast: !!run?.atLeast, basis: day(row.basis) || null };
}

/**
 * The block for `symbol` from what the page holds. With `load` the artifacts it needs are loaded first and the stock's bars
 * may be read for the rebound tie; the trend tool passes load:false (it downloads nothing, ci-ai-evidence-contract-check),
 * and the chat loads those artifacts once when a question is sent (src/app/chat-globals.js loadChatInputs).
 */
export async function stockConnectionsFor(root, symbol, { now = Date.now(), load = true } = {}) {
  const sym = String(symbol || '').toUpperCase();
  const row = screenRowFor(root, sym)?.row || null;
  const kr = themeMarketOf(sym) === 'KR';
  if (load) await Promise.all([refreshSharedArtifact(root, EVENT_BRIEFS).catch(() => null), refreshSharedArtifact(root, EARNINGS_CALENDAR).catch(() => null),
    refreshSharedArtifact(root, SCENARIO_STATE).catch(() => null), kr ? null : requestConsensusEstimates(root)]);
  const store = interpretationStore(root);
  const rows = screenerRowsForRoot(root, store);
  const catalog = themeCatalogFor(sym, { themeMap: root?.THEME_MAP, krThemeMap: root?.KR_THEME_MAP, rows });
  const themes = stockThemes(catalog, sym).slice(0, 3);
  const session = day(row?.factorSessionDate);
  const move = readNumber(row?.ret1d);
  // The rebound read beside the tie, as the header reads it: the opening's low while its rebound holds, with the stock's bars.
  let tie = null;
  if (row && session && move != null) {
    const history = latestMarketInterpretation(root)?.inputs?.history || root?._aioHistory || [];
    let low = null;
    try { const rebound = marketOpeningFor(root)?.rebound; low = rebound && rebound.state !== 'failed' ? rebound.low : null; } catch (_) { low = null; }
    const bars = low && load ? (await loadCompletedDailyBars(root, sym).catch(() => null))?.bars || null : null;
    tie = stockSessionTie({ symbol: sym, row, themes: catalog, themeId: themes[0]?.id || null, rows, history, low, bars });
  }
  const name = String(row?.name || '');
  const hit = row && session && move != null ? companyMoveHeadline(root, store, { symbol: sym, name, move, session }) : null;
  const headline = hit ? { text: headlineText(root, hit), at: kstMinute(new Date(hit.publishedMs).toISOString()) } : null;
  const briefs = root?.[EVENT_BRIEFS.key] || null;
  const estimate = kr ? null : consensusRowFor(root, sym);
  const brief = latestReportFor(briefs, sym, { nowMs: now });
  const earlier = brief ? sameQuarterFilingOf(estimate, brief.eventDate.slice(0, 10)) : null;
  const reportDay = reportDayFor(briefs, estimate, sym, { nowMs: now });
  const calendar = root?.[EARNINGS_CALENDAR.key] || null;
  const playbook = themeInterpretation(root, { store, nowMs: now })?.playbook || null;
  const story = companyStoryFor(root, sym);
  const today = storyToday(now); // the 종목 screen's day rule (company-story.js)
  return buildStockConnections({
    symbol: sym, name, row, tie, headline: headline?.text ? headline : null,
    report: brief && !earlier ? stockReportLine(brief) : null,
    laterFiling: brief && earlier ? { day: brief.eventDate.slice(0, 10), of: earlier } : null,
    earnings: estimate ? stockEarningsTie({ symbol: sym, row, estimate, calendar, nowMs: now, reportDay }) : null,
    schedule: kr ? null : buildEarningsSchedule({ symbol: sym, calendar, consensus: estimate, nowMs: now, calendarState: sharedArtifactState(root, EARNINGS_CALENDAR.key), reportDay }),
    themes: playbook?.available ? themes.map((theme) => themeStage(root, playbook, theme, kr ? 'KR' : 'US')) : themes.map((theme) => ({ label: theme.label, market: kr ? 'KR' : 'US', stage: null })),
    story: story ? storyFreshness(story, companyReports(sym, { calendar, eventBriefs: briefs, nowMs: now }), today, { quarters: root?._aioSecQuarterHistory?.[sym] || '' }) : null
  });
}
