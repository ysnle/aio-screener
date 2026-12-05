// The capability axis of scripts/ci-reflection-sweep-check.mjs (owner 2026-12-01: "does EVERY company get the latest
// data?"): for each canonical universe symbol, which capabilities it has, counted by market segment, and the symbols
// that have nothing beyond their screener row. Capabilities are read from the same artifacts and fields the readers
// print from; none is inferred. A capability is "network" when the browser fetches it on demand (live quote, chart
// bars) — eligibility is counted, delivery is the browser tier's to prove.

import { readNumber } from '../../src/domain/shared/number.js';

export const CAPABILITIES = Object.freeze([
  ['priceRow', 'a priced session row (valuationPrice, or ret1d on factorSessionDate)'],
  ['liveQuote', 'live quote eligible (US listing in us-listings.json, or a KRX listing); delivery is on demand (network)'],
  ['consensus', 'consensus-estimates.json row (not marked unavailable)'],
  ['nextEarnings', 'next report found by the one finder at the data-day clock (US listings; KR has no calendar)'],
  ['earningsBrief', 'an earnings brief in event-briefs.json'],
  ['fiscalHistory', 'annual series in sec-fiscal-history.json'],
  ['profile', 'a company story in public-data/company-profiles'],
  ['theme', 'a member of THEME_MAP or KR_THEME_MAP'],
  ['krFinancials', 'KR: story earnings lines (company-profiles earnings)'],
  ['marketCap', 'valuationPrice x valuationSharesOutstanding on the row'],
  ['per', 'trailing PER on the row or a consensus forward EPS'],
  ['psrInputs', 'market cap and a revenue figure (SEC FY revenue or fiscal quarters)'],
  ['chartBars', 'published return series on the row (rets); full bars are on demand (network)'],
  ['news', 'a news memo or news timestamp on the row']
]);
const ADR_HINT = /\b(ADR|ADS|American Depositary)\b/i;

/**
 * @param {object} input { rows: {sym: row}, consensus, secRows, fiscal, profileKeys:Set, themeKeys:Set, briefKeys:Set,
 *   listing: Map(issuerKey → {exch, etf, name}), nextEarnings: (sym) => date|null, krStoryLines: (sym) => number, issuerKey }
 * @returns {{ matrix: Map(sym → {segment, has:Set}), bySegment: object, nothing: string[] }}
 */
export function capabilityMatrix({ rows, consensus = {}, secRows = {}, fiscal = null, profileKeys, themeKeys, briefKeys, listing, nextEarnings, krStoryLines, issuerKey }) {
  const matrix = new Map();
  const priced = (v) => readNumber(v) != null;
  for (const [sym, row] of Object.entries(rows)) {
    const key = issuerKey(sym);
    const kr = /\.K[SQ]$/.test(sym);
    const foreign = /\.[A-Z]{1,3}$/.test(sym) && !kr && !/^[A-Z]+\.[A-Z]$/.test(sym);
    const l = listing.get(key);
    const cap = priced(row.valuationPrice) && priced(row.valuationSharesOutstanding) ? Number(row.valuationPrice) * Number(row.valuationSharesOutstanding) : null;
    const capUsd = cap != null && (row.currency || 'USD') === 'USD' ? cap : null;
    const segment = kr ? (/\.KQ$/.test(sym) ? 'KOSDAQ' : 'KOSPI')
      : l?.etf || row.sector === 'ETF' ? 'ETF'
      : foreign || ADR_HINT.test(l?.name || '') || (row.currency && row.currency !== 'USD') ? 'ADR/foreign'
      : capUsd != null && capUsd >= 10e9 ? 'US large (>=$10B)' : 'US mid/small';
    const est = consensus[sym] || consensus[key];
    const sec = secRows[sym];
    const has = new Set();
    if (priced(row.valuationPrice) || (priced(row.ret1d) && row.factorSessionDate)) has.add('priceRow');
    if (kr || (l && !foreign)) has.add('liveQuote');
    if (est && !est.unavailable) has.add('consensus');
    if (!kr && nextEarnings(sym)) has.add('nextEarnings');
    if (briefKeys.has(key)) has.add('earningsBrief');
    if (fiscal?.data?.[sym]) has.add('fiscalHistory');
    if (profileKeys.has(key)) has.add('profile');
    if (themeKeys.has(key)) has.add('theme');
    if (kr && krStoryLines(sym) > 0) has.add('krFinancials');
    if (cap != null || priced(row.nativeMarketCap?.value)) has.add('marketCap');
    if (priced(row.pe) || priced(est?.forward?.eps) || priced(est?.fwdEps)) has.add('per');
    if (has.has('marketCap') && (priced(sec?.revenue) || fiscal?.quarters?.[sym])) has.add('psrInputs');
    if (Array.isArray(row.rets) ? row.rets.length : row.rets) has.add('chartBars');
    if (row.newsMemo || row.newsTs) has.add('news');
    matrix.set(sym, { segment, has });
  }
  const bySegment = {};
  for (const { segment, has } of matrix.values()) {
    const s = (bySegment[segment] ||= { symbols: 0, ...Object.fromEntries(CAPABILITIES.map(([id]) => [id, 0])) });
    s.symbols += 1;
    for (const id of has) s[id] += 1;
  }
  // "Nothing beyond the screener row": no per-symbol artifact capability at all (price, quote eligibility and the row's
  // own fields do not count).
  const own = new Set(['priceRow', 'liveQuote', 'marketCap', 'per', 'chartBars', 'news']);
  const nothing = [...matrix].filter(([, v]) => ![...v.has].some((id) => !own.has(id))).map(([sym]) => sym).sort();
  return { matrix, bySegment, nothing };
}

/** Which capability each I9 check reads, the 종목 blocks that print it, and the text that would be a wrong fallback there. */
export const ABSENCE_BLOCKS = Object.freeze({
  profile: { blocks: ['ticker-hero-line', 'ticker-company'], wrong: null },
  // 종목 머리 paints its reading and its 다음 확인 into two id'd parts inside ticker-hero-context (ticker-context.js).
  earningsBrief: { blocks: ['ticker-hero-context', 'ticker-hero-read', 'ticker-hero-next'], wrong: /실적 발표:/ },
  consensus: { blocks: ['ticker-company', 'ticker-hero-valuation'], wrong: /Forward PER|예상 EPS|컨센서스 [\d+-]/ },
  nextEarnings: { blocks: ['ticker-hero-context', 'ticker-hero-read', 'ticker-hero-next', 'ticker-company'], wrong: /다음 실적 \d{1,2}\/\d{1,2}/ },
  fiscalHistory: { blocks: ['ticker-company-money', 'ticker-company'], wrong: null }
});
export const ABSENT_WORDS = /없음|없습니다|미확정|확인 전|자료가 없|아직|미수신|판단 보류|보류|미제공|준비 중|대상이 아닙|해당 없음|불러오지 못/;

/** truthful | silent | wrong | present for one capability on one rendered ticker pass. */
export function absenceVerdict(capability, blocks) {
  const def = ABSENCE_BLOCKS[capability];
  if (!def) return null;
  const shown = def.blocks.map((id) => blocks.find((b) => b.id === id)).filter(Boolean);
  const text = shown.filter((b) => !b.hidden).map((b) => b.text).join(' ');
  // Every block that would print it is hidden by its renderer: the line is left out, not left blank (counted apart).
  if (shown.length && shown.every((b) => b.hidden)) return { verdict: 'omitted', text: '' };
  if (!shown.length || !text.trim() || /^[—\-–\s]+$/.test(text)) return { verdict: 'silent', text };
  if (def.wrong && def.wrong.test(text)) return { verdict: 'wrong', text: text.slice(0, 160) };
  if (ABSENT_WORDS.test(text)) return { verdict: 'truthful', text: (text.match(new RegExp(`.{0,30}(?:${ABSENT_WORDS.source}).{0,30}`)) || [text])[0] };
  return { verdict: 'present', text: text.slice(0, 120) };
}
