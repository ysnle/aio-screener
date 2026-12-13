// The issuers a news article names — moved from js/aio-data.js extractTickers(item) with its word
// gates and the broker-attribution rule. The symbol list and the name map are the
// shell's data (js/aio-data.js KNOWN_TICKERS and KR_TICKER_MAP), handed in by src/app/compatibility-globals.js, which
// installs the legacy name extractTickers. A question's tickers are a different reading: src/ai/entity/chat-tickers.js.

import { issuerNameMentioned, issuerNeedle, issuerPrefilterText } from './stories.js';
import { escapeRegExp as escape } from '../shared/regexp.js';

// Symbols that are English words ('ARM', 'KEYS') count only as $TICKER or (TICKER).
const WORD_SYMBOLS = new Set(['ARM', 'ON', 'IT', 'A', 'F', 'V', 'C', 'U', 'X', 'D', 'E', 'K', 'T', 'ALL', 'RUN', 'LOW', 'KEY', 'FAST', 'REAL',
  'PLAY', 'FLEX', 'CAN', 'GE', 'HD', 'DE', 'BE', 'HAS', 'KEYS', 'TEL', 'TER', 'APH', 'CLS', 'JBL', 'DELL', 'AI']);
// Officer titles and agencies are listed symbols too ('Former FTX COO' opened CooperCompanies).
const ROLE_ACRONYM = /^(?:C[A-Z]O|EVP|SVP|VP|GM|IPO|ETF|SEC|FDA|DOJ|FTC|NIH|EPA|ECB|IMF|GDP|CPI)$/;
// Symbols that need a market word within 80 characters.
const AMBIGUOUS = new Set(['AI', 'META', 'COST', 'SNOW', 'NET', 'PATH', 'APP', 'DASH', 'SHOP', 'SNAP', 'HOOD', 'SOFI', 'WOLF', 'COIN', 'RIOT',
  'HUT', 'GOLD', 'VALE', 'LINK', 'DOT', 'MATIC', 'UNI', 'MS', 'BA', 'MP', 'PL', 'NU', 'NOW', 'BEAM', 'OPEN', 'NEXT', 'SAIL', 'FIVE', 'PLUG',
  'RUN', 'GRAB', 'BILL', 'SPOT', 'FLEX', 'CELL', 'ARE', 'HOLD', 'RARE', 'REAL', 'TRUE', 'LIFE', 'BEST', 'SAFE']);
const MARKET_WORDS = ['stock', 'share price', 'share', 'earnings', 'rally', 'surge', 'ipo', 'm&a', 'analyst', 'quarterly', 'q1 ', 'q2 ', 'q3 ',
  'q4 ', 'revenue', 'eps', 'dividend', 'buyback', 'market cap', 'upgrade', 'downgrade', 'price target', 'valuation', 'pe ratio', 'p/e',
  'guidance', 'outlook', 'margin', 'revenue growth', 'beat', 'miss', 'overweight', 'underweight', 'outperform', 'buy rating', 'sell rating',
  '주가', '주식', '매출', '실적', '급등', '급락', '목표가', '배당', '시가총액', '투자의견', '상향', '하향', '매수', '매도', '비중확대'];

const marked = (symbol, text) => text.includes(`$${symbol}`) || text.includes(`(${symbol})`);

// One compiled word pattern per symbol, bounded (800+ symbols × 80 articles).
const patterns = new Map();
function wordPattern(word) {
  let re = patterns.get(word);
  if (!re) {
    re = new RegExp(`\\b${escape(word)}\\b`);
    if (patterns.size >= 600) patterns.delete(patterns.keys().next().value);
    patterns.set(word, re);
  }
  return re;
}

/** A symbol that is a word or a title stands only as $TICKER or (TICKER); the translated-ticker cache passes the same gate. */
export function articleSymbolAllowed(symbol, text) {
  return !(WORD_SYMBOLS.has(symbol) || ROLE_ACRONYM.test(symbol)) || marked(symbol, text);
}

function inMarketContext(symbol, text) {
  if (marked(symbol, text) || !AMBIGUOUS.has(symbol)) return true;
  const at = text.indexOf(symbol);
  if (at < 0) return false;
  const context = text.toLowerCase().slice(Math.max(0, at - 80), at + symbol.length + 80);
  return MARKET_WORDS.some((word) => context.includes(word));
}

// A broker cited as the source of a view ("..., Morgan Stanley says") is not the story's subject.
function isAttribution(lowerText, name) {
  if (!/[a-z]/.test(name) || name.length < 4) return false;
  const n = escape(name);
  return new RegExp(`(?:according to|says|said|by|from|at|via|per)\\s+${n}|${n}(?:'s)?\\s+(?:analysts?|strategists?|economists?|says|said|note|notes|sees|expects|upgrades?|downgrades?|raises|cuts|rates|initiates|reiterates)`).test(lowerText);
}

/** The only text articleTickers reads (the producer's ticker seed is keyed on it, ticker-seed.js). */
export const articleTickerText = (item) => `${item?.title || ''} ${item?.desc || ''}`;

/** Up to five issuers of `item` (title + desc): $TICKER, then listed symbols in market context, then names and aliases. */
export function articleTickers(item, { knownTickers = new Set(), nameMap = {} } = {}) {
  const text = articleTickerText(item);
  const found = new Set();
  // A class share ("$HEI-A", "BRK.B") names that class, not the bare symbol: "$HEI-A" used to tag HEI as well.
  for (const m of text.matchAll(/\$([A-Z]{1,5})(?:([-.])([A-Z]))?(?![A-Za-z0-9])/g)) {
    if (found.size >= 5) break;
    const forms = m[3] ? [`${m[1]}-${m[3]}`, `${m[1]}.${m[3]}`] : [m[1]];
    const known = forms.find((form) => knownTickers.has(form));
    if (known) found.add(known);
  }
  // The text a bare symbol is looked for in: class-share forms taken out, so HEI is not read inside HEI-A.
  const bareText = text.replace(/\$?\b[A-Z]{1,5}[-.][A-Z]\b/g, ' ');
  for (const symbol of knownTickers) {
    if (found.size >= 5) break;
    const hay = /[-.]/.test(symbol) ? text : bareText;
    // Every word pattern needs this literal substring; absent symbols never touch the pattern cache.
    if (found.has(symbol) || found.has(symbol.replace(/[-.]/, (sep) => (sep === '-' ? '.' : '-'))) || !hay.includes(symbol)) continue;
    if (symbol.length <= 2 && !hay.includes(`$${symbol}`)) continue;
    if (articleSymbolAllowed(symbol, hay) && wordPattern(symbol).test(hay) && inMarketContext(symbol, hay)) found.add(symbol);
  }
  // A name counts by the news issuer rule (stories.js issuerNameMentioned): a whole word, with a Korean particle or
  // without ('Artificial Intelligence' is not INTC, '모델' not DELL, '애플라이드' not AAPL).
  const lowerText = text.toLowerCase();
  const prefilterText = issuerPrefilterText(text);
  for (const { name, symbol, needle } of nameTable(nameMap)) {
    if (found.size >= 5) break;
    if ((needle === null || prefilterText.includes(needle)) && issuerNameMentioned(text, name, symbol) && !isAttribution(lowerText, name.toLowerCase())) found.add(symbol);
  }
  return [...found];
}
// The name map's usable names with their prefilter needles, read once per map object (the shell publishes it once):
// each article used to list every entry again and normalise each name before a substring test could reject it.
const nameTables = new WeakMap();
function nameTable(nameMap) {
  let table = nameTables.get(nameMap);
  if (!table) {
    table = Object.entries(nameMap).filter(([name]) => name.length > 2 || /[^a-z0-9]/i.test(name)).map(([name, symbol]) => ({ name, symbol, needle: issuerNeedle(name) }));
    nameTables.set(nameMap, table);
  }
  return table;
}
