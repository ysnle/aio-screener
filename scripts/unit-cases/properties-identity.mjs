// Properties over generated inputs for ticker / issuer identity: what a typed symbol, code or name resolves to.
// Ledger class: a typed symbol rewritten to another issuer or listing (P2368, P1491, P2722, P1885, P1947, P1339).
// Every property runs on the real implementation and on a broken variant that reproduces the historical defect; the
// variant must fail. A failure on real code that looks like a defect is recorded in `counterexamples`, not fail().
import { forAll, gen, report } from '../lib/property.mjs';
import { resolveToolSymbol, isKrSymbol } from '../../src/ai/tools/symbol.js';
import { resolveRegisteredName, searchCandidates, isKnownSymbol, resolveHoldingInput } from '../../src/domain/instruments/resolve-name.js';
import { normalizeTickerInput } from '../../src/domain/instruments/ticker-symbol.js';
import { COMPANY_NICKNAMES, nicknameSymbol } from '../../src/domain/instruments/nicknames.js';
import { resolveInstrument, INSTRUMENT_REGISTRY, DECLARED_INSTRUMENT_ENTRIES } from '../../src/domain/instruments/instrument-registry.js';

export const counterexamples = [];

// ── Fixtures: the nickname table's own symbols (module export), plus the collision cases the unit checks pin
// (FORD vs F, GOOG vs GOOGL alias, HR vs WDAY alias, TSMC/NAVER names) and two-letter tickers with longer neighbours.
const HANGUL = /[가-힣]/;
const ENTRIES = {};
for (const [name, symbol] of Object.entries(COMPANY_NICKNAMES)) {
  const row = (ENTRIES[symbol] ||= {});
  if (HANGUL.test(name)) { if (!row.kr) row.kr = name; else (row.alt ||= []).push(name); } else if (!row.en) row.en = name; else (row.alt ||= []).push(name);
}
Object.assign(ENTRIES, {
  GOOGL: { ...ENTRIES.GOOGL, alt: [...(ENTRIES.GOOGL?.alt || []), 'google', 'goog'] },
  GOOG: { en: 'Alphabet Class C', kr: '알파벳 C' },
  WDAY: { en: 'Workday', alt: ['hr'] },
  HR: { en: 'Healthcare Realty', kr: '헬스케어리얼티' },
  F: { en: 'Ford', kr: '포드', alt: ['ford'] },
  SQ: { en: 'Block', kr: '블록' },
  TSM: { en: 'TSMC', kr: '대만반도체' },
  MA: { en: 'Mastercard', kr: '마스터카드' },
  MRVL: { en: 'Marvell', kr: '마벨', alt: ['marvell'] },
  ON: { en: 'ON Semi', kr: '온세미컨덕터', alt: ['onsemi'] },
  OKE: { en: 'ONEOK', kr: '원오크', alt: ['oneok'] },
  MSFT: { ...ENTRIES.MSFT, alt: [...(ENTRIES.MSFT?.alt || []), 'ms'] },
  MS: { en: 'Morgan Stanley', kr: '모건스탠리' },
  'BRK-B': { en: 'Berkshire Hathaway', kr: '버크셔 해서웨이' }
});
for (const entry of DECLARED_INSTRUMENT_ENTRIES) ENTRIES[entry.symbol] ||= { en: entry.evidence.name };
const KR_KQ = new Set(['086520', '247540']);
const KR_STOCK_DB = { '005930': { name: '삼성전자' }, '000660': { name: 'SK하이닉스' }, '086520': { name: '에코프로' }, '247540': { name: '에코프로비엠' },
  '035720': { name: '카카오' }, '035420': { name: 'NAVER' }, '051910': { name: 'LG화학' }, '005380': { name: '현대차' }, '006400': { name: '삼성SDI' } };
const krToYahoo = (code) => `${code}.${KR_KQ.has(code) ? 'KQ' : 'KS'}`;
const UNIVERSE = [{ sym: 'SPCX' }, { sym: 'BRK-B' }];
const US_TICKERS = Object.keys(ENTRIES).filter((symbol) => !/\.K[SQ]$/.test(symbol));
const KR_CODES = Object.keys(KR_STOCK_DB);
const UNREGISTERED_CAPS = ['FORD', 'BLOCK', 'NVDAA', 'SPCK', 'APPLE', 'ALPHABET', 'WORKDAY', 'MARVELL', 'ONEOK', 'NAVERR', 'XYZ', 'QQQQ', 'TESLA'];

// The browser wiring of the two root hooks (src/app/compatibility-globals.js:211-223), rebuilt from the same pure exports.
function makeRoot({ normalize = normalizeTickerInput, registered = resolveRegisteredName, entries = ENTRIES, krDb = KR_STOCK_DB, toYahoo = krToYahoo } = {}) {
  const isListed = (symbol) => UNIVERSE.some((row) => row.sym === symbol);
  return {
    _aioNormalizeTickerInput: (raw) => {
      const normalized = normalize(raw, { krStockDb: krDb, krToYahoo: toYahoo, isListed });
      if (normalized !== String(raw || '').trim().toUpperCase()) return normalized;
      return registered(raw, entries) || normalized;
    },
    _aioIsKnownTicker: (symbol) => isKnownSymbol(symbol, { entries, krStockDb: krDb, universe: UNIVERSE })
  };
}
const ROOT = makeRoot();

// Case/space variants a user or the model types for the same ticker.
const toFullWidth = (text) => text.replace(/[A-Za-z0-9]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0xFEE0));
const variants = (ticker) => [ticker, ticker.toLowerCase(), ticker[0] + ticker.slice(1).toLowerCase(), ` ${ticker} `, `\t${ticker.toLowerCase()}\n`, toFullWidth(ticker)];

// ── Broken variants (each reproduces a historical defect) ──
// P1339: aliases checked before the ticker itself, case-insensitively — GOOG opened GOOGL, HR opened Workday.
const aliasFirstRegistered = (raw, entries = {}) => {
  const text = String(raw || '').trim().toLowerCase();
  if (!text) return null;
  const byName = Object.keys(entries).find((symbol) => [entries[symbol].en, entries[symbol].kr, ...(entries[symbol].alt || [])].some((name) => name && String(name).toLowerCase() === text));
  return byName || (entries[text.toUpperCase()] ? text.toUpperCase() : null);
};
// v59.97: an all-capital word matched a display name case-insensitively — FORD (another issuer's ticker) opened Ford.
const caseBlindRegistered = (raw, entries = {}) => {
  const text = String(raw || '').trim();
  if (!text) return null;
  if (entries[text.toUpperCase()]) return text.toUpperCase();
  return Object.keys(entries).find((symbol) => [entries[symbol].en, entries[symbol].kr].some((name) => name && String(name).toLowerCase() === text.toLowerCase())) || null;
};
// P1317: a code gets `.KS` appended blindly, also to a form that already carries a suffix — not idempotent.
const suffixAppendingNormalize = (raw, options) => {
  const text = String(raw == null ? '' : raw).normalize('NFKC').trim().toUpperCase();
  return /^\d{6}/.test(text) ? `${text}.KS` : normalizeTickerInput(raw, options);
};
// P1885-type: the KOSPI/KOSDAQ resolver ignored — every bare code becomes `.KS`, so a KOSDAQ code and its `.KQ` form split.
const kospiOnlyRoot = makeRoot({ toYahoo: (code) => `${code}.KS` });
// Search that matches names only (a typed ticker prefix found nothing unless a name happened to contain it).
const namesOnlySearch = (raw, { entries = {}, limit = 6 } = {}) => {
  const query = String(raw || '').trim().toLowerCase();
  if (query.length < 2) return [];
  return Object.entries(entries).filter(([, row]) => [row?.kr, row?.en, ...(row?.alt || [])].filter(Boolean).some((name) => String(name).toLowerCase().includes(query)))
    .slice(0, limit).map(([symbol, row]) => ({ symbol, label: row?.kr || row?.en || symbol }));
};
// Currency inferred as USD for anything without a `.KS` suffix (KOSDAQ and index symbols became dollars).
const usdDefaultInstrument = ({ symbol }) => ({ symbol: String(symbol || '').trim().toUpperCase(), currency: /\.KS$/.test(String(symbol)) ? 'KRW' : 'USD' });

const shuffle = (list, r) => { const out = [...list]; for (let i = out.length - 1; i > 0; i -= 1) { const j = r.int(0, i); [out[i], out[j]] = [out[j], out[i]]; } return out; };
const shuffledEntries = (r) => Object.fromEntries(shuffle(Object.entries(ENTRIES), r));
const expectVariantCaught = (results, label, message) => { if (!message) results.push(`variant ${label} not caught`); };

export default async function run({ fail }) {
  const results = [];

  // P1339/P2368: an exact registered ticker resolves to itself in every case/space/width variant, through the tool
  // resolver, the name resolver, the holding box and the known-symbol check.
  const selfProp = ({ root, registered }) => (ticker) => {
    for (const typed of variants(ticker)) {
      const tool = resolveToolSymbol(root, typed);
      if (tool !== ticker) return `resolveToolSymbol(${JSON.stringify(typed)}) = ${tool}, expected ${ticker}`;
      const plain = typed.normalize('NFKC');
      const name = registered(plain, ENTRIES);
      if (name !== ticker) return `resolveRegisteredName(${JSON.stringify(plain)}) = ${name}, expected ${ticker}`;
      const holding = resolveHoldingInput(typed, { entries: ENTRIES, krStockDb: KR_STOCK_DB, universe: UNIVERSE, krToYahoo });
      if (holding.symbol !== ticker || !holding.known) return `resolveHoldingInput(${JSON.stringify(typed)}) = ${JSON.stringify(holding)}`;
      if (!isKnownSymbol(plain, { entries: ENTRIES })) return `isKnownSymbol(${JSON.stringify(plain)}) false`;
    }
    return true;
  };
  const tickerGen = gen.pick(US_TICKERS);
  results.push(forAll('registered ticker resolves to itself', tickerGen, selfProp({ root: ROOT, registered: resolveRegisteredName }), { runs: 300 }));
  {
    const broken = forAll('alias-first', gen.pick(['GOOG', 'HR', 'MS']), selfProp({ root: makeRoot({ registered: aliasFirstRegistered }), registered: aliasFirstRegistered }), { runs: 30 });
    expectVariantCaught(results, 'alias-first (P1339 GOOG→GOOGL, HR→WDAY)', broken);
  }
  // A leading `$` (cashtag) is how tickers are often typed: resolveToolSymbol strips one leading '$'.
  for (const ticker of ['NVDA', 'AAPL', 'F']) {
    const got = resolveToolSymbol(ROOT, `$${ticker}`);
    if (got !== ticker) results.push(`cashtag ticker resolves to itself: resolveToolSymbol("$${ticker}") = ${got}`);
  }

  // P1317/P2722: resolution is idempotent — resolving a resolved symbol changes nothing (one canonical key per issuer).
  const SAMPLE = [...US_TICKERS, ...KR_CODES, ...KR_CODES.map(krToYahoo), ...KR_CODES.map((code) => KR_STOCK_DB[code].name), ...Object.keys(COMPANY_NICKNAMES),
    ...UNREGISTERED_CAPS, 'brk.b', 'BRK/B', 'ford', 'Ford', 'tsmc', 'TSMC', 'NAVER', 'google', 'hr', '스엑', '삼성', '005930.kq', '００５９３０'];
  const wordGen = gen.oneOf(gen.pick(SAMPLE), gen.map(gen.tuple(gen.pick(SAMPLE), gen.pick(['', ' ', 'lower'])), ([word, how]) => (how === 'lower' ? word.toLowerCase() : `${how}${word}${how}`)), gen.text('ABCDEFKQS0123456789.-가나', 8));
  const idemProp = (root) => (word) => {
    const once = resolveToolSymbol(root, word);
    if (once == null) return true;
    const twice = resolveToolSymbol(root, once);
    return twice === once || `resolve(${JSON.stringify(word)}) = ${once} but resolve(${once}) = ${twice}`;
  };
  results.push(forAll('symbol resolution is idempotent', wordGen, idemProp(ROOT), { runs: 600 }));
  // The bare normaliser alone: a Latin+Hangul KRX name typed in lower case ("sk하이닉스") resolves on the first pass
  // (the name compare is case-insensitive, as the upper-cased fallback is).
  results.push(forAll('ticker normaliser is idempotent', wordGen, (word) => {
    const options = { krStockDb: KR_STOCK_DB, krToYahoo, isListed: (s) => UNIVERSE.some((row) => row.sym === s) };
    const once = normalizeTickerInput(word, options);
    const twice = normalizeTickerInput(once, options);
    return twice === once || `normalize(${JSON.stringify(word)}) = ${once}, again ${twice}`;
  }, { runs: 600 }));
  expectVariantCaught(results, 'suffix-appending normaliser (P1317)', forAll('suffix-append', wordGen, idemProp(makeRoot({ normalize: suffixAppendingNormalize })), { runs: 600 }));

  // P1339 v59.97/P1491: an all-capital ticker-shaped word that is not registered is never read as another issuer's name;
  // it matches a display name only in the registry's exact spelling (TSMC, NAVER). Lower-case 'ford' may name Ford.
  const capsGen = gen.oneOf(gen.pick(UNREGISTERED_CAPS), gen.pick(US_TICKERS), gen.text('ABCDEFGHIKLMNOPRSTUVWXYZ', 5));
  const neverRewrittenProp = (registered, root) => (word) => {
    if (!/^[A-Z]{1,5}$/.test(word)) return true;
    const exactName = (symbol) => [ENTRIES[symbol]?.en, ENTRIES[symbol]?.kr].includes(word);
    const byName = registered(word, ENTRIES);
    if (byName && byName !== word && !exactName(byName)) return `resolveRegisteredName(${word}) rewrote to ${byName}`;
    const tool = resolveToolSymbol(root, word);
    if (tool && tool !== word && !exactName(tool)) return `resolveToolSymbol(${word}) rewrote to ${tool}`;
    const holding = resolveHoldingInput(word, { entries: ENTRIES, universe: UNIVERSE });
    return holding.symbol === word || `resolveHoldingInput(${word}) rewrote to ${holding.symbol}`;
  };
  results.push(forAll('typed ticker never rewritten to another issuer', capsGen, neverRewrittenProp(resolveRegisteredName, ROOT), { runs: 500 }));
  expectVariantCaught(results, 'case-blind name match (FORD→F)', forAll('case-blind', capsGen, neverRewrittenProp(caseBlindRegistered, makeRoot({ registered: caseBlindRegistered })), { runs: 500 }));

  // P1317/P1885: a KRX code, its correct .KS/.KQ form (any case) and its registered Korean name are one instrument.
  // Narrowed: the KRX list resolves Hangul names only (ticker-symbol.js:31); a Latin KRX name such as NAVER resolves
  // only through the name registry, so it is left out here.
  const krProp = (root) => (code) => {
    const canonical = krToYahoo(code);
    const forms = [code, canonical, canonical.toLowerCase(), ` ${code} `, toFullWidth(code), ...(HANGUL.test(KR_STOCK_DB[code].name) ? [KR_STOCK_DB[code].name] : [])];
    for (const form of forms) {
      const got = resolveToolSymbol(root, form);
      if (got !== canonical) return `resolveToolSymbol(${JSON.stringify(form)}) = ${got}, expected ${canonical}`;
      if (!isKrSymbol(got)) return `isKrSymbol(${got}) false`;
    }
    const holding = resolveHoldingInput(code, { krStockDb: KR_STOCK_DB, krToYahoo });
    return holding.listingSymbol === canonical || `resolveHoldingInput(${code}).listingSymbol = ${holding.listingSymbol}`;
  };
  results.push(forAll('KRX code and its listing resolve together', gen.pick(KR_CODES), krProp(ROOT), { runs: 200 }));
  expectVariantCaught(results, 'KOSPI-only resolver (KOSDAQ code → .KS)', forAll('kospi-only', gen.pick(KR_CODES), krProp(kospiOnlyRoot), { runs: 200 }));
  // Either exchange suffix on a registered code, in any case or width, resolves to the registry's listing (the tool
  // resolver, the bare normaliser and the holding box); a suffix on an unregistered code stays as declared.
  const suffixGen = gen.record({ code: gen.oneOf(gen.pick(KR_CODES), gen.pick(['123456', '999999', '000001'])), suffix: gen.pick(['KS', 'KQ', 'ks', 'kq']), wide: gen.bool() });
  const suffixProp = ({ root, normalize }) => ({ code, suffix, wide }) => {
    const typed = wide ? toFullWidth(`${code}.${suffix}`) : `${code}.${suffix}`;
    const registered = !!KR_STOCK_DB[code];
    const expected = registered ? krToYahoo(code) : `${code}.${suffix.toUpperCase()}`;
    const bare = normalize(typed, { krStockDb: KR_STOCK_DB, krToYahoo });
    if (bare !== expected) return `normalizeTickerInput(${JSON.stringify(typed)}) = ${bare}, expected ${expected}`;
    if (registered) {
      const tool = resolveToolSymbol(root, typed);
      if (tool !== expected) return `resolveToolSymbol(${JSON.stringify(typed)}) = ${tool}, expected ${expected}`;
      const holding = resolveHoldingInput(typed, { krStockDb: KR_STOCK_DB, krToYahoo });
      if (holding.symbol !== expected || holding.listingSymbol !== expected) return `resolveHoldingInput(${JSON.stringify(typed)}) = ${JSON.stringify(holding)}`;
    }
    return true;
  };
  results.push(forAll('KRX suffix follows the registry', suffixGen, suffixProp({ root: ROOT, normalize: normalizeTickerInput }), { runs: 300 }));
  // The pre-fix normaliser: any explicit suffix kept as declared, so 247540.KS (a KOSPI listing that does not exist) passed.
  const declaredSuffixNormalize = (raw, options) => { const m = String(raw ?? '').normalize('NFKC').trim().toUpperCase().match(/^(\d{6})\.(KS|KQ)$/); return m ? `${m[1]}.${m[2]}` : normalizeTickerInput(raw, options); };
  expectVariantCaught(results, 'declared suffix kept (247540.KS)', forAll('declared-suffix', suffixGen, suffixProp({ root: makeRoot({ normalize: declaredSuffixNormalize }), normalize: declaredSuffixNormalize }), { runs: 300 }));
  // isKrSymbol: exactly the .KS/.KQ listings, any case (KRW quote currency follows it in stock-tools.js:45).
  results.push(forAll('isKrSymbol is the listing suffix', gen.oneOf(gen.pick([...KR_CODES.map(krToYahoo), ...US_TICKERS, '^KS11', '^KQ11', 'KRW=X', '005930']), gen.text('0123456789.KSQksq', 10)), (symbol) => {
    const expected = /\.k[sq]$/i.test(symbol);
    return isKrSymbol(symbol) === expected || `isKrSymbol(${symbol}) = ${isKrSymbol(symbol)}`;
  }, { runs: 400 }));

  // Search: every prefix (2+ characters, any case) of a registered ticker lists that ticker when the list is long enough,
  // whatever the registry's key order. (P2722-type "typed the start of a symbol, got nothing".)
  const prefixGen = (r) => { const ticker = r.pick(US_TICKERS.filter((t) => t.length >= 2)); const n = r.int(2, ticker.length); const prefix = ticker.slice(0, n); return { ticker, query: r.next() < 0.5 ? prefix.toLowerCase() : prefix, entries: shuffledEntries(r) }; };
  const prefixProp = (search) => ({ ticker, query, entries }) => {
    const found = search(query, { entries, krStockDb: KR_STOCK_DB, krToYahoo, limit: 1000 }).map((row) => row.symbol);
    return found.includes(ticker) || `search(${JSON.stringify(query)}) misses ${ticker}: ${found.join(',')}`;
  };
  results.push(forAll('ticker prefix search lists the ticker', prefixGen, prefixProp(searchCandidates), { runs: 400 }));
  expectVariantCaught(results, 'names-only search', forAll('names-only', prefixGen, prefixProp(namesOnlySearch), { runs: 400 }));
  // An exact ticker query ranks that ticker first, and a two-letter query never puts a longer ticker or a name match
  // ahead of the exact two-letter ticker (resolve-name.js searchCandidates ranks the exact ticker first, then "starts with").
  const exactFirstProp = (search) => ({ ticker, entries }) => {
    const found = search(ticker.toLowerCase(), { entries, krStockDb: KR_STOCK_DB, krToYahoo, limit: 6 }).map((row) => row.symbol);
    return found[0] === ticker || `search(${JSON.stringify(ticker.toLowerCase())}) ranks ${found.join(',')}`;
  };
  const exactGen = (r) => ({ ticker: r.pick(US_TICKERS.filter((t) => t.length >= 2)), entries: shuffledEntries(r) });
  results.push(forAll('exact ticker ranks first', exactGen, exactFirstProp(searchCandidates), { runs: 400 }));
  // A deterministic witness in the registry's own insertion order (js/aio-core.js lists MSFT, alt 'ms', before MS).
  const witnessEntries = { MSFT: ENTRIES.MSFT, MS: ENTRIES.MS, OKE: ENTRIES.OKE, ON: ENTRIES.ON };
  for (const query of ['ms', 'on']) {
    const got = searchCandidates(query, { entries: witnessEntries }).map((row) => row.symbol);
    if (got[0] !== query.toUpperCase()) results.push(`exact two-letter ticker ranks first in search: search("${query}") over ${Object.keys(witnessEntries).join(',')} = ${got.join(',')}`);
  }
  // The broken variant (names only) must lose the exact ticker in the same property.
  expectVariantCaught(results, 'names-only search (exact rank)', forAll('names-only exact', exactGen, exactFirstProp(namesOnlySearch), { runs: 400 }));

  // Nicknames are exact whole words: case and surrounding space never change the symbol, and every nickname symbol is
  // a registered issuer here (the resolver must never invent one).
  results.push(forAll('nickname lookup ignores case and space', gen.pick(Object.keys(COMPANY_NICKNAMES)), (word) => {
    const expected = COMPANY_NICKNAMES[word];
    for (const typed of [word, word.toUpperCase(), ` ${word} `]) if (nicknameSymbol(typed) !== expected) return `nicknameSymbol(${JSON.stringify(typed)}) = ${nicknameSymbol(typed)}`;
    return nicknameSymbol(`${word}x`) !== expected || `a longer word ${word}x matched`;
  }, { runs: 200 }));

  // P1947/P2066-type: the instrument adapter never calls a KRX symbol (.KS/.KQ, ^KS11/^KQ11) a dollar instrument, and the
  // same symbol in another case or with surrounding space keeps the same identity (symbol and currency).
  const instrumentGen = gen.oneOf(gen.pick([...KR_CODES.map(krToYahoo), '^KS11', '^KQ11', ...US_TICKERS]), gen.map(gen.pick([...KR_CODES.map(krToYahoo), 'SPY', 'QQQ', 'NVDA']), (s) => s.toLowerCase()));
  const krwProp = (resolve) => (symbol) => {
    const out = resolve({ symbol, registry: INSTRUMENT_REGISTRY });
    if (/\.K[SQ]$|^\^K[SQ]11$/i.test(symbol) && out.currency === 'USD') return `${symbol} resolved as USD`;
    if (/\.K[SQ]$/i.test(symbol) && out.currency !== 'KRW') return `${symbol} resolved as ${out.currency}`;
    return true;
  };
  results.push(forAll('KRX symbol is never a dollar instrument', instrumentGen, krwProp(resolveInstrument), { runs: 300 }));
  expectVariantCaught(results, 'USD-default currency', forAll('usd-default', instrumentGen, krwProp(usdDefaultInstrument), { runs: 300 }));
  for (const symbol of ['SPY', 'NVDA']) {
    const base = resolveInstrument({ symbol, registry: INSTRUMENT_REGISTRY });
    for (const typed of [symbol.toLowerCase(), ` ${symbol} `]) {
      const other = resolveInstrument({ symbol: typed, registry: INSTRUMENT_REGISTRY });
      if (other.symbol !== base.symbol || other.currency !== base.currency) {
        results.push(`instrument identity ignores case and space: ${JSON.stringify(typed)} = ${other.symbol}/${other.currency}, ${symbol} = ${base.symbol}/${base.currency}`);
      }
    }
  }

  report(fail, results);
}
