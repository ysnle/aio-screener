// Where the money went and where it came from, as a class of read rather than one week's story: a few fixed groups of the
// 테마 screen's own membership (THEME_MAP themes and sub-themes, never a hand-picked list) ranked by their median return
// against the median of every theme member the ledger carries (the equal-weight reference), over fixed windows (one
// session, five, twenty, and since a rebound's low), the divergence pairs inside a parent judged by fixed lines, and one
// state word per window from a fixed vocabulary. Read from the ledger's per-stock daily returns (market-day.json `recent`,
// recent-returns.js); a window whose returns are missing is absent, never guessed.
//
// What it does not say: why. "AI agents replace software seats" is the market's story for a software sell-off; it is a
// cause candidate only where a collected headline says it (narrativeOf), and the divergence is stated without a cause
// otherwise. Loaded with the opening (market-story.js), never at boot; its lines are owned here, not in RULES, so the
// boot bundle does not carry them.
import { claim, say, sayJoin, NOTHING } from '../../shared/claim.js';
import { shortDate } from '../../content/date-labels.js';
import { finiteNumber } from '../../shared/number.js';
import { outcomeFrequency } from '../../shared/outcome-frequency.js';

/**
 * The lines. Per window: a group leads (or lags) the reference by leadPp of median return, and a pair diverges when its two
 * medians are gapPp apart. minMembers members with a value make a group's median; a sub-part of a pair's group is named
 * beside it when its median went partGapPp further the same way. Conventions, not a back-tested rule.
 */
export const ROTATION_RULES = Object.freeze({
  windows: Object.freeze([
    Object.freeze({ id: 'd1', sessions: 1, label: '하루', leadPp: 1.5, gapPp: 2 }),
    Object.freeze({ id: 's5', sessions: 5, label: '5거래일', leadPp: 3, gapPp: 4 }),
    Object.freeze({ id: 's20', sessions: 20, label: '20거래일', leadPp: 5, gapPp: 7 }),
    Object.freeze({ id: 'low', sessions: null, label: '저점 뒤', leadPp: 5, gapPp: 7 })
  ]),
  minMembers: 3,
  partGapPp: 2
});

/**
 * The groups, by the 테마 screen's ids: a whole theme (`theme`), some of its sub-themes (`parts`), all but some
 * (`exceptParts`), less another group's members (`minus`). The software theme's cloud platforms (MSFT·AMZN·GOOGL) and IT
 * services are left out: their moves belong to other stories (cloud capex, consulting).
 */
export const ROTATION_GROUPS = Object.freeze([
  Object.freeze({ id: 'semis', label: '반도체', theme: 'semiconductor' }),
  Object.freeze({ id: 'aiInfra', label: 'AI 인프라', theme: 'ai_infra', minus: Object.freeze(['semis']) }),
  Object.freeze({ id: 'security', label: '사이버보안', theme: 'software', parts: Object.freeze(['사이버보안']) }),
  Object.freeze({ id: 'saas', label: '엔터프라이즈 SaaS', theme: 'software', parts: Object.freeze(['엔터프라이즈 SaaS']) }),
  Object.freeze({ id: 'appSoftware', label: '그 밖 응용 소프트웨어', theme: 'software', exceptParts: Object.freeze(['사이버보안', '엔터프라이즈 SaaS', '클라우드 인프라', 'IT 서비스']) })
]);
// Unions the pairs compare (each part named when it went further).
export const ROTATION_UNIONS = Object.freeze({
  softwareEx: Object.freeze({ label: '소프트웨어(보안 제외)', of: Object.freeze(['saas', 'appSoftware']) }),
  ai: Object.freeze({ label: 'AI·반도체', of: Object.freeze(['semis', 'aiInfra']) })
});
export const ROTATION_REFERENCE_LABEL = '테마 종목 전체';
export const ROTATION_PAIRS = Object.freeze([
  Object.freeze({ id: 'security-software', a: 'security', b: 'softwareEx', parent: '소프트웨어' }),
  Object.freeze({ id: 'semis-software', a: 'semis', b: 'softwareEx', parent: '기술주' }),
  Object.freeze({ id: 'ai-market', a: 'ai', b: 'market', parent: '시장' })
]);

/** The fixed vocabulary: one state word for each span. */
export const ROTATION_WORDS = Object.freeze({
  'together-up': '동반 상승',
  'together-down': '동반 하락',
  'semis-tilt': '반도체 강세',
  'security-only': '보안만 강세',
  'software-exit': '소프트웨어 약세',
  'group-lead': '{group} 강세',
  none: '엇갈림 없음'
});

const MEASURE = Object.freeze({ d1: 'groupMedian1d', s5: 'groupMedian5d', s20: 'groupMedian20d', low: 'groupMedianSinceLow' });

/** Each group's members from the theme map (unknown symbols kept; the returns decide who counts). */
export function rotationMembers(themes = []) {
  const byId = new Map((Array.isArray(themes) ? themes : []).filter((theme) => theme?.id).map((theme) => [theme.id, theme]));
  const out = {};
  for (const spec of ROTATION_GROUPS) {
    const theme = byId.get(spec.theme);
    if (!theme) { out[spec.id] = []; continue; }
    const parts = Array.isArray(theme.subThemes) ? theme.subThemes : [];
    let list;
    if (spec.parts) list = parts.filter((part) => spec.parts.includes(part?.name)).flatMap((part) => part.tickers || []);
    else if (spec.exceptParts) list = parts.filter((part) => !spec.exceptParts.includes(part?.name)).flatMap((part) => part.tickers || []);
    else list = [...(theme.leaders || []), ...parts.flatMap((part) => part?.tickers || [])];
    const minus = new Set((spec.minus || []).flatMap((id) => out[id] || []));
    out[spec.id] = [...new Set(list.map(String))].filter((sym) => !minus.has(sym));
  }
  for (const [id, union] of Object.entries(ROTATION_UNIONS)) out[id] = [...new Set(union.of.flatMap((part) => out[part] || []))];
  return out;
}

const round2 = (value) => Math.round(value * 100) / 100;

/** The window's span on the US date list: { from, to, start, end } (rets indices), or null when the list cannot hold it. */
function spanOf(dates, asOf, win, low) {
  const at = Array.isArray(dates) ? dates.indexOf(asOf) : -1;
  if (at < 0) return null;
  let start;
  if (win.sessions) start = at - win.sessions + 1;
  else {
    const lowAt = low ? dates.indexOf(low) : -1;
    if (lowAt < 0 || lowAt >= at) return null;
    start = lowAt + 1;
  }
  if (start < 0) return null;
  return { from: start > 0 ? dates[start - 1] : null, first: dates[start], to: asOf, start, end: at, sessions: at - start + 1 };
}

/** A member set's cell over a span: median, share up, interquartile spread, count. Null below minMembers. */
function cellOf(rows, members, span) {
  const values = [];
  for (const sym of members) {
    const rets = rows?.[sym];
    if (!Array.isArray(rets)) continue;
    const slice = rets.slice(span.start, span.end + 1).map(finiteNumber);
    if (slice.length !== span.end - span.start + 1 || slice.some((value) => value == null)) continue;
    values.push((slice.reduce((product, value) => product * (1 + value / 100), 1) - 1) * 100);
  }
  if (values.length < ROTATION_RULES.minMembers) return null;
  const f = outcomeFrequency(values);
  return { median: round2(f.median), up: Math.round(f.upShare * 100), spread: round2(f.p75 - f.p25), n: f.n };
}

/**
 * The state of one window from its cells (rel = group median − reference median). The medians are hundredths, so each
 * difference is taken back to hundredths before it meets a line: 2.3 − 0.3 is 1.9999999999999998 in floating point and
 * must still meet a 2.00 line. A group's strength word needs that group to rank first among the groups, so the word
 * never names one group while another ran further.
 */
export function rotationState(cells, win) {
  const m = cells.market?.median;
  if (!Number.isFinite(m)) return null;
  const rel = (id) => (Number.isFinite(cells[id]?.median) ? round2(cells[id].median - m) : null);
  const shown = ROTATION_GROUPS.map((spec) => spec.id).filter((id) => cells[id]);
  if (shown.length < 2) return null;
  const gap = (a, b) => (Number.isFinite(cells[a]?.median) && Number.isFinite(cells[b]?.median) ? round2(cells[a].median - cells[b].median) : null);
  if (m !== 0 && shown.every((id) => Math.sign(cells[id].median) === Math.sign(m) && Math.abs(rel(id)) < win.leadPp)) return m > 0 ? 'together-up' : 'together-down';
  const top = [...shown].sort((a, b) => cells[b].median - cells[a].median)[0];
  if (top === 'semis' && rel('semis') >= win.leadPp && gap('semis', 'softwareEx') >= win.gapPp) return 'semis-tilt';
  if (top === 'security' && rel('security') >= win.leadPp && gap('security', 'softwareEx') >= win.gapPp && !(rel('semis') >= win.leadPp)) return 'security-only';
  if (rel(top) >= win.leadPp) return 'group-lead';
  if (rel('softwareEx') != null && rel('softwareEx') <= -win.leadPp) return 'software-exit';
  return 'none';
}

/**
 * A group's member count as the windows computed it (members with every return in the window), not the registered list:
 * one number when every window counted the same members, else the range. null without a cell.
 */
export function rotationCountOf(read, id, windows = read?.windows || []) {
  const ns = windows.map((win) => win.cells?.[id]?.n).filter(Number.isFinite);
  if (!ns.length) return null;
  const lo = Math.min(...ns), hi = Math.max(...ns);
  return lo === hi ? String(lo) : `${lo}~${hi}`;
}

/** A state's word; the generic lead names the group ranked first (leaders are sorted furthest ahead first). */
function stateWord(state, leaders, labelOf) {
  if (!state) return null;
  return state === 'group-lead' ? (leaders.length ? ROTATION_WORDS[state].replace('{group}', labelOf(leaders[0])) : null) : ROTATION_WORDS[state];
}

const figure = (id, label, win, value, asOf) => claim({ subject: `rotation:${id}`, measure: MEASURE[win.id], asOf,
  figures: [{ value, unit: 'pct', basis: MEASURE[win.id], label }] });

/**
 * The read.
 * @param {{themes?: object[], recent?: object|null, asOf: string, low?: string|null}} input `recent`: the ledger block
 *   ({ dates: { US }, rows: { SYM: rets[] } }); `low`: a rebound's low date, for the window since the low.
 * @returns {object|null} null without the ledger block or the session on its date list.
 */
export function rotationReadOf({ themes = [], recent = null, asOf, low = null } = {}) {
  const dates = recent?.dates?.US, rows = recent?.rows;
  if (!Array.isArray(dates) || !rows || !dates.includes(asOf)) return null;
  const members = rotationMembers(themes);
  const marketMembers = Object.keys(rows).filter((sym) => !/\.K[SQ]$/.test(sym));
  const ids = [...ROTATION_GROUPS.map((spec) => spec.id), ...Object.keys(ROTATION_UNIONS)];
  const labelOf = (id) => (id === 'market' ? ROTATION_REFERENCE_LABEL : ROTATION_GROUPS.find((spec) => spec.id === id)?.label || ROTATION_UNIONS[id]?.label || id);
  const windows = [];
  for (const win of ROTATION_RULES.windows) {
    const span = spanOf(dates, asOf, win, low);
    if (!span) continue;
    const cells = { market: cellOf(rows, marketMembers, span) };
    for (const id of ids) cells[id] = cellOf(rows, members[id] || [], span);
    if (!cells.market) continue;
    const state = rotationState(cells, win);
    const rel = (id) => (cells[id] ? round2(cells[id].median - cells.market.median) : null);
    const groupIds = ROTATION_GROUPS.map((spec) => spec.id).filter((id) => cells[id]);
    const leaders = groupIds.filter((id) => rel(id) >= win.leadPp).sort((a, b) => rel(b) - rel(a));
    const laggards = groupIds.filter((id) => rel(id) <= -win.leadPp).sort((a, b) => rel(a) - rel(b));
    const pairs = ROTATION_PAIRS.filter((pair) => cells[pair.a] && cells[pair.b]).map((pair) => {
      const gap = round2(cells[pair.a].median - cells[pair.b].median);
      return { ...pair, gap, diverges: Math.abs(gap) >= win.gapPp };
    });
    windows.push({ ...win, ...span, cells, rel: Object.fromEntries([...ids].filter((id) => cells[id]).map((id) => [id, rel(id)])), state, word: stateWord(state, leaders, labelOf), leaders, laggards, pairs });
  }
  if (!windows.length) return null;
  const read = { asOf, low, windows, members: Object.fromEntries(ids.map((id) => [id, (members[id] || []).length])), marketCount: marketMembers.length, labelOf };
  read.lines = Object.fromEntries(windows.map((win) => [win.id, windowSaid(read, win)]));
  const head = windows.find((win) => win.id === 'd1');
  read.word = head?.word || null;
  return read;
}

const pctOf = (read, win, id) => figure(id, read.labelOf(id), win, win.cells[id].median, read.asOf);
/** One group by name with its median on a window: "반도체 +4.0%" (the 테마와 섹터 readers, rotation-pairs.js, say it the same way). */
export const named = (read, win, id) => say('{lab} {m}', { lab: read.labelOf(id), m: pctOf(read, win, id) });

// The states decided against software ex-security, which the sentence then names as a whole beside its groups.
const AGAINST_SOFTWARE = new Set(['semis-tilt', 'security-only', 'software-exit']);

/** One window's sentence: its state word, who led and lagged the reference, and software ex-security when it decided. */
function windowSaid(read, win) {
  if (!win.state) return NOTHING;
  const lead = win.id === 'd1' ? say(shortDate(read.asOf)) : (win.id === 'low' && read.low) ? say('{d} 저점 뒤', { d: shortDate(read.low) }) : say(win.label);
  const ref = named(read, win, 'market');
  if (win.state.startsWith('together')) return say('{w} {word}: {ref}, 묶음 모두 같은 방향.', { w: lead, word: win.word, ref });
  const list = (ids) => sayJoin(ids.map((id) => named(read, win, id)), ', ');
  const body = sayJoin([
    win.leaders.length ? say('앞선 곳 {l}', { l: list(win.leaders) }) : NOTHING,
    win.laggards.length ? say('뒤처진 곳 {l}', { l: list(win.laggards) }) : NOTHING,
    AGAINST_SOFTWARE.has(win.state) && win.cells.softwareEx ? named(read, win, 'softwareEx') : NOTHING
  ], '; ');
  return body.text ? say('{w} {word}: {body}(기준 {ref}).', { w: lead, word: win.word, body, ref }) : say('{w} {word}(기준 {ref}).', { w: lead, word: win.word, ref });
}

/**
 * The face line: the session's window, then the longest window whose state differs from it (the structure under the day).
 * NOTHING without a read.
 */
export function rotationLineSaid(read) {
  if (!read) return NOTHING;
  const day = read.windows.find((win) => win.id === 'd1');
  const longer = ['low', 's20', 's5'].map((id) => read.windows.find((win) => win.id === id)).find((win) => win?.state && win.state !== day?.state && win.state !== 'none');
  return sayJoin([day ? read.lines.d1 : NOTHING, longer ? read.lines[longer.id] : NOTHING], ' ');
}


/**
 * 시장 상태's tie to the rebound: since the rebound's low, how many of the groups beat the reference and where it gathered.
 * A rebound a few groups carry while the rest trail is narrow; the rebound's own stage word (rebound.js) is unchanged.
 * NOTHING without the since-the-low window or on a state that is not a divergence.
 */
export function rotationReboundSaid(read, rebound) {
  const win = read?.windows?.find((item) => item.id === 'low');
  if (!win?.state || !rebound?.word || win.state === 'none' || win.state.startsWith('together')) return NOTHING;
  const shown = ROTATION_GROUPS.map((spec) => spec.id).filter((id) => win.cells[id]);
  const ahead = shown.filter((id) => win.rel[id] > 0).length;
  const lowest = [...shown].sort((a, b) => win.rel[a] - win.rel[b])[0];
  const lagging = win.laggards.length ? win.laggards : (win.rel[lowest] < 0 ? [lowest] : []);
  if (!win.leaders.length) return NOTHING;
  return sayJoin([
    say(ahead * 2 <= shown.length ? '{d} 저점 뒤 반등은 {lead}에 몰렸습니다(묶음 {n}곳 중 기준 {ref}보다 앞선 곳 {k}곳).' : '{d} 저점 뒤 반등은 {lead}가 이끌었습니다(묶음 {n}곳 중 기준 {ref}보다 앞선 곳 {k}곳).', { d: shortDate(read.low), lead: sayJoin(win.leaders.slice(0, 2).map((id) => named(read, win, id)), '·'),
      n: String(shown.length), ref: named(read, win, 'market'), k: String(ahead) }),
    lagging.length ? say('{l}는 덜 따라왔습니다.', { l: sayJoin(lagging.map((id) => named(read, win, id)), ', ') }) : NOTHING,
    ahead * 2 <= shown.length ? say('반등 단계는 {w} 그대로이고, 오른 폭은 소수 묶음에 실려 있습니다.', { w: rebound.word }) : NOTHING
  ], ' ');
}

// The market's own name for a software sell-off and its claimed cause: a candidate only where a collected text says it.
const NARRATIVE = /\bsaas\b|seat-based|per-seat|software (?:sell-?off|rout|stocks? (?:fall|slide|slump|drop))|소프트웨어(?:주)? (?:급락|하락|매도)|(?:\bai\b|에이전트).{0,20}(?:대체|잠식|replace|disrupt)/i;
/**
 * Collected texts (headline titles, digest summaries) that state the software-displacement story, as { count, examples }.
 * null when none does: the face then says the divergence without a cause.
 */
export function narrativeOf(texts = []) {
  const hits = (Array.isArray(texts) ? texts : []).map((text) => String(text || '')).filter((text) => NARRATIVE.test(text));
  return hits.length ? { count: hits.length, examples: hits.slice(0, 2) } : null;
}

/** The read as typed lines for the chat's flow block (kind 'rotation'). */
export function rotationFacts(read, { narrative = null } = {}) {
  if (!read) return [];
  const out = [];
  // The line prefix is the chat flow block's key (scripts/lib/screen-reading.mjs matches it); the period is the base
  // close the returns are measured from to the last close, so a one-session window reads "12/2 종가 대비 12/3".
  for (const win of read.windows) {
    if (!read.lines[win.id]?.text) continue;
    const period = win.from ? `${shortDate(win.from)} 종가 대비 ${shortDate(win.to)}` : `${shortDate(win.to)}까지`;
    const counted = [...ROTATION_GROUPS.map((spec) => spec.id), 'market'].filter((id) => win.cells[id]).map((id) => `${read.labelOf(id)} ${win.cells[id].n}`).join(', ');
    out.push(`강약 순위 ${win.label}(${win.sessions}세션, ${period}, 묶음 중앙값, 계산에 든 종목 수 ${counted}, 상태어는 규칙으로 정함): ${read.lines[win.id].text}`);
  }
  const counts = ROTATION_GROUPS.map((spec) => `${spec.label} ${read.members[spec.id]}`).join(', ');
  out.push(`강약 순위 묶음 구성(테마 화면 분류에 등록된 종목 수, 수익률이 빈 종목은 계산에서 빠짐): ${counts}; 기준 ${ROTATION_REFERENCE_LABEL} 동일가중 중앙값`);
  out.push(narrative ? `소프트웨어 약세의 해석 후보(수집된 기사 ${narrative.count}건이 말함, 사실 아님): ${narrative.examples.join(' / ')}`
    : '소프트웨어 약세의 원인: 수집된 기사·조사 자료에 근거 없음. AI가 소프트웨어를 대체한다는 이야기는 확인되지 않은 해석이므로 원인으로 말하지 말 것');
  return out;
}
