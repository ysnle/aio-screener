// 브리핑 as one report, top to bottom: the kicker line, the hero figure, the standing line under the reading, the
// five-session sequence, the basis week and the fine print. The values come from the domain
// (domain/briefing/briefing-report.js over the opening read); this file only lays them out in the static slots of
// #page-briefing. A slot whose value is missing hides, or prints the missing mark — never a 0.
import { el } from './dom.js';
import { signedBar } from './signed-bar.js';
import { readMarketOpening, readMarketStory } from './market-story.js';
import { reportHero, reportStanding, sessionSequence, weekRows, finePrint, dayName, briefingKicker } from '../../domain/briefing/briefing-report.js';
import { closeBasis, buildCloseSeries } from '../../domain/market/session/close-series.js';
import { claim, say } from '../../domain/shared/claim.js';
import { whyRows } from '../../domain/market/day/why-rows.js';
import { marketClock } from '../../domain/market/session/session-bridge.js';
import { sessionNotices, sessionNoticeText } from '../../domain/market/session/session-notice.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { signedText } from '../../domain/shared/number.js';
import { RULES } from '../../domain/rules/thresholds.js';
import { BRIEFING_REPORT_WORDS as W } from '../../domain/content/briefing-report-words.js';
import { EVENT_BRIEFS, MARKET_DAY, EARNINGS_CALENDAR } from '../../data/artifact-registry.js';
import { tonightReports, tonightLead } from '../../domain/briefing/leader-earnings.js';
import { earningsSummary } from '../../domain/briefing/earnings-summary.js';
import { reportMoment, plainResult, weekdayBefore, reportReaction } from '../../domain/briefing/event-briefs.js';
import { universeNames } from '../../data/selectors/briefing-schedule-input.js';
const SVG = 'http://www.w3.org/2000/svg';

const show = (node, on) => { if (node) node.hidden = !on; return node; };
const level = (value) => value.toLocaleString('en-US', { maximumFractionDigits: 0 });

/** The kicker after the page's date line (the close `closeDate`, news.js): the US phase now, dated when it is a later day's. */
export function kickerNote(nowMs = Date.now(), closeDate = null) {
  return briefingKicker(marketClock(nowMs).us, closeDate, sessionNoticeText(sessionNotices(nowMs)));
}

// 브리핑: the session's shape in one sentence (session-read.js, the sentence 오늘 heads
// with) over four small chips — S&P 500, 나스닥 100, 반도체 and the 10-year — instead of one large figure.
function paintHero(doc, hero, opening) {
  const host = doc.getElementById('briefing-hero');
  if (!show(host, !!hero)) return;
  const shape = opening?.session?.shape?.text || '';
  const line = el(doc, 'p', shape || `${hero.label} ${hero.word || ''}`.trim(), 'br-hero__shape');
  line.dataset.headline = '';
  const chips = el(doc, 'ul', null, 'br-hero__chips');
  chips.setAttribute('aria-label', `${shortDate(hero.asOf)} 미국 정규장`);
  for (const chip of [{ label: hero.label, text: hero.text, direction: hero.direction }, ...hero.subs]) {
    const li = el(doc, 'li', null, 'br-hero__chip');
    const dir = chip.direction || (chip.text.startsWith('+') ? 'up' : chip.text.startsWith('-') ? 'down' : 'flat');
    li.append(el(doc, 'span', chip.label, 'br-hero__chip-label'), el(doc, 'b', chip.text, `br-hero__chip-value is-${dir}`));
    chips.append(li);
  }
  host.replaceChildren(el(doc, 'p', `${shortDate(hero.asOf)} 미국 정규장`, 'br-hero__label'), line, chips);
}

// 시장 상태's verdict word, the lede's first sentence and the link to the screen that owns them.
function paintStanding(doc, standing) {
  const host = doc.getElementById('briefing-standing');
  if (!show(host, !!standing)) return;
  const link = el(doc, 'button', '시장 상태에서 보기', 'flow-next-link');
  link.type = 'button';
  link.dataset.action = 'showPage';
  link.dataset.arg = 'signal';
  host.replaceChildren(...[standing.verdict ? el(doc, 'b', `시장 상태 ${standing.verdict}`, 'br-standing__verdict') : null,
    standing.text ? doc.createTextNode(`${standing.verdict ? ' — ' : ''}${standing.text} `) : doc.createTextNode(' '), link].filter(Boolean));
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
        el(doc, 'span', Number.isFinite(row.move) ? signedText(row.move, 1, '%') : W.missing, 'br-week__move'));
    }
    return li;
  }));
}

// 해설's first line while no AI reading stands over it: the head's sentence (session-read.js shape, the sentence the hero
// and 오늘 lead with) carried on by the first two rows of 오늘's 왜 list (why-rows.js, the ledger's order: a 24-hour asset's
// live move included) — two figures — in place of the rule statement's number list. The 12/3 lead skipped bitcoin, the
// list's top row, because it took company rows only.
export function readingLead(opening, rows) {
  const shape = opening?.session?.shape?.text || '';
  if (!shape) return '';
  const moved = (Array.isArray(rows) ? rows : []).filter((row) => row?.move).slice(0, 2);
  if (!moved.length) return shape;
  const parts = moved.map((row) => {
    const reason = row.results ? '실적' : row.what?.text || '';
    const number = `${row.basis && row.sym ? `${row.basis} ` : ''}${say('{m}', { m: row.move }).text}`;
    return `${row.label} ${number}${reason ? `(${reason})` : ''}`;
  });
  return `${shape} 큰 움직임은 ${parts.join('·')}입니다.`;
}

// 이번 주 under the day bars: what the week was, in two sentences at most — the US week (S&P 500 and the 10-year, one
// basis date) and the KOSPI week against it — each three figures at most; the bars and the chart carry the rest.
export function weekSaid(sequence, history, asOf) {
  const out = [];
  if (sequence && Number.isFinite(sequence.change)) {
    const spx = claim({ subject: 'index:spx', measure: 'change5d', asOf: sequence.asOf, figures: [{ value: sequence.change, unit: 'pct', basis: 'change5d', label: 'S&P 500' }] });
    const verb = sequence.change >= 0 ? '올랐' : '내렸';
    const head = say('{d}까지 5거래일 S&P 500은 {s}로', { d: shortDate(sequence.asOf), s: spx });
    // The 10-year's level is the chart row's last cell; the sentence keeps its move (three figures at most).
    out.push((Number.isFinite(sequence.tnxChange)
      ? say(`{h} ${verb}고, 미 10년 금리는 {b} ${sequence.tnxChange >= 0 ? '올랐' : '내렸'}습니다.`, { h: head, b: claim({ subject: 'tnx', measure: 'change5d', asOf: sequence.asOf, figures: [{ value: sequence.tnxChange, unit: 'bp', basis: 'change5d', label: '미 10년물' }] }) })
      : say(`{h} ${verb}습니다.`, { h: head })).text);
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
const firstClause = (said) => String(said?.text || '').split(/, | · /)[0] || '';
// Each result clause in plain words ("매출이 예상보다 0.2% 높음"), as 오늘's 왜 rows say it.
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
const plainClauses = (said) => String(said?.text || '').split(', ').filter(Boolean).slice(0, 2).map((text) => plainResult({ text }).text).join(', ');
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
    .map(([brief, summary]) => ({ symbol: summary.symbol, name: summary.name, result: plainClauses(summary.parts.result), guidance: firstClause(summary.parts.guidance), reaction: reactionText(brief, summary.parts.reaction, afterHours),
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
function paintEarnings(doc, all) {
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
  for (const label of ['종목', '결과', '가이던스', sharedBasis ? `주가(${sharedBasis})` : '주가']) { const th = el(doc, 'th', label); th.scope = 'col'; head.append(th); }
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
    if (row.reaction.value) answer.append(el(doc, 'b', row.reaction.value, `br-earnings__move is-${row.reaction.value.startsWith('+') ? 'up' : /^[-−]/.test(row.reaction.value) ? 'down' : 'flat'}`), el(doc, 'small', row.reaction.basis, 'br-earnings__basis'));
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

// The schedule's head: the next session's heaviest S&P 500 report (leader-earnings.js tonightReports, the same item 오늘
// names), before the checks and the dated rows.
function paintTonight(doc, tonight) {
  const host = doc.getElementById('briefing-tonight');
  if (!show(host, !!tonight)) return;
  host.replaceChildren(el(doc, 'b', '오늘 밤', 'br-tonight__tag'), doc.createTextNode(` ${tonight.when} ${tonight.title}`));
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

/**
 * Paints the report slots. `interpretation` is the shared read (marketInterpretation), `schedule` the briefing schedule
 * rows, `rerender` repaints once a lazily loaded input (the long-run tables, the session ledger) arrives.
 * @returns {{opening: object, week: object|null}} what was painted, for the caller's next-check line and tests.
 */
export function renderBriefingReport({ documentRef: doc, root, interpretation, read, schedule = [], nowMs = Date.now(), rerender = () => {} }) {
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
  paintHero(doc, hero, opening);
  paintStanding(doc, reportStanding(opening, interpretation?.regime || null));
  // The day ledger (loaded by readMarketOpening): its ranks decide which earnings reaction a week row may name.
  const day = root?.[MARKET_DAY.key] || null;
  const briefs = root?.[EVENT_BRIEFS.key] || null;
  const asOf = (opening?.available && opening.asOf) || read?.asOf || null;
  paintSequence(doc, sessionSequence(history, asOf));
  const week = weekRows({ history, briefs, day, schedule, asOf });
  paintWeek(doc, week);
  paintFine(doc, finePrint({ history, macroHistory: interpretation?.inputs?.macroHistory || root?._aioMacroHistory || null, credit: interpretation?.inputs?.credit || null, asOf, cross: opening?.available ? opening.cross : null, day }));
  // 해설's first line (no AI reading over it) and 이번 주's two sentences.
  const lead = readingLead(opening, whyRows(day, { briefs, calendar: root?.[EARNINGS_CALENDAR.key] || null }));
  const headline = doc.getElementById('briefing-read-headline');
  if (headline && lead) headline.textContent = lead;
  doc.getElementById('briefing-read-points')?.replaceChildren(...weekSaid(sessionSequence(history, asOf), history, asOf).map((text) => el(doc, 'li', text)));
  paintEarnings(doc, earningsTableRows(briefs, asOf, { afterHours: root?._aioAfterHours || null, calendar: root?.[EARNINGS_CALENDAR.key] || null }));
  // 오늘 밤: tonight's heaviest report or the week's first dated item, whichever comes first (the same item 오늘 names).
  const story = readMarketStory(root, interpretation).build();
  const upcoming = story?.available ? story.week.filter((item) => item && item.kind !== 'daily' && item.date && item.when && !item.phase)
    .map((item) => (item.kind === 'earnings' && item.names ? { ...item, title: `${item.names} 실적` } : item)) : [];
  paintTonight(doc, tonightLead(tonightReports(root?.[EARNINGS_CALENDAR.key] || null, { nowMs, names: universeNames(root || {}) }), upcoming));
  // The AI investigation's paragraphs live here, not on 오늘; its chunk loads only when the data carries one.
  if (root?._aioMarketInvestigation) import('./market-investigation.js').then(({ renderMarketInvestigation }) => renderMarketInvestigation({ documentRef: doc, root, basis: asOf, mode: 'full' })).catch(() => {});
  return { opening, week };
}
