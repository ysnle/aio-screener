// The event briefs (public-data/event-briefs.json, .github/workflows/event-briefs.yml) on
// 오늘 — a short '주요 발표 요약' block of the last three days — and on the 종목 page under the company summary. The face shows
// the headline and the reported figures (with the provider estimate where one exists); the fold holds segments,
// guidance, the call or press-conference points with their basis, what to watch next, and the source.
// v59.44 (owner 2026-10-29, news by weight): 오늘 leads with the releases that move the whole market — a monthly macro
// release of the last two days, the FOMC, the core movers — as full cards; other notable reports are one line each
// (name, the price after the report, headline) under '그 밖의 실적'; everything else of the last 30 days sits in a fold.
import { fillOnOpen } from './lazy-fold.js';
import { releaseZones } from '../../domain/macro/release-zones.js';
import { componentText, releaseWhen } from '../../domain/macro/release-reading.js';
import { releaseZoneBar, releaseReading } from './release-zone-bar.js';
import { reactionRead, ZERO_AMOUNT } from '../../domain/briefing/earnings-cells.js';
import { el } from './dom.js';
import { kindFold, rawTable } from './indicator-face.js';
import { directionOf } from '../../domain/shared/number.js';
import { frameHead, markFrame } from './section-frame.js';
import { homeBriefTiers, latestBriefFor, reactionText, reportReaction, BRIEF_BASIS_WORDS, CALL_SEARCH_MAX_ATTEMPTS, MOVER_BY_SYMBOL, withoutNoAnswerPoints, figureSurprise, estimateSeenBeforeReport, koreanReleaseText, watchItem, provisionalWaiting, releaseSession } from '../../domain/briefing/event-briefs.js';
import { refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { SCALE_PENDING_NOTE, hasWithheldRows } from '../../domain/briefing/brief-figures.js';
import { eventAftermath, beatButFell, releasesHeadSaid } from '../../domain/briefing/event-aftermath.js';
import { signedBar, signedScale } from './signed-bar.js';
import { EVENT_BRIEFS, EARNINGS_CALENDAR, MARKET_DAY } from '../../data/artifact-registry.js';
import { koreanFaceTitle } from '../../domain/news/untranslated-title.js';
import { EVENT_WORDS } from '../../domain/market/day/company-events.js';
import { earningsSummary, filledBrief } from '../../domain/briefing/earnings-summary.js';
import { say } from '../../domain/shared/claim.js';
import { metricFaceName } from '../../domain/content/display-names.js';
import { safeExternalHref } from '../knowledge/safe-external-link.js';
import { WATCH_NAME } from '../../domain/content/display-names.js';
import { headlineText, sessionReports, symbolNames } from '../../state/selectors/company-move.js';

// The reports a page holds for a brief's gap line (earnings-summary.js reactionGap): the news store when the caller has it.
const reportsFor = (root, store, symbol) => ({ ...sessionReports(root, store), name: symbolNames(root)[symbol] || '' });

const LEADER_CARDS = 4;
const LEADER_CARD_MS = 2 * 86400000; // a leader's report is a card for two days after it was published
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
function whenText(brief) {
  const ms = Date.parse(brief.publishedAt || '');
  if (!Number.isFinite(ms)) return brief.eventDate || '';
  const d = new Date(ms + 9 * 3600000);
  const day = `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WEEKDAYS[d.getUTCDay()]})`;
  if (brief.publishedDateOnly) return `${day} 공시`;
  // The calendar's session side placed the release (fetch-event-briefs announcementOf): its clock is a filter clock, not
  // the announced minute, so the side is said with the New York date. An SEC acceptance time is the filing's minute.
  if (brief.publishedBasis === 'calendar-session') {
    const session = releaseSession(brief.publishedAt);
    const et = new Date(`${session.releaseDate}T12:00:00Z`);
    const side = session.afterClose ? '미국 장 마감 후 발표' : '미국 장 시작 전 발표';
    return `${et.getUTCMonth() + 1}/${et.getUTCDate()}(${WEEKDAYS[et.getUTCDay()]}) ${side}`;
  }
  const clock = `${day} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} KST`;
  return brief.publishedBasis === 'sec-acceptance' ? `${clock} 공시` : clock;
}

const signed = (value) => `${value > 0 ? '+' : ''}${value}%`;
// The comparison is the domain's figureSurprise — the same reader the reaction read uses.
const comparison = (figure, figures, provisional) => figureSurprise(figure, figures, { provisional });
// A stored "$0.00 billion" (ZERO_AMOUNT) is a rounding of a sub-billion amount, not a zero; the label stands alone and
// the estimate comparison carries the line.
function figureText(figure, figures = [], provisional = false) {
  const value = ZERO_AMOUNT.test(String(figure.value || '').trim()) ? '' : figure.value;
  const parts = [koreanReleaseText(`${figure.label} ${value || ''}`.trim())];
  const head = parts[0].slice(String(figure.label || '').length).trim();
  const text = figure.text ? koreanReleaseText(figure.text) : '';
  // A note that only restates the value ("표결 10대 2 · 성명은 10대 2 표결로 승인됐다") adds nothing; one with another number stays.
  if (text && !(head && text.includes(head) && !/\d/.test(text.replace(head, '')))) parts.push(text);
  const compared = comparison(figure, figures, provisional);
  if (compared) parts.push(`예상 대비 ${signed(compared.pct)}${compared.note ? ` ${compared.note}` : ''}`);
  // A sentence-final period inside a joined line read "증가. · 예상 대비"; only the line's own end keeps one.
  return parts.map((part, i) => (i < parts.length - 1 ? part.replace(/[.。]\s*$/, '') : part)).join(' · ');
}
const releaseLine = (item) => koreanReleaseText([item.label, item.value, item.text].filter(Boolean).join(' · '));
// Rows withheld for an unproven table scale (brief-figures.js) are left out of the lists; the source line says so once.
const shownRows = (rows) => (rows || []).filter((row) => !row?.withheld);

function list(doc, items, className = 'event-brief__list') {
  const ul = el(doc, 'ul', null, className);
  for (const text of items) ul.append(el(doc, 'li', text));
  return ul;
}

function basisWord(points) {
  if (points.basis === 'transcript') return points.preliminary ? '녹취록(예비) 기준' : BRIEF_BASIS_WORDS.transcript;
  return BRIEF_BASIS_WORDS[points.basis] || BRIEF_BASIS_WORDS['news-report'];
}

// v59.55 (flow 7): `bodyOnly` returns just the folded part — a 뉴스 row already shows the headline, reaction and reason and
// opens this body in its own fold, so it no longer repeats them and nests a second fold.
// When the compared estimate was seen before the report; a row first seen after it says so.
// A stored mark later than the release (the provider's actual came after it) is not a pre-report sighting.
const seenText = (estimate, publishedAt) => {
  const ms = Date.parse(estimateSeenBeforeReport(estimate, publishedAt) || '');
  if (!Number.isFinite(ms)) return ', 발표 전 값인지 확인 안 됨';
  const kst = new Date(ms + 9 * 3600000);
  return `, ${kst.getUTCMonth() + 1}/${kst.getUTCDate()} ${String(kst.getUTCHours()).padStart(2, '0')}:${String(kst.getUTCMinutes()).padStart(2, '0')} KST 발표 전 확인`;
};
// `open` (재무 공시): the result reading leads the face, the release headline is the head's hover, the figure table
// stays on the face, and the figure lists, segments, guidance and call points are the raw-table fold. `sources`: an array the source line goes into, named for the brief, so a view of several briefs
// keeps one 데이터 출처 fold for all of them.
// The report's one reaction (event-briefs.js reportReaction): the later of the brief's latest trade and the after-hours
// artifact's print, a closed session's own close once there — the value 브리핑's after-hours line and 종목 머리 print.
const oneReaction = (brief, afterHours) => reportReaction(brief?.reaction || null, afterHours, brief?.symbol, { reportDay: String(brief?.eventDate || '').slice(0, 10) || null });
const calendarOf = (doc) => { const root = doc?.defaultView || globalThis; return root?.[EARNINGS_CALENDAR.key] || null; };

// The summary's figure table (항목 | 값 | 전년 대비 | 전분기 대비) and its read lines; null when it has neither. 종목 머리
// (ticker-context.js) prints the same node under its report line.
// `resultShown`: the caller already printed the result line above (종목 머리, 재무 공시's lead), so it is not said twice.
export function summaryNode(doc, summary, { resultShown = false, reactionShown = false } = {}) {
  const rows = summary?.rows || [];
  const result = summary.parts.result.text ? say('결과 {r}', { r: summary.parts.result }) : null;
  const lines = [resultShown ? null : result, summary.parts.guidance, summary.parts.question].filter((line) => line?.text);
  if (!rows.length && !lines.length) return null;
  const box = el(doc, 'div', null, 'event-brief__summary');
  if (rows.length) {
    // The surprise column beside the release's figures; a column every row leaves empty is dropped
    // (CRM's 전분기 대비 read "-" in all four rows).
    const cellOf = (value) => (value == null ? '' : typeof value === 'string' ? value : value.text != null && !value.figures ? value.text : say('{g}', { g: value }).text);
    const columns = [['항목', (row) => metricFaceName(row.label)],['발표', (row) => row.value], ['예상 대비', (row) => cellOf(row.est)], ['전년 대비', (row) => cellOf(row.yoy)], ['전분기 대비', (row) => cellOf(row.qoq)]]
      .filter(([, read], index) => index < 2 || rows.some((row) => read(row)));
    const grid = el(doc, 'table', null, 'event-brief__summary-table');
    const headRow = el(doc, 'tr', null);
    columns.forEach(([word]) => headRow.append(el(doc, 'th', word)));
    const thead = el(doc, 'thead', null); thead.append(headRow);
    const tbody = el(doc, 'tbody', null);
    for (const row of rows) { const tr = el(doc, 'tr', null); columns.forEach(([, read], i) => tr.append(el(doc, i ? 'td' : 'th', read(row) || '-'))); tbody.append(tr); }
    grid.append(thead, tbody);
    box.append(grid);
  }
  lines.forEach((line) => box.append(el(doc, 'p', line.text, 'event-brief__summary-line')));
  // A reaction against the result (earnings-summary.js reactionGap): its line, and the report about the move as 보도.
  if (summary.gap?.said?.text) {
    // The guidance line above already prints the guide; the gap line then carries the reaction and the report only.
    // `reactionShown` (종목 머리 already prints the reaction's number): the line keeps the verdict and the report only.
    const gap = el(doc, 'p', reactionShown ? '결과와 반대 방향의 반응입니다.' : (summary.parts.guidance?.text ? summary.gap.lead : summary.gap.said).text, 'event-brief__summary-line event-brief__gap');
    const hit = summary.gap.report;
    const href = hit ? safeExternalHref(hit.kind === 'telegram' ? hit.row?.url : hit.row?.link || hit.row?.url) : null;
    const root = doc?.defaultView || globalThis;
    // An untranslated headline is told as its event in Korean (the ledger's, else this report's); the original is the hover.
    const title = hit ? koreanFaceTitle(headlineText(root, hit), { day: root?.[MARKET_DAY.key] || null, item: hit.row, issuers: [summary.symbol], fallback: `${summary.name} ${EVENT_WORDS.results}` }) : '';
    if (title) {
      const cite = el(doc, href ? 'a' : 'span', title);
      if (href) { cite.href = href; cite.target = '_blank'; cite.rel = 'noopener noreferrer'; }
      cite.title = hit.kind === 'telegram' ? '텔레그램 공개 채널, 앱이 확인한 사실이 아닙니다' : [hit.row?.source, hit.row?.title].filter(Boolean).join(', ');
      gap.append(doc.createTextNode(` ${hit.kind === 'telegram' ? '채널 전언' : '보도'}: `), cite);
    }
    box.append(gap);
  }
  return box;
}

export function briefNode(doc, stored, { showName = true, bodyOnly = false, open = false, sources = null, afterHours = null, store = null, reading: withReading = true } = {}) {
  // A brief assembled before its calendar estimate was read is compared with it here, by the producer's rule —
  // the same fill the one-line outcome and the summary read (earnings-summary.js filledBrief).
  const brief = stored?.kind === 'earnings' ? filledBrief(stored, calendarOf(doc)) : stored;
  const box = el(doc, 'article', null, 'event-brief');
  box.dataset.kind = brief.kind;
  const head = el(doc, 'p', null, 'event-brief__head');
  if (showName) head.append(el(doc, 'strong', brief.kind === 'fomc' ? 'FOMC 금리 결정' : `${brief.nameKo}${brief.symbol && !/\.K[SQ]$/.test(brief.symbol) ? ` (${brief.symbol})` : ''} 실적`, 'event-brief__name'), doc.createTextNode(' '));
  head.append(el(doc, 'span', whenText(brief), 'event-brief__when'));
  if (brief.status === 'provisional') head.append(doc.createTextNode(' '), el(doc, 'span', BRIEF_BASIS_WORDS.provider, 'event-brief__basis'));
  box.append(head);
  // The earnings analysis summary (earnings-summary.js): its figure table and read lines.
  const root = doc?.defaultView || globalThis;
  const summary = brief.kind === 'earnings' && !bodyOnly ? earningsSummary(brief, { afterHours, calendar: calendarOf(doc), reports: reportsFor(root, store, brief.symbol) }) : null;
  const lead = open && summary?.parts?.result?.text ? say('결과 {r}', { r: summary.parts.result }).text.replace(/\bEPS\b/g, '주당순이익') : '';
  if (lead) { box.append(el(doc, 'p', lead, 'event-brief__headline')); if (brief.headline) head.title = koreanReleaseText(brief.headline); }
  else if (brief.headline) box.append(el(doc, 'p', koreanReleaseText(brief.headline), 'event-brief__headline'));
  // What the decision or the report meant, by rule over the brief, the closes and the day ledger (session-events.js
  // briefReading: priced or not, the same-day index, the dot plot; the result, the guide, the first day against its group).
  // 브리핑's 발표와 결정 owns that line for the market's events and 재무 공시's card for its company; 뉴스 › 발표 (`reading:
  // false`, as its macro cards) prints the brief without it. Its owner loads after the card.
  if (withReading && !bodyOnly && (brief.kind === 'fomc' || brief.kind === 'earnings')) {
    const line = el(doc, 'p', null, 'event-brief__reading');
    line.hidden = true;
    box.append(line);
    import('../../domain/briefing/session-events.js').then(({ briefReading }) => {
      const reading = briefReading(brief, { history: root?._aioHistory || [], macroHistory: root?._aioMacroHistory || null, day: root?.[MARKET_DAY.key] || null, calendar: calendarOf(doc) });
      if (reading) { line.textContent = reading.text; line.hidden = false; } else line.remove();
    }).catch(() => line.remove());
  }
  if (summary) { const node = summaryNode(doc, summary, { resultShown: !!lead }); if (node) box.append(node); }
  const moved = oneReaction(brief, afterHours);
  const reaction = reactionText(moved);
  if (reaction) {
    const line = el(doc, 'p', reaction, 'event-brief__reaction');
    line.dataset.direction = directionOf(moved.extendedPct ?? moved.latestPct, 1) || 'flat'; // 0.0% is flat
    line.title = moved.basis === 'latest-trade' ? '발표 직전 정규장 종가 대비 가장 최근 체결가(시간외 또는 마감 전 정규장)' : `발표 직전 종가(${moved.baseDate}) 대비 종가`;
    box.append(line);
  }
  // News owns the announcement and price reaction. The company page owns the
  // interpretation. Keep the report's evidence with its figures on both pages.
  const folded = !bodyOnly && !open;
  const reasons = brief.reasons?.points || [];
  const companyLink = folded && brief.kind === 'earnings' && brief.symbol;
  const read = !companyLink && brief.kind === 'earnings' ? readFor(doc, brief) : null;
  if (companyLink) {
    const button = el(doc, 'button', `${brief.symbol} 실적 해설과 재무 공시 →`, 'event-brief-row__name');
    button.type = 'button';
    button.addEventListener('click', () => { root.location.hash = `#fundamental?sym=${encodeURIComponent(brief.symbol)}`; });
    box.append(button);
  } else if (read) box.append(reactionNode(doc, read));
  else if (reasons.length) box.append(el(doc, 'p', `이유: ${reasons[0].text}`, 'event-brief__reason'));
  const fold = folded || open;
  const more = el(doc, fold ? 'details' : 'div', null, fold ? 'event-brief__more' : 'event-brief__more is-inline');
  if (fold) more.dataset.foldKind = 'raw-table';
  if (fold) more.append(el(doc, 'summary', brief.kind === 'fomc' ? '발표 수치·바뀐 문구·기자회견 원문 정리' : '발표 수치·부문·회사 전망·콜 원문 정리'));
  if (bodyOnly && read) more.append(reactionNode(doc, read)); // the row's 왜 line, with the checks behind it
  // Three headline figures, then capex and cash flow when the release gave them (the market priced cash).
  const cashFigure = (figure) => ['capex', 'free_cash_flow', 'operating_cash_flow'].includes(figure?.metric);
  const figures = [...shownRows(brief.figures).filter((figure) => !cashFigure(figure)).slice(0, 3), ...shownRows(brief.figures).filter(cashFigure).slice(0, 2)];
  if (figures.length) {
    const ul = list(doc, figures.map((figure) => figureText(figure, brief.figures || [], brief.status === 'provisional')), 'event-brief__figures');
    // Sources stay off the face: the estimate's provider is on the row's hover.
    figures.forEach((figure, i) => { if (figure.estimate) ul.children[i].title = `예상치: ${figure.estimate.source || '제공처'} 컨센서스(참고)${seenText(figure.estimate, brief.publishedAt)}`; else if (figure.derived) ul.children[i].title = `공시 원문 ${figure.derived}`; });
    more.append(el(doc, 'p', '발표 수치', 'event-brief__sub'), ul);
  }
  if (reasons.length) more.append(el(doc, 'p', '움직인 이유(보도 기준)', 'event-brief__sub'), list(doc, reasons.slice(0, 3).map((point) => point.text), 'event-brief__reasons'));
  const section = (title, items) => { if (items.length) more.append(el(doc, 'p', title, 'event-brief__sub'), list(doc, items)); };
  section(brief.detailTitle || '세부', shownRows(brief.details).map(releaseLine));
  section('반대 의견', (brief.dissents || []).map((item) => item.text || item.label));
  section('회사 전망(가이던스)', shownRows(brief.guidance).map(releaseLine));
  // A stored point that only says the call could not be confirmed is not printed (MRVL).
  const points = withoutNoAnswerPoints(brief.callPoints);
  if (points?.points?.length) section(`${points.title} (${basisWord(points)}${points.speaker ? `, ${points.speaker}` : ''})`, points.points.map((point) => point.text));
  else if (brief.status === 'provisional') { /* the source line says the figures await the filing */ }
  else if (brief.scope === 'release') more.append(el(doc, 'p', '실적 보도자료 기준 요약입니다. 컨퍼런스콜은 따로 정리하지 않습니다.', 'event-brief__note'));
  // v59.45 (pipeline review P21-LIFECYCLE-01): after the last search a missing summary is "not found", not "not yet".
  else if (!points?.done && (points?.attempts || 0) >= CALL_SEARCH_MAX_ATTEMPTS) more.append(el(doc, 'p', `${brief.kind === 'fomc' ? '기자회견' : '컨퍼런스콜'} 요약은 보도에서 찾지 못했습니다.`, 'event-brief__note'));
  else if (brief.kind !== 'fomc' || brief.status !== 'complete') more.append(el(doc, 'p', `${brief.kind === 'fomc' ? '기자회견' : '컨퍼런스콜'} 요약은 아직 정리 전입니다.`, 'event-brief__note'));
  // The brief's own watch list, not the day's one 다음 확인 (display-names.js WATCH_NAME).
  section(WATCH_NAME, (brief.watch || []).map(watchItem));
  const source = el(doc, 'p', null, 'event-brief__source');
  source.append(doc.createTextNode(sources ? `${brief.kind === 'fomc' ? 'FOMC 금리 결정' : `${brief.nameKo} 실적`}: ` : '데이터 출처: '));
  const sourceHref = safeExternalHref(brief.source?.url);
  if (sourceHref) {
    const link = el(doc, 'a', brief.source.title || '원문', null);
    link.href = sourceHref; link.target = '_blank'; link.rel = 'noopener noreferrer';
    source.append(link);
  } else source.append(doc.createTextNode(brief.source?.title || '원문'));
  if (hasWithheldRows(brief)) source.append(doc.createTextNode(` · ${SCALE_PENDING_NOTE}`));
  reasons.forEach((point, i) => {
    const href = safeExternalHref(point.url);
    if (!href) return;
    const link = el(doc, 'a', `반응 이유 기사 ${i + 1}`, null);
    link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer';
    source.append(doc.createTextNode(' · '), link);
  });
  // v59.45 (pipeline review P21-EVIDENCE-01): a report-based call summary links its articles too, like the reasons.
  if (points?.basis === 'news-report' && points.points?.length) {
    [...new Set(points.points.map((point) => safeExternalHref(point.url)).filter(Boolean))].forEach((href, i) => {
      const link = el(doc, 'a', `${brief.kind === 'fomc' ? '기자회견' : '콜'} 보도 기사 ${i + 1}`, null);
      link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer';
      source.append(doc.createTextNode(' · '), link);
    });
  }
  const transcriptHref = points?.basis !== 'transcript' ? safeExternalHref(points?.transcriptUrl) : null;
  if (transcriptHref) {
    const link = el(doc, 'a', '연준 녹취록', null);
    link.href = transcriptHref; link.target = '_blank'; link.rel = 'noopener noreferrer';
    source.append(doc.createTextNode(' · '), link);
  }
  const dropped = (brief.dropped || []).length + (points?.dropped || []).length;
  // A DART brief's table is read from the filing without AI; only its call points (when present) are AI-written.
  const aiWritten = (brief.ai || []).length > 0 || !!points?.points?.length || reasons.length > 0;
  // A provisional brief's figures are the provider's, never checked against a filing (reviewer).
  // After the wait (PROVISIONAL_SUMMARY_WAIT_MS) the headline no longer promises a summary, nor does this line.
  if (brief.status === 'provisional') source.append(doc.createTextNode(`. 수치는 제공처 집계로 공시 원문과 대조하지 않았고, ${provisionalWaiting(brief) ?'원문이 나오면 원문 요약으로 바뀝니다' : '원문 공시는 찾지 못했습니다'}. ${reasons.length ? '주가가 움직인 이유는 공용 AI가 보도에서 찾았고' : '이 내용은'} 매매 판단이 아닙니다.`));
  // P21-NUMBER-01: the check is that the same figure (with its unit and direction) stands in the quoted source sentence.
  else source.append(doc.createTextNode(`. 숫자는 원문 문장에 같은 숫자가 있는 것만 싣습니다${dropped ? `(확인되지 않은 항목 ${dropped}건 제외)` : ''}. ${aiWritten ? '요약은 공용 AI가 썼고' : '표는 공시 원문에서 그대로 읽었고'} 매매 판단이 아닙니다.`));
  if (open) { box.append(more, kindFold(doc, 'sources', '실적 발표 원문과 보도', [source])); return box; }
  if (bodyOnly) { more.append(source); return more; }
  if (more.childElementCount > 1) box.append(more);
  if (sources) sources.push(source);
  else box.append(kindFold(doc, 'sources', brief.kind === 'fomc' ? '성명과 보도' : '실적 발표 원문과 보도', [source]));
  return box;
}

function ensureArtifact(root, rerender) {
  refreshSharedArtifact(root, EVENT_BRIEFS).then(({ changed }) => { if (changed && typeof rerender === 'function') rerender(); }).catch(() => {});
  return root?.[EVENT_BRIEFS.key] || null;
}

const shortDay = (iso) => { const [, m, d] = String(iso || '').slice(0, 10).split('-').map(Number); return m && d ? `${m}/${d}` : ''; };

/** A monthly release as a card: what came out, for which month, and when the next one is. */
export function macroNode(doc, release, { reading: withReading = true } = {}) {
  const box = el(doc, 'article', null, 'event-brief');
  box.dataset.kind = 'macro';
  const head = el(doc, 'p', null, 'event-brief__head');
  head.append(el(doc, 'strong', `${release.title}${release.period ? ` ${Number(release.period.slice(5, 7))}월분` : ''}`, 'event-brief__name'), doc.createTextNode(' '),
    el(doc, 'span', `${shortDay(release.date)} ${release.pending || release.missing ? "발표 일정" : "발표"}`, 'event-brief__when'));
  // The notice's age is the release owner's (release-reading.js PENDING_NOTICE_MAX_MS): past it the card names the release
  // day and says the figures were not received.
  if (release.pending || release.missing) {
    box.append(head, el(doc, 'p', release.missing ? `${shortDay(release.date)} 발표분 공식 수치를 받지 못했습니다.` : '예정 시각이 지났습니다. 공식 수치는 아직 확인되지 않았습니다.', 'event-brief__headline'));
    return box;
  }
  // Where the number landed among the bands that are good, neutral, a burden or bad for stocks right now. The release
  // owner's reading (every headline component against forecast and previous, read together) is the card's first line; the
  // band's own reading only when the owner has none for this release.
  const zone = releaseZones(release.id, (doc.defaultView || globalThis)._aioMacroHistory || null);
  const zoned = zone?.latest && String(zone.latest.period).slice(0, 7) === String(release.period || '').slice(0, 7);
  const owned = release.reading || null;
  const reading = !withReading ? '' : owned?.read ? `${owned.read}.` : zoned ? releaseReading(zone) : '';
  // The owner's components (with forecast and previous) lead the figure list; board items they already cover are not repeated.
  const covered = (label) => !!owned && /실업률|비농업|일자리|전월 대비/.test(label);
  const figures = [...(owned ? owned.components.map(componentText) : []),
    ...release.items.filter((item) => !covered(item.label)).map((item) => [`${item.label.replace(/ \(.*\)$/, '')} ${item.valueText}`, item.deltaText, item.targetText].filter(Boolean).join(' · '))];
  box.append(head, ...(reading ? [el(doc, 'p', reading, 'event-brief__headline')] : []), list(doc, figures, 'event-brief__figures'));
  if (zoned) box.append(releaseZoneBar(doc, zone, { compact: true }));
  // The market on the release day (the day ledger's closes) and which way the bond market took it.
  if (withReading && owned?.reaction) box.append(el(doc, 'p', `발표일 미국장: ${owned.reaction.text}. ${owned.reactionSaid}.`, 'event-brief__reaction'));
  const next = owned?.next || (release.next ? { when: releaseWhen(release.id, release.next), date: release.next } : null);
  // After the published schedule runs out the card says so (release-reading.js nextReleaseOf), never a derived date.
  if (next?.when || next?.date) box.append(el(doc, 'p', `다음 발표 ${next.when || shortDay(next.date)}`, 'event-brief__when'));
  // The expiry sentence is the reading's (매크로 › 발표); a card without the reading (뉴스) keeps a label, not its sentence.
  else if (next?.said) box.append(el(doc, 'p', withReading ? `${next.said}.` : '다음 발표일 미정', 'event-brief__when'));
  // The target gaps macroReleaseCards took off the figure line (`raw`: [label, text]) sit in the card's raw-table fold.
  if (release.raw?.length) box.append(kindFold(doc, 'raw-table', '목표 대비', [rawTable(doc, release.raw, `${release.title} 목표 대비`)]));
  // A figure's note (the CPI's missing year-ago month) is the method fold's line, not face text.
  const notes = release.items.filter((item) => item.note).map((item) => el(doc, 'p', item.note));
  if (notes.length) box.append(kindFold(doc, 'method', '계산 기준', notes));
  return box;
}

/** One line: name (opens 종목), day, the price after the report, headline. */
// Why the price moved — the checks a reader would run (reaction-read.js), the conclusion first.
function readFor(doc, brief) {
  const root = doc.defaultView || globalThis;
  let row = null;
  try { row = (root._aioGetCanonicalScreenerRows?.() || []).find((item) => item?.sym === brief.symbol) || null; } catch (_) { row = null; }
  return reactionRead(brief, { row, history: root._aioHistory || [] });
}
function reactionNode(doc, read) {
  const box = el(doc, 'div', null, `reaction-read is-${read.down ? 'down' : 'up'}`);
  const head = el(doc, 'p', null, 'reaction-read__head');
  head.append(el(doc, 'span', read.title, `reaction-read__tag is-${read.kind}`));
  if (read.line) head.append(doc.createTextNode(` ${read.line}`));
  box.append(head);
  if (read.steps.length) {
    const facts = el(doc, 'p', null, 'reaction-read__facts');
    read.steps.forEach((step) => {
      const label = step.id === 'guidance' ? String(step.value || '').replace(/^가이던스/, '회사 전망') : step.value;
      facts.append(el(doc, 'span', label, step.hit ? 'is-hit' : ''));
    });
    box.append(facts);
  }
  return box;
}

function briefRow(doc, root, brief) {
  const li = el(doc, 'li', null, 'event-brief-row');
  const name = brief.kind === 'fomc' ? 'FOMC 금리 결정' : `${brief.nameKo}${brief.symbol && !/\.K[SQ]$/.test(brief.symbol) ? ` (${brief.symbol})` : ''}`;
  if (brief.symbol && typeof root?.showTicker === 'function') {
    const button = el(doc, 'button', name, 'event-brief-row__name');
    button.type = 'button';
    button.addEventListener('click', () => root.showTicker(brief.symbol));
    li.append(button);
  } else li.append(el(doc, 'strong', name, 'event-brief-row__name'));
  li.append(el(doc, 'span', shortDay(brief.eventDate || brief.publishedAt), 'event-brief__when'));
  const moved = oneReaction(brief, root?._aioAfterHours || null);
  const reaction = reactionText(moved);
  if (reaction) {
    const move = el(doc, 'span', reaction, 'event-brief-row__move');
    move.dataset.direction = directionOf(moved.extendedPct ?? moved.latestPct, 1) || 'flat'; // 0.0% is flat
    li.append(move);
  }
  if (brief.headline) li.append(el(doc, 'span', koreanReleaseText(brief.headline), 'event-brief-row__headline'));
  const reason = brief.reasons?.points?.[0]?.text;
  const read = brief.kind === 'earnings' ? readFor(doc, brief) : null;
  if (read) li.append(el(doc, 'span', read.title, `reaction-read__tag is-${read.kind}`));
  else if (reason) li.append(el(doc, 'span', `이유: ${reason}`, 'event-brief-row__reason')); // the reports stay in the fold
  // The line is quieter, not thinner: the full summary (figures, guidance, reasons, source) opens in place.
  if (brief.kind === 'earnings') {
    const fold = el(doc, 'details', null, 'event-brief-row__fold');
    fold.dataset.foldKind = 'raw-table';
    fold.append(el(doc, 'summary', '수치·이유·회사 전망 펼치기'), briefNode(doc, brief, { showName: false, bodyOnly: true, afterHours: root?._aioAfterHours || null }));
    li.append(fold);
  }
  return li;
}

function rowList(doc, root, briefs) {
  const ul = el(doc, 'ul', null, 'event-brief-rows');
  ul.append(...briefs.map((brief) => briefRow(doc, root, brief)));
  return ul;
}

/** 뉴스: the same tiers open the page, above 중요 뉴스, with a longer line list (owner 2026-10-30, each screen carries it). */
export function paintNewsBriefs(doc, root, rerender, macro = []) {
  const anchor = doc?.getElementById('news-important');
  if (!anchor) return [];
  return paintBriefs(doc, root, { rerender, macro, id: 'news-event-briefs', frame: 'market-news.event-briefs', className: 'briefing-block event-briefs', limits: { notableLimit: 16 }, place: (host) => {
    host.id = 'news-event-briefs';
    anchor.insertAdjacentElement('beforebegin', host);
  } });
}

// v59.70 (X bookmarks #6, #11): after the lead release, where money went over the next sessions (technology vs defensives
// vs the broad market, against the S&P 500), and how often a beat closed lower the next day. Hidden until both readings
// have their closes; context only.
function flowsNode(doc, root, lead, briefs) {
  const history = root?._aioHistory || [];
  const label = lead?.kind === 'fomc' ? 'FOMC' : lead?.nameKo ? `${lead.nameKo} 실적` : '';
  const flow = lead ? eventAftermath(history, { publishedAt: lead.publishedAt, dateOnly: lead.publishedDateOnly, label }, { macroHistory: root?._aioMacroHistory || null }) : null;
  const beats = beatButFell(briefs);
  if (!flow && !beats) return null;
  const box = el(doc, 'section', null, 'event-briefs__flows');
  box.dataset.eventFlows = '';
  box.append(el(doc, 'h3', flow ? '발표 뒤 돈의 방향' : '실적 뒤 반응', 'event-briefs__flows-title'));
  if (flow) {
    const text = el(doc, 'p', null, 'event-briefs__flows-text');
    // The bond, credit and dollar response over the same closes, as its rule state word (none when no shape matched).
    if (flow.rates?.label) text.append(el(doc, 'span', flow.rates.label, `reaction-read__tag is-rates-${flow.rates.state}`));
    text.append(doc.createTextNode(flow.text));
    box.append(text);
    const scale = signedScale(flow.groups.map((group) => group.relPp), 1);
    const list = el(doc, 'div', null, 'event-briefs__flows-bars');
    list.setAttribute('role', 'list');
    for (const group of flow.groups) {
      const row = el(doc, 'div', null, 'event-briefs__flows-row');
      row.setAttribute('role', 'listitem');
      row.append(el(doc, 'span', group.label, 'event-briefs__flows-label'), signedBar(doc, group.relPp, scale, { tone: 'flat' }),
        el(doc, 'span', `${group.relPp > 0 ? '+' : ''}${group.relPp.toFixed(1)}%p`, 'event-briefs__flows-value'));
      list.append(row);
    }
    box.append(list);
  }
  // The record behind the view's head (beatButFellSaid) as two labelled rows: the beats, then every report as the base.
  if (beats) {
    const rows = el(doc, 'dl', null, 'event-briefs__flows-counts');
    const rate = (n, of) => (beats.share != null ? `${of}건 중 ${n}건 (${Math.round(n / of * 100)}%)` : `${of}건 중 ${n}건`);
    rows.append(el(doc, 'dt', '주당순이익 예상 상회 후 주가 하락'), el(doc, 'dd', rate(beats.fell, beats.beats)),
      el(doc, 'dt', '예상치와 비교 가능한 전체 발표 후 주가 하락'), el(doc, 'dd', rate(beats.allFell, beats.reports)));
    rows.title = beats.text;
    box.append(rows);
  }
  return box;
}

function paintBriefs(doc, root, { rerender, macro, id, frame, className, limits = {}, place }) {
  const nowMs = Date.now();
  // The reaction reading compares each move with its index on the same day; a paint before the close history
  // arrives repaints once it does, so a move the market explains is not read as unexplained.
  if (!(root?._aioHistory || []).length && typeof rerender === 'function' && !root.__aioBriefHistoryWait) {
    root.__aioBriefHistoryWait = true;
    root.addEventListener?.('aio:historyLoaded', () => { root.__aioBriefHistoryWait = false; rerender(); }, { once: true });
  }
  const tiers = homeBriefTiers(ensureArtifact(root, rerender), { nowMs, ...limits });
  const briefs = [...tiers.core, ...tiers.notable];
  let host = doc.getElementById(id);
  if (!briefs.length && !macro.length && !tiers.rest.length) { if (host) host.hidden = true; doc.getElementById('page-market-news')?.removeAttribute('data-releases-head'); return briefs; }
  if (!host) {
    host = el(doc, 'section', null, className);
    host.setAttribute('aria-labelledby', `${id}-title`);
    place(host);
  }
  const head = frameHead(doc, { title: '주요 발표 요약', titleId: `${id}-title`, titleClass: 'briefing-h2' });
  head.classList.add('daily-card-head');
  head.title = '시장 전체를 움직이는 발표(물가·고용 지표, FOMC, 대형주 실적)는 크게, 그 밖의 실적은 한 줄로 보여 줍니다. 원문 공시 기준, 시각은 한국 시간';
  markFrame(host, frame);
  const sources = [];
  // A listed leader's report of the last two days (tier 2, e.g. MRVL) is a card with its earnings
  // summary on the face, not one line inside the closed list; at most LEADER_CARDS of them, the rest stay lines.
  const leaderCards = tiers.notable.filter((brief) => brief.kind === 'earnings' && MOVER_BY_SYMBOL[brief.symbol] && nowMs - (Date.parse(brief.publishedAt) || 0) <= LEADER_CARD_MS).slice(0, LEADER_CARDS);
  const lines = tiers.notable.filter((brief) => !leaderCards.includes(brief));
  // The release's reading line is 매크로 › 발표's (one sentence, one screen); 뉴스 keeps the figures and the band.
  const parts = [head, ...macro.map((release) => macroNode(doc, release, { reading: false })),...[...tiers.core, ...leaderCards].map((brief) => briefNode(doc, brief, { sources, afterHours: root?._aioAfterHours || null, reading: false }))];
  const all = [...tiers.core, ...tiers.notable, ...tiers.rest];
  const flows = flowsNode(doc, root, tiers.core[0], all);
  // 뉴스 › 발표's head (DESIGN §6.1-1): what this season's reports did to their prices, over the cards; its record is the
  // flows block's rows, right under the head so the cards read as its cases. The page's topic line stands down on this
  // view while it is shown (page-views.css, data-releases-head).
  const said = releasesHeadSaid(all);
  const page = doc.getElementById('page-market-news');
  if (said) {
    const lead = el(doc, 'p', said, 'opening-line event-briefs__head');
    lead.dataset.headline = '';
    parts.unshift(lead);
    if (flows) parts.splice(2, 0, flows);
    page?.setAttribute('data-releases-head', '');
  } else {
    page?.removeAttribute('data-releases-head');
    if (flows) parts.push(flows);
  }
  // The second tier is one closed line; its rows (move, headline, reason, full summary) open in place.
  if (lines.length) {
    const fold = el(doc, 'details', null, 'event-briefs__all');
    fold.dataset.foldKind = 'raw-table'; // the smaller reports as one line each, under the market-moving cards
    fold.append(el(doc, 'summary', `그 밖의 실적 ${lines.length}건`));
    fillOnOpen(fold, () => [rowList(doc, root, lines)]); // Rows built when it first opens
    parts.push(fold);
  }
  if (tiers.restTotal) {
    const fold = el(doc, 'details', null, 'event-briefs__all');
    fold.dataset.foldKind = 'raw-table';
    fold.append(el(doc, 'summary', `지난 30일 발표 요약 ${tiers.restTotal}건 더 보기`));
    fillOnOpen(fold, () => [rowList(doc, root, tiers.rest), ...(tiers.restTotal > tiers.rest.length ? [el(doc, 'p', `최근 ${tiers.rest.length}건만 적었습니다. 다른 종목은 종목 화면에서 최근 실적 요약을 볼 수 있습니다.`, 'event-brief__note')] : [])]);
    parts.push(fold);
  }
  if (sources.length) parts.push(kindFold(doc, 'sources', '발표 원문과 보도', sources));
  host.replaceChildren(...parts);
  host.hidden = false;
  return briefs;
}

/** 거시: the latest official release of each monthly indicator (about a month), as cards under the page head. */
export function paintMacroReleaseCards(doc, page, releases = []) {
  let host = doc?.getElementById('macro-recent-releases');
  if (!releases.length) { if (host) host.hidden = true; return releases; }
  if (!host) {
    host = el(doc, 'section', null, 'briefing-block macro-section event-briefs');
    host.id = 'macro-recent-releases';
    host.setAttribute('aria-labelledby', 'macro-recent-releases-title');
    const head = page?.querySelector(':scope > .page-views') || page?.querySelector(':scope > .page-head');
    if (head) head.insertAdjacentElement('afterend', host); else page?.prepend(host);
  }
  const head = frameHead(doc, { title: '최근 공식 발표', titleId: 'macro-recent-releases-title', titleClass: 'briefing-h2' });
  head.title = '물가·고용·소비 월간 지표의 가장 최근 발표값과 다음 발표일입니다. 아래 경제 지표판과 같은 공식 수치';
  markFrame(host, 'macro.recent-releases');
  host.replaceChildren(head, ...releases.map((release) => macroNode(doc, release)));
  host.hidden = false;
  return releases;
}

/** 재무 공시: the latest brief of this symbol (about one quarter), open on the face above the filings. */
export function paintTickerBrief(doc, root, symbol, anchor, rerender, store = null) {
  if (!doc || !anchor) return null;
  const brief = latestBriefFor(ensureArtifact(root, rerender), symbol, { nowMs: Date.now() });
  let host = doc.getElementById('fund-event-brief');
  if (!brief) { if (host) host.hidden = true; return null; }
  if (!host) { host = el(doc, 'section', null, 'event-briefs event-briefs--ticker'); host.id = 'fund-event-brief'; anchor.insertAdjacentElement('beforebegin', host); }
  // The held reports and the report's one reaction are in the key: the gap line's report arrives with the news store,
  // and an after-hours print moves without a new briefs file.
  const moved = oneReaction(brief, root?._aioAfterHours || null);
  const signature = `${brief.id}|${root?.[EVENT_BRIEFS.key]?.generatedAt || ''}|${sessionReports(root, store).news.length}|${moved ? [moved.basis, moved.firstPct, moved.latestPct, moved.extendedPct, moved.extendedAt].join(',') : ''}`;
  if (host.dataset.signature === signature && host.childElementCount) { host.hidden = false; return brief; }
  host.dataset.signature = signature;
  host.replaceChildren(el(doc, 'h2', '최근 실적 발표 요약', 'briefing-h2'), briefNode(doc, brief, { showName: false, open: true, afterHours: root?._aioAfterHours || null, store }));
  host.hidden = false;
  return brief;
}
