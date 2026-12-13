// Visuals under an AI answer, drawn by the app from the same data the screens use — completed daily bars
// (chart-analysis), issuer filings (fiscal history) — never from numbers the model wrote. The unified AI panel is the
// only AI entry point and had no visual at all; the sparkline/diagram code lived on the retired
// per-page chat path. Each figure states its basis date; a figure whose data is missing is not drawn.
import { escapeHtml as esc } from '../html.js';
import { analyzeChart } from '../../domain/technical/chart-analysis.js';
import { loadCompletedDailyBars } from '../../data/daily-chart-bars.js';
import { chartSubjectOf } from '../../domain/technical/chart-subject.js';
import { requestFiscalHistory } from './fiscal-read.js';
import { parseFiscalHistory } from '../../domain/fundamental/fiscal-read.js';
import { crossroadsForRoot } from './scenario-nav.js';
import { themePlaybookForRoot } from './theme-playbook.js';
import { readMarketRegime } from '../../data/selectors/interpretation.js';
import { CHOICES } from '../../domain/scenarios/macro-crossroads.js';
import { scenarioLead } from '../../domain/market/regime/scenario-lead.js';
import { CHOICE_WORDS } from '../../domain/content/choice-words.js';
import { THEME_STATES } from '../../domain/scenarios/analogs.js';
import { WIND_LABELS } from '../../domain/scenarios/exposures.js';
import { signedText, usdKoreanText, finiteNumber as finite } from '../../domain/shared/number.js';
import { chooseAnswerVisuals } from '../../ai/response/answer-visual-choice.js';
import { shapeVisuals } from '../../domain/ai/answer-shapes.js';
import { isIsoDay } from '../../domain/shared/session-date.js';
import { unfiledReportMark } from '../../domain/entity/company-overview.js';
import { latestReportDay } from '../../domain/entity/stock-report-tie.js';
import { EVENT_BRIEFS } from '../../data/artifact-registry.js';

export { chooseAnswerVisuals };

const isKr = (symbol) => /\.(KS|KQ)$/i.test(String(symbol || ''));
const signed = (value, digits = 1) => signedText(value, digits, '%');
const price = (value, kr) => (kr ? Math.round(value).toLocaleString('en-US') : value >= 1000 ? value.toFixed(0) : value.toFixed(2));

function frame(doc, title, caption) {
  const figure = doc.createElement('figure');
  figure.className = 'aio-answer-visual';
  const head = doc.createElement('div');
  head.textContent = title;
  head.className = 'aav-head';
  const body = doc.createElement('div');
  const note = doc.createElement('figcaption');
  note.textContent = caption;
  note.className = 'aav-caption';
  figure.append(head, body, note);
  return { figure, body };
}

function polyline(values, x, y) {
  let path = '';
  values.forEach((value, index) => {
    if (value == null) return;
    path += `${path && values[index - 1] != null ? 'L' : 'M'}${x(index).toFixed(1)},${y(value).toFixed(1)} `;
  });
  return path.trim();
}

function axisLabels(min, max, y, width, fmt) {
  return [max, (max + min) / 2, min].map((value) => `<line x1="60" x2="${width - 6}" y1="${y(value).toFixed(1)}" y2="${y(value).toFixed(1)}" stroke="var(--chart-grid)"/><text x="56" y="${(y(value) + 4).toFixed(1)}" text-anchor="end" font-size="13" fill="var(--color-text-secondary)">${esc(fmt(value))}</text>`).join('');
}

// The screens' one daily-bar loader (the shared request per symbol and range, the settled closes and the Korean
// fallback series), so an answer's figure draws the bars the chart screen draws.
async function loadBars(root, symbol, range) {
  return (await loadCompletedDailyBars(root, symbol, { range }).catch(() => ({ bars: [] }))).bars || [];
}

// Close, 50-day and 200-day lines over the last ~6 months, with the 52-week high and the chart state.
export async function buildPriceVisual({ documentRef: doc, root, symbol }) {
  const bars = await loadBars(root, symbol, '2y');
  // Read as what the symbol is (an index, rate or fund has no company setup words), like the chart screen.
  const analysis = analyzeChart(bars, { subject: chartSubjectOf(symbol) });
  if (!analysis.available) return null;
  const span = Math.min(126, analysis.bars.length);
  const start = analysis.bars.length - span;
  const closes = analysis.bars.slice(start).map((bar) => bar.close);
  const ma50 = analysis.lines.sma50.slice(start);
  const ma200 = analysis.lines.sma200.slice(start);
  const all = [...closes, ...ma50, ...ma200].filter((value) => finite(value) != null);
  const min = Math.min(...all), max = Math.max(...all);
  const W = 400, H = 190, top = 10, bottom = 26;
  const x = (i) => 62 + (i / (span - 1)) * (W - 68);
  const y = (v) => top + (1 - (v - min) / ((max - min) || 1)) * (H - top - bottom);
  const kr = isKr(symbol);
  const ma50Last = finite(ma50[ma50.length - 1]), ma200Last = finite(ma200[ma200.length - 1]);
  const last = analysis.last.close;
  const svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(symbol)} 최근 ${span}거래일 종가와 이동평균" class="aav-plot">` +
    axisLabels(min, max, y, W, (v) => price(v, kr)) +
    `<path d="${polyline(ma200, x, y)}" fill="none" stroke="var(--chart-3)" stroke-width="1.4" stroke-dasharray="2 3"/>` +
    `<path d="${polyline(ma50, x, y)}" fill="none" stroke="var(--chart-5)" stroke-width="1.4" stroke-dasharray="6 3"/>` +
    `<path d="${polyline(closes, x, y)}" fill="none" stroke="var(--chart-1)" stroke-width="1.8"/>` +
    `<circle cx="${x(span - 1).toFixed(1)}" cy="${y(last).toFixed(1)}" r="3" fill="var(--chart-1)"/>` +
    `<text x="62" y="${H - 6}" font-size="13" fill="var(--color-text-secondary)">${esc(analysis.bars[start].time)}</text>` +
    `<text x="${W - 6}" y="${H - 6}" text-anchor="end" font-size="13" fill="var(--color-text-secondary)">${esc(analysis.asOf)}</text>` +
    `</svg>`;
  const legend = `<div class="aav-legend"><span><svg width="18" height="6" aria-hidden="true" class="aav-legend-line"><line x1="0" x2="18" y1="3" y2="3" stroke="var(--chart-1)" stroke-width="2"/></svg>종가</span><span><svg width="18" height="6" aria-hidden="true" class="aav-legend-line"><line x1="0" x2="18" y1="3" y2="3" stroke="var(--chart-5)" stroke-width="2" stroke-dasharray=\"6 3\"/></svg>50일선</span><span><svg width="18" height="6" aria-hidden="true" class="aav-legend-line"><line x1="0" x2="18" y1="3" y2="3" stroke="var(--chart-3)" stroke-width="2" stroke-dasharray=\"2 3\"/></svg>200일선</span></div>`;
  const facts = [
    `${analysis.asOf} 종가 ${price(last, kr)}`,
    ma50Last ? `50일선 대비 ${signed((last / ma50Last - 1) * 100)}` : null,
    ma200Last ? `200일선 대비 ${signed((last / ma200Last - 1) * 100)}` : null,
    `${analysis.rangeLabel} 장중 고점 대비 ${signed(analysis.fromHigh)}`,
    `차트 상태: ${analysis.stateLabel}`
  ].filter(Boolean).join(', ');
  const { figure, body } = frame(doc, `${symbol} 최근 ${span}거래일 가격 흐름`, `${facts}. 완료된 일봉 기준이며 장중 봉은 제외했습니다.${analysis.flip ? ` 상태가 바뀌는 조건: ${analysis.flip}.` : ''}`);
  body.innerHTML = svg + legend;
  return figure;
}

// Quarterly revenue bars with the net margin of each quarter (8 quarters), or annual bars when quarters are missing.
export async function buildFundamentalsVisual({ documentRef: doc, root, symbol }) {
  if (!root._aioSecFiscalHistory) await new Promise((resolve) => { requestFiscalHistory(root, resolve); setTimeout(resolve, 6000); });
  const quarterText = root._aioSecQuarterHistory?.[symbol];
  let rows = [];
  let unit = '분기';
  if (typeof quarterText === 'string') {
    // Number('') is 0, so a quarter with no reported net income drew "순이익률 0%" exactly
    // like a real break-even quarter. An empty cell is missing, not zero.
    const cell = (value) => (value == null || String(value).trim() === '' ? null : finite(Number(value)));
    rows = quarterText.split(';').map((part) => part.split(':')).filter((cells) => isIsoDay(cells[0] || ''))
      .map(([periodEnd, revenue, netIncome]) => ({ periodEnd, revenue: cell(revenue), netIncome: cell(netIncome) }));
  }
  if (rows.filter((row) => row.revenue != null).length < 4) {
    const annual = root._aioSecFiscalHistory?.[symbol];
    rows = (typeof annual === 'string' ? parseFiscalHistory(annual) : []).map((row) => ({ periodEnd: row.periodEnd, revenue: row.revenue != null ? row.revenue / 1e6 : null, netIncome: row.netIncome != null ? row.netIncome / 1e6 : null }));
    unit = '회계연도';
  }
  rows = rows.filter((row) => row.revenue != null && row.revenue > 0).slice(-8);
  if (rows.length < 3) return null;
  const W = 400, H = 236, top = 20, bottom = 54;
  const maxRev = Math.max(...rows.map((row) => row.revenue));
  const slot = (W - 66) / rows.length;
  const barW = Math.min(36, slot * 0.55);
  const y = (v) => top + (1 - v / maxRev) * (H - top - bottom);
  const money = (millions) => usdKoreanText(millions * 1e6); // first-users F33
  let bars = '';
  rows.forEach((row, i) => {
    const cx = 60 + slot * i + slot / 2;
    const margin = row.netIncome != null ? row.netIncome / row.revenue * 100 : null;
    bars += `<rect x="${(cx - barW / 2).toFixed(1)}" y="${y(row.revenue).toFixed(1)}" width="${barW.toFixed(1)}" height="${(H - bottom - y(row.revenue)).toFixed(1)}" fill="var(--chart-2)" rx="2"/>`;
    bars += `<text x="${cx.toFixed(1)}" y="${(y(row.revenue) - 4).toFixed(1)}" text-anchor="middle" font-size="13" fill="var(--color-text-secondary)">${esc(money(row.revenue))}</text>`;
    bars += `<text x="${cx.toFixed(1)}" y="${(H - bottom + 17).toFixed(1)}" text-anchor="middle" font-size="13" fill="var(--color-text-secondary)">${esc(row.periodEnd.slice(2, 7).replace('-', '.'))}</text>`;
    if (margin != null) bars += `<text x="${cx.toFixed(1)}" y="${(H - bottom + 36).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="700" fill="${margin >= 0 ? 'var(--chart-4)' : 'var(--chart-8)'}">${esc(margin.toFixed(0))}%</text>`;
  });
  const first = rows[0], last = rows[rows.length - 1];
  const growth = (last.revenue / first.revenue - 1) * 100;
  // A report after the last filed period (재무 한눈에's mark, the same owner) is not in these bars.
  const unfiled = unfiledReportMark(latestReportDay(root?.[EVENT_BRIEFS.key] || null, symbol), last.periodEnd);
  const svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(symbol)} ${unit}별 매출과 순이익률" class="aav-plot"><line x1="60" x2="${W - 6}" y1="${H - bottom}" y2="${H - bottom}" stroke="var(--chart-axis)"/>${bars}</svg>`;
  const { figure, body } = frame(doc, `${symbol} ${unit}별 매출과 순이익률`,
    `막대는 매출(미국 달러), 기간 아래 숫자는 그 기간의 순이익률입니다. ${first.periodEnd} → ${last.periodEnd} 매출 ${signed(growth, 0)}. 공시 기준이며 마지막 기간 종료일은 ${last.periodEnd}입니다.${unfiled ? ` ${unfiled}.` : ''}`);
  body.innerHTML = svg;
  return figure;
}

// Up to three companies rebased to 100 over the last 63 completed sessions: 64 closes, so the last value is the same
// 63-session return the screens call 3개월 (a 63-close window measured 62 sessions and disagreed with the table beside it).
const RELATIVE_CLOSES = 64;
export async function buildRelativeVisual({ documentRef: doc, root, symbols }) {
  const series = (await Promise.all(symbols.slice(0, 3).map(async (symbol) => ({ symbol, bars: (await loadBars(root, symbol, '6mo')).slice(-RELATIVE_CLOSES) }))))
    .filter((item) => item.bars.length >= 20);
  if (series.length < 2) return null;
  // The lines were aligned by position, so two series ending on different sessions
  // (a holiday in one market) put 7/1 and 7/2 on the same x and the caption named only the first line's dates. The
  // lines now share the completed sessions every series has, each rebased on the same first common date.
  const dayOf = (bar) => String(bar.time ?? '').slice(0, 10);
  const common = series.map((item) => new Set(item.bars.map(dayOf))).reduce((acc, set) => new Set([...acc].filter((day) => set.has(day))));
  const days = [...common].sort().slice(-RELATIVE_CLOSES);
  const span = days.length;
  if (span < 20) return null;
  const lines = series.map((item) => {
    const byDay = new Map(item.bars.map((bar) => [dayOf(bar), bar.close]));
    const closes = days.map((day) => byDay.get(day));
    return { ...item, values: closes.map((close) => close / closes[0] * 100), from: days[0], to: days[span - 1] };
  });
  const all = lines.flatMap((line) => line.values);
  const min = Math.min(...all, 100), max = Math.max(...all, 100);
  const W = 400, H = 190, top = 10, bottom = 26;
  const x = (i) => 62 + (i / (span - 1)) * (W - 68);
  const y = (v) => top + (1 - (v - min) / ((max - min) || 1)) * (H - top - bottom);
  const colors = ['var(--chart-1)', 'var(--chart-4)', 'var(--chart-8)']; // legend swatches: .aav-swatch, --1, --2 in the same order (ai-answer-visuals.css)
  const svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(lines.map((line) => line.symbol).join(', '))} 상대 수익률" class="aav-plot">` +
    axisLabels(min, max, y, W, (v) => v.toFixed(0)) +
    lines.map((line, i) => `<path d="${polyline(line.values, x, y)}" fill="none" stroke="${colors[i]}" stroke-width="1.8"${i === 2 ? ' stroke-dasharray="5 3"' : ''}/>`).join('') +
    `<text x="62" y="${H - 6}" font-size="13" fill="var(--color-text-secondary)">${esc(lines[0].from)}</text><text x="${W - 6}" y="${H - 6}" text-anchor="end" font-size="13" fill="var(--color-text-secondary)">${esc(lines[0].to)}</text></svg>`;
  const legend = `<div class="aav-legend">${lines.map((line, i) => `<span><span class="aav-swatch${i ? ` aav-swatch--${i}` : ''}"></span>${esc(line.symbol)} ${esc(signed(line.values[line.values.length - 1] - 100))}</span>`).join('')}</div>`;
  const { figure, body } = frame(doc, `최근 ${span - 1}거래일 상대 수익률 (시작일 = 100)`,
    `${lines[0].from}~${lines[0].to} 완료된 일봉 종가 기준입니다. 끝 날짜가 본문 수치의 기준일과 다르면 값도 다릅니다. 통화·시장이 다르면 각 시장의 현지 가격으로 계산했습니다.`);
  body.innerHTML = svg + legend;
  return figure;
}

// The same branches the 거시 screen draws — met-condition dots, market-price side, the favoured choice.
async function buildCrossroadsVisual({ documentRef: doc, root }) {
  const model = crossroadsForRoot(root, { regime: readMarketRegime(root) });
  if (!model?.available || model.held) return null;
  const tone = { same: '이 시나리오 쪽', against: '반대쪽', neutral: '중립', unknown: '보류' };
  // First-users run-6 (MERGED #2): a tie is every tied branch, labelled (동률), never one of them as (중심) — the one
  // reading of "which branch leads" is scenarioLead (domain/market/regime/scenario-lead.js).
  const lead = scenarioLead(model);
  const top = new Set(lead.ids || []);
  const tie = lead.state === 'tie';
  const label = (item) => (top.has(item.id) ? (tie ? ' (동률)' : ' (중심)') : !tie && item.id === model.altId ? ' (대안)' : '');
  const rows = [...model.items].sort((a, b) => top.has(b.id) - top.has(a.id) || (!tie && (b.id === model.altId) - (a.id === model.altId)) || b.met / b.total - a.met / a.total).slice(0, 6);
  const dots = (item) => Array.from({ length: item.total }, (_, i) => `<span class="aav-dot${i < item.met ? ' is-met' : ''}"></span>`).join('');
  const { figure, body } = frame(doc, `향후 시나리오 — 조건 충족, 시장 가격, 그 시나리오에서 ${CHOICE_WORDS.favored}`,
    `${model.asOf || ''} 관측 기준, 확률이 아니라 맞는 조건 수와 시장 가격 방향입니다.${model.nextEvent ? ` 다음 발표 ${esc(model.nextEvent.when || model.nextEvent.date)} ${esc(model.nextEvent.name)}.` : ''}`);
  body.innerHTML = `<table class="aav-table">${rows.map((item) => `<tr${top.has(item.id) ? ' class="aav-lead"' : ''}><td class="aav-title">${esc(item.title.split(' — ')[0])}${label(item)}</td><td class="aav-dots" aria-label="조건 ${item.met}/${item.total}">${dots(item)}<span class="aav-count">${item.met}/${item.total}</span></td><td class="aav-tone">${esc(tone[item.pricing.tone] || '보류')}</td><td class="aav-favored">${esc(item.favored.map((key) => CHOICES[key].split(' (')[0]).join(', '))}</td></tr>`).join('')}</table>`;
  return figure;
}

// Every theme's stage (long trend × 1 month) and its macro wind, as four short lists.
async function buildThemesVisual({ documentRef: doc, root }) {
  const store = root?.AIO?.store || { getState: () => ({ screener: { rows: root?.AIO_ARCH?.getScreenerRows?.() || [] } }) }; // Perf: shared row snapshot, not a whole-slice clone
  const { playbook } = themePlaybookForRoot(root, store);
  if (!playbook?.available) return null;
  const pct = (value) => `${signedText(value, 1)}%`;
  // Each market's own close (the 테마 tool's dates): the US stages end on the US close, the Korean ones on the KRX close.
  const byMarket = playbook.asOfByMarket || {};
  const closes = [['US', '미국'], ['KR', '한국']].filter(([id]) => byMarket[id]).map(([id, word]) => `${word} ${esc(byMarket[id])}`).join(' · ') || esc(playbook.asOf || '');
  const { figure, body } = frame(doc, '테마 단계와 매크로 영향 (모든 테마, 같은 규칙)',
    `${closes} 확정 종가, 긴 추세(미국 6개월, 한국 3개월)와 1개월 움직임, 색은 중심 시나리오 기준 수혜(초록)·부담(빨강).`);
  body.innerHTML = `<div class="aav-stages">${Object.keys(THEME_STATES).map((stage) => {
    // US first, Korea after it (labelled 한국), each by its 1-month move.
    const list = playbook.themes.filter((row) => row.state === stage).sort((a, b) => (a.market === 'KR') - (b.market === 'KR') || b.ret1m - a.ret1m);
    return `<div><div class="aav-stage-head">${esc(THEME_STATES[stage].split(' (')[0])}, ${list.length}</div>${list.slice(0, 6).map((row) => `<div class="aav-stage-row aav-wind--${row.wind.lead}" title="${esc(WIND_LABELS[row.wind.lead])}">${row.market === 'KR' ? '한국' : '미국'} ${esc(row.label)} ${pct(row.ret1m)}</div>`).join('')}${list.length > 6 ? `<div class="aav-stage-more">외 ${list.length - 6}개</div>` : ''}</div>`;
  }).join('')}</div>`;
  return figure;
}

const BUILDERS = { price: buildPriceVisual, fundamentals: buildFundamentalsVisual, relative: buildRelativeVisual, crossroads: buildCrossroadsVisual, themes: buildThemesVisual };

// With the answer's shape (answer-shapes.js) at most one figure is drawn, the first chosen one that fits the shape.
const picksFor = ({ query = '', mode = 'analysis', canonical = [], tickers = [], shape = null } = {}) => { const picks = chooseAnswerVisuals({ query, mode, canonical, tickers }); return shape ? shapeVisuals(picks, shape) : picks; };

export async function renderAnswerVisuals({ documentRef: doc = globalThis.document, root = globalThis, container, query = '', mode = 'analysis', canonical = [], tickers = [], shape = null, isCurrent = () => true } = {}) {
  if (!doc || !container) return [];
  const picks = picksFor({ query, mode, canonical, tickers, shape });
  const drawn = [];
  for (const pick of picks) {
    let figure = null;
    try { figure = await BUILDERS[pick.kind]({ documentRef: doc, root, symbol: pick.symbols[0], symbols: pick.symbols }); } catch (_) { figure = null; }
    if (!figure || !isCurrent()) continue;
    figure.dataset.visual = pick.kind;
    container.appendChild(figure);
    drawn.push(pick.kind);
  }
  return drawn;
}

// The unified panel's mount — a host above the source badge, kept only when a figure was drawn.
export async function attachAnswerVisuals({ documentRef: doc = globalThis.document, parent, before = null, scroller = null, ...rest } = {}) {
  // An answer that holds a screen gets the 스크리너 조건 card (the one path that makes screener conditions).
  if (doc && parent) import('./screener-ai-conditions.js').then(({ attachScreenerConditions }) => attachScreenerConditions({ documentRef: doc, root: rest.root || globalThis, parent, before, query: rest.query }))
    .then((card) => { if (card && scroller) scroller.scrollTop = scroller.scrollHeight; }).catch(() => {});
  if (!doc || !parent || !picksFor(rest).length) return [];
  const host = doc.createElement('div');
  host.className = 'aio-answer-visuals';
  parent.insertBefore(host, before);
  const drawn = await renderAnswerVisuals({ ...rest, documentRef: doc, container: host, isCurrent: () => doc.body.contains(host) });
  if (!drawn.length) host.remove();
  else if (scroller) scroller.scrollTop = scroller.scrollHeight;
  return drawn;
}
