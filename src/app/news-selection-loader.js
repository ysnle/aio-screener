// The boot half of the news selection globals. Topic and headline stance stay in the boot set (the news signal in
// js/aio-core.js and the server-bundle backstop in js/aio-data.js read them as data lands); scoring, dedupe, the surface
// models and the direct Telegram collector (news-selection-entry-points.js, telegram-direct.js, with the keyword lists)
// load through AIO.loadNewsSelection. Its callers: the 뉴스 and 브리핑 page loaders (src/app/bootstrap.js), the
// browser RSS run (js/aio-data.js fetchAllNews) and the AI panel load. src/app/compatibility-globals.js installs this.
import { classifyTopic } from '../domain/news/topic.js';
import { briefingWindowKST, classifyNewsTextStance } from '../domain/news/scoring.js';

const DAY_MS = 24 * 3600000;

// The briefing cycle in the legacy _getBriefingWindowKST shape (Date anchors + policy label) for its remaining callers.
export function briefingWindowLegacyShape(now = Date.now()) {
  const { start, end } = briefingWindowKST(now);
  return {
    start,
    end,
    nextRefresh: new Date(end + DAY_MS),
    anchorDate: new Date(start),
    endAnchorDate: new Date(end),
    policy: 'kst-0800-completed-24h'
  };
}

export function installNewsSelectionLoader(window = globalThis) {
  window.AIO = window.AIO || {};
  window._getBriefingWindowKST = () => briefingWindowLegacyShape(Date.now());
  window.classifyTopic = classifyTopic;
  window.getSentimentFromText = classifyNewsTextStance;
  // One load per page; a failed load is retried by the next caller and rejects so fetchAllNews logs why it stopped.
  let loading = null;
  window.AIO.loadNewsSelection = () => (loading ||= Promise.all([import('./news-selection-entry-points.js'), import('../data/providers/telegram-direct.js')])
    .then(([selection, telegram]) => { selection.installNewsSelection(window); telegram.installTelegramCollector(window); })
    .catch((error) => { loading = null; throw error; }));
  // Automated browsers (QA gates) get it at once, as they get the AI panel, unless the gate measures a user's boot.
  if (window.navigator?.webdriver && !window.__aioUserBoot) window.AIO.loadNewsSelection().catch(() => {});
}
