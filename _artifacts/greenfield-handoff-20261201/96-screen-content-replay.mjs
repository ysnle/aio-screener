import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';

const [root, baselineCapture, latestCapture, latestOverlay, output] = process.argv.slice(2);
if (!output) throw new Error('Pass the pinned root, both captures, the Git data overlay, and the output path.');
const source = (path) => import(pathToFileURL(resolve(root, path)).href);
const [{ buildCloseSeries }, { expandScreenerArtifact }, { readRowNumber }, { loadThemeMaps }] = await Promise.all([
  source('src/domain/market/session/close-series.js'), source('src/data/screener-extended.js'),
  source('src/data/contracts/screener.js'), source('scripts/build-scenario-state.mjs')
]);
const { usThemes } = loadThemeMaps(root);
const read = (name, overlay) => {
  const changed = overlay && join(overlay, `${name}.json`);
  return JSON.parse(readFileSync(changed && existsSync(changed) ? changed : join(root, 'public-data', `${name}.json`), 'utf8'));
};
const readCapture = (path) => JSON.parse(gunzipSync(readFileSync(path)));
const readGit = (ref, name) => JSON.parse(execFileSync('git', ['show', `${ref}:public-data/${name}.json`], { maxBuffer: 64 * 1024 * 1024 }));
const round = (n, d = 2) => n == null || !Number.isFinite(n) ? null : Number(n.toFixed(d)) || 0;
const pct = (a, b) => 100 * (b / a - 1);
const step = (a, b, unit) => unit === 'bp' ? 100 * (b - a) : pct(a, b);
const sum = (values) => values.reduce((total, value) => total + value, 0);
const mean = (values) => sum(values) / values.length;
const median = (values) => {
  const ordered = values.toSorted((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
};
const day = (value) => `${Number(value.slice(5, 7))}/${Number(value.slice(8, 10))}`;
const comma = (value, digits = 0) => value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const signed = (value, digits = 1) => `${value > 0 && round(value, digits) !== 0 ? '+' : ''}${round(value, digits).toFixed(digits)}%`;
const level = (value) => value.toLocaleString('en-US', { maximumFractionDigits: Math.abs(value) < 1000 ? 2 : 0 });
const jsonEqual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const pick = (object, keys) => Object.fromEntries(keys.map((key) => [key, object[key] ?? null]));
const unique = (values) => [...new Set(values)];
const observation = [];

function wilderRsi(rows, period = 14) {
  const deltas = rows.slice(1).map(({ value }, index) => value - rows[index].value);
  let gains = mean(deltas.slice(0, period).map((delta) => Math.max(delta, 0)));
  let losses = mean(deltas.slice(0, period).map((delta) => Math.max(-delta, 0)));
  for (const delta of deltas.slice(period)) {
    gains += (Math.max(delta, 0) - gains) / period;
    losses += (Math.max(-delta, 0) - losses) / period;
  }
  if (gains === 0 && losses === 0) return 50;
  return 100 * gains / (gains + losses);
}

function replay(name, capture, overlay) {
  const cases = [];
  const check = (family, id, expected, actual, basis = null) => {
    cases.push({ family, id, expected, actual: actual ?? null, outcome: jsonEqual(expected, actual ?? null) ? 'match' : 'difference', basis });
  };
  const matchesText = (family, id, expected, actual, basis = null) => {
    const text = Array.isArray(actual) ? actual.join('\n') : actual || '';
    const needles = Array.isArray(expected) ? expected : [expected];
    check(family, id, Object.fromEntries(needles.map((needle) => [needle, true])),
      Object.fromEntries(needles.map((needle) => [needle, text.includes(needle)])), { ...basis, rendered: text });
  };
  const state = (route, action = 'default') => capture.states.find((item) => item.route === route && item.action === action);
  const words = (item, scope) => unique(item.rendered.filter((row) => !scope || row.scope === scope).map((row) => row.text));
  const history = read('history', overlay).rows;
  const macro = read('macro-history', overlay).series;
  const ledger = read('market-day', overlay);
  const screener = expandScreenerArtifact(read('screener', overlay));
  const universe = read('screener-universe', overlay).universe;
  const weights = new Map(read('sp500-weights', overlay).rows.map(({ sym, weight }) => [sym.replace('.', '-'), Number(weight)]));
  const data = read('data', overlay);
  const at = (field, date) => buildCloseSeries(history, field).filter((row) => row.date <= date);
  const usFactorSession = screener.factorSessionDateByMarket.US;
  const priceFacts = ledger.facts.filter(({ kind }) => kind === 'price');
  const moveFacts = ledger.facts.filter(({ kind }) => kind === 'stock-move');
  const groupFacts = ledger.facts.filter(({ kind }) => kind === 'group-move');
  const closeAt = (field) => buildCloseSeries(history, field);
  const longMove = (rows, n = 1) => pct(rows.at(-n - 1).value, rows.at(-1).value);

  for (const fact of priceFacts) {
    const { asset, assetKind, unit } = fact;
    const rows = assetKind === 'macro' ? macro[asset].observations.filter((pair) => Number.isFinite(pair[1])).map(([date, value]) => ({ date, value }))
      : buildCloseSeries(history, asset, { includeProvisional: true });
    const today = rows.at(-1), prior = rows.at(-2), weekStart = rows.at(-6);
    const usualMove = (span) => {
      const past = rows.slice(0, -span).slice(-61);
      const changes = past.slice(1).map((row, index) => step(past[index].value, row.value, unit));
      const avg = mean(changes);
      return Math.sqrt(mean(changes.map((change) => (change - avg) ** 2)));
    };
    const one = step(prior.value, today.value, unit), five = step(weekStart.value, today.value, unit);
    const zWeek = five / (Math.sqrt(5) * usualMove(5));
    const expected = { date: today.date, value: round(today.value, unit === 'bp' ? 3 : 2), valueUnit: unit === 'bp' ? '%' : 'level', changeUnit: unit,
      change: round(one, 4), week: round(five, 4), z: round(one / usualMove(1)), zWeek: round(zWeek), weekCounts: Number.isFinite(zWeek) && one !== 0 && Math.sign(one) === Math.sign(five) };
    check('ledger-price', asset, expected, pick(fact, Object.keys(expected)), { today, prior, weekStart, series: assetKind === 'macro' ? 'macro-history' : 'history' });
  }

  for (const fact of moveFacts) {
    const [symbol] = fact.subjects;
    const row = screener.data[symbol];
    const ret = readRowNumber(row, 'ret1d'), adr = readRowNumber(row, 'adrPct');
    const weight = weights.get(symbol) || null;
    const expected = { date: usFactorSession, change: round(ret), week: round(readRowNumber(row, 'ret5d')),
      z: round(ret / adr), rvol: round(readRowNumber(row, 'rvol20')), indexWeight: weight, indexBp: weight ? round(weight * ret, 1) : null,
      dollarVolume30d: readRowNumber(row, 'dollarVolume30d') };
    check('ledger-stock', symbol, expected, pick(fact, Object.keys(expected)), { rowDate: row.factorSessionDate, adr, ret });
  }

  for (const fact of groupFacts) {
    const [kind, key] = fact.group.split(':');
    const theme = kind === 'theme' && usThemes.find((item) => item.id === key);
    const symbols = theme ? theme.leaders : universe.filter((row) => row.sector === key && !/\.K[SQ]$/.test(row.sym)).map((row) => row.sym);
    const returns = (members) => members.flatMap((symbol) => {
      const row = screener.data[symbol];
      if (!row || (row.factorSessionDate && row.factorSessionDate !== usFactorSession)) return [];
      const value = readRowNumber(row, 'ret1d');
      return value === null ? [] : [[symbol, value]];
    });
    const eligible = returns(symbols);
    const middle = median(eligible.map(([, value]) => value));
    const direction = Math.sign(middle);
    const aligned = eligible.filter(([, value]) => Math.sign(value) === direction).length;
    const parts = (theme?.subThemes || []).flatMap((sub) => {
      const subRows = returns(sub.tickers || []);
      return sub.name && subRows.length >= 3 ? [{ name: sub.name, change: round(median(subRows.map(([, value]) => value))), members: subRows.map(([sym]) => sym) }] : [];
    });
    const expected = { date: usFactorSession, change: round(middle), share: round(100 * aligned / eligible.length, 0), members: eligible.map(([symbol]) => symbol),
      leaders: eligible.toSorted((a, b) => direction * (b[1] - a[1])).slice(0, 3).map(([sym, value]) => ({ sym, change: round(value) })), parts: parts.length ? parts : null };
    check('ledger-group', fact.group, expected, pick(fact, Object.keys(expected)), { eligible: eligible.length, aligned });
  }

  const home = state('home');
  for (const card of home.known.homeStrip) {
    const field = { SPY: 'spx', QQQ: 'ndx', SOXX: 'soxx', IWM: 'rut' }[card.data.sym];
    const rows = closeAt(field), today = rows.at(-1);
    matchesText('home-price', field, [comma(today.value, 2), `${day(today.date)} 종가`, signed(longMove(rows), 2), `5거래일 ${signed(longMove(rows, 5))}`], card.text, { today });
  }
  const chart = state('charts');
  const rawCharts = state('charts', 'expanded:index-disclosures').tables.filter((table) => table.caption.endsWith(' 수치'));
  for (const [index, card] of chart.known.chartCards.entries()) {
    const field = card.data.index;
    const rows = closeAt(field), today = rows.at(-1);
    const ma50 = mean(rows.slice(-50).map(({ value }) => value)), ma200 = mean(rows.slice(-200).map(({ value }) => value));
    matchesText('chart-closes', field, [day(today.date), `50일선 ${signed(pct(ma50, today.value))}`, `200일선 ${signed(pct(ma200, today.value))}`], card.text, { today, ma50, ma200, browserSeries: card.data.source });
    matchesText('chart-accessible-label', field, [`최근 ${comma(today.value)}`, `50일선 ${comma(ma50)}`], card.chartLabel, { today, ma50, labelDecimals: 0 });
    const highest = rows.slice(-252).reduce((a, b) => a.value >= b.value ? a : b);
    const lowPrevious126 = rows.slice(-126, -1).reduce((a, b) => a.value <= b.value ? a : b);
    const ma50Before = mean(rows.slice(-70, -20).map(({ value }) => value));
    const table = Object.fromEntries(rawCharts[index].rows.map(({ cells }) => cells.map(({ text }) => text)));
    const expected = { 종가: comma(today.value), '50일선': comma(ma50), '200일선': comma(ma200), '1년 최고 종가': `${comma(highest.value)} (${day(highest.date)})`,
      'RSI(14)': wilderRsi(rows).toFixed(0), '50일선 20일 기울기': signed(pct(ma50Before, ma50)), '6개월 최저 종가': `${comma(lowPrevious126.value)} (${day(lowPrevious126.date)})` };
    check('chart-disclosed-numeric', field, expected, pick(table, Object.keys(expected)), { today, highest, lowPrevious126, ma50Before, caption: rawCharts[index].caption });
    if (field === 'soxx' || field === 'kosdaq') observation.push({ snapshot: name, item: 'whole-number-chart-prices', field, raw: { close: today.value, ma50 }, table, accessible: card.chartLabel });
  }
  const confirm = chart.tables.find((table) => table.parent === '#charts-confirm');
  const confirmation = ['spx', 'ndx', 'dow', 'rut', 'rsp'].map((field) => {
    const rows = closeAt(field), sample = rows.slice(-252), today = rows.at(-1);
    const peaks = [], lows = [];
    for (let i = 5; i < sample.length - 5; i += 1) {
      const window = sample.slice(i - 5, i + 6).map(({ value }) => value);
      if (window.every((value) => value <= sample[i].value)) peaks.push(sample[i]);
      if (window.every((value) => value >= sample[i].value)) lows.push(sample[i]);
    }
    return { field, today, high: peaks.at(-1), low: lows.at(-1), distance: pct(mean(rows.slice(-50).map(({ value }) => value)), today.value) };
  });
  const weakest = confirmation.toSorted((a, b) => a.distance - b.distance)[0].field;
  confirmation.forEach(({ field, today, high, low, distance }, index) => {
    const labels = [today.value > high.value ? '넘음 · ' : '못 넘음 · ', today.value < low.value ? '깸 · ' : '지킴 · '];
    const actual = confirm.rows[index + 1].cells.slice(1).map(({ text }) => text);
    const expected = [`${labels[0]}${level(high.value)} (${day(high.date)})`, `${labels[1]}${level(low.value)} (${day(low.date)})`, `${signed(distance)}${field === weakest ? ' · 가장 약함' : ''}`];
    check('chart-confirm', field, expected, actual, { today, high, low, distance });
  });

  const treasury = data.macro._treasury;
  const curve = state('fxbond').charts.find((item) => item.node.includes('rates-curve'));
  const month = /1개월 전\((\d+)\/(\d+)\)/.exec(curve.label);
  const curveDate = treasury.series[0].observedAt;
  const oldMonth = `${curveDate.slice(0, 4)}-${month[1].padStart(2, '0')}-${month[2].padStart(2, '0')}`;
  const tenors = [['dgs1mo', '1개월'], ['dgs3mo', '3개월'], ['dgs6mo', '6개월'], ['dgs1', '1년'], ['dgs2', '2년'], ['dgs3', '3년'], ['dgs5', '5년'], ['dgs7', '7년'], ['dgs10', '10년'], ['dgs20', '20년'], ['dgs30', '30년']];
  const [curveNow, curveOld] = curve.label.split(/1개월 전\(\d+\/\d+\): /);
  for (const [key, label] of tenors) {
    const previous = macro[key].observations.find(([date]) => date === oldMonth)?.[1];
    matchesText('curve-current', key, `${label} ${treasury.values[key].toFixed(2)}%`, curveNow, { date: curveDate });
    if (Number.isFinite(previous)) matchesText('curve-historical', key, `${label} ${previous.toFixed(2)}%`, curveOld, { date: oldMonth });
  }

  const screen = state('screener').tables.find((item) => item.node === '#screener-results-table');
  for (const { key, cells } of screen.rows.filter((row) => row.key)) {
    const row = screener.data[key];
    for (const timeframe of ['ret1m', 'ret3m']) {
      const value = readRowNumber(row, timeframe);
      check('screener-return', `${key}:${timeframe}`, value === null ? '—' : signed(value), cells.find((cell) => cell.column === timeframe).text, { value, date: row.factorSessionDate || usFactorSession });
    }
    const price = row.pePrice ?? row.pbPrice ?? row.valuationPrice ?? readRowNumber(row, 'sessionClose');
    const cell = cells.find((item) => item.column === 'price');
    if (Number.isFinite(price) && cell.observed) {
      check('screener-dated-price', key, { text: `$${comma(price, 2)}`, day: day(row.factorSessionDate || usFactorSession) }, { text: cell.text, day: cell.observed }, { date: row.factorSessionDate || usFactorSession, rawBasis: row.pePriceBasis ?? row.pbPriceBasis, cell });
    }
    if (cell.state === 'MISSING' && cell.observed && cell.text.startsWith('$')) observation.push({ snapshot: name, item: 'dated-price-with-missing-observation', symbol: key, ...cell });
  }

  const eps = read('consensus-estimates', overlay).rows.NVDA;
  const price = screener.data.NVDA.valuationPrice;
  matchesText('nvda-valuation', 'adjusted-and-forward', [`${(price / eps.trailing.eps).toFixed(1)}배(조정 EPS)`, `${(price / eps.fwd.eps).toFixed(1)}배(예상치`],
    unique(state('ticker', 'deep-link:NVDA').rendered.filter(({ node }) => node === '#ticker-hero-valuation').map(({ text }) => text)), { price, eps });

  const fiscal = read('sec-fiscal-history', overlay);
  const decode = (raw) => raw.split(';').map((row) => row.split(':'));
  const quarters = decode(fiscal.quarters.NVDA).slice(-8);
  const years = decode(fiscal.data.NVDA).slice(-2);
  const recent = quarters.slice(-4), prior = quarters.slice(0, 4);
  const total = (rows, column) => sum(rows.map((row) => Number(row[column])));
  const yearGrowth = pct(Number(years[0][1]), Number(years[1][1]));
  const qGrowth = pct(Number(prior.at(-1)[1]), Number(recent.at(-1)[1]));
  const ttmGrowth = pct(total(prior, 1), total(recent, 1)), ttmMargin = 100 * total(recent, 2) / total(recent, 1);
  const roe = 100 * Number(years[1][2]) / mean(years.map((row) => Number(row[3])));
  const fund = state('fundamental', 'deep-link:NVDA');
  const peer = fund.tables.find((table) => table.caption.includes('ARM')).rows[1].cells.map(({ text }) => text);
  const fundamentalWords = words(fund, 'fund-flow');
  matchesText('nvda-fiscal', 'growth', [signed(ttmGrowth), signed(qGrowth), signed(yearGrowth)], fund.tables[0].rows[1].cells[1].text, { quarters, years: years.map((row) => row.slice(0, 5)) });
  check('nvda-fiscal', 'peer-growth-margin-roe', [`${ttmGrowth.toFixed(1)}%`, `${ttmMargin.toFixed(1)}%`, `${roe.toFixed(1)}%`], peer.slice(2, 5), { lastQuarter: recent.at(-1)[0] });
  matchesText('nvda-fiscal', 'peer-pe-definition', [`PER ${peer[5]}(최근 4개 분기 공시 순이익 합`], fundamentalWords);
  const event = words(fund, 'fund-event-brief');
  matchesText('nvda-official-text', 'issuer-release-values', ['1,158억 달러', '103%', '1,076억 달러', '110%', '82억 달러', '42%', 'GAAP $2.70', '비GAAP $2.68', '1,300억 달러', '3%', '71.0~72.0%', 'GAAP 110억 달러', '비GAAP 107억 달러'], event,
    { external: 'https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-third-quarter-fiscal-2027', ended: '2026-10-25', announced: '2026-11-17' });
  const profile = read('company-profiles/NVDA', overlay);
  const segmentSource = Object.values(profile).find((block) => Array.isArray(block?.segments))?.segments;
  const segmentsShown = state('ticker', 'deep-link:NVDA').rendered.filter(({ node }) => node === 'span.co-bar__value').map(({ text }) => text);
  const sharesShown = segmentsShown.map((line) => Number(/, (\d+(?:\.\d+)?)%,/.exec(line)?.[1])).filter(Number.isFinite);
  if (segmentSource?.length && sharesShown.length === segmentSource.length) {
    check('nvda-presentation', 'segment-share-total', 100, sum(sharesShown), { sourceShares: segmentSource.map(({ name, share }) => ({ name, share })), sharesShown });
  }

  const alertText = home.known.screenReading.map(({ text }) => text).join(' ');
  const inv = data.marketInvestigation;
  if (inv?.session?.us && alertText) {
    const date = inv.session.us;
    const archived = name === 'pinned' ? readGit('a5a0d4a93', 'market-day') : null;
    for (const [label, field] of [['WTI는', 'wti'], ['브렌트는', 'brent']]) {
      const found = new RegExp(`${label} ([+-]?\\d+(?:\\.\\d+)?)%`).exec(alertText);
      if (!found) continue;
      const rows = at(field, date), today = rows.at(-1), previous = rows.at(-2);
      check('investigation-same-date', field, round(longMove(rows)), Number(found[1]), { date, today, previous, generatedAt: inv.generatedAt, key: inv.key, sentence: alertText });
      const oldFact = archived?.facts.find(({ asset }) => asset === field);
      if (oldFact) check('investigation-original-provisional', field, round(oldFact.change), Number(found[1]), { ref: 'a5a0d4a93', value: oldFact.value, provisional: oldFact.provisional, sourceDate: oldFact.date });
    }
    if (name === 'latest-data') {
      const photonics = groupFacts.find(({ group }) => group === 'theme:photonics');
      matchesText('investigation-group-text', 'photonics', [`광통신·포토닉스는 ${photonics.change.toFixed(2)}%`, ...photonics.leaders.map(({ sym, change }) => `${sym} ${signed(change)}`)], alertText, { ledgerGroup: photonics.id });
    }
  }
  const homeHero = words(home, 'home-hero-desc');
  if (homeHero.some((line) => line.includes('반도체(SOX)'))) {
    const rows = closeAt('sox');
    matchesText('claim-market-text', 'sox-vs-soxx', `반도체(SOX) ${signed(longMove(rows))}`, homeHero, { sox: rows.at(-1), soxx: closeAt('soxx').at(-1) });
  }
  const news = state('market-news').known.screenReading.map(({ text }) => text).join(' ');
  const kospiClaim = /(\d+)\/(\d+) 코스피 ([+-]?\d+(?:\.\d+)?)%/.exec(news);
  if (kospiClaim) {
    const date = `${capture.clock.slice(0, 4)}-${kospiClaim[1].padStart(2, '0')}-${kospiClaim[2].padStart(2, '0')}`;
    const rows = at('kospi', date);
    check('claim-market-text', 'news-kospi-date', round(longMove(rows), 1), Number(kospiClaim[3]), { date, closes: rows.slice(-2), sentence: news });
  }
  const rateText = state('fxbond').known.screenReading.map(({ text }) => text).join(' ');
  const officialClaim = (name === 'latest-data' ? /국채표의 (\d+(?:\.\d+)?)%/ : /10년 금리는 (\d+(?:\.\d+)?)%/).exec(rateText);
  const market = closeAt('tnx').at(-1);
  if (officialClaim) check('claim-market-text', 'us-treasury-10y', treasury.values.dgs10, Number(officialClaim[1]), { curveDate, market, sentence: rateText });
  const marketClaim = /시장 이야기의 10년 금리는 (\d+(?:\.\d+)?)%/.exec(rateText);
  if (marketClaim) check('claim-market-text', 'market-10y', market.value, Number(marketClaim[1]), { curveDate, market, sentence: rateText });
  if (curveDate !== market.date && marketClaim && officialClaim) observation.push({ snapshot: name, item: 'yield-curve-text-dates', curveDate, market, sentence: rateText });

  for (const [screenKey, record] of Object.entries(data.screenReadings.readings)) {
    const boxes = capture.states.flatMap((item) => item.known.screenReading.filter((box) => box.id === `#${screenKey}-screen-reading`));
    const normalized = String(record.text ?? '').replace(/\s+/g, ' ').trim();
    const actual = [...new Set(boxes.map(({ text }) => text))];
    if (record.status === 'verified' && normalized) {
      check('ai-publication-to-screen', screenKey, true, actual.some((text) => text.includes(normalized)), { basis: record.basis, generatedAt: record.generatedAt, warnings: record.warnings, published: normalized, browser: actual });
    } else {
      check('ai-publication-to-screen', screenKey, false, actual.length > 0, { basis: record.basis, status: record.status, warnings: record.warnings, browser: actual });
    }
  }

  const readings = data.screenReadings.readings;
  const aiText = (key) => capture.states.flatMap(({ known }) => known.screenReading.filter(({ id }) => id === `#${key}-screen-reading`).map(({ text }) => text))[0];
  const breadthDate = readings.breadth.basis;
  const breadth = history.find((row) => row.date === breadthDate);
  const sectorName = name === 'latest-data' ? 'Information Technology' : 'Communication';
  const sector = ledger.indexSplit.sectors.find(({ sector }) => sector === sectorName);
  const breadthTokens = [`${Math.round(breadth.breadth50)}%`, `${Math.round(breadth.breadth200)}%`, `${sector.contribution.toFixed(1)}%p`];
  if (name === 'latest-data') breadthTokens.push(`마감 상승 종목은 ${Math.round(breadth.advanceRatio * 100)}%`);
  matchesText('claim-market-text', 'breadth-and-sector-share', breadthTokens, aiText('breadth'), { date: breadthDate, breadth50: breadth.breadth50, breadth200: breadth.breadth200, advanceRatio: breadth.advanceRatio, sector, source: 'indexSplit' });
  const vix = priceFacts.find((fact) => fact.asset === 'vix');
  const credit = priceFacts.find((fact) => fact.asset === 'hyOas');
  const sentimentTokens = [`${name === 'latest-data' ? 'VIX' : 'VIX는'} ${vix.value}`, `${round(100 * credit.value, 0)}bp`];
  if (name === 'latest-data') sentimentTokens.push(`공포·탐욕 지수는 ${data.fearGreed.score}`, `${data.marketSurveys.aaii.bearish}%`, `5거래일 ${signed(vix.week, 0)}`, `${(breadth.vix / breadth.vix3m).toFixed(2)}도 앞쪽 역전`);
  matchesText('claim-market-text', 'sentiment-inputs', sentimentTokens, aiText('sentiment'), { vix, credit, front: { observationDate: breadth.date, vix9d: breadth.vix9d, vix30d: breadth.vix, vix3m: breadth.vix3m }, surveyDate: data.marketSurveys?.aaii?.observedAt });
  const koreanBasis = readings.korea.basis;
  const korean = at('kospi', koreanBasis), usSemis = at('sox', readings.charts.basis);
  matchesText('claim-market-text', 'korea-cross-market-sessions', [`미국 반도체 ${signed(longMove(usSemis))}`, `코스피도 ${signed(longMove(korean))}`], aiText('korea'), { korea: korean.slice(-2), usSemis: usSemis.slice(-2) });
  const nasdaq = closeAt('ndx').find((row) => row.date === '2026-11-20');
  matchesText('claim-market-text', 'charts-ndx-low-and-distribution', [`11/20 종가 ${comma(nasdaq.value)}`, `분배일${name === 'latest-data' ? '이' : ''} ${breadth.distributionDays}회`], aiText('charts'), { nasdaq, distributionDays: breadth.distributionDays, distributionDate: breadth.date });

  if (name === 'latest-data') {
    const row = history.find((item) => item.date === '2026-11-30');
    const older = row.fieldMeta.brent.revisions.at(-1);
    const base = history.find((item) => item.date === '2026-11-27').brent;
    observation.push({ snapshot: name, item: 'brent-revised-same-session', session: row.date, priorClose: base, firstValue: older.value, correctedValue: row.brent,
      firstReturn: round(pct(base, older.value), 4), correctedReturn: round(pct(base, row.brent), 4), correctedAt: older.revisedAt });
  }

  const summary = {};
  for (const { family, outcome } of cases) {
    summary[family] ??= { match: 0, difference: 0 };
    summary[family][outcome] += 1;
  }
  return { name, codeRevision: capture.baseline, dataRevision: capture.dataRevision ?? capture.baseline, captureClock: capture.clock, marketDayGeneratedAt: ledger.generatedAt, factCounts: ledger.counts, summary, cases };
}

const snapshots = [replay('pinned', readCapture(baselineCapture)), replay('latest-data', readCapture(latestCapture), latestOverlay)];
writeFileSync(output, `${JSON.stringify({ snapshots, observation }, null, 2)}\n`);
for (const { name, summary, cases } of snapshots) console.log(JSON.stringify({ name, summary, differences: cases.filter(({ outcome }) => outcome === 'difference').map(({ family, id }) => `${family}/${id}`) }));
