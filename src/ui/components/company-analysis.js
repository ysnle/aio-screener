// The company model the AI panel reads (root.__aioCompanyAnalysis), the 시총·PER·배당 line under the price, the inputs of
// the 종목 AI reading (subject-reading.js) and the overview's AI hand-off button (companyAskButton). 재무 한눈에 is
// company-overview.js's; a KRX listing's reading gets the same story-based figures that block shows (moneyGlance).
import { buildCompanyAnalysis } from '../../domain/entity/company-analysis.js';
import { coalescedRepaint } from '../behaviors/coalesced-repaint.js';
import { businessProfileFor } from '../../domain/entity/business-profiles.js';
import { requestFiscalHistory, issuerSic, debtBasisFor } from './fiscal-read.js';
import { parseFiscalHistory } from '../../domain/fundamental/fiscal-read.js';
import { koreanThemeGroups } from '../../domain/market/korea/korea-participation.js';
import { refreshSharedArtifact, sharedArtifactState } from '../../data/shared-artifacts.js';
import { consensusView, peMultipleText } from '../../domain/fundamental/consensus-read.js';
import { requestConsensusEstimates, consensusRowFor } from '../../data/consensus-estimates.js';
import { readRowNumber } from '../../data/contracts/screener.js';
import { dividendYieldText } from '../../domain/screener/dividend-text.js';
import { EARNINGS_CALENDAR, EVENT_BRIEFS, SCENARIO_STATE } from '../../data/artifact-registry.js';
import { buildEarningsSchedule } from '../../domain/fundamental/analysis-read.js';
import { companyStoryFor } from '../../data/company-profiles.js';
import { datedStory } from '../../domain/fundamental/research-text.js';
import { latestReportFor, latestReportDay } from '../../domain/entity/stock-report-tie.js';
import { kstMinute, kstShortDate } from '../../domain/content/kst-stamp.js';
import { moneyGlance } from '../../domain/entity/company-overview.js';
import { quotedMarketCap, priceToSalesView, priceToSalesText, psrLeadsHead } from '../../domain/fundamental/price-to-sales.js';
import { parseQuarterHistory, oneOffInTrailing } from '../../domain/fundamental/quarter-read.js';
import { stockLensContext } from '../../data/selectors/stock-lens.js';
import { peerValuationWord } from '../../domain/fundamental/stock-lens.js';
const mdOf = (date) => { const m = String(date || '').match(/^\d{4}-(\d{2})-(\d{2})/); return m ? `${Number(m[1])}/${Number(m[2])}` : ''; };
// Review (8m, semi-expert panel): the numbers a reader looks for first, on one line, each with its own date. A value
// that is not there is left out, never estimated: a KRX row has no cap or PER (no share-count or earnings source).
// One clock (`now`) decides the estimates' age; the schedule text, when given, is the 재무 공시 schedule read.
// `quarters`: the parsed SEC quarter series; with it a US row prints its PSR after the PER parts (the only multiple when
// the company has no PER), on the same cap as 시총.
export function keyMetricsLine(row, consensus, { now = Date.now(), schedule = null, reportDay = null, quarters = null, calendar = null } = {}) {
  const parts = keyMetrics(row, consensus, { now, reportDay, quarters, calendar }).map((part) => part.text);
  // v58.75 (persona review): the schedule read (next date with session count, or the last report and "미확정") when given.
  if (schedule?.text) parts.push(schedule.text);
  return parts.length ? parts.join(', ') : null;
}

// A multiple's value and its bracketed caveat apart ("200배 초과(이익이 작아 의미 낮음)" → value, note).
const splitNote = (text) => { const m = /^([^(]+)\((.+)\)$/.exec(String(text || '')); return m ? [m[1].trim(), m[2]] : [String(text || ''), '']; };

/**
 * The head's valuation figures, each { id, label, value, note, text }: the face cell (plain label, the value) with its
 * basis as the hover (`note`), and `text`, the line keyMetricsLine joins for the AI reading and the checks.
 */
export function keyMetrics(row, consensus, { now = Date.now(), reportDay = null, quarters = null, calendar = null } = {}) {
  if (!row) return [];
  const parts = [];
  const pe = readRowNumber(row, 'pe', 'display');
  // Each cap is dated by its own basis (price-to-sales.js quotedMarketCap, USD rows only): a live quote's cap by its quote
  // time, the reference cap by the session close it multiplies (SEC cover shares × that close).
  const quoted = quotedMarketCap(row);
  const cap = quoted?.billions ?? null;
  const capWhen = quoted?.basis === 'live' ? (kstMinute(quoted.date) ? `${kstMinute(quoted.date)} 시세` : '') : mdOf(quoted?.date) ? `${mdOf(quoted.date)} 종가` : '';
  // $4.61T / $95B read as English units to a Korean reader; the same 조/억 달러 as the calendar.
  if (cap) {
    const value = `${cap >= 1000 ? `${Number((cap / 1000).toFixed(2))}조 달러` : `${Math.round(cap * 10).toLocaleString('en-US')}억 달러`}`;
    parts.push({ id: 'cap', label: '시가총액', value: `약 ${value}`, note: capWhen ? `${capWhen} 기준` : '', text: `시총 약 ${value}${capWhen ? `(${capWhen})` : ''}` });
  }
  // Estimates from before the latest report (preReport): their four reported quarters miss it, so the adjusted trailing
  // PER gives way to the filed one, and the Forward PER says whose estimates it divides by.
  const view = consensusView(row, consensus, { now, reportDay, calendar });
  const per = (id, multiple, note, text) => { const [value, caveat] = splitNote(multiple); parts.push({ id, label: id === 'fwdPe' ? '예상 이익 대비 주가(Forward PER)' : '이익 대비 주가(PER)', value, note: [note, caveat].filter(Boolean).join(', '), text }); };
  if (view?.trailingPe != null && !view.preReport) per('pe', peMultipleText(view.trailingPe), '직전 4개 분기 조정 EPS 기준', `직전 4개 분기 PER ${peMultipleText(view.trailingPe)}(조정 EPS)`);
  else if (pe != null && pe > 0) {
    // A one-off quarter inside the four (quarter-read.js oneOffInTrailing) makes the filed PER read lower than the business.
    const through = String(row._valuationPeEarningsThrough || '').slice(0, 10);
    const oneOff = oneOffInTrailing(quarters, through);
    const ttm = row._valuationPeEarningsBasis === 'ttm' && through;
    const note = ttm ? `최근 4개 분기 공시 순이익, ${through.slice(0, 7)} 분기까지${oneOff ? `, ${oneOff.label} 분기 일회성 이익 포함` : ''}` : '최근 회계연도 공시 순이익';
    per('pe', peMultipleText(pe), note, ttm ? `최근 4개 분기 PER ${peMultipleText(pe)}(${note.replace('최근 4개 분기 ', '')})` : `최근 회계연도 PER ${peMultipleText(pe)}`);
  }
  if (view?.fwdPe != null) {
    const basis = `${view.preReport ? `${mdOf(view.reportDay)} 발표 전 ` : ''}예상치 ${kstShortDate(view.fetchedAt)}`;
    per('fwdPe', peMultipleText(view.fwdPe), `앞으로 4개 분기 ${basis}`, `Forward PER ${peMultipleText(view.fwdPe)}(${basis})`);
  }
  // PSR on the head only when no trailing PER prints (price-to-sales.js psrLeadsHead); 재무 한눈에 keeps it for every company.
  const trailingPe = view?.trailingPe != null && !view.preReport ? view.trailingPe : pe != null && pe > 0 ? pe : null;
  const psView = psrLeadsHead([trailingPe]) ? priceToSalesView(row, quarters, { reportDay, nowMs: now }) : null;
  const ps = psView ? priceToSalesText(psView) : '';
  if (ps) { const [value, note] = splitNote(ps.replace(/^PSR /, '')); parts.push({ id: 'ps', label: '매출 대비 주가(PSR)', value, note, text: ps }); }
  const dividend = dividendYieldText(row); // 2026-11-18 (owner: 배당수익률)
  if (dividend) { const [value, note] = splitNote(dividend.replace(/^배당수익률 |^배당 /, '')); parts.push({ id: 'dividend', label: '배당', value, note, text: dividend }); }
  return parts;
}

// The head's valuation strip: one labelled cell per figure (the basis on its hover), then the one line of what they mean.
function paintValuation(doc, host, cells, read) {
  const key = JSON.stringify([cells.map((cell) => [cell.label, cell.value, cell.note]), read || '']);
  if (host.dataset.renderKey === key) return;
  host.dataset.renderKey = key;
  const nodes = [];
  if (cells.length) {
    const box = doc.createElement('dl');
    box.className = 'ticker-figs';
    box.setAttribute('aria-label', '가격 수준');
    for (const cell of cells) {
      const item = doc.createElement('div');
      item.className = 'ticker-figs__cell';
      const dt = doc.createElement('dt'); dt.textContent = cell.label;
      const dd = doc.createElement('dd'); dd.textContent = cell.value;
      if (cell.note) item.title = cell.note;
      item.append(dt, dd);
      box.append(item);
    }
    nodes.push(box);
  }
  if (read && cells.length) { const p = doc.createElement('p'); p.className = 'ticker-valuation__read'; p.textContent = read; nodes.push(p); }
  host.replaceChildren(...nodes);
  host.hidden = !nodes.length;
}

// This renderer reads existing issuer-keyed caches only; no provider or paid calls. Late repaints (DART accounts,
// fiscal history, consensus) use the latest route state kept on root.
export function renderCompanyAnalysis({ documentRef: doc, root = globalThis, state }) {
  if (!root) return null;
  root.__aioCompanyArgs = { state };
  const id = String(state?.id || root?._currentTickerId || '').trim().toUpperCase();
  // Up to five loads receive `again` on every render; their arrivals fold into one repaint (behaviors/coalesced-repaint.js).
  const again = coalescedRepaint(root, `company-analysis:${id}`, () => { if (root?._currentTickerId === id && doc.getElementById('page-ticker')?.classList.contains('active')) renderCompanyAnalysis({ documentRef: doc, root, ...root.__aioCompanyArgs }); });
  const valuation = doc?.getElementById('ticker-hero-valuation');
  if (valuation && valuation.dataset.symbol !== id) { valuation.dataset.symbol = id; valuation.replaceChildren(); delete valuation.dataset.renderKey; valuation.hidden = true; }
  // First-users run 4 (breaker #11): a symbol the US listing refused has no company to summarise.
  if (!id || root?._aioOnDemandSymbol?.(id)?.status === 'not-listed') { root.__aioCompanyAnalysis = null; return null; }
  // 2026-10-14 audit #5: the theme stage rows (scenario-state.json) are read here too, not only after 거시 opened them.
  refreshSharedArtifact(root, SCENARIO_STATE).then(({ changed }) => { if (changed) again(); }).catch(() => {});
  // The latest earnings brief (재무 공시's) is a fact of the AI reading below.
  refreshSharedArtifact(root, EVENT_BRIEFS).then(({ changed }) => { if (changed) again(); }).catch(() => {});
  requestFiscalHistory(root, again, 'company');
  let rows = []; try { rows = root?._aioGetCanonicalScreenerRows?.() || []; } catch (_) { rows = []; }
  // An out-of-universe US listing reads its on-demand row and SEC record (same formulas, computed on request).
  const onDemand = !/\.K[SQ]$/.test(id) && typeof root?._aioOnDemandSymbol === 'function' ? root._aioOnDemandSymbol(id) : null;
  const row = rows.find((item) => String(item.sym || item.symbol || '').toUpperCase() === id) || (onDemand?.status === 'ready' ? onDemand.row : null);
  const candidate = root?._aioEntitySummaries?.[id];
  const summary = candidate?.symbol === id ? candidate : null;
  const profile = businessProfileFor(id, row || {}, summary || {});
  const fundamentals = state?.id === id && state?.fundamentals?.symbol?.toUpperCase() === id ? state.fundamentals : onDemand?.sec?.symbol === id ? onDemand.sec : null;
  const history = root?._aioSecFiscalHistory?.[id];
  const model = buildCompanyAnalysis({ symbol: id, row, rows, summary, profile, fundamentals, fiscalHistory: typeof history === 'string' ? parseFiscalHistory(history) : Array.isArray(history) ? history : [], themes: [...(root?.THEME_MAP || []), ...koreanThemeGroups(root?.KR_THEME_MAP || {}, rows)], onDemand: onDemand?.status === 'ready' ? onDemand : null, sic: issuerSic(root, id), debtBasis: debtBasisFor(root, id) });
  root.__aioCompanyAnalysis = model;
  const kr = /\.K[SQ]$/.test(id);
  let keys = null;
  if (!kr) requestConsensusEstimates(root, again);
  // The line under the price carries the valuation only. A KRX listing has no estimates feed; its row's own values.
  const reportDay = latestReportDay(root?.[EVENT_BRIEFS.key] || null, id);
  const quarterText = kr ? '' : root?._aioSecQuarterHistory?.[id];
  const metricInputs = { reportDay, quarters: quarterText ? parseQuarterHistory(quarterText) : null, calendar: root?.[EARNINGS_CALENDAR.key] || null };
  const cells = keyMetrics(row, kr ? null : consensusRowFor(root, id), metricInputs);
  keys = cells.length ? cells.map((cell) => cell.text).join(', ') : null;
  // What the multiple means: its place among the peers (stock-lens.js), after the numbers it reads.
  let peerWord = null;
  // The burden word is the head's (ticker-context.js, stock-lens.js peerValuationMeaning): the strip says the place.
  try { peerWord = keys ? peerValuationWord(stockLensContext(root, id)?.strengths, { meaning: false }) : null; } catch (_) { peerWord = null; }
  if (peerWord) keys = `${keys}. ${peerWord}`;
  if (valuation) paintValuation(doc, valuation, cells, peerWord);
  // The AI analysis of the company (subject-reading.js): the model above, the valuation line and the stock lens the AI
  // panel reads, the researched story the overview prints (its one line stands in for a missing business description;
  // the overview loads it and repaints this on arrival, entity.js) and the latest earnings brief. Each late repaint
  // re-mounts it; the reading is asked once the facts have settled.
  if (doc?.getElementById('ticker-ai-reading') && model?.available) {
    let lens = null;
    try { lens = typeof root._aioStockLensFor === 'function' ? root._aioStockLensFor(id) : null; } catch (_) { lens = null; }
    const story = datedStory(companyStoryFor(root, id));
    const report = latestReportFor(root?.[EVENT_BRIEFS.key] || null, id);
    // A KRX listing has no SEC record: its figures are the ones 재무 한눈에 shows from the researched story (entity.js
    // computes the same moneyGlance with no SEC inputs for it).
    const money = kr ? moneyGlance({ symbol: id, story: companyStoryFor(root, id) }) : null;
    // The next report as 재무 공시 prints it (null for a KRX listing).
    if (!kr) refreshSharedArtifact(root, EARNINGS_CALENDAR).then(({ changed }) => { if (changed) again(); }).catch(() => {});
    const schedule = kr ? null : buildEarningsSchedule({ symbol: id, calendar: root?.[EARNINGS_CALENDAR.key] || null, consensus: consensusRowFor(root, id),
      calendarState: sharedArtifactState(root, EARNINGS_CALENDAR.key), reportDay })?.text || null;
    import('./subject-reading.js').then(({ mountSubjectReading }) => mountSubjectReading({ documentRef: doc, root, hostId: 'ticker-ai-reading', kind: 'stock', input: { company: model, valuation: keys, lens, story, report, money, schedule } })).catch(() => {});
  }
  return model;
}

/** The AI hand-off: a company (or fund) primer the page itself does not write, sent to the shared AI panel. */
export function companyAskButton(doc, root, id, { fund = false } = {}) {
  const ask = doc.createElement('button');
  ask.type = 'button';
  ask.className = 'aio-btn-table';
  ask.textContent = fund ? 'AI로 상품 분석' : 'AI로 기업 분석';
  ask.addEventListener('click', () => {
    const panel = doc.getElementById('ai-panel'); if (!panel?.classList.contains('open')) root.toggleAIPanel?.();
    const input = doc.getElementById('ai-panel-inp'); if (!input) return;
    input.value = fund
      ? `${id} 상품을 설명해줘. ① 무엇을 추종하는지(지수와 방식) ② 상위 구성 종목과 섹터 비중 ③ 총보수 ④ 최근 1년 수익률과 같은 기간 S&P 500 비교 ⑤ 비슷한 상품과의 차이. 웹검색으로 운용사 자료를 확인하고 각 숫자에 날짜를 붙여줘.`
      : `${id} 기업 프라이머를 만들어줘. ① 무엇을 하는 회사인지와 사업부문 ② 최근 3~4개 회계연도와 최근 12개월 매출·이익률·현금흐름 추이 ③ 밸류체인 위치·경쟁사·차별점 ④ 비교 기업 대비 밸류에이션 배수 ⑤ 자본 구조와 부채 ⑥ 다음 실적에서 확인할 숫자(다음 분기 가이던스 높이, 이익률 방향, 이익의 현금 전환) ⑦ 최근 촉매·뉴스 흐름과 위험. 기존 자료로 부족한 정보는 필요하면 웹검색으로 공식 출처를 확인하고, 매매 지시 없이 가능성과 확인 조건으로 정리해줘.`;
    input.focus();
  });
  return ask;
}
