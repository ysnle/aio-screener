// The tickers and screens an AI answer names become links into the product: a known symbol opens the 종목 screen
// (#ticker?sym=), a screen name written as a pointer ("시장 상태 화면", "스크리너 탭") opens that route. The links are plain
// <a href="#..."> because the answer HTML goes through the sanitizer (safeHtml), which keeps href/class/title and drops
// data-* attributes; a hash link is a history step the classic popstate handler and the router's address reader
// (src/app/router.js) already turn into showPage / showTicker.
// Which capital words are symbols is the chat's typed-symbol rule (src/ai/entity/extract-tickers.js, read through its word
// lists in the domain layer); a word that rule rejects (AI, IT, NOW, ALL, ON, a one-letter symbol) is linked only as $SYM
// or beside its company name ("서비스나우(NOW)"). Screens come from the route hubs, the registry of screen names.
import { ENGLISH_STOP_WORDS, isNonTickerWord } from '../../domain/instruments/question-words.js';
import { ROUTE_HUBS } from '../navigation/route-hubs.js';

const ROUTE_ID = /^[a-z][a-z-]{0,31}$/;
const SYMBOL_SHAPE =/^[A-Z0-9][A-Z0-9.^=-]{0,14}$/;
// A capital run or a six-digit KRX code, not inside a Latin, digit or Hangul word.
const CANDIDATE = /(?<![A-Za-z0-9_.\-$가-힣])(\$)?([A-Z]{1,5}(?:[.-][A-Z])?|\d{6}(?:\.K[SQ])?)(?![A-Za-z0-9])/g;
// A symbol glued to Hangul is a symbol only before a particle ('NVDA는'); 'SK하이닉스', 'LG화학' are names.
const PARTICLES = new Set(['은', '는', '이', '가', '을', '를', '의', '와', '과', '도', '에', '로', '만', '랑', '에서', '에서는', '으로', '까지', '보다', '처럼', '이랑', '하고', '에게', '이나', '나']);
const NEAR = 24;
// Company names that are also everyday words in an answer ("대상 종목", "타겟 가격", "블록 거래") link only by symbol.
const COMMON_WORD_NAMES = new Set(['대상', '타겟', '블록']);

const escapeAttr = (value) => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The screen names a pointer may use, longest first: every hub and tab label of the route registry, to its route. */
export function screenPointers(hubs = ROUTE_HUBS) {
  const pairs = new Map();
  for (const hub of hubs) {
    const first = hub.routes.find((route) => route.tab !== false);
    if (first && !pairs.has(hub.label)) pairs.set(hub.label, first.id);
    // '개요' is a view of the selected company, not a screen of its own name.
    for (const route of hub.routes) if (route.tab !== false && route.label !== '개요' && !pairs.has(route.label)) pairs.set(route.label, route.id);
  }
  return [...pairs].sort((a, b) => b[0].length - a[0].length);
}

const patterns = new WeakMap();
function pointerPattern(pointers) {
  if (!pointers.length) return null;
  if (!patterns.has(pointers)) patterns.set(pointers, buildPointerPattern(pointers));
  return patterns.get(pointers);
}
function buildPointerPattern(pointers) {
  return new RegExp(`(?<![가-힣A-Za-z])(${pointers.map(([label]) => escapeRegExp(label)).join('|')})(?=\\s*(?:화면|탭)|에서\\s*(?:확인|보|볼|열))`, 'g');
}

/** The resolver the panel uses: the product's known-symbol check, its name registry and the route registry. */
export function createAnswerLinkResolver(root = globalThis) {
  const pointers = screenPointers();
  const routes = new Map(pointers);
  const entries = () => root?.AIO_TICKER_NAME_REGISTRY?.entries || {};
  let nameCache = { size: -1, list: [], map: new Map(), pattern: null };
  return {
    // The typed symbol itself when the product knows it (no rewrite to another issuer); a KRX code to its listing.
    symbol(word) {
      const typed = String(word || '').toUpperCase();
      if (typeof root?._aioIsKnownTicker !== 'function') return null;
      if (/^\d{6}$/.test(typed)) {
        const listed = typeof root._aioNormalizeTickerInput === 'function' ? String(root._aioNormalizeTickerInput(typed) || '') : '';
        return listed.startsWith(typed) && root._aioIsKnownTicker(listed) ? listed : null;
      }
      return [typed, typed.replace('.', '-'), typed.replace('-', '.')].find((id) => root._aioIsKnownTicker(id)) || null;
    },
    plain(word, following) {
      const base = word.split(/[.-]/)[0];
      return /^[A-Z]{2,5}$/.test(base) && !ENGLISH_STOP_WORDS.has(base) && !isNonTickerWord(base, `${word}${following}`);
    },
    // The company name right beside the symbol: "서비스나우(NOW)", "삼성전자 005930", "NOW(ServiceNow)".
    named(symbol, before, after) {
      const entry = entries()[symbol] || {};
      const kr = root?.KR_STOCK_DB?.[String(symbol).replace(/\.K[SQ]$/, '')]?.name;
      const left = String(before || '').replace(/[\s(]+$/, '').toLowerCase();
      const right = String(after || '').replace(/^[\s)(]+/, '').toLowerCase();
      return [entry.en, entry.kr, ...(Array.isArray(entry.alt) ? entry.alt : []), kr].some((name) => {
        const word = typeof name === 'string' ? name.trim().toLowerCase() : '';
        return word.length >= 2 && (left.endsWith(word) || right.startsWith(word));
      });
    },
    // Korean company names to their symbols, longest first: the name registry and the Korean listing table, for symbols
    // the product knows. Rebuilt when either table grows (both load after the panel can open).
    names() {
      const registry = entries();
      const korean = root?.KR_STOCK_DB || {};
      const size = Object.keys(registry).length + Object.keys(korean).length;
      if (nameCache.size === size) return nameCache.list;
      const known = (id) => typeof root?._aioIsKnownTicker === 'function' && root._aioIsKnownTicker(id);
      const pairs = new Map();
      const add = (name, symbol) => {
        const word = typeof name === 'string' ? name.trim() : '';
        if (word.length >= 2 && /^[가-힣][가-힣A-Za-z0-9&]*$/.test(word) && !COMMON_WORD_NAMES.has(word) && !pairs.has(word)) pairs.set(word, symbol);
      };
      for (const [symbol, entry] of Object.entries(registry)) {
        if (!known(symbol)) continue;
        add(entry?.kr, symbol);
        for (const alias of Array.isArray(entry?.alt) ? entry.alt : []) add(alias, symbol);
      }
      for (const [code, row] of Object.entries(korean)) {
        const listed = typeof root?._aioNormalizeTickerInput === 'function' ? String(root._aioNormalizeTickerInput(code) || '') : '';
        if (listed.startsWith(code) && known(listed)) add(row?.name, listed);
      }
      const list = [...pairs].sort((a, b) => b[0].length - a[0].length);
      nameCache = { size, list, map: pairs, pattern: list.length ? new RegExp(`(?<![가-힣A-Za-z0-9])(${list.map(([name]) => escapeRegExp(name)).join('|')})(?![A-Za-z0-9])`, 'g') : null };
      return list;
    },
    namePattern() { this.names(); return nameCache.pattern; },
    nameSymbol(name) { return nameCache.map.get(name) || null; },
    route: (label) => routes.get(label) || null,
    pointers
  };
}

function symbolLink(symbol, label) {
  return `<a class="lch-ent" href="#ticker?sym=${encodeURIComponent(symbol)}" title="${escapeAttr(`${symbol} 종목 화면`)}">${label}</a>`;
}

function linkSymbols(text, resolver, seen) {
  return text.replace(CANDIDATE, (whole, dollar, word, at, source) => {
    const end = at + whole.length;
    const after = source.slice(end);
    const glued = /^[가-힣]+/.exec(after)?.[0];
    if (glued && !PARTICLES.has(glued)) return whole;
    const symbol = resolver.symbol(word);
    if (!symbol || !SYMBOL_SHAPE.test(symbol) || seen.has(`sym:${symbol}`)) return whole;
    const before = source.slice(Math.max(0, at - NEAR), at);
    const named = () => resolver.named(symbol, before, after.slice(0, NEAR));
    const code = /^\d/.test(word);
    const ok = dollar ? !code
      : code ? /\.K[SQ]$/.test(word) || named()
        : resolver.plain(word, after.slice(0, NEAR)) || named();
    if (!ok) return whole;
    seen.add(`sym:${symbol}`);
    return symbolLink(symbol, whole);
  });
}

// A company written by its Korean name ("엔비디아", "삼성전자는") opens the same screen its symbol would.
function linkNames(text, resolver, seen) {
  const pattern = typeof resolver.namePattern === 'function' ? resolver.namePattern() : null;
  if (!pattern) return text;
  return text.replace(pattern, (name, _word, at, source) => {
    const glued = /^[가-힣]+/.exec(source.slice(at + name.length))?.[0];
    if (glued && !PARTICLES.has(glued)) return name;
    const symbol = resolver.nameSymbol(name);
    if (!symbol || !SYMBOL_SHAPE.test(symbol) || seen.has(`sym:${symbol}`)) return name;
    seen.add(`sym:${symbol}`);
    return symbolLink(symbol, name);
  });
}

// The 종목 screen shows one company, so its pointer opens the company this paragraph named; without one it stays text
// (the bare route would open whichever company was looked at last).
function linkPointers(text, resolver, seen) {
  const pattern = pointerPattern(resolver.pointers || []);
  if (!pattern) return text;
  return text.replace(pattern, (label) => {
    const route = resolver.route(label);
    if (!route || !ROUTE_ID.test(route) || seen.has(`route:${route}`)) return label;
    const named = route === 'ticker' ? [...seen].find((key) => key.startsWith('sym:'))?.slice(4) : '';
    if (route === 'ticker' && !named) return label;
    seen.add(`route:${route}`);
    return `<a class="lch-ent" href="#${route}${named ? `?sym=${encodeURIComponent(named)}` : ''}" title="${escapeAttr(`${label} 화면`)}">${label}</a>`;
  });
}

const ANCHOR = /(<a [^>]*>[^<]*<\/a>)/;
// Names, then symbols, then screens: a later pass never reads inside a link an earlier one wrote.
const PASSES = [linkNames, linkSymbols, linkPointers];

/**
 * Tokens → HTML with the named tickers and screens linked. A token is { text } (escaped text, eligible) or
 * { text, skip: true } (markup, code, an existing link: copied unchanged). `seen` holds what this paragraph already
 * linked, so a symbol or screen is linked once per paragraph across the paragraph's lines.
 */
export function linkify(tokens, resolver, seen = new Set()) {
  let out = '';
  for (const token of Array.isArray(tokens) ? tokens : []) {
    const text = String(token?.text ?? '');
    if (token?.skip || !resolver) { out += text; continue; }
    // A bare address stays as written.
    out += text.split(/((?:https?:\/\/|www\.)[^\s<]+)/i).map((piece, n) => (n % 2 ? piece
      : PASSES.reduce((html, pass) => html.split(ANCHOR).map((part, i) => (i % 2 ? part : pass(part, resolver, seen))).join(''), piece))).join('');
  }
  return out;
}

/** Rendered inline HTML → tokens: tags, and the text inside <a> and <code>, are skipped. */
export function htmlTokens(html) {
  const tokens = [];
  let inside = 0;
  for (const part of String(html ?? '').split(/(<[^>]*>)/)) {
    if (!part) continue;
    if (part.startsWith('<')) {
      const [, close, tag] = /^<(\/?)([A-Za-z]+)/.exec(part) || [];
      const quoted = ['a', 'code'].includes(String(tag).toLowerCase());
      if (quoted && !close) inside += 1;
      else if (quoted) inside = Math.max(0, inside - 1);
      tokens.push({ text: part, skip: true });
    } else tokens.push({ text: part, skip: inside > 0 });
  }
  return tokens;
}

/** A table cell of figures only (no Latin or Hangul word) is left as written. */
export const isFigureCell = (text) => !/[A-Za-z가-힣]/.test(String(text ?? '').replace(/&[a-z]+;/g, ''));

// On a phone the panel covers the screen, so following an answer link closes it to show the screen it opened.
export function installAnswerLinkClose(documentRef, close) {
  const msgs = documentRef?.getElementById?.('ai-panel-msgs');
  if (!msgs || msgs._aioAnswerLinks) return;
  msgs._aioAnswerLinks = true;
  msgs.addEventListener('click', (event) => {
    const link = event.target?.closest?.('a.lch-ent, a.ai-answer-link');
    const panel = documentRef.getElementById('ai-panel');
    const view = documentRef.defaultView;
    if (link && panel && view && panel.getBoundingClientRect().width >= view.innerWidth * 0.9) setTimeout(close, 0);
  });
}
