// What the reader sees of an answer's figures (live 2026-12-01, seven real questions on the deployed site):
// (1) a screener result prints each condition's value on the company's own row with its label and unit, so the figure
//     check can tie "매출 성장률 39.9%" to that company; on a separate unlabelled line the sentence was withheld;
// (2) a won amount with its magnitude word (조, 억) is supported by the same amount in the material, and an invented one
//     is still withheld;
// (3) the header says figures were withheld only when a sentence was; a typed claim dropped from the model's own list
//     leaves the header silent;
// (4) the checked-value list does not repeat a figure the prose already writes, compared by number and unit;
// (5) a fund's fundamentals are its distributions, and a symbol read on demand carries the chart's dividend events.
// Each check has a variant that reproduces the old behaviour and must fail.
export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const pub = await load('src/ai/response/publication.js');
  const { renderAnswerPlan } = await load('src/ai/response/renderer.js');
  const { formatScreenResult } = await load('src/ai/context/screener-query.js');
  const registry = await load('src/ai/tools/registry.js');
  const { FUND_GAP } = await load('src/ai/context/kr-stock-facts.js');
  const { buildOnDemandArtifactRow, chartResultFromTransport } = await load('src/data/on-demand-symbol.js');
  const published = (answer, referenceText, entities) => pub.extractAnswerFallbackResult(answer, true, { evidenceCount: 0, evidenceRows: [], referenceText, entities, nameEntries: {}, searchCitations: [], toolBasis: [{ asOf: '2026-11-30 종가', entities }] }).text;

  // (1)
  const fact = { sym: 'ELF', name: 'e.l.f. Beauty', sector: 'Consumer Defensive', cap: null, capBucket: null, pe: 79, ret1m: 2.5, ret3m: 6.1, rsi: 56, dividendYieldPct: 0, pctFrom52wHigh: -6,
    rank: 39, factorSessionDate: '2026-11-30', reference: [], detail: null, setup: null, newsMemo: '',
    conditionValues: [{ id: 'ma-long', values: { pctSma50: 5.38, pctSma200: 37.56 } }, { id: 'growth-min', values: { revGrowth: 39.9 } }] };
  const text = formatScreenResult({ matched: true, mode: 'conditions', spec: { sort: 'marketCap', order: 'desc', market: 'US' }, criteria: ['시장 미국'], steps: [{ label: '미국 종목', count: 1 }], coverage: [], sizeUnknown: 0, missing: [], totalMatched: 1, scopeCount: 1, rows: [fact] });
  const rowLine = text.split('\n').find((line) => line.startsWith('1. ELF')) || '';
  ok(/39\.9%/.test(rowLine) && /\+5\.38%/.test(rowLine) && /\+37\.56%/.test(rowLine) && !/revGrowth|pctSma|조건 값/.test(text), `a condition's value is on the company's row with its unit: ${rowLine}`);
  const sentence = 'ELF는 매출 성장률이 39.9%로 가장 높습니다.';
  ok(published(sentence, text, ['ELF']).includes('39.9%'), `the answer keeps a growth figure the row states (${published(sentence, text, ['ELF'])})`);
  const old = text.replace(rowLine, `${rowLine.replace(/ · [^·]*39\.9%/, '')}\n   조건 값: growth-min revGrowth=39.9`);
  ok(!published(sentence, old, ['ELF']).includes('39.9%'), 'the old separate "조건 값: revGrowth=39.9" line does not support the sentence (the defect this closes)');

  // (2)
  const story = '005930.KS 조사된 실적(2026년 3분기, AIO 조사 2026-11-20, 회사 실적발표·IR 출처): 매출 86.1조원(전년 대비 +9%), 영업이익률 14.1%';
  const names = ['005930.KS'];
  ok(published('005930.KS의 최근 분기 매출은 86.1조원입니다.', story, names).includes('86.1조'), 'a won amount with its magnitude word is supported by the same amount in the material');
  ok(!published('005930.KS의 최근 분기 매출은 99.9조원입니다.', story, names).includes('99.9조'), 'an amount the material does not state is still withheld');

  // (3)
  const header = pub.summarizeAnswerLimitations;
  const dropped = [{ claimId: 'c1', reasons: ['evidence-content-mismatch'], value: 202.5 }];
  const written = pub.droppedFiguresWritten(dropped, 'NVDA 종가는 $202.50입니다.');
  ok(written === true && pub.droppedFiguresWritten(dropped, 'NVDA는 올랐습니다.') === false && pub.droppedFiguresWritten([{ claimId: 'c2', reasons: ['x'], value: null }], '202.5') === false && pub.droppedFiguresWritten([], '202.5') === false,
    'a dropped claim counts as written only when it is a number the published text still writes');
  ok(header(['answer-plan-claim-degraded'], { figuresShown: true, claimFiguresWritten: written }) === '', `a dropped claim whose figure the text writes opens no header: ${header(['answer-plan-claim-degraded'], { figuresShown: true, claimFiguresWritten: written })}`);
  ok(header(['answer-plan-claim-degraded'], { claimFiguresWritten: true, search: { searchedSentences: 0, removedNumericSentences: 0 } }) === '', 'nor with a search that removed nothing');
  ok(/빼고/.test(header(['answer-plan-claim-degraded'], { figuresShown: true })), 'a dropped claim the text does not write still opens the header');
  ok(/빼고/.test(header(['current-numeric-claim-unverified'], { figuresShown: true })), 'a withheld sentence still opens the header');
  ok(/뺐습니다/.test(header([], { search: { searchedSentences: 0, removedNumericSentences: 2, withheldTopics: { 배당수익률: 2 } } })), 'and a search answer names what was withheld');

  // (4)
  const plan = (summary) => ({ schemaVersion: 'answer-plan.v1', summary, sections: [], claims: { claims: [
    { text: 'NVDA 종가', value: 202.5, unit: 'USD', status: 'ok' }, { text: '반도체 비중', value: 38, unit: 'percent', status: 'ok' }, { text: 'VIX 종가', value: 16.4, unit: 'index', status: 'ok' }] } });
  const listed = (summary) => (renderAnswerPlan(plan(summary)).split('**확인된 수치**')[1] || '');
  const said = listed('NVDA 종가는 $202.50이고 반도체 비중은 38%입니다.');
  ok(!said.includes('NVDA 종가') && !said.includes('반도체 비중') && said.includes('VIX 종가: 16.4'), `figures the prose writes are not listed again: ${said}`);
  const unsaid = listed('NVDA는 38개 종목 가운데 하나입니다.');
  ok(unsaid.includes('NVDA 종가: $202.5') && unsaid.includes('반도체 비중: 38%'), `a short number without the claim's unit is not the same figure: ${unsaid}`);

  // (5)
  const DAY = 86400000;
  const end = Date.parse(`${new Date(Date.now() - 10 * DAY).toISOString().slice(0, 10)}T16:00:00Z`);
  const bars = Array.from({ length: 420 }, (_, i) => ({ ts: Math.floor((end - (419 - i) * DAY) / 1000), close: 27 + Math.sin(i / 9) }));
  const transport = (extra) => ({ timestamps: bars.map((b) => b.ts), closes: bars.map((b) => b.close), opens: bars.map((b) => b.close), highs: bars.map((b) => b.close * 1.01), lows: bars.map((b) => b.close * 0.99),
    volumes: bars.map(() => 2e6), adjCloses: bars.map((b) => b.close), meta: { symbol: 'SCHD', currency: 'USD', exchangeTimezoneName: 'America/New_York', instrumentType: 'ETF', dataGranularity: '1d' }, ...extra });
  const dividends = Object.fromEntries([40, 130, 220, 310].map((ago) => [String(ago), { date: Math.floor((end - ago * DAY) / 1000), amount: 0.26 }]));
  const withEvents = buildOnDemandArtifactRow('SCHD', chartResultFromTransport(transport({ events: { dividends }, eventsRequested: 'split,div' })), { etf: true }).raw;
  ok(withEvents?.dividendCount12m === 4 && Math.abs(withEvents.dividendTtm - 1.04) < 1e-9 && withEvents.dividendYieldPct > 0, `a symbol read on demand carries the chart's dividend events: ${JSON.stringify({ n: withEvents?.dividendCount12m, ttm: withEvents?.dividendTtm })}`);
  const without = buildOnDemandArtifactRow('SCHD', chartResultFromTransport(transport({})), { etf: true }).raw;
  ok(without && without.dividendTtm == null, 'without the events request the row states no dividend (the old on-demand read)');

  const fund = { sym: 'SPY', name: 'SPDR S&P 500 ETF', sector: 'ETF', index: 'ETF', dividendTtm: 7.583, dividendYieldPct: 1.03, dividendCount12m: 4, dividendLastExDate: '2026-09-18', ret1m: -4.74, ret3m: -4.21, ret12m: 9, factorSessionDate: '2026-11-30' };
  const rootFor = (row) => ({ _aioGetCanonicalScreenerRows: () => [row], _aioNormalizeTickerInput: (raw) => String(raw || '').trim().toUpperCase(), _aioIsKnownTicker: (symbol) => symbol === row.sym });
  const answer = await registry.runTool('fundamentals', JSON.stringify({ symbol: 'SPY' }), { root: rootFor(fund), now: Date.now() });
  ok(answer.ok && answer.text.includes('배당수익률 1.03%') && answer.text.includes('$7.58') && answer.text.includes('2026-09-18') && answer.text.includes(FUND_GAP) && /web_search/.test(FUND_GAP), `a fund's fundamentals are its distributions and what is not collected: ${answer.text}`);
  const company = await registry.runTool('fundamentals', JSON.stringify({ symbol: 'SPY' }), { root: rootFor({ ...fund, sector: 'Technology', index: 'SP500' }), now: Date.now() });
  ok(!company.text.includes(FUND_GAP), 'a company row does not take the fund path');

  // (6) A distance between two prices the material states ("종가에서 50일선까지 약 4.5%") is a figure the answer worked
  //     out, kept when it reconciles with those prices (or with the stated price and the latest close); one that does
  //     not reconcile, and a percent with no price beside it, are still withheld.
  const levels = '━━ [SCHD 기술적 데이터] ━━\n• 종가 $27.54 (2026-11-30)\n• 이동평균: 50일 $26.30, 200일 $28.26';
  const kept = (sentence) => published(sentence, levels, ['SCHD']);
  ok(kept('SCHD는 종가 $27.54에서 50일선 $26.30까지 약 4.5% 하락 여지가 있습니다.').includes('4.5%'), 'a distance between two stated prices is kept');
  ok(kept('SCHD는 200일선 $28.26까지 약 2.6% 남았습니다.').includes('2.6%'), 'a distance from the latest close to one stated price is kept');
  ok(kept('SCHD는 종가 $27.54에서 50일선 $26.30까지 약 9.9% 하락 여지가 있습니다.') === '', 'a distance that does not reconcile is withheld');
  ok(kept('SCHD는 50일선까지 약 4.5% 남았습니다.') === '' && kept('SCHD는 내년에 12.5% 오를 것입니다.') === '', 'a percent with no stated price beside it is withheld');
}
