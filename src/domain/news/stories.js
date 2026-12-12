// Source identifiers and exact text evidence, never title similarity, own news identity.
import { escapeRegExp as escaped } from '../shared/regexp.js';
import { compareStableText } from '../knowledge/order.js';
import { isMonthlySalesHeadline } from './monthly-sales.js';
import { maskIndexWords } from './index-words.js';

const value = (raw) => String(raw ?? '').trim();
const stamp = (row) => value(row?.publishedAt || row?.pubDate || row?.date);
const source = (row) => value(row?.source || row?.feed).toLowerCase();
const issuer = (row) => value(row?.issuerId || row?.issuerCik || row?.cik || row?.issuerSymbol).toUpperCase();
export const isNewsRevision = (row) => !!(row?.correctionOf || row?.retractionOf || row?.supersedes || ['correction', 'retraction'].includes(row?.revisionType));
// A wire headline that says it is a correction ("Correction: …", "CORRECTED-…", "Retraction: …") counts too —
// RSS rows carry no revision fields.
const REVISION_TITLE = /^\s*(?:correction|corrected|retraction|retracted)\b|^\s*[[(（]?\s*(?:정정|철회)\s*[\]):：）]/i;
export const isNewsRevisionRow = (row) => isNewsRevision(row) || REVISION_TITLE.test(value(row?.title || row?.headline));

export function newsArticleKey(row) {
  // A reused feed id/URL with a changed title or timestamp is a version, not a duplicate.
  return JSON.stringify([source(row), value(row?.sourceArticleId || row?.guid || row?.id), value(row?.link || row?.url),
    value(row?.title || row?.headline), value(row?.desc || row?.summary), stamp(row),
    value(row?.correctionOf || row?.retractionOf || row?.supersedes), value(row?.revisionType)]);
}

// The provisional post-08:00 slot. The 08:00 bundle stays canonical; this slot holds only headlines published at
// or after that bundle's end that the bundle does not already carry (same link or title), newest first, at most `max`.
// A headline that a newer bundle absorbs leaves the slot because its time falls before that bundle's end.
// Six slots covered the whole day after the 08:00 cut (Korean session, US pre-market and session);
// at 22:00 KST the rebound's US-Iran and SpaceX coverage competed with gold and French bonds for them. One limit for the
// producer, the page and the AI context. Thirty: the bundle grew from 40 to about 150 rows, and a slot of 12 was full
// 14 hours after the 11/27 cut with ten hours of the day still to come.
export const NEWS_INTRADAY_MAX = 30;
export function selectIntradayNews(rows = [], { cycleEndMs = null, canonical = [], max = NEWS_INTRADAY_MAX, nowMs = Date.now() } = {}) {
  if (!Number.isFinite(cycleEndMs)) return [];
  const linkOf = (row) => value(row?.link || row?.url).replace(/[?#].*$/, '').replace(/\/$/, '').toLowerCase();
  const titleOf = (row) => value(row?.title || row?.headline).replace(/\s+/g, ' ').toLowerCase();
  const links = new Set((Array.isArray(canonical) ? canonical : []).map(linkOf).filter(Boolean));
  const titles = new Set((Array.isArray(canonical) ? canonical : []).map(titleOf).filter(Boolean));
  const picked = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const ms = Date.parse(stamp(row));
    const link = linkOf(row), title = titleOf(row);
    if (!title || !Number.isFinite(ms) || ms < cycleEndMs || ms > nowMs + 15 * 60000) continue;
    // v59.45 (pipeline review P20-REVISION-01): a correction or retraction of a bundle article is a new version, not a
    // duplicate — it keeps its slot even on the same URL; only the very same corrected title is a repeat.
    if (isNewsRevisionRow(row) ? titles.has(title) : ((link && links.has(link)) || titles.has(title))) continue;
    if (link) links.add(link);
    titles.add(title);
    picked.push({ ...row, publishedMs: ms });
  }
  // Same minute: tie-break by title so the slot does not depend on feed order.
  return picked.sort((a, b) => b.publishedMs - a.publishedMs || compareStableText(value(a?.title || a?.headline), value(b?.title || b?.headline))).slice(0, Math.max(0, max));
}

export function dedupeNewsArticles(rows = []) {
  const seen = new Set();
  return rows.filter((row) => { const key = newsArticleKey(row); if (seen.has(key)) return false; seen.add(key); return true; });
}

export function groupNewsStories(rows = []) {
  const articles = dedupeNewsArticles(rows);
  const parent = articles.map((_, i) => i);
  const find = (i) => parent[i] === i ? i : (parent[i] = find(parent[i]));
  const join = (a, b) => { parent[find(b)] = find(a); };
  const storyIds = new Map();
  const articleIds = new Map();
  articles.forEach((row, i) => {
    const story = row?.sourceStoryId || row?.storyId ? `story:${value(row.sourceStoryId || row.storyId)}`
      : row?.link || row?.url ? `url:${value(row.link || row.url)}`
      : row?.sourceArticleId || row?.guid ? `article:${value(row.sourceArticleId || row.guid)}` : '';
    if (story) {
      const key = JSON.stringify([source(row), issuer(row), story]);
      if (storyIds.has(key)) join(i, storyIds.get(key)); else storyIds.set(key, i);
    }
    for (const id of new Set([row?.sourceArticleId, row?.newsId, row?.id, row?.guid].map(value).filter(Boolean))) {
      const key = JSON.stringify([source(row), issuer(row), id]);
      articleIds.set(key, [...(articleIds.get(key) || []), i]);
    }
  });
  articles.forEach((row, i) => {
    const target = value(row?.correctionOf || row?.retractionOf || row?.supersedes);
    const matches = articleIds.get(JSON.stringify([source(row), issuer(row), target])) || [];
    const roots = [...new Set(matches.map(find))];
    if (target && roots.length === 1 && roots[0] !== find(i)) join(i, roots[0]);
  });
  const groups = new Map();
  articles.forEach((row, i) => { const key = find(i); groups.set(key, [...(groups.get(key) || []), row]); });
  return [...groups.values()].map((members) => {
    const timeline = members.slice().sort((a, b) => (Date.parse(stamp(a)) || 0) - (Date.parse(stamp(b)) || 0));
    // The latest version is the headline; source corrections/retractions remain visible even with a low score.
    const revisions = timeline.filter(isNewsRevision);
    const representative = timeline.at(-1);
    return { ...representative, storyArticles: timeline, storyHasRevision: revisions.length > 0,
      storySelection: '같은 사건의 원문을 발행 순서로 모았습니다. 가장 최근 소식이 대표 제목입니다.' };
  });
}

// 2026-10-13 news audit N06: one-word company names that are also ordinary English words ("US moves to block …",
// "Fed officials snap back", "Progressive Democrats", "investors grab Treasuries", "a lucid explanation"). The
// Telegram matcher (scripts/lib/telegram-tickers.mjs COMMON_WORD_NAMES) already requires a proper noun; news
// issuers now require the proper noun AND a corporate cue near it (Inc/Corp/stock/shares/earnings or the symbol),
// because Title Case headlines capitalise every word.
export const COMMON_WORD_ISSUER_NAMES = new Set(['block', 'snap', 'progressive', 'grab', 'toast', 'lucid', 'vertex', 'elastic',
  'shell', 'visa', 'cadence', 'coherent', 'carnival', 'upstart', 'affirm', 'chewy', 'travelers', 'workday', 'confluent',
  'microchip', 'snowflake', 'paramount', 'iridium', 'occidental', 'abbott', 'vale', 'cactus', 'shoals', 'chevron', 'arm',
  'lowe\'s', 'lowes', 'target']);
const CORPORATE_CUE = /\b(?:Inc|Corp|Corporation|Co|Company|Companies|Holdings|Group|Ltd|plc|Laboratories|Labs|stocks?|shares?|earnings|CEO|results|revenue|guidance|quarter(?:ly)?|profits?|sales|dividends?|buybacks?|outlook)\b/i;
const apostrophes = (text) => String(text || '').replace(/[’‘`]/g, '\'');
// Boot ran these matchers per article x registry entry x name, compiling a fresh RegExp each time.
// Compiled patterns are cached per name/symbol (the pattern depends only on that string) and a plain
// substring test rejects texts that cannot match before any regex runs. The prefilter is only used when
// it is exact: ASCII/Hangul names, whose case-insensitive Unicode matches are all found by toLowerCase
// once U+017F (long s, which folds to "s") is mapped. Other names always run the regex.
const MATCHER_CACHE_LIMIT = 4096;
const cachedMatcher = (cache, key, build) => {
  let hit = cache.get(key);
  if (hit === undefined) {
    if (cache.size >= MATCHER_CACHE_LIMIT) cache.clear();
    hit = build(key);
    cache.set(key, hit);
  }
  return hit;
};
const explicitCueCache = new Map();
const nameMatcherCache = new Map();
const explicitSymbolCache = new Map();
const PREFILTER_SAFE_NAME = /^[\x00-\x7F가-힣]*$/;
const foldedText = (text) => text.toLowerCase().replace(/ſ/g, 's');
let lastFoldSource = null;
let lastFolded = '';
const foldOnce = (text) => {
  if (text !== lastFoldSource) { lastFoldSource = text; lastFolded = foldedText(text); }
  return lastFolded;
};
function symbolNamedExplicitly(text, symbol) {
  if (!symbol) return false;
  const re = cachedMatcher(explicitCueCache, String(symbol).toUpperCase(), (upper) => {
    const sym = escaped(upper);
    return new RegExp(`\\$${sym}(?=$|[^A-Za-z0-9.])|\\(\\s*(?:(?:NYSE|NASDAQ|Nasdaq|NYSEARCA|AMEX|OTC)\\s*:\\s*)?${sym}\\s*\\)|(?:NYSE|NASDAQ|Nasdaq|NYSEARCA|AMEX)\\s*:\\s*${sym}(?=$|[^A-Za-z0-9.])`);
  });
  return re.test(text);
}
// The Unicode pattern is compiled on the first text that passes the prefilter (most names never do).
const buildNameMatcher = (name) => {
  let re = null;
  return {
    get re() {
      if (!re) {
        // A Korean particle or source suffix may follow any name ("엔비디아에 집중", "Nvidia는", "TSMC가", "엔비디아발 충격").
        re = new RegExp(`(^|[^\\p{L}\\p{N}])(${escaped(name)})(?:은|는|이|가|을|를|의|와|과|도|만|뿐|에|에서|에게|으로|로|보다|부터|까지|발|향|측)?(?=$|[^\\p{L}\\p{N}])`, 'giu');
      }
      return re;
    },
    needle: PREFILTER_SAFE_NAME.test(name) ? foldedText(name) : null,
    oneWord: /^[A-Z][a-z]+(?:'s)?$/.test(name),
    commonWord: COMMON_WORD_ISSUER_NAMES.has(name.toLowerCase())
  };
};
/**
 * True when `text` names the company `name` (case rules above); `symbol` lets an explicit ticker count as the cue.
 * `requireCue` applies the common-word rule to any one-word name (used when a longer legal name was shortened).
 */
export function issuerNameMentioned(rawText, rawName, symbol = '', { requireCue = false } = {}) {
  const name = apostrophes(value(rawName));
  if (!name) return false;
  const raw = apostrophes(rawText);
  // An index or a listing venue of the same name is not the issuer: "Nasdaq jumps 1%" is not Nasdaq Inc, "NASDAQ:NVDA" not
  // NDAQ (index-words.js; spans are blanked to the same length, so positions hold). An explicit ticker still counts below.
  const text = maskIndexWords(raw);
  // "price target" is not Target the issuer, even when an AI cache suggested TGT.
  if (name.toLowerCase() === 'target') return /\bTarget\s+(?:Corporation|stores?)\b/i.test(text);
  const matcher = cachedMatcher(nameMatcherCache, name, buildNameMatcher);
  if (matcher.needle !== null && !foldOnce(text).includes(matcher.needle)) return false;
  const { re, oneWord } = matcher;
  const common = matcher.commonWord || (requireCue && oneWord);
  for (const match of text.matchAll(re)) {
    if (!oneWord && !common) return true;
    const found = match[2];
    // A one-word Title-case name only counts as a proper noun ("visa rules" is not Visa).
    if (!/^[A-Z]/.test(found)) continue;
    if (!common) return true;
    const at = match.index + match[1].length;
    if (/^-\p{L}/u.test(text.slice(at + found.length))) continue; // "Carnival-like", "Block-level"
    const near = text.slice(Math.max(0, at - 30), at + found.length + 40);
    if (CORPORATE_CUE.test(near) || symbolNamedExplicitly(raw, symbol)) return true;
  }
  return false;
}
function mentions(text, name, symbol) { return issuerNameMentioned(text, name, symbol); }

// N07: a bank or broker named as the analyst ("Goldman Sachs raises oil target", "… – Bank of America",
// "JP모건) TSMC: …") is the opinion's source, not the article's issuer — the same principle as the P1428
// earnings-path correction in src/ui/pages/news.js (the reporting company, not the analyst's firm).
const ANALYST_FIRM_ALIASES = { JPM: ['J.P. Morgan', 'JP Morgan', 'JPMorgan Chase'], BAC: ['BofA', 'BofA Securities', 'BofA Global Research'],
  GS: ['Goldman'], MS: [], C: ['Citi', 'Citigroup'], WFC: [], SCHW: ['Schwab'], BLK: [], UBS: ['UBS'], DB: ['Deutsche Bank'],
  JEF: ['Jefferies'], RJF: ['Raymond James'], EVR: ['Evercore', 'Evercore ISI'], PIPR: ['Piper Sandler'], SF: ['Stifel'],
  HSBC: ['HSBC'], BCS: ['Barclays'], NMR: ['Nomura'], MUFG: ['MUFG'] };
const ANALYST_VERB = '(?:analysts?|strategists?|economists?|research|says|said|raises?|raised|cuts?|lifts?|lowers?|flags?|forecasts?|sees|expects?|predicts?|estimates?|upgrades?|downgrades?|initiates?|reiterates?|maintains?|warns?|boosts?|trims?|hikes?|recommends?|bullish|bearish|calls?|projects?|thinks|believes|likes)';
function analystFirmOnly(text, symbol, entry) {
  if (!Object.hasOwn(ANALYST_FIRM_ALIASES, symbol)) return false;
  const names = [entry?.en, entry?.kr, ...ANALYST_FIRM_ALIASES[symbol]].map(value).filter((name) => name && name.length >= 3);
  if (!names.length) return false;
  const alt = names.map(escaped).join('|');
  const N = `(?:${alt})`;
  const t = apostrophes(text);
  const role = [
    new RegExp(`${N}\\s*\\)`, 'iu'),
    new RegExp(`(?:^|\\s)(?:at|from|by|per|via|according to)\\s+${N}`, 'iu'),
    new RegExp(`${N}(?:'s)?\\s+${ANALYST_VERB}\\b`, 'iu'),
    new RegExp(`[–—-]\\s*${N}\\s*$`, 'iu'),
    new RegExp(`^\\s*${N}\\s*:`, 'iu'),
    new RegExp(`:\\s*${N}\\s*$`, 'iu'),
    new RegExp(`${N}(?:은|는|이|가)?\\s*[^.\\n]{0,30}(?:목표주가|투자의견|리포트|보고서|전망치)`, 'u'),
    new RegExp(`${N}(?:에 따르면|\\s*(?:애널리스트|이코노미스트|전략가))`, 'u')
  ].some((re) => re.test(t));
  if (!role) return false;
  const issuerEvidence = symbolNamedExplicitly(t, symbol)
    || new RegExp(`${N}(?:'s)?\\s+(?:shares|stock|earnings|profit|results|revenue|quarterly|Q[1-4]|reports|posts|beats|misses|CEO|board|layoffs|to buy|to acquire|acquires|settles)\\b`, 'iu').test(t)
    || new RegExp(`${N}\\s*(?:의\\s*)?(?:실적|주가|순이익|영업이익|주주)`, 'u').test(t);
  return !issuerEvidence;
}

// N08: Korean short names from the registry `alt` list ("하이닉스", "lg엔솔") count with the same boundary
// rule when longer than two characters; two-character abbreviations ("삼전", "삼바") stay out.
const koreanAlts = (entry) => (Array.isArray(entry?.alt) ? entry.alt : []).map(value).filter((name) => /[가-힣]/.test(name) && name.length > 2);
const issuerNames = (entry) => [entry?.en, entry?.kr, ...koreanAlts(entry)].filter((name) => name && !/^[A-Z0-9.^=-]{1,5}$/.test(name));

// The registry's names, read once per registry object (it is a static table): every article used to rebuild each
// entry's name list and normalise each name before the substring test could reject it. `needle` null = no exact
// prefilter for that name (the full matcher decides).
/** The exact substring test that must pass before issuerNameMentioned(text, name) can be true: `needle` is in
 *  issuerPrefilterText(text). null = no exact prefilter for this name. For callers that test one text against a table. */
export function issuerNeedle(rawName) {
  const clean = apostrophes(value(rawName));
  return clean && clean.toLowerCase() !== 'target' && PREFILTER_SAFE_NAME.test(clean) ? foldedText(clean) : null;
}
export const issuerPrefilterText = (rawText) => foldedText(apostrophes(rawText));
const issuerIndexCache = new WeakMap();
function issuerIndex(entries) {
  let index = issuerIndexCache.get(entries);
  if (!index) {
    index = Object.entries(entries).map(([symbol, entry]) => ({ symbol, names: issuerNames(entry).map((name) => ({ name, needle: issuerNeedle(name) })) }));
    issuerIndexCache.set(entries, index);
  }
  return index;
}
// One answer per article object while its text, the candidates and the registry are the same: every surface model
// (오늘, 뉴스, 브리핑) and every rebuild asks about the same rows.
const issuerResultCache = new WeakMap();

/** The only text resolveNewsIssuers reads (the producer's ticker seed is keyed on it, ticker-seed.js). */
export const newsIssuerText = (row) => `${value(row?.title || row?.headline)} ${value(row?.desc || row?.summary)}`;

export function resolveNewsIssuers(row, candidates = [], entries = {}) {
  const text = newsIssuerText(row);
  const cacheable = row && typeof row === 'object' && entries && typeof entries === 'object';
  const requestKey = cacheable ? (Array.isArray(candidates) ? candidates.join('\u0000') : '') : '';
  if (cacheable) {
    const hit = issuerResultCache.get(row);
    if (hit && hit.entries === entries && hit.text === text && hit.requestKey === requestKey) return hit.result.slice();
  }
  const result = resolveIssuers(text, candidates, entries);
  if (cacheable) issuerResultCache.set(row, { entries, text, requestKey, result: result.slice() });
  return result;
}

function resolveIssuers(text, candidates, entries) {
  // Same pattern, compiled once per symbol; "$sym"/"(sym)" must appear (ASCII case-insensitive) first.
  const folded = foldedText(text);
  const explicit = (symbol) => {
    const matcher = cachedMatcher(explicitSymbolCache, symbol, (sym) => ({
      re: new RegExp(`\\$${escaped(sym)}(?=$|[^A-Z0-9.])|\\(${escaped(sym)}\\)`, 'i'),
      needles: /^[\x00-\x7F]*$/.test(sym) ? ['$' + sym.toLowerCase(), '(' + sym.toLowerCase() + ')'] : null
    }));
    if (matcher.needles && !matcher.needles.some((needle) => folded.includes(needle))) return false;
    return matcher.re.test(text);
  };
  const requested = Array.isArray(candidates) ? candidates : [];
  const result = new Set();
  for (const candidate of requested) {
    const raw = value(candidate).replace(/^\$+/, '');
    const symbol = raw.toUpperCase();
    if (Object.hasOwn(entries, symbol)) {
      const entry = entries[symbol];
      // An AI-supplied symbol alone cannot establish that this article mentions the company.
      if (explicit(symbol) || issuerNames(entry).some((name) => mentions(text, name, symbol))) result.add(symbol);
    } else if (!/^[A-Z0-9.^=-]{1,5}$/i.test(raw)) {
      const matches = Object.entries(entries).filter(([symbol, entry]) => issuerNames(entry).some((name) => value(name).toLowerCase() === raw.toLowerCase() && mentions(text, name, symbol)));
      if (matches.length === 1) result.add(matches[0][0]);
    }
  }
  // Explicit known symbols and exact canonical company names are useful without an AI cache.
  const foldedPlain = issuerPrefilterText(text);
  for (const { symbol, names } of issuerIndex(entries)) {
    if (result.has(symbol)) continue;
    if (explicit(symbol) || names.some(({ name, needle }) => (needle === null || foldedPlain.includes(needle)) && mentions(text, name, symbol))) result.add(symbol);
  }
  for (const symbol of [...result]) if (analystFirmOnly(text, symbol, entries[symbol])) result.delete(symbol);
  // The company the text names first leads: "Snowflake …, deepens Microsoft partnership" is Snowflake's (12/3 read
  // "마이크로소프트 실적" from registry order, on 뉴스 and in the ledger's company event).
  const at = (symbol) => Math.min(...issuerNames(entries[symbol]).map((name) => foldedPlain.indexOf(issuerNeedle(name) ?? '\u0000')).filter((i) => i >= 0), Infinity);
  return [...result].sort((a, b) => at(a) - at(b));
}

export function newsEvidence(row) {
  const kind = ({ 'company-release': '기업 발표', 'sec-filing': '공시', reporting: '언론 보도', claim: '미확인 주장', interpretation: '해석' })[row?.evidenceKind];
  const unverified = ['unverified', 'secondary-only'].includes(row?.verificationStatus);
  return { kind: kind || (unverified ? '미확인 주장' : row?._tgChannel ? '채널 소식' : '기사'),
    publishedAt: stamp(row), observedAt: value(row?.observedAt),
    revision: row?.retractionOf || row?.revisionType === 'retraction' ? '철회' : isNewsRevision(row) ? '정정·변경' : '' };
}

// The topic chip came from the feed the headline arrived on, so an OPEC+ quota story on a macro
// feed read 거시 and a copper-miner result on an energy feed read 에너지. For the displayed label only (LC-31: the feed
// topic stays the row's topic and never drives article-topic risk signals), the headline's own words correct it in two
// clear cases: oil-supply words move a broad macro/general row to energy, and metal words with no oil word
// move it to metals (원자재). Every other row keeps its feed topic.
const OIL_WORDS = /\bOPEC\+?|\bcrude\b|\boil (?:price|output|supply|production)s?\b|\bBrent\b|\bWTI\b|(?<![가-힣])(?:원유|유가|산유국|감산|증산)/i;
const METAL_WORDS = /\bcopper\b|\baluminium\b|\baluminum\b|\bnickel\b|\biron ore\b|\blithium\b|(?<![가-힣])(?:구리|알루미늄|니켈|철광석|리튬)/i;
// A results headline on the chip feed with no chip word is earnings (C3.ai read 반도체·AI on 12/3); a monthly sales print
// is not a results report and keeps the feed (TSMC "November revenue" read 실적).
const RESULT_WORDS = /\b(?:earnings|guidance|revenue|results|EPS|outlook|forecast)\b|실적|매출|가이던스/i;
const CHIP_WORDS = /\b(?:chips?|semi\w*|GPUs?|wafers?|foundry|fabs?|memory|DRAM|NAND|HBM)\b|반도체|칩|메모리|파운드리/i;
export function newsTopicOf(item, shownTitle = '') {
  const feed = value(item?.topic || item?.feedTopic);
  const text = `${value(item?.title || item?.headline)} ${value(item?.ko_title)} ${value(shownTitle)}`;
  const oil = OIL_WORDS.test(text);
  if (oil && (!feed || feed === 'macro' || feed === 'general')) return 'energy';
  if (!oil && METAL_WORDS.test(text) && (!feed || ['macro', 'general', 'energy'].includes(feed))) return 'metals';
  if (feed === 'semi' && RESULT_WORDS.test(text) && !CHIP_WORDS.test(text) && !isMonthlySalesHeadline(text)) return 'earnings';
  return feed;
}
