// The quote cells of the classic shell: [data-live-price|chg|pct|field|prev-close|kr-change], the index futures note,
// the home snapshot card borders and the VIX badge. src/data/price-store.js writes the price state; these functions read
// it and write the DOM, and src/app/data-engine-globals.js calls them at their points in a quote batch (paintQuote for
// each stored quote, paintQuoteBatch after the batch, repaintDataSnapshot after the screener rows). Native screens fence
// their own cells (_aioIsNativeMacroElement).
import { signedText, directionOf, directionColor } from '../../domain/shared/number.js';
import { RULES } from '../../domain/rules/thresholds.js';

const QUOTE = RULES.liveQuote;

export function createLiveQuoteSinks(root = globalThis) {
  function _aioLiveSym(v) {
    return String(v || '').trim().toUpperCase();
  }

  function _aioLiveDataFor(sym) {
    sym = _aioLiveSym(sym);
    var ld = root._liveData || {};
    return ld[sym] || ld[String(sym || '').trim()] || null;
  }

  // _aioLiveNum: Number(v) 변환 후 isFinite — 문자열 "42" 허용 (API 응답 원시값용)
  // window._aioFiniteNum(aio-core.js): typeof v !== 'number' 선가드 — 내부 연산용, 타입 변환 없음
  function _aioLiveNum(v) {
    if (v == null || typeof v === 'boolean' || String(v).trim() === '') return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }

  function _aioLivePrice(d) {
    if (!d) return null;
    return _aioLiveNum(d.price != null ? d.price : (d.regularMarketPrice != null ? d.regularMarketPrice : d.value));
  }

  function _aioLivePct(d) {
    if (!d) return null;
    return _aioLiveNum(d.pct != null ? d.pct : (d.changePct != null ? d.changePct : d.regularMarketChangePercent));
  }

  function _aioLiveTs(d) {
    if (!d) return Date.now();
    return d.ts || d.timestamp || d.lastUpdated || Date.now();
  }

  function _aioFormatLivePrice(sym, price) {
    sym = _aioLiveSym(sym);
    var cents = /^(\^TNX|\^TYX|\^FVX|\^IRX)$/.test(sym) || price >= (/=X$/.test(sym) ? QUOTE.fxCentsFrom : QUOTE.centsFrom);
    return Number(price).toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 4 });
  }

  function _aioMarkLiveSink(el, sym, d, policyKey, unavailable) {
    if (!el) return;
    sym = _aioLiveSym(sym);
    var ds = (root._dataSource && root._dataSource[sym]) || d || {};
    var source = ds.source || d && (d.source || d._source) || (unavailable ? 'unavailable' : 'live:yahoo');
    var ts = ds.ts || _aioLiveTs(d);
    var contract = null;
    var truth = null;
    try {
      contract = ds.metric && ds.metric.contract ? ds.metric.contract :
        (root.AIO_OPERATIONAL_DATA_CONTRACT ? root.AIO_OPERATIONAL_DATA_CONTRACT.evaluateMetric({ source: source, ts: ts, policyKey: policyKey || 'quote' }) : null);
    } catch(_) {}
    try {
      truth = root.AIO && typeof root.AIO.evaluateDataTruth === 'function' ? root.AIO.evaluateDataTruth(sym, d, ds) : null;
    } catch(_) {}
    var truthOk = !!(truth && truth.decisionUse === true);
    var explicitSourceKind = ds.sourceKind || (d && d.sourceKind) || (d && d.quoteEnvelope && d.quoteEnvelope.sourceKind) || null;
    var explicitAllowedUse = ds.allowedUse || (d && d.allowedUse) || (d && d.quoteEnvelope && d.quoteEnvelope.allowedUse) || null;
    el.setAttribute('data-source-kind', unavailable ? 'unavailable' : (contract && contract.sourceKind ? contract.sourceKind : (explicitSourceKind || 'unavailable')));
    el.setAttribute('data-operational-use', (!unavailable && truthOk && contract && contract.allowedUse && explicitAllowedUse) ? 'decision' : 'reference-only');
    el.setAttribute('data-source-label', source);
    if (ts) el.setAttribute('data-source-ts', String(ts));
    if (truth) {
      el.setAttribute('data-truth-status', truth.status);
      el.setAttribute('data-truth-confidence', truth.confidence || '');
      el.setAttribute('data-truth-issues', (truth.issues || []).concat(truth.warnings || []).join('|'));
      // Codex browser audit H114: "Data truth blocked: non_operational_source:snapshot" reached hover text and the
      // accessibility tree. The verdict is about decision use, not about the number being false: the reader gets one
      // plain status (참고·지연), and the raw codes stay in data-truth-issues for operators.
      var _truthCodes = (truth.issues || []).concat(truth.warnings || []).join(' ');
      var _truthWhen = ts ? new Date(Number(ts) < 1e12 ? Number(ts) * 1000 : Number(ts)) : null;
      var _truthTime = _truthWhen && isFinite(_truthWhen.getTime()) ? ', 관측 ' + (function(p) { var g = function(t) { return (p.find(function(x) { return x.type === t; }) || {}).value || ''; }; return g('month') + '/' + g('day') + ' ' + g('hour') + ':' + g('minute') + ' KST'; })(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(_truthWhen)) : ''; // run-3 B7: one M/D HH:mm KST style
      if (truth.status === 'blocked' || truth.status === 'warn') {
        el.title = (/stale/.test(_truthCodes) ? '마지막으로 받은 값(장이 닫혀 있으면 마감 값)' : /snapshot|non_operational/.test(_truthCodes) ? '최근 수집본(참고용)' : '참고용 값') + _truthTime + ' — 화면 참고용이며 실시간 판단 근거로 쓰지 않습니다.';
      }
    }
    if (!unavailable && /unavailable|미수신|failed|실패/i.test(String(el.title || ''))) el.title = '';
  }

  function _aioSetLiveText(el, text) {
    if (!el) return;
    var target = el.children && el.children.length ? (el.querySelector('.pill-price') || el.querySelector('.kr-etf-price')) : null;
    if (target) target.textContent = text;
    else el.textContent = text;
  }

  function _aioLiveRoot(pageId) {
    var id = String(pageId || '').replace(/^page-/, '');
    if (!id) return root.document;
    try { return root.document.getElementById('page-' + id) || root.document; } catch(_) { return root.document; }
  }

  function _aioIsLivePlaceholder(text) {
    text = String(text || '').replace(/\s+/g, ' ').trim();
    return !text || text === '-' || text === '--' || text === '—' || text === 'N/A' || /\.{2,}/.test(text) || /loading|로딩|수신|계산|분석/i.test(text);
  }

  // Native macro and FX/bond primary sinks are rendered by
  // src/ui/pages/market.js. Legacy global passes remain responsible for secondary
  // surfaces only and use this shared fence to prevent last-writer races.
  function _aioIsNativeFxbondElement(el) {
    try { return !!(el && el.closest && el.closest('#page-fxbond[data-aio-architecture-renderer="native"]')); }
    catch (_) { return false; }
  }
  function _aioIsNativeMacroElement(el) {
    try {
      return !!(el && el.closest && (el.closest('#kr-integrated-macro') ? /^(fed-target|kr-cpi|cpi)$/.test(el.getAttribute('data-snap') || '') : (el.closest('#page-macro[data-aio-architecture-renderer="native"]') || _aioIsNativeFxbondElement(el)))); // The 한국 거시 user fold is shell-written except its native Korea/US table (src/ui/pages/market.js)
    }
    catch (_) { return false; }
  }

  const applyLiveDataToDom = function(opts) {
    opts = opts || {};
    var pageRoot = _aioLiveRoot(opts.pageId);
    var stats = { touched: 0, filled: 0, missing: 0, missingSymbols: [], generatedAt: new Date().toISOString() };
    var seenMissing = {};
    function miss(sym) {
      sym = _aioLiveSym(sym);
      if (!sym || seenMissing[sym]) return;
      seenMissing[sym] = true;
      stats.missingSymbols.push(sym);
      stats.missing += 1;
    }
    try {
      Array.prototype.slice.call(pageRoot.querySelectorAll('[data-live-price]')).forEach(function(el) {
        if (_aioIsNativeMacroElement(el)) return;
        var sym = el.getAttribute('data-live-price');
        var d = _aioLiveDataFor(sym);
        var price = _aioLivePrice(d);
        stats.touched += 1;
        if (price != null) {
          _aioSetLiveText(el, _aioFormatLivePrice(sym, price));
          _aioMarkLiveSink(el, sym, d, 'quote', false);
          stats.filled += 1;
        } else {
          miss(sym);
          if (_aioIsLivePlaceholder(el.textContent)) _aioMarkLiveSink(el, sym, d, 'quote_missing', true);
        }
      });
      Array.prototype.slice.call(pageRoot.querySelectorAll('[data-live-chg],[data-live-pct]')).forEach(function(el) {
        if (_aioIsNativeMacroElement(el)) return;
        var sym = el.getAttribute('data-live-chg') || el.getAttribute('data-live-pct');
        var d = _aioLiveDataFor(sym);
        var pct = _aioLivePct(d);
        // 변화량은 자기 본값과 한 observation이다 — 본값이 결측이면 변화량도 보류한다.
        if (pct != null && _aioLivePrice(d) == null) pct = null;
        stats.touched += 1;
        if (pct != null) {
          // The sign follows the printed digits (as signedText), so a move that rounds to zero is "0.00%", not "-0.00%".
          var shownPct = Number(Math.abs(pct).toFixed(2)) === 0 ? 0 : pct;
          var signOf = function(v, digits) { return Number(Math.abs(v).toFixed(digits)) === 0 ? '' : v > 0 ? '+' : '-'; };
          el.textContent = (function(unit, p) { var move = p - p / (1 + pct / 100), pctText = signOf(pct, 2) + Math.abs(pct).toFixed(2) + '%'; return unit === 'bp' ? signOf(move * 100, 1) + Math.abs(move * 100).toFixed(1) + 'bp' : unit === 'abs' ? signOf(move, 2) + Math.abs(move).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' (' + pctText + ')' : pctText; })(el.getAttribute('data-chg-unit'), _aioLivePrice(d)); // Yields move in basis points; headline cards show the point move with the percent
          if (el.classList) {
            el.classList.remove('pos', 'neg', 'a11y-up', 'a11y-dn', 'a11y-hold');
            el.classList.add(shownPct >= 0 ? 'pos' : 'neg', shownPct > 0 ? 'a11y-up' : shownPct < 0 ? 'a11y-dn' : 'a11y-hold'); // ▲/▼ glyph set with the value, not by a later sweep
          }
          _aioMarkLiveSink(el, sym, d, 'quote', false);
          stats.filled += 1;
        } else {
          miss(sym);
          if (_aioIsLivePlaceholder(el.textContent)) _aioMarkLiveSink(el, sym, d, 'quote_change_missing', true);
        }
      });
      Array.prototype.slice.call(pageRoot.querySelectorAll('[data-live-field]')).forEach(function(el) {
        if (_aioIsNativeMacroElement(el)) return;
        var raw = el.getAttribute('data-live-field') || '';
        var parts = String(raw).split(':');
        var sym = parts[0];
        var field = parts[1] || 'price';
        var d = _aioLiveDataFor(sym);
        var val = d && d[field];
        if (val == null && field === 'price') val = _aioLivePrice(d);
        if (val == null && /(?:^(?:pct|change)|(?<=[a-z])(?:Pct|Change))(?![a-z])/.test(field)) val = _aioLivePct(d);
        stats.touched += 1;
        if (val != null) {
          el.textContent = typeof val === 'number' ? (field === 'price' ? _aioFormatLivePrice(sym, val) : String(Math.round(val * 100) / 100)) : String(val);
          _aioMarkLiveSink(el, sym, d, 'quote', false);
          stats.filled += 1;
        } else {
          miss(sym);
          if (_aioIsLivePlaceholder(el.textContent)) _aioMarkLiveSink(el, sym, d, 'quote_field_missing', true);
        }
      });
    } catch(e) {
      stats.error = e && e.message || String(e);
      stats.status = 'warn';
      return stats;
    }
    stats.status = stats.missing ? 'warn' : 'ok';
    try { if (root.AIO && typeof root.AIO.annotateLiveDataSinks === 'function') root.AIO.annotateLiveDataSinks(pageRoot, { force: true }); } catch(_) {}
    return stats;
  };

  const verifyPageLiveDataBinding = function(opts) {
    opts = opts || {};
    var pageId = opts.pageId || opts.id || '';
    var pageRoot = _aioLiveRoot(pageId);
    var out = { pageId: pageId || null, total: 0, ok: 0, bindingMissing: [], sourceMissing: [], truthBlocked: [], generatedAt: new Date().toISOString() };
    try {
      Array.prototype.slice.call(pageRoot.querySelectorAll('[data-live-price],[data-live-chg],[data-live-pct],[data-live-field]')).forEach(function(el) {
        var sym = el.getAttribute('data-live-price') || el.getAttribute('data-live-chg') || el.getAttribute('data-live-pct') || (String(el.getAttribute('data-live-field') || '').split(':')[0]);
        sym = _aioLiveSym(sym);
        if (!sym) return;
        out.total += 1;
        var d = _aioLiveDataFor(sym);
        var hasSource = !!d && (_aioLivePrice(d) != null || _aioLivePct(d) != null || d.value != null);
        var textMissing = _aioIsLivePlaceholder(el.textContent);
        var truth = null;
        try { truth = root.AIO && typeof root.AIO.evaluateDataTruth === 'function' ? root.AIO.evaluateDataTruth(sym, d || {}, (root._dataSource && root._dataSource[sym]) || {}) : null; } catch(_) {}
        if (!hasSource) out.sourceMissing.push({ symbol: sym, id: el.id || '', attr: el.hasAttribute('data-live-price') ? 'price' : (el.hasAttribute('data-live-chg') ? 'chg' : (el.hasAttribute('data-live-pct') ? 'pct' : 'field')) });
        else if (truth && truth.status === 'blocked') out.truthBlocked.push({ symbol: sym, id: el.id || '', issues: truth.issues || [] });
        else if (textMissing) out.bindingMissing.push({ symbol: sym, id: el.id || '', text: String(el.textContent || '').trim() });
        else out.ok += 1;
      });
    } catch(e) {
      out.error = e && e.message || String(e);
    }
    out.bindingMissingCount = out.bindingMissing.length;
    out.sourceMissingCount = out.sourceMissing.length;
    out.truthBlockedCount = out.truthBlocked.length;
    out.status = out.error || out.bindingMissingCount || out.sourceMissingCount || out.truthBlockedCount ? 'warn' : 'ok';
    return out;
  };

  const verifyCritical10LiveBindings = function() {
    var pages = root.AIO_CRITICAL_10_PAGE_IDS || ['home','signal','breadth','sentiment','briefing','charts','macro','fxbond','fundamental','themes'];
    var audits = pages.map(function(pageId) { return root.AIO.verifyPageLiveDataBinding({ pageId: pageId }); });
    var bindingMissing = audits.reduce(function(n, a) { return n + (a.bindingMissingCount || 0); }, 0);
    var sourceMissing = audits.reduce(function(n, a) { return n + (a.sourceMissingCount || 0); }, 0);
    var truthBlocked = audits.reduce(function(n, a) { return n + (a.truthBlockedCount || 0); }, 0);
    return { status: bindingMissing || sourceMissing || truthBlocked ? 'warn' : 'ok', pagesChecked: audits.length, bindingMissingCount: bindingMissing, sourceMissingCount: sourceMissing, truthBlockedCount: truthBlocked, pages: audits, generatedAt: new Date().toISOString() };
  };

  const repairPageLiveDataBinding = async function(opts) {
    opts = opts || {};
    var first = root.AIO.applyLiveDataToDom({ pageId: opts.pageId, reason: opts.reason || 'repair-live-binding', force: true });
    var audit = root.AIO.verifyPageLiveDataBinding({ pageId: opts.pageId });
    if (opts.retry && audit.sourceMissingCount && typeof root.fetchLiveQuotes === 'function' && !root._aioLiveBindingRepairInFlight) {
      var missing = Array.from(new Set(audit.sourceMissing.map(function(x) { return x.symbol; }))).slice(0, opts.limit || 160);
      if (missing.length) {
        root._aioLiveBindingRepairInFlight = true;
        try {
          await root.fetchLiveQuotes(missing); // SM-04b: joins or queues behind a running fetch, never dropped
        } catch(e) {
          audit.retryError = e && e.message || String(e);
        } finally {
          root._aioLiveBindingRepairInFlight = false;
        }
        root.AIO.applyLiveDataToDom({ pageId: opts.pageId, reason: 'repair-live-binding-retry', force: true });
        audit = root.AIO.verifyPageLiveDataBinding({ pageId: opts.pageId });
      }
    }
    return { status: audit.status, applied: first, audit: audit, generatedAt: new Date().toISOString() };
  };

  function _aioVixCloseFromHistory() {
    try {
      var rows = root._aioHistory || [];
      for (var i = rows.length - 1; i >= 0; i--) {
        var v = Number(rows[i] && rows[i].vix);
        if (Number.isFinite(v) && v > 0) return v;
      }
    } catch (_) {}
    return null;
  }

  function _aioLiveVixValue() {
    try {
      var quote = (root._liveData || {})['^VIX'];
      var p = Number(quote && quote.price);
      if (Number.isFinite(p) && p > 0) return p;
    } catch (_) {}
    return null;
  }

  function _aioUpdateVixBadge(vixValue) {
    var els = root.document.querySelectorAll('[data-vix-badge]');
    if (!els.length) return;
    var _vixFixed = root._aioSafeFixed || function(v, d, fb) { const n = Number(v); return Number.isFinite(n) ? n.toFixed(d || 2) : (fb || '—'); };
    var text = null;
    var vp = Number(vixValue);
    if (Number.isFinite(vp) && vp > 0) text = 'VIX ' + _vixFixed(vp, 2, '—');
    else { var close = _aioVixCloseFromHistory(); if (close != null) text = 'VIX ' + close.toFixed(2) + ' 종가'; }
    if (text == null) return;
    els.forEach(function(el) { el.textContent = text; });
  }

  function paintQuote(row) {
    const { q, price, pct, hasPct, now, storedMetric: _storedMetric } = row;
    const pctStr = hasPct ? signedText(pct, 2, '%') : '—';
    const pctClass = hasPct ? ({ up: 'pos', down: 'neg' })[directionOf(pct, 2)] || null : null;
    const cls    = 'pnl ' + (pctClass || 'neutral');
    const isMarketHours = (() => {
      try {
        return root._getUsSession() === 'open';
      } catch(_session) {}
      return false; // No session clock means current-market status is unknown.
    })();
    const ageMs = now - (root._quoteTimestamps[q.symbol] || now);
    const isStale = isMarketHours && ageMs > QUOTE.staleOpenMinutes * 60 * 1000;
    root.document.querySelectorAll(`[data-live-price="${q.symbol}"]`).forEach(el => {
      if (_aioIsNativeMacroElement(el)) return;
      // 이전 값과 비교 — flash 애니메이션 (상승:녹색/하락:빨강)
      var _prevText = el.textContent;
      var _prevNum = parseFloat(_prevText.replace(/[^\d.-]/g, ''));
      // P24 일반 보호 — children 있는 복합 요소는 전용 업데이트에 위임
      if (el.children.length > 0) {
        var _pp = el.querySelector('.pill-price') || el.querySelector('.kr-etf-price');
        if (_pp) _pp.textContent = price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      } else { el.textContent = price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
      var _contract = null;
      try {
        _contract = _storedMetric && _storedMetric.contract ? _storedMetric.contract :
          (root.AIO_OPERATIONAL_DATA_CONTRACT ? root.AIO_OPERATIONAL_DATA_CONTRACT.evaluateMetric({ source: q._source || 'live:yahoo', ts: now, policyKey: 'quote' }) : null);
      } catch(_qContract) {}
      el.setAttribute('data-source-kind', _contract && _contract.sourceKind ? _contract.sourceKind : 'live');
      el.setAttribute('data-operational-use', _contract && _contract.allowedUse ? 'decision' : 'reference-only');
      el.setAttribute('data-source-label', q._source || 'live:yahoo');
      el.setAttribute('data-source-ts', String(now));
      // Flash 애니메이션 트리거 (유의미한 변화 시)
      if (isFinite(_prevNum) && _prevNum > 0 && Math.abs(price - _prevNum) / _prevNum > QUOTE.flashMoveShare) {
        el.classList.remove('aio-flash-up', 'aio-flash-down');
        void el.offsetWidth; // reflow 강제 (애니메이션 재시작)
        el.classList.add(price > _prevNum ? 'aio-flash-up' : 'aio-flash-down');
        root.setTimeout(function() { el.classList.remove('aio-flash-up', 'aio-flash-down'); }, 950);
      }
      if (isStale) {
        el.style.borderBottom = '2px dashed var(--color-text-secondary)';
        el.title = `가격 갱신: ${new Date(root._quoteTimestamps[q.symbol]).toLocaleTimeString('ko-KR')} — 현재: ${new Date().toLocaleTimeString('ko-KR')}`;
      } else {
        el.style.borderBottom = '';
      }
    });
    // change 요소
    root.document.querySelectorAll(`[data-live-chg="${q.symbol}"]`).forEach(el => {
      if (_aioIsNativeMacroElement(el)) return;
      el.textContent = pctStr;
      if (el.classList) {
        el.classList.remove('pos', 'neg');
        if (pctClass) el.classList.add(pctClass);
      } else {
        el.className = cls;
      }
      var _chgContract = null;
      try {
        _chgContract = _storedMetric && _storedMetric.contract ? _storedMetric.contract :
          (root.AIO_OPERATIONAL_DATA_CONTRACT ? root.AIO_OPERATIONAL_DATA_CONTRACT.evaluateMetric({ source: q._source || 'live:yahoo', ts: now, policyKey: hasPct ? 'quote' : 'quote_change_missing' }) : null);
      } catch(_chgContractErr) {}
      el.setAttribute('data-source-kind', hasPct ? (_chgContract && _chgContract.sourceKind ? _chgContract.sourceKind : 'live') : 'unavailable');
      el.setAttribute('data-operational-use', hasPct && _chgContract && _chgContract.allowedUse ? 'decision' : 'reference-only');
      el.setAttribute('data-source-label', q._source || 'live:yahoo');
      el.setAttribute('data-source-ts', String(now));
      // kr-home "KOSPI 상위 상승/하락" cards are a static curated list with a live
      // price/pct overlay — membership never re-sorts, so a stock whose live sign has since
      // flipped (a "gainer" now actually down) would otherwise sit unflagged under the wrong
      // header. Flag the specific card visually instead of silently leaving the contradiction.
      if (hasPct) {
        var _krCard = el.closest('.kr-screen-card');
        if (_krCard) {
          var _krWidget = _krCard.closest('.aio-widget');
          var _krTitle = _krWidget && _krWidget.querySelector('.widget-title');
          var _krTxt = _krTitle ? _krTitle.textContent : '';
          var _expectUp = _krTxt.indexOf('상승') >= 0;
          var _expectDown = _krTxt.indexOf('하락') >= 0;
          var _mismatch = (_expectUp && pct < 0) || (_expectDown && pct > 0);
          _krCard.classList.toggle('kr-sign-mismatch', !!_mismatch);
        }
      }
    });
    var previousClose = Number(q.regularMarketPreviousClose || q.chartPreviousClose);
    if (isFinite(previousClose) && previousClose > 0) {
      root.document.querySelectorAll(`[data-live-prev-close="${q.symbol}"]`).forEach(function(el) {
        el.textContent = previousClose.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
        el.setAttribute('data-source-kind', 'live');
        el.setAttribute('data-operational-use', 'decision');
        el.setAttribute('data-source-label', q._source || 'live:yahoo');
        el.setAttribute('data-source-ts', String(now));
      });
      var atomicDelta = price - previousClose;
      var atomicPct = atomicDelta / previousClose * 100;
      var atomicDirection = directionOf(atomicDelta, 2);
      root.document.querySelectorAll(`[data-live-kr-change="${q.symbol}"]`).forEach(function(el) {
        el.textContent = ({ up: '▲ ', down: '▼ ' }[atomicDirection] || '')
          + Math.abs(atomicDelta).toLocaleString('ko-KR', { maximumFractionDigits: 2 })
          + ' (' + signedText(atomicPct, 2, '%') + ')';
        el.style.color = directionColor(atomicDelta, 2); var _krIdxCard = el.closest && el.closest('.kr-idx-card'); if (_krIdxCard) { _krIdxCard.classList.toggle('up', atomicDirection === 'up'); _krIdxCard.classList.toggle('down', atomicDirection === 'down'); } // Card direction follows the live delta, never static markup
        el.setAttribute('data-source-kind', 'live');
        el.setAttribute('data-operational-use', 'decision');
        el.setAttribute('data-source-label', q._source || 'live:yahoo');
        el.setAttribute('data-source-ts', String(now));
      });
    }
    // The fenced after-hours hero fallback (#ticker-hero-ext) was deleted; entity.js renders it on every mount.
    // 시장 지수 — RTH 외 시간에 "종가" 라벨 + 선물 참고 표시
    var _INDEX_FUTURES_MAP = {'^GSPC':'ES=F', '^NDX':'NQ=F', '^DJI':'YM=F'};
    var _futSym = _INDEX_FUTURES_MAP[q.symbol];
    if (_futSym) {
      // Installed by src/app/market-session-globals.js; if the module graph failed to load, the phase is unknown and
      // the quote update still completes.
      var _usS2 = (typeof root._getUsSession === 'function') ? root._getUsSession() : 'unknown';
      if (_usS2 !== 'open') {
        // 지수는 종가 그대로 표시 (이미 위에서 regularMarketPrice로 설정됨) + "종가" 라벨
        root.document.querySelectorAll(`[data-live-price="${q.symbol}"]`).forEach(el => {
          el.title = '종가 기준 — 정규장 마감가';
        });
        // 선물 시세를 참고 정보로 표시 (data-idx-futures 영역)
        var _futD = (root._liveData || {})[_futSym];
        if (_futD && _futD.price) {
          root.document.querySelectorAll(`[data-idx-futures="${q.symbol}"]`).forEach(el => {
            var fPct = _futD.pct != null ? _futD.pct : 0;
            var fDirection = directionOf(fPct, 2);
            var sessLabel = _usS2 === 'pre' ? '프리' : _usS2 === 'after' ? '애프터' : '시간외';
            el.innerHTML = '<span class="idx-futures-label">선물(' + sessLabel + ')</span> ' +
              '<span class="idx-futures-quote' + (fDirection ? ' is-' + fDirection : '') + '">' +
              _futD.price.toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2}) +
              ' (' + signedText(fPct, 2, '%') + ')</span>';
            el.style.display = '';
          });
        }
      } else {
        // 정규장 중이면 선물 참고 숨김
        root.document.querySelectorAll(`[data-idx-futures="${q.symbol}"]`).forEach(el => {
          el.style.display = 'none';
        });
      }
    }
    // HOME 스냅샷 카드 테두리 색 업데이트

    // HY OAS has its own FRED producer; HYG ETF prices are not a credit spread.
    const snapMap = { '^GSPC':'snap-gspc', '^IXIC':'snap-ixic', 'CL=F':'snap-oil', 'GC=F':'snap-gold', 'BTC-USD':'snap-btc' };
    const cardId = snapMap[q.symbol];
    if (cardId) {
      const card = root.document.getElementById(cardId);
      if (card) card.style.borderLeftColor = pct >= 0 ? 'var(--color-data-up)' : 'var(--color-data-down)';
    }
  }

  function paintQuoteBatch(batch) {
    const atomicQuotes = batch.atomicQuotes;
    // VIX 별도 처리 — v45.6: _liveData/DATA_SNAPSHOT 폴백 추가
    var vixQ = atomicQuotes.find(q => q.symbol === '^VIX');
    if (!vixQ) {
      var _vld = (root._liveData || {})['^VIX'];
      if (_vld && _vld.price > 0) vixQ = { symbol: '^VIX', regularMarketPrice: _vld.price };
      else if (root.DATA_SNAPSHOT && root.DATA_SNAPSHOT.vix > 0) vixQ = { symbol: '^VIX', regularMarketPrice: root.DATA_SNAPSHOT.vix };
    }
    if (vixQ) {
      let vp = Number(vixQ.regularMarketPrice);
      if (!Number.isFinite(vp)) vp = Number(root.DATA_SNAPSHOT && root.DATA_SNAPSHOT.vix);
      var _vixLiveValue = (Number.isFinite(vp) && vp > 0) ? vp : null;
      // Retired VIX DOM writers (snap-vix*, vol-regime-*, vix-pct-cell, vix-pct-table-cell, .options-vix-pct-label) removed — no such nodes remain.
      // Without a live quote the header showed 'VIX —' although the last close is in the daily history; show that close, labelled.
      _aioUpdateVixBadge(_vixLiveValue);
    }

    // per-symbol 반영 뒤의 두 번째 전체 price/chg rewrite를 제거한다.
    // data-live-field와 기존 sink 보정은 아래 canonical applyLiveDataToDom 1회가 담당한다.
    try {
      if (root.AIO && typeof root.AIO.applyLiveDataToDom === 'function') {
        root.AIO.applyLiveDataToDom({ reason: 'applyLiveQuotes', force: true });
      }
    } catch(_liveDomBindErr) {}
  }

  function repaintDataSnapshot() {
    // DATA_SNAPSHOT 일괄 갱신 후 스냅샷 seed·경과 경고·홈 VIX 셀을 다시 그린다.
    try {
      if (typeof root.applyDataSnapshot === 'function') root.applyDataSnapshot(root.DATA_SNAPSHOT);
    } catch(_snapRefreshErr) {}
  }

  return {
    applyLiveDataToDom, verifyPageLiveDataBinding, verifyCritical10LiveBindings, repairPageLiveDataBinding,
    paintQuote, paintQuoteBatch, repaintDataSnapshot,
    _aioLiveNum, _aioFormatLivePrice, _aioIsNativeMacroElement, _aioIsNativeFxbondElement, _aioUpdateVixBadge, _aioLiveVixValue
  };
}

// The window names the classic scripts and the name-based readers call: applyFredToUI and _aioLoadHistory
// (js/aio-data.js), src/ui/pages/market.js (_aioFormatLivePrice), the QA audits and in-page tests.
export function installLiveQuoteSinks(root = globalThis) {
  const sinks = createLiveQuoteSinks(root);
  root.AIO = root.AIO || {};
  root.AIO.applyLiveDataToDom = sinks.applyLiveDataToDom;
  root.AIO.verifyPageLiveDataBinding = sinks.verifyPageLiveDataBinding;
  root.AIO.verifyCritical10LiveBindings = sinks.verifyCritical10LiveBindings;
  root.AIO.repairPageLiveDataBinding = sinks.repairPageLiveDataBinding;
  root._aioLiveNum = sinks._aioLiveNum;
  root._aioFormatLivePrice = sinks._aioFormatLivePrice;
  root._aioIsNativeMacroElement = sinks._aioIsNativeMacroElement;
  root._aioIsNativeFxbondElement = sinks._aioIsNativeFxbondElement;
  root._aioUpdateVixBadge = sinks._aioUpdateVixBadge;
  root._aioLiveVixValue = sinks._aioLiveVixValue;
  return sinks;
}
