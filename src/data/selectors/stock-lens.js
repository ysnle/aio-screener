// The stock lens inputs and readings (business lens, peers, situation, thesis, watch list, market link), built from what
// the root already holds. One builder for 재무 공시 and 종목 개요 (src/ui/components/stock-lens-cards.js), the AI panel's
// window._aioStockLensFor and the chat's technicals tool, so none of them reads the company differently. The SEC fiscal
// history file is asked for through src/data/sec-fiscal-history.js.
import { readRowNumber } from '../contracts/screener.js';
import { issuerSic, debtBasisFor, debtCurrentFor } from '../sec-fiscal-history.js';
import { marketInterpretation, readMarketRegime } from './interpretation.js';
import { sharedArtifactState } from '../shared-artifacts.js';
import { reconcileFiscalHistory, financialKind, parseFiscalHistory } from '../../domain/fundamental/fiscal-read.js';
import { parseQuarterHistory, buildQuarterRead, buildWorkingCapitalRead } from '../../domain/fundamental/quarter-read.js';
import { buildTrailingYearRead, buildEarningsSchedule, buildMarginCashRead, buildThemePeers, buildRdRead, reverseDcfInputs, impliedGrowth, reverseDcfAssumptions } from '../../domain/fundamental/analysis-read.js';
import { consensusView, peakEarningsCaution } from '../../domain/fundamental/consensus-read.js';
import { buildPricedInRead } from '../../domain/fundamental/priced-in.js';
import { lensIdFor, buildLensRead, buildPeerStrengths, peerBasisText, buildSituationRead, buildThesisFrame, buildWatchList, buildMarketLink, dailyBeta } from '../../domain/fundamental/stock-lens.js';
import { themeStagesFor, themeMarketOf } from '../../domain/scenarios/theme-stage.js';
import { themeProfile } from '../../domain/scenarios/exposures.js';
import { themeCatalogFor, stockThemes } from '../../domain/entity/primary-theme.js';
import { buildCloseSeries } from '../../domain/market/session/close-series.js';
import { MARKET_WINDOWS, closeChange } from '../../domain/market/session/market-windows.js';
import { hasLeadingIsoDay } from '../../domain/shared/session-date.js';
import { reportDayFor } from '../../domain/entity/stock-report-tie.js';
import { EVENT_BRIEFS } from '../artifact-registry.js';

const CALENDAR_KEY = '_aioEarningsCalendarArtifact';
const consensusOf = (root, sym) => root?._aioConsensusEstimates?.rows?.[String(sym || '').toUpperCase()] || null;
const isoOf = (bar) => { const ms = Number(bar?.epochMs ?? bar?.time); return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : String(bar?.date || '').slice(0, 10); };

/**
 * Every input the lens blocks read, from what the page already loaded (no fetch here). `levels` is the chart's level map
 * view for this symbol; without it the screen's own map (window._aioPriceLevelsFor) is read when that symbol is charted.
 */
export function stockLensContext(root, symbol, { fundamentals = null, bars = null, levels: givenLevels = undefined } = {}) {
  const sym = String(symbol || '').trim().toUpperCase();
  if (!sym) return null;
  // The issuer's SEC record seen on the page, kept for the AI reader (window._aioStockLensFor) and the memo template.
  if (fundamentals && root && String(fundamentals.symbol || sym).toUpperCase() === sym) (root.__aioLensFundamentals ||= {})[sym] = fundamentals;
  let rows = [];
  try { rows = root?._aioGetCanonicalScreenerRows?.() || []; } catch (_) { rows = []; }
  const row = rows.find((item) => item?.sym === sym) || null;
  const market = themeMarketOf(sym);
  const themes = themeCatalogFor(sym, { themeMap: root?.THEME_MAP, krThemeMap: root?.KR_THEME_MAP, rows });
  const fiscal = root?._aioSecFiscalHistory || null;
  const own = fundamentals && String(fundamentals.symbol || sym).toUpperCase() === sym ? fundamentals : null;
  const seriesFor = (s) => (fiscal?.[s] ? reconcileFiscalHistory(parseFiscalHistory(fiscal[s]), s === sym ? own : null, s) : null);
  const history = seriesFor(sym) || [];
  const quarters = root?._aioSecQuarterHistory?.[sym] ? parseQuarterHistory(root._aioSecQuarterHistory[sym]) : [];
  const consensus = consensusOf(root, sym);
  const quartersFor = (s) => (root?._aioSecQuarterHistory?.[s] ? parseQuarterHistory(root._aioSecQuarterHistory[s]) : null);
  const peers = buildThemePeers({ symbol: sym, themes, rows, seriesFor, consensusFor: (s) => consensusOf(root, s), quartersFor });
  // The stock's themes, primary first, from the one owner the 가격 line and the theme link also read.
  const themeList = stockThemes(themes, sym).map(({ id, label }) => ({ id, label }));
  const themeIds = themeList.map((theme) => theme.id);
  const stages = themeStagesFor(root, { symbol: sym, themeIds });
  const stage = stages.find((item) => item.id === themeIds[0]) || stages[0] || null;
  // MERGED #2 (run-6): the page's one crossroads model (a tie stays a tie in the readings built from it).
  let crossroads = null;
  try { crossroads = marketInterpretation(root).crossroads; } catch (_) { crossroads = null; }
  let regime = null;
  try { regime = readMarketRegime(root); } catch (_) { regime = null; }
  const spx = buildCloseSeries(root?._aioHistory || [], 'spx');
  const barsIn = (Array.isArray(bars) && bars.length ? bars : root?._aioEntitySummaries?.[sym]?.history || []).map((bar) => ({ date: isoOf(bar), close: bar?.close }));
  const beta = market === 'US' ? dailyBeta(barsIn, spx) : null;
  // run-5 (skeptic #11): the stock's 3-month return is an adjusted close (dividends in), so its benchmark is SPY's
  // adjusted return from the same factor session — the basis the 지수 대비 card above already uses (F10). Without that row
  // the S&P 500 index window (MARKET_WINDOWS.quarter) stands in and is named as the index.
  const spyRow = market === 'US' && sym !== 'SPY' ? rows.find((item) => item?.sym === 'SPY' && item.factorSessionDate && item.factorSessionDate === row?.factorSessionDate && readRowNumber(item, 'ret3m', 'display') != null) : null;
  // A Korean stock is read against its own index, as the 지수 대비 card above it is (코스피, or 코스닥 for .KQ).
  const krIndex = /\.KQ$/i.test(sym) ? ['kosdaq', '코스닥 지수'] : ['kospi', '코스피 지수'];
  const benchmark = market !== 'US' ? { pct: closeChange(root?._aioHistory || [], krIndex[0], MARKET_WINDOWS.quarter)?.pct ?? null, label: krIndex[1] }
    : spyRow ? { pct: readRowNumber(spyRow, 'ret3m', 'display'), label: 'S&P 500(SPY, 배당 포함)' } : { pct: closeChange(root?._aioHistory || [], 'spx', MARKET_WINDOWS.quarter)?.pct ?? null, label: 'S&P 500 지수' };
  const sicCode = issuerSic(root, sym);
  const lens = lensIdFor({ sic: sicCode, themeIds, sector: row?.sector || null });
  const trailing = buildTrailingYearRead(quarters);
  const quarterRead = quarters.length >= 2 ? buildQuarterRead(quarters, { symbol: sym }) : null;
  const debtBasis = debtBasisFor(root, sym);
  const marginCash = history.length ? buildMarginCashRead(history, { debtBasis, debtCurrent: debtCurrentFor(root, sym) }) : null;
  // The report day from the earnings brief, which this selector does not load: the 종목 page and 재무 공시 load it.
  const schedule = market === 'US' ? buildEarningsSchedule({ symbol: sym, calendar: root?.[CALENDAR_KEY], consensus, calendarState: sharedArtifactState(root, CALENDAR_KEY),
    reportDay: reportDayFor(root?.[EVENT_BRIEFS.key] || null, consensus, sym) }) : null;
  const levels = givenLevels !== undefined ? givenLevels : typeof root?._aioPriceLevelsFor === 'function' ? root._aioPriceLevelsFor(sym) : null;
  const financial = financialKind(sym, row?.sector, sicCode);
  const close = Number(row?._valuationPrice ?? row?.valuationPrice) > 0 && hasLeadingIsoDay(String(row?.factorSessionDate || '')) ? { value: Number(row._valuationPrice ?? row.valuationPrice), date: String(row.factorSessionDate).slice(0, 10), shares: Number(row?._valuationSharesOutstanding) > 0 ? Number(row._valuationSharesOutstanding) : null, sharesObservedAt: row?._valuationSharesObservedAt || null } : null;
  const inputs = history.length ? reverseDcfInputs({ history, fundamentals: own, close, financial }) : null;
  const implied = inputs?.state === 'ready' ? impliedGrowth({ fcf: inputs.fcf, marketValue: inputs.marketValue, ...reverseDcfAssumptions(root?._aioReverseDcfAssumptions) }) : inputs ? { state: inputs.state } : null;
  const peakEarnings = peakEarningsCaution(consensus ? consensusView(row, consensus) : null);
  const strengths = peers ? buildPeerStrengths(peers.rows, { peakEarnings }) : null;
  const pe = strengths?.facts?.find((fact) => fact.id === 'fwdPe');
  const situation = buildSituationRead({ themes: themeList, market, crossroads, beta });
  const tags = themeIds.flatMap((id) => themeProfile(market, id)?.tags || []);
  const pricedIn = row && consensus ? buildPricedInRead(row, consensus) : null;
  return {
    sym, market, row, history, peers, strengths, stage, themeList, situation, schedule, levels, consensus, trailing,
    lensRead: history.length ? buildLensRead({ lens, history, trailing, quarterRead, marginCash, debtBasis, rd: buildRdRead(history), workingCapital: buildWorkingCapitalRead(quarters, { symbol: sym }) }) : null,
    thesis: history.length ? buildThesisFrame({ implied, trailing, marginCash, consensus, schedule, levels, peerPe: pe ? { value: pe.value, median: pe.median } : null, situation,
      peakEarnings, pricedIn }) : null,
    watch: buildWatchList({ schedule, trailing, row, stage, levels, benchmarkRet3m: benchmark.pct, benchmarkLabel: benchmark.label, currency: market === 'US' ? 'USD' : 'KRW' }),
    link: buildMarketLink({ regime, crossroads, stage, themeLabel: themeList[0]?.label || null, tags })
  };
}

/** The same readings as plain data (window._aioStockLensFor and the technicals tool); null without a symbol. */
export function stockLensReading(root, symbol, { fundamentals = null, levels = undefined } = {}) {
  const sym = String(symbol || '').trim().toUpperCase();
  if (!sym) return null;
  const ctx = stockLensContext(root, sym, { fundamentals: fundamentals || root?.__aioLensFundamentals?.[sym] || null, levels });
  if (!ctx) return null;
  return {
    symbol: sym, marketLink: ctx.link?.text || null,
    lens: ctx.lensRead ? { name: ctx.lensRead.label, basis: ctx.lensRead.basis, metrics: ctx.lensRead.rows.map((row) => ({ metric: row.label, value: row.value || '미확인', trend: row.trend, why: row.why })) } : null,
    strengths: ctx.strengths?.strengths.map((fact) => fact.text) || [], weaknesses: ctx.strengths?.weaknesses.map((fact) => fact.text) || [],
    peers: ctx.peers ? { theme: ctx.peers.themeName, symbols: ctx.peers.rows.slice(1).map((row) => row.sym), basis: peerBasisText(ctx.peers.basis) } : null,
    situation: ctx.situation ? { favour: ctx.situation.favour, burden: ctx.situation.burden, now: ctx.situation.now, beta: ctx.situation.beta?.value ?? null } : null,
    thesis: ctx.thesis ? { priced: ctx.thesis.priced, conditions: ctx.thesis.conditions, checks: ctx.thesis.checks, breaks: ctx.thesis.breaks, paths: ctx.thesis.paths } : null,
    watch: ctx.watch.map((item) => `${item.label}: ${item.now}`),
    note: '사실·조건·충족 개수이며 매수·매도·가격·비중 판단이 아님'
  };
}
