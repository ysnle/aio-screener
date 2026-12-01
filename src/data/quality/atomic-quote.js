// Quote fields are an atomic producer envelope.  A price, change,
// percent, previous close, observation time, and source must be selected from
// the same producer revision before any store or DOM mutation happens.  The
// caller intentionally passes the cumulative quote array many times during a
// staged refresh; selecting here prevents an older Yahoo field from being
// merged with a newer Naver field on a later pass.
export function normalizeAtomicQuote(input, now) {
  if (!input || !input.symbol) return null;
  var symbol = String(input.symbol).trim().toUpperCase();
  var price = Number(input.regularMarketPrice);
  if (!isFinite(price) || price <= 0) return null;
  var source = String(input._source || 'live:yahoo');
  var previous = Number(input.regularMarketPreviousClose || input.chartPreviousClose);
  if (!isFinite(previous) || previous <= 0) previous = null;
  var change = input.regularMarketChange == null || input.regularMarketChange === '' ? NaN : Number(input.regularMarketChange);
  if (!isFinite(change)) change = previous != null ? price - previous : null;
  var pct = input.regularMarketChangePercent == null || input.regularMarketChangePercent === '' ? NaN : Number(input.regularMarketChangePercent);
  if (!isFinite(pct)) pct = previous != null && isFinite(change) ? (change / previous) * 100 : null;
  if (previous != null) {
    var derivedPct = (price - previous) / previous * 100;
    // A producer is allowed to round its displayed percentage, but not to
    // disagree materially with its own price/previous-close pair.  Recompute
    // the derived field and record the correction instead of publishing a
    // mathematically inconsistent envelope.
    if (!isFinite(pct) || Math.abs(pct - derivedPct) > 0.25) {
      pct = derivedPct;
      input._atomicPctCorrected = true;
    }
    change = price - previous;
  }
  var observedRaw = input.observedAt || input.regularMarketTime || input.cgLastUpdated || input.postMarketTime || input.preMarketTime || null;
  var observedMs = typeof observedRaw === 'string' ? new Date(observedRaw).getTime() : Number(observedRaw);
  if (isFinite(observedMs) && observedMs > 0 && observedMs < 1e12) observedMs *= 1000;
  if (!isFinite(observedMs) || observedMs <= 0) observedMs = null;
  // Source tier and allowed-use grants must be explicit producer fields. A
  // raw/live/current label is presentation metadata, not licensing or trading
  // authority. Missing fields remain missing so native decision consumers can
  // fail closed instead of manufacturing a grant from `_source`.
  var sourceKind = String(input.sourceKind || '').trim().toUpperCase() || null;
  var allowedUse = input.allowedUse == null || input.allowedUse === '' ? null : input.allowedUse;
  var allowedUseCeiling = input.allowedUseCeiling == null || input.allowedUseCeiling === '' ? null : input.allowedUseCeiling;
  var quality = input.quality && typeof input.quality === 'object' ? input.quality : null;
  var qualityStatus = input.qualityStatus || (quality && quality.status) || null;
  var rightsId = input.rightsId == null || input.rightsId === '' ? null : String(input.rightsId);
  var currency = String(input.currency || input.currencyCode || '').trim().toUpperCase() || null;
  var unit = String(input.unit || input.units || (currency || '')).trim().toUpperCase() || null;
  var fetchedRaw = input.fetchedAt || now || Date.now();
  var fetchedMs = typeof fetchedRaw === 'string' ? new Date(fetchedRaw).getTime() : Number(fetchedRaw);
  if (!isFinite(fetchedMs) || fetchedMs <= 0) fetchedMs = now || Date.now();
  var isKrIndex = symbol === '^KS11' || symbol === '^KQ11';
  // KRX index change is decision-grade only when the same envelope carries a
  // previous close.  A lone price must never inherit a prior provider's pct.
  if (isKrIndex && previous == null) {
    pct = null;
    change = null;
  }
  var completeness = (previous != null ? 4 : 1) + (pct != null ? 2 : 0) + (change != null ? 1 : 0);
  return Object.assign({}, input, {
    symbol: symbol,
    regularMarketPrice: price,
    regularMarketPreviousClose: previous,
    chartPreviousClose: previous,
    regularMarketChange: change,
    regularMarketChangePercent: pct,
    _source: source,
    currency: currency,
    unit: unit,
    sourceKind: sourceKind,
    allowedUse: allowedUse,
    allowedUseCeiling: allowedUseCeiling,
    quality: quality,
    qualityStatus: qualityStatus,
    rightsId: rightsId,
    _atomicRevision: source + '|' + (observedMs || fetchedMs) + '|' + price + '|' + (previous == null ? 'na' : previous),
    _atomicObservedAt: observedMs ? new Date(observedMs).toISOString() : null,
    _atomicFetchedAt: new Date(fetchedMs).toISOString(),
    _atomicCompleteness: completeness
  });
}

export function atomicSourceRank(symbol, source) {
  var s = String(source || '').toLowerCase();
  var kr = symbol === '^KS11' || symbol === '^KQ11' || /\.K[SQ]$/i.test(symbol);
  if (kr) {
    if (s === 'live:naver') return 100;
    if (s.indexOf('live:naver-') === 0) return 90;
    if (s.indexOf('live:yahoo') === 0) return 30;
    if (s.indexOf('live:stooq') === 0) return 20;
  }
  // A crypto pair trades around the clock, so the crypto-native feed is fresher than Yahoo's; elsewhere it ranks under
  // every Yahoo leg. Each family has its own rank, so a tie never falls back to input order.
  var crypto = /^[A-Z0-9]{2,10}-USD$/i.test(String(symbol || ''));
  if (s.indexOf('live:coingecko') === 0) return crypto ? 110 : 80;
  if (s === 'live:yahoo-v7-batch') return 100;
  if (s === 'live:yahoo-direct') return 95;
  if (s === 'live:yahoo-proxy') return 90;
  if (s.indexOf('live:yahoo') === 0) return 85;
  if (s.indexOf('live:stooq') === 0) return 50;
  return 10;
}

export function selectAtomicQuotes(quotes, now) {
  var selected = new Map();
  (Array.isArray(quotes) ? quotes : []).forEach(function(input) {
    var candidate = normalizeAtomicQuote(input, now);
    if (!candidate) return;
    var current = selected.get(candidate.symbol);
    if (!current) {
      selected.set(candidate.symbol, candidate);
      return;
    }
    var rank = atomicSourceRank(candidate.symbol, candidate._source);
    var currentRank = atomicSourceRank(current.symbol, current._source);
    var candidateScore = rank * 100 + candidate._atomicCompleteness;
    var currentScore = currentRank * 100 + current._atomicCompleteness;
    var candidateFresh = Date.parse(candidate._atomicObservedAt || '') || 0;
    var currentFresh = Date.parse(current._atomicObservedAt || '') || 0;
    // Provider preference breaks ties; it cannot promote an older observation
    // over a newer one or a collection timestamp over a real observation.
    if (candidateFresh > currentFresh || (candidateFresh === currentFresh && candidateScore >= currentScore)) {
      selected.set(candidate.symbol, candidate);
    }
  });
  return Array.from(selected.values());
}
