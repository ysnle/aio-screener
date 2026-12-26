// Canonical data registries (migrated from legacy js/*.js literals into content/registries/*.json).
// Every reader reads pure JSON from `content/registries/` by default, and still supports `{ source }` for
// synthetic JS-literal test fixtures. A missing file, malformed JSON/literal, or empty table throws with the
// table name so a producer never publishes an empty refresh.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { repoRoot } from './repo-fs.mjs';

const usableKoreanName = (ticker, entry) =>
  typeof entry?.kr === 'string' && entry.kr !== '' && !/_dup$/i.test(ticker) && entry.kr !== '_skip' && entry.en !== '_skip';
const koreanNames = (entries) => Object.fromEntries(
  Object.entries(entries && typeof entries === 'object' ? entries : {})
    .filter(([ticker, entry]) => usableKoreanName(ticker, entry))
    .map(([ticker, entry]) => [ticker, entry.kr])
);

/** Table name -> canonical JSON file under content/registries/. */
export const CLASSIC_TABLE_FILES = Object.freeze({
  SCREENER_DB: 'content/registries/screener-db.json',
  SCREENER_DB_META: 'content/registries/screener-db.json',
  THEME_MAP: 'content/registries/themes.json',
  SUB_THEMES: 'content/registries/themes.json',
  RRG_SECTORS: 'content/registries/themes.json',
  RRG_SUBSECTORS: 'content/registries/themes.json',
  KR_THEME_MAP: 'content/registries/kr-market.json',
  KR_STOCK_DB: 'content/registries/kr-market.json',
  AIO_TICKER_NAME_REGISTRY: 'content/registries/ticker-names.json',
  GLOSSARY: 'content/registries/glossary.json',
  KNOWN_TICKERS: 'content/registries/news-tickers.json',
  KR_TICKER_MAP: 'content/registries/news-tickers.json',
  _TG_PAGE_TAGS: 'content/registries/news-tickers.json',
});

const JSON_TABLE_SELECTORS = Object.freeze({
  SCREENER_DB: (doc) => doc?.rows,
  SCREENER_DB_META: (doc) => doc?.meta,
  THEME_MAP: (doc) => doc?.themes,
  SUB_THEMES: (doc) => doc?.subThemes,
  RRG_SECTORS: (doc) => doc?.rrgSectors,
  RRG_SUBSECTORS: (doc) => doc?.rrgSubsectors,
  KR_THEME_MAP: (doc) => doc?.themeMap,
  KR_STOCK_DB: (doc) => doc?.stockDb,
  AIO_TICKER_NAME_REGISTRY: (doc) => doc,
  GLOSSARY: (doc) => doc,
  KNOWN_TICKERS: (doc) => doc?.knownTickers,
  KR_TICKER_MAP: (doc) => doc?.krTickerMap,
  _TG_PAGE_TAGS: (doc) => doc?.tgPageTags,
});

const escapeName = (name) => name.replace(/[$]/g, '\\$');

/**
 * The text of the literal assigned to `name` in JS `source` (retained for synthetic test inputs),
 * or null when there is none.
 */
export function literalText(source, name) {
  const head = new RegExp(`(?<![A-Za-z0-9_$.])(?:window\\.)?${escapeName(name)}\\s*=(?!=)\\s*([\\[{])`).exec(source);
  if (!head) return null;
  const start = head.index + head[0].length - 1;
  let depth = 0;
  let quote = null;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) { if (ch === '\\') i += 1; else if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'" || ch === '`') quote = ch;
    else if (ch === '/' && source[i + 1] === '/') { const nl = source.indexOf('\n', i); i = nl < 0 ? source.length : nl; }
    else if (ch === '/' && source[i + 1] === '*') { const close = source.indexOf('*/', i + 2); i = close < 0 ? source.length : close + 1; }
    else if (ch === '[' || ch === '{') depth += 1;
    else if (ch === ']' || ch === '}') { depth -= 1; if (depth === 0) return source.slice(start, i + 1); }
  }
  return null;
}

const isEmptyTable = (value) => (Array.isArray(value) ? value.length === 0 : !value || typeof value !== 'object' || Object.keys(value).length === 0);

/**
 * The text of the file that stores `name`: `source` when given, else CLASSIC_TABLE_FILES[name] (or `file`) under
 * `rootDir`. Throws when no file is known.
 */
export function classicSource(name, { source, file, rootDir = repoRoot } = {}) {
  if (source != null) return String(source);
  const rel = file || CLASSIC_TABLE_FILES[name];
  if (!rel) throw new Error(`registry table ${name}: no source file known`);
  return readFileSync(join(rootDir, rel), 'utf8');
}

/**
 * Read a registry table by name. Reads JSON directly from `content/registries/*.json` when no inline JS `source`
 * is passed; evaluates a JS assignment literal when `source` or a non-JSON `file` is passed.
 */
export function readClassicLiteral(name, { source, file, rootDir = repoRoot } = {}) {
  const rel = file || CLASSIC_TABLE_FILES[name];
  const raw = classicSource(name, { source, file, rootDir });
  const where = rel || 'the given source';
  let value;
  if (source == null && rel && rel.endsWith('.json')) {
    let parsed;
    try { parsed = JSON.parse(raw); } catch (error) { throw new Error(`registry table ${name}: invalid JSON in ${where} (${error.message})`); }
    const select = JSON_TABLE_SELECTORS[name];
    value = select ? select(parsed) : parsed?.[name];
    if (value == null) throw new Error(`registry table ${name}: missing in ${where}`);
  } else {
    const text = literalText(String(raw), name);
    if (text == null) throw new Error(`registry table ${name}: assignment not found in ${where}`);
    try { value = vm.runInNewContext(`(${text})`, {}); } catch (error) { throw new Error(`registry table ${name}: literal in ${where} does not evaluate (${error.message})`); }
  }
  if (isEmptyTable(value)) throw new Error(`registry table ${name}: empty in ${where}`);
  return value;
}

const requireArray = (name, value) => { if (!Array.isArray(value)) throw new Error(`registry table ${name}: not an array`); return value; };
const requireObject = (name, value) => { if (Array.isArray(value)) throw new Error(`registry table ${name}: not an object`); return value; };

/** SCREENER_DB: the US screener universe rows ({ sym, name, ... }) in source order. */
export const readScreenerDb = (options) => requireArray('SCREENER_DB', readClassicLiteral('SCREENER_DB', options));
/** SCREENER_DB_META: the universe's review metadata. */
export const readScreenerDbMeta = (options) => requireObject('SCREENER_DB_META', readClassicLiteral('SCREENER_DB_META', options));
/** THEME_MAP: the US themes ({ id, nameKr, etf, leaders, subThemes: [{ name, tickers }] }) in screen order. */
export const readThemeMap = (options) => requireArray('THEME_MAP', readClassicLiteral('THEME_MAP', options));
/** SUB_THEMES: the US sub-theme list ({ id, tickers, etf }). */
export const readSubThemes = (options) => requireArray('SUB_THEMES', readClassicLiteral('SUB_THEMES', options));
/** RRG_SECTORS: the sector rotation rows. */
export const readRrgSectors = (options) => requireArray('RRG_SECTORS', readClassicLiteral('RRG_SECTORS', options));
/** RRG_SUBSECTORS: the sub-sector rotation rows ({ sym, benchmark, referenceOnly }). */
export const readRrgSubsectors = (options) => requireArray('RRG_SUBSECTORS', readClassicLiteral('RRG_SUBSECTORS', options));
/** KR_THEME_MAP: Korean theme id -> member rows ({ code, name, ... }). */
export const readKrThemeMap = (options) => requireObject('KR_THEME_MAP', readClassicLiteral('KR_THEME_MAP', options));
/** KR_STOCK_DB: six-digit KRX code -> { name, market, ... }. */
export const readKrStockDb = (options) => requireObject('KR_STOCK_DB', readClassicLiteral('KR_STOCK_DB', options));
/** GLOSSARY: canonical Korean investment glossary entries. */
export const readGlossary = (options) => requireArray('GLOSSARY', readClassicLiteral('GLOSSARY', options));
/** News ticker tables: knownTickers, krTickerMap, tgPageTags. */
export function readNewsTickerConfig({ rootDir = repoRoot } = {}) {
  return JSON.parse(readFileSync(join(rootDir, 'content/registries/news-tickers.json'), 'utf8'));
}

/** AIO_TICKER_NAME_REGISTRY: { version, entries: { TICKER: { en, kr, alt } } }; throws when entries is empty. */
export function readTickerNameRegistry(options) {
  const registry = requireObject('AIO_TICKER_NAME_REGISTRY', readClassicLiteral('AIO_TICKER_NAME_REGISTRY', options));
  if (isEmptyTable(registry.entries) || Array.isArray(registry.entries)) throw new Error('registry table AIO_TICKER_NAME_REGISTRY: entries empty');
  return registry;
}

/** Ticker -> Korean name from the registry entries that carry one. */
export const koreanTickerNames = (registry) => koreanNames(registry?.entries);
