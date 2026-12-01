// v60.79 (live 2026-12-01 "엔비디아 지금 사도 돼?": conditional scenarios with no price): the chat's technicals tool prints
// levels as prices. For symbols sampled from public-data/screener.json on generated completed bars, every printed level
// equals the owner module's own value (analyzeChart's moving averages, rangeExtremesOf with the bar that set each end,
// buildPriceLevels' swing low, adrPctOf, setupLifecycle, entryTiming, deriveScreenerSetupProfile); the result is the same
// with and without the screen globals; a KRX listing's fundamentals and consensus are not refusals; and a printed value
// off by 1% fails the comparison.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { rng } from '../lib/property.mjs';

export default async function run({ root, load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const registry = await load('src/ai/tools/registry.js');
  const { expandScreenerArtifact } = await load('src/data/screener-extended.js');
  const { analyzeChart } = await load('src/domain/technical/chart-analysis.js');
  const { rangeExtremesOf, adrPctOf } = await load('src/domain/technical/definitions.js');
  const { buildPriceLevels } = await load('src/domain/technical/price-levels.js');
  const { setupLifecycle } = await load('src/domain/technical/setup-coach.js');
  const { entryTiming } = await load('src/domain/screener/entry-timing.js');
  const { deriveScreenerSetupProfile } = await load('src/domain/screener/setup-profile.js');
  const { formatScreenerPrice } = await load('src/domain/instruments/listing-market.js');
  const { KR_FUNDAMENTALS_GAP, KR_CONSENSUS_GAP } = await load('src/ai/context/kr-stock-facts.js');

  const artifact = expandScreenerArtifact(JSON.parse(readFileSync(path.join(root, 'public-data/screener.json'), 'utf8')));
  const all = Object.entries(artifact.data || {}).map(([sym, row]) => ({ ...row, sym }));
  const random = rng(20261201);
  const us = all.filter((row) => !/\.K[SQ]$/.test(row.sym) && !/[\^=]/.test(row.sym));
  const kr = all.filter((row) => /\.K[SQ]$/.test(row.sym));
  ok(us.length > 50 && kr.length > 10, `screener.json has US and KRX rows to sample: ${us.length}/${kr.length}`);
  const sample = [...Array.from({ length: 4 }, () => random.pick(us)), random.pick(kr)];

  // A random walk of completed daily bars ending ten days ago, so no bar is a session still in progress.
  const DAY = 86400000;
  const end = Date.parse(`${new Date(Date.now() - 10 * DAY).toISOString().slice(0, 10)}T16:00:00Z`);
  const payloadFor = (seed, currency, tz) => {
    const r = rng(seed);
    const n = 300 + r.int(0, 200);
    let close = 20 + r.next() * 400;
    const rows = [];
    for (let i = 0; i < n; i += 1) {
      const open = close * (1 + (r.next() - 0.5) * 0.02);
      close = Math.max(1, open * (1 + (r.next() - 0.49) * 0.05));
      rows.push({ ts: Math.floor((end - (n - 1 - i) * DAY) / 1000), open, high: Math.max(open, close) * (1 + r.next() * 0.02), low: Math.min(open, close) * (1 - r.next() * 0.02), close, volume: 1e6 * (0.5 + r.next()) });
    }
    return { timestamps: rows.map((b) => b.ts), opens: rows.map((b) => b.open), highs: rows.map((b) => b.high), lows: rows.map((b) => b.low), closes: rows.map((b) => b.close), volumes: rows.map((b) => b.volume), meta: { currency, exchangeTimezoneName: tz } };
  };
  const rootFor = (row, payload, extra = {}) => ({
    _aioGetCanonicalScreenerRows: () => [row],
    _aioNormalizeTickerInput: (raw) => String(raw || '').trim().toUpperCase(),
    _aioIsKnownTicker: (symbol) => symbol === row.sym,
    _aioFetchYahooChartData: async (symbol) => (symbol === row.sym ? payload : null),
    fetch: async () => ({ ok: false, status: 404, json: async () => null, text: async () => '' }),
    ...extra
  });
  const has = (text, parts) => parts.filter((part) => !text.includes(part));

  // The owner modules' values, computed here from the same bars, as the strings a correct tool must contain.
  const ownerParts = (row, payload) => {
    const currency = payload.meta.currency;
    const price = (value) => formatScreenerPrice(value, currency);
    const bars = payload.timestamps.map((ts, i) => ({ time: new Date(ts * 1000).toLocaleDateString('en-CA', { timeZone: payload.meta.exchangeTimezoneName }), open: payload.opens[i], high: payload.highs[i], low: payload.lows[i], close: payload.closes[i], volume: payload.volumes[i] }));
    const analysis = analyzeChart(bars);
    const range = rangeExtremesOf(bars.map((b) => b.high), bars.map((b) => b.low));
    const highAt = bars.map((b) => b.high).lastIndexOf(range.high), lowAt = bars.map((b) => b.low).lastIndexOf(range.low);
    const map = buildPriceLevels(bars, { pivot: analysis.pivot, contractionLow: analysis.vcp?.contractions?.at(-1)?.low ?? null });
    const adr = adrPctOf(bars.map((b) => b.high), bars.map((b) => b.low), bars.map((b) => b.close));
    const parts = [
      `50일선 ${price(analysis.lines.sma50.at(-1))}`, `200일선 ${price(analysis.lines.sma200.at(-1))}`,
      `고점 ${price(range.high)} (${bars[highAt].time})`, `저점 ${price(range.low)} (${bars[lowAt].time})`,
      `ADR ${adr.toFixed(2)}%`, setupLifecycle(analysis).headline,
      `진입 시점 칸 '${entryTiming(row)[0]}'`, `셋업 프로필 '${deriveScreenerSetupProfile(row).label}'`
    ];
    if (map.swingLowBelow) parts.push(`직전 스윙 저점 ${price(map.swingLowBelow.price)} (${map.swingLowBelow.time}`);
    return { parts, sma50: analysis.lines.sma50.at(-1), price };
  };

  for (const [index, sampled] of sample.entries()) {
    const krRow = /\.K[SQ]$/.test(sampled.sym);
    const row = { ...sampled, rank: random.int(0, 100) };
    const payload = payloadFor(9000 + index, krRow ? 'KRW' : 'USD', krRow ? 'Asia/Seoul' : 'America/New_York');
    const args = JSON.stringify({ symbols: [row.sym] });
    const plain = await registry.runTool('technicals', args, { root: rootFor(row, payload), now: Date.now() });
    ok(plain.ok, `${row.sym}: technicals answered (${plain.text.slice(0, 120)})`);
    const owner = ownerParts(row, payload);
    const missing = has(plain.text, owner.parts);
    ok(!missing.length, `${row.sym}: every printed level equals its owner module's value — missing ${missing.join(' | ')}`);
    // The screen globals point at other values; the tool reads the shared functions, so its text does not move.
    const screened = await registry.runTool('technicals', args, { root: rootFor(row, payload, {
      _aioPriceLevelsFor: () => ({ symbol: row.sym, supportCandidates: [{ price: 1 }], resistanceCandidates: [] }),
      _aioSetupCoachFor: () => ({ symbol: row.sym, lifecycle: { headline: '화면 값' } }),
      _aioStockLensFor: () => ({ symbol: row.sym, thesis: { priced: '화면 값' } })
    }), now: Date.now() });
    ok(screened.text === plain.text, `${row.sym}: the technicals result is the same with and without the screen globals`);
    // Negative control: a 50-day line printed 1% off is caught by the same comparison.
    const broken = plain.text.split(`50일선 ${owner.price(owner.sma50)}`).join(`50일선 ${owner.price(owner.sma50 * 1.01)}`);
    ok(has(broken, owner.parts).length > 0, `${row.sym}: a 50-day line 1% off fails the owner comparison`);
    if (krRow) {
      const fundamentals = await registry.runTool('fundamentals', JSON.stringify({ symbol: row.sym }), { root: rootFor(row, payload), now: Date.now() });
      const consensus = await registry.runTool('consensus', JSON.stringify({ symbol: row.sym }), { root: rootFor(row, payload), now: Date.now() });
      ok(fundamentals.ok && fundamentals.text.includes(KR_FUNDAMENTALS_GAP) && !/미국 상장 종목에만/.test(fundamentals.text), `${row.sym}: fundamentals is not a refusal (${fundamentals.text.slice(0, 160)})`);
      ok(consensus.ok && consensus.text.includes(KR_CONSENSUS_GAP), `${row.sym}: consensus is not a refusal (${consensus.text.slice(0, 160)})`);
      const dividend = row.dividendYieldPct != null ? `배당수익률 ${Number(row.dividendYieldPct).toFixed(2)}%` : null;
      ok(!dividend || fundamentals.text.includes(dividend), `${row.sym}: fundamentals carries the row's dividend yield (${dividend})`);
    }
  }

  // v60.80 (live 2026-12-01: _aioIsKnownTicker was false for SCHD, JEPI, SOXL, DJT, ONDS, SERV, so every stock tool
  // refused them): a US listing outside the universe is confirmed against the listing directory before the tool
  // resolves it, and then answers from its own bars with no screener row. A symbol the directory does not list, and a
  // company name, are still refused.
  const listed = new Set(), asks = [];
  const outside = (accept) => ({
    _aioGetCanonicalScreenerRows: () => [],
    _aioNormalizeTickerInput: (raw) => String(raw || '').trim().toUpperCase(),
    _aioIsKnownTicker: (symbol) => listed.has(symbol),
    _aioFetchYahooChartData: async (symbol) => (symbol === 'SCHD' ? payloadFor(77, 'USD', 'America/New_York') : null),
    fetch: async () => ({ ok: false, status: 404, json: async () => null, text: async () => '' }),
    ...(accept ? { _aioAcceptSymbol: async (raw) => { asks.push(raw); if (raw.toUpperCase() === 'SCHD') { listed.add('SCHD'); return { ok: true }; } return { ok: false }; } } : {})
  });
  const call = (rootRef, name, args) => registry.runTool(name, JSON.stringify(args), { root: rootRef, now: Date.now() });
  const before = await call(outside(false), 'technicals', { symbols: ['SCHD'] });
  ok(!before.ok && /등록되지 않은/.test(before.text), 'without the listing check an outside-universe symbol is refused (the old behaviour)');
  const after = await call(outside(true), 'technicals', { symbols: ['$SCHD'] });
  ok(after.ok && /50일선/.test(after.text) && after.entities.includes('SCHD'), `a listed symbol outside the universe gets its levels (${after.text.slice(0, 120)})`);
  const history = await call(outside(true), 'price_history', { symbol: 'SCHD', sessions: 5 });
  ok(history.ok, 'price_history answers for the confirmed listing');
  const fake = await call(outside(true), 'technicals', { symbols: ['ZZZZ'] });
  ok(!fake.ok && /등록되지 않은/.test(fake.text), 'a symbol the directory does not list is still refused');
  asks.length = 0;
  await call(outside(true), 'news', { query: '금리 인하 기대' });
  await call(outside(true), 'technicals', { symbols: ['some long company name'] });
  ok(asks.length === 0, `only ticker-shaped words go to the listing check (${asks.join(',')})`);
}
