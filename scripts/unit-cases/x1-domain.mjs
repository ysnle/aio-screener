// v61.02 wave 2 (stream x1-domain): one owner per reading label, line checks and breadth words sized from the value, the
// credit chapter in bp with its reading, one credit judgement for the axis and the sentences, one '다음 확인' selector,
// the 시장 상태 line under a verdict-naming head, and the AI context's channel quarters by the shared owner.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${typeof detail === 'string' ? detail : JSON.stringify(detail)})` : ''}`); };
  const json = (rel) => JSON.parse(readFileSync(path.join(root, rel), 'utf8'));

  // ── 2. one label for the app's own reading ──
  const vb = await load('src/domain/content/value-bands.js');
  const cr = await load('src/domain/briefing/credit-reading.js');
  const crd = await load('src/domain/market/credit/credit-read.js');
  ok(!('APP_JUDGEMENT' in cr), 'v61.02 credit-reading keeps no second app-reading label; value-bands APP_READING is the one owner');
  const { stockEarningsTie } = await load('src/domain/entity/stock-earnings-tie.js');
  const nowMs = Date.parse('2026-11-25T07:00:00Z');
  const tie = (ret1m, up4w, down4w, high) => stockEarningsTie({ symbol: 'NVDA', row: { factorSessionDate: '2026-11-24', valuationPrice: 150, ret1m, pctFromCloseHigh52w: high },
    estimate: { asOf: '2026-11-25T06:00:00Z', fwd: { from: '2027-01', to: '2027-10', eps: 12, minEstimates: 10, up4w, down4w }, trailing: { eps: 10 } }, calendar: null, nowMs });
  const ahead = tie(-12, 3, 1, -40)?.parts?.meaning?.text || '';
  const pair = tie(-12, 9, 1, -5)?.parts?.meaning?.text || '';
  const both = tie(-12, 1, 6, -5)?.parts?.meaning?.text || '';
  ok(ahead.startsWith(`${vb.APP_READING}: `) && pair.startsWith(`${vb.APP_READING}: `), 'v61.02 the NVDA earnings outlook sentence labels the app reading (priced-in state and price-against-revisions pair)', [ahead, pair]);
  ok(!both || !both.startsWith(vb.APP_READING), 'v61.02 a sentence that only restates two directions carries no app-reading label', both);

  // ── 3. line checks choose 지키는지/되찾는지 from the value ──
  const { buildScenarioOutlook } = await load('src/domain/market/regime/scenario-outlook.js');
  const outlook = (lines) => buildScenarioOutlook({
    scenarios: { available: true, asOf: '2026-12-10', scenarios: [{ id: 'expansion' }, { id: 'concentration' }, { id: 'weakness', confirmed: false }] },
    regime: { available: true, axes: [{ id: 'trend', state: 'neutral', lines }], leadership: { break: true, state: 'break', met: 2, confirmations: [] } }
  }).items.find((item) => item.id === 'weakness')?.check || [];
  const below = outlook({ soxx50: { value: 128.74, line: 156.23 }, rut200: { value: 2653, line: 2818 } });
  const above = outlook({ soxx50: { value: 160, line: 156.23 }, rut200: { value: 2900, line: 2818 } });
  ok(below.some((line) => line.startsWith('SOXX가 50일선을 되찾는지')) && below.includes('러셀 2000이 200일선을 되찾는지'), 'v61.02 12/10: SOXX 17.6% under its 50-day line is asked whether it regains it, not whether it holds', below);
  ok(above.some((line) => line.startsWith('SOXX가 50일선 위를 지키는지')) && above.includes('러셀 2000이 200일선 위를 지키는지'), 'v61.02 above the line the transition card asks whether it holds', above);
  ok(!outlook({}).some((line) => /지키는지|되찾는지/.test(line)), 'v61.02 with no close or line the card asks no side of a line', outlook({}));
  const { readHistoryRows } = await load('src/domain/market/indices/history-rows.js');
  const history = readHistoryRows(json('public-data/history.json'));
  const macroHistory = json('public-data/macro-history.json');
  const mr = await load('src/domain/briefing/market-read.js');
  const now = Date.parse('2026-12-11T01:00:00Z');
  const regime = mr.buildMarketRegime({ history, macroHistory, now });
  const soxx = regime.axes?.find((axis) => axis.id === 'trend')?.lines?.soxx50;
  const leaderCheck = (mr.buildMarketRead({ history, macroHistory, now }).statements || []).find((row) => row.id === 'leadership-break')?.check || null;
  if (soxx && leaderCheck) ok(soxx.value >= soxx.line ? /위를 지키는지$/.test(leaderCheck) : /[을를] 되찾는지$/.test(leaderCheck), 'v61.02 the 브리핑 leadership check follows SOXX\'s side of its 50-day line', [soxx, leaderCheck]);

  // ── 4. breadth words sized from the value ──
  const { breadthMeaning } = await load('src/domain/content/cross-market-words.js');
  ok(/일부/.test(breadthMeaning('burden', 20)) && !/적어/.test(breadthMeaning('burden', 45)) && /절반 안팎/.test(breadthMeaning('burden', 45)), 'v61.02 a 부담 breadth clause says the share it reads (일부 at 20%, 절반 안팎 at 45% while the latch holds)', [breadthMeaning('burden', 20), breadthMeaning('burden', 45)]);
  ok(!/대부분/.test(breadthMeaning('favorable', 62)) && /대부분/.test(breadthMeaning('favorable', 80)), 'v61.02 양호 at 62% is not "대부분"', breadthMeaning('favorable', 62));

  // ── 5. the credit chapter in bp, with its reading; the range picture and the reading rank one level the same ──
  const { buildMacroChapters } = await load('src/domain/macro/macro-chapters.js');
  const model = buildMacroChapters({ macroHistory, history, nowMs: now });
  const credit = (model.chapters || model).find?.((chapter) => chapter.id === 'credit') || null;
  const judgement = cr.creditJudgement(macroHistory);
  if (credit && judgement) {
    ok(/\d+bp → \d+bp \([+-]\d+bp\)/.test(credit.now) && !/%p/.test(credit.now) && (!credit.next || !/%p/.test(credit.next)), 'v61.02 the credit chapter writes the spread in bp (the face converts through faceCreditTerms)', [credit.now, credit.next]);
    ok(credit.reading === cr.creditReading(judgement, { reach: cr.creditContagion(macroHistory) }), 'v61.02 the credit chapter carries the one credit reading, which says why a level high in its record is not 부담', credit.reading);
  }
  const { creditRanges } = await load('src/domain/macro/macro-chain.js');
  const obs = Array.from({ length: 130 }, (_, i) => [new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString().slice(0, 10), 3 + (i % 17) / 10]);
  const fixture = { series: Object.fromEntries(['igOas', 'hyOas'].map((id) => [id, { observations: [['bad-day', 9.9], ...obs] }])) };
  const range = creditRanges(fixture)?.ranges.find((row) => row.id === 'hyOas');
  const record = crd.oasLevelRecord(fixture, 'hyOas');
  ok(range && record && range.pct === record.pct && range.from === record.since && range.n === record.n, 'v61.02 the spread range reads oasLevelRecord: a malformed day is out of both, one percentile', [range?.pct, record?.pct, range?.from, range?.n, record?.n]);

  // ── 5b. the 시장 상태 credit axis reads the shared judgement ──
  ok(typeof crd.creditJudgementOf === 'function' && cr.creditBasis === crd.creditBasis, 'v61.02 the credit verdict core (creditJudgementOf, creditBasis) has one home beside creditState');
  const axis = regime.axes?.find((row) => row.id === 'credit');
  if (axis && judgement && axis.observation?.asOf === judgement.date) ok(axis.state === judgement.state, 'v61.02 the credit axis and the credit sentences read one judgement', [axis.state, judgement.state]);
  const calm = crd.creditJudgementOf({ hyBp: 300, hy5: 2, hy20: 10, record: null, lowerRated: true });
  ok(calm.state === 'neutral' && calm.basis === 'lowerRated', 'v61.02 the CCC leg alone holds 중립 under basis lowerRated', calm);

  // ── 6. one '다음 확인' selector ──
  const { nextCheckFact } = await load('src/domain/briefing/schedule.js');
  const se = await load('src/domain/briefing/session-events.js');
  const dn = await load('src/domain/market/story/day-narrative.js');
  const nh = await load('src/domain/news/news-head.js');
  const ledger = { sessions: { us: '2026-12-10' }, facts: [
    { kind: 'upcoming', id: 'upcoming:earnings:ORCL:2026-12-14', event: 'earnings', label: '오라클', date: '2026-12-14', rank: 'minor' },
    { kind: 'upcoming', id: 'upcoming:us-retail:2026-12-16', event: 'us-retail', label: '소매판매', date: '2026-12-16', rank: 'minor' },
    { kind: 'upcoming', id: 'upcoming:us-fed-rate:2026-12-17', event: 'us-fed-rate', label: 'FOMC', date: '2026-12-17', rank: 'major' }] };
  const at = Date.parse('2026-12-11T00:00:00Z');
  const ids = [nextCheckFact(ledger, '2026-12-10', at), se.nextCheck(ledger, '2026-12-10', at), dn.nextOf(ledger, '2026-12-10', at), nh.newsNextItem(ledger, '2026-12-10', at)].map((fact) => fact?.id);
  ok(ids.every((id) => id === 'upcoming:earnings:ORCL:2026-12-14'), 'v61.05 session events, the day narrative and 뉴스 name the one 다음 확인 item, the earliest', ids);

  // ── 7. 시장 상태: the line under the verdict-naming h2 ends at the reason ──
  ok(JSON.stringify(dn.SCREEN_CLAUSES.signal) === '["changedReason"]', 'v61.02 시장 상태 quotes the reason clause, not the verdict sentence');
  const narrative = dn.dayNarrative({ opening: { available: true, asOf: '2026-12-10', session: {}, rows: {} }, regime: { available: true, overall: '부담 우세', axes: [{ id: 'credit', state: 'burden', title: '신용' }, { id: 'trend', state: 'burden', title: '추세' }] } });
  const line = dn.narrativeFor('signal', narrative).join(' ');
  ok(line === '신용·추세가 주가를 누르는 쪽입니다.' && /판정은 '부담 우세'/.test(narrative.changed.text), 'v61.02 시장 상태 ends at the reason; the full verdict sentence stays for other readers', [line, narrative.changed.text]);

  // ── 8. the AI context tallies channel quarters by the shared owner ──
  const nc = await load('scripts/lib/narrative-context.mjs');
  const q = (ticker, revenue, eps) => ({ kind: 'earnings', key: `e|${ticker}`, ticker, date: '2026-12-11', revenue, eps });
  const context = nc.buildNarrativeContext({ telegramDigest: { signals: [q('COST', 'miss', 'beat'), q('PL', 'beat', 'beat'), q('ADBE', 'beat', 'miss')] },
    eventBriefs: { briefs: [{ kind: 'earnings', symbol: 'COST', eventDate: '2026-12-10' }] }, nowMs: Date.parse('2026-12-11T03:00:00Z') });
  ok(/실적은 예상 상회 1곳\(PL\), 하회 0곳, 엇갈림 1곳\(ADBE\)/.test(context.text) && !/COST/.test(context.text) && /발표 요약이 있는 1곳/.test(context.text),
    'v61.02 the AI context leaves a brief-owned quarter to its brief and counts a mixed quarter as 엇갈림', context.text);
}
