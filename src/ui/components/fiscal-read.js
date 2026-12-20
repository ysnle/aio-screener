// 재무 공시's lead block — annual revenue and net income as bars, the margin under each year,
// and the connected reading (growth → profitability → earnings vs price → price vs results).
import { buildFiscalRead, reconcileFiscalHistory, shareSplitBreaks, financialKind, parseFiscalHistory } from '../../domain/fundamental/fiscal-read.js';
import { coalescedRepaint } from '../behaviors/coalesced-repaint.js';
import { requestResearchReference, researchReferenceView } from '../../data/research-reference.js';
import { researchReferenceBlock } from './research-reference.js';
import { buildEarningsQuality, commitmentNote } from '../../domain/fundamental/earnings-quality.js';
import { cashChainMethod, COMMITMENT_METHOD } from '../../domain/fundamental/cash-chain.js';
import { figureText } from '../../domain/shared/claim.js';
import { buildPeerRead } from '../../domain/fundamental/peer-read.js';
import { buildQuarterRead, buildWorkingCapitalRead, parseQuarterHistory } from '../../domain/fundamental/quarter-read.js';
import { renderNextSteps } from './page-flow.js';
import { emptyState } from './empty-state.js';
import { EARNINGS_CALENDAR, EVENT_BRIEFS } from '../../data/artifact-registry.js';
import { secFilingUrl } from '../../domain/fundamental/sec-report.js';
import { buildConsensusPoint } from '../../domain/fundamental/consensus-read.js';
import { requestConsensusEstimates, consensusRowFor } from '../../data/consensus-estimates.js';
import { el } from './dom.js';
import { signedBar, signedScale } from './signed-bar.js';
import { keepOpenFolds, kindFold } from './indicator-face.js';
import { fiscalYearLabel, fiscalYearShortLabel } from '../../domain/fundamental/period.js';
import { loadFundamentalAnalysis } from './fundamental-analysis-lazy.js';
import { signedText, usdKoreanText } from '../../domain/shared/number.js';
import { sectorLabel } from '../../domain/screener/sector-label.js';
import { refreshSharedArtifact, sharedArtifactState } from '../../data/shared-artifacts.js';
import { isIsoDay } from '../../domain/shared/session-date.js';
import { debtLabel } from '../../domain/fundamental/sec-earnings.js';
import { requestFiscalHistory, issuerSic, debtBasisFor, debtCurrentFor } from '../../data/sec-fiscal-history.js';
import { fundamentalVerdicts, verdictHead } from '../../domain/fundamental/verdicts.js';
import { buildMarginCashRead } from '../../domain/fundamental/analysis-read.js';
import { consensusView, peakEarningsCaution } from '../../domain/fundamental/consensus-read.js';
import { reportOf } from '../../domain/entity/stock-read-lead.js';
import { stockLensContext } from '../../data/selectors/stock-lens.js';

export { requestFiscalHistory, issuerSic, debtBasisFor, debtCurrentFor };

// The provider earnings calendar (week rows + the v58.75 six-week `upcoming` map), shared with the company summary.

const number = (value) => value != null && value !== '' && typeof value !== 'boolean' && Number.isFinite(Number(value)) ? Number(value) : null;

// All years share one zero line and one monetary scale. Losses point down;
// an actual zero has zero height and a missing fact has no bar.
export function fiscalBarGeometry(values = []) {
  const amounts = values.map(number).filter((value) => value != null);
  const positive = Math.max(0, ...amounts);
  const negative = Math.max(0, ...amounts.map((value) => -value));
  const range = positive + negative || 1;
  const baseline = amounts.some((value) => value !== 0) ? positive / range * 100 : 50;
  return { baseline, rect: (input) => {
    const value = number(input);
    return value == null ? null : { top: value >= 0 ? baseline - value / range * 100 : baseline, height: Math.abs(value) / range * 100 };
  } };
}

export function formatFiscalAmount(value) {
  const v = number(value);
  return v == null ? '자료 없음' : usdKoreanText(v, { precise: true });
}

// 2026-10-13 review S20: the table and bar labels read in the same units as the reading; the exact filed amount
// (formatFiscalAmount) stays in the cell title. First-users F33: Korean units (조·억·만 달러).
export function formatFiscalCompact(value) {
  const v = number(value);
  return v == null ? '자료 없음' : usdKoreanText(v);
}
// First-users run-6 #6: "매출 2,745억 달러" did not fit a bar column and overlapped its neighbour; the bar label is the amount
// alone (the legend under the chart names the two rows, 금액 USD is on the basis line) and the full figure is the hover.
function amountNode(doc, tag, prefix, value, className) {
  const node = el(doc, tag, number(value) == null ? '—' : formatFiscalCompact(value).replace(/\s*달러$/, ''), className);
  node.title = `${prefix}${formatFiscalAmount(value)}`;
  return node;
}

function fiscalChart(doc, rows, { quarter = false } = {}) {
  const scale = fiscalBarGeometry(rows.flatMap((year) => [year.revenue, year.netIncome]));
  const box = el(doc, 'div', null, 'fiscal-bars');
  box.style.setProperty('--fiscal-zero', `${scale.baseline.toFixed(3)}%`);
  for (const year of rows) {
    const col = el(doc, 'div', null, 'fiscal-col');
    const amounts = el(doc, 'div', null, 'fiscal-values');
    amounts.append(amountNode(doc, 'span', '매출 ', year.revenue, 'fiscal-value is-revenue'),
      amountNode(doc, 'span', '순이익 ', year.netIncome, `fiscal-value is-income${year.netIncome < 0 ? ' is-loss' : ''}`));
    const stack = el(doc, 'div', null, 'fiscal-stack');
    if (box.children.length === 0) {
      const zero = el(doc, 'span', '0', 'fiscal-zero-label');
      zero.style.top = `${scale.baseline.toFixed(3)}%`;
      stack.append(zero);
    }
    for (const [field, label, className] of [['revenue', '매출', 'is-revenue'], ['netIncome', '순이익', 'is-income']]) {
      const geometry = scale.rect(year[field]);
      if (!geometry) continue;
      const bar = el(doc, 'div', null, `fiscal-bar ${className}${year[field] < 0 ? ' is-loss' : ''}`);
      bar.style.top = `${geometry.top.toFixed(3)}%`;
      bar.style.height = `${geometry.height.toFixed(3)}%`;
      bar.title = `${year.periodEnd} ${label} ${formatFiscalAmount(year[field])}`;
      stack.append(bar);
    }
    // 2026-10-14 audit #8: quarters carry the same net margin label as years (the table below has it); the
    // year-over-year line says plainly when the same quarter a year earlier is not in the record.
    // First-users run-6 #6: the full end date broke mid-date in a narrow column; the axis reads FY2025 / 2026-06 and the
    // date is the hover.
    const axis = el(doc, 'span', `${quarter ? String(year.periodEnd || '').slice(0, 7) : fiscalYearLabel(year.periodEnd) || year.periodEnd}${year.derived ? '*' : ''}`, 'fiscal-year');
    axis.title = `${quarter ? '분기' : '회계연도'} 말 ${year.periodEnd}`;
    const margin = el(doc, 'span', year.margin == null ? '—' : `${year.margin.toFixed(1)}%`, 'fiscal-margin');
    margin.title = year.margin == null ? '순이익률 자료 없음' : `순이익률 ${year.margin.toFixed(1)}%`;
    col.append(amounts, stack, axis, margin);
    if (quarter) col.append(el(doc, 'span', year.revenueYoy == null ? '—' : `${signedText(year.revenueYoy, 1)}%`, 'fiscal-margin'));
    box.append(col);
  }
  const scroll = el(doc, 'div', null, 'fiscal-chart-scroll');
  scroll.tabIndex = 0;
  scroll.setAttribute('role', 'region');
  scroll.setAttribute('aria-label', quarter ? '분기 매출과 순이익 차트, 가로 스크롤' : '연간 매출과 순이익 차트, 가로 스크롤');
  scroll.append(box);
  const legend = el(doc, 'div', null, 'fiscal-legend');
  // The numbers under the bars are keyed in their order, % mark + name.
  legend.append(el(doc, 'span', '매출', 'is-revenue'), el(doc, 'span', '순이익', 'is-income'), el(doc, 'span', '순이익률', 'is-pct'), ...(quarter ? [Object.assign(el(doc, 'span', '매출 전년비', 'is-pct'), { title: '매출, 전년 같은 분기 대비' })] : []));
  const wrap = el(doc, 'div', null, 'fiscal-chart fiscal-quality-chart');
  wrap.append(scroll, legend);
  return wrap;
}

function fiscalTable(doc, rows, { quarter = false, debtBasis = null } = {}) {
  const region = el(doc, 'div', null, 'fiscal-table-scroll');
  region.tabIndex = 0;
  region.setAttribute('role', 'region');
  region.setAttribute('aria-label', quarter ? '분기 공시 금액표, 가로 스크롤' : '연간 공시 금액표, 가로 스크롤');
  const table = el(doc, 'table', null, 'fiscal-amount-table');
  table.append(el(doc, 'caption', `${quarter ? '분기' : '연간'} 금액, USD(B=10억·T=1조, 정확한 금액은 칸 위에 마우스), 자료 없음은 0이 아닙니다`));
  const head = el(doc, 'thead'); const headRow = el(doc, 'tr');
  // 2026-10-14 audit #21: a cover-page share count is not split-adjusted (620M → 24,400M across a split); the column
  // says so when such a jump is in the rows, and every year uses one unit (M주, one digit count for all rows).
  const splitBreaks = quarter ? [] : shareSplitBreaks(rows);
  const shareValues = rows.map((year) => number(year.shares)).filter((value) => value != null);
  const shareDigits = shareValues.length && Math.max(...shareValues) < 1e8 ? 1 : 0;
  const definitions = quarter ? [['periodEnd', '분기 말'], ['revenue', '매출'], ['netIncome', '순이익'], ['margin', '순이익률']]
    : [['periodEnd', '회계연도 말'], ['revenue', '매출'], ['netIncome', '순이익'], ['operatingCashFlow', '영업현금흐름'], ['capex', '설비투자'], ['fcf', '잉여현금흐름'], ['equity', '자기자본(기말)'], ['longTermDebt', debtLabel(debtBasis)], ['shares', splitBreaks.length ? '주식 수(분할 미조정)' : '주식 수']];
  for (const [, label] of definitions) { const th = el(doc, 'th', label); th.scope = 'col'; headRow.append(th); }
  head.append(headRow); table.append(head);
  const body = el(doc, 'tbody');
  for (const year of rows) {
    const tr = el(doc, 'tr');
    for (const [field] of definitions) {
      const value = field === 'fcf' ? number(year.operatingCashFlow) != null && number(year.capex) != null ? year.operatingCashFlow - year.capex : null : year[field];
      const text = field === 'periodEnd' ? `${year.periodEnd}${year.derived ? '*' : ''}` : field === 'margin' ? number(value) == null ? '자료 없음' : `${Number(value).toFixed(1)}%`
        : field === 'shares' ? number(value) == null ? '자료 없음' : `${(Number(value) / 1e6).toLocaleString('en-US', { minimumFractionDigits: shareDigits, maximumFractionDigits: shareDigits })}M주${splitBreaks.includes(year.periodEnd) ? '*' : ''}`
          : formatFiscalCompact(value);
      const cell = el(doc, field === 'periodEnd' ? 'th' : 'td', text, number(value) < 0 ? 'is-loss' : null);
      if (field === 'periodEnd') cell.scope = 'row';
      else if (!['margin', 'shares'].includes(field) && number(value) != null) cell.title = formatFiscalAmount(value);
      if (field === 'shares') cell.title = `${year.sharesObservedAt ? `관측일 ${year.sharesObservedAt}` : '해당 회계연도 종료 뒤 표지에 신고한 주식 수'}${splitBreaks.includes(year.periodEnd) ? ', 직전 해와의 차이는 주식 분할로 보이며 조정하지 않은 값' : ''}`;
      tr.append(cell);
    }
    body.append(tr);
  }
  table.append(body); region.append(table);
  return region;
}

// 2026-10-14 audit #21: amount tables fold (closed) under the chart so the chart and the reading come first.
const tableFold = (doc, what, ...nodes) => kindFold(doc, 'raw-table', what, nodes);

// The last eight fiscal quarters — revenue bars with the change against the same
// quarter a year earlier underneath; a derived fourth quarter is marked.
function quarterSection(doc, root, symbol) {
  const text = root?._aioSecQuarterHistory?.[symbol];
  if (!text) return null;
  const read = buildQuarterRead(parseQuarterHistory(text), { symbol });
  if (!read.available) return null;
  // The quarters are the second view of the 매출과 순이익 card (연간 | 분기), not a card of their own.
  const box = el(doc, 'div', null, 'fiscal-quarters');
  box.dataset.count = String(read.rows.length);
  box.append(el(doc, 'p', read.headline, 'briefing-read-headline'));
  box.append(fiscalChart(doc, read.rows, { quarter: true }),
    el(doc, 'p', `각 3개월의 실적이며 연간 금액과 구분합니다.${read.hasDerived ? ' * 분기는 연간 실적에서 1~3분기를 뺀 계산값입니다.' : ''}`, 'theme-strength-basis'),
    tableFold(doc, `분기 금액표, ${read.rows.length}개 분기`, fiscalTable(doc, read.rows, { quarter: true })));
  return box;
}

// Where the company sits among same-sector SEC filers on the same four definitions.
function peerSection(doc, root, symbol, row, rows, fundamentals) {
  const history = root?._aioSecFiscalHistory;
  if (!history || !row?.sector) return null;
  const parsed = new Map();
  const seriesFor = (sym) => {
    if (!parsed.has(sym)) parsed.set(sym, history[sym] ? reconcileFiscalHistory(parseFiscalHistory(history[sym]), sym === symbol ? fundamentals : null, sym) : null);
    return parsed.get(sym);
  };
  const peers = rows.filter((item) => item?.sector === row.sector && item.sym !== symbol && history[item.sym]).map((item) => item.sym);
  const read = buildPeerRead({ symbol, sector: row.sector, peers, seriesFor, sicFor: (sym) => issuerSic(root, sym) });
  if (!read.available) return null;
  const box = el(doc, 'div', null, 'fiscal-peers');
  box.append(el(doc, 'span', `같은 섹터와 비교, ${sectorLabel(row.sector)} ${read.peers}곳`, 'stock-read-vis-title'), el(doc, 'p', read.summary, 'briefing-read-headline'));
  for (const metric of read.rows) {
    const line = el(doc, 'div', null, 'stock-read-bars');
    line.append(el(doc, 'span', metric.label, 'stock-read-bar-label'));
    const item = el(doc, 'div', null, 'stock-read-bar-row');
    if (metric.percentile == null) {
      item.append(el(doc, 'span', metric.said.text, 'stock-read-bar-value'));
    } else {
      const tone = metric.percentile >= 75 ? 'favorable' : metric.percentile <= 25 ? 'burden' : 'neutral';
      const bar = el(doc, 'div', null, `stock-read-bar is-${tone}`);
      bar.style.width = `${Math.max(2, metric.percentile).toFixed(1)}%`;
      const track = el(doc, 'div', null, 'stock-read-track'); // The fill sits on a 0-100 track
      track.append(bar);
      item.append(track, el(doc, 'span', metric.said.text, 'stock-read-bar-value'));
    }
    line.append(item);
    box.append(line);
  }
  const notes = ['막대 = 같은 섹터 기업 중 이 회사보다 낮은 비율(백분위)', '각 회사의 최근 회계연도 기준이며 회계연도 마감이 1년 이상 떨어진 기업은 제외', '섹터는 넓은 분류라 사업 구조가 다른 기업이 섞입니다'];
  if (/financ/i.test(row.sector)) notes.push('금융사는 매출·현금흐름의 의미가 일반 기업과 달라 마진·잉여현금 비교를 그대로 읽지 않습니다');
  if (read.rows.find((metric) => metric.id === 'fcfMargin')?.percentile == null) notes.push('잉여현금 마진은 영업현금흐름과 설비투자가 모두 수집된 기간에만 비교합니다');
  box.append(kindFold(doc, 'method', '섹터 비교 범위와 계산 기준', [el(doc, 'p', `${notes.join(', ')}.`, 'theme-strength-basis')]));
  return box;
}

// A cash-chain row's parts on one signed scale (the figures are the row's printed value; the bars show size and side).
function chainBars(doc, label, parts) {
  const box = el(doc, 'div', null, 'v2-fiscal-chain');
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', `${label}: ${parts.map(([name, value]) => `${name} ${value > 0 ? '늘림' : value < 0 ? '줄임' : '변화 없음'}`).join(', ')}`);
  const max = signedScale(parts.map(([, value]) => value), 1e-9);
  for (const [name, value, tone] of parts) {
    const line = el(doc, 'div', null, 'v2-fiscal-chain__row');
    line.append(el(doc, 'span', name, 'v2-fiscal-chain__name'), signedBar(doc, value, max, { tone }));
    box.append(line);
  }
  return box;
}

// 현금 사슬 — the filed years in the chain's order (earnings-quality.js rows): net income → operating cash (operating
// cash flow ÷ net income with one bar per filed year, the accrual ratio) → capital spending and free cash (the change and
// its parts, the margin) → dilution → runway. The trend is only the years in sec-fiscal-history; no year is estimated.
// Banks are skipped: their operating cash flow mixes deposits and loans, so the chain does not read as for other filers.
function earningsQualityCard(doc, read, analysis) {
  if (read.points.some((point) => point.id === 'bank')) return null;
  // The analysis module loads on first use (fundamental-analysis-lazy.js); until it arrives the accrual row waits for the repaint.
  const quality = buildEarningsQuality({ symbol: read.symbol, history: read.history, accrual: analysis ? analysis.buildAccrualRead(read.history) : { state: 'loading' },
    insurer: read.points.some((point) => point.id === 'insurer') });
  if (!quality) return null;
  const { latest } = quality;
  const card = el(doc, 'div', null, 'sx-card v2-fiscal-quality');
  const head = el(doc, 'div', null, 'sx-card__head');
  head.append(Object.assign(el(doc, 'h3', '순이익에서 남는 현금까지', 'sx-card__title'), { title: '현금 사슬: 순이익 → 영업현금 → 설비투자 뒤 남는 현금' }), el(doc, 'span', `회계연도 말 ${latest.periodEnd}`, 'sx-card__meta'));
  card.append(head);
  const rows = el(doc, 'div', null, 'v2-fiscal-rows');
  const row = (name, detail, value, extra = null) => {
    const line = el(doc, 'div', null, 'v2-fiscal-row');
    const label = el(doc, 'span', null, 'v2-fiscal-row__label');
    label.append(el(doc, 'span', name, 'v2-fiscal-row__name'), el(doc, 'span', detail, 'v2-fiscal-row__detail'));
    line.append(label, el(doc, 'b', value, 'v2-fiscal-row__value'));
    if (extra) line.append(extra);
    rows.append(line);
    return line;
  };
  // The trend: one small bar per filed year (ratio capped at 2 for the drawing; the number is printed as filed).
  let trend = null;
  if (quality.trend.length) {
    trend = el(doc, 'div', null, 'v2-fiscal-trend');
    trend.setAttribute('role', 'img');
    trend.setAttribute('aria-label', quality.trendLabel.text);
    for (const item of quality.trend) {
      const col = el(doc, 'span', null, 'v2-fiscal-trend__col');
      const bar = el(doc, 'span', null, `v2-fiscal-trend__bar${item.ratio == null ? ' is-na' : item.low ? ' is-low' : ''}`);
      bar.style.height = `${item.ratio == null ? 4 : Math.max(6, Math.min(item.ratio, 2) / 2 * 100).toFixed(1)}%`;
      const value = item.claim ? figureText(item.claim.figures[0]) : null;
      col.title = `${item.periodEnd} ${value ?? '순이익 또는 영업현금흐름이 마이너스 — 비율 해당 없음'}`;
      col.append(el(doc, 'span', value ?? '—', 'v2-fiscal-trend__value'), bar, el(doc, 'span', fiscalYearShortLabel(item.periodEnd), 'v2-fiscal-trend__year'));
      trend.append(col);
    }
  }
  // The Sloan (1996) accrual ratio on its original denominator (average total assets), now that assets are collected.
  // The free-cash change carries its two parts as bars, the dilution row the share pace beside revenue per share's.
  for (const item of quality.rows) {
    // The commitment layer (RPO, depreciation, interest, goodwill) after the chain, under its own small heading.
    if (item.layer === 'commitment' && item === quality.rows.find((other) => other.layer === 'commitment')) rows.append(el(doc, 'p', '약정 층', 'v2-fiscal-rows__layer'));
    const extra = item.id === 'cash-ratio' ? trend
      : item.bridge ? chainBars(doc, `${item.name}, 전년 대비 막대`, [['영업현금흐름', item.bridge.ocfChange, 'verdict'], ['설비투자 몫', -item.bridge.capexChange, 'verdict'], ['잉여현금흐름', item.bridge.fcfChange, 'verdict']])
        : item.dilution ? chainBars(doc, `${item.name}, 연 변화 막대`, [['주식 수', item.dilution.sharesCagr, 'flat'], ['주당 매출', item.dilution.perShareCagr, 'verdict']]) : null;
    const line = row(item.name, item.pending ? analysis?.COLLECTION_PENDING_LABEL || '' : item.detail, item.value.text, extra);
    if (item.hover) line.title = item.hover.text;
    if (item.burden || item.tone === 'burden') line.classList.add('is-burden');
    // The cash-chain rows print several figures: the value takes its own line under the state word.
    if (['fcf-bridge', 'shares', 'runway', 'rpo'].includes(item.id)) line.classList.add('v2-fiscal-row--stack');
  }
  card.append(rows);
  // v58.74 (text audit 종목 C4): the two signals can disagree; the expert says how both are true and what to check next.
  if (quality.reconcile) card.append(el(doc, 'p', quality.reconcile.text, 'v2-fiscal-quality__reconcile'));
  // ③ 원리 / 지금 읽기 / 한계 and the study it rests on, behind one 계산 방법 fold.
  const body = el(doc, 'div', null, 'sx-disclosure__body');
  const box = (label, text) => { const c = el(doc, 'div', null, 'sx-disclosure__card'); c.append(el(doc, 'span', label, 'sx-disclosure__label'), el(doc, 'p', text, 'sx-disclosure__text')); return c; };
  body.append(
    box('원리', '회계 이익은 발생주의라 현금보다 먼저 잡힐 수 있습니다. 영업현금흐름 ÷ 순이익이 1 근처면 이익이 현금으로 뒷받침되고, 발생액(순이익 − 영업현금흐름)이 큰 기업은 이후 수익률이 낮은 경향이 관측됐습니다.'),
    box('지금 읽기', quality.reading.text),
    box('현금 사슬의 상태어', cashChainMethod().join(' ')),
    box('약정 층', [COMMITMENT_METHOD, commitmentNote(quality.commitment)].filter(Boolean).join(' ')),
    box('한계, 함께 볼 것', `${quality.accrualState === 'pending' ? '발생액을 평균 총자산으로 나눈 비율(원 연구의 정의)은 총자산 수집이 끝나면 표시됩니다. ' : '발생액 비율의 5% 구간은 이 화면의 읽기 기준이며 원 연구의 분위 경계가 아닙니다. '}운전자본이 크게 변한 해나 대규모 일회성 항목은 10-K 현금흐름표에서 확인합니다.`));
  body.append(el(doc, 'p', '근거, Sloan(1996) 발생액 이상 현상, 데이터, 미국 증권거래위원회 연간 공시(10-K)', 'sx-evidence'));
  card.append(kindFold(doc, 'method', '현금 사슬의 원리와 한계', [body]));
  return card;
}

// S12: the Korean filing button. A receipt number opens that report (DART viewer, rcpNo); without one the DART
// disclosure search opens. The address stays in href/title, never in the body text.
export function dartLinkHref(company) {
  const receipt = String(company?.receiptNo || '').trim();
  return /^\d{14}$/.test(receipt) ? `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${receipt}` : 'https://dart.fss.or.kr/dsab007/main.do';
}
export function dartLink(doc, company) {
  const href = dartLinkHref(company);
  const link = el(doc, 'a', company?.receiptNo ? '한국 공시(DART) 사업보고서 원문' : '한국 공시(DART)에서 공시 검색', 'aio-btn-table fiscal-source-link');
  link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer';
  link.title = '금융감독원 전자공시시스템(DART), 새 창';
  return link;
}

// v59.70 (X bookmarks #8): quarter-end inventory and trade receivables beside the cash-flow card — the working capital
// that can take a free-cash-flow quarter down while revenue grows. One bar pair per quarter (the step's change).
const fiscalQuarterLabel = (periodEnd) => `${String(periodEnd).slice(2, 4)}.${String(periodEnd).slice(5, 7)}`;
function workingCapitalCard(doc, quarters, symbol) {
  const read = buildWorkingCapitalRead(quarters, { symbol });
  if (!read.available) return null;
  const card = el(doc, 'div', null, 'sx-card v2-fiscal-wc');
  card.dataset.sectionVisual = 'working-capital';
  const head = el(doc, 'div', null, 'sx-card__head');
  head.append(el(doc, 'h3', '재고와 매출채권', 'sx-card__title'), el(doc, 'span', `분기 말 ${read.latest.periodEnd}`, 'sx-card__meta'));
  card.append(head, el(doc, 'p', read.headline, 'v2-analysis-lede'));
  const steps = read.rows.filter((row) => row.inventoryPct != null || row.receivablesPct != null);
  const top = Math.max(1, ...steps.flatMap((row) => [row.inventoryPct, row.receivablesPct]).filter(Number.isFinite).map(Math.abs));
  const chart = el(doc, 'div', null, 'v2-fiscal-wc__bars');
  chart.setAttribute('role', 'img');
  const pctText = (value) => (value == null ? '없음' : signedText(value, 1, '%'));
  chart.setAttribute('aria-label', `직전 분기 대비 재고·매출채권 변화, ${steps.map((row) => `${row.periodEnd.slice(0, 7)} 재고 ${pctText(row.inventoryPct)}, 매출채권 ${pctText(row.receivablesPct)}`).join('; ')}`);
  for (const row of steps) {
    const col = el(doc, 'div', null, 'v2-fiscal-wc__col');
    const pair = el(doc, 'div', null, 'v2-fiscal-wc__pair');
    for (const [key, cls] of [['inventoryPct', 'is-inventory'], ['receivablesPct', 'is-receivables']]) {
      const value = row[key];
      const bar = el(doc, 'span', null, `v2-fiscal-wc__bar ${cls}${value < 0 ? ' is-neg' : ''}`);
      bar.style.height = `${value == null ? 0 : Math.max(3, Math.abs(value) / top * 100).toFixed(1)}%`;
      bar.title = `${row.periodEnd.slice(0, 7)} ${cls === 'is-inventory' ? '재고' : '매출채권'} ${pctText(value)}`;
      pair.append(bar);
    }
    col.append(pair, el(doc, 'span', fiscalQuarterLabel(row.periodEnd), 'v2-fiscal-wc__label'));
    chart.append(col);
  }
  const legend = el(doc, 'p', null, 'v2-fiscal-wc__legend');
  legend.append(el(doc, 'span', '재고', 'v2-fiscal-wc__key is-inventory'), el(doc, 'span', '매출채권', 'v2-fiscal-wc__key is-receivables'), el(doc, 'span', '직전 분기 대비, 옅은 막대는 감소'));
  card.append(chart, legend);
  return card;
}

// The page is three groups under h2s (the screen's index lists them): 재무 흐름 — ① revenue and margin trend (the business
// lens leads its cards) and ② the cash chain and accruals; 기대와 공시 — the reverse DCF and DuPont split, then ③ what the
// filing says; 비교와 환경 — the peer standing and ④ the market environments. Each visual section carries its chart; only
// raw tables, methods and sources fold.
function fiscalGroup(doc, title) {
  const box = el(doc, 'section', null, 'fiscal-group');
  box.append(el(doc, 'h2', title, 'briefing-h2'));
  return box;
}

// The group's head names the latest fiscal year once; a card meta that
// only repeated it ("FY2026 연간", "회계연도 말 2026-01-25") is dropped and one that says more keeps the rest
// ("R&D ÷ 매출, FY2026" → "R&D ÷ 매출"). A different period (a quarter end) stays on its card. 재무 흐름 has no
// head chip: its hero's basis line names the filing.
function hoistGroupPeriod(doc, group, latest, { header = true } = {}) {
  const fy = fiscalYearLabel(latest?.periodEnd);
  if (!group?.querySelectorAll || !fy) return;
  const repeats = [`회계연도 말 ${latest.periodEnd}`, `${fy} 연간`, fy];
  let hoisted = false;
  for (const meta of group.querySelectorAll('.sx-card__meta')) {
    let text = meta.textContent || '';
    for (const word of repeats) text = text.split(word).join('');
    text = text.replace(/^[\s,·]+|[\s,·]+$/g, '').replace(/\s*,\s*,\s*/g, ', ');
    if (text === (meta.textContent || '').trim()) continue;
    hoisted = true;
    if (text) meta.textContent = text; else meta.remove();
  }
  const head = group.querySelector(':scope > h2');
  if (header && hoisted && head && !head.querySelector('.fiscal-group-period')) {
    head.append(' ', Object.assign(el(doc, 'span', `${fy}, 회계연도 말 ${latest.periodEnd}`, 'aio-asof fiscal-group-period'), { title: '이 묶음 카드의 기준 회계연도' }));
  }
}

function fiscalSection(doc, id, title) {
  const box = el(doc, 'section', null, 'fiscal-section');
  box.dataset.entitySection = id;
  box.setAttribute('aria-label', title);
  box.append(el(doc, 'h3', title, 'fiscal-section__title'));
  return box;
}

// 재무 공시: every card's 계산 방법 fold and its 근거 line would repeat the same method text on every stock, so
// the page carries them in one method fold at its end. The cards' own folds stay in the DOM hidden (the reverse-DCF and
// DuPont pair is kept across repaints), so a repaint gathers them again.
function oneMethodFold(doc, host) {
  host.querySelector('[data-entity-section="methods"]')?.remove();
  const folds = [...host.querySelectorAll('details[data-fold-kind="method"]')];
  const evidence = [...host.querySelectorAll('.sx-evidence')];
  if (!folds.length && !evidence.length) return;
  const body = [];
  // A document without cloneNode (the fixtures' fake DOM) copies the text.
  const copy = (node) => (typeof node.cloneNode === 'function' ? node.cloneNode(true) : el(doc, 'p', node.textContent, 'ind-method__text'));
  for (const fold of folds) {
    const summary = fold.querySelector(':scope > summary');
    body.push(el(doc, 'h4', (summary?.querySelector('.ind-fold__what') || summary)?.textContent || '계산 방법', 'fiscal-method-title'));
    for (const child of fold.children) if (child !== summary) body.push(copy(child));
    fold.hidden = true;
  }
  for (const line of evidence) { body.push(copy(line)); line.hidden = true; }
  const box = el(doc, 'div', null, 'fiscal-methods');
  box.dataset.entitySection = 'methods';
  box.append(kindFold(doc, 'method', '이 화면의 지표들, 원리와 근거', body));
  [...host.children].filter((child) => child.tagName === 'SECTION').at(-1)?.append(box);
}

// A table on a phone reads as card rows (fiscal-quality.css): each cell carries its column name.
function labelTableCells(host) {
  for (const table of host.querySelectorAll('table')) {
    const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    if (!heads.length) continue;
    table.classList.add('is-card-rows');
    for (const tr of table.querySelectorAll('tbody tr')) [...tr.children].forEach((cell, i) => { if (heads[i]) cell.dataset.label = heads[i]; });
  }
}

function sourceLink(doc, fundamentals, { filings = false } = {}) {
  const cik = String(fundamentals?.cik || '');
  const href = filings ? /^\d{1,10}$/.test(cik) && Number(cik) > 0 ? `https://www.sec.gov/edgar/browse/?CIK=${Number(cik)}&owner=exclude` : null
    : secFilingUrl(cik, fundamentals?.accession);
  if (!href) return null;
  const link = el(doc, 'a', filings ? 'SEC 분기·연간 공시 목록 확인' : '이 연간 공시 원문 확인', 'fiscal-source-link');
  link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer';
  return link;
}

// v58.55 (3d) → v59.51: 듀폰 분해 beside 역 DCF, moved from 종목 요약 into the 투자 논지 틀 fold here. The
// node is kept on the host and rebuilt only when its inputs change, so a re-render of the page never resets a slider the
// reader is moving. `close` is the completed-session valuation close (entity.js), never the live quote.
function analysisPair(doc, root, host, analysis, { symbol, fundamentals, close, sector, series }) {
  const own = fundamentals && String(fundamentals.symbol || symbol).toUpperCase() === symbol ? fundamentals : null;
  if (!analysis || !own || /\.K[SQ]$/i.test(symbol)) return null;
  // The same precise latest year as the chart (reconcileFiscalHistory swaps the rounded USD-million row for the exact receipt).
  const history = typeof series === 'string' ? reconcileFiscalHistory(parseFiscalHistory(series), own, symbol) : [];
  const financial = financialKind(symbol, sector, issuerSic(root, symbol));
  const signature = JSON.stringify([symbol, series || '', own.sharesOutstanding ?? null, own.observedAt ?? null, own.sharesObservedAt ?? null, own.quality?.stale ?? null, history.at(-1) ?? null, close?.value ?? null, close?.date ?? null, close?.shares ?? null, financial]);
  if (host._aioAnalysisPair?.dataset.signature === signature) return host._aioAnalysisPair;
  const pair = el(doc, 'div', null, 'v2-stock-pair v2-analysis-pair');
  pair.dataset.signature = signature;
  pair.dataset.assetChain = analysis.assetChainState(history);
  const dupont = history.length ? analysis.dupontCard(doc, history, { financial: financial === 'lending', fundamentals: own }) : null;
  const dcf = analysis.reverseDcfCard(doc, root, { history, fundamentals: own, close, financial, symbol });
  pair.append(...[dcf, dupont].filter(Boolean));
  host._aioAnalysisPair = pair.childElementCount ? pair : null;
  return host._aioAnalysisPair;
}

// v59.51 (owner 2026-10-31, two layers): the stale-or-current meaning of the annual report's age, in words. A 10-K is due
// 60-90 days after the fiscal year ends, so a year-end older than a year means the next annual report is due or late.
export function annualAgeText(periodEnd, today = Date.now()) {
  if (!isIsoDay(String(periodEnd || ''))) return null;
  const days = Math.floor((today - Date.parse(periodEnd)) / 86400000);
  if (!(days >= 0)) return null;
  if (days < 365) return { days, text: '가장 최근 연간 공시' };
  if (days < 365 + 100) return { days, text: '다음 연간 공시가 나올 시기라, 최근 4개 분기 숫자가 더 새 숫자입니다' };
  return { days, text: '다음 연간 공시가 늦거나 아직 수집되지 않았습니다, 공시 원문 목록에서 확인합니다' };
}

// 재무 공시's head: the three verdicts (verdicts.js) right under the page title, above the report and the filings. Its
// own node (the brief and the company report are painted before #fund-company-report by other owners).
/**
 * The three verdicts (verdicts.js) from the page's caches, for 재무 공시's head and 개요's 재무 한눈에 line: `history` the
 * filed years, `row` the screener row, `quarters` parseQuarterHistory, `consensus` the estimates row. [] without years.
 */
export function verdictsFor(root, symbol, { history = [], row = null, quarters = [], consensus = null } = {}) {
  if (!symbol || !history?.length) return [];
  let lens = null;
  try { lens = stockLensContext(root, symbol); } catch (_) { lens = null; }
  return fundamentalVerdicts({ symbol, history, row, quarters,
    marginCash: buildMarginCashRead(history, { debtBasis: debtBasisFor(root, symbol), debtCurrent: debtCurrentFor(root, symbol) }),
    strengths: lens?.strengths || null, peakEarnings: peakEarningsCaution(consensus ? consensusView(row, consensus) : null),
    report: reportOf({ symbol, briefs: root?.[EVENT_BRIEFS.key] || null, calendar: root?.[EARNINGS_CALENDAR.key] || null }), afterHours: root?._aioAfterHours || null });
}

function renderVerdicts(doc, root, { symbol, read, row, quarters, consensus }) {
  const page = doc.getElementById('page-fundamental');
  let box = doc.getElementById('fund-verdicts');
  const verdicts = symbol && read?.available ? verdictsFor(root, symbol, { history: read.history, row, quarters, consensus }) : [];
  if (!verdicts.length) { if (box) { box.hidden = true; box.replaceChildren(); } return; }
  if (!box) {
    box = el(doc, 'section', null, 'fund-verdicts fiscal-quality');
    box.id = 'fund-verdicts';
    box.setAttribute('aria-labelledby', 'fund-verdicts-title');
    const head = page?.querySelector(':scope > .page-head');
    if (head) head.after(box); else doc.getElementById('fund-company-report')?.before(box);
  }
  const title = el(doc, 'h2', `${row?.name || symbol} 재무 판단`, 'briefing-h2');
  title.id = 'fund-verdicts-title';
  // The view's head sentence (DESIGN §6.1-1): the three verdict words in one line; a held verdict says nothing here.
  const headText = verdictHead(verdicts);
  const head = headText ? el(doc, 'p', headText, 'fund-verdicts__head') : null;
  if (head) head.dataset.headline = '';
  const list = el(doc, 'ul', null, 'stock-read-points');
  for (const verdict of verdicts) {
    const li = el(doc, 'li', null, `stock-read-point is-${verdict.tone}`);
    li.dataset.verdict = verdict.id;
    li.append(el(doc, 'span', `${verdict.question} — ${verdict.word}`, 'stock-read-point-title'), el(doc, 'div', verdict.said.text, 'stock-read-point-text'));
    list.append(li);
  }
  box.replaceChildren(title, ...(head ? [head] : []), list);
  box.hidden = false;
}

export function renderFiscalRead({ documentRef: doc, root, state, close }) {
  const host = doc?.getElementById('fund-flow');
  if (!host) return null;
  // Late repaints (history, consensus, calendar) reuse the last close the route passed.
  if (close !== undefined) host._aioFiscalClose = close;
  close = host._aioFiscalClose ?? null;
  host.dataset.aioFiscalReadRenderer = 'native';
  const symbol = String(state?.id || '').toUpperCase();
  const next = doc.getElementById('fund-next');
  if (!symbol) { host.hidden = true; host.replaceChildren(); renderNextSteps(doc, next, []); renderVerdicts(doc, root, {}); return null; }
  host.hidden = false;
  const sameSymbol = host.dataset.fiscalSymbol === symbol;
  if (!sameSymbol) { delete host.dataset.fiscalView; host._aioAnalysisPair = null; }
  host.dataset.fiscalSymbol = symbol;
  host.classList.add('fiscal-quality');
  let rows = [];
  try { rows = typeof root?._aioGetCanonicalScreenerRows === 'function' ? root._aioGetCanonicalScreenerRows() || [] : []; } catch (_) { rows = []; }
  const extra = root?._aioOnDemandSymbol?.(symbol);
  const row = rows.find((item) => item?.sym === symbol) || (extra?.row?.sym === symbol ? extra.row : null);
  // Every render hands a repaint to up to five loads; their arrivals fold into one repaint of the newest render.
  const again = coalescedRepaint(host, 'fiscal-read', () => renderFiscalRead({ documentRef: doc, root, state }));
  const againSameSymbol = () => { if (doc.getElementById('fund-flow')?.dataset.fiscalSymbol === symbol) again(); };
  requestFiscalHistory(root, again, 'fiscal');
  const analysis = loadFundamentalAnalysis(againSameSymbol);
  const series = root?._aioSecFiscalHistory?.[symbol];
  const annual = state?.fundamentals || (extra?.sec?.symbol === symbol ? extra.sec : null);
  const fundamentals = series ? { ...(annual || {}), fiscalHistory: parseFiscalHistory(series) } : annual;
  const quarterText = root?._aioSecQuarterHistory?.[symbol];
  const debtBasis = debtBasisFor(root, symbol);
  const read = buildFiscalRead({ symbol, fundamentals, row, quarters: quarterText ? parseQuarterHistory(quarterText) : [], sic: issuerSic(root, symbol), debtBasis });
  // The forward view (consensus, reference only) follows the reported reading.
  if (!/\.K[SQ]$/.test(symbol)) {
    requestConsensusEstimates(root, again);
    // The earnings briefs give the schedule line its last report day before the consensus row catches up.
    for (const artifact of [EARNINGS_CALENDAR, EVENT_BRIEFS]) refreshSharedArtifact(root, artifact).then(({ changed }) => { if (changed) againSameSymbol(); }).catch(() => {});
  }
  const consensusPoint = buildConsensusPoint(row, consensusRowFor(root, symbol), { calendar: root?.[EARNINGS_CALENDAR.key] || null });
  renderVerdicts(doc, root, { symbol, read, row, quarters: quarterText ? parseQuarterHistory(quarterText) : [], consensus: consensusRowFor(root, symbol) });
  // Quote ticks re-render the page; the folds the reader opened stay open (matched by their summary text).
  const reopen = sameSymbol ? keepOpenFolds(host) : () => {};
  // The raw SEC report fold (index.html, written by entity.js renderFundamentalReport) lives in section ③; kept across repaints.
  const rawReport = doc.getElementById('fund-native-sec-report');
  host.replaceChildren(el(doc, 'h2', '재무 흐름', 'briefing-h2'));
  if (!read.available) {
    // 2026-10-13 review S12: a KRX listing is read from Korean filings (DART), not as "SEC 미수신".
    if (symbol && !/\.K[SQ]$/.test(symbol)) {
      requestResearchReference(root, againSameSymbol);
      const filed = researchReferenceView(root, { groups: ['issuer-quarter'], entity: symbol });
      const supplement = researchReferenceBlock(doc, filed, { titles: true });
      if (supplement) host.append(supplement);
    }
    if (/\.K[SQ]$/.test(symbol)) {
      host.append(emptyState(doc, { title: '한국 공시(DART) 재무', reason: '위 실적은 회사 발표 기준입니다. 연간 재무 원문은 한국 공시(DART) 사업보고서에 있습니다.', compact: true }));
      const dart = dartLink(doc, root?._aioKrFundamentals?.companies?.[symbol]);
      if (dart) host.append(dart);
    // On a slow phone NVDA read "SEC 공시 대상이 아니거나…" while the history file was still on its
    // way (undefined = not answered yet); run-2: a failed download is not "no record" either.
    // An ETF has no company filings at all; "not covered or not collected yet" read as a gap in the data.
    } else if (row && (row.sector === 'ETF' || row.index === 'ETF')) {
      host.append(emptyState(doc, { title: 'ETF는 기업 재무 공시가 없습니다', reason: `${symbol}${row.name ? ` (${row.name})` : ''} — 지수를 따르는 상장지수펀드라 매출·이익 대신 가격 흐름과 추종 지수로 읽습니다.`, next: '가격 흐름과 이동평균은 차트 화면에서 확인합니다.', compact: true }));
    } else if (extra?.listing?.listed && /^\d{10}$/.test(extra.listing.cik)) {
      const title = extra.secStatus === 'not-read' ? 'SEC 연간 공시 확인 중' : extra.secStatus === 'unavailable'
        ? 'SEC 연간 공시를 받지 못했습니다' : '비교 가능한 연간 재무 기록이 없습니다';
      host.append(emptyState(doc, { title, reason: extra.name || extra.listing.name || symbol, compact: true }));
      const link = el(doc, 'a', `${symbol} 분기·연간 공시 원문 ↗`, 'aio-btn-table');
      link.href = `https://www.sec.gov/edgar/browse/?CIK=${extra.listing.cik}&owner=exclude`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      host.append(link);
    } else if (root?._aioSecFiscalHistory === undefined) host.append(emptyState(doc, { title: '재무 기록을 불러오는 중입니다', reason: `${symbol} — 공시 재무 파일이 도착하면 여기에 그립니다.`, compact: true }));
    else if (root?._aioSecFiscalHistoryFailed) host.append(emptyState(doc, { title: '재무 파일을 받지 못했습니다', reason: `${symbol} — 연결이 느리거나 끊겨 공시 재무 파일이 도착하지 않았습니다.`, next: '1분 뒤 이 화면을 다시 열면 다시 받습니다.', compact: true }));
    else host.append(emptyState(doc, { title: 'SEC 연간 재무 기록이 없습니다', reason: `${symbol} — SEC 공시 대상이 아니거나 아직 수집되지 않은 종목입니다.`, next: 'ETF는 사업회사 재무와 구분합니다.', compact: true }));
  } else {
    // 개편 v2 (5g): ① hero (the reading in one line + basis) → ② revenue/income card beside 현금 사슬 → quarters,
    // the reading rows and peers as cards.
    host.replaceChildren();
    const flow = fiscalGroup(doc, '재무 흐름');
    host.append(flow);
    const hero = el(doc, 'div', null, 'sx-card sx-card--hero v2-fiscal-hero');
    hero.append(el(doc, 'span', `SEC 연간, ${read.history.length}개 회계연도`, 'sx-kicker'));
    // 2026-10-14 audit #9: the one filing date of the page. First-users run-6 #15: '회계연도 말로부터 399일' did not say whether
    // that is stale; the line says what the age means and the day count is the hover.
    const age = annualAgeText(read.latest.periodEnd);
    const basis = el(doc, 'p', `${fiscalYearLabel(read.latest.periodEnd) || '연간'} 연간 공시(회계연도 말 ${read.latest.periodEnd || '미상'}${fundamentals?.filedAt ? `, 제출 ${fundamentals.filedAt}` : ''}, 금액 USD)${age ? ` — ${age.text}` : ''}`, 'fiscal-period-basis sx-meta');
    if (age) basis.title = `회계연도 말로부터 ${age.days}일. 미국 상장사의 연간 보고서(10-K)는 회계연도가 끝난 뒤 60~90일 안에 제출합니다.`;
    const annualSource = sourceLink(doc, fundamentals);
    if (annualSource) basis.append(doc.createTextNode(', '), annualSource);
    if (read.headline) hero.append(el(doc, 'p', `${symbol} — ${read.headline}`, 'briefing-read-headline v2-stock-lede'));
    // v58.75 (persona review): the last four filed quarters and the next report date under the (possibly old) annual line.
    const extra = analysis ? analysis.fiscalExtras(doc, { root, symbol, quarters: quarterText ? parseQuarterHistory(quarterText) : [], history: read.history, consensus: consensusRowFor(root, symbol), calendar: root?.[EARNINGS_CALENDAR.key], calendarState: sharedArtifactState(root, EARNINGS_CALENDAR.key), rows, fundamentals, series: !!series, financial: read.points.some((point) => point.id === 'bank') }) : null;
    if (extra) hero.append(...extra.hero);
    hero.append(basis);
    const trend = fiscalSection(doc, 'trend', '매출과 이익률 추세');
    trend.append(hero);
    flow.append(trend);
    const chartCard = el(doc, 'div', null, 'sx-card v2-fiscal-chart');
    chartCard.dataset.sectionVisual = 'revenue-income';
    const chartHead = el(doc, 'div', null, 'sx-card__head');
    chartHead.append(el(doc, 'h3', '매출과 순이익', 'sx-card__title'));
    chartCard.append(chartHead);
    const annualPanel = el(doc, 'div', null, 'fiscal-view-annual');
    if (read.history.length >= 2) annualPanel.append(fiscalChart(doc, read.history));
    const splitNote = shareSplitBreaks(read.history).length ? ' 주식 수는 분할을 조정하지 않은 값이라, * 표시 해의 차이는 주식 분할입니다.' : '';
    annualPanel.append(tableFold(doc, `연간 금액표, ${read.history.length}개 회계연도`, fiscalTable(doc, read.history, { debtBasis }),
      el(doc, 'p', `잉여현금흐름 = 영업현금흐름 − 설비투자. 주식 수는 회계연도 종료 뒤 공시 표지의 관측값으로, 평균 유통주식 수와 다릅니다.${splitNote}`, 'theme-strength-basis')));
    if (root._aioSecFiscalPrecision?.decimalPlaces !== 3 && series) {
      annualPanel.append(kindFold(doc, 'method', '과거 기록의 표시 정밀도', [
        el(doc, 'p', `${read.latest.preciseAnnual ? '최근 연간 값은 같은 회계연도의 정확한 공시 금액으로 맞췄습니다. ' : ''}기존 연간·분기 이력은 백만 달러 단위로 반올림되어 과거 비율과 평균 자기자본 ROE에 근사 오차가 있습니다. 정밀 이력이 갱신되기 전까지 소수 금액을 복원하지 않습니다.`, 'theme-strength-basis')]));
    }
    chartCard.append(annualPanel);
    // Quarters are the second view of this card (연간 | 분기), remembered while the company stays.
    const quarterBox = quarterSection(doc, root, symbol);
    if (quarterBox) {
      const view = host.dataset.fiscalView === 'quarter' ? 'quarter' : 'annual';
      const seg = el(doc, 'div', null, 'sx-seg fiscal-view-seg');
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', '연간 또는 분기 보기');
      const show = (key) => {
        host.dataset.fiscalView = key;
        annualPanel.hidden = key !== 'annual';
        quarterBox.hidden = key !== 'quarter';
        seg.querySelectorAll('button').forEach((button) => { const on = button.dataset.view === key; button.classList.toggle('is-active', on); button.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      };
      for (const [key, label] of [['annual', `연간 ${read.history.length}년`], ['quarter', `분기 ${quarterBox.dataset.count}개`]]) {
        const button = el(doc, 'button', label);
        button.type = 'button';
        button.dataset.view = key;
        button.addEventListener('click', () => show(key));
        seg.append(button);
      }
      chartHead.append(seg);
      chartCard.append(quarterBox);
      show(view);
    }
    trend.append(chartCard);
    // The margin ladder, EPS against consensus and R&D ÷ revenue sit under the trend, on the face (2026-11-19: only the
    // raw tables, the methods and the sources fold).
    const rd = series && analysis ? analysis.rdCard(doc, read.history) : null;
    trend.append(...[...(extra?.cards || []), rd].filter(Boolean));
    // Codex browser audit H35: "최신" annual data is not the latest company state. Without quarters the gap after
    // the fiscal year end is named, so an old 10-K is not read as the current quarter.
    if (!quarterBox && read.latest?.periodEnd) {
      const missing = el(doc, 'p', `분기 실적 자료 없음, 위 연간 숫자는 ${read.latest.periodEnd}까지입니다.`, 'fiscal-missing-period');
      const quarterSource = sourceLink(doc, fundamentals, { filings: true });
      if (quarterSource) missing.append(doc.createTextNode(' '), quarterSource);
      trend.append(missing);
    }
    // v59.70 (S15 ②): cash against earnings (accruals) and the working capital behind a cash swing, then the reverse DCF and
    // the DuPont split (the same deferred analysis chunk).
    const cash = fiscalSection(doc, 'cash', '이익이 현금으로 들어오나');
    const quality = earningsQualityCard(doc, read, analysis);
    if (quality) quality.dataset.sectionVisual = 'accruals';
    const working = quarterText ? workingCapitalCard(doc, parseQuarterHistory(quarterText), symbol) : null;
    const cashPair = el(doc, 'div', null, 'v2-fiscal-pair');
    const cashCards = [quality, working].filter(Boolean);
    cashPair.append(...cashCards);
    if (cashCards.length) {
      cash.append(cashPair);
      flow.append(cash);
    }
    // (재무 공시: result → guidance → the industry's key numbers → cash → trend → valuation): the business
    // lens leads the group as its own section, then cash, then the trend.
    const lens = trend.querySelector('[data-analysis="lens"]');
    if (lens) { const industry = fiscalSection(doc, 'industry', '업종이 평가받는 숫자'); industry.append(lens); flow.insertBefore(industry, trend); }
    if (cash.parentElement === flow) flow.insertBefore(cash, trend);
    // 기대와 공시: the reverse DCF ('가격이 가정한 성장') and the DuPont split of ROE, then the filing read. The thesis
    // conditions that quote that growth are 쟁점과 전망's table, beside the researched readings.
    const expectation = fiscalGroup(doc, '기대와 공시');
    const pairNode = analysisPair(doc, root, host, analysis, { symbol, fundamentals: state?.fundamentals || null, close, sector: row?.sector || null, series });
    // ③ The filing read as one row per finding (the 판정 사유) and the raw filing fields (#fund-native-sec-report,
    // written by entity.js) as the section's 원자료 표.
    const sec = fiscalSection(doc, 'sec', '공시가 말하는 것');
    const list = el(doc, 'ul', null, 'stock-read-points');
    for (const point of consensusPoint ? [...read.points, consensusPoint] : read.points) {
      const li = el(doc, 'li', null, `stock-read-point is-${point.tone}`);
      li.append(el(doc, 'span', point.title, 'stock-read-point-title'), el(doc, 'div', point.text, 'stock-read-point-text'));
      list.append(li);
    }
    sec.append(list);
    if (rawReport) sec.append(rawReport);
    expectation.append(sec);
    // Establish the filing facts before interpreting assumptions implied by the price.
    if (pairNode) {
      pairNode.dataset.entitySection = 'value';
      expectation.append(pairNode);
    }
    host.append(expectation);
    // 비교와 환경: the company's standing among named theme peers, then their table (the broad-sector percentile is its raw
    // table), and ④ the macro environments that favour or burden the company's themes.
    const context = fiscalGroup(doc, '비교와 환경');
    const peers = el(doc, 'div', null, 'fiscal-peers');
    peers.dataset.entitySection = 'peers';
    if (extra?.peerStanding) peers.append(extra.peerStanding);
    const themePeers = extra?.themePeers || null;
    if (themePeers) peers.append(themePeers);
    const peerBox = peerSection(doc, root, symbol, row, rows, fundamentals);
    if (peerBox && themePeers) peers.append(kindFold(doc, 'raw-table', `넓은 섹터 안 위치, ${sectorLabel(row.sector)}`, [...peerBox.children]));
    else if (peerBox) { peerBox.classList.add('sx-card'); peers.append(peerBox); }
    if (peers.children.length) context.append(peers);
    if (extra?.situation) {
      const env = fiscalSection(doc, 'situation', '시장 환경');
      env.append(extra.situation);
      context.append(env);
    }
    if (context.children.length > 1) host.append(context);
    // 재무 흐름 opens on the hero whose basis line names the filing; the other two groups name it in their head.
    hoistGroupPeriod(doc, flow, read.latest, { header: false });
    for (const group of [expectation, context]) hoistGroupPeriod(doc, group, read.latest);
    oneMethodFold(doc, host);
  }
  labelTableCells(host);
  // Without a reading (loading, KRX, no record) the raw report fold goes back under the host, where index.html put it.
  if (rawReport && rawReport.parentElement !== host && !host.contains?.(rawReport)) host.after(rawReport);
  reopen();
  // The 요약 · 차트 tabs sit above the page; the next links name only other screens.
  renderNextSteps(doc, next, [
    // The news screen opens on 기업 뉴스 narrowed to this ticker.
    { route: 'market-news', label: '뉴스', why: `${row?.name || symbol} 실적 발표·가이던스 소식`, ctx: { ticker: symbol } },
    // 2026-10-14 audit #22: the company's numbers continue into the theme and macro crossroads.
    { route: 'themes', label: '테마 시나리오', why: '이 회사가 속한 테마가 지금 어느 단계이고 거시와 어떤 방향인지', ctx: { anchor: 'theme-playbook' } },
    { route: 'signal', label: '시나리오', ctx: { anchor: 'regime-depth-fold' }, why: '금리·경기 시나리오와 이 실적 흐름' }
  ]);
  return read;
}
