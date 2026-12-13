// What the app wrote about today, as chat context. Every data refresh rebuilds a market reading and a reading per
// screen (매크로, 투자 심리, 환율·채권, 차트, 테마, 한국, 뉴스), each checked against the day's figures before it is
// published. The screens show them; the chat did not receive them, so an answer about today could tell a different
// story from the page beside it. The market reading joins every turn's prompt; the per-screen readings are returned by
// the macro tool's `readings` topic. Only verified text is handed over, each with the close it was written on.
import { serverScreenReading } from '../../data/server-screen-readings.js';
import { shortDate as md } from '../../domain/content/date-labels.js';
import { readArtifactFreshness } from '../../data/freshness.js';
import { kstStamp } from './chat-macro-lines.js';
import { marketInterpretation } from '../../data/selectors/interpretation.js';

// How old a reading may be by its own clock while the freshness ledger has not loaded.
const OWN_CLOCK_MAX_AGE_MS = 26 * 3600000;

export const READING_SCREENS = Object.freeze({ signal: '시장 상태', breadth: '시장 폭', macro: '매크로', sentiment: '투자 심리', fxbond: '환율·채권', charts: '차트', themes: '테마', korea: '한국', news: '뉴스' });

/**
 * The verified market reading the 오늘 screen shows ('' when none or held). Whether the file that carries it is still
 * being refreshed is the freshness ledger's grade (data.json): a stale grade withholds the reading.
 */
export function marketReadingContext(root, { now = Date.now() } = {}) {
  const analysis = root?._serverMarketAnalysis;
  if (!analysis || analysis.status !== 'verified' || typeof analysis.full !== 'string' || !analysis.full.trim() || !analysis.generatedAt) return '';
  // The ledger's grade decides: current passes, late or stale does not. Before the ledger has loaded ('unknown') the
  // reading's own clock stands in, within one day: an unknown grade alone never certifies it.
  const { state } = readArtifactFreshness('data.json', { root, now });
  const age = now - Date.parse(analysis.generatedAt);
  if (state !== 'current' && !(state === 'unknown' && age >= 0 && age <= OWN_CLOCK_MAX_AGE_MS)) return '';
  const stamp = kstStamp(analysis.generatedAt);
  if (!stamp) return '';
  const sentence = root?._aioMarketSentence?.text ? `\n한 줄: ${String(root._aioMarketSentence.text).trim()}` : '';
  return `오늘의 시장 판독 (${stamp}에 앱이 그날 수치와 대조해 쓴 글, 오늘 화면과 같은 글 — 시장을 설명할 때 이 판독과 같은 줄기로 말하고, 다르게 볼 근거가 있으면 무엇이 다른지 밝힐 것):\n${analysis.full.trim()}${sentence}`;
}

// The close each screen shows its reading on: the one the screen recorded when it painted (screen-reading.js), else the
// shared interpretation's close for the screens that read it. 한국 and 뉴스 have their own clocks: without the screen's
// record a reading of theirs stands unless it is older than that close.
const OWN_CLOCK = new Set(['korea', 'news']);
function readingStands(root, screen, basis) {
  const shown = root?._aioScreenReadingBasis?.[screen];
  if (shown) return basis === shown;
  let close = null;
  try { close = marketInterpretation(root).regime?.asOf || null; } catch (_) { close = null; }
  // Without a shared close there is no screen basis to differ from.
  if (!close) return true;
  return OWN_CLOCK.has(screen) ? basis >= close : basis === close;
}
// Why a screen's reading is not handed over, from the producer's own status for it.
function heldReason(root, screen) {
  const raw = root?._aioScreenReadings?.readings?.[screen];
  if (!raw) return '오늘 판독 없음';
  if (raw.status !== 'verified') return '검증 미통과';
  return serverScreenReading(root, screen) ? '화면이 보여 주는 종가와 다른 날의 판독' : '화면 크기 기준 미달';
}

/** { text, asOf } of every verified screen reading on the close its screen shows, or null when none is. */
export function screenReadingsText(root) {
  const rows = Object.entries(READING_SCREENS).map(([screen, label]) => ({ screen, label, reading: serverScreenReading(root, screen) }))
    .filter((row) => row.reading && readingStands(root, row.screen, row.reading.basis));
  if (!rows.length) return null;
  const held = Object.entries(READING_SCREENS).filter(([screen]) => !rows.some((row) => row.screen === screen)).map(([screen, label]) => `${label}(${heldReason(root, screen)})`);
  const text = ['【화면별 판독 — 각 화면이 첫 판정 아래에 보여 주는 글. 날짜는 그 글이 쓴 기준】',
    ...rows.map((row) => `■ ${row.label} (${md(row.reading.basis)} 기준)\n${row.reading.blocks.join('\n')}`),
    ...(held.length ? [`오늘 실리지 않은 화면: ${held.join(', ')}. 이 화면들의 판독은 추정하지 않는다.`] : [])].join('\n\n');
  return { text, asOf: rows.map((row) => row.reading.basis).sort().at(-1) };
}
