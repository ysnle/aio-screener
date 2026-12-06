// The stretch of time a question asks about, as calendar dates in Korean time. "지난달", "작년 10월 이후", "3개월 전부터",
// "2025년", "11월 14일" each become { from, to } so the model can hand the price tool a period instead of working the
// dates out, and a past question is told apart from a question about now or about what is ahead. A question that names
// no time returns kind 'none'. Words are whole phrases looked up in a table; numbers are read with their unit.
const DAY_MS = 86400000;
const KST_MS = 9 * 3600000;
const MONTHS = 12;

const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const utc = (year, month, day) => Date.UTC(year, month, day);

/** Today in Korean time as { year, month (0-11), day, ms (UTC midnight of that date), weekday (0 Sunday) }. */
function today(now) {
  const date = new Date((now instanceof Date ? now.getTime() : Number(now)) + KST_MS);
  const year = date.getUTCFullYear(), month = date.getUTCMonth(), day = date.getUTCDate();
  return { year, month, day, ms: utc(year, month, day), weekday: date.getUTCDay() };
}

const span = (fromMs, toMs, label) => ({ from: iso(fromMs), to: iso(toMs), label });
const monthSpan = (year, month, label) => span(utc(year, month, 1), utc(year, month + 1, 0), label);
const mondayOf = (t) => t.ms - ((t.weekday + 6) % 7) * DAY_MS;

// "이번 주" on a Sunday (KST) with a forward ask ("이번 주 뭘 봐야 해?", "이번 주 일정") is the week that opens the next
// morning: nothing of the Monday-to-Sunday week is left to watch, and the answer became the past week's market day.
const AHEAD_ASK_RE = /봐야|볼\s*(?:것|게|만)|일정|예정|앞둔|다가오는|주목|체크|발표/;
const thisWeek = (t, ahead) => (t.weekday === 0 && ahead ? span(t.ms + DAY_MS, t.ms + 7 * DAY_MS, '이번 주(내일부터)') : span(mondayOf(t), mondayOf(t) + 6 * DAY_MS, '이번 주'));

// Whole phrases, longest first, each with the period it names.
const PHRASES = Object.freeze([
  ['재작년', (t) => span(utc(t.year - 2, 0, 1), utc(t.year - 2, 11, 31), '재작년')],
  ['작년', (t) => span(utc(t.year - 1, 0, 1), utc(t.year - 1, 11, 31), '작년')],
  ['지난해', (t) => span(utc(t.year - 1, 0, 1), utc(t.year - 1, 11, 31), '작년')],
  ['전년', (t) => span(utc(t.year - 1, 0, 1), utc(t.year - 1, 11, 31), '작년')],
  ['올해', (t) => span(utc(t.year, 0, 1), t.ms, '올해')],
  ['연초 이후', (t) => span(utc(t.year, 0, 1), t.ms, '올해')],
  ['연초부터', (t) => span(utc(t.year, 0, 1), t.ms, '올해')],
  ['내년', (t) => span(utc(t.year + 1, 0, 1), utc(t.year + 1, 11, 31), '내년')],
  ['지난달', (t) => monthSpan(t.year, t.month - 1, '지난달')],
  ['지난 달', (t) => monthSpan(t.year, t.month - 1, '지난달')],
  ['전월', (t) => monthSpan(t.year, t.month - 1, '지난달')],
  ['이번 달', (t) => span(utc(t.year, t.month, 1), t.ms, '이번 달')],
  ['이번달', (t) => span(utc(t.year, t.month, 1), t.ms, '이번 달')],
  ['다음 달', (t) => monthSpan(t.year, t.month + 1, '다음 달')],
  ['다음달', (t) => monthSpan(t.year, t.month + 1, '다음 달')],
  ['지난주', (t) => span(mondayOf(t) - 7 * DAY_MS, mondayOf(t) - DAY_MS, '지난주')],
  ['지난 주', (t) => span(mondayOf(t) - 7 * DAY_MS, mondayOf(t) - DAY_MS, '지난주')],
  ['이번 주', (t, ahead) => thisWeek(t, ahead)],
  ['이번주', (t, ahead) => thisWeek(t, ahead)],
  ['다음 주', (t) => span(mondayOf(t) + 7 * DAY_MS, mondayOf(t) + 13 * DAY_MS, '다음 주')],
  ['다음주', (t) => span(mondayOf(t) + 7 * DAY_MS, mondayOf(t) + 13 * DAY_MS, '다음 주')],
  ['그저께', (t) => span(t.ms - 2 * DAY_MS, t.ms - 2 * DAY_MS, '그저께')],
  ['어제', (t) => span(t.ms - DAY_MS, t.ms - DAY_MS, '어제')],
  ['내일', (t) => span(t.ms + DAY_MS, t.ms + DAY_MS, '내일')]
]);

const UNIT_DAYS = Object.freeze({ 일: 1, 주: 7, 주일: 7 });
const UNIT_MONTHS = Object.freeze({ 개월: 1, 달: 1, 년: 12 });
const HANGUL_COUNT = Object.freeze({ 한: 1, 두: 2, 세: 3, 석: 3, 네: 4, 넉: 4, 다섯: 5, 여섯: 6 });

// "최근 3개월", "지난 2주", "5일 전", "1년간", "6개월 동안", "한 달 전": a count, its unit and the word that makes it a look-back.
const BACK_RE = /(?:(최근|지난)\s*)?(\d{1,3}|한|두|세|석|네|넉|다섯|여섯)\s*(주일|개월|일|주|달|년)\s*(전|간|동안|새|사이)?/g;
const DATE_RE = /(\d{4})[-./](\d{1,2})[-./](\d{1,2})/g;
const KOREAN_DATE_RE = /(?:(\d{4})\s*년\s*)?(\d{1,2})\s*월(?:\s*(\d{1,2})\s*일)?/g;
const YEAR_RE = /(?<!\d)((?:19|20)\d{2})\s*년(?!\s*\d{1,2}\s*월)/g;
const SINCE_RE = /^\s*(?:중순|초|말)?\s*(?:이후|부터|이래|저점부터|고점부터|저점\s*이후|고점\s*이후)/;

function lookBack(t, count, unit) {
  if (UNIT_DAYS[unit]) return t.ms - count * UNIT_DAYS[unit] * DAY_MS;
  const months = count * UNIT_MONTHS[unit];
  const first = new Date(utc(t.year, t.month - months, 1));
  const last = new Date(utc(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return utc(first.getUTCFullYear(), first.getUTCMonth(), Math.min(t.day, last));
}

function classify(found, t) {
  const { at: _at, ...period } = found;
  const todayIso = iso(t.ms);
  if (period.from > todayIso) return { ...period, kind: 'future' };
  if (period.from === todayIso && period.to === todayIso) return { ...period, kind: 'current' };
  // A period that reaches past today is read up to today: the bars after it do not exist yet.
  return period.to > todayIso ? { ...period, to: todayIso, ahead: period.to, kind: 'running' } : { ...period, kind: 'past' };
}

const AHEAD_WORDS = Object.freeze(['예정', '앞둔', '다가오는']);
const NOW_WORDS =Object.freeze(['오늘', '지금', '현재', '방금', '장중']);

/**
 * @returns {{ kind: 'past'|'running'|'current'|'future'|'none', from?: string, to?: string, label?: string, ahead?: string }}
 * A 'running' period holds today and runs past it (this week on a Tuesday): `to` is today, `ahead` the period's own end.
 */
export function questionSpan(query, now = Date.now()) {
  const text = String(query ?? '').normalize('NFKC');
  const t = today(now);
  const found = [];
  const since = (index, length) => SINCE_RE.test(text.slice(index + length));
  for (const match of text.matchAll(DATE_RE)) {
    const ms = utc(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (Number.isFinite(ms)) found.push({ at: match.index, ...span(ms, since(match.index, match[0].length) ? t.ms : ms, match[0]) });
  }
  if (found.length >= 2) {
    const [a, b] = found.map((item) => item.from).sort();
    return classify({ from: a, to: b, label: `${a}~${b}` }, t);
  }
  if (!found.length) {
    const dated = text.replace(DATE_RE, (m) => ' '.repeat(m.length));
    for (const match of dated.matchAll(KOREAN_DATE_RE)) {
      const month = Number(match[2]) - 1;
      if (month < 0 || month >= MONTHS) continue;
      const before = dated.slice(0, match.index);
      // A month with no year is this year's; one still ahead on the calendar is last year's unless the question says so.
      const year = match[1] ? Number(match[1]) : /(?:작년|지난해|전년)\s*$/.test(before) ? t.year - 1 : /내년\s*$/.test(before) ? t.year + 1
        : month > t.month && !AHEAD_WORDS.some((word) => dated.includes(word)) ? t.year - 1 : month < t.month && AHEAD_WORDS.some((word) => dated.includes(word)) ? t.year + 1 : t.year;
      const one = match[3] ? span(utc(year, month, Number(match[3])), utc(year, month, Number(match[3])), `${year}년 ${month + 1}월 ${Number(match[3])}일`) : monthSpan(year, month, `${year}년 ${month + 1}월`);
      found.push({ at: match.index, ...one, ...(since(match.index, match[0].length) ? { to: iso(t.ms), label: `${one.label} 이후` } : {}) });
    }
    if (found.length >= 2) return classify({ from: found[0].from < found[1].from ? found[0].from : found[1].from, to: found[0].to > found[1].to ? found[0].to : found[1].to, label: `${found[0].label}~${found[1].label}` }, t);
  }
  if (!found.length) for (const match of text.matchAll(YEAR_RE)) {
    const year = Number(match[1]);
    found.push({ at: match.index, ...span(utc(year, 0, 1), since(match.index, match[0].length) ? t.ms : utc(year, 11, 31), `${year}년${since(match.index, match[0].length) ? ' 이후' : ''}`) });
  }
  if (!found.length) for (const [phrase, build] of PHRASES) {
    const at = text.indexOf(phrase);
    if (at < 0) continue;
    const one = build(t, AHEAD_ASK_RE.test(text));
    // "작년 10월" was read above; a bare "작년 이후" runs to today.
    found.push({ at, ...one, ...(since(at, phrase.length) ? { to: iso(t.ms), label: `${one.label} 이후` } : {}) });
    break;
  }
  if (!found.length) for (const match of text.matchAll(BACK_RE)) {
    if (!match[1] && !match[4]) continue;
    const count = HANGUL_COUNT[match[2]] ?? Number(match[2]);
    // "한일 간" is two countries, not one day.
    if (!count || (HANGUL_COUNT[match[2]] && match[3] === '일')) continue;
    found.push({ at: match.index, ...span(lookBack(t, count, match[3]), t.ms, `최근 ${count}${match[3]}`) });
    break;
  }
  if (found.length) return classify(found[0], t);
  if (NOW_WORDS.some((word) => text.includes(word))) return { kind: 'current', from: iso(t.ms), to: iso(t.ms), label: '오늘' };
  return { kind: 'none' };
}
