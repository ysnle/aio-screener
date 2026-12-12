// v61.02 review x4-hold: one owner for the bp → %p arithmetic and the axis tick rule, and 재무 한눈에's period and cash
// labels. Each case fails on the code before the change.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const source = (rel) => readFileSync(path.join(root, rel), 'utf8');

  // 1. bp → %p: face-terms.js faceUnits / faceCreditTerms read credit-units.js spreadFace; the two agree on every value.
  const terms = await load('src/domain/content/face-terms.js');
  const units = await load('src/domain/market/credit/credit-units.js');
  for (const bp of [0, 5, 38, 365, 1250, -12]) {
    ok(terms.faceUnits(`${bp}bp`) === units.spreadFace(bp), `v61.02 faceUnits and spreadFace agree on ${bp}bp`, `${terms.faceUnits(`${bp}bp`)} vs ${units.spreadFace(bp)}`);
    if (bp >= 0) ok(terms.faceCreditTerms(`하이일드 ${bp}bp`) === `${terms.HY_SPREAD_FACE} ${units.spreadFace(bp)}`, `v61.02 faceCreditTerms names the spread level ${bp}bp in spreadFace's figure`, terms.faceCreditTerms(`하이일드 ${bp}bp`));
  }
  ok(terms.faceUnits('+1,250bp, -12bp') === '+12.50%p, -0.12%p', 'v61.02 faceUnits keeps the written sign and reads thousands', terms.faceUnits('+1,250bp, -12bp'));
  const faceSrc = source('src/domain/content/face-terms.js');
  ok(/import \{ spreadFace \} from '\.\.\/market\/credit\/credit-units\.js'/.test(faceSrc) && !/\/ 100\)\.toFixed\(2\)/.test(faceSrc),
    'v61.02 face-terms.js has no bp → %p arithmetic of its own (credit-units.js spreadFace owns it)');

  // 1b. index.html's first-paint verdict script cannot import face-terms.js; its inline rule gives faceUnits' figures.
  const inline = source('index.html').match(/var U=(function\(s\)\{return String\(s\)\.replace\(.*?\}\)\});/);
  ok(!!inline, 'v61.02 the first-paint story lines pass through an inline bp → %p rule');
  if (inline) {
    const U = new Function(`return ${inline[1]}`)();
    for (const text of ['하이일드 국채 대비 추가 금리 20거래일 +35bp', '10년물 -12bp, 2년물 +1,250bp', '348bp → 365bp (+17bp)', '0bp', '5.5%'])
      ok(U(text) === terms.faceUnits(text), `v61.02 the first-paint rule matches faceUnits on "${text}"`, `${U(text)} vs ${terms.faceUnits(text)}`);
  }

  // 2. Axis ticks: one pure rule in domain/shared/axis-ticks.js, read by the trend chart and the RRG scatter.
  const ticks = await load('src/domain/shared/axis-ticks.js');
  const chart = await load('src/ui/components/trend-chart.js');
  ok(chart.axisDomain === ticks.axisDomain && chart.AXIS_TICKS === ticks.AXIS_TICKS && chart.AXIS_FILL === ticks.AXIS_FILL && chart.AXIS_PAD === ticks.AXIS_PAD,
    'v61.02 trend-chart.js re-exports the axis rule of axis-ticks.js (one owner)');
  ok(ticks.niceStep(7, 5) === 2 && ticks.niceStep(12, 4) === 5 && ticks.niceStep(0.9, 5) === 0.2 && ticks.niceStep(110, 4) === 50, 'v61.02 niceStep keeps the 1/2/2.5/5/10 round steps');
  const rrgSrc = source('src/domain/themes/rrg.js');
  const chartSrc = source('src/ui/components/trend-chart.js');
  ok(/from '\.\.\/shared\/nice-step\.js'/.test(rrgSrc) && ticks.niceStep === (await load('src/domain/shared/nice-step.js')).niceStep && !/function niceStep/.test(rrgSrc) && !/function niceStep|function axisDomain/.test(chartSrc),
    'v61.02 neither rrg.js nor trend-chart.js keeps its own copy of the tick rule');
  const rrg = await load('src/domain/themes/rrg.js');
  const axes = rrg.rrgAxisDomain([{ rsRatio: 96.2, rsMomentum: 101.4 }, { rsRatio: 104.8, rsMomentum: 98.9 }]);
  ok(axes.x.min <= 96.2 && axes.x.max >= 104.8 && axes.x.ticks.includes(100) && axes.x.step === 2 && axes.y.ticks.includes(100),
    'v61.02 the RRG axes still span the points and the 100 line at a round step', JSON.stringify(axes.x));

  // 3. 재무 한눈에: figures of different periods carry the period in their title; the cash figure is named for its concept.
  const { moneyGlance, TTM_SPAN, cashHeldName } = await load('src/domain/entity/company-overview.js');
  const quarters = [['2024-10-27', 35.1e9, 19.3e9], ['2025-01-26', 39.3e9, 22.1e9], ['2025-04-27', 44.1e9, 18.8e9], ['2025-07-27', 46.7e9, 26.4e9],
    ['2025-10-26', 57.0e9, 31.9e9], ['2026-01-25', 68.1e9, 43.0e9], ['2026-04-26', 81.6e9, 58.3e9], ['2026-07-26', 96.2e9, 59.7e9]]
    .map(([periodEnd, revenue, netIncome]) => ({ periodEnd, revenue, netIncome, basis: 'r' }));
  const marginCash = (cash) => ({ state: 'ready', label: 'FY2026', periodEnd: '2026-01-25', capital: { fcf: 96.7e9 }, cash });
  const fy = { symbol: 'NVDA', fiscalPeriodEnd: '2026-01-25', observedAt: '2026-01-25', revGrowth: 65, margin: 56 };
  const mixed = moneyGlance({ symbol: 'NVDA', fundamentals: fy, quarters, marginCash: marginCash({ cash: 10.6e9, shortTermInvestments: null, liquid: 10.6e9, debt: 8.47e9, net: null, debtBasis: 'long-term' }) });
  const titles = mixed.rows.map((row) => row.title);
  ok(titles[0] === `매출 성장(${TTM_SPAN})` && titles[1] === `순이익률(${TTM_SPAN})` && titles[2] === '잉여현금흐름(FY2026)' && titles[3] === '현금 및 현금성자산(FY2026)',
    'v61.02 four-quarter figures beside fiscal-year figures each name their period', JSON.stringify(titles));
  ok(!mixed.rows.some((row) => /보유 현금/.test(row.title)) && !/현금 및 현금성자산/.test(mixed.rows[3].lines[0][1]),
    'v61.02 cash without short-term investments is named 현금 및 현금성자산, said once', JSON.stringify(mixed.rows[3]));
  const oneYear = moneyGlance({ symbol: 'AAPL', fundamentals: { symbol: 'AAPL', fiscalPeriodEnd: '2026-09-26', observedAt: '2026-09-26', revGrowth: 15.1, margin: 27.6 },
    marginCash: { ...marginCash({ cash: 30e9, shortTermInvestments: 26.7e9, liquid: 56.7e9, debt: 78.1e9, net: -21.4e9, debtBasis: 'long-term' }), label: 'FY2026', periodEnd: '2026-09-26' } });
  ok(oneYear.rows.map((row) => row.title).join() === '매출 성장,순이익률,잉여현금흐름,현금과 부채' && /현금·단기투자 567억 달러/.test(oneYear.rows[3].lines[0][1]),
    'v61.02 figures of one fiscal year keep plain titles; tagged short-term investments are named with the cash', JSON.stringify(oneYear.rows.map((row) => [row.title, row.lines[0][1]])));
  ok(cashHeldName({ shortTermInvestments: 0 }) === '현금·단기투자' && cashHeldName({ shortTermInvestments: null }) === '현금 및 현금성자산', 'v61.02 one name for the cash figure');
  await heldRelease({ root, load, fail });
}

// v61.02 follow-up (x4-hold): every first-paint hold is released by one rule when its data never lands; 오늘's head and
// 브리핑's AI head hold their place; the stale notice that arrives after the paint floats; one cash name on the 재무 card.
export async function heldRelease({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const source = (rel) => readFileSync(path.join(root, rel), 'utf8');
  const { createLazyPage } = await load('src/app/router.js');
  const fakeDoc = () => { const page = { dataset: {}, querySelector: () => null, prepend() {} };
    return { page, doc: { getElementById: (id) => (id === 'page-breadth' ? page : null), createElement: () => ({ dataset: {}, setAttribute() {}, append() {} }) } }; };
  const failed = fakeDoc();
  createLazyPage({ route: 'breadth', loader: () => Promise.reject(new Error('net')), factory: (m) => m, retryDelaysMs: [] }).mount({ documentRef: failed.doc, runtimeRoot: {} });
  await new Promise((resolve) => setTimeout(resolve, 30));
  ok(failed.page.dataset.aioRouteModuleState === 'failed' && failed.page.dataset.aioHolds === 'off', 'v61.02 a screen whose module fails releases its holds at once', JSON.stringify(failed.page.dataset));
  const ready = fakeDoc();
  createLazyPage({ route: 'breadth', loader: () => Promise.resolve({ mount: () => () => {} }), factory: (m) => m }).mount({ documentRef: ready.doc, runtimeRoot: {} });
  await new Promise((resolve) => setTimeout(resolve, 30));
  ok(ready.page.dataset.aioRouteModuleState === 'ready' && ready.page.dataset.aioHolds == null && ready.page.__aioHoldTimer,
    'v61.02 a mounted screen keeps its holds for its data and schedules their release', JSON.stringify(ready.page.dataset));
  clearTimeout(ready.page.__aioHoldTimer);
  ok(/\.page\[data-aio-holds="off"\] \{ --held: 0; \}/.test(source('src/ui/styles/soft-ui.css')), 'v61.02 one rule turns every hold off (--held: 0)');
  // Every hold this stream added scales with --held, so the release rule reaches it.
  const holdFiles = ['briefing-report.css', 'chart-quality.css', 'news-page.css', 'themes-page.css', 'v2-market.css', 'v2-screener.css', 'v2-today.css'];
  const holdPattern = /(\[data-pending\]|#rates-hub:empty|#rates-curve:empty|#rates-curve-fact:empty|#rates-next-watch:empty|#news-story:empty|#themes-rotation:empty|#charts-conclusion:empty|#macro-axes:empty|#regime-board:empty|#breadth-read:empty|#sentiment-synthesis:empty|scr-result-held:empty|home-index-strip:empty|#home-date-label:empty)[^{]*\{[^}]*(min-height|margin-bottom|--news-ev-hold): (?!calc\([^)]*var\(--held)/;
  for (const file of holdFiles) {
    const bad = source(`src/ui/styles/${file}`).split('\n').filter((line) => holdPattern.test(line) && !/var\(--held/.test(line));
    ok(!bad.length, `v61.02 ${file}: every first-paint hold scales with --held`, bad.join(' / '));
  }
  // 오늘: the boot record's slot holds the head until paintHeadline lands; the head's swap clears the hold.
  const today = source('src/ui/styles/v2-today.css');
  const html = source('index.html');
  ok(/id="home-hero-desc"[^>]*data-pending/.test(html) && /#home-hero-desc\[data-pending\]:empty \+ #home-hero-first \{ display: flex; min-height: calc\(\d+px \* var\(--held, 1\)\)/.test(today)
    && /delete host\.dataset\.pending;\s*host\.hidden = false;/.test(source('src/ui/components/home-face.js')), 'v61.02 오늘 holds the head from the first paint and releases it in the same swap');
  // A missing reading must not reserve a blank area above the session evidence.
  const intro = html.slice(html.indexOf('id="briefing-read"'), html.indexOf('id="briefing-hero"'));
  ok(intro.includes('briefing-read-headline') && !intro.includes('data-market-analysis-sink'), 'the briefing opening is independent of late AI');
  // The day's line is decided with the closes in hand (shown then withdrawn, it moved 오늘 47px).
  ok(/if \(!shownClose\) return;/.test(source('src/ui/components/home-status-surface.js')), 'v61.02 오늘의 한 문장 waits for the closes before it shows');
  // The stale notice: in its slot when known before the first paint, over the screen's foot after it.
  const surface = source('src/ui/components/data-status-surface.js');
  ok(/function _showNotice\(el, display\)/.test(surface) && /window\.AIO\.showNotice\(?\s*\|\|[^\n]*\(_staleBanner, 'flex'\)/.test(source('js/aio-data.js')) && !/(banner|el|w)\.style\.display = 'block'/.test(surface.replace(/function _showNotice[\s\S]*?\n  \}/, ''))
    && /#snapshot-stale-warning\[data-place="overlay"\] \{ position: fixed;/.test(source('src/ui/styles/ui-states.css')), 'v61.02 every stale-notice writer places it through _showNotice; a late one floats');
  // 재무 card: the cash figure's name is company-overview.js cashHeldName, not a copy.
  const cards = source('src/ui/components/fundamental-analysis-cards.js');
  ok(/const what = cashHeldName\(cash\)/.test(cards) && !/'현금성 자산'/.test(cards), 'v61.02 the 재무 card names cash with cashHeldName');
}
