// The closing market-wrap report of one KRX index session, read off the page's news rows (data.json news, newsIntraday and
// the six-hour slots): a headline that names the index, says the way it went (direction-words.js) the way the session
// went, and came out after that session's close (15:30 KST) and before the next midnight UTC — the window the news card's
// "관련 움직임" chip reads a Korean index headline in (news-story-link.js). Its reason is the clause the headline gives
// for the move, said as the reporting's reason, never as a confirmed cause.
// 12/9: KOSPI -1.27% and "[마켓뷰] FOMC·엔비디아 보고서 앞둔 경계감… 코스피 1.27% 하락 마감" (조선비즈, 16:07 KST) on the
// news screen, while 시장 상태 › 한국 said "이 하락의 이유로 연결된 기사나 공시는 아직 없습니다": the day ledger keeps
// about eighty headlines and links an index by topic only, so a wrap row outside it never reached the Korean block.
import { UP_WORDS, DOWN_WORDS } from '../../news/direction-words.js';

const INDEX_NAMES = Object.freeze({ kospi: /코스피|\bkospi\b/i, kosdaq: /코스닥|\bkosdaq\b/i });
const ANY_INDEX = /코스피|코스닥|\bkospi\b|\bkosdaq\b/i;
const WRAP_WORDS = /마감|장\s?마감|\bclose[sd]?\b|\bends?\b|\bended\b/i;
const HOUR = 3600000;
const KRX_CLOSE_UTC = 'T06:30:00Z';
// A reason is a short noun phrase without a figure (a figure would be an unclaimed number on the face).
const REASON_MAX = 40;
const TRAILING = /\s*(?:에도|에|속에|속|으로|로|여파|영향에?)$/u;

const titleOf = (row) => String(row?.titleKo && /[가-힣]/.test(row.titleKo) && !/[가-힣]/.test(row?.title || '') ? row.titleKo : row?.title || '').trim();
const stampOf = (row) => Date.parse(row?.publishedAt || row?.pubDate || row?.at || row?.eventTime || '');

function cleanReason(text) {
  const reason = String(text || '').replace(TRAILING, '').replace(/^[\s,·]+|[\s,·]+$/gu, '').trim();
  if (reason.length < 2 || reason.length > REASON_MAX || /[0-9{}]/.test(reason) || ANY_INDEX.test(reason)) return null;
  return reason;
}

/**
 * The reason clause a Korean wrap headline gives for the index's move, or null: the part before the ellipsis when the
 * index is named after it ("FOMC·엔비디아 보고서 앞둔 경계감… 코스피 1.27% 하락 마감"), or the clause between the
 * index and 에 ("코스피, '슈퍼 목요일' 경계에 약세 마감"). A bracketed column tag ([마켓뷰]) is not part of it.
 */
export function wrapReason(title, asset = 'kospi') {
  const name = INDEX_NAMES[asset];
  if (!name) return null;
  const text = String(title || '').replace(/^\s*(?:\[[^\]]*\]\s*)+/u, '').trim();
  const parts = text.split(/\s*(?:…|⋯|\.{2,})\s*/u).filter(Boolean);
  const at = parts.findIndex((part) => name.test(part));
  if (at > 0) return cleanReason(parts.slice(0, at).join(' '));
  const lead = text.match(/^(?:코스피|코스닥)\s*,\s*(.+?)(?:에도|에|속에?)\s/u);
  return lead ? cleanReason(lead[1]) : null;
}

/**
 * The wrap report of `asset`'s session on `date` whose way agrees with `change`: { title, reason, at, source } — `reason`
 * null when the headline gives none — or null when the rows hold no such report. A report with a reason comes first, then
 * a closing word (마감), then the earliest.
 */
export function indexWrapReport(rows, { asset = 'kospi', date = null, change = null } = {}) {
  const name = INDEX_NAMES[asset];
  const sign = Math.sign(Number(change) || 0);
  const start = Date.parse(`${date}${KRX_CLOSE_UTC}`);
  if (!name || !sign || !Number.isFinite(start)) return null;
  const end = Date.parse(`${date}T00:00:00Z`) + 24 * HOUR;
  const seen = new Set();
  const found = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const title = titleOf(row);
    const at = stampOf(row);
    if (!title || seen.has(title) || !Number.isFinite(at) || at < start || at >= end || !name.test(title)) continue;
    seen.add(title);
    const up = UP_WORDS.test(title), down = DOWN_WORDS.test(title);
    if (up === down || (sign > 0) !== up) continue;
    found.push({ title, reason: wrapReason(title, asset), at: new Date(at).toISOString(), source: row?.source || null, wrap: WRAP_WORDS.test(title) });
  }
  found.sort((a, b) => !!b.reason - !!a.reason || b.wrap - a.wrap || a.at.localeCompare(b.at));
  if (!found.length) return null;
  const { wrap, ...report } = found[0];
  return report;
}
