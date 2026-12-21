#!/usr/bin/env node
// The event-brief producer on fixtures. A figure the fetched source does not contain is
// dropped, a quote that is not in the source drops its item, a call or press-conference point with an invented figure
// or an off-list source is dropped, the DART table is parsed without AI, the estimate comparison and the AI cost are
// recorded, a different company's DART filing is not used, and the producer refuses to write public-data outside Actions.
import assert from 'node:assert/strict';
// Each comparison below sits inside a check() whose label cites the release; the label is the assertion's evidence.
const { equal: eq, deepEqual: same, ok, match: like } = assert;
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { runSections } from './lib/gate-sections.mjs';
import { buildEventBriefs, fixtureSources, parseDartList, sourceShapeError, nextSourceShape } from './fetch-event-briefs.mjs';
import { deriveFedPolicyRate } from './lib/official-calendars.mjs';
import { companyEventFacts, leaderEventRows } from '../src/domain/market/day/company-events.js';
import { movedRows } from '../src/ui/components/briefing-day.js';
import { earningsContextLines, earningsContextSignature, cashflowContextLines } from './producer/earnings-context.mjs';
import { buildBigtechCashflow } from './fetch-bigtech-cashflow.mjs';
import { issuerCashflow, quartersSpanned, HYPERSCALERS } from '../src/domain/fundamental/quarterly-cashflow.js';
import { recentBriefs, latestBriefFor, numberTokens, verifyQuotedItems, unverifiedNumbers, sourceNumberSet, EVENT_BRIEFS_SCHEMA, preReportSeenAt, estimateSeenBeforeReport,
  withoutNoAnswerPoints, searchRetryDue, CALL_SEARCH_MAX_ATTEMPTS } from '../src/domain/briefing/event-briefs.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fixtureDir = resolve(root, 'scripts/fixtures/event-briefs');
const failures = [];
const check = (name, fn) => { try { fn(); } catch (error) { failures.push(`${name}: ${error.message}`); } };
const report = () => {
  const failed = failures.splice(0);
  if (!failed.length) return;
  console.error(`[event-briefs] ${failed.length} failure(s):\n- ${failed.join('\n- ')}`);
  process.exit(1);
};

// The producer and domain checks run on fixtures (code); the published artifact is checked in its own data section,
// which also runs in a data run.
await runSections('event-briefs', [
['fixtures', async () => {
const sources = await fixtureSources(fixtureDir);
const base = { sources, fomcDecisions: sources.manifest.macroCalendar['us-fomc'], earningsRows: sources.manifest.earnings, earningsSource: 'Finnhub' };
const nowMs = Date.parse(sources.manifest.now);
const first = await buildEventBriefs({ ...base, previous: null, nowMs });
const byId = Object.fromEntries(first.briefs.map((brief) => [brief.id, brief]));
const msft = byId['earnings-MSFT-0000950170-26-900001'];
const fomc = byId['fomc-2026-10-28'];
const hynix = byId['earnings-000660.KS-20261028800036'];

const filing = { form: '10-Q', accession: '0001045810-26-900001', filingDate: '2026-10-28', acceptedAt: '2026-10-28T21:00:00Z' };
const providerOutage = await buildEventBriefs({ ...base, nowMs, sources: {
  ...sources,
  secTickers: async () => new Map([['NVDA', 1045810]]),
  secFilings: async () => [filing, filing, { ...filing, accession: '0001045810-26-900002', acceptedAt: '2026-10-30T21:00:00Z' }],
  fedStatement: async (date) => ({
    url: `https://www.federalreserve.gov/newsevents/pressreleases/monetary${date.replaceAll('-', '')}a.htm`,
    text: 'The Committee decided to raise the target range for the federal funds rate by 0.25 percentage point to 4 to 4-1/4 percent.'
  }),
  ai: async () => ({ json: null, reason: 'provider-http-400-invalid-request' })
} });

// A DART page that changed shape is a failed source with the start of its streak, not "no filings today" (status 'ok', rows []).
const dartRow = (rcpNo, title, date) => `<tr><td>1</td><td><a href="javascript:openCorpInfoNew('00164779', 'winCorpInfo', '/dsae001/selectPopup.ax');">SK하이닉스</a></td>`
  + `<td><a href="/dsaf001/main.do?rcpNo=${rcpNo}" title="${title} 공시뷰어 새창">${title}</a></td><td>${date}</td></tr>`;
const dartPage = (rows) => `<table class="tbList"><caption>공시서류검색 목록</caption><thead><tr><th>번호</th></tr></thead><tbody id="tbody">${rows}</tbody></table>`;
const shapeSince = '2026-10-29T00:00:00.000Z';
const shapeRun = await buildEventBriefs({ ...base, nowMs, previous: { ...sources.manifest.previous, sourceShape: { dart: { status: 'shape-changed', failingSince: shapeSince } } }, sources: { ...sources,
  dartList: async () => { const { shapeError } = parseDartList('<html><body><div class="newList">rcpNo=20261028800036</div></body></html>'); throw sourceShapeError(`DART list ${shapeError}`); } } });
const quietRun = await buildEventBriefs({ ...base, nowMs, previous: { ...sources.manifest.previous, sourceShape: { dart: { status: 'shape-changed', failingSince: shapeSince } } }, sources: { ...sources, dartList: async () => [] } });
check('DART list: an empty tbody is no filings, a missing table or an unreadable filing row is a changed page', () => {
  same(parseDartList(dartPage('')), { rows: [], shapeError: null });
  same(parseDartList(dartPage(dartRow('20261028800036', '연결재무제표기준영업(잠정)실적(공정공시)', '2026.10.28'))).rows,
    [{ rcpNo: '20261028800036', title: '연결재무제표기준영업(잠정)실적(공정공시)', corpCode: '00164779', date: '2026-10-28' }]);
  like(parseDartList('<html>new layout</html>').shapeError || '', /no list table/);
  // The title marker renamed: the old parser kept zero rows and the run said 'ok'.
  const renamed = parseDartList(dartPage(dartRow('20261028800036', 'x', '2026.10.28').replace('공시뷰어 새창', '뷰어')));
  same(renamed.rows, []);
  like(renamed.shapeError || '', /1 filing row/);
});
check('DART shape change: status.dart is shape-changed and sourceShape keeps the streak start; a clean read clears it', () => {
  eq(shapeRun.status.dart, 'shape-changed');
  same(shapeRun.sourceShape.dart && [shapeRun.sourceShape.dart.status, shapeRun.sourceShape.dart.failingSince], ['shape-changed', shapeSince]);
  eq(quietRun.status.dart, 'ok');
  same(quietRun.sourceShape, {});
  same(nextSourceShape({ fomc: { status: 'shape-changed', failingSince: shapeSince } }, {}, '2026-11-01T00:00:00.000Z', new Set(['dart'])).fomc?.failingSince, shapeSince);
});

check('A periodic EDGAR report reaches company news once, with the form and official link, during an AI outage', () => {
  eq(providerOutage.periodicFilings.length, 1);
  ok(!providerOutage.briefs.some((brief) => brief.symbol === 'NVDA'), '10-Q must never act as an earnings release');
  const facts = companyEventFacts({ briefs: providerOutage, universe: [{ sym: 'NVDA', name: 'NVIDIA' }], nowMs });
  const rows = leaderEventRows({ facts });
  eq(rows.length, 1);
  like(rows[0].line, /10-Q 제출$/);
  eq(rows[0].parts.count.text, '공시 1건');
  eq(rows[0].sourceUrl, 'https://www.sec.gov/Archives/edgar/data/1045810/000104581026900001/0001045810-26-900001-index.html');
});

check('The official statement wins over meeting-day FRED without AI and never leaks before release', () => {
  const before = Date.parse('2026-10-28T17:59:00Z');
  const macro = { fedTargetLower: 3.75, fedTargetUpper: 4, _asOf_fedTargetLower: '2026-10-28', _asOf_fedTargetUpper: '2026-10-28' };
  const options = { fomcDates: ['2026-10-28'], eventBriefs: providerOutage };
  const after = deriveFedPolicyRate(macro, nowMs, options);
  same([after.lower, after.upper, after.decision, after.decisionDate], [4, 4.25, '인상', '2026-10-28']);
  const early = deriveFedPolicyRate(macro, before, options);
  eq(early.upper, 4);
  eq(early.decision, undefined);
  const missing = deriveFedPolicyRate(macro, nowMs, { ...options, eventBriefs: null });
  eq(missing.status, 'stale');
  eq(missing.reason, 'meeting-day-range-unconfirmed');
});

check('Briefing gives the same-session FOMC statement a source link while the day ledger catches up', () => {
  const day = { sessions: { us: '2026-10-28' }, facts: [] };
  const account = { asOf: '10/28 마감' };
  const options = { briefs: providerOutage, nowMs };
  const rows = movedRows(day, account, options);
  eq(rows[0].name, 'FOMC 금리 결정');
  eq(rows[0].cause.link, 'https://www.federalreserve.gov/newsevents/pressreleases/monetary20261028a.htm');
  eq(movedRows({ sessions: { us: '2026-10-27' }, facts: [] }, account, options).length, 0);
  eq(movedRows(day, account, { ...options, nowMs: Date.parse('2026-10-28T17:59:00Z') }).length, 0);
});

check('An AI failure uses a cooldown but does not spend a successful search attempt', () => {
  const ms = Date.parse('2026-10-28T22:00:00Z');
  const state = { failedAt: new Date(ms).toISOString(), reason: 'provider-http-400-invalid-request' };
  eq(searchRetryDue(state, ms + 20 * 60000), false);
  eq(searchRetryDue(state, ms + 3600000), true);
});

check('v59.42 schema and one brief per event', () => {
  eq(first.schemaVersion, EVENT_BRIEFS_SCHEMA);
  ok(msft && fomc && hynix, `briefs: ${Object.keys(byId)}`);
  eq(first.briefs.filter((brief) => brief.symbol === 'MSFT').length, 1, 'the Item 5.07 8-K is not a results filing');
  ok(!first.briefs.some((brief) => brief.symbol === '005930.KS'), 'a filing under another corp code is not used for 삼성전자');
});

check('v59.42 figures not in the source are dropped', () => {
  const values = msft.figures.map((figure) => figure.value);
  same(values, ['$92.9 billion', '$4.95']);
  ok(msft.dropped.some((drop) => drop.reason === 'number-not-in-source' && drop.numbers.includes('42.1')));
  ok(!fomc.figures.some((figure) => /4\.25/.test(figure.value)));
  ok(fomc.dropped.some((drop) => drop.reason === 'quote-not-in-source'));
  ok(!fomc.watch.some((line) => /0\.5/.test(line)), 'a watch line with an invented figure is dropped');
});

check('v59.42 estimate comparison uses the calendar estimate', () => {
  const revenue = msft.figures.find((figure) => figure.metric === 'revenue');
  const eps = msft.figures.find((figure) => figure.metric === 'eps_diluted');
  eq(revenue.estimate.surprisePct, 0.4);
  eq(eps.estimate.surprisePct, 2.8);
});

check('v59.42 call and press-conference points keep only checked figures and allowed sources', () => {
  same(msft.callPoints.points.map((point) => point.text), ['Azure 수요가 공급 능력을 계속 넘는다고 설명']);
  eq(msft.callPoints.basis, 'news-report');
  eq(fomc.callPoints.points.length, 1);
  ok(fomc.callPoints.dropped.some((drop) => drop.reason === 'url-not-allowed'));
  ok(fomc.callPoints.dropped.some((drop) => drop.reason === 'number-not-in-source'));
  eq(msft.checkText, undefined, 'the release text leaves the artifact once the call summary is settled');
});

check('v59.42 DART table parsed without AI', () => {
  same(hynix.figures.map((figure) => [figure.label, figure.value]), [['매출액', '104.62조원'], ['영업이익', '83.33조원'], ['당기순이익', '39.78조원']]);
  like(hynix.figures[0].text, /전분기 대비 \+31\.9%/);
  eq(hynix.ai.length, 0);
  eq(hynix.callPoints, undefined, 'the call summary waits about two hours after the filing is first seen');
});

const later = await buildEventBriefs({ ...base, previous: first, nowMs: nowMs + 3 * 3600000 });
const hynixLater = later.briefs.find((brief) => brief.id === hynix.id);
check('v59.42 Korean call points checked against the filing and its unit conversion', () => {
  const texts = hynixLater.callPoints.points.map((point) => point.text);
  ok(texts.includes('3분기 매출 104.62조원으로 사상 최대'), texts.join(' | '));
  ok(!texts.some((text) => /90조원/.test(text)));
  eq(hynixLater.checkText, undefined);
  eq(later.briefs.find((brief) => brief.id === msft.id).ai.length, msft.ai.length, 'a settled brief does not call the AI again');
});

// The Fed's transcript appears later: the report-based press-conference summary is replaced on the transcript basis.
sources.manifest.fedTranscript = { 20261028: 'fed-presconf-20261028.synthetic.txt' };
const withTranscript = await buildEventBriefs({ ...base, previous: later, nowMs: nowMs + 4 * 3600000 });
const fomcTranscript = withTranscript.briefs.find((brief) => brief.id === fomc.id);
check('v59.42 press conference moves to the transcript basis', () => {
  eq(fomc.callPoints.basis, 'news-report');
  eq(fomcTranscript.callPoints.basis, 'transcript');
  eq(fomcTranscript.callPoints.preliminary, true);
  eq(fomcTranscript.callPoints.points.length, 2, JSON.stringify(fomcTranscript.callPoints.points));
  like(fomcTranscript.callPoints.transcriptUrl, /FOMCpresconf20261028\.pdf$/);
});
const again = await buildEventBriefs({ ...base, previous: withTranscript, nowMs: nowMs + 5 * 3600000 });
check('v59.42 a preliminary transcript is not summarised twice', () => {
  eq(again.briefs.find((brief) => brief.id === fomc.id).ai.length, fomcTranscript.ai.length);
});

check('v59.42 AI cost recorded per brief and per month', () => {
  ok(msft.ai.every((entry) => entry.estimatedUsd > 0 && entry.at));
  ok(first.costLedger.estimatedUsd > 0 && first.costLedger.estimatedUsd < 0.2, String(first.costLedger.estimatedUsd));
});

const early = await buildEventBriefs({ ...base, previous: null, nowMs: Date.parse('2026-10-28T17:30:00Z') });
check('v59.42 no FOMC brief before 14:00 ET', () => ok(!early.briefs.some((brief) => brief.kind === 'fomc')));

check('v59.42 selectors for 오늘 and 종목', () => {
  same(recentBriefs(first, { nowMs }).map((brief) => brief.id).sort(), [fomc.id, hynix.id, msft.id].sort());
  eq(latestBriefFor(first, 'msft', { nowMs })?.id, msft.id);
  eq(recentBriefs({ ...first, schemaVersion: 'other' }, { nowMs }).length, 0);
});

check('v59.42 number tokens skip quarter ordinals', () => {
  same(numberTokens('3분기 Q3 FY2026 매출 104.62조, +32%'), ['104.62', '32']);
  same(numberTokens('FQ2-27 매출 $68.0 billion ± $1.5 billion'), ['68.0', '1.5']);
  same(unverifiedNumbers('FQ2-27 매출 $69 billion', sourceNumberSet('$68 billion')), ['69']);
  same(numberTokens('FQ2-27%'), ['2', '27']);
  eq(verifyQuotedItems([{ label: 'x', value: '$1', text: '', quote: 'not here' }], 'source').kept.length, 0);
});

check('v59.56 period labels are not figures, amounts that look like years still are', () => {
  same(numberTokens('2026년 4분기 매출 $1,315 million, Q1 2027 EPS $52.60, 3Q 2026 $65,237, 최근 12개월 $42.4 billion, 첫 9개월 $15.32 billion'), ['1315', '52.60', '65237', '42.4', '15.32']);
  same(numberTokens('$2026 million, 2,026억 원, 2026 million units'), ['2026', '2026', '2026']);
  const fcf = 'Free cash flow decreased to an outflow of $42.4 billion for the trailing twelve months.';
  eq(verifyQuotedItems([{ label: '잉여현금흐름', value: 'an outflow of $42.4 billion', text: '최근 12개월 기준 유출', quote: fcf }], fcf).kept.length, 1);
  const guide = 'Forecasting fourth-quarter 2026 gross margin of 37.1%.';
  eq(verifyQuotedItems([{ label: '4분기 매출총이익률', value: '37.1%', text: '2026년 4분기 전망.', quote: guide }], guide).kept.length, 1);
});

check('v59.56 a Korean-unit dollar amount matches its billion form, a won amount does not', () => {
  const numbers = sourceNumberSet('Capital expenditures of about $220 billion; operating income between $28.5 billion and $33.5 billion.');
  same(unverifiedNumbers('현금 자본지출을 약 2,200억 달러로 예상', numbers), []);
  same(unverifiedNumbers('영업이익 가이던스는 285억~335억 달러', numbers), []);
  same(unverifiedNumbers('설비투자 2,200억 원', numbers), ['2200']);
});

// v60.85 (owner 2026-12-02, MRVL 12/1): a results table states its unit in a caption; growth sits in its own columns.
// The release below is the shape of MRVL's EX-99.1 (Revenue by End Market, In millions; the cash-flow table).
check('v60.85 a table quote takes its caption scale; percents the exhibit prints or we recompute stand; true rejections stay', () => {
  const release = [
    'Net revenue for the third quarter of fiscal 2027 was $3.155 billion, up 52% year over year. Cash flow from operations for the third quarter was $775.5 million, a record high.',
    'Condensed Consolidated Statements of Cash Flows (Unaudited) (In millions) Three Months Ended October 31, 2026 Purchases of property and equipment (181.5 ) (97.4 )',
    'Quarterly Revenue Trend (Unaudited) Three Months Ended % Change Revenue by End Market (In millions) October 31, 2026 August 1, 2026 November 1, 2025 YoY QoQ',
    'Data center $ 2,650.4 $ 2,171.5 $ 1,517.9 75 % 22 % Communications and other 504.8 567.8 556.6 (9 )% (11 )% Total Net Revenue $ 3,155.2 $ 2,739.3 $ 2,074.5 52 % 15 %',
    'Non-GAAP gross margin 58.4 % 58.9 % 59.7 %',
    'The company expects $5.2 million of other income. Headcount was 7,100.'
  ].join(' ');
  const row = 'Data center $ 2,650.4 $ 2,171.5 $ 1,517.9 75 % 22 %';
  const items = [
    { label: '데이터센터', value: '$2,650.4 million; 전년 대비 75%, 전분기 대비 22%', text: '', quote: row },
    { label: '데이터센터', value: '$2.6504 billion', text: '', quote: row },
    { label: '통신 및 기타', value: '$504.8 million; 전년 대비 (9)%, 전분기 대비 (11)%', text: '', quote: 'Communications and other 504.8 567.8 556.6 (9 )% (11 )%' },
    { label: '설비투자', value: '$181.5 million', text: '', quote: 'Purchases of property and equipment (181.5 )' },
    // 52% is printed in the quote's own sentence and in the Total Net Revenue row ($ 3,155.2 in millions rounds to $3.155 billion).
    { label: '순매출', value: '$3.155 billion; $3,155.2 million', text: '전년 대비 52% 증가', quote: 'Net revenue for the third quarter of fiscal 2027 was $3.155 billion' },
    // A percent-only quote: the row that prints 58.4% also prints the year-ago 59.7%.
    { label: '비GAAP 매출총이익률', value: '58.4%', text: '전년 동기 59.7%', quote: 'Non-GAAP gross margin 58.4 %' },
    // Recomputed from the quote's own columns (2,650.4 / 1,517.9 - 1 = 74.6%), the exhibit not printing it.
    { label: '데이터센터 성장률', value: '$2,650.4 million, 전년 대비 74.6%', text: '', quote: 'Data center $ 2,650.4 $ 2,171.5 $ 1,517.9' },
    // A fall we recompute (504.8 / 556.6 - 1 = -9.3%) stands when the body says it fell.
    { label: '통신 및 기타', value: '$504.8 million, 전년 대비 9.3% 감소', text: '', quote: 'Communications and other 504.8 567.8 556.6' }
  ];
  const { kept, dropped } = verifyQuotedItems(items, release);
  eq(kept.length, 8, JSON.stringify(dropped));
  same(kept.at(-2).computed, [{ value: '74.6', basis: 'change', from: ['2650.4', '1517.9'] }]);
  same(kept.at(-1).computed, [{ value: '-9.3', basis: 'change', from: ['504.8', '556.6'] }]);
  // v60.85 review: an exhibit percent vouches only beside the quote's own amount, and a recomputed change keeps its sign.
  const misattributed = verifyQuotedItems([
    { label: '데이터센터', value: '$2,650.4 million; 전년 대비 52%', text: '', quote: 'Data center $ 2,650.4 $ 2,171.5 $ 1,517.9' },
    { label: '순매출', value: '$3.155 billion', text: '전년 대비 58.4% 증가', quote: 'Net revenue for the third quarter of fiscal 2027 was $3.155 billion' },
    { label: '통신 및 기타', value: '$504.8 million, 전년 대비 9.3% 증가', text: '', quote: 'Communications and other 504.8 567.8 556.6' },
    { label: '통신 및 기타', value: '$504.8 million, 전년 대비 9.3%', text: '', quote: 'Communications and other 504.8 567.8 556.6' }
  ], release);
  same([misattributed.kept.length, misattributed.dropped.map((drop) => [drop.reason, drop.numbers])], [0, [
    ['number-not-in-source', ['52']], ['number-not-in-source', ['58.4']], ['number-not-in-source', ['9.3']], ['number-not-in-source', ['9.3']]]]);
  const wrong = verifyQuotedItems([
    { label: 'scale', value: '$2,650.4 billion', text: '', quote: row },
    { label: 'thousands', value: '$2,650.4 thousand', text: '', quote: row },
    { label: 'invented growth', value: '$2,650.4 million; 전년 대비 81%', text: '', quote: row },
    { label: 'prose has no caption', value: '$5.2 billion', text: '', quote: 'The company expects $5.2 million of other income.' },
    { label: 'finer precision not in the exhibit', value: '$3,155.4 million', text: '', quote: 'Net revenue for the third quarter of fiscal 2027 was $3.155 billion' },
    { label: 'a bare count is not a table amount', value: '7,100 million', text: '', quote: 'Headcount was 7,100.' }
  ], release);
  same(wrong.dropped.map((drop) => drop.reason), ['unit-not-in-quote', 'unit-not-in-quote', 'number-not-in-source', 'unit-not-in-quote', 'number-not-in-source', 'unit-not-in-quote']);
});
check('v60.85 a call point that only says the call could not be confirmed is not a point, and searches are spaced', () => {
  const stored = { points: [
    { text: '2026년 12월 1일은 마벨(Marvell)의 실적 발표일이지만, 확인 가능한 회사 자료는 컨퍼런스콜 개최 예정만 안내하고 있어 경영진의 콜 발언과 질의응답 쟁점을 확인할 수 없습니다.' },
    { text: '따라서 수요·투자·마진·가이던스에 관한 발언을 컨퍼런스콜에서 강조한 내용으로 단정해 정리할 근거가 없습니다.' }], attempts: 1, done: true, searchedAt: '2026-12-01T23:26:02.358Z' };
  const cleaned = withoutNoAnswerPoints(stored);
  same([cleaned.points.length, cleaned.done, cleaned.status, cleaned.dropped.map((drop) => drop.reason)], [0, false, 'not-found', ['no-answer', 'no-answer']]);
  const at = (iso) => Date.parse(iso);
  same([searchRetryDue(cleaned, at('2026-12-02T00:00:00Z')), searchRetryDue(cleaned, at('2026-12-02T02:27:00Z')), searchRetryDue({ ...cleaned, attempts: CALL_SEARCH_MAX_ATTEMPTS }, at('2026-12-05T00:00:00Z'))], [false, true, false]);
  eq(withoutNoAnswerPoints({ points: [{ text: '데이터센터 매출이 맞춤형 AI 칩 수요로 늘었다고 경영진이 말했다는 보도' }], done: true }).done, true);
});

check('v59.42 the producer does not write public-data outside Actions', () => {
  const run = spawnSync(process.execPath, ['scripts/fetch-event-briefs.mjs'], { cwd: root, env: { ...process.env, GITHUB_ACTIONS: '' }, encoding: 'utf8' });
  eq(run.status, 2, run.stderr);
});

// The earnings calendar's second source — a results 8-K in the 45 days before the window settles 'unconfirmed'.
const { applyReportedFilings } = await import('./fetch-earnings-calendar.mjs');
check('v59.42 a name that already reported leaves the unconfirmed list with its filing', () => {
  const out = applyReportedFilings({ unconfirmed: ['META', 'NVDA', 'TSM'] }, {
    META: [{ form: '8-K', items: '2.02,9.01', filingDate: '2026-10-21', accession: 'a' }, { form: '8-K', items: '5.07', filingDate: '2026-10-25', accession: 'b' }],
    NVDA: [{ form: '8-K', items: '2.02', filingDate: '2026-08-27', accession: 'c' }]
  }, { from: '2026-10-26' });
  same(out.unconfirmed, ['NVDA', 'TSM']);
  same(out.recentlyReported, [{ symbol: 'META', date: '2026-10-21', source: 'SEC EDGAR 8-K Item 2.02', accession: 'a' }]);
  like(out.unconfirmedReasons.NVDA, /no results 8-K/);
  like(out.unconfirmedReasons.TSM, /foreign issuer/);
});

// v59.70 (lens plan step 1): an estimate keeps the first run that saw it and the last run that saw it before an actual.
const { stampEstimateSeen, confirmedEarningsDates, mergeEarningsRows: mergeSchedule } = await import('./fetch-earnings-calendar.mjs');
{
  const notice = { symbol: 'TEST', providerDate: '2025-01-21', date: '2025-01-22', hour: 'amc', url: 'https://example.org/ir' };
  const estimated = { symbol: notice.symbol, date: notice.providerDate, hour: 'bmo', epsEstimate: 2 };
  const actual = { ...estimated, epsActual: 0 };
  const later = { ...estimated, date: '2025-04-22' };
  const [updated, held, untouched] = confirmedEarningsDates([estimated, actual, later], [notice]);
  assert.deepEqual(updated, { ...estimated, date: notice.date, hour: notice.hour, scheduleSource: notice.url });
  assert.equal(held, actual);
  assert.equal(untouched, later);
  assert.equal(mergeSchedule([updated], [{ ...estimated, date: notice.date }]).length, 1);
}
check('v59.70 estimate first/last seen times survive rewrites and stop at the report', () => {
  const t1 = '2026-11-01T00:00:00.000Z', t2 = '2026-11-02T00:00:00.000Z', t3 = '2026-11-03T00:00:00.000Z';
  const pre = { symbol: 'AAA', date: '2026-11-02', epsEstimate: 1, revenueEstimate: 10, epsActual: null, revenueActual: null };
  const r1 = stampEstimateSeen([pre], [], t1)[0];
  const r2 = stampEstimateSeen([pre], [r1], t2)[0];
  const r3 = stampEstimateSeen([{ ...pre, epsActual: 1.2 }], [r2], t3)[0];
  const revised = stampEstimateSeen([{ ...pre, epsEstimate: 1.1 }], [r2], t3)[0];
  const late = stampEstimateSeen([{ ...pre, epsActual: 1.2 }], [], t3)[0];
  same([r2.estimateFirstSeenAt, r2.estimateLastSeenAt, r3.estimateFirstSeenAt, r3.estimateLastSeenAt, revised.estimateFirstSeenAt, late.estimateLastSeenAt], [t1, t2, t1, t2, t3, null]);
});

// A failed day or IPO query is recorded, not published as an empty, current result.
const { earningsQueryGaps, mergeEarningsRows, hasEarningsCoverage } = await import('./fetch-earnings-calendar.mjs');
check('empty provider window is not a refresh, a quiet week with dated future rows is valid', () => {
  eq(hasEarningsCoverage([], []), false);
  eq(hasEarningsCoverage([], [{}]), false);
  eq(hasEarningsCoverage([], [{ symbol: 'MU', date: '2026-12-01' }]), true);
  eq(hasEarningsCoverage([{ symbol: 'MU', date: '2026-12-01' }], []), true);
});
check('v59.94 a failed day query is listed in earningsDayGaps and its week rows survive', () => {
  const days = ['2026-11-09', '2026-11-10'];
  const weekRows = [{ symbol: 'AAA', date: '2026-11-09' }, { symbol: 'BBB', date: '2026-11-10' }];
  const out = earningsQueryGaps({ days, dayResults: [[{ symbol: 'CCC', date: '2026-11-09' }], null], ipoResult: [] });
  same(out.earningsDayGaps, ['2026-11-10']);
  same(out.dayRows, [{ symbol: 'CCC', date: '2026-11-09' }]);
  same(mergeEarningsRows(weekRows, out.dayRows).map((row) => row.symbol), ['AAA', 'CCC', 'BBB']);
});
check('v59.94 a failed IPO query yields iposAvailable false and an empty list', () => {
  const out = earningsQueryGaps({ days: [], dayResults: [], ipoResult: null });
  eq(out.iposAvailable, false);
  same(out.ipos, []);
});
check('v59.94 all queries succeeding yields no gaps and iposAvailable true', () => {
  const ipo = [{ symbol: 'NEWCO', date: '2026-11-11' }];
  const out = earningsQueryGaps({ days: ['2026-11-09'], dayResults: [[]], ipoResult: ipo });
  same(out.earningsDayGaps, []);
  eq(out.iposAvailable, true);
  same(out.ipos, ipo);
});

// KOSPI weight proxies — common stocks only (no preferred, no ETF), the share at the previous close.
const { buildKrIndexWeights } = await import('./fetch-kr-index-weights.mjs');
const { readFileSync } = await import('node:fs');
check('v59.42 KR weights: common stocks at the previous close', () => {
  const sample = JSON.parse(readFileSync(resolve(fixtureDir, 'naver-market-value.sample.json'), 'utf8'));
  const out = buildKrIndexWeights(sample, '2026-10-29T08:00:00Z').markets.KOSPI;
  eq(out.count, 11);
  ok(!out.rows.some((row) => row.code === '005935' || row.code === '069500'));
  const caps = sample.KOSPI.filter((row) => row.stockEndType === 'stock' && /0$/.test(row.itemCode)).map((row) => Number(row.marketValueRaw) / (1 + Number(row.fluctuationsRatio) / 100));
  eq(out.rows[0].weightPct, Math.round((caps[0] / caps.reduce((a, b) => a + b, 0)) * 10000) / 100);
  eq(out.asOf, '2026-10-29');
});
const { marketWeights } = await import('./fetch-kr-index-weights.mjs');
check('v59.94 KR weights: a blank or null day ratio is missing, not zero', () => {
  const stock = (itemCode, fluctuationsRatio, marketValueRaw = '1,000') => ({ stockEndType: 'stock', itemCode, stockName: itemCode, marketValueRaw, fluctuationsRatio, localTradedAt: '2026-10-29T15:30:00+09:00' });
  const out = marketWeights([stock('000010', ''), stock('000020', null), stock('000030', '10.00', '1,100')], 10);
  eq(out.count, 1);
  same(out.rows.map((row) => [row.code, row.weightPct]), [['000030', 100]]);
  const flat = marketWeights([stock('000010', ''), stock('000040', '0.00')], 10);
  same(flat.rows.map((row) => [row.code, row.ret1dPct, row.weightPct]), [['000040', 0, 100]]);
});

// News by weight — tiers, the price after the report, Samsung's 조원 table, Korean headlines.
const { homeBriefTiers, briefTier, releaseSession, earningsReaction, reactionText, briefHeadline, parseDartPreliminaryResults, formatKrw } = await import('../src/domain/briefing/event-briefs.js');
const { extendedMovers } = await import('./fetch-event-briefs.mjs');
check('v59.44 tiers: FOMC and the core movers in full, others one line, the rest folded', () => {
  eq(briefTier({ kind: 'fomc' }), 1);
  eq(briefTier({ kind: 'earnings', symbol: 'AMZN' }), 1);
  eq(briefTier({ kind: 'earnings', symbol: 'NOW' }), 2);
  eq(briefTier({ kind: 'earnings', symbol: 'INTC', tier: 2 }), 2);
  const at = (hours) => new Date(nowMs - hours * 3600000).toISOString();
  const art = { schemaVersion: EVENT_BRIEFS_SCHEMA, briefs: [
    { id: 'a', kind: 'earnings', symbol: 'AMZN', status: 'complete', publishedAt: at(2) },
    { id: 'i', kind: 'earnings', symbol: 'INTC', tier: 2, status: 'complete', publishedAt: at(3) },
    { id: 'p', kind: 'earnings', symbol: 'PLTR', tier: 2, status: 'pending', publishedAt: at(3) },
    { id: 'm', kind: 'earnings', symbol: 'META', status: 'complete', publishedAt: at(24 * 8) },
    { id: 'o', kind: 'earnings', symbol: 'ORCL', status: 'complete', publishedAt: at(24 * 40) }] };
  const tiers = homeBriefTiers(art, { nowMs });
  same([tiers.core.map((b) => b.id), tiers.notable.map((b) => b.id), tiers.rest.map((b) => b.id), tiers.restTotal], [['a'], ['i'], ['m'], 1]);
  const busy = homeBriefTiers(art, { nowMs, coreLimit: 0 });
  same(busy.notable.map((b) => b.id), ['a', 'i'], 'a tier-1 report past the card limit stays on the face ahead of tier 2');
  // v59.44 (first live earnings week): FOMC, then core names and 15%+ moves newest first, then the bigger move; 8 lines.
  const mv = (id, symbol, pct, hours) => ({ id, kind: 'earnings', symbol, tier: 2, layer: 'chips-compute', status: 'complete', publishedAt: at(hours), reaction: { basis: 'close', firstPct: pct } });
  const week = { schemaVersion: EVENT_BRIEFS_SCHEMA, briefs: [mv('x1', 'XA', -9, 1), mv('x3', 'XC', -12, 3), mv('x2', 'XB', -21, 5), { id: 'am', kind: 'earnings', symbol: 'AMZN', status: 'complete', publishedAt: at(30) },
    { id: 'fo', kind: 'fomc', status: 'complete', publishedAt: at(40) }, ...Array.from({ length: 12 }, (_, i) => mv(`s${i}`, `S${i}`, 2, 2 + i))] };
  const ranked = homeBriefTiers(week, { nowMs, coreLimit: 3 });
  same([ranked.core.map((b) => b.id), ranked.notable.length, ranked.notable.slice(0, 2).map((b) => b.id), ranked.restTotal], [['fo', 'x2', 'am'], 8, ['x3', 'x1'], 6]);
});
check('v59.44 the session a report trades in', () => {
  same(releaseSession('2026-10-28T20:04:44Z'), { releaseDate: '2026-10-28', afterClose: true, market: 'US' });
  same(releaseSession('2026-10-29T11:00:00Z'), { releaseDate: '2026-10-29', afterClose: false, market: 'US' });
  same(releaseSession('2026-10-28T00:00:00+09:00', { market: 'KR', dateOnly: true }), { releaseDate: '2026-10-28', afterClose: false, market: 'KR' });
});
check('v60.52 the first session after a report is the exchange calendar\'s, not the next bar on file', () => {
  // 11/25 after the close; 11/26 is a US holiday and 11/27 an early close whose bar is missing.
  const gapped = earningsReaction([{ date: '2026-11-25', close: 100 }, { date: '2026-11-30', close: 110 }], releaseSession('2026-11-25T21:30:00Z'));
  same([gapped.firstPct, gapped.firstDate, gapped.firstMissing, gapped.latestDate, gapped.latestPct], [undefined, undefined, '2026-11-27', '2026-11-30', 10]);
  eq(reactionText(gapped), '발표 후 첫 거래일(11/27) 종가 없음, 11/30까지 +10.0%');
  const whole = earningsReaction([{ date: '2026-11-25', close: 100 }, { date: '2026-11-27', close: 105 }, { date: '2026-11-30', close: 110 }], releaseSession('2026-11-25T21:30:00Z'));
  same([whole.firstDate, whole.firstPct, whole.firstMissing], ['2026-11-27', 5, undefined]);
  // A KRX listing reads the KRX calendar: 10/09 (한글날) is closed there and open in New York.
  const krBars = [{ date: '2026-10-07', close: 100 }, { date: '2026-10-08', close: 101 }, { date: '2026-10-12', close: 120 }];
  const kr = earningsReaction(krBars, releaseSession('2026-10-08T07:00:00Z', { market: 'KR' }));
  same([kr.firstDate, kr.firstMissing], ['2026-10-12', undefined]);
  eq(earningsReaction(krBars, { releaseDate: '2026-10-08', afterClose: true, market: 'US' }).firstMissing, '2026-10-09', 'the same bars read on the NYSE calendar miss 10/09');
});
check('v59.44 closes after the report, and the latest trade until a session has closed on it', () => {
  const bars = [{ date: '2026-10-27', close: 100 }, { date: '2026-10-28', close: 110 }, { date: '2026-10-29', close: 99 }, { date: '2026-10-30', close: 104.5 }];
  const after = earningsReaction(bars, { releaseDate: '2026-10-28', afterClose: true });
  same([after.baseClose, after.firstPct, after.latestPct, after.sessions, after.settled], [110, -10, -5, 2, false]);
  eq(reactionText(after), '발표 후 첫 거래일 -10.0%, 2거래일 누적 -5.0%');
  const before = earningsReaction(bars, { releaseDate: '2026-10-28', afterClose: false });
  eq(before.firstPct, 10, 'a pre-market report trades the same day');
  const release = Date.parse('2026-10-29T20:05:00Z');
  const ext = earningsReaction(bars.slice(0, 3), { releaseDate: '2026-10-29', afterClose: true }, { extended: { price: 78.21, atMs: release + 3600000 }, releaseMs: release });
  same([ext.basis, ext.extendedPct, ext.sessions], ['latest-trade', -21, 0]);
  eq(reactionText(ext), '발표 후 최근 체결가 -21.0%(10/30 06:05 체결, 직전 종가 대비)');
  // v60.85 (live RBRK 11/30): 브리핑's after-hours last print -15.2% and this latest trade -17.5% are one close's two
  // moments; the latest trade names its own (12:05:55Z = 12/1 21:05 KST), and a trade without a time stays unstamped.
  eq(reactionText({ basis: 'latest-trade', baseDate: '2026-11-30', baseClose: 116.73, extendedPct: -17.5, extendedAt: '2026-12-01T12:05:55.000Z', sessions: 0 }), '발표 후 최근 체결가 -17.5%(12/1 21:05 체결, 직전 종가 대비)');
  eq(reactionText({ basis: 'latest-trade', extendedPct: -17.5, extendedAt: null }), '발표 후 최근 체결가 -17.5%(직전 종가 대비)');
  eq(earningsReaction(bars.slice(0, 3), { releaseDate: '2026-10-29', afterClose: true }, { extended: { price: 80, atMs: release - 60000 }, releaseMs: release }), null, 'a trade from before the release is not its reaction');
});
check('v59.44 the path after the first day from the third session (X bookmarks 10/30, 3-day rule)', () => {
  eq(reactionText({ basis: 'close', firstPct: -12.6, latestPct: -16.0, sessions: 3 }), '발표 후 첫 거래일 -12.6%, 3거래일 누적 -16.0%, 첫날 뒤에도 더 내림');
  eq(reactionText({ basis: 'close', firstPct: -12.6, latestPct: -8.0, sessions: 4 }), '발표 후 첫 거래일 -12.6%, 4거래일 누적 -8.0%, 첫날 낙폭 일부 되돌림');
  eq(reactionText({ basis: 'close', firstPct: 9.0, latestPct: 9.5, sessions: 3 }), '발표 후 첫 거래일 +9.0%, 3거래일 누적 +9.5%', 'under a point of change says nothing');
  eq(reactionText({ basis: 'close', firstPct: -12.6, latestPct: -16.0, sessions: 2 }), '발표 후 첫 거래일 -12.6%, 2거래일 누적 -16.0%', 'two sessions are too early');
});
const { assembleEarningsSections, EARNINGS_SCHEMA } = await import('./fetch-event-briefs.mjs');
check('v59.44 capex and free cash flow survive the cap of six figures (X bookmarks 10/30, the market priced cash)', () => {
  const lines = ['Revenue $10 billion', 'EPS $1.10', 'Operating income $3 billion', 'Net income $2 billion', 'Operating margin 30%', 'Gross margin 60%', 'Capital expenditures $5 billion', 'Free cash flow $-1 billion'];
  const metrics = ['revenue', 'eps_diluted', 'operating_income', 'net_income', 'margin', 'margin', 'capex', 'free_cash_flow'];
  const figures = lines.map((line, i) => ({ metric: metrics[i], label: line.split(' $')[0].split(' 3')[0], value: (line.match(/-?\$?-?[\d.]+%?(?: billion)?/) || [''])[0], text: '', quote: line }));
  const out = assembleEarningsSections({ figures, segments: [], guidance: [], watch: [] }, lines.join('. '));
  eq(out.figures.length, 6);
  same(out.figures.slice(-2).map((figure) => figure.metric), ['capex', 'free_cash_flow']);
  ok(EARNINGS_SCHEMA.properties.figures.items.properties.metric.enum.includes('free_cash_flow'), 'the schema names the cash metrics');
});
check('v60.46 the quarter consensus is attached to whole-company quarter rows only (POWL 연간 EPS, RGTI 첫 9개월 매출, a segment revenue line)', () => {
  const lines = ['Total revenues for the three months ended September 30, 2026 were $1.4 million', 'Total revenues for the nine months ended September 30, 2026 were $10.9 million',
    'Net income of $82 million, or $2.23 per diluted share', 'Net income of $221 million, or $6.04 per diluted share, in Fiscal 2026', 'Professional services revenue was $1.1 million'];
  const figures = [
    { metric: 'revenue', label: '3분기 매출', value: '$1.4 million', text: '', quote: lines[0] },
    { metric: 'revenue', label: '첫 9개월 매출', value: '$10.9 million', text: '', quote: lines[1] },
    { metric: 'eps_diluted', label: '4분기 희석 EPS', value: '$2.23', text: '', quote: lines[2] },
    { metric: 'eps_diluted', label: '연간 희석 EPS', value: '$6.04', text: '', quote: lines[3] },
    { metric: 'revenue', label: '3분기 전문 서비스 매출', value: '$1.1 million', text: '', quote: lines[4] }];
  const row = { revenueEstimate: 3589808, epsEstimate: 1.5893, estimateLastSeenAt: '2026-11-10T20:00:00Z' };
  const out = assembleEarningsSections({ figures, segments: [], guidance: [], watch: [] }, lines.join('. '), row);
  same(out.figures.map((figure) => figure.estimate ? 'compared' : 'reported'), ['compared', 'reported', 'compared', 'reported', 'reported']);
});
check('v60.46 a pre-report mark is a sighting at or before the release (RGTI 21:05Z release, estimate last seen 22:26Z)', () => {
  const release = '2026-11-10T21:05:21.000Z';
  eq(preReportSeenAt({ estimateFirstSeenAt: '2026-11-08T01:00:00Z', estimateLastSeenAt: '2026-11-10T22:26:53.775Z' }, release), '2026-11-08T01:00:00Z');
  eq(preReportSeenAt({ estimateFirstSeenAt: '2026-11-10T22:00:00Z', estimateLastSeenAt: '2026-11-10T22:26:53.775Z' }, release), null);
  eq(preReportSeenAt({ estimateFirstSeenAt: '2026-11-08T01:00:00Z', estimateLastSeenAt: '2026-11-10T20:00:00Z' }, release), '2026-11-10T20:00:00Z');
  eq(estimateSeenBeforeReport({ seenBeforeReportAt: '2026-11-10T22:26:53.775Z' }, release), null);
});
check('v59.44 Samsung files its table in 조원 with decimals (P2136)', () => {
  const text = '1. 연결실적내용 단위 : 조원, % 구분 당기실적 전기실적 전기대비 전년동기실적 전년동기대비 (26.3Q) (26.2Q) 증감율(%) 흑자적자전환여부 (25.3Q) 증감율(%) 흑자적자전환여부 매출액 당해실적 195.25 171.50 13.85 - 86.06 126.88 - 누계실적 500.63 - - - 239.77 108.80 - 영업이익 당해실적 107.44 89.49 20.06 - 12.17 783.11 - 실적기간 당기실적 2026-07-01 ~ 2026-09-30';
  const parsed = parseDartPreliminaryResults(text);
  same([parsed.unitLabel, parsed.quarter, parsed.accounts.revenue.current, parsed.accounts.operatingIncome.yoyPct], ['조원', '2026년 3분기', 195.25, 783.11]);
  eq(formatKrw(parsed.accounts.revenue.current, parsed.unit), '195.25조원');
});
check('v59.44 a headline is Korean and not the bare label (P2137)', () => {
  const figures = [{ metric: 'revenue', label: '매출', value: '$127.6 billion' }];
  eq(briefHeadline('Alphabet Announces Third Quarter 2026 Results', { nameKo: '알파벳', figures }), '알파벳 실적: 매출 $127.6 billion');
  eq(briefHeadline('마이크로소프트 실적 발표', { nameKo: '마이크로소프트', figures }), '마이크로소프트 실적: 매출 $127.6 billion');
  eq(briefHeadline('클라우드 성장 가속', { nameKo: '아마존', figures }), '클라우드 성장 가속');
  eq(briefHeadline('', { nameKo: '아마존', figures: [] }), '아마존 실적 발표');
});
check('v59.97 a headline with a single Hangul syllable is rebuilt from the figures', () => {
  const figures = [{ metric: 'revenue', label: '매출', value: '$9.2 billion' }];
  eq(briefHeadline('AMD 신 GPU', { nameKo: 'AMD', figures }), 'AMD 실적: 매출 $9.2 billion');
  eq(briefHeadline('AMD 신 GPU', { nameKo: 'AMD', figures: [] }), 'AMD 실적 발표');
});
// The FOMC headline is the model's line only when it reads as Korean (two Hangul syllables, the headline-translation
// gate's rule); otherwise the producer's own dated line is stored.
{
  const withFomcHeadline = (headline) => ({ ...sources, ai: async (body, purpose) => {
    const result = await sources.ai(body, purpose);
    return purpose === 'fomc-statement' && result.json ? { ...result, json: { ...result.json, headline } } : result;
  } });
  const fomcHeadline = async (headline) => (await buildEventBriefs({ ...base, sources: withFomcHeadline(headline), previous: null, nowMs })).briefs.find((brief) => brief.id === 'fomc-2026-10-28')?.headline;
  const english = await fomcHeadline('Fed lowers the target range to 3-1/2 to 3-3/4 percent');
  const oneSyllable = await fomcHeadline('Fed 인 cut');
  const korean = await fomcHeadline('연준, 기준금리 인하');
  check('v59.97 an English FOMC headline with checked numbers is replaced by the dated Korean line', () => eq(english, '10/28 FOMC 결정'));
  check('v59.97 an FOMC headline with one Hangul syllable is replaced by the dated Korean line', () => eq(oneSyllable, '10/28 FOMC 결정'));
  check('v59.97 a Korean FOMC headline is kept', () => eq(korean, '연준, 기준금리 인하'));
  // A brief stored before that gate kept its English headline; the repair pass gives it the dated line without the AI.
  const storedWith = (headline) => ({ ...first, briefs: first.briefs.map((brief) => (brief.id === 'fomc-2026-10-28' ? { ...brief, headline } : brief)) });
  const noAi = { ...sources, ai: async () => { throw new Error('the repair pass called the AI'); } };
  const repairedHeadline = async (headline) => (await buildEventBriefs({ ...base, sources: noAi, previous: storedWith(headline), nowMs: nowMs + 3600000 })).briefs.find((brief) => brief.id === 'fomc-2026-10-28')?.headline;
  const repairedEnglish = await repairedHeadline('Fed lowers the target range to 3-1/2 to 3-3/4 percent');
  const keptKorean = await repairedHeadline('연준, 기준금리 인하');
  check('v59.98 a stored FOMC brief with an English headline is repaired to the dated Korean line', () => eq(repairedEnglish, '10/28 FOMC 결정'));
  check('v59.98 a stored Korean FOMC headline is unchanged by the repair pass', () => eq(keptKorean, '연준, 기준금리 인하'));
}
check('v59.44 the story names join as tier-2 movers with their Korean names', () => {
  const index = { profiles: [{ symbol: 'INTC', name: 'Intel Corporation' }, { symbol: 'MSFT', name: 'Microsoft' }, { symbol: '005930.KS', name: '삼성전자' }, { symbol: 'CRDO', name: 'Credo Technology Group Holding Ltd' }] };
  const movers = extendedMovers(index, { INTC: '인텔' });
  same(movers.map((m) => [m.sym, m.nameKo, m.tier, m.extended]), [['INTC', '인텔', 2, true], ['CRDO', 'Credo Technology', 2, true]]);
});
const { recentMacroReleases } = await import('../src/domain/briefing/macro-releases.js');
check('v59.44 a monthly release of the last two days leads 오늘', () => {
  const macro = { pce: 3.6, _asOf_pce: '2026-09-01', _freshness_pce: 'observed', pceDelta: 0.2, corePce: 3.1, _asOf_corePce: '2026-09-01', _freshness_corePce: 'observed', cpi: 3.7, _asOf_cpi: '2026-09-01', _freshness_cpi: 'observed' };
  const schedules = { 'us-pce': ['2026-09-30', '2026-10-29', '2026-11-25'], 'us-cpi': ['2026-10-14', '2026-11-10'] };
  const rows = recentMacroReleases({ macro, schedules }, { nowMs: Date.parse('2026-10-30T01:00:00Z') });
  same(rows.map((row) => [row.id, row.date, row.next, row.items.map((item) => item.valueText)]), [['us-pce', '2026-10-29', '2026-11-25', ['3.6%', '3.1%']]]);
  eq(recentMacroReleases({ macro, schedules }, { nowMs: Date.parse('2026-11-02T01:00:00Z') }).length, 0, 'two days later the release has moved to 거시');
});
const { epsComparisonBasis } = await import('../src/domain/briefing/event-briefs.js');
check('P2138 a GAAP-labelled EPS is not compared with the adjusted consensus (v59.48: epsComparisonBasis)', () => {
  const eps = (label, text, value = '$1.00') => ({ metric: 'eps_diluted', label, text, value });
  eq(epsComparisonBasis(eps('희석 주당순이익, GAAP', '3분기 GAAP 희석 주당순이익.')), null);
  eq(epsComparisonBasis(eps('희석 주당순이익, non-GAAP', ''))?.basis, 'adjusted');
  eq(epsComparisonBasis(eps('희석 EPS', '보통주 주주 귀속 순이익 기준'))?.basis, 'reported');
  eq(epsComparisonBasis(eps('희석 주당순이익, GAAP', '조정 전 기준')), null, "'조정 전' is the unadjusted figure");
  // v60.85: a value carrying both bases names its adjusted amount; a prior-year amount in the note is not this quarter's.
  eq(epsComparisonBasis(eps('3분기 희석 EPS', '비GAAP 희석 EPS는 전년 동기의 $0.76보다 높습니다.', '$0.75 GAAP; $1.11 non-GAAP'))?.actual, 1.11);
  eq(epsComparisonBasis(eps('희석 EPS', '비GAAP 희석 EPS는 전년 동기의 $0.76보다 높습니다.', '$0.75'))?.actual, 0.75, 'the prior-year amount is not compared');
});
const storyMover = [{ sym: 'INTC', tier: 2, extended: true, nameKo: '인텔', irDomains: [] }];
const watched = await buildEventBriefs({ ...base, previous: null, nowMs, earningsRows: [{ symbol: 'INTC', date: sources.manifest.now.slice(0, 10) }], extended: storyMover });
const rolled = await buildEventBriefs({ ...base, previous: watched, nowMs: nowMs + 2 * 86400000, earningsRows: [], extended: storyMover });
check('v59.44 a story name stays watched after the calendar rolls to the next week', () => {
  ok(watched.reportWatch?.INTC, JSON.stringify(watched.reportWatch));
  eq(rolled.reportWatch?.INTC, watched.reportWatch.INTC);
});
const gaapStored = { schemaVersion: EVENT_BRIEFS_SCHEMA, briefs: [{ id: 'n', kind: 'earnings', symbol: 'NOW', nameKo: '서비스나우', status: 'complete', publishedAt: new Date(nowMs).toISOString(), headline: '서비스나우, 구독 매출 성장',
  figures: [{ metric: 'eps_diluted', label: '희석 주당순이익, GAAP', value: '$0.27', text: '', estimate: { surprisePct: -73.9 } }] }] };
const gaapRepaired = (await buildEventBriefs({ ...base, previous: gaapStored, nowMs })).briefs.find((row) => row.id === 'n');
check('P2138 a stored GAAP comparison is removed on the next run', () => eq(gaapRepaired.figures[0].estimate, undefined));
check('v59.44 weight from the AI chain and the move, not the index weight', () => {
  const at = { kind: 'earnings', tier: 2, layer: 'chips-compute' };
  eq(briefTier({ ...at, symbol: 'INTC', reaction: { basis: 'latest-trade', extendedPct: -21 } }), 1, 'an AI-chain name that moved 8% or more is a card');
  eq(briefTier({ ...at, symbol: 'SNDK', layer: 'memory', reaction: { basis: 'close', firstPct: -5.3 } }), 2);
  eq(briefTier({ ...at, symbol: 'JPM', layer: 'ai-adopter', reaction: { basis: 'close', firstPct: -9 } }), 3, 'outside the AI chain the report is folded');
  eq(briefTier({ kind: 'earnings', symbol: 'MU', reaction: { basis: 'close', firstPct: 9 } }), 1, 'a listed mover moves up the same way');
});
const { provisionalBrief } = await import('./fetch-event-briefs.mjs');
const intcRow = { symbol: 'INTC', date: sources.manifest.now.slice(0, 10), hour: 'amc', epsEstimate: 0.3996, revenueEstimate: 16781909631, epsActual: 0.52, revenueActual: 16513000000 };
const withProvisional = await buildEventBriefs({ ...base, previous: null, nowMs: nowMs + 2 * 3600000, earningsRows: [...base.earningsRows, intcRow], extended: storyMover });
check('v59.44 a reported name shows from the calendar before its filing is summarised', () => {
  const brief = withProvisional.briefs.find((row) => row.symbol === 'INTC');
  same([brief?.status, brief?.basis, brief?.figures?.map((figure) => [figure.value, figure.estimate?.surprisePct])], ['provisional', 'provider', [['$16.51 billion', -1.6], ['$0.52', 30.1]]]);
  ok(!withProvisional.briefs.some((row) => row.id.startsWith('calendar-MSFT')), 'a name with a summarised filing gets no provisional entry');
  eq(provisionalBrief({ ...intcRow, hour: 'bmo' }, storyMover[0]).publishedAt.slice(11, 16), '11:00', 'before the open is 07:00 ET');
});
const { recentMacroReleases: macroDue } = await import('../src/domain/briefing/macro-releases.js');
check('v59.44 a release day is listed even before the figures arrive', () => {
  const rows = macroDue({ macro: { cpi: 3.7, _asOf_cpi: '2026-09-01', _freshness_cpi: 'observed' }, schedules: { 'us-cpi': ['2026-10-14', '2026-11-10'] } }, { nowMs: Date.parse('2026-11-10T14:30:00Z') });
  same(rows.map((row) => [row.id, row.date, !!row.pending]), [['us-cpi', '2026-11-10', true]]);
  eq(macroDue({ macro: {}, schedules: { 'us-cpi': ['2026-11-10'] } }, { nowMs: Date.parse('2026-11-10T12:00:00Z') }).length, 0, 'not before 08:30 ET');
  for (const [date, utcHour] of [['2026-10-14', '12'], ['2026-11-10', '13']]) {
    const input = { macro: {}, schedules: { 'us-cpi': [date] } };
    eq(macroDue(input, { nowMs: Date.parse(`${date}T${utcHour}:29:00Z`) }).length, 0);
    eq(macroDue(input, { nowMs: Date.parse(`${date}T${utcHour}:31:00Z`) })[0]?.pending, true, 'pending starts promptly at 08:30 ET');
  }
});
const { aiChainFlow } = await import('../src/domain/briefing/ai-chain-flow.js');
check('v59.44 the AI chain by group: US members, median, weakest first', () => {
  const themes = [{ id: 'semiconductor', subThemes: [{ name: '메모리', tickers: ['MU', 'SNDK', 'WDC', '000660.KS'] }, { name: '두 종목', tickers: ['A', 'B'] }] }, { id: 'ai_infra', subThemes: [{ name: '네오클라우드', tickers: ['CRWV', 'NBIS', 'IREN'] }] }, { id: 'staples', subThemes: [{ name: '음료', tickers: ['KO', 'PEP', 'MNST'] }] }];
  const r = (sym, ret1d, ret1m) => ({ sym, ret1d, ret1m });
  const flow = aiChainFlow({ themes, rows: [r('MU', -5, -12), r('SNDK', -5.3, -23.6), r('WDC', -1, -8), r('000660.KS', 13, 40), r('CRWV', -5, -30), r('NBIS', -5.7, -27), r('IREN', -4, -20), r('KO', 1, 3), r('PEP', 1, 3), r('MNST', 1, 3), r('A', 1, 1), r('B', 1, 1)] });
  same(flow.groups.map((group) => [group.name, group.ret1d, group.ret1m]), [['네오클라우드', -5, -27], ['메모리', -5, -12]]);
  like(flow.reading, /2개 묶음이 지난 거래일과 한 달 모두 내렸습니다/); // Every group down on both windows reads as one clause
});
sources.manifest.ai['reasons-MSFT'] = { id: 'msg_reasons_msft', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: 'end_turn', usage: { input_tokens: 3000, output_tokens: 200, server_tool_use: { web_search_requests: 1 } },
  content: [{ type: 'server_tool_use', id: 'srvtoolu_1', name: 'web_search', input: { query: 'Microsoft earnings stock reaction' } }, { type: 'web_search_tool_result', tool_use_id: 'srvtoolu_1', content: [{ type: 'web_search_result', url: 'https://www.cnbc.com/msft-q1', title: 'x', encrypted_content: 'enc' }] },
    { type: 'text', text: JSON.stringify({ reasons: [
  { text: 'Azure 성장이 기대에 못 미쳤다는 보도', url: 'https://www.cnbc.com/msft-q1' }, { text: '설비투자 $150 billion 전망', url: 'https://www.cnbc.com/msft-capex' }, { text: '블로그 추측', url: 'https://example.com/x' }] }) }] };
sources.manifest.prices = { MSFT: { bars: [{ date: '2026-10-27', close: 500 }, { date: '2026-10-28', close: 510 }], extended: { price: 525.3, atMs: Date.parse('2026-10-28T21:30:00Z') } } };
const withPrices = await buildEventBriefs({ ...base, previous: first, nowMs: nowMs + 3600000 });
check('v59.44 the producer records the price after the report', () => {
  const brief = withPrices.briefs.find((row) => row.id === msft.id);
  same([brief.reaction?.basis, brief.reaction?.extendedPct, brief.tier], ['latest-trade', 3, 1]);
  // Why it moved: reported reasons on allowed sources only, without unchecked numbers.
  same(brief.reasons?.points?.map((point) => point.text), ['Azure 성장이 기대에 못 미쳤다는 보도']);
  same([brief.reasons?.done, brief.reasons?.basis, brief.reasons?.dropped?.map((drop) => drop.reason).sort()], [true, 'news-report', ['number-not-in-source', 'url-not-allowed']]);
  eq(brief.reasons?.direction, 1);
});
const { REACTION_REPORT_DOMAINS, isNoReasonText, onReportDomain } = await import('../src/domain/briefing/event-briefs.js');
check('v59.44 live run: English release titles and raw thousands are rebuilt; "not found" is not a reason', () => {
  const figures = [{ metric: 'revenue', label: '매출', value: '$11.0 billion' }];
  eq(briefHeadline('샌디스크, Fiscal First Quarter 2027 실적 발표', { nameKo: '샌디스크', figures }), '샌디스크 실적: 매출 $11.0 billion');
  eq(briefHeadline('디지털리얼티, 3분기 매출 $1,902,418천 보고', { nameKo: '디지털리얼티', figures }), '디지털리얼티 실적: 매출 $11.0 billion');
  eq(briefHeadline('마이크로소프트, Azure 성장 39%', { nameKo: '마이크로소프트', figures }), '마이크로소프트, Azure 성장 39%', 'one English word stays');
  eq(isNoReasonText('기대와의 차이가 하락을 이끌었다고 확인할 근거는 찾지 못했습니다.'), true);
  eq(isNoReasonText('4분기 매출 전망이 기대에 못 미쳤다는 보도'), false);
  ok(REACTION_REPORT_DOMAINS.length <= 10 && !REACTION_REPORT_DOMAINS.some((domain) => /aboutamazon|intc|ir\./.test(domain)), 'ten open domains, no company IR');
});
const junkStored = { ...withPrices, briefs: withPrices.briefs.map((row) => (row.id === msft.id ? { ...row, reasons: { ...row.reasons, points: [{ text: '이유를 확인할 근거는 찾지 못했습니다.', url: 'https://www.cnbc.com/x' }], done: true } } : row)) };
// v60.85: searched again after the first retry gap (3 h after the stored search), not on the next 20-minute run.
const junkEarly = await buildEventBriefs({ ...base, previous: junkStored, nowMs: nowMs + 2 * 3600000 });
const junkCleaned = await buildEventBriefs({ ...base, previous: junkStored, nowMs: nowMs + 4 * 3600000 });
check('v59.44 a stored "not found" line is dropped and the reasons are searched again', () => {
  const brief = junkCleaned.briefs.find((row) => row.id === msft.id);
  same([brief.reasons.points.map((point) => point.text), brief.reasons.attempts], [['Azure 성장이 기대에 못 미쳤다는 보도'], 2]);
  const early = junkEarly.briefs.find((row) => row.id === msft.id).reasons;
  same([early.points.length, early.done, early.attempts], [0, false, 1]);
});
const irStored = { ...withPrices, briefs: withPrices.briefs.map((row) => (row.id === msft.id ? { ...row, reasons: { ...row.reasons, points: [{ text: '회사 자료는 가이던스 미달이 하락 원인이었다고 확인해 주지는 않습니다.', url: 'https://investor.example.com/q3' }, { text: '클라우드 매출 성장이 둔화했다는 보도', url: 'https://www.bloomberg.com/x' }], done: true } } : row)) };
const irCleaned = await buildEventBriefs({ ...base, previous: irStored, nowMs: nowMs + 4 * 3600000 });
check('v59.44 (P2140) a stored reason from a company IR page or an outlet off the list is dropped and searched again', () => {
  eq(isNoReasonText('회사 자료는 가이던스 미달이 하락 원인이었다고 확인해 주지는 않습니다.'), true);
  ok(onReportDomain('https://finance.yahoo.com/markets/x') && onReportDomain('https://sg.finance.yahoo.com/news/x') && !onReportDomain('https://ir.aboutamazon.com/x') && !onReportDomain('https://www.bloomberg.com/x') && !onReportDomain('not a url'));
  same(irCleaned.briefs.find((row) => row.id === msft.id).reasons.points.map((point) => point.text), ['Azure 성장이 기대에 못 미쳤다는 보도']);
});
// After hours up, first session down: the reasons are searched once more for the move now shown.
sources.manifest.prices = { MSFT: { bars: [{ date: '2026-10-27', close: 500 }, { date: '2026-10-28', close: 510 }, { date: '2026-10-29', close: 495 }] } };
const reversedRun = await buildEventBriefs({ ...base, previous: withPrices, nowMs: Date.parse('2026-10-29T22:00:00Z') });
const reversedAgain = await buildEventBriefs({ ...base, previous: reversedRun, nowMs: Date.parse('2026-10-29T22:30:00Z') });
check('v59.44 a reversed move gets its reasons searched once more, not every run', () => {
  const brief = reversedRun.briefs.find((row) => row.id === msft.id);
  same([brief.reaction?.basis, brief.reaction?.firstPct, brief.reasons?.direction, brief.reasons?.redone, brief.reasons?.attempts], ['close', -2.9, -1, true, 2]);
  eq(reversedAgain.briefs.find((row) => row.id === msft.id).reasons.attempts, 2);
});
// A provisional stored by an earlier run is replaced when the filing is summarised (one report, one entry).
const storedProvisional = { ...first, briefs: [...first.briefs.filter((row) => row.symbol !== 'MSFT'), provisionalBrief({ symbol: 'MSFT', date: '2026-10-28', hour: 'amc', revenueActual: 1e11, revenueEstimate: 1e11 }, { sym: 'MSFT', tier: 1, nameKo: '마이크로소프트' })] };
const replaced = await buildEventBriefs({ ...base, previous: storedProvisional, nowMs });
check('v59.44 a stored provisional gives way to the summarised filing', () => {
  same(replaced.briefs.filter((row) => row.symbol === 'MSFT').map((row) => row.id), [msft.id]);
});
sources.manifest.prices = { INTC: { bars: [{ date: '2026-10-27', close: 40 }, { date: '2026-10-28', close: 36.8 }] } };
const noHour = await buildEventBriefs({ ...base, previous: null, nowMs: nowMs + 2 * 3600000, earningsRows: [...base.earningsRows, { ...intcRow, hour: '' }], extended: storyMover });
check('v59.44 a report with no hour is not timed against a session', () => {
  eq(provisionalBrief({ ...intcRow, hour: null }, storyMover[0]).timing, 'unknown');
  eq(provisionalBrief(intcRow, storyMover[0]).timing, undefined);
  const brief = noHour.briefs.find((row) => row.symbol === 'INTC');
  same([brief?.status, brief?.reaction], ['provisional', undefined]);
});
// NU said "원문 요약 정리 중" from 11/12 21:05Z for days, as CAMT/NVMI/OKLO did; the wait
// had no bound. A day after the report the headline says the figures are the provider's; a filing found later still wins.
{
  const { PROVISIONAL_SUMMARY_WAIT_MS, overdueProvisional, provisionalWaiting } = await import('../src/domain/briefing/event-briefs.js');
  const nuRow = { ...intcRow, date: sources.manifest.now.slice(0, 10) };
  const opened = await buildEventBriefs({ ...base, previous: null, nowMs: nowMs + 2 * 3600000, earningsRows: [...base.earningsRows, nuRow], extended: storyMover });
  const later = nowMs + PROVISIONAL_SUMMARY_WAIT_MS + 6 * 3600000;
  // The calendar row has rolled off by then (earningsRows without it): the stored brief alone must close.
  const closed = await buildEventBriefs({ ...base, previous: opened, nowMs: later, earningsRows: base.earningsRows, extended: storyMover });
  const stillListed = await buildEventBriefs({ ...base, previous: opened, nowMs: later, earningsRows: [...base.earningsRows, { ...nuRow, revenueActual: 16600000000 }], extended: storyMover });
  check('v60.18 a calendar-only brief stops saying 정리 중 after the wait, with or without its calendar row', () => {
    const before = opened.briefs.find((row) => row.symbol === 'INTC');
    ok(provisionalWaiting(before) && !overdueProvisional(before, Date.parse(opened.generatedAt)), before?.headline);
    for (const run of [closed, stillListed]) {
      const brief = run.briefs.find((row) => row.symbol === 'INTC');
      same([brief?.status, brief?.headline, overdueProvisional(brief, Date.parse(run.generatedAt))], ['provisional', '인텔 실적 발표: 제공처 집계', false]);
      ok(!run.briefs.some((row) => overdueProvisional(row, Date.parse(run.generatedAt))), 'no overdue placeholder in the produced artifact');
    }
    eq(closed.provisionalWaitMs, PROVISIONAL_SUMMARY_WAIT_MS);
  });
}

// A story name that files on 6-K (ASML): its results 6-K is summarised; another 6-K is skipped.
Object.assign(sources.manifest.secTickers, { ASML: 937966 });
sources.manifest.secFilings['937966'] = [{ accession: 'asml-6k-results', form: '6-K', items: '', filingDate: '2026-10-28', acceptedAt: '2026-10-28T05:00:00.000Z' },
  { accession: 'asml-6k-other', form: '6-K', items: '', filingDate: '2026-10-27', acceptedAt: '2026-10-27T05:00:00.000Z' }];
Object.assign(sources.manifest.secExhibits, { 'asml-6k-results': 'msft-ex991.synthetic.txt', 'asml-6k-other': 'fed-statement-20261028.synthetic.txt' });
sources.manifest.ai['earnings-ASML'] = sources.manifest.ai['earnings-MSFT'];
const foreign = await buildEventBriefs({ ...base, previous: null, nowMs, earningsRows: [{ symbol: 'ASML', date: '2026-10-28' }], extended: [{ sym: 'ASML', tier: 2, extended: true, layer: 'semicap-foundry', nameKo: 'ASML', irDomains: [] }] });
check('v59.44 a story name filing on 6-K is matched on its results 6-K only', () => {
  same(foreign.briefs.filter((row) => row.symbol === 'ASML').map((row) => [row.id, row.source?.title]), [['earnings-ASML-asml-6k-results', 'SEC 6-K EX-99.1']]);
});
// v60.18 (weekly audit 2026-11-15, TSM 11/13): TSMC's reviewed third-quarter statements (6-K weeks after the 10/15 release)
// became a "3분기 실적" event on 11/13. The statements carry a review report, a notes section and note-cited line items.
{
  const { looksLikeQuarterlyResults, looksLikeFinancialStatements } = await import('./lib/sec-results-filings.mjs');
  const statements = ['Taiwan Semiconductor Manufacturing Company Limited Consolidated Financial Statements for the Three Months and Nine Months Ended September 30, 2026 and 2025',
    'INDEPENDENT AUDITORS\' REVIEW REPORT', 'CONSOLIDATED STATEMENTS OF COMPREHENSIVE INCOME', 'NET REVENUE (Notes 26 and 37) 1,494,243,284 100 third quarter',
    'INCOME FROM OPERATIONS (Note 37) 876,445,164 59', 'NET INCOME 763,340,827', 'Diluted earnings per share $ 29.43 $ 17.44 (Note 30)',
    'NOTES TO CONSOLIDATED FINANCIAL STATEMENTS'].join('\n');
  const noteCitedOnly = statements.replace("INDEPENDENT AUDITORS' REVIEW REPORT", '').replace('NOTES TO CONSOLIDATED FINANCIAL STATEMENTS', '');
  const release = readFileSync(resolve(fixtureDir, 'msft-ex991.synthetic.txt'), 'utf8');
  check('v60.18 a 6-K of reviewed interim statements is not a results release; the release still is', () => {
    eq(looksLikeQuarterlyResults(statements), false);
    eq(looksLikeFinancialStatements(noteCitedOnly), true, 'three note-cited line items read as statements without the headings');
    eq(looksLikeQuarterlyResults(release), true);
    eq(looksLikeFinancialStatements('Net revenue grew 20% in the third quarter (see Note 1 below).'), false, 'one note mention in a release is not statements');
  });
}

// The market reading is handed the reports whose sessions closed on its US close (the 10/30 reading never saw them).
check('v59.56 earnings context: the close\'s own reports and leaders first, figures and reasons from the brief', () => {
  const brief = (symbol, firstDate, latestPct, extra = {}) => ({ kind: 'earnings', symbol, nameKo: symbol, eventDate: '2026-10-29', reaction: { basis: 'close', firstDate, latestDate: '2026-10-30', latestPct, sessions: firstDate === '2026-10-30' ? 1 : 2 }, ...extra });
  const briefs = { briefs: [
    brief('NOW', '2026-10-29', -30.0),
    brief('INTC', '2026-10-30', -28.6, { figures: [{ metric: 'revenue', label: '매출', value: '$16.5 billion', estimate: { surprisePct: -1.7, basis: 'provider-consensus-reference' } }], guidance: [{ label: '4분기 매출', value: '$15.0 billion to $16.0 billion' }], reasons: { points: [{ text: '다음 분기 전망이 예상에 못 미쳤다.' }] } }),
    brief('AMZN', '2026-10-30', -1.4),
    brief('XYZ', '2026-10-30', 2.0),
    { ...brief('OLD', '2026-10-28', -9), reaction: { basis: 'close', firstDate: '2026-10-28', latestDate: '2026-10-29', latestPct: -9, sessions: 2 } }
  ] };
  const lines = earningsContextLines(briefs, '2026-10-30').split('\n');
  same(lines.map((line) => line.slice(2, line.indexOf('('))), ['AMZN', 'INTC', 'NOW']);
  ok(lines[1].includes('10/30 종가 -28.6%(발표 후 첫 거래일)') && lines[1].includes('매출 $16.5 billion(시장 추정 대비 -1.7%)') && lines[1].includes('4분기 매출 전망 $15.0 billion to $16.0 billion') && lines[1].includes('보도된 이유: 다음 분기'));
  ok(lines[2].includes('발표 후 2거래일 누적'));
  eq(earningsContextSignature(briefs, '2026-10-30'), '2026-10-30:AMZN-1,INTC-29,NOW-30');
  eq(earningsContextLines(briefs, null), '');
});

// v59.56 (X bookmarks 11/01 follow-up 1): SEC cash-flow statements are year-to-date; a quarter is the difference of two
// year-to-date values with the same start and the fourth quarter is the 10-K year minus nine months.
const B = 1e9;
const ENDS = ['03-31', '06-30', '09-30', '12-31'];
function ytdRows(quarterValues, { years = [2024, 2025, 2026], start = (y) => `${y}-01-01`, end = (y, q) => `${y}-${ENDS[q]}` } = {}) {
  const rows = []; let i = 0;
  for (const y of years) {
    let cum = 0;
    for (let q = 0; q < 4 && i < quarterValues.length; q += 1) {
      cum += quarterValues[i++];
      rows.push({ start: start(y), end: end(y, q), val: cum, form: q === 3 ? '10-K' : '10-Q', fp: q === 3 ? 'FY' : `Q${q + 1}`, fy: y, filed: `${q === 3 ? y + 1 : y}-${q === 3 ? '01-30' : ENDS[q].slice(0, 2) + '-28'}`, accn: `a-${y}-${q}` });
    }
  }
  return rows;
}
const companyFacts = (ocfQ, capexQ, { capexConcept = 'PaymentsToAcquirePropertyPlantAndEquipment', extraOcf = [], ...opts } = {}) => ({ facts: { 'us-gaap': {
  NetCashProvidedByUsedInOperatingActivities: { units: { USD: [...ytdRows(ocfQ, opts), ...extraOcf] } },
  [capexConcept]: { units: { USD: ytdRows(capexQ, opts) } } } } });
const ocfQ = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map((x) => x * B);
const capexQ = [5, 5, 6, 6, 7, 8, 9, 10, 11, 12, 13].map((x) => x * B);

check('v59.56 quarterly cash flow: year-to-date differences, Q4 from the 10-K, twelve months and a year earlier', () => {
  const read = issuerCashflow(companyFacts(ocfQ, capexQ));
  eq(read.status, 'ok');
  same(read.quarters.slice(-4).map((q) => [q.end, q.ocf / B, q.capex / B, q.basis]), [['2025-12-31', 17, 10, 'fy-minus-9m'], ['2026-03-31', 18, 11, 'reported'], ['2026-06-30', 19, 12, 'ytd-difference'], ['2026-09-30', 20, 13, 'ytd-difference']]);
  same([read.ttm.start, read.ttm.end, read.ttm.ocf / B, read.ttm.capex / B, read.ttm.fcf / B], ['2025-10-01', '2026-09-30', 74, 46, 28]);
  same([read.ttmYearAgo.end, read.ttmYearAgo.capex / B], ['2025-09-30', 30]);
  eq(read.capexYoyPct, 53.3);
  // 52/53-week years: 91 and 98 days are quarters, 371 days a year; 120 days is none of them.
  same([quartersSpanned('2025-09-28', '2025-12-27'), quartersSpanned('2025-09-28', '2026-01-03'), quartersSpanned('2024-09-29', '2025-10-04'), quartersSpanned('2026-01-01', '2026-04-30')], [1, 1, 4, null]);
});

check('v59.56 quarterly cash flow: a restated comparative wins, a missing link leaves the twelve months out, tags switch', () => {
  const restated = { start: '2026-01-01', end: '2026-06-30', val: 39 * B, form: '10-Q', fp: 'Q3', fy: 2026, filed: '2026-10-28', accn: 'later' };
  eq(issuerCashflow(companyFacts(ocfQ, capexQ, { extraOcf: [restated] })).quarters.find((q) => q.end === '2026-06-30').ocf, 39 * B - 18 * B);
  // No nine-month value for 2026 → Q3 2026 has no quarter, so the last four are not consecutive.
  const gap = companyFacts(ocfQ, capexQ);
  gap.facts['us-gaap'].NetCashProvidedByUsedInOperatingActivities.units.USD = gap.facts['us-gaap'].NetCashProvidedByUsedInOperatingActivities.units.USD.filter((row) => row.end !== '2026-09-30');
  const gapRead = issuerCashflow(gap);
  eq(gapRead.quarters.at(-1).end, '2026-06-30'); eq(gapRead.ttm.end, '2026-06-30');
  eq(issuerCashflow(companyFacts(ocfQ, capexQ, { capexConcept: 'PaymentsToAcquireProductiveAssets' })).ttm.capex, 46 * B);
  eq(issuerCashflow({ facts: { 'us-gaap': {} } }).status, 'no-cashflow-facts');
  // A 20-F or an 8-K exhibit is not a periodic cash-flow statement here.
  const foreign = companyFacts(ocfQ, capexQ); for (const row of foreign.facts['us-gaap'].NetCashProvidedByUsedInOperatingActivities.units.USD) row.form = '20-F';
  eq(issuerCashflow(foreign).status, 'no-cashflow-facts');
});

check('v59.56 big-tech cash flow artifact: hyperscaler total only when all five are in, a failed fetch keeps the previous row', () => {
  const nowMs = Date.parse('2026-11-01T00:00:00Z');
  const all = Object.fromEntries(HYPERSCALERS.map((symbol) => [symbol, companyFacts(ocfQ, capexQ)]));
  const first = buildBigtechCashflow({ factsBySymbol: all, nowMs });
  same([first.hyperscalers.complete, first.hyperscalers.capex / B, first.hyperscalers.ocf / B, first.hyperscalers.capexToOcfPct], [true, 230, 370, 62.2]);
  like(first.summary, /^빅테크 5개사\(MSFT·GOOGL·AMZN·META·ORCL\) 최근 4분기 합계 설비투자 \$230\.0B ÷ 영업현금흐름 \$370\.0B = 62\.2%, 잉여현금흐름 \$140\.0B — 1년 전 51\.7%, 설비투자 \+53\.3%$/);
  const second = buildBigtechCashflow({ factsBySymbol: { ...all, AMZN: new Error('HTTP 503') }, previous: first, nowMs: nowMs + 3600000 });
  const amzn = second.issuers.find((row) => row.symbol === 'AMZN');
  same([amzn.carried, amzn.lastError, amzn.ttm.capex / B, second.hyperscalers.complete], [true, 'HTTP 503', 46, true]);
  const cold = buildBigtechCashflow({ factsBySymbol: { ...all, ORCL: new Error('HTTP 404') }, nowMs });
  same([cold.hyperscalers.complete, cold.hyperscalers.missing, cold.summary], [false, ['ORCL'], '']);
});

check('v59.56 cash-flow lane in the reading: the group line always, an issuer line only for the night\'s reporter, stale data dropped', () => {
  const nowMs = Date.parse('2026-10-31T00:00:00Z');
  const cashflow = buildBigtechCashflow({ factsBySymbol: Object.fromEntries(HYPERSCALERS.map((symbol) => [symbol, companyFacts(ocfQ, capexQ)])), nowMs });
  const briefs = { briefs: [{ kind: 'earnings', symbol: 'AMZN', nameKo: '아마존', eventDate: '2026-10-29', reaction: { basis: 'close', firstDate: '2026-10-30', latestDate: '2026-10-30', latestPct: -1.4, sessions: 1 } }] };
  const lines = cashflowContextLines(cashflow, briefs, '2026-10-30', { nowMs, producer: 'unknown' }).split('\n');
  eq(lines.length, 2);
  like(lines[0], /^- 빅테크 5개사/);
  like(lines[1], /^- AMZN\(아마존\) 2026\.09 분기까지 최근 4분기 영업현금흐름 \$74\.0B · 설비투자 \$46\.0B · 잉여현금흐름 \$28\.0B/);
  eq(cashflowContextLines(cashflow, { briefs: [] }, '2026-10-30', { nowMs, producer: 'unknown' }).split('\n').length, 1);
  // The file's clock is its last filing change: eleven days on, the lines go only without a ledger grade or under a dead producer.
  const later = nowMs + 11 * 86400000;
  eq(cashflowContextLines(cashflow, briefs, '2026-10-30', { nowMs: later, producer: 'unknown' }), '');
  eq(cashflowContextLines(cashflow, briefs, '2026-10-30', { nowMs: later, producer: 'stale' }), '');
  eq(cashflowContextLines(cashflow, briefs, '2026-10-30', { nowMs: later, producer: 'current' }).split('\n').length, 2, 'v60.57 cashflow-liveness: an alive producer keeps the filing lines between filings');
  eq(cashflowContextLines(null, briefs, '2026-10-30', { nowMs, producer: 'current' }), '');
});

// v59.59 (feature audit 2026-11-02, CCJ): a foreign issuer's home-currency release is not compared with the USD consensus.
{
  const { statedReportingCurrency, consensusComparable } = await import('../src/domain/briefing/event-briefs.js');
  check('v59.59 reporting currency: a stated Canadian basis or NT$ amounts are not USD; US$ amounts are; an 8-K is compared as before', () => {
    eq(statedReportingCurrency('All dollar amounts are expressed in Canadian dollars unless otherwise stated. Revenue 619'), 'other');
    eq(statedReportingCurrency('(in millions of U.S. dollars) Revenue 500'), 'USD');
    eq(statedReportingCurrency('net revenue NT$989.9 billion, NT$12, US$33.1 billion'), 'other');
    eq(statedReportingCurrency('net sales US$242.1 million, US$1.2, gross US$0.5'), 'USD');
    eq(consensusComparable({ form: 'SEC 6-K EX-99.1', currency: 'other' }), false);
    eq(consensusComparable({ form: 'SEC 6-K EX-99.1', currency: null }), false);
    eq(consensusComparable({ form: 'SEC 6-K EX-99.1', currency: 'USD' }), true);
    eq(consensusComparable({ form: 'SEC 8-K EX-99.1', currency: null }), true, 'an 8-K mentioning the euro as an exposure keeps its comparison');
  });
  const stored = { id: 'earnings-CCJ-0001193125-26-439858', kind: 'earnings', status: 'complete', basis: 'primary-source', symbol: 'CCJ', nameKo: '카메코', tier: 2, eventDate: '2026-10-30',
    publishedAt: '2026-10-30T11:00:00.000Z', headline: '카메코 3분기 매출 6.19억', details: [], guidance: [], watch: [], dropped: [], ai: [],
    figures: [{ metric: 'revenue', label: '3분기 매출', value: '$619 million', text: '', estimate: { value: 725149094, surprisePct: -14.6, source: 'Finnhub', basis: 'provider-consensus-reference' } }],
    source: { kind: 'T1_OFFICIAL', title: 'SEC 6-K EX-99.1', url: 'https://www.sec.gov/x', accession: '0001193125-26-439858' } };
  const rerun = await buildEventBriefs({ ...base, previous: { ...first, briefs: [...first.briefs, stored] }, nowMs });
  check('v59.59 a stored foreign-issuer brief loses the USD consensus comparison (CCJ C$619M read −14.6% against a USD estimate)', () => {
    const ccj = rerun.briefs.find((brief) => brief.id === stored.id);
    ok(ccj, 'the stored brief is kept');
    eq(ccj.figures[0].estimate, undefined);
    ok(rerun.briefs.find((brief) => brief.id === msft.id)?.figures.some((figure) => figure.estimate), 'a domestic 8-K keeps its comparison');
  });
}

// v59.70 (refactor step 2): the calendar's same-basis actual reaches the brief's estimate, so the briefing line, the
// reaction read and 오늘 (market-day facts, the same calendar row) print one surprise per report.
{
  const { figureSurprise } = await import('../src/domain/briefing/event-briefs.js');
  const row = { ...base.earningsRows[0], epsActual: 4.9, revenueActual: 93000000000 };
  const stamped = await buildEventBriefs({ ...base, previous: first, nowMs, earningsRows: [row] });
  check('v59.70 provider actual stamped on the stored estimate and read by figureSurprise', () => {
    const brief = stamped.briefs.find((candidate) => candidate.id === msft.id);
    const compared = (brief?.figures || []).filter((figure) => figure.estimate);
    ok(compared.length, 'the MSFT brief keeps its comparisons');
    for (const figure of compared) {
      const want = figure.metric === 'revenue' ? row.revenueActual : row.epsActual;
      eq(figure.estimate.providerActual, want, `${figure.metric} providerActual`);
      const read = figureSurprise(figure, brief.figures);
      if (read) eq(read.pct, Math.round(((want - figure.estimate.value) / Math.abs(figure.estimate.value)) * 1000) / 10, `${figure.metric} pct`);
    }
    ok(!first.briefs.find((candidate) => candidate.id === msft.id).figures.some((figure) => figure.estimate?.providerActual != null), 'no actual, nothing stamped');
  });
}

// v59.59 (AI lane refactor): every brief request goes through the shared transport with its lane's registered profile, and
// every prompt carries the shared writing rules (합니다체, Korean names, no value repeated in the text).
{
  const { SHARED_AI_PROFILES, sharedAiPurpose, requestSharedJson } = await import('./lib/ai-shared-analysis.mjs');
  const { prepareAiBudget } = await import('../worker/ai-budget.mjs');
  const { FORMAL_ENDING, PROMPT_RULES } = await import('./lib/ai-prompt-rules.mjs');
  const recorded = await fixtureSources(fixtureDir);
  const bodies = [];
  const replay = recorded.ai.bind(recorded);
  recorded.ai = async (body, purpose) => { bodies.push({ purpose, body }); return replay(body, purpose); };
  const fixtureBase = { sources: recorded, fomcDecisions: recorded.manifest.macroCalendar['us-fomc'], earningsRows: recorded.manifest.earnings, earningsSource: 'Finnhub' };
  const firstRun = await buildEventBriefs({ ...fixtureBase, previous: null, nowMs });
  await buildEventBriefs({ ...fixtureBase, previous: firstRun, nowMs: nowMs + 3 * 3600000 });
  check('v59.59 each event-brief request is a registered purpose and uses its profile (token ceiling, effort, search bound)', () => {
    ok(bodies.length >= 4, `requests: ${bodies.map((row) => row.purpose)}`);
    for (const { purpose, body } of bodies) {
      const entry = sharedAiPurpose(`event-brief-${purpose}`);
      ok(entry, `unregistered purpose event-brief-${purpose}`);
      const profile = SHARED_AI_PROFILES[entry.profile];
      eq(body.output_config.effort, profile.effort, purpose);
      eq(body.thinking.type, 'adaptive', purpose);
      eq(body.stream, false, purpose);
      eq(Boolean(body.tools), entry.profile === 'search', purpose);
      if (entry.profile === 'structured') eq(body.max_tokens, profile.maxOutputTokens, purpose);
      else {
        const [search] = body.tools;
        ok(body.tools.length === 1 && search.type === 'web_search_20250305' && search.max_uses >= 1 && search.max_uses <= 2 && search.allowed_domains.length >= 1 && body.max_tokens <= profile.maxOutputTokens, purpose);
        // A searched request names today's date and the facts to look up; no forced tool call (it cannot combine with thinking).
        ok(/^오늘은 \d{4}-\d{2}-\d{2}\(KST\)이다\. /.test(body.system) && !body.tool_choice, `${purpose}: date and facts in the system prompt`);
      }
      // v61.00: a searched body carries no output format (citations and a JSON-schema format are refused together); its schema is in the system line.
      const searched = (body.tools || []).some((tool) => tool.type === 'web_search_20250305');
      ok(searched ? body.output_config.format === undefined && body.system.includes('JSON 객체 하나만') && body.system.includes('"additionalProperties":false')
        : body.output_config.format?.type === 'json_schema' && body.output_config.format.schema?.additionalProperties === false, `${purpose}: JSON schema ${searched ? 'in the system line' : 'format'}`);
      let admitted = null;
      try { admitted = prepareAiBudget(body, { AI_MAX_OUTPUT_TOKENS: '16000', AI_WEB_SEARCH_ENABLED: 'true' }); } catch (error) { admitted = error.message; }
      ok(typeof admitted === 'object', `${purpose}: the Worker admits the body (${admitted})`);
    }
  });
  check('v59.59 brief prompts state the sentence ending, the no-trade rule, and (structured) Korean names and no repeated value', () => {
    for (const { purpose, body } of bodies) {
      const prompt = body.messages[0].content;
      ok(prompt.includes(FORMAL_ENDING), `${purpose}: ending rule`);
      ok(prompt.includes(PROMPT_RULES.noTradeInstruction), `${purpose}: no-trade rule`);
      if (!body.tools) {
        ok(prompt.includes(PROMPT_RULES.koreanNames), `${purpose}: Korean names`);
        like(prompt, /text에는 value에 쓴 숫자를 다시 쓰거나 다른 단위로 바꿔 쓰지 않는다/, `${purpose}: no repeated value`);
      }
    }
  });
  const sent = [];
  const env = { AIO_AUTOMATION_TOKEN: 'x'.repeat(40), AI_PROXY_URL: 'https://fixture.workers.dev', GITHUB_RUN_ID: '42', GITHUB_RUN_ATTEMPT: '2' };
  const payload = { id: 'msg_x', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: 'end_turn', usage: { input_tokens: 900, output_tokens: 120, server_tool_use: { web_search_requests: 1 } },
    content: [{ type: 'server_tool_use', id: 'srvtoolu_x', name: 'web_search', input: { query: 'x' } }, { type: 'text', text: '{"reasons":[]}' }] };
  const answer = await requestSharedJson(bodies[0].body, { env, purpose: 'event-brief-reasons-NVT', fetchImpl: async (url, init) => { sent.push(init); return new Response(JSON.stringify(payload), { status: 200 }); } });
  const failed = await requestSharedJson(bodies[0].body, { env, purpose: 'event-brief-reasons-NVT', fetchImpl: async () => new Response('{}', { status: 503 }) });
  check('v59.59 the event-brief transport keys each request by lane, run and attempt, and returns the usage counts', () => {
    like(sent[0].headers['X-AIO-Idempotency-Key'], /^event-brief-reasons-NVT-42-2-[0-9a-f-]{36}$/);
    eq(sent[0].redirect, 'error');
    same(answer, { json: { reasons: [] }, usage: { inputTokens: 900, outputTokens: 120, searchCalls: 1 } });
    same(failed, { reason: 'provider-http-503' });
  });
}

// v59.85: the KR weight refresh is due once per KRX session (calendar), not once per KST date — a weekend or holiday
// run keeps the published copy instead of refetching every 20 minutes and rewriting generatedAt.
{
  const { krWeightsDue } = await import('./fetch-kr-index-weights.mjs');
  const due = (iso, asOf) => krWeightsDue({ nowMs: Date.parse(iso), previousAsOf: asOf, hasPrevious: true }).due;
  check('v59.85 KR weights: Sunday after a Friday session is not due', () => eq(due('2026-11-08T14:00:00Z', '2026-11-06'), false));
  check('v59.85 KR weights: Monday 15:50 KST waits for the 16:10 publication', () => eq(due('2026-11-09T06:50:00Z', '2026-11-06'), false));
  check('v59.85 KR weights: Monday 16:15 KST is due', () => eq(due('2026-11-09T07:15:00Z', '2026-11-06'), true));
  check('v59.85 KR weights: a missed session is caught up before the next open', () => eq(due('2026-11-08T23:30:00Z', '2026-11-05'), true));
  check('v59.85 KR weights: the same session is not refetched', () => eq(due('2026-11-09T09:00:00Z', '2026-11-09'), false));
  check('v59.85 KR weights: a missed session is not caught up while the next one trades', () => eq(due('2026-11-10T01:00:00Z', '2026-11-06'), false));
}

// v60.26 (cross-screen, live 2026-11-18): the four earnings cells are decided in the domain and agree with the brief.
{
  const { earningsCells, earningsCellLines } = await import('../src/domain/briefing/earnings-cells.js');
  const { koreanReleaseText } = await import('../src/domain/briefing/event-briefs.js');
  const cellsOf = (brief) => Object.fromEntries((earningsCellLines(earningsCells(brief)) || []).map((cell) => [cell.term, cell]));
  const eps = (value, estimate, extra = {}) => ({ metric: 'eps_diluted', label: '희석 EPS', value, estimate: { value: estimate, surprisePct: 1, basis: 'provider-consensus-reference', actualBasis: 'reported', ...extra } });
  check('v60.26 a latest-trade reaction fills the 주가 반응 cell with its session word (NVDA 11/18 read 없음 beside +4.8%)', () => {
    const nvda = { kind: 'earnings', symbol: 'NVDA', figures: [eps('$1.30', 1.25)], reaction: { basis: 'latest-trade', baseDate: '2026-11-18', extendedPct: 4.8, extendedAt: '2026-11-18T22:30:00Z', sessions: 0 } };
    const cell = cellsOf(nvda)['주가 반응'];
    same(cell?.lines, ['시간외 +4.8%', '11/19 07:30 체결']); // v60.85: the latest trade names its moment (KST)
    eq(cell.direction, 'up');
    ok(earningsCells(nvda).reaction, 'the cell carries the move, so the reaction line under the card is not drawn again');
    const open = { ...nvda, reaction: { ...nvda.reaction, extendedPct: -2.1, extendedAt: '2026-11-19T15:00:00Z' } };
    same(cellsOf(open)['주가 반응'].lines, ['장중 -2.1%', '11/20 00:00 체결']);
  });
  check('v60.26 with no estimate the 발표 cell shows the headline figure and 예상 says 비교 자료 없음 (삼성전자 10/29 read 없음/없음)', () => {
    const samsung = { kind: 'earnings', symbol: '005930.KS', headline: '2026년 3분기 잠정 실적: 영업이익 107.44조원(전분기 대비 +20.06%)',
      figures: [{ metric: 'revenue', label: '매출액', value: '195.25조원' }, { metric: 'operating_income', label: '영업이익', value: '107.44조원' }],
      reaction: { basis: 'close', baseDate: '2026-10-28', firstDate: '2026-10-29', firstPct: -4.1, latestPct: -9.9, sessions: 5 } };
    const cells = cellsOf(samsung);
    same(cells['발표']?.lines, ['영업이익 107.44조원']);
    same(cells['예상']?.lines, ['비교 자료 없음']);
  });
  check('v60.26 a negative EPS reads -$ in both the estimate and the actual (EPS $-0.07 / EPS $(0.12))', () => {
    const loss = { kind: 'earnings', symbol: 'XYZ', figures: [eps('$(0.12)', -0.07, { providerActual: -0.11 })], reaction: { basis: 'close', baseDate: '2026-11-17', firstDate: '2026-11-18', firstPct: -3, latestPct: -3, sessions: 1 } };
    const cells = cellsOf(loss);
    same(cells['예상']?.lines, ['EPS -$0.07']);
    like(cells['발표']?.lines?.[0] || '', /^EPS -\$0\.12 \(.*조정 -\$0\.11 기준\)$/);
    eq(koreanReleaseText('희석 EPS $(0.12)'), '희석 EPS -$0.12');
    eq(koreanReleaseText('$2,825 - $2,875 (단위: 백만 달러)'), '28.3억~28.8억 달러'); // v60.95: a table range with a unit note
  });
  // v60.85 (CRM 12/2 "Slightly above 12%" on a Korean face): a guided value keeps the release's notation, so the qualifier
  // around its number is the reader's to say in Korean; a qualifier on a non-amount ("100 net new employees") stays.
  check('v60.85 the qualifiers on a guided number read in Korean', () => {
    eq(koreanReleaseText('Slightly above 12%'), '12% 약간 상회');
    eq(koreanReleaseText('Slightly above 12% Y/Y'), '전년 대비 12% 약간 상회');
    eq(koreanReleaseText('more than 40%'), '40% 초과');
    eq(koreanReleaseText('at least $750 million'), '최소 7.5억 달러');
    eq(koreanReleaseText('up to 15 bps'), '최대 15bp');
    eq(koreanReleaseText('under 2%, GAAP'), '2% 미만, GAAP');
    eq(koreanReleaseText('$1.300 billion, plus or minus 3%'), '13억 달러, ±3%');
    eq(koreanReleaseText('exceeding 45% year over year'), '전년 대비 45% 초과');
    eq(koreanReleaseText('high-single-digit revenue growth'), '한 자릿수 후반 성장');
    eq(koreanReleaseText('more than 1.85 gigawatts'), 'more than 1.85 gigawatts');
  });
}

report();
console.log('[event-briefs] ok: fixtures');
}, 'code'],
// v60.18 artifact gate: the published file holds no calendar-only brief still saying "정리 중" past the wait, measured at its
// own generatedAt. A file written before the bound existed (no provisionalWaitMs) is reported, not failed: the next
// 20-minute event-briefs run rewrites it under the bound.
['published-artifact', async () => {
  const { readFileSync } = await import('node:fs');
  const { overdueProvisional, PROVISIONAL_SUMMARY_WAIT_MS } = await import('../src/domain/briefing/event-briefs.js');
  const published = JSON.parse(readFileSync(resolve(root, 'public-data/event-briefs.json'), 'utf8'));
  const at = Date.parse(published.generatedAt);
  // A scraped source page that changed shape is reported with its streak (a warning: the refresh gates read this file too).
  for (const [source, record] of Object.entries(published.sourceShape || {})) console.warn(`[event-briefs] ${source} page changed shape since ${record?.failingSince}: ${record?.detail || ''}`);
  const overdue = (published.briefs || []).filter((brief) => overdueProvisional(brief, at))
    .map((brief) => `${brief.id} ${Math.round((at - Date.parse(brief.publishedAt)) / 3600000)}h`);
  if (published.provisionalWaitMs == null) {
    if (overdue.length) console.warn(`[event-briefs] artifact predates the v60.18 placeholder bound; ${overdue.length} overdue placeholder(s) close on the next run: ${overdue.join(', ')}`);
  } else check('v60.18 the published artifact holds no placeholder older than the wait', () => {
    eq(published.provisionalWaitMs, PROVISIONAL_SUMMARY_WAIT_MS);
    same(overdue, []);
  });
  // v60.85: no shown release value whose only English is a number's qualifier (the reader's to translate); a value with
  // other English words (a product or unit noun the reader cannot translate) is listed, not failed.
  const { koreanReleaseText, RELEASE_QUALIFIER_LEFT } = await import('../src/domain/briefing/event-briefs.js');
  const values = (published.briefs || []).flatMap((brief) => ['figures', 'guidance', 'details'].flatMap((key) => (brief[key] || [])
    .map((row) => ({ id: `${brief.symbol} ${row.label}`, text: koreanReleaseText(String(row.value || '').split(/;\s*/)[0]) }))));
  const qualified = values.filter((row) => RELEASE_QUALIFIER_LEFT.test(row.text));
  const onlyQualifier = qualified.filter((row) => !/[A-Za-z]{3,}/.test(row.text.replace(new RegExp(RELEASE_QUALIFIER_LEFT.source, 'gi'), '').replace(/\b(?:GAAP|EPS|RMB|US)\b/g, '')));
  if (qualified.length > onlyQualifier.length) console.warn(`[event-briefs] ${qualified.length - onlyQualifier.length} value(s) keep an English qualifier beside an untranslatable noun: ${qualified.filter((row) => !onlyQualifier.includes(row)).map((row) => `${row.id}: ${row.text}`).slice(0, 5).join(' | ')}`);
  check('v60.85 no shown release value keeps an untranslated number qualifier', () => same(onlyQualifier.map((row) => `${row.id}: ${row.text}`), []));
  // P2147 (QA-EVENT-BRIEF-AMOUNT-01): a unitless table figure ("$1,902,418" in thousands) or "$12.1B" was read at 1/1000
  // scale and printed revenue -99.9%/-100% against consensus. Revenue cannot miss by 99%+ or beat 100-fold; EPS can
  // cross zero (-184.8, -315.7, +1164 are real), so only revenue is bounded.
  const revenueScaleSlips = (briefs) => (briefs || []).flatMap((brief) => (brief.figures || [])
    .filter((row) => row.metric === 'revenue' && Number.isFinite(row.estimate?.surprisePct) && (row.estimate.surprisePct <= -99 || row.estimate.surprisePct >= 9900))
    .map((row) => `${brief.symbol} ${row.label} ${row.value} ${row.estimate.surprisePct}%`));
  check('P2147 revenue-scale predicate: flags a 1/1000 or 100x revenue, keeps sign-crossing EPS', () => same(revenueScaleSlips([
    { symbol: 'DLR', figures: [{ metric: 'revenue', label: '매출', value: '$1,902,418', estimate: { surprisePct: -99.9 } }, { metric: 'revenue', label: '매출', value: '$12.1 billion', estimate: { surprisePct: 99900 } }] },
    { symbol: 'OK', figures: [{ metric: 'revenue', label: '매출', value: '$1.9 billion', estimate: { surprisePct: -98.9 } }, { metric: 'eps_diluted', label: 'EPS', value: '-$0.12', estimate: { surprisePct: -315.7 } }, { metric: 'eps_diluted', label: 'EPS', value: '$0.03', estimate: { surprisePct: -100 } }] },
  ]), ['DLR 매출 $1,902,418 -99.9%', 'DLR 매출 $12.1 billion 99900%']));
  check('P2147 no published revenue comparison is off by a unit scale (<= -99% or >= +9900%)', () => same(revenueScaleSlips(published.briefs), []));
  report();
  console.log('[event-briefs] ok: published artifact');
}, 'data'],
]);
