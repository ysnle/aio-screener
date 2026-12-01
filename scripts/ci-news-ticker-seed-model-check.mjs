#!/usr/bin/env node
// The news ticker seed's model stamp (src/domain/news/ticker-seed-model.js) against the live fingerprint: the source
// text of the ticker readings (article-tickers.js, stories.js, ticker-seed.js and their imports) and the classic tables
// they read (KNOWN_TICKERS, KR_TICKER_MAP, AIO_TICKER_NAME_REGISTRY.entries). A stale stamp would let the browser
// take seeds the producer read under other rules, so it fails here with the value to commit. It also holds that a
// seed equals the browser's own local reading on every published row, and that a row edited after seeding is refused.
//   node scripts/ci-news-ticker-seed-model-check.mjs
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { repoRoot } from './lib/repo-fs.mjs';
import { NEWS_TICKER_SEED_MODEL } from '../src/domain/news/ticker-seed-model.js';
import { newsTickerSeed, seededArticleTickers, seededNewsIssuers } from '../src/domain/news/ticker-seed.js';
import { newsTickerSeedModelFingerprint, newsTickerSeedModelFiles, readNewsTickerTables, newsTickerReaders, backstopTextView } from './lib/news-ticker-seeds.mjs';

const errors = [];
const check = (label, ok) => { if (!ok) errors.push(label); };

const tables = readNewsTickerTables(repoRoot);
const live = newsTickerSeedModelFingerprint(repoRoot, tables);
const files = newsTickerSeedModelFiles(repoRoot);
check(`stamp is stale: set NEWS_TICKER_SEED_MODEL in src/domain/news/ticker-seed-model.js to '${live}' (committed '${NEWS_TICKER_SEED_MODEL}')`, live === NEWS_TICKER_SEED_MODEL);
check('the fingerprint covers the three readings', ['src/domain/news/article-tickers.js', 'src/domain/news/stories.js', 'src/domain/news/ticker-seed.js'].every((rel) => files.includes(rel)));
check('the stamp file is not its own input', !files.includes('src/domain/news/ticker-seed-model.js'));

// Seeds read on the repository's published rows equal the local reading, row by row.
const readers = newsTickerReaders(tables);
const dataPath = path.join(repoRoot, 'public-data/data.json');
let rows = [];
if (existsSync(dataPath)) {
  const data = JSON.parse(readFileSync(dataPath, 'utf8'));
  rows = [...(data.news || []).map(backstopTextView), ...(data.newsIntraday || [])].filter((row) => row && row.title);
}
let compared = 0;
for (const row of rows) {
  const seeded = { ...row, tickerSeed: newsTickerSeed(row, readers) };
  if (!seeded.tickerSeed) continue;
  const tickers = readers.tickers(row);
  const candidates = tickers.map((symbol) => '$' + symbol);
  const ok = JSON.stringify(seededArticleTickers(seeded)) === JSON.stringify(tickers)
    && JSON.stringify(seededNewsIssuers(seeded, candidates)) === JSON.stringify(readers.issuers(row, candidates));
  if (!ok) errors.push(`seed differs from the local reading: ${row.title}`);
  compared += 1;
  const edited = { ...seeded, title: seeded.title + ' (updated)' };
  if (seededArticleTickers(edited) !== null || seededNewsIssuers(edited, candidates) !== null) errors.push(`a seed attached to edited text: ${row.title}`);
}

if (errors.length) {
  console.error(`[news-ticker-seed-model] FAIL ${errors.length}`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}
console.log(`[news-ticker-seed-model] PASS stamp ${live}; ${files.length} files + 3 tables; ${compared} published rows seed = local reading`);
