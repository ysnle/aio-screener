// 종목 개요의 위 네 블록 (DESIGN §4 종목: 1 가격과 오늘 이유 → 2 이번 실적 → 3 다음 실적 → 4 회사 소식).
//   머리 (`host`, under the price): the three clauses of stock-read-lead.js — what happened and why, what the report
//     meant, what to check next — with the theme median and the index as figures; the themes that list the stock and the
//     page's actions. The page only resolves the headlines it holds (company-move.js) and hands them in.
//   블록 (`nowHost`): 이번 실적 — the report's figure table (earnings-summary.js, the node 재무 공시 and 브리핑 print), or the
//     report evening's awaiting wording (earnings-schedule.js); 다음 실적 — the next report's moment in the one wording
//     with its D-n and the estimate revisions as figures (stock-earnings-tie.js parts), folded into one muted line of
//     이번 실적 when there is no date; 회사 소식 — the company's events of the last five sessions (leader-events.js).
// Nothing is drawn for a part without data.
import { el } from './dom.js';
import { safeUrl } from './move-news.js';
import { companyMoveHeadline, headlineText, sessionReports } from '../../state/selectors/company-move.js';
import { stockThemes, themeCatalogFor } from '../../domain/entity/primary-theme.js';
import { reboundSaid, stockSessionTie } from '../../domain/entity/stock-session-tie.js';
import { reportOf, stockReadLead } from '../../domain/entity/stock-read-lead.js';
import { openThemeDetail } from '../navigation/theme-detail.js';
import { themeMarketOf } from '../../domain/scenarios/theme-stage.js';
import { latestMarketInterpretation } from '../../data/selectors/interpretation.js';
import { loadCompletedDailyBars } from '../../data/daily-chart-bars.js';
import { readMarketOpening } from './market-story.js';
import { stockEarningsTie } from '../../domain/entity/stock-earnings-tie.js';
import { requestConsensusEstimates, consensusRowFor } from '../../data/consensus-estimates.js';
import { refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { EARNINGS_CALENDAR, EVENT_BRIEFS, MARKET_DAY } from '../../data/artifact-registry.js';
import { latestReportFor, reactionMove, reportDayFor, resultGap, stockReportTie, stockReportMeaning } from '../../domain/entity/stock-report-tie.js';
import { reportCashSaid } from '../../domain/fundamental/verdicts.js';
import { sayJoin, NOTHING } from '../../domain/shared/claim.js';
import { koreanFaceTitle } from '../../domain/news/untranslated-title.js';
import { earningsSummary, filledBrief } from '../../domain/briefing/earnings-summary.js';
import { countdownText, earningsMoment, reportDueFor } from '../../domain/fundamental/earnings-schedule.js';
import { eventLogSince } from '../../domain/market/day/company-events.js';
import { themeMedianName } from '../../domain/content/display-names.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { signedText } from '../../domain/shared/number.js';
import { summaryNode } from './event-briefs.js';
import { leaderEventsNode } from './leader-events.js';
import { stockLensContext } from '../../data/selectors/stock-lens.js';
import { peerValuationMeaning } from '../../domain/fundamental/stock-lens.js';

// The completed bars of the symbols the tie read, so a repaint finds them without a second request.
const barsHeld = new Map(); // symbol → bars | null while loading
const BARS_HELD_MAX = 4;
function heldBars(root, sym, repaint) {
  if (barsHeld.has(sym)) return barsHeld.get(sym);
  barsHeld.set(sym, null);
  while (barsHeld.size > BARS_HELD_MAX) barsHeld.delete(barsHeld.keys().next().value);
  loadCompletedDailyBars(root, sym).catch(() => ({ bars: [] })).then(({ bars }) => {
    if (!Array.isArray(bars) || !bars.length) { barsHeld.delete(sym); return; }
    barsHeld.set(sym, bars);
    repaint?.();
  });
  return null;
}

const loadOnce = (root, artifact, repaint) => refreshSharedArtifact(root, artifact).then(({ changed } = {}) => { if (changed) repaint?.(); }).catch(() => {});
function link(doc, text, onClick, route) {
  const go = el(doc, 'button', text, 'flow-next-link co-link');
  go.type = 'button';
  go.dataset.openRoute = route;
  go.addEventListener('click', onClick);
  return go;
}
function section(doc, id, title, ...nodes) {
  const box = el(doc, 'section', null, 'co-section ticker-now__block');
  box.dataset.companySection = id;
  const head = el(doc, 'h2', title, 'co-section__title');
  head.id = `ticker-now-${id}`;
  box.setAttribute('aria-labelledby', head.id);
  box.append(head, ...nodes.filter(Boolean));
  return box;
}
// Figures beside a sentence: one cell per value, label over number (wraps at 390 px).
function figures(doc, cells) {
  const shown = cells.filter((cell) => cell?.value);
  if (!shown.length) return null;
  const box = el(doc, 'dl', null, 'ticker-figs');
  for (const cell of shown) {
    const item = el(doc, 'div', null, 'ticker-figs__cell');
    item.append(el(doc, 'dt', cell.label), el(doc, 'dd', cell.value, cell.tone ? `is-${cell.tone}` : null));
    box.append(item);
  }
  return box;
}
const tone = (value) => (value > 0 ? 'up' : value < 0 ? 'down' : null);

// A source link put on a sentence (the reported reason's article, the matched headline).
function sourced(doc, node, source) {
  const href = safeUrl(source?.href || '');
  if (!href) return node;
  const a = el(doc, 'a', '기사');
  a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer';
  if (source.title) a.title = source.title;
  node.append(doc.createTextNode(' '), a);
  return node;
}

// The page's headlines handed to the lead: the Korean one about the session's move (a channel post is a fact line, never
// its text) and the wire about the report's reaction whose words the reason rule reads (stock-report-tie.js headlineReason).
function pageHeadlines(root, store, { sym, name, move, session, report }) {
  const hit = companyMoveHeadline(root, store, { symbol: sym, name, move, session });
  const raw = hit ? headlineText(root, hit) : '';
  const said = hit ? koreanFaceTitle(raw, { day: root?.[MARKET_DAY.key] || null, item: hit.row, issuers: [sym] }) : '';
  const headline = /[가-힣]/.test(said) ? { text: said, href: hit.kind === 'telegram' ? hit.row?.url : hit.row?.link || hit.row?.url, title: hit.kind === 'telegram' ? '텔레그램 공개 채널, 앱이 확인한 사실이 아닙니다' : [hit.row?.source, hit.row?.title].filter(Boolean).join(', ') } : null;
  const reaction = report?.kind === 'earnings' ? reactionMove(report, root?._aioAfterHours || null) : null;
  const reports = reaction == null ? null : sessionReports(root, store);
  const wire = reports ? reports.match({ symbol: sym, name, move: reaction, aliases: [report.nameKo].filter(Boolean) }, { ...reports, session: report.reaction?.firstDate || String(report.eventDate).slice(0, 10) }) : null;
  return { headline, reportHeadline: wire && wire.kind !== 'telegram' ? { title: `${wire.row?.title || ''} ${wire.row?.titleKo || ''}`.trim(), href: wire.row?.link || wire.row?.url || '' } : null };
}

// ── 1 오늘 이유 ─────────────────────────────────────────────────────────────────────────────────────────────────────
// The head (stock-read-lead.js stockHead: what happened and why, what it means, two sentences), then the session's move
// against its theme and index with those two as figures and the theme's month; 다음 확인 is its own line (`next`), under
// the valuation strip. What the report's numbers were is 이번 실적's lead.
function todayNodes(doc, root, store, { sym, name, row, catalog, themeId, rows, due, repaint }) {
  const session = String(row?.factorSessionDate || '').slice(0, 10);
  const move = Number(row?.ret1d);
  const none = { read: [], next: [] };
  if (!sym || !session || !Number.isFinite(move)) return none;
  const history = latestMarketInterpretation(root)?.inputs?.history || root?._aioHistory || [];
  const rebound = Array.isArray(history) && history.length ? readMarketOpening(root, null)?.rebound : null;
  const low = rebound && rebound.state !== 'failed' ? rebound.low : null;
  const tie = Array.isArray(history) && history.length ? stockSessionTie({ symbol: sym, row, themes: catalog, themeId, rows, history, low, bars: low ? heldBars(root, sym, repaint) : null }) : null;
  const briefs = root?.[EVENT_BRIEFS.key] || null, calendar = root?.[EARNINGS_CALENDAR.key] || null;
  const report = reportOf({ symbol: sym, briefs, calendar });
  let valuation = '';
  try { valuation = peerValuationMeaning(stockLensContext(root, sym)?.strengths); } catch (_) { valuation = ''; }
  // A US listing's next date is the 다음 실적 block's (nextBlock), never repeated in 다음 확인.
  const lead = stockReadLead({ symbol: sym, row, tie, history, briefs, calendar, ledger: root?.[MARKET_DAY.key] || null, afterHours: root?._aioAfterHours || null, due,
    dueShown: due?.kind === 'next' && themeMarketOf(sym) !== 'KR', valuation, ...pageHeadlines(root, store, { sym, name, move, session, report }) });
  if (!lead) return none;
  const cause = lead.cause;
  const head = lead.head?.text ? el(doc, 'p', lead.head.text, 'ticker-context__today') : el(doc, 'p', lead.event.text, 'ticker-context__today');
  head.dataset.headline = '';
  if (lead.head?.stamp) head.title = lead.head.stamp;
  // The reported reason's article sits on the head it is said in.
  if (lead.meaning?.verdict?.text && lead.meaning.link) sourced(doc, head, lead.meaning.link);
  // A matched headline is the reason with its link on the phrase; the ledger event's reports are 뉴스's.
  let why = null;
  if (cause?.kind === 'headline') {
    why = el(doc, 'p', '보도: ', 'ticker-context__cause');
    const href = safeUrl(cause.link?.href || '');
    const a = el(doc, href ? 'a' : 'span', cause.text); if (href) { a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = cause.link?.title || ''; }
    why.append(a);
  }
  // The session against its theme and index, as much of it as the head did not say (all of it when the report led).
  const sessionSaid = !lead.head ? null : !lead.head.hasMove ? lead.session : !lead.head.hasRelation ? lead.head.relation : null;
  const sessionLine = sessionSaid?.text ? el(doc, 'p', sessionSaid.text, 'ticker-context__cause') : null;
  // The ledger event's reports are 뉴스's: the link closes the line under the head.
  let routeLine = null;
  if (cause?.route && typeof root?.showPage === 'function') {
    const go = link(doc, '뉴스에서 보기', () => root.showPage(cause.route), cause.route);
    if (sessionLine) sessionLine.append(doc.createTextNode(' '), go);
    else { routeLine = el(doc, 'p', null, 'ticker-context__cause'); routeLine.append(go); }
  }
  // Without a report table on this page (a calendar report), the result's own sentence stays here.
  const tabled = stockReportTie(latestReportFor(briefs, sym), { afterHours: root?._aioAfterHours || null });
  const result = !tabled && lead.meaning?.result?.text ? el(doc, 'p', lead.meaning.result.text, 'ticker-context__meaning') : null;
  const theme = tie?.parts?.theme || null, index = tie?.parts?.index || null;
  // Both tiles are the session's moves: each names its window (the month sits in the line under them).
  const span = tie?.parts?.session ? `${shortDate(tie.parts.session)} 하루` : '';
  const figs = figures(doc, [
    theme ? { label: themeMedianName(theme.label, theme.count, span), value: signedText(theme.change, 1, '%'), tone: tone(theme.change) } : null,
    index ? { label: span ? `${index.label} ${span}` : index.label, value: signedText(index.change, 1, '%'), tone: tone(index.change) } : null]);
  const back = tie?.parts?.rebound ? reboundSaid(tie.parts.rebound, sym) : null;
  const month = lead.next?.context?.text ? el(doc, 'p', lead.next.context.text, 'ticker-context__tie') : null;
  const check = lead.next?.check?.text ? el(doc, 'p', lead.next.check.text, 'ticker-context__next') : null;
  return { read: [head, why, sessionLine, routeLine, result, figs, month, back?.text ? el(doc, 'p', back.text, 'ticker-context__tie') : null].filter(Boolean), next: [check].filter(Boolean) };
}

// ── 2 이번 실적 ─────────────────────────────────────────────────────────────────────────────────────────────────────
// What the numbers meant in words first (the result, the company's guidance, cash that fell on the year), then the table
// they rest on; the price's answer is the head's (stock-read-lead.js).
function resultBlock(doc, root, store, { sym, name, due, openFundamental }) {
  const brief = latestReportFor(root?.[EVENT_BRIEFS.key] || null, sym);
  const afterHours = root?._aioAfterHours || null;
  const go = typeof openFundamental === 'function' ? link(doc, '실적 전체와 가이던스, 재무 공시에서 보기 →', openFundamental, 'fundamental') : null;
  if (stockReportTie(brief, { afterHours })) {
    const calendar = root?.[EARNINGS_CALENDAR.key] || null;
    const summary = earningsSummary(filledBrief(brief, calendar), { afterHours, calendar, reports: { ...sessionReports(root, store), name } });
    const table = summary ? summaryNode(doc, { ...summary, gap: null }, { resultShown: true, reactionShown: true }) : null;
    if (table) table.classList.add('ticker-context__summary');
    const said = sayJoin([stockReportMeaning(brief, { afterHours, withReaction: false, figures: false }) || NOTHING, reportCashSaid(brief)], ' ');
    const lead = said.text ? el(doc, 'p', said.text, 'co-lead') : null;
    return table ? section(doc, 'result', '이번 실적', lead, table, go) : null;
  }
  // A report out since the session with no figures yet is the head's second sentence (stockHead `awaiting`).
  return null;
}

// ── 3 다음 실적 ─────────────────────────────────────────────────────────────────────────────────────────────────────
// Without a next date the block would be two "not yet" lines ("다음 실적 날짜 미발표." and "이익 전망: …
// 발표 반영 전."); beside 이번 실적 they are one muted line at its end and the block is gone. Alone (no recent report), the
// estimate figures stay as 이익 전망 with the same muted line.
function nextBlock(doc, root, { sym, row, due, reportDay, result = null }) {
  const estimate = consensusRowFor(root, sym);
  const tie = estimate ? stockEarningsTie({ symbol: sym, row, estimate, calendar: root?.[EARNINGS_CALENDAR.key] || null, reportDay }) : null;
  const moment = due?.kind === 'next' ? earningsMoment(due) : null;
  let lead = null;
  if (moment) {
    const dn = countdownText(moment); // the one countdown (earnings-moment.js), as 전망 prints it
    lead = el(doc, 'p', `다음 실적 ${moment.text}${dn ? `, ${dn}` : ''}.`, 'co-lead');
  }
  const parts = tie?.parts || {};
  // No date yet is not face text (DESIGN §6.1-8): beside 이번 실적 the estimate basis is the link's hover.
  if (!lead && result) {
    const go = result.querySelector(':scope > .co-link');
    if (go && parts.pre?.text) go.title = parts.pre.text;
    return null;
  }
  const cells = figures(doc, [
    parts.revisions?.text ? { label: '추정치 수정', value: parts.revisions.text } : null,
    parts.growth?.text ? { label: '이익 예상', value: parts.growth.text } : null]);
  const said = [parts.pre, parts.meaning].filter((part) => part?.text).map((part) => el(doc, 'p', part.text, 'co-text'));
  if (!lead && !cells && !said.length) return null;
  const go = typeof root?.showPage === 'function' ? link(doc, '이번 주와 다음 실적 일정, 브리핑에서 보기 →', () => root.showPage('briefing'), 'briefing') : null;
  if (!lead) return section(doc, 'next', '이익 전망', ...said, cells, go);
  return section(doc, 'next', '다음 실적', lead, ...said, cells, go);
}

// ── 4 회사 소식 ─────────────────────────────────────────────────────────────────────────────────────────────────────
function newsBlock(doc, root, { sym, repaint }) {
  const day = root?.[MARKET_DAY.key] || null;
  if (!day) { loadOnce(root, MARKET_DAY, repaint); return null; }
  const rows = leaderEventsNode(doc, day, { symbol: sym, since: eventLogSince(root?._aioHistory || []) || day.sessions?.us || null, limit: 5, title: '최근 5거래일, 회사 일과 그날 등락', className: 'ticker-context__events' });
  if (!rows) return null;
  return section(doc, 'news', '회사 소식', rows, typeof root?.showPage === 'function' ? link(doc, '뉴스에서 더 보기 →', () => root.showPage('market-news'), 'market-news') : null);
}

/**
 * Paints the head (`host`) and the three blocks (`nowHost`). `repaint`: the page's own repaint, called when an artifact or
 * the bars arrive; `actions`: the page's buttons (관심 종목, AI), shown under the theme links; `openFundamental`: 재무 공시.
 */
export function renderTickerContext(doc, host, { root, store, symbol, name = '', row = null, rows = [], repaint = null, nowHost = null, actions = [], openFundamental = null } = {}) {
  if (!doc || !host) return;
  const sym = String(symbol || '').toUpperCase();
  const catalog = sym ? themeCatalogFor(sym, { themeMap: root?.THEME_MAP, krThemeMap: root?.KR_THEME_MAP, rows }) : [];
  const themes = sym ? stockThemes(catalog, sym).slice(0, 3) : [];
  const us = themeMarketOf(sym) !== 'KR';
  const reportDay = sym ? reportDayFor(root?.[EVENT_BRIEFS.key] || null, consensusRowFor(root, sym), sym) : null;
  const due = sym && us ? reportDueFor(root?.[EARNINGS_CALENDAR.key] || null, sym, { reportDay }) : null;
  const today = sym ? todayNodes(doc, root, store, { sym, name, row, catalog, themeId: themes[0]?.id || null, rows, due, repaint }) : { read: [], next: [] };
  const nodes = today.next;
  const canOpen = typeof (themeMarketOf(sym) === 'KR' ? root?.openKrThemeDetail : root?.showThemeDetail) === 'function';
  if (themes.length && canOpen) {
    const line = el(doc, 'p', null, 'ticker-context__themes');
    line.setAttribute('aria-label', '속한 테마');
    line.setAttribute('role', 'group');
    for (const theme of themes) {
      const go = el(doc, 'button', theme.label, 'flow-next-link ticker-context__theme');
      go.type = 'button';
      go.dataset.themeId = theme.id;
      go.dataset.openRoute = 'themes';
      go.addEventListener('click', () => openThemeDetail(root, theme.id, { symbol: sym }));
      line.append(go);
    }
    nodes.push(line);
  }
  if (actions.length) { const row2 = el(doc, 'div', null, 'co-actions'); row2.append(...actions); nodes.push(row2); }
  // The AI panel's chips read the report state (screen-questions.js): reported within 14 days, and whether the price went
  // against beaten numbers.
  const report = sym ? reportOf({ symbol: sym, briefs: root?.[EVENT_BRIEFS.key] || null, calendar: root?.[EARNINGS_CALENDAR.key] || null }) : null;
  const recent = report && (report.kind === 'calendar' || stockReportTie(report, { afterHours: root?._aioAfterHours || null }));
  if (recent) host.dataset.reportRead = /좋았는데/.test(resultGap(report, { afterHours: root?._aioAfterHours || null }).text || '') ? 'good-down' : 'reported';
  else delete host.dataset.reportRead;
  // The head section's parts (index.html): the reading above the valuation strip (company-analysis.js), 다음 확인, the
  // themes and the actions below it. A host without the parts (an older shell) takes both in order.
  const readHost = host.querySelector(':scope > #ticker-hero-read') || host;
  const nextHost = host.querySelector(':scope > #ticker-hero-next') || host;
  const paint = (target, list, extra = '') => {
    const key = `${sym}|${extra}|${list.map((node) => node.textContent).join('|')}`;
    if (target.dataset.renderKey === key) return;
    target.dataset.renderKey = key;
    target.replaceChildren(...list);
    target.hidden = !list.length;
  };
  if (readHost === nextHost) paint(host, [...today.read, ...nodes]);
  else { paint(readHost, today.read); paint(nextHost, nodes); host.hidden = false; }
  if (!nowHost) return;
  const blocks = [];
  if (sym) {
    loadOnce(root, EVENT_BRIEFS, repaint);
    if (us) { requestConsensusEstimates(root, repaint); loadOnce(root, EARNINGS_CALENDAR, repaint); }
    const result = resultBlock(doc, root, store, { sym, name, due, openFundamental });
    blocks.push(result, us ? nextBlock(doc, root, { sym, row, due, reportDay, result }) : null, newsBlock(doc, root, { sym, repaint }));
  }
  const shown = blocks.filter(Boolean);
  const nowKey = `${sym}|${shown.map((node) => node.textContent).join('|')}`;
  if (nowHost.dataset.renderKey === nowKey) return;
  nowHost.dataset.renderKey = nowKey;
  nowHost.replaceChildren(...shown);
  nowHost.hidden = !shown.length;
}
