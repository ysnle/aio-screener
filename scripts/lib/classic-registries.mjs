// The data tables that the classic scripts in js/ assign as plain literals (the screener universe, the US and Korean
// theme maps, the Korean stock table, the ticker-name registry), read by scripts through this one module. Each table is
// located by its assignment (`var NAME = [` / `window.NAME = {`, also the minified `NAME=[`), cut at its matching
// bracket (strings, template text and comments skipped) and evaluated alone in an empty `node:vm` context.
// A missing assignment, a literal that does not evaluate, or an empty table throws with the table name: a script that
// went on with an empty universe would publish an empty refresh.
// Every reader takes `{ source }` (the file text, e.g. a synthetic fragment or a fetched bundle) or `{ rootDir }`.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { repoRoot } from './repo-fs.mjs';

/** Table name -> the repo file that assigns it. Moving a table to a data file changes this map and its reader. */
export const CLASSIC_TABLE_FILES = Object.freeze({
  SCREENER_DB: 'js/aio-data.js',
  SCREENER_DB_META: 'js/aio-data.js',
  THEME_MAP: 'js/aio-pages.js',
  SUB_THEMES: 'js/aio-pages.js',
  RRG_SECTORS: 'js/aio-pages.js',
  RRG_SUBSECTORS: 'js/aio-pages.js',
  KR_THEME_MAP: 'js/aio-kr-data.js',
  KR_STOCK_DB: 'js/aio-kr-data.js',
  AIO_TICKER_NAME_REGISTRY: 'js/aio-core.js',
});

const escapeName = (name) => name.replace(/[$]/g, '\\$');

/**
 * The text of the literal assigned to `name` in `source` (the first `NAME = [`/`{` that is not a property of another
 * object), or null when there is none. The search does not skip comments: an assignment written in a comment ahead
 * of the real one is cut there and fails to evaluate, which throws.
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

const isEmptyTable = (value) => Array.isArray(value) ? value.length === 0 : !value || typeof value !== 'object' || Object.keys(value).length === 0;

/**
 * The text of the file that assigns `name`: `source` when given, else CLASSIC_TABLE_FILES[name] (or `file`) under
 * `rootDir`. Throws when no file is known.
 */
export function classicSource(name, { source, file, rootDir = repoRoot } = {}) {
  if (source != null) return String(source);
  const rel = file || CLASSIC_TABLE_FILES[name];
  if (!rel) throw new Error(`classic table ${name}: no source file known`);
  return readFileSync(join(rootDir, rel), 'utf8');
}

/**
 * The literal assigned to `name`, evaluated. `source` is the file text; without it the file comes from
 * CLASSIC_TABLE_FILES (or `file`) under `rootDir`. Throws when the assignment is missing, does not evaluate, or is empty.
 */
export function readClassicLiteral(name, { source, file, rootDir = repoRoot } = {}) {
  const rel = file || CLASSIC_TABLE_FILES[name];
  source = classicSource(name, { source, file, rootDir });
  const where = rel || 'the given source';
  const text = literalText(String(source), name);
  if (text == null) throw new Error(`classic table ${name}: assignment not found in ${where}`);
  let value;
  // No vm timeout: the slice is a data literal, and a timeout under a loaded runner would read as an empty table.
  try { value = vm.runInNewContext(`(${text})`, {}); } catch (error) { throw new Error(`classic table ${name}: literal in ${where} does not evaluate (${error.message})`); }
  if (isEmptyTable(value)) throw new Error(`classic table ${name}: empty in ${where}`);
  return value;
}

const requireArray = (name, value) => { if (!Array.isArray(value)) throw new Error(`classic table ${name}: not an array`); return value; };
const requireObject = (name, value) => { if (Array.isArray(value)) throw new Error(`classic table ${name}: not an object`); return value; };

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

/** AIO_TICKER_NAME_REGISTRY: { version, entries: { TICKER: { en, kr, alt } } }; throws when entries is empty. */
export function readTickerNameRegistry(options) {
  const registry = requireObject('AIO_TICKER_NAME_REGISTRY', readClassicLiteral('AIO_TICKER_NAME_REGISTRY', options));
  if (isEmptyTable(registry.entries) || Array.isArray(registry.entries)) throw new Error('classic table AIO_TICKER_NAME_REGISTRY: entries empty');
  return registry;
}

/** Ticker -> Korean name from the registry entries that carry one, without the app's placeholders (`*_dup`, `_skip`). */
export const koreanTickerNames = (registry) => Object.fromEntries(Object.entries(registry?.entries || {})
  .filter(([ticker, entry]) => typeof entry?.kr === 'string' && entry.kr && !/_dup$/i.test(ticker) && entry.kr !== '_skip' && entry.en !== '_skip')
  .map(([ticker, entry]) => [ticker, entry.kr]));
