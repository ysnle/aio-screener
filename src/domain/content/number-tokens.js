// Number tokenizer (numberTokens): every digit run is classified once, leftmost match first, in this priority:
//   date   2026-12-01 (with an optional time), 04:00 / 22:30:15, 2026년, 12월, 12월 1일, 12/1 (month 1-12 / day 1-31, not a
//          fraction: not after "단계" and not before a counter word), 10시 (a clock hour, not 10시간), 3분기
//   name   a number that is part of a name: S&P 500, 나스닥 100, 러셀 2000, 닛케이 225, 코스피 200, 코스닥 150 (spaced or not),
//          a bond tenor (10년물, 2년 국채, 10년 금리), a moving average (200일선, 50일 이동평균, 20일 이평)
//   code   glued after a Latin letter (H100, GB200, FY2026, Q3, M2) or before one that is not a unit (13F); a filing form
//          (10-K, 10-Q); a six-digit code with a leading zero (005930)
//   number everything else, with its sign and decimals: +4.7%, −13bp, 1,234, 2.3배, 3/6 단계, 20거래일, D-3
// Only `number` tokens count. Units are not tokens (13bp is one number; 2.3x is one number; B/M/K/T/pt/bp/x after a digit
// are units, any other Latin letter makes the run a code).
//
const NAMED = String.raw`S&P\s?500|나스닥\s?100|러셀\s?2000|닛케이\s?225|코스피\s?200|코스닥\s?150|\d{1,2}년물|\d{1,2}년(?=\s?(?:국채|금리|만기))|\d{1,3}일\s?(?:선|이동평균|이평)`;
const TOKEN = new RegExp([
  String.raw`(?<iso>\d{4}[-./]\d{1,2}[-./]\d{1,2}(?:[T ]\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?Z?)?)`,
  String.raw`(?<clock>\d{1,2}:\d{2}(?::\d{2})?)`,
  String.raw`(?<kdate>(?:\d{4}년\s*)?\d{1,2}월(?:\s*\d{1,2}일)?|\d{4}년)`,
  String.raw`(?<hour>\d{1,2}시(?!간)|\d분기)`,
  String.raw`(?<slash>\d{1,2}/\d{1,2})(?![\d/])`,
  `(?<name>${NAMED})`,
  String.raw`(?<filing>\d+-[A-Z](?![A-Za-z]))`,
  String.raw`(?<lcode>[A-Za-z]+\d[\d.]*[A-Za-z\d]*)`,
  String.raw`(?<num>[+\-−±]?\d+(?:,\d{3})*(?:\.\d+)?)`
].join('|'), 'g');
const UNIT_AFTER = /^(?:bp|pt|x|X|B|M|K|T)(?![A-Za-z])/;
const COUNTER_AFTER = /^\s*(?:개|건|곳|명|종목|단계|칸|점|위|회)/;

/** Every digit-bearing token of `text`: { text, index, kind: 'number' | 'date' | 'name' | 'code' }. */
export function numberTokens(text) {
  const s = String(text || '');
  const out = [];
  for (const m of s.matchAll(TOKEN)) {
    const g = m.groups;
    const at = m.index;
    let kind;
    if (g.iso || g.clock || g.kdate || g.hour) kind = 'date';
    else if (g.name) kind = 'name';
    else if (g.filing || g.lcode) kind = /\d/.test(m[0]) ? 'code' : null;
    else if (g.slash) {
      const [a, b] = g.slash.split('/').map(Number);
      const fraction = /단계\s*:?\s*$/.test(s.slice(Math.max(0, at - 5), at)) || COUNTER_AFTER.test(s.slice(at + m[0].length));
      kind = !fraction && a >= 1 && a <= 12 && b >= 1 && b <= 31 ? 'date' : 'number';
    } else if (g.num) {
      const after = s.slice(at + m[0].length);
      kind = /^[A-Za-z]/.test(after) && !UNIT_AFTER.test(after) ? 'code' : /^[+\-−±]?0\d{5}$/.test(g.num) ? 'code' : 'number';
    }
    if (kind) out.push({ text: m[0], index: at, kind });
  }
  return out;
}

/** How many `number` tokens `text` carries (dates, names and codes excluded). */
export const countNumbers = (text) => numberTokens(text).filter((t) => t.kind === 'number').length;

export const SENTENCE_NUMBER_LIMIT = 3;
