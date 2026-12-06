// The fact extractor of scripts/ci-reflection-sweep-check.mjs (I8 over rendered text): reads (subject, measure, window,
// value, unit, date) out of the product's own Korean text — rendered blocks, AI reading packet lines, the chat's
// close-basis context — and takes typed rows (the chat's close-basis evidence, a claim's figures) as they are.
//
// Precision over recall: a number is attached to a subject only when nothing but connector words, its own window word,
// dates and that subject's other numbers stand between them; a conditional or threshold sentence ("…면", "…는지", a number
// followed by "위로/아래로", "50일선(…)") yields nothing; a bare word that names two instruments ("나스닥", "반도체") is an
// ambiguous subject. A fact carries how sure each part is (dateKind explicit | inherited | typed | none; implicitWindow),
// and the comparer (comparePair) fails a pair only when both are sure; otherwise the pair is "unresolved".
//
// Subjects: src/domain/instruments/market-instruments.js labels and names, plus the product's own instrument words that
// registry does not hold (SOXX, 동일가중, 하이일드 스프레드, 실질금리, 기대인플레이션, 2년물, 공포·탐욕), plus universe
// tickers written in capitals.

const SUBJECTS = [
  // [canonical id, kind, aliases...] — longest alias wins at one position.
  ['es', 'futures', 'S&P 500 선물'], ['nq', 'futures', '나스닥 100 선물', '나스닥100 선물'],
  ['spx_ew', 'index', '동일가중 S&P 500', '동일가중 S&P500', '동일가중'],
  ['spx', 'index', 'S&P 500', 'S&P500', 'SPX'],
  ['ndx', 'index', '나스닥 100', '나스닥100', 'NDX'],
  ['nasdaq', 'index', '나스닥 종합', '나스닥종합'],
  ['rut', 'index', '러셀 2000', '러셀2000'],
  ['dji', 'index', '다우존스', '다우'],
  ['soxx', 'index', 'SOXX(ETF)', '반도체(SOXX)', '반도체 SOXX', 'SOXX'],
  ['sox', 'index', '반도체(SOX)', '필라델피아 반도체 지수', '필라델피아 반도체', 'SOX'],
  ['kospi', 'index', '코스피', 'KOSPI'], ['kosdaq', 'index', '코스닥', 'KOSDAQ'],
  ['nikkei', 'index', '닛케이 225', '닛케이'],
  ['vix', 'volatility', 'VIX'],
  ['real10', 'rate', '10년 실질금리', '실질금리 (10년 TIPS)', '실질금리'],
  ['be10', 'rate', '10년 기대인플레이션', '기대인플레이션', '기대인플레'],
  ['us10y', 'rate', '미국 10년물 국채 금리', '국채 10년(DGS10)', '미 10년물', '미10년물', '미국 10년물', '미 10년', '10년물'],
  ['us2y', 'rate', '미 2년물', '2년물'],
  ['hy', 'spread', '하이일드 스프레드(OAS)', '하이일드 스프레드'],
  ['dxy', 'fx', '달러 인덱스', '달러 지수', '달러지수'],
  ['usdkrw', 'fx', '원/달러 환율', '원/달러', '원달러'],
  ['usdjpy', 'fx', '엔/달러 환율', '엔/달러'],
  ['wti', 'commodity', 'WTI 원유 선물', 'WTI 선물', 'WTI'],
  ['brent', 'commodity', '브렌트유', '브렌트'],
  ['gold', 'commodity', '금 선물'],
  ['btc', 'crypto', '비트코인'],
  ['fg', 'sentiment', '공포·탐욕', 'F&G', 'Fear & Greed']
];
import { readNumber } from '../../src/domain/shared/number.js';
// A bare word that names more than one instrument: a number after it is unresolved, never a fact.
const AMBIGUOUS = ['나스닥', '반도체', '10년', '달러'];
// The chat's typed close rows (src/ai/context/close-basis-evidence.js metric ids) → the same subject ids.
export const EVIDENCE_SUBJECT = Object.freeze({ spx: 'spx', nasdaq: 'nasdaq', ndx: 'ndx', rut: 'rut', soxx: 'soxx', vix: 'vix', us10y: 'us10y', dxy: 'dxy', wti: 'wti', gold: 'gold', kospi: 'kospi', kosdaq: 'kosdaq', usdkrw: 'usdkrw', hy_oas: 'hy', sox: 'sox' });

// Words that may stand between a subject and its number without breaking the tie.
const CONNECTOR = new Set(['지수', '종가', '마감', '기준', '은', '는', '이', '가', '도', '로', '으로', '와', '과', '및', '전일', '대비', '현재', '약', '소폭', '상승', '하락', '보합', '반등', '급등', '급락',
  '올랐고', '내렸고', '올랐습니다', '내렸습니다', '수준', '이고', '이며', '였고', '였으며', '였습니다', '입니다', '통상', '범위', '강세', '약세', '확대', '축소', '하루', '변화', '움직임', '정규장', '확정', '부담', '양호', '중립',
  '상단', '하단', '주간', '일간', '월간', '연속', '흐름', '최근', '장중', '종가로', '로는', '에서', '한국', '미국', '한국은', '미국은', '한국장', '미국장', '오늘', '선', '미', '국채', '금리', '명목금리', '원', '달러', '배럴', '중', '변화']);
// v60.85: table column heads read as statements by the DOM tier ("<row> <column head> <cell>": "NVDA 1개월 수익률 +5.2%").
for (const word of ['수익률', '등락률', '변화율', '수익률(%)', '등락']) CONNECTOR.add(word);
const WINDOW_RES = [
  [/^1년고점대비$/, 'fromHigh1y'], [/^고점대비$/, 'fromHigh'], [/^(\d+)일선대비$/, (m) => `vs${m[1]}dma`],
  [/^1년전보다$/, 'yoy'], [/^(?:전일대비|1일|하루|1거래일)$/, '1d'], [/^(\d+)(?:거래일|일)$/, (m) => (m[1] === '1' ? '1d' : `${m[1]}d`)], [/^1주$/, '5d'],
  [/^(\d+)개월$/, (m) => `${m[1]}m`], [/^(?:1년|12개월)$/, '1y'], [/^(\d+)주$/, (m) => `${Number(m[1]) * 5}d`],
  [/^(\d+)관측$/, (m) => `${m[1]}d`], [/^저점(?:뒤|대비|에서)$/, 'fromLow'], [/^월평균$/, 'monthly-avg']
];
// A block that prints a period tab row (1일 1주 1개월 3개월) shows one period at a time: a figure without its own window
// word there has the tab's window, which the text does not say.
const TAB_ROW = /(?:^|\s)1일\s+1주\s+1개월/;
const COND = /(?:[가-힣]면(?=[\s,.)]|$)|는지|조건|되찾|지키|넘으면|밑돌|웃돌|목표|예상|전망|시나리오|가정|만약)/;
// "5,500 위에서 마감했습니다" (korea-session-link.js koreaRunSaid) names the round level crossed, not the close.
const THRESHOLD_AFTER = /^\s*(?:\(|위로|아래로|위를|아래를|위에서|아래에서|까지|선\b|이상|이하|미만|초과|구간|를 넘|을 넘|보다|대 )/;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/**
 * Builds an extractor. `tickers`: universe symbols (upper case) recognised as subjects when written in capitals.
 * `dataDay`: ISO day used to put a year on M/D dates.
 */
export function createFactExtractor({ tickers = [], dataDay, modelSubjects = [] }) {
  const aliasesOf = (table) => {
    const list = [];
    for (const [id, kind, ...aliases] of table) for (const alias of aliases) list.push({ alias, id, kind });
    list.sort((a, b) => b.alias.length - a.alias.length);
    return { list, re: new RegExp(list.map((a) => (/^[A-Z&]+$/.test(a.alias) ? `(?<![A-Za-z])${escapeRe(a.alias)}(?![A-Za-z])` : escapeRe(a.alias))).join('|'), 'g'), of: new Map(list.map((a) => [a.alias, a])) };
  };
  const base = aliasesOf(SUBJECTS);
  // Theme and sector names ([id, kind, name...]) are subjects only in a drawing's model line ("<name> +1.2%"), where the
  // chart code wrote the row's own name; in prose a theme word is too often part of another phrase.
  const scopedAliases = modelSubjects.length ? aliasesOf([...SUBJECTS, ...modelSubjects]) : base;
  let { list: aliasList, re: aliasRe, of: aliasOf } = base;
  const tickerSet = new Set(tickers.filter((t) => /^[A-Z]{2,5}$/.test(t) && !aliasOf.has(t)));
  const year = Number(String(dataDay).slice(0, 4));
  const isoOf = (m, d) => {
    const md = `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return [year - 1, year, year + 1].map((y) => `${y}-${md}`).sort((a, b) => Math.abs(Date.parse(a) - Date.parse(dataDay)) - Math.abs(Date.parse(b) - Date.parse(dataDay)))[0];
  };

  /** Tokens in order: subject | ambiguous | date | window | number | word | sep. */
  function tokens(text, scoped = false) {
    ({ list: aliasList, re: aliasRe, of: aliasOf } = scoped ? scopedAliases : base);
    const out = [];
    const re = new RegExp([
      `(?<subject>${aliasRe.source})`,
      `(?<date>(?<!\\d)(?:20\\d{2}-(?<y1m>\\d{2})-(?<y1d>\\d{2})|(?<mm>1[0-2]|0?[1-9])\\/(?<dd>3[01]|[12]\\d|0?[1-9]))(?:\\([월화수목금토일]\\))?(?![\\d/]))`,
      `(?<time>(?<!\\d)(?:[01]?\\d|2[0-3]):[0-5]\\d(?!\\d))`,
      `(?<window>1년\\s*고점\\s*대비|고점\\s*대비|\\d+일선\\s*대비|1년\\s*전보다|전일\\s*대비|저점\\s*(?:뒤|대비|에서)|월평균|\\d+관측|\\d+거래일|\\d+개월|\\d+일(?![선째])|\\d+주(?![식년])|1년(?![전중])|12개월|하루)`,
      `(?<year>(?:19|20)\\d{2}년)`,
      `(?<ma>\\d+일선)`,
      `(?<number>[+\\-−]?(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?)\\s*(?<unit>%p|%|bp|pt|배|원|달러|조|억)?`,
      `(?<ticker>(?<![A-Za-z])[A-Z]{2,5}(?![A-Za-z]))`,
      `(?<word>[가-힣A-Za-z&·]+)`,
      `(?<sep>[.!?;\\n]|—|·|→|\\||\\(|\\)|,\\s|:)`
    ].join('|'), 'g');
    for (const m of String(text).matchAll(re)) {
      const g = m.groups;
      const at = m.index, end = m.index + m[0].length;
      if (g.subject) { const a = aliasOf.get(g.subject) || aliasList.find((x) => x.alias === g.subject); out.push({ t: 'subject', id: a?.id, kind: a?.kind, raw: g.subject, at, end }); }
      else if (g.date) out.push({ t: 'date', iso: g.y1m ? m[0].slice(0, 10) : isoOf(Number(g.mm), Number(g.dd)), raw: m[0], at, end });
      else if (g.window) {
        const w = String(g.window).replace(/\s+/g, '');
        const hit = WINDOW_RES.find(([r]) => r.test(w));
        out.push({ t: 'window', w: hit ? (typeof hit[1] === 'function' ? hit[1](hit[0].exec(w)) : hit[1]) : null, raw: w, at, end });
      }
      else if (g.time) out.push({ t: 'word', raw: m[0], at, end });
      else if (g.year) out.push({ t: 'word', raw: g.year, at, end });
      else if (g.ma) out.push({ t: 'ma', raw: g.ma, at, end });
      else if (g.number) {
        const raw = g.number.replace(/−/g, '-');
        const digits = raw.includes('.') ? raw.split('.')[1].length : 0;
        out.push({ t: 'number', value: Number(raw.replace(/,/g, '')), signed: /^[+-]/.test(raw), digits, unit: g.unit || null, raw: m[0], at, end });
      } else if (g.ticker) out.push(tickerSet.has(g.ticker) ? { t: 'subject', id: `stock:${g.ticker}`, kind: 'stock', raw: g.ticker, at, end } : { t: 'word', raw: g.ticker, at, end });
      else if (g.word) out.push(AMBIGUOUS.includes(g.word) ? { t: 'ambiguous', raw: g.word, at, end } : { t: 'word', raw: g.word, at, end });
      else if (g.sep) out.push({ t: 'sep', raw: g.sep, at, end });
    }
    return out;
  }

  /**
   * Facts of one text. `source` names where it came from (block id, packet, chat); `inheritDate` is the block's date
   * (its header "11/30 종가" when the text has one) used for a fact with no date of its own.
   * @returns {{ facts: object[], unresolved: object[] }}
   */
  function extract(text, { source, inheritDate = undefined, scoped = false } = {}) {
    const facts = [], unresolved = [];
    const sentences = String(text).split(/(?<=[.!?。])\s+|\n+/);
    let offset = 0;
    // The block's own date: a "M/D 종가|마감|기준" at its head (first 40 characters), never one from the middle of the block.
    const blockDate = inheritDate !== undefined ? inheritDate : (/^[^\d]{0,30}?(\d{1,2})\/(\d{1,2})(?:\([월화수목금토일]\))?\s*(?:미국\s*)?(?:종가|마감|기준)/.exec(String(text).slice(0, 40)) || []).slice(1);
    const tabRow = TAB_ROW.test(String(text));
    const inherited = Array.isArray(blockDate) ? (blockDate.length === 2 ? isoOf(Number(blockDate[0]), Number(blockDate[1])) : null) : blockDate;
    for (const sentence of sentences) {
      const start = String(text).indexOf(sentence, offset);
      offset = start + sentence.length;
      const conditional = COND.test(sentence);
      const toks = tokens(sentence, scoped);
      // A gauge or chart prints each label twice ("-35.5% -35.5%") and a scale ("-10% 조정 -20% 약세장"): not prose.
      // A flattened table: a header of three or more subjects with no figure between them, then rows of figures
      // ("반도체(SOX) 나스닥 100 S&P 500 동일가중 11/23 · 1일째 +14.0% …"), or a "N일째" row label. Its figures are not
      // the last subject's.
      const subjectRun = toks.reduce((acc, tok) => (tok.t === 'subject' ? { run: acc.run + 1, max: Math.max(acc.max, acc.run + 1) } : tok.t === 'number' ? { run: 0, max: acc.max } : acc), { run: 0, max: 0 }).max;
      const gauge = subjectRun >= 3 || /\d+일째/.test(sentence) || toks.some((tok, i) => tok.t === 'number' && toks[i + 1]?.t === 'number' && tok.raw.trim() === toks[i + 1].raw.trim() && /[\d%]$/.test(tok.raw.trim()));
      let subject = null, window = null, date = null, ambiguous = false, lastDate = null, lastDateAt = -99, sentenceWindow = null;
      for (let i = 0; i < toks.length; i += 1) {
        const tok = toks[i];
        if (tok.t === 'subject') {
          // A subject followed by an object or comparison particle is not what the next number measures.
          const next = sentence.slice(tok.end, tok.end + 3);
          const asObject = /^(?:을|를|에|보다|대비|의|만|과 |와 )/.test(next);
          // A window word right before the subject ("1주 10년물 -10bp", "5관측 실질금리") is that subject's window.
          const keep = window != null; // only connector words stood between (any other word resets the window)
          subject = asObject ? null : tok; ambiguous = asObject; if (!keep) window = null;
          // A date right before the subject ("11/30 S&P 500") is its date.
          date = lastDate && tok.at - lastDateAt <= 3 ? lastDate : null;
          continue;
        }
        if (tok.t === 'ambiguous') { subject = null; ambiguous = true; window = null; continue; }
        if (tok.t === 'date') { lastDate = tok.iso; lastDateAt = tok.end; if (subject) date = tok.iso; continue; }
        if (tok.t === 'window') { window = tok.w; if (toks[i + 1]?.t === 'word' && toks[i + 1].raw === '기준') sentenceWindow = tok.w; continue; } // '5거래일 기준 …': the whole sentence's window
        if (tok.t === 'ma') { window = `ma:${tok.raw}`; continue; }
        if (tok.t === 'sep') { if (tok.raw === '.' || tok.raw === '—' || tok.raw === '→' || tok.raw === '|') { subject = null; ambiguous = false; } window = tok.raw === '(' ? window : null; continue; }
        if (tok.t === 'word') {
          if (CONNECTOR.has(tok.raw) || /^(?:은|는|이|가|로|으로|에서|까지|부터)$/.test(tok.raw)) continue;
          // Any other word ends the tie (a new noun is a new subject the extractor does not know).
          subject = null; ambiguous = false; window = null; continue;
        }
        if (tok.t !== 'number') continue;
        const after = sentence.slice(tok.end, tok.end + 8);
        const prevTok = toks[i - 1];
        const rangeOrRatio = /^\s*[~∼/]/.test(after) || (prevTok && /[~∼/±]\s*$/.test(sentence.slice(prevTok.end, tok.at))) || /±\s*$/.test(sentence.slice(Math.max(0, tok.at - 2), tok.at)) || /^\s*년/.test(after);
        if (!subject && !ambiguous) { window = null; continue; }
        const where = { source, text: sentence.slice(Math.max(0, (subject?.at ?? tok.at) - 4), Math.min(sentence.length, tok.end + 12)).trim() };
        const stockLevel = subject?.kind === 'stock' && !(tok.signed && tok.unit === '%');
        if (ambiguous || conditional || gauge || stockLevel || THRESHOLD_AFTER.test(after) || rangeOrRatio || (window && window.startsWith('ma:'))) {
          if (subject || ambiguous) unresolved.push({ ...where, reason: ambiguous ? 'ambiguous subject' : conditional ? 'conditional sentence' : gauge ? 'gauge or chart labels' : stockLevel ? 'stock figure other than a signed % move' : rangeOrRatio ? 'range, ratio or year' : window?.startsWith('ma:') ? 'moving-average level' : 'threshold' });
          window = null; continue;
        }
        let unit = tok.unit;
        let value = tok.value, digits = tok.digits;
        const rateLike = ['rate', 'spread'].includes(subject.kind);
        if (unit === '%p') {
          if (!rateLike) { unresolved.push({ ...where, reason: 'percentage-point figure on a non-rate subject (contribution or spread)' }); window = null; continue; }
          unit = 'bp'; value = Math.round(value * 100 * 1e6) / 1e6; digits = Math.max(0, digits - 2);
        }
        // An explicit date right after the number ("368bp, 11/27 기준", "(11/30)").
        const dateAfter = /^\s*[,(]?\s*(\d{1,2})\/(\d{1,2})(?:\([월화수목금토일]\))?\s*(?:기준|\)|까지)/.exec(sentence.slice(tok.end, tok.end + 18));
        const ownDate = dateAfter ? isoOf(Number(dateAfter[1]), Number(dateAfter[2])) : date;
        let measure, win = /^[\s\d년월]{0,14}월평균/.test(sentence.slice(tok.end, tok.end + 18)) ? 'monthly-avg' : window, implicitWindow = false;
        if (!win && sentenceWindow) win = sentenceWindow;
        // A sentence that states a span ("11/20 저점부터 11/30 종가까지", "43%(11/20) → 64%(11/30)") gives its bare signed
        // figures that span, which the figure does not repeat.
        const spanSentence = /부터|→/.test(sentence);
        // v60.85: "코스피 12/1까지 +5.6%" runs up to that date (regime-story's week), not that session's move.
        const toDate = /\d{1,2}\/\d{1,2}(?:\([월화수목금토일]\))?\s*까지\s*$/.test(sentence.slice(Math.max(0, tok.at - 16), tok.at));
        if (tok.signed) { measure = 'change'; if (!win) { win = tabRow ? 'tab-selected' : spanSentence || toDate ? 'span' : '1d'; implicitWindow = true; } }
        else if (win === 'monthly-avg') measure = 'level';
        else if (win && !['yoy'].includes(win) && unit !== 'bp' && !(win === '1y' && !tok.signed)) { measure = 'change'; }
        else if (win === 'yoy') measure = 'change';
        else { measure = 'level'; win = null; }
        // "WTI 11/27까지 $83.2 → $83.1": the level before the arrow is where the span started, not the dated close.
        if (measure === 'level' && /^\s*→/.test(sentence.slice(tok.end))) { unresolved.push({ ...where, reason: 'span start level' }); window = null; continue; }
        if (measure === 'level' && /\d+일선(?!\s*대비)/.test(sentence)) { unresolved.push({ ...where, reason: 'level in a moving-average sentence' }); window = null; continue; }
        if (measure === 'level' && (unit === '%' || unit === 'bp') && !rateLike && subject.kind !== 'sentiment') { unresolved.push({ ...where, reason: 'unsigned percent on a price subject' }); window = null; continue; }
        if (measure === 'change' && !unit && subject.kind !== 'sentiment') unit = 'pt';
        if (measure === 'level' && !unit) unit = 'lvl';
        facts.push({ ...where, subject: subject.id, measure, window: win, unit, value, digits, date: ownDate || inherited || null, dateKind: ownDate ? 'explicit' : inherited ? 'inherited' : 'none', implicitWindow, at: start + tok.at });
        window = null;
      }
    }
    return { facts, unresolved };
  }

  /** The chat's typed close rows as facts (dateKind 'typed'). */
  function fromEvidence(rows, { source }) {
    const facts = [];
    for (const row of rows || []) {
      const m = /^close\.([a-z0-9_]+?)(?:\.(chg(\d+)d))?$/.exec(String(row?.metric || ''));
      if (!m || !EVIDENCE_SUBJECT[m[1]] || readNumber(row.value) == null) continue;
      const change = !!m[2];
      const unit = row.unit === 'percent' ? '%' : row.unit === 'bp' || row.unit === 'basis-points' ? 'bp' : change ? (row.unit || 'pt') : (['us10y'].includes(m[1]) ? '%' : m[1] === 'hy_oas' ? 'bp' : 'lvl');
      facts.push({ source, text: `${row.label || row.metric} ${row.value}`, subject: EVIDENCE_SUBJECT[m[1]], measure: change ? 'change' : 'level', window: change ? (m[3] === '1' ? '1d' : `${m[3]}d`) : null, unit, value: Number(row.value), digits: null, date: row.asOf || row.basisDate || null, dateKind: 'typed', implicitWindow: false });
    }
    return facts;
  }
  return { extract, fromEvidence, tokens };
}

/** The key two facts must share to be compared. */
export const factKey = (f) => `${f.subject}|${f.measure}|${f.window || '-'}|${f.unit}`;

/**
 * One pair of facts with one key: 'agree' | 'dated-apart' | 'violation' | 'unresolved'. Values agree when they are equal at
 * the coarser printed precision (a typed value is rounded to the printed one's digits).
 */
export function comparePair(a, b) {
  const digits = [a.digits, b.digits].filter((d) => Number.isInteger(d));
  const d = digits.length ? Math.min(...digits) : 2;
  const tol = 0.5 * 10 ** -d + 1e-9;
  if (Math.abs(a.value - b.value) <= tol) return 'agree';
  if (a.date && b.date && a.date !== b.date && a.dateKind !== 'inherited' && b.dateKind !== 'inherited') return 'dated-apart';
  // A signed % beside its own session date is that session's move in this product's vocabulary (implicit 1-day window);
  // a figure under a period tab row is not (its window is the tab's).
  const sure = (f) => (f.dateKind === 'explicit' || f.dateKind === 'typed') && (!f.implicitWindow || f.window === '1d');
  if (sure(a) && sure(b) && a.date === b.date) return 'violation';
  return 'unresolved';
}
