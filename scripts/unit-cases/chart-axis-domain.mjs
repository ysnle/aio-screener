// The trend chart's value axis (v60.86 Friday replay, 기술적 분석 › 시장 지수): the SOXX card's price ~138 drew on a
// 0-400 axis (a flat line) and 나스닥 100 on 20,000-40,000, because the domain was stretched to at most three round ticks.
// Rule: the domain is the drawn range (line, averages, level lines) padded, never stretched to zero for a price line, and
// the drawn range fills most of the height; ticks are three to five round values inside it (v61.02, review C-05: the
// three-tick ceiling left NVDA's year with $150 and $200 under a $239 high).
export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { createTrendChart, axisDomain, AXIS_FILL } = await load('src/ui/components/trend-chart.js');
  const makeNode = (tag) => ({ tag, attrs: {}, children: [], style: {}, textContent: '', className: '', setAttribute(key, value) { this.attrs[key] = String(value); }, getAttribute(key) { return this.attrs[key]; }, append(...kids) { this.children.push(...kids); }, appendChild(kid) { this.children.push(kid); return kid; }, addEventListener() {}, getBoundingClientRect() { return { left: 0, top: 0, width: 520, height: 210 }; } });
  const doc = { createElement: makeNode, createElementNS: (ns, tag) => makeNode(tag) };
  const walk = (node, out = []) => { out.push(node); (node.children || []).forEach((kid) => walk(kid, out)); return out; };
  // A two-year fund line from ~95 to ~205 that ends near 138, with its 50- and 200-day lines (the SOXX card's shape).
  const dates = [];
  for (let t = Date.parse('2024-12-02T12:00:00Z'); t <= Date.parse('2026-12-04T12:00:00Z'); t += 86400000) if (![0, 6].includes(new Date(t).getUTCDay())) dates.push(new Date(t).toISOString().slice(0, 10));
  const price = dates.map((date, i) => ({ date, value: 150 + Math.sin(i / 40) * 55 - (i > dates.length - 30 ? 15 : 0) }));
  const avg = (n) => price.map((point, i) => ({ date: point.date, value: price.slice(Math.max(0, i - n + 1), i + 1).reduce((s, p) => s + p.value, 0) / Math.min(n, i + 1) }));
  const chart = createTrendChart(doc, { series: price, refLines: [132], format: (v) => v.toFixed(0), guide: { series: avg(50), label: '50일선' }, longGuide: { series: avg(200), label: '200일선' }, label: 'SOXX 종가' });
  const ticks = walk(chart).filter((node) => node.tag === 'text' && node.attrs.class === 'trend-chart-axis' && node.attrs['text-anchor'] === 'end').map((node) => Number(String(node.textContent).replace(/,/g, '')));
  ok(ticks.length >= 3 && ticks.length <= 5, `v61.02 three to five value ticks (${ticks})`);
  ok(!ticks.includes(0) && Math.max(...ticks) < 260, `v60.86 a price line is not drawn on a 0-based or doubled axis (${ticks})`);
  const values = [...price, ...avg(50), ...avg(200)].map((point) => point.value).concat(132);
  const axis = axisDomain(values);
  const fill = (Math.max(...values) - Math.min(...values)) / (axis.hi - axis.lo);
  ok(fill >= AXIS_FILL, `v60.86 the drawn range fills at least ${AXIS_FILL} of the axis (${fill.toFixed(2)})`);
  ok(axis.lo > 0 && axis.ticks.every((tick) => tick >= axis.lo && tick <= axis.hi), `v60.86 ticks inside the padded domain (${JSON.stringify(axis)})`);
  // The 나스닥 100 card: 20,500-31,224 must not draw on 20,000-40,000.
  const ndx = axisDomain([20500, 26895, 31224, 30000]);
  ok(ndx.hi < 35000 && (31224 - 20500) / (ndx.hi - ndx.lo) >= AXIS_FILL, `v60.86 the Nasdaq 100 range is not padded to 40,000 (${JSON.stringify(ndx)})`);
  // A share that fills 0-100 keeps its round ends: 5-95% reads 0, 25, 50, 75, 100.
  const share = axisDomain([5, 95, 55]);
  ok(share.lo === 0 && share.hi === 100 && share.ticks.length === 5, `v61.02 a well-filled round-tick domain keeps its round ends (${JSON.stringify(share)})`);
}
