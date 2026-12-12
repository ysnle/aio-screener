// 종목 개요 (owner 2026-11-19: "이 회사는 무엇으로 돈을 벌고 산업의 어디에 있는가"): the facts the overview lays out —
// where the company sits in the AI value chain (the layer of the map, the customers and suppliers the company stories
// name, the capital flows it is a party to) and the few figures that say whether it makes money. Every value comes from a
// record the repo already holds (company-profiles graph, atlas capital flows, SEC/DART filings, the company story's own
// dated earnings); a missing value is reported missing, never estimated. Words are fixed state words, never a reading.
import { readNumber, signedText, usdKoreanText } from '../shared/number.js';
import { hasLeadingIsoDay } from '../shared/session-date.js';
import { atlasLayerOf } from '../knowledge/value-chain-layers.js';
import { CAPITAL_EDGE_KINDS, REPORT_STATUS, capitalFlowsView } from '../knowledge/ai-map.js';
import { companyNeighbourhood } from './company-graph.js';
import { layerLabel, moneyText, pctText } from './company-story.js';
import { buildTrailingYearRead } from '../fundamental/trailing-year.js';
import { FISCAL_FLAT_BAND } from '../fundamental/fiscal-read.js';
import { fiscalYearLabel } from '../fundamental/period.js';

/** "2026.7.31": the period-end date as 재무 한눈에 prints it (price-to-sales.js reuses it). */
export const ymd = (iso) => (hasLeadingIsoDay(iso) ? `${String(iso).slice(0, 4)}.${Number(String(iso).slice(5, 7))}.${Number(String(iso).slice(8, 10))}` : '');

// ── 밸류체인 안의 자리 ─────────────────────────────────────────────────────────────────────────────────────────────────

// `what`: what the money pays for, as the first story that says it words it (company-graph.js); a graph written before
// the field existed, or a link named only in a customer or partner line, has none.
const party = (row) => ({ symbol: row.private ? null : row.symbol, name: row.private ? row.name : row.name || row.symbol, said: row.said || [], both: !!row.both,
  what: (row.said || []).find((s) => s?.what)?.what || null });

// A capital amount in the reader's units: billions of dollars as 억·조 달러, gigawatts as GW.
function capitalAmount(edge) {
  const amount = readNumber(edge?.amount);
  if (amount == null) return null;
  if (edge.unit === 'usd-bn') return moneyText(amount, 'USD bn');
  if (edge.unit === 'gw') return `${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })}GW`;
  return null;
}

/**
 * The company's place: the map layer its story layer sits in (or none), the companies it sells to and buys from as the
 * stories name them, its partners and rivals, and the capital flows it is a party to (payer, payee or a guarantee's
 * obligor). `inMap` is false only when the company has neither a layer nor a capital flow — the section is then one line.
 * @param {{ symbol: string, story?: object|null, graph?: object|null, capital?: object|null, today?: string }} input
 */
export function companyPlace({ symbol, story = null, graph = null, capital = null, today = new Date().toISOString().slice(0, 10) } = {}) {
  const id = String(symbol || '').toUpperCase();
  const node = graph?.nodes?.[id] || null;
  const storyLayer = node?.layer || story?.aiChain?.layer || null;
  const layer = atlasLayerOf(storyLayer);
  const near = graph ? companyNeighbourhood(graph, id) : null;
  const view = capital ? capitalFlowsView(capital, { today }) : null;
  const names = new Map((view?.nodes || []).map((item) => [item.id, item]));
  const nameOf = (nodeId) => names.get(nodeId)?.name || String(nodeId || '').replace(/^@/, '');
  const capitalRows = (view?.edges || []).filter((edge) => edge.from === id || edge.to === id || edge.onBehalfOf === id).map((edge) => {
    const direction = edge.from === id ? 'out' : 'in';
    const other = direction === 'out' ? edge.to : edge.from;
    return {
      id: edge.id, direction, kind: CAPITAL_EDGE_KINDS[edge.kind] || edge.kind,
      counterparty: { id: other, name: nameOf(other), symbol: names.get(other)?.listed ? other : null },
      onBehalfOf: edge.kind === 'guarantee' && edge.onBehalfOf && edge.onBehalfOf !== id ? nameOf(edge.onBehalfOf) : null,
      amount: capitalAmount(edge), amountBasis: edge.amountBasis || null,
      announced: edge.announced, dateBasis: edge.dateBasis || null,
      reported: edge.sourceKind === 'report' || edge.status === REPORT_STATUS, status: edge.status || null,
      what: edge.what || '', sources: edge.sources || []
    };
  }).sort((a, b) => String(b.announced).localeCompare(String(a.announced)));
  const rows = (list) => (list || []).map(party);
  return {
    symbol: id, inMap: !!layer || capitalRows.length > 0,
    layer, storyLayer, storyLayerLabel: layerLabel(storyLayer), position: story?.aiChain?.position || null,
    customers: rows(near?.buyers), suppliers: rows(near?.suppliers), partners: rows(near?.partners), rivals: rows(near?.rivals),
    capital: capitalRows, capitalReviewedAt: view?.reviewedAt || null
  };
}

// ── 재무 한눈에 ──────────────────────────────────────────────────────────────────────────────────────────────────────

const growthState = (value) => (Math.abs(value) < FISCAL_FLAT_BAND ? '보합' : value > 0 ? '증가' : '감소');
const growthTone = (value) => (Math.abs(value) < FISCAL_FLAT_BAND ? 'neutral' : value > 0 ? 'good' : 'warn');
const profitState = (value) => (value > 0 ? '흑자' : value < 0 ? '적자' : '손익 0');
const profitTone = (value) => (value > 0 ? 'good' : value < 0 ? 'warn' : 'neutral');
const pct = (value) => `${Number(value).toFixed(1)}%`;
/** The period word of a last-four-quarters figure in a 재무 한눈에 title. */
export const TTM_SPAN = '최근 4개 분기';
/** The name of a year-end cash figure: cash and cash equivalents, or with the year's short-term investments when tagged. */
export const cashHeldName = (cash) => (cash?.shortTermInvestments != null ? '현금·단기투자' : '현금 및 현금성자산');
/** A report this many days after the last filed period's end is about a later period: the next quarter has ended by then
 * and the longest annual filing deadline (90 days) for the earlier one has passed, so it cannot be that period's release. */
export const UNFILED_REPORT_DAYS = 92;
/** "11/30 발표 분기 미반영" when the report is about a period after `filedEnd`, else ''. One mark for 재무 한눈에 and the chat's quarterly figure. */
export function unfiledReportMark(reportDay, filedEnd) {
  return hasLeadingIsoDay(reportDay || '') && hasLeadingIsoDay(filedEnd || '') && Date.parse(reportDay.slice(0, 10)) - Date.parse(String(filedEnd).slice(0, 10)) > UNFILED_REPORT_DAYS * 86400000
    ? `${Number(reportDay.slice(5, 7))}/${Number(reportDay.slice(8, 10))} 발표 분기 미반영` : '';
}

/**
 * The few figures that answer "does it make money", each a number with a fixed state word and the period it covers.
 * US listings read the SEC record (the latest four filed quarters when they end after the fiscal year, else the fiscal
 * year), and falls back to the company story's own dated earnings when
 * no filing figure is loaded. `financial` (banks, insurers) leaves out free cash flow and net cash, which do not read for
 * them. Returns { rows, basis, source } — rows empty when nothing is known.
 */
export function moneyGlance({ symbol, fundamentals = null, quarters = [], marginCash = null, story = null, financial = false, reportDay = null } = {}) {
  const id = String(symbol || '').toUpperCase();
  const rows = [];
  const own = fundamentals && String(fundamentals.symbol || id).toUpperCase() === id ? fundamentals : null;
  const fy = String(own?.fiscalPeriodEnd || own?.observedAt || '').slice(0, 10);
  const fyLabel = fiscalYearLabel(fy) || (fy ? fy.slice(0, 4) : '');
  const ttm = buildTrailingYearRead(Array.isArray(quarters) ? quarters : []);
  const useTtm = !!ttm && (!fy || ttm.through > fy);
  // `reportDay`: the latest earnings report's day (stock-report-tie.js latestReportDay). A report later than the filed
  // period's end + UNFILED_REPORT_DAYS covers a quarter the SEC rows do not hold yet, and the basis says so.
  const filedEnd = useTtm ? ttm.through : fy;
  const mark = unfiledReportMark(reportDay, filedEnd);
  const unfiled = mark ? `, ${mark}` : '';
  const period = ttm ? `${ymd(ttm.through)}까지 4개 분기` : '';
  const through = period ? `${period}${unfiled}` : '';
  const growth = useTtm && ttm.revenueYoy != null ? ttm.revenueYoy : readNumber(own?.revGrowth);
  const margin = useTtm && ttm.margin != null ? ttm.margin : readNumber(own?.margin);
  // A cell's caption is its period only; the unfiled-report mark is the block's one date label
  // (`unfiled`), not repeated in every cell, and the amounts behind a rate are 재무 공시's. `span`: the period a figure
  // covers in a word (the last four quarters, or the fiscal year its flow or year-end balance belongs to).
  if (growth != null) rows.push({ id: 'growth', title: '매출 성장', span: useTtm && ttm.revenueYoy != null ? TTM_SPAN : fyLabel, state: growthState(growth), tone: growthTone(growth), value: signedText(growth, 1, '%'),
    lines: [['period', useTtm && ttm.revenueYoy != null ? `${period}, 1년 전 같은 기간 대비` : `${fyLabel} 회계연도, 전년 대비`]] });
  if (margin != null) rows.push({ id: 'margin', title: '순이익률', span: useTtm && ttm.margin != null ? TTM_SPAN : fyLabel, state: profitState(margin), tone: profitTone(margin), value: pct(margin),
    lines: [['period', useTtm && ttm.margin != null ? period : `${fyLabel} 회계연도`]] });
  if (!financial && marginCash?.state === 'ready') {
    const fcf = readNumber(marginCash.capital?.fcf);
    if (fcf != null) rows.push({ id: 'fcf', title: '잉여현금흐름', span: marginCash.label, state: fcf > 0 ? '플러스' : fcf < 0 ? '마이너스' : '0', tone: profitTone(fcf), value: usdKoreanText(fcf),
      lines: [['period', `${marginCash.label} 회계연도, 영업현금흐름 − 설비투자`]] });
    const cash = marginCash.cash;
    if (cash?.liquid != null) {
      const net = readNumber(cash.net);
      // DESIGN §6.1-8: without a net figure the row is the cash it holds; what the filing lacked is no face line. The cash
      // is named for what it holds: the SEC cash concept is cash and cash equivalents (sec-earnings.js SEC_CAPITAL_CONCEPTS),
      // with short-term investments added only when the filing tagged them for that year (analysis-read.js `liquid`).
      const held = cashHeldName(cash);
      const debtLabel = cash.debtBasis === 'lease-inclusive' ? '장기부채(리스 포함)' : '장기부채';
      const debt = cash.debt == null ? '' : `${debtLabel} ${usdKoreanText(cash.debt)}`;
      rows.push({ id: 'net-cash', title: net == null ? held : '현금과 부채', span: marginCash.label, state: net == null ? '현금' : net >= 0 ? '순현금' : '순부채', tone: net == null ? 'neutral' : net >= 0 ? 'good' : 'warn',
        value: net == null ? usdKoreanText(cash.liquid) : usdKoreanText(Math.abs(net)),
        lines: [['period', net == null ? `${marginCash.label} 말${debt ? `, ${debt}` : ''}` : `${marginCash.label} 말, ${held} ${usdKoreanText(cash.liquid)}${debt ? `, ${debt}` : ''}`]] });
    }
  }
  // Figures of different periods (the last four quarters beside a fiscal year's cash flow) each carry their period in the
  // title; figures of one period leave it to the block's basis.
  if (new Set(rows.map((row) => row.span).filter(Boolean)).size > 1) for (const row of rows) if (row.span) row.title = `${row.title}(${row.span})`;
  if (rows.length) return { rows, source: 'sec', unfiled: mark, basis: useTtm ? through : fyLabel ? `${fyLabel} 회계연도${unfiled}` : '' };
  // The company story's own earnings (a dated company report, named as such).
  const e = story?.earnings || null;
  if (e) {
    const period = String(e.period || '').replace(/\s*\(.*$/, '').trim();
    const yoy = readNumber(e.revenue?.yoy);
    const revenue = e.revenue ? moneyText(e.revenue.value, e.revenue.unit) : null;
    if (yoy != null) rows.push({ id: 'growth', title: '매출 성장', state: growthState(yoy), tone: growthTone(yoy), value: signedText(yoy, 1, '%'),
      lines: [['period', `${period}, ${e.basis === 'quarter' ? '1년 전 같은 분기 대비' : '전년 대비'}${revenue ? `, 매출 ${revenue}` : ''}`]] });
    else if (revenue) rows.push({ id: 'revenue', title: '매출', state: '공시', tone: 'neutral', value: revenue, lines: [['period', period]] });
    const op = readNumber(e.operatingMargin);
    if (op != null) rows.push({ id: 'margin', title: '영업이익률', state: profitState(op), tone: profitTone(op), value: pctText(op), lines: [['period', period]] });
    const fcf = readNumber(e.freeCashFlow?.value);
    if (fcf != null) rows.push({ id: 'fcf', title: '잉여현금흐름', state: fcf > 0 ? '플러스' : fcf < 0 ? '마이너스' : '0', tone: profitTone(fcf), value: moneyText(fcf, e.freeCashFlow.unit), lines: [['period', period]] });
    if (rows.length) return { rows, source: 'story', basis: period };
  }
  return { rows: [], source: null, basis: '' };
}

/**
 * 재무 공시's head for a company with no filed series (a KRX listing): the period its own report covers, revenue's
 * direction, then the operating margin, from the researched story's dated earnings ("3Q26 매출이 1년 전 같은 분기보다 127%
 * 늘었습니다. 영업이익률은 55%로 흑자입니다(회사 발표 기준)."); null without those figures.
 */
export function storyResultHead(story) {
  const e = story?.earnings || null;
  if (!e) return null;
  const period = String(e.period || '').replace(/\s*\(.*$/, '').trim();
  const yoy = readNumber(e.revenue?.yoy);
  const op = readNumber(e.operatingMargin);
  const grew = yoy != null ? `매출이 ${e.basis === 'quarter' ? '1년 전 같은 분기' : '전년'}보다 ${Math.abs(yoy).toFixed(Math.abs(yoy) >= 10 ? 0 : 1)}% ${yoy >= 0 ? '늘었' : '줄었'}` : '';
  const margin = op != null ? `영업이익률은 ${pctText(op)}로 ${op > 0 ? '흑자' : '적자'}` : '';
  if (!grew && !margin) return null;
  // The revenue direction is the head (HEAD_MAX_CHARS); the margin and the basis are the sentence after it.
  const at = period ? `${period} ` : '';
  return grew ? `${at}${grew}습니다.${margin ? ` ${margin}입니다(회사 발표 기준).` : ' 회사 발표 기준입니다.'}` : `${at}${margin}입니다(회사 발표 기준).`;
}
