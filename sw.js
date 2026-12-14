// AIO Screener Service Worker — offline-first v48.27 (P3-4 1단계)
// 전략: shell (index.html/version.json/js)은 Network-First(HTTP 재검증), 이번 버전 ?v= 클래식 스크립트와 내용 해시 이름(src/chunks/*-HASH.js·.css)은 Cache-First(P1755), API는 Network-First + 캐시 폴백
// 제약: GitHub Pages HTTPS + 정적 호스팅 (POST 캐싱 불가, CORS 프록시는 제3자 도메인)
// v48.27 (QA-3): SW_VERSION을 APP_VERSION과 동기화 — activate 시 신규 캐시로 전환 (R1 7번째 동기화 지점)

// R1: keep SW_VERSION in sync with APP_VERSION/version.json for reliable cache rotation.
// v48.80/P150: operational hardening adds an explicit build marker and health message.
const SW_VERSION = 'v61.06';
const SW_BUILD = '2026-12-13T20:16:00+09:00';
// v57.54 review: code can ship without a version bump (post-deploy fixes), so the cache-first shell is also keyed
// on the shipped code. pages-deploy.yml replaces 'local' with a hash of the staged index.html + js/ + src/; a data-only
// deploy keeps the same hash (no cache churn), a code change renames SHELL_CACHE and the old one is deleted on activate.
const SW_CODE_HASH = 'local';
// Filled from the actual staged bundle. The unbundled development shell has no published offline boot contract.
const OFFLINE_BOOT = null;
const OFFLINE_ASSET_PARAM = 'aio-offline-shell';
const SHELL_CACHE = 'aio-shell-' + SW_VERSION + '-' + SW_CODE_HASH;
const DATA_CACHE  = 'aio-data-'  + SW_VERSION;
// v59.80 (hosting review 2026-11-08): esbuild names each split chunk by its content hash (src/chunks/<name>-<HASH>.js,
// pages-bundle-config chunkNames), so a chunk URL never changes content. GitHub Pages sets every file's ETag from the
// deploy time, so the network-first path below re-downloaded every unchanged chunk after each of the day's ~30 data
// deploys. Chunks are served cache-first from one cache that outlives versions; activation prunes it (pruneChunkCache).
// The deploy also ships the bundled stylesheet there under its content hash (src/chunks/responsive-<HASH>.css, written
// by build-pages-bundle.mjs), so it rides the same rule.
const CHUNK_CACHE = 'aio-chunks';
const CHUNK_CACHE_MAX = 600;
const HASHED_CHUNK_RE = /\/src\/chunks\/[^/?#]+-[A-Z0-9]{8}\.(?:js|css)$/;

// Installation is bounded. The initial online visit can finish downloading classic scripts, CSS and
// split modules before the worker takes control. CacheStorage warms on controlled requests.
const CRITICAL_SHELL_ASSETS = [
  './',
  './index.html',
  './offline.html',
  './version.json',
  './public-config.json',
  './src/ui/actions/entry.js',
  './src/app/bootstrap.js'
];
const RUNTIME_SHELL_PATH_RE = /\/(?:js|src)\//;
// P1755: index.html requests classic scripts as `./js/<name>.js?v=<version without the leading v>`.
const SHELL_ASSET_VERSION = SW_VERSION.replace(/^v/, '');
function isVersionedShellUrl(reqUrl) {
  return /\.js$/.test(reqUrl.pathname) && reqUrl.searchParams.get('v') === SHELL_ASSET_VERSION;
}

async function hasExpectedBytes(response, sha256) {
  if (!response?.ok) return false;
  const digest = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('') === sha256;
}

function bindCachedBootAssets(html) {
  // Only the generated boot tags are rewritten. Inline scripts keep their original CSP hashes.
  return html.replace(/<(?:script|link)\b[^>]*>/g, (tag) => tag.replace(/\b(src|href)="((?:\.\/)?[^"]+)"/g, (attribute, name, url) => {
    const path = url.replace(/^\.\//, '');
    if (!Object.hasOwn(OFFLINE_BOOT.shell, path)) return attribute;
    return `${name}="${url}${url.includes('?') ? '&' : '?'}${OFFLINE_ASSET_PARAM}=${SHELL_CACHE}"`;
  }));
}

async function readBoundBootAsset(url, scopeUrl) {
  if (url.searchParams.get(OFFLINE_ASSET_PARAM) === SHELL_CACHE && OFFLINE_BOOT) {
    url.searchParams.delete(OFFLINE_ASSET_PARAM);
    const path = url.pathname.slice(scopeUrl.pathname.length) + url.search;
    if (Object.hasOwn(OFFLINE_BOOT.shell, path)) {
      try {
        const shell = await caches.open(SHELL_CACHE);
        const response = await shell.match(url);
        if (response && await hasExpectedBytes(response.clone(), OFFLINE_BOOT.shell[path])) return response;
      } catch (_) { /* unavailable cache */ }
    }
  }
  return new Response('Offline shell asset unavailable', { status: 503 });
}

async function recoverAppDocument(request, scopeUrl) {
  const shell = await caches.open(SHELL_CACHE).catch(() => null);
  if (shell && OFFLINE_BOOT) {
    try {
      // Both navigation aliases and query variants share the same staged document.
      const document = await shell.match(request) || await shell.match(new URL('./index.html', scopeUrl));
      if (document && await hasExpectedBytes(document.clone(), OFFLINE_BOOT.document)) {
        const chunks = await caches.open(CHUNK_CACHE);
        const ready = await Promise.all([
          ...Object.entries(OFFLINE_BOOT.shell).map(async ([path, hash]) => hasExpectedBytes(await shell.match(new URL(path, scopeUrl)), hash)),
          ...OFFLINE_BOOT.chunks.map(async (path) => Boolean((await chunks.match(new URL(path, scopeUrl)))?.ok))
        ]);
        if (ready.every(Boolean)) return new Response(bindCachedBootAssets(await document.text()), {
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
        });
      }
    } catch (_) { /* unavailable cache: serve recovery */ }
  }
  const recovery = await shell?.match(new URL('./offline.html', scopeUrl)).catch(() => null);
  return new Response(recovery?.body || '연결을 확인한 뒤 이 페이지를 다시 불러와 주세요.', {
    status: 503,
    headers: { 'Content-Type': recovery ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}



// API/데이터 URL 패턴 — Network-First + 캐시 폴백
// P1112: `market-snapshot-status.json`과 `operations-status.json`은 클라이언트가
// 한 번도 fetch하지 않는데 이 목록에만 있었다(캐시는 채워지지 않는다). 소비자가
// 없는 항목은 캐시 구성을 거짓으로 설명하므로 제거했다.
// P1173 (06 O03): 실제로 읽는 `data.json`·`history.json`·`screener.json`·
// `screener-universe.json`·`model-validation-status.json`·`telegram-digest.json`은
// 아래 CORE_DATA_URL_PATTERNS로 옮겨 같은 network-first + 나이 판정 경로를 쓰되,
// 모델 입력이므로 TTL을 시세와 구분한다(별도 상수).
const DATA_URL_PATTERNS = [
  /\/public-data\/(?:market-snapshot|reconciliation-status)\.json(?:\?|$)/,
  /\/public-data\/sec-fundamentals-summary\.json(?:\?|$)/,
  /api\.coingecko\.com/,                  // CoinGecko (direct simple/price)
  // P1142/P1112 class: a pattern no cacheable request matches describes a cache that never fills. v60.43 removed the
  // Yahoo, FRED, CBOE, Finnhub, Alpha Vantage, FMP and CORS-proxy patterns: the browser calls those hosts only through
  // a relay whose URL carries `url=`, which isSensitiveUrl never caches, or not at all.
  /data\.sec\.gov/,                       // SEC EDGAR
  /rsshub\.app/,                          // RSSHub 텔레그램
];

// P1173 (06 O03 / W06-C): 소비자가 실제로 읽는 핵심 데이터 artifact는 이 목록 밖이라 오프라인 폴백이
// 없었다(마지막 캐시를 되돌려 줄 경로가 아예 없고, 네트워크 실패는 그대로 실패였다). 다른 데이터와
// 같은 network-first + 나이 판정 경로에 넣되, 모델 입력이 섞이므로 일반 시세(15분)와 TTL을 구분한다.
// 캐시된 응답은 x-cache-time/x-cache-ttl을 달고 나가므로 화면은 "현재"가 아니라 수신 시각을 보여줄 수
// 있다 — 서로 다른 세대의 artifact가 하나의 "현재" 결과로 합쳐지지 않게 하는 최소 조건이다.
const CORE_DATA_URL_PATTERNS = [
  /\/public-data\/data\.json(?:\?|$)/,
  /\/public-data\/history\.json(?:\?|$)/,
  /\/public-data\/screener\.json(?:\?|$)/,
  /\/public-data\/screener-universe\.json(?:\?|$)/,
  /\/public-data\/model-validation-status\.json(?:\?|$)/,
  /\/public-data\/telegram-digest\.json(?:\?|$)/
];

// 교육·원문 reference artifact — 네트워크 성공 후 오프라인에서도 마지막
// 검증 원장을 유지하되, 현재 가격·뉴스 TTL과 섞지 않는다.
const REFERENCE_URL_PATTERNS = [
  /\/public-data\/(?:objects\/masters\/[a-f0-9]{64}|atlas\/current-evidence-ledger|masters\/(?:holdings-summary|ticker-index-reference|history\/managers\/[^/]+)|principles\/lesson-library|atlas\/foundation-lessons|knowledge\/(?:articles(?:\/(?:principles|atlas-foundations)\/[^/]+)?|status-summary|learning-graph|coverage-matrix|research-dossiers))\.json(?:\?|$)/
];

// 민감 URL 패턴 — API 키/토큰/중첩 proxy URL 포함 시 캐시 금지
const SENSITIVE_QUERY_RE = /[?&](apikey|api_key|token|access_token|client_secret|url)=/i;
function isSensitiveUrl(u) { return SENSITIVE_QUERY_RE.test(u); }

// DATA_CACHE TTL 상수 (초)
const DATA_CACHE_TTL = 900;   // 시세/API: 15분
const NEWS_CACHE_TTL = 1800;  // 뉴스/RSS: 30분
const REFERENCE_CACHE_TTL = 86400; // 지식·원문 reference artifact: 24시간
const CORE_DATA_CACHE_TTL = 3600;  // 핵심 데이터 artifact: 1시간(모델 입력이므로 시세보다 길다)

// DATA_CACHE 정리. An entry is deleted only past the age the offline read path still serves it (entryMaxAgeMs):
// deleting at 1x TTL threw away the copy the 4x offline window exists to serve.
async function purgeExpiredData(cache) {
  try {
    var keys = await cache.keys();
    var now = Date.now();
    for (var i = 0; i < keys.length; i++) {
      var res = await cache.match(keys[i]);
      if (!res) continue;
      var t   = parseInt(res.headers.get('x-cache-time') || '0');
      var ttl = parseInt(res.headers.get('x-cache-ttl')  || String(DATA_CACHE_TTL));
      var isReference = REFERENCE_URL_PATTERNS.some(function(re) { return re.test(keys[i].url); });
      if (t > 0 && now - t > entryMaxAgeMs(ttl, isReference)) cache.delete(keys[i]);
    }
  } catch(e) {}
}

// v57.61 (perf): purge walks every key with a sequential match, so it runs at most once per 10 minutes
// per worker lifetime instead of after every data write.
const PURGE_INTERVAL_MS = 10 * 60 * 1000;
var lastPurgeAt = 0;
function maybePurgeExpiredData(cache) {
  var now = Date.now();
  if (now - lastPurgeAt < PURGE_INTERVAL_MS) return;
  lastPurgeAt = now;
  purgeExpiredData(cache);
}

// v57.61 (perf): an unchanged 200 (same ETag, or same Last-Modified when no ETag) need not be copied into
// DATA_CACHE again while the cached copy is younger than half its TTL; the age bound still refreshes it.
function sameValidator(prev, resp) {
  var etagA = prev.headers.get('etag'), etagB = resp.headers.get('etag');
  if (etagA || etagB) return !!etagA && etagA === etagB;
  var lmA = prev.headers.get('last-modified'), lmB = resp.headers.get('last-modified');
  return !!lmA && lmA === lmB;
}

// Two requests for one artifact can answer out of order. A response is older than the stored copy when a request that
// left after it already wrote (x-cache-requested), or when both carry Last-Modified and its date is earlier; it is
// then not written over the newer copy.
function olderThanStored(prev, resp, requestedAt) {
  if (!prev) return false;
  var prevRequested = parseInt(prev.headers.get('x-cache-requested') || '0', 10);
  if (prevRequested > 0 && prevRequested > requestedAt) return true;
  var lmPrev = Date.parse(prev.headers.get('last-modified') || ''), lmResp = Date.parse(resp.headers.get('last-modified') || '');
  return Number.isFinite(lmPrev) && Number.isFinite(lmResp) && lmResp < lmPrev;
}

// 읽기 경로의 최대 허용 나이. TTL은 쓰기 시점 정리에만 쓰였고, 폴백 읽기는
// `caches.match` 결과를 나이와 무관하게 그대로 반환했다 — 오프라인이거나
// 네트워크 실패가 반복되면 임의로 오래된 시세가 "현재 값"으로 무기한 표시될
// 수 있었다. 삭제만으로는 부족하므로(오프라인에서는 재확인 경로가 없다)
// 읽을 때 나이를 판정하고, 초과분은 현재 데이터로 서빙하지 않는다.
const STALE_MAX_AGE_MULTIPLIER = 4;                  // data/news: TTL의 4배까지
const REFERENCE_MAX_AGE_MS = 7 * 24 * 3600 * 1000;   // reference: 최대 7일

function offlineResponse() {
  return new Response(JSON.stringify({
    _offline: true,
    _sw_version: SW_VERSION,
    _message: 'Offline and no cached data available'
  }), {
    status: 503,
    statusText: 'Service Unavailable (offline)',
    headers: { 'Content-Type': 'application/json' }
  });
}

function staleResponse(ageMs, maxAgeMs) {
  return new Response(JSON.stringify({
    _offline: true,
    _stale: true,
    _sw_version: SW_VERSION,
    _cache_age_seconds: Math.round(ageMs / 1000),
    _cache_max_age_seconds: Math.round(maxAgeMs / 1000),
    _message: 'Cached copy exceeded its maximum age and is not served as current data'
  }), {
    status: 503,
    statusText: 'Service Unavailable (stale cache)',
    headers: { 'Content-Type': 'application/json' }
  });
}

// The one age limit of a data-cache entry, shared by the offline read path and the purge.
function entryMaxAgeMs(ttlSeconds, isReference) {
  return isReference
    ? Math.max(REFERENCE_MAX_AGE_MS, ttlSeconds * 1000)
    : ttlSeconds * 1000 * STALE_MAX_AGE_MULTIPLIER;
}

// 나이는 x-cache-time/ttl로 판정한다. 헤더가 없는 항목은 나이를 알 수 없으므로 현재 값으로 쓰지 않는다(stale).
// P1410: `?t=` is a client-clock cache-buster (data.json per minute, history.json per hour), not a
// revision. Keying the data cache by the full URL missed the previous minute's copy when offline and
// added one entry per minute. Same-origin artifacts are stored and looked up without it. A core artifact is one file
// whatever its query (history.json is asked with `?g=<minute>`, 4.4 MB a copy), so it is keyed by its path alone.
function dataCacheKey(request) {
  try {
    var u = new URL(request.url);
    if (u.origin !== self.location.origin || !u.search) return request;
    if (CORE_DATA_URL_PATTERNS.some(function(re) { return re.test(u.origin + u.pathname); })) u.search = '';
    else if (u.searchParams.has('t')) u.searchParams.delete('t');
    else return request;
    return new Request(u.toString(), { method: 'GET' });
  } catch (e) { return request; }
}

async function cachedWithinMaxAge(request, isReference) {
  const cached = await caches.match(dataCacheKey(request));
  if (!cached) return { cached: null };
  const cachedAt = parseInt(cached.headers.get('x-cache-time') || '0', 10);
  const ttlSeconds = parseInt(cached.headers.get('x-cache-ttl') || '0', 10);
  // An entry whose age cannot be told (written before the age headers, or by another writer) is not served as current:
  // without this it was served forever.
  if (!cachedAt || !ttlSeconds) return { cached, stale: true, ageMs: 0, maxAgeMs: 0 };
  const ageMs = Date.now() - cachedAt;
  const maxAgeMs = entryMaxAgeMs(ttlSeconds, isReference);
  return { cached, stale: ageMs > maxAgeMs, ageMs, maxAgeMs };
}

// RSS 뉴스 피드 URL 패턴 (별도 — 짧은 TTL)
const NEWS_URL_PATTERNS = [
  /\/rss|\/feed|\.xml|\.rss/i,
  /reuters\.com|cnbc\.com|bloomberg\.com|wsj\.com/,
  /washingtonpost\.com|nytimes\.com|ft\.com/,
  /techcrunch\.com|theverge\.com|arstechnica\.com/,
  /digitimes\.com|trendforce\.com/
];

self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(function(cache) {
      // A missing critical asset invalidates the install. Partial shell versions
      // must never become active under a successful service-worker revision.
      return cache.addAll(CRITICAL_SHELL_ASSETS);
    }).then(function() { self.skipWaiting(); })
  );
});

self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(keys.map(function(k) {
        // 이전 버전 캐시 삭제 — 새 버전 활성화 시 자동 정리
        // v58.63 (architecture audit C09): CacheStorage is shared by every app on this origin (github.io serves other
        // repositories' pages here), so only this app's own older caches (aio-shell-* / aio-data-*) are removed.
        if (/^aio-(?:shell|data)-/.test(k) && k !== SHELL_CACHE && k !== DATA_CACHE) {
          return caches.delete(k);
        }
      }));
    }).then(function() { return self.clients.claim(); })
      .then(pruneChunkCache)
  );
});

// Activation keeps the chunks this build names (its offline boot set and, from the deployment manifest, every lazy
// screen chunk) and deletes the earlier builds' ones. Without the manifest (offline at activation) only earlier
// stylesheets (~650 KB each) go, then the oldest entries past CHUNK_CACHE_MAX; this build's boot chunks never do.
function pruneChunkCache() {
  var scope = self.registration.scope;
  var manifest = fetch(new URL('./deployment.json', scope).href, { cache: 'no-store' })
    .then(function(r) { return r.ok ? r.json() : null; }).catch(function() { return null; });
  return Promise.all([caches.open(CHUNK_CACHE), manifest]).then(function(pair) {
    var c = pair[0];
    var files = pair[1] && pair[1].bundle && pair[1].bundle.files;
    var boot = OFFLINE_BOOT ? OFFLINE_BOOT.chunks : [];
    return c.keys().then(function(entries) {
      var rel = function(req) { return new URL(req.url).pathname.slice(new URL(scope).pathname.length); };
      var drop = entries.filter(function(req) {
        var path = rel(req);
        if (boot.indexOf(path) >= 0) return false;
        return files ? !Object.prototype.hasOwnProperty.call(files, path) : (OFFLINE_BOOT && /\.css$/.test(path));
      });
      var excess = entries.length - drop.length - CHUNK_CACHE_MAX;
      entries.forEach(function(req) {
        if (excess > 0 && drop.indexOf(req) < 0 && boot.indexOf(rel(req)) < 0) { drop.push(req); excess -= 1; }
      });
      return Promise.all(drop.map(function(req) { return c.delete(req); }));
    });
  }).catch(function() {});
}

self.addEventListener('fetch', function(event) {
  const request = event.request;
  const url = request.url;

  // GET만 캐싱 (POST/PUT 등은 패스스루)
  if (request.method !== 'GET') {
    event.respondWith(fetch(request));
    return;
  }

  // chrome-extension://, data:, blob: 등 스킴 제외
  if (!url.startsWith('http')) {
    event.respondWith(fetch(request));
    return;
  }

  // 1) 앱 셸 — Network-First (응답 후 캐시 갱신, 오프라인 시 캐시 폴백)
  const reqUrl = new URL(url);
  const scopeUrl = new URL(self.registration.scope);
  if (reqUrl.origin === scopeUrl.origin && reqUrl.pathname.startsWith(scopeUrl.pathname)
      && RUNTIME_SHELL_PATH_RE.test(reqUrl.pathname) && reqUrl.searchParams.has(OFFLINE_ASSET_PARAM)) {
    event.respondWith(readBoundBootAsset(reqUrl, scopeUrl));
    return;
  }
  const isCriticalShell = CRITICAL_SHELL_ASSETS.some(function(asset) {
    const rel = asset.replace(/^\.\//, '');
    if (!rel) {
      return reqUrl.origin === scopeUrl.origin &&
        (reqUrl.pathname === scopeUrl.pathname || reqUrl.pathname === scopeUrl.pathname.replace(/\/$/, ''));
    }
    return reqUrl.origin === scopeUrl.origin && reqUrl.pathname.endsWith('/' + rel);
  });
  const isRuntimeShell = reqUrl.origin === scopeUrl.origin && RUNTIME_SHELL_PATH_RE.test(reqUrl.pathname);
  const isShell = isCriticalShell || isRuntimeShell;
  const isAppDocument = request.mode === 'navigate' && reqUrl.origin === scopeUrl.origin
    && [scopeUrl.pathname, scopeUrl.pathname.replace(/\/$/, ''), new URL('./index.html', scopeUrl).pathname].includes(reqUrl.pathname);
  // P1755: a classic script whose ?v= names THIS worker's version is immutable for this release
  // (R1 bump-version rewrites both together), so it is served cache-first from this version's
  // SHELL_CACHE. A version bump renames SHELL_CACHE (old caches are deleted on activate), and a URL
  // carrying any other ?v= falls through to the network-first path, so a stale version is never
  // served cache-first. Everything else in the shell (index.html, version.json, unversioned src/
  // modules) stays network-first but revalidates with the HTTP cache (ETag/304) instead of
  // re-downloading every byte ('no-store'); the offline cache fallback is unchanged.
  if (reqUrl.origin === scopeUrl.origin && !reqUrl.search && HASHED_CHUNK_RE.test(reqUrl.pathname)) {
    event.respondWith(
      caches.open(CHUNK_CACHE).then(function(c) {
        return c.match(request).then(function(hit) {
          if (hit) return hit;
          return fetch(request).then(function(resp) {
            if (resp && resp.ok && resp.status === 200) {
              var copy = resp.clone();
              event.waitUntil(c.put(request, copy).catch(function() {}));
            }
            return resp;
          });
        });
      }).catch(function() { return fetch(request); })
    );
    return;
  }
  const isVersionedShell = isShell && isVersionedShellUrl(reqUrl) && !isSensitiveUrl(url);
  if (isVersionedShell) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(function(c) {
        return c.match(request).then(function(hit) {
          if (hit) return hit;
          // Fill from a revalidated response, not the HTTP cache's copy from before this deploy.
          return fetch(request, { cache: 'no-cache' }).then(function(resp) {
            if (resp && resp.ok && resp.status === 200) {
              var copy = resp.clone();
              event.waitUntil(c.put(request, copy).catch(function() {}));
            }
            return resp;
          });
        });
      }).catch(function() {
        return caches.match(request).then(function(cached) {
          return cached || new Response('Offline shell asset unavailable', { status: 503, statusText: 'Service Unavailable' });
        });
      })
    );
    return;
  }
  if (isShell) {
    event.respondWith(
      fetch(request, { cache: 'no-cache' }).then(function(resp) {
        // 데이터 경로와 같은 민감 URL 제외를 적용한다. 이 경로는 셸 판정이 pathname만 보므로
        // `./js/aio-core.js?token=…` 같은 same-origin 요청이 그대로 SHELL_CACHE에 저장됐다 —
        // 두 c.put 경로가 서로 다른 규칙을 쓰던 비대칭이다.
        if (resp && resp.ok && !isSensitiveUrl(url)) {
          var clone = resp.clone();
          event.waitUntil(caches.open(SHELL_CACHE).then(function(c) { return c.put(request, clone); }).catch(function() {}));
        }
        // v58.82: a reachable origin answering 5xx (a Pages/CDN outage page) is as unusable as no network — the cached
        // copy is used when there is one, otherwise the error passes through.
        if (resp && resp.status >= 500) return isAppDocument
          ? recoverAppDocument(request, scopeUrl)
          : caches.match(request).then(function(cached) { return cached || resp; });
        return resp;
      }).catch(function() {
        if (isAppDocument) return recoverAppDocument(request, scopeUrl);
        return caches.match(request).then(function(cached) {
          return cached || new Response('Offline shell asset unavailable', { status: 503, statusText: 'Service Unavailable' });
        });
      })
    );
    return;
  }
  // 2) 데이터/API — Network-First + 캐시 폴백 (offline 시 마지막 캐시 응답)
  const isData = DATA_URL_PATTERNS.some(function(re) { return re.test(url); });
  const isNews = NEWS_URL_PATTERNS.some(function(re) { return re.test(url); });
  const isReference = REFERENCE_URL_PATTERNS.some(function(re) { return re.test(url); });
  const isCoreData = CORE_DATA_URL_PATTERNS.some(function(re) { return re.test(url); });
  if (isData || isNews || isReference || isCoreData) {
    // When this request left: a response that arrives after a later request's copy was stored is the older one.
    var requestedAt = Date.now();
    event.respondWith(
      fetch(request).then(function(resp) {
        // A withdrawn artifact (410, 451) drops the stored copy, so a later offline read does not serve the old 200 as
        // if it were still published. A 404 keeps the copy: a static host answers 404 for a moment while a deploy
        // switches, and dropping the last good copy then leaves an offline screen empty.
        if (resp && (resp.status === 410 || resp.status === 451)) {
          var goneKey = dataCacheKey(request);
          event.waitUntil(caches.open(DATA_CACHE).then(function(c) {
            return c.match(goneKey).then(function(prev) {
              if (!olderThanStored(prev, resp, requestedAt)) return c.delete(goneKey);
            });
          }).catch(function() {}));
          return resp;
        }
        if (resp && resp.ok && resp.status === 200 && !isSensitiveUrl(url)) {
          var ttl = isReference ? REFERENCE_CACHE_TTL : isCoreData ? CORE_DATA_CACHE_TTL : isNews ? NEWS_CACHE_TTL : DATA_CACHE_TTL;
          var now = String(Date.now());
          // TTL 헤더를 주입한 래핑 응답 저장 (body 복사 필요). P1410: the write is tied to the event's
          // lifetime (waitUntil) so the worker is not stopped before the copy lands.
          var copy = resp.clone(); // cloned before the page consumes the body
          var key = dataCacheKey(request);
          event.waitUntil(caches.open(DATA_CACHE).then(function(c) {
            return c.match(key).then(function(prev) {
              var prevAt = prev ? parseInt(prev.headers.get('x-cache-time') || '0', 10) : 0;
              if ((prev && prevAt > 0 && Date.now() - prevAt < ttl * 500 && sameValidator(prev, resp)) || olderThanStored(prev, resp, requestedAt)) {
                if (copy.body && copy.body.cancel) copy.body.cancel().catch(function() {});
                return;
              }
              return copy.arrayBuffer().then(function(body) {
                var headers = new Headers(resp.headers);
                headers.set('x-cache-time', now);
                headers.set('x-cache-ttl', String(ttl));
                headers.set('x-cache-requested', String(requestedAt));
                var wrapped = new Response(body, { status: resp.status, statusText: resp.statusText, headers: headers });
                return c.put(key, wrapped).then(function() {
                  maybePurgeExpiredData(c); // TTL 만료 항목 비동기 정리 (v57.61: 10분 간격)
                  return c.keys().then(function(keys) {
                    if (keys.length > 500) return c.delete(keys[0]); // FIFO 폴백
                  });
                });
              });
            });
          }).catch(function() {}));
        }
        // v58.82: a 5xx answer falls back like a network failure, but only to a copy inside its maximum age.
        if (resp && resp.status >= 500) {
          return cachedWithinMaxAge(request, isReference).then(function(entry) {
            return entry.cached && !entry.stale ? entry.cached : resp;
          });
        }
        return resp;
      }).catch(function() {
        // offline or 네트워크 실패 → 캐시 폴백.
        // 최대 허용 나이를 넘긴 캐시는 "현재 값"으로 반환하지 않는다.
        return cachedWithinMaxAge(request, isReference).then(function(entry) {
          if (!entry.cached) return offlineResponse();
          if (entry.stale) return staleResponse(entry.ageMs, entry.maxAgeMs);
          return entry.cached;
        });
      })
    );
    return;
  }

  // 3) 기타 — 일반 fetch (SW 개입 최소화)
  event.respondWith(fetch(request).catch(function() {
    return caches.match(request);
  }));
});

// 메시지 채널 — 클라이언트가 SW 제어 가능 (예: 캐시 수동 초기화)
self.addEventListener('message', function(event) {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (event.data.type === 'CLEAR_DATA_CACHE') {
    caches.delete(DATA_CACHE).then(function() {
      event.ports[0] && event.ports[0].postMessage({ ok: true });
    });
  } else if (event.data.type === 'GET_VERSION') {
    event.ports[0] && event.ports[0].postMessage({ version: SW_VERSION });
  } else if (event.data.type === 'GET_HEALTH') {
    caches.keys().then(function(keys) {
      event.ports[0] && event.ports[0].postMessage({
        version: SW_VERSION,
        build: SW_BUILD,
        shellCache: SHELL_CACHE,
        dataCache: DATA_CACHE,
        cacheNames: keys
      });
    }).catch(function(e) {
      event.ports[0] && event.ports[0].postMessage({
        version: SW_VERSION,
        build: SW_BUILD,
        error: e && e.message || String(e)
      });
    });
  }
});


