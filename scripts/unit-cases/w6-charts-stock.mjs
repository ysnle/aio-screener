// v61.02 review stream w6 (charts and the stock page, REVIEW-HANDOFF-v6101.md C-03/04/05/06/08/09/15/19, C-12 stock half,
// A-08 high half). Each case is a thing the 12/10 screens printed and the rule that now owns it.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const text = (file) => readFileSync(path.join(root, file), 'utf8');

  // C-05: NVDA's year (closes 110-243) drew two ticks, $150 and $200, under a $239 high. The shared axis gives 3-5 round
  // ticks whose ends sit within one step of the data's ends.
  const { axisDomain, AXIS_TICKS } = await load('src/ui/components/trend-chart.js');
  for (const values of [[110, 243], [110, 239.24, 125.57], [20500, 31224], [3500, 5500]]) {
    const axis = axisDomain(values);
    const step = axis.ticks[1] - axis.ticks[0];
    const lo = Math.min(...values); const hi = Math.max(...values);
    ok(axis.ticks.length >= AXIS_TICKS.min && axis.ticks.length <= AXIS_TICKS.max, `v61.02 three to five value ticks for ${values}`, JSON.stringify(axis.ticks));
    ok(axis.ticks[0] <= lo + step && axis.ticks[0] >= lo - step && axis.ticks.at(-1) >= hi - step && axis.ticks.at(-1) <= hi + step,
      `v61.02 the first and last tick sit within one step of the data's ends for ${values}`, JSON.stringify(axis));
  }
  ok(axisDomain([3500, 5500], { maxTicks: 4 }).ticks.length >= 3, 'v61.02 a short chart still gets three ticks');

  // C-09: one change formatter — sign always, one decimal, no arrow in place of the sign.
  const number = await load('src/domain/shared/number.js');
  ok(number.changeText(-5.46) === '-5.5%' && number.changeText(1.234) === '+1.2%' && number.changeText(0.04) === '0.0%' && number.changeText(null) === '—',
    'v61.02 changeText writes a signed one-decimal percent', [-5.46, 1.234, 0.04, null].map(number.changeText).join(' '));
  ok(number.changeDirection(-5.46) === 'down' && number.changeDirection(0.04) === null && number.changeDirection(0.06) === 'up',
    'v61.02 changeDirection agrees with the printed digits', [-5.46, 0.04, 0.06].map(number.changeDirection).join(' '));
  for (const file of ['src/ui/pages/entity.js', 'src/ui/components/market-candles.js', 'src/ui/components/stock-chart.js']) {
    ok(!/[▲▼]\s*\$\{|signedText\([^)]*,\s*2,\s*'%'\)/.test(text(file)), `v61.02 ${file} prints a price change through changeText`);
  }

  // C-03: verdict words were painted with the falling-price colour. A verdict carries favorable/neutral/burden; only a
  // price change (and the volume chip, which reports the bar's direction) carries up/down.
  const tones = await load('src/domain/technical/verdict-tone.js');
  ok(tones.verdictTone('favorable') === 'favorable' && tones.verdictTone('burden') === 'burden' && tones.verdictTone('down') === 'neutral' && tones.verdictTone(undefined) === 'neutral',
    'v61.02 verdictTone maps to the three verdict tones only');
  ok(tones.sideTone('up') === 'favorable' && tones.sideTone('down') === 'burden' && tones.sideTone('flat') === 'neutral', 'v61.02 a side reads as a verdict tone');
  const charts = await load('src/domain/technical/market-charts.js');
  const days = (n, f) => Array.from({ length: n }, (_, i) => { const close = f(i); return { time: new Date(Date.parse('2025-06-02T12:00:00Z') + i * 86400000).toISOString().slice(0, 10), open: close - 0.3, high: close + 1, low: close - 1, close, volume: 1e6 }; });
  for (const [name, bars] of [['rising', days(320, (i) => 100 + i * 0.3)], ['falling', days(320, (i) => 300 - i * 0.5)]]) {
    const card = charts.barsChartReading({ bars, field: 'spx', label: 'S&P 500', symbol: 'SPY', history: [] });
    const used = [card?.tone, ...(card?.lines || []).map((line) => line.tone)].filter((tone) => tone != null);
    ok(used.length > 0 && used.every((tone) => tones.VERDICT_TONES.includes(tone)), `v61.02 the ${name} index card's verdict tones are favorable/neutral/burden`, used.join(','));
    // A-08: the card's year high is a close and says so.
    ok((card?.numbers || []).some(([label]) => label === '1년 종가 고점'), `v61.02 the ${name} card names its year high a closing high`, (card?.numbers || []).map(([label]) => label).join(','));
  }
  const layers = await load('src/domain/technical/chart-layers.js');
  const wave = days(300, (i) => 100 + 10 * Math.sin(i / 9) + i * 0.15);
  const built = layers.buildChartLayers(wave);
  const chips = layers.layerFacts(built, layers.resolveLayers({ rsi: true, macd: true, divergence: true }), built.bars, (v) => v.toFixed(2));
  ok(chips.length > 0 && chips.every((chip) => (chip.id === 'rvol' ? ['up', 'down', 'neutral'] : tones.VERDICT_TONES).includes(chip.tone)),
    'v61.02 a chart chip carries a verdict tone; only the volume chip a price direction', chips.map((chip) => `${chip.id}:${chip.tone}`).join(' '));
  const css = text('src/ui/styles/chart-quality.css');
  ok(/\.is-tone-favorable/.test(css) && /\.is-tone-burden/.test(css) && !/charts-card-lines__head\)?\.is-tone-down/.test(css), 'v61.02 the verdict head is coloured by verdict tone, not direction');

  // C-04 / C-06: four moving averages told apart by lightness, weight and dash, with their key above the plot.
  const drawLayers = await load('src/ui/components/stock-chart-layers.js');
  ok(drawLayers.MA_STYLE.map(([period]) => period).join() === '5,20,50,200' && new Set(drawLayers.MA_STYLE.map(([, width]) => width)).size === 4 && drawLayers.MA_STYLE.at(-1)[2] > 0,
    'v61.02 four moving averages, each its own weight, the 200-day dashed');
  ok(drawLayers.volumeTickText(123456789) === '1.2억' && drawLayers.volumeTickText(123456) === '12만', 'v61.02 the volume max tick reads in 억/만', `${drawLayers.volumeTickText(123456789)} ${drawLayers.volumeTickText(123456)}`);
  ok(!/content:\s*"이동평균"/.test(css) && /content:\s*"·"\s*\/\s*""/.test(css), 'v61.02 no word or glyph is drawn by CSS content for a screen reader to read twice');
  ok(/--chart-ma-200/.test(css) && /body\.dark-theme\s*\{[^}]*--chart-ma-5/.test(css), 'v61.02 the moving-average colours are tokens with a dark-theme step');

  // C-15: the chart's symbol lives in the address and survives a round trip.
  const router = await load('src/app/router.js');
  const hash = router.routeDeepLinkHash('#charts?view=analysis', 'charts', 'sym', 'QQQ');
  const parsed = router.parseRouteDeepLink(hash);
  ok(hash === '#charts?view=analysis&sym=QQQ' && parsed?.chartSymbol === 'QQQ' && parsed?.view === 'analysis', 'v61.02 #charts carries the chart symbol through a round trip', `${hash} ${JSON.stringify(parsed)}`);

  // C-08: the year line's label read '125.57, 통화 미확인' while the hero printed $125.57 — one currency owner for the page.
  const entity = await load('src/ui/pages/entity.js');
  ok(entity.tickerCurrency({}, 'NVDA') === 'USD' && entity.tickerCurrency({}, '005930.KS') === 'KRW', 'v61.02 the stock page has one currency owner that falls back to the listing');
  ok(entity.tickerCurrency({ _liveData: { NVDA: { currency: 'USD' } } }, 'NVDA', {}) === 'USD' && entity.tickerCurrency({}, 'NVDA', { currency: 'EUR' }) === 'EUR', 'v61.02 a quote currency leads, then the live envelope, then the listing');
  ok(/tickerCurrency\(root, symbol/.test(text('src/ui/pages/entity.js')), 'v61.02 the year line money reads the page currency owner');

  // A-08: NVDA printed 고점 $239.24 (a close) beside 고점 대비 measured from $243.37 (an intraday high).
  const defs = await load('src/domain/technical/definitions.js');
  ok(defs.extremeWord({ side: 'high' }) === '종가 고점' && defs.extremeWord({ basis: 'intraday', span: '52주' }) === '52주 장중 고점' && defs.extremeWord({ side: 'low', basis: 'intraday', span: '20일' }) === '20일 장중 저점',
    'v61.02 every printed high or low says close or intraday');
  const drawings = await load('src/domain/technical/chart-drawings.js');
  const anchors = drawings.vwapAnchors(days(300, (i) => 100 + 10 * Math.sin(i / 9)));
  ok(anchors.some((anchor) => anchor.label === '52주 장중 고점'), 'v61.02 the VWAP anchor names an intraday high', anchors.map((anchor) => anchor.label).join(','));
  const yearLine = text('src/ui/components/ticker-year-line.js');
  ok(/extremeWord\(\{ side: 'high' \}\)/.test(yearLine) && !/`장중 고점 대비/.test(yearLine), 'v61.02 the year line marks a closing high and measures from the intraday high, each named');

  // C-19 / C-12: the stock head's layout.
  const overview = text('src/ui/styles/company-overview.css');
  ok(/@media \(max-width: 743px\) \{ #ticker-hero-valuation \.ticker-figs \{ display:grid; grid-template-columns:repeat\(2,/.test(overview), 'v61.02 four price-level figures sit two by two on a phone');
  ok(/@media \(min-width: 1279px\)[\s\S]*#ticker-hero-spark \{ grid-column:2;/.test(overview) && !/!important/.test(overview.slice(overview.indexOf('min-width: 1279px'))), 'v61.02 the year line takes the right column from 1279px with no !important');
  ok(/\.aio-hub-subject \{ order: 1;/.test(text('src/ui/styles/entity-quality.css')), 'v61.02 the phone subject buttons sit under the stock tabs');
}
