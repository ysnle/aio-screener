// v59.20 (roadmap 11, layer 2 quality/evidence): every writer of the two data-status surfaces moved here unchanged, so
// one module owns #data-status-panel and #snapshot-stale-warning (AG-DOM-WRITER): showDataError, the source dashboard
// (_renderApiDashboard) and the stale-source banner (_checkAllDeadBanner) and AIO.updateSnapshotStaleBanner from
// js/aio-core.js, updateDataStatusError/updateDataStatus from js/aio-data.js, and the three inline writes that stay in
// their callers as calls: the snapshot-age warning of applyDataSnapshot (_aioApplySnapshotStaleWarning), the storage
// warning at boot (_aioShowStorageBlockedWarning) and the _aioLog error-surge notice (_aioShowErrorSurge). The inline
// span styles became the .dsp-msg classes in src/ui/styles/legacy-data.css with the same values.
// src/app/compatibility-globals.js installs this before DOMContentLoaded, as the classic definitions were.
// The age at which the published data is called late. It is the data watchdog's own limit (AIO_LIVE_MAX_AGE_MIN 150 in
// .github/workflows/data-watchdog.yml), so the reader is told at the point the operator is. Measured on the 136 gaps
// between data commits of 12/06-12/10: a 75-minute limit (two missed 30-minute cycles) would have shown the notice
// 9 times, 150 minutes 3 times, the three real stoppages. The weekend news cycle (about hourly) stays inside it.
export const PUBLISHED_LATE_MINUTES = 150;

/**
 * The one staleness rule of the published data (data.json meta.generatedAt), for the page notice and the topbar badge.
 * Null when the time is unknown.
 */
export function publishedDataLag(at, now = Date.now()) {
  const atMs = Date.parse(at || '');
  if (!Number.isFinite(atMs)) return null;
  const ageMin = Math.max(0, Math.round((now - atMs) / 60000));
  return { late: ageMin > PUBLISHED_LATE_MINUTES, atMs, ageMin };
}

/** "데이터가 12/10 14:30 이후 갱신되지 않았습니다. …" in KST. Fast quotes do not refresh news, readings or history, so the notice says what stays at that time. */
export function publishedDataNoticeText(atMs) {
  const d = new Date(atMs + 9 * 3600000);
  const hm = String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
  return '데이터가 ' + (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' ' + hm + ' 이후 갱신되지 않았습니다. 뉴스·읽기·기록은 이 시각 기준입니다.';
}

export function installDataStatusSurface(window = globalThis, document = globalThis.document) {
  // ── v30.10: 글로벌 에러 표시 유틸리티 (사용자 피드백 제공) ─────────────
  // 에러 유형: 'api' | 'parse' | 'dom' | 'network'
  // 심각도: 'warn' (노란색, 자동 소멸) | 'error' (빨간색, 수동 닫기)
  window._aioErrors = window._aioErrors || {};
  function showDataError(area, msg, severity) {
    severity = severity || 'warn';
    var key = area + ':' + msg;
    if (window._aioErrors[key]) return; // 중복 표시 방지
    window._aioErrors[key] = Date.now();
    // 30초 후 자동 소멸 (warn) / 60초 (error)
    var ttl = severity === 'error' ? 60000 : 30000;
    setTimeout(function() { delete window._aioErrors[key]; }, ttl);
    // data-status-panel에 표시 (있는 경우)
    var panel = document.getElementById('data-status-panel');
    if (panel) {
      try {
        var refreshState = window.AIO && typeof window.AIO.getRefreshState === 'function' ? window.AIO.getRefreshState() : null;
        if (refreshState && refreshState.active && severity !== 'error') {
          _aioLog('warn', area, msg);
          return;
        }
      } catch(_) {}
      var icon = severity === 'error' ? '<span class="sd sd-r"></span>' : severity === 'info' ? '<span class="sd sd-g"></span>' : '<span class="sd sd-y"></span>';
      var tone = severity === 'error' ? 'error' : severity === 'info' ? 'info' : 'warn';
      panel.innerHTML = '<span class="dsp-msg dsp-msg--' + tone + '">' + icon + ' ' + escHtml(area) + ': ' + escHtml(msg) + '</span>';
      setTimeout(function() {
        if (panel.innerHTML.indexOf(msg) !== -1) {
          panel.innerHTML = '<span class="dsp-msg dsp-msg--muted">데이터 갱신 중...</span>';
        }
      }, ttl);
    }
    _aioLog('warn', area, msg);
  }

  var _lastDashRender = 0;
  function _renderApiDashboard() {
    try {
      var refreshState = window.AIO && typeof window.AIO.getRefreshState === 'function' ? window.AIO.getRefreshState() : null;
      if (refreshState && refreshState.active) return;
    } catch(_) {}
    var now = Date.now();
    if (now - _lastDashRender < 2000) return; // 2초 스로틀
    _lastDashRender = now;
    var panel = document.getElementById('data-status-panel');
    if (!panel) return;
    var dots = { ok: '<span class="sd sd-g"></span>', warn: '<span class="sd sd-y"></span>', error: '<span class="sd sd-r"></span>', unknown: '<span class="sd sd-w"></span>' };
    var parts = [];
    Object.values(window._apiHealth).forEach(function(h) {
      var elapsed = '';
      if (h.lastOk) {
        var sec = Math.round((now - h.lastOk) / 1000);
        elapsed = sec < 60 ? sec + '초' : Math.round(sec / 60) + '분';
      }
      parts.push((dots[h.status] || '<span class="sd sd-w"></span>') + ' ' + escHtml(h.label) + (elapsed ? '(' + elapsed + ')' : ''));
    });
    panel.innerHTML = parts.join(' &middot; ');
    panel.title = '데이터 소스 상태\n' + Object.values(window._apiHealth).map(function(h) {
      var dot = h.status === 'ok' ? '●' : h.status === 'warn' ? '●' : h.status === 'error' ? '●' : '○';
      return dot + ' ' + h.label + ': ' + (h.lastMsg || h.status);
    }).join('\n');
  }

  // A notice that appears after 오늘 has painted would push every block down the screen; it then sits over the
  // foot of the screen (ui-states.css [data-place="overlay"]). Decided before the first paint, or while another screen is
  // open, it takes its slot on top. The place is chosen when the notice appears and kept while it stays.
  function _showNotice(el, display) {
    if (el.style.display === 'none') {
      var painted = false;
      try { painted = performance.getEntriesByName('first-contentful-paint').length > 0 && !!el.closest('.page.active'); } catch (_) {}
      el.dataset.place = painted ? 'overlay' : 'inline';
    }
    el.style.display = display || 'block';
  }
  window.AIO.showNotice = _showNotice; // 뉴스's stale banner (js/aio-data.js) too

  function _checkAllDeadBanner() {
    // 전체 API 모니터링 (finnhub, fear-greed, exchange-rate 포함)
    var apis = Object.keys(window._apiHealth);
    var deadCount = 0, warnCount = 0, deadNames = [];
    apis.forEach(function(k) {
      var h = window._apiHealth[k];
      if (!h) return;
      if (h.status === 'error') { deadCount++; deadNames.push(h.label); }
      else if (h.status === 'warn') { warnCount++; }
    });
    var banner = document.getElementById('snapshot-stale-warning');
    if (!banner) return;
    if (deadCount >= 3) {
      var nameStr = deadNames.slice(0, 4).join(', ') + (deadNames.length > 4 ? ' 외 ' + (deadNames.length - 4) + '개' : '');
      banner.innerHTML = '다수 데이터 소스 연결 실패 (' + deadCount + '/' + apis.length + '): ' + nameStr +
        ' — 캐시 데이터 표시 중 ' +
        '<button id="btn-retry-all-apis" data-action="_retryAllFailedApis" class="lco-retry lco-retry-dead"> 수동 재연결</button>';
      _showNotice(banner);
      banner.dataset.tone = 'danger';
      banner.dataset.notice = 'sources';
    } else if (deadCount >= 1 || warnCount >= 2) {
      banner.innerHTML = '일부 데이터 소스(' + deadCount + '개 실패, ' + warnCount + '개 불안정)가 응답하지 않습니다. 해당 항목은 마지막 수신 데이터를 표시합니다.' +
        (deadCount >= 1 ? ' <button id="btn-retry-all-apis" data-action="_retryAllFailedApis" class="lco-retry lco-retry-warn"> 재연결</button>' : '');
      _showNotice(banner);
      banner.dataset.tone = 'warn';
      banner.dataset.notice = 'sources';
    } else {
      if (banner.dataset.notice === 'sources') { banner.style.display = 'none'; delete banner.dataset.notice; }
      _aioRenderStaleNotice();
    }
  }

  // The published-data notice on #snapshot-stale-warning: shown while publishedDataLag says late, whatever live quotes
  // arrive (they refresh prices only; news, readings and history stay at the published time). It takes the element over
  // from the source-failure and storage notices while late, and hides only itself when the data is current again.
  function _publishedAt() {
    var meta = window._serverDataMeta;
    if (meta && meta.generatedAt) return meta.generatedAt;
    var snap = window.DATA_SNAPSHOT || {};
    return snap._marketDataUpdated || snap._updated || null; // both are data.json meta.generatedAt (server-data-loader.js)
  }
  function _aioRenderStaleNotice() {
    var el = document.getElementById('snapshot-stale-warning');
    if (!el) return null;
    var lag = publishedDataLag(_publishedAt(), Date.now());
    if (lag && lag.late) {
      el.textContent = publishedDataNoticeText(lag.atMs);
      el.dataset.tone = 'stale';
      el.dataset.notice = 'published-lag';
      el.setAttribute('data-operational-use', 'reference-only');
      el.setAttribute('data-source-kind', 'snapshot');
      _showNotice(el);
    } else if (el.dataset.notice === 'published-lag') {
      el.style.display = 'none';
      el.textContent = '';
      delete el.dataset.notice;
    }
    return lag;
  }
  window.AIO.updateSnapshotStaleBanner = _aioRenderStaleNotice;

  function updateDataStatusError(status, msg) {
    var panel = document.getElementById('data-status-panel');
    if (!panel) return;
    panel.dataset.status = status === 'ok' || status === 'warn' || status === 'error' ? status : 'unknown';
    panel.innerHTML = (status === 'ok' ? '<span class="sd sd-g"></span>' : status === 'warn' ? '<span class="sd sd-y"></span>' : '<span class="sd sd-r"></span>') + ' ' + escHtml(msg);
  }

  function updateDataStatus() {
    try {
      if (window.AIO && typeof window.AIO.getRefreshState === 'function') {
        var refreshState = window.AIO.getRefreshState();
        if (refreshState && refreshState.active) return;
      }
    } catch(_) {}
    const el = document.getElementById('data-status-panel');
    if (!el) return;
    const now = Date.now();
    // Stale 감지 — 마지막 시세 갱신이 10분 이상 경과하면 경고
    const lastQuoteTs = window._quoteTimestamps ? Math.max(0, ...Object.values(window._quoteTimestamps)) : 0;
    const staleMin = lastQuoteTs > 0 ? Math.floor((now - lastQuoteTs) / 60000) : -1;

    // 프록시 stale 캐시 사용 중 표시
    const proxyStale = window._aioProxyStaleSince
      ? ', <span class="lda-st-stale">stale ' + (window._aioProxyStaleAgeMin || '?') + '분</span>'
      : '';

    // SW 버전 툴팁용 — 비동기 쿼리이므로 마지막으로 수신한 값 캐시
    const swVer = window._aioSWVersion || '';
    const titleExtra = swVer ? `, SW ${swVer}` : '';

    const appVer = (typeof APP_VERSION === 'string' ? APP_VERSION : (window.AIO && window.AIO.version) || '');
    const swMismatch = !!(swVer && appVer && swVer !== appVer);
    const swBadge = swMismatch
      ? ', <span class="lda-st-swbad">SW ' + escHtml(swVer) + '≠' + escHtml(appVer) + '</span>'
      : (swVer ? ', <span class="lda-st-sw">SW ' + escHtml(swVer) + '</span>' : '');
    if (swMismatch && window._aioSWMismatchLogged !== swVer + ':' + appVer) {
      window._aioSWMismatchLogged = swVer + ':' + appVer;
      if (typeof _aioLog === 'function') _aioLog('warn', 'sw', 'Service worker version mismatch: ' + swVer + ' vs app ' + appVer);
      if (typeof showDataError === 'function') showDataError('SW', 'service worker version mismatch - refresh will rotate cache', 'warn');
    }

    if (staleMin > 10) {
      el.innerHTML = `<span class="dsp-msg dsp-msg--late">시세 ${staleMin}분 전 갱신</span>${proxyStale}`;
      el.title = `마지막 시세 갱신: ${new Date(lastQuoteTs).toLocaleTimeString('ko-KR')} — ${staleMin}분 경과${titleExtra}`;
    } else if (staleMin >= 0) {
      const t = new Date(lastQuoteTs).toLocaleTimeString('ko-KR', {hour:'2-digit',minute:'2-digit'});
      el.innerHTML = `<span class="dsp-msg dsp-msg--muted">시세 ${t} 갱신</span>${proxyStale}`;
      el.title = `정상 갱신 중${titleExtra}`;
    } else {
      el.innerHTML = `<span class="dsp-msg dsp-msg--muted">데이터 갱신 중...</span>${proxyStale}`;
      el.title = `연결 중${titleExtra}`;
    }
    if (swBadge) el.innerHTML += swBadge;
  }

  // applyDataSnapshot's call: the same notice, so a producer outage of hours does not read as a normal screen.
  function _aioApplySnapshotStaleWarning() {
    _aioRenderStaleNotice();
  }

  function _aioShowStorageBlockedWarning() {
    var w = document.getElementById('snapshot-stale-warning');
    if (w) { w.textContent = '브라우저 저장이 차단되어 포트폴리오·설정이 저장되지 않습니다.'; _showNotice(w); w.dataset.notice = 'storage'; }
  }

  function _aioShowErrorSurge(sum, error, warn) {
    var panel = document.getElementById('data-status-panel');
    if (panel) {
      panel.innerHTML = '<span class="dsp-msg dsp-msg--surge">에러 급증 — 최근 1분 ' + sum + '건 (error ' + error + ', warn ' + warn + ')</span>';
    }
  }

  window.showDataError = showDataError;
  window._renderApiDashboard = _renderApiDashboard;
  window._checkAllDeadBanner = _checkAllDeadBanner;
  window.updateDataStatusError = updateDataStatusError;
  window.updateDataStatus = updateDataStatus;
  window._aioApplySnapshotStaleWarning = _aioApplySnapshotStaleWarning;
  window._aioRenderStaleNotice = _aioRenderStaleNotice;
  window._aioShowStorageBlockedWarning = _aioShowStorageBlockedWarning;
  window._aioShowErrorSurge = _aioShowErrorSurge;
  return window;
}
