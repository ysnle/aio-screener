// The producer's news ticker seed (src/domain/news/ticker-seed.js): the browser's news model is the same with seeds
// and without them; a seed recorded for other text, or under another model stamp, is not taken; and a reader that took
// seeds without the key check is caught by the same property.
export default async function run({ load, fail }) {
  const { forAll, gen, report } = await load('scripts/lib/property.mjs');
  const { articleTickers } = await load('src/domain/news/article-tickers.js');
  const stories = await load('src/domain/news/stories.js');
  const { buildNewsSurfaceModel } = await load('src/domain/news/selection.js');
  const { newsTickerSeed, seededArticleTickers, seededNewsIssuers, tickerSeedKey } = await load('src/domain/news/ticker-seed.js');
  const { NEWS_TICKER_SEED_MODEL } = await load('src/domain/news/ticker-seed-model.js');

  // Small tables in the shell's shapes: listed symbols, a Korean name map, registry entries with names.
  const lists = { knownTickers: new Set(['NVDA', 'AMD', 'MU', 'TSM', 'AAPL', 'ARM', 'META']), nameMap: { '엔비디아': 'NVDA', '삼성전자': '005930', 'Micron': 'MU' } };
  const entries = { NVDA: { en: 'NVIDIA', kr: '엔비디아', alt: ['nvidia'] }, MU: { en: 'Micron', kr: '마이크론', alt: ['micron'] }, AAPL: { en: 'Apple', kr: '애플', alt: ['apple'] } };
  const readers = { tickers: (item) => articleTickers(item, lists), issuers: (row, candidates) => stories.resolveNewsIssuers(row, candidates, entries) };
  const NOW = Date.parse('2026-11-30T12:00:00Z');

  const word = gen.pick(['NVDA', '$NVDA', '(MU)', 'AMD', 'ARM', 'Micron', 'NVIDIA', 'Apple', '엔비디아', '삼성전자', 'stock', 'shares', 'earnings', 'rally',
    'Fed', 'yields', 'chips', 'guidance', 'says', 'Morgan Stanley', 'rises', 'falls', 'record', '주가', '실적', 'META']);
  const sentence = gen.map(gen.array(word, 2, 9), (words) => words.join(' '));
  const article = gen.record({ title: sentence, desc: gen.oneOf(gen.constant(''), sentence), topic: gen.pick(['semi', 'equity', 'macro', 'earnings']),
    score: gen.int(40, 95), hour: gen.int(1, 20), tier: gen.pick([1, 2, 3]) });
  const feed = gen.map(gen.array(article, 1, 8), (rows) => rows.map((row, index) => ({ title: `${row.title} #${index}`, desc: row.desc, topic: row.topic,
    score: row.score, tier: row.tier, source: 'Wire', country: 'us', link: `https://example.test/${index}`, pubDate: new Date(NOW - row.hour * 3600000).toISOString() })));

  // The browser wiring (src/app/compatibility-globals.js, js/aio-data.js getDisplayTickers without a translation cache).
  const env = (take) => {
    const extractTickers = (item) => take.tickers(item) ?? readers.tickers(item);
    const issuers = (row, candidates) => take.issuers(row, candidates) ?? readers.issuers(row, candidates);
    return {
      extractTickers, now: () => NOW, controls: () => ({}), displayTitle: (item) => item.title,
      stories: { key: stories.newsArticleKey, group: stories.groupNewsStories, isRevision: stories.isNewsRevision },
      displayTickers: (item) => issuers(item, extractTickers(item).map((symbol) => '$' + symbol)).map((symbol) => '$' + symbol).slice(0, 5),
    };
  };
  const seeded = { tickers: (item) => seededArticleTickers(item), issuers: (row, candidates) => seededNewsIssuers(row, candidates) };
  const none = { tickers: () => null, issuers: () => null };
  const view = (rows, take) => {
    const model = buildNewsSurfaceModel('market-news', rows, { countryFilter: 'all', topicFilter: 'all', sortMode: 'score', nowMs: NOW, windowStart: NOW - 86400000, windowEnd: NOW + 3600000 }, env(take));
    return JSON.stringify(model.eligibleItems.map((row) => [row.title, row.tickers]));
  };
  const seedAll = (rows, model, read = readers) => rows.map((row) => ({ ...JSON.parse(JSON.stringify(row)), tickerSeed: newsTickerSeed(row, read, model) }));
  // Another model's rules: a reading that differs from this code's, published under its own stamp.
  const otherRules = { tickers: () => ['AMD'], issuers: () => ['AMD'] };
  // Seeds swapped one row along: every row carries a seed recorded for another row's text.
  const swapped = (rows) => { const seeds = seedAll(rows); return rows.map((row, i) => ({ ...row, tickerSeed: seeds[(i + 1) % seeds.length].tickerSeed })); };
  const sameAsLocal = (take, prepare) => (rows) => view(prepare(rows), take) === view(rows, none) || 'model differs from the local reading';

  report(fail, [
    forAll('news ticker seed: model with seeds equals model without', feed, sameAsLocal(seeded, (rows) => JSON.parse(JSON.stringify(seedAll(rows)))), { runs: 150 }),
    forAll('news ticker seed: a seed recorded for other text is ignored', feed, sameAsLocal(seeded, swapped), { runs: 150 }),
    forAll('news ticker seed: a seed of another model is ignored', feed, sameAsLocal(seeded, (rows) => seedAll(rows, 'news-ticker-seed:0123456789abcdef', otherRules)), { runs: 150 }),
  ]);
  // The same other-rules seeds under this code's stamp are taken, so the case above holds by the stamp, not by chance.
  if (!forAll('other rules, same stamp', feed, sameAsLocal(seeded, (rows) => seedAll(rows, NEWS_TICKER_SEED_MODEL, otherRules)), { runs: 150 })) fail('news ticker seed: the stamp case does not exercise the stamp');

  // A seed read without the key check (a broken reader) attaches to the wrong rows, and the property says so.
  const unchecked = (item) => (typeof item?.tickerSeed === 'string' ? item.tickerSeed.split('|') : null);
  const broken = {
    tickers: (item) => { const parts = unchecked(item); return parts ? (parts[1] ? parts[1].split(',') : []) : null; },
    issuers: (row) => { const parts = unchecked(row); return parts ? (parts[2] ? parts[2].split(',') : []) : null; },
  };
  if (!forAll('broken reader', feed, sameAsLocal(broken, swapped), { runs: 150 })) fail('news ticker seed: the property does not catch a reader that skips the key check');

  // The key and the exact refusals.
  const row = { title: 'NVIDIA shares rally on record earnings, $NVDA', desc: 'Micron (MU) stock rises too' };
  const seed = newsTickerSeed(row, readers);
  const tickers = readers.tickers(row);
  if (!/^[0-9a-f]{16}\|/.test(seed || '') || seed.split('|')[0] !== tickerSeedKey(row)) fail(`news ticker seed: key format ${seed}`);
  if (JSON.stringify(seededArticleTickers({ ...row, tickerSeed: seed })) !== JSON.stringify(tickers)) fail('news ticker seed: a matching seed is taken');
  if (seededArticleTickers({ ...row, desc: row.desc + '.', tickerSeed: seed }) !== null) fail('news ticker seed: one changed character refuses the seed');
  if (seededArticleTickers({ ...row, tickerSeed: newsTickerSeed(row, readers, NEWS_TICKER_SEED_MODEL + 'x') }) !== null) fail('news ticker seed: another stamp refuses the seed');
  if (seededNewsIssuers({ ...row, tickerSeed: seed }, ['$AAPL', ...tickers.map((s) => '$' + s)]) !== null) fail('news ticker seed: other issuer candidates (a translation cache) read locally');
  if (seededArticleTickers({ ...row, tickerSeed: seed + '|x' }) !== null || seededArticleTickers({ ...row, tickerSeed: { k: 1 } }) !== null) fail('news ticker seed: a malformed seed is ignored');
  if (newsTickerSeed(row, { tickers: () => ['A|B'], issuers: () => [] }) !== null) fail('news ticker seed: a symbol that cannot be listed gives no seed');
}
