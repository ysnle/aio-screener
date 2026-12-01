// Ordering, rank, tie-break and source-priority properties over generated inputs (ledger class P2787, P1780, P1625,
// P2180, P2631). Each property is written against an implementation and is also run on a deliberately broken variant
// that reproduces the historical defect; the variant must fail. A failure on the real code that looks like a real
// defect is recorded in `counterexamples` (not fail()), so the file passes while the finding is reported.
import { forAll, exhaust, cartesian, gen, rng, report } from '../lib/property.mjs';
import { atomicSourceRank, selectAtomicQuotes } from '../../src/data/quality/atomic-quote.js';
import { withOverallRanks } from '../../src/domain/screener/overall-rank.js';
import { rankGrade, visibleRank } from '../../src/domain/screener/row-presentation.js';
import { computeFactorRanks } from '../../src/domain/screener/factor-ranks.js';
import { byReportOrder } from '../../src/domain/briefing/day-account.js';
import { compareStableText } from '../../src/domain/knowledge/order.js';
import { compareCriteria } from '../../src/domain/scenarios/theme-criteria.js';
import { topRankedPicks } from '../../src/domain/screener/top-pick-gate.js';
import { orderedScenarios, scenarioLead } from '../../src/domain/market/regime/scenario-lead.js';
import { rankSectorPeriod } from '../../src/data/selectors/theme-flow.js';
import { feedFacets } from '../../src/domain/news/feed-filter.js';
import { selectIntradayNews } from '../../src/domain/news/stories.js';

/** Real-code findings: { name, input, observed, expected, cause }. Filled while the file runs. */
export const counterexamples = [];

const shuffled = (list, seed) => {
  const r = rng(seed);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) { const j = r.int(0, i); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
};
const show = (value) => JSON.stringify(value, (_, v) => (typeof v === 'number' && !Number.isFinite(v) ? String(v) : v === undefined ? 'undefined' : v));
const sign = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0);

// A property run that tracks the last failing input/observation, so a real-code failure can be recorded verbatim.
function probe(prop) {
  const state = { last: null };
  const wrapped = (input) => {
    const out = prop(input);
    if (out === false || typeof out === 'string') state.last = { input, observed: out };
    return out;
  };
  return { wrapped, state };
}

// Runs the property on the real implementation and on each broken variant. Real failures fail() unless `known` is
// given (a recorded counterexample); every variant must fail or the file fails with "variant X not caught".
function check(results, name, generator, prop, real, variants, { runs = 300, seed, known = null } = {}) {
  const { wrapped, state } = probe(prop(real));
  const message = forAll(name, generator, wrapped, { runs, seed });
  if (message && known) {
    counterexamples.push({ name, input: show(state.last?.input).slice(0, 700), observed: String(state.last?.observed), expected: known.expected, cause: known.cause });
  } else results.push(message);
  for (const [label, variant] of Object.entries(variants)) {
    const caught = forAll(`${name} [variant ${label}]`, generator, prop(variant), { runs, seed });
    if (!caught) results.push(`variant ${label} not caught by "${name}"`);
  }
}
function checkExhaust(results, name, inputs, prop, real, variants) {
  results.push(exhaust(name, inputs, prop(real)));
  for (const [label, variant] of Object.entries(variants)) {
    if (!exhaust(`${name} [variant ${label}]`, inputs, prop(variant))) results.push(`variant ${label} not caught by "${name}"`);
  }
}

// Comparator laws on a generated triple: never NaN, reflexive, antisymmetric, transitive, and 0 only for equal keys.
// NaN from a comparator is read as 0 by the engine, which breaks transitivity and leaves the order engine-dependent.
const comparatorLaws = (keyOf) => (cmp) => ([a, b, c]) => {
  const ab = cmp(a, b), ba = cmp(b, a), bc = cmp(b, c), ac = cmp(a, c), aa = cmp(a, a);
  for (const [pair, v] of [['ab', ab], ['ba', ba], ['bc', bc], ['ac', ac], ['aa', aa]]) {
    if (typeof v !== 'number' || Number.isNaN(v)) return `comparator returned ${v} for ${pair}`;
  }
  if (aa !== 0) return `cmp(a, a) = ${aa}`;
  if (sign(ab) !== -sign(ba)) return `not antisymmetric: cmp(a,b)=${ab}, cmp(b,a)=${ba}`;
  if (ab <= 0 && bc <= 0 && ac > 0) return `not transitive: a<=b<=c but cmp(a,c)=${ac}`;
  if (ab >= 0 && bc >= 0 && ac < 0) return `not transitive: a>=b>=c but cmp(a,c)=${ac}`;
  if ((ab === 0) !== (show(keyOf(a)) === show(keyOf(b)))) return `cmp(a,b)=${ab} but keys ${show(keyOf(a))} vs ${show(keyOf(b))}`;
  return true;
};

export default async function run({ fail }) {
  const results = [];

  // ── Source priority (P2787 class: a Korean listing read a Yahoo field over the Naver one) ──────────────────────────
  const KR_SYMBOLS = ['005930.KS', '035720.KQ', '^KS11', '^KQ11', '005930.ks', '373220.KS'];
  const NAVER = ['live:naver', 'live:naver-mobile', 'live:naver-polling', 'LIVE:NAVER'];
  const OTHER = ['live:yahoo-v7-batch', 'live:yahoo-direct', 'live:yahoo-proxy', 'live:yahoo-chart', 'live:stooq', 'live:coingecko', 'cache', '', undefined, null];
  const noKrBranch = (symbol, source) => { // the pre-fix ranking: one table for every symbol
    const s = String(source || '').toLowerCase();
    return s === 'live:yahoo-v7-batch' ? 100 : s === 'live:yahoo-direct' ? 95 : s === 'live:yahoo-proxy' ? 90 : s.startsWith('live:yahoo') ? 85 : s.startsWith('live:stooq') ? 50 : 10;
  };
  // For a KRX symbol (.KS, .KQ, ^KS11, ^KQ11) every Naver source outranks every non-Naver source.
  checkExhaust(results, 'KRX symbol: Naver outranks every other source', cartesian({ symbol: KR_SYMBOLS, naver: NAVER, other: OTHER }),
    (rank) => ({ symbol, naver, other }) => rank(symbol, naver) > rank(symbol, other) || `${naver} ${rank(symbol, naver)} <= ${other} ${rank(symbol, other)} for ${symbol}`,
    atomicSourceRank, { 'no KR branch': noKrBranch });

  // Every source family the rank names, per symbol class: two sources of one family tie, two families never do, so
  // selectAtomicQuotes never falls back to input order (last wins) between two providers of one symbol. A source the
  // class's table does not name (Naver for a US symbol, a snapshot) is the one floor family.
  const KR_FAMILIES = { naver: ['live:naver', 'LIVE:NAVER'], naverLeg: ['live:naver-mobile', 'live:naver-polling', 'live:naver-fchart'], yahoo: ['live:yahoo-v7-batch', 'live:yahoo-direct', 'live:yahoo-proxy', 'live:yahoo-chart'],
    stooq: ['live:stooq', 'live:stooq-csv'], coingecko: ['live:coingecko'], floor: ['cache', 'snapshot', '', undefined, null] };
  const OTHER_FAMILIES = { yahooBatch: ['live:yahoo-v7-batch', 'LIVE:YAHOO-V7-BATCH'], yahooDirect: ['live:yahoo-direct'], yahooProxy: ['live:yahoo-proxy'], yahooLeg: ['live:yahoo-chart', 'live:yahoo'],
    coingecko: ['live:coingecko', 'live:coingecko-proxy'], stooq: ['live:stooq', 'live:stooq-csv'], floor: ['cache', 'snapshot', 'live:naver', 'live:naver-mobile', '', undefined, null] };
  const CRYPTO_SYMBOLS = ['BTC-USD', 'ETH-USD', 'SOL-USD', 'BNB-USD', 'btc-usd'];
  const familyDomain = [];
  for (const [symbols, families] of [[KR_SYMBOLS, KR_FAMILIES], [[...CRYPTO_SYMBOLS, 'AAPL', 'NVDA', 'SPY', 'BRK-B', '^GSPC', 'KRW=X', 'GC=F'], OTHER_FAMILIES]]) {
    const sources = Object.entries(families).flatMap(([family, list]) => list.map((source) => ({ family, source })));
    for (const symbol of symbols) for (const a of sources) for (const b of sources) familyDomain.push({ symbol, a: a.source, b: b.source, same: a.family === b.family });
  }
  const preFixRank = (symbol, source) => { // coingecko and the Yahoo fallback leg both 85 for every symbol
    const s = String(source || '').toLowerCase();
    return s.startsWith('live:coingecko') ? 85 : atomicSourceRank(symbol, source);
  };
  checkExhaust(results, 'source families are strictly ordered', familyDomain,
    (rank) => ({ symbol, a, b, same }) => (rank(symbol, a) === rank(symbol, b)) === same || `${show(a)} ${rank(symbol, a)} and ${show(b)} ${rank(symbol, b)} for ${symbol} (${same ? 'one family' : 'two families'})`,
    atomicSourceRank, { flat: () => 10, 'coingecko tied with the Yahoo leg': preFixRank });
  // A crypto pair (24/7) takes the crypto-native feed over every Yahoo leg; any other non-KRX symbol ranks every Yahoo leg
  // above it (KRX symbols keep their own Naver-first table, checked above).
  checkExhaust(results, 'coingecko leads Yahoo exactly for crypto pairs', cartesian({ symbol: [...CRYPTO_SYMBOLS, 'AAPL', 'SPY', 'BRK-B', '^GSPC', 'KRW=X'], yahoo: OTHER_FAMILIES.yahooBatch.concat(OTHER_FAMILIES.yahooDirect, OTHER_FAMILIES.yahooProxy, OTHER_FAMILIES.yahooLeg) }),
    (rank) => ({ symbol, yahoo }) => {
      const crypto = CRYPTO_SYMBOLS.includes(symbol);
      return (rank(symbol, 'live:coingecko') > rank(symbol, yahoo)) === crypto || `${symbol}: coingecko ${rank(symbol, 'live:coingecko')} vs ${yahoo} ${rank(symbol, yahoo)}`;
    }, atomicSourceRank, { 'coingecko tied with the Yahoo leg': preFixRank, 'coingecko first for every symbol': (symbol, source) => (String(source).startsWith('live:coingecko') ? 200 : atomicSourceRank(symbol, source)) });

  // selectAtomicQuotes: the newest observation wins, then the higher-ranked source; the pick never depends on the
  // order the cumulative quote array arrives in (P2787: an older Yahoo envelope replaced a newer Naver one).
  const KR_DISTINCT = ['live:naver', 'live:naver-mobile', 'live:yahoo-v7-batch', 'live:stooq', 'cache'];
  const US_DISTINCT = ['live:yahoo-v7-batch', 'live:yahoo-direct', 'live:yahoo-proxy', 'live:stooq', 'cache'];
  const quoteSet = (r, size) => {
    const kr = r.next() < 0.5;
    const symbol = kr ? r.pick(['005930.KS', '^KS11', '035720.KQ']) : r.pick(['AAPL', 'SPY']);
    const pool = shuffled(kr ? KR_DISTINCT : US_DISTINCT, r.int(0, 1e9)).slice(0, 2 + r.int(0, 3));
    const t0 = 1764500000;
    const quotes = pool.map((source, index) => ({ symbol, _source: source, regularMarketPrice: 100 + index, regularMarketPreviousClose: r.next() < 0.7 ? 99 : undefined, regularMarketTime: t0 + 60 * r.int(0, Math.round(2 * Math.max(size, 0.5))) }));
    return { quotes, seed: r.int(0, 1e9) };
  };
  const selectLastWins = (quotes) => { const map = new Map(); for (const q of quotes) map.set(String(q.symbol).toUpperCase(), { ...q, symbol: String(q.symbol).toUpperCase() }); return [...map.values()]; };
  const selectRankFirst = (quotes) => { // provider preference allowed to promote an older observation
    const map = new Map();
    for (const q of quotes) { const s = String(q.symbol).toUpperCase(); const cur = map.get(s); if (!cur || atomicSourceRank(s, q._source) >= atomicSourceRank(s, cur._source)) map.set(s, { ...q, symbol: s }); }
    return [...map.values()];
  };
  check(results, 'atomic quote pick: newest, then best source, independent of order', gen.map((r, s) => quoteSet(r, s), (x) => x), (select) => ({ quotes, seed }) => {
    const clone = (list) => list.map((q) => ({ ...q }));
    const first = select(clone(quotes))[0]?._source;
    const again = select(clone(shuffled(quotes, seed)))[0]?._source;
    if (first !== again) return `picked ${first} then ${again} after a shuffle`;
    const newest = Math.max(...quotes.map((q) => q.regularMarketTime));
    const best = quotes.filter((q) => q.regularMarketTime === newest).sort((a, b) => atomicSourceRank(b.symbol.toUpperCase(), b._source) - atomicSourceRank(a.symbol.toUpperCase(), a._source))[0];
    return first === best._source || `picked ${first}, expected ${best._source}`;
  }, (quotes) => selectAtomicQuotes(quotes, 1764500000000), { 'last wins': selectLastWins, 'rank before freshness': selectRankFirst }, { runs: 400 });

  // ── Overall rank (P2180: ordinal read off the rounded percentile; P1625: one ranking across KR and US) ─────────────
  const overallRows = gen.map(gen.record({
    specs: gen.array(gen.record({ kr: gen.bool(), z: gen.oneOf(gen.pick([-1, -0.5, 0, 0.5, 1, 1, NaN, null]), gen.float(-3, 3)), hasRank: gen.pick([true, true, true, false]) }), 0, 14),
    seed: gen.int(0, 1e9)
  }), ({ specs, seed }) => ({
    rows: specs.map((spec, index) => ({ sym: spec.kr ? `${100000 + index}.KS` : `U${index}`, _compositeZ: spec.z, rank: spec.hasRank && Number.isFinite(spec.z) ? Math.max(0, Math.min(100, Math.round(50 + spec.z * 5))) : spec.hasRank ? 50 : null })),
    seed
  }));
  const marketOfSym = (sym) => (/\.K[SQ]$/.test(sym) ? 'KR' : 'US');
  const fromRounded = (rows) => rows.map((row) => { // ordinal from the rounded 0-100 percentile
    const ok = (x) => Number.isFinite(x?._compositeZ) && Number.isFinite(x?.rank);
    return { ...row, overallRank: ok(row) ? 1 + rows.filter((o) => ok(o) && marketOfSym(o.sym) === marketOfSym(row.sym) && o.rank > row.rank).length : null };
  });
  const positional = (rows) => { // position with input-index tie-break: ties get 1, 2
    const ok = (x) => Number.isFinite(x?._compositeZ) && Number.isFinite(x?.rank);
    const ranks = new Map();
    for (const market of ['US', 'KR']) rows.map((row, index) => ({ row, index })).filter(({ row }) => ok(row) && marketOfSym(row.sym) === market).sort((a, b) => b.row._compositeZ - a.row._compositeZ || a.index - b.index).forEach(({ index }, position) => ranks.set(index, position + 1));
    return rows.map((row, index) => ({ ...row, overallRank: ranks.get(index) ?? null }));
  };
  const oneMarket = (rows) => withOverallRanks(rows.map((row) => ({ ...row, rankingMarket: 'ALL' })));
  // overallRank = 1 + number of same-market ranked rows with a strictly higher unrounded composite (1, 1, 3), null when
  // unranked; the same for every input order.
  check(results, 'overall rank is the competition rank of the unrounded composite per market', overallRows, (impl) => ({ rows, seed }) => {
    const out = impl(rows);
    const again = new Map(impl(shuffled(rows, seed)).map((row) => [row.sym, row.overallRank]));
    const ok = (x) => Number.isFinite(x?._compositeZ) && Number.isFinite(x?.rank);
    for (const row of out) {
      const expected = ok(row) ? 1 + rows.filter((o) => ok(o) && marketOfSym(o.sym) === marketOfSym(row.sym) && o._compositeZ > row._compositeZ).length : null;
      if (row.overallRank !== expected) return `${row.sym} z=${row._compositeZ} got ${row.overallRank}, expected ${expected}`;
      if (again.get(row.sym) !== row.overallRank) return `${row.sym} ${row.overallRank} becomes ${again.get(row.sym)} after a shuffle`;
    }
    return true;
  }, withOverallRanks, { 'ordinal from rounded percentile': fromRounded, 'index tie-break': positional, 'one market': oneMarket }, { runs: 500 });

  // The displayed "상위 X%" never improves as the percentile falls; a missing or rejected rank reads as no rank.
  const percentiles = Array.from({ length: 201 }, (_, i) => i / 2);
  checkExhaust(results, 'rankGrade is monotone in the percentile', cartesian({ p: percentiles, q: [0, 0.5, 33.3, 49.5, 50, 99, 99.5, 100] }), (grade) => ({ p, q }) => {
    const num = (text) => Number(String(text).replace(/[^0-9.]/g, ''));
    if (p < q && !(num(grade(p)) >= num(grade(q)))) return `${p} reads ${grade(p)}, ${q} reads ${grade(q)}`;
    if (grade(null) !== null || grade(NaN) !== null || grade(undefined) !== null) return 'missing percentile printed a grade';
    return visibleRank({ rank: p, screenStatus: 'rejected' }) === null || 'a rejected row shows a rank';
  }, rankGrade, { 'inverted': (rank) => (Number.isFinite(rank) ? `상위 ${Math.max(1, Math.round(rank))}%` : null) });

  // ── Factor percentile (P1780: tie order from the input; P2631: rank from a rounded score) ──────────────────────────
  const factorRow = (sym, seed) => ({
    sym, sector: 'Tech', ret1m: seed, ret3m: seed * 0.8, ret6m: seed * 0.5, ret12m: seed * 3, pctSma50: seed, pctSma200: seed * 0.6, vol: 20 - seed, kalmanVelConf: seed / 10,
    observedAt: '1970-01-01T00:00:00.000Z', factorObservedAt: '1970-01-01T00:00:00.000Z', factorSourceKind: 'T3_PUBLIC_DELAYED', factorAllowedUse: 'research-relative-ranking-only', factorQuality: { status: 'CURRENT', stale: false }
  });
  const factorInput = gen.record({ seeds: gen.array(gen.oneOf(gen.pick([1, 2, 3, 4, 5, 6, 2, 3]), gen.float(1, 6)), 5, 11), seed: gen.int(0, 1e9) });
  const realFactor = (rows) => computeFactorRanks({ rows, now: 0 }).rows;
  const regroup = (rows, keyOf) => { // re-derive rank from the real composite with another grouping rule
    const out = realFactor(rows).map((row) => ({ ...row }));
    const ranked = out.filter((row) => Number.isFinite(row._compositeZ)).sort((a, b) => a._compositeZ - b._compositeZ);
    const n = ranked.length;
    for (let start = 0; start < n;) {
      let end = start + 1;
      while (keyOf && end < n && keyOf(ranked[end]) === keyOf(ranked[start])) end += 1;
      for (let i = start; i < end; i += 1) ranked[i].rank = n >= 5 ? Math.round(((keyOf ? (start + end - 1) / 2 : i) / (n - 1)) * 100) : null;
      start = end;
    }
    return out;
  };
  // rank = round(midrank / (n - 1) * 100) of the unrounded composite (equal composites share it), a higher composite
  // never ranks lower, and every symbol keeps its rank under any input order.
  check(results, 'factor percentile: tie-aware midrank of the unrounded composite, order-free', factorInput, (impl) => ({ seeds, seed }) => {
    const rows = seeds.map((value, index) => factorRow(`F${index}`, value));
    const out = impl(rows);
    const again = new Map(impl(shuffled(rows, seed)).map((row) => [row.sym, row.rank]));
    const ranked = out.filter((row) => Number.isFinite(row._compositeZ)).sort((a, b) => a._compositeZ - b._compositeZ);
    const n = ranked.length;
    for (const row of ranked) {
      const start = ranked.findIndex((o) => o._compositeZ === row._compositeZ);
      const end = ranked.length - [...ranked].reverse().findIndex((o) => o._compositeZ === row._compositeZ);
      const expected = n >= 5 ? Math.round(((start + end - 1) / 2 / (n - 1)) * 100) : null;
      if (row.rank !== expected) return `${row.sym} z=${row._compositeZ} rank ${row.rank}, expected ${expected}`;
      if (again.get(row.sym) !== row.rank) return `${row.sym} rank ${row.rank} becomes ${again.get(row.sym)} after a shuffle`;
    }
    for (const a of ranked) for (const b of ranked) if (a._compositeZ > b._compositeZ && a.rank < b.rank) return `${a.sym} has a higher composite but a lower rank`;
    return out.every((row) => row.rank == null || (row.rank >= 0 && row.rank <= 100)) || 'rank outside 0..100';
  }, realFactor, { 'input-order ties': (rows) => regroup(rows, null), 'rounded composite': (rows) => regroup(rows, (row) => Math.round(row._compositeZ * 10) / 10) }, { runs: 250 });

  // ── Comparators: laws over generated triples, missing keys included ────────────────────────────────────────────────
  const RANK_ORDER = { lead: 0, major: 1, minor: 2, context: 3 };
  const fact = gen.record({ tier: gen.pick([1, 2, 3, 9, null, undefined, NaN, '2']), score: gen.pick([0, 10, 50, null, undefined, NaN, '30', 'x']), rank: gen.pick(['lead', 'major', 'minor', 'context', undefined, 'bogus']), materiality: gen.pick([0, 1, 2.5, null, undefined, NaN]) });
  // byReportOrder: publisher tier, then feed score, then materiality — a total preorder even when a field is missing.
  check(results, 'byReportOrder comparator laws', gen.tuple(fact, fact, fact),
    comparatorLaws((f) => [Number.isFinite(f.tier) ? f.tier : 9, Number(f.score) || 0, RANK_ORDER[f.rank] ?? 9, f.materiality || 0]),
    byReportOrder, { 'raw subtraction': (a, b) => a.tier - b.tier || b.score - a.score }, { runs: 1500 });

  const criteria = gen.oneOf(gen.constant(null), gen.map(gen.record({ total: gen.int(1, 4), known: gen.int(0, 4), met: gen.int(0, 4) }), ({ total, known, met }) => ({ total, known: Math.min(known, total), met: Math.min(met, known, total) })));
  // compareCriteria: fully checked rows first, then the met count; null criteria last within their group.
  for (const dir of ['desc', 'asc']) {
    check(results, `compareCriteria(${dir}) comparator laws`, gen.tuple(criteria, criteria, criteria),
      comparatorLaws((c) => [!!c && c.known === c.total, c?.met ?? -1]),
      (a, b) => compareCriteria(a, b, dir), { 'no null guard': (a, b) => (b?.met - a?.met) * (dir === 'asc' ? -1 : 1) }, { runs: 1500 });
  }

  // compareStableText: code-unit order; 0 only for the same text (localeCompare reads composed and decomposed é as equal).
  const texts = gen.pick(['', 'a', 'A', 'b', 'é', 'é', '가', '나', 'NVDA', 'nvda', '10', '9', null, undefined, '𝔸', 'Z']);
  check(results, 'compareStableText comparator laws', gen.tuple(texts, texts, texts), comparatorLaws((t) => String(t ?? '')),
    compareStableText, { 'localeCompare': (a, b) => String(a).localeCompare(String(b)) }, { runs: 1500 });

  // ── Sorted lists: order, missing values, and input-order independence ────────────────────────────────────────────
  // topRankedPicks: highest percentile first, the overall rank breaks a percentile tie; the picked set and order are
  // the same for every input order (P1780).
  const pickInput = gen.map(gen.record({ ranks: gen.array(gen.pick([100, 98, 98, 95, 90, 90, 80, '97', null]), 0, 10), seed: gen.int(0, 1e9), limit: gen.int(1, 5) }), ({ ranks, seed, limit }) => {
    const rows = ranks.map((rank, index) => ({ sym: `P${index}`, market: 'US', screenStatus: index % 7 === 6 ? 'rejected' : 'passed', rank, pctSma200: 5, ret5d: 1, adrPct: 2 }));
    const num = (x) => (x == null ? null : Number(x));
    rows.forEach((row) => { row.overallRank = num(row.rank) == null ? null : 1 + rows.filter((o) => num(o.rank) != null && num(o.rank) > num(row.rank)).length; });
    return { rows, seed, limit };
  });
  const keyOfRow = (rows) => (sym) => { const row = rows.find((o) => o.sym === sym); return `${Number(row.rank)}|${row.overallRank}`; };
  check(results, 'topRankedPicks takes the highest percentiles in order', pickInput, (impl) => ({ rows, limit }) => {
    const out = impl(rows, { limit });
    const eligible = rows.filter((row) => row.screenStatus === 'passed' && row.rank != null).sort((a, b) => Number(b.rank) - Number(a.rank) || a.overallRank - b.overallRank).slice(0, limit);
    const got = out.map(keyOfRow(rows)).join(','), want = eligible.map((row) => `${Number(row.rank)}|${row.overallRank}`).join(',');
    return got === want || `keys ${got}, expected ${want}`;
  }, topRankedPicks, { 'text sort': (rows, { limit }) => rows.filter((row) => row.screenStatus === 'passed' && row.rank != null).sort((a, b) => String(b.rank).localeCompare(String(a.rank))).slice(0, limit).map((row) => row.sym) }, { runs: 400 });
  check(results, 'topRankedPicks is independent of input order', pickInput, (impl) => ({ rows, seed, limit }) => {
    const a = impl(rows, { limit }).join(','), b = impl(shuffled(rows, seed), { limit }).join(',');
    return a === b || `${a} vs ${b} after a shuffle`;
  }, topRankedPicks, { 'text sort': (rows, { limit }) => rows.filter((row) => row.rank != null).sort((a, b) => String(b.rank).localeCompare(String(a.rank))).slice(0, limit).map((row) => row.sym) },
  { runs: 400 });

  // rankSectorPeriod: largest return first, missing returns last (alphabetical), and the same order for every input order.
  const sectorInput = gen.record({ pcts: gen.array(gen.pick([1.2, 1.2, -0.5, 0, 3.1, null, null, NaN]), 0, 9), seed: gen.int(0, 1e9) });
  const sectorItems = (pcts) => pcts.map((pct, index) => ({ symbol: `XL${String.fromCharCode(65 + index)}`, pct }));
  const sectorRank = (items) => rankSectorPeriod(items, new Map(), '1d').rows;
  check(results, 'rankSectorPeriod: descending, missing last', sectorInput, (impl) => ({ pcts }) => {
    const rows = impl(sectorItems(pcts));
    let seenNull = false;
    for (let i = 0; i < rows.length; i += 1) {
      if (rows[i].pct == null) { seenNull = true; if (i > 0 && rows[i - 1].pct == null && rows[i - 1].symbol > rows[i].symbol) return 'missing rows not by symbol'; continue; }
      if (seenNull) return `a return ${rows[i].pct} after a missing one`;
      if (i > 0 && rows[i - 1].pct < rows[i].pct) return `${rows[i - 1].pct} before ${rows[i].pct}`;
    }
    return true;
  }, sectorRank, { 'null as zero': (items) => sectorRank(items).slice().sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0)) }, { runs: 400 });
  check(results, 'rankSectorPeriod is independent of input order', sectorInput, (impl) => ({ pcts, seed }) => {
    const items = sectorItems(pcts);
    const a = impl(items).map((row) => row.symbol).join(','), b = impl(shuffled(items, seed)).map((row) => row.symbol).join(',');
    return a === b || `${a} vs ${b} after a shuffle`;
  }, sectorRank, { 'input order kept for every tie': (items) => [...items].sort((a, b) => (b.pct ?? -1e9) - (a.pct ?? -1e9)) },
  { runs: 400 });

  // orderedScenarios: current branches first (lead/tie, then the alternative), then the met-core-condition bonus and
  // the share met; the output is a permutation of the items.
  const scenarioInput = gen.map(gen.record({ specs: gen.array(gen.record({ total: gen.int(0, 5), known: gen.int(0, 5), met: gen.int(0, 5), gate: gen.pick([true, false, null]) }), 1, 6), lead: gen.int(0, 5), alt: gen.int(0, 5), tie: gen.bool() }), ({ specs, lead, alt, tie }) => {
    const items = specs.map((s, i) => ({ id: `S${i}`, title: `시나리오 ${i}`, total: s.total, known: Math.min(s.known, s.total), met: Math.min(s.met, s.known, s.total), gate: s.gate == null ? null : { met: s.gate }, fit: '1/2', conditions: [] }));
    const leadId = items[lead % items.length].id, altId = items[alt % items.length].id;
    const tiedIds = tie && items.length > 1 ? [leadId, items[(lead + 1) % items.length].id] : [];
    return { available: true, held: false, leadId, altId: altId === leadId ? null : altId, tiedIds, items };
  });
  const scenarioKey = (model) => {
    const leadIds = new Set(scenarioLead(model).ids);
    const current = leadIds.size + (model.altId ? 1 : 0);
    return (item) => [current ? (leadIds.has(item.id) ? 0 : item.id === model.altId ? 2 : 3) : 0, -(item.known >= 2 && item.total ? item.met / item.total + (item.gate?.met === true ? 1 : 0) : -1)];
  };
  check(results, 'orderedScenarios follows its documented keys', scenarioInput, (impl) => (model) => {
    const items = impl(model).items;
    if (items.length !== model.items.length || new Set(items.map((i) => i.id)).size !== items.length) return 'not a permutation';
    const key = scenarioKey(model);
    for (let i = 1; i < items.length; i += 1) {
      const [r0, f0] = key(items[i - 1]), [r1, f1] = key(items[i]);
      if (r0 > r1 || (r0 === r1 && f0 > f1)) return `${items[i - 1].id} ${show(key(items[i - 1]))} before ${items[i].id} ${show(key(items[i]))}`;
    }
    return true;
  }, orderedScenarios, { 'no core-condition bonus': (model) => ({ items: [...model.items].sort((a, b) => (b.known >= 2 && b.total ? b.met / b.total : -1) - (a.known >= 2 && a.total ? a.met / a.total : -1)) }) }, { runs: 500 });

  // feedFacets entity chips: more articles first, a ticker before a keyword at the same count, then the label — one
  // order for every article order.
  const ENTITIES = [{ key: 'T:NVDA', label: 'NVDA', kind: 'ticker' }, { key: 'T:AAPL', label: 'AAPL', kind: 'ticker' }, { key: 'K:ai', label: 'AI', kind: 'keyword' },
    { key: 'K:금리', label: '금리', kind: 'keyword' }, { key: 'T:005930.KS', label: '삼성전자', kind: 'ticker' }, { key: 'K:nvda', label: 'NVDA', kind: 'keyword' }];
  const feedInput = gen.record({ picks: gen.array(gen.array(gen.int(0, ENTITIES.length - 1), 0, 3), 0, 10), seed: gen.int(0, 1e9) });
  const feedRows = (picks) => picks.map((list, index) => { const entities = [...new Set(list)].map((i) => ENTITIES[i]); return { id: index, region: 'us', topic: 'macro', entities, entityKeys: new Set(entities.map((e) => e.key)), haystack: '', mine: false }; });
  const chipOrder = (rows) => feedFacets(rows, {}, { entityLimit: 20 }).entity.slice(1);
  const countOnly = (rows) => { const counts = new Map(); for (const row of rows) for (const e of row.entities) counts.set(e.key, { ...e, count: (counts.get(e.key)?.count || 0) + 1 }); return [...counts.values()].sort((a, b) => b.count - a.count); };
  check(results, 'feed entity chips: count, ticker first, label; order-free', feedInput, (impl) => ({ picks, seed }) => {
    const rows = feedRows(picks);
    const a = impl(rows), b = impl(shuffled(rows, seed));
    if (a.map((c) => c.key).join(',') !== b.map((c) => c.key).join(',')) return `${a.map((c) => c.key)} vs ${b.map((c) => c.key)} after a shuffle`;
    for (let i = 1; i < a.length; i += 1) {
      if (a[i - 1].count < a[i].count) return 'count not descending';
      if (a[i - 1].count === a[i].count && a[i - 1].kind === 'keyword' && a[i].kind === 'ticker') return 'keyword before ticker at the same count';
    }
    return true;
  }, chipOrder, { 'count only': countOnly }, { runs: 400 });

  // selectIntradayNews: newest first, at most `max`; the kept headlines and their order do not depend on feed order.
  const newsInput = gen.record({ minutes: gen.array(gen.pick([0, 5, 5, 10, 20, 20, 30]), 0, 10), max: gen.int(1, 5), seed: gen.int(0, 1e9) });
  const cycleEndMs = Date.parse('2026-11-30T00:00:00Z');
  const newsRows = (minutes) => minutes.map((m, i) => ({ title: `Headline ${i}`, link: `https://example.com/${i}`, publishedAt: new Date(cycleEndMs + m * 60000).toISOString() }));
  const intraday = (rows, max) => selectIntradayNews(rows, { cycleEndMs, max, nowMs: cycleEndMs + 3600000 });
  check(results, 'intraday news: newest first, newest kept', newsInput, (impl) => ({ minutes, max }) => {
    const out = impl(newsRows(minutes), max);
    const ms = out.map((row) => Date.parse(row.publishedAt));
    for (let i = 1; i < ms.length; i += 1) if (ms[i - 1] < ms[i]) return 'not newest first';
    const want = [...minutes].sort((a, b) => b - a).slice(0, max).map((m) => cycleEndMs + m * 60000);
    return ms.join(',') === want.join(',') || `times ${ms}, expected ${want}`;
  }, intraday, { 'oldest first': (rows, max) => intraday(rows, 99).reverse().slice(0, max) }, { runs: 400 });
  check(results, 'intraday news is independent of feed order', newsInput, (impl) => ({ minutes, max, seed }) => {
    const rows = newsRows(minutes);
    const a = impl(rows, max).map((row) => row.title).join(','), b = impl(shuffled(rows, seed), max).map((row) => row.title).join(',');
    return a === b || `${a} vs ${b} after a shuffle`;
  }, intraday, { 'feed order': (rows, max) => rows.slice(0, max) },
  { runs: 400 });

  report(fail, results);
}
