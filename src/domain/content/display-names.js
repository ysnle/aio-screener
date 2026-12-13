// The display names of _artifacts/ux-audit-20261202/DESIGN.md §3: one place defines what a screen calls an index, a fund,
// a theme median, a factor tally, the rebound, and the AI block. Screens import these instead of writing their own; the
// banned spellings below are what scripts/ci-display-names-check.mjs (source) and scripts/ci-screen-structure-check.mjs
// (rendered text) look for. No imports and no side effects: safe to load lazily from any screen.

// Indexes by their close-history field (history.json). An index's value is named by the index.
export const INDEX_NAMES = Object.freeze({ sox: '반도체(SOX)', ndx: '나스닥 100', spx: 'S&P 500', rsp: '동일가중', dow: '다우', rut: '러셀 2000', nasdaq: '나스닥 종합' });

// Funds that track an index. A fund's value is named by its own symbol and the word ETF ("SOXX(ETF)"), never by the
// index name — the one rule for every label table (market-charts CHART_INDEXES, index-levels, market-story bars).
// SPLG trades as SPYM since its ticker change; both spellings are the same fund.
export const ETF_TRACKS = Object.freeze({ SOXX: 'sox', SMH: 'sox', QQQ: 'ndx', QQQM: 'ndx', SPY: 'spx', VOO: 'spx', IVV: 'spx', SPLG: 'spx', SPYM: 'spx', DIA: 'dow', IWM: 'rut' });
// Every fund that tracks an index (a chart reads it as the index, not a company). RSP is also the series the 동일가중
// close names ("동일가중 S&P 500(RSP)"), so it stays out of ETF_TRACKS and its banned-spelling rule.
export const INDEX_FUNDS = Object.freeze([...Object.keys(ETF_TRACKS), 'RSP']);
export const fundName = (symbol) => `${String(symbol || '').toUpperCase()}(ETF)`;

/** The name of a close-history series: an index by its index name, a fund by fundName ("SOXX(ETF)"). */
export function seriesName(field) {
  const key = String(field || '');
  if (INDEX_NAMES[key]) return INDEX_NAMES[key];
  const fund = key.toUpperCase();
  return ETF_TRACKS[fund] ? fundName(fund) : '';
}

/** A theme's median move with its window: "반도체 테마 12/4 하루(50종목 중앙값)". The window-less tile read as the
 * month beside "최근 한 달 중앙값 -6.4%" (12/4: both were -6.4%, one the session's, one the month's). */
export const themeMedianName = (themeLabel, count, window = '') => `${themeLabel} 테마${window ? ` ${window}` : ''}(${count}종목 중앙값)`;
/** A group's month window by its sessions' dates: "11/5~12/4 한 달" (`first`: the first session the rows' ret1m holds,
 * market-calendar.js firstOfSessionsEndingAt with RULES.recentReturns.monthSessions). 12/4 the theme's "12/4까지 한 달
 * -6.4%" stood beside the rotation's "11/6~12/4 20거래일 반도체 +8.4%" on one screen: the same 50 members, two windows a
 * session apart (11/5, the chips' worst day, is only in the month). Dates, not a session count: a date is no figure. */
export const monthWindowName = (first, last) => (first && last ? `${first}~${last} 한 달` : last ? `${last}까지 한 달` : '한 달');

/** A factor tally names what was counted and the real list length: "매크로 요인 6개 중 부담 3개". */
export const factorTallyName = (subject, total, burden) => `${subject} 요인 ${total}개 중 부담 ${burden}개`;
/** The market verdict's factors, one name on 시장 상태 and 오늘: "판정 요인 6개 중 부담 3개". */
export const VERDICT_FACTOR_SUBJECT = '판정';
export const verdictTallyName = (total, burden) => factorTallyName(VERDICT_FACTOR_SUBJECT, total, burden);

// The rebound has two names only: the day count and the stage. A follow-through day is "확인 상승일".
export const reboundDayName = (days) => `반등 시도 ${days}일째`;
export const reboundStageName = (stage, total, stageLabel) => `반등 단계 ${stage}/${total}: ${stageLabel}`;
export const FOLLOW_THROUGH_DAY_NAME = '확인 상승일';

// Every AI-written block is "AI 읽기".
export const AI_BLOCK_NAME = 'AI 읽기';

// What comes next, three names that never stand for one another (A-07 / 12/11 replay: 오늘 said "다음 확인: 12/16 소매판매"
// while 매크로 said "다음 확인은 12/23 PCE" and 금리와 환율 "다음 확인: 1/13 CPI"):
//   NEXT_CHECK_NAME — the day's one next item after the session, chosen only by schedule.js nextCheckFact (오늘, 브리핑, 뉴스);
//   CROSSROAD_NAME  — the next release that can change one screen's own condition (매크로's rate path, 금리's cut conditions);
//   WATCH_NAME      — a screen's own thing to watch that is not a dated release (a pair's turn, a chapter's cadence).
export const NEXT_CHECK_NAME = '다음 확인';
export const CROSSROAD_NAME = '다음 갈림길';
export const WATCH_NAME = '다음에 볼 것';

// A report's metric as the producer labels it ("희석 EPS, 비GAAP") → the face name: plain words first, the basis in brackets.
const METRIC_FACE = Object.freeze([
  [/^(?:희석\s?EPS,\s?(?:비\s?|non-?)GAAP|(?:비\s?|non-?)GAAP\s?(?:희석\s?)?EPS|조정\s?EPS|희석\s?EPS,\s?조정)$/i, '주당순이익(일회성 항목 제외)'],
  [/^(?:희석\s?EPS,\s?GAAP|GAAP\s?희석\s?EPS)$/i, '주당순이익(회계 기준)'],
  [/^희석\s?EPS$/i, '주당순이익'],
  [/^고객 유지·확장$/, '기존 고객 매출 유지율(100% 넘으면 증액)'],
  [/^코워크(?:\(CoWork\))?$/i, 'CoWork 사용 계정'],
  [/^잔여 수행의무$/, '계약했지만 아직 매출이 안 된 금액(잔여 수행의무)']
]);
/** The face name of a report metric label; any other label unchanged. */
export function metricFaceName(label) {
  const text = String(label ?? '').trim();
  const hit = METRIC_FACE.find(([re]) => re.test(text));
  if (hit) return hit[1];
  // Any other adjusted metric ("non-GAAP 영업이익률", "비GAAP 영업이익"): the metric, then the basis in plain words.
  const adjusted = text.match(/^(?:non-?GAAP|비\s?GAAP)\s+(.+)$/i);
  return adjusted ? `${adjusted[1]}(일회성 항목 제외)` : label;
}

const INDEX_WORDS = '반도체|필라델피아 반도체 지수|S&P ?500|나스닥 ?100|나스닥|다우|러셀 ?2000|동일가중';
const FUND_WORDS = Object.keys(ETF_TRACKS).join('|');
/**
 * The spellings §3 retires: { id, pattern (RegExp source), flags, scope: 'text' | 'heading', use }.
 * 'heading' rules apply to block names only (headings, summaries, titles), 'text' rules to any printed text.
 */
export const BANNED_SPELLINGS = Object.freeze([
  Object.freeze({ id: 'ndx-spacing', pattern: '나스닥100', flags: '', scope: 'text', use: INDEX_NAMES.ndx }),
  Object.freeze({ id: 'index-name-on-fund', pattern: `(?:${INDEX_WORDS})\\s*[(（]?\\s*(?:${FUND_WORDS})\\b`, flags: '', scope: 'text', use: 'the fund symbol alone ("SOXX"), or the index with its own value ("반도체(SOX)")' }),
  Object.freeze({ id: 'bare-factor-count', pattern: '\\d+\\s*요인(?!\\s*\\d)', flags: '', scope: 'text', use: 'factorTallyName(subject, total, burden)' }),
  Object.freeze({ id: 'ai-block-name', pattern: 'AI\\s?(?:조사|분석|해설)', flags: '', scope: 'heading', use: AI_BLOCK_NAME })
]);

/** Rendered-text scan: { texts, headings } → [{ id, text }] for every banned spelling found. */
export function renderedNameHits({ texts = [], headings = [] } = {}) {
  const hits = [];
  for (const rule of BANNED_SPELLINGS) {
    const re = new RegExp(rule.pattern, rule.flags);
    for (const text of rule.scope === 'heading' ? headings : texts) { const m = re.exec(String(text)); if (m) hits.push({ id: rule.id, text: String(text).slice(Math.max(0, m.index - 20), m.index + 60) }); }
  }
  return hits;
}
