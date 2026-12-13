// The stretch of time a question asks about, as calendar dates in Korean time. "지난달", "작년 10월 이후", "3개월 전부터",
// "2025년", "11월 14일", "11월 1일~15일" each become { from, to } so the model can hand the price tool a period instead of
// working the dates out, and a past question is told apart from a question about now or about what is ahead.
//
// The reading is a small grammar, not a list of questions: anchors (a written date, a month and day, a year, a period
// phrase, a count with its unit) × a range marker after an anchor (부터/이후 runs on, 까지 ends, ~ joins two anchors,
// 남은 keeps the rest of a period) × the question's tense cue (발표된/나온/이미/어땠 look back; 봐야/예정/앞둔 look ahead).
// Two or more dated anchors make one span from the earliest to the latest. A written day the calendar does not have
// (2026-02-30, 11월 31일) is kind 'invalid', never rolled into the next month. A question that names no time is 'none'.
const DAY_MS = 86400000;
const KST_MS = 9 * 3600000;
const MONTHS = 12;

const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const utc = (year, month, day) => Date.UTC(year, month, day);
const realDay = (year, month, day) => month >= 0 && month < MONTHS && day >= 1 && day <= new Date(utc(year, month + 1, 0)).getUTCDate();

/** Today in Korean time as { year, month (0-11), day, ms (UTC midnight of that date), weekday (0 Sunday) }. */
function today(now) {
  const date = new Date((now instanceof Date ? now.getTime() : Number(now)) + KST_MS);
  const year = date.getUTCFullYear(), month = date.getUTCMonth(), day = date.getUTCDate();
  return { year, month, day, ms: utc(year, month, day), weekday: date.getUTCDay() };
}

const span = (fromMs, toMs, label) => ({ from: iso(fromMs), to: iso(toMs), label });
const monthSpan = (year, month, label) => span(utc(year, month, 1), utc(year, month + 1, 0), label);
const mondayOf = (t) => t.ms - ((t.weekday + 6) % 7) * DAY_MS;
const weekSpan = (t, offset, label) => span(mondayOf(t) + offset * 7 * DAY_MS, mondayOf(t) + (offset * 7 + 6) * DAY_MS, label);

// Tense cues. A look-back cue wins over a look-ahead one ("이번 주 발표된 고용 지표" is a release that already came out).
const PAST_CUE = /발표된(?!다)|발표됐|나온(?!다)|나왔|이미|어땠|어떘|했어|했나|됐어|됐나|올랐|내렸|빠졌|떨어졌|마감한|끝난/;
const AHEAD_CUE = /봐야|볼\s*(?:것|게|만)|일정|예정|앞둔|다가오는|주목|체크|발표/;
const tenseOf = (text) => (PAST_CUE.test(text) ? 'past' : AHEAD_CUE.test(text) ? 'ahead' : null);

// "이번 주" on a Sunday (KST) with a forward ask ("이번 주 뭘 봐야 해?", "이번 주 일정") is the week that opens the next
// morning: nothing of the Monday-to-Sunday week is left to watch. A look-back cue keeps the week that is ending.
const thisWeek = (t, tense) => (t.weekday === 0 && tense === 'ahead' ? span(t.ms + DAY_MS, t.ms + 7 * DAY_MS, '이번 주(내일부터)') : weekSpan(t, 0, '이번 주'));

// Whole phrases, longest first, each with the period it names and (for a month phrase) the month a following "D일" sits in.
const PHRASES = Object.freeze([
  ['재작년', (t) => span(utc(t.year - 2, 0, 1), utc(t.year - 2, 11, 31), '재작년')],
  ['작년', (t) => span(utc(t.year - 1, 0, 1), utc(t.year - 1, 11, 31), '작년')],
  ['지난해', (t) => span(utc(t.year - 1, 0, 1), utc(t.year - 1, 11, 31), '작년')],
  ['전년', (t) => span(utc(t.year - 1, 0, 1), utc(t.year - 1, 11, 31), '작년')],
  ['올해', (t) => span(utc(t.year, 0, 1), t.ms, '올해')],
  ['연초 이후', (t) => span(utc(t.year, 0, 1), t.ms, '올해')],
  ['연초부터', (t) => span(utc(t.year, 0, 1), t.ms, '올해')],
  ['내년', (t) => span(utc(t.year + 1, 0, 1), utc(t.year + 1, 11, 31), '내년')],
  ['지지난달', (t) => monthSpan(t.year, t.month - 2, '지지난달'), -2],
  ['지난달', (t) => monthSpan(t.year, t.month - 1, '지난달'), -1],
  ['지난 달', (t) => monthSpan(t.year, t.month - 1, '지난달'), -1],
  ['전월', (t) => monthSpan(t.year, t.month - 1, '지난달'), -1],
  ['이번 달', (t) => span(utc(t.year, t.month, 1), t.ms, '이번 달'), 0, (t) => monthSpan(t.year, t.month, '이번 달')],
  ['이번달', (t) => span(utc(t.year, t.month, 1), t.ms, '이번 달'), 0, (t) => monthSpan(t.year, t.month, '이번 달')],
  ['다다음 달', (t) => monthSpan(t.year, t.month + 2, '다다음 달'), 2],
  ['다다음달', (t) => monthSpan(t.year, t.month + 2, '다다음 달'), 2],
  ['다음 달', (t) => monthSpan(t.year, t.month + 1, '다음 달'), 1],
  ['다음달', (t) => monthSpan(t.year, t.month + 1, '다음 달'), 1],
  ['지지난주', (t) => weekSpan(t, -2, '지지난주')],
  ['지지난 주', (t) => weekSpan(t, -2, '지지난주')],
  ['지난주', (t) => weekSpan(t, -1, '지난주')],
  ['지난 주', (t) => weekSpan(t, -1, '지난주')],
  ['이번 주', (t, tense) => thisWeek(t, tense), null, (t) => weekSpan(t, 0, '이번 주')],
  ['이번주', (t, tense) => thisWeek(t, tense), null, (t) => weekSpan(t, 0, '이번 주')],
  ['다다음 주', (t) => weekSpan(t, 2, '다다음 주')],
  ['다다음주', (t) => weekSpan(t, 2, '다다음 주')],
  ['다음 주', (t) => weekSpan(t, 1, '다음 주')],
  ['다음주', (t) => weekSpan(t, 1, '다음 주')],
  ['그저께', (t) => span(t.ms - 2 * DAY_MS, t.ms - 2 * DAY_MS, '그저께')],
  ['어제', (t) => span(t.ms - DAY_MS, t.ms - DAY_MS, '어제')],
  ['모레', (t) => span(t.ms + 2 * DAY_MS, t.ms + 2 * DAY_MS, '모레')],
  ['내일', (t) => span(t.ms + DAY_MS, t.ms + DAY_MS, '내일')]
]);

const UNIT_DAYS = Object.freeze({ 일: 1, 주: 7, 주일: 7 });
const UNIT_MONTHS = Object.freeze({ 개월: 1, 달: 1, 년: 12 });
const HANGUL_COUNT = Object.freeze({ 한: 1, 두: 2, 세: 3, 석: 3, 네: 4, 넉: 4, 다섯: 5, 여섯: 6 });

// "최근 3개월", "지난 2주", "5일 전", "1년간", "6개월 동안", "최근 5거래일": a count, its unit and the word that makes it a look-back.
const BACK_RE = /(?:(최근|지난)\s*)?(\d{1,3}|한|두|세|석|네|넉|다섯|여섯)\s*(거래일|주일|개월|일|주|달|년)\s*(전|간|동안|새|사이)?(\s*(?:보다|대비|부터|이후|에\s*비해))?/g;
const DATE_RE = /(\d{4})[-./](\d{1,2})[-./](\d{1,2})/g;
const KOREAN_DATE_RE = /(?:(\d{4})\s*년\s*)?(\d{1,2})\s*월(?:\s*(\d{1,2})\s*일)?/g;
const YEAR_RE = /(?<!\d)((?:19|20)\d{2})\s*년(?!\s*\d{1,2}\s*월)/g;
// After an anchor: 부터/이후 runs on from it, 까지 ends at it.
const SINCE_RE = /^\s*(?:중순|초|말)?\s*(?:이후|부터|이래|저점부터|고점부터|저점\s*이후|고점\s*이후)/;
const UNTIL_RE = /^\s*(?:중순|초|말)?\s*까지/;
// "~15일", "부터 15일까지", "-15일": a bare day joined to the month and day before it.
const JOINED_DAY_RE = /^\s*(?:~|∼|〜|부터|에서|-)\s*(\d{1,2})\s*일/;
const COMPARE_RE = /비교|대비|차이|변화|달라졌/;
const REMAINING_RE = /남은|남아\s*있는|나머지/;
const AHEAD_WORDS = Object.freeze(['예정', '앞둔', '다가오는']);
const NOW_WORDS = Object.freeze(['오늘', '지금', '현재', '방금', '장중']);
// A future anchor read "from then on" ("내일부터 일정") runs one week.
const AHEAD_RUN_DAYS = 6;

function lookBack(t, count, unit) {
  if (unit === '거래일') {
    // Weekdays back from today (today counts when it is a weekday); the market holidays are the tools' to skip.
    let ms = t.ms, left = count;
    for (;;) {
      const weekday = new Date(ms).getUTCDay();
      if (weekday !== 0 && weekday !== 6) left -= 1;
      if (left <= 0) return ms;
      ms -= DAY_MS;
    }
  }
  if (UNIT_DAYS[unit]) return t.ms - count * UNIT_DAYS[unit] * DAY_MS;
  const months = count * UNIT_MONTHS[unit];
  const first = new Date(utc(t.year, t.month - months, 1));
  const last = new Date(utc(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return utc(first.getUTCFullYear(), first.getUTCMonth(), Math.min(t.day, last));
}

function classify(period, t) {
  const todayIso = iso(t.ms);
  if (period.from > todayIso) return { ...period, kind: 'future' };
  if (period.from === todayIso && period.to === todayIso) return { ...period, kind: 'current' };
  // A period that reaches past today is read up to today: the bars after it do not exist yet.
  return period.to > todayIso ? { ...period, to: todayIso, ahead: period.to, kind: 'running' } : { ...period, kind: 'past' };
}

// The year of a month written without one: this year, last year when that month is still ahead and the question does not
// look ahead, next year when it has passed and the question looks ahead.
function yearOfMonth(month, before, dated, t, tense) {
  if (/(?:작년|지난해|전년)\s*$/.test(before)) return t.year - 1;
  if (/내년\s*$/.test(before)) return t.year + 1;
  const ahead = tense !== 'past' && AHEAD_WORDS.some((word) => dated.includes(word));
  if (month > t.month && !ahead) return t.year - 1;
  if (month < t.month && ahead) return t.year + 1;
  return t.year;
}

/** The dated anchors of a question, in order: { at, end, from, to, label } or { invalid } for a day the calendar lacks. */
function datedAnchors(text, t, tense) {
  const found = [];
  let masked = text;
  for (const match of text.matchAll(DATE_RE)) {
    const year = Number(match[1]), month = Number(match[2]) - 1, day = Number(match[3]);
    if (!realDay(year, month, day)) return [{ invalid: match[0] }];
    const ms = utc(year, month, day);
    found.push({ at: match.index, end: match.index + match[0].length, ...span(ms, ms, match[0]) });
    masked = `${masked.slice(0, match.index)}${' '.repeat(match[0].length)}${masked.slice(match.index + match[0].length)}`;
  }
  for (const match of masked.matchAll(KOREAN_DATE_RE)) {
    const month = Number(match[2]) - 1;
    if (month < 0 || month >= MONTHS) continue;
    const year = match[1] ? Number(match[1]) : yearOfMonth(month, masked.slice(0, match.index), masked, t, tense);
    let end = match.index + match[0].length;
    if (match[3]) {
      const day = Number(match[3]);
      if (!realDay(year, month, day)) return [{ invalid: `${month + 1}월 ${day}일` }];
      found.push({ at: match.index, end, ...span(utc(year, month, day), utc(year, month, day), `${year}년 ${month + 1}월 ${day}일`) });
      // "11월 1일~15일": the second day sits in the same month.
      const joined = JOINED_DAY_RE.exec(masked.slice(end));
      if (joined) {
        const second = Number(joined[1]);
        if (!realDay(year, month, second)) return [{ invalid: `${month + 1}월 ${second}일` }];
        const at = end;
        end += joined[0].length;
        found.push({ at, end, ...span(utc(year, month, second), utc(year, month, second), `${year}년 ${month + 1}월 ${second}일`) });
      }
    } else {
      found.push({ at: match.index, end, ...monthSpan(year, month, `${year}년 ${month + 1}월`) });
    }
  }
  return found.sort((a, b) => a.at - b.at);
}

/** A period phrase, and a day written in the month it names ("지난달 15일"): { at, end, from, to, label, rest }. */
function phraseAnchor(text, t, tense) {
  for (const [phrase, build, monthOffset, whole] of PHRASES) {
    const at = text.indexOf(phrase);
    if (at < 0) continue;
    const end = at + phrase.length;
    if (monthOffset != null) {
      const day = /^\s*(\d{1,2})\s*일/.exec(text.slice(end));
      if (day) {
        const first = new Date(utc(t.year, t.month + monthOffset, 1));
        const year = first.getUTCFullYear(), month = first.getUTCMonth();
        if (!realDay(year, month, Number(day[1]))) return { invalid: `${phrase} ${day[1]}일` };
        const ms = utc(year, month, Number(day[1]));
        return { at, end: end + day[0].length, ...span(ms, ms, `${year}년 ${month + 1}월 ${Number(day[1])}일`) };
      }
    }
    // "이번 달 남은 일정": the rest of the period from today, not the part already gone.
    if (whole && REMAINING_RE.test(text.slice(end, end + 8))) {
      const full = whole(t);
      return { at, end, from: iso(t.ms), to: full.to, label: `${full.label} 남은 기간` };
    }
    return { at, end, ...build(t, tense) };
  }
  return null;
}

/**
 * @returns {{ kind: 'past'|'running'|'current'|'future'|'invalid'|'none', from?: string, to?: string, label?: string, ahead?: string }}
 * A 'running' period holds today and runs past it (this week on a Tuesday): `to` is today, `ahead` the period's own end.
 * 'invalid' names a written day the calendar does not have (`label`); no dates are given for it.
 */
export function questionSpan(query, now = Date.now()) {
  const text = String(query ?? '').normalize('NFKC');
  const t = today(now);
  const tense = tenseOf(text);
  const after = (end) => text.slice(end);
  // A range marker after the anchor: on from it (to today for a past anchor, one week for a future one), or up to it.
  const marked = (anchor) => {
    if (SINCE_RE.test(after(anchor.end))) {
      const runTo = anchor.from > iso(t.ms) ? iso(Math.max(Date.parse(`${anchor.to}T00:00:00Z`), Date.parse(`${anchor.from}T00:00:00Z`) + AHEAD_RUN_DAYS * DAY_MS)) : iso(t.ms);
      return { from: anchor.from, to: runTo, label: `${anchor.label} 이후` };
    }
    if (UNTIL_RE.test(after(anchor.end))) {
      // "11월 20일까지": up to that day from the start of its month; "11월까지": from the start of its year.
      const day = anchor.from === anchor.to;
      const from = day ? `${anchor.to.slice(0, 8)}01` : `${anchor.to.slice(0, 4)}-01-01`;
      return { from, to: anchor.to, label: `~${anchor.label}` };
    }
    return { from: anchor.from, to: anchor.to, label: anchor.label };
  };

  const dated = datedAnchors(text, t, tense);
  if (dated[0]?.invalid) return { kind: 'invalid', label: dated[0].invalid };
  if (dated.length >= 2) {
    // Every dated anchor counts: the span runs from the earliest to the latest.
    const from = dated.map((row) => row.from).sort()[0];
    const to = dated.map((row) => row.to).sort().at(-1);
    return classify({ from, to, label: `${from}~${to}` }, t);
  }
  if (dated.length === 1) return classify(marked(dated[0]), t);

  for (const match of text.matchAll(YEAR_RE)) {
    const year = Number(match[1]);
    return classify(marked({ end: match.index + match[0].length, ...span(utc(year, 0, 1), utc(year, 11, 31), `${year}년`) }), t);
  }

  const phrase = phraseAnchor(text, t, tense);
  if (phrase?.invalid) return { kind: 'invalid', label: phrase.invalid };
  if (phrase) return classify(marked(phrase), t);

  for (const match of text.matchAll(BACK_RE)) {
    const [, lead, word, unit, tail, compare] = match;
    // A count is a period only with a look-back word ("최근", "지난", "전", "간", "동안") or as trading days.
    if (!lead && !tail && unit !== '거래일') continue;
    const count = HANGUL_COUNT[word] ?? Number(word);
    // "한일 간" is two countries, not one day.
    if (!count || (HANGUL_COUNT[word] && unit === '일')) continue;
    const start = lookBack(t, count, unit);
    // "3일 전 종가" is that one day; "3일 전보다", "3일 전부터" and "최근 3일" run from it to today.
    if (tail === '전' && !lead && !compare && !COMPARE_RE.test(text)) return classify(span(start, start, `${count}${unit} 전`), t);
    return classify(span(start, t.ms, `최근 ${count}${unit}`), t);
  }
  if (NOW_WORDS.some((word) => text.includes(word))) return { kind: 'current', from: iso(t.ms), to: iso(t.ms), label: '오늘' };
  return { kind: 'none' };
}
