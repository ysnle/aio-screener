#!/usr/bin/env node
// v60.51 (owner audit 2026-11-23, 오늘·브리핑·뉴스): on 11/23 the S&P 500 rose 4.7% and NVDA 31.5% after Jensen Huang's
// return as Nvidia CEO, yet 오늘의 핵심 said "NVIDIA +31.5% — S&P 500 지수에 +160bp만큼 영향을 줬습니다. 업종이 따르는
// 가격과 같은 방향입니다." with no report beside it, its three headlines were about other stories, and 뉴스's 중요 뉴스
// stopped at 08:00 KST. This gate holds, on fixtures built here (never live public-data):
//   1. a lead move's line states its index pull in %p; with linked reports its top one (the ledger's order: tier, score,
//      materiality) stands as written on the face of 오늘 and 브리핑; with none, the driver price is named instead;
//   2. every figure of those lines is a claim that holds against the ledger;
//   3. a story tied to a lead move outranks a higher-scored unrelated one; "CEO 복귀" is not entertainment, a celebrity
//      comeback still is;
//   4. the important pool rolls to the newest article past the 08:00 cut;
//   5. internal bookkeeping lines are not drawn, and 오늘's stock row is titled for what it holds.
//   node scripts/ci-day-cause-check.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspect } from 'node:util';
import { buildDayAccount, byReportOrder } from '../src/domain/briefing/day-account.js';
import { leadLinkedNews, newsSubjectOf, pickImportantNews, reportAboutMove, rollingNewsPool } from '../src/domain/briefing/news-picks.js';
import { newsStoryLinks } from '../src/domain/briefing/news-story-link.js';
import { renderTickerContext } from '../src/ui/components/ticker-context.js';
import { holdingCauseRow } from '../src/ui/components/portfolio-move-cause.js';
import { holdingMoveFacts, afterCloseReport, holdingReason } from '../src/domain/portfolio/holding-moves.js';
import { isBlacklistedNewsText } from '../src/domain/news/selection.js';
import { renderBriefingDay } from '../src/ui/components/briefing-day.js';
import { EVENT_BRIEFS, INDEX_LONGRUN, MARKET_DAY } from '../src/data/artifact-registry.js';
import { saidIssues, isClaimError } from './lib/claim-validate.mjs';
import { cleanNewsTitle, stripTranslatedColumnLabel } from './lib/news-selection.mjs';
import { headlineForTranslation, translateHeadlines } from './producer/market-narrative.mjs';
import { ledgerFacts } from './lib/claim-facts.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = (file) => readFileSync(resolve(root, file), 'utf8');
const failures = [];
const why = (error) => (error?.generatedMessage === false && 'actual' in error ? `${error.message}: actual ${inspect(error.actual)}, expected ${inspect(error.expected)}` : String(error?.message));
const pending = [];
const failed = (label, error) => { failures.push(label); console.log(`  FAIL ${label}\n       ${why(error).replace(/\s+/g, ' ').slice(0, 600)}`); };
const check = (label, fn) => {
  try {
    const result = fn();
    if (result?.then) pending.push(result.then(() => console.log(`  ok  ${label}`), (error) => failed(label, error)));
    else console.log(`  ok  ${label}`);
  } catch (error) { failed(label, error); }
};

// A minimal DOM: enough for the two components to render their faces into text (details/summary included).
function fakeDocument(ids) {
  const node = (tag) => ({
    tag, children: [], className: '', title: '', hidden: false, id: '', dataset: {}, style: { setProperty() {} }, _text: '',
    setAttribute() {}, append(...kids) { this.children.push(...kids); }, replaceChildren(...kids) { this.children = kids; },
    after() {}, remove() {}, querySelector: () => null,
    set textContent(value) { this._text = String(value); this.children = []; },
    get textContent() { return this._text + this.children.map((kid) => kid.textContent).join(' '); }
  });
  const byId = Object.fromEntries(ids.map((id) => [id, node('section')]));
  return { createElement: node, createTextNode: text => Object.assign(node('#text'), { textContent: text }),
    getElementById: (id) => byId[id] || null, byId };
}
// The face is what is not inside a <details> fold.
const faceText = (n) => (n.tag === 'details' ? '' : n._text + ' ' + n.children.map(faceText).join(' '));

// ── 1–2. The day account on a fixture ledger of the 11/23 shape.
const D = '2026-11-23';
const ledger = (withReports, extra = []) => {
  const report = (id, extra) => ({ id, kind: 'headline', date: D, subjects: ['NVDA'], rank: 'lead', materiality: 80, ...extra });
  const facts = [
    { id: `price:spx:${D}`, kind: 'price', asset: 'spx', label: 'S&P 500', date: D, change: 4.73, z: 5, rank: 'lead', materiality: 100 },
    { id: `price:soxx:${D}`, kind: 'price', asset: 'soxx', label: '반도체(SOXX)', date: D, change: 13.63, z: 4, rank: 'lead', materiality: 95 },
    { id: `stock:NVDA:${D}`, kind: 'stock-move', subjects: ['NVDA'], label: 'NVIDIA', date: D, change: 31.48, z: 8, indexBp: 160.2, themes: ['semiconductor'], sector: 'Technology',
      rank: 'lead', materiality: 100, explainedBy: withReports ? ['subject', 'driver'] : ['driver'] },
    { id: `group:theme:semiconductor:${D}`, kind: 'group-move', group: 'theme:semiconductor', label: '반도체', date: D, change: 13.49, members: ['NVDA', 'AMD', 'INTC'],
      leaders: [{ sym: 'NVDA', change: 31.48 }, { sym: 'AMD', change: 20.4 }], rank: 'lead', materiality: 100, explainedBy: ['member', 'driver'] },
    { id: `stock:AAPL:${D}`, kind: 'stock-move', subjects: ['AAPL'], label: 'Apple', date: D, change: 1.9, z: 0.9, indexBp: 15.9, rank: 'major', materiality: 48, explainedBy: [] },
    // Three linked reports, listed out of the ledger's order: a company memo (unrated), a tier-2 wire with the higher
    // score, and the tier-1 wrap, which is the one shown.
    ...(withReports ? [
      report('memo:NVDA:0', { title: 'Nvidia shares jump', titleKo: '엔비디아 주가 급등', at: '2026-11-23T15:00:00.000Z', tier: null, score: null, materiality: 90, src: { kind: 'company-news' } }),
      report('headline:yonhap', { title: '뉴욕증시, 젠슨 황 엔비디아 CEO 재임명에 상승 출발', at: '2026-11-23T14:45:32.000Z', tier: 2, score: 90, src: { kind: 'news', link: 'https://fixture.invalid/yonhap' } }),
      report('headline:huang', { title: 'Stocks Soar as Huang’s Nvidia Return Fuels AI Bets: Markets Wrap', titleKo: '황의 엔비디아 복귀가 AI 베팅에 불을 지피며 주가 급등: 시장 마감',
        at: '2026-11-23T21:11:01.000Z', tier: 1, score: 81, src: { kind: 'news', link: 'https://fixture.invalid/huang' } }),
      // A tier-1 report naming a member that did not lead the group, with no word for the move.
      report('headline:intc', { subjects: ['INTC'], title: 'Intel, Meta among AI stocks hedge funds are buying - Goldman', titleKo: '헤지펀드가 매수하는 AI 주식에 Intel, Meta 포함 - Goldman',
        at: '2026-11-23T16:00:00.000Z', tier: 1, score: 95, src: { kind: 'news' } })
    ] : []),
    ...extra
  ];
  const links = [
    ...(withReports ? ['memo:NVDA:0', 'headline:yonhap', 'headline:huang'].map((from) => ({ from, to: `stock:NVDA:${D}`, basis: 'subject' })) : []),
    { from: `price:soxx:${D}`, to: `stock:NVDA:${D}`, basis: 'driver' }, { from: `price:soxx:${D}`, to: `group:theme:semiconductor:${D}`, basis: 'driver' },
    { from: `stock:NVDA:${D}`, to: `group:theme:semiconductor:${D}`, basis: 'member' }
  ];
  return { schemaVersion: 'market-day.v1', generatedAt: '2026-11-24T00:52:00.000Z', sessions: { us: D }, facts, links,
    threads: [{ id: `thread:stock:NVDA:${D}`, lead: `stock:NVDA:${D}`, facts: [`stock:NVDA:${D}`, `group:theme:semiconductor:${D}`] }] };
};
const told = buildDayAccount(ledger(true));
const bare = buildDayAccount(ledger(false));
const nvda = (account) => account.stories.find((story) => story.id === `story:stock:NVDA:${D}`) || {};
const HUANG = '황의 엔비디아 복귀가 AI 베팅에 불을 지피며 주가 급등: 시장 마감';

check('v60.51 C3 a lead move states its pull in %p and carries its top linked report as written', () => {
  assert.equal(nvda(told).line, 'S&P 500을 1.6%p 끌어올렸습니다.', 'v60.51 C3 NVDA line');
  assert.equal(nvda(told).report?.title, HUANG, 'v60.51 C3 NVDA top report');
  assert.deepEqual(nvda(told).evidence.map((row) => row.title), [HUANG, '뉴욕증시, 젠슨 황 엔비디아 CEO 재임명에 상승 출발', '엔비디아 주가 급등'], 'v60.51 C3 report order');
});
check('v60.51 C3 the report order is the ledger\'s: tier first, then score, then materiality', () => {
  const rows = [{ id: 'a', tier: 2, score: 95 }, { id: 'b', tier: 1, score: 60 }, { id: 'c', tier: null, score: 99, materiality: 99 }, { id: 'd', tier: 1, score: 70 }];
  assert.deepEqual([...rows].sort(byReportOrder).map((row) => row.id), ['d', 'b', 'a', 'c'], 'v60.51 C3 byReportOrder');
});
check('v60.51 C3 no linked report: no report line, the driver price named with its move', () => {
  assert.equal(nvda(bare).line, 'S&P 500을 1.6%p 끌어올렸습니다. 반도체(SOXX) +13.6%와 같은 방향입니다.', 'v60.51 C3 NVDA line without a report');
  assert.equal(nvda(bare).report, null, 'v60.51 C3 no report');
  assert.equal(told.stories.find((story) => story.rank !== 'lead')?.report ?? null, null, 'v60.51 C3 only a lead story carries a face report');
});
check('v60.51 C3 a group shows a report only when it is about the group\'s move', () => {
  const semis = (account) => account.stories.find((story) => story.id === `story:group:theme:semiconductor:${D}`) || {};
  // The member report with no move word stays folded; the lead stock's report is the lead stock's line: no group line.
  assert.equal(semis(told).report, null, 'v60.51 C3 반도체 shows no unrelated report');
  const amd = (id, at, titleKo) => ({ id, kind: 'headline', date: at.slice(0, 10), subjects: ['AMD'], rank: 'major', materiality: 40, title: 'AMD shares', titleKo, at, tier: 1, score: 90, src: { kind: 'news' } });
  const withLeader = buildDayAccount(ledger(true, [amd('headline:amd-old', '2026-11-19T15:00:00.000Z', 'AMD 주가 급등, 지난주 랠리'), amd('headline:amd', '2026-11-23T18:00:00.000Z', 'AMD 주가 급등')]));
  assert.equal(semis(withLeader).report?.title, 'AMD 주가 급등', 'v60.51 C3 a leader\'s report inside the session window');
  assert.equal(nvda(withLeader).report?.title, HUANG, 'v60.51 C3 NVDA keeps its own');
});
check('v60.51 C1 no internal wording and no bp-of-index unit in any story', () => {
  const text = [told, bare].flatMap((account) => [account.opening, ...[...account.stories, ...account.more].flatMap((story) => [story.title, story.line, ...story.why])]).join(' ');
  assert.equal(/업종이 따르는 가격|bp만큼|지수에 [+-]?\d+bp/.test(text), false, `v60.51 C1 wording ${text}`);
});
check('v60.51 C3 every figure of the told account is a claim that holds against the ledger', () => {
  const facts = ledgerFacts(ledger(true));
  const parts = [{ text: told.opening, claims: told.claims.opening }, ...[...told.stories, ...told.more].map((story) => ({ text: [story.title, story.line, ...story.why].join(' '), claims: story.claims }))];
  const errors = parts.flatMap((part) => saidIssues(part, facts).filter(isClaimError).map((issue) => `${issue.check}: ${issue.message}`));
  assert.deepEqual(errors, [], 'v60.51 C3 claim errors');
});
check('C3 브리핑 links the lead report to 뉴스 from the visible move', () => {
  // v60.85: 오늘's 오늘의 핵심 merged into its 왜 block (why-rows.js, one row per company with the report's link).
  const brief = fakeDocument(['briefing-day', 'briefing-day-title', 'briefing-day-opening', 'briefing-day-stories', 'briefing-day-folds']);
  renderBriefingDay({ documentRef: brief, root: { [MARKET_DAY.key]: ledger(true), [EVENT_BRIEFS.key]: { briefs: [] }, [INDEX_LONGRUN.key]: {} } });
  const stories = brief.byId['briefing-day-stories'];
  assert.match(faceText(stories), /엔비디아\s+반도체 동반 급등\s+[+]31[.]5%\s+기사 → 뉴스/u, 'C3 visible Korean move and report link');
  const link = stories.children.flatMap(row => row.children.flatMap(child => child.children))
    .find(node => node.dataset.action === 'showPage' && node.dataset.arg === 'market-news');
  assert.equal(link?.dataset.view, 'main');
  assert.match(link.title, /엔비디아 주가 급등/u);
  // v60.85: one cause phrase per row; the other reports are not listed on the face.
  assert.equal(/다른 보도/.test(stories.textContent), false, 'v60.85 브리핑 rows carry one report');
});

check('v60.51 C3 an outlet column label leaves the headline and its stored translation, a colon inside stays', () => {
  const wrap = 'Stocks Soar as Huang’s Nvidia Return Fuels AI Bets: Markets Wrap';
  assert.equal(cleanNewsTitle(`${wrap} - Bloomberg.com`, 'Bloomberg.com'), 'Stocks Soar as Huang’s Nvidia Return Fuels AI Bets', 'v60.51 C3 bundle title');
  assert.equal(headlineForTranslation(wrap), 'Stocks Soar as Huang’s Nvidia Return Fuels AI Bets', 'v60.51 C3 sent for translation');
  assert.equal(stripTranslatedColumnLabel(wrap, `${HUANG}`), '황의 엔비디아 복귀가 AI 베팅에 불을 지피며 주가 급등', 'v60.51 C3 stored translation');
  assert.equal(stripTranslatedColumnLabel('뉴욕증시 동향: 시장 마감', '뉴욕증시 동향: 시장 마감'), '뉴욕증시 동향: 시장 마감', 'v60.51 C3 a Korean original keeps its words');
  assert.equal(cleanNewsTitle('Fed: Rates on hold as inflation cools', ''), 'Fed: Rates on hold as inflation cools', 'v60.51 C3 a colon inside stays');
});
check('v60.51 C3 a stored translation is reused under the cleaned title without the label', async () => {
  const items = [{ title: 'Stocks Soar as Huang’s Nvidia Return Fuels AI Bets' }];
  const run = await translateHeadlines(items, { previous: [{ title: 'Stocks Soar as Huang’s Nvidia Return Fuels AI Bets: Markets Wrap', titleKo: HUANG }] });
  assert.equal(run.reused, 1, 'v60.51 C3 reused');
  assert.equal(items[0].titleKo, '황의 엔비디아 복귀가 AI 베팅에 불을 지피며 주가 급등', 'v60.51 C3 reused translation');
});

// ── 2b. One rule for the report of a move: the 종목 header uses the same one as 오늘·브리핑.
check('v60.51 the 종목 header shows a report only when it is about the move, and the move either way', () => {
  const rows = [
    { title: 'Bessent says US is demanding answers on Nvidia chip sales to China', titleKo: '베선트, 미국이 Nvidia의 중국 칩 판매와 관련해 답변을 요구하고 있다고 밝혀', pubDate: '2026-11-22T17:53:00Z', tier: 1, score: 90, link: 'https://fixture.invalid/bessent' },
    { title: 'Stocks Soar as Huang’s Nvidia Return Fuels AI Bets', titleKo: '황의 엔비디아 복귀가 AI 베팅에 불을 지피며 주가 급등', pubDate: '2026-11-23T21:11:01Z', tier: 1, score: 81, link: 'https://fixture.invalid/huang' },
    { title: 'Micron sets date for its quarterly report', titleKo: '마이크론, 분기 실적 발표일 공개', pubDate: '2026-11-23T13:00:00Z', tier: 1, score: 70, link: 'https://fixture.invalid/mu' }
  ];
  const header = (symbol, name, ret1d) => {
    const doc = fakeDocument([]);
    const host = doc.createElement('div');
    renderTickerContext(doc, host, { root: { _serverNewsIntraday: rows }, store: null, symbol, name, row: { factorSessionDate: D, ret1d } });
    return host.textContent.replace(/\s+/g, ' ').trim();
  };
  const nv = header('NVDA', 'NVIDIA', 31.48);
  assert.match(nv, /11\/23 \+31\.5%/, 'v60.51 NVDA move');
  assert.match(nv, /황의 엔비디아 복귀가 AI 베팅에 불을 지피며 주가 급등/, 'v60.51 NVDA report about the move');
  assert.equal(/베선트/.test(nv), false, 'v60.51 a report that states no move is not the move\'s report');
  // v60.85 (replay 12/3, DESIGN §1.6): with no report about the move the head prints the move only; "원인 보도 없음" is
  // never on the face.
  // v60.86: the head is a sentence (stock-read-lead.js stockHead); with nothing else known it states the move alone.
  assert.equal(header('MU', 'Micron Technology', 19.04), '11/23 +19.0% 올랐습니다.', 'v60.51 MU: the move prints, no report line');
  assert.equal(reportAboutMove({ title: "Shares fall. Here's one way to play it", at: '2026-11-23T18:00:00Z' }, { session: D, change: -2 }), null, 'A trading idea does not explain the fall');
  assert.equal(reportAboutMove({ title: 'Nvidia shares fall', at: '2026-11-23T18:00:00Z' }, { session: D, change: null })?.recap, false, 'v60.51 unknown move, before the close');
  assert.equal(reportAboutMove({ title: 'Nvidia shares fall', at: '2026-11-23T22:00:00Z' }, { session: D, change: null }), null, 'v60.51 unknown move, after the close');
});

check('v60.59 포트폴리오 a held stock\'s ledger move carries the report about it as 움직인 이유, by the 종목 header\'s rule', () => {
  const rows = [{ title: 'Stocks Soar as Huang’s Nvidia Return Fuels AI Bets', titleKo: HUANG, pubDate: '2026-11-23T21:11:01Z', tier: 1, score: 81, link: 'https://fixture.invalid/huang' }];
  const day = ledger(true);
  const held = ['NVDA', 'AAPL', 'MSFT']; // fixture holdings, never real ones
  const moves = holdingMoveFacts(day, held);
  assert.deepEqual([...moves.keys()], ['NVDA', 'AAPL'], 'v60.59 holding moves only for holdings the ledger moved');
  const doc = fakeDocument([]);
  const line = holdingCauseRow(doc, { _serverNewsIntraday: rows }, null, { symbol: 'NVDA', move: moves.get('NVDA'), colSpan: 10 });
  assert.ok(line, 'v60.59 holding cause row drawn');
  const text = line.textContent.replace(/\s+/g, ' ').trim();
  // v60.85 (replay 12/3 phone): a short reason phrase — the session, the move, at most 40 characters of the event with the
  // link on the phrase only.
  assert.match(text, /^11\/23 \+31\.5% 황의 엔비디아 복귀가/, 'v60.59 holding cause line: move, then the event phrase');
  assert.ok(text.length <= '11/23 +31.5% '.length + 40, `v60.85 holding cause phrase at most 40 characters: ${text}`);
  assert.equal(holdingCauseRow(doc, { _serverNewsIntraday: rows }, null, { symbol: 'AAPL', move: moves.get('AAPL'), colSpan: 10 }), null, 'v60.59 holding cause no report about the move, no line');
  assert.equal(holdingMoveFacts(day, []).size, 0, 'v60.59 holding cause no holding, nothing');
  // Round 14-5: a report day whose move did not stand out (MRVL 12/1 +6.0%) is a company-event fact; the row still names it.
  const event = holdingMoveFacts({ sessions: { us: D }, facts: [{ kind: 'company-event', subjects: ['MRVL'], date: D, change: 6.03, label: '마벨' }] }, ['MRVL']).get('MRVL');
  assert.equal(event?.change, 6.03, 'v60.85 holding cause a company event on the basis session carries the move');
  // MRVL 12/1: the +6.0% regular session came before its after-close report; a headline published after that close
  // (12/2 07:39 KST, the report's) is no reason for it. A headline inside the session still is.
  const mrvlBriefs = { briefs: [{ kind: 'earnings', symbol: 'MRVL', eventDate: '2026-12-01', publishedAt: '2026-12-01T21:06:11.000Z' }] };
  const afterClose = afterCloseReport(mrvlBriefs, 'mrvl', '2026-12-01');
  assert.equal(afterClose?.symbol, 'MRVL', 'v60.85 holding cause an after-close report of the session is found');
  assert.equal(afterCloseReport(mrvlBriefs, 'MRVL', '2026-11-28'), null, 'v60.85 holding cause another day has no after-close report');
  assert.equal(holdingReason({ kind: 'news', recap: true }, afterClose), null, 'v60.85 holding cause a headline after the close of an after-close report is not the reason');
  assert.equal(holdingReason({ kind: 'news', recap: false }, afterClose)?.recap, false, 'v60.85 holding cause a headline inside the session stays the reason');
  assert.equal(holdingReason({ kind: 'news', recap: true }, null)?.recap, true, 'v60.85 holding cause a recap without a report after the close stays');
  assert.equal(holdingMoveFacts({ ...day, sessions: { us: '2026-11-24' } }, held).size, 0, 'v60.59 holding cause another session\'s move is not the basis session\'s');
  // One definition: the cause-line helpers live in move-news.js only.
  assert.equal(/export function (?:moveNewsList|companyMoveRow|symbolNames)\b/.test(source('src/ui/components/market-timeline.js')), false, 'v60.59 move-news helpers left market-timeline.js');
  assert.match(source('src/ui/pages/portfolio.js'), /holdingCauseRow\(/, 'v60.59 포트폴리오 draws holdingCauseRow');
  assert.equal(/console\.|localStorage|sessionStorage/.test(source('src/ui/components/portfolio-move-cause.js') + source('src/domain/portfolio/holding-moves.js')), false, 'v60.59 holding cause writes nothing about holdings');
});

// ── 3. Market-impact order and the blacklist.
check('v60.51 C7 a story tied to a lead move outranks a higher-scored unrelated one', () => {
  const unrelated = { title: 'Korean bond yields fall', titleKo: '국고채 금리 일제히 하락', link: 'https://fixture.invalid/kr', topic: 'kr', score: 75 };
  const huang = { title: 'Stocks Soar as Huang’s Nvidia Return Fuels AI Bets: Markets Wrap', titleKo: '황의 엔비디아 복귀가 AI 베팅에 불을 지피며 주가 급등', link: 'https://fixture.invalid/huang', topic: 'macro', score: 70 };
  assert.equal(pickImportantNews([unrelated, huang], 1)[0]?.link, unrelated.link, 'v60.51 C7 without the ledger the score decides');
  assert.equal(pickImportantNews([unrelated, huang], 1, { linked: leadLinkedNews(ledger(true)) })[0]?.link, huang.link, 'v60.51 C7 with the ledger the linked story leads');
  assert.equal(pickImportantNews([unrelated, huang], 1, { linked: leadLinkedNews(ledger(false)) })[0]?.link, unrelated.link, 'v60.51 C7 no link, no lift');
});
check('v60.85 C8 the important list holds one story per ledger company across topics', () => {
  const day = { facts: [{ id: 'm:CRM', kind: 'stock-move', subjects: ['CRM'], label: 'Salesforce' }] };
  const pool = [
    { title: 'Salesforce stock sinks 10% on weak forecast', link: 'https://fixture.invalid/1', topic: 'earnings', score: 78 },
    { title: 'Salesforce guidance cut weighs on software', link: 'https://fixture.invalid/2', topic: 'equity', score: 74 },
    { title: 'Treasury yields rise', link: 'https://fixture.invalid/3', topic: 'macro', score: 70 }
  ];
  assert.deepEqual(pickImportantNews(pool, 3).map((row) => row.link.slice(-1)), ['1', '2', '3'], 'v60.85 C8 without the ledger topics alone decide');
  assert.deepEqual(pickImportantNews(pool, 3, { subject: newsSubjectOf(day) }).map((row) => row.link.slice(-1)), ['1', '3'], 'v60.85 C8 the second Salesforce story leaves; the producer score keeps the first');
});
check('v60.51 C7 a CEO-return headline is not dropped as entertainment; a celebrity comeback still is', () => {
  assert.equal(isBlacklistedNewsText('Stocks Soar as Huang’s Nvidia Return Fuels AI Bets 황의 엔비디아 복귀가 AI 베팅에 불을 지피며 주가 급등'), false, 'v60.51 C7 CEO 복귀');
  assert.equal(isBlacklistedNewsText('코스피 5000선 복귀… SK하이닉스 4%대 상승'), false, 'v60.51 C7 index level 복귀');
  assert.equal(isBlacklistedNewsText('배우 김씨 드라마 복귀'), true, 'v60.51 C7 actor comeback');
  assert.equal(isBlacklistedNewsText('걸그룹 컴백, 3년 만에 무대 복귀'), true, 'v60.51 C7 idol comeback');
});

// ── 4. The rolling pool.
check('v60.51 D1 importance rolls past the 08:00 cut to the newest article', () => {
  const bundle = [
    { title: 'morning wrap', link: 'https://fixture.invalid/a', topic: 'macro', score: 70, pubDate: 'Mon, 23 Nov 2026 01:30:00 GMT' },
    { title: 'old story', link: 'https://fixture.invalid/b', topic: 'geo', score: 60, pubDate: 'Sun, 22 Nov 2026 23:10:00 GMT' }
  ];
  const later = [{ title: 'evening futures rebound', link: 'https://fixture.invalid/c', topic: 'macro', score: 80, publishedAt: '2026-11-23T23:40:00.000Z', provisional: true }];
  const pool = rollingNewsPool(bundle, later);
  assert.deepEqual(pool.map((row) => row.link), ['https://fixture.invalid/a', 'https://fixture.invalid/c'], 'v60.51 D1 the 24 hours before the newest article');
  assert.equal(pickImportantNews(pool, 2)[0]?.link, 'https://fixture.invalid/c', 'v60.51 D1 the evening story is ranked');
  assert.equal(pool.find((row) => row.link.endsWith('/c'))?.pubDate, '2026-11-23T23:40:00.000Z', 'v60.51 D1 a later row carries its time as pubDate');
});
check('v60.51 D1 the 뉴스 shell no longer says the list stops at 08:00', () => {
  assert.equal(/id="news-window-label">24시간 · 08:00 KST</.test(source('index.html')), false, 'v60.51 D1 news subtitle');
});
check('v60.85 the 뉴스 subtitle states the range of the pool 중요 뉴스 ranks, not the 08:00 cycle', async () => {
  const { newsWindowText } = await import('../src/ui/pages/news.js');
  const pool = rollingNewsPool([{ pubDate: '2026-11-30T23:30:00Z' }, { pubDate: '2026-11-30T05:00:00Z' }], [{ publishedAt: '2026-12-01T12:27:00Z' }]);
  assert.equal(newsWindowText(pool, { cycle: '11/30 08:00 ~ 12/1 08:00 KST 기사' }), '12/1 08:30 ~ 12/1 21:27 KST 기사', 'v60.85 the newest article ends the stated window');
  assert.equal(newsWindowText([], { cycle: '11/30 08:00 ~ 12/1 08:00 KST 기사', note: ' — 이번 12/2 08:00 수집본은 아직 없습니다' }), '11/30 08:00 ~ 12/1 08:00 KST 기사 — 이번 12/2 08:00 수집본은 아직 없습니다', 'v60.85 no pool: the cycle and its note');
});

// ── 5. Bookkeeping lines and the stock row title.
check('v60.51 C6 브리핑 draws no "이유가 확인되지 않은" heading and no fact count', () => {
  const day = source('src/ui/components/briefing-day.js');
  assert.equal(/이유가 확인되지 않은|확인한 발표·기사/.test(day), false, 'v60.51 C6 briefing-day.js');
});

// ── 6. A card's tie to the day's story (뉴스): the moves its headline is linked to.
check('v60.57 news-story-link a subject link names the move; a topic-only link names none', () => {
  const links = newsStoryLinks(ledger(true));
  const huang = { title: 'Stocks Soar as Huang’s Nvidia Return Fuels AI Bets: Markets Wrap', link: 'https://fixture.invalid/huang' };
  assert.deepEqual(links(huang)?.moves.map((move) => move.said.text), ['NVIDIA +31.5%'], 'v60.57 news-story-link subject link');
  assert.equal(links(huang).moves[0].said.claims[0].asOf, D, 'v60.57 news-story-link the move is dated to its session');
  const topical = ledger(true, [{ id: 'headline:chips', kind: 'headline', date: D, title: 'Chip stocks in focus', src: { kind: 'news', link: 'https://fixture.invalid/chips' } }]);
  topical.links.push({ from: 'headline:chips', to: `group:theme:semiconductor:${D}`, basis: 'topic' });
  assert.equal(newsStoryLinks(topical)({ title: 'Chip stocks in focus', link: 'https://fixture.invalid/chips' }), null, 'v60.57 news-story-link topic-only link');
});
check('v60.57 news-story-link two moves in materiality order, at most two', () => {
  const day = ledger(true);
  day.links.push(...[`price:soxx:${D}`, `group:theme:semiconductor:${D}`, `stock:AAPL:${D}`].map((to) => ({ from: 'headline:huang', to, basis: 'member' })));
  const moves = newsStoryLinks(day)({ title: 'x', link: 'https://fixture.invalid/huang' }).moves;
  assert.deepEqual(moves.map((move) => move.id), [`stock:NVDA:${D}`, `group:theme:semiconductor:${D}`], 'v60.57 news-story-link order and cap');
  assert.equal(moves[1].said.text, '반도체 +13.5%', 'v60.57 news-story-link group median');
  const errors = moves.flatMap((move) => saidIssues(move.said, ledgerFacts(day)).filter(isClaimError).map((issue) => `${issue.check}: ${issue.message}`));
  assert.deepEqual(errors, [], 'v60.57 news-story-link every move figure holds against the ledger');
  const rate = { id: `price:dgs10:${D}`, kind: 'price', asset: 'dgs10', label: '미 10년물', date: D, change: -7.4, unit: 'bp', changeUnit: 'bp', rank: 'major', materiality: 40 };
  const withRate = ledger(true, [rate]);
  withRate.links.push({ from: 'headline:yonhap', to: rate.id, basis: 'subject' });
  assert.deepEqual(newsStoryLinks(withRate)({ title: '뉴욕증시, 젠슨 황 엔비디아 CEO 재임명에 상승 출발' }).moves.map((move) => move.said.text), ['NVIDIA +31.5%', '미 10년물 -7bp'], 'v60.57 news-story-link a rate moves in bp');
});
check('v60.57 news-story-link no ledger, no tie', () => {
  const any = { title: 'Micron jumps as HBM prices climb', link: 'https://fixture.invalid/mu' };
  assert.equal(newsStoryLinks(null)(any), null, 'v60.57 news-story-link no day');
  assert.equal(newsStoryLinks(ledger(false))(any), null, 'v60.57 news-story-link an article the ledger does not link');
});
check('v60.61 news-story-link an unlinked article with one resolved issuer ties to that issuer\'s own move', () => {
  const links = newsStoryLinks(ledger(false));
  const any = { title: 'Apple supplier talks continue', link: 'https://fixture.invalid/aapl' };
  assert.deepEqual(links(any, { issuers: ['AAPL'] })?.moves.map((move) => move.said.text), ['Apple +1.9%'], 'v60.61 news-story-link one issuer');
  assert.equal(links(any, { issuers: ['AAPL', 'NVDA'] }), null, 'v60.61 news-story-link two issuers name no single subject');
  assert.equal(links(any, { issuers: ['MSFT'] }), null, 'v60.61 news-story-link an issuer without a move');
  const huang = { title: 'x', link: 'https://fixture.invalid/huang' };
  assert.deepEqual(newsStoryLinks(ledger(true))(huang, { issuers: ['AAPL'] })?.moves.map((move) => move.said.text), ['NVIDIA +31.5%'], 'v60.61 news-story-link the ledger link wins over the card issuer');
});
check('v60.65 news-story-link a headline that reports a priced asset\'s move ties to that asset, for the session the ledger priced', () => {
  const links = newsStoryLinks(ledger(false));
  const at = (hours) => new Date(Date.parse(`${D}T00:00:00Z`) + hours * 3600000).toISOString();
  const texts = (story) => links(story)?.moves.map((move) => move.said.text) || null;
  assert.deepEqual(texts({ title: 'Wall Street rallies as chip stocks surge', pubDate: at(22) }), ['S&P 500 +4.7%', '반도체(SOXX) +13.6%'], 'v60.65 an index wrap names the index and the chip index');
  assert.equal(texts({ title: 'Wall Street bank names new chief', pubDate: at(22) }), null, 'v60.65 a headline that reports no price move names no asset');
  assert.equal(texts({ title: 'Wall Street falls as tariffs bite', pubDate: at(22) }), null, 'v60.65 a fall is not the report of a session priced as a rise');
  assert.equal(texts({ title: 'Wall Street rallies as chip stocks surge', pubDate: at(40) }), null, 'v60.65 an article after the next open reports a later session');
  assert.equal(texts({ title: 'Wall Street rallies as chip stocks surge' }), null, 'v60.65 an undated article names no session');
  assert.equal(texts({ title: 'Apple supplier (NASDAQ:AAPL) shares rise', pubDate: at(22) }), null, 'v60.65 an exchange tag is not the Nasdaq index');
});

check('v60.57 news-story-link leadLinkedNews keeps its behaviour on the shared matcher', () => {
  const linked = leadLinkedNews(ledger(true));
  assert.equal(linked({ title: 'x', link: 'https://fixture.invalid/huang?utm=1' }), true, 'v60.57 news-story-link link match ignores the query');
  assert.equal(linked({ title: 'Stocks Soar as Huang’s Nvidia Return Fuels AI Bets: Markets Wrap' }), true, 'v60.57 news-story-link title match');
  assert.equal(linked({ storyArticles: [{ title: 'other' }, { link: 'https://fixture.invalid/yonhap' }] }), true, 'v60.57 news-story-link any grouped article');
  assert.equal(linked({ title: 'Intel, Meta among AI stocks hedge funds are buying - Goldman' }), false, 'v60.57 news-story-link an unlinked headline');
  assert.equal(leadLinkedNews(ledger(false))({ title: '', link: '' }), false, 'v60.57 news-story-link no keys');
});

check('v60.59 local-venue: a local market\'s price report (MCX gold rate, Nikkei close) takes no topic link to a global asset\'s move; a global gold headline still does', async () => {
  const { buildMarketDay, LOCAL_VENUE_REPORT } = await import('../src/domain/market/day/facts.js');
  const days = []; for (let d = Date.parse('2026-08-03T12:00:00Z'); days.length < 70; d += 86400000) { const day = new Date(d); if (![0, 6].includes(day.getUTCDay())) days.push(day.toISOString().slice(0, 10)); }
  const history = days.map((date, i) => ({ date, gold: i === 69 ? 4000 * 0.95 : 4000 + (i % 2 ? 5 : -5), fieldMeta: { gold: { sessionDate: date } } }));
  const nowMs = Date.parse(`${days[69]}T22:00:00Z`);
  const at = new Date(nowMs - 3600000).toISOString();
  const day = buildMarketDay({ history, screener: { factorSessionDateByMarket: { US: days[69] }, data: {} }, nowMs, news: [
    { title: 'Gold rate outlook for tomorrow: MCX gold drops 1.29%; will prices fall further?', pubDate: at, topic: 'fxbond', score: 40, tier: 3, link: 'mcx' },
    { title: 'Nikkei Rises 1.3%, Led by Chip, Metals Stocks', pubDate: at, topic: 'macro', score: 40, tier: 1, link: 'nikkei' },
    { title: 'Gold slides as dollar steadies after Fed minutes', pubDate: at, topic: 'macro', score: 40, tier: 1, link: 'global' }] });
  const gold = day.facts.find((fact) => fact.id === `price:gold:${days[69]}`);
  const headline = (link) => day.facts.find((fact) => fact.kind === 'headline' && fact.src?.link === link);
  const linkedTo = (fact) => day.links.filter((link) => link.from === fact?.id).map((link) => link.to);
  assert.ok(gold && ['lead', 'major'].includes(gold.rank), 'v60.59 local-venue: the fixture gold move is material');
  assert.deepEqual(linkedTo(headline('mcx')), [], 'v60.59 local-venue: the MCX gold-rate report is not a cause of gold\'s move');
  assert.deepEqual(linkedTo(headline('nikkei')), [], 'v60.59 local-venue: a Tokyo index report is not either');
  assert.ok(linkedTo(headline('global')).includes(gold.id), 'v60.59 local-venue: a global gold headline keeps its topic link');
  assert.ok(headline('mcx').materiality < headline('global').materiality && headline('mcx').rank === 'context', 'v60.59 local-venue: the local report is not raised to the move\'s share');
  assert.ok(!LOCAL_VENUE_REPORT.test('Asian Stocks Set for Gains After Late US Rebound') && !LOCAL_VENUE_REPORT.test('Fed worries driving market selloff, not AI'), 'v60.59 local-venue: a market-wide headline is not a local report');
});

// ── 브리핑 as one report (owner 2026-11-26): the timeline face, the assembled figures and the one-paragraph rule.
check('v60.85 briefing-report: 움직인 것 is at most five rows — what moved, one number, one cause phrase, a link', () => {
  const brief = fakeDocument(['briefing-day', 'briefing-day-title', 'briefing-day-stories', 'briefing-day-folds', 'briefing-day-more']);
  renderBriefingDay({ documentRef: brief, root: { [MARKET_DAY.key]: ledger(true), [EVENT_BRIEFS.key]: { briefs: [] }, [INDEX_LONGRUN.key]: {} } });
  const items = brief.byId['briefing-day-stories'].children;
  assert.ok(items.length > 0 && items.length <= 5 && items.every((item) => /br-moved__row/.test(item.className)), 'v60.85 briefing-report rows');
  for (const item of items) {
    const name = item.children.find((node) => /br-moved__name/.test(node.className));
    assert.ok(name && (name.dataset.action || name.disabled), `v60.85 briefing-report the row's name links to its screen: ${item.textContent}`);
    assert.ok(item.children.filter((node) => /br-moved__figure/.test(node.className)).length <= 1, 'v60.85 briefing-report one number per row');
    assert.ok(item.children.filter((node) => /br-moved__cause/.test(node.className)).length <= 1, 'v60.85 briefing-report one cause phrase per row');
    const figure = item.children.find((node) => /br-moved__figure/.test(node.className))?.textContent;
    const cause = item.children.find((node) => /br-moved__cause/.test(node.className))?.textContent;
    assert.ok(!(figure && cause && cause.includes(figure)), `v60.86 briefing-report a cause line never restates the row's own figure: ${item.textContent}`);
  }
  assert.ok(!source('index.html').includes('id="briefing-tonight"') && !/paintTonight|tonightLead\(/.test(source('src/ui/components/briefing-report.js')),
    'v60.86 briefing-report no 오늘 밤 line: 오늘 already leads with that item');
});
check('v60.59 briefing-report: the hero is the S&P 500 move or nothing; the standing line is 시장 상태\'s verdict and the lede\'s first sentence as written', async () => {
  const { reportHero, reportStanding, sessionDetail, finePrint, weekRows, weekFriday } = await import('../src/domain/briefing/briefing-report.js');
  const { claim, say } = await import('../src/domain/shared/claim.js');
  assert.equal(reportHero({ available: true, rows: { spx: { asOf: D, label: 'S&P 500', moves: {} } } }, []), null, 'v60.59 briefing-report no S&P move, no hero (never 0)');
  const hero = reportHero({ available: true, rows: { spx: { asOf: D, label: 'S&P 500', moves: { 1: 4.73 } }, ndx: { asOf: '2026-11-20', label: '나스닥 100', moves: { 1: 6 } } } }, []);
  assert.equal(hero.text, '+4.7%', 'v60.59 briefing-report hero figure');
  assert.deepEqual(hero.subs, [], 'v60.59 briefing-report a leader of another session is not a sub-figure');
  const stage = claim({ subject: 'spx', measure: 'fromRecordHigh', word: 'correction', asOf: D, figures: [{ value: -12, unit: 'pct', basis: 'fromRecordHigh', label: '시장 전체' }] });
  const lede = say('시장 전체는 {st.word}에 그쳐, 쏠림이 되돌려지는 하락입니다. S&P 500은 200일선 아래입니다.', { st: stage });
  const standing = reportStanding({ available: true, lines: [{ id: 'lede', label: '', said: lede }] }, { available: true, overall: '부담 우세' });
  assert.deepEqual(standing, { verdict: '부담 우세', text: '시장 전체는 조정에 그쳐, 쏠림이 되돌려지는 하락입니다.' }, 'v60.75 briefing-report the standing line keeps the lede\'s first sentence unchanged and names the 시장 상태 verdict');
  assert.equal(reportStanding({ available: false }, null), null, 'v60.75 briefing-report no opening and no verdict, no standing line');
  const detail = sessionDetail({ available: true, lines: [{ id: 'spread', label: '지수 안에서', said: { text: '기술이 0.8%p 끌어올렸습니다.' } }, { id: 'lede', label: '', said: lede }, { id: 'gathered', label: '오른 곳', said: { text: '테마로는 반도체 +4.9%.' } }] });
  assert.deepEqual(detail.map((line) => [line.id, line.label, line.text]), [['gathered', '오른 곳', '테마로는 반도체 +4.9%.'], ['spread', '지수 안에서', '기술이 0.8%p 끌어올렸습니다.']], 'v60.75 briefing-report the session lines (where the move gathered, the sectors inside the index) stay on 브리핑 as written');
  const tiles = finePrint({ history: [], asOf: D });
  assert.equal(tiles.length, 8, 'v60.59 briefing-report eight fine-print figures');
  assert.ok(tiles.every((tile) => tile.value === null), 'v60.59 briefing-report a missing figure is null, printed as the missing mark');
  const week = weekRows({ history: [], schedule: [{ kind: 'macro', label: 'PCE', atMs: Date.parse('2026-11-26T13:30:00Z') }], asOf: '2026-11-25' });
  assert.deepEqual(week.rows.map((row) => [row.date, row.kind]), [['2026-11-23', 'session'], ['2026-11-24', 'session'], ['2026-11-25', 'session'], ['2026-11-26', 'closed'], ['2026-11-27', 'ahead']], 'v60.59 briefing-report Monday to Friday of the basis week, the holiday named');
  assert.ok(week.rows.slice(0, 3).every((row) => row.move === null), 'v60.59 briefing-report a session without closes has no move');
  assert.equal(weekFriday('2026-11-25'), '2026-11-27', 'v60.59 briefing-report the week ends on its Friday');
  const glossed = finePrint({ history: [{ date: '2026-11-24', vix: 20 }, { date: '2026-11-25', vix: 28.3 }], asOf: '2026-11-25', cross: [{ id: 'credit', word: '부담' }] });
  assert.match(glossed.find((tile) => tile.id === 'vix').gloss, /^변동성 경계 구간, 1일 \+8\.3pt$/, 'v60.59 briefing-report the VIX band word leads its gloss');
  assert.ok(!/구간|부담/.test(glossed.find((tile) => tile.id === 'wti').gloss || ''), 'v60.59 briefing-report a figure without a fixed word keeps only its change');
});
check('v60.59 briefing-report: one centred column; full analysis follows ranked moves; the gated ids stay', () => {
  const css = source('src/ui/styles/briefing-report.css');
  const html = source('index.html');
  assert.match(css, /#page-briefing \.briefing-report \{ max-width: var\(--page-reading-max\); margin: 0 auto;/, 'v60.59 briefing-report one centred column');
  const order = ['briefing-read', 'briefing-hero', 'briefing-day', 'briefing-events', 'briefing-ai-analysis'].map(id => html.indexOf(`id="${id}"`));
  assert.ok(order.every((pos, i) => pos >= 0 && (!i || pos > order[i-1])), 'the daily evidence precedes event detail and the full AI reading');
  assert.match(source('src/ui/styles/responsive.css'), /@import url\('\.\/briefing-report\.css'\)/, 'v60.59 briefing-report stylesheet loaded');
  for (const id of ['briefing-read', 'briefing-read-headline', 'briefing-ai-analysis', 'briefing-day', 'briefing-day-stories', 'briefing-sector-moves', 'briefing-drivers', 'briefing-driver-rows', 'briefing-check-list', 'briefing-schedule', 'briefing-schedule-rows', 'briefing-next']) {
    assert.ok(html.includes(`id="${id}"`), `v60.59 briefing-report keeps #${id}`);
  }
  assert.ok(html.indexOf('id="briefing-read"') < html.indexOf('id="briefing-schedule"'), 'v60.59 briefing-report the reading precedes the schedule');
  // The head is the reading (state and why), then the index chips, what moved, and the five sessions.
  assert.ok(html.indexOf('id="briefing-read"') < html.indexOf('id="briefing-hero"') && html.indexOf('id="briefing-hero"') < html.indexOf('id="briefing-day"') && html.indexOf('id="briefing-day"') < html.indexOf('id="briefing-sequence"'),
    'v60.86 briefing-report the head (state and why) comes first, then the session chips, what moved and the five sessions');
  assert.equal((html.match(/id="briefing-read-headline"/g) || []).length, 1, 'v60.86 briefing-report one head line, no second why block');
  assert.match(html, /id="briefing-ai-analysis"[^>]*data-analysis-lead="\d"[^>]*data-analysis-fold="[^"]+"/, 'v60.75 briefing-report the AI reading shows its first lines and folds the rest under a titled fold');
});

check('v60.85 why rows: one grammar (subject, one reason, the number with its basis); a live asset reads its linked topic; v60.86 the live basis dates an old observation and 브리핑 reads the day narrative', async () => {
  const { whyRows } = await import('../src/domain/market/day/why-rows.js');
  const { causeTopicOf } = await import('../src/domain/market/day/cause-topics.js');
  const { dayNarrative, narrativeFor } = await import('../src/domain/market/story/day-narrative.js');
  const { say } = await import('../src/domain/shared/claim.js');
  const nowMs = Date.parse('2026-12-03T13:50:00Z');
  const us = '2026-12-02';
  const rotation = { labelOf: id => id, windows: [{ id: 'd1', leaders: ['saas'], laggards: ['semis'],
    cells: { market: { median: 3 }, semis: { median: 1 }, saas: { median: 5 } } }] };
  const relative = dayNarrative({ opening: { available: true, asOf: us, rotation }, day: { sessions: { us }, facts: [] } }).where.text;
  assert.match(relative, /saas.*강.*semis.*약/);
  assert.doesNotMatch(relative, /돈|자금|유출|유입/);
  const weakOnly = { ...rotation, windows: [{ ...rotation.windows[0], leaders: [] }] };
  const mixed = dayNarrative({ opening: { available: true, asOf: us, rotation: weakOnly },
    day: { sessions: { us }, facts: [], indexSplit: { date: us, sectors: [{ sector: 'Technology', change: 1.1 }] } } }).where.text;
  assert.match(mixed, /semis.*테마 전체보다 약/);
  assert.doesNotMatch(mixed, /기술|Technology/);
  const headline = (id, title, link) => ({ id, kind: 'headline', title, titleKo: null, at: '2026-12-03T10:00:00Z', date: '2026-12-03', subjects: [], topics: ['crypto'], src: { link }, materiality: 40, rank: 'major' });
  const day = {
    sessions: { us, kr: '2026-12-03' },
    facts: [
      { id: 'price:btc:2026-12-03', kind: 'price', asset: 'btc', label: '비트코인', date: '2026-12-03', change: -12.3178, basis: 'live', observedAt: '2026-12-03T13:40:53.000Z', closeDate: us, materiality: 100, rank: 'lead' },
      { id: 'price:eth:2026-12-03', kind: 'price', asset: 'eth', label: '이더리움', date: '2026-12-03', change: -9.1, basis: 'live', observedAt: '2026-12-03T13:40:53.000Z', closeDate: us, materiality: 50, rank: 'major' },
      headline('headline:q', 'Quantum stocks surge as encryption risk fears grip crypto market', 'https://example.com/q'),
      headline('headline:w', 'Stock Market Today: Bitcoin Tumbles on Fears AI Could Crack Crypto', 'https://example.com/w'),
      headline('headline:r', 'Stocks Fall as Bitcoin Rout Spurs Flight From Risk', 'https://example.com/r'),
      { id: `brief:AI:${us}`, kind: 'brief', briefKind: 'earnings', subjects: ['AI'], label: 'C3AI', date: us, materiality: 70, rank: 'lead' }
    ],
    links: [{ from: 'headline:q', to: 'price:btc:2026-12-03', basis: 'topic' }, { from: 'headline:w', to: 'price:btc:2026-12-03', basis: 'topic' }, { from: 'headline:r', to: 'price:btc:2026-12-03', basis: 'topic' }]
  };
  const briefs = { schemaVersion: 'event-briefs.v1', briefs: [{ kind: 'earnings', symbol: 'AI', nameKo: 'C3AI', eventDate: us, status: 'complete', publishedAt: '2026-12-02T21:05:00.000Z',
    figures: [{ label: '매출', value: '$70.3 million', metric: 'revenue', estimate: { value: 72250000, surprisePct: -2.7, basis: 'provider-consensus-reference' } }],
    reaction: { basis: 'latest-trade', baseDate: us, extendedPct: -18.9, extendedAt: '2026-12-03T13:30:00.000Z' } }] };
  const rows = whyRows(day, { briefs, nowMs });
  const btc = rows.find((row) => row.asset === 'btc');
  // (b) the reason is the linked topic, the basis is the number's label, not the reason.
  assert.equal(btc?.what.text, '양자 암호 위험 보도', 'v60.85 why rows: a live asset\'s reason is the topic most of its linked headlines name');
  assert.equal(btc.basis, '12/2 종가 대비 · 22:40', 'v60.85 why rows: the live basis sits under the number');
  assert.ok(!/종가 대비/.test(btc.what.text) && btc.cause?.link === 'https://example.com/q', 'v60.85 why rows: the basis is never the reason; the 보도 link opens a headline of that topic');
  const eth = rows.find((row) => row.asset === 'eth');
  assert.equal(eth?.what.text, '', 'v60.85 why rows: without a linked cause the reason is omitted, not replaced by the basis');
  assert.equal(causeTopicOf([{ title: 'Bitcoin slides' }]), null, 'v60.85 why rows: a headline naming no topic gives no reason word');
  // v60.86: an observation older than the live age rule carries its own date (live-basis.js); a report's guidance cause is a word.
  assert.equal(whyRows(day, { briefs, nowMs: Date.parse('2026-12-04T00:30:00Z') }).find((row) => row.asset === 'btc').basis, '12/2 종가 대비 · 12/3 22:40', 'v60.86 why rows: the next morning dates the 22:40 observation');
  assert.equal(causeTopicOf([{ title: 'Salesforce sinks 10% on weak revenue forecast' }])?.word, '다음 분기 전망 부진', 'v60.86 cause topics: a weak forecast headline is the guidance cause');
  // (a) an after-close report without a session move: the result is the reason, the reaction the number with its 장전 label.
  const c3 = rows.find((row) => row.sym === 'AI');
  assert.equal(c3?.what.text, '장 마감 뒤 실적: 매출이 예상보다 2.7% 낮음', 'v60.85 why rows: the report row\'s reason is its result');
  assert.equal(say('{m}', { m: c3.move }).text, '-18.9%', 'v60.85 why rows: the report row\'s number is its reaction');
  assert.equal(c3.basis, '장전', 'v60.85 why rows: the reaction\'s own word labels the number');
  assert.equal(c3.after.text, '', 'v60.85 why rows: no second line for the report');
  for (const row of rows) assert.ok(row.move && row.label && !/\n/.test(row.what.text || ''), `v60.85 why rows: every row has a subject and a number (${row.label})`);
  // (c) 브리핑's 해설 is the day narrative's why and changed clauses (day-narrative.js), in the rows' order, figures on the list.
  assert.deepEqual(rows.map((row) => row.label).slice(0, 2), ['비트코인', 'C3AI'], 'v60.85 why rows: the ledger\'s order');
  const narrative = dayNarrative({ opening: { available: true, asOf: us, session: { shapeKey: 'split-up', shape: { text: '12/2 주도주는 내렸지만 종목 다수는 올랐습니다.' } } }, day, briefs, nowMs,
    regime: { available: true, overall: '부담 우세', axes: [{ id: 'rates', title: '금리', state: 'burden' }] }, advanceRatio: 0.6 });
  assert.deepEqual(narrativeFor('briefing', narrative), ['큰 움직임 뒤에는 비트코인 양자 암호 위험 보도, C3AI 실적이 있었습니다.'], 'v60.86 briefing-report the 해설 is the narrative\'s why clause');
  assert.equal(narrative.changed.text, "금리가 주가를 누르는 쪽이라 판정은 '부담 우세'입니다.", 'v60.86 시장 상태 says the verdict and what weighs; the day against it is 오늘\'s bridge');
});

// The 12/2 session read at 12/3 22:50 KST (scripts/fixtures/day-why-20261203: the ledger the current producer builds from
// that night's inputs, cut to the session's facts). 오늘 왜, 뉴스 사건 and 브리핑 움직인 것 read these rows; a ledger without
// the live bitcoin fact and the leaders' company events (the published 12/3 file of the older producer) left one row.
check('v60.86 why rows of the 12/3 night: four rows — bitcoin with its quantum-risk report, MongoDB and C3.ai results, Nvidia hearing', async () => {
  const { whyRows } = await import('../src/domain/market/day/why-rows.js');
  const fixture = (file) => JSON.parse(source(`scripts/fixtures/day-why-20261203/${file}`));
  const rows = whyRows(fixture('market-day.json'), { briefs: fixture('event-briefs.json'), calendar: fixture('earnings-calendar.json'), nowMs: Date.parse('2026-12-03T13:50:00Z') });
  assert.deepEqual(rows.map((row) => row.label), ['비트코인', '몽고DB', 'C3AI', '엔비디아'], 'v60.86 the four rows in materiality order');
  const what = rows.map((row) => row.what.text);
  assert.match(what[0], /양자 암호 위험 보도/, 'v60.86 bitcoin row names its linked report topic');
  assert.match(what[1], /12\/1 장 마감 뒤 실적/, 'v60.86 MongoDB row is the prior after-close report');
  assert.match(what[2], /장 마감 뒤 실적/, 'v60.86 C3.ai row is its own after-close report');
  assert.match(what[3], /청문회/, 'v60.86 Nvidia row names the hearing');
  assert.deepEqual(rows.map((row) => Math.round(row.change * 10) / 10), [-12.3, -19.4, -18.9, -3.2], 'v60.86 each row carries its move');
});

// The same fixture through the day narrative: 오늘's 왜 line names the kinds of cause (not 브리핑's sentence), the next
// clause names the jobs fork after the hearing, and 오늘 밤's Salesforce line keeps three figures at most.
check('v60.86 day narrative of the 12/3 night: kinds line, next fork after the hearing, report line within three figures', async () => {
  const { dayNarrative, narrativeFor } = await import('../src/domain/market/story/day-narrative.js');
  const { afterCloseReports } = await import('../src/domain/market/day/why-rows.js');
  const fixture = (file) => JSON.parse(source(`scripts/fixtures/day-why-20261203/${file}`));
  const day = fixture('market-day.json');
  const nowMs = Date.parse('2026-12-03T13:50:00Z');
  const narrative = dayNarrative({ opening: { available: true, asOf: '2026-12-02', session: {} }, day, briefs: fixture('event-briefs.json'), calendar: fixture('earnings-calendar.json'), nowMs });
  const kinds = narrativeFor('home-why', narrative).join(' ');
  // The top cause first: the one whose rows weigh most in the ledger (MongoDB and C3.ai's reports, then bitcoin's report).
  // v61.04: a kind is named whole ("의회 청문회·AI 칩 규제·조사", never its first half), so the list is set off with commas.
  assert.match(kinds, /^실적, 양자 암호 위험 보도, 의회 청문회·AI 칩 규제·조사가 /, 'v60.86 the kinds of cause, no company names, the heaviest cause first');
  assert.notEqual(kinds, narrative.why.text, 'v60.86 오늘 does not repeat 브리핑\'s why sentence');
  // 뉴스's so-what: four moves, all down, read as the news weighing on prices (not only "누른").
  assert.equal(narrativeFor('news', narrative).join(' ').includes('큰 움직임은 모두 하락 쪽이라, 소식이 주가에 부담이 된 날입니다.'), true, 'v60.86 the news tilt says what the day meant');
  // Two rows one way still read (the pinned browser fixture has two); one row is no tilt.
  const { tiltSaid } = await import('../src/domain/market/story/day-narrative.js');
  // v61.05: the news is said to have weighed only over rows that carry a reason; causeless moves only lean.
  const told = (change) => ({ change, reason: { kind: 'own', word: '실적 부진' } });
  assert.equal(tiltSaid([told(-3.2), told(-19.4)]).text, '큰 움직임은 모두 하락 쪽이라, 소식이 주가에 부담이 된 날입니다.', 'v60.86 two moves one way');
  assert.equal(tiltSaid([{ change: -3.2 }, { change: -19.4 }]).text, '큰 움직임은 모두 하락 쪽이었습니다.', 'v61.05 two causeless moves one way do not blame the news');
  assert.equal(tiltSaid([told(2), told(3), told(4), told(-1)]).text, '큰 움직임은 대부분 상승 쪽이라, 소식이 주가에 유리하게 작용한 날입니다.', 'v60.86 three of four up');
  assert.match(tiltSaid([{ change: 2 }, { change: -3 }]).text, /섞여/, 'v60.86 one each way is mixed');
  assert.equal(tiltSaid([{ change: -5 }]).text, '', 'v60.86 one move is no tilt');
  // v60.86 lane Y: the date pointers come from schedule.js factWhen (weekday and the Korean release time).
  assert.match(narrative.next.text, /^다음 확인은 12\/3\(목\) 젠슨 황 상원 공개 청문회입니다\. 12\/4\(금\) 22:30 KST 고용보고서는 /, 'v60.86 the jobs fork follows the hearing');
  // 오늘's schedule block sits under a head that already names the hearing: its clause is the fork alone.
  assert.match(narrativeFor('home-ahead', narrative).join(' '), /^12\/4\(금\) 22:30 KST 고용보고서는 /, 'v60.86 the schedule block opens on the jobs fork');
  assert.ok(!narrativeFor('home-ahead', narrative).join(' ').includes('청문회'), 'v60.86 the schedule block does not repeat the head\'s next item');
  const crm = afterCloseReports(fixture('event-briefs.json'), '2026-12-02', { calendar: fixture('earnings-calendar.json'), day }).find((row) => row.sym === 'CRM');
  const beforeOpen = { ...fixture('event-briefs.json').briefs.find((b) => b.symbol === 'CRM' && b.eventDate === '2026-12-02'), publishedAt: '2026-12-02T13:00:00Z', reaction: null };
  const reportsAt = (hour) => afterCloseReports({ briefs: [beforeOpen] }, '2026-12-01', { calendar: fixture('earnings-calendar.json'), nowMs: Date.parse('2026-12-02T' + hour + ':00:00Z') });
  assert.equal(reportsAt(12).length, 0);
  assert.match(reportsAt(14)[0]?.when || '', /장 시작 전/);
  assert.ok(crm, 'v60.86 the Salesforce after-close row');
  assert.ok(crm.result.claims.flatMap((one) => one.figures).length <= 3, `v60.86 the report line keeps three figures at most: ${crm.result.text}`);
  assert.match(crm.result.text, /다음 분기 전망 부진/, 'v60.86 the reported reason stands for the guidance figure');
});

// The 12/4 session read on 12/5 (scripts/fixtures/day-why-20261204: the ledger the v60.86 producer builds from that
// night's inputs, cut to the session's facts and the headlines linked to them). The old reader named "아마존 계약·제휴"
// (two relayed posts) as the reason of NVDA −7.8% on seven screens, the old topic table left bitcoin −14% without a cause
// and stamped "AI 업계 소식" on the index, and the schedule listed the FOMC twice under one id.
check('v60.86 why of the 12/4 session: one reason owner — group cause over a same-day deal, own report first, no borrowed US cause on a Korean listing', async () => {
  const { whyRows } = await import('../src/domain/market/day/why-rows.js');
  const { causeRecord } = await import('../src/domain/market/day/cause-topics.js');
  const { moveReason } = await import('../src/domain/market/day/move-reason.js');
  const { stockCauseLine, stockHead, holdingWhySentence } = await import('../src/domain/entity/stock-read-lead.js');
  const { dayNarrative, narrativeFor } = await import('../src/domain/market/story/day-narrative.js');
  const { themeEventCause } = await import('../src/domain/themes/theme-read.js');
  const { buildMarketDay } = await import('../src/domain/market/day/facts.js');
  const { koreanFaceTitle } = await import('../src/domain/news/untranslated-title.js');
  const { weekSaid, briefingHead } = await import('../src/ui/components/briefing-report.js');
  const fixture = (file) => JSON.parse(source(`scripts/fixtures/day-why-20261204/${file}`));
  const day = fixture('market-day.json');
  const briefs = fixture('event-briefs.json'), calendar = fixture('earnings-calendar.json');
  const nowMs = Date.parse('2026-12-05T03:00:00Z');
  const session = '2026-12-04';
  const rows = whyRows(day, { limit: 99, briefs, calendar, nowMs });
  const row = (sym) => rows.find((one) => one.sym === sym);
  // (1) The semiconductor leaders fell with their group under the group's reported cause; the same-day Amazon deal (a
  // rise-side event under a fall) is a 같은 날 소식, never the reason.
  for (const sym of ['NVDA', 'AVGO', 'AMD', 'MU']) {
    assert.equal(row(sym)?.reason.kind, 'group', `v60.86 ${sym} moved with its group`);
    assert.match(row(sym).what.text, /^오픈AI 매출 부진 보도에 반도체 동반 급락$/, `v60.86 ${sym} reason is the group's cause: ${row(sym).what.text}`);
  }
  assert.doesNotMatch(row('NVDA').what.text, /아마존|계약/, 'v60.86 NVDA −7.8% is not explained by an Amazon deal');
  assert.ok(row('NVDA').others.includes('아마존 계약·제휴'), 'v60.86 the deal stays as a same-day item (외 n건)');
  assert.equal(moveReason(day, 'NVDA', { session }).group?.relation, 'more', 'v60.86 NVDA fell more than the semiconductor median');
  // (2) A company's own reported cause stands when it differs from its group's: Oracle's credit stress.
  assert.equal(row('ORCL')?.reason.kind, 'own', 'v60.86 ORCL has its own cause');
  assert.equal(row('ORCL').what.text, '신용 위험 확대 보도', 'v60.86 ORCL cause is its CDS report');
  // (3) Own reports first: SentinelOne's row carries its result (the figures brief, not the pending 8-K one) and UiPath's
  // says the price went against a beat.
  assert.match(row('S')?.what.text || '', /^12\/3 장 마감 뒤 실적: 매출이 예상과 비슷/, 'v60.86 S row is its own report with its result');
  assert.match(row('PATH')?.what.text || '', /호실적에도 하락$/, 'v60.86 PATH row says the fall came despite a beat');
  // (4) Bitcoin's cause from its linked headlines with the v60.86 table (the old one matched none of them).
  const btc = day.facts.find((fact) => fact.id === 'price:btc:2026-12-04');
  assert.equal(causeRecord(btc, day.facts, day.links)?.word, '암호화폐 보안 우려', 'v60.86 bitcoin −14% carries its reported cause');
  assert.equal(row('btc')?.what.text ?? rows.find((one) => one.asset === 'btc')?.what.text, '암호화폐 보안 우려 보도', 'v60.86 the bitcoin row names it');
  // (5) No generic topic is a reason: the index's cause is the AI-revenue report, the rates and spreads carry none.
  const spx = day.facts.find((fact) => fact.id === 'price:spx:2026-12-04');
  assert.equal(spx.cause?.topic, 'ai-revenue', 'v60.86 the S&P 500 fall carries the top cause');
  assert.ok(!day.facts.some((fact) => fact.cause?.topic === 'ai-industry'), 'v60.86 no move carries the generic "AI 업계 소식"');
  // (6) 종목 heads and 포트폴리오 read the same owner; a Korean listing never borrows the US session's cause.
  const nvda = stockCauseLine({ symbol: 'NVDA', session, move: -7.81, briefs, calendar, ledger: day, nowMs });
  assert.equal(stockHead({ symbol: 'NVDA', session, move: -7.81, cause: nvda }).text, '12/4 -7.8%, 오픈AI 매출 부진 보도에 반도체 종목들보다 더 내렸습니다.', 'v60.86 NVDA head');
  assert.equal(holdingWhySentence('NVDA', nvda), 'NVDA는 오픈AI 매출 부진 보도에 반도체 종목들보다 더 내렸습니다.', 'v60.86 포트폴리오 head reads the same reason');
  const samsung = stockCauseLine({ symbol: '005930.KS', session, move: -5.5, briefs, calendar, ledger: day, nowMs });
  assert.equal(samsung?.kind, 'group', 'v60.86 삼성전자 fell with the KOSPI');
  assert.doesNotMatch(samsung.text, /오픈AI|보도/, 'v60.86 삼성전자 does not borrow the US session\'s cause');
  assert.equal(stockHead({ symbol: '005930.KS', session, move: -5.5, cause: samsung }).text, '12/4 -5.5%, 뚜렷한 개별 소식 없이 코스피와 함께 내렸습니다.', 'v60.86 삼성전자 head is plain');
  // (7) The day's head names what happened with the ledger's size word; the why lines lead with the top cause.
  const narrative = dayNarrative({ opening: { available: true, asOf: session, session: { shape: { text: '하락이 주도주에 몰린 날입니다.', claims: [] } } }, day, briefs, calendar, nowMs });
  assert.equal(narrative.what.text, '반도체·AI 인프라가 급락하며 S&P 500도 내린 날입니다.', 'v60.86 the head says what happened');
  assert.ok(narrative.what.text.length <= 45, 'v60.86 the head fits HEAD_MAX_CHARS');
  assert.match(narrativeFor('home-why', narrative).join(' '), /^오픈AI 매출 부진 보도·/, 'v60.86 오늘\'s why line names the top cause first');
  assert.doesNotMatch(narrativeFor('home-why', narrative).join(' ') + narrative.why.text, /아마존|AI 업계 소식/, 'v60.86 no same-day deal or generic topic as a cause');
  assert.match(briefingHead({ asOf: session, word: '하락' }, narrative), /^12\/4 미국 정규장은 S&P 500 기준 하락이었습니다\. 큰 움직임 뒤에는 엔비디아·브로드컴 등 오픈AI 매출 부진 보도/, 'v61.04 브리핑 head: the day word and the why, never 오늘\'s head sentence');
  // (8) 테마 reads the group's cause, not a member's event.
  const theme = themeEventCause(rows, { members: ['NVDA', 'AVGO', 'AMD', 'MU'], leaders: ['NVDA'], dir: -1 });
  assert.equal(theme?.name, '오픈AI 매출 부진 보도', 'v60.86 the theme day line names the group cause');
  // The 요약 head's AI-infra group holds 오라클 (-9.4%, its own credit report): the cause two members share still names the day.
  const infra = themeEventCause(rows, { members: ['NVDA', 'AVGO', 'AMD', 'ORCL'], leaders: ['NVDA'], dir: -1 });
  assert.equal(infra?.name, '오픈AI 매출 부진 보도', `v60.86 a shared cause beats the largest member's own report (${infra?.name})`);
  // (9) One fact per id: the calendar's two FOMC ids are one upcoming fact.
  const built = buildMarketDay({ macroCalendar: { schedules: { 'us-fomc': ['2026-12-09'], 'us-fed-rate': ['2026-12-09'] } }, nowMs });
  const ids = built.facts.map((fact) => fact.id);
  assert.equal(new Set(ids).size, ids.length, `v60.86 no duplicate fact ids: ${ids.join(', ')}`);
  assert.equal(new Set(day.facts.map((fact) => fact.id)).size, day.facts.length, 'v60.86 the 12/4 ledger has no duplicate ids');
  // (10) 뉴스: an untranslated headline is told by what it reports, never another event of its company.
  const item = { title: 'Nvidia shares slide as OpenAI revenue worries hit chip stocks', pubDate: '2026-12-04T18:00:00Z' };
  assert.equal(koreanFaceTitle(item.title, { day, item, issuers: ['NVDA'], names: { NVDA: '엔비디아' } }), '엔비디아 오픈AI 매출 부진 보도', 'v60.86 news title names its own topic');
  // (11) 이번 주: a week that prints 0.0% is flat.
  assert.match(weekSaid({ asOf: session, change: -0.02, tnxChange: 8 }, [], session)[0], /S&P 500은 0\.0%로 제자리였고/, 'v60.86 이번 주 flat week');
});

// 테마 요약's head on 12/5 still said "오라클 신용 위험 확대 보도 영향으로 AI 인프라에서 돈이 빠지고" while 오늘 and 브리핑 gave
// 오픈AI 매출 부진 보도 for that group: the rotation group AI 인프라 leaves out the chips, so no second member shared the
// ledger's group cause and Oracle's own report (the largest move) stood for the group. One owner decides a group's cause
// (move-reason.js groupReason: the ledger's group move of the group's theme); a cause only one member had is said as
// that company's.
check('v60.86 int4 a group\'s day cause has one owner: the 요약 head\'s AI 인프라 (chips left out) names the ledger\'s group cause, a lone member cause is that company\'s', async () => {
  const { whyRows } = await import('../src/domain/market/day/why-rows.js');
  const { groupReason } = await import('../src/domain/market/day/move-reason.js');
  const { themeEventCause, themeFlowSaid } = await import('../src/domain/themes/theme-read.js');
  const { rotationMembers } = await import('../src/domain/market/rotation/rotation-read.js');
  const { readThemeMap } = await import('./lib/classic-registries.mjs');
  const fixture = (file) => JSON.parse(source(`scripts/fixtures/day-why-20261204/${file}`));
  const day = fixture('market-day.json');
  const rows = whyRows(day, { limit: 500, briefs: fixture('event-briefs.json'), calendar: fixture('earnings-calendar.json'), nowMs: Date.parse('2026-12-05T03:00:00Z') });
  const themes = readThemeMap();
  const members = rotationMembers(themes);
  const leaders = themes.find((theme) => theme.id === 'ai_infra')?.leaderHighlight || [];
  assert.ok(members.aiInfra.includes('ORCL') && !members.aiInfra.includes('NVDA'), 'fixture: the AI 인프라 rotation group holds 오라클 and leaves out the chips');
  assert.equal(groupReason(day, 'theme:ai_infra', { change: -1 })?.word, '오픈AI 매출 부진', 'v60.86 the ledger\'s AI 인프라 group move carries the AI-revenue report');
  assert.equal(groupReason(day, 'theme:ai_infra', { change: 1 }), null, 'v60.86 no group cause against the group\'s way');
  const infra = themeEventCause(rows, { members: members.aiInfra, leaders, dir: -1, day, group: 'theme:ai_infra' });
  assert.equal(infra?.name, '오픈AI 매출 부진 보도', `v60.86 the 요약 head's AI 인프라 cause is the group's, not 오라클's (${infra?.name})`);
  assert.ok(infra.group && !infra.member, 'v60.86 it is said as the group\'s cause');
  // Without the ledger's group move the members' rows decide, and a cause only 오라클 had is said as 오라클's.
  const lone = themeEventCause(rows, { members: members.aiInfra, leaders, dir: -1 });
  // 금리와 환율 › 자산군's head gave bitcoin's size without the ledger's cause (P3, same owner).
  const { assetsDayLine } = await import('../src/ui/components/macro-board.js');
  assert.match(assetsDayLine(day, '2026-12-04', Date.parse('2026-12-05T12:00:00Z')), /6\.1배입니다\. 암호화폐 보안 우려 보도에 내렸습니다\.$/, 'v60.86 int4 the 자산군 head names the ledger cause of the bitcoin move');
  {
    assert.ok(lone?.member && lone.who === '오라클' && lone.word === '신용 위험 확대 보도', `v60.86 a lone member cause comes back as that member's: ${JSON.stringify(lone)}`);
    const read = { asOf: '2026-12-04', labelOf: (id) => ({ aiInfra: 'AI 인프라', semis: '반도체' }[id] || id),
      windows: [{ id: 'd1', state: 'rotation', rel: { aiInfra: -3, semis: 1 }, cells: { market: { median: -2 }, aiInfra: { median: -5 }, semis: { median: -1 } } }] };
    const said = themeFlowSaid(read, { causeOf: () => lone });
    assert.doesNotMatch(said.text, /영향으로 AI 인프라|AI 인프라[가는] 오라클.*영향/, `v60.86 a member's own report is never the group's outflow cause: ${said.text}`);
    assert.match(said.text, new RegExp(`${lone.who}[은는] ${lone.word}에 내렸습니다\\.`), `v60.86 the member's reason is said as its own: ${said.text}`);
  }
});

// 브리핑's head says the state and the why in two sentences, not 오늘's shape sentence (each screen its own reading).
check('v60.86 briefing head: state word and the ledger why, two sentences, never 오늘\'s shape sentence', async () => {
  const { briefingHead } = await import('../src/ui/components/briefing-report.js');
  const head = briefingHead({ asOf: '2026-12-02', word: '보합' }, { why: { text: '큰 움직임 뒤에는 엔비디아 의회 청문회, 몽고DB·C3AI 실적이 있었습니다.' }, what: { text: '12/2 미국 정규장 주도주는 내렸지만 종목 다수는 올라, 시장 전체는 버틴 날입니다.' } });
  assert.equal(head, '12/2 미국 정규장은 S&P 500 기준 보합이었습니다. 큰 움직임 뒤에는 엔비디아 의회 청문회, 몽고DB·C3AI 실적이 있었습니다.');
  // A day with large group moves opens with them, computed from the ledger and the chips (12/11: SOX +4.2%, oil -5.8%,
  // crypto -6.5% under "S&P 500 기준 소폭 상승").
  const { headMoves } = await import('../src/ui/components/briefing-report.js');
  const ledger = { sessions: { us: '2026-12-11' }, facts: [
    { kind: 'group-move', group: 'theme:crypto', label: '크립토/블록체인', date: '2026-12-11', change: -6.48, rank: 'lead', cause: { topic: 'rate-hike', word: '금리 인상 우려' } },
    { kind: 'price', asset: 'brent', assetKind: 'commodity', topics: ['energy'], label: '브렌트 유가', date: '2026-12-11', change: -5.82, changeUnit: 'pct', rank: 'major' },
    { kind: 'group-move', group: 'theme:energy', label: '에너지', date: '2026-12-11', change: -5.07, rank: 'major' },
    { kind: 'price', asset: 'soxx', assetKind: 'index', topics: ['ai-semis'], label: 'SOXX(ETF)', date: '2026-12-11', change: 3.89, changeUnit: 'pct', rank: 'minor' },
    { kind: 'price', asset: 'kospi', assetKind: 'index', topics: ['korea'], label: '코스피', date: '2026-12-11', change: -5.36, changeUnit: 'pct', rank: 'major' }] };
  const moves = headMoves({ available: true, rows: { sox: { label: '반도체(SOX)', asOf: '2026-12-11', moves: { 1: 4.2 } } } }, ledger, '2026-12-11');
  assert.equal(moves.said, '크립토 관련주가 크게 내리고 유가도 내렸으며, 반도체는 올랐습니다.', 'v61.05 브리핑 head names the largest moves in words, one per family, 크게 only for a ledger-large move');
  // The size word follows the ledger's rank of the chip's own family (SOXX lead and past the index line: 크게).
  const leadSemis = { ...ledger, facts: ledger.facts.map((fact) => (fact.asset === 'soxx' ? { ...fact, rank: 'lead' } : fact)) };
  assert.equal(headMoves({ available: true, rows: { sox: { label: '반도체(SOX)', asOf: '2026-12-11', moves: { 1: 4.2 } } } }, leadSemis, '2026-12-11').said,
    '크립토 관련주가 크게 내리고 유가도 내렸으며, 반도체는 크게 올랐습니다.', 'v61.05 a lead-ranked chip family is said as 크게');
  assert.equal(briefingHead({ asOf: '2026-12-11', word: '소폭 상승' }, { why: { text: '' } }, '', moves.said), moves.said, 'v61.05 the moves sentence stands in for the day word');
  // The second sentence answers the first: the named moves' own linked report, never the day's other causes (12/11
  // followed the moves with "큰 움직임 뒤에는 메타 전망 상향 보도가 있었습니다.").
  const meta = { why: { text: '큰 움직임 뒤에는 메타 전망 상향 보도가 있었습니다.' } };
  assert.equal(briefingHead({ asOf: '2026-12-11', word: '소폭 상승' }, meta, '', moves), `${moves.said} 크립토/블록체인 하락 뒤에는 금리 인상 우려 보도가 있었습니다.`, 'v61.05 the head\'s why is the named moves\' linked cause');
  const bare = headMoves({ available: true, rows: {} }, { ...ledger, facts: ledger.facts.map(({ cause, ...fact }) => fact) }, '2026-12-11');
  const unlinked = briefingHead({ asOf: '2026-12-11', word: '소폭 상승' }, meta, '', bare);
  assert.ok(unlinked.startsWith(bare.said) && bare.why && unlinked.includes(bare.why) && !unlinked.includes('메타'), 'unlinked moves disclose the evidence gap without borrowing the day’s other cause');
  assert.doesNotMatch(source('src/ui/components/briefing-report.js'), /opening\?\.session\?\.shape/, 'v60.86 브리핑 does not print 오늘\'s shape sentence');
  const { weekSaid } = await import('../src/ui/components/briefing-report.js');
  const [week] = weekSaid({ asOf: '2026-12-02', change: 2.8, tnxChange: 18 }, [], '2026-12-02');
  assert.match(week, /\+18bp 올랐습니다\. 금리 부담이 커졌는데도 주가가 오른 한 주입니다\.$/, 'v60.86 이번 주 ties the 10-year to the week\'s stocks');
});

// A held event outlives its registry row: the ledger keeps its own past for the two-day window, so the 12/1 closed
// interview still stands in the 12/3 ledger after the registry dropped the expired row, and leaves after the window.
check('v60.86 a held event of the previous ledger stays in the window after its registry row is removed', async () => {
  const { buildMarketDay } = await import('../src/domain/market/day/facts.js');
  const held = { id: 'event:nvda-house-interview-20261201', kind: 'event', event: 'nvda-house-interview-20261201', label: '젠슨 황 하원 비공개 조사', date: '2026-12-01', why: 'fixture', subjects: ['NVDA'], topics: ['ai-semis', 'policy'], weight: 70, materiality: 70, rank: 'lead' };
  const previous = { facts: [held] };
  const inWindow = buildMarketDay({ previous, nowMs: Date.parse('2026-12-03T05:00:00Z') }).facts.filter((fact) => fact.id === held.id);
  const after = buildMarketDay({ previous, nowMs: Date.parse('2026-12-05T05:00:00Z') }).facts.filter((fact) => fact.id === held.id);
  assert.equal(inWindow.length, 1, 'v60.86 the held event is in the 12/3 ledger');
  assert.equal(inWindow[0].kind, 'event');
  assert.equal(after.length, 0, 'v60.86 the held event leaves after the two-day window');
});

// The headline window opens with the session the ledger shows. On Sunday 12/6 a 36-hour window had moved past the 12/4
// close and the reports the fall was attributed to left the ledger; they stay until the next session closes.
check('v60.91 the reports of a session stay in the ledger over the weekend and leave when the next session closes', async () => {
  const { buildMarketDay, headlineSinceMs } = await import('../src/domain/market/day/facts.js');
  const sunday = Date.parse('2026-12-06T11:00:00Z');
  assert.equal(new Date(headlineSinceMs(sunday, '2026-12-04')).toISOString(), '2026-12-03T12:00:00.000Z', 'the window opens at noon UTC of the day before the session');
  assert.equal(headlineSinceMs(Date.parse('2026-12-04T22:00:00Z'), '2026-12-04'), Date.parse('2026-12-03T10:00:00Z'), 'never shorter than 36 hours');
  assert.equal(headlineSinceMs(sunday, null), sunday - 36 * 3600000, 'no session: 36 hours');
  const report = { id: 'headline:openai-target', kind: 'headline', title: 'OpenAI revenue runs about 20% short of its fourth-quarter target, WSJ reports', titleKo: null, at: '2026-12-03T21:40:00.000Z', date: '2026-12-03',
    subjects: [], topics: ['ai-semis'], wordTopics: [], tier: 1, score: 40, src: { kind: 'news', source: 'Reuters', link: 'https://e.test/openai' }, weight: 55, materiality: 55, rank: 'major', cause: { word: 'x' } };
  const stale = { ...report, id: 'headline:older', title: 'An older story', at: '2026-12-02T09:00:00.000Z' };
  const unlinked = { ...report, id: 'headline:unlinked', title: 'A report no move was linked to' };
  const previous = { sessions: { us: '2026-12-04' }, facts: [report, stale, unlinked], links: [{ from: report.id, to: 'price:soxx:2026-12-04', basis: 'topic' }, { from: stale.id, to: 'price:soxx:2026-12-04', basis: 'topic' }] };
  const screener = (session) => ({ factorSessionDateByMarket: { US: session }, data: {} });
  const held = buildMarketDay({ previous, screener: screener('2026-12-04'), nowMs: sunday }).facts.filter((fact) => fact.kind === 'headline');
  assert.deepEqual(held.map((fact) => [fact.id, fact.held, 'cause' in fact]), [['headline:openai-target', true, false]], 'the 12/3 report is held on Sunday, the one before the window and the unlinked one are not, and derived fields are rebuilt');
  const same = buildMarketDay({ previous, screener: screener('2026-12-04'), nowMs: sunday, news: [{ title: report.title, link: 'https://e.test/openai', source: 'Reuters', publishedAt: '2026-12-05T22:00:00.000Z', topic: 'ai-semis', tier: 1, score: 40 }] }).facts.filter((fact) => fact.kind === 'headline');
  assert.equal(same.length, 1, 'a held report the bundle still carries is one fact');
  const next = buildMarketDay({ previous, screener: screener('2026-12-07'), nowMs: Date.parse('2026-12-07T22:00:00Z') }).facts.filter((fact) => fact.kind === 'headline');
  assert.equal(next.length, 0, 'after the 12/7 close the 12/3 report has left');
});

// The kinds line heads the rows under it: when most rows carry no reason it says so.
check('v60.91 kinds line: a reason only a minority of the rows carry is said as some of the moves', async () => {
  const { kindsSaid } = await import('../src/domain/market/story/day-narrative.js');
  // v61.04: a named cause needs a row that is itself a large move, so the rows carry their moves.
  const none = (label) => ({ label, change: -4, materiality: 60, reason: { kind: 'none' } });
  const report = { label: '센티넬원', change: 9, materiality: 70, results: true, reason: { kind: 'report', cause: { topic: 'guidance-up', word: '전망 상향' } } };
  const caused = (label) => ({ label, change: -6, materiality: 60, reason: { kind: 'group', cause: { word: '오픈AI 매출 부진' } } });
  assert.equal(kindsSaid([none('엔비디아'), report, none('마이크로소프트'), none('브로드컴')]).text, '전망 상향은 일부 종목과 관련된 소식입니다. 나머지는 개별 소식이 확인되지 않았습니다.');
  assert.equal(kindsSaid([caused('엔비디아'), report, caused('브로드컴'), none('마이크로소프트')]).text, '오픈AI 매출 부진 보도·전망 상향이 주요 변동 종목과 관련해 보도됐습니다.');
});

// Bitcoin trades every day: its Saturday close is one session from Friday's.
check('v60.91 bitcoin keeps its price fact on a weekend', async () => {
  const { buildMarketDay } = await import('../src/domain/market/day/facts.js');
  const history = [];
  for (let i = 0; i < 80; i += 1) {
    const date = new Date(Date.parse('2026-09-18T00:00:00Z') + i * 86400000).toISOString().slice(0, 10);
    history.push({ date, btc: 60000 + (i % 7) * 150 - (i === 79 ? 3000 : 0) });
  }
  assert.equal(history.at(-1).date, '2026-12-06'); assert.equal(new Date('2026-12-06T00:00:00Z').getUTCDay(), 0);
  const fact = buildMarketDay({ history, nowMs: Date.parse('2026-12-07T01:00:00Z') }).facts.find((row) => row.kind === 'price' && row.asset === 'btc');
  assert.equal(fact?.date, '2026-12-06', 'the Sunday close is a price fact');
  assert.ok(fact.change < -4, 'with its day move');
});

// The watchdog's reader of the published day (published-completeness.mjs): the 12/6 ledger's shape fails, Saturday's passes.
check('v60.91 published completeness: a session without any cause, a missing price asset, a release without a result', async () => {
  const { publishedCompleteness } = await import('./lib/published-completeness.mjs');
  const { ASSETS } = await import('../src/domain/market/day/facts.js');
  const price = (asset) => ({ kind: 'price', asset, date: '2026-12-04', value: 1, change: 0.5 }); // a printable level and change
  const move = (sym, change, extra = {}) => ({ kind: 'stock-move', date: '2026-12-04', rank: 'lead', subjects: [sym], change, ...extra });
  const prices = ASSETS.map((asset) => price(asset.field));
  const now = Date.parse('2026-12-06T11:30:00Z');
  const future = { 'us-ppi': ['2026-12-15'], 'us-retail': ['2026-12-16'], 'us-cpi': ['2026-12-10'], 'us-nfp': ['2027-01-08'], 'us-pce': ['2026-12-23'] };
  const macroCalendar = { schedules: { ...future, 'us-ism-svc': ['2026-12-03'], 'us-nfp': ['2026-12-04'] } };
  const sunday = publishedCompleteness({ now, macroCalendar, day: { sessions: { us: '2026-12-04' },
    facts: [...prices.filter((fact) => !['btc', 'eth'].includes(fact.asset)), move('NVDA', -7.8), move('AVGO', -7.8), move('ORCL', -9.4), { kind: 'release', id: 'release:macro|Unemployment Rate, 11월|2026-12-04', label: '미국 실업률', date: '2026-12-04', actual: 4 }] } });
  assert.deepEqual(sunday.failures, ['price facts missing for btc, eth', 'none of the 3 ranked moves of 2026-12-04 carries a cause (0/3)']);
  assert.deepEqual(sunday.warnings, ['large move without a reason: ORCL -9.4% (2026-12-04)', 'schedule without a future date: us-nfp', 'release without a result: us-ism-svc 2026-12-03'], 'the jobs result exists but its next date is missing; the ISM release lacks coverage');
  const saturday = publishedCompleteness({ now, macroCalendar: { schedules: { ...future, 'us-ism-svc': ['2026-12-03'] } }, data: { news: [{ title: 'ISM services PMI rises to 53.1 in November', eventTime: '2026-12-03T15:03:00Z' }] }, day: { sessions: { us: '2026-12-04' },
    facts: [...prices, move('NVDA', -7.8, { cause: { word: '오픈AI 매출 부진' } }), move('AVGO', -7.8), move('ORCL', -9.4, { cause: { word: '신용 위험 확대' } })] } });
  assert.deepEqual([saturday.failures, saturday.warnings], [[], []]);
  const preview = publishedCompleteness({ now, macroCalendar: { schedules: { ...future, 'us-nfp': ['2026-12-04', ...future['us-nfp']] } },
    data: { news: [{ title: 'What to expect: jobs report expected to show 50K added', pubDate: '2026-12-04T13:00:00Z' },
      { title: 'Preview: jobs report expected to show 50K added', pubDate: '2026-12-04T14:00:00Z' }] },
    day: { sessions: { us: '2026-12-04' }, facts: [...prices, { kind: 'release', label: '미국 실업률', date: '2026-11-06', actual: 4 }] } });
  assert.deepEqual(preview.warnings, ['release without a result: us-nfp 2026-12-04'], 'a dated preview or the old release does not fill the current result');
  const { buildMacroCalendarPayload } = await import('./lib/official-calendars.mjs');
  const partialCalendar = buildMacroCalendarPayload({ nowMs: now, fredSchedules: macroCalendar.schedules, fomc: { meta: { fomcStatus: 'ok' } } });
  assert.equal(partialCalendar.status, 'partial');
  assert.deepEqual(partialCalendar.missingUpcoming, ['us-nfp']);
  assert.deepEqual(partialCalendar.schedules['us-nfp'], ['2026-12-04']);
  const completeCalendar = buildMacroCalendarPayload({ nowMs: now, fredSchedules: future, fomc: { meta: { fomcStatus: 'ok' } } });
  assert.equal(completeCalendar.status, 'ok');
  assert.deepEqual(completeCalendar.missingUpcoming, []);
  // The latest closed session against the ledger's: the 12/7 US close (21:00Z) reached the ledger six hours late.
  // A 24-hour instrument's fact is dated by the clock (a bitcoin fact days old is not a present price).
  const ledgerAt = (sessions, at) => publishedCompleteness({ now: Date.parse(at), day: { sessions, facts: [...prices.map((fact) => (['btc', 'eth'].includes(fact.asset) ? { ...fact, date: at.slice(0, 10) } : fact)), move('NVDA', -7.8, { cause: { word: '실적' } })] } }).failures;
  assert.deepEqual(ledgerAt({ us: '2026-12-04', kr: '2026-12-07' }, '2026-12-07T23:00:00Z'), [], 'two hours after the close is inside the grace');
  assert.deepEqual(ledgerAt({ us: '2026-12-04', kr: '2026-12-07' }, '2026-12-08T00:00:00Z'), ['US session 2026-12-07 closed 180 minutes ago and the ledger still stands at 2026-12-04']);
  assert.deepEqual(ledgerAt({ us: '2026-12-07', kr: '2026-12-07' }, '2026-12-08T09:30:00Z'), ['KR session 2026-12-08 closed 180 minutes ago and the ledger still stands at 2026-12-07']);
  assert.deepEqual(ledgerAt({ us: '2026-12-04', kr: '2026-12-04' }, '2026-12-06T11:30:00Z'), [], 'a weekend has no newer session to reflect');
  assert.deepEqual(saturday.counts, { assets: ASSETS.length, missingAssets: 0, unusableAssets: 0, rankedMoves: 3, causedMoves: 2, unexplainedLarge: 0, pastReleases: 1, koreaLarge: 0, koreaUncaused: 0, topEvent: 'not-judged' });
  // News providers lag the close: no cause on the 12/7 session one hour after its 21:00Z close is pending, not a failure;
  // past the ledger's 150-minute grace (SESSION_REFLECT_GRACE_MS) it fails.
  const uncaused = (at) => publishedCompleteness({ now: Date.parse(at), day: { sessions: { us: '2026-12-07', kr: '2026-12-07' },
    facts: [...prices.map((fact) => (['btc', 'eth'].includes(fact.asset) ? { ...fact, date: at.slice(0, 10) } : fact)), ...['NVDA', 'AVGO', 'ORCL'].map((sym) => ({ ...move(sym, -3), date: '2026-12-07' }))] } });
  const early = uncaused('2026-12-07T22:00:00Z');
  assert.deepEqual([early.failures, early.pending], [[], ['none of the 3 ranked moves of 2026-12-07 carries a cause (0/3)']], 'inside the grace the missing causes are pending');
  assert.deepEqual(uncaused('2026-12-08T00:00:00Z').failures, ['none of the 3 ranked moves of 2026-12-07 carries a cause (0/3)'], 'past the grace they fail');
});

// The published-day classes the v60.91 audit listed and the check left open: a session of one or two ranked moves without
// any cause (12/8: 0 of 2 passed), a Korean index session past the large-move line without a cause (12/4: KOSPI -5.0%,
// KOSDAQ -5.9%), and the day's top event absent from the 브리핑 reading (12/4: the reading led with a SiTime split).
check('v60.99 published completeness: ranked moves judged from one up, Korean index causes, the top event in the briefing', async () => {
  const { publishedCompleteness, KOREA_CAUSE_PCT } = await import('./lib/published-completeness.mjs');
  const { ASSETS } = await import('../src/domain/market/day/facts.js');
  const { RULES } = await import('../src/domain/rules/thresholds.js');
  const at =(date, rest = {}) => ASSETS.map((asset) => ({ kind: 'price', asset: asset.field, date, value: 1, change: 0.5, ...rest }));
  const move = (sym, change, date, extra = {}) => ({ id: `stock:${sym}:${date}`, kind: 'stock-move', date, rank: 'lead', subjects: [sym], label: sym === 'NVDA' ? '엔비디아' : sym, change, ...extra });
  // 12/8 (US close 21:00Z): two and one ranked moves, none caused, three hours after the close.
  const usAt = (moves, now = '2026-12-09T00:00:00Z') => publishedCompleteness({ now: Date.parse(now), day: { sessions: { us: '2026-12-08', kr: '2026-12-08' }, facts: [...at('2026-12-08'), ...moves] } });
  assert.deepEqual(usAt([move('MSFT', -3, '2026-12-08'), move('ORCL', -4, '2026-12-08')]).failures, ['none of the 2 ranked moves of 2026-12-08 carries a cause (0/2)'], 'two ranked moves without a cause fail');
  assert.deepEqual(usAt([move('MSFT', -3, '2026-12-08')]).failures, ['none of the 1 ranked moves of 2026-12-08 carries a cause (0/1)'], 'one ranked move without a cause fails');
  assert.deepEqual(usAt([move('MSFT', -3, '2026-12-08')], '2026-12-08T22:00:00Z').pending, ['none of the 1 ranked moves of 2026-12-08 carries a cause (0/1)'], 'inside the grace it is pending');
  assert.deepEqual(usAt([move('MSFT', -3, '2026-12-08', { cause: { word: '실적' } }), move('ORCL', -4, '2026-12-08')]).failures, [], 'one of two with a cause passes');
  assert.deepEqual(usAt([]).failures, [], 'a session without ranked moves has nothing to explain');
  assert.equal(KOREA_CAUSE_PCT, RULES.largeMove.attributionKospiPct, 'the Korean line is the briefing large-move line');
  // 12/4 KR (close 06:30Z): KOSPI -5.0%, KOSDAQ -5.9% without a cause line, read on Sunday.
  const krAt = (rows, now = '2026-12-06T11:30:00Z', session = '2026-12-04') => publishedCompleteness({ now: Date.parse(now), day: { sessions: { us: '2026-12-04', kr: session },
    facts: [...at('2026-12-04').filter((fact) => !['kospi', 'kosdaq'].includes(fact.asset)), ...rows.map(([asset, change, cause]) => ({ kind: 'price', asset, date: session, value: 1, change, ...(cause ? { cause: { word: cause } } : {}) })), move('NVDA', -7.8, '2026-12-04', { cause: { word: '오픈AI 매출 부진' } })] } });
  const kr = krAt([['kospi', -5.0], ['kosdaq', -5.9]]);
  assert.deepEqual(kr.failures, ['Korean index move without a cause: kospi -5.0%, kosdaq -5.9% (2026-12-04)']);
  assert.deepEqual([kr.counts.koreaLarge, kr.counts.koreaUncaused], [2, 2]);
  assert.deepEqual(krAt([['kospi', -5.0, '오픈AI 쇼크'], ['kosdaq', -5.9, '오픈AI 쇼크']]).failures, [], 'both with a cause pass');
  assert.deepEqual(krAt([['kospi', 1.7], ['kosdaq', -KOREA_CAUSE_PCT + 0.01]]).failures, [], 'under the line nothing is asked');
  const krEarly = krAt([['kospi', -5.0], ['kosdaq', -5.9]], '2026-12-08T07:30:00Z', '2026-12-08');
  assert.deepEqual([krEarly.failures.filter((line) => /Korean/.test(line)), krEarly.pending], [[], ['Korean index move without a cause: kospi -5.0%, kosdaq -5.9% (2026-12-08)']], 'one hour after the Seoul close it is pending');
  // The top event: the heaviest thread's lead of the session against the verified reading written after the 12/4 close.
  const briefing = (summary, generatedAt = '2026-12-05T00:00:00Z', status = 'verified') => publishedCompleteness({ now: Date.parse('2026-12-06T11:30:00Z'),
    data: { marketAnalysis: { status, generatedAt, summary } },
    day: { sessions: { us: '2026-12-04', kr: '2026-12-04' }, threads: [{ id: 't2', lead: 'stock:SITM:2026-12-04', weight: 40 }, { id: 't1', lead: 'stock:NVDA:2026-12-04', weight: 900 }],
      facts: [...at('2026-12-04'), move('NVDA', -7.8, '2026-12-04', { cause: { word: '오픈AI 매출 부진' } }), move('SITM', 12, '2026-12-04', { label: '사이타임', cause: { word: '주식 분할' } })] } });
  const missed = briefing('12/4 하락의 보도된 이유는 확인되지 않았고 사이타임 주식 분할 발표와 연결되는 정도입니다.');
  assert.deepEqual([missed.failures, missed.warnings, missed.counts.topEvent], [[], ['top event not in the briefing: stock:NVDA:2026-12-04 (2026-12-04) — the reading names none of 엔비디아, NVDA, 오픈AI 매출 부진', 'macro-calendar.json has no schedules: release results not judged'], 'missing'], 'a miss is a warning');
  assert.equal(briefing('엔비디아가 -7.8% 내렸습니다.').counts.topEvent, 'in');
  assert.equal(briefing('NVDA -7.8%.').counts.topEvent, 'in', 'the ticker names it');
  assert.equal(briefing('오픈AI 매출 부진 보도에 반도체가 밀렸습니다.').counts.topEvent, 'in', 'the cause names it');
  assert.equal(briefing('사이타임', '2026-12-04T20:00:00Z').counts.topEvent, 'not-judged', 'a reading written before the close is of the session before');
  assert.equal(briefing('사이타임', '2026-12-05T00:00:00Z', 'blocked').counts.topEvent, 'not-judged', 'a blocked reading is not judged');
});

await Promise.all(pending);
if (failures.length) { console.error(`day-cause: ${failures.length} failed`); process.exit(1); }
console.log('day-cause: all checks passed');
