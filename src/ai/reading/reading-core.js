// The AI reading contract shared by both lanes: the per-screen readings the producer writes once per close
// (scripts/lib/screen-reading.mjs, scripts/producer/screen-readings.mjs) and the per-subject readings the browser asks for
// when a reader opens a stock, a chart or the portfolio (src/ai/reading/subject-reading.js). One instruction, one prompt
// shape, one figure check: a number or date the fact packet does not carry blocks; interpretation only warns.
//
// Browser-safe and pure: no node: imports, no DOM, no clock.
import { printedValueAgrees } from '../../domain/shared/figure-agreement.js';
import { stripReadingPublishers } from '../../domain/content/publisher-attribution.js';
import { READING_LIMITS, readingLimitsOf } from '../../domain/ai/reading-limits.js';
import { shortDate as md } from '../../domain/content/date-labels.js';
import { CHANNEL_CLAIM_MARK } from '../../domain/news/channel-claims.js';

export const READING_MAX_CHARS = READING_LIMITS.chars; // two blocks of 130–230 characters with room for a long proper name
export const READING_MIN_CHARS = 60;
// Raised whenever a blocking check below changes, so a reading kept by a browser under the older check is asked again.
export const READING_CHECK_VERSION = 'c2';
export const READING_SECTIONS = Object.freeze({ rules: '[규칙]', facts: '[사실 묶음]', retry: '[다시 쓰기]' });
export const PROMPT_LABEL = /\[(?:규칙|사실\s?묶음|다시\s?쓰기)\]/;

// The instruction every reading opens with: the same text for every screen, subject and day (a cacheable prefix). It asks
// for an argument, not a recital — the packet is the evidence, the reading is the line of reasoning through it.
export const READING_RULES = [
  READING_SECTIONS.rules,
  '투자 리서치 화면 맨 위에 붙는 AI 해석을 한국어로 씁니다. 아래 사실 묶음이 이 화면이 보여 주는 사실 전부입니다. 할 일은 숫자를 다시 읽어 주는 것이 아니라 사실들을 하나의 추론으로 잇는 것입니다.',
  '- 첫 문장은 판단입니다: 이 화면의 사실이 지금 말하는 것을 한 문장으로 씁니다.',
  '- 이어서 한 줄기로 잇습니다: 무슨 일이 있었나 → 왜 중요한가 → 지금 가격이 이미 무엇을 반영했는지 비교 근거가 있으면 설명하고 없으면 관측에 한정합니다 → 무엇이 확인되면 이 판단이 굳어지고 무엇이 나오면 바뀌나.',
  '- 이 흐름에 맞지 않는 사실이 묶음에 있으면 하나를 골라 "다만"으로 짚습니다. 엇갈림을 숨기지 않습니다.',
  '- 수치는 판단을 받치는 것만 고릅니다(블록마다 2~4개, 한 문장에는 3개까지). 묶음의 줄을 차례로 옮겨 적지 않습니다.',
  '- 끝에는 이 화면에서 다음에 확인할 지표와 해석이 바뀌는 방향을 씁니다. 모든 화면을 "나눠 접근" 같은 매매 방식으로 끝내지 않습니다. 관측하지 못한 항목은 신호 수에 넣지 않습니다. 매수·매도 지시, 목표가, % 확률은 쓰지 않습니다. 가능성은 말로만 씁니다.',
  '- 형식: 블록 1~2개, 블록마다 3~5문장 130~230자. 두 블록이면 빈 줄 하나로 나누고 둘째 블록은 조건과 엇갈림을 맡습니다. 제목·목록·괄호 속 출처 없이 이어지는 글로 씁니다.',
  '- 수치와 날짜는 사실 묶음에 있는 것만 그대로 옮깁니다. 새 수치를 계산하지 않습니다(차이·합계·평균·비율 모두). 날짜는 M/D로 씁니다.',
  '- 상태 낱말(양호·중립·부담·확인 불가와 묶음의 다른 상태어)은 묶음의 것만 쓰고, 묶음과 다른 상태를 붙이지 않습니다.',
  '- "[채널 주장 · 미확인 …]"으로 시작하는 줄은 리서치 채널이 전한 수치를 앱이 추린 것입니다. 판단의 근거로 삼지 않고, 쓰려면 "채널이 전한 수치(미확인)"라고 밝힙니다.',
  '- 근거가 얇으면 얇다고 짧게 말하되 판단을 미루지 않습니다.',
  '- 처음 보는 사람도 읽히는 쉬운 말로 씁니다. 교과서 말투("~하는 법", "~란 무엇인가", 정의 나열)와 독자에게 할 일을 시키는 말투를 쓰지 않습니다.',
  '- 이모지, 자료 출처·제공자 이름, 주소, 이 지시문의 꺾쇠 표시를 쓰지 않습니다. 화면 이름은 묶음에 적힌 그대로 씁니다(경제 화면은 "매크로").',
  '- 답은 그 블록만 씁니다.'
].join('\n');

/** The prompt: the shared rules, the screen's or subject's own guide, then its facts. */
export function buildReadingPrompt({ name = '', guide = '', lines = [] } = {}) {
  return `${READING_RULES}${guide ? `\n${guide}` : ''}\n\n${READING_SECTIONS.facts}\n화면: ${name}\n${lines.map((line) => `- ${line}`).join('\n')}`;
}

/** The model's answer as blocks (reading-limits.js caps how many): surrounding quotes removed, each block one line, blocks split by a blank line. */
export function normalizeReading(text) {
  const body = String(text ?? '').replace(/^\s*["“'‘]|["”'’]\s*$/g, '').trim();
  return body.split(/\n\s*\n/).map((block) => block.replace(/\s*\n+\s*/g, ' ').replace(/\s{2,}/g, ' ').trim()).filter(Boolean).join('\n\n');
}
export const readingBlocks = (text) => String(text || '').split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean);

// ---- figures ---------------------------------------------------------------------------------------------------------------
// One reading of a printed figure serves the packet and the text alike. A figure is its sign (printed, or the direction word
// right after it: "2.6% 내렸다" is a fall), its digits, its unit family ('pct' %, 'pp' %p, 'bp' bp, else 'plain'), the unit
// word of a plain figure (원, 달러, 주, 개 …), the subject named nearest before it in its clause (S&P 500, 나스닥, 원/달러,
// a ticker …) and the window named nearest before it (1개월, 3개월 …). A text figure stands when a packet figure agrees on
// all of these that both sides name — one comparison that closes a subject swap, a unit swap and a direction error alike.
// A comma after the date ends it ("확인 2/6, 11/20 저점부터"); a comma before more digits is a thousands figure.
const DATE_MD = /(?<![\d.,/])(\d{1,2})\s?\/\s?(\d{1,2})(?![\d./%]|,\d)|(\d{1,2})월\s?(\d{1,2})일/g;
const FIGURE = /(?<![\d.,A-Za-z])([+\-−]?)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(?![\d,])\s?(%p|%\s?포인트|%|(?<![A-Za-z])bps?(?![A-Za-z]))?/g;
const MONTH_DAY = Object.freeze({ months: 12, days: 31 });
const familyOf = (unit) => !unit ? 'plain' : /^%(?:p|\s?포인트)$/.test(unit) ? 'pp' : unit === '%' ? 'pct' : 'bp';
// The unit word right after a plain figure; '억 달러' reads as one unit. '주' is both shares and weeks: the comparison is by
// the word, so "52주" meets "52주" and never "52%".
const UNIT_WORD = /^\s?((?:억|조|만)\s?(?:달러|원|엔|주)?|거래일|개월|달러|원|엔|주|개|곳|배|일|년|명|건|(?<![A-Za-z])bp(?![A-Za-z])|포인트|(?<![A-Za-z])pt(?![A-Za-z]))/;
const UNIT_ALIAS = Object.freeze({ pt: '포인트' });
// A direction word after the figure (a particle may sit between). Size words without a direction (내외, 안팎) are not read.
const DIRECTION_AFTER = /^\s?(?:%p|%)?\s?(?:로|으로|가|이|를|의|만큼|넘게|가까이|가량|씩|대)?\s?(?:(올(?:랐|라|린|른|르)|오르|상승|뛰(?:었|어|며)|뛴|반등|급등|강세|늘(?:었|어|며)|증가)|(내(?:렸|린|려|리)|하락|떨어|밀(?:렸|린|려)|빠(?:졌|진|져)|급락|약세|줄(?:었|어|며)|감소))/;
// The named subjects a figure can belong to. Names are masked before figures are read, so "S&P 500" or "10년물" never
// counts as a figure. A ticker is any capital token the packet itself names, except common acronyms.
// 동일가중 leads S&P 500 so "동일가중 S&P 500" is one subject, never the cap-weighted index.
const SUBJECT_FORMS = Object.freeze([
  ['동일가중', /동일\s?가중(?:\s?(?:지수|S&P\s?500))?/g],
  ['S&P 500', /S&P\s?500|에스앤피\s?500/g], ['나스닥', /나스닥(?:\s?100|\s?종합)?/g], ['다우', /다우(?:\s?존스)?/g], ['러셀 2000', /러셀\s?2000|러셀/g],
  ['코스피', /코스피|(?<![A-Za-z])KOSPI(?![A-Za-z])/g], ['코스닥', /코스닥|KOSDAQ/g], ['닛케이', /닛케이|니케이/g],
  ['달러지수', /달러\s?지수|(?<![A-Za-z])DXY(?![A-Za-z])/g], ['원/달러', /원\s?[/·]\s?달러|달러\s?[/·]\s?원|원화\s?환율|원\s?달러\s?환율/g], ['엔/달러', /엔\s?[/·]\s?달러|달러\s?[/·]\s?엔|엔화/g],
  ['10년물', /(?<!\d)10년(?:물|\s?만기|\s?국채(?:\s?금리)?|\s?금리)/g], ['2년물', /(?<!\d)2년(?:물|\s?만기|\s?국채(?:\s?금리)?|\s?금리)/g], ['30년물', /(?<!\d)30년(?:물|\s?만기|\s?국채(?:\s?금리)?)/g],
  ['VIX', /(?<![A-Za-z])VIX(?![A-Za-z])|변동성\s?지수/g], ['금', /금값|금\s?가격|금\s?선물|국제\s?금값/g], ['유가', /유가(?!증권)|(?<![A-Za-z])WTI(?![A-Za-z])|브렌트|원유/g], ['비트코인', /비트코인|(?<![A-Za-z])BTC(?![A-Za-z])/g],
  ['실업률', /실업률/g], ['CPI', /(?<![A-Za-z])CPI(?![A-Za-z])|소비자\s?물가/g], ['PCE', /PCE/g], ['비농업 고용', /비농업(?:\s?고용)?/g]
]);
const NOT_TICKERS = new Set(['AI', 'ETF', 'EPS', 'PER', 'PBR', 'PSR', 'ROE', 'ROIC', 'ROA', 'FCF', 'EV', 'EBITDA', 'FOMC', 'GDP', 'ISM', 'PMI', 'IPO', 'CEO', 'US', 'KR',
  'YTD', 'RSI', 'MACD', 'SMA', 'EMA', 'ATR', 'OBV', 'AAII', 'TTM', 'YOY', 'QOQ', 'USD', 'KRW', 'JPY', 'EUR', 'CNN', 'API', 'RPO', 'SEC', 'FRED', 'M2', 'HY', 'IG', 'OAS', 'BOJ', 'ECB', 'PPI', 'JOLTS']);
const TICKER = /(?<![A-Za-z0-9&])[A-Z][A-Z0-9]{1,4}(?:\.[A-Z]{1,2})?(?![A-Za-z0-9&])/g;
const WINDOW = /(?<![\d.])(\d{1,3})\s?(개월|거래일|주(?!\s?(?:장중|고점|저점|신고가|신저가))|년(?!물))|연초\s?이후|(?<![A-Za-z])YTD(?![A-Za-z])|주간|월간/g;
const CLAUSE_BREAK = /[,，;；·]|(?<=[가-힣])(?:고|며|지만|으나|는데|면서|반면|동안)\s|\s(?:반면|다만|한편)\s/g;
const PACKET_ITEM_BREAK = /\s·\s|[;；]/g;
// Words that may stand between a subject and its figure without ending the binding ("나스닥은 이날 +4.2%"); any other
// Hangul word between them ("나스닥 100 상승은 반도체 +4.2%") names something else, and the figure is left unbound.
const BINDING_FILLER = /\d+\s?(?:개월|거래일|일|주|년)|이날|하루|어제|오늘|전날|당일|종가|기준|지수|동안/g;
const UNNAMED_WORD = /[가-힣]{2,}\s/;
// A count written as a fraction in a packet ("공포 쪽 5/6", "다른 시장 확인 2/6"): its two counts stand as figures too.
const FRACTION_LEAD = /(?:쪽|확인|요소)\s?$/;
// Text inside brackets that carries a channel claim: a channel line's figure stands only where the sentence says so.
const UNCONFIRMED_SAID = /미확인|채널(?:이|에서)?\s?(?:전한|주장)/;

/** Each named subject's span in `body` ({ name, start, end }), longest form first; a ticker only when `tickers` holds it. */
function subjectSpans(body, tickers) {
  const spans = [];
  const taken = (start, end) => spans.some((span) => start < span.end && end > span.start);
  for (const [name, form] of SUBJECT_FORMS) {
    for (const match of body.matchAll(form)) if (!taken(match.index, match.index + match[0].length)) spans.push({ name, start: match.index, end: match.index + match[0].length });
  }
  for (const match of body.matchAll(TICKER)) {
    if (tickers.has(match[0]) && !taken(match.index, match.index + match[0].length)) spans.push({ name: match[0], start: match.index, end: match.index + match[0].length });
  }
  return spans.sort((a, b) => a.start - b.start);
}
/** The capital tokens a packet names (its tickers), less common acronyms. */
function packetTickers(lines) {
  const tickers = new Set();
  for (const match of lines.join('\n').matchAll(TICKER)) if (!NOT_TICKERS.has(match[0].toUpperCase())) tickers.add(match[0]);
  return tickers;
}
// The start of the sentence holding `index`, and with `clauses` of its clause: a subject or window named before it in
// another clause does not bind (a packet line binds across its commas: it is one subject's row of figures).
function scopeStart(body, index, clauses) {
  let start = Math.max(0, body.lastIndexOf('\n', index - 1) + 1, ...['. ', '? ', '! '].map((mark) => { const at = body.lastIndexOf(mark, index - 1); return at < 0 ? 0 : at + mark.length; }));
  if (!clauses) return start;
  // A packet line's window binds across its commas (one subject's row of figures) but not across its ' · ' / ';' items.
  for (const match of body.matchAll(clauses === 'packet' ? PACKET_ITEM_BREAK : CLAUSE_BREAK)) {
    const after = match.index + match[0].length;
    if (after > index) break;
    if (after > start) start = after;
  }
  return start;
}

/**
 * The figures and dates of one text (a reading, or one packet line). Dates: { text, md, month, day }. Figures: { text, sign,
 * written, places, value, family, unit, direction, conflict, subject, window, index }. `year` decides whether 2/29 exists.
 */
function figuresOf(text, { tickers = new Set(), year = null, clauses = true } = {}) {
  const body = String(text || '');
  const dates = [];
  const spans = subjectSpans(body, tickers);
  let masked = body;
  for (const span of spans) masked = `${masked.slice(0, span.start)}${' '.repeat(span.end - span.start)}${masked.slice(span.end)}`;
  masked = masked.replace(DATE_MD, (match, m1, d1, m2, d2, offset) => {
    const month = Number(m1 ?? m2), day = Number(d1 ?? d2);
    if (month < 1 || month > MONTH_DAY.months || day < 1 || day > MONTH_DAY.days) return match;
    // A month/day the calendar does not have (2/31, 4/31; 2/29 outside a leap year) is still a date the text wrote: it is
    // kept, marked impossible, and never matches.
    const real = day <= new Date(Date.UTC(year ?? 2024, month, 0)).getUTCDate();
    dates.push({ text: match, md: `${month}/${day}`, month, day, real, index: offset });
    return ' '.repeat(match.length);
  });
  const windows = [...masked.matchAll(WINDOW)].map((match) => ({ index: match.index, end: match.index + match[0].length, key: match[1] ? `${match[1]}${match[2]}` : match[0].replace(/\s/g, '') }));
  const figures = [];
  for (const match of masked.matchAll(FIGURE)) {
    // A hyphen joined to a word before it ("11/17-11/18", "S&P500-") is not a sign.
    const before = masked.slice(Math.max(0, match.index - 1), match.index);
    const printed = match[1] && !/[\dA-Za-z가-힣]/.test(before) ? (match[1] === '+' ? 1 : -1) : 0;
    const digits = Number(match[2].replace(/,/g, ''));
    const places = (match[3] || '').length;
    const written = Number(`${digits}${places ? `.${match[3]}` : ''}`);
    const end = match.index + match[0].length;
    const family = familyOf(match[4] ? match[4].replace(/s$/, '') : '');
    const after = masked.slice(end, end + 24);
    const unitMatch = family === 'plain' ? UNIT_WORD.exec(after) : null;
    const dollar = family === 'plain' && /\$\s?$/.test(masked.slice(Math.max(0, match.index - 2), match.index));
    const unitWord = unitMatch ? unitMatch[1].replace(/\s/g, '') : dollar ? '달러' : '';
    const unit = UNIT_ALIAS[unitWord] || unitWord;
    const said = DIRECTION_AFTER.exec(after.slice(unitMatch ? unitMatch[0].length : 0));
    const direction = said ? (said[1] ? 1 : -1) : 0;
    const sign = printed || direction;
    // A signed bp / %p level that is the verb's subject or end point ("인상 반영 +66bp가 줄어드는", "+62bp로 줄었습니다") moved,
    // its sign did not: no conflict. A percent change keeps the check ("-2.6%로 상승" blocks).
    const level = (family === 'bp' || family === 'pp') && /^\s?(?:으로|로|가|이)(?![가-힣])/.test(after);
    // A packet line names its subject once for the whole line, its windows item by item.
    const clause = scopeStart(masked, match.index, clauses === 'packet' ? false : clauses);
    const windowClause = clauses === 'packet' ? scopeStart(masked, match.index, 'packet') : clause;
    const binds = (span) => clauses === 'packet' || !clauses || !UNNAMED_WORD.test(masked.slice(span.end, match.index).replace(BINDING_FILLER, ''));
    const subject = [...spans].reverse().find((span) => span.end <= match.index && span.start >= clause && binds(span))?.name || null;
    const window = [...windows].reverse().find((row) => row.end <= match.index && row.index >= windowClause)?.key || null;
    figures.push({ text: match[0].trim(), sign, printed, direction, conflict: !!(printed && direction && printed !== direction && !level), written, places,
      value: sign < 0 ? -written : written, family, unit, subject, window, index: match.index });
  }
  return { dates, figures, spans, windows };
}

const yearOf = (packet) => (/^(\d{4})-/.exec(String(packet?.basis || ''))?.[1] ? Number(String(packet.basis).slice(0, 4)) : null);

/** The packet's figures and dates, read line by line with the same rules as the text; a channel claim line is marked. */
export function packetFigures(packet) {
  const lines = (packet?.lines || []).flatMap((line) => String(line ?? '').split('\n'));
  const tickers = packetTickers(lines);
  const year = yearOf(packet);
  const dates = new Set();
  const figures = [];
  for (const line of lines) {
    const channel = line.includes(CHANNEL_CLAIM_MARK);
    const read = figuresOf(line, { tickers, year, clauses: 'packet' });
    for (const row of read.dates) {
      if (row.real) dates.add(row.md);
      if (!FRACTION_LEAD.test(line.slice(Math.max(0, row.index - 4), row.index))) continue;
      for (const n of [row.month, row.day]) figures.push({ text: String(n), sign: 0, printed: 0, direction: 0, conflict: false, written: n, places: 0, value: n, family: 'plain', unit: '', subject: null, window: null, index: row.index, channel });
    }
    for (const row of read.figures) figures.push({ ...row, channel });
  }
  if (packet?.basis) dates.add(md(packet.basis));
  return { dates, figures, tickers, year };
}

// Value, family, unit word and sign: the figure as printed against one packet figure. A plain figure without a unit word
// meets any family (a level written bare); one with a unit word meets only a plain figure of that unit or of none.
function valueAgrees(figure, row) {
  if (figure.family !== 'plain' && row.family !== figure.family) return false;
  if (figure.family === 'plain' && figure.unit && (row.family !== 'plain' || (row.unit && row.unit !== figure.unit))) return false;
  if (!printedValueAgrees(figure.written, figure.places, Math.abs(row.value))) return false;
  // A packet figure with no sign and no direction (a level, a share) carries no direction to contradict.
  return !(figure.sign && row.sign && figure.sign !== row.sign);
}

/**
 * The verdict for one text figure against the packet: null when it stands, else the reason ('unsupported', 'subject',
 * 'window', 'direction'). The subject and window are held only when both sides name them: a figure whose value the
 * packet gives only under other subjects than the one the sentence names is a swap; a value the packet gives unnamed
 * stands.
 */
function figureVerdict(figure, known, sentence, channelSaidOnly) {
  if (figure.conflict) return 'direction';
  const usable = known.figures.filter((row) => !row.channel || !channelSaidOnly || UNCONFIRMED_SAID.test(sentence));
  const candidates = usable.filter((row) => valueAgrees(figure, row));
  if (!candidates.length) {
    // The value is there with the other sign or direction: say so, it is the likelier error.
    const unsigned = { ...figure, sign: 0 };
    return usable.some((row) => valueAgrees(unsigned, row)) ? 'direction' : 'unsupported';
  }
  const own = figure.subject ? candidates.filter((row) => row.subject === figure.subject) : [];
  if (figure.subject && !own.length && candidates.every((row) => row.subject)) return 'subject';
  if (!figure.window) return null;
  // The window the sentence names must be the window the packet gives the value under, among the subject's rows when the
  // packet binds the value to it, else among unnamed rows.
  const pool = own.length ? own : candidates;
  const scope = own.length ? (row) => row.subject === figure.subject : (row) => !row.subject || row.subject === figure.subject;
  const windowed = usable.filter((row) => scope(row) && row.window === figure.window);
  return windowed.length && !pool.some((row) => !row.window || row.window === figure.window) ? 'window' : null;
}

// The sentence around an index (for the channel-claim test).
function sentenceAt(body, index) {
  const start = Math.max(0, ...['. ', '.\n', '다. ', '\n'].map((mark) => body.lastIndexOf(mark, index) + 1));
  const stop = body.slice(index).search(/[.?!。](?:\s|$)|\n/);
  return body.slice(start, stop < 0 ? body.length : index + stop + 1);
}

/**
 * Every text figure and date that does not stand, with its reason: [{ text, reason }]. `channelClaims`: 'evidence' (an
 * investigation, where a channel claim is a lead an inference may rest on) or 'said-only' (a reading: a channel line's
 * figure stands only in a sentence that says it is the channel's, unconfirmed).
 */
export function figureFindings(text, packet, { channelClaims = 'evidence' } = {}) {
  const known = packetFigures(packet);
  const body = String(text || '');
  const { dates, figures } = figuresOf(body, { tickers: known.tickers, year: known.year });
  const findings = [];
  // A date is a packet date that exists in the calendar; two packet numbers never make one.
  for (const row of dates) if (!row.real || !known.dates.has(row.md)) findings.push({ text: row.text, reason: row.real ? 'unsupported' : 'impossible-date' });
  for (const figure of figures) {
    const reason = figureVerdict(figure, known, sentenceAt(body, figure.index), channelClaims === 'said-only');
    const printed = `${figure.text}${figure.unit && !figure.text.endsWith(figure.unit) ? figure.unit : ''}`;
    if (reason) findings.push({ text: reason === 'subject' || reason === 'window' ? [figure.subject, figure.window, printed].filter(Boolean).join(' ') : printed, reason });
  }
  return findings;
}

/** The text's figures and dates that do not stand against the packet (texts only; figureFindings carries the reasons). */
export function unsupportedFigures(text, packet) {
  return figureFindings(text, packet).map((row) => row.text);
}

// ---- the checks every reading passes -----------------------------------------------------------------------------------------
// An order to the reader and an invented percentage probability are blocked in every lane (the producer's market-analysis
// validator reads the same two patterns).
export const READING_TRADE_INSTRUCTION = /(?:매수|매도|매집|손절|익절|진입|청산)(?:하세요|하십시오|해라|하라|할\s*때입니다|하시길)|(?:사세요|파세요|사라(?![지졌진질져])|팔아라|담으세요|비중을\s*(?:늘리|줄이)세요)|목표\s*가(?:는|를)?\s*\$?\d|\b(?:buy|sell)\s+now\b/i;
export const READING_PROBABILITY = /\d+(?:\.\d+)?\s*%\s*(?:의\s*)?(?:확률|가능성|승률)|(?:확률|가능성|승률)(?:은|이|는|로|이\s*약)?\s*(?:약\s*)?\d+(?:\.\d+)?\s*%/;
// Korean prose: at least this much Hangul, and Hangul not outweighed by Latin beyond tickers and indicator names.
const LANGUAGE = Object.freeze({ minHangul: 30, latinFloor: 30, hangulPerLatin: 0.6 });
const BLOCK_SENTENCES = Object.freeze({ min: 3, max: 5 }); // the face's 3–5 sentences per block (a warning)
const EMOJI = /\p{Extended_Pictographic}/u;
const LATIN_TERMS = /S&P|\b[A-Z]{2,}(?:\s?\d+)?\b|\bSahm\b/g; // tickers and indicator names are Latin by nature
const SENTENCE_END = /(?<=[.?!。])\s+/;
// A figure finding's reason → its issue code (all block: each is a fact the packet does not carry).
const FINDING_CODES = Object.freeze({ unsupported: 'figure-unsupported', 'impossible-date': 'figure-unsupported', subject: 'figure-subject-mismatch', window: 'figure-window-mismatch', direction: 'figure-direction-mismatch' });
// A data field's own name copied into the prose ("12/12 date 기준", "asOf", "observedAt"): the reader sees code, not Korean.
const FIELD_WORD = /(?<![A-Za-z])(?:date|asOf|as_of|observedAt|observed_at|publishedAt|published_at|updatedAt|updated_at|timestamp|outlet|basisDate|sessionDate|session_date|null|undefined)(?![A-Za-z])/g;

/** The blocking issues every lane shares: size, blocks, labels, emoji, language, figures, orders and probabilities. */
export function coreReadingIssues(text, packet) {
  const body = String(text || '').trim();
  if (!body) return ['empty'];
  const issues = [];
  const prose = body.replace(/\n\s*\n/g, ' ');
  // A screen packet names its screen (the 시장 상태 reading takes a third block); a subject packet takes the shared limits.
  const limits = readingLimitsOf(packet?.screen);
  if (prose.length > limits.chars) issues.push(`too-long:${prose.length}/${limits.chars}`);
  if (prose.length < READING_MIN_CHARS) issues.push('too-short');
  if (readingBlocks(body).length > limits.blocks) issues.push('too-many-blocks');
  if (PROMPT_LABEL.test(body) || /사실\s?묶음/.test(body)) issues.push('prompt-label-leak');
  if (EMOJI.test(body)) issues.push('emoji');
  const plain = prose.replace(LATIN_TERMS, ' ');
  const hangul = (plain.match(/[가-힣]/g) || []).length;
  const latin = (plain.match(/[A-Za-z]/g) || []).length;
  if (hangul < LANGUAGE.minHangul || (latin >= LANGUAGE.latinFloor && hangul < latin * LANGUAGE.hangulPerLatin)) issues.push('language-not-korean');
  const findings = figureFindings(body, packet, { channelClaims: 'said-only' });
  for (const [reason, code] of Object.entries(FINDING_CODES)) {
    const texts = [...new Set(findings.filter((row) => row.reason === reason).map((row) => row.text))];
    if (texts.length) issues.push(`${code}:${texts.slice(0, 6).join(', ')}`);
  }
  const fields = [...new Set([...body.matchAll(FIELD_WORD)].map((match) => match[0]))];
  if (fields.length) issues.push(`field-word-leak:${fields.slice(0, 4).join(', ')}`);
  if (READING_TRADE_INSTRUCTION.test(body)) issues.push('trade-instruction');
  if (READING_PROBABILITY.test(body)) issues.push('probability-claim');
  return issues;
}

/** Warnings every lane records (never blocking): a block outside 3–5 sentences, a source name, the old macro screen name. */
export function coreReadingWarnings(text) {
  const warnings = [];
  for (const block of readingBlocks(text)) {
    const sentences = block.split(SENTENCE_END).filter((sentence) => /[가-힣]/.test(sentence)).length;
    if (sentences < BLOCK_SENTENCES.min || sentences > BLOCK_SENTENCES.max) warnings.push(`sentence-count:${sentences}`);
  }
  if (/(?<![A-Za-z])(?:FRED|CNN|Yahoo|Bloomberg|Reuters|Cboe|CBOE|Investing\.com|WSJ)(?![A-Za-z])|야후|블룸버그|로이터/.test(text)) warnings.push('source-name');
  if (/https?:\/\//.test(text)) warnings.push('url');
  if (/거시\s?경제/.test(text)) warnings.push('macro-screen-name');
  if (String(text || '').split(SENTENCE_END).some((sentence) => /(?:싸|저렴|매력적)/.test(sentence) && !READING_CONDITIONAL.test(sentence))) warnings.push('cheap-asserted');
  return [...new Set(warnings)];
}
export const READING_CONDITIONAL = /(?:하면|이면|되면|라면|으면|면\s|경우|바뀌|전환|돌아서|넘어가)/;

const ISSUE_TEXT = Object.freeze({
  'figure-unsupported': (detail) => `사실 묶음에 없는 수치나 날짜를 썼습니다${detail ? `(${detail})` : ''}. 묶음의 수치만 그대로 옮기세요.`,
  'figure-subject-mismatch': (detail) => `수치를 다른 대상에 붙였습니다${detail ? `(${detail})` : ''}. 묶음에서 그 수치가 붙은 대상과 함께 쓰세요.`,
  'figure-window-mismatch': (detail) => `수치의 기간을 바꿔 썼습니다${detail ? `(${detail})` : ''}. 묶음에 적힌 기간과 함께 쓰세요.`,
  'figure-direction-mismatch': (detail) => `수치의 방향(오름·내림)이 묶음과 다릅니다${detail ? `(${detail})` : ''}. 묶음의 부호대로 쓰세요.`,
  'field-word-leak': (detail) => `자료 항목 이름을 그대로 썼습니다${detail ? `(${detail})` : ''}. 날짜는 M/D만 쓰고 항목 이름은 빼세요.`,
  'state-contradiction': (detail) => `지표의 상태를 묶음과 다르게 썼습니다${detail ? `(${detail})` : ''}. 묶음의 상태 낱말을 쓰세요.`,
  'trade-instruction': () => '매수·매도 지시가 있습니다. 조건을 단 설명으로 바꾸세요.',
  'probability-claim': () => '% 확률을 썼습니다. 확률 수치 없이 쓰세요.',
  'too-long': (detail) => `너무 깁니다${String(detail || '').includes('/') ? `(지금 ${detail.split('/')[0]}자, 한도 ${detail.split('/')[1]}자)` : ''}. 블록마다 230자 안으로, 이 화면의 블록 수 안에서 줄이세요. 수치와 곁가지 사실을 덜어 내면 됩니다.`,
  // A style reason (the producer asks for one rewrite on it and publishes either way): three figures a sentence at most.
  'sentence-numbers': (detail) => `한 문장에 수치가 네 개 이상입니다${detail ? `(${detail}개)` : ''}. 한 문장에는 수치를 3개까지만 쓰고, 나머지는 빼거나 문장을 나누세요.`,
  'too-short': () => '너무 짧습니다. 3~5문장으로 쓰세요.',
  'too-many-blocks': () => '블록이 이 화면에 허용된 수보다 많습니다. 안내에 적힌 블록 수로 쓰세요.',
  'language-not-korean': () => '한국어로 쓰세요.',
  'prompt-label-leak': () => '지시문의 표시를 옮겨 적었습니다. 블록만 쓰세요.',
  'emoji': () => '이모지를 빼세요.',
  'published-text-malformed': () => '괄호나 문장 끝이 깨졌습니다. 완결된 문장으로 쓰세요.',
  // The producer's check against the investigation's conclusion (scripts/lib/investigation-conclusion.mjs).
  'investigation-cause-unconfirmed': () => '"조사 결론"은 그 세션의 원인을 보도로 확인하지 못했습니다. 원인을 사실처럼 쓰지 말고 "…보도에 따르면 …이 거론됐습니다"처럼 귀속하거나 추정으로 쓰세요.',
  'investigation-cause-contradicted': () => '"조사 결론"은 보도로 원인을 확인했습니다. "원인이 확인되지 않았다"고 쓰지 말고 확인된 원인을 매체·날짜와 함께 쓰세요.'
});
/** The retry: the same prompt with the blocking reasons (codes and the offending figures only, never the rejected text). */
export function buildReadingRetryPrompt(prompt, verdict) {
  const lines = (verdict?.issues || []).map((issue) => {
    const [code, detail] = String(issue).split(/:(.*)/s);
    return `- ${(ISSUE_TEXT[code] || (() => `규칙 위반(${code})`))(detail)}`;
  });
  return `${prompt}\n\n${READING_SECTIONS.retry}\n직전 답은 다음 이유로 게시하지 않았습니다. 같은 규칙으로 처음부터 다시 쓰세요.\n${[...new Set(lines)].join('\n')}`;
}

// The publisher repair of a reading lives beside the face's own repair (publisher-attribution.js), so the screen's
// reading gate uses it without loading this module.
export { stripReadingPublishers };

/** A synchronous 16-hex key for a packet's lines (FNV-1a, two lanes of 32 bits): same lines, same key, in Node and the browser. */
export function readingKey(lines = []) {
  const text = lines.join('\n');
  let a = 0x811c9dc5, b = 0x01000193 ^ text.length;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 0x01000193) >>> 0;
    b = Math.imul(b ^ ((code << 5) | (code >>> 11)), 0x01000193) >>> 0;
  }
  return `${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0')}`;
}
