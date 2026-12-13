// v59.74 (owner 2026-11-07, chart redesign): the chart's layers on every bar interval (minute, hour, day, week, month).
// The base tier (5·10·20·50·100·200 moving averages with their alignment, the volume profile and the trend areas, on top
// of the candles and volume) is on for every stock; the added moving averages (EMA 8·21) and the studies (RSI, MACD,
// divergence, Fibonacci, Bollinger squeeze/expansion, and on daily bars VCP, signals, the RS line, price levels) are
// opt-in from one toggle row and remembered on this device. Calculations live in domain/technical/chart-layers.js; this file only
// draws them with Lightweight Charts series and series primitives (custom canvas layers, available since 4.1).
import { CHART_LAYERS, resolveLayers, layerFacts } from '../../domain/technical/chart-layers.js';
import { extremeWord } from '../../domain/technical/definitions.js';
import { createStorageGateway } from '../../platform/storage.js';
import { el } from './dom.js';
import { controlSlot } from './stock-chart-controls.js';

const PREF_KEY = 'chart-layer-pref-v1';
const storage = createStorageGateway();
const readPref = () => { try { return JSON.parse(storage.get(PREF_KEY, '') || 'null'); } catch (_) { return null; } };
const writePref = (value) => { try { storage.set(PREF_KEY, JSON.stringify(value)); } catch (_) {} };

// Heights in px: the price chart keeps its 440 px; each study pane (RSI, MACD, RS) is its own chart of PANE_PX under it,
// sharing the time axis (scroll, zoom and crosshair are synced) and a fixed price-axis width so the bars line up.
export const PRICE_PX_DEFAULT = 440;
export const PANE_PX = 120;
export const AXIS_PX = 76;
// [period, line width, line style] of the four averages drawn (six lines in two orange and two
// brown-grey tones could not be told apart). Short to long they step in lightness (chart-quality.css --chart-ma-*), get
// heavier, and the 200-day line is dashed, so colour is not the only cue. The 10- and 100-day averages are still read
// (the order chips, the AI's technical block), not drawn.
export const MA_STYLE = Object.freeze([[5, 1, 0], [20, 1.5, 0], [50, 2, 0], [200, 2.5, 2]]);
// Volume in the Korean count words the page uses elsewhere (1,234만, 1.2억), for the volume strip's one max tick.
export function volumeTickText(value) {
  if (!(value > 0)) return '';
  if (value >= 1e8) return `${(value / 1e8).toFixed(value >= 1e9 ? 0 : 1)}억`;
  if (value >= 1e4) return `${Math.round(value / 1e4).toLocaleString('en-US')}만`;
  return Math.round(value).toLocaleString('en-US');
}

// One point per bar for a series under or beside the candles: a value where there is one and whitespace ({ time }) where
// there is none, so every pane keeps the price chart's bar count (their logical ranges are synced by index) and a missing
// value is a gap, never a 0 or a value from another day.
export function seriesPoints(bars, values, extra = null) {
  return (Array.isArray(bars) ? bars : []).map((bar, i) => {
    const value = values?.[i];
    if (typeof value !== 'number' || !Number.isFinite(value)) return { time: bar.time };
    return extra ? { time: bar.time, value, ...extra(value, i) } : { time: bar.time, value };
  });
}

/** The volume strip: each bar's volume in its candle's colour, whitespace for a bar the provider sent without one. */
export function volumePoints(bars, upColor, downColor) {
  const list = Array.isArray(bars) ? bars : [];
  return seriesPoints(list, list.map((bar) => (bar?.volume >= 0 ? bar.volume : null)), (value, i) => ({ color: list[i].close >= list[i].open ? upColor : downColor }));
}

/**
 * Moves the crosshair of every target to the bar under the source's crosshair. `targets`: [{ chart, series, valueAt(i) }];
 * a target with no value at that bar (or a crosshair that left the plot) clears its own.
 */
export function mirrorCrosshair(param, targets) {
  const i = param?.logical != null ? Math.round(param.logical) : null;
  for (const target of targets) {
    const value = i != null ? target.valueAt(i) : null;
    if (param?.time != null && typeof value === 'number' && Number.isFinite(value)) target.chart.setCrosshairPosition(value, param.time, target.series);
    else target.chart.clearCrosshairPosition?.();
  }
}

// The volume profile's share of the plot width, drawn from the right edge. The recent-bars view leaves at least this much
// empty room right of the last bar, so the profile rows never sit on the latest candles.
export const PROFILE_SHARE = 0.2;
const PROFILE_MAX_PX = 150;
/** The logical range that shows the last `count` bars with the profile's share of the width free right of the last bar. */
export function recentLogicalRange(length, count) {
  const shown = Math.max(1, Math.min(count, length));
  const pad = Math.ceil((PROFILE_SHARE * (shown - 1) + 0.5) / (1 - PROFILE_SHARE)) + 1;
  return { from: Math.max(0, length - shown), to: length - 1 + pad };
}

/** Scale margins (fractions of the price chart's height) for the price and the volume overlay. */
export function chartLayout(pricePx = PRICE_PX_DEFAULT) {
  return { height: pricePx, price: { top: 0.06, bottom: 0.22 }, volume: { top: 0.82, bottom: 0 }, priceRegionBottom: 1 };
}

function withAlpha(color, alpha) {
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  if (hex) return `#${hex[1]}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`;
  const rgb = /^rgba?\(([^)]+)\)$/i.exec(color);
  if (rgb) { const [r, g, b] = rgb[1].split(',').map((part) => part.trim()); return `rgba(${r}, ${g}, ${b}, ${alpha})`; }
  return color;
}

// A series primitive whose single pane view runs `paint(ctx, size)` in media (CSS px) coordinates.
function canvasLayer(paint, zOrder = 'bottom') {
  let request = null;
  const renderer = { draw: (target) => target.useMediaCoordinateSpace(({ context, mediaSize }) => { try { paint(context, mediaSize); } catch (_) {} }) };
  const view = { zOrder: () => zOrder, renderer: () => renderer };
  return { attached: (param) => { request = param.requestUpdate; }, detached: () => { request = null; }, paneViews: () => [view], updateAllViews: () => {}, refresh: () => request?.() };
}

// The analysis slot's layer toggles and read line belong to the chart drawn now: the slot's reset (stock-chart.js) clears
// them before every load, so a failed load does not leave the previous chart's read beside an empty plot. Only the slot's
// own read row: the 시장 지수 cards on the same page carry the class too.
export function clearChartLayers(doc) {
  doc.getElementById('stock-chart-layers')?.remove();
  doc.querySelector('#stock-chart-section .stock-chart-layer-read')?.remove();
}

// `compact` (the market strip): base layers only, no toggle row, the read written into `readHost` and the legend into `legendHost`.
export function attachChartLayers({ doc, root, instance, layers, analysis = null, rs = null, price = (v) => String(v), compact = false, readHost = null, legendHost = null, pricePx = PRICE_PX_DEFAULT }) {
  if (!compact) clearChartLayers(doc);
  if (!instance?.chart || !instance.candles || !layers?.available) return null;
  const { chart, candles, volume, palette, host } = instance;
  // Price labels are drawn inside the plot (the tag layer in render), not on the axis: the library paints a series' last
  // value and a price line's label over the axis tick numbers without hiding the ticks they cover (656.95 over 650.00).
  candles.applyOptions({ lastValueVisible: false });
  const geometry = { plotWidth: null, lastBarRight: null, profileLeft: null, tags: [] };
  const bars = layers.bars;
  const n = bars.length - 1;
  const daily = !!analysis?.available;
  const offered = (layer) => (!layer.daily || daily) && (layer.id !== 'rs' || !!rs);
  const active = compact ? resolveLayers({}) : resolveLayers(readPref());
  for (const layer of CHART_LAYERS) if (!offered(layer)) active[layer.id] = false;
  let owned = { series: [], primitives: [], priceLines: [], panes: [] };
  let levelList = [];

  const ts = () => chart.timeScale();
  const xOf = (index) => ts().logicalToCoordinate(index);
  const spacing = () => { const a = xOf(0), b = xOf(1); return a != null && b != null ? Math.abs(b - a) : 6; };
  const line = (values, color, width, { style = 0, scale = 'right', title = '' } = {}) => {
    const series = chart.addLineSeries({ priceScaleId: scale, color, lineWidth: width, lineStyle: style, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, title });
    series.setData(bars.map((bar, i) => (values[i] == null ? null : { time: bar.time, value: values[i] })).filter(Boolean));
    owned.series.push(series);
    return series;
  };
  const primitive = (series, layer) => { series.attachPrimitive(layer); owned.primitives.push([series, layer]); return layer; };
  const priceLine = (options) => { owned.priceLines.push(candles.createPriceLine({ lineWidth: 1, axisLabelVisible: true, title: '', ...options })); };
  const clear = () => {
    for (const [series, layer] of owned.primitives) { try { series.detachPrimitive(layer); } catch (_) {} }
    for (const series of owned.series) { try { chart.removeSeries(series); } catch (_) {} }
    for (const item of owned.priceLines) { try { candles.removePriceLine(item); } catch (_) {} }
    for (const pane of owned.panes) pane.dispose();
    owned = { series: [], primitives: [], priceLines: [], panes: [] };
  };
  // The fixed axis width lines the price chart up with its study panes; a compact card has no panes, and the reserved
  // 76 px read as an empty strip beside a 330 px plot (chart-scale 2026-11-19), so its axis is as wide as its labels.
  if (!compact) chart.applyOptions({ rightPriceScale: { minimumWidth: AXIS_PX } });

  // One study pane: its own chart under the price chart, time axis hidden except on the last pane, synced both ways.
  const paneHost = (() => {
    if (!host?.insertAdjacentElement) return null;
    host.parentElement?.querySelector?.(':scope > .stock-chart-panes')?.remove();
    const box = el(doc, 'div', null, 'stock-chart-panes');
    host.insertAdjacentElement('afterend', box);
    return box;
  })();
  const LWC = root.LightweightCharts;
  const addPane = (name, valueText) => {
    if (!paneHost || !LWC?.createChart) return null;
    const box = el(doc, 'div', null, 'stock-chart-pane');
    box.style.height = `${PANE_PX}px`;
    box.style.position = 'relative';
    const label = el(doc, 'span', `${name}${valueText ? `  ${valueText}` : ''}`, 'stock-chart-pane-label');
    paneHost.append(box);
    const pane = LWC.createChart(box, {
      autoSize: true,
      layout: { background: { color: 'transparent' }, textColor: palette.text, fontFamily: 'inherit', fontSize: 11, attributionLogo: false },
      grid: { vertLines: { color: palette.grid }, horzLines: { visible: false } },
      rightPriceScale: { borderColor: palette.grid, minimumWidth: AXIS_PX, entireTextOnly: true, scaleMargins: { top: 0.14, bottom: 0.08 } },
      timeScale: { visible: false, borderColor: palette.grid },
      crosshair: { mode: 0 },
      handleScroll: !compact, handleScale: !compact
    });
    box.append(label);
    let syncing = false;
    const fromMain = (range) => { if (syncing || !range) return; syncing = true; pane.timeScale().setVisibleLogicalRange(range); syncing = false; };
    const toMain = (range) => { if (syncing || !range) return; syncing = true; ts().setVisibleLogicalRange(range); syncing = false; };
    ts().subscribeVisibleLogicalRangeChange(fromMain);
    pane.timeScale().subscribeVisibleLogicalRangeChange(toMain);
    const now = ts().getVisibleLogicalRange();
    if (now) pane.timeScale().setVisibleLogicalRange(now);
    const record = { chart: pane, series: null, values: null, dispose: () => { try { ts().unsubscribeVisibleLogicalRangeChange(fromMain); } catch (_) {} try { pane.remove(); } catch (_) {} box.remove(); } };
    // A crosshair on a study pane moves the price chart's and the other panes' crosshairs too.
    pane.subscribeCrosshairMove?.((param) => onCross(param, record));
    owned.panes.push(record);
    return record;
  };
  const paneLine = (pane, values, color, width = 1.5, extra = {}) => {
    const series = pane.chart.addLineSeries({ color, lineWidth: width, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, ...extra });
    series.setData(seriesPoints(bars, values));
    return series;
  };
  // One crosshair across the price chart and every pane, whichever the pointer is on. Setting a crosshair fires that
  // chart's own move event, so the mirroring ignores the events it caused.
  let mirroring = false;
  const mainTarget = { chart, series: candles, valueAt: (i) => bars[i]?.close };
  const paneTarget = (pane) => ({ chart: pane.chart, series: pane.series, valueAt: (i) => pane.values?.[i] });
  const onCross = (param, source = null) => {
    if (mirroring) return;
    const targets = owned.panes.filter((pane) => pane !== source && pane.series).map(paneTarget);
    if (source) targets.unshift(mainTarget);
    mirroring = true;
    try { mirrorCrosshair(param, targets); } finally { mirroring = false; }
  };
  chart.subscribeCrosshairMove?.((param) => onCross(param));

  const render = () => {
    clear();
    const layout = chartLayout(pricePx);
    if (host?.style) host.style.height = `${layout.height}px`;
    chart.priceScale('right').applyOptions({ scaleMargins: layout.price });
    chart.priceScale('volume').applyOptions({ scaleMargins: layout.volume });
    const priceBottom = (size) => size.height;

    // Base: trend areas — a faint wash over each confirmed up/down run and a stronger strip along the top edge.
    if (active.trend) {
      const segments = layers.trend.segments;
      primitive(candles, canvasLayer((ctx, size) => {
        const half = spacing() / 2, bottom = priceBottom(size);
        for (const seg of segments) {
          const x1 = xOf(seg.from), x2 = xOf(seg.to);
          if (x1 == null || x2 == null || x2 + half < 0 || x1 - half > size.width) continue;
          // A trend run is a verdict: the verdict tones, not the candle colours.
          const color = seg.dir === 'up' ? palette.favorable : palette.burden;
          ctx.fillStyle = withAlpha(color, 0.055);
          ctx.fillRect(x1 - half, 0, x2 - x1 + 2 * half, bottom);
          ctx.fillStyle = withAlpha(color, 0.55);
          ctx.fillRect(x1 - half, 0, x2 - x1 + 2 * half, 3);
        }
      }));
    }
    // Base: volume profile — horizontal rows on the right edge;the 70% value area as a faint band and the point
    // of control (POC) as a line across the chart, the standard profile read (the table under the chart names the same rows).
    if (active.profile && layers.profile.available) {
      const { bins, poc, valueArea: va } = layers.profile;
      const max = Math.max(...bins.map((bin) => bin.volume)) || 1;
      primitive(candles, canvasLayer((ctx, size) => {
        const width = Math.min(PROFILE_MAX_PX, size.width * PROFILE_SHARE);
        geometry.profileLeft = size.width - width;
        if (va) {
          const y1 = candles.priceToCoordinate(va.high), y2 = candles.priceToCoordinate(va.low);
          if (y1 != null && y2 != null) { ctx.fillStyle = withAlpha(palette.zone, 0.06); ctx.fillRect(0, y1, size.width, Math.max(1, y2 - y1)); }
        }
        bins.forEach((bin, index) => {
          const y1 = candles.priceToCoordinate(bin.high), y2 = candles.priceToCoordinate(bin.low);
          if (y1 == null || y2 == null) return;
          const w = bin.volume / max * width;
          const inVa = va && index >= va.lowIndex && index <= va.highIndex;
          ctx.fillStyle = withAlpha(palette.zone, index === poc.index ? 0.6 : inVa ? 0.32 : 0.15);
          ctx.fillRect(size.width - w, y1 + 0.5, w, Math.max(1, y2 - y1 - 1));
        });
        const y = candles.priceToCoordinate(poc.price);
        if (y != null) { ctx.fillStyle = withAlpha(palette.zone, 0.75); ctx.fillRect(0, Math.round(y) - 0.5, size.width, 1); }
      }));
    }
    // Base: the volume average line on the volume bars (50 bars; 20 on intraday), so a heavy bar reads at a glance.
    if (layers.volumeAverage?.values?.some((value) => value != null) && volume) {
      line(layers.volumeAverage.values, withAlpha(palette.text, 0.55), 1, { scale: 'volume' });
    }
    // Base: 5·10·20·50·100·200 simple moving averages; 5·10·20 (short) and 20·50·200 (mid/long) drawn heavier, 100 light.
    if (active.ma) for (const [p, width, style] of MA_STYLE) if (bars.length >= p) line(layers.ma[p], palette[`ma${p}`], width, { style });
    if (active.ema821) { line(layers.ema8, palette.ema8, 1.3, { style: 1 }); line(layers.ema21, palette.ema21x, 1.3, { style: 1 }); }
    // Extra: Bollinger bands as a filled area; squeeze spans filled in amber.
    if (active.bands) {
      const { upper, lower } = layers.bands;
      line(upper, withAlpha(palette.band, 0.7), 1);
      line(lower, withAlpha(palette.band, 0.7), 1);
      const spans = layers.squeezes;
      primitive(candles, canvasLayer((ctx) => {
        const fill = (from, to, color) => {
          ctx.beginPath();
          let started = false;
          for (let i = from; i <= to; i++) { const x = xOf(i), y = candles.priceToCoordinate(upper[i]); if (x == null || y == null || upper[i] == null) continue; if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y); }
          for (let i = to; i >= from; i--) { const x = xOf(i), y = candles.priceToCoordinate(lower[i]); if (x == null || y == null || lower[i] == null) continue; ctx.lineTo(x, y); }
          if (started) { ctx.closePath(); ctx.fillStyle = color; ctx.fill(); }
        };
        const first = upper.findIndex((v) => v != null);
        if (first >= 0) fill(first, n, withAlpha(palette.band, 0.07));
        for (const span of spans) fill(Math.max(first, span.from), span.to, withAlpha(palette.squeeze, 0.3));
      }));
    }

    // Price lines: the 52-week high (base), the pivot (VCP), prior-day high/low and the level map (levels), Fibonacci.
    const levels = [];
    if (daily && analysis.high52 > analysis.last.close * 1.002) levels.push([analysis.high52, palette.muted, extremeWord({ basis: 'intraday', span: analysis.rangeLabel || '52주' }), 3]);
    if (daily && active.vcp && analysis.pivot != null) levels.push([analysis.pivot, palette.sma50, '피벗', 0]);
    if (daily && active.levels) { if (analysis.prev?.high != null) levels.push([analysis.prev.high, palette.text, '전일 고가', 1]); if (analysis.prev?.low != null) levels.push([analysis.prev.low, palette.text, '전일 저가', 1]); }
    const near = Math.abs(bars[n].close) * 0.004;
    const placed = [];
    for (const [value, color, title, style] of levels.filter(([value]) => value != null).sort((x, y) => y[0] - x[0])) {
      const group = placed.find((slot) => Math.abs(slot.price - value) <= near);
      if (group) { group.titles.push(title); priceLine({ price: value, color, lineStyle: style, axisLabelVisible: false }); continue; }
      placed.push({ price: value, color, style, titles: [title] });
    }
    // Every label is a tag in the plot (the axis keeps only its ticks): the last close first, then the lines.
    const last = bars[n];
    const tags = [{ price: last.close, color: last.close >= last.open ? palette.up : palette.down, text: price(last.close), solid: true, kind: 'close' }];
    for (const slot of placed) {
      priceLine({ price: slot.price, color: slot.color, lineStyle: slot.style, axisLabelVisible: false });
      tags.push({ price: slot.price, color: slot.color, text: `${slot.titles.join('·')} ${price(slot.price)}`, kind: 'level' });
    }
    if (active.levels) for (const level of levelList) priceLine({ price: level.price, color: palette.zone, lineStyle: 1, axisLabelVisible: false });
    if (active.fib && layers.fib.available) {
      for (const level of layers.fib.levels) {
        const color = withAlpha(palette.fib, level.ratio === 0 || level.ratio === 1 ? 0.9 : 0.75);
        priceLine({ price: level.price, color, lineStyle: level.ratio === 0.5 || level.ratio === 0.618 ? 0 : 2, axisLabelVisible: false });
        tags.push({ price: level.price, color, text: `${(level.ratio * 100).toFixed(1)}%`, kind: 'fib' });
      }
    }
    primitive(candles, canvasLayer((ctx, size) => {
      geometry.plotWidth = size.width;
      const lastX = xOf(n);
      geometry.lastBarRight = lastX == null ? null : lastX + spacing() / 2;
      ctx.font = `11px ${root.getComputedStyle?.(doc.body)?.fontFamily || 'sans-serif'}`;
      const h = 16;
      const boxes = tags.map((tag) => ({ tag, y: candles.priceToCoordinate(tag.price) })).filter((box) => box.y != null && box.y >= 0 && box.y <= size.height)
        .sort((a, b) => a.y - b.y);
      let bottom = -Infinity;
      geometry.tags = [];
      for (const box of boxes) {
        const w = Math.ceil(ctx.measureText(box.tag.text).width) + 10;
        const top = Math.max(box.y - h / 2, bottom + 1);
        bottom = top + h;
        const x = size.width - w - 1;
        ctx.fillStyle = box.tag.solid ? box.tag.color : withAlpha(palette.grid, 0.92);
        ctx.fillRect(x, top, w, h);
        if (!box.tag.solid) { ctx.strokeStyle = box.tag.color; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, top + 0.5, w - 1, h - 1); }
        ctx.fillStyle = box.tag.solid ? '#ffffff' : palette.text;
        ctx.textBaseline = 'middle';
        ctx.fillText(box.tag.text, x + 5, top + h / 2 + 0.5);
        geometry.tags.push({ kind: box.tag.kind, text: box.tag.text, x, y: top, w, h });
      }
      // The volume strip has no axis of its own; one tick names the largest volume in view at the height it reaches.
      const view = ts().getVisibleLogicalRange?.();
      if (volume && view) {
        let most = 0;
        for (let i = Math.max(0, Math.floor(view.from)); i <= Math.min(n, Math.ceil(view.to)); i += 1) most = Math.max(most, bars[i]?.volume || 0);
        const y = most > 0 ? volume.priceToCoordinate(most) : null;
        if (y != null && y > 0 && y < size.height) {
          ctx.fillStyle = withAlpha(palette.text, 0.7);
          ctx.fillRect(0, Math.round(y) - 0.5, 6, 1);
          ctx.textBaseline = 'middle';
          ctx.fillText(`거래량 최대 ${volumeTickText(most)}`, 9, y);
          geometry.volumeTick = { y, value: most };
        }
      }
    }, 'top'));

    // Markers: VCP contractions and the breakout, event signals, divergences. The latest of each label keeps its text.
    const markers = [];
    if (daily && active.vcp && analysis.vcp?.valid) for (const step of analysis.vcp.contractions) markers.push({ time: bars[step.lowIndex].time, position: 'belowBar', color: palette.sma50, shape: 'arrowUp', text: `수축 -${step.depth.toFixed(1)}%` });
    if (daily && active.vcp && analysis.state === 'breakout') markers.push({ time: analysis.last.time, position: 'aboveBar', color: palette.favorable, shape: 'arrowDown', text: '피벗 돌파' });
    if (daily && active.signals) {
      const tone = { favorable: palette.favorable, burden: palette.burden, neutral: palette.muted };
      for (const event of analysis.events || []) markers.push({ time: bars[event.index].time, position: event.position, color: tone[event.tone] || palette.muted, shape: event.position === 'aboveBar' ? 'arrowDown' : 'arrowUp', text: event.text });
    }
    if (active.divergence) {
      for (const d of layers.divergences) {
        const color = d.kind === 'bullish' ? palette.favorable : palette.burden;
        const seg = chart.addLineSeries({ color, lineWidth: 2, lineStyle: 0, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
        seg.setData([{ time: bars[d.from].time, value: d.priceFrom }, { time: bars[d.to].time, value: d.priceTo }]);
        owned.series.push(seg);
        markers.push({ time: bars[d.to].time, position: d.kind === 'bullish' ? 'belowBar' : 'aboveBar', color, shape: d.kind === 'bullish' ? 'arrowUp' : 'arrowDown', text: d.kind === 'bullish' ? '강세 다이버전스' : '약세 다이버전스' });
      }
    }
    const byTime = (a, b) => (a.time > b.time ? 1 : a.time < b.time ? -1 : 0);
    const labelled = new Set();
    for (const marker of [...markers].sort((a, b) => byTime(b, a))) { if (labelled.has(marker.text)) marker.text = ''; else labelled.add(marker.text); }
    candles.setMarkers(markers.sort(byTime));

    // Study panes, in a fixed order: RSI, MACD, relative strength.
    if (active.rsi) {
      const { overbought, oversold } = layers.rsiBands;
      const pane = addPane('RSI 14', layers.rsi[n] != null ? layers.rsi[n].toFixed(1) : '');
      if (pane) {
        const fixed = () => ({ priceRange: { minValue: 0, maxValue: 100 } });
        pane.series = paneLine(pane, layers.rsi, palette.rsi, 1.5, { autoscaleInfoProvider: fixed, priceFormat: { type: 'price', precision: 0, minMove: 1 } });
        pane.values = layers.rsi;
        for (const [value, style] of [[overbought, 2], [50, 1], [oversold, 2]]) pane.series.createPriceLine({ price: value, color: palette.muted, lineWidth: 1, lineStyle: style, axisLabelVisible: true, title: '' });
        if (active.divergence) for (const d of layers.divergences) {
          const seg = pane.chart.addLineSeries({ color: d.kind === 'bullish' ? palette.favorable : palette.burden, lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, autoscaleInfoProvider: fixed });
          seg.setData([{ time: bars[d.from].time, value: d.rsiFrom }, { time: bars[d.to].time, value: d.rsiTo }]);
        }
      }
    }
    if (active.macd) {
      const { line: macdLine, signal, hist } = layers.macd;
      const digits = Math.abs(macdLine[n] ?? 0) >= 100 ? 0 : 2;
      const pane = addPane('MACD 12·26·9', macdLine[n] != null ? macdLine[n].toFixed(digits) : '');
      if (pane) {
        const histogram = pane.chart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
        histogram.setData(seriesPoints(bars, hist, (value, i) => ({ color: withAlpha(value >= 0 ? palette.up : palette.down, hist[i - 1] != null && Math.abs(value) < Math.abs(hist[i - 1]) ? 0.3 : 0.6) })));
        pane.series = paneLine(pane, macdLine, palette.macd, 1.3);
        pane.values = macdLine;
        paneLine(pane, signal, palette.signal, 1.1);
        pane.series.createPriceLine({ price: 0, color: palette.muted, lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: '' });
      }
    }
    if (active.rs && rs) {
      const pane = addPane(`상대강도 ÷ ${analysis?.benchmarkLabel || '지수'}`, rs.points.at(-1)?.value?.toFixed(1) || '');
      if (pane) {
        const series = pane.chart.addLineSeries({ color: palette.rs, lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, priceFormat: { type: 'price', precision: 1, minMove: 0.1 } });
        const byTime = new Map(rs.points.map((point) => [point.time, point.value]));
        pane.values = bars.map((bar) => byTime.get(bar.time) ?? null);
        series.setData(seriesPoints(bars, pane.values));
        if (rs.highs.length) series.setMarkers(rs.highs.map((time) => ({ time, position: 'inBar', color: palette.rs, shape: 'circle', size: 0.6 })));
        pane.series = series;
      }
    }
    // Only the bottom chart shows dates.
    const lastPane = owned.panes.at(-1);
    chart.applyOptions({ timeScale: { visible: !lastPane } });
    if (lastPane) lastPane.chart.applyOptions({ timeScale: { visible: true, timeVisible: typeof bars[0]?.time === 'number', secondsVisible: false, borderColor: palette.grid, ...(typeof bars[0]?.time === 'number' ? {} : { tickMarkFormatter: (time, type) => (type === 2 && typeof time === 'string' ? `${Number(time.slice(5, 7))}/${Number(time.slice(8, 10))}` : null) }) } });
    syncLegend();
    syncRead();
  };

  // The toggle row: base chips first (on by default), then the extra chips (off by default).
  const row = el(doc, 'div', null, 'stock-chart-layers');
  row.id = 'stock-chart-layers';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', '차트 레이어');
  const group = (label, tier) => {
    const box = el(doc, 'div', null, 'sx-seg stock-chart-layer-group');
    box.dataset.tier = tier;
    box.append(el(doc, 'span', label, 'stock-chart-layer-label'));
    for (const layer of CHART_LAYERS.filter((item) => item.tier === tier)) {
      if (!offered(layer)) continue;
      const button = el(doc, 'button', layer.label);
      button.type = 'button';
      button.dataset.layer = layer.id;
      button.title = layer.title;
      button.setAttribute('aria-pressed', String(!!active[layer.id]));
      button.addEventListener('click', () => {
        active[layer.id] = !active[layer.id];
        button.setAttribute('aria-pressed', String(active[layer.id]));
        writePref(active);
        render();
      });
      box.append(button);
    }
    return box;
  };
  row.append(group('기본', 'base'), group('추가 이평선', 'ma'), group('보조 지표', 'extra'));
  const read = readHost || el(doc, 'div', null, 'stock-chart-layer-read');
  read.setAttribute('aria-live', 'polite');
  // The toggle row goes into the slot's display controls, the read first under the chart (stock-chart-controls.js).
  if (!compact) { controlSlot(doc, 'layers')?.append(row); controlSlot(doc, 'reads')?.prepend(read); }

  function syncRead() {
    // A compact index card names its trend in its head (market-charts.js barsChartReading, the same bars and classifier),
    // so its chips leave the trend out.
    const chips = layerFacts(layers, active, bars, price).filter((chip) => !compact || chip.id !== 'trend');
    // Read-only facts are plain text items (chart-read), apart in form from the setting chips, which are buttons with ×.
    read.replaceChildren(...chips.map((chip) => { const span = el(doc, 'span', chip.text, `chart-read is-${chip.tone}`); span.dataset.fact = chip.id; if (chip.title) span.title = chip.title; return span; }));
    read.hidden = !chips.length;
  }
  function syncLegend() {
    // One key line above the plot (a card's host, or the slot's legend moved over its canvas): the averages
    // with their own stroke (weight, dash), then what the shaded bands mean. The band meaning sat in a legend under the fold.
    const legend = compact ? legendHost : doc.querySelector?.('#stock-chart-section .stock-chart-legend');
    if (!legend) return;
    if (!compact && host?.parentElement && legend.parentElement === host.parentElement && legend.nextElementSibling !== host) host.before(legend);
    const items = [];
    // The swatch is drawn (a border in the line's colour, dashed for the 200-day line); the words are text, never CSS content.
    const item = (glyph, color, text, title = '', swatch = null) => {
      const span = el(doc, 'span', null, 'lg-item');
      const mark = el(doc, 'span', swatch ? null : glyph, swatch ? `lg-swatch${swatch}` : null); mark.style.color = color; mark.setAttribute('aria-hidden', 'true');
      if (swatch) mark.style.borderTopWidth = `${Math.max(1, Math.round(swatch === ' is-band' ? 2 : glyph))}px`;
      span.append(mark, doc.createTextNode(swatch ? text : ` ${text}`));
      if (title) span.title = title;
      items.push(span);
    };
    if (active.ma) {
      const drawn = MA_STYLE.filter(([p]) => bars.length >= p);
      if (drawn.length) items.push(el(doc, 'span', '이동평균', 'lg-item lg-title'));
      for (const [p, width, style] of drawn) item(width, palette[`ma${p}`], String(p), `${p}봉 단순 이동평균`, style ? ' is-dashed' : '');
    }
    if (active.ema821) { item('┈', palette.ema8, 'EMA 8'); item('┈', palette.ema21x, 'EMA 21'); }
    if (active.trend) {
      const why = '배경 면: 추세 조건이 3거래일 이상 이어진 구간';
      item(2, palette.favorable, '상승 추세 구간', why, ' is-band');
      item(2, palette.burden, '하락 추세 구간', why, ' is-band');
    }
    if (active.profile) item('▮', palette.zone, '매물대 · POC', '오른쪽 막대: 가격대별 거래량, 실선: 가장 많이 거래된 가격대(POC), 옅은 띠: 거래의 70%가 몰린 가치 영역');
    if (layers.volumeAverage?.values?.some((value) => value != null)) item('─', withAlpha(palette.text, 0.55), `거래량 ${layers.volumeAverage.period}봉 평균`);
    if (active.signals) item('▲▼', palette.muted, '신호', '8일 EMA 이탈·회복, 거래량 갭, 변동성 압축, 과열');
    if (active.vcp) item('━', palette.sma50, '피벗 · ▲ 수축');
    if (active.bands) item('▒', palette.band, '볼린저 · 수렴', '진한 노란 면: 밴드 폭이 6개월 최저인 수렴 구간');
    if (active.fib) item('┄', palette.fib, '피보나치');
    if (active.divergence) item('╱', palette.muted, '다이버전스');
    if (active.levels) item('┈', palette.zone, '가격 레벨');
    legend.replaceChildren(...items);
  }

  // The coach section's "show every level" toggle calls this; `reveal` turns the layer on for a user action.
  instance.setLevels = (list = [], { reveal = false } = {}) => {
    levelList = Array.isArray(list) ? list : [];
    if (reveal && !active.levels) {
      active.levels = true;
      row.querySelector('[data-layer="levels"]')?.setAttribute('aria-pressed', 'true');
      writePref(active);
    }
    render();
  };
  instance.layers = { active: () => ({ ...active }), render, geometry: () => ({ ...geometry, tags: geometry.tags.map((tag) => ({ ...tag })) }), dispose: () => { clear(); paneHost?.remove(); try { chart.unsubscribeCrosshairMove?.(onCross); } catch (_) {} } };
  render();
  if (!compact) root.__aioChartLayers = { active: () => ({ ...active }) };
  return { active };
}
