// 브리핑's 움직인 것 section (DESIGN 2026-12-02 §4 브리핑): the session's five largest events as rows — what happened,
// one number, one cause phrase and the link to the screen that owns it. The companies' own events come first (why-rows.js,
// the rows 오늘's 왜 block prints shorter), then the ledger's group and price stories (day-account.js) by materiality.
// The rest of the ledger — the smaller stories, the cause verdicts, the leaders' events by theme and the after-report
// moves — is the section's raw table (#briefing-day-more).
import { refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { coalescedRepaint } from '../behaviors/coalesced-repaint.js';
import { buildDayAccount } from '../../domain/briefing/day-account.js';
import { fomcStatementUrl } from '../../domain/briefing/schedule.js';
import { oneSessionDay } from '../../domain/market/day/one-session.js';
import { whyRows } from '../../domain/market/day/why-rows.js';
import { directionOf, changeText } from '../../domain/shared/number.js';
import { say } from '../../domain/shared/claim.js';
import { el } from './dom.js';
import { faceUnits } from '../../domain/content/face-terms.js';
import { repeatsPageClose } from './section-frame.js';
import { causeRow } from './cause-board.js';
import { leaderEventsNode } from './leader-events.js';
import { dayCause, CAUSE_WORDS, NO_EVENT_REASONS } from '../../domain/market/day/day-cause.js';
import { BRIEFING_REPORT_WORDS as W } from '../../domain/content/briefing-report-words.js';
import { EVENT_BRIEFS, MARKET_DAY, INDEX_LONGRUN, EARNINGS_CALENDAR } from '../../data/artifact-registry.js';
import { reasonText, reportTopic } from '../../domain/news/reason-text.js';
import { headlineOriginal } from '../../domain/news/news-events.js';

/** The rows 움직인 것 shows. */
export const MOVED_ROWS = 5;
const MORE_ON_FACE = 3;

function fold(doc, summary, children, className = 'sx-disclosure briefing-day-fold') {
  const node = el(doc, 'details', null, className);
  node.append(el(doc, 'summary', summary), ...children);
  return node;
}

const firstSentence = (text) => String(text || '').split(/(?<=[다.])\s+/)[0] || '';
// The screen a ledger story belongs to: a theme's to 테마와 섹터, a price's to 금리와 환율 (rates and the dollar) or
// 매크로, a company's to its 종목 screen.
function storyRoute(story) {
  if (story.kind === 'group-move') return { page: 'themes' };
  // A price story's id is story:price:<asset>:<date>; the 10-year, the dollar index and the usd/krw pairs are 금리와 환율's.
  if (story.kind === 'price') return { page: String(story.id).split(':').some((part) => /^(?:tnx|dxy|usd[a-z]*|[a-z]*krw)$/i.test(part)) ? 'fxbond' : 'macro' };
  const sym = String(story.id).match(/^story:(?:stock|brief:earnings)[:-]([A-Z0-9.]+)/)?.[1];
  return sym ? { ticker: sym } : {};
}

/**
 * A row's cause line when a report is the reason: the ledger's cause word, unless the row's own words already say it, and
 * the report itself. With the original's address the headline is the link to it (the outlet is never printed beside the
 * number); without one, a link to 뉴스 with the headline as its hover.
 * { text, news: true, title, url } or null without a report that names its subject (a kind-only title such as "관련 보도"
 * is none: reason-text.js).
 */
export function companyCause(day, cause, what = '') {
  const korean = /[가-힣]/.test(cause?.title || '') ? reasonText(cause.title) : '';
  const title = korean || (cause?.link ? headlineOriginal(day, cause.link) : '') || '';
  if (!title) return null;
  const word = reasonText(cause.word || '');
  const url = /^https?:\/\//.test(String(cause?.link || '')) ? cause.link : null;
  return { text: word && !String(what || '').includes(word) ? `${word} 보도` : '', news: true, title, url };
}

/**
 * The five rows: { key, name, what, figure: {text, dir}|null, cause: {text, link?}|null, action: {page|ticker} }, in the
 * ledger's order (materiality): the 왜 rows (whyRows — companies, the session's ranked reports, a 24-hour asset's live
 * move), then the account's stories those rows do not already tell (a rate, a theme).
 */
export function movedRows(day, account, { briefs = null, calendar = null, limit = MOVED_ROWS, nowMs = Date.now() } = {}) {
  const why = whyRows(day, { limit, briefs, calendar });
  const companies = why.map((row) => ({
    key: row.sym ? `company:${row.sym}` : `asset:${row.asset}`, materiality: row.materiality, name: row.label, what: reasonText(row.what.text), moreText: row.moreText, others: row.others,
    after: row.after?.text || '', figure: row.move ? { text: say('{m}', { m: row.move }).text, dir: directionOf(row.change, 1) } : null,
    cause: companyCause(day, row.cause, row.what.text),
    action: row.listed === false ? {} : row.sym ? { ticker: row.sym } : { page: row.page, view: row.view } }));
  const told = new Set(why.flatMap((row) => row.ids || []).map((id) => `story:${id}`));
  const names = companies.map((row) => row.what).join(' ');
  const stories = (account?.stories || []).filter((story) => !told.has(story.id) && !(story.kind === 'event' && names.includes(story.title))).map((story) => {
    const first = story.claims?.[0];
    const figure = first ? say('{c}', { c: first }).text : '';
    const why = story.report ? '' : story.why[0] || firstSentence(story.line).split(', ')[0].replace(/[.]$/, ''); // one clause: the raw table has the rest
    // A price story with no reason of its own restates its figure as the cause ("금리 상승 +3bp" over "12/2 종가 미국 10년
    // 금리 +3bp"): no second line then.
    const restates = !story.report && !story.why[0] && !!figure && why.includes(figure);
    return { key: story.id, materiality: story.materiality, name: story.title, what: '',
      figure: figure && !story.title.includes(figure) ? { text: figure, dir: story.direction > 0 ? 'up' : story.direction < 0 ? 'down' : 'flat' } : null,
      cause: story.report ? companyCause(day, { title: story.report.title, word: story.report.word, link: story.report.link }, story.title)
        : reasonText(why) && why !== figure && !restates ? { text: why, link: null } : null, action: storyRoute(story) };
  });
  // The statement is collected on a faster schedule than the day ledger.
  const session = day?.sessions?.us;
  const fomc = session && briefs?.briefs?.find((brief) => brief?.kind === 'fomc' && brief.eventDate === session
    && Date.parse(brief.publishedAt) <= nowMs && brief.source?.kind === 'T1_OFFICIAL'
    && brief.source.url === fomcStatementUrl(brief.eventDate));
  const decision = fomc ? [{ key: fomc.id, name: 'FOMC 금리 결정', what: fomc.status === 'pending' ? '' : fomc.headline,
    cause: { text: '연준 공식 성명', link: fomc.source.url }, action: {} }] : [];
  return [...decision, ...[...companies, ...stories].sort((a, b) => b.materiality - a.materiality)].slice(0, limit);
}

function movedItem(doc, row) {
  const li = el(doc, 'li', null, 'br-moved__row');
  li.dataset.story = row.key;
  // A row with no screen of its own (an unlisted lab) is a plain name, not a disabled grey button.
  const name = el(doc, row.action.ticker || row.action.page ? 'button' : 'span', row.name, 'br-moved__name');
  if (row.action.ticker) { name.type = 'button'; name.dataset.action = 'showTicker'; name.dataset.arg = row.action.ticker; name.title = `${row.name}(${row.action.ticker}) 종목 화면`; }
  else if (row.action.page) { name.type = 'button'; name.dataset.action = 'showPage'; name.dataset.arg = row.action.page; if (row.action.view) name.dataset.view = row.action.view; }
  li.append(name);
  if (row.what) li.append(el(doc, 'span', row.what, 'br-moved__what'));
  if (row.moreText && row.action.ticker) {
    const more = el(doc, 'button', row.moreText, 'br-moved__more');
    more.type = 'button'; more.dataset.action = 'showTicker'; more.dataset.arg = row.action.ticker; more.title = row.others.join(', ');
    li.append(more);
  }
  if (row.figure) li.append(el(doc, 'b', faceUnits(row.figure.text), `br-moved__figure is-${row.figure.dir || 'flat'}`));
  // A report after the session's close: its own line and reaction, never the reason for the move (why-rows.js).
  if (row.after) li.append(el(doc, 'p', row.after, 'br-moved__after'));
  if (row.cause) {
    const cause = el(doc, 'p', null, 'br-moved__cause');
    if (row.cause.text) cause.append(doc.createTextNode(row.cause.news ? `${row.cause.text} ` : row.cause.text));
    if (row.cause.news && row.cause.url) {
      const a = el(doc, 'a', row.what || row.cause.text ? '기사 원문' : reportTopic(row.cause.title), 'br-moved__source');
      a.title = row.cause.title;
      a.setAttribute('aria-label', row.name + ' · ' + row.cause.title);
      a.href = row.cause.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      cause.append(a);
    } else if (row.cause.news) {
      const go = el(doc, 'button', '기사 → 뉴스', 'br-moved__news');
      go.type = 'button'; go.dataset.action = 'showPage'; go.dataset.arg = 'market-news'; go.dataset.view = 'main'; go.title = row.cause.title;
      cause.append(go);
    } else if (row.cause.link && /^https?:\/\//.test(row.cause.link)) {
      const a = el(doc, 'a', row.cause.text);
      a.href = row.cause.link; a.target = '_blank'; a.rel = 'noopener noreferrer';
      cause.replaceChildren(a);
    }
    li.append(cause);
  }
  return li;
}

export function renderBriefingDay({ documentRef: doc, root }) {
  const section = doc?.getElementById('briefing-day');
  if (!section) return;
  const day = root?.[MARKET_DAY.key] || null;
  // Every render joins the three loads still pending; their arrivals fold into one repaint per tick.
  const again = coalescedRepaint(section, 'briefing-day', () => renderBriefingDay({ documentRef: doc, root }));
  if (root && !day) refreshSharedArtifact(root, MARKET_DAY).then(({ changed }) => { if (changed) again(); }).catch(() => {});
  // The event briefs tell which big moves were a company's own report (TEAM 11/6); they arrive on their own.
  const briefs = root?.[EVENT_BRIEFS.key] || null;
  if (root && !briefs) refreshSharedArtifact(root, EVENT_BRIEFS).then(({ changed }) => { if (changed) again(); }).catch(() => {});
  // The closes and the long-run tables rank the leading index's move in the opening line (day-account rankSaid).
  const longrun = root?.[INDEX_LONGRUN.key] || null;
  if (root && !longrun) refreshSharedArtifact(root, INDEX_LONGRUN).then(({ changed }) => { if (changed) again(); }).catch(() => {});
  const sessionDay = oneSessionDay(day, root?._aioHistory);
  const account = buildDayAccount(sessionDay, { briefs, history: root?._aioHistory || null, longrun, nowMs: Date.now() }); // v59.70 (re-review 7·8)
  section.hidden = !account.available;
  if (!account.available) return;
  const key = `${day.generatedAt}|${briefs?.generatedAt || ''}|${longrun?.generatedAt || ''}|${root?._aioHistory?.at?.(-1)?.date || ''}`;
  if (section.dataset.renderKey === key) return;
  section.dataset.renderKey = key;
  // the section carries its own session — the same label 오늘's 오늘의 핵심 prints (buildDayAccount
  // asOf) — since the kicker names the index close, which can be a session later than these movers.
  const title = doc.getElementById('briefing-day-title');
  let chip = section.querySelector('.br-section__note');
  // One date per page: the chip speaks only when the movers are on another session than the topbar's close.
  if (account.asOf && title && !repeatsPageClose(account.asOf)) {
    if (!chip) { chip = el(doc, 'span', null, 'br-section__note'); title.after(chip); }
    chip.textContent = account.asOf;
  } else chip?.remove();
  const rows = movedRows(sessionDay || day, account, { briefs, calendar: root?.[EARNINGS_CALENDAR.key] || null });
  doc.getElementById('briefing-day-stories')?.replaceChildren(...rows.map((row) => movedItem(doc, row)));
  const shown = new Set(rows.map((row) => row.key));
  const folds = [];
  // The cause verdicts the stories do not already show: each release with the yields, a theme that was one sub-theme's
  // move, and the headlines held or excluded as causes (with why). A question, explainer, view or buy case tells no
  // event of its own and is no verdict to print (day-cause.js NO_EVENT_REASONS; 12/1 "마이크로소프트 주식을 지금부터 매수해야 하는 이유").
  const causes = dayCause(sessionDay).candidates.filter((row) => row.kind === 'release' || row.reason === 'part-only'
    || (row.kind === 'headline' && row.result !== 'attributed' && row.title && !NO_EVENT_REASONS.includes(row.reason)));
  if (causes.length) {
    const list = el(doc, 'ul', null, 'br-day__more-list');
    list.append(...causes.map((row) => causeRow(doc, row)));
    folds.push(el(doc, 'h3', CAUSE_WORDS.label, 'br-day__more-title'), list);
  }
  const nameOf = (row) => (String(row.label || '').includes('(') ? `${row.label} ${row.sym}` : `${row.label}(${row.sym})`);
  // Analysis, so on the face: the largest few of the smaller stories (account.more is in materiality order), then the
  // large moves no report or price explains, told as moves. The ledger's bookkeeping ("이유가
  // 확인되지 않은 큰 움직임 N건", how many facts it read) is not drawn.
  // The leaders' own events (company-events.js), grouped by theme, on the face.
  const leaders = leaderEventsNode(doc, sessionDay || day, { grouped: true, limit: 12, perCompany: true, className: 'br-day__leaders', title: '기업별 주요 소식과 종가 등락' });
  if (leaders) folds.push(leaders);
  // The stories the five rows left out lead the raw table.
  const others = [...account.stories.filter((story) => !shown.has(story.id)).map((story) => `${story.title}: ${[story.line, ...story.why].filter(Boolean).join(' ')}`),
    ...account.more.slice(0, MORE_ON_FACE).map((story) => `${story.title}: ${[story.line, ...story.why].filter(Boolean).join(' ')}`),
    ...account.unexplained.map((row) => `${nameOf(row)} ${changeText(row.change)}${row.rvol != null ? `, 거래량 ${row.rvol.toFixed(1)}배` : ''}`)];
  if (others.length) {
    const list = el(doc, 'ul', null, 'br-day__more-list');
    for (const text of others) list.append(el(doc, 'li', text));
    folds.push(el(doc, 'h3', W.sections.more, 'br-day__more-title'), list);
  }
  if (account.reported.length) {
    const list = el(doc, 'ul', null, 'br-day__more-list');
    for (const row of account.reported) list.append(el(doc, 'li', `${nameOf(row)} ${changeText(row.change)}${row.headline ? `, ${row.headline}` : ''}`));
    folds.push(fold(doc, `실적 발표 뒤 움직임 ${account.reported.length}건`, [list]));
  }
  doc.getElementById('briefing-day-folds')?.replaceChildren(...folds);
  const more = doc.getElementById('briefing-day-more');
  if (more) more.hidden = !folds.length;
}
