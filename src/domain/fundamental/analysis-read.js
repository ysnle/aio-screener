// v58.55 (개편 v2 3d/5g): the analysis cards v58.53 left out until their inputs were collected — DuPont, R&D ÷ revenue,
// the Sloan (1996) accrual ratio and a reverse DCF calculator. Pure: the parsed SEC fiscal history (sec-fiscal-history.json,
// newest last) and the screener/SEC facts in, plain reading objects out. Nothing here is a score or a verdict; a missing
// input returns a state ('pending' = not yet collected, 'unreported' = the filer does not tag it) instead of a number.
import { surprisePct, signedText } from '../shared/number.js';
import { dataStateText } from '../content/data-state.js';
import { finiteFact as finite, isPriorAnnualPeriod, FUNDAMENTAL_MAX_PERIOD_AGE_DAYS, fiscalYearLabel, secQuarterLabel } from './period.js';
import { hasFinalConsonant, withTopicParticle } from '../content/korean-particle.js';
import { FUNDAMENTAL_BASIS, trailingRowFundamentals } from './trailing-year.js';
import { fiscalMetrics as fiscalMetricsOf } from './peer-read.js';
import { countOpenSessionsBetween, dateInTimezone } from '../market/session/market-calendar.js';
import { consensusView, corroboratedReportDay, CONSENSUS_PRICE_MAX_AGE_DAYS } from './consensus-read.js';
import { awaitingEarningsFor, awaitingText, countdownText, earningsMoment, nextEarningsFor, SESSION_WORDS, whenText } from './earnings-schedule.js';
import { isIsoDay, hasLeadingIsoDay } from '../shared/session-date.js';
import { formatUsdShort } from './fiscal-read.js';
import { readRowNumber } from '../../data/contracts/screener.js';
import { priceToSalesView } from './price-to-sales.js';
import { oneOffQuarters } from './quarter-read.js';

const subject = (word) => `${word}${hasFinalConsonant(word) ? '이' : '가'}`;
// v58.74 (text audit): the DuPont sentence names the driver; one clause says what that driver's change means.
const DRIVER_MEANING = Object.freeze({
  margin: '매출 1달러에서 남는 이익이 변했다는 뜻입니다.',
  turnover: '자산(현금·재고·설비 등)이 매출보다 빠르거나 느리게 늘었다는 뜻입니다.',
  leverage: '자기자본 대비 자산(부채 포함)의 크기가 변했다는 뜻입니다.'
});

const sorted = (history) => (Array.isArray(history) ? history : []).filter((year) => isIsoDay(String(year?.periodEnd || '')))
  .slice().sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));

// 'collected' once any row carries the v58.55 columns (the producer writes them for a whole issuer at once).
export function assetChainState(history) {
  const rows = sorted(history);
  if (!rows.length) return 'none';
  return rows.some((year) => year.assetChain) ? 'collected' : 'pending';
}

// The shared 52/53-week rule — LDOS's year ended 2026-01-02 is its FY2025, as the
// company summary beside these cards already says.
const fyLabel = (periodEnd) => fiscalYearLabel(periodEnd) || '연간 공시';
const pct = (value, digits = 1) => `${(value * 100).toFixed(digits)}%`;
const signedPct = (value, digits = 1) => signedText(value * 100, digits, '%');

// Average of this year-end and the prior fiscal year-end when both exist, else null.
function averageOf(rows, index, field) {
  const now = finite(rows[index]?.[field]);
  const prior = index > 0 && isPriorAnnualPeriod(rows[index], rows[index - 1]) ? finite(rows[index - 1]?.[field]) : null;
  return now != null && prior != null ? (now + prior) / 2 : null;
}

// An annual reading is only drawn for a current fiscal year. A record the SEC read flags stale, a latest
// fiscal year older than the repo's one 456-day rule (period.js), or a share count observed more than that far from the
// fiscal year end is 'stale' — Barrick's FY2010 cash flow and 2010 shares must never meet a 2026 close.
const DAY_MS = 86400000;
export function annualStaleReason({ periodEnd, fundamentals = null, nowMs = Date.now(), shares = false } = {}) {
  const end = Date.parse(String(periodEnd || ''));
  const label = periodEnd ? fyLabel(periodEnd) : '연간 공시';
  const old = `최근 연간 공시가 오래돼 계산하지 않음, ${label}`;
  if (!Number.isFinite(end)) return old;
  if (fundamentals?.quality?.stale === true) return old;
  if ((nowMs - end) / DAY_MS > FUNDAMENTAL_MAX_PERIOD_AGE_DAYS) return old;
  if (Number.isFinite(Number(fundamentals?.reportAgeDays)) && Number(fundamentals.reportAgeDays) > FUNDAMENTAL_MAX_PERIOD_AGE_DAYS && String(fundamentals?.observedAt || '').slice(0, 10) === String(periodEnd)) return old;
  if (shares) {
    const observed = Date.parse(String(fundamentals?.sharesObservedAt || ''));
    if (!Number.isFinite(observed) || Math.abs(observed - end) / DAY_MS > FUNDAMENTAL_MAX_PERIOD_AGE_DAYS) return `주식 수 관측일이 ${label} 회계연도 말과 15개월 넘게 떨어져 시가총액을 만들지 않음`;
  }
  return null;
}

export const DUPONT_FACTORS = Object.freeze([
  { id: 'margin', label: '순이익률' },
  { id: 'turnover', label: '자산회전율' },
  { id: 'leverage', label: '재무 레버리지' }
]);

// ROE = 순이익률 × 자산회전율 × 재무 레버리지 for the latest fiscal year and the year before it. v58.55: each column
// uses average assets and equity when its prior year-end exists (positive equity), else its year-end values — the same
// rule as the 재무 공시 ROE (domain fiscal-read.js) — and names its own basis. A prior year that cannot be decomposed
// (negative equity, missing items) is dropped and the latest year stands alone.
export function buildDupontRead(history, { fundamentals = null, nowMs = Date.now() } = {}) {
  const rows = sorted(history);
  const chain = assetChainState(rows);
  if (chain === 'none') return { state: 'none' };
  if (chain === 'pending') return { state: 'pending' };
  const last = rows.length - 1;
  const latest = rows[last];
  const stale = annualStaleReason({ periodEnd: latest.periodEnd, fundamentals, nowMs });
  if (stale) return { state: 'stale', periodEnd: latest.periodEnd, reason: stale };
  const hasPrior = last > 0 && isPriorAnnualPeriod(latest, rows[last - 1]);
  if (finite(latest.totalAssets) == null) return { state: 'unreported', reason: '최근 회계연도 총자산이 공시 수집본에 없습니다' };
  if (!(finite(latest.revenue) > 0)) return { state: 'unreported', reason: '매출이 공시되지 않아 순이익률과 자산회전율을 나눌 수 없습니다' };
  const column = (i) => {
    const year = rows[i];
    const revenue = finite(year.revenue), income = finite(year.netIncome);
    const avgAssets = averageOf(rows, i, 'totalAssets');
    const priorEquity = i > 0 && isPriorAnnualPeriod(year, rows[i - 1]) ? finite(rows[i - 1].equity) : null;
    const average = avgAssets != null && finite(year.equity) > 0 && priorEquity > 0;
    const assets = average ? avgAssets : finite(year.totalAssets);
    const equity = average ? (finite(year.equity) + priorEquity) / 2 : finite(year.equity);
    if (!(revenue > 0) || income == null || !(assets > 0) || equity == null) return { error: 'missing' };
    if (!(equity > 0)) return { error: 'negative-equity', periodEnd: year.periodEnd };
    const margin = income / revenue, turnover = revenue / assets, leverage = assets / equity;
    return { periodEnd: year.periodEnd, label: fyLabel(year.periodEnd), basis: average ? 'average' : 'year-end', margin, turnover, leverage, roe: margin * turnover * leverage };
  };
  const now = column(last);
  if (now.error === 'negative-equity') return { state: 'negative-equity', periodEnd: now.periodEnd, reason: `${fyLabel(now.periodEnd)} 자기자본이 마이너스(자사주 매입·누적 손실)라 레버리지와 ROE를 곱셈으로 나누지 않습니다` };
  const prior = hasPrior && !now.error ? column(last - 1) : null;
  const columns = [...(prior && !prior.error ? [prior] : []), ...(now.error ? [] : [now])];
  if (!columns.length) return { state: 'unreported', reason: '순이익·자기자본 중 비어 있는 항목이 있어 분해하지 않습니다' };
  const basis = columns.every((c) => c.basis === 'average') ? 'average' : columns.every((c) => c.basis === 'year-end') ? 'year-end' : 'mixed';
  const prev = columns.length === 2 ? columns[0] : null;
  let driver = null;
  let sentence;
  if (!prev) sentence = `${now.label} ROE ${(now.roe * 100).toFixed(1)}% — ${hasPrior ? '직전 회계연도는 자기자본이 마이너스이거나 항목이 비어 분해하지 않아' : '직전 회계연도 자료가 없어'} 변화의 원인은 나누지 않습니다.`;
  else if (prev.margin > 0 && now.margin > 0) {
    // ln ROE = ln 순이익률 + ln 회전율 + ln 레버리지, so each factor's share of the change is its own log change.
    const moves = DUPONT_FACTORS.map((factor) => ({ ...factor, from: prev[factor.id], to: now[factor.id], log: Math.log(now[factor.id] / prev[factor.id]) }));
    const largest = moves.slice().sort((a, b) => Math.abs(b.log) - Math.abs(a.log))[0];
    const roeDelta = (now.roe - prev.roe) * 100;
    const fmt = (factor, value) => (factor.id === 'margin' ? `${(value * 100).toFixed(1)}%` : value.toFixed(Math.abs(value) < 0.1 ? 3 : 2));
    // The cause of a rise or fall is the largest factor moving the SAME way as ROE; a
    // factor moving against it offset the change and is named as such (margin +40% under a falling ROE was printed as
    // the reason it fell).
    const sign = Math.sign(roeDelta);
    const along = moves.filter((move) => Math.sign(move.log) === sign).sort((a, b) => Math.abs(b.log) - Math.abs(a.log));
    const against = moves.filter((move) => Math.sign(move.log) === -sign && Math.abs(move.log) > 1e-9).sort((a, b) => Math.abs(b.log) - Math.abs(a.log));
    driver = Math.abs(roeDelta) < 1 || !along.length ? largest : along[0];
    const offset = against.length ? ` — ${against[0].label}${against[0].log > 0 ? ' 상승' : ' 하락'}(${fmt(against[0], against[0].from)} → ${fmt(against[0], against[0].to)})은 이 변화를 일부 상쇄했습니다` : '';
    sentence = Math.abs(roeDelta) < 1
      ? `ROE는 ${(prev.roe * 100).toFixed(1)}%에서 ${(now.roe * 100).toFixed(1)}%로 거의 같고, 세 요인 중 ${subject(driver.label)} 가장 많이 움직였습니다(${fmt(driver, driver.from)} → ${fmt(driver, driver.to)}).`
      : `ROE가 ${(prev.roe * 100).toFixed(1)}%에서 ${(now.roe * 100).toFixed(1)}%로 ${roeDelta > 0 ? '높아진' : '낮아진'} 데는 ${driver.label} 변화(${fmt(driver, driver.from)} → ${fmt(driver, driver.to)})가 가장 크게 작용했습니다${offset}.${DRIVER_MEANING[driver.id] ? ` ${DRIVER_MEANING[driver.id]}` : ''}`;
  } else sentence = `${prev.margin <= 0 && now.margin <= 0 ? '두 해 모두' : withTopicParticle(prev.margin <= 0 ? prev.label : now.label)} 순손실이라 ROE 변화를 세 요인의 기여로 나누지 않습니다 — 각 요인의 값만 나란히 봅니다.`;
  return { state: 'ready', basis, columns, driver: driver ? driver.id : null, sentence };
}

// R&D ÷ revenue per fiscal year (up to five). 'unreported' when no year carries an R&D line — shown as
// "R&D 별도 공시 없음", never as 0%.
export function buildRdRead(history) {
  const rows = sorted(history);
  const chain = assetChainState(rows);
  if (chain !== 'collected') return { state: chain };
  const years = rows.filter((year) => year.assetChain && finite(year.revenue) > 0).slice(-5)
    .map((year) => ({ periodEnd: year.periodEnd, label: fyLabel(year.periodEnd), rd: finite(year.researchAndDevelopment), ratio: finite(year.researchAndDevelopment) != null ? finite(year.researchAndDevelopment) / finite(year.revenue) : null }));
  if (!years.some((year) => year.ratio != null)) return { state: 'unreported' };
  const latest = years.filter((year) => year.ratio != null).at(-1);
  const first = years.find((year) => year.ratio != null);
  const deltaPp = latest !== first ? (latest.ratio - first.ratio) * 100 : null;
  return { state: 'ready', years, latest, first, deltaPp, latestIsNewest: latest.periodEnd === rows.at(-1).periodEnd };
}

// Sloan (1996) accrual ratio = (순이익 − 영업현금흐름) ÷ 평균 총자산. Year-end assets only when the prior year-end is missing
// (labelled). Lending financials are excluded by the caller (deposits and loans run through operating cash flow).
export function buildAccrualRead(history) {
  const rows = sorted(history);
  const chain = assetChainState(rows);
  if (chain !== 'collected') return { state: chain };
  const years = [];
  rows.forEach((year, index) => {
    const income = finite(year.netIncome), ocf = finite(year.operatingCashFlow);
    if (!year.assetChain || income == null || ocf == null) return;
    const average = averageOf(rows, index, 'totalAssets');
    const assets = average ?? finite(year.totalAssets);
    if (!(assets > 0)) return;
    years.push({ periodEnd: year.periodEnd, label: fyLabel(year.periodEnd), ratio: (income - ocf) / assets, basis: average != null ? 'average' : 'year-end' });
  });
  if (!years.length) return { state: 'unreported' };
  const latest = years.at(-1);
  return { state: 'ready', years: years.slice(-5), latest, latestIsNewest: latest.periodEnd === rows.at(-1).periodEnd };
}

// ── Reverse DCF ─────────────────────────────────────────────────────────────────────────────────────────────────────
// Value today of free cash flow growing at g for `years`, then at the terminal rate forever (Gordon), discounted at r.
export function dcfValue(fcf, g, r, terminal, years = 10) {
  if (!(r > terminal) || !Number.isFinite(fcf)) return null;
  let value = 0;
  let cash = fcf;
  for (let t = 1; t <= years; t += 1) { cash *= 1 + g; value += cash / (1 + r) ** t; }
  return value + cash * (1 + terminal) / (r - terminal) / (1 + r) ** years;
}

export const REVERSE_DCF_DEFAULTS = Object.freeze({ discountRate: 0.09, terminalGrowth: 0.025, years: 10 });
export const REVERSE_DCF_SEARCH = Object.freeze({ low: -0.5, high: 1 });
// The one place the reverse DCF assumptions are chosen: the reader's slider values (saved on root by the 역 DCF card) when
// set, else the defaults. The card and the 투자 논지 summary both read this, so the two never solve under different rates.
export function reverseDcfAssumptions(saved) {
  const pick = (key) => (Number.isFinite(saved?.[key]) ? saved[key] : REVERSE_DCF_DEFAULTS[key]);
  return { discountRate: pick('discountRate'), terminalGrowth: pick('terminalGrowth') };
}

// The yearly FCF growth over the explicit period that makes the DCF value equal to the market value (price × shares).
// The value rises with g, so a bisection finds it; outside the search range the result says so instead of a number.
// Every solved result carries the assumptions it was solved under, so a sentence quoting the rate can state them.
export function impliedGrowth({ fcf, marketValue, discountRate, terminalGrowth, years = 10 }) {
  if (!(fcf > 0) || !(marketValue > 0)) return { state: 'invalid' };
  if (!(discountRate > terminalGrowth)) return { state: 'rate-below-terminal' };
  const f = (g) => dcfValue(fcf, g, discountRate, terminalGrowth, years) - marketValue;
  const under = { discountRate, terminalGrowth, years };
  let { low, high } = REVERSE_DCF_SEARCH;
  if (f(high) < 0) return { state: 'above-range', bound: high, ...under };
  if (f(low) > 0) return { state: 'below-range', bound: low, ...under };
  for (let i = 0; i < 100; i += 1) {
    const mid = (low + high) / 2;
    if (f(mid) > 0) high = mid; else low = mid;
  }
  return { state: 'ready', growth: (low + high) / 2, ...under };
}

// The implied rate needs an anchor: the company's own revenue pace over the filed years, and whether a thin
// free-cash-flow margin makes margin gains (not growth) the price's premise.
/** { spanYears, revenueCagr, fcfMargin } from the filed annual rows and the solved-for FCF. */
export function reverseDcfAnchor(history, fcf) {
  const filed = (Array.isArray(history) ? history : []).filter((row) => Number(row?.revenue) > 0 && hasLeadingIsoDay(String(row?.periodEnd || ''))).sort((a, b) => String(a.periodEnd).localeCompare(String(b.periodEnd)));
  const spanYears = filed.length >= 3 ? Math.round((Date.parse(filed.at(-1).periodEnd) - Date.parse(filed[0].periodEnd)) / (365.25 * 86400000)) : 0;
  const revenueCagr = spanYears >= 2 ? (filed.at(-1).revenue / filed[0].revenue) ** (1 / spanYears) - 1 : null;
  const fcfMargin = filed.length ? fcf / filed.at(-1).revenue : null;
  return { spanYears, revenueCagr, fcfMargin };
}

/** The anchor sentence beside a solved rate (empty unless solved). */
export function impliedGrowthAnchorText(solved, { spanYears, revenueCagr, fcfMargin } = {}) {
  return solved?.state !== 'ready' ? '' : [
    revenueCagr != null ? `이 성장률은 지난 ${spanYears}년 매출 연평균 ${signedPct(revenueCagr)}보다 ${Math.abs(solved.growth - revenueCagr) < 0.01 ? '비슷한' : solved.growth < revenueCagr ? '낮은' : '높은'} 가정입니다(현금흐름 성장률과 매출 성장률을 나란히 놓은 참고 비교).` : '',
    fcfMargin != null && fcfMargin < 0.05 ? `잉여현금흐름이 매출의 ${pct(fcfMargin)}라, 성장률보다 마진 개선이 가격의 전제입니다.` : ''
  ].filter(Boolean).join(' ');
}

export function impliedGrowthSentence(result, years = 10) {
  if (result.state === 'ready') {
    const g = result.growth;
    return g >= 0
      ? `이 가정에서 지금 시가총액을 설명하려면 잉여현금흐름이 앞으로 ${years}년간 연 ${pct(g)}씩 늘어야 합니다.`
      : `이 가정에서는 잉여현금흐름이 앞으로 ${years}년간 연 ${pct(Math.abs(g))}씩 줄어드는 경로로도 지금 시가총액이 설명됩니다.`;
  }
  if (result.state === 'above-range') return `이 가정에서는 연 ${pct(result.bound, 0)}를 넘는 성장이 필요해 계산 범위를 벗어납니다.`;
  if (result.state === 'below-range') return `이 가정에서는 잉여현금흐름이 연 ${pct(Math.abs(result.bound), 0)}보다 빠르게 줄어도 지금 시가총액이 설명돼 계산 범위를 벗어납니다.`;
  if (result.state === 'rate-below-terminal') return '할인율이 영구 성장률보다 커야 계산됩니다.';
  return '계산할 수 없습니다.';
}

// ── R&D 비율: why the ratio moved (spend vs revenue) ──
export function rdChangeText(read) {
  const generic = '막대는 공시된 회계연도별 R&D ÷ 매출입니다. 비율이 오르면 매출보다 투자가 빨리 늘었거나 매출이 줄었다는 뜻이라 매출 흐름과 함께 봅니다.';
  const { first, latest, deltaPp } = read;
  if (deltaPp == null || !(first?.rd > 0) || !(latest?.rd > 0) || Math.abs(deltaPp) < 0.5) return generic;
  const rdUp = latest.rd > first.rd;
  const why = deltaPp < 0 ? (rdUp ? '매출이 연구개발비보다 더 빨리 늘어난 결과입니다' : '연구개발비 자체를 줄인 결과입니다')
    : (rdUp ? '연구개발비가 매출보다 빨리 늘어난 결과입니다' : '매출이 연구개발비보다 더 많이 줄어든 결과입니다');
  return `비율은 ${first.label} ${pct(first.ratio)}에서 ${latest.label} ${pct(latest.ratio)}로 ${deltaPp < 0 ? '낮아졌지만' : '높아졌고'} 연구개발비는 ${formatUsdShort(first.rd)}에서 ${formatUsdShort(latest.rd)}로 ${rdUp ? '늘었습니다' : '줄었습니다'} — ${why}. 막대는 회계연도별 R&D ÷ 매출입니다.`;
}


// Inputs from real records only: the latest fiscal year's FCF (operating cash flow − capital spending), the SEC share
// count and a dated completed close. Each missing piece is named; FCF ≤ 0 is not solved (no growth rate makes a negative
// cash flow worth a positive price in this model).
export function reverseDcfInputs({ history, fundamentals, close, financial = false, nowMs = Date.now() }) {
  // `financial` is true or a financialKind ('lending' | 'insurer' | 'reit').
  if (financial === 'reit') return { state: 'financial', reason: '리츠는 건물 매입이 설비투자가 아닌 투자활동으로 잡혀 영업현금흐름에서 설비투자를 뺀 값으로 가치를 계산하지 않습니다.' };
  if (financial === 'insurer') return { state: 'financial', reason: '보험사는 영업현금흐름에 보험료 수입과 보험금 지급의 시차, 준비금 증감이 섞여 잉여현금흐름으로 가치를 계산하지 않습니다.' };
  if (financial) return { state: 'financial', reason: '은행·대출 금융사는 영업현금흐름에 예금·대출 증감이 섞여 잉여현금흐름으로 가치를 계산하지 않습니다.' };
  const latest = sorted(history).at(-1);
  if (!latest) return { state: 'missing', reason: 'SEC 연간 현금흐름 기록이 없어 계산하지 않습니다.' };
  const stale = annualStaleReason({ periodEnd: latest.periodEnd, fundamentals, nowMs, shares: finite(fundamentals?.sharesOutstanding) > 0 });
  if (stale) return { state: 'stale', periodEnd: latest.periodEnd, reason: `${stale}.` };
  const ocf = finite(latest.operatingCashFlow), capex = finite(latest.capex);
  if (ocf == null || capex == null) return { state: 'missing', reason: `${fyLabel(latest.periodEnd)} 영업현금흐름 또는 설비투자가 공시 수집본에 없어 잉여현금흐름을 만들 수 없습니다.` };
  const fcf = ocf - capex;
  if (!(fcf > 0)) return { state: 'fcf-negative', fcf, periodEnd: latest.periodEnd, reason: `${fyLabel(latest.periodEnd)} 잉여현금흐름이 0 이하라(영업현금흐름 − 설비투자 ≤ 0) 현재 가격이 가정하는 성장률을 풀 수 없습니다.` };
  // v59.45 (pipeline review P19-DCF-01): a share count the normalizer flagged as off-scale is not a verified count, and the
  // "지금 가격" needs a current close — a dated 1990 close passed the date-shape check. The age rule is the Forward PER's
  // (CONSENSUS_PRICE_MAX_AGE_DAYS); a close dated after now is not current either.
  // v59.71 (quant review): the close is split-adjusted, the SEC cover count is not until the next filing — Sandisk's 8:1
  // priced a market value of 1/8. A close taken from a screener row carries that row's verified count (split-scaled and
  // turnover-checked by secFundamentalRowFields), so price and count are on one basis; the filed count is the fallback.
  const rowShares = finite(close?.shares);
  const shares = rowShares > 0 ? rowShares : fundamentals?.sharesCheck === 'scale-mismatch' ? null : finite(fundamentals?.sharesOutstanding);
  if (!(shares > 0)) return { state: 'missing', reason: '검증된 주식 수가 없어(공시 표지 주식 수 미확인) 시가총액을 만들지 않습니다.' };
  const price = finite(close?.value);
  if (!(price > 0) || !isIsoDay(String(close?.date || ''))) return { state: 'missing', reason: '날짜가 확인된 종가가 아직 없어 계산하지 않습니다.' };
  const closeMs = Date.parse(`${close.date}T00:00:00Z`);
  if (!Number.isFinite(closeMs) || closeMs > nowMs || nowMs - closeMs > CONSENSUS_PRICE_MAX_AGE_DAYS * DAY_MS) return { state: 'missing', reason: `종가(${close.date})가 최근 ${CONSENSUS_PRICE_MAX_AGE_DAYS}일 안의 완료 종가가 아니라 지금 가격으로 계산하지 않습니다.` };
  return { state: 'ready', fcf, periodEnd: latest.periodEnd, label: fyLabel(latest.periodEnd), ocf, capex, shares, sharesObservedAt: (rowShares > 0 ? close?.sharesObservedAt : null) || fundamentals?.sharesObservedAt || null, sharesBasis: rowShares > 0 ? 'screener-row' : 'sec-cover', price, priceDate: close.date, marketValue: price * shares };
}

export { buildTrailingYearRead } from './trailing-year.js';

// The next report as 재무 공시 prints it: the one finder's date (earnings-schedule.js nextEarningsFor) with the US sessions
// to it, else the last reported date and "not yet scheduled". No date is projected from the last report (no "+91 days").
// The last report is the later of the consensus row's date and `reportDay` (YYYY-MM-DD, the caller's earnings brief), so
// a report the consensus row has not caught up with still counts, and a calendar date on or before it is not next.
const monthDay = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
export function buildEarningsSchedule({ symbol, calendar = null, consensus = null, nowMs = Date.now(), calendarState = null, reportDay = null } = {}) {
  const sym = String(symbol || '').trim().toUpperCase();
  if (!sym || /\.K[SQ]$/.test(sym)) return null;
  const today = dateInTimezone(nowMs, 'America/New_York');
  const usable = !!calendar && calendar.status !== 'operator-key-required';
  // The consensus day counts only when the calendar does not contradict it (consensus-read.js corroboratedReportDay).
  const lastReported = corroboratedReportDay(consensus, { calendar: usable ? calendar : null, briefDay: reportDay, symbol: sym, nowMs });
  const next = today ? nextEarningsFor(calendar, sym, { nowMs, reportDay: lastReported }) : null;
  const windowEnd = String(calendar?.upcomingWindow?.to || calendar?.weekEnd || '').slice(0, 10) || null;
  // Days the producer failed to read are listed; a missing date then is not "no report in the window".
  const gaps = Array.isArray(calendar?.upcomingGaps) ? calendar.upcomingGaps.length : 0;
  if (next) {
    const sessions = next.date === today ? 0 : countOpenSessionsBetween(today, next.date, 'US');
    const hour = SESSION_WORDS[next.session] || null;
    // The moment in the one earnings wording (US day and session, the Korean day when the session is known); "오늘" was
    // the US day, which in Korea is often yesterday.
    const moment = whenText(next);
    // The countdown is the one owner's (earnings-moment.js countdownText, Korean days), as 개요 prints it; `sessions` stays data.
    const countdown = countdownText(earningsMoment(next), nowMs);
    return { state: 'scheduled', date: next.date, hour, sessions, lastReported,
      text: `다음 실적 ${moment}${countdown ? `, ${countdown}` : ''}` };
  }
  // The report evening: the calendar's time passed, no result row and no brief yet. It is not "nothing scheduled".
  const awaiting = today ? awaitingEarningsFor(calendar, sym, { nowMs, reportDay: lastReported }) : null;
  if (awaiting) {
    // No next date: the passed one is `awaitingDate`, never an upcoming item.
    return { state: 'awaiting', date: null, awaitingDate: awaiting.date, hour: SESSION_WORDS[awaiting.session] || null, lastReported,
      text: awaitingText(awaiting) };
  }
  // v58.80 (first-users bundle 3): without the calendar the date is not "미확정" — the list is on its way or did not arrive.
  const pending = !calendar && (calendarState === 'loading' || calendarState === 'failed') ? calendarState : null;
  if (pending) return { state: pending, date: null, lastReported, windowEnd: null, text: `${lastReported ? `직전 발표 ${monthDay(lastReported)}, ` : ''}${pending === 'loading' ? '실적 일정 불러오는 중' : '실적 일정 받지 못함'}`, title: `${dataStateText(pending, '실적 일정 자료')}.` };
  return { state: usable ? 'unconfirmed' : 'unknown', date: null, lastReported, windowEnd,
    text: `${lastReported ? `직전 발표 ${monthDay(lastReported)}, ` : ''}다음 실적 일정 미확정`,
    title: usable && windowEnd ? `실적 일정 목록(${windowEnd}까지)에 아직 날짜가 없습니다${gaps ? `. 이번 수집에서 ${gaps}일치 일정을 받지 못해 그날 발표가 빠졌을 수 있습니다` : ''}. 지난 발표일로 날짜를 추정하지 않습니다.` : '실적 일정 자료를 받지 못했습니다.' };
}

// Reported adjusted EPS against the consensus that stood before each report (consensus-estimates `hist`, newest first in the
// artifact, oldest first here). Reference only: it never enters a score.
// `quarters` = the issuer's SEC quarters (parseQuarterHistory). A consensus month that matches an SEC quarter end
// takes that quarter's label (secQuarterLabel), so this card and the SEC cards name one quarter by one month;
// `sourceQuarter` keeps the source's own label. Two months landing on one SEC quarter keep their source labels.
export function buildSurpriseRead(consensus = null, { quarters = [] } = {}) {
  const parsed = String(consensus?.hist || '').split(';').map((part) => part.split(':'))
    .filter((cells) => /^\d{4}-\d{2}$/.test(cells[0] || '') && finite(cells[1]) != null && finite(cells[2]) != null)
    .map(([month, eps, est]) => ({ month, sec: secQuarterLabel(month, quarters), actual: finite(eps), estimate: finite(est) }));
  // A quarter whose filed net income carries a gain outside the business (quarter-read.js oneOffQuarters) is marked, and
  // the average surprise is taken without it: CRM's 2026-07 investment gain read as an EPS beat of +110.6%.
  const oneOff = new Map(oneOffQuarters(quarters).map((item) => [item.label, item]));
  const rows = parsed.map(({ month, sec, actual, estimate }) => {
    const quarter = sec && parsed.filter((row) => row.sec === sec).length === 1 ? sec : month;
    return { quarter, sourceQuarter: month, actual, estimate, surprise: surprisePct(actual, estimate), oneOff: (sec && oneOff.get(sec)) || null };
  }).reverse();
  if (!rows.length) return null;
  const beats = rows.filter((row) => row.actual > row.estimate).length;
  const misses = rows.filter((row) => row.actual < row.estimate).length;
  const surprises = rows.filter((row) => !row.oneOff).map((row) => row.surprise).filter((value) => value != null);
  const average = surprises.length ? surprises.reduce((a, b) => a + b, 0) / surprises.length : null;
  return { rows, beats, misses, average, oneOffCount: rows.filter((row) => row.oneOff).length, latest: rows.at(-1), asOf: String(consensus?.asOf || '').slice(0, 10) || null };
}

/** What a capital-return sum covers (buildMarginCashRead returnedBasis), for the cards that print it. */
export const RETURNED_LABEL = Object.freeze({ both: '자사주 매입과 배당 합', 'buybacks-only': '확인된 자사주 매입(배당 자료 없음)', 'dividends-only': '확인된 배당(자사주 매입 자료 없음)' });

// Gross → operating → net margin, net cash and the capital-return line from the latest year that carries the v58.75 columns.
// 'pending' = the issuer's record predates them; a column the filer does not tag is null (never zero).
// debtBasis: the issuer's sec-fiscal-history.json debtBasis ('lease-inclusive' when finance leases are in the debt figure).
// debtCurrent: 'included' / 'excluded' (the part due within a year, sec-fiscal-history.json debtCurrent), null when unknown.
export function buildMarginCashRead(history = [], { debtBasis = null, debtCurrent = null } = {}) {
  const rows = sorted(history);
  if (!rows.length) return { state: 'none' };
  const latest = rows.filter((year) => year.capitalChain).at(-1);
  if (!latest) return { state: 'pending' };
  const revenue = finite(latest.revenue);
  const ratio = (value) => (revenue > 0 && finite(value) != null ? finite(value) / revenue * 100 : null);
  // v59.45 (pipeline review P19-PERIOD-01 class): the prior column is the adjacent fiscal year only, not any earlier one.
  const before = rows.filter((year) => year.capitalChain && year.periodEnd < latest.periodEnd).at(-1) || null;
  const prior = before && isPriorAnnualPeriod(latest, before) ? before : null;
  const priorRevenue = finite(prior?.revenue);
  const priorRatio = (field) => (prior && priorRevenue > 0 && finite(prior[field]) != null ? finite(prior[field]) / priorRevenue * 100 : null);
  const ladder = [
    { id: 'gross', label: '매출총이익률', value: ratio(latest.grossProfit), prior: priorRatio('grossProfit') },
    { id: 'operating', label: '영업이익률', value: ratio(latest.operatingIncome), prior: priorRatio('operatingIncome') },
    { id: 'net', label: '순이익률', value: ratio(latest.netIncome), prior: priorRatio('netIncome') }
  ];
  const cash = finite(latest.cash);
  const sti = finite(latest.shortTermInvestments);
  const debt = finite(latest.longTermDebt);
  const liquid = cash != null ? cash + (sti ?? 0) : null;
  const ocf = finite(latest.operatingCashFlow), capex = finite(latest.capex);
  const fcf = ocf != null && capex != null ? ocf - capex : null;
  const buybacks = finite(latest.buybacks), dividends = finite(latest.dividends), sbc = finite(latest.shareBasedCompensation);
  // v59.45 (pipeline review P19-CASH-01): a column the filer does not tag is not a reported 0, so a sum with one side missing
  // is the sum of the confirmed items and says which (returnedBasis); net cash is liquid − long-term debt (debtBasis).
  const returned = buybacks != null || dividends != null ? (buybacks ?? 0) + (dividends ?? 0) : null;
  const returnedBasis = returned == null ? null : buybacks != null && dividends != null ? 'both' : buybacks != null ? 'buybacks-only' : 'dividends-only';
  return {
    state: 'ready', periodEnd: latest.periodEnd, label: fyLabel(latest.periodEnd), priorLabel: prior ? fyLabel(prior.periodEnd) : null, ladder,
    // NVDA FY2026 had no short-term investments collected after FY2025 reported $34.6B, so net
    // cash read $3.1B instead of ~10x that. When the prior year had them and this year's are missing, net cash is held.
    cash: liquid == null ? null : { cash, shortTermInvestments: sti, liquid, debt, net: debt != null && !(sti == null && finite(prior?.shortTermInvestments) > 0) ? liquid - debt : null, investmentsMissing: sti == null && finite(prior?.shortTermInvestments) > 0, debtBasis: debtBasis === 'lease-inclusive' ? debtBasis : 'long-term',
      debtCurrent: debtCurrent === 'included' || debtCurrent === 'excluded' ? debtCurrent : null },
    capital: { sbc, sbcRatio: ratio(sbc), buybacks, dividends, returned, returnedBasis, fcf, returnedShareOfFcf: returned != null && fcf > 0 ? returned / fcf * 100 : null }
  };
}

/** Share-based pay at or above this share of revenue (%) is read as a real cost beside the cash flow it is added back to. */
export const SBC_HEAVY_SHARE_PCT = 10;

/** The margin card's current reading: where operating and net margin part, and a heavy share-based pay. */
export function marginGapText(read) {
  const operating = read?.ladder?.find((step) => step.id === 'operating')?.value ?? null;
  const net = read?.ladder?.find((step) => step.id === 'net')?.value ?? null;
  const gap = operating != null && net != null
    ? (net > operating ? '순이익률이 영업이익률보다 높아 이자 수익·투자 이익 같은 영업 밖 이익이 있었던 해입니다.' : `영업이익률과 순이익률의 차이 ${(operating - net).toFixed(1)}%p는 이자·세금·영업 밖 손익입니다.`)
    : '세 단계 중 공시된 값만 표시했습니다.';
  const sbc = read?.capital?.sbcRatio;
  return `${gap}${sbc != null && sbc >= SBC_HEAVY_SHARE_PCT ? ` 주식보상이 매출의 ${SBC_HEAVY_SHARE_PCT}% 이상이라, 현금흐름에 더해지는 비현금 비용이지만 주식 수를 늘리는 실제 비용으로 함께 봅니다.` : ''}`;
}

// What the net-cash figure leaves out, from the debt concept the series was read on (cash.debtBasis, cash.debtCurrent): the
// part due within a year is named as missing only when the concept is a noncurrent line, and as included when it is a total.
export function netCashScopeNote(cash) {
  const lease = cash?.debtBasis === 'lease-inclusive';
  const debt = lease ? '금융리스를 더한 장기부채(리스 포함)' : '장기부채';
  const leases = lease ? '운용리스 부채' : '리스 부채';
  const head = '순현금은 현금성 자산(단기투자 포함 시 표기)에서 ';
  if (cash?.debtCurrent === 'excluded') return `${head}${debt} 중 1년 넘게 남은 몫만 뺀 값이며, 1년 안에 갚을 몫과 ${leases}는 빠져 있습니다.`;
  if (cash?.debtCurrent === 'included') return `${head}${debt}(1년 안에 갚을 몫 포함)를 뺀 값이며, ${leases}는 빠져 있습니다.`;
  return `${head}${debt}를 뺀 값이며, ${leases}는 빠져 있습니다.`;
}

// Same-theme companies by name (AIO themes: the smallest sub-themes holding this listing first, then the theme leaders),
// with the numbers a reader compares across a peer group. Only issuers with a SEC fiscal series; at most `max`.
// 매출 성장 and 순이익률 read the latest four quarters (trailing-year.js, the screener row's basis) when this company
// and at least PEER_TTM_MIN_SHARE of the group have them; otherwise the whole metric stays on each company's fiscal year.
// One ranking never mixes a four-quarter figure with a fiscal-year one: in a TTM metric a company without quarters is left out.
// `quartersFor(ticker)` returns the parsed quarter series (quarter-read.js parseQuarterHistory) or null.
export const PEER_TTM_MIN_SHARE = 0.7;
const PEER_TTM_METRICS = Object.freeze([['growth', 'revGrowth'], ['margin', 'margin']]);
function applyPeerBasis(rows) {
  const basis = {};
  for (const [id, field] of PEER_TTM_METRICS) {
    const withTtm = rows.filter((row) => row._ttm?.[`${field}Basis`] === FUNDAMENTAL_BASIS.ttm);
    const share = rows.length ? withTtm.length / rows.length : 0;
    const self = rows.find((row) => row.self);
    const ttm = self?._ttm?.[`${field}Basis`] === FUNDAMENTAL_BASIS.ttm && share >= PEER_TTM_MIN_SHARE;
    if (ttm) for (const row of rows) row[id] = row._ttm?.[`${field}Basis`] === FUNDAMENTAL_BASIS.ttm ? row._ttm[field] : null;
    const through = ttm ? withTtm.map((row) => row._ttm[`${field}Through`]).sort() : [];
    basis[id] = { basis: ttm ? FUNDAMENTAL_BASIS.ttm : FUNDAMENTAL_BASIS.fy, withTtm: withTtm.length, n: rows.length,
      ...(ttm ? { throughFrom: through[0], throughTo: through.at(-1), leftOut: rows.filter((row) => row[id] == null).map((row) => row.sym) } : {}) };
    // Each row's own four-quarter end for a metric the table reads on that basis (the table's period column names it).
    if (ttm) for (const row of rows) if (row[id] != null) row.trailingThrough ||= row._ttm[`${field}Through`];
  }
  for (const row of rows) { row.trailingThrough ||= null; delete row._ttm; }
  return basis;
}
export function buildThemePeers({ symbol, themes = [], rows = [], seriesFor = () => null, consensusFor = () => null, quartersFor = () => null, max = 8, now = Date.now() } = {}) {
  const sym = String(symbol || '').toUpperCase();
  const norm = (value) => String(value || '').toUpperCase();
  const subs = [];
  let theme = null;
  for (const item of Array.isArray(themes) ? themes : []) {
    for (const sub of item?.subThemes || []) if ((sub.tickers || []).some((ticker) => norm(ticker) === sym)) { subs.push(sub); theme ||= item; }
    if (!theme && (item?.leaders || []).some((ticker) => norm(ticker) === sym)) theme = item;
  }
  if (!theme) return null;
  subs.sort((a, b) => (a.tickers || []).length - (b.tickers || []).length);
  const ordered = [...new Set([...subs.flatMap((sub) => (sub.tickers || []).map(norm)), ...(theme.leaders || []).map(norm)])].filter((ticker) => ticker !== sym);
  const byRow = new Map((Array.isArray(rows) ? rows : []).map((row) => [norm(row?.sym), row]));
  const line = (ticker, self = false) => {
    const metrics = fiscalMetricsOf(seriesFor(ticker));
    if (!metrics) return null;
    const row = byRow.get(ticker) || null;
    // Boundary contract: the peer comparison reads PER and the 3-month return through the screener readiness contract.
    const pe = readRowNumber(row, 'pe', 'calculation');
    const fwdPe = consensusView(row, consensusFor(ticker), { now })?.fwdPe ?? null;
    const quarters = quartersFor(ticker);
    const ttm = Array.isArray(quarters) && quarters.length ? trailingRowFundamentals(quarters, { observedAt: metrics.periodEnd }) : null;
    // PSR places a loss-making company among its peers where PER cannot (the 종목 시총 line's own value).
    const ps = priceToSalesView(row, quarters, { nowMs: now })?.ps ?? null;
    return { sym: ticker, name: row?.name || ticker, self, periodEnd: metrics.periodEnd, growth: metrics.growth, margin: metrics.margin, roe: metrics.roe, pe: pe != null && pe > 0 ? pe : null,
      fcfMargin: metrics.fcfMargin, fwdPe: fwdPe != null && fwdPe > 0 ? fwdPe : null, ps, ret3m: readRowNumber(row, 'ret3m', 'calculation'), _ttm: ttm };
  };
  const own = line(sym, true);
  if (!own) return null;
  const peers = [];
  for (const ticker of ordered) { if (peers.length >= max) break; const item = line(ticker); if (item) peers.push(item); }
  if (peers.length < 3) return null;
  const all = [own, ...peers];
  const basis = applyPeerBasis(all);
  return { themeId: theme.id, themeName: theme.nameKr || theme.name || theme.id, subNames: [...new Set(subs.map((sub) => sub.name))], rows: all, basis };
}
