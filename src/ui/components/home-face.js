// 오늘 (DESIGN 2026-12-02 §4): seven blocks, one question each, one sentence and one visual each, every block linking to
// the screen that owns its question. 1 어젯밤 — the session's shape and its intraday path in words over the index cards
// (home-index-strip.js) and the rates chip; 2 왜 — the session's events by company (why-rows.js) and the AI reading's
// confirmed verdict; 3 자금 쏠림 — one plain sentence and the groups' strip (rotation-read.js); 4 반등 단계 — the
// stage bar, the ladder and the confirm / fail lines (rebound-track.js); 5 한국장 — the KOSPI, KOSDAQ and won cells;
// 6 오늘 밤과 다음 일정 — the next report or release, what just happened and the next three (the week list); 7 내 종목
// (daily-loop.js) and the one conditional line. The order follows the clock (session-phase.js): during the Korean
// session 한국장 leads; on a Korean evening before the US open the schedule leads. Every word is its owner's; this file
// only picks and lays out. Loaded by home-regime.js after first paint, never at boot.
import { readMarketOpening, readMarketStory } from './market-story.js';
import { el } from './dom.js';
import { safeExternalHref } from '../knowledge/safe-external-link.js';
import { rotationChips } from './rotation-block.js';
import { paintReboundStages } from './rebound-track.js';
import { koreaIndexParts } from './home-regime.js';
import { koreaQuoteChip } from './daily-loop.js';
import { claim, say, sayJoin } from '../../domain/shared/claim.js';
import { RULES } from '../../domain/rules/thresholds.js';
import { signedText, directionOf, readNumber, changeText, CHANGE_DIGITS } from '../../domain/shared/number.js';
import { buildCloseSeries } from '../../domain/market/session/close-series.js';
import { quoteStripBasis } from '../../domain/market/session/quote-strip-basis.js';
import { quoteIsNow } from '../../domain/market/session/quote-now.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { releaseWhen } from '../../domain/macro/release-reading.js';
import { macroReleasesFor } from '../../domain/briefing/macro-releases.js';
import { releaseEventReading } from '../../domain/briefing/session-events.js';
import { MOVER_BY_SYMBOL } from '../../domain/briefing/market-movers.js';
import { aheadTitle, factWhen } from '../../domain/briefing/schedule.js';
import { withTopicParticle } from '../../domain/content/korean-particle.js';
import { oneSessionDay } from '../../domain/market/day/one-session.js';
import { latestMoveSaid } from '../../domain/market/day/home-latest-move.js';
import { reasonText, reportTopic } from '../../domain/news/reason-text.js';
import { whyRows, afterCloseReports } from '../../domain/market/day/why-rows.js';
import { dayNarrative, narrativeFor } from '../../domain/market/story/day-narrative.js';
import { headShareInputs } from '../../data/selectors/interpretation.js';
import { bridgesFor } from '../../domain/market/story/bridges.js';
import { sessionAdvanceRatio } from '../../domain/market/story/session-shape.js';
import { withRebound, guideConditionRows } from '../../domain/guide/market-guide.js';
import { buildKoreaIndexSeries } from '../../domain/market/regime/regime-scenarios.js';
import { krSeparateCheckTone } from '../../domain/market/korea/kr-separate-check.js';
import { koreaSessionRead } from '../../domain/market/korea/korea-session-read.js';
import { krxSessionPhase, usSessionPhase } from '../../domain/market/session/session-phase.js';
import { leaderAheadItems, tonightReports, tonightLead, aheadKey } from '../../domain/briefing/leader-earnings.js';
import { outcomeLine } from '../../domain/briefing/watched-outcome.js';
import { universeNames } from '../../data/selectors/briefing-schedule-input.js';
import { createStorageGateway } from '../../platform/storage.js';
import { homeSeenSnapshot, parseHomeSeen } from '../../domain/briefing/home-seen.js';
import { EARNINGS_CALENDAR, EVENT_BRIEFS, MARKET_DAY } from '../../data/artifact-registry.js';
import { refreshSharedArtifact, sharedArtifactState } from '../../data/shared-artifacts.js';
import { coalescedRepaint } from '../behaviors/coalesced-repaint.js';
import { nearViewport } from '../behaviors/near-viewport.js';

export const HOME_AHEAD_LIMIT = 3;
/** At most this many leader-report lines; the week's own items keep the rest of HOME_AHEAD_LIMIT + 1 lines (at least two). */
export const HOME_AHEAD_LEADER_LIMIT = 2;
/** The blocks in their morning order; the clock moves one of them to the top (homeOrder). */
export const HOME_BLOCKS = Object.freeze(['home-score-hero', 'home-why', 'home-flow', 'home-rebound', 'home-korea', 'home-ahead', 'home-daily-loop']);

/**
 * The order of the blocks at `nowMs`: the head (the session and what it meant) always opens the screen; under it the
 * Korean regular session puts 한국장, the Korean evening before the US open (the US pre-market, session-phase.js) the
 * schedule; otherwise the morning order.
 */
export function homeOrder(nowMs = Date.now()) {
  const promoted = krxSessionPhase(nowMs) === 'open' ? 'home-korea' : usSessionPhase(nowMs) === 'pre' ? 'home-ahead' : null;
  const [head, ...rest] = HOME_BLOCKS;
  return promoted ? [head, promoted, ...rest.filter((id) => id !== promoted)] : [...HOME_BLOCKS];
}

// A passed item carries its result line (watched-outcome.js outcomeLine) in front of the question it carried.
const asLine = (item) => ({ symbols: item.symbols, kind: item.kind, day: item.day || item.date, slot: item.slot, when: item.when, title: item.kind === 'earnings' && item.names ? `${item.names} 실적` : item.title, why: item.why || '',
  ...(item.phase ? { phase: item.phase, result: outcomeLine(item) } : {}) });

/**
 * The dated items of the week list, as the one-line labels 오늘 shows, with the leaders' reports (`leaders`, from
 * leaderAheadItems) the week does not already name: at most HOME_AHEAD_LEADER_LIMIT of them, in date order with the rest.
 */
export function homeAheadItems(week, limit = HOME_AHEAD_LIMIT, leaders = []) {
  const dated = (Array.isArray(week) ? week : []).filter((item) => item && item.kind !== 'daily' && item.date && item.when);
  // A leader the week list would show without the leaders is left out of its line; the others of the same slot stay
  // (the week names AMD, the leaders' line is "AMD · MU": MU is still coming).
  const shown = new Set(dated.slice(0, limit).filter((row) => row.kind === 'earnings').flatMap((row) => String(row.names || row.title || '').split(' · ')));
  const unnamed = (item) => {
    const names = String(item.names).split(' · ');
    const keep = names.map((name, index) => !shown.has(name) && !shown.has(item.symbols?.[index]));
    if (keep.every(Boolean)) return item;
    return keep.some(Boolean) ? { ...item, names: names.filter((_, index) => keep[index]).join(' · '), ...(item.symbols ? { symbols: item.symbols.filter((_, index) => keep[index]) } : {}) } : null;
  };
  const extra = (Array.isArray(leaders) ? leaders : []).filter((item) => item?.date && item.when && item.names).map(unnamed).filter(Boolean).slice(0, HOME_AHEAD_LEADER_LIMIT);
  const own = dated.slice(0, extra.length ? Math.max(2, limit + 1 - extra.length) : limit);
  // By the Korean minute each line prints (leader-earnings.js aheadKey: its "HH:MM KST" clock, else its slot) — a 04:00
  // KST FOMC decision sorted after a 06:00 morning report when only the slots were compared (12/10).
  return [...own, ...extra].sort((a, b) => aheadKey(a).localeCompare(aheadKey(b))).map(asLine);
}

const link = (doc, text, arg, view = null) => {
  const node = el(doc, 'button', text, 'flow-next-link home-block__link');
  node.type = 'button';
  node.dataset.action = 'showPage';
  node.dataset.arg = arg;
  if (view) node.dataset.view = view;
  return node;
};
const title = (doc, id, text) => { const node = el(doc, 'h2', text, 'home-block__title'); node.id = id; return node; };
// The colour follows the printed value (number.js directionOf): a change that prints 0.0% is flat.
export const tone = (value, digits = 1) => ({ up: 'is-up', down: 'is-down' })[directionOf(value, digits)] || '';
// One block, one sentence (DESIGN §5: at most three numbers): the first sentence of an owner's paragraph; the rest stays
// on the owner's screen, which the block links to.
const firstSentence = (text) => String(text || '').split(/(?<=다\.)\s+/)[0] || '';
const show = (host, nodes) => { if (!host) return; host.replaceChildren(...nodes); host.hidden = !nodes.length; };

// ---- 1 어젯밤 ------------------------------------------------------------------------------------------------------
// The head lands in one swap: the release and event lines load their owners first, so the
// loading slot (#home-hero-first) gives way to the whole head instead of growing three times under the reader.
let headSeq = 0;
function paintHeadline(doc, root, opening, path, narrative, { nextFact = null, day = null, history = [], nowMs = Date.now(), since = null } = {}) {
  const host = doc.getElementById('home-hero-desc');
  if (!host) return false;
  const words = path?.asOf === opening.asOf ? path.words : null;
  const said = sayJoin([narrative.what, words || say('')], ' ');
  if (!said.text) return false;
  const line = el(doc, 'p', said.text, 'opening-line home-headline');
  line.dataset.headline = '';
  line.dataset.part = 'session';
  const kicker = el(doc, 'p', `${shortDate(opening.asOf)} 미국 정규장`, 'home-headline__kicker');
  // Under the head, the day against the verdict chip beside it (bridges.js day-verdict), when the two read apart.
  const tie = bridgesFor('home', narrative.input).find((row) => row.id === 'day-verdict');
  // The next dated item as a short pointer down to 오늘 밤과 다음 일정 (that block owns the sentence and its fork); the
  // one "다음 확인" selector (schedule.js nextCheckFact), so no other rule paints this label on 오늘.
  const next = nextFact?.label ? el(doc, 'button', `다음 확인: ${factWhen(nextFact)} ${nextFact.label} ↓`, 'flow-next-link home-headline__next') : null;
  if (next) { next.type = 'button'; next.addEventListener('click', () => doc.getElementById('home-ahead')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }
  // A ranked session that closed after the head's (the day ledger's ranking, home-latest-move.js) on the first screen:
  // 12/11 KOSPI -5.36% sat four blocks down under a 12/10 US head. A Korean index opens the 한국장 block.
  const latest = latestMoveSaid(day, opening.asOf);
  const korean = latest.fact && (latest.fact.asset === 'kospi' || latest.fact.asset === 'kosdaq');
  const move = latest.said.text ? el(doc, korean ? 'button' : 'p', `${latest.said.text}${korean ? ' ↓' : ''}`, `home-headline__latest${korean ? ' flow-next-link' : ''}`) : null;
  if (move && korean) { move.type = 'button'; move.addEventListener('click', () => doc.getElementById('home-korea')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }
  const seq = ++headSeq;
  const attach = ([release, event, sinceLine]) => {
    if (seq !== headSeq || !host.isConnected) return;
    // An earlier session's event (a release the day before) is a dated aside under the session's own lines, never the
    // line right under the head.
    const earlier = event?.dataset?.earlier === '1';
    host.replaceChildren(kicker, line, ...(move ? [move] : []), ...(tie ? [el(doc, 'p', tie.said, 'home-headline__tie')] : []), ...(event && !earlier ? [event] : []), ...(next ? [next] : []), ...(release ? [release] : []), ...(event && earlier ? [event] : []), ...(sinceLine ? [sinceLine] : []));
    host.dataset.asOf = opening.asOf;
    delete host.dataset.pending;
    host.hidden = false;
  };
  Promise.all([releaseNode(doc, root, narrative, nowMs), eventNode(doc, root, opening, history, nowMs), since]).then(attach, () => attach([null, null, null]));
  return true;
}

// A release that read against itself (bridges.js release-mixed: 12/4 일자리 -0.6만 명 with 실업률 under its forecast):
// under the head, the owner's short clause and its link to 매크로 › 발표 (release-reading.js owns the reading). The owner
// loads outside the boot set, before the head swaps in (paintHeadline).
function releaseNode(doc, root, narrative, nowMs) {
  return import('../../domain/macro/release-reading.js').then(({ leadReleaseReading, releaseInputsOf }) => {
    const release = leadReleaseReading(releaseInputsOf(root, nowMs));
    const pair = bridgesFor('home', { ...narrative.input, release }).find((row) => row.id === 'release-mixed');
    if (!pair?.link?.label) return null;
    const node = link(doc, pair.link.label, pair.link.route, pair.link.view || undefined);
    node.classList.add('home-headline__release');
    return node;
  }).catch(() => null);
}

// The window's top event under the head (session-events.js: the session's and the previous session's FOMC decision,
// monthly releases and tier-1 reports, the heaviest kind first) in its mark and the first sentence of its rule reading.
// The 다음 확인 pointer is the head's (paintHeadline, nextCheckFact). The owners load outside the boot set; a quiet window adds nothing.
function eventNode(doc, root, opening, history, nowMs) {
  return Promise.all([import('../../domain/briefing/session-events.js'), import('../../domain/macro/release-reading.js')]).then(([events, release]) => {
    const day = root?.[MARKET_DAY.key] || null;
    const { events: list } = events.sessionEvents({ asOf: opening.asOf, history, briefs: root?.[EVENT_BRIEFS.key] || null, releases: release.releaseReadings(release.releaseInputsOf(root, nowMs)),
      macroHistory: root?._aioMacroHistory || null, day, calendar: root?.[EARNINGS_CALENDAR.key] || null });
    const top = events.topEvent(list);
    if (!top) return null;
    const sentence = top.reading?.text ? firstSentence(top.reading.text) : '';
    // An earlier release's sentence opens with its own date and name ("12/10 소비자물가(CPI) 발표일에 …"): no mark before it.
    const node = el(doc, 'p', top.earlier && sentence ? sentence : `${shortDate(top.date)} ${top.mark}${sentence ? `: ${sentence}` : ''}`, `home-block__line ${top.earlier ? 'home-headline__since' : 'home-headline__event'}`);
    if (top.earlier) node.dataset.earlier = '1';
    return node;
  }).catch(() => null);
}

// The 10-year chip under the session head:that session's own close and its change from the history (close-series.js),
// never a quote observed before it (the live cell printed 4.92 at 04:59 KST under "12/1 미국 정규장" while the 12/1 close
// was 5.05%, +13bp). On a day the ledger marks unusual (market-day price fact, RULES.moveMateriality.unusualZ — the line
// 금리와 환율 heads with) the chip says how many usual days the move was.
function paintRates(doc, history, day, asOf) {
  const chip = doc.getElementById('home-rates-chip');
  if (!chip) return;
  const series = buildCloseSeries(history, 'tnx', { through: asOf });
  const last = series.at(-1), prev = series.at(-2);
  if (!last || last.date !== asOf) { chip.hidden = true; chip.replaceChildren(); return; }
  const bp = prev ? Math.round((last.value - prev.value) * 100) : null;
  const fact = (day?.facts || []).find((row) => row?.kind === 'price' && row.asset === 'tnx' && row.date === asOf);
  const unusual = !!fact?.unusual && Number.isFinite(fact.z);
  const figures = [{ value: last.value, unit: 'rate', basis: 'close', label: '미 10년물' }];
  // The chip's unit is the face's %p (DESIGN §6.1-5); 금리와 환율 keeps bp beside its glossary mark.
  if (bp != null) figures.push({ value: bp / 100, unit: 'ppChange', basis: 'change1d', label: '미 10년물 하루' });
  const said = say(bp != null ? '{d} {d.1}' : '{d}', { d: claim({ subject: 'tnx', measure: 'close', asOf, figures }) });
  const [level, change = ''] = said.text.split(' ');
  chip.replaceChildren(el(doc, 'span', '미 10년물', 'sh-muted-text'), el(doc, 'b', level, 'sh-ink-figure'));
  if (change) chip.append(el(doc, 'span', change, `sh-semi-figure ${tone(bp, 0)}`.trim()));
  if (unusual) chip.append(el(doc, 'span', say('평소의 {z}', { z: claim({ subject: 'tnx', measure: 'z1d', asOf, figures: [{ value: Math.abs(fact.z), unit: 'x', basis: 'z1d', label: '평소 하루 변동' }] }) }).text, 'home-rates-chip__usual'));
  chip.title = `미국 10년 국채 수익률 ${shortDate(asOf)} 종가${unusual ? ', 하루 변동이 평소보다 큼' : ''} (금리와 환율에서 자세히)`;
  chip.hidden = false;
}

// ---- 2 왜 ----------------------------------------------------------------------------------------------------------
export function whyRow(doc, row) {
  const li = el(doc, 'li', null, 'home-why__row');
  li.dataset.symbol = row.sym || row.asset;
  // A 24-hour asset's live row opens its owner screen (금리와 환율 › 자산군), a company's its 종목 screen; an unlisted lab
  // has none (a plain name).
  const name = el(doc, row.listed === false ? 'span' : 'button', row.label, 'home-why__name');
  if (row.listed !== false) {
    name.type = 'button';
    name.dataset.action = row.sym ? 'showTicker' : 'showPage';
    name.dataset.arg = row.sym || row.page;
    if (row.view) name.dataset.view = row.view;
    name.title = row.sym ? `${row.label}(${row.sym}) 종목 화면` : `${row.label} 자산군 화면`;
  }
  // The reason is the link to its report: a cell holding only the word "보도" says nothing (reason-text.js, the rule 뉴스
  // and 브리핑 print by), so the report rides on the reason's own words.
  const description = reasonText(row.what.text) || (row.what.text && /[가-힣]/.test(row.cause?.title || '') ? reportTopic(row.cause.title) : '');
  const newsHref = description ? safeExternalHref(row.cause?.link) : null;
  li.append(name);
  if (description) {
    const what = el(doc, newsHref ? 'a' : 'span', description, 'home-why__what');
    if (newsHref) { what.href = newsHref; what.target = '_blank'; what.rel = 'noopener noreferrer'; what.title = row.cause.title; }
    li.append(what);
  }
  if (row.moreText && row.sym && row.listed !== false) {
    // The company's other events of the session (why-rows.js moreEventsText): its 종목 screen tells them all.
    const more = el(doc, 'button', row.moreText, 'home-why__more');
    more.type = 'button';
    more.dataset.action = 'showTicker';
    more.dataset.arg = row.sym;
    more.title = row.others.join(', ');
    li.append(more);
  }
  // One grammar for every row (why-rows.js): the number right-aligned, its basis under it when it is not the session's
  // close-to-close change (a report's 장전 reaction, a 24-hour asset's "12/2 종가 대비 · 22:40").
  if (row.move) {
    const num = el(doc, 'span', null, 'home-why__num');
    num.append(el(doc, 'b', say('{m}', { m: row.move }).text, `home-why__move ${tone(row.change)}`.trim()));
    if (row.basis) num.append(doc.createTextNode(' '), el(doc, 'small', row.basis, 'home-why__basis'));
    li.append(num);
  }
  // A session move with a report after its close: the report on its own line with its own reaction, not as its reason.
  if (row.after?.text) li.append(el(doc, 'span', row.after.text, 'home-why__after'));
  return li;
}

function paintWhy(doc, root, day, opening, nowMs, narrative = null) {
  const host = doc.getElementById('home-why');
  const rows = whyRows(day, { briefs: root?.[EVENT_BRIEFS.key] || null, calendar: root?.[EARNINGS_CALENDAR.key] || null, nowMs });
  if (!rows.length) { show(host, []); return; }
  const list = el(doc, 'ul', null, 'home-why__rows');
  list.append(...rows.map((row) => whyRow(doc, row)));
  // One line over the rows: the kinds of cause behind them (day-narrative.js kinds); none when the ledger names none.
  const reading = narrativeFor('home-why', narrative).join(' ');
  const nodes = [title(doc, 'home-why-title', '왜 움직였나'), ...(reading ? [el(doc, 'p', reading, 'home-block__line home-why__reading')] : []), list];
  const ai = el(doc, 'p', null, 'home-why__ai');
  ai.hidden = true;
  nodes.push(ai, link(doc, '그날의 사건과 해설 전체 → 브리핑', 'briefing'));
  show(host, nodes);
  // The AI reading's verdict, only when it is confirmed (server-investigation.js confirmedVerdict); loaded only when the
  // data carries an investigation.
  if (root?._aioMarketInvestigation) {
    Promise.all([import('../../data/server-investigation.js'), import('./ai-reading-text.js')]).then(([{ confirmedVerdict }, { aiReadingFace }]) => {
      const verdict = confirmedVerdict(root, opening.asOf);
      if (!verdict || !ai.isConnected) return;
      ai.replaceChildren(el(doc, 'b', 'AI 읽기', 'home-why__ai-tag'), doc.createTextNode(` ${aiReadingFace(verdict)}`));
      ai.hidden = false;
    }).catch(() => {});
  }
}

// ---- 3 자금 쏠림 -----------------------------------------------------------------------------------------------------
// Both sides of the day's move (day-narrative.js where: where the money left and where it went), and what that was when
// the leaders fell while most stocks rose (bridges.js leaders-breadth).
function paintFlow(doc, opening, narrative) {
  const host = doc.getElementById('home-flow');
  // The leaders-breadth pair is 시장 폭's sentence: here its short clause and the owner's labelled link (bridges.js).
  const pair = bridgesFor('home', narrative.input).find((row) => row.id === 'leaders-breadth') || null;
  const text = [...narrativeFor('home-flow', narrative), ...(pair?.said ? [pair.said] : [])].join(' ');
  const strip = rotationChips(doc, opening.rotation);
  if (!text || !strip) { show(host, []); return; }
  const owner = pair?.link?.label ? link(doc, pair.link.label, pair.link.route, pair.link.view || undefined) : null;
  show(host, [title(doc, 'home-flow-title', '테마 강약'), el(doc, 'p', text, 'home-block__line'), ...(owner ? [owner] : []), strip, link(doc, '묶음별 기간 표 → 테마와 섹터', 'themes')]);
}

// ---- 4 반등 단계 -----------------------------------------------------------------------------------------------------
const LADDER_MARK = Object.freeze({ true: '위', false: '아래', null: '자료 없음' });
function ladderGrid(doc, ladder) {
  if (!ladder?.rows?.length) return null;
  const table = el(doc, 'table', null, 'home-ladder');
  const head = el(doc, 'tr');
  head.append(el(doc, 'th', ''), ...ladder.rows[0].cells.map((cell) => el(doc, 'th', `${cell.n}일선`)));
  const thead = el(doc, 'thead');
  thead.append(head);
  const body = el(doc, 'tbody');
  for (const row of ladder.rows) {
    const tr = el(doc, 'tr');
    tr.dataset.index = row.id;
    const name = el(doc, 'th', row.label);
    name.setAttribute('scope', 'row');
    tr.append(name, ...row.cells.map((cell) => {
      const td = el(doc, 'td', null, `home-ladder__cell is-${cell.over == null ? 'missing' : cell.over ? 'over' : 'under'}`);
      td.title = `${row.label} ${cell.n}일선: ${cell.said.text}`;
      td.append(el(doc, 'span', LADDER_MARK[String(cell.over)], 'home-ladder__mark'));
      return td;
    }));
    body.append(tr);
  }
  table.append(thead, body);
  return table;
}

export function ladderSaid(ladder) {
  const row = ladder?.rows?.find((item) => item.id === 'ndx') || ladder?.rows?.[0];
  if (!row?.cells?.length) return '';
  const lines = (over) => row.cells.filter((cell) => cell.over === over).map((cell) => `${cell.n}일선`).join('·');
  const above = lines(true), below = lines(false);
  const streak = !(Number.isFinite(row.streak) && row.streak > 0) ? '' : row.streak === 1 ? '하루 올랐' : say('{k}일 연속 올랐', { k: String(row.streak) }).text;
  // No line above: one clause names the lines once (12/8 read "이동평균선은 모두 아래이고, 20일선·50일선·200일선은 아직 아래입니다").
  if (!above) return streak ? `${withTopicParticle(row.label)} ${streak}지만 ${below} 모두 아래입니다.` : '';
  const held = `${above} 위에서 ${streak ? `${streak}고` : '버티고 있고'}`;
  return `${withTopicParticle(row.label)} ${held}, ${below ? `${withTopicParticle(below)} 아직 아래입니다.` : '확인한 선 모두 위입니다.'}`;
}

function paintRebound(doc, opening, history) {
  const host = doc.getElementById('home-rebound');
  const track = opening.track?.rows?.length ? opening.track : null;
  if (!track) { show(host, []); return; }
  const head = el(doc, 'p', null, 'home-rebound__head');
  head.append(el(doc, 'b', say('{w} {k}일째', { w: track.word, k: String(track.day) }).text, 'home-rebound__state'), doc.createTextNode(` ${say('{d} 저점 뒤', { d: shortDate(track.low.date) }).text}`));
  head.firstChild.dataset.state = track.state;
  const stages = el(doc, 'div', null, 'home-rebound__stages');
  stages.hidden = true;
  // Where the rebound stands in one sentence: the lines it holds, its up-streak and what is not yet back (the ladder's
  // 나스닥 100 row, rebound-track.js reboundLadderOf); the fall's lede when there is no ladder.
  const ladderLine = ladderSaid(track.ladder);
  const lede = ladderLine || firstSentence(opening.lines.find((line) => line.id === 'lede')?.said?.text);
  const nodes = [title(doc, 'home-rebound-title', '반등 단계'), head, stages];
  if (lede) nodes.push(el(doc, 'p', lede, 'home-block__line'));
  const grid = ladderGrid(doc, track.ladder);
  if (grid) nodes.push(grid);
  const cond = (label, said) => { const p = el(doc, 'p', null, 'home-rebound__cond'); p.append(el(doc, 'b', label), doc.createTextNode(` ${said.text}`)); return p; };
  if (track.confirm?.said?.text) nodes.push(cond(track.confirm.met ? '확인됨' : '아직 확인 전', track.confirm.said));
  if (track.fail?.said?.text) nodes.push(cond(track.fail.met ? '실패' : '실패 조건', track.fail.said));
  nodes.push(link(doc, '단계·판정·바뀌는 조건 → 시장 상태', 'signal'));
  show(host, nodes);
  // The stage bar's ladder is its own chunk (rally-stages.js): it loads when the block nears the viewport.
  nearViewport(host, () => paintReboundStages(doc, stages, history, opening.asOf));
}

// ---- 5 한국장 --------------------------------------------------------------------------------------------------------
// An index change prints in the one change form (number.js changeText); an exchange rate keeps two decimals (FX_DIGITS),
// where a tenth of a percent hides the day's move.
const FX_DIGITS = 2;
function cell(doc, label, value, pct, note = '', { fx = false } = {}) {
  const item = el(doc, 'li', null, 'home-korea__cell');
  item.append(el(doc, 'span', label, 'home-korea__label'), el(doc, 'b', value, 'home-korea__value'));
  const digits = fx ? FX_DIGITS : CHANGE_DIGITS;
  if (pct != null) item.append(el(doc, 'span', fx ? signedText(pct, FX_DIGITS, '%') : changeText(pct), `home-korea__chg ${tone(pct, digits)}`.trim()));
  if (note) item.append(el(doc, 'span', note, 'home-korea__note'));
  return item;
}
const level = (value) => value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const KR_OPEN_MINUTE = 9 * 60; // 09:00 KST

function paintKorea(doc, root, opening, nowMs) {
  const host = doc.getElementById('home-korea');
  const history = root?._aioHistory || [];
  const { kospi } = koreaIndexParts(history);
  if (!kospi) { show(host, []); return; }
  const open = krxSessionPhase(nowMs) === 'open';
  // Each index on one basis (daily-loop.js koreaQuoteChip): the live quote while it is newer than the close and agrees with
  // it, else the completed close with its date.
  const quote = (symbol, field) => koreaQuoteChip({ live: root?._liveData?.[symbol] || null, closes: buildKoreaIndexSeries(history, field) });
  const kq = quote('^KS11', 'kospi'), dq = quote('^KQ11', 'kosdaq');
  const live = open && kq?.basis === 'live';
  const index = (label, model) => (model ? cell(doc, label, level(model.value), model.pct, model.basis === 'live' ? `${model.time}${model.delayed ? ' 지연' : ''}` : `${shortDate(model.date)} 종가`) : null);
  // 원/달러 with the moment of its quote, in the quote strip's words (quote-strip-basis.js: 실시간 / 지난 시세 and the KST time).
  const krw = root?._liveData?.['KRW=X'];
  const krwMs = Date.parse(krw?.observedAt || '') || (Number(krw?.ts) > 0 ? (Number(krw.ts) < 1e12 ? Number(krw.ts) * 1000 : Number(krw.ts)) : null);
  const krwBasis = Number(krw?.price) > 0
    ? quoteStripBasis({ rows: [{ label: '원/달러', value: Number(krw.price), observedMs: krwMs, live: /^live/i.test(String(krw.source || root?._dataSource?.['KRW=X']?.source || '')) }], digits: 0, nowMs }).text.replace(/ KST$/, '')
    : '';
  // Its change is the provider's 08:00 KST cut (fx-live-line.js), so it shows only while the quote is current (quote-now.js)
  // and says its cut; a weekend or older print keeps its level and moment, and the close-to-close change stays with
  // 금리·환율's card — one change per basis.
  const krwNow = krwMs != null && quoteIsNow(krwMs, { nowMs }) ? readNumber(krw?.pct) : null;
  const cells = [index('코스피', kq), index('코스닥', dq),
    Number(krw?.price) > 0 ? cell(doc, '원/달러', Math.round(Number(krw.price)).toLocaleString('en-US'), krwNow, krwNow != null && krwBasis ? `${krwBasis} · 08:00 대비` : krwBasis, { fx: true }) : null
  ].filter(Boolean);
  const list = el(doc, 'ul', null, 'home-korea__cells');
  list.append(...cells);
  // During the session the cells are the session; the line says so. After it, the close's own sentence (the opening's
  // 한국 line, its standing and any large-move flows).
  // The separate-check clause (kr-separate-check.js: a large five-session KOSPI move is checked apart from the US tally).
  const separate = live || open ? '' : krSeparateCheckTone(history, kospi, { now: nowMs }).replace(/^\s*—\s*/, '');
  // The close in the one Korean-session reading (korea-session-read.js): 시장 상태 › 한국's head sentence, and while a US
  // session that ran after the Korean close is pending, which KRX session first trades on it (12/4 → 12/7(월)) — in the
  // short quote, since the pending sentences themselves are 시장 상태 › 한국's (DESIGN §6.1-2).
  const read = live || open ? null : koreaSessionRead({ history });
  const closed = live || open ? '' : [read?.head?.text || firstSentence(opening?.korea?.text) || separate, read?.pendingQuote?.text || ''].filter(Boolean).join(' ');
  // Before the Korean open (the US-close morning), the block says when it opens (DESIGN §1.5), unless the pending quote
  // already names the session that opens.
  const kstMinute = Math.floor(((nowMs + 9 * 3600000) % 86400000) / 60000);
  const before = !read?.pendingQuote?.text && !live && !open && kstMinute < KR_OPEN_MINUTE && krxSessionPhase(nowMs + (KR_OPEN_MINUTE + 5 - kstMinute) * 60000) === 'open' ? '오늘 한국장은 09:00에 열립니다.' : '';
  const line = live ? `한국 정규장 진행 중, ${kq.time} 시세입니다.` : open ? '한국 정규장 진행 중, 실시간 시세를 받는 중입니다.' : [closed, before].filter(Boolean).join(' ');
  const head = title(doc, 'home-korea-title', live || open ? '한국장, 지금' : `한국장, ${shortDate(kospi.date)} 마감`);
  show(host, [head, ...(line ? [el(doc, 'p', line, 'home-block__line')] : []), list, link(doc, '원화·수급·미국과의 연결 → 시장 상태 › 한국', 'signal', 'korea')]);
  host.dataset.session = live || open ? 'open' : 'closed';
}

// ---- 6 오늘 밤과 다음 일정 ----------------------------------------------------------------------------------------------
function aheadRow(doc, item, labels) {
  const li = el(doc, 'li', null, 'home-ahead__item');
  li.dataset.kind = item.kind;
  const heading = el(doc, 'b', null, 'home-ahead__title');
  const names = item.title.split(' · ');
  if (item.symbols?.length === names.length) {
    item.symbols.forEach((sym, i) => {
      const button = el(doc, 'button', labels?.[sym] && names[i].startsWith(sym) ? names[i].replace(sym, labels[sym]) : names[i], 'home-ahead__stock');
      button.type = 'button';
      button.dataset.action = 'showTicker';
      button.dataset.arg = sym;
      button.setAttribute('aria-label', button.textContent + ' · ' + sym + ' 종목 보기');
      if (i) heading.append(' · ');
      heading.append(button);
    });
  } else heading.textContent = item.title;
  const phase = item.phase === 'reported' ? '발표 완료' : item.phase ? '' : '예정';
  li.append(el(doc, 'span', [phase, item.when].filter(Boolean).join(' · '), 'home-ahead__when'), heading);
  if (item.detail) li.append(el(doc, 'b', item.detail, 'home-ahead__detail'));
  if (!item.phase && item.why && (item.kind === 'macro' || item.symbols?.length)) li.append(el(doc, 'span', item.why, 'home-ahead__result'));
  const focus = !item.phase && item.symbols?.map((sym) => MOVER_BY_SYMBOL[sym]).find((mover) => mover?.aheadScenarios);
  if (focus) {
    li.classList.add('is-focus');
    heading.prepend(el(doc, 'strong', '주목', 'home-ahead__focus'));
    const scenarios = el(doc, 'details', null, 'home-ahead__cases');
    scenarios.dataset.foldKind = 'method';
    scenarios.append(el(doc, 'summary', '실적에 따른 두 가지 시나리오'));
    for (const text of focus.aheadScenarios) scenarios.append(el(doc, 'p', text));
    li.append(scenarios);
  }
  // A passed item's result in its first two clauses (watched-outcome.js outcomeLine); 브리핑's schedule prints it whole.
  if (item.result) { li.dataset.phase = item.phase; li.append(el(doc, 'span', item.whole ? item.result : item.result.split(', ').slice(0, 2).join(', '), 'home-ahead__result')); }
  return li;
}

// Only releases whose scheduled time has passed belong here. Keep a missing print distinct from a result.
function recentPrints(doc, root, nowMs) {
  const rows = macroReleasesFor(root, { nowMs }).slice(0, 1);
  if (!rows.length) return null;
  const list = el(doc, 'ul', null, 'home-ahead__list home-ahead__prints');
  list.setAttribute('aria-label', '경제지표 발표 현황');
  for (const row of rows) {
    const li = el(doc, 'li', null, 'home-ahead__item');
    const state = row.pending ? '공식 수치 대기' : row.missing ? '수치 미확인' : '발표 결과';
    const month = row.period ? Number(row.period.slice(5, 7)) + '월 ' : '';
    li.append(el(doc, 'span', (releaseWhen(row.id, row.date) || shortDate(row.date)) + ' · ' + state, 'home-ahead__when'),
      el(doc, 'b', month + row.title, 'home-ahead__title'));
    const figures = row.reading?.figures || row.items.slice(0, 2).map((x) => x.label + ' ' + x.valueText).join(' · ');
    if (figures) li.append(el(doc, 'strong', figures, 'home-ahead__detail'));
    const reaction = releaseEventReading(row.reading)?.text;
    const reading = row.id === 'us-retail' && row.reading?.read ? row.reading.read : reaction || row.reading?.read || (row.id === 'us-retail' ? '소비가 약해지면 성장 둔화 우려가, 강하면 고금리가 이어질 부담이 커질 수 있습니다.' : '');
    if (reading) li.append(el(doc, 'span', reading, 'home-ahead__result'));
    list.append(li);
  }
  return list;
}

function paintAhead(doc, root, interpretation, nowMs, narrative, nextFact = null) {
  const host = doc.getElementById('home-ahead');
  const { build } = readMarketStory(root, interpretation);
  const calendar = root?.[EARNINGS_CALENDAR.key] || null;
  const story = build();
  const items = story.available ? homeAheadItems(story.week, HOME_AHEAD_LIMIT + 2, leaderAheadItems(calendar, { nowMs })) : [];
  // Before-open reports and the most recent close share the regular-session clock.
  const reported = afterCloseReports(root?.[EVENT_BRIEFS.key] || null, root?.[MARKET_DAY.key]?.sessions?.us || null, { calendar, nowMs, afterHours: root?._aioAfterHours || null, day: root?.[MARKET_DAY.key] || null })
    .map((row) => ({ kind: 'earnings', when: '미국 ' + row.when, symbols: [row.sym], detail: row.detail, title: row.title, result: row.result.text, whole: true, phase: 'reported' }));
  // A passed macro print belongs to the release board above. Other events keep their own names and outcomes.
  const passed = [...reported, ...items.filter((item) => item.kind === 'earnings' && item.phase &&
    !reported.some((row) => row.title === item.title || (item.symbols?.length === 1 && row.symbols.includes(item.symbols[0]))))];
  const events = items.filter((item) => item.kind === 'event' && item.phase);
  const next = items.filter((item) => !item.phase).slice(0, HOME_AHEAD_LIMIT);
  const names = universeNames(root || {});
  const tonight = tonightReports(calendar, { nowMs, names });
  // The title from the clock: '오늘 밤' only when a report or release is still ahead today in Korea (Saturday has none).
  const kstToday = new Date(nowMs + 9 * 3600000).toISOString().slice(0, 10);
  const prints = recentPrints(doc, root, nowMs);
  const nodes = [title(doc, 'home-ahead-title', prints || passed.length || events.length ? '주요 발표와 일정' : aheadTitle({ tonight: [tonight, ...next].some((item) => item && (item.day || item.date) === kstToday) }))];
  if (prints) nodes.push(prints, link(doc, '지표 해석과 시장 반응 → 매크로', 'macro', 'releases'));
  // Tonight's one item as a sentence: the heaviest report of the next session or the first dated item, whichever is first;
  // the other one stays in the list.
  const first = tonightLead(tonight, next);
  // What the next ranked release decides (day-narrative.js fork: the conditional fork, no figures) — only when it is the
  // fork of the item the head names (schedule.js nextCheckFact), so the fork never tells another item's turn. The first
  // item's own line only when it is another item than the head's.
  const fork = nextFact && narrative?.nextFact?.id === nextFact.id ? narrativeFor('home-ahead', narrative).join(' ') : '';
  // "What is next" has one owner (schedule.js nextCheckFact, the head's pointer): with a head item the block says no
  // "다음은" of its own — on 12/11 the head said 12/16 소매판매 while this line said 12/14 오라클 — and its first item stays
  // a list row unless it is the head's item.
  const headNamed = (item) => !!nextFact?.label && String(item?.title || '').includes(nextFact.label);
  const said = first && first.kind !== 'earnings' && !nextFact && !(fork && fork.includes(first.title)) ? first : null;
  if (said) nodes.push(el(doc, 'p', `다음은 ${said.when} ${said.title}입니다.`, 'home-block__line home-ahead__tonight'));
  const dropped = said || (first && first.kind !== 'earnings' && headNamed(first) && !first.why ? first : null);
  if (fork) nodes.push(el(doc, 'p', fork, 'home-block__line home-ahead__next'));
  const rest = [...(tonight && tonight !== dropped && !next.some((item) => item.title === tonight.title || item.symbols?.includes(tonight.symbols[0])) ? [tonight] : []), ...next.filter((item) => item.title !== dropped?.title)]
    .sort((a, b) => String(a.day).localeCompare(b.day) || Number(/시각 미정/.test(a.when)) - Number(/시각 미정/.test(b.when)) || aheadKey(a).localeCompare(aheadKey(b)));
  if (rest.length) {
    const list = el(doc, 'ol', null, 'home-ahead__list');
    list.setAttribute('aria-label', '다음 일정');
    list.append(...rest.slice(0, 2).map((item) => aheadRow(doc, item, names)));
    if (prints || passed.length) nodes.push(el(doc, 'h3', '다음 일정', 'home-ahead__section'));
    nodes.push(list);
  }
  if (events.length) {
    const past = el(doc, 'ol', null, 'home-ahead__list is-passed');
    past.append(...events.slice(0, 1).map((item) => aheadRow(doc, item)));
    nodes.push(el(doc, 'h3', '지난 행사', 'home-ahead__section'), past);
  }
  if (events.length || rest.length || fork || said) nodes.push(link(doc, '날짜별 전체 일정 → 브리핑', 'briefing'));
  if (passed.length) {
    const done = el(doc, 'ol', null, 'home-ahead__list is-passed');
    done.setAttribute('aria-label', '지난 일정의 결과');
    done.append(...passed.slice(0, 1).map((item) => aheadRow(doc, item)));
    nodes.push(el(doc, 'h3', '최근 실적 발표', 'home-ahead__section'), done, link(doc, '발표 수치와 주가 반응 → 뉴스', 'market-news', 'releases'));
  }
  if (nodes.length === 1) { show(host, []); return next; }
  show(host, nodes);
  return next;
}

// ---- 지난 방문 뒤 바뀐 것 ---------------------------------------------------------------------------------------
// One small snapshot between visits (aio:home-last-seen: the verdict's close, each axis's state, the schedule shown); the
// visit's own first read is held on the root so repaints in one visit compare against the previous visit, not themselves.
// The comparison (home-since.js) loads only when a snapshot is stored: a first visit has no line and no extra chunk.
const SEEN_KEY = 'home-last-seen';
let seenStore = null;
function sinceNode(doc, root, regime, items, nowMs) {
  if (!regime?.available) return Promise.resolve(null);
  seenStore ||= createStorageGateway();
  if (root && !('__aioHomeSeenPrev' in root)) root.__aioHomeSeenPrev = parseHomeSeen(seenStore.get(SEEN_KEY, ''));
  const prev = root?.__aioHomeSeenPrev || null;
  seenStore.set(SEEN_KEY, JSON.stringify(homeSeenSnapshot({ regime, items, nowMs })));
  if (!prev) return Promise.resolve(null);
  return import('../../domain/briefing/home-since.js').then(({ homeSinceSaid }) => {
    const said = homeSinceSaid(prev, { regime, items });
    return said.text ? el(doc, 'p', said.text, 'home-block__line home-headline__since') : null;
  }).catch(() => null);
}

// ---- 7 조건부로 볼 것 -------------------------------------------------------------------------------------------------
function paintGuide(doc, opening, interpretation) {
  const host = doc.getElementById('home-guide-line');
  if (!host) return;
  // The 시나리오 guide's first 조건 → 대응 row (market-guide.js guideConditionRows, the rows 시장 상태's 조건별 대응 prints).
  let guide = null;
  try { guide = interpretation?.guide || null; } catch { guide = null; }
  const [when, then] = guideConditionRows(withRebound(guide || { available: false }, opening.rebound))[0]
    || (opening.rebound?.stance?.text ? [opening.rebound.word, opening.rebound.stance.text] : []);
  if (!when || !then) { host.hidden = true; host.replaceChildren(); return; }
  const go = el(doc, 'button', '조건별 대응 전체 → 시나리오', 'flow-next-link home-block__link');
  go.type = 'button';
  go.addEventListener('click', () => globalThis._aioShowPageView?.('page-signal', 'story', { byReader: true }));
  host.replaceChildren(el(doc, 'b', when, 'home-guide__tag'), doc.createTextNode(` → ${firstSentence(then)} `), go);
  host.hidden = false;
}

function order(doc, nowMs) {
  const page = doc.getElementById('page-home');
  const ids = homeOrder(nowMs);
  const key = ids.slice(0, 2).join(',');
  if (!page || page.dataset.order === key) return;
  const nodes = ids.map((id) => doc.getElementById(id)).filter(Boolean);
  if (nodes.length !== ids.length) return;
  // The blocks are consecutive children of the page: put them back, in order, after whatever precedes the first of them.
  let first = doc.getElementById(HOME_BLOCKS[0]);
  while (first.previousElementSibling && HOME_BLOCKS.includes(first.previousElementSibling.id)) first = first.previousElementSibling;
  const before = first.previousElementSibling;
  if (!before) return;
  before.after(...nodes);
  page.dataset.order = key;
}

/** 오늘's face. `interpretation` and `regime` are home-regime.js's; nothing paints until the regime is available. */
export function renderHomeFace({ documentRef: doc, root, interpretation, regime, nowMs = Date.now() }) {
  if (!doc?.getElementById('home-score-hero') || !regime?.available) return;
  const repaint = coalescedRepaint(doc.getElementById('home-score-hero'), 'home-face', () => renderHomeFace({ documentRef: doc, root, interpretation, regime }));
  // The strip's session path lands after this paint (route-inputs.js; one entry, replaced each paint).
  import('../route-inputs.js').then(({ onRouteInputs }) => onRouteInputs(root, 'home', ['_aioSessionPath'], repaint, 'home-opening-path')).catch(() => {});
  const opening = readMarketOpening(root, interpretation);
  if (!opening?.available) {
    const host = doc.getElementById('home-hero-desc');
    if (host && !host.childElementCount) { host.textContent = regime.heroLine || ''; delete host.dataset.pending; }
    return;
  }
  // The blocks order around the day ledger (왜 움직였나 and 자금 쏠림 read it, 반등 단계 sits under them): the face waits
  // until the ledger has landed or failed, so the loading slot stays in place instead of the blocks arriving in two waves.
  if (root && sharedArtifactState(root, MARKET_DAY.key) === 'loading') {
    root.__aioHomeDayWait ||= refreshSharedArtifact(root, MARKET_DAY).catch(() => null).then(() => { root.__aioHomeDayWait = null; repaint(); });
    return;
  }
  const day = oneSessionDay(root?.[MARKET_DAY.key] || null, root?._aioHistory);
  const history = interpretation?.inputs?.history || root?._aioHistory || [];
  const narrative = dayNarrative({ events: interpretation?.crossroads?.events, opening, day, regime, briefs: root?.[EVENT_BRIEFS.key] || null, calendar: root?.[EARNINGS_CALENDAR.key] || null, nowMs,
    advanceRatio: sessionAdvanceRatio(history, opening.asOf), ...headShareInputs(root) });
  // The one 다음 확인 item of 오늘 (schedule.js nextCheckFact) on the ledger of the head's session.
  const nextFact = narrative.nextFact;
  paintRates(doc, history, day, opening.asOf);
  paintWhy(doc, root, day, opening, nowMs, narrative);
  paintFlow(doc, opening, narrative);
  paintRebound(doc, opening, history);
  paintKorea(doc, root, opening, nowMs);
  const ahead = paintAhead(doc, root, interpretation, nowMs, narrative, nextFact);
  paintHeadline(doc, root, opening, root?._aioSessionPath || null, narrative, { nextFact, day, history, nowMs, since: sinceNode(doc, root, regime, ahead || [], nowMs) });
  paintGuide(doc, opening, interpretation);
  order(doc, nowMs);
}
