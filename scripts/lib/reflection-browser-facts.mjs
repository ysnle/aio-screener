// The fact extractor of scripts/ci-reflection-browser-sweep.mjs. The node sweep's helpers (scripts/lib/reflection-*.mjs)
// export no extractor of printed text, so this is a minimal one of its own: from a rendered text unit it reads
// (subject, measure, window, value, date) tuples, where
//   subject  an instrument the unit names (src/domain/instruments/market-instruments.js MARKET_INSTRUMENTS labels and
//            names, the screener universe's symbols and names), else the route's own subject (the 종목 company);
//   measure  the nearest measure word before the number (MEASURES below), else the unit's kind (signed % = 등락률);
//   window   a period word or a M/D date near the number;
//   value    the number with its unit class (%, 원, $, 배, pt, bp, %p) and printed digits.
// Facts of one key printed by two different blocks are compared ("one page, one basis"); a value outside the rounding
// of both printings is a disagreement. A table of dated rows is not one fact: two dated facts on different dates are
// different facts and are not compared.
import { MARKET_INSTRUMENTS } from '../../src/domain/instruments/market-instruments.js';

// measure word → canonical measure. Longer words first so 'Forward PER' wins over 'PER'.
const MEASURES = [
  ['선행 PER', 'Forward PER'], ['Forward PER', 'Forward PER'], ['포워드 PER', 'Forward PER'], ['PER', 'PER'], ['PBR', 'PBR'], ['PSR', 'PSR'], ['EV/EBITDA', 'EV/EBITDA'],
  ['배당수익률', '배당수익률'], ['배당 수익률', '배당수익률'], ['시가총액', '시가총액'], ['시총', '시가총액'],
  ['영업이익률', '영업이익률'], ['순이익률', '순이익률'], ['매출 성장', '매출 성장'], ['매출성장', '매출 성장'], ['영업이익', '영업이익'], ['순이익', '순이익'], ['매출', '매출'], ['EPS', 'EPS'], ['ROE', 'ROE'],
  ['매출총이익률', '매출총이익률'], ['52주 고점 대비', '52주 고점 대비'], ['200일선', '200일선 거리'], ['120일선', '120일선 거리'], ['60일선', '60일선 거리'], ['50일선', '50일선 거리'], ['20일선', '20일선 거리'], ['이동평균', '이평 거리'], ['변동성', '변동성'], ['하루 변동', '변동성'], ['고점 대비', '52주 고점 대비'], ['목표가', '목표가'], ['RSI', 'RSI'], ['거래대금', '거래대금'],
  ['종가', '종가'], ['현재가', '현재가'], ['시간외', '시간외'], ['장전', '장전'], ['프리마켓', '장전'], ['애프터마켓', '시간외'],
  ['등락률', '등락률'], ['수익률', '수익률'], ['변동률', '등락률'],
  ['다음 실적', '다음 실적'], ['실적 발표', '실적 발표'], ['발표 예정', '실적 발표'],
  ['점수', '점수'], ['순위', '순위'], ['확률', '확률'], ['금리', '금리'], ['환율', '환율']
].sort((a, b) => b[0].length - a[0].length);
const WINDOWS = [
  ['연초 대비', 'YTD'], ['YTD', 'YTD'], ['52주', '52주'], ['1년', '1년'], ['6개월', '6개월'], ['3개월', '3개월'], ['1개월', '1개월'], ['한 달', '1개월'], ['20일', '20일'],
  ['1주', '1주'], ['주간', '1주'], ['5일', '5일'], ['전일 대비', '1일'], ['하루', '1일'], ['오늘', '1일'], ['월간', '1개월']
].sort((a, b) => b[0].length - a[0].length);
// Words between a name and its number that make the number another subject's.
const QUALIFIER = /선물|동일가중|업종 평균|섹터 평균|평균|중앙값|상위|하위|외국인|기관|개인|대비 초과|종목|비중|중화권|미주|유럽|부문|세그먼트|제품|서비스|연구개발/;
// A fiscal period written before a figure (2025년, FY2025, 2025 3분기, Q3) dates it.
const PERIOD = /Q[1-4]\s?FY\s?20\d{2}|FY\s?20\d{2}(?:\s?Q[1-4])?|20\d{2}-\d{2}(?:-\d{2})?|20\d{2}년?(?:\s?(?:[1-4]분기|Q[1-4]|상반기|하반기))?|[1-4]분기|최근 4개 분기|최근 회계연도|직전 회계연도|\bTTM\b/g;
const periodOf = (raw) => (/최근 4개 분기|\bTTM\b/.test(raw) ? 'TTM' : /회계연도/.test(raw) ? 'FY-latest' : /^20\d{2}-\d{2}/.test(raw) ? raw.slice(0, 7) : raw.replace(/\s+/g, ''));
// Flow figures (a period's revenue, profit, EPS) are compared only when both printings name the same period.
const FLOW = new Set(['매출', '영업이익', '순이익', 'EPS', '매출 성장', '영업이익률', '순이익률', 'ROE']);
const EVENT_MEASURES = new Set(['다음 실적', '실적 발표']);
// Words that look like tickers but are not (the app's own list is src/domain/instruments/question-words.js; this is the
// subset that appears in screen copy).
const NOT_TICKERS = new Set(['AI', 'API', 'SEC', 'FOMC', 'FED', 'PER', 'PBR', 'PSR', 'EPS', 'ROE', 'RSI', 'ETF', 'YTD', 'KST', 'ET', 'US', 'KR', 'USD', 'KRW', 'CPI', 'PCE', 'GDP', 'PMI', 'MA', 'EMA', 'OK', 'IT', 'IPO', 'CEO', 'Q1', 'Q2', 'Q3', 'Q4', 'TTM', 'EV', 'EBITDA', 'VIX', 'DXY', 'WTI', 'BTC', 'ETH', 'NAV', 'AUM', 'M2', 'HY', 'IG', 'DM', 'EM', 'PE', 'FX', 'QE', 'QT', 'GAAP', 'PDF', 'MACD', 'ATR', 'OBV', 'RRG', 'TOP', 'NEW', 'ON', 'OFF', 'UP', 'ALL']);

const MARKET_KIND = new Map(MARKET_INSTRUMENTS.map((item) => [item.symbol, item.kind === 'volatility' ? 'index' : item.kind]));
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The instrument dictionary: { re, map } — one regex over every word and word → canonical symbol. `universe` is [{ sym, name }].
 * Market instruments by label and by every name of 2+ characters; companies by symbol (as a whole word) and by name.
 */
export function buildInstrumentIndex(universe = []) {
  const entries = [];
  for (const item of MARKET_INSTRUMENTS) {
    const words = [...new Set([item.label, ...item.names].filter((w) => w && w.length >= 2 && !['코인', '금값', '은값'].includes(w)))];
    entries.push({ key: item.symbol, words });
  }
  for (const row of universe) {
    const sym = String(row.sym || '').toUpperCase();
    if (!sym) continue;
    const words = [];
    if (/^\d{6}\.K[SQ]$/.test(sym)) words.push(sym.slice(0, 6));
    else if (sym.length >= 2 && !NOT_TICKERS.has(sym)) words.push(sym);
    const name = String(row.name || '').trim();
    if (name.length >= 2 && !/^[A-Z]{1,4}$/.test(name)) words.push(name);
    if (words.length) entries.push({ key: sym, words });
  }
  // One alternation over every word (longest first), whole words only; a word two entries share stays with the first.
  const map = new Map();
  for (const e of entries) for (const w of e.words) if (!map.has(w)) map.set(w, e.key);
  const words = [...map.keys()].sort((x, y) => y.length - x.length);
  return { map, re: new RegExp(`(?<![A-Za-z0-9가-힣])(?:${words.map(esc).join('|')})(?![A-Za-z])`, 'g') };
}

/** Mentions of instruments in a text: [{ key, at, end }], longest match first at a position. */
export function mentionsIn(text, index) {
  const out = [];
  index.re.lastIndex = 0;
  for (let m = index.re.exec(text); m; m = index.re.exec(text)) out.push({ key: index.map.get(m[0]), at: m.index, end: m.index + m[0].length, word: m[0] });
  return out;
}

// A number with its sign, grouping and unit. Units: %p before %; 원/달러/$/배/pt/bp/조/억/만.
const NUMBER = /([+\-−▲▼]?)\s?(\$)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s?(%p|%|원|달러|배|(?<![A-Za-z])(?:pt|bp)(?![A-Za-z])|조|억|만)?/g;
const MD = /(?<![\d/])(\d{1,2})\/(\d{1,2})(?![\d/])/g;

/** Facts printed in one unit's text. `pageSubject` is the route's own subject (or null). */
export function factsOf(text, { index, pageSubject = null, loose = false } = {}) {
  const facts = [];
  if (!text || !/\d/.test(text)) return facts;
  const mentions = mentionsIn(text, index);
  const dates = [...text.matchAll(MD)].map((m) => ({ at: m.index, end: m.index + m[0].length, md: `${m[1]}/${m[2]}` }));
  // Calendar dates and ranges written in full (2026-06-02, 26.06.02, 2026-05~07) are no figures.
  const blanks = [...text.matchAll(/\d{4}-\d{2}(?:-\d{2})?(?:~\d{2,4}(?:-\d{2})*)?|\d{2}\.\d{2}\.\d{2}|\d{1,2}:\d{2}(?::\d{2})?/g)].map((m) => ({ at: m.index, end: m.index + m[0].length }));
  NUMBER.lastIndex = 0;
  for (let m = NUMBER.exec(text); m; m = NUMBER.exec(text)) {
    const at = m.index, end = at + m[0].length;
    // Skip numbers that are part of a date, a time, a year or a ticker/code.
    if (dates.some((d) => at < d.end && end > d.at) || blanks.some((d) => at < d.end && end > d.at)) continue;
    const after = text.slice(end, end + 2), before = text.slice(Math.max(0, at - 1), at);
    if (/^[:/]\d/.test(after) || /[:/A-Za-z]$/.test(before) || /^[A-Za-z]/.test(after)) continue;
    const unit = m[5] || (m[2] ? '$' : '');
    const intPart = m[3].replace(/,/g, '');
    if (!unit && /^(19|20)\d{2}$/.test(intPart)) continue; // a year
    if (!unit && !m[4] && !/,/.test(m[3]) && Number(intPart) < 10) continue; // bare small counts ("3개", "1위") carry no fact
    if (/^(개|위|건|명|곳|일|주|년|월|분|시|초|차|번|종목|거래일|세션|구간|관측|회|표본)/.test(text.slice(end, end + 3).trim())) continue;
    // A threshold or a condition ("20 아래로", "+2% 이상이면", "중립까지 +3.3%", "15~20") states a rule, not a reading.
    if (/^\s?(?:이상|이하|미만|초과|아래|위로|위에서|밑|넘|까지|선을|~)/.test(text.slice(end, end + 5)) || /(?:까지|~)\s?$/.test(text.slice(Math.max(0, at - 4), at))) continue;
    const sign = m[1] === '-' || m[1] === '−' || m[1] === '▼' ? -1 : 1;
    let value = sign * Number(`${intPart}${m[4] ? `.${m[4]}` : ''}`);
    if (!Number.isFinite(value)) continue;
    const digits = m[4] ? m[4].length : 0;
    if (mentions.some((x) => at < x.end && end > x.at)) continue; // a number inside a name (S&P 500, 나스닥 100)
    let clauseStart = 0;
    for (const b of text.slice(0, at).matchAll(/[|·;,]|\.\s|\s-\s|\(/g)) clauseStart = b.index + b[0].length;
    // Subject: the nearest mention before the number in its clause, with no other number between them; else the unit's
    // only instrument; else the page's own subject. A qualifier between name and number (선물, 동일가중, 업종 평균 ...)
    // makes it another subject.
    const prior = mentions.filter((x) => x.end <= at && at - x.end <= 40 && !/\d/.test(text.slice(x.end, at).replace(/^\s*\d{2,3}\b/, ''))).at(-1);
    const keys = new Set(mentions.map((x) => x.key));
    let subject = prior?.key || (keys.size === 1 ? mentions[0].key : !mentions.length ? pageSubject : null);
    if (!subject) continue;
    const from = prior ? prior.end : clauseStart;
    const between = text.slice(Math.max(from, at - 30), at);
    const qualifier = between.match(QUALIFIER) || (prior && text.slice(prior.end, prior.end + 4).match(/^\s?선물/));
    if (qualifier) subject = `${subject}~${qualifier[0].trim()}`;
    let measure = null;
    // The measure: a word right after the number in parentheses ("7,590(50일선)"), else between name and number, else
    // just before the name in its clause ("200일선은 S&P 500 7,357").
    const after12 = text.slice(end, end + 14);
    const zone = text.slice(Math.max(clauseStart, at - 40), at);
    for (const [word, canon] of MEASURES) { if (/^\s?\(/.test(after12) && after12.includes(word)) { measure = canon; break; } }
    if (!measure) for (const [word, canon] of MEASURES) { if (between.includes(word)) { measure = between.includes(`${word}의`) ? `${canon} 대비 비율` : canon; break; } }
    if (!measure && prior) for (const [word, canon] of MEASURES) { if (zone.slice(0, Math.max(0, prior.at - Math.max(clauseStart, at - 40))).includes(word)) { measure = canon; break; } }
    if (!measure) {
      // A measure made the sentence's topic ("200일선은 S&P 500 7,357, 나스닥 100 28,110") covers its whole list.
      let sentence = 0;
      for (const b of text.slice(0, at).matchAll(/[|·;]|\.\s/g)) sentence = b.index + b[0].length;
      const head = text.slice(sentence, at);
      for (const [word, canon] of MEASURES) { if (new RegExp(`${word.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?:은|는|:)\\s`).test(head)) { measure = canon; break; } }
    }
    const explicit = !!measure;
    if (!measure && !unit && MARKET_KIND.has(subject)) measure = MARKET_KIND.get(subject) === 'fx' ? '환율' : '지수';
    if (!measure) measure = unit === '%' && m[1] ? '등락률' : unit === '배' ? 'multiple' : unit === '원' || unit === '$' || unit === '달러' ? '가격' : unit === 'pt' ? '지수' : unit === 'bp' || unit === '%p' ? '변화폭' : null;
    if (!measure) continue;
    // A number in a unit that names no instrument belongs to the page's subject only when a measure word says what it is
    // (a table cell "+2.3%" is some row's, not the company's).
    if (!prior && !mentions.length && !explicit && !loose) continue;
    let win = null;
    const near = text.slice(Math.max(from, at - 24), Math.min(text.length, end + 8));
    const sessions = near.match(/(\d+)\s?거래일/);
    if (sessions) win = `${sessions[1]}거래일`;
    else for (const [word, canon] of WINDOWS) if (near.includes(word)) { win = canon; break; }
    let sentenceStart = 0;
    for (const b of text.slice(0, at).matchAll(/[|·;]|\.\s|\s-\s/g)) sentenceStart = b.index + b[0].length;
    const clause = text.slice(clauseStart, at);
    const periodRaw = [...text.slice(sentenceStart, at).matchAll(PERIOD)].at(-1)?.[0] || null;
    const period = periodRaw ? periodOf(periodRaw) : null;
    const ownDate = text.slice(end, end + 8).match(/^\s?\((\d{1,2})\/(\d{1,2})\)/);
    const date = ownDate ? `${ownDate[1]}/${ownDate[2]}` : dates.filter((d) => d.end <= at && d.at >= sentenceStart && at - d.end <= 80).at(-1)?.md || period;
    const unitClass = unit === '달러' ? '$' : unit === '조' || unit === '억' || unit === '만' ? `scale:${unit}` : unit;
    facts.push({ subject, measure, window: win, unit: unitClass, value, digits, date, at, snippet: text.slice(Math.max(0, at - 40), Math.min(text.length, end + 20)) });
  }
  // Event dates: "다음 실적 12/3" is a fact whose value is the date.
  for (const d of dates) {
    const window20 = text.slice(Math.max(0, d.at - 20), d.at);
    const measure = [...EVENT_MEASURES].find((w) => window20.includes(w));
    if (!measure) continue;
    const prior = mentions.filter((x) => x.end <= d.at && d.at - x.end <= 60).at(-1);
    const subject = prior?.key || (new Set(mentions.map((x) => x.key)).size === 1 ? mentions[0].key : pageSubject);
    if (subject) facts.push({ subject, measure, window: null, unit: 'date', value: d.md, digits: 0, date: null, at: d.at, snippet: text.slice(Math.max(0, d.at - 30), d.end + 10) });
  }
  return facts;
}

const keyOf = (f) => `${f.subject}|${f.measure}|${f.window || '-'}|${f.unit}`;
/** Two printed numbers are one value when each lies within the other's rounding. */
export function sameValue(a, b) {
  if (a.unit === 'date') return a.value === b.value;
  const tol = 0.5 * 10 ** -Math.min(a.digits, b.digits) + 1e-9;
  return Math.abs(a.value - b.value) <= tol;
}

/**
 * Pairwise comparison of the facts of one page state. Units of one block are not compared with each other (a block is
 * one writer); a pair is two blocks. Returns { facts, pairs, disagreements: [{ key, kind, A, B }] }.
 */
export function comparePage(units, { index, pageSubject = null, maxExamples = 40 } = {}) {
  const all = [];
  for (const u of units) for (const f of factsOf(u.text, { index, pageSubject })) all.push({ ...f, block: u.block, kind: u.kind, unitText: u.text });
  const byKey = new Map();
  for (const f of all) { const k = keyOf(f); if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(f); }
  let pairs = 0;
  const disagreements = [];
  for (const [key, list] of byKey) {
    const blocks = [...new Set(list.map((f) => f.block))];
    if (blocks.length < 2) continue;
    // One representative per (block, value, date): repeated printings in one block add nothing.
    const reps = [];
    const seen = new Set();
    for (const f of list) { const s = `${f.block}|${f.value}|${f.date}`; if (!seen.has(s)) { seen.add(s); reps.push(f); } }
    for (let i = 0; i < reps.length; i += 1) for (let j = i + 1; j < reps.length; j += 1) {
      const a = reps[i], b = reps[j];
      if (a.block === b.block) continue;
      if (a.date && b.date && a.date !== b.date && !EVENT_MEASURES.has(a.measure)) continue; // two dated rows: two facts
      if (FLOW.has(a.measure) && !(a.date && b.date)) continue; // an undated flow figure names no period
      pairs += 1;
      if (sameValue(a, b)) continue;
      disagreements.push({ key, kind: a.unit === 'date' ? 'two dates for one event' : 'two values', A: { block: a.block, value: a.value, date: a.date, via: a.kind, snippet: a.snippet }, B: { block: b.block, value: b.value, date: b.date, via: b.kind, snippet: b.snippet } });
    }
  }
  return { facts: all, pairs, disagreements: disagreements.slice(0, Math.max(maxExamples, 0)), disagreementCount: disagreements.length };
}

/** "종가" printed on a value: true when the unit labels the figure as a close (M/D 종가, 종가 기준, 마감). */
export const CLOSE_WORD = /종가|마감 값|마감가|장 마감 기준/;
export const LIVE_WORD = /실시간|현재가|장중|지연 시세|시세 \d|분 전|방금/;
