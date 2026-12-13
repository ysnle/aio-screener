// 테마와 섹터, AI 공급망, 시장 폭 and 산업 지도: a ranking sentence is built from the whole ranked list it names; a
// causal head is replaced by what moved together; a tag decided from a number uses the unrounded number; a missing input
// stays missing (never 0); a count shown beside a ratio is the denominator actually used; a window of n sessions spans n
// sessions; a phone keeps the numbers a sentence depends on.
export default async function run({ load, fail }) {
  const ok = (cond, label, detail) => { if (!cond) fail(`z5 ${label}${detail === undefined ? '' : ` (${typeof detail === 'string' ? detail : JSON.stringify(detail)})`}`); };
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`z5 section ${id} threw: ${error.message}`); } };

  // 1. 4% movers: five rows spanning six exchange sessions (12/3 missing) are no five-session window.
  await section('movers', async () => {
    const { moverRatioSeries } = await load('src/domain/market/breadth/movers.js');
    const counts = ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-07', '2026-12-08'].map((date) => ({ date, up: 10, down: 5 }));
    const gapped = moverRatioSeries(counts, 5).at(-1);
    ok(gapped?.value === null && gapped.gap === true, 'a 5-session mover ratio over a missing session has no value', gapped);
    const whole = moverRatioSeries(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07'].map((date) => ({ date, up: 10, down: 5 })), 5).at(-1);
    ok(whole?.value === 2, 'five consecutive sessions keep their ratio', whole);
  });

  // 2. The drill heading is the chart's own count; the list says its length when it differs or is cut.
  await section('drill', async () => {
    const { drillHead } = await load('src/ui/components/breadth-board.js');
    const card = { drillCounts: { up4: new Map([['2026-12-10', 84]]) } };
    const list = Array.from({ length: 85 }, (_, i) => [`S${i}`, 5]);
    const head = drillHead(card, 'up4', { date: '2026-12-10', counts: { up4: 85 } }, list);
    ok(head.title === '4% 이상 상승 84' && head.listNote === '목록 85종목 중 40종목 표시', 'the drill heading takes the chart count and the list names its own length and cut', head);
    const same = drillHead(card, 'up4', { date: '2026-12-10' }, list.slice(0, 84));
    ok(same.listNote === '목록 84종목 중 40종목 표시', 'a list longer than the shown 40 says so even when it matches', same);
  });

  // 3. The population label comes from the settled row the value is read on, not a later provisional row.
  await section('scope', async () => {
    const { breadthScopeOf, SP500_BREADTH_SCOPE } = await load('src/domain/market/breadth/screener-breadth.js');
    const rows = [
      { date: '2026-12-10', breadth50: 40, fieldMeta: { breadth50: { universeScope: SP500_BREADTH_SCOPE, eligible: 497 } } },
      { date: '2026-12-11', breadth50: 41, fieldMeta: { breadth50: { universeScope: 'aio-us', eligible: 840, observationRelation: 'provisional-session-close' } } }
    ];
    ok(breadthScopeOf(rows, 'breadth50', { through: '2026-12-10' }).sp500 === true, 'the scope is read on the basis date');
    ok(breadthScopeOf(rows, 'breadth50', { through: '2026-12-11' }).sp500 === true, 'a provisional row never lends its label to a settled value');
  });

  // 4. A group's 50-day share over members read on different sessions is held like its medians.
  await section('group-strength', async () => {
    const { buildGroupStrength } = await load('src/domain/themes/group-strength.js');
    const themes = [{ id: 't', nameKr: 'T', subThemes: [{ name: 'g', tickers: ['AA', 'BB', 'CC'] }] }];
    const row = (sym, date) => ({ sym, ret3m: 5, pctSma50: 2, factorSessionDate: date });
    const mixed = buildGroupStrength({ themes, rows: [row('AA', '2026-12-10'), row('BB', '2026-12-10'), row('CC', '2026-12-09')] }).groups?.[0];
    ok(mixed && mixed.comparisonAligned === false && mixed.above50Pct === null, 'mixed sessions give no 50-day share', mixed && { aligned: mixed.comparisonAligned, above: mixed.above50Pct });
    const aligned = buildGroupStrength({ themes, rows: [row('AA', '2026-12-10'), row('BB', '2026-12-10'), row('CC', '2026-12-10')] }).groups?.[0];
    ok(aligned?.above50Pct === 100, 'one session keeps the share', aligned?.above50Pct);
  });

  // 5. Group revisions: one listing under two punctuations is one member; a missing down-count is not a raise.
  await section('group-revisions', async () => {
    const { groupRevisions } = await load('src/domain/themes/group-revisions.js');
    const now = Date.parse('2026-12-01T00:00:00Z');
    const est = (fwd) => ({ asOf: '2026-11-30T00:00:00Z', fwd: { eps: 5, ...fwd } });
    const twice = groupRevisions({ symbols: ['BRK-B', 'BRK.B'], consensus: { rows: { 'BRK-B': est({ up4w: 3, down4w: 0 }) } }, now });
    ok(twice.listed === 1 && twice.measured === 1 && twice.up === 1, 'BRK-B and BRK.B count once', twice);
    const half = groupRevisions({ symbols: ['A'], consensus: { rows: { A: est({ up4w: 2 }) } }, now });
    ok(half.measured === 0 && half.dir === null, 'a row without its down-count is not measured', half);
  });

  // 6. RRG trail: unequal histories align on the tail, as the single point does.
  await section('rrg', async () => {
    const { relativeRotationTrail, computeRelativeRotation } = await load('src/domain/themes/rrg.js');
    const bench = Array.from({ length: 60 }, (_, i) => 100 + Math.sin(i / 5) * 3 + i * 0.1);
    const asset = [...Array.from({ length: 20 }, () => 500), ...Array.from({ length: 60 }, (_, i) => 50 + Math.cos(i / 4) * 2 + i * 0.2)];
    const trail = relativeRotationTrail({ history: asset, benchmarkHistory: bench, sessions: 1 });
    const point = computeRelativeRotation({ history: asset.slice(-60), benchmarkHistory: bench });
    ok(trail.length === 1 && trail[0].rsRatio === Math.round(point.rsRatio * 1e4) / 1e4, 'the trail point equals the tail-aligned point', { trail, point: point.rsRatio });
  });

  // 7. Rotation: the word names the group ranked first; 2.3 − 0.3 meets a 2.00 line; counts and periods are the ones used.
  await section('rotation', async () => {
    const m = await load('src/domain/market/rotation/rotation-read.js');
    const d1 = m.ROTATION_RULES.windows[0];
    const cell = (median) => ({ median, n: 5 });
    ok(m.rotationState({ market: cell(0.3), semis: cell(2.3), security: cell(0.3), saas: cell(0.3), appSoftware: cell(0.3), softwareEx: cell(0.3) }, d1) === 'semis-tilt', 'a 2.00%p gap computed as 1.9999… still meets the 2.00 line');
    const themes = [
      { id: 'semiconductor', leaders: [], subThemes: [{ name: '칩', tickers: ['S1', 'S2', 'S3'] }] },
      { id: 'ai_infra', leaders: [], subThemes: [{ name: '서버', tickers: ['A1', 'A2', 'A3'] }] },
      { id: 'software', leaders: [], subThemes: [{ name: '엔터프라이즈 SaaS', tickers: ['E1', 'E2', 'E3', 'E4'] }, { name: '사이버보안', tickers: ['C1', 'C2', 'C3'] }, { name: '데이터', tickers: ['P1', 'P2', 'P3'] }] },
      { id: 'staples', leaders: ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'], subThemes: [] }];
    const dates = ['2026-12-01', '2026-12-02', '2026-12-03'];
    const by = { S: 6, A: 1, C: 13.4, E: -1, P: 0, R: 0 };
    const rows = {};
    for (const [prefix, value] of Object.entries(by)) for (const n of ['1', '2', '3', '4', '5', '6']) rows[`${prefix}${n}`] = [value, value, value];
    rows.E4 = [null, null, null]; // registered, but no return: out of the computed count
    const read = m.rotationReadOf({ themes, recent: { dates: { US: dates }, rows }, asOf: '2026-12-03' });
    const day = read.windows.find((win) => win.id === 'd1');
    ok(day.state !== 'semis-tilt' && day.word === '사이버보안 강세' && read.lines.d1.text.startsWith('12/3 사이버보안 강세: 앞선 곳 사이버보안'), 'the head word is the top-ranked group', read.lines.d1.text);
    ok(read.members.saas === 4 && m.rotationCountOf(read, 'saas') === '3', 'the shown count is the members the median was computed over', { registered: read.members.saas, computed: m.rotationCountOf(read, 'saas') });
    const facts = m.rotationFacts(read);
    ok(facts[0].includes('12/2 종가 대비 12/3') && !facts[0].includes('12/3~12/3') && facts[0].includes('엔터프라이즈 SaaS 3'), 'a one-session window reads from its base close with its computed counts', facts[0]);
  });

  // 8. Rotation detail joins only the same run, not just the same session.
  await section('rotation-detail', async () => {
    const { splitRotationHistory, mergeRotationDetail } = await load('src/domain/themes/rotation-detail.js');
    const history = (computedAt) => ({ items: { XLK: { sessionDate: '2026-12-11', computedAt, rsRatio: 99, rsMomentum: 101, trail: [1], relativeStrength: [2] } } });
    const { detail } = splitRotationHistory(history('2026-12-11T23:00:00Z'));
    const { summary } = splitRotationHistory(history('2026-12-12T01:00:00Z'));
    ok(!('trail' in mergeRotationDetail(summary, detail).items.XLK), 'a series from another run of the same session never joins');
    ok('trail' in mergeRotationDetail(splitRotationHistory(history('2026-12-11T23:00:00Z')).summary, detail).items.XLK, 'the same run joins');
  });

  // 9. Consensus producer: absent up/down counts stay null; a repeated fiscal quarter is one quarter.
  await section('consensus', async () => {
    const { buildConsensusRow } = await load('scripts/fetch-consensus-estimates.mjs');
    const surprise = { earningsSurpriseTable: { rows: ['Sep 2026', 'Jun 2026', 'Mar 2026', 'Dec 2025'].map((fiscalQtrEnd) => ({ fiscalQtrEnd, eps: 1 })) } };
    const quarters = ['Dec 2026', 'Mar 2027', 'Jun 2027', 'Sep 2027'];
    const blank = buildConsensusRow({ quarterlyForecast: { rows: quarters.map((fiscalEnd) => ({ fiscalEnd, consensusEPSForecast: 1, noOfEstimates: 5 })) } }, surprise, 'now');
    ok(blank?.fwd.up4w === null && blank.fwd.down4w === null, 'missing revision counts are published as null, not 0/0', blank?.fwd);
    const dup = buildConsensusRow({ quarterlyForecast: { rows: ['Dec 2026', 'Dec 2026', ...quarters.slice(1)].map((fiscalEnd) => ({ fiscalEnd, consensusEPSForecast: 1, noOfEstimates: 5, up: 1, down: 0 })) } }, surprise, 'now');
    ok(dup?.fwd.from === '2026-12' && dup.fwd.to === '2027-09' && dup.fwd.eps === 4, 'a repeated quarter does not fill one of the four ahead', dup?.fwd);
  });

  // 10–11. Estimate counts name their unit; the evidence line names the estimates' own date.
  await section('evidence', async () => {
    const { revisionCountText } = await load('src/ui/components/evidence-table.js');
    ok(revisionCountText({ up: 3, down: 1, flat: 1, measured: 5 }) === '상향 3·하향 1/5종목' && revisionCountText({ measured: 0 }) === null, 'the count cell says 종목', revisionCountText({ up: 3, down: 1, flat: 1, measured: 5 }));
    const { themeEvidenceFactLine } = await load('src/domain/themes/sector-evidence.js');
    const line = themeEvidenceFactLine({ session: '2026-12-11', revisionsAsOf: '2026-12-09', themes: [{ label: '반도체', cell: 'both' }] });
    ok(line.includes('2026-12-11 종가') && line.includes('추정 2026-12-09 기준'), 'the fact line dates the estimates apart from the close', line);
  });

  // 12. Stage history: another market's holiday does not take a window position; a bad basis is not a session.
  await section('stage-history', async () => {
    const { stageHistoryOf, recentStageChange } = await load('src/domain/scenarios/theme-stage-history.js');
    const theme = { market: 'US', id: 'x', basis: '2026-12-11', state: 'strong' };
    const history = [['2026-12-04', 'weak'], ['2026-12-05', undefined], ['2026-12-06', undefined], ['2026-12-07', 'strong'], ['2026-12-08', 'strong'], ['2026-12-09', 'strong'], ['2026-12-10', 'strong']]
      .map(([date, state]) => ({ date, themes: state ? { 'US:x': [1, state] } : {} }));
    const days = stageHistoryOf(history, theme);
    ok(!days.some((day) => day.date === '2026-12-05' || day.date === '2026-12-06'), 'weekend rows leave the US theme history', days.map((day) => day.date));
    ok(stageHistoryOf(history, { ...theme, basis: '12/11' }).every((day) => !day.live), 'a basis that is not an ISO date never stands in as today');
    const holiday = [['2026-12-21', 'weak'], ['2026-12-22', 'weak'], ['2026-12-23', 'strong'], ['2026-12-24', 'strong'], ['2026-12-25', undefined]].map(([date, state]) => ({ date, themes: state ? { 'US:x': [1, state] } : {} }));
    const change = recentStageChange(stageHistoryOf(holiday, { ...theme, basis: '2026-12-28', state: 'strong' }));
    ok(change?.date === '2026-12-23', 'a US holiday row does not push the change out of the three-position window', change);
  });

  // 13. AI demand read: 0.0% is flat, never "줄기 시작"; figures are named, not called orders; stale Taiwan months drop.
  await section('ai-demand', async () => {
    const { aiDemandRead, drawdownKind, DRAWDOWN_WORDS } = await load('src/domain/briefing/ai-demand-read.js');
    const flow = { groups: [{ name: 'a', ret1m: -3 }, { name: 'b', ret1m: -2 }, { name: 'c', ret1m: -1 }], down1m: 3 };
    const tw = (yoy, month = '2026-10') => ({ state: 'ok', month, totalYoy: yoy, reported: 5, paired: 4 });
    const flat = aiDemandRead({ flow, tw: tw(0), session: '2026-12-11' });
    ok(flat.side === 'ordersFlat' && !/줄기 시작|주문/.test(flat.said.text) && flat.said.text.startsWith('대만 공급망 4개사 10월 매출'), 'a level year-on-year figure is flat, named as revenue, over the paired companies', flat.said.text);
    ok(drawdownKind({ demand: flat, chain: null }).kind === 'flat', 'a flat figure is not a demand-led fall');
    ok(aiDemandRead({ flow, tw: tw(30, '2026-06'), session: '2026-12-11' }) === null, 'a Taiwan month more than three months old does not type the read');
    ok(Object.values(DRAWDOWN_WORDS).every((word) => !/주도|주문/.test(word)), 'the fall words describe co-movement, not cause', DRAWDOWN_WORDS);
  });

  // 14. The chain's layer medians are unrounded: -4.96% is not past the -5% line.
  await section('ai-chain-median', async () => {
    const { aiChainFlow } = await load('src/domain/briefing/ai-chain-flow.js');
    const themes = [{ id: 'semiconductor', subThemes: [{ name: 'g', tickers: ['A', 'B', 'C'] }] }];
    const rows = [['A', -4.9], ['B', -4.96], ['C', -5.1]].map(([sym, ret1m]) => ({ sym, ret1d: 1, ret1m }));
    const group = aiChainFlow({ themes, rows }).groups[0];
    ok(group?.ret1m === -4.96, 'the median keeps its exact value', group?.ret1m);
    const { priceVersusRevisions } = await load('src/domain/fundamental/consensus-read.js');
    ok(priceVersusRevisions({ ret1m: group.ret1m }, null).priceDir !== 'down', 'the -5% line is judged on -4.96, not -5.0');
  });

  // 15. A blank estimate is missing: an actual over nothing is no beat. A 0.1x PER leaves the median.
  await section('ai-layers', async () => {
    const { aiLayerRead } = await load('src/domain/themes/ai-layer-read.js');
    const now = Date.parse('2026-12-12T00:00:00Z');
    const themes = [{ id: 'semiconductor', subThemes: [{ name: 'L', tickers: ['A', 'B', 'C'] }] }];
    const rows = ['A', 'B', 'C'].map((sym) => ({ sym, valuationPrice: 100, factorSessionDate: '2026-12-11', ret1d: 1, ret1m: -10 }));
    const est = (hist, eps = 5) => ({ asOf: '2026-12-11T03:00:00Z', fwd: { eps, up4w: 3, down4w: 0 }, trailing: { eps }, hist });
    const flow = { groups: [{ id: 'semiconductor:L', name: 'L', ret1m: -10, measured: 3 }] };
    const read = aiLayerRead({ themes, rows, consensus: { rows: { A: est('2026-10:0.5:'), B: est('2026-10:0.5:'), C: est('2026-10:0.5:') } }, flow, now });
    ok(read.layers[0]?.beats.measured === 0, 'a blank estimate is not a quarter beaten', read.layers[0]?.beats);
    const { layerValuation } = await load('src/domain/themes/layer-valuation.js');
    const val = layerValuation({ themes: [{ id: 'semiconductor', subThemes: [{ name: 'L', tickers: ['A', 'B', 'C', 'D'] }] }], rows: [...rows, { sym: 'D', valuationPrice: 100, factorSessionDate: '2026-12-11' }],
      consensus: { rows: { A: est('', 5), B: est('', 5), C: est('', 5), D: est('', 1000) } }, now });
    ok(val.layers[0]?.outOfBand?.join() === 'D' && val.layers[0].forwardPe === 20, 'a 0.1x multiple is out of the median', val.layers[0]);
  });

  // 16. Capex quarters: one member quarter fills one group quarter.
  await section('capex-quarters', async () => {
    const { hyperscalerQuarters } = await load('src/domain/themes/ai-capex-quarters.js');
    const issuers = [
      { symbol: 'A', quarters: [{ end: '2026-03-31', ocf: 1, capex: 1 }, { end: '2026-06-30', ocf: 1, capex: 1 }] },
      { symbol: 'B', quarters: [{ end: '2026-05-15', ocf: 7, capex: 7 }] }];
    const series = hyperscalerQuarters(issuers, ['A', 'B']);
    ok(series.length === 1 && series[0].endRange[0] === '2026-03-31', 'a quarter 45 and 46 days from two anchors serves only the nearer', series.map((q) => q.endRange));
  });

  // 17. 가격 column: risers counted in full, no faller named on an all-up month.
  await section('ai-price-read', async () => {
    const { aiPriceRead } = await load('src/ui/components/ai-chain-flow.js');
    const g = (pairs) => pairs.map(([name, ret1m]) => ({ name, ret1m }));
    const three = aiPriceRead(g([['A', -5], ['B', -3], ['C', 1], ['D', 2], ['E', 4]]));
    ok(three === 'A·B만 내렸고, 오른 분야 3개 중 E·D 쪽이 가장 많이 올랐습니다.', '"만" only when it names every riser', three);
    const allUp = aiPriceRead(g([['A', 1], ['B', 2], ['C', 3]]));
    ok(!/내렸/.test(allUp) && allUp.startsWith('분야 3개 모두 올랐고'), 'an all-up month names no faller', allUp);
    const many = aiPriceRead(g([['A', -5], ['B', -3], ['C', -1], ['D', 2]]));
    ok(many === 'A·B 쪽이 가장 많이 내렸고, D만 올랐습니다.', 'the two largest fallers lead when more fell', many);
  });

  // 18. The card's head speaks of revenue and capex, and a repaint gives focus back to the rebuilt control.
  await section('ai-chain-card', async () => {
    const { aiChainHeadSaid, focusMark, refocus } = await load('src/ui/components/ai-chain-flow.js');
    const head = aiChainHeadSaid('together', { noun: '대만 매출·설비투자' }, { n: '5', d: '0', down: 0 }).text;
    ok(!/주문|0개만/.test(head) && head.includes('모두 주가가 한 달 새 내리지 않았습니다'), 'no "0개만" and no orders in the head', head);
    const { createFakeDocument } = await load('scripts/lib/fake-dom.mjs');
    const doc = createFakeDocument();
    const make = doc.createElement.bind(doc);
    doc.createElement = (tag) => Object.assign(make(tag), { focus() { doc.activeElement = this; } });
    const host = doc.createElement('div'); doc.body.append(host);
    const button = (text) => { const b = doc.createElement('button'); b.textContent = text; return b; };
    const old = button('AI 지도 보기'); host.append(button('다른 버튼'), old);
    old.focus();
    const mark = focusMark(host, doc);
    const twin = button('AI 지도 보기');
    host.replaceChildren(button('다른 버튼'), twin);
    refocus(host, mark);
    ok(doc.activeElement === twin, 'the rebuilt twin takes focus back');
  });

  // 19. 산업 지도: a guarantee is no money in and no bar; an unknown id is not replaced; amounts are checked; links are addresses.
  await section('ai-map', async () => {
    const m = await load('src/domain/knowledge/ai-map.js');
    const src = [{ publisher: 'SEC', url: 'https://example.com/x', date: '2026-01-01' }];
    const deal = (id, from, to, kind, amount, extra = {}) => ({ id, from, to, kind, what: id, amount, unit: 'usd-bn', amountBasis: '약정액', announced: '2026-01-01', status: '계약 체결', sourceKind: 'filing', sources: src, ...extra });
    const doc = { schemaVersion: m.CAPITAL_FLOWS_SCHEMA, reviewedAt: '2026-11-19', nodes: [{ id: 'NVDA', name: 'Nvidia', listed: true }, { id: '@OpenAI', name: 'OpenAI' }, { id: '@SB', name: 'SB' }],
      edges: [deal('g', 'NVDA', '@SB', 'guarantee', 105, { onBehalfOf: '@OpenAI' }), deal('p', '@SB', '@OpenAI', 'purchase', 10)] };
    const view = m.capitalFlowsView(doc, { today: '2026-12-12' });
    const focus = m.capitalFocus(view, '@OPENAI');
    ok(focus?.focus?.id === '@OpenAI' && focus.incoming.map((row) => row.edge.id).join() === 'p' && focus.guarantees.map((row) => row.edge.id).join() === 'g' && focus.guarantees[0].share === null && focus.incoming[0].share === 1,
      'a guarantee is listed apart with no bar; the id matches without case', focus && { in: focus.incoming.map((r) => [r.edge.id, r.share]), g: focus.guarantees?.map((r) => [r.edge.id, r.share]) });
    ok(m.capitalFocus(view, 'UNKNOWN')?.missing === 'UNKNOWN', 'an unknown company is missing, not another company');
    const ids = new Set(['NVDA', '@SB']);
    ok(m.capitalEdgeProblems(deal('f', 'NVDA', '@SB', 'equity', 1, { announced: '2027-01-01' }), ids, { today: '2026-12-12' }).some((p) => p.includes('after')), 'a future announcement is a problem');
    ok(m.capitalEdgeProblems(deal('n', 'NVDA', '@SB', 'equity', -1), ids).some((p) => p.includes('negative')) && m.capitalEdgeProblems(deal('u', 'NVDA', '@SB', 'equity', 1, { unit: 'twd-bn' }), ids).some((p) => p.includes('unit')), 'a negative amount or an unregistered unit is a problem');
    ok(m.aiMapRouteParams({ map: 'value-chain', link: '3-5' }).link === '3-5' && m.aiMapLinkId('9-1') === null, 'the selected supply link is part of the address');
    const g = await load('src/domain/entity/company-graph.js');
    ok(g.companyAmountScale({ value: 320, unit: 'TWD bn' }) === null && g.companyAmountScale({ value: 100, unit: 'USD bn' }) === 100, 'a TWD figure is never compared as dollars');
    ok(g.PROSPECT_WORDS.test('ExxonMobil - 잠재 고객으로 거론') && !g.PROSPECT_WORDS.test('Microsoft - 매출의 20%'), 'a possible customer is a prospect, not supply');
  });
}
