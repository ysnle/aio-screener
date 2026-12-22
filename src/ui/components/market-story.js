// 시장 상태 › 시나리오와 전망's last card — 무슨 일이 있었나. One picture (one week of moves on the shared two-sided bar, STORY_SESSIONS),
// one reading (domain/market/story/market-story.js), the week-ahead list on the face, and one raw-table fold with the
// asset-by-asset confirmation and the earnings reactions. The week-ahead list owns the next release on this page; the 다음에 확인할 것
// card below keeps the two price checks.
import { buildMarketStory, buildMarketOpening, fallStandings, koreaPlaceSaid } from '../../domain/market/story/market-story.js';
import { LONGRUN_DEFINITION } from '../../domain/market/indices/long-run.js';
import { fallBars } from './fall-bars.js';
import { RULES } from '../../domain/rules/thresholds.js';
import { refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { signedFill, signedScale, signedTrack } from './signed-bar.js';
import { frameHead, frameReading, markFrame } from './section-frame.js';
import { openRouteSection } from './page-flow.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { otherCloseLabel } from '../../domain/market/session/page-close.js';
import { FOLLOW_THROUGH_WORDS } from '../../domain/content/rebound-words.js';
import { el } from './dom.js';
import { faceCreditTerms } from '../../domain/content/face-terms.js';
import { reboundTrackBlock } from './rebound-track.js';
import { REBOUND_TRACK_WORDS } from '../../domain/market/story/rebound-track.js';
import { fallDepthSaid, reboundTieSaid } from '../../domain/market/story/fall-rebound-said.js';
import { foldSummary, keepOpenFolds, markFold } from './indicator-face.js';
import { directionOf, changeText } from '../../domain/shared/number.js';
import { EARNINGS_CALENDAR, EVENT_BRIEFS, MARKET_DAY, INDEX_LONGRUN } from '../../data/artifact-registry.js';
import { afterHoursRegularMoves, headShareInputs, latestMarketInterpretation } from '../../data/selectors/interpretation.js';
import { marketStoryInput, macroReleasesLoaded } from '../../data/selectors/schedule-inputs.js';
import { liveFactOf } from '../../domain/market/story/rebound-quality.js';
import { kstMinute } from '../../domain/content/kst-stamp.js';
import { quoteIsNow } from '../../domain/market/session/quote-now.js';
import { outcomeLine } from '../../domain/briefing/watched-outcome.js';
import { CONSENSUS_KEY, requestConsensusEstimates } from '../../data/consensus-estimates.js';
import { requestKrInvestorFlows, krInvestorFlowView } from '../../data/kr-investor-flows.js';
import { KOREA_BIG_MOVE_PCT } from '../../domain/market/korea/korea-session-link.js';
import { dayNarrative, narrativeFor } from '../../domain/market/story/day-narrative.js';
import { bridgesFor } from '../../domain/market/story/bridges.js';
import { foreignFlowRead } from '../../domain/market/korea/foreign-flow-read.js';
import { sessionAdvanceRatio } from '../../domain/market/story/session-shape.js';
// Asks for an artifact and returns the copy in hand. Its arrival is announced (input-landed.js) and the screens repaint
// through their input registration (route-inputs.js OPENING_INPUTS) with the interpretation of that moment — the old
// per-call repaint closures re-ran a paint with the interpretation they were made with, so a late history.json could
// leave the opening on an older read.
function ensure(root, artifact) {
  refreshSharedArtifact(root, artifact).catch(() => {});
  return root?.[artifact.key] || null;
}

function bars(doc, story, day = null) {
  const wrap = el(doc, 'div', null, 'mk-story__bars');
  wrap.append(el(doc, 'div', `등락(%), ${shortDate(story.start)} 종가 → ${shortDate(story.asOf)} 종가`, 'briefing-move-head'));
  const max = signedScale(story.bars.map((row) => row.pct), 5);
  for (const row of story.bars) {
    const line = el(doc, 'div', null, 'briefing-move-row');
    line.dataset.group = row.group;
    // A 24-hour asset kept trading after the close: the ledger's live move since that close rides on its row with its time.
    const live = liveFactOf(day, row.id, row.asOf || story.asOf);
    line.append(el(doc, 'span', row.label, 'briefing-move-label'),
      signedTrack(doc, [signedFill(doc, row.pct, max, { className: row.group === 'other' ? 'is-other' : '' })], 'briefing-move-track'),
      // A leg on its own market's sessions (the KRX ones end a day later) names its end date.
      el(doc, 'span', `${changeText(row.pct)}${row.asOf && row.asOf !== story.asOf ? ` (${shortDate(row.asOf)})` : ''}`, 'briefing-move-value'));
    if (live) {
      line.dataset.live = 'true';
      // "종가 뒤 지금 -12.3% (… 관측)" carried no close date and said "지금" for any age. The close it is measured
      // from is named; "지금" only for an observation inside the live age limit (quote-now.js).
      const now = quoteIsNow(live.observedAt, { allDay: true });
      line.append(el(doc, 'span', `${shortDate(live.closeDate)} 종가 뒤 ${now ? '지금 ' : ''}${changeText(live.change)} (${kstMinute(live.observedAt)} 관측)`, 'briefing-move-live'));
    }
    wrap.append(line);
  }
  return wrap;
}

function weekList(doc, root, story) {
  if (!story.week.length) return null;
  const box = el(doc, 'div', null, 'mk-story__week');
  box.append(el(doc, 'h3', `${story.weekWord || '다가오는'} 판단을 바꿀 일정`, 'mk-story__sub'));
  const list = el(doc, 'ol', null, 'mk-watch__list');
  story.week.forEach((row, index) => {
    const item = el(doc, 'li', null, 'mk-watch__item');
    item.dataset.kind = row.kind;
    const text = el(doc, 'span', null, 'mk-watch__text');
    text.append(el(doc, 'b', `${row.when} ${row.title}`));
    // A passed item: its result (or that it awaits one) first, then the question it carried (watched-outcome.js).
    if (row.phase) { item.dataset.phase = row.phase; text.append(el(doc, 'span', outcomeLine(row), 'mk-story__result')); }
    text.append(el(doc, 'span', row.why, 'mk-story__if'));
    if (row.caution) text.append(el(doc, 'span', row.caution, 'mk-story__if mk-story__caution'));
    item.append(el(doc, 'span', String(index + 1), 'mk-watch__num'), text);
    list.append(item);
  });
  // The list as one sequence: the order, what each kind of result is judged by, and how to move through it.
  if (story.frame) {
    const frame = el(doc, 'div', null, 'mk-story__frame');
    frame.append(el(doc, 'p', story.frame.chain.join(' → '), 'mk-story__chain'));
    const rules = el(doc, 'dl', null, 'mk-story__criteria');
    for (const row of story.frame.criteria) rules.append(el(doc, 'dt', row.label), el(doc, 'dd', row.text));
    frame.append(rules, el(doc, 'p', story.frame.conduct, 'mk-story__conduct'));
    box.append(frame);
  }
  const link = el(doc, 'button', '날짜별 전체 일정과 결과별 시나리오 → 브리핑', 'flow-next-link');
  link.type = 'button';
  link.addEventListener('click', () => openRouteSection(doc, root, 'briefing', 'briefing-checks'));
  box.append(list, link);
  return box;
}

function detailFold(doc, root, story) {
  // The rows behind the reading: the week's schedule (브리핑 owns it by date), where the indexes sit on the chart, the other
  // assets and the earnings reactions.
  const fold = markFold(el(doc, 'details', null, 'mk-story__more'), 'raw-table');
  fold.append(foldSummary(doc, 'raw-table', `일정, ${story.levels ? '차트 위치, ' : ''}금리·신용·유가·금·한국 확인과 실적 반응`));
  const week = weekList(doc, root, story);
  if (week) fold.append(week);
  if (story.levels?.read) fold.append(el(doc, 'p', story.levels.read, 'mk-story__read'));
  if (story.levels) {
    fold.append(el(doc, 'h3', '차트 위 지수의 위치', 'mk-story__sub'));
    const list = el(doc, 'dl', null, 'mk-story__checks');
    for (const row of story.levels.rows) {
      const item = el(doc, 'div', null, 'mk-story__check');
      item.dataset.level = row.id;
      item.append(el(doc, 'dt', row.label), el(doc, 'dd', row.value, 'mk-story__value'));
      list.append(item);
    }
    fold.append(list);
  }
  if (story.checks.length) {
    fold.append(el(doc, 'h3', '다른 자산의 확인', 'mk-story__sub'));
    const list = el(doc, 'dl', null, 'mk-story__checks');
    for (const row of story.checks) {
      const item = el(doc, 'div', null, 'mk-story__check');
      item.dataset.check = row.id;
      item.append(el(doc, 'dt', row.label), el(doc, 'dd', row.value, 'mk-story__value'), el(doc, 'dd', row.read, 'mk-story__read'));
      list.append(item);
    }
    fold.append(list);
  }
  if (story.earnings.length) {
    fold.append(el(doc, 'h3', '실적 발표 다음 날 주가와 보도된 이유', 'mk-story__sub'));
    const table = el(doc, 'table', null, 'mk-story__earnings');
    const head = el(doc, 'tr');
    for (const label of ['종목', '다음 날', '보도된 이유', '설비투자']) head.append(el(doc, 'th', label));
    table.append(el(doc, 'thead'));
    table.tHead.append(head);
    const body = el(doc, 'tbody');
    for (const row of story.earnings) {
      const tr = el(doc, 'tr');
      tr.dataset.symbol = row.symbol;
      const direction = directionOf(row.pct, 1);
      const move = el(doc, 'td', changeText(row.pct), direction === 'up' ? 'is-up' : direction === 'down' ? 'is-down' : '');
      tr.append(el(doc, 'td', `${row.name} ${shortDate(row.date)}`), move, el(doc, 'td', row.reason || '보도된 이유 없음'), el(doc, 'td', row.capex || '—'));
      body.append(tr);
    }
    table.append(body);
    const scroll = el(doc, 'div', null, 'mk-story__table');
    scroll.append(table);
    fold.append(scroll);
  }
  return fold;
}

// The story with the artifacts it reads, and the key that changes when any of them does. 오늘's next-event line reads the
// same story (home-ahead.js), so the two screens name the same week ahead.
export function readMarketStory(root, interpretation) {
  const briefs = ensure(root, EVENT_BRIEFS);
  const calendar = ensure(root, EARNINGS_CALENDAR);
  // The market-day stories' movers — a report one of them is about joins the week list whatever its weight.
  const day = ensure(root, MARKET_DAY);
  // One input assembly with the chat's `week` (schedule-inputs.js).
  const input = marketStoryInput(root, interpretation, { briefs, calendar, day });
  const { history, macroHistory, events } = input;
  const key = [history.at?.(-1)?.date, briefs?.generatedAt, calendar?.generatedAt, macroHistory?.generatedAt || (macroHistory ? 'loaded' : ''), interpretation?.crossroads?.nextEvent?.id, events.map((e) => `${e.id}:${e.date}`).join(','), day?.generatedAt || '',
    // A watched item turns upcoming → awaiting → result with the clock and the after-hours prints (watched-outcome.js).
    root?._aioAfterHours?.fetchedAt || '', macroReleasesLoaded() ? 'releases' : '', Math.floor(Date.now() / 600000)].join('|');
  // Built on demand: a render whose key has not changed keeps its card and skips the build.
  const build = () => buildMarketStory(input);
  return { key, build };
}

// ---- v60.50: the opening read on the faces of 오늘 and 시장 상태 ----------------------------------------
// The domain (buildMarketOpening) owns every sentence; this paints its lines. The long-run tables (index-longrun.json,
// weekly) join when published; without them the sentences fall back to the record history.json holds.
let openingMemo = null;
export function readMarketOpening(root, interpretation) {
  const longrun = ensure(root, INDEX_LONGRUN);
  // A caller without the interpretation (기술적 분석's standings) reads the last one built, so the memo stays one opening.
  const shared = interpretation || latestMarketInterpretation(root);
  const regime = shared?.regime || null;
  const events = Array.isArray(shared?.events) ? shared.events : [];
  const history = shared?.inputs?.history || root?._aioHistory || [];
  const macroHistory = shared?.inputs?.macroHistory || root?._aioMacroHistory || null;
  // The session's ledger and after-close reports (market-day.json, event-briefs.json, data.json afterHours) join when loaded.
  const day = ensure(root, MARKET_DAY);
  const briefs = ensure(root, EVENT_BRIEFS);
  const afterHours = root?._aioAfterHours || null;
  const regularMoves = afterHoursRegularMoves(root, afterHours);
  // The session's 5-minute path, read where the page fetched the bars (home-index-strip.js; announced as an input).
  const path = root?._aioSessionPath || null;
  // The earnings line reads the interpretation's index-earnings stage, which needs the consensus file (asked once, lazily).
  if (!root?.[CONSENSUS_KEY]) requestConsensusEstimates(root);
  const earnings = shared?.indexEarnings || null;
  // The screener rows arrive after the first paint; their landing ('screenerRows') repaints the screens, so the reporters'
  // regular-session moves join.
  // The KOSPI investor flows join the 한국 line only on a large KOSPI session, so they are asked for only then (below).
  const flows = krInvestorFlowView(root);
  const key = [flows.state === 'ok' ? flows.markets.map((market) => market.date).join(',') : flows.state, Object.keys(regularMoves || {}).length, history.at?.(-1)?.date, history.length, macroHistory?.generatedAt || (macroHistory ? 'loaded' : ''), longrun?.generatedAt || '', day?.generatedAt || '', briefs?.generatedAt || '', afterHours?.fetchedAt || '', path ? `${path.asOf}:${path.said.text.length}` : '', earnings?.available ? `${earnings.asOf}:${earnings.up}:${earnings.down}` : '',
    events.map((event) => `${event.id}:${event.date}`).join(',')].join('|');
  if (openingMemo?.key !== key || openingMemo.history !== history || openingMemo.regime !== regime) openingMemo = { key, history, regime, opening: buildMarketOpening({ history, macroHistory, longrun, day, afterHours, briefs, regularMoves, regime, events, earnings, flows, path, themes: Array.isArray(root?.THEME_MAP) ? root.THEME_MAP : [] }) };
  const kospi = openingMemo.opening?.rows?.kospi?.moves?.[1];
  if (flows.state === 'loading' && Math.abs(kospi) >= KOREA_BIG_MOVE_PCT) requestKrInvestorFlows(root);
  return openingMemo.opening;
}

/** One face line: the lede, a labelled line (its label first; with `tag`, a state word as a small tag) or the record line. */
export function openingLine(doc, line, { tag = false } = {}) {
  const p = el(doc, 'p', null, 'opening-line');
  p.dataset.part = line.id;
  if (line.label) p.append(tag ? el(doc, 'span', line.label, 'sx-chip sx-chip--sm') : el(doc, 'b', line.label, 'opening-line__label'), doc.createTextNode(tag ? ' ' : ' — '));
  // The owner line counts spreads and rate moves in bp (fold, AI); the face prints them in %p (face-terms.js).
  p.append(doc.createTextNode(faceCreditTerms(line.said.text)));
  return p;
}

const linesOf = (doc, opening, ids, options) => ids.map((id) => opening.lines.find((line) => line.id === id)).filter(Boolean).map((line) => openingLine(doc, line, options));

/** The rebound tracker's head in a few words ("11/20 저점 뒤 4일째 반등 시도"), for the screens that link to it. */
const trackHead = (track) => `${track.head.text} ${track.word}`;

/** Where the fall stands, the same on both faces: the lede, the bars, the diagnosis with its state word as a small tag. */
const fallBlock = (doc, opening, history = null) => [...linesOf(doc, opening, ['lede']), fallBars(doc, opening.bars, ['종가 고점 대비 하락', otherCloseLabel(opening.asOf, '기준', undefined, history)].filter(Boolean).join(', ')),
  ...linesOf(doc, opening, ['diagnosis'], { tag: true })];

/**
 * Whether the other markets confirm the rebound, in 시장 상태's rebound section: the head (the tally word and line), then one
 * row per market — its name, its mark (확인 / 미확인 / 자료 없음) and its figures from the low to the latest close. Only on a
 * rebound; what state those markets are in is the axis rows' above.
 */
export function crossBlock(doc, lines) {
  const rows = lines.filter((line) => line.id === 'cross');
  const head = lines.find((line) => line.id === 'cross-head');
  if (!rows.length || !head) return [];
  const box = el(doc, 'div', null, 'opening-cross');
  box.dataset.part = 'cross';
  const title = el(doc, 'p', null, 'opening-cross__head');
  title.append(el(doc, 'b', head.label), doc.createTextNode(` — ${head.said.text}`));
  const list = el(doc, 'ul', null, 'opening-cross__rows');
  for (const line of rows) {
    const item = el(doc, 'li', null, 'opening-cross__row');
    item.dataset.check = line.key;
    const tag = el(doc, 'span', line.tag, 'opening-cross__state');
    tag.dataset.state = line.state;
    const name = el(doc, 'span', null, 'opening-cross__name');
    name.append(el(doc, 'b', line.name), doc.createTextNode(' '), tag);
    item.append(name, el(doc, 'span', line.figures.text, 'opening-cross__figures'));
    list.append(item);
  }
  box.append(title, list);
  return [box];
}

// 오늘's face is home-face.js's (DESIGN 2026-12-02 §4): it reads readMarketOpening and readMarketStory above.

/** A row to another screen or view (the shell's .next-row): its name and what it holds there. */
function nextRow(doc, name, state, open) {
  const row = el(doc, 'button', null, 'next-row');
  row.type = 'button';
  if (typeof open === 'string') { row.dataset.action = 'showPage'; row.dataset.arg = open; } else row.addEventListener?.('click', open);
  row.append(el(doc, 'b', name, 'next-row__name'), el(doc, 'span', state, 'next-row__state'));
  return row;
}

/**
 * 시장 상태 › 지금's rebound block (DESIGN 2026-12-02 §4): the tracker — 반등 시도 n일째, the six-stage bar, which groups led
 * the rebound (one rotation sentence; the groups × windows table is 테마와 섹터's), the fail line and the 20/50/200-day
 * ladder — with the other markets' confirmation, where the rebound split, the record and earnings lines in its raw fold.
 * Where the fall stands and the last session are 오늘's, one row away; the rebound's stance is the 시나리오 guide's.
 * Without a rebound the block is where the fall stands. A fold the reader opened stays open across a repaint.
 */
export function paintSignalFace(doc, host, opening, history = null) {
  if (!host || !opening?.available || !opening.lines?.length) return false;
  const reopen = keepOpenFolds(host);
  const rotation = linesOf(doc, opening, ['rotation-rebound']);
  const raw = [...crossBlock(doc, opening.lines), ...linesOf(doc, opening, ['spread', 'records', 'earnings'])];
  const tracker = reboundTrackBlock(doc, opening.track, { history, asOf: opening.asOf, onFill: () => reopen(), lead: rotation, raw });
  const rebound = el(doc, 'div', null, 'mk-opening__rebound');
  if (tracker) rebound.append(tracker);
  else rebound.append(el(doc, 'h2', '하락 위치', 'rebound-track__head'), ...fallBlock(doc, opening, history), ...rotation, ...raw);
  const rows = el(doc, 'div', null, 'next-rows mk-opening__next');
  rows.append(...(rotation.length ? [nextRow(doc, '테마와 섹터', '묶음별 수익률', 'themes')] : []),
    nextRow(doc, '오늘', tracker ? '하락 위치와 직전 세션' : '직전 세션', 'home'),
    ...(tracker ? [nextRow(doc, '시나리오와 전망', '조건별 대응', () => globalThis._aioShowPageView?.('page-signal', 'story', { byReader: true }))] : []));
  host.replaceChildren(rebound, rows);
  reopen();
  host.dataset.asOf = opening.asOf;
  host.hidden = false;
  return true;
}

function openingFolds(doc, opening) {
  const raw = markFold(el(doc, 'details', null, 'ind-fold ind-fold--raw-table mk-opening__more'), 'raw-table');
  raw.append(foldSummary(doc, 'raw-table', '지수별 하루·2거래일·5거래일 등락과 고점 대비'));
  const list = el(doc, 'ul', null, 'mk-opening__table');
  for (const row of opening.table) list.append(el(doc, 'li', row.said.text));
  raw.append(list);
  const S = RULES.story, C = RULES.credit, G = RULES.growth, D = RULES.dollar, P = RULES.policy, X = RULES.crossMarket;
  const method = markFold(el(doc, 'details', null, 'ind-fold ind-fold--method mk-opening__method'), 'method');
  method.append(foldSummary(doc, 'method', '단계·진단·반등·다른 시장을 정하는 규칙'),
    el(doc, 'p', `단계: 종가 고점 대비 -${S.correctionPct}% 이하 조정, -${S.bearPct}% 이하 약세장, -${S.bearPct}%까지 ${S.bearEdgePp}%p 안이면 약세장 문턱, -${S.correctionPct}%보다 얕으면 조정 전. 첫 문장의 '시장 전체'는 S&P 500의 단계입니다. 막대는 같은 눈금이고 점선이 -${S.correctionPct}%와 -${S.bearPct}%입니다. 반도체는 필라델피아 반도체 지수(SOX), 고점은 ${opening.longrun ? '장기 기록의 종가 고점' : '이 화면 기록(2025-09-30 이후)의 종가 고점'}입니다.`, 'mk-story__read'),
    el(doc, 'p', `진단: 하이일드 스프레드 ${C.stressAtBp}bp 이상이면 금융 불안형. 실업률 3개월 평균이 1년 저점보다 ${G.sahmRecessionAt}%p 이상 높거나 실업수당 청구가 1년 저점보다 ${G.claimsRiseAbovePct}% 이상 많고, 나스닥 100과 동일가중의 고점 대비 낙폭 차이가 ${S.unwindGapPp}%p 미만이거나 50일선 위 종목이 ${S.broadBelowPct}% 미만이면 침체형. 나스닥 100이 동일가중보다 ${S.unwindGapPp}%p 이상 더 내렸으면 쏠림 되돌림, 그 밖에는 판단 보류. 신용 스프레드(하이일드)가 5거래일 +${C.widen5dBp}bp 이상 벌어지면 '빠르게 확대 중'을 덧붙입니다. 나스닥 100이나 동일가중이 고점 뒤 -${S.correctionPct}%에 닿은 적이 없으면 진단하지 않습니다.`, 'mk-story__read'),
    el(doc, 'p', `반등: 나스닥 100이 고점 뒤 -${S.correctionPct}%에 닿은 하락 안에서, 가장 낮은 종가보다 ${S.reboundPct}% 이상 높게 마감하면 반등 시도이고 그 저점이 지켜지는 동안 이어집니다. 그 뒤 S&P 500과 나스닥 100이 함께 50일선과 200일선 위로 마감하면 추세 회복이며, 둘 다 200일선 위에 있는 동안 이어집니다. 반등이 시작된 저점 아래로 마감한 날은 반등 실패입니다. ${FOLLOW_THROUGH_WORDS.name}는 다른 지수인 나스닥 종합의 종가와 거래량으로 셉니다(저점 뒤 ${RULES.rallyAttempt.minDay}일째부터 하루 ${RULES.rallyAttempt.gainPct}% 이상 오르며 거래량이 전날보다 많은 날). 50일선·200일선은 최근 50·200거래일 종가의 평균입니다.`, 'mk-story__read'),
    el(doc, 'p', `다른 시장: 신용·변동성·시장 폭·금리의 상태는 이 화면의 지표 판정과 같은 규칙입니다. 달러는 달러 지수 20거래일 +${D.rise20dPct + D.bufferPct}% 이상(1년 범위 ${D.rangeHighAt * 100}% 이상이면 +${D.rise20dPct}% 이상)이면 부담, ${D.fall20dPct}% 이하면 양호입니다. 금리 경로는 2년물과 기준금리 중간값의 차이가 +${P.pricedMovePp}%p 이상이면 인상 반영, -${P.pricedMovePp}%p 이하면 인하 반영, 그 사이는 동결 부근이고, 약 ${X.pathLookbackDays}일 전 관측보다 ${X.pathMoveBp}bp 이상 달라졌을 때 그 방향으로 움직인 것으로 봅니다. 2년물에는 기간·위험 프리미엄이 섞여 있어 인상·인하 횟수가 아닙니다.`, 'mk-story__read'),
    el(doc, 'p', '이 기준들은 시장에서 흔히 쓰는 관행이며, 과거 자료로 검증한 예측 규칙이 아닙니다.', 'mk-story__read'));
  return [raw, method];
}

// The bridge inputs 시장 상태 holds (bridges.js): each index's side of its 200-day line, and for the scenario and 한국
// views the lead scenario beside the won's five sessions and foreigners' five-session KOSPI net.
const WON_STRONG_5D_PCT = -0.5;
function signalBridgeInput(root, interpretation, opening) {
  const ma200 = ['spx', 'ndx'].map((id) => opening?.rows?.[id]).filter((row) => row?.episode?.ma200 != null)
    .map((row) => ({ label: row.label, above: row.episode.close > row.episode.ma200 }));
  const history = interpretation?.inputs?.history || root?._aioHistory || [];
  const krw = history.filter((row) => Number.isFinite(row?.usdkrw));
  const won5 = krw.length > 5 ? (krw.at(-1).usdkrw / krw.at(-6).usdkrw - 1) * 100 : null;
  const flows = krInvestorFlowView(root);
  const foreign5 = flows.state === 'ok' ? flows.markets.find((market) => market.id === 'kospi')?.trends.find((row) => row.id === 'foreign')?.sum5 : null;
  // The dollar index's last session (the dollar-korea pair says the 20-session state and this day apart).
  const dxy = history.filter((row) => Number(row?.dxy) > 0);
  const dollarDay = dxy.length > 1 && dxy.at(-1).dxy !== dxy.at(-2).dxy ? (dxy.at(-1).dxy / dxy.at(-2).dxy - 1) * 100 : null;
  return { ma200, leadScenario: interpretation?.crossroads?.leadId || null, wonStrong: won5 == null ? null : won5 <= WON_STRONG_5D_PCT, dollarDay,
    foreignBuy: Number.isFinite(foreign5) ? foreign5 > 0 : null, foreign: foreignFlowRead(flows) };
}
const bridgeLines = (doc, rows, skip = []) => rows.filter((row) => !skip.includes(row.said)).map((row) => {
  const line = el(doc, 'p', row.said, 'opening-line story-tie__bridge');
  const go = bridgeLinkButton(doc, row.link);
  if (go) line.append(doc.createTextNode(' '), go);
  return line;
});

/**
 * 시장 상태 › 시나리오's second head sentence: the lead scenario held against the Korean market (bridges.js dollar-korea),
 * so the head says at once whether the lead's Korean leg is in sight. Empty when the pair does not hold.
 */
export function scenarioLeadBridge(root, interpretation) {
  return bridgesFor('signal-story', signalBridgeInput(root, interpretation, null)).find((row) => row.id === 'dollar-korea') || null;
}

/** A bridge's link line to the screen that owns the full sentence (bridges.js `link`): "한국: 외국인 5일 순매수·20일 순매도 →". */
export function bridgeLinkButton(doc, link) {
  if (!link?.label) return null;
  const go = el(doc, 'button', link.label, 'flow-next-link story-tie__link');
  go.type = 'button';
  Object.assign(go.dataset, { action: 'showPage', arg: link.route, ...(link.view ? { view: link.view } : {}) });
  return go;
}

/**
 * 시장 상태 › 지금's head sentence (DESIGN §4: 판정과 바뀐 점): the day narrative's `changed` clause — the verdict against
 * the session (day-narrative.js; the session's shape itself is 오늘's) — and whether the rebound stage moved that session
 * (rally-stages.js, the same ladder the rebound block draws, read through the session and the one before), then the
 * screen's bridges (bridges.js 'signal'). Under the verdict word, above the 5-session comparison. Hidden without a session.
 */
let headStages = null;
function paintHeadRead(doc, root, interpretation, opening, history) {
  const prev = doc.getElementById('regime-previous');
  if (!prev) return;
  let node = doc.getElementById('regime-head-read');
  if (!node) { node = el(doc, 'p', null, 'mk-hero__read'); node.id = 'regime-head-read'; node.hidden = true; node.dataset.headline = ''; prev.before(node); }
  let tie = doc.getElementById('regime-head-bridges');
  if (!tie) { tie = el(doc, 'div', null, 'mk-hero__bridges'); tie.id = 'regime-head-bridges'; tie.hidden = true; prev.before(tie); }
  const asOf = opening?.available ? opening.asOf : null;
  // index.html holds the line with [data-pending] until the close record has loaded; with the record and no session it goes.
  if (!asOf || !Array.isArray(history)) {
    tie.hidden = true;
    if (Array.isArray(history) && history.length) { delete node.dataset.pending; node.hidden = true; } else node.hidden = !('pending' in node.dataset);
    return;
  }
  const narrative = dayNarrative({ opening, day: root?.[MARKET_DAY.key] || null, regime: interpretation?.regime || null, briefs: root?.[EVENT_BRIEFS.key] || null,
    calendar: root?.[EARNINGS_CALENDAR.key] || null, advanceRatio: sessionAdvanceRatio(history, asOf), ...headShareInputs(root), bridge: signalBridgeInput(root, interpretation, opening) });
  const shape = narrativeFor('signal', narrative).join(' ');
  tie.replaceChildren(...bridgeLines(doc, bridgesFor('signal', narrative.input), [shape]));
  tie.hidden = !tie.childElementCount;
  const before = history.filter((row) => row?.date < asOf && Number.isFinite(row.spx) && row.seriesMode === 'completed-market-cut').at(-1)?.date || null;
  // The stage reader is a lazy chunk: on the first paint the line holds its place (v2-market.css [data-pending]) until the
  // sentence lands, so the board under it is not pushed down a second time after the mount.
  if (!node.textContent) { node.dataset.pending = ''; node.hidden = false; }
  const settle = () => { delete node.dataset.pending; };
  (headStages ||= import('../../domain/market/regime/rally-stages.js')).then(({ rallyStages, rallyStageChangeSaid }) => {
    // The stage and its giveback in one sentence from the ladder's owner (rally-stages.js rallyStageChangeSaid), the
    // name the stage bar prints too.
    const now = rallyStages(history, { through: asOf });
    const stage = rallyStageChangeSaid(now, before ? rallyStages(history, { through: before }) : null);
    // Without a shape the line is a basis header: an older close than the latest completed one names the close still
    // coming in (page-close.js otherCloseLabel), the topbar's own close keeps its date.
    const basis = otherCloseLabel(asOf, '종가 기준', undefined, history) || `${shortDate(asOf)} 종가 기준`;
    const text = [shape || `${basis}.`, stage].filter(Boolean).join(' ');
    node.textContent = text;
    node.hidden = !shape && !stage;
    settle();
  }).catch(() => { headStages = null; settle(); node.hidden = !node.textContent; });
}

/**
 * 시장 상태 (지금 view): the face around the verdict (paintSignalFace), its table and rules folded after it; 한국 gets the
 * KOSPI line. `onWatch` hands the rebound to market-regime.js, whose 다음에 확인할 가격 조건 list leads with its rows (with
 * their distances) and whose guide takes its stance.
 */
export function renderSignalOpening({ documentRef: doc, root, interpretation, onWatch = null }) {
  const host = doc?.getElementById('regime-opening');
  if (!host) return;
  const opening = readMarketOpening(root, interpretation);
  onWatch?.(opening?.available ? opening.rebound || null : null);
  const painted = paintSignalFace(doc, host, opening, interpretation?.inputs?.history || root?._aioHistory || null);
  if (painted) {
    const wasOpen = [...host.parentElement.querySelectorAll(':scope > .mk-opening__more, :scope > .mk-opening__method')].map((fold) => fold.open);
    host.parentElement.querySelectorAll(':scope > .mk-opening__more, :scope > .mk-opening__method').forEach((fold) => fold.remove());
    const folds = openingFolds(doc, opening);
    folds.forEach((fold, i) => { if (wasOpen[i]) fold.open = true; });
    // One raw fold per block: the index table joins the rebound ladder's raw fold when the block has one.
    const trackRaw = host.querySelector('details[data-fold-kind="raw-table"]');
    if (trackRaw) {
      const [raw, ...rest] = folds;
      trackRaw.append(el(doc, 'h4', raw.querySelector('.ind-fold__what')?.textContent || '', 'mk-story__sub'), ...[...raw.children].filter((node) => node.tagName !== 'SUMMARY'));
      host.after(...rest);
    } else host.after(...folds);
  }
  paintHeadRead(doc, root, interpretation, opening, interpretation?.inputs?.history || root?._aioHistory || null);
  const board = doc.getElementById('regime-board-kr');
  if (board && opening?.korea?.text) {
    // Under the run head (#regime-kr-summary): one sentence placing the close in the drawdown; the full read with the
    // day, the record comparison and the SOX leg is the block's raw fold.
    // The KOSPI card owns where its close stands: the drawdown sentence under its value and the record comparison as its
    // raw fold. The board rebuilds its cards on every render, so both are placed again each time.
    const card = board.querySelector('section[data-axis="kospi"]');
    const wasOpen = doc.getElementById('regime-kr-raw')?.open === true;
    doc.getElementById('regime-opening-kr')?.remove();
    doc.getElementById('regime-kr-raw')?.remove();
    const place = koreaPlaceSaid(opening).text || '';
    if (card && place) {
      const line = el(doc, 'p', place, 'regime-read');
      line.id = 'regime-opening-kr';
      (card.querySelector('.regime-axis-history') || card.lastElementChild).before(line);
    }
    if (card) {
      const raw = markFold(el(doc, 'details', null, 'ind-fold ind-fold--raw-table'), 'raw-table');
      raw.id = 'regime-kr-raw';
      raw.append(foldSummary(doc, 'raw-table', '코스피 위치와 기록 비교'), el(doc, 'p', opening.korea.text, 'mk-story__read'));
      raw.open = wasOpen;
      card.append(raw);
    }
    // The lead scenario's Korean leg is read in the 미국에서 한국으로 block (index.html), after the order of the sessions.
    const tie = doc.getElementById('regime-kr-bridges');
    if (tie) {
      tie.replaceChildren(...bridgeLines(doc, bridgesFor('signal-korea', signalBridgeInput(root, interpretation, opening))));
      tie.hidden = !tie.childElementCount;
    }
  }
}

/**
 * 기술적 분석 › 시장 지수: one line for the rebound tracker 시장 상태 owns (its head and state word) and a link there; the
 * card's own 10-day-line bounce is a note of its 자리 line. Hidden without a rebound.
 */
export function renderReboundLink({ documentRef: doc, root, host }) {
  if (!host) return;
  const opening = readMarketOpening(root, null);
  const track = opening?.available && opening.track?.rows?.length ? opening.track : null;
  host.hidden = !track;
  if (!track) { host.replaceChildren(); return; }
  const link = el(doc, 'button', '시장 상태에서 보기', 'flow-next-link');
  link.type = 'button';
  link.dataset.action = 'showPage';
  link.dataset.arg = 'signal';
  const line = el(doc, 'p', null, 'charts-rebound__line');
  line.dataset.state = track.state;
  const tie = reboundTieSaid(track);
  line.append(el(doc, 'b', REBOUND_TRACK_WORDS.title), doc.createTextNode(` — ${trackHead(track)}${tie ? `. ${tie}` : ''} `), link);
  host.replaceChildren(line);
}

/**
 * 기술적 분석 › 시장 지수: under the index cards, where this fall stands among each index's past falls of 10% or more
 * (domain fallStandings over the long-run tables). The Nasdaq-100 (the centre index) leads with its line and its episode
 * strip; the other indexes' lines follow, their strips in the raw-table fold. Hidden without the long-run tables.
 */
export function renderIndexStandings({ documentRef: doc, root, host }) {
  if (!host) return;
  const opening = readMarketOpening(root, null);
  const standings = fallStandings(opening);
  host.hidden = !standings.length;
  if (!standings.length) { host.replaceChildren(); return; }
  const [lead, ...rest] = standings;
  // The close the strip stands on, with a newer close still arriving named (page-close.js otherCloseLabel).
  const strip = (row) => fallBars(doc, row.bars, [`${row.label} 고점 대비 하락과 고점→저점 거래일`, otherCloseLabel(row.asOf, '종가 기준', undefined, root?._aioHistory)].filter(Boolean).join(', '));
  const wasOpen = host.querySelector('.charts-standings__more')?.open;
  const fold = markFold(el(doc, 'details', null, 'charts-standings__more'), 'raw-table');
  fold.append(foldSummary(doc, 'raw-table', '지수별 과거 하락 구간'), ...rest.map(strip));
  if (wasOpen) fold.open = true;
  const method = markFold(el(doc, 'details', null, 'charts-standings__method'), 'method');
  method.append(foldSummary(doc, 'method', '하락 구간을 세는 방법'),
    el(doc, 'p', `하락 구간: 종가 기준 사상 최고치에서 다시 그 값을 회복하기 전까지의 가장 낮은 종가가 ${LONGRUN_DEFINITION.drawdownMinPct}% 이상 아래였던 구간입니다. 순위는 이번 고점 대비 하락(마지막 종가)을 과거 구간의 가장 깊은 하락과 비교합니다. 막대 옆 거래일은 고점에서 저점까지입니다. 지수 가격만 쓰고 배당은 넣지 않습니다.`, 'mk-story__read'));
  const [first, ...lines] = standings.map((row) => { const p = el(doc, 'p', row.said.text, 'opening-line'); p.dataset.index = row.id; return p; });
  // The block's reading first: where this fall's weight sits among each index's past falls (fall-rebound-said.js fallDepthSaid).
  const depth = fallDepthSaid(standings);
  host.replaceChildren(el(doc, 'h3', '지난 하락과 비교', 'charts-group-title'), ...(depth ? [el(doc, 'p', depth, 'charts-standings__read')] : []), first, strip(lead), ...lines, fold, method);
}

/** 무슨 일이 있었나's head: the window's Nasdaq 100 and S&P 500, then the bar that moved most when it is another row. */
export function storyWeekHead(story) {
  const rows = Array.isArray(story?.bars) ? story.bars.filter((row) => Number.isFinite(row?.pct)) : [];
  const by = (id) => rows.find((row) => row.id === id) || null;
  const us = [by('ndx'), by('spx')].filter(Boolean);
  if (!us.length || !story.sessions) return '';
  const top = [...rows].sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))[0];
  // Words only: the bars beside the head carry the figures (a head of four numbers read as a table).
  const way = (pct) => (Number(pct.toFixed(1)) > 0 ? '올랐' : Number(pct.toFixed(1)) < 0 ? '내렸' : '제자리였');
  const same = us.every((row) => way(row.pct) === way(us[0].pct));
  const usText = same ? `${us.map((row) => row.label).join('과 ')}${us.length > 1 ? '은 모두' : '은'} ${way(us[0].pct)}` : us.map((row) => `${row.label}은 ${way(row.pct)}`).join('지만 ');
  const topWay = top ? (top.pct > 0 ? '상승' : '하락') : '';
  // Two sentences: the US indexes are the head (head-rank keeps one sentence of at most 45 characters), the row that
  // moved most is its lede.
  const tail = top && !us.includes(top) ? ` 가장 크게 움직인 것은 ${top.label}${top.asOf && top.asOf !== story.asOf ? `(${shortDate(top.asOf)}까지)` : ''}의 ${topWay}입니다.` : '';
  return `최근 ${story.sessions}거래일 ${usText}습니다.${weekCause(story, by)}${tail}`;
}

// The week's why, from the rule's own concentration verdict (market-story.js concentrationOf: the Nasdaq-100 far from the
// equal weight): a move the largest names carried says who carried it, semiconductors first when they moved further.
// A broad or flat week names no carrier.
function weekCause(story, by) {
  const kind = story?.concentration?.kind;
  // A broad week: the equal weight went the same way as the S&P 500, so the move was the members' at large, not a few
  // large names' (12/11: S&P 500 -3.2%, 동일가중 -3.6% read as no why and no so-what). A flat week names no carrier.
  const spx = by('spx')?.pct, rsp = by('rsp')?.pct;
  if ((kind === 'broad-down' || kind === 'broad-up') && Number.isFinite(spx) && Number.isFinite(rsp) && Math.sign(spx) === Math.sign(rsp) && spx !== 0) {
    return kind === 'broad-down' ? ' 하락은 동일가중도 함께 내린 종목 전반의 매도가 이끌었고, 부담은 몇몇 대형주가 아니라 시장 전체에 실린 쪽입니다. 다음에는 종목 전반의 매도가 진정되는지 봅니다.'
      : ' 상승은 동일가중도 함께 오른 종목 전반의 매수가 이끌었고, 힘이 몇몇 대형주가 아니라 시장 전체로 퍼진 쪽입니다. 다음에는 종목 전반의 상승이 이어지는지 봅니다.';
  }
  if (kind === 'flat') return ' 지수를 한쪽으로 끌어간 묶음은 없었고, 방향은 아직 정해지지 않은 구간입니다. 다음에는 어느 쪽으로 방향이 열리는지 봅니다.';
  if (kind !== 'narrow-down' && kind !== 'narrow-up') return '';
  const down = kind === 'narrow-down';
  const ndx = by('ndx')?.pct, soxx = by('soxx')?.pct;
  const semis = Number.isFinite(ndx) && Number.isFinite(soxx) && (down ? soxx < ndx : soxx > ndx);
  // So-what: the index moved further than the equal weight, so the week's weight sits in the largest names.
  return ` ${down ? '하락' : '상승'}은 ${semis ? '반도체와 대형 기술주' : '대형 기술주'}가 이끌었습니다. 동일가중 지수보다 대형주 쪽이 더 움직였습니다. 다음에는 이 격차가 줄어드는지 봅니다.`;
}

export function renderMarketStory({ documentRef: doc, root, interpretation }) {
  // The card is built here (not in the shell) and opens the 시나리오와 전망 view (DESIGN §4 추론 순서: 무슨 일 → 왜 → 다음):
  // what moved over the five sessions, then the scenarios that read it, the guide and the stories.
  let section = doc?.getElementById('regime-story');
  if (!section) {
    const depth = doc?.querySelector?.('#page-signal > .mk-depth');
    if (!depth) return null;
    section = el(doc, 'section', null, 'sx-card mk-story');
    section.id = 'regime-story';
    section.setAttribute('aria-labelledby', 'regime-story-title');
    section.hidden = true;
    depth.before(section);
  }
  const { key, build } = readMarketStory(root, interpretation);
  if (section.dataset.signature === key && section.childElementCount) return section;
  const story = build();
  section.hidden = !story.available;
  if (!story.available) { section.replaceChildren(); return section; }
  const wasOpen = section.querySelector('.mk-story__more')?.open;
  const grid = el(doc, 'div', null, 'mk-story__grid');
  const reading = el(doc, 'div', null, 'mk-story__reading');
  // One sentence on the face (the bars carry the moves); the rest of the reading opens the raw fold.
  const [first, ...more] = String(story.lead || '').split(/(?<=다\.)\s+/);
  // The dollar-against-Korea clause is the view's head (scenarioLeadBridge); the recap keeps the rates one.
  // The card opened on the bars and a rate clause with no head. The head says the week on the US indexes first and
  // the row that moved most (the bars' own values, the same window).
  const headText = storyWeekHead(story);
  const head = headText ? el(doc, 'p', headText, 'aio-frame-reading mk-story__head') : null;
  // The card's own head, not the view's: the view's one head sentence is the scenario lead (macro-crossroads.js leadHost),
  // the conclusion the five sessions lead into (DESIGN §6.1-1, one [data-headline] per view).
  // An empty lead adds nothing (append(null) printed "null" under the head on 12/5).
  reading.append(...[head, frameReading(doc, first), ...bridgeLines(doc, bridgesFor('signal-story', { ...signalBridgeInput(root, interpretation, null),
    ratesKind: story.rates?.kind || null, creditCalm: story.credit ? story.credit.kind === 'calm' : null }).filter((row) => row.id !== 'dollar-korea'))].filter(Boolean));
  grid.append(bars(doc, story, root?.[MARKET_DAY.key] || null), reading);
  const fold = detailFold(doc, root, story);
  if (more.length) fold.querySelector('summary')?.after(el(doc, 'p', more.join(' '), 'mk-story__read'));
  if (wasOpen) fold.open = true;
  section.replaceChildren(frameHead(doc, { title: '무슨 일이 있었나', titleId: 'regime-story-title', asOf: `최근 ${story.sessions}거래일`, asOfDetail: `${story.start} 종가부터 ${story.asOf} 종가까지, 미국 정규장 기준` }),
    grid, fold);
  markFrame(section, 'signal.story');
  section.dataset.signature = key;
  return section;
}
