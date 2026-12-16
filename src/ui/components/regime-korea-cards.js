import { koreaIndexParts } from './home-regime.js';
import { koreaSessionHead } from '../../domain/market/korea/korea-session-link.js';
import { paintSessionBridge } from './session-lean.js';
import { fxLevelText } from '../../domain/macro/rates-fx.js';
import { FX_QUOTE_SYMBOL, fxLiveParts } from '../../domain/macro/fx-live-line.js';
import { krIndexUnusualClause } from '../../domain/market/korea/kr-index-record.js';
import { quoteIsNow } from '../../domain/market/session/quote-now.js';
import { koreaPolicyCard } from '../../domain/market/korea/korea-policy.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { changeText } from '../../domain/shared/number.js';
import { el } from './dom.js';
import { kindFold, rawTable } from './indicator-face.js';

export function paintKoreaCards({ doc, root, boardKr, korea, regime, chartPanel, store, repaint }) {
  // 미국에서 한국으로: the session bridge (the clock, the KOSPI line and its link checks); during the Korean regular session
  // its live line leads the view (DESIGN §1.5, read off the session owner's clock).
  const krLink = doc.getElementById('regime-kr-link');
  if (krLink) {
    // The bridge box is made here (paintSessionBridge reuses a box with its id), so the id has one visible creator.
    let box = doc.getElementById('regime-kr-bridge');
    if (!box) { box = el(doc, 'div', null, 'session-bridge'); box.id = 'regime-kr-bridge'; krLink.append(box); }
    const bridge = paintSessionBridge(doc, root, store, krLink, repaint, { id: box.id });
    const head = doc.querySelector('#regime-kr-fold > .mk-lower__head');
    // In the regular session the live KOSPI line (korea-participation.js #regime-kr-live) sits right under the head and
    // the bridge follows it, so the view reads the live figure first and the clock after.
    if (box && head) { if (bridge?.clock?.kr?.phase === 'regular') (doc.getElementById('regime-kr-live') || head).after(box); else if (box.parentElement !== krLink) krLink.append(box); }
  }
  // The folded card's one line carries the latest KRX close (same record as the 오늘 line).
  const krSummary = doc.getElementById('regime-kr-summary');
  if (krSummary) {
    const parts = koreaIndexParts(root._aioHistory || []);
    // DESIGN §4 한국: the view leads with the latest close in words — the run and a round level crossed (korea-session-link.js
    // koreaSessionHead, dated by itself), else the session in plain words; the index values are the cards below.
    const run = koreaSessionHead(root._aioHistory || []);
    krSummary.textContent = run && run.date === parts.kospi?.date ? run.said.text : parts.kospi ? `${shortDate(parts.kospi.date)} 마감, ${parts.kospi.text}` : '';
    krSummary.title = '한국 정규장 확정 종가, 미국 6개 지표의 양호·중립·부담 합계에는 넣지 않는 참고입니다';
  }
  const cards = korea.cards.map(item => {
    const section = el(doc, 'section', null, 'regime-axis'); section.dataset.axis = item.id; section.dataset.market = 'KR';
    // Card = name, value with the day's change, the date as M/D, one clause for what is unusual, the chart (12/3 replay:
    // scope captions, ISO dates, units and a paragraph per card read as three more sentences).
    const fx = item.id === 'usdkrw';
    const level = fx ? fxLevelText(item.id, item.last) : item.last.toLocaleString('en-US', { maximumFractionDigits: 2 });
    const record = item.record?.date === item.asOf ? item.record : null;
    const day = !fx && Number.isFinite(record?.d1) ? ` ${changeText(record.d1)}` : '';
    // 원/달러 leads with its latest quote (its moment), the dated close second.
    // "지금" only for a quote that is now (quote-now.js: fresh, not a weekend print); else the card is the dated close.
    const quoted = fx ? fxLiveParts('usdkrw', root?._liveData?.[FX_QUOTE_SYMBOL.usdkrw], item.series.at(-1)?.date || null) : null;
    const live = quoted && quoteIsNow(quoted.observedMs) ? quoted : null;
    const value = el(doc, 'p', null, 'regime-korea-value');
    value.append(doc.createTextNode(live ? `지금 ${live.level}` : `${level}${day}`));
    const date = el(doc, 'p', live ? `${live.when} 관측 · ${shortDate(item.asOf)} 종가 ${level}` : `${shortDate(item.asOf)} ${fx ? '종가' : '마감'}${item.stale ? ', 지연' : ''}`, 'regime-chart-caption');
    const clause = fx ? (item.change == null ? '' : `20거래일 ${changeText(item.change)}`) : krIndexUnusualClause(record);
    section.append(el(doc, 'h3', item.title, 'regime-axis-title'), value, date, ...(clause ? [el(doc, 'p', clause, 'regime-read')] : []));
    // The y-axis is the chart's own (trend-chart.js axisDomain: round ticks around the data). A padded domain passed
    // from here printed its edge as a tick (9,468 above a 9,114.55 closing high).
    if (item.series.length > 1) {
      const chart = chartPanel(doc, [{ id: item.id, title: item.title, unit: item.unit, series: item.series, format: value => value.toLocaleString('en-US', { maximumFractionDigits: 0 }) }], [item.series[0].date, item.series.at(-1).date]); if (chart) section.append(chart); }
    // The card's 'observe' line ("…다음 한국 종가에서 확인합니다") is a what-to-watch note the AI scenario facts read; on the
    // face it repeated under both index cards (12/3 replay), so it stays off the face (DESIGN §1.10, no how-to prose).
    // Keep the existing yen/carry reference available while separating
    // Korea's equity sessions from the US-aligned FX regime.
    if (item.id === 'usdkrw') {
      // The latest quote leads the card with its moment and the dated close follows it (fx-live-line.js fxLiveParts).
      const reference = regime.axes.find(axis => axis.id === 'korea');
      if (reference?.evidence?.length) section.append(kindFold(doc, 'raw-table', '원·엔 연결 관측값', rawTable(doc,
        [['관측일', `미국 종가 기준에 맞춘 환율 참고, ${reference.basis || '관측일 미확인'}`], ...reference.evidence, ['상태가 바뀌는 조건', reference.flip]], '원·엔 연결 관측값')));
    }
    return section;
  });
  boardKr.replaceChildren(...cards);
  const policy = koreaPolicyCard(root.DATA_SNAPSHOT);
  if (!policy) return;
  // A full-width row of three cells (기준금리, 물가, 수출) under the index cards, not a lone card in a three-column row.
  const section = el(doc, 'section', null, 'regime-axis regime-kr-policy'); section.dataset.axis = 'kr-policy'; section.dataset.market = 'KR';
  const row = el(doc, 'div', null, 'regime-kr-policy__cells');
  for (const cell of policy.cells) {
    const box = el(doc, 'div', null, 'regime-kr-policy__cell'); box.dataset.cell = cell.id;
    box.append(el(doc, 'span', cell.label, 'regime-kr-policy__label'), el(doc, 'b', cell.value, 'regime-kr-policy__value'), ...(cell.note ? [el(doc, 'span', cell.note, 'regime-kr-policy__note')] : []));
    row.append(box);
  }
  section.append(el(doc, 'h3', policy.title, 'regime-axis-title'), row);
  boardKr.append(section);
}
