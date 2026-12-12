// 2026-10-13 (owner: "finviz maps 같은 S&P 500 지도"): sectors as boxes, members as tiles sized by index weight
// and shaded by return over one completed window (app-wide convention, M07, v58.80: rising red, falling blue). One lead sentence
// reads the map; the sector table and the reading guide stay folded. A tile opens the stock page.
import { buildSectorMap, layoutSectorMap, SECTOR_MAP_PERIODS, shadeOf } from '../../domain/market/indices/sector-map.js';
import { latestCompletedUsSession } from '../../domain/market/session/market-calendar.js';
import { el } from './dom.js';
import { asOfChip, markFrame } from './section-frame.js';
import { sessionChipText } from './session-lag.js';
import { changeText } from '../../domain/shared/number.js';
import { RULES } from '../../domain/rules/thresholds.js';
import { withSubjectParticle } from '../../domain/content/korean-particle.js';

// A stock's or sector's return prints in the one change form (number.js changeText).
const signed = (value) => (value == null ? '수익률 없음' : changeText(value));
const shortDate = (date) => (date ? `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}` : '');
// Rough bold label width in px (Hangul a full em, capitals ~0.78em, digits and signs ~0.62em) so a label is drawn only where it fits.
const labelWidth = (text, size) => [...String(text)].reduce((sum, ch) => { const code = ch.charCodeAt(0); return sum + (code >= 0x3131 && code <= 0xd7a3 ? 1 : ch >= 'A' && ch <= 'Z' ? 0.78 : 0.62); }, 0) * size;

// The S&P 500 member weights arrive inside the screener artifact (metadata.indexWeights, compact rows).
function weightsOf(metadata) {
  const block = metadata?.indexWeights;
  if (!block || !Array.isArray(block.rows)) return null;
  return { asOf: block.asOf || null, rows: block.rows.map((row) => (Array.isArray(row) ? { sym: row[0], sector: row[1], weight: row[2], name: row[3] || '' } : row)) };
}

// 지도's head: what the picture shows today — whether the ten largest companies moved the index with the many or apart
// from them (their weighted return against the rest), how many members rose, and which sectors pressed and which held
// (two figures). Composed from the model's members (same start-weight rule as the model's own comparison); null when
// the weighted map or the top-ten list is missing (the model's own lead then heads).
export function sectorMapHead(model) {
  if (model?.sizeBasis !== 'index-weight' || !Array.isArray(model.top10Issuers) || !model.top10Issuers.length) return null;
  const top = new Set(model.top10Issuers.flatMap((group) => String(group).split('·')));
  const members = (model.sectors || []).flatMap((sector) => sector.members || []).filter((item) => item.ret != null && Number.isFinite(item.startValue));
  const weighted = (list) => { const w = list.reduce((sum, item) => sum + item.startValue, 0); return w > 0 ? list.reduce((sum, item) => sum + item.startValue * item.ret, 0) / w : null; };
  const topRet = weighted(members.filter((item) => top.has(item.sym)));
  const restRet = weighted(members.filter((item) => !top.has(item.sym)));
  if (topRet == null || restRet == null || !members.length) return null;
  const upShare = Math.round(members.filter((item) => item.ret > 0).length / members.length * 100);
  const gap = topRet - restRet;
  const band = Number(model.steps?.[0]) || 0.5;
  const breadthUp = upShare >= RULES.faces.halfPct;
  // What the largest ten did to the index is the head (HEAD_MAX_CHARS); how wide the rise was is the sentence after it.
  const first = Math.abs(gap) < band
    ? `큰 기업과 나머지가 비슷하게 움직였고, 종목의 ${upShare}%가 올랐습니다.`
    : gap < 0
      ? `시가총액 상위 기업 열 곳이 ${signed(topRet)}로 나머지보다 약해 지수를 눌렀습니다. ${breadthUp ? `그래도 종목의 ${upShare}%는 올랐습니다.` : `오른 종목도 ${upShare}%뿐이었습니다.`}`
      : `시가총액 상위 기업 열 곳이 ${signed(topRet)}로 지수를 끌어올렸습니다. ${breadthUp ? `종목의 ${upShare}%도 올랐습니다.` : `다만 오른 종목은 ${upShare}%뿐이었습니다.`}`;
  const ranked = (model.sectors || []).filter((sector) => sector.ret != null).sort((a, b) => b.ret - a.ret);
  const names = (list) => list.map((sector) => sector.label).join('·');
  const second = ranked.length >= 4 && ranked[0].ret > 0 && ranked.at(-1).ret < 0
    ? `${withSubjectParticle(names(ranked.slice(-2).reverse()))} 약하고 ${withSubjectParticle(names(ranked.slice(0, 2)))} 받쳤습니다.` : '';
  return { text: [first, second].filter(Boolean).join(' '), topRet, restRet };
}

function legend(doc, steps) {
  const box = el(doc, 'div', null, 'sector-map-legend');
  box.setAttribute('aria-hidden', 'true');
  const marks = [['d3', `-${steps[2]}%`], ['d2', `-${steps[1]}%`], ['d1', `-${steps[0]}%`], ['n0', '0'], ['u1', `+${steps[0]}%`], ['u2', `+${steps[1]}%`], ['u3', `+${steps[2]}%`]];
  for (const [shade, label] of marks) box.append(el(doc, 'span', label, `sector-map-swatch is-${shade}`));
  return box;
}

export function renderSectorMap({ documentRef: doc, root, store }) {
  const host = doc?.getElementById('sector-map');
  if (!host || !root) return null;
  const rerender = () => renderSectorMap({ documentRef: doc, root, store });
  let rows = [];
  let weights = null;
  let revision = '';
  try {
    const screener = store?.getState?.()?.screener;
    rows = screener?.rows || root._aioGetCanonicalScreenerRows?.() || [];
    weights = weightsOf(screener?.metadata);
    revision = `${screener?.metadata?.asOf || ''}|${screener?.metadata?.factorComputedAt || ''}`;
  } catch (_) { rows = []; }
  const expected = latestCompletedUsSession(Date.now(), { requirePrevious: false })?.date || null;
  // The map reads completed-close returns only, so live-quote ticks change nothing: keep the drawn map (and the
  // reader's open folds and first-click selection) unless the artifact, the period or the expected session moved.
  const renderKey = `${revision}|${rows.length}|${weights?.asOf || ''}|${root._aioSectorMapPeriod || ''}|${expected || ''}`;
  if (host.dataset.aioSectorMapKey === renderKey && host.childElementCount > 0) return host._aioSectorMapModel || null;
  const probe = buildSectorMap({ rows, weights, period: root._aioSectorMapPeriod || 'ret1d', expectedSession: expected });
  // Default to the shortest window that has data (1일 once the producer publishes it, 1개월 until then).
  let period = root._aioSectorMapPeriod;
  if (!period || !probe.periods?.[period]) period = Object.keys(SECTOR_MAP_PERIODS).find((id) => probe.periods?.[id]) || 'ret1m';
  const model = period === probe.period ? probe : buildSectorMap({ rows, weights, period, expectedSession: expected });
  host.replaceChildren();
  host.dataset.aioSectorMapRenderer = 'native';
  host.dataset.aioSectorMapKey = renderKey;
  host._aioSectorMapModel = model;
  // Section frame: title, the close as its chip (size, colour and basis in its hover), the period tabs as actions.
  const head = el(doc, 'div', null, 'sector-map-head aio-frame-head');
  markFrame(host, 'themes.sector-map');
  const title = el(doc, 'h2', 'S&P 500 지도', 'briefing-h2');
  head.append(title);
  const tabs = el(doc, 'div', null, 'sector-map-tabs aio-frame-actions');
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', '수익률 기간');
  for (const [id, spec] of Object.entries(SECTOR_MAP_PERIODS)) {
    const button = el(doc, 'button', spec.label, `sector-map-tab${id === model.period ? ' is-active' : ''}`);
    button.type = 'button';
    button.setAttribute('aria-pressed', String(id === model.period));
    if (!model.periods?.[id]) { button.disabled = true; button.title = '다음 데이터 갱신부터 표시됩니다'; }
    button.addEventListener('click', () => { root._aioSectorMapPeriod = id; rerender(); });
    tabs.append(button);
  }
  head.append(tabs);
  host.append(head);
  if (!model.available) { host.append(el(doc, 'p', model.reason || '스크리너 수익률 수신 대기', 'briefing-empty')); return model; }

  const basisText = model.basis
    ? model.current ? `${shortDate(model.basis)} 미국 종가 기준` : `${shortDate(model.basis)} 미국 종가 기준(최신 거래일 ${shortDate(model.expectedSession)} 반영 전 — 지금이 아닌 그날의 지도)`
    : '종가 기준일 확인 필요';
  const sizeText = model.sizeBasis === 'index-weight' ? `넓이 = 지수 비중(${model.members}종목${model.weightsAsOf ? `, ${shortDate(model.weightsAsOf)} 보유 비중` : ''})` : `넓이 = 시가총액 근사(공시 주식 수 × 종가, ${model.drawn}/${model.members}종목)`;
  // The same sector read +0.6% here and +1.46% on the XLC chip without a word on why.
  // The as-of chip is the 테마 순위 and 시나리오 tabs' own label (session-lag.js): "11/16 종가, 11/17 반영 전".
  const chip = !model.basis ? '기준일 확인 필요' : sessionChipText(model.basis, model.current ? '' : model.expectedSession || '');
  const staleNote = model.staleCount ? `, 종가 기준일이 다른 ${model.staleCount}종목은 회색으로 두고 계산에서 뺌` : '';
  tabs.before(asOfChip(doc, chip, `${sizeText}, 색 = ${model.periodLabel} 수익률, ${basisText}, 섹터 평균은 지도에 그린 종목의 비중 가중이라 섹터 ETF 수익률과 다를 수 있습니다${staleNote}`));
  const composed = sectorMapHead(model);
  const lead = el(doc, 'p', composed?.text || model.head || model.lead, 'sector-map-lead');
  lead.dataset.headline = ''; // 테마와 섹터 › 지도's head sentence (DESIGN §6.1-1)
  host.append(lead);

  const canvas = el(doc, 'div', null, 'sector-map-canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `S&P 500 섹터 지도, ${model.periodLabel} 수익률. ${model.lead} 섹터별 숫자와 종목 이동은 아래 '원자료 표 — 섹터별 숫자'에서 볼 수 있습니다.`);
  host.append(canvas);
  // The line under the map opened with how-to text. Until a tile is chosen it names the period's largest
  // movers each way (current-basis returns only); a hovered or tapped tile replaces it.
  const movers = model.sectors.flatMap((sector) => sector.members.filter((item) => item.ret != null).map((item) => ({ ...item, sectorLabel: sector.label })));
  const top = movers.reduce((best, item) => (!best || item.ret > best.ret ? item : best), null);
  const bottom = movers.reduce((worst, item) => (!worst || item.ret < worst.ret ? item : worst), null);
  const moverText = top && bottom && top !== bottom
    ? `${model.periodLabel} 가장 크게 오른 종목 ${top.sym}(${top.sectorLabel}) ${signed(top.ret)}, 가장 크게 내린 종목 ${bottom.sym}(${bottom.sectorLabel}) ${signed(bottom.ret)}`
    : '';
  const detail = el(doc, 'p', moverText, 'sector-map-detail');
  detail.setAttribute('aria-live', 'polite');
  host.append(detail, legend(doc, model.steps));
  // The fallback (no index weights) keeps its missing-member note in the head's place, so only the weighted map splits.
  // Under the weighted map the figures behind the head are labelled rows, not a second paragraph.
  if (composed) {
    const ranked = model.sectors.filter((sector) => sector.ret != null).sort((a, b) => b.ret - a.ret);
    const figs = el(doc, 'dl', null, 'sector-map-figs');
    for (const [label, value] of [['지도 평균(지수 비중)', signed(model.weightedReturn)], ['종목마다 같은 비중', signed(model.equalWeightedReturn)],
      ['상위 기업 열 곳', signed(composed.topRet)], ['나머지', signed(composed.restRet)],
      ['가장 강한 섹터', ranked[0] ? `${ranked[0].label} ${signed(ranked[0].ret)}` : null], ['가장 약한 섹터', ranked.length > 1 ? `${ranked.at(-1).label} ${signed(ranked.at(-1).ret)}` : null]]) {
      if (value == null) continue;
      const cell = el(doc, 'div', null, 'sector-map-fig');
      cell.append(el(doc, 'dt', label), el(doc, 'dd', value));
      figs.append(cell);
    }
    host.append(figs);
  } else if (model.head && model.more) host.append(el(doc, 'p', model.more, 'sector-map-detail sector-map-more'));

  const paint = () => {
    const width = Math.max(280, Math.floor(canvas.clientWidth || host.clientWidth || 960));
    // Landscape on wide screens; on a phone the sectors stack into a taller map so tiles keep a readable size.
    const height = width >= 720 ? Math.round(width * 0.54) : Math.round(width * 1.25);
    canvas.style.height = `${height}px`;
    const { sectors, tiles } = layoutSectorMap(model, width, height, { header: width >= 720 ? 18 : 16 });
    const nodes = [];
    for (const sector of sectors) {
      // Sectors and tiles are spans (absolutely placed): the map is one picture, not a hundred blocks.
      const box = el(doc, 'span', null, 'sector-map-sector');
      Object.assign(box.style, { left: `${sector.x}px`, top: `${sector.y}px`, width: `${sector.w}px`, height: `${sector.h}px` });
      // A narrow sector cut '산업재 +0…' with an ellipsis. The header shows the longest of
      // name + change, name, change that fits (12px bold, 8px inset); the full text stays in the hover.
      if (sector.showHeader) {
        const full = `${sector.label} ${signed(sector.ret)}`;
        const fits = [full, sector.label, signed(sector.ret)].find((text) => labelWidth(text, 12.5) <= sector.w - 8);
        if (fits) { const head = el(doc, 'span', fits, 'sector-map-sector-label'); head.title = full; box.append(head); }
        else box.title = full;
      }
      nodes.push(box);
    }
    let selected = null;
    for (const tile of tiles) {
      const shade = shadeOf(tile.ret, model.steps);
      const node = el(doc, 'span', null, `sector-map-tile is-${shade}`);
      Object.assign(node.style, { left: `${tile.x}px`, top: `${tile.y}px`, width: `${Math.max(0, tile.w - 1)}px`, height: `${Math.max(0, tile.h - 1)}px` });
      node.dataset.sym = tile.sym;
      // v57.81 (phone/iPad parity audit): labels never go below 11px; a tile too small to hold its ticker at that size
      // shows colour only (tap still names it in the detail line and opens the stock on a second tap).
      const size = Math.max(11, Math.min(20, Math.sqrt(tile.w * tile.h) / 5.2));
      if (tile.w - 4 >= labelWidth(tile.sym, size) && tile.h - 2 >= size * 1.2) {
        // A custom property, not an inline font-size: the legacy `.page [style*="font-size: 12px"]` floor rules bump an
        // inline 10/11px to 12-13px !important, which made the smallest labels overflow their tiles.
        node.style.setProperty('--sector-tile-fs', `${size.toFixed(1)}px`);
        node.append(el(doc, 'strong', tile.sym));
        const sub = tile.staleRet != null ? '기준일 다름' : signed(tile.ret);
        if (tile.h >= size * 2.6 && tile.w - 4 >= labelWidth(sub, Math.max(11, size * 0.78))) node.append(el(doc, 'span', sub));
      }
      const describe = () => `${tile.sym}${tile.name ? `, ${tile.name}` : ''}, ${tile.sectorLabel}, ${model.sizeBasis === 'index-weight' ? `지수 비중 ${tile.value.toFixed(2)}%` : `시가총액 약 ${tile.value >= 1e12 ? `${(tile.value / 1e12).toFixed(2)}조` : `${Math.round(tile.value / 1e8).toLocaleString('ko-KR')}억`} 달러`}, ${model.periodLabel} ${tile.staleRet != null ? `${signed(tile.staleRet)} (${shortDate(tile.basis)} 종가, 기준일이 달라 색과 평균에서 제외)` : `${signed(tile.ret)}${tile.basis && tile.basis !== model.basis ? ` (${shortDate(tile.basis)} 종가)` : ''}`}`;
      node.addEventListener('mouseenter', () => { detail.setAttribute('aria-live', 'off'); detail.textContent = describe(); }); // Hover is silent; a click announces
      node.addEventListener('click', () => {
        if (selected === tile.sym && typeof root.showTicker === 'function') { root.showTicker(tile.sym); return; }
        selected = tile.sym;
        detail.setAttribute('aria-live', 'polite');
        detail.textContent = `${describe()} — 한 번 더 누르면 종목 화면으로 이동합니다.`;
      });
      nodes.push(node);
    }
    canvas.replaceChildren(...nodes);
  };
  paint();
  // Repaint on width changes only (the map is laid out in pixels).
  try {
    root._aioSectorMapObserver?.disconnect?.();
    let lastWidth = canvas.clientWidth;
    if (typeof root.ResizeObserver === 'function') {
      // Paint sets the canvas height, which can toggle the page scrollbar and resize the canvas again inside the
      // same observation ("ResizeObserver loop completed with undelivered notifications") — repaint on the next frame.
      let frame = 0;
      const schedule = typeof root.requestAnimationFrame === 'function' ? (fn) => root.requestAnimationFrame(fn) : (fn) => setTimeout(fn, 16);
      const observer = new root.ResizeObserver(() => {
        if (!canvas.isConnected) { observer.disconnect(); return; }
        if (frame || Math.abs(canvas.clientWidth - lastWidth) <= 8) return;
        frame = schedule(() => { frame = 0; if (!canvas.isConnected) return; lastWidth = canvas.clientWidth; paint(); });
      });
      observer.observe(canvas);
      root._aioSectorMapObserver = observer;
    }
  } catch (_) {}

  const table = el(doc, 'details', null, 'sector-map-table');
  table.dataset.foldKind = 'raw-table';
  table.append(el(doc, 'summary', '원자료 표 — 섹터별 숫자'));
  const dl = el(doc, 'dl', null, 'regime-evidence');
  for (const sector of [...model.sectors].sort((a, b) => (b.ret ?? -Infinity) - (a.ret ?? -Infinity))) {
    const movers = sector.members.filter((item) => item.ret != null);
    const best = [...movers].sort((a, b) => b.ret - a.ret)[0];
    const worst = [...movers].sort((a, b) => a.ret - b.ret)[0];
    // The tiles are pointer-only, so the table is the keyboard path — its strongest/weakest names open the stock page.
    // M21: the up count reads over the members that have a return; members without one are named apart.
    const withRet = sector.withRet ?? movers.length;
    const dd = el(doc, 'dd', `${signed(sector.ret)}, ${withRet}종목 중 ${sector.up}개 상승${sector.count > withRet ? `(수익률 없음 ${sector.count - withRet})` : ''}, `);
    const symbolButton = (item) => {
      const button = el(doc, 'button', `${item.sym} ${signed(item.ret)}`, 'breadth-drill-symbol');
      button.type = 'button';
      button.addEventListener('click', () => root.showTicker?.(item.sym));
      return button;
    };
    dd.append('가장 강한 ', best ? symbolButton(best) : '—', ', 가장 약한 ', worst ? symbolButton(worst) : '—');
    dl.append(el(doc, 'dt', sector.label), dd);
  }
  table.append(dl);
  const guide = el(doc, 'details', null, 'sector-map-table');
  guide.dataset.foldKind = 'method';
  guide.append(el(doc, 'summary', '계산 방법 — 면적과 색'));
  guide.append(el(doc, 'p', `큰 상자는 섹터, 그 안의 타일은 종목입니다. 타일 넓이는 지금의 지수 비중이고, 위 평균은 기간이 시작될 때의 비중(지금 비중 ÷ (1 + 그 종목 수익률))으로 가중해 지수 수익률과 같은 방식으로 셉니다. 색은 ${model.periodLabel} 수익률이며 오르면 빨강, 내리면 파랑, 진할수록 크게 움직였습니다. 기간이 길수록 색 구간도 넓혀 같은 진하기가 비슷한 정도의 움직임을 뜻합니다. 회색은 AIO가 수익률을 수집하지 않는 종목입니다.`, 'regime-read'));
  guide.append(el(doc, 'p', '지도에 빨강이 넓어도 소수 대형주만 오른 날이면 시장 폭은 좁을 수 있습니다 — 위 문장의 상위 10개 기업과 나머지, 같은 비중 평균을 시장 상태의 시장 폭과 함께 봅니다. 색은 지난 움직임입니다.', 'regime-read'));
  host.append(table, guide);
  return model;
}
