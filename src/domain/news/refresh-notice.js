// When 뉴스's refresh says, as a toast, why nothing new arrived. Review 12/11 (C-10): "뉴스는 서버가 N분 전에 모은
// 최신본입니다" rose on route changes — the page-entry and critical-page refreshes force the news task too — and covered
// the index chips on a desktop and the 한국장 title on a phone. The toast answers a press of 뉴스's own 새로고침 only;
// the collection time of an automatic refresh is the text beside the 뉴스 title (news.js collectedText).

/** How long after a press of 뉴스's 새로고침 the forced refresh it started still counts as the reader's. */
export const USER_REFRESH_WINDOW_MS = 15000;

/**
 * The toast text for a forced news refresh that found the server bundle still fresh, or null for none.
 * `pressedAt`: when the reader pressed 뉴스's 새로고침 (ms, or null); `generatedAt`: the bundle's collection time.
 */
export function newsRefreshNotice({ forceRefresh = false, pressedAt = null, nowMs = Date.now(), generatedAt = null } = {}) {
  if (!forceRefresh || !Number.isFinite(pressedAt) || nowMs - pressedAt < 0 || nowMs - pressedAt > USER_REFRESH_WINDOW_MS) return null;
  const at = Date.parse(generatedAt || '');
  if (!Number.isFinite(at)) return null;
  return `뉴스는 서버가 ${Math.max(1, Math.round((nowMs - at) / 60000))}분 전에 모은 최신본입니다`;
}

/** The text beside the 뉴스 title: when the bundle on screen was collected ("12/11 21:51 수집"), '' without a time. */
export function collectedText(generatedAt, { held = false, stale = false } = {}) {
  const at = Date.parse(generatedAt || '');
  if (!Number.isFinite(at)) return '';
  const kst = new Date(at + 9 * 3600000).toISOString();
  const stamp = `${Number(kst.slice(5, 7))}/${Number(kst.slice(8, 10))} ${kst.slice(11, 16)}`;
  return held ? `갱신 보류, ${stamp} 수집` : stale ? `수집 지연, ${stamp} 수집` : `${stamp} 수집`;
}
