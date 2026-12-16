// v61.03 day shapes (12/11 pinned session: an up day, SOX +4.2%, Nasdaq 100 +1.3%, mixed movers, the next Korean session
// 12/14 not yet open). The screen-structure gates had only met broad down days: on this one two views printed one
// owner's sentence and eight market views' first screens carried no why. Each owner is checked here on the day shapes
// down-broad / up-broad / up-narrow / mixed / flat, not on the one fixture.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const source = (rel) => readFileSync(path.join(root, rel), 'utf8');
  const { HEAD_ELEMENTS, DUPLICATE_MIN_CHARS, segmentsOf, countNumbers } = await load('scripts/lib/screen-structure.mjs');
  const { HEAD_MAX_CHARS, headLength } = await load('src/domain/content/head-sentence.js');
  const why = (text) => HEAD_ELEMENTS.why.test(String(text || ''));
  const sentences = (text) => segmentsOf(text).filter((s) => s.sentence && s.text.length >= DUPLICATE_MIN_CHARS).map((s) => s.text);
  // A section that throws on a missing export is that section's failure, so every later section still runs.
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`v61.03 day-shapes section ${id} threw: ${error.message}`); } };

  // 1. 오늘's 한국장 block quotes the pending order in its own short words; the pending sentences stay 시장 상태 › 한국's.
  await section('1', async () => {
    const { koreaSessionRead } = await load('src/domain/market/korea/korea-session-read.js');
    const rows = [
      { date: '2026-12-01', kospi: 5284.58, sox: 9883.19, ndx: 27000 },
      { date: '2026-12-02', kospi: 5348.86, sox: 9626.8, ndx: 27100 },
      { date: '2026-12-03', kospi: 5518.27, sox: 10002.29, ndx: 27610.5 },
      { date: '2026-12-04', kospi: 5241.55, sox: 9362.48, ndx: 26895.39 }
    ];
    const usDay = (sox) => rows.map((row) => (row.date === '2026-12-04' ? { ...row, sox } : row));
    for (const [shape, sox, way] of [['down-broad', 9362.48, '하락'], ['up-narrow', 10400, '상승'], ['up-broad', 10800, '상승']]) {
      const read = koreaSessionRead({ history: usDay(sox) });
      const quote = read?.pendingQuote?.text || '';
      ok(quote === `미국 반도체 ${way} 뒤 첫 한국장은 12/7(월)입니다.`, `v61.03 ${shape}: 오늘 quotes the pending order in its own words`, quote);
      ok(!sentences(read?.order?.text).some((text) => sentences(quote).includes(text)) && quote.length < DUPLICATE_MIN_CHARS, `v61.03 ${shape}: the quote shares no reading sentence with 시장 상태 › 한국`, quote);
    }
    ok((koreaSessionRead({ history: usDay(10002.29) })?.pendingQuote?.text || '') === '', 'v61.03 flat: a SOX session that prints 0.0% has no direction to quote');
    ok((koreaSessionRead({ history: rows.map((row) => (row.date === '2026-12-04' ? { ...row, sox: undefined } : row)) })?.pendingQuote?.text || '') === '', 'v61.03 reflected: no US session pending, no quote');
    const home = source('src/ui/components/home-face.js');
    ok(/read\?\.pendingQuote\?\.text/.test(home) && !/read\?\.pending\?\.text/.test(home), 'v61.03 오늘 prints the quote, never the pending sentences');
  });

  // 2. The AI funding chain's count is quoted once (매크로 › 주제별); 시장 상태's AI-capex branch only links there.
  await section('2', async () => {
    const { createFakeDocument } = await load('scripts/lib/fake-dom.mjs');
    const { fundingChainPointer } = await load('src/ui/components/ai-funding-chain.js');
    const chain = { said: { text: '자동 집계 고리 4개 중 3개 부담 커짐, 1개 완화' } };
    const doc = createFakeDocument();
    const linkOnly = fundingChainPointer(doc, chain, { count: false });
    ok(!!linkOnly && !(linkOnly.textContent || '').includes(chain.said.text) && linkOnly.querySelector?.('button')?.dataset?.arg === 'themes', 'v61.03 the branch pointer is the way to 테마와 섹터 without the count sentence', linkOnly?.textContent);
    ok((fundingChainPointer(doc, chain)?.textContent || '').includes(chain.said.text), 'v61.03 매크로 keeps the quoted count');
    ok(/fundingChainPointer\(doc, fundingChainFor\(root\), \{ count: false \}\)/.test(source('src/ui/components/macro-crossroads.js')), 'v61.03 the AI-capex branch links without the count');
  });

  // 3. 뉴스 › 발표 heads with its own reading on any season, so it never falls back to 주요's day line.
  await section('3', async () => {
    const { releasesHeadSaid } = await load('src/domain/briefing/event-aftermath.js');
    const brief = (firstPct) => ({ kind: 'earnings', figures: [], reaction: { firstPct } });
    const heads = {
      'down-broad': releasesHeadSaid([brief(-3), brief(-5), brief(-1)]),
      'up-broad': releasesHeadSaid([brief(3), brief(5), brief(1)]),
      mixed: releasesHeadSaid([brief(3), brief(-5), brief(1), brief(-2)]),
      flat: releasesHeadSaid([brief(null), brief(null)])
    };
    for (const [shape, text] of Object.entries(heads)) {
      const first = segmentsOf(text)[0]?.text || '';
      ok(!!first && headLength(first) <= HEAD_MAX_CHARS && countNumbers(first) <= 2, `v61.03 ${shape}: 발표 has a head sentence of its own within the head limit`, text);
    }
    ok(/주가가 내린/.test(heads['down-broad']) && /주가가 오른/.test(heads['up-broad']) && /갈렸습니다/.test(heads.mixed) && /종가를 확인하지 못/.test(heads.flat), 'v61.03 the head says which way the reports closed', JSON.stringify(heads));
    ok(/보합/.test(releasesHeadSaid([brief(0), brief(0), brief(-1)])), 'Unchanged closes belong in the denominator');
    ok(releasesHeadSaid([]) === '', 'v61.03 no report, no head');
    ok(/releasesHeadSaid\(all\)/.test(source('src/ui/components/event-briefs.js')), 'v61.03 발표 paints releasesHeadSaid');
  });

  // 4. A story line and its bridges are one block of the view: one body inside the static host.
  await section('4', async () => {
    ok(/el\(doc, 'div', null, 'story-tie__body'\)/.test(source('src/ui/components/story-tie.js')) && /host\.replaceChildren\(\.\.\.\(body \? \[body\] : \[\]\)\)/.test(source('src/ui/components/story-tie.js')),
      'v61.03 the story line and its bridges share one body');
    ok(/\.story-tie__body \{ display: grid; gap: 6px; \}/.test(source('src/ui/styles/v2-market.css')) && /\.page > \.story-tie:empty \{ min-height: 72px; \}/.test(source('src/ui/styles/v2-market.css')),
      'v61.03 the body keeps the line spacing and the empty host keeps its first-paint hold');
  });

  // 5. 뉴스 › 주요 and 금리와 환율 › 자산군: the reason the session's headlines gave, on a rise and on another asset too.
  await section('5', async () => {
    const { newsReasonSaid, reportedCause } = await load('src/domain/news/news-head.js');
    const headline = (titleKo, score = 50) => ({ kind: 'headline', date: '2026-12-11', titleKo, score });
    const newsDay = (...titles) => ({ facts: titles.map((t) => headline(t)) });
    for (const [shape, title, word] of [['up-broad', '미국 증시, 유가 급락에 반등', '상승 이유로 유가 급락을'], ['up-narrow', '뉴욕 증시, 엔비디아 랠리로 상승', '상승 이유로 엔비디아 랠리를'],
      ['down-broad', '미국 주식 시장 오늘: 금리 인상 우려로 하락', '하락 이유로 금리 인상 우려를']]) {
      const said = newsReasonSaid(newsDay(title), '2026-12-11').text;
      ok(said.includes(word) && why(said), `v61.03 ${shape}: 뉴스 says the reason the index headline gave`, said);
    }
    ok(newsReasonSaid(newsDay('금리 인상 우려로 하락'), '2026-12-11').text === '', 'v61.03 a headline without a market subject gives no index reason');
    const oil = reportedCause(newsDay('유가, 이란 전쟁 억제를 위한 미 하원 표결과 네타냐후 퇴진으로 하락'), '2026-12-11', { subject: 'wti', change: -6.1 });
    ok(oil?.down === true && /퇴진$/.test(oil.cause), 'v61.03 an asset headline gives that asset its reported reason', JSON.stringify(oil));
    ok(reportedCause(newsDay('유가, 감산 기대로 상승'), '2026-12-11', { subject: 'wti', change: -6.1 }) === null, 'v61.03 a headline pointing the other way is not the move\'s reason');
    ok(reportedCause(newsDay('금리 인상 우려로 하락'), '2026-12-11', { subject: 'gold', change: -1 }) === null, 'v61.03 금리 is not 금');
    const { assetsDayLine } = await load('src/ui/components/macro-board.js');
    const assetDay = { facts: [{ kind: 'price', asset: 'wti', label: 'WTI 유가', date: '2026-12-11', change: -6.1, z: 2.3 }, headline('유가, 이란 전쟁 억제를 위한 미 하원 표결과 네타냐후 퇴진으로 하락')] };
    const assetLine = assetsDayLine(assetDay, '2026-12-11', Date.parse('2026-12-12T00:00:00Z'));
    ok(why(assetLine) && /기사 제목은 하락 이유로/.test(assetLine), 'v61.03 자산군: an unusual asset day without a ledger cause carries its headlines\' reason', assetLine);
  });

  // 6. 투자 심리: every shape × mood cell says why the mood stands where it does.
  await section('6', async () => {
    const { SCREEN_TIE_WORDS } = await load('src/domain/content/screen-tie-words.js');
    const missing = Object.entries(SCREEN_TIE_WORDS.sentiment).filter(([, text]) => !why(text)).map(([key]) => key);
    ok(!missing.length, 'v61.03 every 투자 심리 head cell carries its why', missing.join(', '));
  });

  // 7. 기술적 분석 › 지수: a why when no single index stands out — all under the 50-day line, all above, or split.
  await section('7', async () => {
    const mc = await load('src/domain/technical/market-charts.js');
    const card = (field, label, s50) => ({ field, label, asOf: '2026-12-11', boundary: { state: 'flipped' }, s50 });
    for (const [shape, list] of [['down-broad', [-7, -5.9, -4]], ['up-broad', [3, 2.5, 4]], ['mixed', [-2, 1.5, 0.8]], ['flat', [-0.4, -0.3, -0.5]]]) {
      const lead = mc.chartsLeadLine([card('ndx', '나스닥 100', list[0]), card('spx', 'S&P 500', list[1]), card('rut', '러셀 2000', list[2])], { state: 'inside' }, '부담 우세');
      ok(why(lead), `v61.03 ${shape}: the 지수 lead says what presses or holds the indexes`, lead);
      ok(segmentsOf(lead).every((s) => countNumbers(s.text) <= 3), `v61.03 ${shape}: no lead sentence carries more than three numbers`, lead);
    }
  });

  // 8. 시장 상태 › 시나리오: the week's why and so-what on a broad and a flat week, not only a narrow one.
  await section('8', async () => {
    const { storyWeekHead } = await load('src/ui/components/market-story.js');
    const week = (kind, ndx, spx, rsp) => ({ sessions: 5, asOf: '2026-12-11', concentration: { kind }, bars: [{ id: 'ndx', label: '나스닥 100', pct: ndx }, { id: 'spx', label: 'S&P 500', pct: spx }, { id: 'rsp', label: '동일가중', pct: rsp }] });
    for (const [shape, story] of [['down-broad', week('broad-down', -2.2, -3.2, -3.6)], ['up-broad', week('broad-up', 2.1, 2.4, 2.9)], ['flat', week('flat', 0.2, 0.1, -0.1)],
      ['up-narrow', week('narrow-up', 4, 2, 0.5)], ['down-narrow', week('narrow-down', -4, -2, -0.5)]]) {
      const text = storyWeekHead(story);
      ok(why(text) && HEAD_ELEMENTS.soWhat.test(text), `v61.03 ${shape}: the week head carries why and so-what`, text);
      ok(headLength(segmentsOf(text)[0]?.text) <= HEAD_MAX_CHARS, `v61.03 ${shape}: the week head stays within the head limit`, text);
    }
  });

  // 9. 테마와 섹터 › 요약: a why on a mixed, an all-up, an all-down and a flat session, with or without a ledger cause.
  await section('9', async () => {
    const tr = await load('src/domain/themes/theme-read.js');
    const cells = (pairs) => Object.fromEntries(pairs.map(([id, median]) => [id, { median }]));
    const label = (id) => ({ semis: '반도체', aiInfra: 'AI 인프라', security: '사이버보안', saas: '엔터프라이즈 SaaS', appSoftware: '그 밖 응용 소프트웨어', market: '테마 종목 전체' }[id] || id);
    const d1 = (state, pairs, ref) => ({ asOf: '2026-12-11', labelOf: label, windows: [{ id: 'd1', state, cells: cells([...pairs, ['market', ref]]),
      rel: Object.fromEntries(pairs.map(([id, v]) => [id, v - ref])), leaders: pairs.filter(([, v]) => v - ref >= 1.5).map(([id]) => id), laggards: pairs.filter(([, v]) => v - ref <= -1.5).map(([id]) => id) }] });
    const shapes = {
      mixed: d1('diverging', [['semis', 2.6], ['aiInfra', 0.4], ['security', -1.1], ['saas', -1.4], ['appSoftware', -1.7]], 0),
      'up-broad': d1('together-up', [['semis', 3.1], ['aiInfra', 2.2], ['security', 1.4], ['saas', 1.2], ['appSoftware', 1.1]], 1.5),
      'down-broad': d1('together-down', [['semis', -3.1], ['aiInfra', -2.2], ['security', -1.4], ['saas', -1.2], ['appSoftware', -1.1]], -1.5),
      'up-narrow': d1('diverging', [['semis', 3.4], ['aiInfra', 0.4], ['security', 0.2], ['saas', 0.1], ['appSoftware', 0.3]], 0.3),
      flat: d1('none', [['semis', 0.2], ['aiInfra', 0.1], ['security', -0.1], ['saas', 0], ['appSoftware', -0.2]], 0)
    };
    for (const [shape, read] of Object.entries(shapes)) {
      const bare = tr.themeFlowSaid(read).text;
      ok(why(bare), `v61.03 ${shape}: the 요약 head says why without a ledger cause`, bare);
      ok(headLength(segmentsOf(bare)[0]?.text) <= HEAD_MAX_CHARS, `v61.03 ${shape}: the 요약 head stays within the head limit`, bare);
    }
    const member = tr.themeFlowSaid(shapes.mixed, { causeOf: (id) => (id === 'semis' ? { member: true, who: '브로드컴', word: '실적 발표', name: '브로드컴 실적 발표' } : null) }).text;
    ok(/반도체 안에서는 브로드컴이 실적 발표 소식에 올랐습니다\./.test(member), 'v61.03 mixed: a member\'s own event explains the group ahead as that company\'s', member);
    const rows12 = [{ sym: 'AVGO', label: '브로드컴', change: 8.72, reason: { kind: 'group', lead: '실적 발표 소식에', cause: null, items: [{ label: '실적 발표', side: 0 }] }, what: { text: '' } }];
    const found = tr.themeEventCause(rows12, { members: ['AVGO'], leaders: ['AVGO'], dir: 1 });
    ok(found?.member === true && found.who === '브로드컴' && found.word === '실적 발표', 'v61.03 a group move said under a member\'s own event names that event', JSON.stringify(found));
  });

  // 10. Theme detail: the 왜 line on a day inside the themes' common move and on the theme's own move with no linked report.
  await section('10', async () => {
    const detail = await load('src/ui/pages/themes/detail.js');
    const tr = await load('src/domain/themes/theme-read.js');
    const common = typeof detail.withThemesDayLine === 'function' ? detail.withThemesDayLine({ median: 0.6, session: '2026-12-11' }) : '';
    ok(why(common) && /\+0\.6%/.test(common), 'v61.03 a theme day inside the themes\' common move says so, with no cause of its own', common);
    ok(/이익 전망이 누른 하락은 아닙니다/.test(tr.themeReadSaid({ subject: 'theme:hardware', ret1m: -4.7, asOf: '2026-12-11', revisions: { up: 5, down: 1, dir: 'up' } }).text), 'v61.03 a month falling against rising estimates says earnings are not the reason');
  });
}
