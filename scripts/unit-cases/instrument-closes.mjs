// One close per instrument and day, and an instrument read as an instrument. Found on the live site on 2026-12-01:
// the bar tools gave 원/달러 a close of 1,331.47 for 11/30 while the 환율·채권 screen gave 1,325.47 (another cut hour of
// the same provider), the technical block read a currency by a company's breakout pattern, and a past-month answer
// opened "수치 없이 설명했습니다" above a table of closes. Each rule has a control that reproduces the earlier behaviour.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { settleBarsToCloses, closeBasisLine } = await load('src/data/settled-daily-bars.js');
  const { MARKET_INSTRUMENTS } = await load('src/domain/instruments/market-instruments.js');
  const { technicalBlock } = await load('src/ai/context/technical-lines.js');
  const { STOCK_PATTERN_EVIDENCE } = await load('src/domain/technical/chart-analysis.js');
  const registry = await load('src/ai/tools/registry.js');
  const pub = await load('src/ai/response/publication.js');

  // 1. The rule itself: the recorded close on every day the history holds, highs and lows kept and widened to hold it.
  const bar = (time, close) => ({ time, open: close, high: close * 1.004, low: close * 0.996, close, volume: null });
  const chart = [bar('2026-11-25', 1340), bar('2026-11-26', 1338), bar('2026-11-27', 1339.9), bar('2026-11-30', 1331.47)];
  const recorded = [{ date: '2026-11-26', value: 1336.2 }, { date: '2026-11-27', value: 1333.9 }, { date: '2026-11-30', value: 1325.47 }];
  const settled = settleBarsToCloses(chart, recorded, 'usdkrw');
  ok(settled.bars.at(-1).close === 1325.47 && settled.bars[0].close === 1340, `a day the history holds takes its close, another keeps the chart's (${settled.bars.map((b) => b.close).join()})`);
  ok(settled.bars.every((b) => b.low <= b.close && b.close <= b.high), 'a settled close stays inside its bar');
  ok(settled.basis.from === '2026-11-26' && settled.basis.to === '2026-11-30' && settled.basis.days === 3 && closeBasisLine(settled.basis).includes('2026-11-26~2026-11-30'), `the result says which days are recorded closes (${JSON.stringify(settled.basis)})`);
  const apart = settleBarsToCloses(chart, [{ date: '2026-11-30', value: 1100 }], 'usdkrw');
  ok(apart.bars.at(-1).close === 1331.47 && apart.basis === null, 'a recorded value far from the bar is another instrument or a bad print and is not written into the bar');
  ok(settleBarsToCloses(chart, [], 'usdkrw').basis === null && closeBasisLine(null) === '', 'no history, no claim of a recorded basis');

  // 2. Through the tools: a currency whose chart bars close 0.45% above the recorded close reads the recorded close in
  //    both bar tools. Control: without the history the tools state the chart's close and claim no basis.
  const DAY = 86400000;
  const now = Date.parse('2026-12-01T03:00:00Z');
  const days = [];
  for (let t = now - 2 * DAY; days.length < 320; t -= DAY) { const d = new Date(t); if (![0, 6].includes(d.getUTCDay())) days.unshift(d.toISOString().slice(0, 10)); }
  const level = (i) => 1300 + 60 * Math.sin(i / 17) + i / 10;
  const history = days.map((date, i) => ({ date, usdkrw: Number(level(i).toFixed(2)), spx: 7000 + i }));
  const payload = () => { const closes = days.map((_, i) => level(i) * 1.0045);
    return { timestamps: days.map((date) => Date.parse(`${date}T17:00:00Z`) / 1000), opens: closes, highs: closes.map((c) => c * 1.003), lows: closes.map((c) => c * 0.997), closes, volumes: closes.map(() => null), meta: { currency: 'KRW', exchangeTimezoneName: 'America/New_York' } }; };
  const newRoot = (withHistory) => ({ _aioHistory: withHistory ? history : [], _aioFetchYahooChartData: async () => payload(), _aioGetCanonicalScreenerRows: () => [] });
  const call = (name, args, rootRef) => registry.runTool(name, JSON.stringify(args), { root: rootRef, now });
  const number = (text) => Number(String(text).replace(/,/g, ''));
  const lastRecorded = history.at(-1).usdkrw, lastChart = Number((level(days.length - 1) * 1.0045).toFixed(2));
  const read = async (withHistory) => {
    const prices = await call('price_history', { symbol: 'KRW=X', sessions: 5, from: null, to: null }, newRoot(withHistory));
    const levels = await call('technicals', { symbols: ['KRW=X'] }, newRoot(withHistory));
    return { prices, levels, priceClose: number(prices.text.match(new RegExp(`${days.at(-1)} 종가 ([\\d,.]+)`))?.[1]), levelClose: number(levels.text.match(/• 종가 ([\d,.]+)/)?.[1]) };
  };
  const one = await read(true);
  ok(one.prices.ok && one.levels.ok && one.priceClose === lastRecorded && one.levelClose === lastRecorded, `both bar tools state the recorded close ${lastRecorded} (price_history ${one.priceClose}, technicals ${one.levelClose})`);
  ok(one.prices.text.includes('종가 기준:') && one.levels.text.includes('종가 기준:'), 'both say which closes are the recorded ones');
  const month = await call('price_history', { symbol: 'KRW=X', sessions: 60, from: days.at(-21), to: days.at(-1) }, newRoot(true));
  const want = (history.at(-1).usdkrw / history.at(-21).usdkrw - 1) * 100;
  ok(month.text.includes(`변화 ${want >= 0 ? '+' : ''}${want.toFixed(1)}%`), `a period's change is the recorded closes' change ${want.toFixed(1)}% (${month.text.split('\n').find((line) => line.includes('구간 요약'))})`);
  const old = await read(false);
  ok(old.priceClose === lastChart && old.levelClose === lastChart && !old.prices.text.includes('종가 기준:') && lastChart !== lastRecorded, `control: without the history the tools state the chart close ${lastChart} and claim no recorded basis`);

  // 3. Every instrument is read as an instrument: trend and levels, no company pattern words. Control: a company keeps them.
  const PATTERN = /VCP|미너비니|S&P 500보다|피벗|이 종목의 지난 신호/;
  const stockBars = days.map((time, i) => ({ time, open: level(i), high: level(i) * 1.01, low: level(i) * 0.99, close: level(i), volume: 1e6 }));
  let instrumentReads = 0;
  for (const item of MARKET_INSTRUMENTS) {
    const text = technicalBlock({ symbol: item.symbol, bars: stockBars, history, setup: false });
    ok(!PATTERN.test(text) && text.includes('추세 읽기') && !text.includes('차트 읽기('), `${item.symbol} is read by trend and levels, not by a company's breakout pattern (${text.match(PATTERN)?.[0] || 'no trend line'})`);
    instrumentReads += 1;
  }
  ok(instrumentReads === 23, `all 23 instruments were read (${instrumentReads})`);
  const company = technicalBlock({ symbol: 'NVDA', bars: stockBars, history });
  ok(PATTERN.test(company) && company.includes('차트 읽기(') && !company.includes('추세 읽기'), 'control: a company keeps its pattern reading');
  ok(STOCK_PATTERN_EVIDENCE.length === 5 && STOCK_PATTERN_EVIDENCE.every((label) => company.includes(label) || label.includes('수축 저점') || label.includes('피벗')), 'the left-out rows are the company block\'s own labels');

  // 4. The history column each instrument names exists in the published history, and no chat module reads chart bars
  //    past the settled reader.
  const { readHistoryRows } = await load('src/domain/market/indices/history-rows.js');
  const published = readHistoryRows(JSON.parse(readFileSync(path.join(root, 'public-data/history.json'), 'utf8')));
  const held = (field) => published.some((entry) => entry?.[field] > 0);
  const fields = MARKET_INSTRUMENTS.filter((item) => item.field);
  // A column the producer collects but no published row holds yet (eth before its first backfill run) is
  // pending, not missing: it must be in the producer's HIST_FIELDS and absent from every row, never present-but-empty.
  const collected = JSON.parse(readFileSync(path.join(root, 'scripts/producer/history.mjs'), 'utf8').match(/const HIST_FIELDS = (\[[^\]]+\])/)[1].replace(/'/g, '"'));
  const pending = (field) => collected.includes(field) && !published.some((entry) => entry?.[field] != null);
  ok(fields.length === 20 && fields.every((item) => held(item.field) || pending(item.field)), `20 instruments name a history column that exists or awaits its first collection (${fields.length}; missing ${fields.filter((item) => !held(item.field) && !pending(item.field)).map((item) => item.field).join() || 'none'})`);
  ok(/조건별 분석/.test(pub.summarizeAnswerLimitations(['current-evidence-limited'], { figuresShown: true })), 'a personal decision without decision-grade evidence still opens with that, beside shown figures');
  const files = (dir) => readdirSync(dir).flatMap((name) => { const file = path.join(dir, name); return statSync(file).isDirectory() ? files(file) : [file]; });
  // A daily payload becomes bars in one place (completedSettledBars), for the screens as for the chat. The readers that
  // still call the raw pair: the settled reader itself, the Korean fallback series in daily-chart-bars.js, the weekly
  // close rule and the boot global the company trend line reads.
  const RAW_BAR_READERS = ['src/data/settled-daily-bars.js', 'src/data/daily-chart-bars.js', 'src/data/chart-bars.js', 'src/data/chart-period-bars.js', 'src/app/compatibility-globals.js'];
  const direct = files(path.join(root, 'src')).filter((file) => file.endsWith('.js') && /\bcompletedBars\(/.test(readFileSync(file, 'utf8'))).map((file) => path.relative(root, file).replace(/\\/g, '/')).filter((file) => !RAW_BAR_READERS.includes(file));
  ok(direct.length === 0, `no screen or tool turns a daily payload into bars past the settled reader (direct: ${direct.join() || 'none'})`);
  ok(!/completedBars\(barsFromYahoo/.test(readFileSync(path.join(root, 'src/ui/components/stock-chart.js'), 'utf8')), 'the chart screen\'s daily bars are the settled ones');
  const { loadCompletedDailyBars } = await load('src/data/daily-chart-bars.js');
  const screen = await loadCompletedDailyBars(newRoot(true), 'KRW=X');
  ok(screen.bars.at(-1).close === lastRecorded && screen.basis?.field === 'usdkrw', `the screens' loader states the recorded close too (${screen.bars.at(-1).close})`);
  const stock = await loadCompletedDailyBars(newRoot(true), 'NVDA');
  ok(stock.basis === null && Number(stock.bars.at(-1).close.toFixed(2)) === lastChart, 'a company\'s bars pass through unchanged');

  // 5. "수치 없이 설명했습니다" is a statement about the published text. A past-period answer's closes are figures.
  const header = pub.summarizeAnswerLimitations;
  for (const sentence of ['코스피는 11월 2일 종가 5,861.11에서 11월 30일 5,221.17로 10.9% 하락했습니다.', '11월 원/달러 환율은 1,325.52원에서 1,331.47원으로 올랐습니다.']) ok(pub.hasCurrentNumericContent(sentence), `a past period's figures are figures: ${sentence}`);
  ok(!pub.hasCurrentNumericContent('금리가 오르면 달러가 강해질 수 있습니다.'), 'a sentence with no figure is not one');
  ok(header(['research-evidence-unavailable'], { figuresShown: true }) === '' && /수치 없이/.test(header(['research-evidence-unavailable'], { figuresShown: false })), 'the header says "수치 없이" only when the text shows none');
  // The header was wrong about the body five times (P2702, P2714, P2797, P2803, P2812), each fix closing one branch.
  // For every set of limitation reasons: beside shown figures it never says "수치 없이", and with nothing withheld it
  // never says a figure was taken out.
  const REASONS = ['answer-plan-claim-degraded', 'current-numeric-claim-unverified', 'typed-claim-validation', 'market-session-evidence-unavailable', 'current-evidence-limited', 'research-evidence-unavailable', 'research-freshness-unverified', 'suitability-context-missing', 'model-output-truncated', 'premise-contradicted', 'premise-conflict'];
  const WITHHELD = REASONS.slice(0, 3);
  let headerSets = 0;
  for (let mask = 0; mask < 2 ** REASONS.length; mask += 1) {
    const reasons = REASONS.filter((_, index) => mask & (1 << index));
    const shown = header(reasons, { figuresShown: true });
    if (/수치 없이/.test(shown)) fail(`"수치 없이" beside shown figures for ${reasons.join()}: ${shown}`);
    if (!reasons.some((reason) => WITHHELD.includes(reason)) && /뺐습니다|빼고/.test(shown)) fail(`a withheld figure is announced with none withheld for ${reasons.join()}: ${shown}`);
    headerSets += 1;
  }
  ok(headerSets === 2048, `every set of the 11 limitation reasons was read (${headerSets})`);
  const pipeline = readFileSync(path.join(root, 'src/ai/response/request-pipeline.js'), 'utf8');
  ok(/var figuresShown = [^;\n]*_aioHasCurrentNumericContent\(visible\)/.test(pipeline), 'the response pipeline reads figuresShown from the published text, not from the kind of question');
}
