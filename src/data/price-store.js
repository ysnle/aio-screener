// The price state: _liveData (per-symbol quote record), _dataSource (its provenance), _quoteTimestamps (observation
// times). This module is their one writer: PriceStore.set (the validated per-symbol write), writeQuoteBatch (a provider
// batch, which also writes the live quote fields of DATA_SNAPSHOT and the screener rows' market cap), setLiveData (a
// single value from a snapshot, a fallback chart or the market-snapshot bridge), writeEntityQuote (the 종목 summary) and
// the cached-quote seed. installPriceState puts the objects on the page once; the classic scripts and the modules read
// them there.
// DOM writes are the caller's: writeQuoteBatch calls `sinks.quote` after each stored quote, `sinks.quotes` after the
// batch and `sinks.snapshot` after the screener rows, in the order the page has always painted them.
import { selectAtomicQuotes } from './quality/atomic-quote.js';
import { canonicalEpochMs } from '../domain/technical/chart-contract.js';
import { finiteNumber as finite } from '../domain/shared/number.js';
import { announceInput } from './input-landed.js';

export function installPriceState(root = globalThis) {
  root._liveData = root._liveData || {};
  root._dataSource = root._dataSource || {};
  root._quoteTimestamps = root._quoteTimestamps || {};
  return { liveData: root._liveData, dataSource: root._dataSource, quoteTimestamps: root._quoteTimestamps };
}

// PriceStore — 시세 데이터 검증 저장소 (window.PriceStore; src/data/quality/validation-stores.js installs it with the
// other validation stores). The `window` parameter keeps the body as it was.
export function createPriceStore(window = globalThis) {
  const PriceStore = {
    _data: {},        // sym → { price, pct, source, ts, stale, pctMissing }
    _prev: {},        // sym → 이전 가격 (급변 감지용)
    _rejected: [],    // 최근 거부된 데이터 로그 (최대 50건)
    _stats: { accepted: 0, rejected: 0, staleCount: 0 },
    _sessionStart: Date.now(),

    /** 시세 데이터 저장 (검증 후) */
    set(sym, price, pct, source, opts) {
      opts = opts || {};
      // Symbol 유효성 검증
      if (!sym || typeof sym !== 'string' || sym.trim() === '') {
        this._reject(sym, price, source, 'invalid_symbol', '심볼 빈값/비문자열');
        return false;
      }
      if (typeof price !== 'number' || isNaN(price) || price <= 0) {
        this._reject(sym, price, source, 'invalid_price', '가격이 숫자가 아니거나 0 이하');
        return false;
      }
      const pctMissing = (typeof pct !== 'number' || isNaN(pct) || !isFinite(pct));
      if (pctMissing) pct = null;
      const age = Date.now() - this._sessionStart;
      if (this._prev[sym] && age > 180000) {
        const jump = Math.abs(price - this._prev[sym]) / this._prev[sym];
        if (jump > 0.5) {
          this._reject(sym, price, source, 'price_jump', `${(jump*100).toFixed(1)}% 급변 (이전: ${this._prev[sym]})`);
          return false;
        }
      }
      // The provider observation is the only timestamp that can promote a quote.
      // Fetch/receive time is provenance, not market time: using Date.now() here
      // made an old provider quote look live merely because it was fetched again.
      const ts = (typeof _aioMetricTs === 'function') ? _aioMetricTs(opts.observedAt) : null;
      const policyKey = opts.policyKey || 'quote';
      var metric = (typeof makeMetric === 'function') ? makeMetric(price, source || 'unknown', ts, policyKey, { pct: pct, pctMissing: pctMissing }) : null;
      var sourceKind = (typeof _aioDecisionSourceKind === 'function')
        ? _aioDecisionSourceKind(source || 'unknown')
        : (window.AIO_SOURCE_KIND && window.AIO_SOURCE_KIND.UNAVAILABLE) || 'UNAVAILABLE';
      var metricFresh = metric && /^(live|delayed)$/i.test(String(metric.freshness || ''))
        && metric.timestampValid === true && metric.ageMs >= 0;
      var explicitDecisionUse = _aioExplicitDecisionUse(opts.allowedUse != null ? opts.allowedUse : opts.decisionUse);
      var qualityReady = _aioDecisionQualityReady(metric)
        && (opts.quality == null || _aioDecisionQualityReady(opts.quality));
      var explicitBlocked = opts.allowedUse === false || opts.decisionUse === false
        || /^(none|blocked|reference|reference-only)$/i.test(String(opts.allowedUse || opts.decisionUse || ''));
      var decisionAllowed = !!(metricFresh && qualityReady && explicitDecisionUse && !explicitBlocked
        && (sourceKind === ((window.AIO_SOURCE_KIND || {}).LIVE || 'LIVE') || sourceKind === ((window.AIO_SOURCE_KIND || {}).DELAYED || 'DELAYED')));
      var allowedUse = decisionAllowed ? 'decision' : 'none';
      var stale = !metric || !!metric.stale || !decisionAllowed;
      if (metric) {
        metric.allowedUse = allowedUse;
        metric.decisionUse = allowedUse;
        metric.sourceKind = sourceKind;
      }
      this._data[sym] = {
        price, pct, source: source || 'unknown', sourceKind: sourceKind, ts: ts, stale: stale, allowedUse: allowedUse, decisionUse: allowedUse, pctMissing: pctMissing, metric: metric, quality: metric,
        observedAt: opts.observedAt || null,
        fetchedAt: opts.fetchedAt || null,
        marketState: opts.marketState || null,
        venue: opts.venue || null,
        regularMarketPreviousClose: opts.regularMarketPreviousClose ?? opts.previousClose ?? null,
        changeBasis: opts.changeBasis || opts.valueBasis || 'unknown',
        valueBasis: opts.valueBasis || opts.changeBasis || 'unknown',
        revision: opts.revision || null,
        policyKey: policyKey
      };
      this._prev[sym] = price;
      this._stats.accepted++;
      window._liveData = window._liveData || {};
      window._liveData[sym] = Object.assign({}, window._liveData[sym] || {}, {
        price: price,
        pct: pct,
        source: source || 'unknown',
        sourceKind: sourceKind,
        ts: ts,
        stale: stale,
        allowedUse: allowedUse,
        decisionUse: allowedUse,
        pctMissing: pctMissing,
        metric: metric,
        quality: metric,
        observedAt: opts.observedAt || null,
        fetchedAt: opts.fetchedAt || null,
        marketState: opts.marketState || null,
        venue: opts.venue || null,
        regularMarketPreviousClose: opts.regularMarketPreviousClose ?? opts.previousClose ?? null,
        changeBasis: opts.changeBasis || opts.valueBasis || 'unknown',
        valueBasis: opts.valueBasis || opts.changeBasis || 'unknown',
        revision: opts.revision || null,
        policyKey: policyKey
      });
      window._quoteTimestamps = window._quoteTimestamps || {};
      if (ts != null) window._quoteTimestamps[sym] = ts;
      else delete window._quoteTimestamps[sym];
      window._dataSource = window._dataSource || {};
      window._dataSource[sym] = {
        source: source || 'live:yahoo', sourceKind: sourceKind, ts: ts, allowedUse: allowedUse, decisionUse: allowedUse, pctMissing: pctMissing, policyKey: policyKey, metric: metric,
        observedAt: opts.observedAt || null, fetchedAt: opts.fetchedAt || null,
        marketState: opts.marketState || null, venue: opts.venue || null,
        changeBasis: opts.changeBasis || opts.valueBasis || 'unknown',
        valueBasis: opts.valueBasis || opts.changeBasis || 'unknown',
        revision: opts.revision || null
      };
      if (!opts.deferDomAnnotation && window.AIO && typeof window.AIO.annotateLiveDataSinks === 'function') {
        window.AIO.annotateLiveDataSinks(document, { symbol: sym, force: true });
      }
      return true;
    },
    // The published close's change, per symbol, as the market-snapshot bridge projected it.
    _published: {},
    notePublished(sym, close) {
      const observedMs = Date.parse(close.observedAt || '');
      if (sym && close.pct != null && Number.isFinite(close.pct) && observedMs) this._published[sym] = { ...close, observedMs, previousClose: close.previousClose > 0 ? close.previousClose : null };
    },
    /** The published close's change while a live quote is not observed after that close (same session or older), else null.
     *  Yahoo spark gave DX-Y.NYB -0.001% at 2026-11-13T21:59:59Z — the published close's own time — against a same-session
     *  tick, and the home strip printed 0.00% over the completed session's +0.23%. A quote with no observation time cannot
     *  show it is newer, so the published change stays. */
    publishedChange(sym, observedAt) {
      const close = this._published[sym];
      return close && !(Date.parse(observedAt || '') > close.observedMs) ? close : null;
    },
    /** A live quote re-based on the published close it may not replace (publishedChange): { pct, quote }, else null. */
    heldCloseQuote(q, price) {
      const close = this.publishedChange(q?.symbol, q?._atomicObservedAt);
      if (!close) return null;
      const prev = close.previousClose;
      return { pct: close.pct, quote: { ...q, regularMarketPreviousClose: prev, chartPreviousClose: prev, regularMarketChange: prev ? price - prev : null, changeBasis: close.changeBasis } };
    },
    get(sym) {
      const d = this._data[sym];
      if (!d) return null;
      var evaluated = (typeof evaluateMetric === 'function') ? evaluateMetric(d.metric || { value: d.price, source: d.source, ts: d.ts, policyKey: 'quote' }) : null;
      d.quality = evaluated || d.quality || null;
      d.stale = evaluated ? (evaluated.stale || d.allowedUse !== 'decision') : (d.ts == null || (Date.now() - d.ts) > 300000 || d.allowedUse !== 'decision');
      return d;
    },
    _reject(sym, price, source, reason, detail) {
      this._stats.rejected++;
      if (this._rejected.length >= 50) this._rejected.shift();
      this._rejected.push({ sym, price, source, reason, detail, ts: Date.now() });
      _aioLog('warn', 'price', '거부: ' + sym + ' = ' + price + ' (' + reason + ': ' + detail + ')');
    },
    health() {
      const now = Date.now();
      let total = 0, stale = 0, fresh = 0;
      const sources = {};
      for (const [sym, d] of Object.entries(this._data)) {
        total++;
        var q = (typeof evaluateMetric === 'function') ? evaluateMetric(d.metric || { value: d.price, source: d.source, ts: d.ts, policyKey: 'quote' }, now) : null;
        if (q) { d.quality = q; d.stale = q.stale || d.allowedUse !== 'decision'; }
        if (d.stale || (!q && (d.ts == null || now - d.ts > 300000)) || d.allowedUse !== 'decision') { stale++; d.stale = true; } else fresh++;
        sources[d.source] = (sources[d.source] || 0) + 1;
      }
      this._stats.staleCount = stale;
      return { total, fresh, stale, accepted: this._stats.accepted, rejected: this._stats.rejected,
        rejectRate: this._stats.accepted > 0 ? (this._stats.rejected / (this._stats.accepted + this._stats.rejected) * 100).toFixed(1) + '%' : '0%',
        sources, lastRejects: this._rejected.slice(-5) };
    }
  };
  return PriceStore;
}

export function writeQuoteBatch(quotes, sinks, root = globalThis) {
  if (!Array.isArray(quotes)) return;
  root._liveData = root._liveData || {};
  root._quoteTimestamps = root._quoteTimestamps || {};
  root._previousPrices = root._previousPrices || {};
  // 데이터 출처 추적 — 'live:yahoo' | 'live:coingecko' | 'snapshot'
  root._dataSource = root._dataSource || {};
  const now = Date.now();
  const atomicQuotes = selectAtomicQuotes(quotes, now);
  const _batchObservedTimes = atomicQuotes.map(function(q) { return Date.parse(q._atomicObservedAt || '') || 0; }).filter(Boolean);
  const _batchFetchedTimes = atomicQuotes.map(function(q) { return Date.parse(q._atomicFetchedAt || '') || 0; }).filter(Boolean);
  const _batchFetchedAt = _batchFetchedTimes.length ? Math.max.apply(null, _batchFetchedTimes) : now;
  const _quoteBatchRevision = 'browser-quote-batch:' + new Date(_batchFetchedAt).toISOString() + ':' + atomicQuotes.length;
  // src/data/quote-basis.js owns each quote's change basis and the store of quotes waiting for one; a batch that arrives
  // before it is installed waits in that store and is applied when it installs.
  const _basisOf = root.AIO.quoteBasis && root.AIO.quoteBasis.batch(atomicQuotes, _quoteBatchRevision, now);
  if (!_basisOf) { atomicQuotes.forEach(function(q) { (root._aioQuotePending = root._aioQuotePending || {})[q.symbol] = { quote: q, revision: null }; }); return; }
  root.AIO._quoteBatchEpoch = {
    revision: _quoteBatchRevision,
    symbols: atomicQuotes.map(function(q) { return q.symbol; }).filter(Boolean),
    observationStart: _batchObservedTimes.length ? new Date(Math.min.apply(null, _batchObservedTimes)).toISOString() : null,
    observationEnd: _batchObservedTimes.length ? new Date(Math.max.apply(null, _batchObservedTimes)).toISOString() : null,
    fetchedAt: new Date(_batchFetchedAt).toISOString()
  };
  // Yahoo symbol → [DATA_SNAPSHOT priceKey, pctKey] 매핑
  // data-live-price와 data-snap이 항상 동일 시각의 데이터를 표시하기 위한 구조적 브릿지
  var _LIVE_SNAP_MAP = {
    '^GSPC':    ['spx',      'spxPct'],
    '^IXIC':    ['nasdaq',   'nasdaqPct'],
    '^DJI':     ['dow',      'dowPct'],
    '^RUT':     ['rut',      'rutPct'],
    '^VIX':     ['vix',      'vixPct'],
    '^KS11':    ['kospi',    'kospiPct'],
    '^KQ11':    ['kosdaq',   'kosdaqPct'],
    'CL=F':     ['wti',      'wtiPct'],
    'BZ=F':     ['brent',    'brentPct'],
    'GC=F':     ['gold',     'goldPct'],
    'KRW=X':    ['krw',      'krwPct'],
    'DX-Y.NYB': ['dxy',      'dxyPct'],
    '^TNX':     ['tnx',      null],
    '^N225':    ['nikkei',   'nikkeiPct'],
    '^HSI':     ['hangseng', 'hangsengPct'],
    '^FTSE':    ['ftse',     'ftsePct'],
    'BTC-USD':  ['btc',      'btcPct'],
    'ETH-USD':  ['eth',      'ethPct'],
    'SI=F':     ['silver',   'silverPct']
  };

  atomicQuotes.forEach(q => {
    const rawPct = q.regularMarketChangePercent;
    let hasPct = (typeof rawPct === 'number' && isFinite(rawPct));
    let pct   = hasPct ? rawPct : null;
    const price = q.regularMarketPrice;
    if (typeof price !== 'number' || !isFinite(price) || price <= 0) return;
    // The change basis: a Korean check (verified or withheld), else the published close the quote may not replace,
    // else the US history close before the quote's session.
    const _basis = _basisOf(q, price, pct, root.PriceStore && root.PriceStore.heldCloseQuote ? root.PriceStore.heldCloseQuote(q, price) : null);
    const _krCheck = _basis.kr;
    q = _basis.quote; pct = _basis.pct; hasPct = (typeof pct === 'number' && isFinite(pct));

    // PriceStore 검증 레이어 경유 (타입/범위/급변 전부 Store에서 처리)
    // KR 지수는 서버 Yahoo 배치와 브라우저 Naver가 합쳐진다. 프록시 캐시가 옛 값을
    // 늦게 반환해 현재 서버 종가를 덮어쓰지 않도록 큰 교차소스 충돌은 보류한다.
    if ((q.symbol === '^KS11' || q.symbol === '^KQ11') && q._source === 'live:naver') {
      var _priorKr = root._liveData[q.symbol];
      var _priorKrPrice = _priorKr && Number(_priorKr.price);
      var _priorKrSource = _priorKr && (_priorKr.source || _priorKr.provider || '');
      var _krDiff = _priorKrPrice > 0 ? Math.abs(price - _priorKrPrice) / _priorKrPrice : 0;
      if (_priorKrPrice > 0 && _priorKrSource !== 'live:naver' && _krDiff > 0.0075) {
        root._aioKrQuoteConflicts = root._aioKrQuoteConflicts || [];
        root._aioKrQuoteConflicts.push({ symbol:q.symbol, kept:_priorKrPrice, rejected:price, rejectedSource:'live:naver', diffPct:+(_krDiff * 100).toFixed(2), ts:now });
        root._aioLog('warn', 'data', q.symbol + ' Naver/Yahoo 교차소스 ' + (_krDiff * 100).toFixed(2) + '% 충돌 — 기존 서버값 유지');
        return;
      }
    }
    // 아래 canonical batch DOM pass가 lineage annotation을 소유한다.
    const _quoteChangeBasis = _krCheck ? _krCheck.basis : (q.changeBasis || q.valueBasis || ((q.regularMarketPreviousClose || q.chartPreviousClose) > 0 ? 'provider-previous-value' : 'unknown'));
    const _quotePrevClose = _krCheck ? _krCheck.prevClose : (q.regularMarketPreviousClose || q.chartPreviousClose || null);
    // The price basis is unchanged by the change verification.
    const _quoteValueBasis = q.valueBasis || q.changeBasis || ((q.regularMarketPreviousClose || q.chartPreviousClose) > 0 ? 'provider-previous-value' : 'unknown');
    const accepted = root.PriceStore.set(q.symbol, price, pct, q._source || 'live:yahoo', { deferDomAnnotation: true,
      revision: _quoteBatchRevision,
      revisionId: _quoteBatchRevision,
      observedAt: q._atomicObservedAt || q.observedAt || null,
      fetchedAt: q._atomicFetchedAt || q.fetchedAt || null,
      sourceKind: q.sourceKind || null,
      allowedUse: q.allowedUse || null,
      allowedUseCeiling: q.allowedUseCeiling || null,
      quality: q.quality || null,
      qualityStatus: q.qualityStatus || null,
      rightsId: q.rightsId || null,
      marketState: q.marketState || null,
      venue: q.fullExchangeName || q.exchangeName || null,
      regularMarketPreviousClose: _quotePrevClose,
      changeBasis: _quoteChangeBasis,
      valueBasis: _quoteValueBasis, session: q.session || q.marketState || null, marketState: q.marketState || null
    });
    if (!accepted) return;
    if (q.symbol === '^VVIX' && root.DATA_SNAPSHOT) {
      root.DATA_SNAPSHOT.vvix = price;
      root.DATA_SNAPSHOT._fallback = root.DATA_SNAPSHOT._fallback || {};
      root.DATA_SNAPSHOT._fallback.vvix = price;
    }
    // 주요 시세 → DATA_SNAPSHOT 실시간 동기화
    // data-live-price와 data-snap 요소가 항상 같은 시각의 데이터를 반영하도록 구조적 브릿지
    if (root.DATA_SNAPSHOT && _LIVE_SNAP_MAP[q.symbol]) {
      var _lsm = _LIVE_SNAP_MAP[q.symbol];
      root.DATA_SNAPSHOT[_lsm[0]] = price;
      root.DATA_SNAPSHOT._fallback = root.DATA_SNAPSHOT._fallback || {};
      if (Object.prototype.hasOwnProperty.call(root.DATA_SNAPSHOT._fallback, _lsm[0])) {
        root.DATA_SNAPSHOT._fallback[_lsm[0]] = price;
      }
       // Never retain an older snapshot percentage beside a newer live price.
       // Missing live change is explicitly unavailable until the same producer
       // supplies a complete envelope again.
       if (_lsm[1]) root.DATA_SNAPSHOT[_lsm[1]] = hasPct ? parseFloat(pct.toFixed(2)) : null;
      if (q.symbol === 'KRW=X') root.DATA_SNAPSHOT.krwRound = Math.round(price);
      // A daily quote change must never overwrite the separate weekly-return field.
      // FABLE-LIVE-AUDIT-2026-07-07 C5/L2-2: 이 forEach는 Yahoo/Naver 등 여러 소스의 동일 심볼 quote를
      // 순서 구분 없이 훑으며 "나중에 처리되는 쪽이 승리"하는 구조였다. Yahoo의 ^KS11/^KQ11
      // chartPreviousClose는 미국 휴장일 인접 주간에 한 세션 어긋난 값을 반환하는 경우가 실측되어,
      // KRX 원천인 Naver(_source==='live:naver')가 한 번이라도 전일종가를 확정하면 그 값을
      // sticky하게 유지하고 이후 Yahoo 값이 이를 덮어쓰지 못하게 한다(전일종가는 하루 1회만 변함).
      // A verified KRX history close counts as KRX-origin; an unverified provider value is not published.
      if (q.symbol === '^KS11') {
        var _ksPrev = _krCheck ? _krCheck.prevClose : (q.regularMarketPreviousClose || q.chartPreviousClose);
        var _ksIsNaver = (q._source === 'live:naver') || !!(_krCheck && _krCheck.status !== 'unverified');
        if (_ksPrev > 0 && (_ksIsNaver || !root.DATA_SNAPSHOT._kospiPrevFromNaver)) {
          root.DATA_SNAPSHOT.kospiPrev = _ksPrev;
          if (_ksIsNaver) root.DATA_SNAPSHOT._kospiPrevFromNaver = true;
        } else if (!_ksPrev) {
          root.DATA_SNAPSHOT.kospiPrev = null;
          root.DATA_SNAPSHOT._kospiPrevFromNaver = false;
        }
      }
      if (q.symbol === '^KQ11') {
        var _kqPrev = _krCheck ? _krCheck.prevClose : (q.regularMarketPreviousClose || q.chartPreviousClose);
        var _kqIsNaver = (q._source === 'live:naver') || !!(_krCheck && _krCheck.status !== 'unverified');
        if (_kqPrev > 0 && (_kqIsNaver || !root.DATA_SNAPSHOT._kosdaqPrevFromNaver)) {
          root.DATA_SNAPSHOT.kosdaqPrev = _kqPrev;
          if (_kqIsNaver) root.DATA_SNAPSHOT._kosdaqPrevFromNaver = true;
        } else if (!_kqPrev) {
          root.DATA_SNAPSHOT.kosdaqPrev = null;
          root.DATA_SNAPSHOT._kosdaqPrevFromNaver = false;
        }
      }
    }
    root._previousPrices[q.symbol] = price;
    // 프리/애프터마켓 시세 저장 (미국장 마감 후 방향성 추적)
    if (q.extPrice && q.extSession) {
      root._extHoursData = root._extHoursData || {};
      root._extHoursData[q.symbol] = { price: q.extPrice, pct: q.extPct != null ? q.extPct : null, session: q.extSession, ts: now };
    }
    // chartPreviousClose를 _liveData에 보존 (분석/해석용 종가 기준)
    // For a KR quote only the verified previous close is kept (an unverified provider value would let a
    // reader recompute the off-by-one change).
    if (_krCheck) {
      root._liveData[q.symbol] = root._liveData[q.symbol] || {};
      root._liveData[q.symbol].chartPreviousClose = _krCheck.prevClose || null;
      root._liveData[q.symbol].regularMarketPreviousClose = _krCheck.prevClose || null;
      root._liveData[q.symbol].krChangeCheck = { status: _krCheck.status, basis: _krCheck.basis, basisDate: _krCheck.basisDate, session: _krCheck.session, providerPrev: _krCheck.providerPrev };
    } else {
    if (q.chartPreviousClose && q.chartPreviousClose > 0) {
      root._liveData[q.symbol] = root._liveData[q.symbol] || {};
      root._liveData[q.symbol].chartPreviousClose = q.chartPreviousClose;
    }
    if (q.regularMarketPreviousClose && q.regularMarketPreviousClose > 0) {
      root._liveData[q.symbol] = root._liveData[q.symbol] || {};
      root._liveData[q.symbol].regularMarketPreviousClose = q.regularMarketPreviousClose;
    }
    }
    // v7 quote 확장 필드(52주 범위·당일 고저·거래량) 보존 — PriceStore.set은
    // price/pct만 저장하므로 이 필드들은 지금까지 _liveData에 남은 적이 없었고, 이를 1순위
    // 소스로 읽는 fundamental 가격 포지션 카드(aio-ui.js)와 ticker 종목 개요 52주 범위가
    // 영구 결측이었다. 위 prevClose 보존과 동일 패턴으로 수신 시에만 복사(합성 없음).
    ['fiftyTwoWeekHigh','fiftyTwoWeekLow','regularMarketDayHigh','regularMarketDayLow','regularMarketVolume','averageDailyVolume3Month','averageDailyVolume10Day'].forEach(function(_xk) {
      var _xv = Number(q[_xk]);
      if (isFinite(_xv) && _xv > 0) {
        root._liveData[q.symbol] = root._liveData[q.symbol] || {};
        root._liveData[q.symbol][_xk] = _xv;
      }
    });
    // Fetch time and market observation time are distinct. Preserve provider market-state/timezone
    // metadata so intraday snapshots cannot look like later closing observations merely because
    // data.json itself was fetched recently.
    var _rawObsTs = q.observedAt || q.regularMarketTime || q.postMarketTime || q.preMarketTime || null;
    var _parsedObsMs = typeof _rawObsTs === 'string' ? new Date(_rawObsTs).getTime() : Number(_rawObsTs);
    var _obsMs = _parsedObsMs ? (_parsedObsMs < 1e12 ? _parsedObsMs * 1000 : _parsedObsMs) : null;
    root._liveData[q.symbol] = root._liveData[q.symbol] || {};
    var _existingLiveQuote = root._liveData[q.symbol] || {};
    var _quoteCurrency = q.currency || _existingLiveQuote.currency || null;
    var _quoteUnit = q.unit || _existingLiveQuote.unit || _quoteCurrency || null;
    Object.assign(root._liveData[q.symbol], {
      currency: _quoteCurrency,
      unit: _quoteUnit,
      quoteEnvelope: {
      revisionId: _quoteBatchRevision,
      source: q._source,
      price: price,
      change: _krCheck ? (_krCheck.prevClose > 0 && hasPct ? price - _krCheck.prevClose : null) : (isFinite(q.regularMarketChange) ? q.regularMarketChange : null),
      pct: hasPct ? pct : null,
      previousClose: _krCheck ? (_krCheck.prevClose || null) : (isFinite(q.regularMarketPreviousClose) ? q.regularMarketPreviousClose : null),
      changeBasisDate: _krCheck ? _krCheck.basisDate : null,
      changeCheck: _krCheck ? _krCheck.status : null,
      providerPreviousClose: _krCheck ? _krCheck.providerPrev : null,
      providerPct: _krCheck ? _krCheck.providerPct : null,
      observedAt: q._atomicObservedAt,
       fetchedAt: q._atomicFetchedAt,
       sourceKind: q.sourceKind || null,
       allowedUse: q.allowedUse || null,
       allowedUseCeiling: q.allowedUseCeiling || null,
       quality: q.quality || null,
       qualityStatus: q.qualityStatus || null,
       rightsId: q.rightsId || null,
       currency: _quoteCurrency,
      unit: _quoteUnit,
      changeBasis: _quoteChangeBasis,
      valueBasis: q.valueBasis || _quoteChangeBasis
    } });
    if (_obsMs && isFinite(_obsMs)) root._liveData[q.symbol].observedAt = new Date(_obsMs).toISOString();
    if (q.marketState) root._liveData[q.symbol].marketState = q.marketState;
    if (q.exchangeTimezoneName) root._liveData[q.symbol].exchangeTimezoneName = q.exchangeTimezoneName;
    if (q.fullExchangeName) root._liveData[q.symbol].fullExchangeName = q.fullExchangeName;
    if (q.fetchedAt) root._liveData[q.symbol].fetchedAt = q.fetchedAt;
    if (typeof q.delayedByMs === 'number') root._liveData[q.symbol].delayedByMs = q.delayedByMs;
    // 환율 심볼의 chartPreviousClose를 _fxPrevClose에 자동 보정
    // Yahoo chart API에서 가져온 chartPreviousClose로 환율 변화율 즉시 계산 가능하게 함
    if (q.chartPreviousClose && q.chartPreviousClose > 0 && q.symbol.includes('=X')) {
      root._fxPrevClose = root._fxPrevClose || {};
      if (!root._fxPrevClose[q.symbol] || root._fxPrevClose[q.symbol] <= 0) {
        root._fxPrevClose[q.symbol] = q.chartPreviousClose;
      }
    }
    // 데이터 출처 기록
    var _storedMetric = root._liveData && root._liveData[q.symbol] && root._liveData[q.symbol].metric;
    root._dataSource[q.symbol] = {
      source: q._source || 'live:yahoo',
      ts: now,
      pctMissing: !hasPct,
      policyKey: 'quote',
      metric: _storedMetric || null,
      previousClose: isFinite(q.regularMarketPreviousClose) ? q.regularMarketPreviousClose : null,
      rawQuoteTs: _rawObsTs,
      observedAt: _obsMs && isFinite(_obsMs) ? new Date(_obsMs).toISOString() : null,
      currency: _quoteCurrency,
      unit: _quoteUnit,
      marketState: q.marketState || null,
      exchangeTimezoneName: q.exchangeTimezoneName || null,
      exchange: q.fullExchangeName || q.venue || null,
      fetchedAt: q.fetchedAt || null,
      delayedByMs: typeof q.delayedByMs === 'number' ? q.delayedByMs : null,
       sourceKind: q.sourceKind || null,
       allowedUse: q.allowedUse || null,
       allowedUseCeiling: q.allowedUseCeiling || null,
       quality: q.quality || null,
       qualityStatus: q.qualityStatus || null,
       rightsId: q.rightsId || null
    };
    try {
      if (root.AIO && typeof root.AIO.recordCrossSourceQuote === 'function') {
        root.AIO.recordCrossSourceQuote(q.symbol, q._source || 'live:yahoo', price, pct, now, {
          previousClose: q.regularMarketPreviousClose || q.chartPreviousClose || null,
          rawQuoteTs: q.regularMarketTime || q.postMarketTime || q.preMarketTime || null,
          delayed: /\b(?:stooq|eod)\b/i.test(String(q._source || ''))
        });
      }
    } catch(_quoteCrossRecordErr) {}
    try {
      if (root.AIO && typeof root.AIO.evaluateDataTruth === 'function') {
        var _truth = root.AIO.evaluateDataTruth(q.symbol, root._liveData[q.symbol], root._dataSource[q.symbol]);
        root._liveData[q.symbol].truth = _truth;
      }
    } catch(_truthErr) {}
    sinks.quote({ q: q, price: price, pct: pct, hasPct: hasPct, now: now, storedMetric: _storedMetric });
  });
  sinks.quotes({ atomicQuotes: atomicQuotes });

  // 실시간 데이터 localStorage 캐시 — 다음 로드 시 폴백으로 활용
  try {
    var cacheData = atomicQuotes.filter(function(q) { return q._source !== 'snapshot' && q._atomicObservedAt; }).map(function(q) {
      return { symbol:q.symbol, regularMarketPrice:q.regularMarketPrice, regularMarketChangePercent:q.regularMarketChangePercent,
        regularMarketChange:q.regularMarketChange, regularMarketPreviousClose:q.regularMarketPreviousClose,
        observedAt:q._atomicObservedAt, fetchedAt:q._atomicFetchedAt, _source:q._source, marketState:q.marketState || null };
    });
    if (cacheData.length) root.localStorage.setItem('aio_cached_quotes', JSON.stringify({ schema:2, ts:Date.now(), data:cacheData }));
  } catch(e) { /* root.localStorage 용량 초과 등 무시 */ }

  // Dispatch event for page-specific refresh
  announceInput(root, 'liveQuotes');
  root.document.dispatchEvent(new root.Event('aio:liveQuotes'));
  try { root.dispatchEvent(new root.CustomEvent('aio:liveQuotes', { detail: { count: quotes.length, timestamp: Date.now() } })); } catch(_) {}

  // 스크리너 DB mcap/RSI 라이브 업데이트
  updateScreenerFromLiveData(root);

  sinks.snapshot();

  // _fieldTs.prices — 실시간 시세 마지막 적용 시각 기록
  if (root.DATA_SNAPSHOT && root.DATA_SNAPSHOT._fieldTs) {
    root.DATA_SNAPSHOT._fieldTs.prices = _batchObservedTimes.length ? new Date(Math.max.apply(null, _batchObservedTimes)).toISOString() : null;
  }
}

export function updateScreenerFromLiveData(root = globalThis) {
  if (!root._liveData || typeof root.SCREENER_DB === 'undefined') return;
  root.SCREENER_DB.forEach(function(item) {
    var ld = root._liveData[item.sym];
    if (!ld) return;
    if (ld.marketCap) {
      item.mcap = Math.round(ld.marketCap / 1e9);
      item._mcapObservedAt = ld.ts || ld.updatedAt || Date.now();
    }
    // RSI/팩터는 native screener state가 소유한다. 이 legacy 함수는 identity 호환 mcap만 갱신한다.
  });
  console.log('[AIO] 스크리너 DB mcap 라이브 업데이트 완료');
}

export function setLiveData(sym, data, meta, root = globalThis) {
  data = data || {};
  meta = meta || {};
  var source = meta.source || data.source || data._source || 'unknown';
  var price = root._aioStrictFinite(data.price != null ? data.price : data.regularMarketPrice);
  var pct = data.pct != null ? data.pct : data.regularMarketChangePercent;
  if (!sym || price == null || price <= 0) return false;
  var observedAt = data.observedAt || data.regularMarketTime || data.timestamp || data.lastUpdated || meta.observedAt || null;
  if (typeof observedAt === 'number' && observedAt > 0 && observedAt < 1e12) observedAt = new Date(observedAt * 1000).toISOString();
  var observedTs = (typeof root._aioMetricTs === 'function') ? root._aioMetricTs(observedAt) : null;
  var fetchedAt = data.fetchedAt || meta.fetchedAt || null;
  try {
    if (root.AIO && typeof root.AIO.recordCrossSourceQuote === 'function') {
      root.AIO.recordCrossSourceQuote(sym, source, price, pct, observedTs, {
        previousClose: data.regularMarketPreviousClose || data.chartPreviousClose || meta.previousClose || null,
        policyKey: meta.policyKey || data.policyKey || null,
        reason: meta.reason || data.reason || null,
        delayed: !!meta.delayed
      });
    }
  } catch(_crossRecordSetLive) {}
  var provenanceOpts = {
    revision: data.revision || meta.revision || null,
    observedAt: observedAt,
    fetchedAt: fetchedAt,
    marketState: data.marketState || data.marketSession || meta.marketState || null,
    venue: data.venue || meta.venue || null,
    regularMarketPreviousClose: data.regularMarketPreviousClose || data.chartPreviousClose || data.previousClose || meta.previousClose || null,
    previousClose: data.previousClose || meta.previousClose || null,
    changeBasis: data.changeBasis || data.valueBasis || meta.changeBasis || meta.valueBasis || 'unknown',
    valueBasis: data.valueBasis || data.changeBasis || meta.valueBasis || meta.changeBasis || 'unknown',
    policyKey: meta.policyKey || data.policyKey || null,
    allowedUse: data.allowedUse != null ? data.allowedUse : meta.allowedUse != null ? meta.allowedUse : data.decisionUse != null ? data.decisionUse : meta.decisionUse
  };
  if (source.indexOf('live:') === 0 && !meta.bypassPriceStore && root.PriceStore && typeof root.PriceStore.set === 'function') {
    const accepted = root.PriceStore.set(sym, price, pct, source, provenanceOpts);
    if (accepted) announceInput(root, 'liveQuotes');
    return accepted;
  }
  var operationalQuoteSource = root.AIO && typeof root.AIO.isOperationalQuoteSource === 'function'
    ? root.AIO.isOperationalQuoteSource(source)
    : (source && source !== 'snapshot' && source.indexOf('fallback') === -1);
  var policyKey = meta.policyKey || (source === 'snapshot' ? 'static_snapshot' : operationalQuoteSource ? 'quote' : 'static_snapshot');
  // A non-PriceStore path still gets an observation timestamp when one was
  // supplied, but never receives a fetch-time timestamp as a freshness grant.
  var ts = observedTs != null ? observedTs : ((typeof root._aioMetricTs === 'function') ? root._aioMetricTs(meta.ts != null ? meta.ts : data.ts) : null);
  var metric = (typeof root.makeMetric === 'function') ? root.makeMetric(price, source, ts, policyKey, { pct: pct, pctMissing: pct == null, reason: meta.reason || data.reason || null }) : null;
  var sourceKind = (typeof root._aioDecisionSourceKind === 'function') ? root._aioDecisionSourceKind(source) : ((root.AIO_SOURCE_KIND || {}).UNAVAILABLE || 'UNAVAILABLE');
  var metricFresh = metric && /^(live|delayed)$/i.test(String(metric.freshness || '')) && metric.timestampValid === true && metric.ageMs >= 0;
  var explicitDecisionUse = root._aioExplicitDecisionUse(provenanceOpts.allowedUse != null ? provenanceOpts.allowedUse : provenanceOpts.decisionUse);
  var qualityReady = root._aioDecisionQualityReady(metric);
  var explicitBlocked = provenanceOpts.allowedUse === false || provenanceOpts.decisionUse === false
    || /^(none|blocked|reference|reference-only)$/i.test(String(provenanceOpts.allowedUse || provenanceOpts.decisionUse || ''));
  var allowedUse = metricFresh && qualityReady && explicitDecisionUse && !explicitBlocked
    && (sourceKind === ((root.AIO_SOURCE_KIND || {}).LIVE || 'LIVE') || sourceKind === ((root.AIO_SOURCE_KIND || {}).DELAYED || 'DELAYED')) ? 'decision' : 'none';
  if (metric) { metric.allowedUse = allowedUse; metric.decisionUse = allowedUse; metric.sourceKind = sourceKind; }
  root._liveData = root._liveData || {};
  // An observation never overwrites a newer one (a late snapshot 99 over a live 101): a write without an observation
  // time, or with an older one, leaves a timed stored price as it is.
  var held = root._liveData[sym];
  var heldAt = held && positive(held.price) != null ? canonicalEpochMs(held.quoteEnvelope?.observedAt ?? held.observedAt) : null;
  var nextAt = canonicalEpochMs(observedAt);
  if (heldAt != null && (nextAt == null || nextAt < heldAt)) return false;
  // The stored envelope described the quote being replaced; the new write has its own fields.
  var base = Object.assign({}, held || {});
  delete base.quoteEnvelope;
  root._liveData[sym] = Object.assign(base, {
    price: price,
    pct: pct != null && isFinite(Number(pct)) ? Number(pct) : null,
    source: source,
    sourceKind: sourceKind,
    ts: metric ? metric.ts : ts,
    stale: metric ? (metric.stale || allowedUse !== 'decision') : true,
    allowedUse: allowedUse,
    decisionUse: allowedUse,
    pctMissing: pct == null || !isFinite(Number(pct)),
    metric: metric,
    quality: metric,
    observedAt: observedAt,
    fetchedAt: fetchedAt,
    marketState: provenanceOpts.marketState,
    venue: provenanceOpts.venue,
    regularMarketPreviousClose: provenanceOpts.regularMarketPreviousClose,
    changeBasis: provenanceOpts.changeBasis,
    valueBasis: provenanceOpts.valueBasis,
    revision: provenanceOpts.revision,
    // Symbol-scoped store: recording the currency lets consumers detect a real conflict.
    currency: String(data.currency || meta.currency || '').trim().toUpperCase() || null
  });
  root._dataSource = root._dataSource || {};
  root._dataSource[sym] = {
    source: source, sourceKind: sourceKind, ts: metric ? metric.ts : ts, allowedUse: allowedUse, decisionUse: allowedUse, pctMissing: pct == null || !isFinite(Number(pct)), policyKey: policyKey, metric: metric,
    reason: meta.reason || null, observedAt: observedAt, fetchedAt: fetchedAt,
    marketState: provenanceOpts.marketState, venue: provenanceOpts.venue,
    changeBasis: provenanceOpts.changeBasis, valueBasis: provenanceOpts.valueBasis, revision: provenanceOpts.revision
  };
  if (root.AIO && typeof root.AIO.annotateLiveDataSinks === 'function') {
    root.AIO.annotateLiveDataSinks(root.document, { symbol: sym, force: true });
  }
  announceInput(root, 'liveQuotes');
  return true;
}

// The 종목 summary's quote (src/data/entity-summary.js): applied unless the stored quote is newer.
const positive = value => finite(value) > 0 ? value : null;
export function writeEntityQuote(root, symbol, quote) {
  root._liveData ||= {};
  const existing = root._liveData[symbol];
  const oldAt = canonicalEpochMs(existing?.quoteEnvelope?.observedAt ?? existing?.observedAt);
  const nextAt = canonicalEpochMs(quote.observedAt);
  if (!existing || positive(existing.price) == null || oldAt == null || nextAt >= oldAt) {
    root._liveData[symbol] = { ...existing, ...quote, quoteEnvelope: { ...quote } };
    announceInput(root, 'liveQuotes'); // one store, one signal: every place that prints this quote repaints
  }
}

export function applyStaticFallbacks(applyQuotes, root = globalThis) {
  // localStorage 캐시 우선 사용 — 하드코딩보다 최신 데이터
  // TTL 48h → 24h 축소 + 만료 시 자동 삭제 (stale quote 방어 강화)
  try {
    var cached = root.localStorage.getItem('aio_cached_quotes');
    if (cached) {
      var parsed = JSON.parse(cached);
      var ageHours = (Date.now() - parsed.ts) / 3600000;
      // TTL 만료 자동 삭제 — 주말 연휴 등 24h+ 후에도 쌓인 stale 데이터가 UI에 표출되는 위험 차단
      if (ageHours >= 24) {
        try { root.localStorage.removeItem('aio_cached_quotes'); } catch(e) {}
        console.log('[AIO v48.2] 캐시 quote TTL(24h) 만료 — 자동 삭제');
      } else if (ageHours >= 0 && parsed.schema === 2 && parsed.data && parsed.data.length > 0) {
        var cachedQuotes = parsed.data.map(function(f) {
          return Object.assign({}, f, { _source:'snapshot', _originalSource:f._source, fetchedAt:f.fetchedAt || parsed.ts });
        });
        applyQuotes(cachedQuotes);
        var ago = ageHours < 1 ? Math.round(ageHours * 60) + '분' : Math.round(ageHours) + '시간';
        console.log('[AIO v35.8] localStorage 캐시 폴백 사용 (' + parsed.data.length + '종목, ' + ago + ' 전)');
        return;
      }
    }
  } catch(e) { root._aioLog('warn', 'init', 'localStorage 캐시 로드 실패: ' + e.message); }

  // ── 하드코딩 폴백 (localStorage 없거나 48시간 초과 시) ──
  // 2026-04-04(금) 종가 기준 폴백 (v40.7 업데이트)
  // 실시간 데이터 도착 시 자동 교체됨 — 최대 10초 내 라이브 데이터로 전환
  // Stale hardcoded quote seeds are no longer allowed to populate live quote sinks.
  // DATA_SNAPSHOT is still seeded through applyDataSnapshot() with source='snapshot'; this path
  // only keeps non-price risk monitor placeholders from hanging forever.
  try {
    root.AIO = root.AIO || {};
    root.AIO._lastStaticQuoteFallbackBlocked = {
      blocked: true,
      reason: 'hardcoded quote fallback disabled; wait for live/cache/snapshot source metadata',
      at: new Date().toISOString()
    };
  } catch(_blockedMeta) {}
  if (typeof root._aioLog === 'function') root._aioLog('warn', 'data', 'Hardcoded quote fallback blocked by v49.51 guard');
  return;


}

export function hardcodedQuoteFallbackAudit() {
  var src = '';
  try { src = String(applyStaticFallbacks); } catch(e) {}
  var hasLegacyTable = /const\s+FALLBACK_QUOTES\s*=\s*\[/.test(src);
  return {
    status: hasLegacyTable ? 'fail' : 'ok',
    issueCount: hasLegacyTable ? 1 : 0,
    legacyTablePresent: hasLegacyTable,
    blockedBeforeLegacy: !hasLegacyTable,
    note: hasLegacyTable
      ? 'Hardcoded quote fallback can populate or confuse live quote sinks.'
      : 'Legacy quote table removed; live/cache/artifact evidence is required.'
  };
}
