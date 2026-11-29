// Daily call limits for the free provider tiers. The counter itself is js/aio-core.js window.AIO.tryAcquireAIQuota
// (localStorage aio_quota_{provider}, reset each UTC day, with an in-page lock); it always answers, so this module only
// names the limits, logs the skip and reads the stored count back. A local counter does not see another browser or
// application. Moved from src/ui/chat/panel.js (roadmap item 11, layer 1 채팅); window._bumpApiCounter/_isQuotaExceeded
// keep the names. Only rss2json (js/aio-data.js) still calls them.
export const QUOTA_LIMITS = {
  fmp: { daily: 250, label: 'FMP 재무제표' },
  twelveData: { daily: 800, label: 'Twelve Data 지표' },
  alphaVantage: { daily: 25, label: 'Alpha Vantage breadth' },
  newsdata: { daily: 200, label: 'NewsData.io 뉴스' },
  rss2json: { daily: 10000, label: 'rss2json' }
};

const log = (root, level, msg) => { if (typeof root._aioLog === 'function') root._aioLog(level, 'fetch', msg); };

export function bumpApiCounter(providerKey, root = globalThis) {
  try {
    const lim = QUOTA_LIMITS[providerKey];
    if (!lim || !root.AIO || typeof root.AIO.tryAcquireAIQuota !== 'function') return 0;
    const atomicQuota = root.AIO.tryAcquireAIQuota(providerKey, lim.daily);
    if (atomicQuota && !atomicQuota.allowed) log(root, 'error', `${lim.label} 일일 한도 도달 또는 quota lock — ${providerKey} 호출 스킵`);
    return atomicQuota ? atomicQuota.count : 0;
  } catch (_) { return 0; }
}

export function isQuotaExceeded(providerKey, root = globalThis) {
  try {
    const lim = QUOTA_LIMITS[providerKey];
    if (!lim) return false;
    const raw = root.localStorage.getItem(`aio_quota_${providerKey}`);
    if (!raw) return false;
    const q = JSON.parse(raw);
    const today = new Date().toISOString().slice(0, 10);
    return q.date === today && q.count >= lim.daily;
  } catch (_) { return false; }
}
