// 포트폴리오 ① 지금 구성과 S&P 500 — the shared trend chart over the last year, drawn on entry from the
// screener's published closes (src/domain/portfolio/benchmark-trend.js) and the close history's session dates. It
// replaces js/aio-ui.js updateBenchmarkChart, which asked Yahoo for every holding and drew only after 새로고침.
import { BENCHMARK_WINDOWS, buildBenchmarkTrend } from '../../domain/portfolio/benchmark-trend.js';
import { fxReturnInto } from '../../domain/portfolio/attribution.js';
import { holdingListingKey } from '../../domain/portfolio/fx.js';
import { readRowNumber } from '../../data/contracts/screener.js';
import { buildCloseSeries, closeMoveBetween, sessionPointBack } from '../../domain/market/session/close-series.js';
import { signedText } from '../../domain/shared/number.js';
import { createTrendChart } from './trend-chart.js';
import { renderDataState } from './data-state.js';
import { artifactFreshnessBadge, freshnessBadge } from './freshness-badge.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { el } from './dom.js';

const signed = (value, unit = '%') => signedText(value, 1, unit);

/** The model for the section from the page's surface and the symbol → screener row map. */
export function portfolioValueTrend({ surface, rowOf, history = [] } = {}) {
  if (surface?.currencyState === 'mixed-without-conversion') return { available: false, reason: surface.baseChoiceConverts ? 'currency-base' : 'currency' };
  const spy = rowOf('SPY');
  const asOf = spy?.factorSessionDate || null;
  const spx = asOf ? buildCloseSeries(history, 'spx', { through: asOf }) : [];
  const dateOf = (sessions) => (spx.length ? sessionPointBack(spx, sessions, 'US')?.date || null : null);
  const rows = (surface?.rows || []).map((row) => ({ symbol: holdingListingKey(row), value: row.value, convertedFrom: row.convertedFrom || null }));
  // A holding converted into the base currency carries the USD/KRW close move over the same window as its return.
  const convertedFrom = new Map(rows.filter((row) => row.convertedFrom).map((row) => [row.symbol, row.convertedFrom]));
  const sessionsOf = new Map(BENCHMARK_WINDOWS.map((span) => [span.key, span.sessions]));
  // The currency leg spans the same two sessions as the price leg (the window's start session and the basis close).
  // A USD/KRW close missing on either date leaves that span without a currency move: the converted figure is withheld
  // and the holding is not covered, never a move from other dates (11/11→11/12 FX beside 11/12→11/13 prices read +21%).
  const fxMoves = new Map();
  const usdkrwPct = (key) => {
    if (!fxMoves.has(key)) {
      const from = asOf && spx.length ? dateOf(sessionsOf.get(key)) : null;
      const move = from ? closeMoveBetween(history, 'usdkrw', from, asOf, { exactTo: true }) : null;
      fxMoves.set(key, move && move.fromDate === from ? move.pct : null);
    }
    return fxMoves.get(key);
  };
  const fxReturnOf = (symbol, key) => {
    const from = convertedFrom.get(symbol);
    if (!from) return 0;
    const fx = fxReturnInto(from, surface?.baseCurrency, usdkrwPct(key));
    return fx == null ? null : fx * 100;
  };
  // SPY is priced in dollars: in a book counted in another currency the index carries the same currency move.
  const bookUnit = String(surface?.baseCurrency || surface?.valuationCurrency || '').toUpperCase();
  const indexFx = !!bookUnit && bookUnit !== 'USD';
  const indexFxReturnOf = (key) => {
    if (!indexFx) return 0;
    const fx = fxReturnInto('USD', bookUnit, usdkrwPct(key));
    return fx == null ? null : fx * 100;
  };
  // A holding's returns end on its own row's close. One that ends on another date than the index (a row the feed left
  // behind, or a market that was shut that day) is not on the same span: it is left out and named, never drawn at asOf.
  const offDate = new Map();
  const onIndexDate = (symbol) => {
    // A row with no close date is not known to be on the index date either: it is left out and named like an off-date row.
    const date = rowOf(symbol)?.factorSessionDate || null;
    if (date ? date === asOf : !asOf) return true;
    offDate.set(symbol, date);
    return false;
  };
  const model = buildBenchmarkTrend({
    holdings: rows,
    returnOf: (symbol, key) => (onIndexDate(symbol) ? readRowNumber(rowOf(symbol), key, 'calculation') : null),
    indexReturnOf: (key) => readRowNumber(spy, key, 'calculation'),
    dateOf: spx.length ? dateOf : null,
    asOf: spx.length ? asOf : null,
    fxReturnOf,
    indexFxReturnOf
  });
  const needsFx = indexFx || convertedFrom.size > 0;
  const fxAsOf = needsFx && asOf ? buildCloseSeries(history, 'usdkrw', { through: asOf }).at(-1)?.date || null : null;
  const fxBehind = needsFx && !!asOf && fxAsOf !== asOf;
  if (!model.available) return fxBehind && model.reason === 'coverage' ? { available: false, reason: 'fx-date', asOf, fxAsOf } : model.reason === 'coverage' && offDate.size ? { ...model, reason: 'session-date', asOf, offDate: [...offDate] } : model;
  return { ...model, offDate: [...offDate].filter(([symbol]) => model.missing.includes(symbol)), fxIncluded: [...convertedFrom.keys()].some((symbol) => !model.missing.includes(symbol)), indexFxIncluded: indexFx, fxBehind, fxAsOf };
}

const offDateText = (pairs) => `${pairs.slice(0, 3).map(([symbol, date]) => `${symbol}(${date ? shortDate(date) : '날짜 미확인'})`).join(', ')}${pairs.length > 3 ? ` 외 ${pairs.length - 3}종목` : ''}`;
const HOLD_TEXT = Object.freeze({
  coverage: '보유 평가액의 80% 이상이 1일 이상의 가격 기록을 갖추지 못해 비교를 보류합니다.'
});

export function renderPortfolioValueTrend({ documentRef: doc, root, surface, rowOf }) {
  const host = doc?.getElementById('pf-value-trend');
  if (!host) return null;
  host.dataset.aioPortfolioChartRenderer = 'native';
  const body = host.querySelector('[data-pf-trend-body]');
  const badgeSlot = host.querySelector('[data-pf-trend-badge]');
  if (!body) return null;
  const model = portfolioValueTrend({ surface, rowOf, history: root?._aioHistory || [] });
  if (badgeSlot) badgeSlot.replaceChildren();
  if (!model.available) {
    // No chart from this book: the width observer must not draw the previous one (the example preview's) again.
    body.__pfTrendArgs = null;
    // A book that waits for its base currency draws nothing here: the hero's currency note says it once, with the control.
    if (model.reason === 'empty' || model.reason === 'currency' || model.reason === 'currency-base') { host.hidden = true; return model; }
    host.hidden = false;
    if (model.reason === 'session-date') renderDataState(body, { state: 'empty', text: `${offDateText(model.offDate)}의 종가가 S&P 500 기준일(${shortDate(model.asOf)})과 달라 같은 기간으로 비교하지 못했습니다.` });
    else if (model.reason === 'fx-date') renderDataState(body, { state: 'empty', text: `원/달러 ${model.asOf} 종가가 아직 없어(마지막 ${model.fxAsOf || '없음'}) 환율을 포함한 비교를 보류합니다.` });
    else if (model.reason === 'loading') renderDataState(body, { state: 'loading', lines: 4, timeoutText: '종가 기록을 받지 못해 비교를 그리지 못했습니다.' });
    else renderDataState(body, { state: 'empty', text: HOLD_TEXT[model.reason] || HOLD_TEXT.coverage });
    return model;
  }
  host.hidden = false;
  body.removeAttribute('aria-busy');
  const badge = artifactFreshnessBadge(doc, 'screener.json') || freshnessBadge(doc, { state: 'unknown', basisSession: { US: model.asOf } });
  if (badge && badgeSlot) badgeSlot.append(badge);
  // Each figure stays with its label when the line wraps on a phone.
  const lead = el(doc, 'p', null, 'pf-trend-lead');
  const gap = el(doc, 'b', signed(model.gapPp, '%p'), Number(model.gapPp.toFixed(1)) > 0 ? 'is-up' : Number(model.gapPp.toFixed(1)) < 0 ? 'is-down' : '');
  const gapPart = el(doc, 'span', '차이 ', 'pf-trend-part');
  gapPart.append(gap);
  lead.append(el(doc, 'span', `${model.window}, 지금 구성 ${signed(model.bookPct)}`, 'pf-trend-part'), ' · ', el(doc, 'span', `S&P 500 ${signed(model.indexPct)}`, 'pf-trend-part'), ' · ', gapPart);
  const chart = createTrendChart(doc, {
    series: model.points.map((point) => ({ date: point.date, value: point.bookPct })),
    guide: { label: 'S&P 500', series: model.points.map((point) => ({ date: point.date, value: point.indexPct })) },
    refLines: [0], label: `지금 구성과 S&P 500, 최근 ${model.window} 수익률`, width: body.clientWidth || undefined,
    format: (value) => signed(value)
  });
  const parts = [lead, chart];
  const notes = [`${model.points.slice(0, -1).map((point) => point.label).join('·')} 전 수정 종가(배당 포함)를 이은 선, 지금 비중을 그대로 들고 있었다고 본 값이라 계좌 수익률과 다릅니다. 차이는 반올림 전 수익률로 계산합니다.${model.fxIncluded ? ' 기준 통화와 다른 종목은 원/달러 종가 변화를 더한 환율 포함 수익률입니다.' : ''}${model.indexFxIncluded ? ' S&P 500도 같은 원/달러 변화를 더해 계좌 통화로 맞췄습니다.' : ''}`];
  const dated = new Set(model.offDate.map(([symbol]) => symbol));
  const short = model.missing.filter((symbol) => !dated.has(symbol));
  if (dated.size) notes.unshift(`종가 날짜가 ${shortDate(model.asOf)}와 다른 ${offDateText(model.offDate)} 제외.`);
  if (short.length) notes.unshift(`${model.fxBehind ? `원/달러 ${model.asOf} 종가가 없어 환산하지 못했거나 ` : ''}가격 기록이 ${model.window}에 못 미치는 ${short.slice(0, 3).join(', ')}${short.length > 3 ? ` 외 ${short.length - 3}종목` : ''} 제외(제외 합계 평가액의 ${Math.max(1, Math.round((1 - model.coveredShare) * 100))}%).`);
  parts.push(el(doc, 'p', notes.join(' '), 'pf-trend-note'));
  body.replaceChildren(...parts);
  // The chart is drawn at the body's width (labels keep their size); a width change of more than 40px draws it again.
  body.__pfTrendArgs = { documentRef: doc, root, surface, rowOf };
  body.__pfTrendWidth = body.clientWidth;
  const View = doc.defaultView?.ResizeObserver;
  if (View && !body.__pfTrendObserver) {
    body.__pfTrendObserver = new View(() => {
      if (body.clientWidth > 0 && Math.abs(body.clientWidth - (body.__pfTrendWidth || 0)) > 40 && body.__pfTrendArgs) renderPortfolioValueTrend(body.__pfTrendArgs);
    });
    body.__pfTrendObserver.observe(body);
  }
  return model;
}
