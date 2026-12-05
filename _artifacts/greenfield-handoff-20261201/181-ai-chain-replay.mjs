import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [code, artifacts, revision, output] = process.argv.slice(2);
assert.ok(code && artifacts && revision && output, 'usage: node <script> <frozen code root> <public data root> <artifact commit> <result>');
const at = (file) => import(pathToFileURL(resolve(code, file)));
const { readThemeMap } = await at('scripts/lib/classic-registries.mjs');
const { expandScreenerArtifact } = await at('src/data/screener-extended.js');
const { readRowNumber } = await at('src/data/contracts/screener.js');
const { aiChainFlow } = await at('src/domain/briefing/ai-chain-flow.js');
const { aiDemandFactLine, aiDemandRead, aiOrderRows, drawdownKind } = await at('src/domain/briefing/ai-demand-read.js');
const { buildTwRevenueView } = await at('src/domain/briefing/tw-monthly-revenue.js');
const { aiLayerRead } = await at('src/domain/themes/ai-layer-read.js');
const { aiFundingChain, fundingChainFactLines } = await at('src/domain/themes/ai-funding-chain.js');
const { layerValuation } = await at('src/domain/themes/layer-valuation.js');
const { consensusView } = await at('src/domain/fundamental/consensus-read.js');
const { groupCashflow } = await at('src/domain/fundamental/quarterly-cashflow.js');
const { capexPace, fcfTurn, hyperscalerQuarters } = await at('src/domain/themes/ai-capex-quarters.js');
const { AI_PROFIT_SHARE, aiProfitShareFactLine, aiProfitShareMethod } = await at('src/domain/themes/ai-profit-share.js');
const { buildScreenPacket } = await at('scripts/lib/screen-reading.mjs');
const { readHistoryRows } = await at('src/domain/market/indices/history-rows.js');
const { interpretationFromArtifacts } = await at('scripts/lib/market-interpretation-inputs.mjs');
const { loadThemeMaps } = await at('scripts/build-scenario-state.mjs');
const { bigtechGroupFor } = await at('src/data/bigtech-cashflow.js');

const result = { code: '8ea50e45e7fc7920e2c064e3e18199c354e07702', revision, files: {} };
const clock = Date.parse('2026-12-04T13:00:00Z');
const dayMs = 86400000;
const round = (v) => Math.round(v * 10) / 10;
const sum = (values) => values.reduce((total, value) => total + value, 0);
const med = (values) => {
  const nums = values.filter(Number.isFinite).sort((a, b) => a - b);
  return nums.length ? (nums[Math.floor((nums.length - 1) / 2)] + nums[Math.ceil((nums.length - 1) / 2)]) / 2 : null;
};

function load(name, target = result.files) {
  const bytes = readFileSync(resolve(artifacts, `${name}.json`));
  target[`${name}.json`] = { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  return JSON.parse(bytes);
}

const themes = readThemeMap({ rootDir: code });
const screener = load('screener');
const factors = expandScreenerArtifact(screener);
const rows = Object.entries(factors.data).map(([sym, row]) => ({ ...row, sym }));
const usSession = factors.factorSessionDateByMarket.US;
const consensus = load('consensus-estimates');
const cashflow = load('bigtech-cashflow');
const tw = load('tw-monthly-revenue');
const macroHistory = load('macro-history');
const research = load('research-reference');
const actualFlow = aiChainFlow({ themes, rows, session: usSession });
const actualValuation = layerValuation({ themes, rows, consensus, now: clock });
const layerRead = aiLayerRead({ themes, rows, consensus, flow: actualFlow, now: clock });
const universe = new Map();
const byId = new Map();
for (const theme of themes.filter((row) => ['semiconductor', 'photonics', 'ai_infra'].includes(row.id))) {
  for (const sub of theme.subThemes) {
    const listings = [...new Set(sub.tickers)].filter((sym) => !/\.K[SQ]$/.test(sym));
    const id = `${theme.id}:${sub.name}`;
    byId.set(id, listings);
    for (const sym of listings) (universe.get(sym) || universe.set(sym, []).get(sym)).push(id);
  }
}
const bySym = new Map(rows.map((row) => [row.sym, row]));
const byPer = new Map([...actualValuation.layers, ...actualValuation.hidden].map((layer) => [layer.id, layer]));
const actualByFlow = new Map(actualFlow.groups.map((layer) => [layer.id, layer]));
const layerEvidence = [];

for (const [id, symbols] of byId) {
  const underlying = symbols.map((symbol) => bySym.get(symbol)).filter(Boolean);
  const measured = underlying.filter((row) => row.factorSessionDate === usSession && Number.isFinite(row.ret1d) && Number.isFinite(readRowNumber(row, 'ret1m', 'calculation')));
  const flow = actualByFlow.get(id);
  assert.equal(Boolean(flow), measured.length >= 3);
  if (flow) {
    const week = med(measured.map((row) => row.ret5d));
    assert.deepEqual([flow.measured, flow.listed, flow.ret1d, flow.ret5d, flow.ret1m], [measured.length, underlying.length,
      round(med(measured.map((row) => row.ret1d))), week == null ? null : round(week), round(med(measured.map((row) => readRowNumber(row, 'ret1m', 'calculation'))))]);
  }
  const eligible = underlying.map((row) => {
    const est = consensus.rows[row.sym];
    const close = Date.parse(`${row.factorSessionDate}T00:00:00Z`);
    const fetched = Date.parse(est?.asOf);
    const available = Number.isFinite(close) && close <= clock && clock - close <= 10 * dayMs && Number.isFinite(fetched) && clock - fetched <= 21 * dayMs && fetched - clock <= dayMs;
    const price = row._valuationPrice ?? row.valuationPrice ?? row._valuationPePrice ?? row.pePrice;
    if (!available || !(price > 0) || !(est.fwd?.eps > 0) || !(est.trailing?.eps > 0)) return null;
    const stock = consensusView(row, est, { now: clock });
    return { sym: row.sym, session: row.factorSessionDate, forward: price / est.fwd.eps, trailing: price / est.trailing.eps,
      stockForward: stock?.fwdPe ?? null, stockTrailing: stock?.trailingPe ?? null, stockBasisGap: !!stock?.basisGap, stockPriceBasisHeld: !!stock?.priceBasisHeld };
  }).filter(Boolean);
  const per = byPer.get(id);
  assert.equal(per.listed, symbols.length);
  assert.equal(per.measured, eligible.length);
  if (per.members) {
    assert.equal(per.trailingPe, round(med(eligible.map((m) => round(m.trailing)))));
    assert.equal(per.forwardPe, round(med(eligible.map((m) => round(m.forward)))));
  }
  const combined = layerRead.layers.find((row) => row.id === id);
  layerEvidence.push({ id, registered: symbols.length, artifactRows: underlying.length, priceMeasured: measured.map((row) => row.sym), per: per.members ? [per.trailingPe, per.forwardPe] : null,
    perMeasured: eligible.length, excludedLossMakers: per.lossMakers, stocks: eligible, revisions: combined?.revisions, beats: combined?.beats,
    tag: combined?.tag, beatTag: combined?.beatTag, returns: flow ? [flow.ret1d, flow.ret5d, flow.ret1m] : null });
}

const headlineStocks = new Set(actualFlow.groups.flatMap((group) => group.members.map((member) => member.sym)));
const flowCounts = [actualFlow.groups.length, actualFlow.down1d, actualFlow.down1m];
assert.equal(actualFlow.down1m, layerEvidence.filter((entry) => entry.returns && entry.returns[2] < 0).length);
const preparedTw = buildTwRevenueView(tw, { nowMs: clock, loadState: 'loaded' });
const reportedTw = tw.companies.filter((company) => company.month === tw.latestMonth && Number.isFinite(company.revenue));
const yoyTw = reportedTw.filter(({ yearAgo }) => yearAgo > 0);
const twYoyIndependent = (companies) => round((sum(companies.map((row) => row.revenue)) / sum(companies.map((row) => row.yearAgo)) - 1) * 100);
assert.equal(preparedTw.totalYoy, twYoyIndependent(yoyTw));
for (const row of preparedTw.groups) assert.equal(row.yoyPct, twYoyIndependent(yoyTw.filter((company) => company.group === row.id)));
const groupedCash = groupCashflow(cashflow.issuers);
assert.deepEqual(groupedCash, cashflow.hyperscalers);
const sumCash = (part, key) => sum(cashflow.issuers.filter((issuer) => groupedCash.members.includes(issuer.symbol)).map((issuer) => issuer[part][key]));
assert.equal(groupedCash.capex, sumCash('ttm', 'capex'));
assert.equal(groupedCash.ocf, sumCash('ttm', 'ocf'));
assert.equal(groupedCash.capexToOcfPct, round(100 * sumCash('ttm', 'capex') / sumCash('ttm', 'ocf')));
assert.equal(groupedCash.capexYoyPct, round(100 * (sumCash('ttm', 'capex') / sumCash('ttmYearAgo', 'capex') - 1)));
const quarterly = hyperscalerQuarters(cashflow.issuers);
const pace = capexPace(quarterly);
const turn = fcfTurn(quarterly);
const chain = aiFundingChain({ cashflow, macroHistory, research, nowMs: clock, researchLoadState: 'loaded' });
const demand = aiDemandRead({ flow: actualFlow, tw: preparedTw, capex: groupedCash, session: usSession });
const drawdown = drawdownKind({ demand, chain });
const packetFiles = {};
const interpretation = interpretationFromArtifacts({ data: load('data', packetFiles), history: readHistoryRows(load('history', packetFiles)), macroHistory,
  calendar: load('macro-calendar', packetFiles), outcomes: load('scenario-outcomes', packetFiles), previous: load('scenario-state', packetFiles), screener, themeMaps: loadThemeMaps(code), consensus, nowMs: clock });
const packet = buildScreenPacket('themes', interpretation, { bigtech: cashflow, twRevenue: tw });
assert.ok(packet?.lines.length);
const actualPacketLines = packet.lines.filter((line) => /AI 공급망 주문 대 주가|AI 공급망 하락 유형|AI 스택 총이익 몫/.test(line));
assert.deepEqual(actualPacketLines, [aiDemandFactLine(demand), `AI 공급망 하락 유형(규칙 판정): ${drawdown.word}`, aiProfitShareFactLine()]);
const staleCashflow = { ...cashflow, generatedAt: '2026-01-01T00:00:00Z' };
const ignoredByBrowser = bigtechGroupFor({ _aioBigtechCashflow: staleCashflow }, { now: clock });
assert.equal(ignoredByBrowser, null);
const stalePacket = buildScreenPacket('themes', interpretation, { bigtech: staleCashflow });
const stalePacketLine = stalePacket.lines.find((line) => line.startsWith('AI 공급망 주문 대 주가'));
assert.match(stalePacketLine, /설비투자.*\+93.5%/);

const dummyFlow = (down1m) => ({ groups: [{ id: 'A' }, { id: 'B' }, { id: 'C' }], down1m });
const dummyRevenue = (totalYoy, late = false) => ({ state: 'ok', month: '2026-10', totalYoy, late });
const demandCases = [
  { name: 'all prices rise, revenue falls', flow: dummyFlow(0), tw: dummyRevenue(-5) },
  { name: 'hard flat revenue, most prices fall', flow: dummyFlow(2), tw: dummyRevenue(0) },
  { name: 'late revenue only, all prices fall, funding absent', flow: dummyFlow(3), tw: dummyRevenue(10, true) },
  { name: 'revenue falls but capex rises', flow: dummyFlow(3), tw: dummyRevenue(-1), capex: groupedCash },
  { name: 'cheap financing unclear, mixed rates', flow: dummyFlow(3), tw: dummyRevenue(10), chain: { links: [{ id: 'rates', state: 'mixed' }] } }
].map(({ name, flow, tw, capex, chain }) => { const d = aiDemandRead({ flow, tw, capex, session: usSession }); return { name, side: d.side, kind: drawdownKind({ demand: d, chain }), text: d.said.text }; });
assert.deepEqual(demandCases.map(({ kind }) => kind.kind), ['demand', 'demand', 'price', 'demand', 'price']);

const missingBase = structuredClone(tw);
const removed = missingBase.companies.find((company) => company.month === tw.latestMonth);
removed.yearAgo = null;
const partialTw = buildTwRevenueView(missingBase, { nowMs: clock });
assert.equal(partialTw.reported, preparedTw.reported);
assert.equal(partialTw.totalYoy, twYoyIndependent(yoyTw.filter((row) => row.code !== removed.code)));
const lateTw = buildTwRevenueView(tw, { nowMs: Date.parse('2026-12-16T12:00:00Z') });
assert.ok(lateTw.late);
assert.ok(aiDemandRead({ flow: dummyFlow(3), tw: lateTw }));

const narrowThemes = [{ id: 'semiconductor', subThemes: [{ name: 'synthetic', tickers: ['AA', 'BB', 'CC', 'NOT-LOADED'] }] }];
const scenarioRows = ['AA', 'BB', 'CC'].map((sym, index) => ({ sym, factorSessionDate: index ? usSession : '2026-12-02', ret1d: -2, ret1m: index ? -8 : -22, valuationPrice: 40 }));
const synthetic = { rows: Object.fromEntries(scenarioRows.map(({ sym }) => [sym, { asOf: new Date(clock).toISOString(), fwd: { eps: 800, up4w: 4, down4w: 0 }, trailing: { eps: 800 }, hist: '2026-10:2:1' }])) };
const valuationOnTwoSessions = layerValuation({ themes: narrowThemes, rows: scenarioRows, consensus: synthetic, now: clock }).layers[0];
const priceOnOneSession = aiChainFlow({ themes: narrowThemes, rows: scenarioRows, session: usSession });
const stockFixture = consensusView(scenarioRows[0], synthetic.rows.AA, { now: clock });
assert.equal(valuationOnTwoSessions.measured, 3);
assert.equal(priceOnOneSession.groups.length, 0);
assert.equal(stockFixture.fwdPe, null);
assert.equal(valuationOnTwoSessions.forwardPe, 0.1);
const currentRows = scenarioRows.map((row) => ({ ...row, factorSessionDate: usSession }));
const missingHistForecast = structuredClone(synthetic);
for (const item of Object.values(missingHistForecast.rows)) item.hist = '2026-10:2:';
const sameSessionFlow = aiChainFlow({ themes: narrowThemes, rows: currentRows, session: usSession });
const beatsWithBlanks = aiLayerRead({ themes: narrowThemes, rows: currentRows, consensus: missingHistForecast, flow: sameSessionFlow, now: clock }).layers[0];
assert.deepEqual(beatsWithBlanks.beats, { beat: 3, measured: 3, quarter: '2026-10' });
assert.equal(beatsWithBlanks.beatTag, 'confirmed');
const nearFloor = aiChainFlow({ themes: narrowThemes, rows: currentRows.map((row) => ({ ...row, ret1m: -4.96 })), session: usSession });
const nearFloorLayer = aiLayerRead({ themes: narrowThemes, rows: currentRows, consensus: synthetic, flow: nearFloor, now: clock }).layers[0];
assert.equal(nearFloorLayer.tag, 'compression');
const earlierClock = Date.parse('2026-11-20T23:00:00Z');
const earlierFunding = aiFundingChain({ macroHistory, nowMs: earlierClock });
const futureRates = earlierFunding.links.find((link) => link.id === 'rates').rows.find((row) => row.id === 'dgs10');
assert.ok(Date.parse(futureRates.asOf) > earlierClock);

const quarterlyFixture = hyperscalerQuarters([{ symbol: 'X', quarters: [{ end: '2026-01-01', ocf: 10, capex: 1 }, { end: '2026-03-31', ocf: 20, capex: 1 }] },
  { symbol: 'Y', quarters: [{ end: '2026-02-15', ocf: 40, capex: 3 }] }], ['X', 'Y']);
assert.equal(quarterlyFixture.length, 2);
assert.deepEqual(quarterlyFixture.map((row) => row.capex), [4, 4]);

const profit = AI_PROFIT_SHARE.layers.map((row) => row.revenueBn * row.grossMarginPct / 100);
result.price = { date: usSession, flowCounts, registeredLayers: byId.size, registeredUnique: universe.size, pricedUnique: headlineStocks.size,
  repeated: [...universe].filter(([, ids]) => ids.length > 1).map(([symbol, layers]) => ({ symbol, layers })), reading: actualFlow.reading, layers: layerEvidence };
result.spending = { fileGenerated: cashflow.generatedAt, groupedCash, quarterly, pace, turn, tw: preparedTw, comparableTwCompanies: yoyTw.length,
  funding: chain.links.map(({ id, state, empty, rows, face }) => ({ id, state, empty, n: rows.length, visible: face.map((row) => ({ id: row.id, date: row.asOf, text: row.said.text })) })),
  orders: aiOrderRows({ tw: preparedTw, pace }).map((row) => row.said.text), demand: { side: demand.side, text: demand.said.text }, drawdown, ai: { demand: aiDemandFactLine(demand), funding: fundingChainFactLines({ cashflow, macroHistory, research, nowMs: clock }), profitShare: aiProfitShareFactLine() } };
result.packet = { files: packetFiles, key: packet.key, priceBasis: packet.basis, totalLines: packet.lines.length, actualLines: actualPacketLines,
  cashflowAgeFixture: { artifactGeneratedAt: staleCashflow.generatedAt, clock: new Date(clock).toISOString(), browserCashflowAcceptedWithoutFreshnessLedger: !!ignoredByBrowser, serverLineWithOldFile: stalePacketLine } };
result.fixtures = { demandCases, missingTaiwanBaseline: { code: removed.code, displayed: partialTw.reported, measured: yoyTw.length - 1, before: preparedTw.totalYoy, after: partialTw.totalYoy },
  lateTaiwanStillUsed: { month: lateTw.month, late: lateTw.late }, sameLayerDifferentPopulations: { per: valuationOnTwoSessions, flowGroups: priceOnOneSession.groups.length, stockPe: stockFixture.fwdPe },
  missingHistForecast: { beats: beatsWithBlanks.beats, tag: beatsWithBlanks.beatTag }, reusedQuarter: quarterlyFixture,
  roundedPriceThreshold: { raw: -4.96, displayed: nearFloorLayer.ret1m, tag: nearFloorLayer.tag },
  fundingAtEarlierClock: { requested: new Date(earlierClock).toISOString(), ratesAsOf: futureRates.asOf },
  profitBaseline: { roundedRevenueTimesGrossMarginBn: profit, ratioPct: profit.map((number) => (100 * number) / sum(profit)), quotedPct: AI_PROFIT_SHARE.layers.map((row) => row.sharePct), method: aiProfitShareMethod() } };
writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ revision, layers: layerEvidence.length, visible: actualFlow.groups.length, per: actualValuation.layers.length, funding: chain.links.length, output }));
