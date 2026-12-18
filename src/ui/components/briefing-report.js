// 브리핑 as one report, top to bottom: the kicker line, the hero figure, the standing line under the reading, the
// five-session sequence, the basis week and the fine print. The values come from the domain
// (domain/briefing/briefing-report.js over the opening read); this file only lays them out in the static slots of
// #page-briefing. A slot whose value is missing hides, or prints the missing mark — never a 0.
import { el } from './dom.js';
import { signedBar } from './signed-bar.js';
import { readMarketOpening } from './market-story.js';
import { reportHero, reportStanding, sessionSequence, weekRows, finePrint, dayName, briefingKicker } from '../../domain/briefing/briefing-report.js';
import { closeBasis, buildCloseSeries } from '../../domain/market/session/close-series.js';
import { claim, say } from '../../domain/shared/claim.js';
import { dayNarrative, narrativeFor } from '../../domain/market/story/day-narrative.js';
import { dayLargestMoves, dayMovesSaid, dayMovesWhy, headMoveRows } from '../../domain/market/story/day-moves.js';
import { headShareInputs } from '../../data/selectors/interpretation.js';
import { sessionAdvanceRatio } from '../../domain/market/story/session-shape.js';
import { sessionMoveDigits } from '../../domain/market/story/session-read.js';
import { marketClock } from '../../domain/market/session/session-bridge.js';
import { sessionNotices, sessionNoticeText } from '../../domain/market/session/session-notice.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { factWhen } from '../../domain/briefing/schedule.js';
import { signedText, directionOf } from '../../domain/shared/number.js';
import { RULES } from '../../domain/rules/thresholds.js';
import { BRIEFING_REPORT_WORDS as W } from '../../domain/content/briefing-report-words.js';
import { EVENT_BRIEFS, MARKET_DAY, EARNINGS_CALENDAR } from '../../data/artifact-registry.js';
import { earningsSummary } from '../../domain/briefing/earnings-summary.js';
import { reportMoment, weekdayBefore, reportReaction } from '../../domain/briefing/event-briefs.js';
import { resultPlain } from '../../domain/entity/stock-report-tie.js';
import { faceUnits } from '../../domain/content/face-terms.js';
import { hasFinalConsonant } from '../../domain/content/korean-particle.js';
import { breadthHead } from '../../domain/briefing/session-breadth-head.js';
import { sectorMoves } from './sector-moves.js';
const SVG = 'http://www.w3.org/2000/svg';

const show = (node, on) => { if (node) node.hidden = !on; return node; };
const level = (value) => value.toLocaleString('en-US', { maximumFractionDigits: 0 });

/** The kicker after the page's date line (the close `closeDate`, news.js): the US phase now, dated when it is a later day's. */
export function kickerNote(nowMs = Date.now(), closeDate = null) {
  return briefingKicker(marketClock(nowMs).us, closeDate, sessionNoticeText(sessionNotices(nowMs)));
}

// 브리핑's index chips under the head: S&P 500, 나스닥 100, 반도체 and the 10-year. The session's shape sentence is 오늘's
// head; 브리핑's head (briefingHead) says the state and the why in its own words.
function paintHero(doc, hero) {
  const host = doc.getElementById('briefing-hero');
  if (!show(host, !!hero)) return;
  const chips = el(doc, 'ul', null, 'br-hero__chips');
  chips.setAttribute('aria-label', `${shortDate(hero.asOf)} 미국 정규장`);
  for (const chip of [{ label: hero.label, text: hero.text, direction: hero.direction }, ...hero.subs]) {
    const li = el(doc, 'li', null, 'br-hero__chip');
    const dir = chip.direction || (chip.text.startsWith('+') ? 'up' : chip.text.startsWith('-') ? 'down' : 'flat');
    li.append(el(doc, 'span', chip.label, 'br-hero__chip-label'), el(doc, 'b', faceUnits(chip.text), `br-hero__chip-value is-${dir}`));
    chips.append(li);
  }
  host.replaceChildren(el(doc, 'p', `${shortDate(hero.asOf)} 미국 정규장`, 'br-hero__label'), chips);
}

/**
 * 브리핑's head, two sentences at most: what this page adds to the chips — the session's largest moves
 * in words (day-moves.js: "12/11 크립토 관련주가 크게 내리고 유가도 내렸으며, 반도체는 올랐습니다."; the 움직인 것 rows and
 * the chips under it print the figures) — else how widely the
 * day ran (`breadth`, session-breadth-head.js breadthHead) or the S&P 500's day word, then the why the day narrative's
 * ledger causes give (day-narrative.js why). 12/11 said only "S&P 500 기준 소폭 상승" on a +4.2% chip day.
 */
export function briefingHead(hero, narrative, breadth = '', moves = '') {
  // `moves`: headMoves' { said, why } (a bare sentence carries no causes). Under the moves the second sentence is their
  // own linked causes or an explicit evidence gap: the day's other causes answered a question the head did not ask (12/11 a Meta report).
  const named = typeof moves === 'string' ? { said: moves, why: '' } : moves || {};
  const why = named.said ? named.why || '' : narrative?.why?.text || '';
  // The day's head sentence is 오늘's (home-face.js): a view never repeats another view's reading.
  const state = named.said || breadth || (hero?.word ? `${shortDate(hero.asOf)} 미국 정규장은 S&P 500 기준 ${hero.word}${hasFinalConsonant(hero.word) ? '이었' : '였'}습니다.` : '');
  return [state, why].filter(Boolean).join(' ');
}

// The chips the head's largest moves may name (the chip's own figure wins its family: SOX over the SOXX fund and the
// semiconductor theme); the S&P 500 is the chip row's lead and never a "largest move" of its own day. `ledger`: the day
// ledger's fact whose rank sizes the chip's move (the ledger ranks the SOXX fund, not the SOX index).
const MOVE_CHIPS = Object.freeze({ ndx: { family: 'ndx', ledger: 'ndx' }, sox: { family: 'ai-semis', ledger: 'soxx' } });
export function headMoves(opening, day, asOf) {
  if (!asOf || day?.sessions?.us !== asOf) return { said: '', why: '' };
  const facts = Array.isArray(day?.facts) ? day.facts : [];
  const indexes = Object.entries(MOVE_CHIPS).map(([id, { family, ledger }]) => {
    const row = opening?.available ? opening.rows?.[id] : null;
    const rank = facts.find((fact) => fact?.kind === 'price' && fact.asset === ledger && fact.date === asOf)?.rank || null;
    return row?.asOf === asOf && Number.isFinite(row.moves?.[1]) ? { label: row.label, change: row.moves[1], family, rank } : null;
  }).filter(Boolean);
  const rows = headMoveRows(dayLargestMoves(day, asOf, { indexes, exclude: ['spx', 'ndx', 'sox', 'soxx'] }), asOf);
  const said = dayMovesSaid(rows, asOf);
  return { said, why: dayMovesWhy(rows) || (said ? '이 움직임을 설명할 직접적인 보도는 확인되지 않았습니다.' : '') };
}

// 시장 상태's verdict as a labelled link line ("시장 상태 판정: 부담 우세 →"): the verdict's sentences are 시장 상태's own, so
// this screen quotes the state word only and links to its owner (a screen never repeats another screen's reading).
// The next dated item (day-narrative.js nextOf) as a second link line down to 오늘 밤과 다음 확인, which owns the schedule.
function paintStanding(doc, standing, next = null) {
  const host = doc.getElementById('briefing-standing');
  if (!show(host, !!standing?.verdict || !!next)) return;
  const nodes = [];
  if (standing?.verdict) {
    const link = el(doc, 'button', `시장 상태 판정: ${standing.verdict} →`, 'flow-next-link br-standing__verdict');
    link.type = 'button';
    link.dataset.action = 'showPage';
    link.dataset.arg = 'signal';
    nodes.push(link);
  }
  if (next?.label) {
    const down = el(doc, 'button', `다음 확인: ${factWhen(next)} ${next.label} ↓`, 'flow-next-link br-standing__next');
    down.type = 'button';
    down.addEventListener('click', () => doc.getElementById('briefing-checks')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    nodes.push(down);
  }
  host.replaceChildren(...nodes);
}

// The sessions on an ordinal axis — one equal step per session, so each point sits over its column of the row beneath
// (trend-chart.js places points by calendar date, and a weekend opened a gap). The line is SVG at the plot's own size;
// the dots and value labels are HTML at the same percentages, so their text keeps its size at any width.
function sequencePlot(doc, points) {
  const values = points.map((point) => point.value);
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const x = (index) => ((index + 0.5) / points.length) * 100;
  const y = (value) => 22 + (1 - (value - lo) / span) * 56;
  const plot = el(doc, 'div', null, 'br-seq__plot');
  plot.setAttribute('role', 'img');
  plot.setAttribute('aria-label', `S&P 500 종가, ${points.map((point) => `${dayName(point.date)} ${level(point.value)}`).join(', ')}`);
  const svg = doc.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'br-seq__svg');
  svg.setAttribute('aria-hidden', 'true');
  const path = doc.createElementNS(SVG, 'path');
  path.setAttribute('d', points.map((point, index) => `${index ? 'L' : 'M'}${x(index).toFixed(2)},${y(point.value).toFixed(2)}`).join(' '));
  path.setAttribute('class', 'br-seq__line');
  path.setAttribute('vector-effect', 'non-scaling-stroke');
  svg.append(path);
  plot.append(svg);
  points.forEach((point, index) => {
    const at = (node) => { node.style.left = `${x(index).toFixed(2)}%`; node.style.top = `${y(point.value).toFixed(2)}%`; return node; };
    // A close below the one before carries its label under the point.
    const below = index > 0 && point.value < points[index - 1].value;
    plot.append(at(el(doc, 'span', null, 'br-seq__dot')), at(el(doc, 'span', level(point.value), `br-seq__label${below ? ' is-below' : ''}`)));
  });
  return plot;
}

function paintSequence(doc, sequence) {
  const section = doc.getElementById('briefing-sequence');
  if (!show(section, !!sequence)) return;
  doc.getElementById('briefing-sequence-note').textContent = `${shortDate(sequence.from)}~${shortDate(sequence.asOf)} 종가`;
  const points = sequence.points;
  const row = el(doc, 'ol', null, 'br-seq__row');
  row.setAttribute('aria-label', '거래일별 미 10년 금리 종가');
  for (const point of points) {
    const li = el(doc, 'li', null, 'br-seq__cell');
    li.append(el(doc, 'span', point.tnx == null ? W.missing : `${point.tnx.toFixed(2)}%`, 'br-seq__value'), el(doc, 'span', dayName(point.date), 'br-seq__date'));
    row.append(li);
  }
  // The legend only: the two five-session moves are the week sentence's (weekSaid), said once.
  const caption = el(doc, 'figcaption', '선 S&P 500, 숫자 미 10년 금리', 'br-caption');
  doc.getElementById('briefing-sequence-figure').replaceChildren(sequencePlot(doc, points), row, caption);
}

function paintWeek(doc, week) {
  const list = doc.getElementById('briefing-week-rows');
  const section = doc.getElementById('briefing-week-section');
  if (!list || !section) return;
  if (!week) { list.replaceChildren(); return; }
  // The day bars only: the week's reading is the two sentences under them (weekSaid), and the days ahead are 오늘 밤과
  // 다음 확인's — a sentence per day and the ahead rows here made 이번 주 the briefing's longest block.
  list.replaceChildren(...week.rows.filter((row) => row.kind !== 'ahead').map((row) => {
    const li = el(doc, 'li', null, `br-week__row is-${row.kind}`);
    li.dataset.date = row.date;
    li.append(el(doc, 'span', row.label, 'br-week__day'), el(doc, 'span', row.word, `br-week__word${row.kind === 'session' && Number.isFinite(row.move) ? ` is-${row.move > 0 ? 'up' : row.move < 0 ? 'down' : 'flat'}` : ''}`));
    if (row.kind === 'session') {
      li.append(Number.isFinite(row.move) ? signedBar(doc, row.move, week.scale, { trackClass: 'br-week__bar' }) : el(doc, 'span', null, 'br-week__bar is-empty'),
        el(doc, 'span', Number.isFinite(row.move) ? signedText(row.move, sessionMoveDigits(row.move), '%') : W.missing, 'br-week__move'));
    }
    return li;
  }));
}

// 이번 주 under the day bars: what the week was, in two sentences at most — the US week (S&P 500 and the 10-year, one
// basis date) and the KOSPI week against it — each three figures at most; the bars and the chart carry the rest.
export function weekSaid(sequence, history, asOf) {
  const out = [];
  if (sequence && Number.isFinite(sequence.change)) {
    const spx = claim({ subject: 'index:spx', measure: 'change5d', asOf: sequence.asOf, figures: [{ value: sequence.change, unit: 'pct', basis: 'change5d', label: 'S&P 500' }] });
    // The verb follows the printed value (number.js directionOf): a week that prints 0.0% was flat, not "0.0%로 내렸고".
    const way = (value, digits) => ({ up: '올랐', down: '내렸' })[directionOf(value, digits)] || '제자리였';
    const verb = way(sequence.change, 1);
    const head = say('{d}까지 5거래일 S&P 500은 {s}로', { d: shortDate(sequence.asOf), s: spx });
    // The 10-year's level is the chart row's last cell; the sentence keeps its move (three figures at most).
    out.push((Number.isFinite(sequence.tnxChange)
      ? say(`{h} ${verb}고, 미 10년 금리는 {b} ${way(sequence.tnxChange, 0)}습니다.`, { h: head, b: claim({ subject: 'tnx', measure: 'change5d', asOf: sequence.asOf, figures: [{ value: sequence.tnxChange, unit: 'bp', basis: 'change5d', label: '미 10년물' }] }) })
      : say(`{h} ${verb}습니다.`, { h: head })).text);
    // What the two moves mean together (no figure): stocks and the 10-year in the same direction is the week's tie.
    const RATE_WEEK_BP = 10;
    if (Number.isFinite(sequence.tnxChange) && Math.abs(sequence.tnxChange) >= RATE_WEEK_BP && verb !== '제자리였') {
      out[out.length - 1] += sequence.tnxChange > 0
        ? (sequence.change > 0 ? ' 금리 부담이 커졌는데도 주가가 오른 한 주입니다.' : ' 금리 부담이 주가를 누른 한 주입니다.')
        : (sequence.change > 0 ? ' 금리가 내려 주가를 받친 한 주입니다.' : ' 금리가 내렸는데도 주가가 약한 한 주입니다.');
    }
  }
  const kospi = buildCloseSeries(history, 'kospi');
  const k = kospi.at(-1), k5 = kospi.at(-6);
  if (k && k5 && asOf && Number.isFinite(sequence?.change)) {
    const pct = (k.value / k5.value - 1) * 100;
    const gap = pct - sequence.change;
    const word = Math.abs(gap) < RULES.kospiVsUs.similar5dGapPp ? '미국과 비슷했습니다' : gap > 0 ? '미국보다 강했습니다' : '미국보다 약했습니다';
    out.push(say(`코스피는 {d}까지 5거래일 {p}로 ${word}.`, { d: shortDate(k.date), p: claim({ subject: 'index:kospi', measure: 'change5d', asOf: k.date, figures: [{ value: pct, unit: 'pct', basis: 'change5d', label: '코스피' }] }) }).text);
  }
  return out;
}

// 실적: the reports of the session as one table — the company, its result, its guidance and the price's answer, each the
// first clause of the summary owner's part (earnings-summary.js earningsSummary; 종목 prints the whole summary). The face
// keeps the four largest; the rest are 뉴스 › 발표's.
export const EARNINGS_ROWS = 4;
// The result column is the one wording 오늘 and 종목 print (stock-report-tie.js resultPlain: "매출이 예상과 비슷(+0.2%)").
const firstClause = (said) => String(said?.text || '').split(/, | · /)[0] || '';
// The price's answer as its figure and its basis: a latest trade keeps its trade time in Korea ("장전 12/3 22:05"), so
// a morning later it is not read as now (event-briefs.js reportReaction holds the time).
function reactionText(brief, said, afterHours) {
  const first = firstClause(said);
  const cut = first.lastIndexOf(' ');
  const out = { value: cut > 0 ? first.slice(cut + 1) : first, basis: cut > 0 ? first.slice(0, cut) : '' };
  const reaction = first && !/^첫 거래일/.test(first) ? reportReaction(brief?.reaction || null, afterHours, brief?.symbol, { reportDay: String(brief?.eventDate || '').slice(0, 10) }) : null;
  const at = Date.parse(reaction?.extendedAt || '');
  if (!Number.isFinite(at)) return out;
  const kst = new Date(at + 9 * 3600000).toISOString();
  return { ...out, basis: `${out.basis} ${Number(kst.slice(5, 7))}/${Number(kst.slice(8, 10))} ${kst.slice(11, 16)}`.trim() };
}
/**
 * The 실적 table: the reports this session answered — the previous session's after-close reports, whose first regular
 * session is this one (MongoDB 12/1 → 12/2) — then this session's own reports (their reaction still after hours).
 */
export function earningsTableRows(briefs, asOf, { afterHours = null, calendar = null, limit = Infinity } = {}) {
  if (!asOf) return [];
  const before = weekdayBefore(asOf);
  const all = (Array.isArray(briefs?.briefs) ? briefs.briefs : []).filter((brief) => brief?.kind === 'earnings');
  const answered = all.filter((brief) => String(brief.eventDate || '').slice(0, 10) === before && reportMoment(brief, calendar) === 'amc');
  const own = all.filter((brief) => String(brief.eventDate || '').slice(0, 10) === asOf);
  const rows = (list) => list.map((brief) => [brief, earningsSummary(brief, { afterHours, calendar })]).filter(([, summary]) => summary)
    .map(([brief, summary]) => ({ symbol: summary.symbol, name: summary.name, result: resultPlain(brief).text, guidance: firstClause(summary.parts.guidance), reaction: reactionText(brief, summary.parts.reaction, afterHours),
      size: Math.abs(summary.parts.reaction?.claims?.[0]?.figures?.[0]?.value ?? 0) }))
    // A report with neither a result nor guidance tells nothing a row could say (넷앱·나노뉴클리어 printed "—" twice).
    .filter((row) => row.result || row.guidance);
  // The latest reports first (this session's, still after hours), then the ones this session answered; each group by the
  // size of its answer, so the largest moves are the ones kept. 뉴스 › 발표 reads the same order (event-briefs.js).
  const bySize = (a, b) => b.size - a.size;
  const ownRows = rows(own).sort(bySize).slice(0, limit);
  return [...ownRows, ...rows(answered).sort(bySize).slice(0, Math.max(0, limit - ownRows.length))];
}

// On a phone each row lays out as a card (briefing-report.css): the name and the reaction on one line, then the result,
// then the guidance.
export function paintEarnings(doc, all) {
  const section = doc.getElementById('briefing-earnings');
  const host = doc.getElementById('briefing-earnings-table');
  if (!show(section, all.length > 0) || !host) return;
  const rows = all.slice(0, EARNINGS_ROWS);
  // One basis for every reaction ("첫 거래일") is said once in the column head instead of under each figure; the phone
  // cards have no head, so there each row keeps it (briefing-report.css).
  const bases = [...new Set(rows.filter((row) => row.reaction.value).map((row) => row.reaction.basis))];
  const sharedBasis = bases.length === 1 && bases[0] ? bases[0] : '';
  const table = el(doc, 'table', null, `br-earnings__table${sharedBasis ? ' is-shared-basis' : ''}`);
  const head = el(doc, 'tr');
  for (const label of ['종목', '결과', '회사 전망', sharedBasis ? `주가(${sharedBasis})` : '주가']) { const th = el(doc, 'th', label); th.scope = 'col'; head.append(th); }
  const thead = el(doc, 'thead');
  thead.append(head);
  const body = el(doc, 'tbody');
  for (const row of rows) {
    const tr = el(doc, 'tr');
    tr.dataset.symbol = row.symbol;
    const name = el(doc, 'th', null);
    name.scope = 'row';
    const go = el(doc, 'button', row.name, 'br-earnings__name');
    go.type = 'button';
    go.dataset.action = 'showTicker';
    go.dataset.arg = row.symbol;
    go.title = `${row.name}(${row.symbol}) 종목 화면, 실적 요약 전체`;
    name.append(go);
    // A row with only a result or only guidance says only that, across both cells (no dash cells).
    const told = el(doc, 'td', row.result && row.guidance ? row.result : row.result || row.guidance, 'br-earnings__result');
    if (!(row.result && row.guidance)) told.colSpan = 2;
    const answer = el(doc, 'td', null, 'br-earnings__reaction');
    // The figure and its basis are two words to a screen reader too ("-0.1% 장전 12/11 23:25", never "-0.1%장전").
    if (row.reaction.value) answer.append(el(doc, 'b', row.reaction.value, `br-earnings__move is-${row.reaction.value.startsWith('+') ? 'up' : /^[-−]/.test(row.reaction.value) ? 'down' : 'flat'}`), doc.createTextNode(' '), el(doc, 'small', row.reaction.basis, 'br-earnings__basis'));
    // The guidance figure is content, not a hint: its class says so (the secondary-text words include "guide").
    tr.append(name, told, ...(row.result && row.guidance ? [el(doc, 'td', row.guidance, 'br-earnings__guidance')] : []), answer);
    body.append(tr);
  }
  table.append(thead, body);
  const more = all.length - rows.length;
  const link = more > 0 ? el(doc, 'button', `외 ${more}건 → 뉴스 › 발표`, 'flow-next-link br-earnings__more') : null;
  if (link) { link.type = 'button'; link.dataset.action = 'showPage'; link.dataset.arg = 'market-news'; link.dataset.view = 'releases'; }
  host.replaceChildren(...[table, link].filter(Boolean));
}

function paintFine(doc, tiles) {
  const grid = doc.getElementById('briefing-fine-grid');
  if (!grid) return;
  grid.replaceChildren(...tiles.map((tile) => {
    const item = el(doc, 'div', null, `br-fine__item${tile.value == null ? ' is-missing' : ''}`);
    item.dataset.fact = tile.id;
    const gloss = tile.value == null ? W.missingGloss : [tile.gloss, tile.behind && tile.date ? `${shortDate(tile.date)} 기준` : ''].filter(Boolean).join(', ');
    item.append(el(doc, 'dt', tile.label, 'br-fine__label'), el(doc, 'dd', tile.value ?? W.missing, 'br-fine__value'), el(doc, 'dd', gloss, 'br-fine__gloss'));
    return item;
  }));
}

// 발표와 결정, under the index chips: the session's and the previous session's FOMC decision, monthly releases and tier-1
// reports, each with its rule reading (session-events.js), then the move the session's top reported story is tied to, in
// the ledger's cause words, with a link to the story on 뉴스 (session-top-story.js), and a link to the full briefs on
// 뉴스 › 발표. A quiet window leaves no block.
export function paintEventBlock(doc, events, story) {
  let host = doc.getElementById('briefing-events');
  // index.html holds the block's place ([data-pending]) until this first decision.
  if (host) delete host.dataset.pending;
  if (!events.length && !story?.cause) { host?.remove(); return; }
  if (!host) {
    host = el(doc, 'section', null, 'br-section br-events');
    host.id = 'briefing-events';
    host.setAttribute('aria-labelledby', 'briefing-events-title');
    const anchor = doc.getElementById('briefing-day') || doc.getElementById('briefing-hero') || doc.getElementById('briefing-read');
    if (!anchor) return;
    anchor.after(host);
  }
  const head = el(doc, 'h2', '발표와 결정', 'br-section__title br-section__head');
  head.id = 'briefing-events-title';
  const list = el(doc, 'ul', null, 'br-points br-events__list');
  for (const event of events) {
    const li = el(doc, 'li', null, 'br-events__item');
    li.dataset.kind = event.kind;
    li.dataset.date = event.date;
    li.append(el(doc, 'b', `${shortDate(event.date)} ${event.title}`, 'br-events__title'));
    if (event.brief) {
      const { text, context, source, market } = event.brief;
      const evidence = el(doc, 'dl', null, 'br-release');
      for (const [label, line] of [['발표 수치', text], ['경기 해석', context], ['시장 반응', market]]) {
        if (line) evidence.append(el(doc, 'dt', label), el(doc, 'dd', faceUnits(line)));
      }
      li.append(evidence);
      if (source) {
        const link = el(doc, 'a', 'PMI 보도 · Reuters', 'br-moved__source');
        link.href = source;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        li.append(link);
      }
    } else if (event.reading?.text) li.append(doc.createTextNode(` ${faceUnits(event.reading.text)}`));
    list.append(li);
  }
  // The move the story is tied to, in the ledger's cause words, and the story: its headline as the link to the original, or a
  // link to 뉴스 (주요 lists it) when the original's address is unknown.
  if (story?.cause) {
    const li = el(doc, 'li', null, 'br-events__item br-events__story');
    const move = story.cause.change == null ? story.cause.label : `${story.cause.label} ${signedText(story.cause.change, 1, '%')}`;
    // With the original's address the headline itself opens it (the outlet is never printed); without one, a link to 뉴스.
    const url = /^https?:\/\//.test(String(story.link || '')) && story.title ? story.link : null;
    let go;
    if (url) {
      go = el(doc, 'a', story.title, 'br-moved__source');
      go.href = url; go.target = '_blank'; go.rel = 'noopener noreferrer';
    } else {
      go = el(doc, 'button', '기사 → 뉴스', 'br-moved__news');
      go.type = 'button';
      go.dataset.action = 'showPage';
      go.dataset.arg = 'market-news';
      go.dataset.view = 'main';
      go.title = story.title;
    }
    li.append(el(doc, 'b', '보도된 이유', 'br-events__title'), doc.createTextNode(` ${shortDate(story.date)} ${move}: ${story.cause.word} `), go);
    list.append(li);
  }
  const nodes = [head, list];
  if (events.length) {
    const go = el(doc, 'button', '발표 수치와 원문 정리 → 뉴스 › 발표', 'flow-next-link br-events__more');
    go.type = 'button';
    go.dataset.action = 'showPage';
    go.dataset.arg = 'market-news';
    go.dataset.view = 'releases';
    nodes.push(go);
  }
  host.replaceChildren(...nodes);
  host.hidden = false;
}

// 이번 주's rows name the events of their date ("FOMC 인상 · 브로드컴 실적") under the day and the move.
function paintWeekMarks(doc, marks) {
  for (const li of [...(doc.getElementById('briefing-week-rows')?.children || [])]) {
    li.querySelector('.br-week__events')?.remove();
    const names = marks.get(li.dataset.date);
    if (names?.length) li.append(el(doc, 'span', names.join(' · '), 'br-week__events'));
  }
}

// The events load after the report paints (their owners are not in the report's first chunk).
function paintEvents(doc, root, store, { asOf, week, history, briefs, day, macroHistory, nowMs }) {
  if (!asOf) return;
  Promise.all([import('../../domain/briefing/session-events.js'), import('../../domain/briefing/session-top-story.js'), import('../../domain/macro/release-reading.js'), import('../../domain/news/stories.js')])
    .then(([events, top, release, stories]) => {
      if (!doc.getElementById('briefing-report')?.isConnected) return;
      const context = { briefs, releases: release.releaseReadings(release.releaseInputsOf(root, nowMs)), history, macroHistory, day, calendar: root?.[EARNINGS_CALENDAR.key] || null };
      const news = store?.getState?.()?.news?.items || root?._allNewsItems || [];
      const later = stories.selectIntradayNews(root?._serverNewsIntraday || [], { cycleEndMs: Date.parse(root?._serverDataMeta?.newsCycleEnd || ''), canonical: news, nowMs });
      const items = events.sessionEvents({ asOf, ...context }).events;
      const shown = new Set();
      for (const reading of context.releases) {
        if (reading.state !== 'in') continue;
        const item = items.find(event => event.id === 'release:' + reading.id + ':' + reading.date);
        if (!item) continue;
        item.brief = release.releaseBrief(reading, { day, asOf, nowMs });
        shown.add(reading.id);
      }
      paintEventBlock(doc, items, top.topCitedStory({ news, later, day, asOf }));
      const points = doc.getElementById('briefing-read-points');
      const lead = release.leadReleaseReading(release.releaseInputsOf(root, nowMs));
      if (lead && !shown.has(lead.id) && points?.isConnected && !points.querySelector('.br-read__release')) {
        const brief = release.releaseBrief(lead, { day, asOf, nowMs });
        points.append(el(doc, 'li', faceUnits([lead.name, brief.text, brief.context, brief.market].filter(Boolean).join(' ')), 'br-read__release'));
      }
      const monday = week?.rows?.[0]?.date;
      if (monday) paintWeekMarks(doc, events.eventMarksByDate(events.eventsBetween({ from: monday, to: asOf, ...context })));
    }).catch(() => {});
}

/**
 * Paints the report slots. `interpretation` is the shared read (marketInterpretation), `schedule` the briefing schedule
 * rows, `rerender` repaints once a lazily loaded input (the long-run tables, the session ledger) arrives.
 * @returns {{opening: object, week: object|null}} what was painted, for the caller's next-check line and tests.
 */
export function renderBriefingReport({ documentRef: doc, root, store = null, interpretation, read, schedule = [], nowMs = Date.now(), rerender = () => {} }) {
  if (!doc?.getElementById('briefing-report')) return null;
  const note = doc.getElementById('briefing-kicker-note');
  // The same close the title prints (news.js passes closeBasis of the same history to _aioRenderBriefingDateLine).
  if (note) note.textContent = kickerNote(nowMs, closeBasis(root?._aioHistory || []));
  const history = interpretation?.inputs?.history || root?._aioHistory || [];
  // The session's 5-minute path (the 오늘 strip's bars, asked here too when 브리핑 opens first): its landing repaints.
  import('../route-inputs.js').then(({ onRouteInputs }) => onRouteInputs(root, 'briefing', ['_aioSessionPath'], rerender, 'briefing-session-path')).catch(() => {});
  if (!root?._aioSessionPath) import('./home-index-strip.js').then(({ loadSessionPath }) => loadSessionPath(root)).catch(() => {});
  const opening = readMarketOpening(root, interpretation);
  const hero = reportHero(opening, history);
  // The chips' host holds its place ([data-pending]) until the close record has loaded; with it, no chips hide it.
  if (hero || history.length) { delete doc.getElementById('briefing-hero')?.dataset.pending; paintHero(doc, hero); }
  // The day ledger (loaded by readMarketOpening): its ranks decide which earnings reaction a week row may name.
  const day = root?.[MARKET_DAY.key] || null;
  const briefs = root?.[EVENT_BRIEFS.key] || null;
  const asOf = (opening?.available && opening.asOf) || read?.asOf || null;
  paintSequence(doc, sessionSequence(history, asOf));
  const week = weekRows({ history, briefs, day, schedule, asOf });
  paintWeek(doc, week);
  paintFine(doc, finePrint({ history, macroHistory: interpretation?.inputs?.macroHistory || root?._aioMacroHistory || null, credit: interpretation?.inputs?.credit || null, asOf, cross: opening?.available ? opening.cross : null, day, nowMs }));
  // The head: the state and the day narrative's why (day-narrative.js; the other clauses are 오늘's and 시장 상태's, no
  // figures) — and 이번 주's two sentences.
  const narrative = dayNarrative({ events: interpretation?.crossroads?.events, opening, day, regime: interpretation?.regime || null, briefs, calendar: root?.[EARNINGS_CALENDAR.key] || null, nowMs,
    advanceRatio: sessionAdvanceRatio(history, asOf), ...headShareInputs(root) });
  paintStanding(doc, reportStanding(opening, interpretation?.regime || null), narrative.nextFact);
  // How widely the session ran: the share of tracked stocks up and the sector ETFs of that same session (sector-moves.js).
  const sectors = sectorMoves(root?._serverDataMeta?.rotationHistory, nowMs);
  const breadth = hero ? breadthHead({ asOf: hero.asOf, direction: hero.direction, word: hero.word, advanceRatio: sessionAdvanceRatio(history, hero.asOf),
    sectors: sectors.session === hero.asOf ? { count: sectors.rows.length, up: sectors.upCount } : null }) : '';
  const lead = briefingHead(hero, narrative, breadth, hero ? headMoves(opening, day, hero.asOf) : '') || narrativeFor('briefing', narrative).join(' ');
  const headline = doc.getElementById('briefing-read-headline');
  // index.html holds the head's measured height ([data-pending], briefing-report.css) until the first head is written.
  if (headline && lead) { headline.textContent = lead; delete headline.dataset.pending; }
  const points = [narrative?.reflects?.text, ...weekSaid(sessionSequence(history, asOf), history, asOf)];
  doc.getElementById('briefing-read-points')?.replaceChildren(...points.filter(Boolean).map(text => el(doc, 'li', faceUnits(text))));
  paintEvents(doc, root, store, { asOf, week, history, briefs, day, macroHistory: interpretation?.inputs?.macroHistory || root?._aioMacroHistory || null, nowMs });
  // A report 움직인 것 already tells (its row carries the result and the reported reason) is not a second row here: on 12/3
  // C3AI, 세일즈포스 and 몽고DB stood in both and the page ran 3.4 screens.
  const told = new Set(narrative.rows?.map((row) => row.sym).filter(Boolean));
  paintEarnings(doc, earningsTableRows(briefs, asOf, { afterHours: root?._aioAfterHours || null, calendar: root?.[EARNINGS_CALENDAR.key] || null }).filter((row) => !told.has(row.symbol)));
  // No 오늘 밤 line: it was the same item 오늘's 오늘 밤과 다음 일정 leads with (home-face.js tonightLead); the checks and
  // the dated rows below carry the schedule.
  // The AI investigation's paragraphs live here, not on 오늘; its chunk loads only when the data carries one.
  if (root?._aioMarketInvestigation) import('./market-investigation.js').then(({ renderMarketInvestigation }) => renderMarketInvestigation({ documentRef: doc, root, basis: asOf, mode: 'full' })).catch(() => {});
  return { opening, week };
}
