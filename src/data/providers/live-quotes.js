import { scheduleQuoteCrossSourceValidation } from '../quality/quote-cross-source.js';

// The krDynamic scheduler task (index.html once held a shadowed copy of this function).
// The VKOSPI fetch left with its last reader (no screen showed the value; KRX redistribution rights are
// unresolved, reconciliation 'kr-macro-vkospi-supply'). The task is the Naver KR quotes alone, still as an allSettled
// batch so a failed fetch is a scheduler 'failed' state rather than a thrown retry.
export async function fetchKrDynamicData(root = globalThis) {
  return Promise.allSettled([typeof root.fetchKrNaverQuotes === 'function' ? root.fetchKrNaverQuotes() : Promise.resolve(null)]);
}

export function planQuoteGroups(requestedSymbols, coreSymbols) {
  const symbols = Array.from(new Set([].concat(requestedSymbols || [], coreSymbols || [])
    .map(function(symbol) { return String(symbol || '').trim().toUpperCase(); })
    .filter(function(symbol) { return /^[A-Z0-9^][A-Z0-9.^=\-]{0,19}$/.test(symbol); })));
  const groups = [];
  for (let i = 0; i < symbols.length; i += 5) groups.push(symbols.slice(i, i + 5));
  return groups;
}

// The provider fetch behind fetchLiveQuotes. src/data/quote-demand.js owns the requests: one fetch at a time, joined or
// queued symbols, the retry timer, and the status record. `attempt.failures` = failures in a row before this fetch.
// `applyQuotes(quotes)` stores and paints the cumulative quotes (the app passes applyLiveQuotes): after the Naver rows,
// after each early Yahoo group, after each rescue batch and once at the end.
export async function fetchLiveQuotesOnce(requestedSymbols, attempt, root = globalThis, applyQuotes) {
  const failCount = ((attempt && attempt.failures) || 0) + 1; // used only if this fetch fails
  try {
  // ═══════════════════════════════════════════════════════════
  // v19: 소스별 전용 API 사용 — 단순하고 확실하게 작동
  // ═══════════════════════════════════════════════════════════

  const allQuotes = [];
  const _requestedQuoteSyms = Array.from(new Set((Array.isArray(requestedSymbols) ? requestedSymbols : [])
    .map(function(sym) { return String(sym || '').trim().toUpperCase(); }).filter(Boolean)));

  // ─── 1. 암호화폐: CoinGecko (완전 무료) → CF Worker 프록시 폴백 ────
  // include_market_cap + include_24hr_vol 추가 — 거래량 스파이크 감지 + BTC 도미넌스 판단 가능
  if (Date.now() - (root._aioCryptoQuoteAt || 0) > 300000) try { root._aioCryptoQuoteAt = Date.now(); // Crypto once per 5 min, not on every screen's quote request
    const cgUrl = 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,binancecoin&vs_currencies=usd&include_24hr_change=true&include_market_cap=true&include_24hr_vol=true&include_last_updated_at=true';
    let d = null;
    // 직접 시도
    try {
      const r = await root.fetchWithTimeout(cgUrl, {}, 6000);
      if (r.ok) d = await r.json();
    } catch(e1) { /* CoinGecko 직접 접근 실패 — 프록시로 폴백 */ }
    // 실패 시 CF Worker 프록시로 재시도
    if (!d) {
      const cfW = root._getApiKey('aio_cf_worker_url') || '';
      if (cfW) {
        try {
          const r2 = await root.fetchWithTimeout(cfW + '?url=' + encodeURIComponent(cgUrl), {}, 8000);
          if (r2.ok) {
            const text = await r2.text();
            d = JSON.parse(text.trim());
          }
        } catch(e2) { root._aioLog('warn', 'fetch', 'CoinGecko CF 프록시도 실패: ' + e2.message); }
      }
    }
    if (d) {
      const cgMap = {bitcoin:'BTC-USD', ethereum:'ETH-USD', solana:'SOL-USD', binancecoin:'BNB-USD'};
      for (const [cgId, sym] of Object.entries(cgMap)) {
        if (d[cgId]) {
          allQuotes.push({
            symbol: sym,
            regularMarketPrice: d[cgId].usd,
            regularMarketChangePercent: d[cgId].usd_24h_change != null ? d[cgId].usd_24h_change : null,
            regularMarketChange: null,
            // 확장 필드 — 시총 + 24h 거래량 + 최종 갱신 시각 (거래량 스파이크 감지/도미넌스 계산용)
            marketCap: d[cgId].usd_market_cap != null ? d[cgId].usd_market_cap : null,
            volume24h: d[cgId].usd_24h_vol != null ? d[cgId].usd_24h_vol : null,
            cgLastUpdated: d[cgId].last_updated_at || null,
            _source: 'live:coingecko', sourceKind: 'T3_PUBLIC_DELAYED', allowedUse: 'reference-only', allowedUseCeiling: 'reference', rightsId: 'PUBLIC_REFERENCE', qualityStatus: 'CURRENT', quality: { status: 'CURRENT', stale: false, decisionUse: false, allowedUse: 'reference' },
          });
        }
      }
      console.log('[AIO] CoinGecko 크립토 갱신:', Object.keys(d).length, '개');
    }
  } catch(e) { root._aioLog('warn', 'fetch', 'CoinGecko 실패: ' + e.message); }

  // ─── 2.5. 한국 시장: 네이버 파이낸스 1차 소스 (v36) ─────────────────
  // Every row Naver returns is kept. A count threshold (">= 3") threw away a lone holding's quote whenever an index call
  // failed, and skipping the Yahoo Korean groups after it left a symbol Naver missed unasked.
  try {
    const naverQuotes = await root.fetchKrNaverQuotes(_requestedQuoteSyms);
    if (naverQuotes.length) {
      allQuotes.push(...naverQuotes);
      console.log('[AIO] 한국 시세 네이버 1차 소스:', naverQuotes.length + '개');
      // 네이버 데이터 즉시 반영 (체감 속도 향상)
      applyQuotes(allQuotes);
    }
  } catch(e) { root._aioLog('warn', 'fetch', '네이버 한국 시세 실패 — Yahoo 폴백 사용: ' + e.message); }

  // ─── 3. 주식·지수: Yahoo Finance v8/chart (단일 심볼, corsproxy 경유) ──
  // 핵심 심볼을 5개씩 나눠서 순차 요청 (빠른 것부터)
  // The scheduler/request owns scope. Do not download the historical 500+
  // ticker catalogue on every refresh; the screener has its durable artifact.
  const PRIORITY_SYMS = planQuoteGroups(_requestedQuoteSyms,
    (root.AIO && root.AIO.CORE_LIVE_SYMBOLS) ||
    ['^GSPC','^IXIC','^VIX','^SKEW','CL=F','GC=F','KRW=X','DX-Y.NYB','^KS11','^KQ11']);

  // Yahoo Finance Chart API — crumb 불필요, 단일 심볼
  // corsproxy.io가 가장 안정적 (무료, CORS 없이)
  const CHART_BASE = 'https://query1.finance.yahoo.com/v8/finance/chart/';
  const CHART_PARAMS = '?interval=1d&range=1d&includePrePost=true';

  // One quote poll = one Yahoo spark request per 20 symbols through the Worker. v7/finance/quote answered 401
  // (crumb required) on every cycle, so each symbol fell to its own chart request. spark's per-symbol meta is the same
  // object the v8 chart returns, so both paths share one mapper; per-symbol chart requests remain only for misses.
  const _yfBatch = {};
  function _yfQuoteFromMeta(symbol, meta, transport) {
    const price = meta.regularMarketPrice;
    // previousClose is the prior session; chartPreviousClose may be range-start.
    const previous = meta.previousClose ?? meta.chartPreviousClose ?? null;
    const pct = meta.regularMarketChangePercent ?? (previous > 0 ? (price - previous) / previous * 100 : null);
    const change = meta.regularMarketChange ?? (previous > 0 ? price - previous : null);
    const state = String(meta.marketState || '').toUpperCase();
    let extended = {};
    if (state === 'PRE' && meta.preMarketPrice > 0) extended = { extPrice:meta.preMarketPrice, extPct:meta.preMarketChangePercent ?? null, extSession:'pre' };
    if ((state === 'POST' || state === 'POSTPOST') && meta.postMarketPrice > 0) extended = { extPrice:meta.postMarketPrice, extPct:meta.postMarketChangePercent ?? null, extSession:'post' };
    return { ...meta, symbol, ...extended, regularMarketChangePercent:pct, regularMarketChange:change,
      chartPreviousClose:previous, _source:'live:yahoo-proxy', sourceKind:'T3_PUBLIC_DELAYED', allowedUse:'reference-only', allowedUseCeiling:'reference', rightsId:'PUBLIC_REFERENCE', qualityStatus:'CURRENT', quality:{ status:'CURRENT', stale:false, decisionUse:false, allowedUse:'reference' }, _transport:transport };
  }
  async function _yfBatchFetch(syms) {
    const chunks = [];
    for (let i = 0; i < (syms || []).length; i += 20) chunks.push(syms.slice(i, i + 20));
    await Promise.allSettled(chunks.map(async function(chunk) {
      const sUrl = 'https://query1.finance.yahoo.com/v7/finance/spark?symbols=' + chunk.map(encodeURIComponent).join(',') + '&range=1d&interval=1d';
      try {
        const d = await root.fetchViaProxy(sUrl, { parseJson:true, timeout:6000, totalTimeout:12000, accept: function(p) { return Array.isArray(p?.spark?.result); } });
        d.spark.result.forEach(function(row) {
          const meta = row?.response?.[0]?.meta, sym = String(row?.symbol || '').toUpperCase();
          if (meta && chunk.includes(sym) && String(meta.symbol || '').toUpperCase() === sym && _validatePrice(sym, meta.regularMarketPrice)) _yfBatch[sym] = _yfQuoteFromMeta(sym, meta, d._aioTransport);
        });
      } catch(e) { root._aioLog('warn', 'fetch', 'Yahoo spark batch chunk error: ' + e.message); }
    }));
    await _alignFx(Object.values(_yfBatch));
    if (Object.keys(_yfBatch).length > 0) console.log('[AIO] Yahoo spark 배치: ' + Object.keys(_yfBatch).length + '/' + syms.length + '개 수신 (' + chunks.length + '청크)');
  }
  // FX previous close = the producer's 23:00Z cut close, not Yahoo's (one rule for snapshot, history and live).
  async function _alignFx(quotes) {
    try { await (await import('./fx-cut-close.js')).alignFxQuotes(quotes, root); } catch (_) {}
  }

  async function fetchYFChart(symbol) {
    // 배치 캐시 우선 조회 — 진입부에서 이미 수신된 심볼이면 개별 호출 스킵
    if (_yfBatch[symbol]) return _yfBatch[symbol];
    const url = CHART_BASE + encodeURIComponent(symbol) + CHART_PARAMS;
    try {
      const raw = await root.fetchViaProxy(url, { parseJson:true, timeout:4000, totalTimeout:10000,
        accept: function(payload) {
          const meta = payload?.chart?.result?.[0]?.meta;
          return meta && _validatePrice(symbol, meta.regularMarketPrice);
        }
      });
      const quote = _yfQuoteFromMeta(symbol, raw.chart.result[0].meta, raw._aioTransport);
      await _alignFx([quote]);
      return quote;
    } catch (_) {}
    return null;
  }

  // 가격 검증 — 심볼 유형별 분리된 임계값
  // KRX 가한폭 ±30% (상한가/하한가), 미국 개별주 ±25%, 지수/ETF ±15%, 환율 ±10%, VIX 특수
  if (!root._priceWarnShown) root._priceWarnShown = {};

  // 심볼 유형별 검증 규칙
  const _PRICE_RULES = {
    // VIX 계열: 극단 변동 허용 (공포 지수)
    '^VIX':  { min: 5,    max: 120,    maxJump: 0.80 },
    '^VVIX': { min: 50,   max: 250,    maxJump: 0.80 },
    // 주요 지수: ±15%
    '^GSPC': { min: 1000, max: 20000,  maxJump: 0.15 },
    '^IXIC': { min: 5000, max: 50000,  maxJump: 0.15 },
    '^DJI':  { min: 10000,max: 80000,  maxJump: 0.15 },
    '^RUT':  { min: 500,  max: 10000,  maxJump: 0.15 },
    // 금리: 절대 범위 (음수 허용하지 않음)
    '^TNX':  { min: 0.01, max: 20,     maxJump: 0.30 },
    '^TYX':  { min: 0.01, max: 20,     maxJump: 0.30 },
    '^FVX':  { min: 0.01, max: 20,     maxJump: 0.30 },
    '^IRX':  { min: 0.01, max: 20,     maxJump: 0.30 },
    // 환율: ±10%
    'KRW=X': { min: 800,  max: 2000,   maxJump: 0.10 },
    'DX-Y.NYB': { min: 70, max: 130,   maxJump: 0.10 },
    // 원자재
    'CL=F':  { min: 10,   max: 250,    maxJump: 0.20 },
    'GC=F':  { min: 500,  max: 10000,  maxJump: 0.15 },
    // 암호화폐: 높은 변동성 허용
    'BTC-USD': { min: 1000, max: 500000, maxJump: 0.30 },
    'ETH-USD': { min: 50,   max: 50000,  maxJump: 0.35 },
  };

  function _getPriceRule(symbol) {
    if (_PRICE_RULES[symbol]) return _PRICE_RULES[symbol];
    // KRX: 상한가/하한가 ±30%
    if (symbol.endsWith('.KS') || symbol.endsWith('.KQ') || symbol === '^KS11' || symbol === '^KQ11') {
      return { min: 0.01, max: 1e7, maxJump: 0.30 };
    }
    // FX 통화쌍
    if (symbol.endsWith('=X')) {
      return { min: 0.001, max: 1e6, maxJump: 0.10 };
    }
    // 일반 미국 주식/ETF: ±25%
    return { min: 0.01, max: 1e6, maxJump: 0.25 };
  }

  function _validatePrice(symbol, price) {
    if (typeof price !== 'number' || isNaN(price) || price <= 0) return false;
    const rule = _getPriceRule(symbol);
    // 절대 범위 체크
    if (price < rule.min || price > rule.max) return false;
    const prev = root._previousPrices?.[symbol];
    if (!prev) return true;
    // 세션 내 실시간 갱신에서만 검증 (첫 로드 시 폴백→실제 괴리 허용)
    if (!root._sessionLivePrices?.[symbol]) {
      root._sessionLivePrices = root._sessionLivePrices || {};
      root._sessionLivePrices[symbol] = price;
      return true; // 첫 실시간 가격은 무조건 수용
    }
    if (Math.abs(price - prev) / prev > rule.maxJump) {
      if (!root._priceWarnShown[symbol]) {
        root._aioLog('warn', 'price', 'Price out of range for ' + symbol + ': ' + prev + ' → ' + price + ' (limit: ±' + (rule.maxJump*100) + '%)');
        root._priceWarnShown[symbol] = true;
      }
      return false;
    }
    return true;
  }

  // 프록시 건강도 추적 — 연속 실패 시 그룹 스킵으로 전환
  if (!root._proxyHealth) root._proxyHealth = { consecutiveFails: 0, lastSuccess: 0, dead: false };
  // PRIORITY_SYMS 전체 평탄화 후 중복 제거 → 배치 호출 (_PRICE_RULES 초기화 뒤 — 검증이 그 상수를 읽는다)
  try {
    const _allSymsFlat = Array.from(new Set(PRIORITY_SYMS.flat().concat(_requestedQuoteSyms)));
    await _yfBatchFetch(_allSymsFlat);
  } catch(e) { root._aioLog('warn', 'init', 'spark 배치 초기화 실패: ' + e.message); }


  // 적응형 배치 처리 — 프록시 상태에 따라 동작 조정
  // - 프록시 정상: 그룹(5개) 병렬 + 그룹 간 순차 (기존과 동일)
  // - 프록시 불안정(3연속 실패): 나머지 그룹 스킵, 이미 수집한 데이터만 표시
  // - 중간 갱신: 핵심 그룹(처음 2개) 완료 후 즉시 화면 반영
  let yfCount = 0;
  let groupFailStreak = 0;
  let quoteProxyCircuitOpen = false;
  const CRITICAL_GROUPS = 6; // 첫 6그룹 핵심 (지수·원자재·달러·금리·대형주·섹터ETF)
  const MAX_GROUP_FAILS = 3; // 연속 3그룹 전부 실패 → 프록시 죽음 판정

  for (let gi = 0; gi < PRIORITY_SYMS.length; gi++) {
    const group = PRIORITY_SYMS[gi];

    // Korean groups are asked too (the spark batch above already holds most of them, so this is rarely a new request):
    // Naver rows carry no observation time, and selectAtomicQuotes (src/data/quality/atomic-quote.js), the one owner of the provider choice, prefers a
    // row that does while keeping Naver's KR index previous close sticky.

    // 프록시 죽음 판정 후: 핵심 그룹 이후는 스킵
    if (groupFailStreak >= MAX_GROUP_FAILS && gi >= CRITICAL_GROUPS) {
      quoteProxyCircuitOpen = true;
      root._aioLog('warn', 'fetch', '프록시 연속 실패 — 나머지 ' + (PRIORITY_SYMS.length - gi) + '개 그룹 스킵');
      root.showDataError('시세', '일부 종목 갱신 실패 — 프록시 불안정', 'warn');
      break;
    }

    const results = await Promise.allSettled(group.map(fetchYFChart));
    let groupSuccess = 0;
    results.forEach(r => {
      if (r.status === 'fulfilled' && r.value) {
        allQuotes.push(r.value);
        yfCount++;
        groupSuccess++;
      }
    });

    // 그룹 성공/실패 추적
    if (groupSuccess === 0) {
      groupFailStreak++;
    } else {
      groupFailStreak = 0; // 성공 시 리셋
      root._proxyHealth.consecutiveFails = 0;
      root._proxyHealth.lastSuccess = Date.now();
    }

    // 핵심 그룹 완료 후 즉시 화면 업데이트 (체감 속도 향상)
    if (gi < CRITICAL_GROUPS && allQuotes.length > 0) {
      applyQuotes(allQuotes);
    }
    // 테마 그룹(6~12) 완료 후 즉시 업데이트 → 세분화 테마 시세 빠른 반영
    else if (gi >= CRITICAL_GROUPS && gi <= 12 && allQuotes.length > 0) {
      applyQuotes(allQuotes);
    }
    // 이후: 3그룹마다 중간 업데이트 (기존 5 → 3으로 단축)
    else if (gi > 12 && gi % 3 === 0 && allQuotes.length > 0) {
      applyQuotes(allQuotes);
    }
  }
  console.log('[AIO] Yahoo Finance 갱신:', yfCount, '/' + PRIORITY_SYMS.reduce((a,g)=>a+g.length,0) + '개',
    groupFailStreak >= MAX_GROUP_FAILS ? '(프록시 불안정으로 조기 종료)' : '');

  // The Stooq CSV fallback was removed — every Stooq request answered 404 (direct and through the Worker), so it
  // only added ~20 failed requests per refresh cycle. The rescue chain below keeps its order.
  const hasMarketSnapshotFallback = !!(root._aioMarketSnapshotMeta && Number(root._aioMarketSnapshotMeta.count) > 0);

  async function _fetchQuoteRescue(symbols, label, limit) {
    symbols = Array.from(new Set((symbols || []).map(function(s) {
      return String(s || '').trim().toUpperCase();
    }).filter(Boolean)));
    var have = {};
    allQuotes.forEach(function(q) { if (q && q.symbol) have[q.symbol] = true; });
    symbols = symbols.filter(function(sym) { return !have[sym]; });
    if (limit && symbols.length > limit) symbols = symbols.slice(0, limit);
    if (!symbols.length) return 0;
    var added = 0;
    for (var ri = 0; ri < symbols.length; ri += 6) {
      var batch = symbols.slice(ri, ri + 6);
      var settled = await Promise.allSettled(batch.map(fetchYFChart));
      settled.forEach(function(r) {
        if (r.status === 'fulfilled' && r.value && r.value.symbol && !have[r.value.symbol]) {
          have[r.value.symbol] = true;
          allQuotes.push(r.value);
          added++;
        }
      });
      if (added > 0) applyQuotes(allQuotes);
    }
    if (added && typeof root._aioLog === 'function') root._aioLog('info', 'fetch', label + ' quote rescue applied: ' + added + '/' + symbols.length);
    return added;
  }

  try {
    var _coreRescueSyms = (root.AIO && root.AIO.CORE_LIVE_SYMBOLS) || ['^GSPC','^IXIC','^VIX','CL=F','GC=F','KRW=X','DX-Y.NYB','^KS11','^KQ11'];
    if (!(quoteProxyCircuitOpen && hasMarketSnapshotFallback)) {
      await _fetchQuoteRescue(_coreRescueSyms, 'core', _coreRescueSyms.length);
      await _fetchQuoteRescue(_requestedQuoteSyms, 'requested-dom', 120);
    }
  } catch(e) {
    if (typeof root._aioLog === 'function') root._aioLog('warn', 'fetch', 'quote rescue failed: ' + (e && e.message || e));
  }

  // ─── 최종 결과 적용 ─────────────────────────────────────────
  if (allQuotes.length > 0) {
    applyQuotes(allQuotes);
    try {
      scheduleQuoteCrossSourceValidation([].concat(
        _requestedQuoteSyms,
        (root.AIO && root.AIO.CORE_LIVE_SYMBOLS) || [],
        (typeof root._aioGetCritical10Symbols === 'function' ? root._aioGetCritical10Symbols() : [])
      ), 'post-live-quotes-cross-source', root);
    } catch(_crossScheduleErr) {}
    // 중앙 freshness 추적 — _lastFetch.quote + DATA_SNAPSHOT._isFallback 해제
    if (typeof root._markFetch === 'function') root._markFetch('quote');
    var liveCoverage = null;
    try { liveCoverage = root.AIO && typeof root.AIO.getLiveCoverage === 'function' ? root.AIO.getLiveCoverage() : null; } catch(_lc) {}
    var coreCoverageOk = liveCoverage ? liveCoverage.coreOk : true;
    if (typeof root.DATA_SNAPSHOT !== 'undefined') {
      root.DATA_SNAPSHOT._liveCoverage = liveCoverage;
      root.DATA_SNAPSHOT._partialLive = !coreCoverageOk;
      root.DATA_SNAPSHOT._isFallback = !coreCoverageOk;
    }
    root.updateDataStatusError('ok', 'API 연결 성공, ' + allQuotes.length + '개 종목');
    if (typeof root._reportApiOk === 'function') root._reportApiOk('yahoo-quote', allQuotes.length + '개 종목');
    // 실시간 데이터 수신 이벤트 발화 → staleness 배너 즉시 해제
    try { root.dispatchEvent(new root.CustomEvent('aio:liveDataReceived', { detail: { count: allQuotes.length, liveCoverage: liveCoverage, coreCoverageOk: coreCoverageOk } })); } catch(_e){}
    if (!coreCoverageOk) root.updateDataStatusError('warn', 'API connected but core market coverage is partial - fallback still active');
    // One presenter labels currentness from observation times (실시간/지연/종가/지난 시세).
    try { root.document.dispatchEvent(new root.CustomEvent('aio:quoteTopbar', { detail: { coreCoverageOk: coreCoverageOk } })); } catch(_topbarEvent) {}
    try {
      if (root.AIO && typeof root.AIO.scheduleSnapshotStaleBanner === 'function') root.AIO.scheduleSnapshotStaleBanner(250); // The currentness guard it ran is retired
    } catch(_mcg) {}
    // The refresh scheduler records success from this value; an undefined return read every run as 'loaded'.
    return { ok: true, updated: true, status: coreCoverageOk ? 'loaded' : 'partial', count: allQuotes.length };
  } else {
    // 지수적 백오프 (선형 30×N → 지수 15×2^N, 최대 300초)
    const usingSnapshotFallback = !!(root._aioMarketSnapshotMeta && Number(root._aioMarketSnapshotMeta.count) > 0);
    const wait = usingSnapshotFallback ? 180 : Math.min(300, 15 * Math.pow(2, failCount - 1));
    // A failed fetch does not replace the currentness label with transport text;
    // whatever observations exist keep their own label (종가/지난 시세/미수신).
    if (usingSnapshotFallback) {
      try { root.document.dispatchEvent(new root.CustomEvent('aio:marketSnapshot', { detail: root._aioMarketSnapshotMeta })); } catch(_snapshotTopbarEvent) {}
    } else {
      try { root.document.dispatchEvent(new root.CustomEvent('aio:quoteTopbar', { detail: { retryInSec: wait } })); } catch(_retryTopbarEvent) {}
    }
    root.updateDataStatusError(usingSnapshotFallback ? 'warn' : 'error', usingSnapshotFallback
      ? '실시간 시세 미수신, 기준 스냅샷 사용, 중앙 갱신 주기 대기'
      : 'API 연결 실패 — ' + wait + '초 후 재시도');
    if (typeof root._reportApiError === 'function') root._reportApiError('yahoo-quote', '연결 실패 (시도 ' + failCount + ')');
    // SM-05: the demand keeps one retry pending and skips it while hidden; with the snapshot fallback the central cycle retries.
    return { ok: false, updated: false, status: 'failed', error: 'live quote refresh received no quotes', retryAfterMs: usingSnapshotFallback ? null : wait * 1000 };
  }
  } catch (e) {
    if (typeof root._aioLog === 'function') root._aioLog('error', 'fetch', 'fetchLiveQuotes fatal: ' + (e && e.message ? e.message : e));
    root.updateDataStatusError('error', 'quote refresh failed - next refresh remains enabled');
    if (typeof root._reportApiError === 'function') root._reportApiError('yahoo-quote', 'fatal refresh error');
    return { ok: false, updated: false, status: 'failed', error: 'fetchLiveQuotes fatal: ' + (e && e.message ? e.message : e) };
  }
}
