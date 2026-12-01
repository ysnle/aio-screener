//   Yahoo v8 chart를 fetchViaProxy(CORS 프록시 체인 + stale-cache 폴백) 경유로 받아 OHLCV 배열 반환.
//   소비자 기대 형태: { closes, adjustedCloses, opens, highs, lows, volumes, timestamps }(유닉스초).
//   기술분석/OHLC는 raw close를 유지하고, 총수익/월말 백테스트는 별도 adjustedCloses를
//   명시적으로 선택해야 한다. Yahoo가 adjusted series를 생략하면 partial/unavailable로
//   표시하며 raw close를 adjusted로 위장하지 않는다.
export async function fetchYahooChartData(symbol, range, interval, requestOptions, root = globalThis) {
  if (!symbol) return null;
  range = range || '1mo';
  interval = interval || '1d';
  var url = 'https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(symbol) +
    '?range=' + encodeURIComponent(range) + '&interval=' + encodeURIComponent(interval) + '&includePrePost=false';
  // Split and cash-dividend events ride on the same response only when the request names them (requestOptions.events).
  var events = requestOptions && typeof requestOptions.events === 'string' ? requestOptions.events : '';
  if (events) url += '&events=' + encodeURIComponent(events);
  try {
    var json;
    if (typeof root.fetchViaProxy === 'function') {
      json = await root.fetchViaProxy(url, { parseJson: true, timeout: 5000, totalTimeout: 12000, signal: requestOptions && requestOptions.signal,
        accept: function(payload) {
          var candidate = payload && payload.chart && payload.chart.result && payload.chart.result[0];
          return !!(candidate && candidate.meta && String(candidate.meta.symbol).toUpperCase() === String(symbol).toUpperCase()
            && Array.isArray(candidate.timestamp) && candidate.timestamp.length && candidate.indicators && candidate.indicators.quote);
        }
      });
    } else {
      var r = await root.fetchWithTimeout(url, { signal: requestOptions && requestOptions.signal }, 7000);
      json = await r.json();
    }
    var res = json && json.chart && json.chart.result && json.chart.result[0];
    if (!res || !res.meta || String(res.meta.symbol || '').toUpperCase() !== String(symbol).toUpperCase()) return null;
    var indicators = res.indicators || {};
    var q = (indicators.quote && indicators.quote[0]) || {};
    var adjusted = (indicators.adjclose && indicators.adjclose[0] && indicators.adjclose[0].adjclose) || null;
    var timestamps = Array.isArray(res.timestamp) ? res.timestamp : [];
    var closes = Array.isArray(q.close) ? q.close : [];
    var hasAlignedAdjusted = Array.isArray(adjusted) && adjusted.length === timestamps.length;
    var comparableBars = 0;
    var adjustedBars = 0;
    for (var ai = 0; ai < Math.min(timestamps.length, closes.length); ai++) {
      var rawClose = closes[ai];
      if (typeof rawClose !== 'number' || !isFinite(rawClose) || rawClose <= 0) continue;
      comparableBars++;
      if (hasAlignedAdjusted && typeof adjusted[ai] === 'number' && isFinite(adjusted[ai]) && adjusted[ai] > 0) adjustedBars++;
    }
    var adjustedCloseStatus = !Array.isArray(adjusted) ? 'unavailable'
      : (hasAlignedAdjusted && comparableBars > 0 && adjustedBars === comparableBars ? 'complete' : 'partial');
    return {
      symbol: symbol,
      interval: interval,
      timestamps: timestamps,
      closes: closes,
      // Keep provider index alignment and nulls. Never filter this array
      // independently from timestamps: portfolio month-end selection depends
      // on the exact bar/date relationship.
      adjustedCloses: Array.isArray(adjusted) ? adjusted.slice() : null,
      adjCloses: Array.isArray(adjusted) ? adjusted.slice() : null,
      adjustedCloseStatus: adjustedCloseStatus,
      adjustedCloseCoveragePct: comparableBars ? Math.round(adjustedBars / comparableBars * 1000) / 10 : 0,
      backtestEligible: adjustedCloseStatus === 'complete',
      backtestPriceBasis: adjustedCloseStatus === 'complete' ? 'adjusted-close' : null,
      opens: q.open || [],
      highs: q.high || [],
      lows: q.low || [],
      volumes: q.volume || [],
      meta: res.meta || null,
      ...(events ? { events: res.events || null, eventsRequested: events } : {}),
      transport: json._aioTransport || null,
      sourceKind: 'T3_PUBLIC_DELAYED',
      allowedUse: adjustedCloseStatus === 'complete' ? 'research-history-adjusted-close' : 'research-history-raw-only'
    };
  } catch(e) {
    if (typeof root._aioLog === 'function') root._aioLog('warn', 'fetch', '_fetchYahooChartData 실패 ' + symbol + ': ' + (e && e.message || e));
    return null;
  }
}
