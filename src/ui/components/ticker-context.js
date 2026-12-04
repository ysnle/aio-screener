// 종목 개요의 위 네 블록 (DESIGN §4 종목: 1 가격과 오늘 이유 → 2 이번 실적 → 3 다음 실적 → 4 회사 소식).
//   머리 (`host`, under the price): one sentence of the last session's move against its primary theme's median and its own
//     market's index (stock-session-tie.js; the two compared values sit beside it as figures, not in the sentence), the cause:
//     the company's report when it follows or explains that session (stock-report-tie.js reportCause; after the session it
//     leads), else the cause the day ledger attributed (day-cause.js moverCauses), else the report about the move
//     (company-move.js), else no line; the themes that list the stock and the page's actions.
//   블록 (`nowHost`): 이번 실적 — the report's meaning in words and its figure table (stock-report-tie.js stockReportMeaning,
//     earnings-summary.js, the node 재무 공시 and 브리핑 print), or the report evening's awaiting wording (earnings-schedule.js);
//     다음 실적 — the next report's moment in the one wording with its D-n and the estimate revisions as figures
//     (stock-earnings-tie.js parts), folded into one muted line of 이번 실적 when there is no date;
//     회사 소식 — the company's events of the last five sessions (company-events.js through leader-events.js).
// Nothing is drawn for a part without data.
import { el } from './dom.js';
import { safeUrl } from './move-news.js';
import { companyMoveHeadline, headlineText, sessionReports } from '../../state/selectors/company-move.js';
import { stockThemes, themeCatalogFor } from '../../domain/entity/primary-theme.js';
import { relationStem, reboundSaid, stockSessionTie } from '../../domain/entity/stock-session-tie.js';
import { openThemeDetail } from '../navigation/theme-detail.js';
import { themeMarketOf } from '../../domain/scenarios/theme-stage.js';
import { latestMarketInterpretation } from '../../data/selectors/interpretation.js';
import { loadCompletedDailyBars } from '../../data/daily-chart-bars.js';
import { readMarketOpening } from './market-story.js';
import { stockEarningsTie } from '../../domain/entity/stock-earnings-tie.js';
import { requestConsensusEstimates, consensusRowFor } from '../../data/consensus-estimates.js';
import { refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { EARNINGS_CALENDAR, EVENT_BRIEFS, MARKET_DAY } from '../../data/artifact-registry.js';
import { latestReportFor, reportCause, reportDayFor, stockReportMeaning, stockReportTie } from '../../domain/entity/stock-report-tie.js';
import { koreanFaceTitle } from '../../domain/news/untranslated-title.js';
import { earningsSummary, filledBrief } from '../../domain/briefing/earnings-summary.js';
import { awaitingText, earningsMoment, reportDueFor } from '../../domain/fundamental/earnings-schedule.js';
import { eventLogSince } from '../../domain/market/day/company-events.js';
import { moverCauses } from '../../domain/market/day/day-cause.js';
import { whyRows } from '../../domain/market/day/why-rows.js';
import { dateInTimezone } from '../../domain/market/session/market-calendar.js';
import { themeMedianName } from '../../domain/content/display-names.js';
import { withAndParticle } from '../../domain/content/korean-particle.js';
import { claim, say } from '../../domain/shared/claim.js';
import { signedText } from '../../domain/shared/number.js';
import { summaryNode } from './event-briefs.js';
import { leaderEventsNode } from './leader-events.js';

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
const mdOf = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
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

// ── 1 오늘 이유 ─────────────────────────────────────────────────────────────────────────────────────────────────────
function todayNodes(doc, root, store, { sym, name, row, catalog, themeId, rows, repaint }) {
  const session = String(row?.factorSessionDate || '').slice(0, 10);
  const move = Number(row?.ret1d);
  if (!sym || !session || !Number.isFinite(move)) return [];
  const history = latestMarketInterpretation(root)?.inputs?.history || root?._aioHistory || [];
  const rebound = Array.isArray(history) && history.length ? readMarketOpening(root, null)?.rebound : null;
  const low = rebound && rebound.state !== 'failed' ? rebound.low : null;
  const tie = Array.isArray(history) && history.length ? stockSessionTie({ symbol: sym, row, themes: catalog, themeId, rows, history, low, bars: low ? heldBars(root, sym, repaint) : null }) : null;
  const theme = tie?.parts?.theme || null, index = tie?.parts?.index || null;
  // The sentence carries the stock's move only; the theme median and the index are named, their values are the figures.
  const m = claim({ subject: `stock:${sym}`, measure: 'change1d', asOf: session, figures: [{ value: move, unit: 'pct', basis: 'change1d', label: sym }] });
  // '와/과' by the name's last sound ("나스닥 100과 달리", "…(38종목 중앙값)과 달리").
  const vs = (label, change) => { const stem = relationStem(move, change); return stem.startsWith('와') ? `${withAndParticle(label)}${stem.slice(1)}` : `${label}${stem}`; };
  const themeName = theme ? themeMedianName(theme.label, theme.count) : '';
  // One relation to both reads once ("…테마와 나스닥 100보다 더 내렸습니다"), not "더 내렸고 … 더 내렸습니다".
  const same = theme && index && relationStem(move, theme.change) === relationStem(move, index.change);
  const others = same ? [vs(`${withAndParticle(themeName)} ${index.label}`, index.change)]
    : [theme ? vs(themeName, theme.change) : null, index ? vs(index.label, index.change) : null].filter(Boolean);
  const head = others.length ? say(`{d} {m}, ${others.join('고 ')}습니다.`, { d: mdOf(session), m }) : say('{d} {m}', { d: mdOf(session), m });
  // The cause (DESIGN §1.6: a missing cause is no line, never "원인 보도 없음"): the company's report when it follows or
  // explains this session (stock-report-tie.js reportCause), else the ledger's attributed headline, else the report about
  // the move. A report after the session is what happened since, so it leads and the session's sentence follows it.
  const ledger = root?.[MARKET_DAY.key] || null;
  const report = reportCause(latestReportFor(root?.[EVENT_BRIEFS.key] || null, sym), session, { calendar: root?.[EARNINGS_CALENDAR.key] || null, afterHours: root?._aioAfterHours || null });
  const lead = el(doc, 'p', report?.after ? report.text : head.text, 'ticker-context__today');
  lead.dataset.headline = '';
  let cause = null;
  if (report?.after) cause = el(doc, 'p', head.text, 'ticker-context__cause');
  else if (report) cause = el(doc, 'p', report.text, 'ticker-context__cause');
  else {
    const attributed = ledger ? moverCauses(ledger, session).get(sym) || null : null;
    const hit = attributed ? null : companyMoveHeadline(root, store, { symbol: sym, name, move, session });
    if (attributed) cause = el(doc, 'p', attributed.said.text, 'ticker-context__cause');
    // A translated headline is the reason with its link. An English one (NVDA) is hidden, and the
    // reason is the ledger's company event of this session in the words 오늘 prints (why-rows.js: "의회 청문회·AI 칩
    // 규제·조사") with the way to its reports; with neither, the ledger's event unit for the headline (koreanFaceTitle).
    const raw = hit ? headlineText(root, hit) : '';
    const why = attributed || /[가-힣]/.test(raw) || ledger?.sessions?.us !== session ? null
      : whyRows(ledger, { limit: 99, briefs: root?.[EVENT_BRIEFS.key] || null, calendar: root?.[EARNINGS_CALENDAR.key] || null }).find((entry) => entry.sym === sym && entry.what?.text) || null;
    const said = hit && !why ? koreanFaceTitle(raw, { day: ledger, item: hit.row, issuers: [sym] }) : '';
    if (why) {
      cause = el(doc, 'p', `${why.what.text} `, 'ticker-context__cause');
      if (typeof root?.showPage === 'function') cause.append(link(doc, '뉴스에서 보기', () => root.showPage('market-news'), 'market-news'));
    } else if (!attributed && /[가-힣]/.test(said)) {
      cause = el(doc, 'p', null, 'ticker-context__cause');
      const href = safeUrl(hit.kind === 'telegram' ? hit.row?.url : hit.row?.link || hit.row?.url);
      const title = el(doc, href ? 'a' : 'span', said);
      if (href) { title.href = href; title.target = '_blank'; title.rel = 'noopener noreferrer'; }
      title.title = hit.kind === 'telegram' ? '텔레그램 공개 채널, 앱이 확인한 사실이 아닙니다' : [hit.row?.source, hit.row?.title].filter(Boolean).join(', ');
      cause.append(title);
    }
  }
  const figs = figures(doc, [
    theme ? { label: themeMedianName(theme.label, theme.count), value: signedText(theme.change, 1, '%'), tone: tone(theme.change) } : null,
    index ? { label: index.label, value: signedText(index.change, 1, '%'), tone: tone(index.change) } : null]);
  const back = tie?.parts?.rebound ? reboundSaid(tie.parts.rebound, sym) : null;
  return [lead, cause, figs, back?.text ? el(doc, 'p', back.text, 'ticker-context__tie') : null].filter(Boolean);
}

// ── 2 이번 실적 ─────────────────────────────────────────────────────────────────────────────────────────────────────
function resultBlock(doc, root, store, { sym, name, due, session, openFundamental }) {
  const brief = latestReportFor(root?.[EVENT_BRIEFS.key] || null, sym);
  const afterHours = root?._aioAfterHours || null;
  const line = stockReportTie(brief, { afterHours });
  const go = typeof openFundamental === 'function' ? link(doc, '실적 전체와 가이던스, 재무 공시에서 보기 →', openFundamental, 'fundamental') : null;
  if (line) {
    const calendar = root?.[EARNINGS_CALENDAR.key] || null;
    const summary = brief?.kind === 'earnings' ? earningsSummary(filledBrief(brief, calendar), { afterHours, calendar, reports: { ...sessionReports(root, store), name } }) : null;
    // The sentence says what the report meant in words; the percentages are the table's. The reaction is said once: by
    // 종목 머리 while the report is the session's reason, else by the table's gap line, else here.
    const inHead = !!reportCause(brief, session, { calendar, afterHours });
    const table = summary ? summaryNode(doc, summary, { besideCells: true, reactionShown: inHead }) : null;
    if (table) table.classList.add('ticker-context__summary');
    const inTable = table ? (summary?.rows || []).filter((row) => row.est?.text).map((row) => row.metric) : [];
    const meaning = stockReportMeaning(filledBrief(brief, calendar), { afterHours, withReaction: !inHead && !summary?.gap, inTable }) || line;
    return section(doc, 'result', '이번 실적', el(doc, 'p', meaning.text, 'co-lead'), table, go);
  }
  if (due?.kind === 'awaiting') return section(doc, 'result', '이번 실적', el(doc, 'p', `실적 ${awaitingText(due)}.`, 'co-lead'), go);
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
    const today = dateInTimezone(Date.now(), 'Asia/Seoul');
    const days = today ? Math.round((Date.parse(`${moment.day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000) : null;
    const dn = days === 0 ? '오늘' : Number.isFinite(days) && days > 0 ? `D-${days}` : null;
    lead = el(doc, 'p', `다음 실적 ${moment.text}${dn ? `, ${dn}` : ''}.`, 'co-lead');
  }
  const parts = tie?.parts || {};
  if (!lead && result) {
    const note = ['다음 실적 날짜 미발표.', parts.pre?.text].filter(Boolean).join(' ');
    const go = result.querySelector(':scope > .co-link');
    result.insertBefore(el(doc, 'p', note, 'co-muted'), go || null);
    return null;
  }
  const cells = figures(doc, [
    parts.revisions?.text ? { label: '추정치 수정', value: parts.revisions.text } : null,
    parts.growth?.text ? { label: '이익 예상', value: parts.growth.text } : null]);
  const said = [parts.pre, parts.meaning].filter((part) => part?.text).map((part) => el(doc, 'p', part.text, 'co-text'));
  if (!lead && !cells && !said.length) return null;
  const go = typeof root?.showPage === 'function' ? link(doc, '이번 주와 다음 실적 일정, 브리핑에서 보기 →', () => root.showPage('briefing'), 'briefing') : null;
  if (!lead) return section(doc, 'next', '이익 전망', cells, ...said, el(doc, 'p', '다음 실적 날짜 미발표.', 'co-muted'), go);
  return section(doc, 'next', '다음 실적', lead, cells, ...said, go);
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
  const nodes = sym ? todayNodes(doc, root, store, { sym, name, row, catalog, themeId: themes[0]?.id || null, rows, repaint }) : [];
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
  const key = `${sym}|${nodes.map((node) => node.textContent).join('|')}`;
  if (host.dataset.renderKey !== key) {
    host.dataset.renderKey = key;
    host.replaceChildren(...nodes);
    host.hidden = !nodes.length;
  }
  if (!nowHost) return;
  const blocks = [];
  if (sym) {
    loadOnce(root, EVENT_BRIEFS, repaint);
    const us = themeMarketOf(sym) !== 'KR';
    if (us) { requestConsensusEstimates(root, repaint); loadOnce(root, EARNINGS_CALENDAR, repaint); }
    const reportDay = reportDayFor(root?.[EVENT_BRIEFS.key] || null, consensusRowFor(root, sym), sym);
    const due = us ? reportDueFor(root?.[EARNINGS_CALENDAR.key] || null, sym, { reportDay }) : null;
    const result = resultBlock(doc, root, store, { sym, name, due, session: String(row?.factorSessionDate || '').slice(0, 10), openFundamental });
    blocks.push(result, us ? nextBlock(doc, root, { sym, row, due, reportDay, result }) : null, newsBlock(doc, root, { sym, repaint }));
  }
  const shown = blocks.filter(Boolean);
  const nowKey = `${sym}|${shown.map((node) => node.textContent).join('|')}`;
  if (nowHost.dataset.renderKey === nowKey) return;
  nowHost.dataset.renderKey = nowKey;
  nowHost.replaceChildren(...shown);
  nowHost.hidden = !shown.length;
}
