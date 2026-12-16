// v58.75 (persona review): the news a reader of 오늘·브리핑 asks for first — the night's main stories and, beside a stock or
// theme that moved, the headline that named it before that session closed. Pure functions over the loaded news, intraday,
// timeline and channel rows; the screens own the layout.
import { finiteNumber as finite } from '../shared/number.js';
import { channelLineFor } from '../news/channel-lines.js';
import { issuerNameMentioned } from '../news/stories.js';
import { maskIndexWords } from '../news/index-words.js';
import { COMPANY_NICKNAMES } from '../instruments/nicknames.js';
import { marketInstrument } from '../instruments/market-instruments.js';
import { marketOfSymbol } from '../market/session/session-time.js';
import { resolveMarketCalendarSession } from '../market/session/market-calendar.js';
import { UP_WORDS, DOWN_WORDS } from '../news/direction-words.js';
import { escapeRegExp as escape } from '../shared/regexp.js';
import { headlineEventKind, isCompanyEventKind, isPromotionalTitle } from '../news/headline-event.js';

// The important list — the highest-scored story per topic inside the window (moved here
// from the news page so 오늘's 밤사이 핵심 reads the same picks as the news screen).
// Stock-pick listicles and reason-to-buy titles are promotion, not news (news/headline-event.js isPromotionalTitle).
export { isPromotionalTitle } from '../news/headline-event.js';

/**
 * The lift a dated company event (a deal, a guidance or results print, a regulatory step: headline-event.js) gets on
 * the feed score when it names a company the day's ledger weighs: `top` an S&P 500 weight of topWeightPct or more, a lead
 * theme group's leader or a lead stock move; `weighted` a weight of weightedPct or more, a major group's leader or a major
 * stock move. 12/1: "Cerebras Stock Jumps 25%. A Shock Nvidia Deal…" (64) sat below "WSJ Dollar Index Rises 0.26%" (62)
 * only by the one-per-topic cut and below a firm's view ("BlackRock turns bullish…", 71) by score.
 */
export const NEWS_EVENT_LIFT = Object.freeze({ top: 12, weighted: 8, topWeightPct: 3, weightedPct: 1 });

/**
 * `(story) => 'top' | 'weighted' | null`: the heaviest company of the `day` ledger (market-day.json stock-move facts and
 * the theme groups' leaders) a story's title names (companyMatcher: ticker or the company's own name, never a guess).
 */
export function weightedSubjectNews(day) {
  const facts = Array.isArray(day?.facts) ? day.facts : [];
  const grade = new Map();
  const raise = (sym, level) => { if (sym && grade.get(sym) !== 'top') grade.set(sym, level === 'top' ? 'top' : grade.get(sym) || level); };
  const labels = new Map();
  for (const fact of facts) {
    const sym = fact?.kind === 'stock-move' ? String(fact.subjects?.[0] || '').toUpperCase() : '';
    if (!sym) continue;
    labels.set(sym, fact.label || '');
    const weight = finite(fact.indexWeight) || 0;
    if (weight >= NEWS_EVENT_LIFT.topWeightPct || fact.rank === 'lead') raise(sym, 'top');
    else if (weight >= NEWS_EVENT_LIFT.weightedPct || fact.rank === 'major') raise(sym, 'weighted');
  }
  for (const fact of facts) {
    if (fact?.kind !== 'group-move' || !['lead', 'major'].includes(fact.rank)) continue;
    for (const leader of Array.isArray(fact.leaders) ? fact.leaders : []) raise(String(leader?.sym || '').toUpperCase(), fact.rank === 'lead' ? 'top' : 'weighted');
  }
  const matchers = [...grade].map(([sym, level]) => ({ level, matcher: companyMatcher(sym, labels.get(sym) || '') })).filter((row) => row.matcher)
    .sort((a, b) => (a.level === 'top' ? 0 : 1) - (b.level === 'top' ? 0 : 1));
  return (story) => {
    const text = [story?.title, story?.originalTitle, story?.titleKo].filter(Boolean).join(' ‖ ');
    return text ? matchers.find((row) => row.matcher.test(text))?.level || null : null;
  };
}

/**
 * `(story) => SYM | null`: the ledger stock (market-day.json stock-move facts) a story's title names, so the important
 * list holds one story per company (12/3: two Salesforce results stories and two Nvidia testimony stories took four of
 * five slots under different topics).
 */
export function newsSubjectOf(day) {
  const matchers = (Array.isArray(day?.facts) ? day.facts : []).filter((fact) => fact?.kind === 'stock-move')
    .map((fact) => { const sym = String(fact.subjects?.[0] || '').toUpperCase(); return { sym, matcher: sym && companyMatcher(sym, fact.label || '') }; })
    .filter((row) => row.matcher);
  return (story) => {
    const text = [story?.title, story?.originalTitle, story?.titleKo].filter(Boolean).join(' ‖ ');
    return text ? matchers.find((row) => row.matcher.test(text))?.sym || null : null;
  };
}

/**
 * What a story is for the pick: its event kind (headline-event.js) and the lift a company event naming a weighted
 * company gets (NEWS_EVENT_LIFT), read on the outlet's own title and the Korean one.
 */
export function newsPickClass(item, weighted = null) {
  const kind = headlineEventKind({ title: item?.originalTitle || item?.title, titleKo: item?.titleKo });
  const weight = isCompanyEventKind(kind) && typeof weighted === 'function' ? weighted(item) : null;
  return { kind, weight, lift: weight ? NEWS_EVENT_LIFT[weight] : 0 };
}

/**
 * The important stories: corrections first, then one per topic in market-impact order: a story
 * `linked(item)` ties to the day's lead moves (leadLinkedNews) outranks an unrelated one, then the feed score with the
 * company-event lift (`weighted`: weightedSubjectNews) decides. An opinion (a view, a buy case, a question, an
 * explainer) is never picked while the pool holds a company event that names a weighted company.
 */
export function pickImportantNews(items = [], limit = 5, { linked = null, weighted = null, subject = null } = {}) {
  const picked = items.filter((item) => item.storyHasRevision).slice(0, limit);
  const topics = new Set();
  const subjects = new Set();
  const subjectOf = (item) => (typeof subject === 'function' ? subject(item) : null);
  const impact = (item) => (typeof linked === 'function' && linked(item) ? 1 : 0);
  const classes = new Map(items.map((item) => [item, newsPickClass(item, weighted)]));
  const ranked = (item) => (finite(item?.score) || 0) + classes.get(item).lift;
  const eventHeld = [...classes.values()].some((row) => row.lift > 0);
  for (const item of [...items].sort((a, b) => impact(b) - impact(a) || ranked(b) - ranked(a))) {
    const topic = item?.topic || item?.feedTopic || 'general';
    const kind = classes.get(item).kind;
    const promotion = isPromotionalTitle(item?.title) || isPromotionalTitle(item?.originalTitle);
    // Filler is worse than a shorter list: unclassified and low-score items stay in the full feed.
    if (picked.includes(item) || item?._tgChannel || promotion || (kind === 'opinion' && eventHeld) || topic === 'general' || (finite(item?.score) || 0) < 50 || topics.has(topic) || subjects.has(subjectOf(item)) || picked.length >= limit) continue;
    topics.add(topic);
    if (subjectOf(item)) subjects.add(subjectOf(item));
    picked.push(item);
    if (picked.length >= limit) break;
  }
  return picked;
}

const articleKeyOf = (value) => String(value || '').replace(/[?#].*$/, '').replace(/\/$/, '').trim().toLowerCase();
/**
 * The market-day ledger's headline facts a news story is: `(story) => headline facts`, matching any of the story's
 * articles by link or title. The one rule both the important-list order and a card's tie read, so the two never
 * disagree on which article the ledger holds.
 */
export function ledgerHeadlinesOf(day) {
  const byKey = new Map();
  for (const fact of Array.isArray(day?.facts) ? day.facts : []) {
    if (fact?.kind !== 'headline') continue;
    for (const key of new Set([fact.src?.link, fact.title].map(articleKeyOf))) if (key) byKey.set(key, [...(byKey.get(key) || []), fact]);
  }
  return (story) => {
    const found = new Set();
    for (const row of story?.storyArticles || [story]) {
      for (const key of [articleKeyOf(row?.link || row?.url), articleKeyOf(row?.originalTitle || row?.title)]) for (const fact of byKey.get(key) || []) found.add(fact);
    }
    return [...found];
  };
}
// An index has no ticker for a headline to carry, so its report is tied by the index's name in the title. The Korean
// close is the second session the site reads: a day the ledger ranks its index move lead or major, the report of that
// close is a market-impact story like a lead stock's (US index reports are every day's and are not raised this way).
const NAMED_INDEX = Object.freeze({ kospi: /코스피|\bKOSPI\b/i, kosdaq: /코스닥|\bKOSDAQ\b/i });
/**
 * Whether a news story is one the market-day ledger ties to a lead move — a headline fact linked
 * to it by subject or member (the report names the moved stock or a group's leader), or a title naming an index whose
 * move the ledger ranks lead or major. Topic links are too broad to count.
 * Returns `(story) => boolean`, matching a story's articles by link or title.
 */
export function leadLinkedNews(day) {
  const facts = Array.isArray(day?.facts) ? day.facts : [];
  const lead = new Set(facts.filter((fact) => fact.rank === 'lead' && ['price', 'stock-move', 'group-move'].includes(fact.kind)).map((fact) => fact.id));
  const causes = new Set((Array.isArray(day?.links) ? day.links : []).filter((link) => lead.has(link.to) && (link.basis === 'subject' || link.basis === 'member')).map((link) => link.from));
  const headlinesOf = ledgerHeadlinesOf(day);
  const indexes = facts.filter((fact) => fact.kind === 'price' && NAMED_INDEX[fact.asset] && ['lead', 'major'].includes(fact.rank)).map((fact) => NAMED_INDEX[fact.asset]);
  const namesIndex = (story) => indexes.length > 0 && (story?.storyArticles || [story]).some((row) => indexes.some((name) => name.test(String(row?.title || '')) || name.test(String(row?.originalTitle || ''))));
  return (story) => headlinesOf(story).some((fact) => causes.has(fact.id)) || namesIndex(story);
}

/**
 * The pool importance is ranked over — the completed 08:00 KST bundle and the scored articles
 * published after its cut (data.json newsIntraday) — cut to the `hours` before the newest article, so by evening the
 * important list reaches the evening's stories instead of stopping at 08:00. An article without a time stays.
 */
export function rollingNewsPool(bundle = [], later = [], { hours = 24 } = {}) {
  const rows = [...(Array.isArray(bundle) ? bundle : []), ...(Array.isArray(later) ? later : []).map((row) => ({ ...row, pubDate: row.pubDate || row.publishedAt }))];
  const newest = Math.max(...rows.map(stampOf).filter(Number.isFinite));
  if (!Number.isFinite(newest)) return rows;
  return rows.filter((row) => { const ms = stampOf(row); return !Number.isFinite(ms) || ms > newest - hours * HOUR; });
}

// Words that look like tickers in a headline but are not companies, and company names that are ordinary words anywhere.
const NOT_TICKERS = new Set(['AI', 'CEO', 'CFO', 'IPO', 'ETF', 'GDP', 'CPI', 'PCE', 'PPI', 'FED', 'SEC', 'EPS', 'USA', 'NYSE', 'FOMC', 'OPEC', 'WTI', 'VIX', 'ECB', 'BOJ', 'EU', 'UK', 'US', 'IMF', 'FDA', 'DOJ', 'FTC', 'API', 'EV', 'M&A', 'ALL', 'NOW', 'NEW', 'BIG', 'TOP', 'ONE', 'KEY', 'LOW', 'CAT', 'BEST', 'HAS', 'ARE', 'FAST', 'TECH', 'REAL', 'SAFE', 'ON', 'IT', 'A', 'O', 'T', 'F', 'C', 'D', 'K', 'L', 'V', 'J']);
const GENERIC_NAMES = new Set(['line', 'ball', 'gap', 'match', 'unity', 'global', 'general', 'american', 'united', 'first', 'national', 'southern', 'public', 'equity', 'realty', 'energy', 'financial', 'capital', 'international']);
const NAME_SUFFIX = /(?:,?\s+(?:Inc\.?|Incorporated|Corp\.?|Corporation|Company|Co\.?|Holdings?|Group|Ltd\.?|plc|PLC|N\.V\.|S\.A\.|SE|AG|L\.P\.|Class [A-C]|Technolog(?:y|ies)|Networks?|Systems?|Platforms?|Solutions|Enterprises?|Industries|Brands|Therapeutics|Pharmaceuticals|Bancorp|Trust))+$/;

const KOREAN_NAMES = new Map();
for (const [word, sym] of Object.entries(COMPANY_NICKNAMES)) if (/^[가-힣]+$/.test(word)) KOREAN_NAMES.set(sym, [...(KOREAN_NAMES.get(sym) || []), word]);

/**
 * The matcher for one company, `{ test(text) }` or null: its ticker as a whole word (3+ letters unless written $X or (X)),
 * or its name by the news issuer rule (stories.js issuerNameMentioned: any letter case for a full name, a proper noun
 * with a corporate cue beside it for an ordinary word or a legal name cut to one word). `aliases` are further names
 * (the registry's Korean name, or a Latin one of four letters or more); the Korean nicknames of nicknames.js always count.
 */
export function companyMatcher(symbol, name = '', { aliases = [] } = {}) {
  const sym = String(symbol || '').toUpperCase().trim();
  if (!sym) return null;
  const forms = [], bare = [];
  if (/^[A-Z][A-Z0-9.]{0,6}$/.test(sym)) {
    // A share-class suffix belongs to another line: BRK is not "$BRK.B".
    const end = '(?![A-Za-z0-9]|\\.[A-Za-z0-9])';
    // "인공지능(AI)" glosses a word, so a symbol that is one is not read in brackets right after Hangul.
    const word = NOT_TICKERS.has(sym);
    forms.push(`\\$${escape(sym)}${end}`, `${word ? '(?<![가-힣])' : ''}\\(${escape(sym)}\\)`, `(?:NASDAQ|NYSE|Nasdaq):\\s?${escape(sym)}${end}`);
    if (sym.length >= 3 && !word) bare.push(`(?<![A-Za-z0-9$.#])${escape(sym)}${end}`);
  }
  const ticker = forms.length ? new RegExp(forms.join('|')) : null;
  const bareTicker = bare.length ? new RegExp(bare.join('|')) : null;
  const full = String(name || '').trim();
  const plain = full.replace(NAME_SUFFIX, '').replace(/[,.]+$/, '').trim();
  const names = plain.length >= 4 && !GENERIC_NAMES.has(plain.toLowerCase()) ? [[plain, plain !== full]] : [];
  for (const alias of [...aliases, ...(KOREAN_NAMES.get(sym) || [])]) {
    const word = String(alias || '').trim(), korean = /[가-힣]/.test(word);
    if (word.length < (korean ? 2 : 4) || word.toUpperCase() === sym || GENERIC_NAMES.has(word.toLowerCase()) || names.some(([known]) => known.toLowerCase() === word.toLowerCase())) continue;
    // A Latin alias is read as a proper noun: one word must be capitalised in the text ("Google", not "google").
    names.push([korean ? word : word.replace(/^[a-z]/, (first) => first.toUpperCase()), false]);
  }
  if (!ticker && !names.length) return null;
  return { test: (text) => {
    const words = String(text || '');
    if (ticker?.test(words)) return true;
    const outside = maskIndexWords(words);
    return (bareTicker ? bareTicker.test(outside) : false) || names.some(([known, requireCue]) => issuerNameMentioned(outside, known, sym, { requireCue }));
  } };
}

const stampOf = (row) => Date.parse(row?.publishedAt || row?.pubDate || row?.published || row?.datetime || '');
const HOUR = 3600000;
const CLOCKS = new Map();
// The instant of a wall-clock time ("16:00") on a date in an exchange's time zone.
const zonedMs = (date, clock, timeZone) => {
  const guess = Date.parse(`${date}T${clock}:00Z`);
  if (!CLOCKS.has(timeZone)) CLOCKS.set(timeZone, new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'short' }));
  return 2 * guess - Date.parse(`${CLOCKS.get(timeZone).format(guess).replace(' ', 'T')}:00Z`);
};
const openSessionBeside = (market, date, step) => {
  for (let ms = Date.parse(`${date}T12:00:00Z`) + step * 24 * HOUR, tries = 0; tries < 10; ms += step * 24 * HOUR, tries += 1) {
    const day = resolveMarketCalendarSession({ market, date: new Date(ms).toISOString().slice(0, 10) });
    if (day.status !== 'closed') return day.status === 'open' ? day : null;
  }
  return null;
};
const WINDOWS = new Map();

/**
 * The window a session's move can be explained in, for that market: from the previous session's close to the next
 * session's open. A report after this session's close did not cause the move (publishedAfterClose); it can only
 * be a recap. For a date the calendar does not cover the span is a fixed day and a half.
 */
export function sessionNewsWindow(session, market = 'US') {
  const key = `${market}|${session}`;
  if (WINDOWS.has(key)) return WINDOWS.get(key);
  const midnight = Date.parse(`${String(session || '').slice(0, 10)}T00:00:00Z`);
  let span = Number.isFinite(midnight) ? { start: midnight - 6 * HOUR, end: midnight + 36 * HOUR } : null;
  const day = span ? resolveMarketCalendarSession({ market, date: session }) : null;
  if (day?.status === 'open') {
    const before = openSessionBeside(market, day.date, -1), after = openSessionBeside(market, day.date, 1);
    const close = zonedMs(day.date, day.close, day.timezone);
    span = { start: before ? zonedMs(before.date, before.close, before.timezone) : close - 24 * HOUR, end: after ? zonedMs(after.date, after.open, after.timezone) : close + 16 * HOUR };
  }
  if (WINDOWS.size >= 16) WINDOWS.clear();
  WINDOWS.set(key, span);
  return span;
}

/**
 * The one rule for "the report for a move": whether `report` ({ title, titleKo, at }) is evidence for the `session`
 * move of a `market` by `change` (%; null when unknown). It is when it was published inside that session's news window
 * (sessionNewsWindow: previous close to next open) and its own words state the move's direction — an up word for a
 * rise, a down word for a fall, never both; with the move unknown, either one, before the close only. Being reached by
 * the move's own name (the company, a group's leader, the thread's lead stock) is the caller's link. Returns null, or
 * { recap } — true for a report after the close (a recap; one before the close is preferred as the cause).
 */
const STAMPS = new Map();
const localStamp = (at, timeZone) => {
  if (!STAMPS.has(timeZone)) STAMPS.set(timeZone, new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'short' }));
  const ms = Date.parse(at);
  return Number.isFinite(ms) ? STAMPS.get(timeZone).format(ms) : '';
};
/** Whether a report stamped `at` was published after the `date` session of `market` closed, on that market's own clock. */
export function publishedAfterClose(at, date, market = 'US') {
  const session = date ? resolveMarketCalendarSession({ market: market === 'KR' ? 'KR' : 'US', date }) : null;
  const stamp = session?.close ? localStamp(at, session.timezone) : '';
  return !!stamp && stamp > `${date} ${session.close}`;
}

export function reportAboutMove(report, { session, market = 'US', change = null } = {}) {
  const span = sessionNewsWindow(session, market);
  const ms = Date.parse(report?.at || '');
  if (!span || !Number.isFinite(ms) || ms <= span.start || ms > span.end) return null;
  if (headlineEventKind(report) === 'opinion') return null;
  const text = `${report.title || ''} ${report.titleKo || ''}`;
  const up = UP_WORDS.test(text); const down = DOWN_WORDS.test(text);
  if (up === down) return null;
  const recap = publishedAfterClose(report.at, String(session).slice(0, 10), market);
  const sign = Math.sign(finite(change) ?? 0);
  if (sign ? (sign > 0) !== up : recap) return null;
  return { recap };
}

/**
 * The report that names `symbol` for the `session` move, or null: a news title that carries the ticker or the company's
 * own name (never a guess from the topic) and is about the move (reportAboutMove), in the ledger's report order
 * (day-account byReportOrder): the publisher tier, the feed score, a report before the close ahead of a recap, the
 * earliest. With no such news, a channel post whose
 * producer-extracted tickers list the symbol, shown only as the fact the producer extracted.
 */
// A title whose head clause opens on a rate, a currency, a commodity or a coin and does not name the company reports
// that asset's move; the company named after it is the backdrop ("금 선물, 엔비디아 주도 랠리 이후 상승 반전" is gold's
// rise). A head clause that names the company too is the company's move with the asset as its cause ("원화 강세에
// 삼성전자 상승"). An index is not excluded: an index title often is the company's move ("나스닥, 엔비디아 급등에 상승").
const OTHER_ASSET_KINDS = new Set(['rate', 'fx', 'commodity', 'crypto']);
const HEAD_CLAUSE_END = /[,;…]|\s(?:after|as|amid|following)\s/i;
// Headline words for those assets that the instrument table (a question vocabulary) does not carry: English wire words
// and the generic Korean ones ("Oil prices jump", "10-year Treasury yield", "환율 1450원 돌파"). 'won' is left out: an
// English verb more often than the currency.
const HEADLINE_ASSET_WORDS = new Map([
  ...['treasury', 'treasuries', 'yields', '국채', '미국채', '금리'].map((word) => [word, 'rate']),
  ...['dollar', 'yen', 'euro', '달러', '환율'].map((word) => [word, 'fx']),
  ...['oil', 'crude'].map((word) => [word, 'commodity']),
  ...['bitcoin', 'ether', 'ethereum', 'crypto', '가상자산', '암호화폐'].map((word) => [word, 'crypto'])
]);
export function leadsWithOtherAsset(title, matcher) {
  const head = String(title || '').normalize('NFKC').trim().split(HEAD_CLAUSE_END)[0];
  const words = head.split(/[\s·:]+/).filter(Boolean).slice(0, 2).map((word) => word.replace(/(?<=[가-힣])(?:은|는|이|가|도|의)$/, '').replace(/['’]s$/i, ''));
  if (!words.length) return false;
  const hit = marketInstrument(words.join(' ')) || marketInstrument(words[0]);
  const kind = hit ? hit.kind : words.map((word) => HEADLINE_ASSET_WORDS.get(word.toLowerCase())).find(Boolean);
  return OTHER_ASSET_KINDS.has(kind) && !matcher?.test(head);
}

export function headlineForCompany({ symbol, name = '', move = null, aliases = [] }, { news = [], telegram = [], signals = [], session = null } = {}) {
  const matcher = companyMatcher(symbol, name, { aliases });
  const sym = String(symbol || '').toUpperCase();
  const market = marketOfSymbol(sym);
  const span = matcher ? sessionNewsWindow(session, market) : null;
  if (!span) return null;
  const inside = (ms) => Number.isFinite(ms) && ms > span.start && ms <= span.end;
  const change = finite(move);
  const rank = (hit) => [Number.isFinite(finite(hit.row?.tier)) ? finite(hit.row.tier) : 9, -(finite(hit.row?.score) || 0), Number(hit.recap), hit.publishedMs];
  const before = (a, b) => { const x = rank(a); const y = rank(b); const i = x.findIndex((value, k) => value !== y[k]); return i >= 0 && x[i] < y[i]; };
  let best = null;
  for (const row of Array.isArray(news) ? news : []) {
    const ms = stampOf(row);
    const titleKo = row?.titleKo || row?.ko_title || '';
    if (!Number.isFinite(ms) || !matcher.test([row?.title, titleKo].filter(Boolean).join(' ‖ '))) continue;
    if (leadsWithOtherAsset(row?.title, matcher) || leadsWithOtherAsset(titleKo, matcher)) continue;
    const about = reportAboutMove({ title: row?.title, titleKo, at: new Date(ms).toISOString() }, { session, market, change });
    if (!about) continue;
    const hit = { kind: 'news', row, publishedMs: ms, recap: about.recap };
    if (!best || before(hit, best)) best = hit;
  }
  if (best) return best;
  for (const row of Array.isArray(telegram) ? telegram : []) {
    const ms = stampOf(row);
    const tickers = (Array.isArray(row?.tickers) ? row.tickers : []).map((tag) => String(tag).replace(/^\$/, '').toUpperCase());
    if (!inside(ms) || !tickers.includes(sym) || publishedAfterClose(new Date(ms).toISOString(), String(session).slice(0, 10), market)) continue;
    // A channel post shows only the fact the producer extracted from it about this company (a target-price action, a
    // quarter against estimates), in the app's own sentence; its text is never copied here.
    const text = channelLineFor(sym, row, signals);
    if (!text) continue;
    if (!best || ms < best.publishedMs) best = { kind: 'telegram', row, publishedMs: ms, text };
  }
  return best;
}

/**
 * The movers 오늘 names (theme-flow member splits: the stock pairs; sub-theme splits: the theme pairs), each with the
 * headline for that session (headlineForCompany) or null. A theme carries the headline of its most-moved member in the
 * theme's direction, and says which member it is. `aliasesOf(sym)` gives a company's further names (Korean).
 */
export function moveHeadlineRows(themeFlow, { session, news = [], telegram = [], signals = [], names = {}, aliasesOf = () => [], maxStocks = 4, maxThemes = 2 } = {}) {
  if (!themeFlow?.available || !sessionNewsWindow(session)) return [];
  const rows = [];
  const seen = new Set();
  const lookup = (sym, move) => headlineForCompany({ symbol: sym, name: names[sym] || '', move, aliases: aliasesOf(sym) }, { news, telegram, signals, session });
  for (const split of themeFlow.memberSplits || []) {
    for (const side of [split.down, split.up]) {
      if (!side?.sym || seen.has(side.sym) || rows.length >= maxStocks) continue;
      seen.add(side.sym);
      rows.push({ kind: 'stock', label: side.sym, move: side.d1, symbol: side.sym, headline: lookup(side.sym, side.d1) });
    }
  }
  let themes = 0;
  for (const split of themeFlow.splits || []) {
    for (const group of [split.up, split.down]) {
      if (!group || themes >= maxThemes * 2) continue;
      const direction = Math.sign(group.d1);
      const members = (group.rows || []).map((row) => ({ sym: String(row.sym || '').toUpperCase(), d1: Number(row.ret1d) }))
        .filter((row) => row.sym && Number.isFinite(row.d1) && Math.sign(row.d1) === direction)
        .sort((a, b) => Math.abs(b.d1) - Math.abs(a.d1));
      let found = null;
      for (const member of members.slice(0, 4)) {
        const headline = lookup(member.sym, member.d1);
        if (headline) { found = { member, headline }; break; }
      }
      themes += 1;
      rows.push({ kind: 'theme', label: group.name, move: group.d1, symbol: found?.member.sym || null, memberMove: found?.member.d1 ?? null, headline: found?.headline || null });
    }
    if (themes >= maxThemes * 2) break;
  }
  return rows;
}
