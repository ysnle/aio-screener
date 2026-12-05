// The model of the producer's per-article ticker seed (ticker-seed.js): a fingerprint over the source text of the
// ticker readings (article-tickers.js, stories.js, ticker-seed.js and their imports) and the classic tables they read
// (js/aio-data.js KNOWN_TICKERS and KR_TICKER_MAP, js/aio-core.js AIO_TICKER_NAME_REGISTRY.entries).
// scripts/ci-news-ticker-seed-model-check.mjs recomputes it and prints the new value when this one is stale.
export const NEWS_TICKER_SEED_MODEL = 'news-ticker-seed:14c39e3cf840f3aa';
