// The text of 뉴스 › 사건's rows (news.js renderNewsEvents over why-rows.js) and of 브리핑's 움직인 것 cause lines: what a
// row prints as its event, the market-wide rows printed once, and the original of a headline whose Korean title is a
// poor machine translation. Review 12/11: the Nvidia headline stood in its company row and again as a 시장 row (C-13);
// Apple's row printed only "보도" and "외 5건" (A-10); "…타격을 입어 5% 하락하다" read as the app's own Korean.
import { reasonText, lowQualityTranslation } from './reason-text.js';

const HANGUL = /[가-힣]/;
const norm = (text) => String(text || '').replace(/\s+/g, ' ').trim();

/** The event text a 사건 row prints: its report's Korean title, else the ledger's event words — '' when kind-only. */
export function eventRowText(row) {
  return reasonText((HANGUL.test(row?.cause?.title || '') ? row.cause.title : '') || row?.what?.text || '');
}

/**
 * The 시장 rows under the company rows: each market-wide headline once, and none a company row already prints (by its
 * title or its link). `limit` caps them (two, as before).
 */
export function marketRowsOnce(rows, limit = 2) {
  const told = new Set();
  for (const row of Array.isArray(rows) ? rows : []) {
    const text = eventRowText(row);
    if (text) told.add(norm(text));
    if (text && row?.cause?.link) told.add(row.cause.link);
  }
  const out = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const cause = row?.marketCause;
    const title = norm(cause?.title);
    if (!title || isKindOnly(title)) continue;
    const keys = [title, cause.link].filter(Boolean);
    if (keys.some((key) => told.has(key))) continue;
    keys.forEach((key) => told.add(key));
    out.push(cause);
  }
  return out.slice(0, limit);
}
const isKindOnly = (text) => !reasonText(text);

/** The source title of the ledger headline behind `link` (market-day facts), or ''. */
export function headlineOriginal(day, link) {
  if (!link) return '';
  const fact = (Array.isArray(day?.facts) ? day.facts : []).find((row) => row?.kind === 'headline' && row.src?.link === link);
  return fact?.title && !HANGUL.test(fact.title) ? String(fact.title) : '';
}

/** The original to print beside a Korean headline `title` that reads as a poor machine translation of it, else ''. */
export function originalBeside(title, original, { failed = false } = {}) {
  return lowQualityTranslation(title, original, { failed }) ? norm(original) : '';
}
