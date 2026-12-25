// Visual trend, rate-of-change and breadth-health panels for the screener page.
// Uses AIO design tokens and shared primitives (dom.js, signed-bar.js) only; no innerHTML, no hardcoded hex colors.
import { el } from './dom.js';
import { signedBar, signedScale } from './signed-bar.js';
import { directionOf, signedText } from '../../domain/shared/number.js';
import { shortDate } from '../../domain/content/date-labels.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const RANGE_CHOICES = Object.freeze([
  { days: 63, label: '3개월' },
  { days: 126, label: '6개월' },
  { days: 252, label: '12개월' }
]);

function svgEl(doc, tag, attrs = {}) {
  const node = doc.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value != null) node.setAttribute(key, String(value));
  }
  return node;
}

function dirClass(value, digits = 1) {
  const dir = directionOf(value, digits);
  return dir === 'up' ? 'is-up' : dir === 'down' ? 'is-down' : 'is-flat';
}

function deltaChip(doc, prefix, value, suffix = '%p') {
  if (value == null) return null;
  const chip = el(doc, 'span', `${prefix} ${signedText(value, 1, suffix)}`, `scr-tr-delta ${dirClass(value, 1)}`);
  return chip;
}

function buildBreadthChart(doc, series) {
  const wrap = el(doc, 'div', null, 'scr-tr-chart-wrap');
  const W = 320;
  const H = 122;
  const padL = 30;
  const padR = 8;
  const padT = 10;
  const padB = 18;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const count = series.length;
  const xAt = (idx) => (count <= 1 ? padL + plotW / 2 : padL + (idx / (count - 1)) * plotW);
  const yPct = (val) => padT + ((100 - Math.max(0, Math.min(100, val))) / 100) * plotH;

  const latest = series[count - 1];
  const formatPoint = (point) => {
    const parts = [shortDate(point.date)];
    if (point.breadth20 != null) parts.push(`20일 ${point.breadth20.toFixed(1)}%`);
    if (point.breadth50 != null) parts.push(`50일 ${point.breadth50.toFixed(1)}%`);
    if (point.breadth200 != null) parts.push(`200일 ${point.breadth200.toFixed(1)}%`);
    return parts.join(' · ');
  };

  const readout = el(doc, 'div', formatPoint(latest), 'scr-tr-readout');
  const legend = el(doc, 'div', null, 'scr-tr-legend');
  for (const [cls, label] of [['is-short', '20일'], ['is-mid', '50일'], ['is-long', '200일'], ['is-index', 'S&P 500']]) {
    const item = el(doc, 'span', null, 'scr-tr-legend-item');
    item.append(el(doc, 'i', null, `scr-tr-dot ${cls}`), doc.createTextNode(label));
    legend.append(item);
  }
  const topRow = el(doc, 'div', null, 'scr-tr-chart-head');
  topRow.append(readout, legend);

  const svg = svgEl(doc, 'svg', {
    class: 'scr-tr-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': `미국 유니버스 20·50·200일선 위 종목 비율 최근 ${count}거래일 추이`
  });

  // Grid & 50% reference line
  for (const level of [0, 50, 100]) {
    const y = yPct(level);
    svg.append(svgEl(doc, 'line', {
      class: level === 50 ? 'scr-tr-ref50' : 'scr-tr-grid',
      x1: padL, y1: y.toFixed(1), x2: W - padR, y2: y.toFixed(1)
    }));
    const lbl = svgEl(doc, 'text', { class: 'scr-tr-axis', x: padL - 4, y: (y + 3).toFixed(1), 'text-anchor': 'end' });
    lbl.textContent = String(level);
    svg.append(lbl);
  }

  // Optional faint S&P 500 overlay normalized into plot height
  const spxVals = series.map((p) => p.spx).filter((v) => v != null);
  if (spxVals.length >= 2) {
    const spxMin = Math.min(...spxVals);
    const spxMax = Math.max(...spxVals);
    const span = spxMax - spxMin || 1;
    const pts = series
      .map((p, i) => (p.spx == null ? null : `${xAt(i).toFixed(1)},${(padT + ((spxMax - p.spx) / span) * plotH).toFixed(1)}`))
      .filter(Boolean);
    if (pts.length >= 2) {
      svg.append(svgEl(doc, 'polyline', { class: 'scr-tr-line is-index', fill: 'none', points: pts.join(' ') }));
    }
  }

  // Three breadth curves (long -> mid -> short so short sits cleanly on top)
  const lineSpecs = [
    ['breadth200', 'is-long'],
    ['breadth50', 'is-mid'],
    ['breadth20', 'is-short']
  ];
  for (const [key, cls] of lineSpecs) {
    const coords = [];
    for (let i = 0; i < count; i += 1) {
      if (series[i][key] != null) coords.push([xAt(i), yPct(series[i][key])]);
    }
    if (coords.length < 2) continue;
    const pointsAttr = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    if (key === 'breadth50') {
      const firstX = coords[0][0].toFixed(1);
      const lastX = coords[coords.length - 1][0].toFixed(1);
      const baseY = (padT + plotH).toFixed(1);
      svg.append(svgEl(doc, 'polygon', {
        class: 'scr-tr-area',
        points: `${firstX},${baseY} ${pointsAttr} ${lastX},${baseY}`
      }));
    }
    svg.append(svgEl(doc, 'polyline', { class: `scr-tr-line ${cls}`, fill: 'none', points: pointsAttr }));
    const [endX, endY] = coords[coords.length - 1];
    svg.append(svgEl(doc, 'circle', { class: `scr-tr-end ${cls}`, cx: endX.toFixed(1), cy: endY.toFixed(1), r: '2.6' }));
  }

  // X-axis boundary dates
  const tickIndices = count >= 3 ? [0, Math.floor((count - 1) / 2), count - 1] : [0, count - 1];
  for (const idx of [...new Set(tickIndices)]) {
    const lbl = svgEl(doc, 'text', {
      class: 'scr-tr-axis',
      x: xAt(idx).toFixed(1),
      y: H - 3,
      'text-anchor': idx === 0 ? 'start' : idx === count - 1 ? 'end' : 'middle'
    });
    lbl.textContent = shortDate(series[idx].date);
    svg.append(lbl);
  }

  // Interactive hover crosshair
  const hoverLine = svgEl(doc, 'line', { class: 'scr-tr-hover', x1: padL, y1: padT, x2: padL, y2: padT + plotH });
  hoverLine.setAttribute('visibility', 'hidden');
  svg.append(hoverLine);

  const setActiveIndex = (idx) => {
    const clamped = Math.max(0, Math.min(count - 1, idx));
    const x = xAt(clamped).toFixed(1);
    hoverLine.setAttribute('x1', x);
    hoverLine.setAttribute('x2', x);
    hoverLine.setAttribute('visibility', 'visible');
    readout.textContent = formatPoint(series[clamped]);
  };
  const resetHover = () => {
    hoverLine.setAttribute('visibility', 'hidden');
    readout.textContent = formatPoint(latest);
  };
  const handlePointer = (event) => {
    const rect = svg.getBoundingClientRect?.();
    if (!rect || !rect.width) return;
    const relX = ((event.clientX - rect.left) / rect.width) * W;
    const ratio = (relX - padL) / plotW;
    setActiveIndex(Math.round(ratio * (count - 1)));
  };
  svg.addEventListener('pointermove', handlePointer);
  svg.addEventListener('pointerleave', resetHover);

  wrap.append(topRow, svg);
  return wrap;
}

/**
 * Renders the Post #4-inspired result-set trend health & breadth trajectory card inside #scr-why-idle.
 */
export function buildScreenerBreadthPanel(doc, model, { onRangeChange = null } = {}) {
  if (!model?.available) return null;
  const panel = el(doc, 'section', null, 'scr-tr-panel');
  panel.setAttribute('aria-label', '검색 결과 추세 체력과 변화율');

  const head = el(doc, 'div', null, 'scr-tr-head');
  const titleWrap = el(doc, 'div', null, 'scr-tr-title-wrap');
  titleWrap.append(
    el(doc, 'strong', '추세 체력 · 변화율', 'scr-tr-title'),
    el(doc, 'span', `${model.basis ? `${shortDate(model.basis)} 기준 · ` : ''}${model.rowCount}종목`, 'scr-tr-sub')
  );
  head.append(titleWrap);

  if (model.hasHistory && typeof onRangeChange === 'function') {
    const seg = el(doc, 'div', null, 'scr-tr-seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', '추이 차트 범위');
    for (const choice of RANGE_CHOICES) {
      const btn = el(doc, 'button', choice.label, 'scr-tr-seg-btn');
      btn.type = 'button';
      const active = model.rangeDays === choice.days;
      btn.setAttribute('aria-pressed', String(active));
      btn.addEventListener('click', () => { if (!active) onRangeChange(choice.days); });
      seg.append(btn);
    }
    head.append(seg);
  }
  panel.append(head);

  if (model.maBars.length) {
    const barsWrap = el(doc, 'div', null, 'scr-tr-bars');
    for (const bar of model.maBars) {
      const row = el(doc, 'div', null, 'scr-tr-bar-row');
      const main = el(doc, 'div', null, 'scr-tr-bar-main');
      const name = el(doc, 'span', null, 'scr-tr-bar-label');
      name.append(el(doc, 'i', null, `scr-tr-dot is-${bar.tone}`), doc.createTextNode(bar.label));

      const track = el(doc, 'span', null, 'scr-tr-track');
      track.setAttribute('role', 'img');
      track.setAttribute('aria-label', `${bar.label} 위 ${bar.pct == null ? '자료 없음' : `${bar.pct.toFixed(1)}%`}`);
      const mid = el(doc, 'i', null, 'scr-tr-mid');
      mid.setAttribute('aria-hidden', 'true');
      const fill = el(doc, 'span', null, `scr-tr-fill is-${bar.tone}`);
      const pctVal = bar.pct == null ? 0 : Math.max(0, Math.min(100, bar.pct));
      fill.style.width = `${pctVal.toFixed(1)}%`;
      track.append(fill, mid);

      const pctNode = el(doc, 'b', bar.pct == null ? '—' : `${bar.pct.toFixed(1)}%`, 'scr-tr-pct');
      main.append(name, track, pctNode);

      const meta = el(doc, 'div', null, 'scr-tr-bar-meta');
      const metaLeft = [];
      if (bar.measured > 0) metaLeft.push(`위 ${bar.above} / ${bar.measured}종목`);
      if (bar.history && bar.history.min != null && bar.history.max != null) {
        metaLeft.push(`미국 범위 ${bar.history.min.toFixed(0)}~${bar.history.max.toFixed(0)}%`);
      }
      meta.append(el(doc, 'span', metaLeft.join(' · '), 'scr-tr-cap'));

      if (bar.history && (bar.history.delta1d != null || bar.history.delta5d != null)) {
        const deltas = el(doc, 'span', null, 'scr-tr-deltas');
        const d1 = deltaChip(doc, '전일', bar.history.delta1d, '%p');
        const d5 = deltaChip(doc, '5일', bar.history.delta5d, '%p');
        if (d1) deltas.append(d1);
        if (d5) deltas.append(d5);
        meta.append(deltas);
      }

      row.append(main, meta);
      barsWrap.append(row);
    }
    panel.append(barsWrap);
  }

  if (model.horizons.length) {
    const strip = el(doc, 'div', null, 'scr-tr-horizons');
    for (const item of model.horizons) {
      const tile = el(doc, 'div', null, 'scr-tr-horizon');
      tile.append(
        el(doc, 'span', `${item.label} 중간값`, 'scr-tr-horizon-k'),
        el(doc, 'b', signedText(item.median, 1, '%'), `scr-tr-horizon-v ${dirClass(item.median, 1)}`),
        el(doc, 'span', `↑${item.up} · ↓${item.down}`, 'scr-tr-horizon-sub')
      );
      strip.append(tile);
    }
    panel.append(strip);
  }

  if (model.hasHistory) {
    panel.append(buildBreadthChart(doc, model.series));
  }

  if (model.reading) {
    panel.append(el(doc, 'div', model.reading, 'scr-tr-reading'));
  }
  return panel;
}

function buildDailySparkChart(doc, daily, summary) {
  const wrap = el(doc, 'div', null, 'scr-tr-chart-wrap');
  const W = 320;
  const H = 114;
  const padL = 30;
  const padR = 8;
  const padT = 10;
  const lineH = 54;
  const gap = 8;
  const barTop = padT + lineH + gap;
  const barH = 26;
  const plotW = W - padL - padR;
  const count = daily.length;
  const xAt = (idx) => (count <= 1 ? padL + plotW / 2 : padL + (idx / (count - 1)) * plotW);

  const last = daily[count - 1];
  const formatDay = (d) => `${d.label} · 일간 ${signedText(d.ret, 1, '%')} · 누적 ${signedText(d.cum, 1, '%')}`;
  const readout = el(doc, 'div', formatDay(last), 'scr-tr-readout');
  const badge = el(doc, 'span', `${summary.count}일 누적 ${signedText(summary.periodCum, 1, '%')}`, `scr-tr-delta ${dirClass(summary.periodCum, 1)}`);
  const head = el(doc, 'div', null, 'scr-tr-chart-head');
  head.append(readout, badge);

  const minC = Math.min(0, summary.minCum);
  const maxC = Math.max(0, summary.maxCum);
  const cSpan = maxC - minC || 1;
  const yCum = (val) => padT + ((maxC - val) / cSpan) * lineH;
  const zeroY = yCum(0);

  const svg = svgEl(doc, 'svg', {
    class: 'scr-tr-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': `최근 ${count}거래일 누적 수익률 추이와 일간 변화율`
  });

  // 0% dashed baseline for cumulative curve
  svg.append(svgEl(doc, 'line', { class: 'scr-tr-ref50', x1: padL, y1: zeroY.toFixed(1), x2: W - padR, y2: zeroY.toFixed(1) }));
  const zeroLbl = svgEl(doc, 'text', { class: 'scr-tr-axis', x: padL - 4, y: (zeroY + 3).toFixed(1), 'text-anchor': 'end' });
  zeroLbl.textContent = '0%';
  svg.append(zeroLbl);

  const pts = daily.map((d, i) => [xAt(i), yCum(d.cum)]);
  const pointsAttr = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const toneCls = dirClass(summary.periodCum, 1);
  if (pts.length >= 2) {
    svg.append(svgEl(doc, 'polygon', {
      class: `scr-tr-cum-area ${toneCls}`,
      points: `${pts[0][0].toFixed(1)},${zeroY.toFixed(1)} ${pointsAttr} ${pts[pts.length - 1][0].toFixed(1)},${zeroY.toFixed(1)}`
    }));
    svg.append(svgEl(doc, 'polyline', { class: `scr-tr-cum-line ${toneCls}`, fill: 'none', points: pointsAttr }));
  }
  const [endX, endY] = pts[pts.length - 1];
  svg.append(svgEl(doc, 'circle', { class: `scr-tr-cum-dot ${toneCls}`, cx: endX.toFixed(1), cy: endY.toFixed(1), r: '2.8' }));

  // Lower diverging daily return bars (McClellan-style red above zero, blue below zero)
  const barMid = barTop + barH / 2;
  svg.append(svgEl(doc, 'line', { class: 'scr-tr-grid', x1: padL, y1: barMid.toFixed(1), x2: W - padR, y2: barMid.toFixed(1) }));
  const maxAbsRet = Math.max(1, ...daily.map((d) => Math.abs(d.ret)));
  const barW = Math.max(3, Math.min(10, (plotW / Math.max(1, count)) * 0.68));
  for (let i = 0; i < count; i += 1) {
    const d = daily[i];
    const h = Math.max(1, (Math.abs(d.ret) / maxAbsRet) * (barH / 2));
    const y = d.ret >= 0 ? barMid - h : barMid;
    svg.append(svgEl(doc, 'rect', {
      class: `scr-tr-day-bar ${dirClass(d.ret, 1)}`,
      x: (xAt(i) - barW / 2).toFixed(1),
      y: y.toFixed(1),
      width: barW.toFixed(1),
      height: h.toFixed(1),
      rx: '1'
    }));
  }

  for (const idx of count >= 3 ? [0, Math.floor((count - 1) / 2), count - 1] : [0, count - 1]) {
    const lbl = svgEl(doc, 'text', {
      class: 'scr-tr-axis',
      x: xAt(idx).toFixed(1),
      y: H - 2,
      'text-anchor': idx === 0 ? 'start' : idx === count - 1 ? 'end' : 'middle'
    });
    lbl.textContent = daily[idx].label;
    svg.append(lbl);
  }

  const hoverLine = svgEl(doc, 'line', { class: 'scr-tr-hover', x1: padL, y1: padT, x2: padL, y2: barTop + barH });
  hoverLine.setAttribute('visibility', 'hidden');
  svg.append(hoverLine);

  const handlePointer = (event) => {
    const rect = svg.getBoundingClientRect?.();
    if (!rect || !rect.width) return;
    const relX = ((event.clientX - rect.left) / rect.width) * W;
    const idx = Math.max(0, Math.min(count - 1, Math.round(((relX - padL) / plotW) * (count - 1))));
    const x = xAt(idx).toFixed(1);
    hoverLine.setAttribute('x1', x);
    hoverLine.setAttribute('x2', x);
    hoverLine.setAttribute('visibility', 'visible');
    readout.textContent = formatDay(daily[idx]);
  };
  svg.addEventListener('pointermove', handlePointer);
  svg.addEventListener('pointerleave', () => {
    hoverLine.setAttribute('visibility', 'hidden');
    readout.textContent = formatDay(last);
  });

  wrap.append(head, svg);
  return wrap;
}

/**
 * Renders the per-stock rate-of-change, 20-session trend chart, MA/margin shifts and
 * concise analytical reading inside the screener inspector (#scr-why-drawer).
 */
export function renderStockTrendPanel(doc, host, model) {
  if (!host) return;
  host.replaceChildren();
  if (!model?.available) return;

  if (model.roc.length) {
    const rocWrap = el(doc, 'div', null, 'scr-tr-roc');
    const max = signedScale(model.roc.map((item) => item.value), 1);
    for (const item of model.roc) {
      const row = el(doc, 'div', null, 'scr-tr-roc-row');
      row.append(
        el(doc, 'span', item.label, 'scr-tr-roc-label'),
        signedBar(doc, item.value, max, { tone: 'dir', trackClass: 'scr-tr-roc-track' }),
        el(doc, 'span', signedText(item.value, 1, '%'), `scr-tr-roc-val ${dirClass(item.value, 1)}`)
      );
      rocWrap.append(row);
    }
    host.append(rocWrap);
  }

  if (model.daily.length >= 2 && model.dailySummary) {
    host.append(buildDailySparkChart(doc, model.daily, model.dailySummary));
  }

  const chips = [];
  for (const item of model.ma) {
    chips.push({ label: item.label, text: signedText(item.value, 1, '%'), tone: dirClass(item.value, 1) });
  }
  if (model.sma200Slope != null) {
    chips.push({ label: '200일 기울기(21일)', text: signedText(model.sma200Slope, 1, '%'), tone: dirClass(model.sma200Slope, 1) });
  }
  if (model.marginShift) {
    chips.push({
      label: `순이익률(${model.marginShift.priorMarginYears}년 중앙값 대비)`,
      text: signedText(model.marginShift.deltaPp, 1, '%p'),
      tone: dirClass(model.marginShift.deltaPp, 1)
    });
  }
  if (chips.length) {
    const chipRow = el(doc, 'div', null, 'scr-tr-chips');
    for (const chip of chips) {
      const node = el(doc, 'span', null, 'scr-tr-chip');
      node.append(el(doc, 'span', chip.label, 'scr-tr-chip-k'), el(doc, 'b', chip.text, `scr-tr-chip-v ${chip.tone}`));
      chipRow.append(node);
    }
    host.append(chipRow);
  }

  if (model.reading) {
    host.append(el(doc, 'div', model.reading, 'scr-tr-reading'));
  }
}
