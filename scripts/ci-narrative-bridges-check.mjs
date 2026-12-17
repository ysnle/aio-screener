#!/usr/bin/env node
// The day narrative and its bridges (day-narrative.js, bridges.js). The 12/3 replay put verdicts that read against each
// other side by side with nothing between them ("약화 신호 없음" over "동반 약세 전환 확인 중", "강한 냉각" beside "52주 범위
// 72%", "공포·탐욕 35 공포" under "심리 판정 중립"), and one session sentence stood on six screens. This gate holds, on
// fixtures built here:
//   1. every conflict pair fires on its own fixture, says one sentence with at most three numbers, and stays silent
//      without its inputs;
//   2. every screen a pair names paints it (the renderer calls bridgesFor or the story tie with that screen and the
//      inputs the pair reads);
//   3. each narrative clause is quoted by one screen only, and a clause carries no number beyond a date;
//   4. the replaced composers stay gone.
//   node scripts/ci-narrative-bridges-check.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFLICT_PAIRS, bridgesOf, bridgesFor } from '../src/domain/market/story/bridges.js';
import { SCREEN_CLAUSES, NARRATIVE_CLAUSES, dayNarrative, narrativeFor } from '../src/domain/market/story/day-narrative.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(resolve(root, file), 'utf8');
const failures = [];
const check = (name, fn) => { try { fn(); console.log(`  ok  ${name}`); } catch (error) { failures.push(name); console.error(`  FAIL ${name}\n       ${error.message}`); } };
// Numbers a reader counts: dates (12/3), times (22:40) and names (C3AI, S&P 500, 나스닥 100) are not figures.
const figures = (text) => String(text || '').replace(/S&P 500|나스닥 100|러셀 2000|[A-Za-z]+\d[A-Za-z0-9]*/g, '')
  .replace(/\d{1,2}\/\d{1,2}/g, '').replace(/\d{1,2}:\d{2}/g, '').match(/\d+(?:[.,]\d+)?/g) || [];

const FIXTURES = Object.freeze({
  'leaders-breadth': { shapeKey: 'split-up', advanceRatio: 0.6 },
  'day-verdict': { shapeKey: 'split-up', regime: { overall: '부담 우세', axes: [{ id: 'trend', title: '추세', state: 'burden' }, { id: 'rates', title: '금리', state: 'burden' }] } },
  'rates-quadrant': { ratesKind: 'real-up', creditCalm: true },
  'dollar-korea': { leadScenario: 'dollarsurge', wonStrong: false, foreignBuy: true },
  'breadth-structure': { breadthSignalsOn: 0, structureLead: '동반 약세 전환 확인 중에 가장 가까움' },
  'cooling-range': { temperature: 'cold', rangePosition: 72 },
  'fear-greed-verdict': { fearGreedBand: '공포', sentimentState: 'neutral' },
  'ma200-split': { ma200: [{ label: 'S&P 500', above: true }, { label: '나스닥 100', above: false }] },
  // v60.86 the 12/4 jobs report as the release owner reads it (release-reading.js); the fixture is its output shape.
  'release-mixed': { release: { kind: 'mixed', clause: '11월 고용 엇갈림', read: "일자리는 '급랭' 구간이지만 실업률이 예상보다 낮아, 경기 침체 쪽으로 단정하기 어려운 엇갈린 결과입니다" } }
});

// Where each screen a pair names is painted: the file and what it must call with that screen's inputs.
const WIRING = Object.freeze({
  home: [['src/ui/components/home-face.js', /bridgesFor\('home', narrative\.input\)/]],
  breadth: [['src/ui/pages/market.js', /bridge: breadthBridgeInput\(root\)/], ['src/ui/components/story-tie.js', /bridgesFor\(screen, narrative\.input\)/]],
  sentiment: [['src/ui/components/sentiment-board.js', /screen: 'sentiment', context: \{ bridge(,[^}]*)? \}/], ['src/ui/components/sentiment-board.js', /temperatureBridgeInput\(root\)/]],
  signal: [['src/ui/components/market-story.js', /bridgesFor\('signal', narrative\.input\)/]],
  'signal-story': [['src/ui/components/market-story.js', /bridgesFor\('signal-story', \{[^\n]*\n?[^\n]*ratesKind: story\.rates\?\.kind/]],
  'signal-korea': [['src/ui/components/market-story.js', /bridgesFor\('signal-korea', signalBridgeInput\(/]]
});

check('v60.86 bridges: every conflict pair fires on its own fixture with one sentence of at most three numbers, and is silent without inputs', () => {
  assert.deepEqual(CONFLICT_PAIRS.map((pair) => pair.id).sort(), Object.keys(FIXTURES).sort(), 'v60.86 bridges: one fixture per pair');
  assert.deepEqual(bridgesOf({}), [], 'v60.86 bridges: no inputs, no bridge');
  for (const pair of CONFLICT_PAIRS) {
    const fired = bridgesOf(FIXTURES[pair.id]).find((row) => row.id === pair.id);
    assert.ok(fired?.said, `v60.86 bridges: ${pair.id} fires on its fixture`);
    assert.ok(figures(fired.said).length <= 3, `v60.86 bridges: ${pair.id} has at most three numbers: ${fired.said}`);
    assert.doesNotMatch(fired.said, /사세요|파세요|매수하|매도하/, `v60.86 bridges: ${pair.id} gives no order`);
    assert.ok(pair.a && pair.b && pair.screens.length, `v60.86 bridges: ${pair.id} names its two states and its screens`);
  }
  // The pair needs both sides: one side alone does not fire.
  assert.equal(bridgesOf({ temperature: 'cold', rangePosition: 20 }).length, 0, 'v60.86 bridges: cooling in the lower range needs no bridge');
  assert.equal(bridgesOf({ fearGreedBand: '공포', sentimentState: 'burden' }).length, 0, 'v60.86 bridges: fear under a burden verdict agrees');
  assert.equal(bridgesOf({ ma200: [{ label: 'S&P 500', above: true }, { label: '나스닥 100', above: true }] }).length, 0, 'v60.86 bridges: both above, no split');
  assert.equal(bridgesOf({ release: { kind: 'band', clause: '10월 CPI 조금 높음' } }).length, 0, 'v60.86 bridges: a release whose components agree needs no bridge');
  assert.ok([...bridgesFor('home', FIXTURES['release-mixed'])].every((row) => row.said.length <= 20 && row.link?.route === 'macro'), 'v60.86 bridges: 오늘 gets the release clause (20 characters) and the link to 매크로 › 발표');
});

check('v60.86 bridges: every screen a pair names paints it, with the inputs the pair reads', () => {
  for (const pair of CONFLICT_PAIRS) {
    for (const screen of pair.screens) {
      assert.ok(WIRING[screen], `v60.86 bridges: ${pair.id} names ${screen}, which has a wiring entry`);
      assert.equal(bridgesFor(screen, FIXTURES[pair.id]).some((row) => row.id === pair.id), true, `v60.86 bridges: bridgesFor(${screen}) returns ${pair.id}`);
      for (const [file, pattern] of WIRING[screen]) assert.match(read(file), pattern, `v60.86 bridges: ${file} paints ${screen}'s bridges`);
    }
  }
});

check('v60.86 day narrative: each clause is quoted by one screen only; empty AI readings take the rule clauses', () => {
  const quoted = Object.values(SCREEN_CLAUSES).flat();
  assert.equal(new Set(quoted).size, quoted.length, `v60.86 narrative: a clause on two screens: ${quoted.join(',')}`);
  for (const id of quoted) assert.ok(NARRATIVE_CLAUSES.includes(id) || id === 'topics', `v60.86 narrative: ${id} is a clause`);
  assert.match(read('src/ui/components/story-tie.js'), /const clauses = narrativeFor\(screen, narrative\)[\s\S]*rule: !face && head \? clauses\.slice\(1\) : clauses/, 'v60.86 narrative: the story tie hands the clauses on, less the one that became the head');
  assert.match(read('src/ui/components/screen-reading.js'), /screen-reading__text--rule/, 'v60.86 narrative: the reading place paints the rule clauses untagged');
  for (const file of ['src/ui/components/sentiment-board.js', 'src/ui/pages/market.js', 'src/ui/pages/news.js']) assert.match(read(file), /rule: [^\n]*\.rule/, `v60.86 narrative: ${file} passes the rule clauses`);
});

check('v60.86 day narrative: clauses carry no figure beyond a date, and the session sentence is not a fallback line on other screens', () => {
  const us = '2026-12-02';
  const day = { sessions: { us, kr: '2026-12-03' }, facts: [
    { id: `brief:AI:${us}`, kind: 'brief', briefKind: 'earnings', subjects: ['AI'], label: 'C3AI', date: us, materiality: 70, rank: 'lead' },
    { id: 'event:nvda-hearing', kind: 'event', label: '젠슨 황 상원 공개 청문회', date: '2026-12-03', materiality: 60, rank: 'major' }] };
  const narrative = dayNarrative({ opening: { available: true, asOf: us, session: { shapeKey: 'split-up', shape: { text: '12/2 주도주는 내렸지만 종목 다수는 올랐습니다.' } } }, day, nowMs: Date.parse('2026-12-03T13:50:00Z'),
    regime: { available: true, overall: '부담 우세', axes: [{ id: 'trend', title: '추세', state: 'burden' }] }, advanceRatio: 0.6 });
  for (const id of [...NARRATIVE_CLAUSES, 'topics']) assert.equal(figures(narrative[id]?.text).length, 0, `v60.86 narrative: ${id} carries no figure: ${narrative[id]?.text}`);
  assert.deepEqual(narrativeFor('sentiment', narrative), [], 'v60.86 narrative: 투자 심리 quotes no day clause');
  assert.doesNotMatch(read('src/domain/market/story/screen-story.js'), /summary: true/, 'v60.86 narrative: no session-summary fallback line');
});

check('v60.86 day narrative: the replaced composers stay gone', () => {
  assert.doesNotMatch(read('src/ui/components/briefing-report.js'), /readingLead/, 'v60.86 readingLead deleted');
  assert.doesNotMatch(read('src/domain/market/rotation/rotation-read.js'), /rotationPlainSaid/, 'v60.86 rotationPlainSaid deleted');
  assert.doesNotMatch(read('src/domain/market/day/why-rows.js'), /ASSET_CAUSE_TOPICS|assetCauseTopic/, 'v60.86 the asset cause table is cause-topics.js');
});

// The second pass over the market and 매크로 faces: each block opens with a reading, figure chains are rows, rate moves on
// a head read in %p, and no collection or "cannot" sentence stands on the face.
const checkAsync = async (name, fn) => { try { await fn(); console.log(`  ok  ${name}`); } catch (error) { failures.push(name); console.error(`  FAIL ${name}\n       ${error.message}`); } };
await checkAsync('v60.86 market faces: heads in %p, readings on the bare blocks, no collection text', async () => {
  const { faceUnits } = await import('../src/domain/content/face-terms.js');
  assert.equal(faceUnits('10년 금리는 20거래일 +13bp로'), '10년 금리는 20거래일 +0.13%p로', 'v60.86 a head reads a rate move in %p');
  assert.equal(faceUnits('-3bp, 1,250bp'), '-0.03%p, 12.50%p', 'v60.86 faceUnits keeps the sign and reads thousands');
  const { beatButFellSaid } = await import('../src/domain/briefing/event-aftermath.js');
  assert.match(beatButFellSaid({ beats: 8, fell: 0, rose: 0 }), /절반 이하/);
  const said = beatButFellSaid({ beats: 13, fell: 12 });
  assert.ok(figures(said).length <= 2 && /주당순이익.*주가가 내린/.test(said), `v60.86 the 발표 head is two figures and what they mean: ${said}`);
  const { slotSummaryText } = await import('../src/ui/components/market-timeline.js');
  assert.equal(slotSummaryText({ summary: 'VIX -6.97%, WTI -0.89%로 움직였고, 이 시간대 주요 헤드라인 6건이 수집됐습니다.', moves: [{}] }), '', 'v60.86 a rule summary that only restates the chips is not drawn');
  assert.equal(slotSummaryText({ summary: '주요 지표는 직전 회차와 같은 값이었고, 이 시간대 주요 헤드라인 6건이 수집됐습니다.', moves: [] }), '', 'v60.86 a rule summary that says nothing moved is not drawn');
  assert.equal(slotSummaryText({ summary: '유가가 크게 올랐고, 이 시간대 주요 헤드라인 6건이 수집됐습니다.', moves: [] }), '유가가 크게 올랐습니다.', 'v60.86 the collection tail leaves the slot summary');
  const { postureParts } = await import('../src/ui/components/market-structure.js');
  const [lead, rows] = postureParts('동반 약세에 가깝습니다. 확인: 지수 50일선 아래 반증: 폭 62% 다음 확인: 12/4 고용');
  assert.ok(!/확인:/.test(lead) && rows.length === 3, `v60.86 the structure reading's labelled parts are rows: ${lead} | ${JSON.stringify(rows)}`);
  const { leadershipSaid } = await import('../src/ui/components/market-regime.js');
  assert.match(leadershipSaid('break', 'mixed'), /돌아서야.*위험 회피로 번지지는/, 'v60.86 the leaders line reads the state words');
  assert.equal(leadershipSaid('holding', 'unknown'), '', 'v60.86 no reading when neither state says much');
  const { assetsMeaning } = await import('../src/ui/components/macro-board.js');
  assert.match(assetsMeaning('rsp', 'btc'), /위험 선호가 넓게 살아나지 못한 구간입니다/, 'v60.86 the 자산군 head says what the ranking means for stocks');
  const { macroReleaseCards } = await import('../src/domain/briefing/macro-releases.js');
  const older = { id: 'us-nfp', date: '2020-01-03' };
  const recent = { id: 'us-cpi', date: '2020-01-10' };
  assert.deepEqual(macroReleaseCards([older, recent]).map(row => row.id), ['us-cpi', 'us-nfp']);
  assert.equal(macroReleaseCards([recent, { ...older, date: recent.date }])[0].id, 'us-nfp');
  const [card] = macroReleaseCards([{ id: 'us-cpi', items: [{ label: 'CPI 전년 대비', valueText: '+2.8%', targetText: '목표 2%보다 0.8%p 높음' }] }]);
  assert.ok(card.items[0].targetText === null && card.raw[0][1] === '목표 2%보다 0.8%p 높음', 'v60.86 the CPI comparator note is off the figure line');
  // The head names the next item (its pointer); the schedule block opens with what that item decides, never the item again.
  assert.equal(SCREEN_CLAUSES['home-ahead']?.[0], 'fork', 'v60.86 오늘 밤과 다음 일정 opens with the fork clause');
  assert.match(read('src/ui/components/macro-crossroads.js'), /rows: true/, 'v60.86 the scenario frame reads as a table');
});

// One sentence, one view (DESIGN §6.1-2): the rendered check (ci-screen-structure-check.mjs) judges every view pair with
// crossViewDuplicates and the market views' first screens with headElementsMissing. Their rows here: the five sentences
// that stood on two views on 12/3, one of them the allowed credit quote; two views of one route count.
await checkAsync('v60.86 view duplicates: a reading sentence on two views fails, two views of one route included; the credit quote pair is allowed', async () => {
  const { crossViewDuplicates, headElementsMissing } = await import('./lib/screen-structure.mjs');
  const credit = '시장 전체 신용은 보통이지만, 최하위 등급(CCC)은 추가 금리가 사상 최고입니다.';
  const scenario = '달러는 올랐지만 원화는 강하고 외국인은 사고 있어, 한국 주식에는 부담이 덜한 하루였습니다.';
  const states = [{ key: 'signal-story', sentences: [scenario] }, { key: 'signal-korea', sentences: [scenario] },
    { key: 'macro-topics', sentences: [credit] }, { key: 'themes-ai', sentences: [credit] }, { key: 'theme-semiconductor', sentences: [credit] }];
  const found = crossViewDuplicates(states, { allow: [['macro-topics', 'themes-ai']] });
  assert.deepEqual(found.map((row) => row.views), [['signal-korea', 'signal-story'], ['macro-topics', 'theme-semiconductor', 'themes-ai']]);
  assert.deepEqual(crossViewDuplicates(states.slice(2, 4), { allow: [['macro-topics', 'themes-ai']] }), [], 'v60.86 the allowed pair alone passes');
  assert.deepEqual(crossViewDuplicates([{ key: 'a', sentences: ['짧은 문장입니다.'] }, { key: 'b', sentences: ['짧은 문장입니다.'] }]), [], 'v60.86 under 40 characters is a label, not a reading');
  // (i) one route with other parameters is one view: three tickers' 재무 공시 or two presets of one list share a sentence.
  const note = '회계연도 마감 시점이 회사마다 달라, 차이가 큰 회사는 같은 시기로 읽지 않습니다.';
  assert.deepEqual(crossViewDuplicates(['AAPL', 'PATH', 'S'].map((sym) => ({ key: `fundamental-${sym}`, route: 'fundamental', view: 'fundamental:', entity: `fundamental:${sym}`, sentences: [note] }))), [], 'v60.86 (i) other tickers on one view are one view');
  assert.equal(crossViewDuplicates([{ key: 'fundamental-AAPL', view: 'fundamental:', sentences: [note] }, { key: 'ticker-AAPL-overview', view: 'ticker:overview', sentences: [note] }]).length, 1, 'v60.86 (i) two routes stay two views');
  // (ii) the ticker hero above 개요/사업/쟁점 is one block counted once; the same text in a tab's own block still fails.
  const hero = '12/2 -3.0%, 같은 소프트웨어/클라우드 종목들과 달리 내렸고 나스닥 100보다 더 내렸습니다.';
  const tab = (sym, view, block) => ({ key: `ticker-${sym}-${view}`, route: 'ticker', view: `ticker:${view}`, entity: `ticker:${sym}`, sentences: [{ text: hero, block }] });
  assert.deepEqual(crossViewDuplicates([tab('PATH', 'overview', 'section#ticker-hero-context'), tab('PATH', 'business', 'section#ticker-hero-context'), tab('S', 'outlook', 'section#ticker-hero-context'), tab('S', 'overview', 'section#ticker-hero-context')]), [], 'v60.86 (ii) entity chrome counts once');
  assert.equal(crossViewDuplicates([tab('PATH', 'overview', 'section#ticker-hero-context'), tab('PATH', 'outlook', 'section#co-outlook')]).length, 1, 'v60.86 (ii) the same sentence in two tabs\' own blocks is a duplicate');
  assert.equal(crossViewDuplicates([tab('PATH', 'overview', 'section#ticker-hero-context'), tab('PATH', 'business', 'section#ticker-hero-context'), { key: 'news', view: 'news:', sentences: [hero] }]).length, 1, 'v60.86 (ii) chrome repeated on another route is a duplicate');
  // (iii) a fixed note inside an opened method or sources fold is not a reading; inside a raw-table fold it still counts.
  assert.deepEqual(crossViewDuplicates([{ key: 'a', sentences: [{ text: note, fold: 'method' }] }, { key: 'b', sentences: [{ text: note, fold: 'method' }] }]), [], 'v60.86 (iii) method notes are not readings');
  assert.equal(crossViewDuplicates([{ key: 'a', sentences: [{ text: note, fold: 'raw-table' }] }, { key: 'b', sentences: [note] }]).length, 1, 'v60.86 (iii) only method and sources folds are exempt');
  // C5: what, why, so-what and next on the first screen.
  assert.deepEqual(headElementsMissing('12/2 미국 정규장은 보합이었습니다. 큰 움직임 뒤에는 실적이 있었습니다. 판정은 부담 우세입니다. 다음 확인은 고용보고서입니다.', '12/2 미국 정규장은 보합이었습니다.'), []);
  assert.deepEqual(headElementsMissing('S&P 500 -0.04% 나스닥 100 -0.6%', ''), ['what', 'why', 'soWhat', 'next']);
});

if (failures.length) { console.error(`narrative-bridges: ${failures.length} failed`); process.exit(1); }
console.log('narrative-bridges: all checks passed');
