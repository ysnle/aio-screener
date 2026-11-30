export function scheduleQuoteCrossSourceValidation(symbols, reason, root = globalThis) {
  if (!root.AIO || typeof root.AIO.validateQuoteCrossSources !== 'function') return;
  symbols = Array.from(new Set((symbols || []).map(function(sym) {
    return String(sym || '').trim().toUpperCase();
  }).filter(Boolean)));
  if (!symbols.length) return;
  root.clearTimeout(root._aioCrossSourceValidationTimer);
  root._aioCrossSourceValidationTimer = root.setTimeout(function() {
    root.AIO.validateQuoteCrossSources(symbols, {
      reason: reason || 'quote-cross-source',
      limit: 32
    }).catch(function(e) {
      if (typeof root._aioLog === 'function') root._aioLog('warn', 'fetch', 'cross-source quote validation failed: ' + (e && e.message || e));
    });
  }, 1200);
}

export async function validateQuoteCrossSources(symbols, opts, root = globalThis) {
  opts = opts || {};
  symbols = Array.from(new Set((symbols || []).map(function(sym) {
    return String(sym || '').trim().toUpperCase();
  }).filter(Boolean)));
  var limit = Math.max(1, Math.min(Number(opts.limit || 24), 48));
  symbols = symbols.slice(0, limit);
  var now = Date.now();
  var cache = root.AIO_CROSS_SOURCE_QUOTE_CACHE = root.AIO_CROSS_SOURCE_QUOTE_CACHE || {};

  function _record(sym, source, price, pct, meta) {
    try {
      if (root.AIO && typeof root.AIO.recordCrossSourceQuote === 'function') {
        root.AIO.recordCrossSourceQuote(sym, source, price, pct, Date.now(), Object.assign({ reason: opts.reason || 'cross-source-validation' }, meta || {}));
      }
    } catch(_recordErr) {}
  }
  function _isKr(sym) { return /\.KS$|\.KQ$|^\d{6}$|\^KS11$|\^KQ11$/.test(sym); }
  function _isCrypto(sym) { return /^(BTC|ETH|SOL|BNB)-USD$/.test(sym); }
  async function _fetchJson(url, ms) {
    var r = await root.fetchWithTimeout(url, {}, ms || 6500);
    if (!r || !r.ok) return null;
    return r.json();
  }
  async function _yahooCross(sym) {
    if (!_isKr(sym)) return false;
    try {
      // 2026-10-13 network audit: a direct browser call to Yahoo has no CORS grant (503 on 005930.KS/^KS11/^KQ11 every
      // cycle); the request goes through the Worker relay that allows this host.
      var d = await root.fetchViaProxy('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + '?interval=1m&range=1d', { parseJson: true, timeout: 6500 });
      var result = d && d.chart && d.chart.result && d.chart.result[0];
      var meta = result && result.meta;
      var price = meta && (meta.regularMarketPrice || meta.previousClose);
      var prev = meta && meta.previousClose;
      var pct = price && prev ? (price - prev) / prev * 100 : null;
      // The chart meta's previous close is the value that ran one KRX session behind; the cross-check records it
      // only when the verified previous KRX close agrees.
      var _krVerify = root.AIO.quoteBasis && root.AIO.quoteBasis.verifyKr;
      var _krCross = price > 0 && _krVerify
        ? _krVerify({ symbol: sym, _source: 'yahoo:cross-chart', regularMarketTime: meta && meta.regularMarketTime, regularMarketPreviousClose: prev }, price, pct)
        : null;
      if (_krCross) { pct = _krCross.pct; prev = _krCross.prevClose; }
      if (price > 0) { _record(sym, 'yahoo:cross-chart', price, pct, { previousClose: prev || null }); return true; }
    } catch(_yahooErr) {}
    return false;
  }
  async function _coingeckoCross(sym) {
    if (!_isCrypto(sym)) return false;
    var map = {'BTC-USD':'bitcoin','ETH-USD':'ethereum','SOL-USD':'solana','BNB-USD':'binancecoin'};
    try {
      var id = map[sym];
      var d = await _fetchJson('https://api.coingecko.com/api/v3/simple/price?ids=' + encodeURIComponent(id) + '&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true', 6500);
      var row = d && d[id];
      if (row && row.usd > 0) {
        _record(sym, 'coingecko:cross-simple-price', row.usd, row.usd_24h_change != null ? row.usd_24h_change : null, { delayed: false, sourceTs: row.last_updated_at || null });
        return true;
      }
    } catch(_cgErr) {}
    return false;
  }
  async function _runOne(sym) {
    var bucket = cache[sym];
    if (!opts.force && bucket && bucket.lastFetchAt && now - bucket.lastFetchAt < 3 * 60 * 1000) {
      return root.AIO.getCrossSourceQuoteValidation(sym);
    }
    cache[sym] = bucket || { symbol: sym, sources: {}, updatedAt: 0 };
    cache[sym].lastFetchAt = now;
    await Promise.allSettled([
      _yahooCross(sym),
      // Stooq cross-check removed (every symbol answered 404, direct and via the Worker).
      _coingeckoCross(sym)
    ]);
    var truth = null;
    try { if (root.AIO && typeof root.AIO.evaluateDataTruth === 'function') truth = root.AIO.evaluateDataTruth(sym); } catch(_truthEval) {}
    return truth || (root.AIO && typeof root.AIO.getCrossSourceQuoteValidation === 'function' ? root.AIO.getCrossSourceQuoteValidation(sym) : null);
  }

  var rows = [];
  for (var i = 0; i < symbols.length; i += 4) {
    var chunk = symbols.slice(i, i + 4);
    var settled = await Promise.allSettled(chunk.map(_runOne));
    settled.forEach(function(r) { if (r.status === 'fulfilled' && r.value) rows.push(r.value); });
  }
  return {
    status: rows.some(function(r) { return r.status === 'blocked' || r.status === 'mismatch'; }) ? 'blocked' : (rows.some(function(r) { return r.status === 'warn' || r.status === 'warn_mismatch' || r.status === 'single_source'; }) ? 'warn' : 'verified'),
    total: symbols.length,
    rows: rows,
    generatedAt: new Date().toISOString()
  };
}
