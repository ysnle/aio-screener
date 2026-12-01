// The producer side of the news ticker seed (src/domain/news/ticker-seed.js): the classic tables the browser's ticker
// readings use, the model fingerprint over those readings and tables, and the attach step scripts/fetch-data.mjs runs on
// the rows it publishes. scripts/ci-news-ticker-seed-model-check.mjs holds the committed stamp to the fingerprint.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { repoRoot } from './repo-fs.mjs';
import { literalText, readClassicLiteral } from './classic-registries.mjs';
import { verdictModelFiles } from './verdict-model.mjs';
import { definitionFingerprint } from '../../src/domain/shared/definition-fingerprint.js';
import { articleTickers } from '../../src/domain/news/article-tickers.js';
import { resolveNewsIssuers } from '../../src/domain/news/stories.js';
import { newsTickerSeed } from '../../src/domain/news/ticker-seed.js';
import { NEWS_TICKER_SEED_MODEL } from '../../src/domain/news/ticker-seed-model.js';

export const NEWS_TICKER_SEED_ENTRIES = Object.freeze(['src/domain/news/article-tickers.js', 'src/domain/news/stories.js', 'src/domain/news/ticker-seed.js']);
const MODEL_FILE = 'src/domain/news/ticker-seed-model.js'; // the stamp itself is not an input of the stamp

/** The tables the shell hands the readings: KNOWN_TICKERS (a `new Set([...])`), KR_TICKER_MAP, the registry entries. */
export function readNewsTickerTables(root = repoRoot) {
  const dataSource = readFileSync(path.join(root, 'js/aio-data.js'), 'utf8');
  const knownText = literalText(dataSource.replace(/\bKNOWN_TICKERS\s*=\s*new Set\(\s*\[/, 'KNOWN_TICKERS = ['), 'KNOWN_TICKERS');
  if (knownText == null) throw new Error('KNOWN_TICKERS: `new Set([` assignment not found in js/aio-data.js');
  const knownTickers = vm.runInNewContext(`(${knownText})`, {});
  if (!Array.isArray(knownTickers) || !knownTickers.length) throw new Error('KNOWN_TICKERS: empty or not an array');
  const nameMap = readClassicLiteral('KR_TICKER_MAP', { file: 'js/aio-data.js', rootDir: root });
  const registry = readClassicLiteral('AIO_TICKER_NAME_REGISTRY', { rootDir: root });
  return { knownTickers, nameMap, entries: registry.entries || {} };
}

/** The repo files whose source text the stamp covers (the readings' static import closure, the stamp file left out). */
export function newsTickerSeedModelFiles(root = repoRoot) {
  return verdictModelFiles(root, NEWS_TICKER_SEED_ENTRIES).filter((rel) => rel !== MODEL_FILE);
}

/** `news-ticker-seed:<16 hex>` over the readings' source text (line endings normalised) and the three tables. */
export function newsTickerSeedModelFingerprint(root = repoRoot, tables = readNewsTickerTables(root)) {
  const files = Object.fromEntries(newsTickerSeedModelFiles(root).map((rel) => [rel, readFileSync(path.join(root, rel), 'utf8').replace(/\r\n?/g, '\n')]));
  return definitionFingerprint('news-ticker-seed', { files, tables });
}

/** The bound readings, as src/app/compatibility-globals.js binds them in the browser. */
export function newsTickerReaders(tables) {
  const lists = { knownTickers: new Set(tables.knownTickers), nameMap: tables.nameMap };
  return { tickers: (item) => articleTickers(item, lists), issuers: (row, candidates) => resolveNewsIssuers(row, candidates, tables.entries) };
}

// The row the browser holds for a published `news` article: js/aio-data.js _aioApplyNewsBackstop copies these fields
// (title, desc, summary; headline is the title). An intraday row is read as published.
export const backstopTextView = (row) => ({ title: row?.title, headline: row?.title, desc: row?.desc || row?.description || '', summary: row?.summary || row?.ko_summary || '' });

/**
 * Sets `tickerSeed` on each row in place (rows must be in their final published text). Nothing is attached, and
 * stale seeds are removed, when the committed stamp is not this code's fingerprint: the browser would otherwise take
 * seeds read by other rules under the same stamp. Returns { attached, model, skipped }.
 */
export function attachNewsTickerSeeds({ news = [], intraday = [] } = {}, { root = repoRoot } = {}) {
  const rows = [...news.map((row) => [row, backstopTextView(row)]), ...intraday.map((row) => [row, row])].filter(([row]) => row && typeof row === 'object');
  rows.forEach(([row]) => { delete row.tickerSeed; });
  const tables = readNewsTickerTables(root);
  const live = newsTickerSeedModelFingerprint(root, tables);
  if (live !== NEWS_TICKER_SEED_MODEL) return { attached: 0, model: NEWS_TICKER_SEED_MODEL, skipped: `stale-model:${live}` };
  const readers = newsTickerReaders(tables);
  let attached = 0;
  for (const [row, view] of rows) {
    const seed = newsTickerSeed(view, readers);
    if (seed) { row.tickerSeed = seed; attached += 1; }
  }
  return { attached, model: NEWS_TICKER_SEED_MODEL, skipped: null };
}
