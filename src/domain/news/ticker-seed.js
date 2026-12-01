// The producer's per-article ticker seed. The browser's first news model reads every published article's tickers and
// issuers (getDisplayTickers: extractTickers, then resolveNewsIssuers), most of that model's cost on a cold cache. The
// producer reads both with the same functions and tables and publishes them on the row as `tickerSeed`. The browser
// takes a seed only when its key, recomputed from the browser's own row text and the browser's own model stamp, equals
// the recorded key: a seed never attaches to other text or to other reading rules, and anything else is read locally.
import { definitionFingerprint } from '../shared/definition-fingerprint.js';
import { articleTickerText } from './article-tickers.js';
import { newsIssuerText } from './stories.js';
import { NEWS_TICKER_SEED_MODEL } from './ticker-seed-model.js';

/** The content key: 16 hex over the model stamp and the two texts the readings read. */
export function tickerSeedKey(item, model = NEWS_TICKER_SEED_MODEL) {
  const stamp = definitionFingerprint('news-ticker-seed-key', [model, articleTickerText(item), newsIssuerText(item)]);
  return stamp.slice(stamp.lastIndexOf(':') + 1);
}

const symbols = (raw) => (Array.isArray(raw) ? raw.map(String) : []);
const listable = (rows) => rows.every((symbol) => symbol && !/[|,]/.test(symbol));

/**
 * `<key>|<tickers>|<issuers>` (comma lists) for `item` as the browser will hold it, or null when a symbol cannot be
 * listed. read: { tickers(item) -> bare symbols (articleTickers), issuers(row, candidates) -> symbols (resolveNewsIssuers) };
 * the issuers are read for the candidates getDisplayTickers passes without a translation cache ('$' + each ticker).
 */
export function newsTickerSeed(item, { tickers, issuers }, model = NEWS_TICKER_SEED_MODEL) {
  const found = symbols(tickers(item));
  const named = symbols(issuers(item, found.map((symbol) => '$' + symbol)));
  if (!listable(found) || !listable(named)) return null;
  return `${tickerSeedKey(item, model)}|${found.join(',')}|${named.join(',')}`;
}

function readSeed(item, model) {
  const seed = item?.tickerSeed;
  if (typeof seed !== 'string') return null;
  const parts = seed.split('|');
  if (parts.length !== 3 || parts[0] !== tickerSeedKey(item, model)) return null;
  const split = (text) => (text ? text.split(',') : []);
  return { tickers: split(parts[1]), issuers: split(parts[2]) };
}

/** The seeded articleTickers result for `item`, or null (no seed, other text, other model). */
export function seededArticleTickers(item, model = NEWS_TICKER_SEED_MODEL) {
  return readSeed(item, model)?.tickers ?? null;
}

/** The seeded resolveNewsIssuers result for `row` when `candidates` are the seeded ones, else null. */
export function seededNewsIssuers(row, candidates, model = NEWS_TICKER_SEED_MODEL) {
  const seed = readSeed(row, model);
  if (!seed || !Array.isArray(candidates)) return null;
  return candidates.join('\u0000') === seed.tickers.map((symbol) => '$' + symbol).join('\u0000') ? seed.issuers : null;
}
