import path from 'node:path';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readProducerSource } from './lib/producer-source.mjs';

// RM-05 item 3: minimal isolated unit contracts for the new ESM core (store/router/lifecycle/
// evidence-store/facade). ci-architecture-contract-check.mjs already exercises these together in
// realistic wiring (route modules, providers, orchestrators); this file tests each module's OWN
// contract in isolation, independent of any specific route or provider, so a regression in one
// module's basic behavior is traceable without the noise of the full integration fixture.
// 2026-07-21 (Fable-advisor review, ARX-04 follow-up): added the screener/entity orchestrators'
// generation-counter staleness guard here too — it's a core correctness contract (not route- or
// provider-specific: it's tested against fake providers) of exactly the kind this file exists for.
// 2026-07-22/ARX-11: signal now consumes the extracted trading-score model; its score-to-action
// envelope is covered below so the retired three-input toy cannot return as a parallel owner.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workspaceWithPanels = () => readFileSync(path.join(root, 'js/aio-workspace.js'), 'utf8') + readFileSync(path.join(root, 'src/ui/components/portfolio-risk-metrics.js'), 'utf8');
const fail = (message) => { throw new Error(`[esm-core-unit] ${message}`); };
const load = (rel) => import(pathToFileURL(path.join(root, rel)));

const { createStore } = await load('src/state/store.js');
const { createLazyPage, createRouteRegistry, createLifecycleRouter } = await load('src/app/router.js');
const { ROUTE_IDS } = await load('src/app/routes.js');
const { createCompatibilityEventAdapter, resolveInitialRoute } = await load('src/app/bootstrap.js');
const { getVerticalSliceContract, auditVerticalSliceContracts } = await load('src/app/vertical-slices.js');
const { createResourceBag, createDeferredTaskQueue, coalesceMicrotask, createChartRegistry } = await load('src/platform/lifecycle.js');
const { createEvidenceStore } = await load('src/data/evidence-store.js');
const { createLegacyFacade, exposeArchitecture } = await load('src/legacy/compatibility-facade.js');
const { createKnowledgeCapabilityBatchLoader } = await load('src/ui/knowledge/capability-loader.js');

// v59.88 (ADR-0003 S4): verdicts live in src/domain. The portfolio concentration bands are RULES.portfolio, read through
// concentration.js by the 점검 card, the criteria list, the exposure panel and the sector card; the chart's reading cards
// and the AI technical block share one chart fact sheet (chart-read.js).
{
  const { RULES } = await load('src/domain/rules/thresholds.js');
  const bands = { ...(await load('src/domain/portfolio/concentration.js')), ...(await load('src/domain/portfolio/concentration-bands.js')) };
  const { deriveExposurePanel } = await load('src/domain/portfolio/exposure-panel.js');
  const P = RULES.portfolio;
  if (P.holdingPct.join() !== '10,15,25' || P.sectorNear !== 25 || P.sectorOver !== 40 || P.top3Over !== 60 || P.corrOver !== 0.7 || P.currencyMax !== 0.5) fail('v59.88 RULES.portfolio changed without a stated reason');
  if ([9.99, 10, 15, 25, 80].map(bands.concentrationPenaltyForWeight).join() !== '0,5,10,18,18') fail('v59.88 the penalty ladder must read RULES.portfolio unchanged');
  if ([10, 10.5, 25, 25.1].map(bands.holdingBand).join() !== 'ok,info,info,attention' || [25, 25.5, 40, 40.5].map(bands.sectorBand).join() !== 'within,near,near,over') fail('v59.88 holding/sector bands are strictly-above lines');
  if (bands.HOLDING_BAND_BASIS !== '10~25% 참고, 25% 초과 주의' || bands.SECTOR_BAND_NOTE !== '내부 구간 40% 초과') fail('v59.88 band texts are derived from RULES.portfolio');
  const panel = deriveExposurePanel({ rows: [{ sym: 'AAPL', value: 26, stock: { sector: 'Technology', rank: 10 } }, { sym: 'XOM', value: 74, stock: { sector: 'Energy', rank: 50 } }], total: 100, posSum: 100, corrMatrix: [[1, 0.8], [0.8, 1]] });
  if (panel.warnings.join(' | ') !== 'Energy 섹터 74% 집중(>40%) | 상위 3종목 100% 집중(>60%) | 평균 상관 0.80 — 분산효과 약함(>0.70)' || panel.sectors.map((row) => row.band).join() !== 'over,near' || panel.avgRank !== 40) fail(`v59.88 exposure panel reading changed: ${JSON.stringify(panel)}`);
  const uiBands = ['src/ui/components/portfolio-checklist.js', 'src/ui/components/portfolio-read.js', 'src/ui/components/portfolio-exposure.js', 'src/ui/pages/portfolio.js']
    .filter((rel) => /\b(?:SECTOR_BAND|SINGLE_BAND|SECTOR_CONCENTRATION_BAND)\s*=|[<>]=?\s*0?\.(?:4|25|6|7)0?\b|10~25%|40% 초과/.test(readFileSync(path.join(root, rel), 'utf8')));
  if (uiBands.length) fail(`v59.88 a portfolio screen redefines a concentration band: ${uiBands.join(', ')}`); // text-pin-ok: absence of a redefined band
  const day = await load('src/domain/themes/theme-day-read.js');
  if ([3, 1, 0.99, -0.99, -1, -1.99, -2, null].map((pct) => day.themeDayMoveRead(pct).tone).join() !== 'neutral,neutral,neutral,neutral,caution,caution,caution,muted'
    || !/^당일 \+3% 이상/.test(day.themeDayMoveRead(3).text) || !/^당일 보합/.test(day.themeDayMoveRead(-0.99).text) || !/^당일 -2% 이하/.test(day.themeDayMoveRead(-2).text)
    || day.themeSpreadRead(5.01).text !== '등락 편차 5.0%p (매우 큼 — 구성 종목 간 당일 등락 차가 큽니다.)' || !/좁음/.test(day.themeSpreadRead(2).text)
    || [70, 50, 49, null].map((value) => day.themeBreadthRead(value).tone).join() !== 'favorable,neutral,caution,muted') fail('v59.88 theme one-day readings moved to the domain unchanged');
  const { bandedRsi, chartReadCards, sessionVwap } = await load('src/domain/technical/chart-read.js');
  const { analyzeChart } = await load('src/domain/technical/chart-analysis.js');
  const { technicalBlock } = await load('src/ai/context/technical-lines.js');
  if (bandedRsi(70).band !== 'overbought' || bandedRsi(30).band !== 'oversold' || bandedRsi(50).word !== '중립' || bandedRsi(null) !== null) fail('v59.88 RSI band words read RULES.technical.rsi');
  const bars = [];
  let price = 100;
  for (let i = 0; i < 320; i++) { price *= 1 + Math.sin(i / 17) * 0.01 + 0.001; bars.push({ time: new Date(Date.UTC(2024, 0, 1) + i * 86400000).toISOString().slice(0, 10), open: price * 0.995, high: price * 1.01, low: price * 0.99, close: price, volume: 1e6 + (i % 7) * 1e5 }); }
  const cards = chartReadCards(analyzeChart(bars), { currency: 'USD' });
  if (cards.map((card) => card.id).join() !== 'trend,sma50,rsi,vwap' || sessionVwap(bars.slice(-10), 60) !== null) fail(`v59.88 chart reading cards: ${cards.map((card) => card.id)}`);
  const block = technicalBlock({ symbol: 'NVDA', bars, payload: { meta: { currency: 'USD' } } });
  const krBlock = technicalBlock({ symbol: '005930.KS', bars });
  if (!/차트 화면과 같은 완료 봉 기준/.test(block) || !/• 차트 카드: 추세 /.test(block) || !/이동평균: 5일 \$/.test(block) || /calcTechnicalSnapshot|소진주의|추세 훼손/.test(block)
    || !/전일 대비 미확인/.test(krBlock) || !/기술 데이터 수신 대기/.test(technicalBlock({ symbol: 'X', bars: bars.slice(0, 10) }))) fail('v59.88 the AI technical block quotes the chart fact sheet (same bars, same words, KR day change only from the verified close)');
  const olderRow = technicalBlock({ symbol: 'NVDA', bars, row: { rsi: 88.8, factorSessionDate: bars.at(-2).time } });
  const sameRow = technicalBlock({ symbol: 'NVDA', bars, row: { rsi: 88.8, factorSessionDate: bars.at(-1).time } });
  if (/88\.8|스크리너 값/.test(olderRow) || !new RegExp(`${bars.at(-1).time} 종가, 차트 일봉`).test(olderRow) || !/RSI\(14\) 88\.8 \([^)]*스크리너 값\)/.test(sameRow)) fail(`v60.52 the AI block states the screener RSI only when its session is the chart's last bar: ${olderRow.split('\n')[1]} | ${sameRow.split('\n')[1]}`);
}

// P1355: generated version alignment never restamps market data or live Worker observations.
{
  const { alignGeneratedVersion, GENERATED_VERSION_FILES } = await load('scripts/lib/align-generated-version.mjs');
  const revision = 'market-snapshot:2026-10-01T00:34:01Z:fixture';
  const docs = Object.fromEntries(GENERATED_VERSION_FILES.map((path) => [path, { appRevision: 'v56.83', workerRevision: 'sw:v56.83', dataRevision: revision, generatedAt: '2026-10-01T00:34:01Z', planes: { browser: { revision: 'v56.83' } }, health: { sourceSha: 'a'.repeat(40), revision: 'v56.83' } }]));
  const aligned = alignGeneratedVersion(docs, { version: 'v56.87', snapshotRevision: revision });
  if (Object.values(aligned).some((doc) => doc.appRevision !== 'v56.87' || doc.generatedAt !== docs[GENERATED_VERSION_FILES[0]].generatedAt || doc.health.revision !== 'v56.83' || doc.dataRevision !== revision) || docs[GENERATED_VERSION_FILES[0]].appRevision !== 'v56.83') fail('P1355 alignment mutated data/live identity or source documents');
  if (aligned['public-data/operations-status.json'].planes.browser.revision !== 'v56.87') fail('P1355 actual nested browser metadata was not aligned');
  for (const extra of [{ dataRevision: 'market-snapshot:other' }, { appRevision: 'v57.01' }]) {
    let refused = false;
    try { alignGeneratedVersion({ ...docs, [GENERATED_VERSION_FILES[0]]: { ...docs[GENERATED_VERSION_FILES[0]], ...extra } }, { version: 'v56.87', snapshotRevision: revision }); } catch (_) { refused = true; }
    if (!refused) fail('P1355 mixed producer batch or newer revision was accepted');
  }
}

// Original and translated text decode once at the normalization boundary.
{
  const { normalizeNews } = await load('src/data/normalize/news.js');
  const item = normalizeNews({ items: [{ title: '&#036;NBIS &amp;#036;DOUBLE', ko_title: '&#036;NBIS 한글 &amp;#036;DOUBLE', ko_summary: '&#60;script&#62;문자열' }] }).items[0];
  if (item.title !== '$NBIS &#036;DOUBLE' || item.ko_title !== '$NBIS 한글 &#036;DOUBLE' || item.ko_summary !== '<script>문자열') fail('P1359 translated/original text decoding boundary');
}

// After the Korean close and before the US one, the won decomposition's KOSPI leg is the KOSPI's own 20-session
// change to its latest close, the one number 매크로 and 시장 상태 print (it was clamped to the SPX date).
{
  const { buildKrwDecomposition } = await load('src/domain/macro/krw-decomposition.js');
  const { closeChange } = await load('src/domain/market/session/market-windows.js');
  const rows = [];
  for (let day = Date.UTC(2025, 0, 6), i = 0; rows.length < 320; day += 86400000) {
    const wd = new Date(day).getUTCDay();
    if (!wd || wd === 6) continue;
    rows.push({ date: new Date(day).toISOString().slice(0, 10), spx: 5000 + i, kospi: 2500 + 3 * i + (i % 7) * 4, usdkrw: 1300 + Math.sin(i / 5) * 10 + i * 0.1, dxy: 100 + Math.sin(i / 5) * 0.8 });
    i += 1;
  }
  rows.push({ date: new Date(Date.parse(rows.at(-1).date) + 3 * 86400000).toISOString().slice(0, 10), kospi: rows.at(-1).kospi * 0.9 });
  const krw = buildKrwDecomposition(rows);
  const own = closeChange(rows, 'kospi', 20);
  if (!krw.available || !own || Math.abs(krw.kospiMove - own.pct) > 1e-9) fail(`v59.88 won decomposition KOSPI leg ${krw.kospiMove} differs from the KOSPI's own 20-session change ${own?.pct}`);
  // A dollar part and a Korea part of opposite signs, both past the quiet line, are an offset — never 'both pushed' —
  // and a won move inside the flat band has no side. The dollar index rises 1.6% over the last 20 sessions while the won
  // ends 0.4% stronger.
  const flatRows = rows.slice(0, 320).map((row) => ({ ...row }));
  flatRows.slice(-21).forEach((row, i) => { row.dxy = flatRows.at(-21).dxy * (1 + 0.0008 * i); row.usdkrw = flatRows.at(-21).usdkrw * (1 - 0.0002 * i); });
  const offset = buildKrwDecomposition(flatRows);
  // 보합권 is the move-size grade (move-size.js), not a fixed ±0.5%: this fixture's won moves about 0.1% a day, so
  // its -0.4% over 20 sessions is an ordinary move with a side; a won that moves 0.5% a day makes the same -0.4% 보합권.
  const { moveGrade, closeMoveGrade } = await load('src/domain/market/session/move-size.js');
  const flatGrade = closeMoveGrade(flatRows, 'usdkrw', offset.krwMove, { sessions: 20, through: offset.to });
  if (moveGrade(-0.4, 0.5, 20) !== 'small' || moveGrade(3, 0.9, 1) !== 'large' || moveGrade(0.8, 0.9, 1) !== 'ordinary' || moveGrade(1, null) !== null)
    fail('v60.19 move-size grade: -0.4%/20 on a 0.5% sd is small, +3% on a 0.9% sd large, +0.8% ordinary, no sd no grade');
  // Review v60.19 A4: one sd rule for a multi-session change — the steps before the span. The screen's closeMoveGrade,
  // the reading's MOVE_SIZE grade (moveSizeGrades) and the ledger's tier (priceMove zWeek) grade the same five sessions
  // alike. Before, WTI 11/04 -14.26% was ordinary on the screen (its own five steps in the sd) and large in the validator.
  {
    const { materialityRank, sessionStep } = await load('src/domain/market/session/move-size.js');
    const { priceMove } = await load('src/domain/market/day/facts.js');
    const { sessionCloses } = await load('src/domain/market/indices/index-levels.js');
    const { moveSizeGrades } = await load('scripts/lib/market-analysis-moves.mjs');
    const { RULES: R } = await load('src/domain/rules/thresholds.js');
    const weekHistory = JSON.parse(readFileSync(path.join(root, 'scripts/fixtures/market-analysis-week-20261115.json'), 'utf8')).lead.history;
    for (const [field, through] of [['soxx', '2026-11-12'], ['wti', '2026-11-04']]) {
      const cut = weekHistory.filter((row) => row.date <= through);
      const series = sessionCloses(cut, field).filter((point) => Number(point?.value) > 0);
      const d5 = sessionStep('pct', series.at(-6).value, series.at(-1).value);
      const screen = closeMoveGrade(cut, field, d5, { sessions: 5, through });
      const validator = moveSizeGrades(cut).find((row) => row.field === field)?.week;
      const rank = materialityRank(Math.abs(priceMove(series, 'pct').zWeek) * R.moveMateriality.pointsPerSd);
      const ledger = rank === 'context' ? 'small' : rank === 'lead' ? 'large' : 'ordinary';
      if (series.at(-1).date !== through || !screen || screen !== validator || screen !== ledger) fail(`review v60.19 ${field} ${through} five-session ${d5.toFixed(2)}%: screen ${screen}, validator ${validator}, ledger ${ledger} must agree`);
    }
    // A quiet month (alternating ±0.5%) then five swinging sessions (+8 -6 +8 -6 +8%, about +12%): read on the steps before
    // the span the move is large; with the span's own steps in the sd (the old screen and validator rules) it read ordinary.
    const synthetic = [];
    const span = [1.08, 0.94, 1.08, 0.94, 1.08];
    for (let t = Date.UTC(2026, 8, 8), v = 80; synthetic.length < 31; t += 86400000) {
      const day = new Date(t).getUTCDay();
      if (day === 0 || day === 6) continue;
      const n = synthetic.length;
      v = n === 0 ? v : v * (n >= 26 ? span[n - 26] : n % 2 ? 1.005 : 0.995);
      synthetic.push({ date: new Date(t).toISOString().slice(0, 10), spx: 6000 + n, wti: v });
    }
    const sSeries = sessionCloses(synthetic, 'wti');
    const sD5 = sessionStep('pct', sSeries.at(-6).value, sSeries.at(-1).value);
    const sScreen = closeMoveGrade(synthetic, 'wti', sD5, { sessions: 5 });
    const sValidator = moveSizeGrades(synthetic).find((row) => row.field === 'wti')?.week;
    const sRank = materialityRank(Math.abs(priceMove(sSeries, 'pct').zWeek) * R.moveMateriality.pointsPerSd);
    if (sScreen !== 'large' || sValidator !== 'large' || sRank !== 'lead') fail(`review v60.19 five +2.5% sessions after a quiet month are large on every reader: screen ${sScreen}, validator ${sValidator}, ledger ${sRank}`);
  }
  // Review v60.19 B5: the stress panel's KOSPI rows read through the app clock's latest KRX session
  // (root._aioLatestCompletedSessionDate, installed by bootstrap on createClock), not the wall clock. The app clock here
  // says 10/08; a -8% session on 10/20 is after it and must not appear.
  {
    const { renderPortfolioStress } = await load('src/ui/components/portfolio-exposure.js');
    const { krIndexStressRows } = await load('src/domain/portfolio/kr-stress.js');
    const panel = { innerHTML: '', insertAdjacentHTML(position, text) { this.innerHTML += text; } };
    const doc = { getElementById: (id) => (id === 'pf-stress-panel' ? panel : null) };
    const krRows = [];
    for (let t = Date.UTC(2026, 5, 1), v = 2600; t <= Date.UTC(2026, 10, 13); t += 86400000) {
      const date = new Date(t).toISOString().slice(0, 10);
      if ([0, 6].includes(new Date(t).getUTCDay())) continue;
      v *= date === '2026-10-20' ? 0.92 : 1 + ((krRows.length % 3) - 1) * 0.004;
      krRows.push({ date, kospi: v });
    }
    const appRoot = { _aioHistory: krRows, _aioLatestCompletedSessionDate: (market) => (market === 'KR' ? '2026-10-08' : null), _pfBaseValues: () => ({ rows: [{ sym: '005930.KS', value: 100 }], currency: 'KRW' }), _pfBaseNote: () => '', dispatchEvent: () => true };
    renderPortfolioStress([{ sym: '005930.KS' }], {}, [], { documentRef: doc, root: appRoot });
    const stressPanel = panel.innerHTML;
    const expected = krIndexStressRows(krRows, { through: '2026-10-08' });
    if (!expected.length || !expected.every((row) => stressPanel.includes(row.name)) || /10\/20/.test(stressPanel)) fail(`review v60.19 the stress panel reads KOSPI through the app clock's KRX session (10/08): ${stressPanel.replace(/<[^>]+>/g, ' ').slice(0, 300)}`);
  }
  if (!offset.available || !(offset.dollarPart >= 1) || !(offset.koreaPart <= -1) || offset.driver !== 'offset' || /함께 움직였|같은 방향/.test(offset.why) || !/상쇄/.test(offset.why) || /\(보합권\)/.test(offset.lead) !== (flatGrade === 'small') || /원화는 강했는데/.test(offset.stocks)) {
    fail(`v60.16 opposite-signed dollar and Korea parts read as an offset: ${JSON.stringify({ driver: offset.driver, dollar: offset.dollarPart, korea: offset.koreaPart, lead: offset.lead, why: offset.why })}`);
  }
}
// Macro logic review: payroll print lines from the registry, the CCC tail on CCC's own record, and the rates fold's
// short-end path and term-premium split.
{
  const { RULES } = await load('src/domain/rules/thresholds.js');
  const { releaseZones } = await load('src/domain/macro/release-zones.js');
  const { buildMacroChapters } = await load('src/domain/macro/macro-chapters.js');
  const edges = releaseZones('us-nfp', null, { actuals: {}, regime: null }).bands.map((band) => band.to);
  const P = RULES.payrollPrintK;
  if (![P.cold, P.slow, P.hot].every((line) => edges.includes(line)) || /below: \d/.test(readFileSync(path.join(root, 'src/domain/macro/release-zones.js'), 'utf8').split('const JOB_ZONES')[1].split('const RETAIL_ZONES')[0])) {
    fail(`v60.16 the payroll release bands read RULES.payrollPrintK, not literals of their own: ${JSON.stringify(edges)}`);
  }
  const days = []; for (let t = Date.UTC(2025, 5, 2); days.length < 330; t += 86400000) { const d = new Date(t); if (d.getUTCDay() % 6) days.push(d.toISOString().slice(0, 10)); }
  const obs = (fn) => days.map((date, i) => [date, Number(fn(i).toFixed(4))]);
  const last = days.length - 1;
  const tiers = { igOas: { observations: obs(() => 1) }, bbOas: { observations: obs(() => 2) }, bOas: { observations: obs(() => 3.5) } };
  const creditOf = (ccc) => buildMacroChapters({ macroHistory: { series: { hyOas: { observations: obs(() => 3) }, cccOas: { observations: obs(ccc) }, ...tiers } } }).chapters.find((row) => row.id === 'credit');
  // CCC swinging ±100bp every 20 sessions all year: +60bp is ordinary for it. A CCC that sat still all year: +60bp is a tail.
  // v60.71: the tail is the contagion stage's CCC leg (선별), the one CCC reading of the credit chapter.
  const wave = (i) => { const phase = (((i - last) % 40) + 40) % 40; return 12 + (phase <= 20 ? phase : 40 - phase) * 0.05; };
  const swinging = creditOf((i) => wave(i - 14));
  const still = creditOf((i) => 12 + Math.max(0, i - (last - 20)) * 0.03);
  const reachOf = (chapter) => chapter?.verdicts?.find((item) => item.id === 'credit-reach')?.label;
  if (!swinging || !still || reachOf(swinging) !== '조용' || reachOf(still) !== '선별' || /CCC/.test(still.mean) || !still.mean.endsWith('등급별 번짐: 선별.')) fail(`v60.16 the CCC tail is read against CCC's own 20-session record: ${JSON.stringify({ swinging: swinging?.now + ' / ' + reachOf(swinging), still: still?.now + ' / ' + reachOf(still) + ' / ' + still?.mean })}`);
  const flat = (value) => ({ observations: obs(() => value) });
  const ratesFold = buildMacroChapters({ macroHistory: { series: { dgs10: { observations: obs((i) => 4.5 - (i > last - 20 ? (i - (last - 20)) * 0.01 : 0)) }, realYield10: flat(2), breakeven10: flat(2.3),
    termPremium10: { observations: obs((i) => 0.9 - (i > last - 20 ? (i - (last - 20)) * 0.004 : 0)) }, dgs2: flat(4.405), dgs6mo: flat(4.105), dgs1: flat(4.205), fedTargetUpper: flat(4), fedTargetLower: flat(3.75) } } }).chapters.find((row) => row.id === 'rates');
  const row = (label) => (ratesFold?.detail || []).find(([name]) => name.startsWith(label))?.[1] || '';
  if (!/6개월 \+23bp · 1년 \+33bp · 2년 \+53bp — 추가 인상을 반영한 쪽/.test(row('정책금리 3.88% 대비')) || !/10년 -20bp = 기간 프리미엄 -8bp \+ 금리 경로 기대 -12bp/.test(row('10년 변화 나누기'))) {
    fail(`v60.16 the rates fold names the short-end path against the target midpoint and splits the 10-year move by term premium: ${JSON.stringify(ratesFold?.detail)}`);
  }
}
// Durable derived rotation drives the native provider without exposing raw prices.
{
  const { selectProducedRotation } = await load('src/domain/themes/produced-rotation.js');
  const { createThemesProvider } = await load('src/data/providers/themes.js');
  const now = Date.parse('2026-10-01T00:34:00Z');
  const artifact = { schemaVersion: 'rotation-history.v1', modelVersion: 'rrg.v3', benchmark: 'SPY', timeframe: '1d', priceBasis: 'adjusted-close', sourceKind: 'T3_PUBLIC_DELAYED', allowedUseCeiling: 'reference', decisionUse: false, latestCompletedSession: '2026-09-30', items: { XLK: { status: 'CURRENT', sessionDate: '2026-09-30', observedAt: '2026-09-30T20:00:00Z', fetchedAt: '2026-10-01T00:33:00Z', rsRatio: 101, rsMomentum: 102, quadrant: 'Leading', dailyPct: 1.2, weeklyPct: 3.5, alignedSessionCount: 60, performanceBasis: 'adjusted-close-total-return' } } };
  if (!selectProducedRotation(artifact, 'XLK', now)) fail('P1358 coherent producer rotation was lost');
  // The written-out quadrant rule of produced-rotation.js stays the rrgQuadrantOf of rrg.js (both sides of 100).
  const { rrgQuadrantOf } = await load('src/domain/themes/rrg.js');
  for (const [rs, mom] of [[101, 102], [101, 99], [99, 101], [99, 98], [100, 100], [100, 99.9], [99.9, 100]]) {
    const quadrant = rrgQuadrantOf(rs, mom);
    const item = { ...artifact.items.XLK, rsRatio: rs, rsMomentum: mom, quadrant };
    if (!selectProducedRotation({ ...artifact, items: { XLK: item } }, 'XLK', now)) fail(`v59.87 produced-rotation quadrant rule differs from rrgQuadrantOf at ${rs}/${mom} (${quadrant})`);
  }
  // An absent 1/5-session return keeps the valid coordinates; a non-numeric return does not.
  const partialReturn = selectProducedRotation({ ...artifact, items: { XLK: { ...artifact.items.XLK, dailyPct: null, weeklyPct: null } } }, 'XLK', now);
  if (!partialReturn || partialReturn.rsRatio !== 101 || partialReturn.dailyPct !== null) fail('P1366 missing optional return discarded valid RRG coordinates');
  const partialItem = createThemesProvider({ readRotationHistory: () => ({ ...artifact, items: { XLK: { ...artifact.items.XLK, dailyPct: null } } }), readDefinitions: () => ({ sectors: [{ sym: 'XLK', name: '기술' }] }), now: () => now }).readCurrent().items[0];
  if (partialItem.rsRatio !== 101 || partialItem.pct !== null || partialItem.directionCompatible !== false) fail('P1366 provider claimed a direction without a daily return');
  for (const extra of [{ quadrant: 'Lagging' }, { sessionDate: '2026-09-29' }, { rsRatio: NaN }, { fetchedAt: null }, { alignedSessionCount: 2 }, { dailyPct: '1.2' }, { weeklyPct: NaN }]) {
    if (selectProducedRotation({ ...artifact, items: { XLK: { ...artifact.items.XLK, ...extra } } }, 'XLK', now)) fail('P1358 invalid producer rotation was promoted');
  }
  const provider = createThemesProvider({ readRotationHistory: () => artifact, readDefinitions: () => ({ sectors: [{ sym: 'XLK', name: '기술' }] }), now: () => now });
  const item = provider.readCurrent().items[0];
  if (item.rsRatio !== 101 || item.pct !== 1.2 || item.weeklyPct !== 3.5 || item.price !== null || item.changeBasis !== 'adjusted-close-total-return') fail('P1358 provider bypassed durable rotation or fabricated a raw price');
}

// Refuse unsupported paid search before incrementing counters; personal-key cost stays separate.
{
  const { preparePaidWebSearch } = await load('src/ai/policy/budget.js');
  const state = {};
  let refused = false, counters = 0;
  try { preparePaidWebSearch({ serverKey: true, state, bumpCounter: () => counters++ }); } catch (error) { refused = /월 예산.*유료 웹 검색/.test(error.message); }
  if (!refused || state._aioWebSearchStats || counters !== 0) fail('P1353 shared paid search must fail before request/statistics');
  preparePaidWebSearch({ serverKey: true, health: { ai: { paidWebSearchEnabled: true } }, state, bumpCounter: () => counters++, now: 1000 });
  if (state._aioWebSearchStats.calls !== 1 || counters !== 0) fail('P1608 shared search diagnostics must not consume a personal allowance');
}

// The production legacy model describes inputs, not an inferred economic expansion/recession.
{
  const core = readFileSync(path.join(root, 'js/aio-core.js'), 'utf8');
  const source = core.match(/window\.AIO\.getCycleFromMacro = function\(macro\) \{[\s\S]*?\n\};/)[0];
  const window = { AIO: { getCurrentBreadthEvidence: () => ({ available: false }) } };
  const finite = (value) => typeof value === 'number' || typeof value === 'string' && value.trim() ? Number.isFinite(Number(value)) ? Number(value) : null : null;
  const model = new Function('window', '_aioStrictFinite', `${source}; return window.AIO.getCycleFromMacro;`)(window, finite);
  const formatterSource = core.match(/window\._aioSafeFixed = function\(v, decimals, fallback\) \{[\s\S]*?\n\};/)[0];
  const formatter = new Function('window', '_aioStrictFinite', `${formatterSource}; return window._aioSafeFixed;`)(window, finite);
  for (const value of [null, undefined, '', ' ', true, false, {}, NaN, Infinity]) {
    if (formatter(value, 2, '미수신') !== '미수신') fail('P1354 missing observation formatted as a numeric value');
  }
  if (formatter(0, 2, '—') !== '0.00' || formatter('1.25', 2, '—') !== '1.25') fail('P1354 formatter rejected real zero/numeric string');
  for (const vix of [16, 30, 35]) {
    const result = model({ vix, breadth50: 35, yield2s10s: -0.3, spxTrend: 'down' });
    if (!['환경 양호', '지표 혼재', '환경 약화'].includes(result.phase) || /경기위치|침체 선행|확장 국면/.test(result.rationale.join(' '))) fail('P1352 market inputs promoted to economic-cycle assertion');
  }
  for (const breadth50 of [true, '', ' ', {}, null]) {
    if (model({ vix: 18, breadth50, spxTrend: 'up' }).score !== null) fail('P1352 invalid breadth produced a score');
  }
}

// Incomplete valuation evidence must not turn into 0% or -100% in AI context.
{
  const { redactPortfolioForAI } = await load('src/storage/financial-security.js');
  const now = Date.parse('2026-09-30T13:00:00Z');
  const positions = [{ ticker: 'AAPL', qty: 2, cost: 100, costCurrency: 'USD' }, { ticker: 'MSFT', qty: 1, cost: 200, costCurrency: 'USD' }];
  const quote = (price) => ({ price, currency: 'USD', observedAt: '2026-09-30T12:00:00Z' });
  const full = redactPortfolioForAI(positions, { now, liveData: { AAPL: quote(150), MSFT: quote(300) } });
  if (full.some((row) => row.allocationPct !== 50 || row.returnPct !== 50)) fail('P1350 full homogeneous valuation fixture');
  for (const price of [null, '', ' ', true, Infinity, {}]) {
    const result = redactPortfolioForAI(positions, { now, liveData: { AAPL: quote(150), MSFT: quote(price) } });
    if (result.some((row) => row.allocationPct !== null) || result[1].returnPct !== null) fail('P1350 incomplete valuation fabricated allocation/return');
  }
  for (const extra of [{ currency: '' }, { currency: 'KRW' }, { observedAt: null, fetchedAt: quote(150).observedAt }, { observedAt: '2026-10-01T12:00:00Z' }, { observedAt: '2026-09-29T12:00:00Z' }, { stale: true }]) {
    const result = redactPortfolioForAI(positions, { now, liveData: { AAPL: quote(150), MSFT: { ...quote(300), ...extra } } });
    if (result.some((row) => row.allocationPct !== null)) fail(`P1350 incoherent valuation evidence: ${JSON.stringify(extra)}`);
  }
  const { buildPortfolioBackup, parsePortfolioBackup } = await load('src/data/portfolio-backup.js');
  const watchlists = [{ id: 'both', name: '양시장', tickers: [{ sym: 'NVDA', note: '메모', addedAt: 100 }, { sym: '005930.KS', note: '한국', addedAt: 200 }] }];
  const round = parsePortfolioBackup(JSON.stringify(buildPortfolioBackup({ watchlists, activeWatchlistId: 'both' })));
  if (!round.ok || JSON.stringify(round.contents.watchlists) !== JSON.stringify(watchlists)) fail('P1350 actual watchlist object round trip loses metadata');
}

{
  const bootstrapSource = readFileSync(path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'src/app/bootstrap.js'), 'utf8');
  if (/renderSentimentSummaryProjection|ui\/projections\/sentiment-summary/.test(bootstrapSource)) fail('v57.79 retired sentiment summary projection returned to bootstrap'); // text-pin-ok: retirement absence
}

// RM-06: legacy refresh/history producers have used both window and document
// as their event target. Native consumers must see either target exactly once,
// while two real events from the same target remain distinct.
{
  const windowTarget = new EventTarget();
  const documentTarget = new EventTarget();
  let now = 1_000;
  let calls = 0;
  let historyCalls = 0;
  const adapter = createCompatibilityEventAdapter({ root: windowTarget, eventTarget: documentTarget, now: () => now });
  const stop = adapter.on('aio:refresh:done', () => { calls += 1; });
  const stopHistory = adapter.on('aio:historyLoaded', () => { historyCalls += 1; });
  windowTarget.dispatchEvent(new CustomEvent('aio:refresh:done', { detail: { type: 'done', generatedAt: 'same-cycle' } }));
  documentTarget.dispatchEvent(new CustomEvent('aio:refresh:done', { detail: { generatedAt: 'same-cycle', type: 'done' } }));
  if (calls !== 1) fail(`compatibility event adapter: mirrored window/document event was delivered ${calls} times`);
  windowTarget.dispatchEvent(new CustomEvent('aio:historyLoaded', { detail: { source: 'history.json', loadedAt: 'same-history-cycle' } }));
  documentTarget.dispatchEvent(new CustomEvent('aio:historyLoaded', { detail: { loadedAt: 'same-history-cycle', source: 'history.json' } }));
  if (historyCalls !== 1) fail(`compatibility event adapter: mirrored history event was delivered ${historyCalls} times`);
  documentTarget.dispatchEvent(new CustomEvent('aio:refresh:done', { detail: { type: 'done', generatedAt: 'second-cycle' } }));
  windowTarget.dispatchEvent(new CustomEvent('aio:refresh:done', { detail: { generatedAt: 'second-cycle', type: 'done' } }));
  if (calls !== 2) fail(`compatibility event adapter: document/window reverse order was delivered ${calls} times`);
  windowTarget.dispatchEvent(new CustomEvent('aio:refresh:done', { detail: { type: 'done', generatedAt: 'same-target-repeat' } }));
  windowTarget.dispatchEvent(new CustomEvent('aio:refresh:done', { detail: { type: 'done', generatedAt: 'same-target-repeat' } }));
  if (calls !== 4) fail(`compatibility event adapter: same-target events were incorrectly deduplicated (${calls})`);
  // Document original → window mirror → document update (same detail, inside the window) delivers twice.
  documentTarget.dispatchEvent(new CustomEvent('aio:refresh:done', { detail: { type: 'done', generatedAt: 'p1408' } }));
  windowTarget.dispatchEvent(new CustomEvent('aio:refresh:done', { detail: { type: 'done', generatedAt: 'p1408' } }));
  documentTarget.dispatchEvent(new CustomEvent('aio:refresh:done', { detail: { type: 'done', generatedAt: 'p1408' } }));
  if (calls !== 6) fail(`P1408 a suppressed mirror must not swallow the next genuine update (${calls})`);
  windowTarget.dispatchEvent(new CustomEvent('aio:refresh:done', { detail: { type: 'done', payload: { revision: 'one' } } }));
  documentTarget.dispatchEvent(new CustomEvent('aio:refresh:done', { detail: { type: 'done', payload: { revision: 'two' } } }));
  if (calls !== 8) fail(`compatibility event adapter: distinct nested details were incorrectly deduplicated (${calls})`);
  now += 251;
  documentTarget.dispatchEvent(new CustomEvent('aio:refresh:done', { detail: { type: 'done', generatedAt: 'same-cycle' } }));
  if (calls !== 9) fail(`compatibility event adapter: expired dedupe record blocked a new event (${calls})`);
  stop();
  stopHistory();
  documentTarget.dispatchEvent(new CustomEvent('aio:refresh:done', { detail: { type: 'done', generatedAt: 'after-stop' } }));
  if (calls !== 9) fail('compatibility event adapter: disposed subscription still received events');
  adapter.dispose();

  const routeRoot = {
    location: { hash: '#theme-detail?knowledgeNode=theme-7' },
    AIO_ROUTE_REGISTRY: { canonical: { 'theme-detail': 'themes' } },
    _currentThemeId: 'theme-7'
  };
  if (resolveInitialRoute({ root: routeRoot }) !== 'themes' || routeRoot._aioOpenThemeDetailOnThemes !== 'theme-7') {
    fail('initial route: theme-detail was not canonicalized with the selected theme identity');
  }
  routeRoot._aioOpenThemeDetailOnThemes = 'theme-9';
  if (resolveInitialRoute({ root: routeRoot }) !== 'themes' || routeRoot._aioOpenThemeDetailOnThemes !== 'theme-9') {
    fail('initial route: existing pending theme identity was overwritten');
  }
  // Every US theme id survives each old address form (it used to open THEME_MAP[0] = 방산 for all of them), and a
  // retired Korean id (UAM·우주·양자) opens the plain list.
  const { loadThemeMaps } = await import('./build-scenario-state.mjs');
  const { usThemes } = loadThemeMaps();
  const moved = [];
  for (const { id } of usThemes) {
    for (const hash of [`#theme-detail/${id}`, `#theme-detail?theme=${id}`, `#theme-detail?id=${id}`]) {
      const root = { location: { hash }, THEME_MAP: usThemes, _currentThemeId: 'previous' };
      if (resolveInitialRoute({ root }) !== 'themes' || root._aioOpenThemeDetailOnThemes !== id) moved.push(`${hash} -> ${root._aioOpenThemeDetailOnThemes}`);
    }
  }
  for (const id of ['uam', 'space', 'quantum']) {
    const root = { location: { hash: `#theme-detail/${id}` }, THEME_MAP: usThemes, _currentThemeId: 'previous' };
    if (resolveInitialRoute({ root }) !== 'themes' || root._aioOpenThemeDetailOnThemes != null) moved.push(`#theme-detail/${id} -> ${root._aioOpenThemeDetailOnThemes} (want the list)`);
  }
  // A fresh load runs the classic showPage('theme-detail') first: it rewrites the address to #themes, saves the original
  // in _aioThemeDetailHash and pends the previous selection; the themes page then applies the saved address.
  const { applyLegacyThemeDetailAddress } = await import('../src/ui/navigation/theme-detail.js');
  for (const { id } of usThemes) for (const hash of [`#theme-detail/${id}`, `#theme-detail?theme=${id}`]) {
    const root = { location: { hash: '#themes' }, _aioThemeDetailHash: hash, _aioOpenThemeDetailOnThemes: 'previous', THEME_MAP: usThemes };
    applyLegacyThemeDetailAddress(root);
    if (root._aioOpenThemeDetailOnThemes !== id || '_aioThemeDetailHash' in root) moved.push(`classic ${hash} -> ${root._aioOpenThemeDetailOnThemes}`);
  }
  for (const id of ['uam', 'space', 'quantum']) {
    const root = { location: { hash: '#themes' }, _aioThemeDetailHash: `#theme-detail/${id}`, _aioOpenThemeDetailOnThemes: 'previous', THEME_MAP: usThemes };
    applyLegacyThemeDetailAddress(root);
    if (root._aioOpenThemeDetailOnThemes != null) moved.push(`classic #theme-detail/${id} -> ${root._aioOpenThemeDetailOnThemes} (want the list)`);
  }
  // fix-r1-theme: with 테마 already open no mount reads the address; the router's address reader must name the same id
  // (a pasted old link used to leave the list open with the address unchanged).
  const { parseRouteDeepLink } = await import('../src/app/router.js');
  const ids = usThemes.map((theme) => theme.id);
  for (const id of ids) for (const hash of [`#theme-detail/${id}`, `#theme-detail?theme=${id}`]) if (parseRouteDeepLink(hash, ids)?.themeId !== id) moved.push(`router ${hash}`);
  for (const id of ['uam', 'space', 'quantum']) if (parseRouteDeepLink(`#theme-detail/${id}`, ids)?.themeId !== null) moved.push(`router #theme-detail/${id} (want the list)`);
  if (usThemes.length < 15 || moved.length) fail(`v59.70 old #theme-detail addresses keep their theme id (${usThemes.length} themes): ${moved.slice(0, 4).join('; ')}`);
}

{
  const { createScreenerOrchestrator } = await load('src/data/orchestrators/screener.js');
  let published = false;
  const orchestrator = createScreenerOrchestrator({
    provider: { readCurrent: async () => { throw new DOMException('cancelled while yielding', 'AbortError'); } },
    commands: { setData: () => { published = true; } }
  });
  if (await orchestrator.sync() !== null || published) fail('screener cancellation: partial state published or abort escaped');
}
{
  // Frontend redesign 2026-10-19: a quotes-only tick whose provider read reuses every row object has the same ranking
  // input, so it neither re-ranks nor republishes; a changed row, a refresh or a new ranking context runs the full path.
  const { createScreenerOrchestrator } = await load('src/data/orchestrators/screener.js');
  const rowA = { sym: 'AAA', ret3m: 5 }, rowB = { sym: 'BBB', ret3m: 3 };
  let rows = [rowA, rowB];
  let weights = { momentum: 1 };
  let ranked = 0, published = 0;
  const orchestrator = createScreenerOrchestrator({
    provider: { readCurrent: async () => ({ revision: 'r1', rows }) },
    commands: { setData: () => { published += 1; } },
    ranker: ({ rows: input }) => { ranked += 1; return { available: true, rows: input.map((row, index) => ({ sym: row.sym, rank: index + 1, score: 50 })) }; },
    rankingContext: () => ({ weights, now: Date.parse('2026-10-19T00:00:00Z') }),
    yieldImpl: async () => {}
  });
  await orchestrator.sync({ refresh: true });
  const first = [ranked, published];
  const reused = await orchestrator.sync({ refresh: false, quotesOnly: true });
  if (reused !== null || ranked !== first[0] || published !== first[1]) fail('screener derivation: an unchanged quotes-only tick re-ranked or republished');
  rows = [rowA, { ...rowB, price: 10 }];
  await orchestrator.sync({ refresh: false, quotesOnly: true });
  if (ranked !== first[0] + 1 || published !== first[1] + 1) fail('screener derivation: a changed row did not re-rank');
  weights = { momentum: 0.5, value: 0.5 };
  await orchestrator.sync({ refresh: false, quotesOnly: true });
  if (ranked !== first[0] + 2) fail('screener derivation: a new ranking context did not re-rank');
  await orchestrator.sync({ refresh: true });
  if (ranked !== first[0] + 3) fail('screener derivation: an artifact refresh did not re-rank');
}

// ── shared knowledge capability loader ────────────────────────────────────────────────────────
{
  const state = { first: null, firstError: false, second: null, secondError: false };
  const dataset = {};
  let releaseFirst;
  let firstCalls = 0;
  let secondSucceeds = false;
  const firstReady = new Promise((resolve) => { releaseFirst = resolve; });
  const loader = createKnowledgeCapabilityBatchLoader({
    fetchFn: async () => null,
    state,
    dataset,
    datasetMap: { first: 'firstState', second: 'secondState' },
    validators: { second: (value) => value?.valid === true },
    loadCapabilities: async (_fetchFn, definitions) => {
      const results = {};
      for (const definition of definitions) {
        if (definition.key === 'first') {
          firstCalls += 1;
          await firstReady;
          results.first = { status: 'connected', value: { id: 'first' } };
        } else {
          const value = { valid: secondSucceeds };
          results.second = definition.validate?.(value)
            ? { status: 'connected', value }
            : { status: 'fallback', value: null };
        }
      }
      return results;
    }
  });
  const firstLoad = loader.load([{ key: 'first', url: '/first.json' }]);
  const duplicateLoad = loader.load([{ key: 'first', url: '/first.json' }]);
  releaseFirst();
  if (!await firstLoad || await duplicateLoad !== false || firstCalls !== 1 || state.first?.id !== 'first' || dataset.firstState !== 'connected') {
    fail('knowledge capability loader: overlapping group loads were not deduplicated');
  }
  if (!await loader.load([{ key: 'second', url: '/second.json' }]) || !state.secondError || dataset.secondState !== 'fallback') {
    fail('knowledge capability loader: partial failure state was not applied');
  }
  secondSucceeds = true;
  if (!await loader.load([{ key: 'second', url: '/second.json' }]) || state.secondError || state.second?.valid !== true || dataset.secondState !== 'connected') {
    fail('knowledge capability loader: failed capability could not be retried');
  }

  const disposedState = { late: null, lateError: false };
  let active = true;
  let releaseLate;
  const lateReady = new Promise((resolve) => { releaseLate = resolve; });
  const disposedLoader = createKnowledgeCapabilityBatchLoader({
    fetchFn: async () => null,
    state: disposedState,
    isActive: () => active,
    loadCapabilities: async () => { await lateReady; return { late: { status: 'connected', value: 1 } }; }
  });
  const lateLoad = disposedLoader.load([{ key: 'late', url: '/late.json' }]);
  active = false;
  releaseLate();
  if (await lateLoad !== false || disposedState.late !== null || disposedLoader.isLoading('late')) {
    fail('knowledge capability loader: disposed page accepted a late result or retained pending state');
  }
}

// Repeated canonical reads reuse a defensive frozen copy; new store
// references refresh it, while non-canonical/time-dependent reads stay fresh.
{
  let native = { rows: [{ symbol: 'AAA', value: 1 }] };
  let observation = 1;
  const root = {};
  exposeArchitecture(root, { getScreenerState: () => native, getRuntimeObservationCatalog: () => ({ value: observation }) }, { immutableState: true });
  const first = root.AIO_ARCH.getScreenerState();
  if (first === native || first.rows === native.rows || !Object.isFrozen(first.rows[0])) fail('facade cache: snapshot isolation lost');
  if (root.AIO_ARCH.getScreenerState() !== first) fail('facade cache: unchanged native state recloned');
  try { first.rows[0].value = 99; } catch (_) {}
  if (native.rows[0].value !== 1) fail('facade cache: consumer mutated native input');
  native = { rows: [{ symbol: 'BBB', value: 2 }] };
  const second = root.AIO_ARCH.getScreenerState();
  if (second === first || second.rows[0].value !== 2 || first.rows[0].value !== 1) fail('facade cache: replacement or old snapshot changed');
  root.AIO_ARCH.getRuntimeObservationCatalog(); observation++;
  if (root.AIO_ARCH.getRuntimeObservationCatalog().value !== 2) fail('facade cache: temporal observation cached');
  const legacyRoot = {};
  exposeArchitecture(legacyRoot, { getState: () => native });
  legacyRoot.AIO_ARCH.getState(); native.rows[0].value = 3;
  if (legacyRoot.AIO_ARCH.getState().rows[0].value !== 3) fail('facade cache: non-canonical mutable input cached');
}

// A dot-path state read snapshots only the selected branch. It stays frozen and isolated, is
// reused while that branch's reference is unchanged (even when unrelated slices change), refreshes when
// the branch is replaced, and never disturbs the full-state snapshot cache.
{
  const score = { total: 61, parts: [1, 2] };
  let state = { analysis: { tradingScore: score, signal: { presentation: { description: 'close basis' } } }, screener: { rows: [{ v: 1 }] } };
  const root = {};
  exposeArchitecture(root, { getState: () => state }, { immutableState: true });
  const fullBefore = root.AIO_ARCH.getState();
  const a = root.AIO_ARCH.getState('analysis.tradingScore');
  if (a === score || !Object.isFrozen(a) || !Object.isFrozen(a.parts) || a.total !== 61) fail('P1755 facade path read: snapshot isolation lost');
  try { a.parts[0] = 9; } catch (_) {}
  if (score.parts[0] !== 1) fail('P1755 facade path read: consumer mutated native branch');
  state = { ...state, screener: { rows: [{ v: 2 }] } };
  if (root.AIO_ARCH.getState('analysis.tradingScore') !== a) fail('P1755 facade path read: unrelated slice change recloned the branch');
  if (root.AIO_ARCH.getState('analysis.signal.presentation.description') !== 'close basis') fail('P1755 facade path read: primitive leaf not returned');
  if (root.AIO_ARCH.getState('analysis.missing.deeper') !== undefined) fail('P1755 facade path read: missing branch did not read as undefined');
  const fullAfter = root.AIO_ARCH.getState();
  if (fullAfter === fullBefore || fullAfter.screener.rows[0].v !== 2) fail('P1755 facade path read: full-state snapshot cache disturbed');
  state = { ...state, analysis: { ...state.analysis, tradingScore: { total: 62, parts: [] } } };
  const b = root.AIO_ARCH.getState('analysis.tradingScore');
  if (b === a || b.total !== 62 || a.total !== 61) fail('P1755 facade path read: replaced branch not refreshed');
  const plainRoot = {};
  exposeArchitecture(plainRoot, { getState: () => state });
  const plain = plainRoot.AIO_ARCH.getState('analysis.tradingScore');
  if (plain.total !== 62 || !Object.isFrozen(plain) || plain === state.analysis.tradingScore) fail('P1755 facade path read: non-canonical path read not snapshotted');
}

// Unrelated writes must not rebuild a mounted page; every dependency and
// disposal still has to work, including a single action replacing two slices.
{
  const { subscribeToSlices } = await load('src/state/memoize.js');
  const store = createStore({ initialState: { news: {}, entity: {}, portfolio: {} }, reducer: (state, action) => ({ ...state, ...action.payload }) });
  let calls = 0;
  const stop = subscribeToSlices(store, ['entity', 'portfolio'], () => calls++);
  store.dispatch({ type: 'news', payload: { news: {} } });
  if (calls !== 0) fail('slice subscription: unrelated update rendered');
  store.dispatch({ type: 'entity', payload: { entity: {} } });
  store.dispatch({ type: 'portfolio', payload: { portfolio: {} } });
  store.dispatch({ type: 'both', payload: { entity: {}, portfolio: {} } });
  if (calls !== 3) fail('slice subscription: dependency update missed or duplicated');
  store.dispatch({ type: 'same', payload: { entity: store.getState().entity } });
  if (calls !== 3) fail('slice subscription: identical reference rendered');
  stop();
  store.dispatch({ type: 'disposed', payload: { entity: {} } });
  if (calls !== 3) fail('slice subscription: rendered after disposal');
}

// ── store.js ─────────────────────────────────────────────────────────────────────────────────
{
  const reducer = (state, action) => action.type === 'inc' ? { count: state.count + 1 } : state;
  const store = createStore({ initialState: { count: 0 }, reducer });
  if (store.getState().count !== 0) fail('store: initial state not applied');
  let seen = [];
  const unsubscribe = store.subscribe((state, action) => seen.push([state.count, action.type]));
  store.dispatch({ type: 'inc' });
  store.dispatch({ type: 'inc' });
  if (store.getState().count !== 2) fail('store: dispatch did not accumulate through reducer');
  if (seen.length !== 2 || seen[1][0] !== 2 || seen[1][1] !== 'inc') fail('store: subscriber was not notified with post-dispatch state and the triggering action');
  unsubscribe();
  store.dispatch({ type: 'inc' });
  if (seen.length !== 2) fail('store: unsubscribe did not stop further notifications');
  let threw = false;
  try { store.dispatch({ type: 123 }); } catch (_) { threw = true; }
  if (!threw) fail('store: dispatch accepted an action with a non-string type');
  threw = false;
  try { store.dispatch(null); } catch (_) { threw = true; }
  if (!threw) fail('store: dispatch accepted a null action');
  const throwingStore = createStore({ initialState: {}, reducer: () => undefined });
  threw = false;
  try { throwingStore.dispatch({ type: 'x' }); } catch (_) { threw = true; }
  if (!threw) fail('store: dispatch did not reject a reducer that returned undefined');
  threw = false;
  try { store.subscribe('not-a-function'); } catch (_) { threw = true; }
  if (!threw) fail('store: subscribe accepted a non-function listener');

  const mutableChild = { value: 1 };
  const preFrozenOuter = Object.freeze({ mutableChild });
  const devStore = createStore({ initialState: preFrozenOuter, reducer: state => state, devMode: true });
  if (!Object.isFrozen(devStore.getState().mutableChild)) fail('store: devMode skipped a mutable child inside a pre-frozen outer object');
  try { devStore.getState().mutableChild.value = 2; } catch (_) {}
  if (mutableChild.value !== 1) fail('store: devMode allowed nested mutation through a pre-frozen outer object');

  const listenerStore = createStore({ initialState: { count: 0 }, reducer });
  const listenerOrder = [];
  listenerStore.subscribe(() => { listenerOrder.push('throws'); throw new Error('fixture-listener-failure'); });
  listenerStore.subscribe(() => listenerOrder.push('continues'));
  let listenerFailure = null;
  try { listenerStore.dispatch({ type: 'inc' }); } catch (error) { listenerFailure = error; }
  if (!(listenerFailure instanceof AggregateError) || listenerFailure.message !== 'STORE_LISTENER_FAILED') fail('store: listener errors were not reported after notification');
  if (listenerOrder.join(',') !== 'throws,continues' || listenerStore.getState().count !== 1) fail('store: one failing listener blocked later notifications or state commit');
}

// ── domain/screener/factor-weights.js ─────────────────────────────────────────────────────────
{
  const { deriveFactorWeights } = await load('src/domain/screener/factor-weights.js');
  const neutral = deriveFactorWeights();
  if (neutral.weights.momentum !== 0.2 || neutral.weights.lowvol !== 0.2 || neutral.weights.value !== 0.2 || neutral.weights.quality !== 0.2 || neutral.weights.trend + neutral.weights.kalman !== 0.2 || neutral.regimeLabel !== '중립 → 균형 가중' || neutral.adaptiveApplied) fail(`factor-weights: neutral drifted, got ${JSON.stringify(neutral)}`);
  const defensive = deriveFactorWeights({ marketState: { riskScore: 65 } });
  if (JSON.stringify(defensive.weights) !== JSON.stringify(neutral.weights) || defensive.proposedWeights.lowvol <= neutral.weights.lowvol || defensive.proposedWeights.momentum >= neutral.weights.momentum || !defensive.regimeLabel.includes('미검증 후보') || defensive.adaptiveApplied) fail(`factor-weights: unvalidated risk-off proposal changed production weights or lost diagnostics, got ${JSON.stringify(defensive)}`);
  const promoted = deriveFactorWeights({ marketState: { riskScore: 65 }, promotion: { status: 'PROMOTED', liveBacktestParity: true, reviewApproved: true } });
  if (!promoted.adaptiveApplied || promoted.weights.lowvol <= neutral.weights.lowvol || promoted.source !== 'reviewed-adaptive-promotion') fail(`factor-weights: explicitly reviewed promotion did not activate the proposal, got ${JSON.stringify(promoted)}`);
  const profile = deriveFactorWeights({ profile: { label: '테스트', desc: '직접 가중', weights: { momentum: 2, trend: 1 } } });
  if (Math.abs(profile.weights.momentum - (2 / 3)) > 1e-12 || profile.weights.trend !== (1 / 3) || !profile.regimeLabel.includes('테스트')) fail(`factor-weights: profile normalization drifted, got ${JSON.stringify(profile)}`);
}

// ── lifecycle.js (createResourceBag) ────────────────────────────────────────────────────────
// Failure must not poison caches, requests or regime inputs.
{
  const { createSelector } = await load('src/state/memoize.js');
  let throwing = false, calls = 0;
  const select = createSelector([value => value], value => { calls++; if (throwing) throw new Error('fixture'); return value * 2; });
  select(2); throwing = true;
  try { select(3); } catch (_) {}
  throwing = false;
  if (select(3) !== 6 || calls !== 3) fail('selector: failed compute poisoned the last successful input/result pair');
  const { deriveFactorWeights } = await load('src/domain/screener/factor-weights.js');
  const ko = deriveFactorWeights({ marketState: { riskScore: NaN, fgZone: '공포' } });
  const en = deriveFactorWeights({ marketState: { fgZone: 'extreme fear' } });
  if (JSON.stringify(ko.proposedWeights) !== JSON.stringify(en.proposedWeights) || ko.proposedWeights.lowvol !== 0.3 || ko.weights.lowvol !== 0.2) fail('factor-weights: equivalent Korean/English regime proposals diverged or bypassed promotion');
  for (const weights of [{ momentum: NaN }, { momentum: -1 }, { momentum: 0 }, { constructor: 1 }, { momentum: '1' }]) {
    let rejected = false;
    try { deriveFactorWeights({ profile: { weights } }); } catch (_) { rejected = true; }
    if (!rejected) fail('factor-weights: invalid profile was accepted');
  }
  const { createHttpClient } = await load('src/platform/http.js');
  let requestCount = 0, received;
  const client = createHttpClient({ fetchImpl: async (_, init) => { requestCount++; received = new Headers(init.headers); return { ok: true, status: 200, json: async () => ({ value: 1 }) }; } });
  for (const headers of [new Headers({ 'x-test': 'kept' }), [['x-test', 'kept']], { 'x-test': 'kept' }]) {
    if (!(await client.requestJson('fixture', { headers })).ok || received.get('x-test') !== 'kept') fail('http: header input lost');
  }
  const controller = new AbortController(); controller.abort();
  if ((await client.requestJson('fixture', { signal: controller.signal })).error !== 'HTTP_ABORTED' || requestCount !== 3) fail('http: pre-aborted request invoked transport');
  // v60.51 (check-fixtures): the deadline and stall cases run on a virtual clock. On the wall clock their 5–110 ms
  // margins were cut by event-loop delay under load (12+ parallel processes failed "a starved body beside a moving one
  // must not be cut" and "a moving body must finish past the request deadline"), which the clock-shift sweep read as a
  // date-dependent verdict on Wed 01:00Z and the NYSE holiday. http.js reads global setTimeout and Date.now at call time,
  // so the case swaps both for a timer queue that advances only when every pending promise has settled.
  const virtualTime = async (body) => {
    const real = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, now: Date.now };
    const settle = () => new Promise((resolve) => setImmediate(resolve));
    let now = real.now(), nextId = 0, done = false;
    const timers = new Map();
    globalThis.setTimeout = (task, delay = 0, ...args) => { const id = ++nextId; timers.set(id, { at: now + Math.max(0, Number(delay) || 0), id, task, args }); return id; };
    globalThis.clearTimeout = (id) => { timers.delete(id); };
    Date.now = () => now;
    try {
      const result = Promise.resolve().then(body).finally(() => { done = true; });
      for (let step = 0; !done && step < 10000; step += 1) {
        for (let i = 0; i < 5; i += 1) await settle();
        if (done) break;
        const next = [...timers.values()].sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (!next) continue;
        timers.delete(next.id);
        now = Math.max(now, next.at);
        next.task(...next.args);
      }
      return await result;
    } finally {
      globalThis.setTimeout = real.setTimeout; globalThis.clearTimeout = real.clearTimeout; Date.now = real.now;
    }
  };
  let complete;
  const [timed, lateTimeout] = await virtualTime(async () => {
    const timeout = createHttpClient({ defaultTimeoutMs: 5, fetchImpl: () => new Promise(resolve => { complete = resolve; }) }).requestJson('fixture');
    const first = await Promise.race([timeout, new Promise(resolve => setTimeout(() => resolve(null), 150))]);
    complete({ ok: true, status: 200, json: async () => ({}) });
    return [first, await timeout];
  });
  if (timed?.error !== 'HTTP_TIMEOUT' || lateTimeout.ok) fail('http: ignored abort published late success or never settled');
  const bodyTimeout = await virtualTime(() => createHttpClient({ defaultTimeoutMs: 5, fetchImpl: async () => ({ ok: true, status: 200, json: () => new Promise(() => {}) }) }).requestJson('fixture'));
  if (bodyTimeout.error !== 'HTTP_TIMEOUT') fail('http: deadline excludes JSON body wait');
  // On slow 3G a 397 KB body outlived the 8 s deadline and restarted forever. A streamed body that keeps
  // moving finishes past the request deadline; one that stops for bodyStallMs is still cut.
  const drip = (parts, gapMs) => new Response(new ReadableStream({ async start(c) { for (const part of parts) { await new Promise((r) => setTimeout(r, gapMs)); if (part == null) return; c.enqueue(new TextEncoder().encode(part)); } c.close(); } }));
  const moving = await virtualTime(() => createHttpClient({ defaultTimeoutMs: 30, bodyStallMs: 60, fetchImpl: async () => drip(['{"rows":', '[1,', '2,', '3]', '}'], 20) }).requestJson('fixture'));
  if (!moving.ok || moving.data?.rows?.length !== 3) fail(`P2072 http: a moving body must finish past the request deadline (${moving.error})`);
  const stalled = await virtualTime(() => createHttpClient({ defaultTimeoutMs: 30, bodyStallMs: 60, fetchImpl: async () => drip(['{"rows":', null], 10) }).requestJson('fixture'));
  if (stalled.ok || stalled.error !== 'HTTP_TIMEOUT') fail(`P2072 http: a stalled body must time out (${stalled.error})`);
  // A body starved by a busy link (its first byte after bodyStallMs while another body keeps moving) is not cut.
  const [big, starved] = await virtualTime(() => {
    const busyClient = createHttpClient({ defaultTimeoutMs: 30, bodyStallMs: 60, fetchImpl: async (url) => url === 'big' ? drip(['{"n":', '1', ',"m":', '2', ',"k":', '3}'], 25) : drip(['{"ok":1}'], 110) });
    return Promise.all([busyClient.requestJson('big'), busyClient.requestJson('small')]);
  });
  if (!big.ok || !starved.ok || starved.data?.ok !== 1) fail(`P2072 http: a starved body beside a moving one must not be cut (${starved.error})`);
  // A 503 with an HTML body keeps its status; a 200 with an unparseable body is a parse failure.
  const htmlError = await createHttpClient({ fetchImpl: async () => ({ ok: false, status: 503, json: async () => { throw new SyntaxError('Unexpected token <'); } }) }).requestJson('fixture');
  const badBody = await createHttpClient({ fetchImpl: async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('bad'); } }) }).requestJson('fixture');
  if (htmlError.status !== 503 || htmlError.error !== 'HTTP_503' || badBody.ok || badBody.status !== 200 || badBody.error !== 'HTTP_PARSE_FAILED') fail(`P1408 http status lost: ${JSON.stringify([htmlError.status, htmlError.error, badBody.error])}`);
  // P1409's return-contract fixture went with src/domain/screener/return-contract.js (no product caller).
  // mixed-currency risk weights are valued in one base currency or held.
  const { assembleRiskEstimateInput } = await load('src/ui/panels/portfolio-risk-input.js');
  const riskDates = ['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24', '2026-09-25', '2026-09-28', '2026-09-29'];
  const riskHist = (base) => Object.fromEntries(riskDates.map((d, i) => [d, base * (1 + 0.01 * Math.sin(i))]));
  const riskEv = (value) => ({ allowedUse: true, value, ts: Date.parse('2026-09-30T00:00:00Z') });
  const riskBase = { positions: [{ ticker: 'AAPL', qty: 1 }, { ticker: '005930.KS', qty: 1 }], priceEvidenceMap: { AAPL: riskEv(100), '005930.KS': riskEv(100000) }, historyMap: { AAPL: riskHist(100), '005930.KS': riskHist(100000) }, validTickers: ['AAPL', '005930.KS'], commonDates: riskDates, cashValue: 0, nowIso: '2026-09-30T00:00:00Z' };
  const unconverted = assembleRiskEstimateInput({ ...riskBase, declarations: { baseCurrency: 'USD' } });
  const converted = assembleRiskEstimateInput({ ...riskBase, declarations: { baseCurrency: 'USD' }, fxLegs: [{ from: 'USD', to: 'KRW', rate: 1400, observedAt: '2026-09-29T12:00:00Z' }] });
  if (unconverted.ok || unconverted.code !== 'currency-unconverted' || !converted.ok || Math.round(converted.snapshot.equityValue) !== 171) fail(`P1407 mixed-currency risk weights: ${unconverted.code} ${converted.snapshot?.equityValue}`);
  const { formatMoney } = await load('src/ui/pages/portfolio.js');
  if (formatMoney(100000, 'KRW') !== '₩100,000' || formatMoney(100, 'USD') !== '$100') fail('P1407 portfolio totals must carry their currency');
}

{
  const order = [];
  const bag = createResourceBag();
  bag.add(() => order.push('first'));
  bag.add(() => order.push('second'));
  bag.add(() => order.push('third'));
  if (bag.size() !== 3) fail('lifecycle: size() did not reflect 3 registered disposers');
  bag.dispose();
  if (order.join(',') !== 'third,second,first') fail(`lifecycle: disposers did not run in reverse registration order: ${order.join(',')}`);
  if (bag.size() !== 0) fail('lifecycle: size() did not reset to 0 after dispose');
  let secondDisposeThrew = false;
  try { bag.dispose(); } catch (_) { secondDisposeThrew = true; }
  if (secondDisposeThrew) fail('lifecycle: a second dispose() call must be a safe no-op, not throw');
  let calledImmediately = false;
  const postDisposeUnsubscribe = bag.add(() => { calledImmediately = true; });
  if (!calledImmediately) fail('lifecycle: adding a disposer after dispose() must invoke it immediately (resource must not be silently kept alive)');
  if (typeof postDisposeUnsubscribe !== 'function') fail('lifecycle: add() must always return a function, even post-dispose');
  const throwingBag = createResourceBag();
  throwingBag.add(() => { throw new Error('disposer boom'); });
  let disposeOfThrowingBagThrew = false;
  try { throwingBag.dispose(); } catch (_) { disposeOfThrowingBagThrew = true; }
  if (disposeOfThrowingBagThrew) fail('lifecycle: one disposer throwing must not stop dispose() or propagate (other resources must still be released)');
}

// ── lifecycle.js (createDeferredTaskQueue) ───────────────────────────────────────────────────
{
  let nextId = 0;
  const pending = new Map();
  const queue = createDeferredTaskQueue({
    setTimeoutImpl: (task, delay) => {
      const id = ++nextId;
      pending.set(id, { task, delay });
      return id;
    },
    clearTimeoutImpl: (id) => pending.delete(id)
  });
  let calls = 0;
  queue.defer(() => { calls++; }, 2300);
  queue.defer(() => { calls++; }, 0);
  if (queue.size() !== 2 || pending.size !== 2) fail('lifecycle: deferred queue did not retain both pending tasks');
  queue.stop();
  if (!queue.stopped || queue.size() !== 0 || pending.size !== 0) fail('lifecycle: stop() did not cancel and release pending tasks');
  if (queue.defer(() => { calls++; }, 0) !== null) fail('lifecycle: stopped queue accepted new work');
  if (calls !== 0) fail('lifecycle: stopped queue executed a cancelled task');
  queue.stop();
}

// ── lifecycle.js (coalesceMicrotask) ─────────────────────────────────────────────────────────
{
  const pending = [];
  const calls = [];
  let active = true;
  const coalesced = coalesceMicrotask((value) => calls.push(value), {
    isActive: () => active,
    queueMicrotaskImpl: (task) => pending.push(task)
  });
  coalesced('first');
  coalesced('latest');
  if (pending.length !== 1 || calls.length !== 0) fail('lifecycle: same-tick calls were not coalesced');
  pending.shift()();
  if (calls.join(',') !== 'latest') fail('lifecycle: coalescer did not keep the trailing arguments');
  coalesced('after-stop');
  active = false;
  pending.shift()();
  if (calls.length !== 1) fail('lifecycle: inactive coalescer published after stop');
}

// ── lifecycle.js (route-owned chart registry) ────────────────────────────────────────────────
{
  const canvas = { style: { maxHeight: '' }, dataset: {} };
  let firstDestroyed = 0;
  let secondDestroyed = 0;
  const registry = createChartRegistry({ maxCanvasHeight: 320 });
  registry.set('trend', { chart: { destroy: () => { firstDestroyed += 1; } }, canvas });
  if (registry.size() !== 1 || canvas.style.maxHeight !== '320px' || canvas.dataset.aioChartRegistry !== 'trend') fail('chart-registry: first chart was not registered and bounded');
  registry.set('trend', { chart: { destroy: () => { secondDestroyed += 1; } }, canvas });
  if (firstDestroyed !== 1 || registry.size() !== 1) fail('chart-registry: replacing a chart did not destroy the previous instance exactly once');
  registry.dispose();
  if (secondDestroyed !== 1 || registry.size() !== 0 || canvas.style.maxHeight !== '' || canvas.dataset.aioChartRegistry) fail('chart-registry: dispose did not destroy, clear, and restore the canvas ownership marker');
}

// ── W00/P1143: typed navigation — DOM elements never become entity ids ─────
// A sidebar click passes a DOM node via data-pass-el; the typed command must
// reject it to null instead of mounting a scope keyed by "[OBJECT HTMLDIVELEMENT]".
{
  const { createLifecycleRouter, createRouteRegistry, normalizeNavigationCommand, parseRouteDeepLink } = await load('src/app/router.js');
  const pathLink = parseRouteDeepLink('#ticker/nvda');
  if (pathLink?.routeId !== 'ticker' || pathLink.entityId !== 'NVDA' || parseRouteDeepLink('#ticker?sym=AAPL')?.entityId !== 'AAPL' || parseRouteDeepLink('#ticker/<x>')?.entityId !== null) fail(`v57.54 a path-style #ticker/NVDA link opens that company (it was a blank page), got ${JSON.stringify(pathLink)}`);
  if (normalizeNavigationCommand({ routeId: 'ticker', args: [{}] })?.entityId !== null) fail('W00/P1143 navigation: a DOM-like arg became an entity id');
  if (normalizeNavigationCommand({ routeId: 'ticker', entityId: 'aapl' })?.entityId !== 'AAPL') fail('W00/P1143 navigation: explicit string identity was not normalized');
  if (normalizeNavigationCommand({ routeId: 'theme-detail' })?.routeId !== 'themes') fail('W00/P1143 navigation: theme-detail was not canonicalized to themes');
  if (normalizeNavigationCommand({ routeId: 'not-a-real-route' }) !== null) fail('W00/P1143 navigation: unknown route was accepted');
  const mounts = [];
  const registry = createRouteRegistry({ modules: { fundamental: { route: 'fundamental', mount: ({ scope }) => { mounts.push(scope); return () => {}; } } } });
  const target = new EventTarget();
  const router = createLifecycleRouter({ root: target, registry, context: {} });
  const handle = router.start();
  handle.transition('fundamental', { source: 'architecture-navigation', entityId: null });
  target.dispatchEvent(new CustomEvent('aio:pageShown', { detail: { pageId: 'fundamental', args: [target] } }));
  if (mounts.length !== 1 || mounts[0]?.entityId !== null) fail(`W00/P1143 navigation: one click must commit one scope without DOM identity, got mounts=${mounts.length}, entityId=${mounts[0]?.entityId}`);
  handle.dispose();
}

// ── W00/P1143: one click = one commit; a scalar pageShown detail is not an entity ──
// The pre-fix path transitioned twice per click (aio:pageShown replay + facade call),
// gave the scalar page id entityId='FUNDAMENTAL', and left store.route on the previous
// route. This fixture binds the real order: legacy showPage fires aio:pageShown, then
// the typed facade commits, and only aio:navigationCommitted reports the result.
{
  const { createLifecycleRouter, createRouteRegistry } = await load('src/app/router.js');
  const buildRegistry = (mounts) => createRouteRegistry({ modules: {
    home: { route: 'home', mount: () => { mounts.push('home'); return () => {}; } },
    fundamental: { route: 'fundamental', mount: ({ scope }) => { mounts.push(`fundamental:${scope.entityId}`); return () => {}; } }
  } });

  // Event-only mode (hosts without a writable showPage global): the scalar detail is the
  // page id, so no scope may be keyed by it.
  {
    const mounts = [];
    const target = new EventTarget();
    const router = createLifecycleRouter({ root: target, registry: buildRegistry(mounts), context: {} });
    router.start();
    target.dispatchEvent(new CustomEvent('aio:pageShown', { detail: 'fundamental' }));
    if (router.active() !== 'fundamental') fail('W00/P1143 navigation: event-mode pageShown did not commit the route');
    if (router.activeScope()?.entityId !== null) fail(`W00/P1143 navigation: scalar pageShown detail became entity id ${router.activeScope()?.entityId}`);
    if (mounts.join(',') !== 'fundamental:null') fail(`W00/P1143 navigation: event-mode scalar detail mounted unexpected scopes: ${mounts.join(',')}`);
    router.dispose();
  }

  // Facade-authority mode: a single click must produce exactly one mount and one commit.
  {
    const mounts = [];
    const committed = [];
    const target = new EventTarget();
    const router = createLifecycleRouter({ root: target, registry: buildRegistry(mounts), context: {} });
    target.addEventListener('aio:navigationCommitted', (event) => committed.push(event.detail));
    const handle = router.start();
    handle.transition('home', { source: 'initial-load' });
    handle.claimNavigationAuthority();
    const click = (pageId, ...args) => {
      target.dispatchEvent(new CustomEvent('aio:pageShown', { detail: pageId }));
      const explicitEntity = args.find((arg) => typeof arg === 'string' && arg.trim()) || null;
      handle.transition(pageId, { source: 'architecture-navigation', entityId: explicitEntity });
    };
    click('fundamental', target);
    const expected = mounts.filter((entry) => entry.startsWith('fundamental'));
    if (expected.length !== 1) fail(`W00/P1143 navigation: one click mounted ${expected.length} scopes (${mounts.join(',')})`);
    if (router.active() !== 'fundamental') fail('W00/P1143 navigation: facade click did not commit the route');
    if (router.activeScope()?.entityId !== null) fail('W00/P1143 navigation: a DOM nav element became the scope entity id');
    const last = committed[committed.length - 1];
    if (last?.routeId !== 'fundamental' || last?.mountId !== 2 || last?.source !== 'architecture-navigation') fail(`W00/P1143 navigation: commit result did not report the single committed route: ${JSON.stringify(last)}`);
    handle.dispose();
  }
}

// ── router.js ────────────────────────────────────────────────────────────────────────────────
{
  const mountLog = [];
  const disposeLog = [];
  const scopeLog = [];
  const makePage = (route) => ({
    route,
    mount: ({ scope }) => { scopeLog.push(scope); mountLog.push(route); return () => disposeLog.push(route); }
  });
  const registry = createRouteRegistry({ modules: { home: makePage('home'), signal: makePage('signal'), ticker: makePage('ticker') } });
  if (typeof registry.home?.mount !== 'function') fail('router: createRouteRegistry did not wire the provided home module');
  if (typeof registry.guide?.mount !== 'function') fail('router: createRouteRegistry did not fall back to a default page for an unprovided registered route id');
  const target = new EventTarget();
  const router = createLifecycleRouter({ root: target, registry, context: {} });
  const started = router.start();
  if (router.start() !== started) fail('router: repeated start must return the existing handle without adding another pageShown listener');
  target.dispatchEvent(new CustomEvent('aio:pageShown', { detail: 'home' }));
  if (started.active() !== 'home' || mountLog.join(',') !== 'home') fail('router: pageShown event did not transition into the home route');
  if (scopeLog[0]?.sliceId !== 'vs01-home-signal' || !scopeLog[0]?.requiredData.includes('quotes')) fail('router: home scope did not expose its vertical slice contract');
  target.dispatchEvent(new CustomEvent('aio:pageShown', { detail: 'home' }));
  if (mountLog.join(',') !== 'home') fail('router: transitioning to the already-active route must be a no-op, not remount');
  target.dispatchEvent(new CustomEvent('aio:pageShown', { detail: 'signal' }));
  if (started.active() !== 'signal' || disposeLog.join(',') !== 'home' || mountLog.join(',') !== 'home,signal') fail('router: transitioning away must dispose the previous route before mounting the next');
  const signalScope = scopeLog[1];
  if (!signalScope || signalScope.mountId !== 2 || signalScope.routeId !== 'signal' || signalScope.isCurrent() !== true) fail('router: active route scope did not expose route identity/currentness');
  target.dispatchEvent(new CustomEvent('aio:pageShown', { detail: { pageId: 'ticker', args: ['nvda'] } }));
  const firstTickerScope = scopeLog[2];
  if (firstTickerScope?.entityId !== 'NVDA' || !signalScope.signal?.aborted || signalScope.isCurrent()) fail('router: route transition did not abort and invalidate the previous scope or normalize entity identity');
  target.dispatchEvent(new CustomEvent('aio:pageShown', { detail: { pageId: 'ticker', args: ['msft'] } }));
  const secondTickerScope = scopeLog[3];
  if (secondTickerScope?.entityId !== 'MSFT' || secondTickerScope?.sliceId !== 'vs02-ticker' || !firstTickerScope.signal?.aborted || firstTickerScope.isCurrent() || mountLog.join(',') !== 'home,signal,ticker,ticker') fail('router: ticker/entity scope did not remount for a changed entity');
  target.dispatchEvent(new CustomEvent('aio:pageShown', { detail: { pageId: 'ticker', args: ['msft'] } }));
  if (scopeLog.length !== 4) fail('router: identical route/entity transition must remain a no-op');
  target.dispatchEvent(new CustomEvent('aio:pageShown', { detail: 'not-a-real-route' }));
  if (started.active() !== 'ticker') fail('router: an unknown route id must not change the active route');
  started.dispose();
  if (disposeLog.join(',') !== 'home,signal,ticker,ticker') fail('router: router.dispose() must dispose the currently active route');
  if (started.active() !== null) fail('router: active() must be null after dispose()');
  if (started.transition('home') !== false || mountLog.join(',') !== 'home,signal,ticker,ticker') fail('router: disposed router accepted a late transition');
  let restartThrew = false;
  try { router.start(); } catch (_) { restartThrew = true; }
  if (!restartThrew) fail('router: disposed router restarted and could republish route state');
  let missingRootThrew = false;
  try { createLifecycleRouter({ root: null, registry }); } catch (_) { missingRootThrew = true; }
  if (!missingRootThrew) fail('router: createLifecycleRouter accepted a root with no addEventListener');
}

// ── E0/P1278: a same-route re-commit carries the committed view state ───────────────────────
// The old branch returned after the marker restore and silently dropped the payload, so a
// view change on the same route/entity (tab, filter, anchor intent) was invisible to the
// store and to every consumer of the commit result. The re-commit must move the committed
// view state and publish it — without remounting and without noise when nothing changed.
{
  const { createLifecycleRouter, createRouteRegistry } = await load('src/app/router.js');
  const mounts = [];
  const committed = [];
  const target = new EventTarget();
  const registry = createRouteRegistry({ modules: { breadth: { route: 'breadth', mount: () => { mounts.push('breadth'); return () => {}; } } } });
  const router = createLifecycleRouter({ root: target, registry, context: {} });
  target.addEventListener('aio:navigationCommitted', (event) => committed.push(event.detail));
  router.start();
  router.transition('breadth', { source: 'initial-load' });
  if (router.activeViewState() !== null) fail('P1278 router: a commit without a view state published one');
  if (committed[0]?.viewState !== null || committed[0]?.recommit !== false) fail(`P1278 router: the initial commit result lost its view-state field: ${JSON.stringify(committed[0])}`);
  router.transition('breadth', { source: 'architecture-navigation' });
  if (mounts.length !== 1 || committed.length !== 1) fail(`P1278 router: an unchanged same-route re-commit must stay a no-op, got mounts=${mounts.length}, commits=${committed.length}`);
  const viewA = Object.freeze({ tab: 'sma50' });
  if (router.transition('breadth', { source: 'architecture-navigation', viewState: viewA }) !== true) fail('P1278 router: a view-state re-commit was rejected');
  const recommit = committed[committed.length - 1];
  if (committed.length !== 2 || recommit?.recommit !== true || recommit?.viewState !== viewA || recommit?.mountId !== 1 || recommit?.routeId !== 'breadth') fail(`P1278 router: the view-state re-commit did not publish the same mount with its new view state: ${JSON.stringify(recommit)}`);
  if (router.activeViewState() !== viewA) fail('P1278 router: activeViewState() did not follow the re-commit');
  if (mounts.length !== 1) fail('P1278 router: a view-state re-commit remounted the route');
  router.transition('breadth', { source: 'architecture-navigation', viewState: viewA });
  if (committed.length !== 2) fail('P1278 router: re-committing the identical view state published duplicate commits');
  const viewB = Object.freeze({ tab: 'sma5' });
  router.transition('breadth', { source: 'architecture-navigation', viewState: viewB });
  if (router.activeViewState() !== viewB || committed.length !== 3) fail('P1278 router: a second view state on the same mount did not move the committed view identity');
  router.transition('home', { source: 'architecture-navigation' });
  if (router.activeViewState() !== null) fail('P1278 router: a real transition did not reset the committed view state');
  router.dispose();
  if (router.activeViewState() !== null) fail('P1278 router: dispose() kept a committed view state');
}

// ── E0/P1279: a failed commit must not leave the shell on an unmounted page ─────────────────
// The legacy side effect runs before the router commits, and the router clears its active
// state when a mount throws. Without a rollback the user saw a page whose router never
// committed it. The facade now re-commits the previous route through the same typed boundary
// and publishes aio:navigationFailed; the failure is never a split surface.
{
  const { createLifecycleRouter, createRouteRegistry } = await load('src/app/router.js');
  const { createLegacyFacade } = await load('src/legacy/compatibility-facade.js');
  const shown = [];
  const events = new EventTarget();
  const root = { document: events, showPage(pageId) { shown.push(pageId); return true; } };
  const registry = createRouteRegistry({ modules: {
    home: { route: 'home', mount: () => () => {} },
    macro: { route: 'macro', mount: () => { throw new Error('fixture-mount-failure'); } }
  } });
  const router = createLifecycleRouter({ root: events, registry, context: {} });
  router.start();
  router.transition('home', { source: 'initial-load' });
  const failed = [];
  events.addEventListener('aio:navigationFailed', (event) => failed.push(event.detail));
  const legacy = createLegacyFacade(root, events);
  const navigation = legacy.installNavigation(router);
  if (!navigation.installed) fail('P1279 facade: navigation facade did not install over the callable showPage');
  const result = root.showPage('macro');
  if (result !== false) fail('P1279 facade: a failed commit reported the legacy show result as success');
  if (shown.join(',') !== 'macro,home') fail(`P1279 facade: the shell was not rolled back to the committed route, shown=${shown.join(',')}`);
  if (router.active() !== 'home') fail(`P1279 facade: the router did not re-commit the previous route, active=${router.active()}`);
  if (failed.length !== 1 || failed[0]?.routeId !== 'macro' || failed[0]?.rolledBack !== true) fail(`P1279 facade: the failed commit was not observable: ${JSON.stringify(failed)}`);
  navigation.restore();
  router.dispose();
}

// ── evidence-store.js ────────────────────────────────────────────────────────────────────────
{
  const store = createEvidenceStore();
  if (store.get('fearGreed') !== null) fail('evidence-store: get() on an empty store must return null, not undefined/throw');
  const evidence = store.ingest({ metric: 'fearGreed', value: 40, unit: 'score', sourceKind: 'fixture', observedAt: '2026-07-19T00:00:00Z', fetchedAt: '2026-07-19T00:00:01Z', status: 'live' });
  if (store.get('fearGreed')?.evidenceId !== evidence.evidenceId) fail('evidence-store: ingest then get did not round-trip the same evidence');
  if (Object.keys(store.snapshot()).length !== 1) fail('evidence-store: snapshot() did not reflect the single ingested entry');
  const newer = store.ingest({ metric: 'revisionOrder', value: 2, unit: 'score', sourceKind: 'T3_PUBLIC_DELAYED', observedAt: '2026-07-20T00:00:00Z', fetchedAt: '2026-07-20T00:01:00Z', revisionId: 'new', status: 'reference' });
  const retained = store.ingest({ metric: 'revisionOrder', value: 1, unit: 'score', sourceKind: 'T1_OFFICIAL', observedAt: '2026-07-19T00:00:00Z', fetchedAt: '2026-07-21T00:01:00Z', revisionId: 'late-old', status: 'reference' });
  if (retained !== newer || store.get('revisionOrder').value !== 2) fail('evidence-store: a late older observation replaced a newer revision');
  store.ingest({ metric: 'revisionOrder', value: null, unit: 'score', sourceKind: 'T1_OFFICIAL', observedAt: null, fetchedAt: '2026-07-22T00:00:00Z', revisionId: 'rights-revoked', rightsId: 'REVOKED', status: 'missing', allowedUse: 'none', allowedUseCeiling: 'none' });
  if (store.get('revisionOrder').rightsId !== 'REVOKED' || store.get('revisionOrder').allowedUse !== 'none') fail('evidence-store: an explicit rights revocation did not fail closed');
  const official = store.ingest({ metric: 'sourcePriority', value: 10, unit: 'score', sourceKind: 'T1_OFFICIAL', observedAt: '2026-07-20T00:00:00Z', fetchedAt: '2026-07-20T00:00:01Z', revisionId: 'official', status: 'reference' });
  const lowerPriority = store.ingest({ metric: 'sourcePriority', value: 11, unit: 'score', sourceKind: 'T3_PUBLIC_DELAYED', observedAt: '2026-07-20T00:00:00Z', fetchedAt: '2026-07-21T00:00:01Z', revisionId: 'public-later-fetch', status: 'reference' });
  if (lowerPriority !== official || store.get('sourcePriority').value !== 10) fail('evidence-store: a lower-authority source replaced an equal-epoch official observation');
  const sameEpochValid = store.ingest({ metric: 'rightsChronology', value: 10, unit: 'score', sourceKind: 'T1_OFFICIAL', observedAt: '2026-07-20T00:00:00Z', fetchedAt: '2026-07-20T00:02:00Z', revisionId: 'rights-valid', status: 'reference', rightsId: 'VERIFIED' });
  const oldBlock = store.ingest({ metric: 'rightsChronology', value: null, unit: 'score', sourceKind: 'T1_OFFICIAL', observedAt: '2026-07-20T00:00:00Z', fetchedAt: '2026-07-20T00:01:00Z', revisionId: 'rights-old-block', rightsId: 'REVOKED', allowedUse: 'none', allowedUseCeiling: 'none', status: 'missing' });
  if (oldBlock !== sameEpochValid || store.get('rightsChronology')?.value !== 10) fail('evidence-store: an older same-observation rights block overwrote newer valid evidence');
  const newBlock = store.ingest({ metric: 'rightsChronology', value: null, unit: 'score', sourceKind: 'T1_OFFICIAL', observedAt: '2026-07-20T00:00:00Z', fetchedAt: '2026-07-20T00:03:00Z', revisionId: 'rights-new-block', rightsId: 'REVOKED', allowedUse: 'none', allowedUseCeiling: 'none', status: 'missing' });
  if (newBlock?.rightsId !== 'REVOKED' || store.get('rightsChronology')?.value !== null) fail('evidence-store: a newer same-observation rights block did not replace valid evidence');
  const metadataInput = { nested: { value: 1 } };
  const metadataEvidence = store.ingest({ metric: 'immutableMetadata', value: 1, unit: 'score', sourceKind: 'T4_REFERENCE', observedAt: '2026-07-20T00:00:00Z', revisionId: 'immutable', status: 'reference', metadata: metadataInput });
  metadataInput.nested.value = 2;
  if (metadataEvidence.metadata.nested.value !== 1 || !Object.isFrozen(metadataEvidence.metadata.nested) || !Object.isFrozen(store.snapshot())) fail('evidence-store: nested metadata or snapshot projection remained mutable');
  let invalidThrew = false;
  try { store.ingest({ status: 'live', value: null }); } catch (_) { invalidThrew = true; }
  if (!invalidThrew) fail('evidence-store: ingest accepted an evidence input with no metric and no value on a status that requires one');
  store.clear();
  if (store.get('fearGreed') !== null || Object.keys(store.snapshot()).length !== 0) fail('evidence-store: clear() did not empty the store');
}

// ── W1-01/W1-02: one allowedUse enum and decision-only selectors ─────────────────────────────
{
  const { createEvidence, normalizeAllowedUse, restrictAllowedUse } = await load('src/data/contracts/evidence.js');
  const { applyFreshness } = await load('src/data/quality/freshness.js');
  const { selectForDecision, selectForDisplay, selectLastKnown, selectCompleteness } = await load('src/data/selectors/evidence.js');
  if (normalizeAllowedUse(true) !== 'decision' || normalizeAllowedUse('reference-only') !== 'reference' || normalizeAllowedUse('unknown-provider-state') !== 'none') {
    fail('truth-boundary: legacy allowedUse aliases must normalize to decision/reference/none and unknown values must fail closed');
  }
  if (restrictAllowedUse('decision', 'reference') !== 'reference' || restrictAllowedUse('fresh', 'none') !== 'none') {
    fail('truth-boundary: allowed-use restriction must choose the most restrictive policy');
  }
  const referenceCurrent = applyFreshness({ metric: 'reference-current', value: 7, status: 'live', allowedUse: 'reference', allowedUseCeiling: 'reference', observedAt: '2026-07-19T00:00:00Z' }, { now: Date.parse('2026-07-19T00:01:00Z') });
  const impossiblePromotion = createEvidence({ metric: 'snapshot-promote', value: 8, status: 'snapshot', allowedUse: 'decision' });
  if (referenceCurrent.status !== 'fresh' || referenceCurrent.allowedUse !== 'reference' || impossiblePromotion.allowedUse !== 'reference') {
    fail(`truth-boundary: freshness/status promoted restricted evidence: ${JSON.stringify({ referenceCurrent, impossiblePromotion })}`);
  }
  const decisionObservedAt = new Date(Date.now() - 60 * 1000).toISOString();
  const evidence = {
    live: createEvidence({ metric: 'live', value: 1, status: 'live', sourceKind: 'T1_OFFICIAL', rightsId: 'VERIFIED', revisionId: 'live-revision', allowedUse: 'decision', allowedUseCeiling: 'decision', qualityStatus: 'CURRENT', quality: { status: 'CURRENT', stale: false }, freshnessMs: 4 * 86400000, observedAt: decisionObservedAt }),
    snapshot: createEvidence({ metric: 'snapshot', value: 2, status: 'snapshot', allowedUse: 'reference-only' }),
    stale: createEvidence({ metric: 'stale', value: 3, status: 'stale', allowedUse: 'reference' }),
    missing: createEvidence({ metric: 'missing', value: null, status: 'missing', allowedUse: false })
  };
  if (selectForDecision(evidence, 'live')?.value !== 1 || selectForDecision(evidence, 'snapshot') !== null || selectForDecision(evidence, 'stale') !== null) {
    fail('truth-boundary: decision selector admitted reference/stale evidence');
  }
  if (selectForDisplay(evidence, 'snapshot')?.value !== 2 || selectLastKnown(evidence, 'stale')?.value !== 3) {
    fail('truth-boundary: display/LKG selectors did not preserve reference evidence');
  }
  for (const use of ['not-for-decision', 'current-unverified', 'reference-blocked', 'research-unavailable', 'fresh']) {
    if (normalizeAllowedUse(use) !== 'none') fail(`truth-boundary: descriptive or negated policy granted use: ${use}`);
  }
  const undated = createEvidence({ metric: 'undated', value: 42, status: 'fresh', allowedUse: 'decision' });
  if (selectForDisplay(undated)?.value !== 42 || selectForDecision(undated) !== null || undated.status !== 'reference') fail('truth-boundary: undated data must remain visible as reference without decision promotion');
  const future = { metric: 'future', value: 42, status: 'fresh', allowedUse: 'decision', observedAt: '2036-01-01T00:00:00Z' };
  if (selectForDecision(future, undefined, { now: Date.parse('2026-08-31T00:00:00Z') }) !== null) fail('truth-boundary: direct selector admitted a future observation');
  const blocked = { ...evidence.live, allowedUseCeiling: 'none' };
  if (selectForDisplay(blocked) || selectForDecision(blocked) || selectLastKnown(blocked)) fail('truth-boundary: selector bypassed a blocked ceiling');
  const missingTime = applyFreshness({ metric: 'undated', value: 42, status: 'live', allowedUse: 'decision' });
  if (selectForDisplay(missingTime)?.value !== 42 || selectForDecision(missingTime)) fail('truth-boundary: freshness erased undated reference data or promoted it');
  if (applyFreshness(future, { now: Date.parse('2026-08-31T00:00:00Z') }).status !== 'stale') fail('truth-boundary: future date became age zero/fresh');
  if (applyFreshness({ ...evidence.live, allowedUse: undefined }, { now: Date.parse('2026-07-19T00:01:00Z') }).allowedUse !== 'reference') fail('truth-boundary: omitted use manufactured a decision grant');
  const statusOnlyGrant = createEvidence({ metric: 'status-only', value: 9, status: 'live', observedAt: decisionObservedAt });
  const unknownAuthority = createEvidence({ metric: 'unknown-authority', value: 9, status: 'live', sourceKind: 'live', rightsId: 'VERIFIED', revisionId: 'r', allowedUse: 'decision', allowedUseCeiling: 'decision', qualityStatus: 'CURRENT', quality: { status: 'CURRENT' }, freshnessMs: 86400000, observedAt: decisionObservedAt });
  const expiredDecision = createEvidence({ metric: 'expired-decision', value: 9, status: 'live', sourceKind: 'T1_OFFICIAL', rightsId: 'VERIFIED', revisionId: 'r', allowedUse: 'decision', allowedUseCeiling: 'decision', qualityStatus: 'CURRENT', quality: { status: 'CURRENT' }, freshnessMs: 60 * 1000, observedAt: '2020-01-01T00:00:00Z' });
  if (statusOnlyGrant.allowedUse !== 'reference' || statusOnlyGrant.allowedUseCeiling !== 'reference' || selectForDecision(statusOnlyGrant) !== null || selectForDecision(unknownAuthority) !== null || selectForDecision(expiredDecision) !== null) fail('truth-boundary: status/freshness, unknown authority, or expired evidence manufactured a decision grant');
  const completeness = selectCompleteness(evidence, ['live', 'snapshot', 'missing']);
  if (completeness.available !== 1 || Math.abs(completeness.coveragePct - (100 / 3)) > 1e-9 || completeness.missing.join(',') !== 'snapshot,missing') {
    fail(`truth-boundary: completeness contract drifted: ${JSON.stringify(completeness)}`);
  }
}

// ── vertical-slices.js ───────────────────────────────────────────────────────────────────────
{
  const audit = auditVerticalSliceContracts(ROUTE_IDS);
  if (!audit.ok || audit.sliceCount !== 13 || audit.coveredRoutes.length !== ROUTE_IDS.length) fail(`vertical-slices: registry coverage drifted: ${JSON.stringify(audit)}`);
  if (getVerticalSliceContract('page-theme-detail')?.id !== 'vs04-themes-detail' || getVerticalSliceContract('missing')) fail('vertical-slices: route lookup did not normalize page ids or reject unknown routes');
}

// ── W1-03: Trading Score reference input must fail closed ───────────────────────────────────
{
  const { computeTradingScoreModel } = await load('src/domain/market/signal/trading-score.js');
  const decision = (value) => ({ value, status: 'live', allowedUse: 'decision' });
  const reference = (value) => ({ value, status: 'snapshot', allowedUse: 'reference' });
  const full = { vix: decision(18), vvix: decision(90), dxy: decision(100), tnx: decision(3.5), oilPrice: decision(80), fg: decision(50), spx200ma: decision(450), spx50ma: decision(480), spxPrice: decision(500), breadth200: decision(60), hyBp: decision(300) };
  const valid = computeTradingScoreModel({ decisionEvidence: full });
  if (valid.total == null || valid.decisionBlocked || valid.componentCoveragePct !== 100) fail(`truth-boundary: full decision evidence should produce a current score: ${JSON.stringify(valid)}`);
  // The risk-appetite axis reads the HY spread; a reference-only value must not drive it.
  const blocked = computeTradingScoreModel({ decisionEvidence: { ...full, hyBp: reference(300) } });
  if (blocked.total !== null || !blocked.decisionBlocked || !blocked.componentMissing.includes('momentum')) fail(`truth-boundary: a reference HY spread must not drive Trading Score: ${JSON.stringify(blocked)}`);
  const fgIgnored = computeTradingScoreModel({ decisionEvidence: { ...full, fg: decision(5) } });
  if (fgIgnored.total !== valid.total) fail(`P1388: F&G must not enter the composite (it already contains VIX and put/call): ${fgIgnored.total} vs ${valid.total}`);
  const newsBypass = computeTradingScoreModel({ decisionEvidence: full, newsSentimentScore: 100, newsRiskSignals: [{ impact: 30 }] });
  if (newsBypass.total !== valid.total || newsBypass.newsAdjustmentApplied) fail(`truth-boundary: raw news heuristic bypassed decision evidence: ${JSON.stringify(newsBypass)}`);
  const newsReference = computeTradingScoreModel({ decisionEvidence: { ...full, newsSentimentScore: reference(100), newsRiskSignals: reference([{ impact: 30 }]) }, newsSentimentScore: 100, newsRiskSignals: [{ impact: 30 }] });
  if (newsReference.total !== valid.total || newsReference.newsAdjustmentApplied) fail(`truth-boundary: reference-only news heuristic changed a decision score: ${JSON.stringify(newsReference)}`);
  const withPcr = computeTradingScoreModel({ decisionEvidence: { ...full, pcr: decision(2) }, pcr: 2 });
  if (withPcr.total !== valid.total || withPcr.momScore !== valid.momScore || valid.partial !== false || valid.missingOptionalInputs.includes('pcr')) fail(`v59.70 trading score ignores put/call: ${JSON.stringify({ valid: valid.total, withPcr: withPcr.total, partial: valid.partial, optional: valid.missingOptionalInputs })}`);
}

// ── compatibility-facade.js ──────────────────────────────────────────────────────────────────
{
  const facade = createLegacyFacade({}, new EventTarget());
  const emptySentiment = facade.readSentiment();
  if (emptySentiment.fearGreed !== null || emptySentiment.fearGreedSourceKind !== 'unavailable') fail('facade: readSentiment on an empty root must report fail-closed unavailable, not throw or guess a value');
  const withData = createLegacyFacade({ _liveData: { '^VIX': { price: 17.5 } } }, new EventTarget());
  if (withData.readSentiment().vix !== 17.5) fail('facade: readSentiment did not read a present _liveData quote');
  const withAaii = createLegacyFacade({ DATA_SNAPSHOT: { aaiiBear: 39.9, aaiiBull: 35.5, _fieldTs: { aaii: '2026-08-19' } } }, new EventTarget()).readSentiment();
  if (withAaii.aaiiBear !== 39.9 || withAaii.aaiiBull !== 35.5 || withAaii.aaiiObservedAt !== '2026-08-19') fail('facade: AAII values and observation date must reach the native sentiment evidence path together');
  let navigateCalls = 0;
  const rootWithShowPage = { showPage: (id) => { navigateCalls += 1; return id; } };
  const navFacade = createLegacyFacade(rootWithShowPage, new EventTarget());
  const fakeRouter = { transition: () => true };
  const nav = navFacade.installNavigation(fakeRouter);
  if (!nav.installed) fail('facade: installNavigation did not report installed:true over a real showPage function');
  rootWithShowPage.showPage('sentiment');
  if (navigateCalls !== 1) fail('facade: installNavigation must still call through to the original showPage');
  nav.restore();
  if (rootWithShowPage.showPage.__aioArchitectureNavigation) fail('facade: restore() did not remove the navigation wrapper marker');
  const doubleInstall = navFacade.installNavigation(fakeRouter);
  if (!doubleInstall.installed) fail('facade: re-installing navigation after restore() should succeed again');
  const fakeRoot = {};
  exposeArchitecture(fakeRoot, { version: 'test.v1', getState: () => ({}) });
  if (fakeRoot.AIO_ARCH?.version !== 'test.v1' || fakeRoot.AIO_ARCH?.status !== 'MIGRATION_IN_PROGRESS') fail('facade: exposeArchitecture did not expose the expected fields onto root.AIO_ARCH');
}

// v59.87 (legacy technical facade) → v59.88 (ADR-0003 S6): the legacy snapshot moved to src/domain/technical/snapshot.js,
// which imports its definitions, VCP read and MA classifier directly, so the AIO_ARCH group that carried them is gone. No
// classic script may define a technical calculation again (the copies drifted: ADR from the open, a VCP with no
// extended stage, a filled high/low counted); the window names are the domain functions (legacy-screen-bridges.js).
{
  const classic = ['js/aio-core.js', 'js/aio-workspace.js', 'js/aio-data.js', 'js/aio-ui.js', 'src/ui/chat/panel.js', 'js/aio-pages.js', 'js/aio-kr-data.js']
    .map((file) => [file, readFileSync(path.join(root, file), 'utf8')]);
  const copies = classic.flatMap(([file, text]) => [...text.matchAll(/^function (_calc(?:SMA|EMA|EMAFull|ATR|RSILast|RSISeries|MACD|BB|RVOL|ClosePosition|ADRPercent|CandleMetrics|RecentLevel|VCP|RSIDivergence|Fib|VolProfile|WeeklyContext|PortfolioVaR)|calcTechnicalSnapshot|calcExtensionHeat|calcSellPressure|calcPositionTechnicalRisk|calcPortfolioTechnicalRisk|_statMean)\(/gm)].map((m) => `${file}:${m[1]}`));
  if (copies.length) fail(`v59.88 S6: a classic script defines a technical/portfolio calculation again: ${copies.join(', ')}`);
  const bootSource = readFileSync(path.join(root, 'src/app/bootstrap.js'), 'utf8');
  if (/legacyTechnical/.test(bootSource)) fail('v59.88 S6: bootstrap must not carry the retired legacyTechnical AIO_ARCH group');
  // The engine loads on demand (포트폴리오 risk runs); ci-boot-interaction-check keeps it off the post-boot budget.
  const { installTechnicalEngine } = await import('../src/app/technical-engine-globals.js');
  const engineRoot = installTechnicalEngine({});
  for (const name of ['calcTechnicalSnapshot', 'calcExtensionHeat', '_calcPortfolioVaR', '_statMean', '_calcCorrelationMatrix']) {
    if (typeof engineRoot[name] !== 'function') fail(`v59.88 S6: technical-engine-globals.js must install ${name}`);
  }
  // v60.72: the holding sell-pressure score is gone with its panel; a holding's trend is holding-state.js holdingTrendState only.
  for (const name of ['calcSellPressure', 'calcPositionTechnicalRisk', 'calcPortfolioTechnicalRisk']) {
    if (name in engineRoot) fail(`v60.72 the retired holding technical risk score must not be installed again: ${name}`);
  }
}

// Use the shipped compatibility registry, not a fixture alias map.
{
  const source = readFileSync(path.join(root, 'js/aio-core.js'), 'utf8');
  const begin = source.indexOf('window.AIO_ROUTE_REGISTRY =');
  const end = source.indexOf('window.AIO_ROUTE_REGISTRY.classes.NAV_ROUTE', begin);
  const shipped = {};
  new Function('window', source.slice(begin, end))(shipped);
  const committed = [];
  const aliasRoot = { AIO_ROUTE_REGISTRY: shipped.AIO_ROUTE_REGISTRY, showPage: () => true };
  const facade = createLegacyFacade(aliasRoot, new EventTarget());
  const navigation = facade.installNavigation({ transition: (route) => { committed.push(route); return true; } });
  // 'chart' and the retired 차트 tab id 'technical' both land on 기술적 분석.
  for (const alias of ['chart', 'technical', 'news', 'help', 'options']) aliasRoot.showPage(alias);
  navigation.restore();
  if (committed.join(',') !== 'charts,charts,market-news,guide,sentiment'
    || shipped.AIO_ROUTE_REGISTRY.canonical['theme-detail'] !== 'themes') fail('P1348: shipped aliases disagreed with native navigation');
}

// ── data/orchestrators/screener.js ──────────────────────────────────────────────────────────
{
  const { createScreenerOrchestrator } = await load('src/data/orchestrators/screener.js');
  const deferred = () => { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; };

  {
    const calls = [];
    const commands = { setData: (payload) => calls.push(payload) };
    const pending = [];
    const provider = { readCurrent: () => { const d = deferred(); pending.push(d); return d.promise; } };
    const orchestrator = createScreenerOrchestrator({ provider, commands });
    const first = orchestrator.sync();
    const second = orchestrator.sync();
    if (pending.length !== 2) fail('screener orchestrator: two overlapping sync() calls did not each invoke provider.readCurrent()');
    pending[1].resolve({ rows: [{ symbol: 'NEW', score: 2 }], status: 'current', updatedAt: 'second' });
    const secondResult = await second;
    if (!secondResult || calls.length !== 1 || calls[0].rows[0].symbol !== 'NEW') fail('screener orchestrator: the newer sync() call did not apply its result');
    pending[0].resolve({ rows: [{ symbol: 'OLD', score: 1 }], status: 'current', updatedAt: 'first' });
    const firstResult = await first;
    if (firstResult !== null) fail('screener orchestrator: an older sync() call resolving after a newer one must return null (superseded), not its normalized data');
    if (calls.length !== 1 || calls[0].rows[0].symbol !== 'NEW') fail('screener orchestrator: a stale older resolution must not overwrite the newer applied state');
  }
  {
    const calls = [];
    const commands = { setData: (payload) => calls.push(payload) };
    const d = deferred();
    const provider = { readCurrent: () => d.promise };
    const orchestrator = createScreenerOrchestrator({ provider, commands });
    const inFlight = orchestrator.sync();
    orchestrator.dispose();
    d.resolve({ rows: [{ symbol: 'AFTER-DISPOSE', score: 1 }], status: 'current', updatedAt: 'x' });
    const result = await inFlight;
    if (result !== null || calls.length !== 0) fail('screener orchestrator: dispose() did not suppress an in-flight resolution');
  }
}

{
  const { createSentimentOrchestrator } = await load('src/data/orchestrators/sentiment.js');
  const { normalizeSentiment } = await load('src/data/normalize/sentiment.js');
  const skewObservation = { metricId: 'market.volatility.skew', instrumentId: '^SKEW', unit: 'index', value: 146.15, observedAt: '2026-09-24T12:00:00Z', fetchedAt: '2026-09-24T12:00:01Z', revisionId: 'quote-batch-skew', source: 'yahoo:^SKEW', sourceKind: 'T3_PUBLIC_DELAYED', allowedUse: 'reference', allowedUseCeiling: 'reference' };
  const normalizedSkew = normalizeSentiment({ skew: skewObservation }).skew;
  if (normalizedSkew.metricId !== skewObservation.metricId || normalizedSkew.instrumentId !== '^SKEW' || normalizedSkew.unit !== 'index' || normalizedSkew.value !== 146.15 || normalizedSkew.observedAt !== skewObservation.observedAt || normalizedSkew.revisionId !== skewObservation.revisionId) fail(`LC-20 SKEW identity drifted across native normalization: ${JSON.stringify(normalizedSkew)}`);
}
{
  const { createEntityOrchestrator } = await load('src/data/orchestrators/entity.js');
  const deferred = () => { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; };

  {
    const calls = [];
    const commands = { setData: (payload) => calls.push(payload) };
    const pending = [];
    const provider = { readCurrent: () => { const d = deferred(); pending.push(d); return d.promise; } };
    const orchestrator = createEntityOrchestrator({ provider, commands });
    const first = orchestrator.sync();
    const second = orchestrator.sync();
    if (pending.length !== 2) fail('entity orchestrator: two overlapping sync() calls did not each invoke provider.readCurrent()');
    pending[1].resolve({ id: 'NEW', updatedAt: 'second' });
    const secondResult = await second;
    if (!secondResult || calls.length !== 1 || calls[0].id !== 'NEW') fail('entity orchestrator: the newer sync() call did not apply its result');
    pending[0].resolve({ id: 'OLD', updatedAt: 'first' });
    const firstResult = await first;
    if (firstResult !== null) fail('entity orchestrator: an older sync() call resolving after a newer one must return null (superseded)');
    if (calls.length !== 1 || calls[0].id !== 'NEW') fail('entity orchestrator: a stale older resolution must not overwrite the newer applied state');
  }
  {
    const calls = [];
    const commands = { setData: (payload) => calls.push(payload) };
    const d = deferred();
    const provider = { readCurrent: () => d.promise };
    const orchestrator = createEntityOrchestrator({ provider, commands });
    const inFlight = orchestrator.sync();
    orchestrator.dispose();
    d.resolve({ id: 'AFTER-DISPOSE', updatedAt: 'x' });
    const result = await inFlight;
    if (result !== null || calls.length !== 0) fail('entity orchestrator: dispose() did not suppress an in-flight resolution');
  }
  {
    // v58.80 (first-users run 4): a failed fundamentals load re-reads the same ticker, at most three times.
    const timers = [];
    let reads = 0;
    const provider = { readCurrent: async () => { reads += 1; return reads < 3 ? { id: 'AAPL' } : { id: 'AAPL', fundamentals: { symbol: 'AAPL' }, fundamentalsMeta: {} }; } };
    const orchestrator = createEntityOrchestrator({ provider, commands: { setData: () => {} }, schedule: (fn, ms) => timers.push({ fn, ms }) });
    await orchestrator.sync();
    for (let i = 0; i < 5 && timers.length; i += 1) await timers.shift().fn();
    if (reads !== 3 || timers.length) fail(`entity orchestrator: a failed fundamentals load must retry until it succeeds and then stop (reads ${reads}, pending ${timers.length})`);
  }
}

// ── domain/market/breadth/breadth.js ────────────────────────────────────────────────────────────────
// Not a legacy extraction (no prior implementation existed for this classifier — P746 follow-up,
// Fable-advisor design, 2026-07-21), so there is no legacy golden fixture to dump/compare against
// the way ci-domain-parity-check.mjs verifies trading-score/RRG/Weinstein-MTF/news-scoring. Hand-
// written expected outputs against the documented thresholds instead, same as this file's other
// sections.
// v59.88 (ADR-0003 S4 follow-up): the 오늘 Korea line's separate-check clause is the domain's reading. With no record
// tail the 5-session line (RULES.briefing.krSeparate5dPct, 5%) decides it either way; under it the clause is empty.
{
  const { krSeparateCheckTone } = await load('src/domain/market/korea/kr-index-record.js');
  const kospi = (d5) => ({ date: '2026-11-06', d5 });
  if (krSeparateCheckTone([], kospi(-6)) !== ' — 5거래일 낙폭이 커 미국장과 따로 확인할 구간입니다.') fail('krSeparateCheckTone: a -6% five-session KOSPI names the drop');
  if (krSeparateCheckTone([], kospi(5)) !== ' — 5거래일 상승 폭이 커 미국장과 따로 확인할 구간입니다.') fail('krSeparateCheckTone: +5% is on the line and names the rise');
  if (krSeparateCheckTone([], kospi(4.9)) !== '' || krSeparateCheckTone([], kospi(null)) !== '' || krSeparateCheckTone([], null) !== '') fail('krSeparateCheckTone: under the line, unknown or absent stays empty');
}
// v60.74: the equal-weight gap spans exactly its sessions of the US calendar. One S&P 500 close missing inside the window
// used to stretch it to 21 sessions under the 20거래일 label; the value is now withheld.
{
  const { equalWeightGap } = await load('src/domain/market/breadth/equal-weight-gap.js');
  const days = [];
  for (let ms = Date.UTC(2026, 9, 1); days.length < 25; ms += 86400000) {
    const day = new Date(ms);
    if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6) days.push(day.toISOString().slice(0, 10));
  }
  const rows = days.map((date, i) => ({ date, spx: 6000 + i * 10, rsp: 180 + i }));
  const full = equalWeightGap(rows);
  if (!full || full.sessions !== 20 || full.from !== days[4] || full.asOf !== days[24]) fail(`equalWeightGap: 25 complete weekday sessions pair ${days[4]} with ${days[24]}, got ${JSON.stringify(full)}`);
  const gapped = rows.map((row, i) => i === 12 ? { date: row.date, rsp: row.rsp } : row);
  const stretched = equalWeightGap(gapped);
  if (stretched !== null) fail(`v60.74 equalWeightGap: one missing S&P 500 close inside the window must withhold the gap, not span 21 sessions, got ${JSON.stringify(stretched)}`);
}
{
  const { classifyBreadthParticipation } = await load('src/domain/market/breadth/breadth.js');
  const broad = classifyBreadthParticipation({ sma20: 65, sma50: 60, sma20Delta: 3 });
  if (!broad.available || broad.level !== 'broad' || broad.direction !== 'rising') fail(`breadth: 65/60 sma20/50 with +3pp delta should classify broad+rising, got ${JSON.stringify(broad)}`);
  const narrow = classifyBreadthParticipation({ sma20: 30, sma50: 40, sma20Delta: -5 });
  if (!narrow.available || narrow.level !== 'narrow' || narrow.direction !== 'falling') fail(`breadth: sma20=30 (<=35) with -5pp delta should classify narrow+falling, got ${JSON.stringify(narrow)}`);
  const narrowByCombo = classifyBreadthParticipation({ sma20: 45, sma50: 40 });
  if (!narrowByCombo.available || narrowByCombo.level !== 'narrow') fail(`breadth: sma20=45(<50) and sma50=40(<45) should classify narrow via the combo branch, got ${JSON.stringify(narrowByCombo)}`);
  const neutralFlat = classifyBreadthParticipation({ sma20: 50, sma50: 50, sma20Delta: 0.5 });
  if (!neutralFlat.available || neutralFlat.level !== 'neutral' || neutralFlat.direction !== 'flat') fail(`breadth: 50/50 with +0.5pp (within +-2pp band) should classify neutral+flat, got ${JSON.stringify(neutralFlat)}`);
  const noDelta = classifyBreadthParticipation({ sma20: 50, sma50: 50 });
  if (!noDelta.available || noDelta.direction !== null) fail(`breadth: no delta input must yield direction:null, not a fabricated value — got ${JSON.stringify(noDelta)}`);
  const tiebreak = classifyBreadthParticipation({ sma20: 50, sma50: 50, sma5Delta: 4 });
  if (tiebreak.direction !== 'rising') fail(`breadth: sma5Delta must be used as a fallback direction signal when sma20Delta is absent, got ${JSON.stringify(tiebreak)}`);
  const unavailable = classifyBreadthParticipation({ sma20: null, sma50: 60 });
  if (unavailable.available !== false || unavailable.level !== null) fail(`breadth: a missing required input (sma20) must fail closed to available:false, not guess a level — got ${JSON.stringify(unavailable)}`);
  if (classifyBreadthParticipation({ sma20: 120, sma50: -1 }).available !== false) fail('breadth: percentages outside 0..100 must fail closed');
}

// ── domain/market/health.js retired ──────────
// The 0-100 market-health grade (A+~F) had no surface after P1420 and only gated the ticker narrative; the gate reads
// the 시장 상태 regime's sufficiency now, so the model may not return.
if (existsSync(path.join(root, 'src/domain/market/health.js'))) fail('retired market-health model returned (src/domain/market/health.js)');

// ── W08-B/P1147 (H02): the 2s10s spread names its two legs and their alignment ──────────────
{
  const { buildTreasuryCurveSpread, deriveTreasuryCurveEvidence } = await load('src/domain/macro/treasury-curve.js');
  const sameDay = buildTreasuryCurveSpread({
    twoY: 4.1, tenY: 4.3,
    legs: { twoY: { instrumentId: 'DGS2', cutId: 'curve-A', observedAt: '2026-09-18T00:00:00Z', provider: 'FRED' }, tenY: { instrumentId: 'DGS10', cutId: 'curve-A', observedAt: '2026-09-18T00:00:00Z', provider: 'U.S. Treasury' } }
  });
  if (sameDay.mode !== 'aligned-legs' || sameDay.spread !== 0.2 || sameDay.mixedDates !== false || sameDay.unit !== 'percentage-point' || sameDay.curveCutId !== 'curve-A') fail(`W08-B: same-cut legs must compute one %p spread, got ${JSON.stringify(sameDay)}`);
  if (sameDay.legs[0].instrumentId !== 'DGS2' || sameDay.legs[1].instrumentId !== 'DGS10' || sameDay.legs[0].unit !== 'percent') fail(`W08-B: each leg must keep its identity/unit, got ${JSON.stringify(sameDay.legs)}`);
  const official = buildTreasuryCurveSpread({ twoY: 4.1, tenY: 4.3, officialSpread: 0.18, officialSpreadMeta: { cutId: 'curve-B', observedAt: '2026-09-18T00:00:00Z', source: 'FRED' }, legs: { twoY: { cutId: 'curve-B', observedAt: '2026-09-18T00:00:00Z' }, tenY: { cutId: 'curve-B', observedAt: '2026-09-18T00:00:00Z' } } });
  if (official.mode !== 'official-same-date' || official.spread !== 0.18 || official.unit !== 'percentage-point') fail(`W08-B: a same-cut official %p spread must win, got ${JSON.stringify(official)}`);
  const mixed = buildTreasuryCurveSpread({
    twoY: 4.1, tenY: 4.3,
    legs: { twoY: { instrumentId: 'DGS2', cutId: 'curve-A', observedAt: '2026-09-15T00:00:00Z' }, tenY: { instrumentId: 'DGS10', cutId: 'curve-B', observedAt: '2026-09-18T20:00:00Z' } }
  });
  if (mixed.mode !== 'mixed-cut-reference' || mixed.mixedDates !== true || mixed.spread !== null || !mixed.label.includes('cut 불일치')) fail(`W08-B: differing cut IDs must block comparison, got ${JSON.stringify(mixed)}`);
  const mixedOfficial = buildTreasuryCurveSpread({ twoY: 4.1, tenY: 4.3, officialSpread: 0.18, officialSpreadMeta: { cutId: 'curve-A', observedAt: '2026-09-15T00:00:00Z' }, legs: { twoY: { cutId: 'curve-A', observedAt: '2026-09-15T00:00:00Z' }, tenY: { cutId: 'curve-B', observedAt: '2026-09-18T20:00:00Z' } } });
  if (mixedOfficial.mode !== 'mixed-cut-reference' || mixedOfficial.spread !== null || mixedOfficial.referenceSpread !== 0.18) fail(`W08-B: an official spread cannot override a conflicting 10Y cut, got ${JSON.stringify(mixedOfficial)}`);
  const unknownTime = buildTreasuryCurveSpread({ twoY: 4.1, tenY: 4.3, legs: {} });
  if (unknownTime.mode !== 'mixed-cut-reference' || unknownTime.spread !== null) fail(`W08-B: unknown cut identity must not compute a spread, got ${JSON.stringify(unknownTime)}`);
  const oneLeg = buildTreasuryCurveSpread({ twoY: 4.1, tenY: null, legs: {} });
  if (oneLeg.mode !== 'unavailable' || oneLeg.spread !== null) fail(`W08-B: a missing leg must withhold the spread, got ${JSON.stringify(oneLeg)}`);
  const inverted = buildTreasuryCurveSpread({ twoY: 4.4, tenY: 4.0, officialSpread: -0.4, officialSpreadMeta: { cutId: 'curve-C', observedAt: '2026-09-18T00:00:00Z' }, legs: { twoY: { cutId: 'curve-C', observedAt: '2026-09-18T00:00:00Z' }, tenY: { cutId: 'curve-C', observedAt: '2026-09-18T00:00:00Z' } } });
  if (inverted.spread !== -0.4 || inverted.mode !== 'official-same-date') fail(`W08-B: an inverted same-cut curve must keep its signed %p spread, got ${JSON.stringify(inverted)}`);
  const atomicCurve = deriveTreasuryCurveEvidence({ treasury: { observedAt: '2026-09-23', source: 'U.S. Treasury', values: { dgs2: 4.85, dgs10: 5.11, t10y2y: 0.26 } } });
  if (atomicCurve.spread2s10s !== 0.26 || atomicCurve.curve.curveCutId !== 'us-treasury-daily:2026-09-23' || atomicCurve.curve.unit !== 'percentage-point') fail(`W08-B: atomic Treasury cut must survive projection, got ${JSON.stringify(atomicCurve)}`);
}

// ── W09-C/P1148 (F03): one absolute-time formatting owner with a timezone ────────────────────
// `root.getAbsoluteTime` had no implementation in the repo and the fallback was '', so the news
// card silently dropped the absolute publication time and showed only a relative label.
{
  const { formatAbsoluteTime } = await load('src/ui/pages/news.js');
  const formatted = formatAbsoluteTime('2026-09-19T11:57:00.000Z', 'Asia/Seoul');
  if (!formatted || !formatted.includes('2026') || !formatted.includes('57') || !/(KST|GMT\+9)/.test(formatted)) {
    fail(`W09-C: the absolute publication time must render with its timezone, got ${JSON.stringify(formatted)}`);
  }
  if (formatAbsoluteTime('') !== '' || formatAbsoluteTime(null) !== '' || formatAbsoluteTime('not-a-date') !== '') {
    fail('W09-C: an unparseable publication time must render as empty, not a fabricated timestamp');
  }
  const utc = formatAbsoluteTime('2026-09-19T11:57:00.000Z', 'UTC');
  if (!/11:57/.test(utc)) fail(`W09-C: the UTC timezone rendering drifted, got ${JSON.stringify(utc)}`);
  // The article list follows the country/topic/type controls; the channel list below it never does.
  // Both scopes are stated, and the channel note is true for every control state (it used to be silent when only the
  // 텔레그램 type chip narrowed the articles).
  const { describeNewsScope } = await load('src/ui/pages/news.js');
  // The type tabs left — the 텔레그램 chip is countryFilter 'tg', and 기업 is the 'company' topic.
  const none = describeNewsScope({ countryFilter: 'all', topicFilter: 'all' });
  const country = describeNewsScope({ countryFilter: 'kr', topicFilter: 'all' });
  const topic = describeNewsScope({ countryFilter: 'all', topicFilter: 'company' });
  const channelChip = describeNewsScope({ countryFilter: 'tg', topicFilter: 'all' });
  if (!none || none.articles !== '필터 없음' || none.channel !== '') fail(`P1537 no controls: articles read 필터 없음 and the channel note stays empty, got ${JSON.stringify(none)}`);
  if (describeNewsScope({ countryFilter: 'all', topicFilter: 'all', typeTab: 'company' }).articles !== '필터 없음') fail('v57.77 a stray retired typeTab key is not a filter');
  if (country.articles !== '필터 적용' || topic.articles !== '필터 적용' || channelChip.articles !== '필터 적용') fail('P1537 any country or topic control (including 텔레그램 and 기업) makes the article scope read 필터 적용');
  if (!/국가·주제 필터와 무관/.test(country.channel) || country.channel !== topic.channel || country.channel !== channelChip.channel) fail(`P1537 the channel note must state it ignores the country/topic filter whenever a control is active, got ${JSON.stringify([country.channel, topic.channel, channelChip.channel])}`);
  if (describeNewsScope(null).articles !== '필터 없음' || describeNewsScope(undefined).channel !== '') fail('P1537 missing controls read as no filter');
  // 뉴스 ends with 이어서 볼 곳 like every other screen — 브리핑 then 시장 상태; 한국 opens the Korea board.
  const { newsFlow } = await load('src/domain/market/story/page-flow.js');
  const plainNext = newsFlow().next;
  const krNext = newsFlow({ countryFilter: 'kr' }).next;
  if (plainNext.map((item) => item.route).join(',') !== 'briefing,signal' || plainNext.some((item) => !item.label || !item.why)) fail(`v57.77 newsFlow links 브리핑 then 시장 상태 with a reason each, got ${JSON.stringify(plainNext)}`);
  if (krNext[1]?.route !== 'signal' || krNext[1]?.ctx?.anchor !== 'regime-board-kr' || plainNext[1]?.ctx) fail(`v57.77 newsFlow opens the 한국 board only under the 한국 filter, got ${JSON.stringify(krNext)}`);
  const newsSource = (await import('node:fs')).readFileSync(new URL('../src/ui/pages/news.js', import.meta.url), 'utf8');
  if (!/getAbsoluteTime[\s\S]{0,80}\|\|\s*formatAbsoluteTime\(/.test(newsSource) || !/data-published-at|dataset\.publishedAt/.test(newsSource)) {
    fail('W09-C: the news card must fall back to the local formatter and keep the raw publication instant');
  }
}

// ── domain boundary missingness and immutability ─────────────────────────────────────────────
{
  const { classifyRRG, computeRelativeRotation } = await load('src/domain/themes/rrg.js');
  if (classifyRRG(null, null).quadrant !== 'unknown') fail('rrg: missing values became a Lagging quadrant');
  // Fixtures follow RRG_MIN_SESSIONS (30) — the same minimum the themes copy states.
  const invalidRotation = computeRelativeRotation({ history: Array(31).fill(NaN), benchmarkHistory: Array(31).fill(100), hasQuote: true, hasBenchmarkQuote: true });
  const alignedTail = computeRelativeRotation({ history: Array.from({ length: 31 }, (_, index) => 100 + index), benchmarkHistory: [...Array(20).fill(10), ...Array.from({ length: 31 }, (_, index) => 100 + index)], hasQuote: true, hasBenchmarkQuote: true });
  if (alignedTail.quadrant !== 'Leading' || Math.abs(alignedTail.rsRatio - 100) > 1e-9 || Math.abs(alignedTail.rsMom - 100) > 1e-9) fail(`rrg: unequal histories were not aligned on their common tail: ${JSON.stringify(alignedTail)}`);
  if (invalidRotation.quadrant !== 'unknown') fail('rrg: invalid history produced a quadrant');
  const shortRotation = computeRelativeRotation({ history: Array.from({ length: 29 }, (_, index) => 100 + index), benchmarkHistory: Array(29).fill(100), hasQuote: true, hasBenchmarkQuote: true });
  if (shortRotation.quadrant !== 'unknown' || shortRotation.reason !== 'relative_history_lt_30') fail(`P1591 rrg: fewer than 30 aligned sessions must stay unclassified, got ${JSON.stringify(shortRotation)}`);
  // Expert review M09: the scatter axes span every plotted sector (10/12: XLI 92.9 … XLE 107.9) and keep the 100 baseline inside.
  const { rrgAxisDomain } = await load('src/domain/themes/rrg.js');
  const rrgPoints = [{ rsRatio: 92.92, rsMomentum: 92.09 }, { rsRatio: 107.91, rsMomentum: 105.65 }, { rsRatio: 102.41, rsMomentum: 106.99 }, { rsRatio: 93.11, rsMomentum: 93.45 }];
  const rrgAxes = rrgAxisDomain(rrgPoints);
  if (rrgPoints.some((p) => p.rsRatio <= rrgAxes.x.min || p.rsRatio >= rrgAxes.x.max || p.rsMomentum <= rrgAxes.y.min || p.rsMomentum >= rrgAxes.y.max) || rrgAxes.x.ticks.length < 3 || !(rrgAxes.x.min < 100 && rrgAxes.x.max > 100)) fail(`M09 rrg axes must contain every point and the 100 baseline: ${JSON.stringify(rrgAxes)}`);
  const nearAxes = rrgAxisDomain([{ rsRatio: 101, rsMomentum: 101.2 }]);
  if (!(nearAxes.x.min < 100 && nearAxes.y.min < 100)) fail('M09 rrg axes must include the 100 baseline even when every point is above it');
  const { deriveHomeSummary } = await load('src/domain/briefing/home-summary.js');
  if (deriveHomeSummary({ sentiment: { fearGreed: NaN }, signal: { score: Infinity }, newsCount: -2 }).status !== 'unavailable') fail('home: non-finite inputs counted as available');
  const { deriveSentimentSummary } = await load('src/domain/market/sentiment/metrics.js');
  const sentiment = deriveSentimentSummary({ fearGreed: 101, vix9d: -1, vix: 17, vix3m: 20, vix6m: 22 });
  if (!sentiment.blocked || !Object.isFrozen(sentiment.vixTermStructure.points)) fail('sentiment: out-of-domain inputs were promoted or mutable');
  const { sahmGap, annualised3m, yoySeries } = await load('src/domain/macro/macro-read.js');
  const months = (values) => values.map((value, index) => ({ date: new Date(Date.UTC(2025, index, 1)).toISOString().slice(0, 10), value }));
  const sahm = sahmGap(months([4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4.4, 4.6, 4.8]));
  if (!sahm || Math.abs(sahm.value - 0.6) > 1e-9) fail('macro: Sahm gap is not the 3-month average minus the prior 12-month low');
  if (Math.abs(annualised3m(months([100, 100, 100, 101])).value - (1.01 ** 4 - 1) * 100) > 1e-9) fail('macro: the 3-month pace is not annualised');
  if (yoySeries(months(Array(13).fill(0))).length !== 0) fail('macro: a zero base produced a year-over-year rate');
  const { classifyNewsTextStance, computeNewsSentimentScore, computeNewsRiskSignals, deriveNewsSummary, MIN_NEWS_ANALYSIS_SAMPLE, NEWS_SCORING_MODEL_VERSION, normalizeNewsSentimentHistory } = await load('src/domain/news/scoring.js');
  if (classifyNewsTextStance('The commissioner dismissed Bullard from the panel') !== 'neut' || classifyNewsTextStance('Stocks surged after earnings beat') !== 'bull') fail('news: substring collision or valid inflection regression');
  const fixedNewsNow = Date.parse('2026-09-08T01:00:00Z');
  const newsItems = (titles) => titles.map((title) => ({ title, desc: 'The full article body provides more than enough reviewed context to support article-level analysis.', pubDate: '2026-09-07T12:00:00Z' }));
  if (computeNewsRiskSignals({ now: fixedNewsNow, items: newsItems(['Set your default browser', 'The story spreads online', 'Credit card rewards expand']) }).some((row) => row.type === 'credit')) fail('news: neutral words produced credit stress');
  if (!computeNewsRiskSignals({ now: fixedNewsNow, items: newsItems([
    'Credit spreads widen',
    'Bond market default risk rises',
    'Banks face credit stress',
    'Corporate debt distress deepens',
    'Lenders report borrower defaults'
  ]) }).some((row) => row.type === 'credit')) fail('news: explicit credit stress was lost');
  if (computeNewsSentimentScore({ items: 'bad' }).total !== 0 || computeNewsSentimentScore({ items: [{ pubDate: '2026-01-01' }], now: NaN }).label !== '데이터 부족' || computeNewsRiskSignals({ items: 'bad' }).length !== 0) fail('news: malformed collection/time did not fail closed');
  const longNewsBody = 'The published article contains enough source text to ground a summary and sentiment classification.';
  const thinBullishNews = { title: 'Stocks surge rally beat expectations', desc: longNewsBody, pubDate: '2026-09-07T12:00:00Z' };
  const thinSample = computeNewsSentimentScore({ items: [thinBullishNews], now: fixedNewsNow });
  const thinSummary = deriveNewsSummary({ items: [thinBullishNews], now: fixedNewsNow });
  const fiveArticleSample = computeNewsSentimentScore({ items: newsItems([
    'Stocks surge rally beat expectations',
    'Shares surge rally beat forecasts',
    'Markets surge rally beat estimates',
    'Firms surge rally beat projections',
    'Funds surge rally beat consensus'
  ]), now: fixedNewsNow });
  const thinRiskItems = newsItems([
    'Energy prices crash plunge amid crisis',
    'Energy stocks collapse during trade war',
    'Energy market crash deepens amid conflict',
    'Energy exports plunge amid sanctions'
  ]).map((item) => ({ ...item, topic: 'energy', topicSource: 'article', topicReviewRequired: false }));
  if (MIN_NEWS_ANALYSIS_SAMPLE !== 5
    || thinSample.total !== 1 || thinSample.score !== null || thinSample.label !== '표본 부족'
    || thinSummary.score !== null || thinSummary.label !== '표본 부족' || thinSummary.sampleSufficient !== false
    || computeNewsRiskSignals({ items: thinRiskItems, now: fixedNewsNow }).length !== 0
    || fiveArticleSample.total !== MIN_NEWS_ANALYSIS_SAMPLE || !fiveArticleSample.sampleSufficient || fiveArticleSample.score !== 100) {
    fail('P1284/R633: sentiment and risk outputs must hold below five eligible articles and publish from a sufficient bullish sample');
  }
  const oldNewsHistoryPoint = { time: '09:00', score: 100, bull: 1, bear: 0 };
  const thinNewsHistoryPoint = { ...oldNewsHistoryPoint, eligibleCount: 1, sampleSufficient: true, modelVersion: NEWS_SCORING_MODEL_VERSION };
  const wrongModelHistoryPoint = { ...thinNewsHistoryPoint, eligibleCount: 5, modelVersion: 'news-scoring.v1' };
  const validNewsHistoryPoint = { ...thinNewsHistoryPoint, eligibleCount: 5 };
  const normalizedNewsHistory = normalizeNewsSentimentHistory([oldNewsHistoryPoint, thinNewsHistoryPoint, wrongModelHistoryPoint, validNewsHistoryPoint]);
  if (normalizedNewsHistory.length !== 1 || normalizedNewsHistory[0] !== validNewsHistoryPoint
    || normalizeNewsSentimentHistory([validNewsHistoryPoint], 0).length !== 1) {
    fail('P1285/R635: persisted news charts must discard legacy, below-minimum, and wrong-model scores while retaining a sufficient current-model point');
  }
  const legacyNewsSource = readFileSync(path.join(root, 'js/aio-data.js'), 'utf8');
  const newsBootstrapSource = readFileSync(path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'src/app/bootstrap.js'), 'utf8');
  const legacyCoreNewsSource = readFileSync(path.join(root, 'js/aio-core.js'), 'utf8');
  const legacyFacadeNewsSource = readFileSync(path.join(root, 'src/legacy/compatibility-facade.js'), 'utf8');
  const legacyQaAuditNewsSource = readFileSync(path.join(root, 'js/aio-qa-audits.js'), 'utf8');
  const scoreEntrySource = readFileSync(path.join(root, 'src/app/score-entry-points.js'), 'utf8');
  const legacyScoreFallback = scoreEntrySource.match(/function computeNewsSentimentScore\(items\) \{[\s\S]*?\n  \}/)?.[0] || '';
  if (!/if \(!_bucketScore \|\| _bucketScore\.sampleSufficient !== true \|\| Number\(_bucketScore\.total\) < _minNewsSample \|\| _bucketScore\.score == null\) continue/.test(legacyNewsSource)
    || !/if \(ns && ns\.sampleSufficient === true && Number\(ns\.total\) >= _minNewsSample && ns\.score != null && Number\.isFinite\(Number\(ns\.score\)\)\) \{\s*_nsh\.push/.test(legacyNewsSource)
    || !/_normalizeNewsHistory\(window\._newsSentimentHistory\)/.test(legacyNewsSource)
    || !/normalizeNewsSentimentHistory/.test(newsBootstrapSource)
    || !/MIN_NEWS_ANALYSIS_SAMPLE/.test(newsBootstrapSource)
    || !/MIN_NEWS_ANALYSIS_SAMPLE:\s*api\.MIN_NEWS_ANALYSIS_SAMPLE/.test(legacyFacadeNewsSource)
    || !/score: null,[\s\S]*?sampleSufficient: false/.test(legacyScoreFallback)
    || /score:\s*50/.test(legacyScoreFallback)) {
    fail('P1285/R635: legacy news fallback and chart persistence must require the current sufficient-sample contract, including rehydrated history');
  }
  if (!/configuredMinNewsSample = Number\(window\.AIO_ARCH && window\.AIO_ARCH\.MIN_NEWS_ANALYSIS_SAMPLE\)/.test(legacyCoreNewsSource)
    || !/if \(!minNewsSampleReady \|\| total < minNewsSample\)/.test(legacyCoreNewsSource)
    || !/sentimentScore: null, bull: null, bear: null, warn: null, neut: null,[\s\S]*?sampleSufficient: false/.test(legacyCoreNewsSource)
    || !/newsSignal\.sampleSufficient === true/.test(legacyCoreNewsSource)
    || !/newsSignal\.sentimentScore === 'number' && Number\.isFinite\(newsSignal\.sentimentScore\)/.test(legacyCoreNewsSource)
    || !/ns\.sampleSufficient === true && ns\.decisionEligible === true && Number\(ns\.total\) >= minNewsSample[\s\S]*?typeof ns\.sentimentScore === 'number' && Number\.isFinite\(ns\.sentimentScore\)/.test(legacyCoreNewsSource)
    || !/sig\.sampleSufficient === true && Number\(sig\.total\) >= minNewsSample[\s\S]*?typeof sig\.sentimentScore === 'number' && Number\.isFinite\(sig\.sentimentScore\)/.test(legacyQaAuditNewsSource)
    || !/stages\.signal = \{ ok: !!signalSampleSufficient/.test(legacyQaAuditNewsSource)) {
    fail('P1288/R638: the legacy news aggregate, market-state consumer, action-plan consumer, and loop audit must fail closed below the shared minimum sample');
  }
  const { exposeArchitecture } = await load('src/legacy/compatibility-facade.js');
  const exposedNewsThreshold = {};
  exposeArchitecture(exposedNewsThreshold, { MIN_NEWS_ANALYSIS_SAMPLE });
  if (exposedNewsThreshold.AIO_ARCH?.MIN_NEWS_ANALYSIS_SAMPLE !== MIN_NEWS_ANALYSIS_SAMPLE) {
    fail('P1288/R638: the bootstrap minimum-news threshold did not cross the legacy AIO_ARCH facade used by aio-core');
  }
  const nativeNewsSource = readFileSync(path.join(root, 'src/ui/pages/news.js'), 'utf8');
  // The keyword sentiment strip left with P1391, so the native news page shows no sentiment score at all.
  if (/news-sent-score|news-risk-label/.test(nativeNewsSource)) {
    fail('P1284/R633: the native news summary must not display a keyword sentiment score');
  }
  const headlineOnly = { title: 'Markets crash and plunge', desc: longNewsBody, pubDate: '2026-09-07T12:00:00Z', contentDepth: 'summary', verificationStatus: 'headline-only' };
  if (computeNewsSentimentScore({ items: [headlineOnly], now: fixedNewsNow }).total !== 0) fail('LC-32/P1268: verificationStatus headline-only remained sentiment evidence when contentDepth disagreed');
  const feedTopicRows = newsItems([
    'Energy prices crash and plunge after crisis',
    'Energy stocks collapse amid trade war',
    'Energy market crash deepens amid conflict',
    'Energy exports plunge amid sanctions',
    'Energy contracts collapse during military conflict'
  ])
    .map((item) => ({ ...item, topic: 'energy', topicSource: 'feed-query', topicReviewRequired: true }));
  const reviewedTopicRows = feedTopicRows.map((item) => ({ ...item, topicSource: 'article', topicReviewRequired: false }));
  if (computeNewsRiskSignals({ now: fixedNewsNow, items: feedTopicRows }).some((row) => row.type === 'energy')) fail('LC-31/P1268: feed-query topic produced an article-topic risk signal before review');
  if (!computeNewsRiskSignals({ now: fixedNewsNow, items: reviewedTopicRows }).some((row) => row.type === 'energy')) fail('LC-31/P1268: reviewed article topic stopped producing a supported risk signal');
  const completedCycle = deriveNewsSummary({
    items: newsItems([
      'A neutral verified market update',
      'A neutral verified market update two',
      'A neutral verified market update three',
      'A neutral verified market update four',
      'A neutral verified market update five'
    ]).map((item) => ({ ...item, pubDate: '2026-09-07T00:00:00Z', source: 'Reuters' })),
    now: fixedNewsNow,
    windowStart: '2026-09-06T23:00:00Z',
    windowEnd: '2026-09-07T23:00:00Z'
  });
  if (completedCycle.analyzedCount !== 5 || completedCycle.score !== 50 || completedCycle.sourceCount !== 1 || completedCycle.sampleSufficient !== true) fail('LC-07/P1268: the displayed score/count/source projection diverged from the same completed-cycle items');
  const noEvidenceSummary = deriveNewsSummary({ items: [], now: fixedNewsNow });
  if (noEvidenceSummary.score !== null || noEvidenceSummary.label !== '분석 보류' || computeNewsSentimentScore({ items: [], now: fixedNewsNow }).score !== null || computeNewsSentimentScore({ items: [], now: fixedNewsNow }).sampleSufficient !== false) fail('LC-93/P1268 + v60.16: an empty sample must carry no score (a 50 baseline read as an observed neutral and marked the trading score as news-adjusted)');
  // One net word reads alike on both sides, and plain direction words count.
  const balancedNews = computeNewsSentimentScore({ items: newsItems([...Array.from({ length: 5 }, (_, k) => `Stocks rally on jobs data ${k}`), ...Array.from({ length: 5 }, (_, k) => `Shares hit by fear of tariffs ${k}`)]), now: fixedNewsNow });
  if (balancedNews.score !== 50 || balancedNews.bullCount !== 5 || balancedNews.bearCount !== 5 || classifyNewsTextStance('Micron Stocks Fall 3.24% as NVIDIA Exit Tests Memory') !== 'warn'
    || classifyNewsTextStance('연준 금리 인하 기대에 코스피 상승') !== 'bull' || classifyNewsTextStance('AMD Sinks 8.75% on Sector AI-Chip Sell-Off') !== 'bear' || classifyNewsTextStance('Fed holds rates steady') !== 'neut')
    fail(`v60.16 headline stance must be symmetric and read direction words: ${JSON.stringify(balancedNews)}`);
  const { deriveConcentrationRisk, concentrationPenaltyForWeight } = await load('src/domain/portfolio/concentration.js');
  const concentration = deriveConcentrationRisk({ positions: [{ ticker: 'BAD', value: -100, qty: -2, price: -5 }] });
  if (concentration.totalValue < 0 || concentrationPenaltyForWeight(-10) !== 0) fail('portfolio: negative holding inputs produced risk weight');
  const shareOnlyConcentration = deriveConcentrationRisk({
    positions: [
      { ticker: 'AAA', shares: 2, currentPrice: 50 },
      { ticker: 'BBB', shares: 1, currentPrice: 100 }
    ]
  });
  if (shareOnlyConcentration.modelVersion !== 'portfolio-concentration.v2') fail('portfolio: unified valuation must advertise the v2 contract');
  if (shareOnlyConcentration.totalValue !== 200 || shareOnlyConcentration.items.some((item) => item.weightPct !== 50)) fail('portfolio: total and holding weights used different valuation formulas');
  // P1536 (owner decision, agent-recommended): a position that declares a cached or reference quote is withheld, never weighted
  // with that price and never given a concentration penalty; the legacy wrapper already refuses it, so the model now agrees.
  const quoteMix = deriveConcentrationRisk({
    positions: [
      { ticker: 'LIVE', shares: 10, price: 100, quoteSourceKind: 'live-quote' },
      { ticker: 'CACHED', shares: 10, price: 100, quoteSourceKind: 'cached-close' },
      { ticker: 'REF', shares: 10, price: 100, allowedUse: 'reference' },
      { ticker: 'EXPLICIT', value: 5000, quoteSourceKind: 'portfolio-state' },
      { ticker: 'DECISION', shares: 10, price: 100, currentQuoteAllowedUse: true },
      { ticker: 'UNLABELED', shares: 10, price: 100 }
    ]
  });
  const quoteStatus = Object.fromEntries(quoteMix.items.map((item) => [item.ticker, item.status + (item.reason ? `:${item.reason}` : '')]));
  if (quoteStatus.CACHED !== 'data-insufficient:quote-not-decision-grade' || quoteStatus.REF !== 'data-insufficient:quote-not-decision-grade' || quoteStatus.EXPLICIT !== 'data-insufficient:quote-not-decision-grade') fail(`P1536 a declared non-decision quote must be withheld: ${JSON.stringify(quoteStatus)}`);
  if (quoteStatus.LIVE !== 'ok' || quoteStatus.DECISION !== 'ok' || quoteStatus.UNLABELED !== 'ok') fail(`P1536 live, decision-grade and unlabeled positions keep their weights: ${JSON.stringify(quoteStatus)}`);
  if (quoteMix.totalValue !== 3000 || quoteMix.heldItems.length !== 3) fail(`P1536 withheld positions must stay out of the denominator and be listed as held: total ${quoteMix.totalValue}, held ${quoteMix.heldItems.length}`);
  if (quoteMix.items.filter((item) => item.status !== 'ok').some((item) => item.weightPct !== null || item.concentrationPenalty !== 0)) fail('P1536 a withheld position must publish neither a weight nor a penalty');
  // Weights over a denominator that leaves positions out are a partial result and say so; a complete or explicit-total set is current.
  if (quoteMix.status !== 'partial' || !quoteMix.issues.includes('held-positions-excluded-from-denominator') || quoteMix.weightBasis !== 'priced-positions-only') fail(`P1561 withheld positions outside the denominator must make the result partial: ${JSON.stringify({ status: quoteMix.status, issues: quoteMix.issues, basis: quoteMix.weightBasis })}`);
  const allPriced = deriveConcentrationRisk({ positions: [{ ticker: 'A', shares: 1, price: 100, quoteSourceKind: 'live-quote' }, { ticker: 'B', shares: 1, price: 100, quoteSourceKind: 'live-quote' }] });
  const heldWithTotal = deriveConcentrationRisk({ positions: [{ ticker: 'A', shares: 1, price: 100, quoteSourceKind: 'live-quote' }, { ticker: 'B', shares: 1, price: 100, quoteSourceKind: 'cached-close' }], totalValue: 400 });
  if (allPriced.status !== 'current' || allPriced.issues.length || heldWithTotal.status !== 'current') fail('P1561 a fully priced set and a set with an explicit total stay current');
}

// ── domain/market/signal/trading-score.js: signal envelope ──────────────────────────────────────────
{
  const { computeTradingScoreModel, deriveSignalDecisionFromTradingScore, deriveTradingScoreDecisionPresentation, SIGNAL_PRESENTATION_MODEL_VERSION } = await load('src/domain/market/signal/trading-score.js');
  const score = computeTradingScoreModel({ mode: 'swing', vix: 18, vvix: 90, dxy: 100, tnx: 3.5, oilPrice: 80, fg: 50, maCurrent: true, spx200ma: 450, spx50ma: 480, spxPrice: 500, breadthAvailable: true, breadth200: 60, hyBp: 300, newsSentimentScore: 50, newsRiskSignals: [] });
  const signal = deriveSignalDecisionFromTradingScore({ score, inputVersion: 'unit.v1' });
  if (signal.modelVersion !== 'signal-from-trading-score.v1' || signal.score !== score.total || signal.action !== 'NO_ACTION' || signal.status !== 'reference-only' || signal.decisionEligible !== false || signal.predictiveValidation !== 'not-established') fail(`signal: unvalidated score must remain descriptive/reference-only, got ${JSON.stringify(signal)}`);
  if (signal.presentation?.modelVersion !== SIGNAL_PRESENTATION_MODEL_VERSION || signal.presentation?.status !== 'reference-only' || signal.presentation?.action !== 'NO_ACTION' || signal.presentation?.decisionEligible !== false || signal.presentation?.predictiveValidation !== 'not-established') fail(`signal: non-predictive presentation envelope drifted, got ${JSON.stringify(signal.presentation)}`);
  const favorable = deriveTradingScoreDecisionPresentation({ score: { total: 75, partial: false }, inputVersion: 'unit.v1' });
  if (favorable.tier !== 'reference-only' || favorable.action !== 'NO_ACTION' || favorable.decisionEligible !== false || !/예측 검증 미확립/.test(favorable.decision) || favorable.displayScore !== '75') fail(`signal: favorable condition presentation must remain descriptive, got ${JSON.stringify(favorable)}`);
  const partial = deriveTradingScoreDecisionPresentation({ score: { total: 43, partial: true, componentMissing: ['trend'] }, inputVersion: 'unit.v1' });
  if (partial.status !== 'partial' || partial.displayScore !== '43*' || partial.tier !== 'reference-only' || partial.action !== 'NO_ACTION' || partial.decisionEligible !== false) fail(`signal: partial presentation must remain descriptive/fail-closed, got ${JSON.stringify(partial)}`);
  const blocked = deriveSignalDecisionFromTradingScore({ score: computeTradingScoreModel({}), inputVersion: 'unit.v1' });
  if (blocked.status !== 'blocked' || blocked.action !== 'NO_ACTION' || blocked.score !== null || blocked.decisionEligible !== false || blocked.presentation?.status !== 'blocked' || blocked.presentation?.action !== 'NO_ACTION' || blocked.presentation?.displayScore !== '—') fail(`signal: missing score inputs must fail closed, got ${JSON.stringify(blocked)}`);
  // A reference score needs completed-close evidence, not real-time decision-grade inputs.
  if (blocked.presentation?.decision !== '점수 보류 — 확정 종가 근거 부족' || !/확정 종가 기준의 필수 근거/.test(blocked.presentation?.description || '') || /실시간·검증된 입력/.test(blocked.presentation?.description || '')) fail(`P1349: blocked presentation contradicts the close-basis reference policy ${JSON.stringify(blocked.presentation)}`);
  // ── P1328/R670: the reference score is computed on the latest completed US regular close ──
  {
    const { resolveCloseBasis, evaluateCloseBasisInput, describeCloseBasis } = await load('src/domain/market/signal/close-basis.js');
    const now = Date.parse('2026-09-29T01:50:00Z'); // Tue 10:50 KST, US closed after Mon 9/28
    const basis = resolveCloseBasis(now);
    if (basis?.date !== '2026-09-28' || basis.previousDate !== '2026-09-25' || new Date(basis.closeMs).toISOString() !== '2026-09-28T20:00:00.000Z' || basis.inSession) fail(`close basis: wrong latest session ${JSON.stringify(basis)} (P1328)`);
    if (describeCloseBasis(basis) !== '9/28 미국 정규장 종가 기준') fail('close basis: label drifted (P1328)');
    const verdict = (key, observedAt) => evaluateCloseBasisInput({ key, value: 1, observedAt, valueBasis: 'latest-completed-close', basis, nowMs: now }).ok;
    const expectations = [['spxPrice', '2026-09-28T20:00:00Z', true], ['tnx', '2026-09-28T18:59:52Z', true], ['dxy', '2026-09-29T01:48:32Z', false], ['spxPrice', '2026-09-28T15:00:00Z', false], ['fg', '2026-09-28T23:59:50Z', true], ['hyBp', '2026-09-25', true], ['hyBp', '2026-09-24', false], ['hyBp', null, false]];
    for (const [key, observedAt, expected] of expectations) if (verdict(key, observedAt) !== expected) fail(`close basis: ${key} @ ${observedAt} expected ${expected} (P1328)`);
    // The next session and continuous-market post-close values are not the prior US close.
    const intradayNow = Date.parse('2026-09-30T14:00:00Z');
    const priorBasis = resolveCloseBasis(intradayNow);
    if (evaluateCloseBasisInput({ key: 'spxPrice', value: 7777, observedAt: '2026-09-30T13:55:00Z', basis: priorBasis, nowMs: intradayNow }).ok
      || evaluateCloseBasisInput({ key: 'dxy', value: 101, observedAt: '2026-09-29T23:30:00Z', session: 'DELAYED_IN_SESSION', valueBasis: 'provider-current-value', basis: priorBasis, nowMs: intradayNow }).ok
      || describeCloseBasis(priorBasis) !== '9/29 미국 정규장 종가 기준') fail('P1345: live values changed the fixed completed-close basis');
    if (!evaluateCloseBasisInput({ key: 'spxPrice', value: 500, observedAt: '2026-09-28T20:36:11Z', session: 'MARKET_CLOSED', valueBasis: 'provider-current-value', basis, nowMs: now }).ok) fail('P1345: provider-confirmed closed SPX was rejected');
    if (evaluateCloseBasisInput({ key: 'hyBp', value: 1, observedAt: '2026-02-30', basis: { date: '2026-03-02', previousDate: '2026-02-27' }, nowMs: Date.parse('2026-03-03T00:00Z') }).ok) fail('P1349: impossible calendar date was normalized into valid evidence');
    if (evaluateCloseBasisInput({ key: 'spxPrice', value: 500, observedAt: '2026-09-28', session: 'CURRENT_SESSION', valueBasis: 'latest-completed-close', basis, nowMs: now }).ok
      || evaluateCloseBasisInput({ key: 'spxPrice', value: true, observedAt: '2026-09-28T20:00:00Z', basis, nowMs: now }).ok) fail('P1345: contradictory session or nonnumeric close accepted');
    if (resolveCloseBasis(Date.parse('2026-09-07T15:00:00Z'))?.date !== '2026-09-04') fail('close basis: Labor Day must fall back to the prior session (P1328)');
    if (new Date(resolveCloseBasis(Date.parse('2026-11-27T19:00:00Z')).closeMs).toISOString() !== '2026-11-27T18:00:00.000Z') fail('close basis: half-day close must be 13:00 ET (P1328)');
    if (resolveCloseBasis(Date.parse('2031-03-03T15:00:00Z')) !== null) fail('close basis: unknown calendar year must fail closed (P1328)');
    const closeEv = (value) => ({ value, status: 'session_close', allowedUse: 'close-basis' });
    const closed = computeTradingScoreModel({ mode: 'swing', decisionEvidence: { vix: closeEv(16), dxy: closeEv(101), tnx: closeEv(4.2), fg: closeEv(34), hyBp: closeEv(320), spxPrice: closeEv(500), spx50ma: closeEv(480), spx200ma: closeEv(450) }, closeBasis: { ...basis, label: describeCloseBasis(basis) }, decisionEligible: true, predictiveValidation: 'established' });
    if (closed.total == null || closed.closeBasis?.label !== '9/28 미국 정규장 종가 기준' || closed.decisionEligible !== false || !closed.componentMissing.includes('breadth') || closed.componentMissing.includes('macro')) fail(`close basis: score must compute on the close basis, stay non-decision and not need VVIX ${JSON.stringify({ total: closed.total, basis: closed.closeBasis, eligible: closed.decisionEligible, missing: closed.componentMissing })} (P1328)`);
    const snapshotOnly = computeTradingScoreModel({ decisionEvidence: { vix: { value: 16, status: 'snapshot', allowedUse: 'reference' } } });
    if (snapshotOnly.volScore !== null) fail('close basis: a reference/snapshot value without the close-basis marker must stay out (P1328)');
    const presentation = deriveTradingScoreDecisionPresentation({ score: closed });
    if (!/9\/28 미국 정규장 종가 기준/.test(presentation.description) || /neutral|caution|favorable|constructive|defensive/.test(presentation.decision)) fail(`close basis: presentation must name the basis in Korean ${JSON.stringify(presentation)} (P1328)`);
  }
  // ── P1326/R671: one quote-currentness vocabulary from observation times + the US calendar ──
  {
    const { describeQuoteCurrentness } = await load('src/domain/market/session/quote-currentness.js');
    const at = (iso) => Date.parse(iso);
    const inSession = { date: '2026-09-28', closeMs: at('2026-09-28T20:00:00Z'), previousDate: '2026-09-25', inSession: true };
    const closedSession = { ...inSession, inSession: false };
    const obs = (iso) => [{ symbol: '^GSPC', observedMs: at(iso) }, { symbol: 'KRW=X', observedMs: at(iso) }];
    const cases = [
      [obs('2026-09-29T14:55:00Z'), at('2026-09-29T15:00:00Z'), inSession, 'live', 'LIVE'],
      [obs('2026-09-29T14:20:00Z'), at('2026-09-29T15:00:00Z'), inSession, 'delayed', '지연'],
      [obs('2026-09-29T11:00:00Z'), at('2026-09-29T15:00:00Z'), inSession, 'stale', '지난 시세'],
      [obs('2026-09-28T20:15:00Z'), at('2026-09-29T02:00:00Z'), closedSession, 'close', '종가'],
      [obs('2026-09-26T05:00:00Z'), at('2026-09-29T02:00:00Z'), closedSession, 'stale', '지난 시세'],
      [[{ symbol: 'KRW=X', observedMs: at('2026-09-29T01:00:00Z') }], at('2026-09-29T02:00:00Z'), closedSession, 'none', '미수신']
    ];
    for (const [observations, nowMs, session, state, badge] of cases) {
      const out = describeQuoteCurrentness({ observations, nowMs, session });
      if (out.state !== state || out.badge !== badge || !out.detail || !out.title) fail(`quote currentness: expected ${state}/${badge}, got ${JSON.stringify(out)} (P1326/R671)`);
    }
  }
  // ── P1339: SPX 50/200 MAs derive from completed daily history when the live chart is absent ──
  {
    const { spxMovingAveragesFromHistory } = await load('src/domain/market/indices/moving-average.js');
    const rows = Array.from({ length: 200 }, (_, i) => ({ date: new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString().slice(0, 10), spx: i < 150 ? 100 : 200 }));
    const ma = spxMovingAveragesFromHistory([...rows].reverse().concat([{ date: 'bad', spx: 1e9 }, { date: '2027-01-01', spx: null }]));
    if (!ma || ma[50] !== 200 || ma[200] !== 125 || ma.asOf !== rows[199].date) fail(`moving average: expected 200/125 on sorted valid closes, got ${JSON.stringify(ma)} (P1339)`);
    if (spxMovingAveragesFromHistory(rows.slice(1)) !== null || spxMovingAveragesFromHistory(null) !== null) fail('moving average: fewer than 200 closes must not produce a 200-day MA (P1339)');
    if (spxMovingAveragesFromHistory([...rows, rows[199]], { asOf: rows[198].date }) !== null
      || spxMovingAveragesFromHistory([...rows.slice(0,199), { ...rows[199], fieldMeta: { spx: { valueBasis: 'provider-current-value' } } }]) !== null) fail('P1345: duplicate/future/partial closes were counted in the MA');
    const provenanceRows = rows.map((row) => ({ ...row, fieldMeta: { spx: { observedAt: row.date, observationRelation: 'latest-completed-close' } } }));
    const proven = spxMovingAveragesFromHistory([...provenanceRows, { date: '2027-01-01', spx: 1e9, fieldMeta: { spx: { observationRelation: 'carried-forward' } } }]);
    if (proven?.[200] !== 125 || proven.asOf !== rows[199].date) fail('P1345: completed historical relation rejected or carried-forward bar counted');
    // Different collection buckets must not count the same observed session twice.
    const duplicateBucket = { ...provenanceRows[198], date: rows[199].date };
    if (spxMovingAveragesFromHistory([...provenanceRows.slice(0, 199), duplicateBucket]) !== null) fail('P1349: weekend collection inflated the number of MA sessions');
    const repeated = spxMovingAveragesFromHistory([...provenanceRows, { ...provenanceRows[198], date: '2026-09-20' }]);
    if (repeated?.[200] !== 125 || repeated.asOf !== rows[199].date) fail('P1349: collection bucket changed the observation endpoint or moving average');
    for (const invalid of [true, Infinity, {}, '', ' ']) {
      if (spxMovingAveragesFromHistory([...rows.slice(0, 199), { ...rows[199], spx: invalid }]) !== null) fail('P1349: nonnumeric close entered the moving average');
    }
    if (spxMovingAveragesFromHistory([...provenanceRows, { ...provenanceRows[199], spx: 999 }]) !== null
      || spxMovingAveragesFromHistory([...provenanceRows.slice(0,199), { ...provenanceRows[199], fieldMeta: { spx: { observationRelation: 'latest-completed-close', observedAt: '2026-99-99' } } }]) !== null) fail('P1349: conflicting or unparseable sessions entered the MA');
    const laterBucket = { ...provenanceRows[199], date: '2026-09-20' };
    if (spxMovingAveragesFromHistory([...provenanceRows.slice(0,199), laterBucket], { asOf: rows[199].date })?.[200] !== 125) fail('P1349: collection cutoff discarded an eligible observed close');
    if (spxMovingAveragesFromHistory([{ date: '2025-12-31', spx: 100 }, ...provenanceRows, { ...provenanceRows[198], spx: 999 }]) !== null
      || spxMovingAveragesFromHistory([...provenanceRows.slice(0,199), { ...provenanceRows[199], fieldMeta: { spx: { observedAt: '2026-09-31T13:30:00Z', valueBasis: 'latest-completed-close' } } }]) !== null) fail('P1349: conflict/rollover gap was filled with an older observation');
  }
  // Current SPX cannot launder an undated/stale live-chart MA.
  {
    const { createRuntimeReaders } = await load('src/data/runtime-readers.js');
    const nowMs = Date.parse('2026-09-30T02:00:00Z');
    const root = { _spxMA: { 50: 100, 200: 90 }, _spxMATs: Date.parse('2026-01-01'), _spxMASource: 'old-live-chart',
      AIO: { getTradingDecisionInputEvidence: () => ({ rows: [{ id: 'spx-price', value: 500, observedAt: '2026-09-29T20:00:00Z', valueBasis: 'latest-completed-close' }] }) } };
    const input = createRuntimeReaders({ root, now: () => nowMs }).readTradingScoreInputs();
    if (input.spxPrice !== 500 || input.spx50ma !== null || input.spx200ma !== null || input.decisionEvidence.spx50ma.allowedUse !== 'none') fail('P1345: stale/undated MA entered the reference score');
    const active = createRuntimeReaders({ root: { _liveData: { '^GSPC': { marketState: 'REGULAR', quoteEnvelope: { price: 500, observedAt: '2026-09-29T19:55:00Z', valueBasis: 'provider-current-value' } } } }, now: () => nowMs }).readTradingScoreInputs();
    const unproven = createRuntimeReaders({ root: { _liveData: { '^GSPC': { quoteEnvelope: { price: 500, observedAt: '2026-09-29T20:00:00Z' } } } }, now: () => nowMs }).readTradingScoreInputs();
    if (active.spxPrice !== null || unproven.spxPrice !== null) fail('P1349: active or unproven near-close tick was promoted to a completed close');
    const proven = createRuntimeReaders({ root: { _liveData: { '^GSPC': { marketState: 'CLOSED', quoteEnvelope: { price: '500', observedAt: '2026-09-29T20:00:00Z', valueBasis: 'latest-completed-close' } } } }, now: () => nowMs }).readTradingScoreInputs();
    if (proven.spxPrice !== 500 || typeof proven.decisionEvidence.spxPrice.value !== 'number') fail('P1349: valid completed close did not normalize its numeric type');
  }
  // The briefing decision-summary assertions retired with the module (zero product consumers).
  {
    const completeBase = computeTradingScoreModel({ vix: 18, hyBp: 300, dxy: 100, tnx: 3.5, maCurrent: true, spxPrice: 500, spx50ma: 480, spx200ma: 450, breadthAvailable: true, breadth200: 60 });
    if (completeBase.componentCoveragePct !== 100 || completeBase.missingOptionalInputs.length !== 2
      || !/보조 입력 미수신/.test(deriveTradingScoreDecisionPresentation({ score: completeBase }).description)) fail('P1349: base-axis coverage hid missing optional risk observations');
  }
  // An earnings line attaches only to a results story about that company.
  {
    const { earningsContextForHeadline } = await load('src/domain/news/earnings-context.js');
    const opts = { earnings: [{ symbol: 'BAC', date: '2026-10-14', hour: 'bmo', epsEstimate: 1.16 }, { symbol: 'MU', date: '2026-10-13', hour: 'amc', epsEstimate: 2, epsActual: 2.2 }], names: { BAC: 'Bank of America Corporation', MU: 'Micron Technology, Inc.' }, nowMs: Date.parse('2026-10-14T00:00:00Z') };
    const pick = (title) => earningsContextForHeadline(title, opts)?.symbol || null;
    if (pick('S&P 500 futures quiet as investors await big bank earnings') || pick('Bank of America raises Taiwan Semiconductor target price ahead of earnings') || pick('Micron beats on AI memory') !== 'MU' || pick('Bank of America earnings preview') !== 'BAC') fail('v57.55 review: earnings context must need the full name or ticker, a results word, and not an analyst action');
    // v60.61: a currency word is not a company's short name ("Gold Outlook: Dollar fatigue …" carried Dollar Tree's results).
    const dollar = { earnings: [{ symbol: 'DLTR', date: '2026-10-13', hour: 'bmo', epsEstimate: 1.1, epsActual: 1.2 }], names: { DLTR: 'Dollar Tree, Inc.' }, nowMs: opts.nowMs };
    if (earningsContextForHeadline('Gold Outlook: Dollar fatigue opens the door to a squeeze', dollar) || earningsContextForHeadline('Dollar Tree beats on earnings', dollar)?.symbol !== 'DLTR') fail('v60.61: "Dollar" alone must not name Dollar Tree; the full name still does');
    // A headline naming two reporters carries both, in headline order (Palantir used to lose to the earlier calendar row).
    const both = earningsContextForHeadline('Micron and Bank of America shares slide after earnings', opts);
    // The market-day ledger — unusual by its own volatility, a stock tied to its own news or the price it runs on,
    // a big move with neither kept as unexplained, a group tied through its leaders only, threads over subject/peer links.
    {
      const { buildMarketDay } = await load('src/domain/market/day/facts.js');
      const days = []; for (let d = Date.parse('2026-08-03T12:00:00Z'); days.length < 70; d += 86400000) { const day = new Date(d); if (![0, 6].includes(day.getUTCDay())) days.push(day.toISOString().slice(0, 10)); }
      const history = days.map((date, i) => ({ date, wti: i === 69 ? 100 * 0.92 : 100 + (i % 2 ? 0.5 : -0.5), spx: 5000 + (i % 2 ? 10 : -10), fieldMeta: { wti: { sessionDate: date }, spx: { sessionDate: date } } }));
      const nowMs = Date.parse(`${days[69]}T22:00:00Z`);
      {
        // The morning after session D: the stock close is in, oil's last settled close is still D-1 (an -8% day).
        const behind = history.slice(0, 69).concat([{ date: days[69], spx: 5010, fieldMeta: { spx: { sessionDate: days[69] } } }]);
        behind[68] = { ...behind[68], wti: 92 };
        const late = buildMarketDay({ history: behind, screener: { factorSessionDateByMarket: { US: days[69] }, data: {} }, nowMs }).facts.find((fact) => fact.id === `price:wti:${days[68]}`);
        const onTime = buildMarketDay({ history: behind, screener: { factorSessionDateByMarket: { US: days[68] }, data: {} }, nowMs }).facts.find((fact) => fact.id === `price:wti:${days[68]}`);
        if (!late || late.sessionBehind !== days[69] || !['minor', 'context'].includes(late.rank)) fail(`v60.58 a futures close one US session behind keeps its own date and stays below the day's leads: ${JSON.stringify(late)}`);
        if (!onTime || onTime.sessionBehind || !['lead', 'major'].includes(onTime.rank)) fail(`v60.58 the same move on its own session day ranks by its size: ${JSON.stringify(onTime)}`);
        // The same -8% day recorded as the producer's provisional close (17:00 ET print before the settle).
        const halted = behind.map((row, i) => (i === 68 ? { ...row, fieldMeta: { ...row.fieldMeta, wti: { sessionDate: days[68], observationRelation: 'provisional-session-close', valueBasis: 'provisional-session-close' } } } : row));
        const early = buildMarketDay({ history: halted, screener: { factorSessionDateByMarket: { US: days[68] }, data: {} }, nowMs });
        const pending = early.facts.find((fact) => fact.id === `price:wti:${days[68]}`);
        const { buildDayAccount: account } = await load('src/domain/briefing/day-account.js');
        const told = account(early);
        const line = [...told.stories, ...told.more].find((story) => story.kind === 'price' && /WTI/.test(story.line || ''))?.line || '';
        if (!pending || pending.provisional !== true || pending.sessionBehind || !['minor', 'context'].includes(pending.rank) || onTime.provisional
          || (pending.rank === 'minor' && !/WTI 유가 [-+]?[\d.]+%\(잠정\)/.test(line))) fail(`v60.59 a provisional futures close is tagged, kept below the day's leads and printed with 잠정: ${JSON.stringify({ pending, line })}`);
      }
      const row = (ret1d, extra = {}) => ({ ret1d, adrPct: 2, dollarVolume30d: 1e9, ...extra });
      const screener = { factorSessionDateByMarket: { US: days[69] }, data: { OIL1: row(-6), OIL2: row(-5.5), OIL3: row(-5), OIL4: row(-4.8), ACQ: row(-9, { newsMemo: '[11-03] Acquirer to buy Targetco for $10 billion', newsTs: new Date(nowMs - 3600000).toISOString() }), TGT: row(12), MYST: row(8), MEGA: row(-2), OLDN: row(7, { newsMemo: '[10-01] Old story', newsTs: '2026-10-01T00:00:00Z' }) } };
      const universe = ['OIL1', 'OIL2', 'OIL3', 'OIL4'].map((sym) => ({ sym, name: sym, sector: 'Energy' })).concat([{ sym: 'ACQ', name: 'Acquirer Corp', sector: 'Technology' }, { sym: 'TGT', name: 'Targetco', sector: 'Technology' }, { sym: 'MYST', name: 'Mystery Inc', sector: 'Industrials' }, { sym: 'OLDN', name: 'Oldnews Inc', sector: 'Industrials' }, { sym: 'MEGA', name: 'Megacap Inc', sector: 'Technology' }]);
      const day = buildMarketDay({ history, screener, universe, themes: [{ id: 'energy', nameKr: '에너지', leaders: ['OIL1', 'OIL2', 'OIL3', 'OIL4'] }], nowMs, indexWeights: [{ sym: 'MEGA', weight: 7 }],
        news: [{ title: 'Oil prices slump as supply returns', pubDate: new Date(nowMs - 7200000).toISOString(), topic: 'energy', score: 60, link: 'x' },
          { title: 'Mystery Inc CFO sells $55,794 in stock', pubDate: new Date(nowMs - 3600000).toISOString(), topic: 'equity', score: 70, link: 'y' }] });
      const fact = (id) => day.facts.find((f) => f.id === id);
      const wti = fact(`price:wti:${days[69]}`); const spx = fact(`price:spx:${days[69]}`);
      const by = (sym) => fact(`stock:${sym}:${days[69]}`)?.explainedBy?.join('+') ?? 'absent';
      const energy = day.facts.find((f) => f.kind === 'group-move' && f.group === 'theme:energy');
      const mega = fact(`stock:MEGA:${days[69]}`);
      if (!wti?.unusual || spx?.unusual || wti.rank !== 'lead' || mega?.indexBp !== -14 || day.dropped.noise !== 1 || day.facts.some((f) => /CFO sells/.test(f.title || '')) || by('OIL1') !== 'driver' || by('ACQ') !== 'subject' || by('TGT') !== 'subject' || by('MYST') !== '' || by('OLDN') !== ''
        || !energy || !day.links.some((l) => l.to === energy.id && l.basis === 'driver') || !day.links.some((l) => l.to === wti.id && l.basis === 'topic')
        || !day.threads.some((t) => t.facts.includes(`stock:OIL1:${days[69]}`) && t.facts.includes(`stock:OIL2:${days[69]}`))) {
        fail(`v59.63: market-day ledger rules broke ${JSON.stringify({ wti: wti?.z, spx: spx?.z, OIL1: by('OIL1'), ACQ: by('ACQ'), MYST: by('MYST'), OLDN: by('OLDN'), energy: !!energy })}`);
      }
      // v60.19 (Codex numbers audit): what a price explains — a price that drives a group the same way takes part of that
      // group's points (the driver share), by the rule a story already had; the 11/11 chip index ranked by its z alone.
      {
        const { priceMateriality } = await load('src/domain/market/day/facts.js');
        const mild = history.map((row, i) => (i === 69 ? { ...row, wti: 98.3 } : row));
        const d2 = buildMarketDay({ history: mild, screener, universe, themes: [{ id: 'energy', nameKr: '에너지', leaders: ['OIL1', 'OIL2', 'OIL3', 'OIL4'] }], nowMs, indexWeights: [{ sym: 'MEGA', weight: 7 }] });
        const wti2 = d2.facts.find((f) => f.id === `price:wti:${days[69]}`);
        const driven = d2.links.filter((l) => l.from === wti2?.id && l.basis === 'driver').map((l) => d2.facts.find((f) => f.id === l.to)).filter(Boolean);
        const own = wti2 ? priceMateriality(wti2, 'wti') : null;
        const best = Math.max(...driven.map((f) => f.materiality)); // a driven move keeps its own points
        const spx2 = d2.facts.find((f) => f.id === `price:spx:${days[69]}`);
        if (!wti2 || !driven.length || !(own < Math.round(best * 0.8)) || wti2.materiality !== Math.round(best * 0.8) || wti2.explains?.own !== own || wti2.explains?.basis !== 'driver'
          || spx2?.explains || spx2?.materiality !== priceMateriality(spx2, 'spx')) fail(`v60.19 a driving price takes the driver share of the largest move it drives: ${JSON.stringify({ own, best, wti: wti2 && { m: wti2.materiality, explains: wti2.explains }, spx: spx2?.materiality })}`);
      }
      // An official release is upcoming only until its own release time (FOMC 14:00 ET, CPI 08:30 ET), not a
      // fixed 13:30 UTC clock plus 12 hours.
      {
        const macroCalendar = { schedules: { 'us-fomc': ['2026-12-09'], 'us-cpi': ['2026-12-10'] } };
        const upcomingAt = (iso) => buildMarketDay({ history: [], macroCalendar, nowMs: Date.parse(iso) }).facts.filter((f) => f.kind === 'upcoming').map((f) => `${f.event}:${f.date}`);
        const morningAfterFomc = upcomingAt('2026-12-10T00:30:00Z');
        const morningAfterCpi = upcomingAt('2026-12-11T00:30:00Z');
        const beforeFomc = upcomingAt('2026-12-09T15:00:00Z');
        if (!morningAfterFomc.includes('us-cpi:2026-12-10') || morningAfterFomc.includes('us-fed-rate:2026-12-09')
          || morningAfterCpi.includes('us-cpi:2026-12-10') || !beforeFomc.includes('us-fed-rate:2026-12-09')) {
          fail(`v59.94: a released official event stays upcoming past its release time ${JSON.stringify({ morningAfterFomc, morningAfterCpi, beforeFomc })}`);
        }
      }
      // A 매크로 chapter says what moved today in its own field (the lead gauge and the group it drives), and a stock gets
      // its trend words from its 50/200-day distances.
      const { buildMacroChapters } = await load('src/domain/macro/macro-chapters.js');
      const oilToday = buildMacroChapters({ history, day }).chapters.find((chapter) => chapter.id === 'oil')?.today;
      const { coreStockRows } = await load('src/domain/technical/market-charts.js');
      const stock = coreStockRows({ screener: { data: { NV: { pctSma50: -8.75, pctSma200: -1.03 } } }, indexWeights: [{ sym: 'NV', weight: 7 }] })[0];
      if (oilToday?.rank !== 'lead' || !/에너지/.test(oilToday.text) || stock?.trend !== 'breakdown' || stock.trendWord !== '추세 이탈') { // A stock row reads the 종목 page's buffered trend; v59.85: NV −8.8%/−1.0% (50-day still over the 200-day) is 추세 이탈 on every screen
        fail(`v59.64: macro today line / stock trend words broke ${JSON.stringify({ oilToday, stock: stock?.trend })}`);
      }
      // A chapter report is about the field itself and shown in Korean — a crypto story that mentions inflation
      // fears and an English-only title are not 물가 관련 보도.
      {
        const { chapterToday } = await load('src/domain/macro/macro-chapters.js');
        const report = (facts) => chapterToday({ facts }, 'inflation')?.report?.title ?? null;
        const crypto = { id: 'h:c', kind: 'headline', title: 'Crypto Market Loses About $330 Billion as Inflation Fears Mount', titleKo: '인플레이션 우려에 암호화폐 시장 3,300억 달러 증발', wordTopics: ['inflation', 'crypto'], subjects: [], rank: 'major', materiality: 60 };
        const english = { id: 'h:e', kind: 'headline', title: 'Core inflation cools in October', titleKo: '', wordTopics: ['inflation'], subjects: [], rank: 'major', materiality: 55 };
        const cpi = { id: 'h:k', kind: 'headline', title: 'US CPI rises 0.3% in October', titleKo: '미국 10월 CPI 0.3% 상승', wordTopics: ['inflation'], subjects: [], rank: 'major', materiality: 40, date: '2026-11-13' };
        if (report([crypto]) !== null || report([english]) !== null || report([crypto, english, cpi]) !== '미국 10월 CPI 0.3% 상승')
          fail(`v60.30 물가 관련 보도 takes only a Korean headline about inflation itself: ${JSON.stringify({ crypto: report([crypto]), english: report([english]), all: report([crypto, english, cpi]) })}`);
      }
      // The reports carry the producer's Korean titles; the account cites only those.
      // 브리핑's 24-hour stories — same-family prices in one story, the theme speaks for its sector, a report that
      // points the other way is not evidence, a big move nothing explains is kept apart, the opening reads equal weight.
      const { buildDayAccount } = await load('src/domain/briefing/day-account.js');
      const D = '2026-11-02';
      const account = buildDayAccount({ generatedAt: 'x', sessions: { us: D }, dropped: { noise: 1 }, facts: [
        { id: 'p:wti', kind: 'price', asset: 'wti', label: 'WTI 유가', change: -7, z: -3, rank: 'lead', materiality: 70 },
        { id: 'p:brent', kind: 'price', asset: 'brent', label: '브렌트 유가', change: -7.5, z: -2.9, rank: 'major', materiality: 50 },
        { id: 'p:spx', kind: 'price', asset: 'spx', label: 'S&P 500', change: -0.5, rank: 'minor', materiality: 20 },
        { id: 'p:rsp', kind: 'price', asset: 'rsp', label: 'S&P 500 동일가중', change: 0.8, rank: 'minor', materiality: 20 },
        { id: 'g:theme', kind: 'group-move', group: 'theme:energy', label: '에너지', members: ['OIL1'], change: -4, rank: 'major', materiality: 40 },
        { id: 'g:sector', kind: 'group-move', group: 'sector:Energy', label: 'Energy', members: ['OIL1'], change: -4, rank: 'major', materiality: 41 },
        { id: 's:oil1', kind: 'stock-move', subjects: ['OIL1'], label: 'Oil One', change: -6, rank: 'minor', materiality: 30, explainedBy: ['driver'] },
        { id: 's:myst', kind: 'stock-move', subjects: ['MYST'], label: 'Mystery', change: 9, rank: 'major', materiality: 45, explainedBy: [] },
        { id: 'h:oil', kind: 'headline', title: 'Oil prices slump as supply returns', titleKo: '공급 회복에 유가 급락', wordTopics: ['energy'], subjects: [], rank: 'major', materiality: 40 },
        { id: 'h:off', kind: 'headline', title: 'Bond futures rule eased', titleKo: '채권 선물 규정 완화', wordTopics: [], subjects: [], rank: 'major', materiality: 45 },
        { id: 's:dn1', kind: 'stock-move', subjects: ['DN1'], label: 'Down One', change: -5, rank: 'major', materiality: 44, explainedBy: ['subject'] },
        { id: 'h:up', kind: 'headline', title: 'Down One shares jump on buyback', titleKo: '다운원, 자사주 매입에 급등', subjects: ['DN1'], rank: 'major', materiality: 42 },
        { id: 'h:dn', kind: 'headline', title: 'Down One falls after guidance cut', titleKo: '다운원, 가이던스 하향 뒤 하락', subjects: ['DN1'], rank: 'major', materiality: 41 },
        { id: 'u:nfp', kind: 'upcoming', label: '고용보고서', date: '2026-11-06', rank: 'lead', materiality: 60 }],
        links: [{ from: 'p:wti', to: 'g:theme', basis: 'driver' }, { from: 'p:wti', to: 'g:sector', basis: 'driver' }, { from: 'h:oil', to: 'p:wti', basis: 'topic' }, { from: 'h:off', to: 'p:wti', basis: 'topic' }] });
      const oilStory = account.stories[0];
      const told = [...account.stories, ...account.more].flatMap((item) => item.evidence.map((report) => report.title));
      if (oilStory?.title !== '유가 하락' || !/브렌트/.test(oilStory.line) || !/에너지\(/.test(oilStory.why.join(' ')) || /Energy/.test(oilStory.why.join(' '))
        || !told.includes('공급 회복에 유가 급락') || told.includes('채권 선물 규정 완화') || told.includes('다운원, 자사주 매입에 급등') || !told.includes('다운원, 가이던스 하향 뒤 하락')
        || account.unexplained[0]?.sym !== 'MYST' || !/동일가중/.test(account.opening) || account.ahead[0]?.label !== '고용보고서') {
        fail(`v59.65: briefing day account broke ${JSON.stringify({ oilStory, told, unexplained: account.unexplained, opening: account.opening })}`);
      }
      // A report posted after the move's session closed is evidence only as a recap that states the move's
      // direction; a new story or filing after the close is not the reason for a move that was already made.
      const late = (id, title, titleKo, at) => ({ id, kind: 'headline', title, titleKo, at, subjects: ['LT1'], rank: 'major', materiality: 40 });
      const lateTold = buildDayAccount({ generatedAt: 'z', sessions: { us: D }, facts: [
        { id: 's:lt1', kind: 'stock-move', subjects: ['LT1'], label: 'Late One', date: D, change: -6, rank: 'major', materiality: 50, explainedBy: ['subject'] },
        late('h:before', 'Late One rating cut', '레이트원 투자의견 하향', `${D}T18:00:00Z`),
        late('h:recap', 'Late One shares fall on margin miss', '레이트원, 마진 부진에 하락', `${D}T22:30:00Z`),
        late('h:filing', 'Late One director files stock sale', '레이트원 이사, 주식 처분 신고', `${D}T21:30:00Z`),
        late('h:night', 'Petition asks Late One board to act', '레이트원 이사회에 청원', '2026-11-03T04:00:00Z')] }).stories[0]?.evidence.map((report) => report.title) || [];
      if (lateTold.join('|') !== '레이트원 투자의견 하향|레이트원, 마진 부진에 하락') fail(`v60.16 after-close reports: only a recap naming the direction stays: ${JSON.stringify(lateTold)}`);
      // A group's named movers are its own leaders (the largest members' moves), not the few members big
      // enough to carry a stock-move fact — "중간값 -7.1%, 가장 많이 움직인 종목은 AVGO -3.9%" cannot be told.
      const groupLine = (leaders) => buildDayAccount({ generatedAt: 'g', sessions: { us: D }, facts: [
        { id: 'g:optics', kind: 'group-move', group: 'theme:optics', label: '광통신', members: ['BIG', 'S1', 'S2', 'S3'], change: -7.1, ...(leaders ? { leaders } : {}), rank: 'lead', materiality: 70 },
        { id: 's:big', kind: 'stock-move', subjects: ['BIG'], label: 'Big Co', change: -3.9, rank: 'minor', materiality: 30 }], links: [] }).stories[0]?.line || '';
      const ledLine = groupLine([{ sym: 'S1', change: -9.48 }, { sym: 'S2', change: -8.79 }, { sym: 'S3', change: -8.48 }]);
      const bareLine = groupLine(null);
      if (!/가장 많이 내린 종목은 S1 -9\.5%, S2 -8\.8%, S3 -8\.5%/.test(ledLine) || /BIG/.test(ledLine) || /가장 많이/.test(bareLine) || !/BIG -3\.9%/.test(bareLine)) {
        fail(`v60.30 group movers: the named movers must be the group's largest, or be worded as its main names ${JSON.stringify({ ledLine, bareLine })}`);
      }
      // The equal-weight sentence follows the sign of both figures — an up day never reads "지수 하락", and a
      // rising equal-weight index never reads "덜 내렸습니다".
      const { indexLine } = await load('src/domain/briefing/day-account.js');
      const breadthOf = (spx, rsp) => indexLine([{ kind: 'price', asset: 'spx', label: 'S&P 500', change: spx }, { kind: 'price', asset: 'rsp', label: 'S&P 500 동일가중', change: rsp }]);
      const breadthWords = { upDay: breadthOf(0.3, 1.4), downRestUp: breadthOf(-0.5, 0.8), downRestLess: breadthOf(-2, -0.9), restWeaker: breadthOf(1.5, 0.5), close: breadthOf(0.3, 0.6) };
      if (/하락|내렸/.test(breadthWords.upDay) || !/더 강했습니다/.test(breadthWords.upDay) || !/지수 하락.*오히려 올랐습니다/.test(breadthWords.downRestUp) || /덜 내렸/.test(breadthWords.downRestUp)
        || !/지수 하락.*덜 내렸습니다/.test(breadthWords.downRestLess) || !/더 약했습니다/.test(breadthWords.restWeaker) || /동일가중 S&P 500은/.test(breadthWords.close)) {
        fail(`v59.93: the equal-weight sentence contradicts the printed index moves ${JSON.stringify(breadthWords)}`);
      }
      // A deal fact (acquirer/target/terms, no label) is told as a story with a title and its
      // terms; no seed kind reaches the list as a bare weight bar.
      const dealAccount = buildDayAccount({ generatedAt: 'y', sessions: { us: D }, facts: [
        { id: 'deal:AAA:BBB', kind: 'deal', subjects: ['AAA', 'BBB'], acquirer: 'AAA', target: 'BBB', payment: 'stock', valueUsd: 2.75e11, premiumPct: 23.9, rank: 'lead', materiality: 75 },
        { id: 's:bbb', kind: 'stock-move', subjects: ['BBB'], label: 'Bee Corp', change: 4, rank: 'minor', materiality: 20, explainedBy: ['subject'] },
        { id: 'x:odd', kind: 'event', rank: 'lead', materiality: 50 }], links: [] });
      const deal = dealAccount.stories.find((story) => story.kind === 'deal');
      const untitled = [...dealAccount.stories, ...dealAccount.more].filter((story) => !story.title);
      if (!deal || !/AAA/.test(deal.title) || !/Bee Corp/.test(deal.title) || !/2,750억 달러/.test(deal.line) || !/23\.9%/.test(deal.line) || untitled.length) {
        fail(`v59.70: briefing deal story broke ${JSON.stringify({ deal, untitled })}`);
      }
      // Glossary group buttons and item tags name the screen 매크로, never 거시.
      const { GLOSSARY_GROUPS, glossaryTagLabel } = await load('src/ui/knowledge/glossary-modal.js');
      const shownGlossary = [...GLOSSARY_GROUPS.map(([group]) => group), ...GLOSSARY_GROUPS.flatMap(([, cats]) => cats.map(glossaryTagLabel))];
      if (shownGlossary.some((label) => /거시/.test(label))) fail(`v59.70: glossary label says 거시 ${JSON.stringify(shownGlossary.filter((label) => /거시/.test(label)))}`);
      // 시장 상태 reads indicators in pairs — an index under its 50-day line with most members above it is a narrow
      // pullback; extreme fear with a calm VIX is not a capitulation; falling yields with widening spreads is growth fear;
      // a day as large as a week is read on the day.
      const { crossReadings } = await load('src/domain/market/regime/cross-readings.js');
      const cdays = []; for (let d = Date.parse('2026-06-01T12:00:00Z'); cdays.length < 80; d += 86400000) { const day = new Date(d); if (![0, 6].includes(day.getUTCDay())) cdays.push(day.toISOString().slice(0, 10)); }
      const chist = cdays.map((date, i) => ({ date, spx: i < 79 ? 5000 : 4800, rsp: 100 + i * 0.2, breadth50: 68, vix: 21, vix3m: 22, fg: 19, tnx: 4.9 - i * 0.02, kospi: i < 79 ? 5000 : 4800, usdkrw: i < 79 ? 1400 : 1410 }));
      const chy = { series: { hyOas: { observations: cdays.map((date, i) => [date, 3 + i * 0.02]) } } };
      const pairs = Object.fromEntries(crossReadings({ history: chist, macroHistory: chy, day: null }).map((row) => [row.id, row.text]));
      if (!/50일선 위 종목 68% — 좁은 조정\(/.test(pairs['trend-breadth'] || '') || !/겁만 난 상태/.test(pairs['volatility-sentiment'] || '') || !/성장 걱정과 맞는/.test(pairs['rates-credit'] || '') || /돈이|자금 이탈/.test(Object.values(pairs).join(' ')) || !/코스피 하루 -4\.0%/.test(pairs['korea-won'] || '')) {
        fail(`v59.66: cross readings broke ${JSON.stringify(pairs)}`);
      }
      // Each screen's lenses carry their basis and reach — a stalled input is named, a market with
      // no data says so, and every lens a screen lists exists with a question, data and a limit.
      const { pageLensReads, PAGE_LENSES, LENS_BY_ID } = await load('src/domain/narrative/lens-registry.js');
      const staleFg = chist.map((row, i) => (i < 60 ? row : { ...row, fg: undefined }));
      const lensReads = pageLensReads('signal', { history: staleFg, macroHistory: chy, nowMs: Date.parse(`${cdays.at(-1)}T22:00:00Z`) });
      const sentimentLens = lensReads.find((lens) => lens.id === 'sentiment');
      const valuationLens = pageLensReads('screener', { screenerRows: [{ market: 'US', pe: 20 }, { market: 'US', pe: null }, { market: 'KR', pe: null }] }).find((lens) => lens.id === 'valuation');
      const unknown = Object.entries(PAGE_LENSES).flatMap(([route, ids]) => ids.filter((id) => !LENS_BY_ID[id]?.question || !LENS_BY_ID[id].data.length || !LENS_BY_ID[id].limits.length).map((id) => `${route}:${id}`));
      if (lensReads[0]?.id !== 'trend' || !/에 멈춤/.test(sentimentLens?.late || '') || valuationLens?.scope !== 'PER 미국 2종목 중 1종목, 한국 1종목 중 0종목' || valuationLens.late !== '한국 재무 없음' || unknown.length) {
        fail(`v59.70: page lenses broke ${JSON.stringify({ sentimentLens, valuationLens, unknown })}`);
      }
      // The stories the market relays reach the screen as counts tied to the scenario engine — no
      // post text is published, a story is never read as one direction (two linked branches are readings A and B), and a
      // much-relayed story whose branch is unmet says attention is not confirmation.
      {
        const { detectNarratives, publishedNarratives } = await load('src/domain/narrative/narratives.js');
        const { buildNarrativeCards } = await load('src/domain/narrative/narrative-cards.js');
        const nowN = Date.parse('2026-11-03T13:00:00Z');
        const post = (id, hoursAgo, text) => ({ id, channel: 'c', datetime: new Date(nowN - hoursAgo * 3600000).toISOString(), summary: text, score: 1 });
        const digest = { current24hItems: [post('a', 2, 'HBM 가격 상승과 마이크론 증설'), post('b', 5, 'D램 계약가 둔화'), post('c', 10, '낸드 재고'), post('d', 30, 'CXMT 증산'), post('e', 50, '유가 급등, 호르무즈')] };
        const found = detectNarratives({ telegramDigest: digest, screener: { data: {} }, nowMs: nowN });
        const memory = found.find((row) => row.id === 'memory-cycle');
        const published = publishedNarratives(found, { nowMs: nowN });
        const item = (id, met, total, gate) => ({ id, title: `${id} 제목 — 설명`, met, total, gate: { met: gate }, status: `조건 충족 ${met}/${total}`, chain: ['a', 'b'], triggers: [], invalidation: [], choices: {}, favored: [], costly: [] });
        const cardsN = buildNarrativeCards({ narratives: published, crossroads: { items: [item('aibust', 3, 4, true), item('reflation', 1, 4, false), item('oilshock', 0, 4, false)] } }).cards;
        const memCard = cardsN.find((card) => card.id === 'memory-cycle');
        const oilCard = cardsN.find((card) => card.id === 'oil-geopolitics');
        if (memory?.telegramCount !== 4 || memory.recentCount !== 3 || memory.trend !== 'rising' || /summary|text|_posts/.test(JSON.stringify(published))
          || !/지표가 더 맞는 쪽은 'aibust 제목'\(조건 충족 3\/4\)이고, 'reflation 제목'은 조건 충족 1\/4/.test(memCard?.line || '') || /맞다면/.test(memCard?.line || '')
          || !/지표로 아직 확인되지 않습니다/.test(oilCard?.line || '') || !/많이 오가는 것과 맞는 것은 다릅니다/.test(oilCard?.line || '')) {
          fail(`v59.70: narratives broke ${JSON.stringify({ memory, mem: memCard?.line, oil: oilCard?.line })}`);
        }
        // A weekend is not a story cooling. Thursday and Friday carry six posts and the weekend none: read on
        // Sunday the trend is 'closed' (the card says 주말 구간, the home line no trend); the same silence on a Thursday is fading.
        {
          const quiet = (nowQ) => {
            const at = (hoursAgo) => ({ id: `q${hoursAgo}`, channel: 'c', datetime: new Date(nowQ - hoursAgo * 3600000).toISOString(), summary: 'D램 계약가 둔화', score: 1 });
            return detectNarratives({ telegramDigest: { current24hItems: [30, 34, 38, 50, 54, 58].map(at) }, screener: { data: {} }, nowMs: nowQ });
          };
          const sunday = quiet(Date.parse('2026-11-15T03:00:00Z')), thursday = quiet(Date.parse('2026-11-12T12:00:00Z'));
          const sundayCard = buildNarrativeCards({ narratives: publishedNarratives(sunday, { nowMs: nowN }), crossroads: { items: [] } }).cards[0];
          if (sunday[0]?.trend !== 'closed' || thursday[0]?.trend !== 'fading' || !/최근 하루 0건\(주말 구간\)/.test(sundayCard?.attention || '')) {
            fail(`v60.16: a weekend with no posts is not a fading story ${JSON.stringify({ sunday: sunday[0]?.trend, thursday: thursday[0]?.trend, card: sundayCard?.attention })}`);
          }
        }
        // v59.74 (site QA 11/7): wire headlines are a source. A "blue wave" burst with no relayed post still forms the
        // politics story, its headline count is capped in the weight, and a headline outside the window is not counted.
        {
          const headline = (title, hoursAgo) => ({ title, pubDate: new Date(nowN - hoursAgo * 3600000).toISOString() });
          const news = [headline("'블루웨이브 쇼크'에 세계증시 시총 증발", 3), headline('Tech stocks plummet after midterm elections', 5),
            headline("Democrats' midterm gains hang over data centers", 6), ...Array.from({ length: 9 }, (_, i) => headline(`Blue wave sell-off ${i}`, 8)),
            headline('Midterm elections preview', 100)];
          const politics = detectNarratives({ telegramDigest: { current24hItems: [] }, screener: { data: {} }, news, nowMs: nowN }).find((row) => row.id === 'us-politics');
          if (politics?.newsCount !== 12 || politics.weight !== 6 || politics.telegramCount !== 0) fail(`v59.74: wire headlines did not form the politics story ${JSON.stringify(politics)}`);
        }
        // v59.70 '바뀐 점': the change is read against the latest earlier KST day, not the minutes-old previous run; a
        // second run the same day replaces today's entry and keeps the same baseline.
        const { narrativeDayLog } = await load('src/domain/narrative/narratives.js');
        const prevN = { log: [{ date: '2026-11-02', ids: ['oil-geopolitics', 'us-politics'] }, { date: '2026-11-03', ids: ['stale'] }] };
        const nowLog = narrativeDayLog(prevN, { stories: [{ id: 'memory-cycle' }, { id: 'oil-geopolitics' }] }, { nowMs: Date.parse('2026-11-03T13:00:00Z') });
        if (nowLog.changes?.since !== '2026-11-02' || nowLog.changes.added.join() !== 'memory-cycle' || nowLog.changes.dropped.join() !== 'us-politics'
          || nowLog.log.length !== 2 || nowLog.log.at(-1).ids.join() !== 'memory-cycle,oil-geopolitics' || narrativeDayLog(null, { stories: [] }).changes !== null) {
          fail(`v59.70: narrative day log broke ${JSON.stringify(nowLog)}`);
        }
        // v59.71 (owner 11/07 '가격 움직임과 거래량'): volume beside the price reads — the S&P 500 card's distribution days,
        // the stock trend's heavy-volume down days / pocket pivots, and the earnings reaction day's turnover ratio.
        const { indexVolumeRead } = await load('src/domain/technical/market-charts.js');
        const { trendVolumeNote } = await load('src/domain/technical/bands.js');
        const { earningsReaction } = await load('src/domain/briefing/event-briefs.js');
        const ddRead = indexVolumeRead([{ date: '2026-11-05', distributionDays: 4 }, { date: '2026-11-06', distributionDays: 7 }], 'spx');
        const downNote = trendVolumeNote({ pctSma50: -6, pctSma200: -3, adrPct: 2, ret5d: -1, heavyDownDays25: 6 });
        const upNote = trendVolumeNote({ pctSma50: 8, pctSma200: 15, adrPct: 2, ret5d: 1, pocketPivots10: 2, heavyDownDays25: 1 });
        const rbars = Array.from({ length: 21 }, (_, i) => ({ date: `2026-10-${String(i + 1).padStart(2, '0')}`, close: 100, volume: 1e6 })).concat([{ date: '2026-10-22', close: 92, volume: 3e6 }]);
        const rx = earningsReaction(rbars, { releaseDate: '2026-10-21', afterClose: true });
        if (ddRead?.count !== 7 || !/분배일\) 7회 — 매도 압력/.test(ddRead.text) || indexVolumeRead([], 'kospi') !== null
          || !/거래량 실린 하락 6일 — 밀릴 때 거래가 붙었습니다/.test(downNote) || !/포켓 피벗\) 2회/.test(upNote) || rx?.firstVolumeRatio !== 3) {
          fail(`v59.71: volume readings broke ${JSON.stringify({ ddRead, downNote, upNote, rx })}`);
        }
        // v59.71 (owner 11/07 '한 줄 추가'): 오늘의 핵심 names the two most relayed stories with counts only — no verdict.
        const { homeNarrativeLine } = await load('src/ui/components/home-day.js');
        const homeLine = homeNarrativeLine({ windowHours: 72, stories: [{ label: '메모리 사이클', telegramCount: 12, trend: 'rising' }, { label: 'AI 투자 회수', telegramCount: 8, trend: 'steady' }, { label: '셋째', telegramCount: 3 }] });
        if (homeLine !== '많이 오가는 이야기 · 메모리 사이클 72시간 12건(24시간 늘어남), AI 투자 회수 8건(24시간 비슷함)' || homeNarrativeLine({ stories: [] }) !== null) fail(`v59.71: home narrative line broke ${homeLine}`);
        // 오늘's 주요 뉴스 leaves out an article 내 종목 뉴스 already lists and fills the slot with the next topic.
        const { homeHeadlines } = await load('src/ui/components/home-day.js');
        const newsRow = (n, topic, score) => ({ title: `엔비디아 기사 ${n} 제목`, titleKo: `엔비디아 기사 ${n} 제목`, link: `https://fixture.invalid/${n}`, topic, score });
        const newsItems = [newsRow(1, 'semis', 90), newsRow(2, 'rates', 80), newsRow(3, 'energy', 70), newsRow(4, 'credit', 60)];
        const newsRoot = { AIO: { buildNewsSurfaceModel: (_route, items) => ({ items }) } };
        const newsStore = { getState: () => ({ news: { items: newsItems } }) };
        const allPicks = homeHeadlines(newsRoot, newsStore, 3).map((row) => row.title);
        const leftOut = homeHeadlines(newsRoot, newsStore, 3, [{ ...newsItems[0] }]).map((row) => row.title);
        if (allPicks.join('|') !== '엔비디아 기사 1 제목|엔비디아 기사 2 제목|엔비디아 기사 3 제목' || leftOut.join('|') !== '엔비디아 기사 2 제목|엔비디아 기사 3 제목|엔비디아 기사 4 제목') fail(`home headlines must skip what 내 종목 뉴스 shows ${JSON.stringify({ allPicks, leftOut })}`);
        // v59.85 (IA review 11/8): 오늘's 다음 일정 is the dated part of 시장 상태's week list, in its order — daily watch rows
        // stay there, an earnings line names its companies, at most three.
        const { homeAheadItems } = await load('src/ui/components/home-ahead.js');
        const ahead = homeAheadItems([
          { kind: 'macro', date: '2026-11-10', when: '11/10(화) 22:30 KST', title: 'CPI (소비자물가)', why: '근원 물가가 다시 오르면 금리 인하 기대가 줄어듭니다.' },
          { kind: 'daily', date: '', when: '매일', title: '하이일드 스프레드', why: 'x' },
          { kind: 'earnings', date: '2026-11-12', when: '11/12(목) 장 마감 후', names: 'CSCO · AMAT', title: 'CSCO · AMAT 실적 (S&P 500 비중 CSCO 0.6% · AMAT 0.4%)', why: 'y' },
          { kind: 'event', date: '2026-11-13', when: '11/13(금)', title: '옵션 만기' },
          { kind: 'event', date: '2026-11-14', when: '11/14(토)', title: '넷째' }
        ]);
        if (ahead.length !== 3 || ahead.some((row) => row.kind === 'daily') || ahead[1].title !== 'CSCO · AMAT 실적' || ahead[0].when !== '11/10(화) 22:30 KST' || ahead[2].why !== '' || homeAheadItems(null).length) fail(`v59.85: home next-event items broke ${JSON.stringify(ahead)}`);
        // v60.56: the leading names' next reports inside ten US sessions join 다음 일정 beside the releases — from the
        // market-mover list only, a reported or passed report left out, the calendar's `upcoming` map read past its week,
        // a name the week already lists not repeated, nothing without rows.
        const { leaderEarnings, leaderAheadItems, leaderEarningsFactLines, LEADER_EARNINGS_PREFIX } = await load('src/domain/briefing/leader-earnings.js');
        const leadNow = Date.parse('2026-11-25T07:00:00Z');
        const leadCal = {
          earnings: [{ symbol: 'NVDA', date: '2026-11-19', hour: 'amc', epsActual: 1.3 }, { symbol: 'DE', date: '2026-11-25', hour: 'bmo', indexWeight: 0.25 }],
          upcoming: { AVGO: '2026-12-09|amc', ORCL: '2026-12-14|', MRVL: '2026-12-01|amc', MU: '2026-12-17|amc', NOW: '2026-11-25|amc' }
        };
        const leadRows = leaderEarnings(leadCal, { nowMs: leadNow });
        const leadItems = leaderAheadItems(leadCal, { nowMs: leadNow });
        const leadFacts = leaderEarningsFactLines(leadCal, { nowMs: leadNow });
        const leadAfter = leaderEarnings(leadCal, { nowMs: Date.parse('2026-11-25T21:30:00Z') });
        if (leadRows.map((row) => `${row.symbol}:${row.date}`).join(',') !== 'NOW:2026-11-25,AVGO:2026-12-09'
          || leadAfter.map((row) => row.symbol).join(',') !== 'AVGO'
          || leadItems[1]?.when !== '12/9(수) 장 마감 후' || leadItems[1]?.title !== '브로드컴 실적'
          || leadFacts.length !== 1 || leadFacts[0] !== `${LEADER_EARNINGS_PREFIX}서비스나우(NOW) 11/25(수) 장 마감 후 · 브로드컴(AVGO) 12/9(수) 장 마감 후`
          || leaderEarnings(null, { nowMs: leadNow }).length || leaderEarnings({ earnings: [], upcoming: {} }, { nowMs: leadNow }).length || leaderEarningsFactLines({}, { nowMs: leadNow }).length) {
          fail(`v60.56: leader earnings broke ${JSON.stringify({ leadRows, leadAfter, leadItems, leadFacts })}`);
        }
        const macroWeek = [
          { kind: 'macro', date: '2026-11-25', when: '11/25(수) 22:30 KST', title: 'PCE', why: 'a' },
          { kind: 'macro', date: '2026-12-01', when: '12/1(화)', title: 'ISM 제조업', why: 'b' },
          { kind: 'macro', date: '2026-12-04', when: '12/4(금)', title: '고용보고서', why: 'c' },
          { kind: 'earnings', date: '2026-12-05', when: '12/5(토)', names: '서비스나우', title: '서비스나우 실적 (S&P 500 비중 0.4%)', why: 'd' }
        ];
        const withLeaders = homeAheadItems(macroWeek, 3, leadItems);
        const leadersNamed = homeAheadItems(macroWeek.slice(3), 3, leadItems);
        if (withLeaders.map((row) => row.title).join('|') !== 'PCE|서비스나우 실적|ISM 제조업|브로드컴 실적'
          || leadersNamed.map((row) => row.title).join('|') !== '서비스나우 실적|브로드컴 실적'
          || homeAheadItems(macroWeek, 3, []).map((row) => row.title).join('|') !== 'PCE|ISM 제조업|고용보고서') {
          fail(`v60.56: 다음 일정 with leader reports broke ${JSON.stringify({ withLeaders, leadersNamed })}`);
        }
        const slot = { kind: 'earnings', date: '2026-11-27', when: '11/27 장후', slot: 2 };
        const sameSlot = homeAheadItems([{ ...slot, names: 'AMD' }], 3, [{ ...slot, names: 'AMD · MU', symbols: ['AMD', 'MU'] }]).map((row) => row.title);
        if (sameSlot.join('|') !== 'AMD 실적|MU 실적') fail(`v60.66: a leader line keeps the names the week list does not show (AMD named, MU still coming): ${sameSlot.join('|')}`);
        // v60.56: 종목 머리's market tie — the move against its primary theme's same-session median and its market's index
        // of the same session, and the rebound from the opening's low on the stock's own closes; a value of another session
        // is never compared, a missing part is left out.
        const { stockSessionTie } = await load('src/domain/entity/stock-session-tie.js');
        const tieSession = '2026-11-24';
        const tieTheme = [{ id: 'semiconductor', nameKr: '반도체', leaders: ['NVDA', 'AMD', 'MU', 'AVGO', 'SNDK'] }];
        const tieRows = [['NVDA', -5.86], ['AMD', -8.86], ['MU', -11.01], ['AVGO', -7.9], ['SNDK', -2.72, '2026-11-19']]
          .map(([sym, ret1d, date]) => ({ sym, ret1d, factorSessionDate: date || tieSession }));
        const tieHistory = [{ date: '2026-11-20', ndx: 25028.98, kospi: 4800 }, { date: '2026-11-21', ndx: 25600, kospi: 4750 }, { date: '2026-11-23', ndx: 26746.1, kospi: 4708.54 }, { date: '2026-11-24', ndx: 26214.17, kospi: 5006.03 }];
        const tieBars = [['2026-11-19', 150], ['2026-11-20', 100], ['2026-11-21', 110], ['2026-11-23', 123.8], ['2026-11-24', 113.6]].map(([time, close]) => ({ time, close }));
        const tieRow = { factorSessionDate: tieSession, ret1d: -5.86 };
        const tie = stockSessionTie({ symbol: 'NVDA', row: tieRow, themes: tieTheme, themeId: 'semiconductor', rows: tieRows, history: tieHistory, low: { date: '2026-11-20' }, bars: tieBars });
        const tieNoRebound = stockSessionTie({ symbol: 'NVDA', row: tieRow, themes: tieTheme, themeId: 'semiconductor', rows: tieRows, history: tieHistory, low: null, bars: tieBars });
        const tieNoTheme = stockSessionTie({ symbol: 'NVDA', row: tieRow, themes: [], themeId: null, rows: tieRows, history: tieHistory });
        const tieOtherSession = stockSessionTie({ symbol: 'NVDA', row: { factorSessionDate: '2026-11-25', ret1d: -1 }, themes: tieTheme, themeId: 'semiconductor', rows: tieRows, history: tieHistory });
        const tieHigh = stockSessionTie({ symbol: 'NVDA', row: tieRow, history: tieHistory, low: { date: '2026-11-20' }, bars: [...tieBars.slice(0, 4), { time: tieSession, close: 130 }] });
        const tieKr = stockSessionTie({ symbol: '000660.KS', row: { factorSessionDate: tieSession, ret1d: 6.73 }, themes: [{ id: 'semi', nameKr: '반도체 / HBM', subThemes: [{ name: '반도체 / HBM', tickers: ['000660.KS', '005930.KS', '042700.KS'] }] }], themeId: 'semi',
          rows: [['000660.KS', 6.73], ['005930.KS', 6.7], ['042700.KS', 7.1]].map(([sym, ret1d]) => ({ sym, ret1d, factorSessionDate: tieSession })), history: tieHistory });
        if (tie?.text !== '반도체 테마 -8.4%보다 덜 내렸고 나스닥 100 -2.0%보다 더 내렸습니다. 11/20 저점 뒤 +23.8% 올랐다가 그 가운데 43%를 되돌렸습니다.'
          || tie.parts.theme.count !== 4 || !tie.claims.length
          || tieNoRebound?.text !== '반도체 테마 -8.4%보다 덜 내렸고 나스닥 100 -2.0%보다 더 내렸습니다.'
          || tieNoTheme?.text !== '나스닥 100 -2.0%보다 더 내렸습니다.'
          || tieOtherSession !== null
          || tieHigh?.text !== '나스닥 100 -2.0%보다 더 내렸습니다. 11/20 저점 뒤 +30.0% 올라 그 뒤 가장 높은 종가로 마감했습니다.'
          || tieKr?.text !== '반도체 / HBM 테마 +6.7%와 같은 폭으로 움직였고 코스피 +6.3%보다 더 올랐습니다.'
          || stockSessionTie({ symbol: 'NVDA', row: tieRow }) !== null) {
          fail(`v60.56: 종목 market tie broke ${JSON.stringify({ tie: tie?.text, tieNoRebound: tieNoRebound?.text, tieNoTheme: tieNoTheme?.text, tieOtherSession, tieHigh: tieHigh?.text, tieKr: tieKr?.text })}`);
        }
        const { reboundFromLow } = await load('src/domain/entity/stock-session-tie.js');
        const sharedPeak = reboundFromLow([{ time: '2026-11-23', close: 100 }, { time: '2026-11-24', close: 110 }, { time: '2026-11-25', close: 110 }], { date: '2026-11-23' }, '2026-11-25');
        if (sharedPeak?.kind !== 'new-high') fail(`v60.66: a close equal to the earlier peak is the highest close since the low, not a 0% give-back: ${JSON.stringify(sharedPeak)}`);
        // 종목 머리's earnings line: the four-week revisions, the expected EPS change and the next report beside the month's
        // price move, with the 재무 흐름 point's own price-against-revisions rule choosing the meaning; a missing part is left
        // out, a stale estimate or no estimate gives no line.
        const { stockEarningsTie } = await load('src/domain/entity/stock-earnings-tie.js');
        const earnNow = Date.parse('2026-11-25T07:00:00Z');
        const earnRow = (ret1m) => ({ factorSessionDate: '2026-11-24', valuationPrice: 150, ret1m });
        const earnEst = (up4w, down4w, more = {}) => ({ asOf: '2026-11-25T06:00:00Z', fwd: { from: '2027-01', to: '2027-10', eps: 12, minEstimates: 10, up4w, down4w }, trailing: { eps: 10 }, ...more });
        const earnCal = { earnings: [], upcoming: { NVDA: '2026-12-17|amc' } };
        const earn = (ret1m, up, down, calendar = earnCal, more) => stockEarningsTie({ symbol: 'NVDA', row: earnRow(ret1m), estimate: earnEst(up, down, more), calendar, nowMs: earnNow })?.text ?? null;
        const earnHead = '이익 전망: 최근 4주 상향 {u}건·하향 {d}건, 향후 4개 분기 EPS 예상은 직전 4개 분기보다 +20%.';
        const earnHeadOf = (u, d) => earnHead.replace('{u}', u).replace('{d}', d);
        const earnDate = ' 다음 실적 12/17(목) 장 마감 후.';
        const earnCases = {
          downUp: [earn(-12, 9, 1), `${earnHeadOf(9, 1)} 주가는 내렸지만 전망은 올라가는 중이라, 내린 것은 이익이 아니라 주가에 붙는 값입니다.${earnDate}`],
          downDown: [earn(-12, 1, 6), `${earnHeadOf(1, 6)} 주가와 이익 전망이 함께 내려가는 중입니다.${earnDate}`],
          upDown: [earn(8, 0, 3), `${earnHeadOf(0, 3)} 주가는 올랐는데 전망은 내려가는 중이라, 값 부담이 커지는 쪽입니다.${earnDate}`],
          upUp: [earn(8, 5, 0), `${earnHeadOf(5, 0)} 주가와 이익 전망이 함께 올라가는 중입니다.${earnDate}`],
          // Under either floor (a 3% month, a net of one revision) there is no direction and no meaning sentence.
          flatPrice: [earn(3, 9, 1), `${earnHeadOf(9, 1)}${earnDate}`],
          thinNet: [earn(-12, 2, 1), `${earnHeadOf(2, 1)}${earnDate}`],
          noRevisions: [earn(-12, 0, 0), `이익 전망: 최근 4주 추정치 수정 없음, 향후 4개 분기 EPS 예상은 직전 4개 분기보다 +20%.${earnDate}`],
          revisionsUnknown: [earn(-12, null, null), `이익 전망: 향후 4개 분기 EPS 예상은 직전 4개 분기보다 +20%.${earnDate}`],
          // A forward sum 30% or more under the trailing one is not compared (consensusView basisGap): no growth clause.
          noGrowth: [earn(-12, 9, 1, earnCal, { trailing: { eps: 20 } }), `이익 전망: 최근 4주 상향 9건·하향 1건. 주가는 내렸지만 전망은 올라가는 중이라, 내린 것은 이익이 아니라 주가에 붙는 값입니다.${earnDate}`],
          noDate: [earn(-12, 1, 6, null), `${earnHeadOf(1, 6)} 주가와 이익 전망이 함께 내려가는 중입니다.`],
          pastDate: [earn(-12, 1, 6, { earnings: [{ symbol: 'NVDA', date: '2026-11-19', hour: 'amc', epsActual: 1.3 }], upcoming: {} }), `${earnHeadOf(1, 6)} 주가와 이익 전망이 함께 내려가는 중입니다.`],
          dateOnly: [earn(-12, null, null, earnCal, { trailing: { eps: 20 } }), '다음 실적 12/17(목) 장 마감 후.'],
          nothing: [earn(-12, null, null, null, { trailing: { eps: 20 } }), null],
          stale: [earn(-12, 9, 1, earnCal, { asOf: '2026-10-01T00:00:00Z' }), null]
        };
        const earnClaims = stockEarningsTie({ symbol: 'NVDA', row: earnRow(-12), estimate: earnEst(9, 1), calendar: earnCal, nowMs: earnNow })?.claims || [];
        const earnBroken = Object.entries(earnCases).filter(([, [got, want]]) => got !== want);
        if (earnBroken.length || earnClaims.length !== 3
          || stockEarningsTie({ symbol: '000660.KS', row: earnRow(-12), estimate: null, calendar: earnCal, nowMs: earnNow }) !== null) {
          fail(`v60.57 stock-earnings: 종목 earnings line broke ${JSON.stringify(Object.fromEntries(earnBroken))} claims=${earnClaims.length}`);
        }
        // v59.71 (quant review): the reverse DCF prices the close on the same row's split-adjusted count; the Sahm windows are
        // calendar months that tolerate one skipped release; sentiment ranks with the shared percentile convention.
        const { reverseDcfInputs, reverseDcfAnchor, impliedGrowthAnchorText, rdChangeText } = await load('src/domain/fundamental/analysis-read.js');
        // v60.73: the anchor and the R&D reading are the domain's (the card only places them).
        const anchorFacts = reverseDcfAnchor([{ periodEnd: '2021-12-31', revenue: 100 }, { periodEnd: '2022-12-31', revenue: 120 }, { periodEnd: '2023-12-31', revenue: 150 }, { periodEnd: '2024-12-31', revenue: 180 }], 6);
        if (anchorFacts.spanYears !== 3 || Math.abs(anchorFacts.fcfMargin - 6 / 180) > 1e-12 || !/낮은 가정/.test(impliedGrowthAnchorText({ state: 'ready', growth: 0.1 }, anchorFacts)) || impliedGrowthAnchorText({ state: 'invalid' }, anchorFacts) !== '') fail('v60.73 reverse-DCF anchor: span, margin, lower-than-revenue sentence, empty unless solved');
        const { themeBenchmarkRead } = await load('src/domain/themes/theme-day-read.js');
        if (!/^SMH\(테마 대표 ETF\)는 당일 시장\(SPY\)보다 \+1\.00%p.*강했습니다/.test(themeBenchmarkRead({ ownSymbol: 'SMH', themePct: 2, benchmarkSymbol: 'SPY', benchmarkPct: 1, selfCompare: true }))
          || !/비교하지 않습니다/.test(themeBenchmarkRead({ ownSymbol: 'SMH', themePct: 2, benchmarkSymbol: null, benchmarkPct: null, selfCompare: true }))
          || !/비슷했습니다/.test(themeBenchmarkRead({ ownSymbol: 'XLK', themePct: 1.2, benchmarkSymbol: 'XLK', benchmarkPct: 1, selfCompare: false }))
          // v60.73: against its own ETF the sentence names that ETF; "시장보다 강했습니다" claimed a market comparison it never made.
          || !/당일은 XLK보다 강했습니다/.test(themeBenchmarkRead({ ownSymbol: 'XLK', themePct: 2, benchmarkSymbol: 'XLK', benchmarkPct: 1, selfCompare: false }))
          || /시장/.test(themeBenchmarkRead({ ownSymbol: 'XLK', themePct: 2, benchmarkSymbol: 'XLK', benchmarkPct: 1, selfCompare: false }))) fail('v60.73 theme benchmark read: self-compare moves to SPY, skips without SPY, ±0.5%p is 비슷');
        const { marginGapText, netCashScopeNote } = await load('src/domain/fundamental/analysis-read.js');
        const ladder = (op, net) => [{ id: 'gross', value: 60 }, { id: 'operating', value: op }, { id: 'net', value: net }];
        if (marginGapText({ ladder: ladder(30, 24), capital: { sbcRatio: 12 } }) !== '영업이익률과 순이익률의 차이 6.0%p는 이자·세금·영업 밖 손익입니다. 주식보상이 매출의 10% 이상이라, 현금흐름에 더해지는 비현금 비용이지만 주식 수를 늘리는 실제 비용으로 함께 봅니다.'
          || !/영업 밖 이익이 있었던 해/.test(marginGapText({ ladder: ladder(10, 15), capital: {} })) || !/1년 안에 갚을 몫 포함/.test(netCashScopeNote({ debtCurrent: 'included' }))) fail('v60.73 margin card reading and net-cash scope note come from analysis-read');
        if (!/매출이 연구개발비보다 더 빨리 늘어난/.test(rdChangeText({ first: { label: 'FY21', ratio: 0.1, rd: 10 }, latest: { label: 'FY24', ratio: 0.08, rd: 14 }, deltaPp: -2 }))) fail('v60.73 R&D reading: a falling ratio with rising spend is revenue outgrowing it');
        const dcfNow = Date.parse('2026-11-07T00:00:00Z');
        const dcfArgs = { history: [{ periodEnd: '2026-06-30', operatingCashFlow: 5e9, capex: 1e9 }], fundamentals: { sharesOutstanding: 100e6, sharesObservedAt: '2026-08-01', observedAt: '2026-06-30' }, nowMs: dcfNow };
        const splitDcf = reverseDcfInputs({ ...dcfArgs, close: { value: 50, date: '2026-11-06', shares: 800e6 } });
        const filedDcf = reverseDcfInputs({ ...dcfArgs, close: { value: 50, date: '2026-11-06' } });
        const { sahmGap } = await load('src/domain/macro/macro-read.js');
        const unemp = Array.from({ length: 18 }, (_, i) => ({ date: new Date(Date.UTC(2025, i, 1)).toISOString().slice(0, 10), value: i >= 15 ? 4.6 : 4 })).filter((_, i) => i !== 9);
        const sahm = sahmGap(unemp);
        const { sentimentRank } = await load('src/domain/macro/macro-signals.js');
        const sent = sentimentRank([...Array.from({ length: 35 }, (_, i) => ({ date: `2023-${String(i % 12 + 1).padStart(2, '0')}-01`, value: 60 + i })), { date: '2026-01-01', value: 10 }]);
        if (splitDcf.marketValue !== 40e9 || splitDcf.sharesBasis !== 'screener-row' || filedDcf.marketValue !== 5e9
          || !(sahm && Math.abs(sahm.value - 0.6) < 1e-9 && sahm.date === '2026-06-01') || sent?.percentile !== 0) {
          fail(`v59.71: split-adjusted DCF / Sahm calendar months / sentiment percentile broke ${JSON.stringify({ splitDcf: splitDcf.marketValue, filedDcf: filedDcf.marketValue, sahm, sent: sent?.percentile })}`);
        }
      }
      // Each pair is also a 2x2 map; the dot's cell must agree with the sentence (a narrow pullback sits in
      // 좁은 조정, falling yields with widening spreads in 성장 걱정), and the day's lead story carries its direction.
      const cell = (map) => map && map.cells[(map.y >= 0.5 ? 2 : 0) + (map.x >= 0.5 ? 1 : 0)];
      const maps = Object.fromEntries(crossReadings({ history: chist, macroHistory: chy, day: null }).map((row) => [row.id, cell(row.map)]));
      if (maps['trend-breadth'] !== '좁은 조정' || maps['rates-credit'] !== '성장 걱정' || oilStory.direction !== -1) {
        fail(`v59.69: cross maps / story direction broke ${JSON.stringify({ maps, direction: oilStory.direction })}`);
      }
      // Why a stock moved after its report — a beat with a weak outlook reads as guidance (mixed numbers are not the
      // cause), a move matched by its group is the market's, a +40% run-up into a beat that fell is priced in.
      const { reactionRead } = await load('src/domain/briefing/reaction-read.js');
      const rh = [{ date: '2026-10-29', soxx: 100, spx: 100 }, { date: '2026-10-30', soxx: 93, spx: 99.7 }];
      // Step 2: a figure carries the reported value and the estimate it is compared with, as stored briefs do.
      const fig = (metric, surprisePct, extra = {}) => ({ metric, label: metric === 'eps_diluted' && extra.actualBasis === 'adjusted' ? '조정 희석 EPS' : metric,
        value: metric === 'eps_diluted' ? `$${(100 * (1 + surprisePct / 100)).toFixed(2)}` : '$1 billion', estimate: { value: 100, surprisePct, basis: 'provider-consensus-reference', ...extra } });
      const reaction = (pct, latestDate = '2026-10-30') => ({ baseDate: '2026-10-29', firstDate: '2026-10-30', firstPct: pct, latestDate, latestPct: pct });
      const intc = reactionRead({ layer: 'ai-core', figures: [fig('revenue', -1.7), fig('eps_diluted', 30, { actualBasis: 'adjusted' })], guidance: [], reasons: { points: [{ text: '다음 분기 매출·이익 전망이 시장 예상에 못 미쳐 우려를 키웠다.' }] }, reaction: reaction(-28.6) }, { history: rh });
      const nvt = reactionRead({ layer: 'chips-compute', figures: [fig('revenue', 3), fig('eps_diluted', 4)], guidance: [{ text: '연간 전망 제시' }], reasons: { points: [] }, reaction: reaction(-8.8) }, { history: rh });
      const run = reactionRead({ layer: 'limited', figures: [fig('revenue', 3), fig('eps_diluted', 4)], guidance: [], reasons: { points: [] }, reaction: reaction(-9) }, { history: rh, row: { factorSessionDate: '2026-10-30', ret3m: 27.4 } });
      if (intc?.kind !== 'guidance' || nvt?.kind !== 'with-market' || run?.kind !== 'priced-in' || run.steps.find((step) => step.id === 'run-up')?.value !== '발표 전 3개월 +40%') {
        fail(`v59.69: reaction reading broke ${JSON.stringify({ intc: intc?.kind, nvt: nvt?.kind, run: run && { kind: run.kind, steps: run.steps } })}`);
      }
      // SOXX is the group only for chip layers (an oil major reads against the S&P 500); a kept outlook is not weak;
      // a company cut is 하향, a reported shortfall against the estimate 하회.
      const xom = reactionRead({ layer: 'power-energy', figures: [fig('revenue', 3), fig('eps_diluted', 4)], guidance: [], reasons: { points: [] }, reaction: reaction(-8.8) }, { history: rh });
      const kept = reactionRead({ layer: 'limited', figures: [], guidance: [], reasons: { points: [{ text: '연간 가이던스를 유지했다.' }] }, reaction: reaction(-5) }, { history: rh });
      const cut = reactionRead({ layer: 'limited', figures: [], guidance: [{ text: '연간 매출 전망 하향' }], reasons: { points: [] }, reaction: reaction(-5) }, { history: rh });
      if (xom?.kind === 'with-market' || !/S&P 500/.test(xom?.steps.find((step) => step.id === 'market')?.value || '') || kept?.steps.some((step) => step.id === 'guidance')
        || cut?.steps.find((step) => step.id === 'guidance')?.value !== '가이던스 하향' || intc?.steps.find((step) => step.id === 'guidance')?.value !== '가이던스 하회') {
        fail(`v59.70: reaction benchmark/guidance labels broke ${JSON.stringify({ xom: xom?.steps, kept: kept?.steps, cut: cut?.steps, intc: intc?.steps })}`);
      }
      const tln = reactionRead({ layer: 'limited', figures: [fig('eps_diluted', -68)], guidance: [{ text: '2027년 전망 상향' }], reasons: { points: [] }, reaction: reaction(6) }, { history: rh });
      // Step 1: a history row that repeats the previous close (11/03 carrying 11/02) is not that date's close — the
      // reaction's market rung is unknown rather than 0.0%, and every surprise % is the one shared formula.
      const { closeMoveBetween } = await load('src/domain/market/session/close-series.js');
      const { surprisePct } = await load('src/domain/shared/number.js');
      const carried = [{ date: '2026-11-02', spx: 7541.4, fieldMeta: { spx: { sessionDate: '2026-11-02' } } }, { date: '2026-11-03', spx: 7541.4, fieldMeta: { spx: { sessionDate: '2026-11-02' } } }];
      const flat = reactionRead({ layer: 'limited', figures: [fig('eps_diluted', 5)], guidance: [], reasons: { points: [] }, reaction: { baseDate: '2026-11-02', firstDate: '2026-11-03', firstPct: -6, latestDate: '2026-11-03', latestPct: -6 } }, { history: carried });
      if (closeMoveBetween(carried, 'spx', '2026-11-02', '2026-11-03', { exactTo: true }) !== null || flat?.steps.some((step) => step.id === 'market')
        || !(Math.abs(closeMoveBetween(rh, 'soxx', '2026-10-29', '2026-10-30', { exactTo: true })?.pct + 7) < 1e-9)
        || surprisePct(110, 100) !== 10 || surprisePct(-0.5, -1) !== 50 || surprisePct(1, 0) !== null || surprisePct(null, 1) !== null) {
        fail(`v59.70: carried closes must not read as a flat move, surprise % must be the shared formula ${JSON.stringify(flat?.steps)}`);
      }
      if (tln?.kind !== 'guidance-up') fail(`v59.70: an up-move on a raised outlook with an EPS miss is not 호실적 반영, got ${tln?.kind}`);
      const gapBrief = { layer: 'limited', figures: [], guidance: [], reasons: { points: [] }, reaction: { baseDate: '2026-11-27', firstDate: '2026-11-30', firstPct: 10, latestDate: '2026-11-30', latestPct: 10 } };
      const fullIndex = [{ date: '2026-11-25', spx: 100 }, { date: '2026-11-27', spx: 120 }, { date: '2026-11-30', spx: 110 }];
      const gapRead = reactionRead(gapBrief, { history: fullIndex.filter((row) => row.date !== '2026-11-27') });
      if (reactionRead(gapBrief, { history: fullIndex })?.kind !== 'unexplained' || gapRead?.kind === 'with-market' || gapRead?.bench !== null) fail(`v60.52 reaction: an index bar missing on the base date leaves the market rung empty, not 11/25→11/30 (${gapRead?.kind} ${gapRead?.bench})`);
      const cellsOf = await load('src/domain/briefing/reaction-read.js');
      const missedCell = cellsOf.earningsCellLines(cellsOf.earningsCells({ kind: 'earnings', figures: [], guidance: [], reaction: { basis: 'close', baseDate: '2026-11-25', firstMissing: '2026-11-27', latestDate: '2026-11-30', latestPct: 10, sessions: 1 } }))?.at(-1);
      if (missedCell?.lines.join(' / ') !== '첫 거래일 종가 없음 / 11/30까지 +10.0%') fail(`v60.52 reaction cell: an unconfirmed first session names the dated move, not 없음 (${JSON.stringify(missedCell)})`);
      // Step 2: one surprise per report. An annual revenue line is not compared with the quarter's estimate (AAPL
      // $479B read +314.1%); the provider's same-basis actual (the number 오늘 prints) wins over the brief's GAAP line
      // (AAPL $2.10 +3.6% → $2.05 +1.1%); the reaction read and the briefing line read the same function.
      const { figureSurprise } = await load('src/domain/briefing/event-briefs.js');
      const { resultVerdict } = await load('src/domain/briefing/reaction-read.js');
      const aaplFigures = [
        { metric: 'revenue', label: '분기 매출', value: '$114.5 billion', estimate: { value: 115660327009, surprisePct: -1, basis: 'provider-consensus-reference', providerActual: 114477000000 } },
        { metric: 'revenue', label: '연간 매출', value: '$479 billion', estimate: { value: 115660327009, surprisePct: 314.1, basis: 'provider-consensus-reference' } },
        { metric: 'eps_diluted', label: '희석 EPS', value: '$2.10', estimate: { value: 2.0267, surprisePct: 3.6, basis: 'provider-consensus-reference', actualBasis: 'reported', providerActual: 2.05 } }
      ];
      const annual = figureSurprise(aaplFigures[1], aaplFigures);
      const aaplEps = figureSurprise(aaplFigures[2], aaplFigures);
      const noProvider = figureSurprise({ ...aaplFigures[2], estimate: { ...aaplFigures[2].estimate, providerActual: undefined } }, aaplFigures);
      const verdict = resultVerdict(aaplFigures);
      if (annual !== null || aaplEps?.pct !== 1.1 || aaplEps?.note !== '(조정 $2.05 기준)' || noProvider?.pct !== 3.6 || noProvider?.note !== '(보고 기준)'
        || verdict.revenuePct !== -1 || verdict.epsPct !== 1.1 || verdict.eps !== 'beat') {
        fail(`v59.70: one surprise per report broke ${JSON.stringify({ annual, aaplEps, noProvider, verdict })}`);
      }
      // One period rule on every metric — a stored annual EPS (POWL 연간 $6.04 read +40.3%) or cumulative row
      // (RGTI 첫 9개월 매출 read −60.7%) carries no surprise; a row naming no period, or 2026 회계연도 4분기, is the quarter.
      const { figurePeriod } = await load('src/domain/briefing/event-briefs.js');
      const est = (value, providerActual) => ({ value, surprisePct: 1, basis: 'provider-consensus-reference', providerActual });
      const periodRows = [
        { metric: 'eps_diluted', label: '연간 희석 EPS', value: '$6.04', estimate: est(1.5893, 2.23) },
        { metric: 'revenue', label: '첫 9개월 매출', value: '$10.9 million', estimate: est(3589808, 1411000) },
        { metric: 'revenue', label: '매출', value: '$10.9 million', quote: 'Total revenues for the nine months ended September 30, 2026 were $10.9 million', estimate: est(3589808, 1411000) },
        { metric: 'revenue', label: '2026 회계연도 매출', value: '$2 billion', estimate: est(5e8) },
        { metric: 'revenue', label: '상반기 매출', value: '$2 billion', estimate: est(5e8) },
        { metric: 'eps_diluted', label: '2026 회계연도 4분기 희석 EPS', value: '$2.23', estimate: est(1.5893, 2.23) },
        { metric: 'revenue', label: '매출', value: '$1.4 million', estimate: est(3589808, 1411000) }];
      const periods = periodRows.map(figurePeriod).join(',');
      const reads = periodRows.map((row) => figureSurprise(row, [row])?.pct ?? null);
      if (periods !== 'annual,cumulative,cumulative,annual,cumulative,quarter,' || JSON.stringify(reads) !== JSON.stringify([null, null, null, null, null, 40.3, -60.7])) {
        fail(`v60.46: annual and cumulative rows must not be compared with the quarter's estimate ${JSON.stringify({ periods, reads })}`);
      }
      // The consensus is the whole company's revenue — a part of it (APPN 전문 서비스 매출 −78.8%, CEVA 로열티 매출,
      // 구독 매출) carries no surprise; total-revenue names with period words (3분기 순매출, 총매출, 매출 및 수익, Net sales) do.
      const scopeRows = ['3분기 전문 서비스 매출', '로열티 매출', '라이선싱 및 관련 매출', '클라우드 구독 매출', '구독 매출', '데이터센터 매출', 'Subscription revenue',
        '3분기 순매출', '총매출', '매출 및 수익', '2026년 3분기 매출', 'Net sales', '매출']
        .map((label) => figureSurprise({ metric: 'revenue', label, value: '$2 billion', estimate: est(1e9) }, [])?.pct ?? null);
      if (JSON.stringify(scopeRows) !== JSON.stringify([null, null, null, null, null, null, null, 1, 1, 1, 1, 1, 1])) {
        fail(`v60.46: a revenue line that is a part of revenue must not be compared with the total-revenue consensus ${JSON.stringify(scopeRows)}`);
      }
      // Step 4: 종목's four cells read the same comparison; "전망은 시장 기대보다 낮아" is 가이던스 하회, not 신중.
      const { earningsCells } = await load('src/domain/briefing/reaction-read.js');
      const aaplBrief = { kind: 'earnings', figures: aaplFigures, guidance: [], reasons: { points: [{ text: '분기 실적은 예상치를 웃돌았지만, 연말 분기 매출총이익률 전망은 시장 기대보다 낮아 실적 호재를 상쇄했습니다.' }] },
        reaction: { firstDate: '2026-11-03', firstPct: -1.9, latestPct: -1.9, sessions: 1 } };
      const four = earningsCells(aaplBrief);
      if (four?.compared.map((row) => `${row.metric}:${row.pct}`).join(',') !== 'revenue:-1,eps:1.1' || four.outlook !== '가이던스 하회' || four.reaction?.firstPct !== -1.9
        || earningsCells({ kind: 'fomc' }) !== null || earningsCells({ kind: 'earnings', figures: [] }) !== null) {
        fail(`v59.70: earnings four cells broke ${JSON.stringify(four)}`);
      }
      // Release bands — with core PCE above 2.5% a 25만 jobs report is a burden (cuts wait), near target it is
      // growth; core CPI 0.33% is 끈적함. v60.16: unemployment up 0.2%p is 급랭 only when payrolls are also under the
      // slow line (the two-condition trigger of macro-crossroads); with payrolls above it the band stays and the read notes it.
      const { releaseZones } = await load('src/domain/macro/release-zones.js');
      const hot = (inflationFirst) => releaseZones('us-nfp', null, { actuals: { 'us-nfp': { period: '2026-09-01', payroll: 250, unempDelta: 0 } }, regime: { inflationFirst, corePceYoY: inflationFirst ? 3.1 : 2.1 } }).latest;
      const jobs = (payroll) => releaseZones('us-nfp', null, { actuals: { 'us-nfp': { period: '2026-09-01', payroll, unempDelta: 0.2 } }, regime: null }).latest;
      const sahm = jobs(60), steady = jobs(120);
      const cpi = releaseZones('us-cpi', null, { actuals: { 'us-cpi': { period: '2026-09-01', coreMoM: 0.33 } }, regime: null }).latest;
      const crossroadsSource = readFileSync(new URL('../src/domain/scenarios/macro-crossroads.js', import.meta.url), 'utf8');
      if (/payroll (?:<|>=?) (?:50|75|200)\b/.test(crossroadsSource) || !/JOB = RULES\.payrollPrintK/.test(crossroadsSource)) fail('v60.16 the payroll trigger lines come from RULES.payrollPrintK');
      if (hot(true).tone !== 'burden' || hot(false).tone !== 'good' || sahm.label !== '급랭' || steady.label !== '완만' || !/실업률이 0\.2%p 올라/.test(steady.read) || cpi.label !== '끈적함') {
        fail(`v59.69: release zones broke ${JSON.stringify({ hotFirst: hot(true), hotNear: hot(false), sahm, steady, cpi })}`);
      }
      // 홈's movers — lead/major or a large index pull, ranked by rank then materiality, each symbol once.
      const { keyStocks } = await load('src/ui/components/home-day.js');
      const movers = keyStocks({ facts: [
        { kind: 'stock-move', rank: 'minor', materiality: 9, subjects: ['SMALL'], change: 4 },
        { kind: 'stock-move', rank: 'major', materiality: 5, subjects: ['AMD'], change: -6 },
        { kind: 'stock-move', rank: 'lead', materiality: 3, subjects: ['NVDA'], change: -4, indexBp: -22 },
        { kind: 'stock-move', rank: 'minor', materiality: 2, subjects: ['AAPL'], change: -1.5, indexBp: -9 },
        { kind: 'stock-move', rank: 'major', materiality: 4, subjects: ['NVDA'], change: -4 },
        { kind: 'sector-move', rank: 'lead', materiality: 9, subjects: ['SMH'], change: -3 },
      ] }).map((row) => row.sym).join(',');
      if (movers !== 'NVDA,AMD,AAPL') fail(`v59.67: home movers must be NVDA,AMD,AAPL, got ${movers}`);
    }
    // Chart levels — 50-day line, closing high, six-month support, and a double top read at its neck (testing, broken).
    const { indexLevel, levelsRead } = await load('src/domain/market/indices/index-levels.js');
    const synth = (tail) => {
      const values = [...Array.from({ length: 40 }, (_, i) => 100 + i), ...Array.from({ length: 30 }, (_, i) => 139 - i), ...Array.from({ length: 30 }, (_, i) => 110 + i), ...tail];
      const start = Date.parse('2026-01-05T12:00:00Z'); const rows = []; let day = 0;
      for (const value of values) { let d; do { d = new Date(start + day++ * 86400000); } while ([0, 6].includes(d.getUTCDay())); const date = d.toISOString().slice(0, 10); rows.push({ date, smh: value, fieldMeta: { smh: { sessionDate: date } } }); }
      return rows;
    };
    const testing = indexLevel(synth(Array.from({ length: 30 }, (_, i) => 139 - i)), 'smh');
    const broken = indexLevel(synth(Array.from({ length: 34 }, (_, i) => 139 - i)), 'smh');
    if (testing?.doubleTop?.state !== 'testing' || broken?.doubleTop?.state !== 'broken' || !(broken.fromHighPct < -10) || !(broken.vsMa50Pct < 0)
      || !/쌍봉이 완성/.test(levelsRead([{ ...broken, label: '반도체(SMH)' }])) || !/쌍봉 완성 여부/.test(levelsRead([{ ...testing, label: '반도체(SMH)' }]))) fail('v59.62: chart levels must read a double top as testing at the neck and broken 1% under it');
    // v60.68 (live audit of the 11/27 early close): the support is the lowest close of six months before the latest
    // session — leaving two weeks out named 11/5 as the lowest while 11/20 stood 6% under it.
    const lowLate = indexLevel(synth([...Array.from({ length: 20 }, (_, i) => 139 - i), 90, 95, 100]), 'smh');
    if (lowLate?.support?.value !== 90 || !/로 지금보다 10\.0% 아래입니다/.test(levelsRead([{ ...lowLate, label: '반도체(SMH)' }]))) fail(`v60.68: the six-month low includes the latest two weeks and its distance is measured down from the close: ${JSON.stringify(lowLate?.support)}`);
    {
      const { barsFromYahoo } = await load('src/data/chart-bars.js');
      const t0 = Date.parse('2026-11-25T14:30:00Z') / 1000, t1 = Date.parse('2026-11-27T14:30:00Z') / 1000;
      const payload = (quoteAt) => ({ timestamps: [t0, t1], opens: [10, 11], highs: [12, 13], lows: [9, 10], closes: [11, null], volumes: [1, 1], meta: { exchangeTimezoneName: 'America/New_York', regularMarketPrice: 12.5, regularMarketTime: quoteAt } });
      const filled = barsFromYahoo(payload(Date.parse('2026-11-27T18:00:00Z') / 1000));
      if (filled.length !== 2 || filled[1].time !== '2026-11-27' || filled[1].close !== 12.5) fail(`v60.68: a latest daily bar without a close takes the same session's regular price: ${JSON.stringify(filled.at(-1))}`);
      if (barsFromYahoo(payload(Date.parse('2026-11-25T21:00:00Z') / 1000)).length !== 1) fail('v60.68: a quote of another session never closes the bar');
      const { sessionSequence } = await load('src/domain/briefing/briefing-report.js');
      const seqRows = ['2026-11-18', '2026-11-19', '2026-11-20', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-27'].map((date, i) => ({ date, spx: 100 + i * i, tnx: 4 + i / 100, fieldMeta: { spx: { sessionDate: date }, tnx: { sessionDate: date } } }));
      const seq = sessionSequence(seqRows, '2026-11-27');
      if (seq.points.length !== 6 || seq.from !== '2026-11-19' || Math.abs(seq.change - (seq.points.at(-1).value / seq.points[0].value - 1) * 100) > 1e-9) fail(`v60.68: the five-session sequence draws the close its change starts from: ${JSON.stringify([seq.points.length, seq.from, seq.change])}`);
      const { buildDayAccount } = await load('src/domain/briefing/day-account.js');
      const rate = (asset, label, date, change, rank) => ({ id: `price:${asset}:${date}`, kind: 'price', asset, label, assetKind: 'macro', date, value: 4, unit: 'bp', valueUnit: '%', changeUnit: 'bp', change, z: 1.6, rank, materiality: rank === 'major' ? 60 : 30, topics: ['rates'], subjects: [], weight: 30, sizedBy: 'day' });
      const ratesLine = buildDayAccount({ session: { us: '2026-11-27' }, facts: [rate('tnx', '미국 10년 금리', '2026-11-27', 9, 'major'), rate('dgs2', '미국 2년 금리', '2026-11-25', -2, 'minor')], links: [] }).stories[0].line;
      if (!ratesLine.startsWith('11/27 종가 미국 10년 금리 +9bp, 미국 2년 금리 -2bp(11/25).')) fail(`v60.68: a family member observed on another day carries its own date in the line: ${ratesLine}`);
      const { leadLinkedNews } = await load('src/domain/briefing/news-picks.js');
      const krDay = (rank) => ({ facts: [{ id: 'price:kosdaq:2026-11-27', kind: 'price', asset: 'kosdaq', rank }], links: [] });
      const krStory = { title: '코스피·코스닥, 급등 마감(종합)' };
      if (!leadLinkedNews(krDay('major'))(krStory) || leadLinkedNews(krDay('minor'))(krStory) || leadLinkedNews(krDay('major'))({ title: '미 국채 금리 혼조' })) fail('v60.68: a report naming an index is a market-impact story on the day the ledger ranks that index move lead or major, and only then');
      const { parseFredHyOasCsv } = await load('scripts/lib/macro-sources.mjs');
      const oas = parseFredHyOasCsv('observation_date,BAMLH0A0HYM2\n2026-11-17,3.43\n2026-11-18,3.47\n2026-11-19,3.52\n2026-11-20,3.76\n2026-11-23,3.63\n2026-11-24,3.72\n2026-11-25,3.77\n2026-11-26,3.77\n');
      if (oas.observedAt !== '2026-11-25' || oas.delta5 !== 0.3) fail(`v60.68: the HY spread's five-session change counts US sessions, not the holiday print: ${JSON.stringify([oas.observedAt, oas.delta5])}`);
    }
    // A major dated event before the next macro release is named first, from the one registry both screens read.
    const { buildMarketGuide } = await load('src/domain/guide/market-guide.js');
    const { SCHEDULED_EVENTS: storyEvents } = await load('src/domain/market/story/market-story.js');
    const nextRow = (iso) => buildMarketGuide({ regime: { available: true, overall: '혼조', counts: {} }, crossroads: { available: true, events: [], items: [], nextEvent: { id: 'us-nfp', name: '고용보고서', date: '2026-11-06', when: '11/6(금)' } }, nowMs: Date.parse(iso) }).situation.find((row) => row.id === 'next').text;
    if (!/^11\/3 미국 중간선거 결과 → 11\/6\(금\) 고용보고서/.test(nextRow('2026-11-03T12:00:00Z')) || /중간선거/.test(nextRow('2026-11-05T12:00:00Z'))
      || !storyEvents.some((event) => event.date === '2026-11-03' && event.title === '미국 중간선거')) fail('v59.62: the next-fork row must name the midterm before the jobs report, and 시장 상태 must read the same registry');
    // v59.70 (step 3 screen audit): the week ahead lists a report only at 1%+ of the S&P 500 or from the mover list, and
    // the AI-spending sentence only on a line with a mover (Moderna 0.1% read "대형 기술주 쏠림이 이어질지 가르는 실적").
    {
      const { buildMarketStory } = await load('src/domain/market/story/market-story.js');
      // The story window is one week (STORY_SESSIONS = MARKET_WINDOWS.week), so the fixture leads by 200 a session.
      const weekRows = []; let day = Date.parse('2026-09-01T00:00:00Z');
      while (weekRows.length < 40) { const at = new Date(day); if (at.getUTCDay() >= 1 && at.getUTCDay() <= 5) { const i = weekRows.length; weekRows.push({ date: at.toISOString().slice(0, 10), spx: 6000 + i * 5, ndx: 20000 + i * 200, soxx: 300 + i * 2, rsp: 180 - i * 0.5, iwm: 220 }); } day += 86400000; }
      const lastDay = weekRows.at(-1).date;
      const ahead = new Date(Date.parse(lastDay) + 3 * 86400000).toISOString().slice(0, 10);
      const calendarRows = [{ symbol: 'MRNA', date: ahead, hour: 'bmo', indexWeight: 0.1 }, { symbol: 'XYZ', date: ahead, hour: 'bmo', indexWeight: 1.2 }, { symbol: 'NVDA', date: ahead, hour: 'amc', indexWeight: 7.1 }];
      const week = buildMarketStory({ history: weekRows, calendar: { earnings: calendarRows }, nowMs: Date.parse(`${lastDay}T21:00:00Z`) }).week || [];
      const lines = week.filter((row) => row.kind === 'earnings');
      if (lines.some((row) => /MRNA/.test(row.title)) || !/쏠림/.test(lines.find((row) => /엔비디아/.test(row.title))?.why || '')
        || !/지수 비중이 커서/.test(lines.find((row) => /XYZ/.test(row.title))?.why || '')) fail(`v59.70: week-ahead earnings lines must follow the company, got ${JSON.stringify(lines)}`);
      // v59.85 (macro calendar): a US release with a known clock is 'next' until that moment, not until KST midnight — an
      // FOMC at 14:00 ET (04:00 KST the next day) stays listed after KST midnight; a CPI at 08:30 ET drops once it is out.
      const fomcDay = '2026-12-09', cpiDay = '2026-12-10';
      const releases = [{ id: 'us-fed-rate', name: 'FOMC', date: fomcDay }, { id: 'us-cpi', name: 'CPI', date: cpiDay }];
      const titlesAt = (iso) => (buildMarketStory({ history: weekRows, events: releases, nowMs: Date.parse(iso) }).week || []).filter((row) => row.kind === 'macro').map((row) => row.title).join(',');
      const afterKstMidnight = titlesAt('2026-12-09T16:30:00Z'), afterCpi = titlesAt('2026-12-10T14:00:00Z');
      if (afterKstMidnight !== 'FOMC,CPI' || afterCpi !== '') fail(`v59.85 week-ahead releases follow their release clock: ${afterKstMidnight} / ${afterCpi}`);
      // A report with no announced hour leaves at the briefing schedule's clock (16:05 ET), not 23:59 ET into the next KST morning.
      const unknownHour = (iso) => (buildMarketStory({ history: weekRows, calendar: { earnings: [{ symbol: 'XYZ', date: '2026-11-09', indexWeight: 1.2 }] }, nowMs: Date.parse(iso) }).week || []).some((row) => row.kind === 'earnings' && /XYZ/.test(row.title));
      if (!unknownHour('2026-11-09T20:00:00Z') || unknownHour('2026-11-10T02:00:00Z')) fail('v59.85 an unknown-hour report follows the shared earnings clock in the week ahead');
    }
    if (both?.symbols?.join(',') !== 'MU,BAC' || both.symbol !== 'MU' || !/Micron[\s\S]*Bank of America/.test(both.text)) fail('v59.62: a multi-company earnings headline must carry every named reporter in headline order');
  }
  // A quarterly trend is named only when the last two steps agree.
  {
    const { buildQuarterRead } = await load('src/domain/fundamental/quarter-read.js');
    const q = (end, revenue) => ({ periodEnd: end, revenue, netIncome: 1 });
    const uneven = buildQuarterRead([q('2024-03-31', 100), q('2024-06-30', 100), q('2024-09-30', 100), q('2025-03-31', 55), q('2025-06-30', 70), q('2025-09-30', 360)].concat([q('2025-12-31', 1), q('2024-12-31', 1)]));
    const slowing = buildQuarterRead([q('2024-03-31', 100), q('2024-06-30', 100), q('2024-09-30', 100), q('2025-03-31', 160), q('2025-06-30', 140), q('2025-09-30', 120)]);
    if (/빨라졌습니다/.test(uneven.headline) || !/느려졌습니다/.test(slowing.headline)) fail(`v57.55 review: quarterly trend wording must follow the last two YoY steps, got "${uneven.headline}" / "${slowing.headline}"`);
  }
  // ── P1339: company names resolve exactly; ticker-shaped input is never rewritten through an alias ──
  {
    const { resolveRegisteredName, searchCandidates, isKnownSymbol } = await load('src/domain/instruments/resolve-name.js');
    const picks = searchCandidates('삼성', { entries: { '005930.KS': { kr: '삼성전자' } }, krStockDb: { '006400': { name: '삼성SDI' }, '005930': { name: '삼성전자' } } });
    if (picks.map((row) => row.symbol).join(',') !== '005930.KS,006400.KS' || searchCandidates('삼', {}).length || isKnownSymbol('NVDAA', { entries: { NVDA: {} } }) || !isKnownSymbol('nvda', { entries: { NVDA: {} } })) fail(`v57.54 review: a partial name lists candidates to pick (deduplicated, never auto-opened) and an unregistered ticker is recognised as unknown, got ${JSON.stringify(picks)}`);
    const entries = { GOOGL: { en: 'Alphabet', kr: '알파벳', alt: ['google', 'goog'] }, NVDA: { en: 'NVIDIA', kr: '엔비디아', alt: ['nvidia'] }, WDAY: { en: 'Workday', alt: ['hr'] }, '000660.KS': { en: 'SK hynix', kr: 'SK하이닉스', alt: ['sk hynix'] } };
    const cases = [['GOOG', null], ['HR', null], ['googl', 'GOOGL'], ['google', 'GOOGL'], ['Alphabet', 'GOOGL'], ['엔비디아', 'NVDA'], ['nvidia', 'NVDA'], ['sk hynix', '000660.KS'], ['', null], ['삼성전자', null]];
    for (const [input, expected] of cases) {
      const got = resolveRegisteredName(input, entries);
      if (got !== expected) fail(`ticker name resolution: ${JSON.stringify(input)} expected ${expected}, got ${got} (P1339, no ticker guessing)`);
    }
    // An all-capital ticker-shaped input matches a display name only in the registry's own spelling: FORD (Forward
    // Industries' ticker) never opens Ford Motor; TSMC and NAVER are the registry's names and still resolve.
    const capEntries = { F: { en: 'Ford', kr: '포드', alt: ['ford'] }, SQ: { en: 'Block', kr: '블록' }, AAPL: { en: 'Apple', kr: '애플' }, TSM: { en: 'TSMC', kr: '대만반도체' }, '035420.KS': { en: 'NAVER', kr: '네이버' } };
    const capCases = [['FORD', null], ['BLOCK', null], ['TSMC', 'TSM'], ['NAVER', '035420.KS'], ['F', 'F'], ['aapl', 'AAPL'], ['Ford', 'F'], ['apple', 'AAPL'], ['포드', 'F'], ['ford', 'F']];
    for (const [input, expected] of capCases) {
      const got = resolveRegisteredName(input, capEntries);
      if (got !== expected) fail(`v59.97 a typed all-capital ticker is never rewritten to another issuer's name: ${JSON.stringify(input)} expected ${expected}, got ${got}`);
    }
    // The portfolio box shares the ticker-route owner. A newly listed universe symbol (SPCX) is accepted by exact match;
    // a near-miss ticker is never rewritten; a nickname resolves only when the registry carries it.
    const { resolveHoldingInput } = await load('src/domain/instruments/resolve-name.js');
    const universe = [{ sym: 'SPCX' }, { sym: 'NVDA' }];
    const withAlias = { SPCX: { en: 'SpaceX', kr: '스페이스X', alt: ['spacex', '스엑'] } };
    const holdingCases = [
      ['spcx', {}, 'SPCX', true, null],
      ['SPCXX', withAlias, 'SPCXX', false, null],
      ['SPACEX', withAlias, 'SPACEX', false, null],
      ['스엑', withAlias, 'SPCX', true, '스엑'],
      ['스엑', {}, '스엑', false, null],
      ['SPCK', withAlias, 'SPCK', false, null]
    ];
    for (const [input, entries, symbol, known, resolvedFrom] of holdingCases) {
      const got = resolveHoldingInput(input, { entries, universe });
      if (got.symbol !== symbol || got.known !== known || got.resolvedFrom !== resolvedFrom) fail(`v57.81 portfolio symbol: ${JSON.stringify(input)} expected ${symbol}/${known}/${resolvedFrom}, got ${JSON.stringify(got)} (exact match only, no fuzzy rewrite)`);
    }
  }
  // ── P1327/R672: Korean theme names and membership have one owner ──
  {
    const { KR_THEME_LABELS, krThemesForSymbol, krCodeOf } = await load('src/domain/themes/kr-themes.js');
    const map = { semi: [{ code: '005930' }, { code: '000660' }], bio: [{ code: '207940' }], defense: [{ code: '012450' }] };
    const hits = krThemesForSymbol('005930.KS', map);
    if (hits.length !== 1 || hits[0].id !== 'semi' || hits[0].label !== '반도체 / HBM' || krThemesForSymbol('AAPL', map).length || krCodeOf('035720.KQ') !== '035720') fail(`kr themes: membership lookup drifted ${JSON.stringify(hits)} (P1327/R672)`);
    const krData = readFileSync(path.resolve(root, 'js/aio-kr-data.js'), 'utf8');
    const mapBody = krData.slice(krData.indexOf('var KR_THEME_MAP = {'), krData.indexOf('\n};', krData.indexOf('var KR_THEME_MAP = {')));
    const ids = [...mapBody.matchAll(/^\s*'([a-z0-9_-]+)':\s*\[/gm)].map((match) => match[1]);
    const unlabeled = ids.filter((id) => !KR_THEME_LABELS[id]);
    if (!ids.length || unlabeled.length) fail(`kr themes: every KR_THEME_MAP id needs a label, missing ${unlabeled.join(',')} (P1327/R672)`);
    if (!/var CN=window\.AIO_KR_THEME_LABELS/.test(krData) || /var CN=\{'defense'/.test(krData)) fail('kr themes: the theme detail must read the single label owner (P1327/R672)');
    // A KRX stock's theme link opens the Korean theme detail; 'defense' also names a US theme, which it used to open.
    const { openThemeDetail } = await load('src/ui/navigation/theme-detail.js');
    const opened = [];
    const shell = { showThemeDetail: (id) => opened.push(`US:${id}`), openKrThemeDetail: (id) => { opened.push(`KR:${id}`); return id !== 'gone'; } };
    const results = [openThemeDetail(shell, 'defense', { symbol: '012450.KS' }), openThemeDetail(shell, 'defense', { symbol: 'LMT' }), openThemeDetail(shell, 'gone', { market: 'KR' }), openThemeDetail({}, 'semi', { symbol: '005930.KS' })];
    if (opened.join() !== 'KR:defense,US:defense,KR:gone' || results.join() !== 'true,true,false,false') fail(`kr themes: theme links must open the listing market's theme detail, got ${opened.join()} / ${results.join()}`);
  }
  const invalidScore = computeTradingScoreModel({ mode: 'swing', vix: -10, vvix: 0, dxy: 10, tnx: -1, oilPrice: -5, fg: 101, maCurrent: true, spx200ma: -1, spx50ma: 0, spxPrice: -10, breadthAvailable: true, breadth200: 150, hyBp: -2, newsSentimentScore: 101, newsRiskSignals: [{ impact: 'bad' }] });
  {
    // trading-score.v5: within ±1% of the 50-day line the trend component is 59 (between above 68 and
    // below 50); 1% clear above is 68, 2% above 82.
    const trendAt = (gapPct) => computeTradingScoreModel({ mode: 'swing', maCurrent: true, spx50ma: 5000, spx200ma: 4800, spxPrice: 5000 * (1 + gapPct / 100) }).trendScore;
    const got = [0.15, -0.5, 1.0, 1.5, 2.5, -1.5].map(trendAt);
    if (JSON.stringify(got) !== JSON.stringify([59, 59, 68, 68, 82, 50])) fail(`v57.83 the trend component keeps the 1% buffer around the 50-day line, got ${JSON.stringify(got)}`);
  }
  if (invalidScore.total !== null || invalidScore.modelVersion !== 'trading-score.v6' || !Object.isFrozen(invalidScore) || !Object.isFrozen(invalidScore.componentMissing)) fail(`signal: out-of-domain inputs must fail closed in an immutable v4 result, got ${JSON.stringify(invalidScore)}`);
}

// ── E2/LC-26: the signal score mode is one revision consumed by both readers ───────────
// The mode used to be cosmetic: the legacy facade hardcoded 'swing', the native reader dropped the
// mode entirely, and the UI copy promised a threshold the model never produced. This fixes the mode
// as a real calculation input with a single owner and forbids a mode-dependent decision cutoff.
{
  const signalMode = await load('src/domain/market/signal/mode.js');
  if (signalMode.SIGNAL_SCORE_MODES.join(',') !== 'swing,day') fail(`P1214 signal-mode: mode vocabulary drifted, got ${signalMode.SIGNAL_SCORE_MODES.join(',')}`);
  if (signalMode.normalizeSignalScoreMode('DAY') !== 'day' || signalMode.normalizeSignalScoreMode('nonsense') !== 'swing' || signalMode.normalizeSignalScoreMode(null) !== 'swing') {
    fail('P1214 signal-mode: an unknown or blank mode must normalize to the swing default');
  }
  const dayMode = signalMode.describeSignalScoreMode('day');
  const swingMode = signalMode.describeSignalScoreMode('swing');
  if (!/plus-12/.test(dayMode.volatilityAdjustment) || dayMode.volatilityAdjustment === swingMode.volatilityAdjustment) {
    fail('P1214 signal-mode: the day descriptor must name the real volatility adjustment it applies');
  }
  if (dayMode.decisionThreshold != null || swingMode.decisionThreshold != null) {
    fail('P1214 signal-mode: no mode-specific decision threshold exists; the descriptor must not invent one');
  }
  if (!/임계값/.test(dayMode.note) || !/사용하지 않습니다/.test(dayMode.note)) fail('P1214 signal-mode: the descriptor must state that no separate threshold is used');

  const { normalizeAnalysis } = await load('src/data/normalize/analysis.js');
  const swingAnalysis = normalizeAnalysis({ tradingScoreInputs: { mode: 'swing', vix: 18 } });
  const dayAnalysis = normalizeAnalysis({ tradingScoreInputs: { mode: 'day', vix: 18 } });
  if (swingAnalysis.signal.scoreMode !== 'swing' || dayAnalysis.signal.scoreMode !== 'day') fail('P1214 signal-mode: normalizeAnalysis must carry the declared mode into the signal slice');
  if (dayAnalysis.signal.presentation?.score === swingAnalysis.signal.presentation?.score) {
    fail(`P1214 signal-mode: the day mode changed only the label, not the score input (${dayAnalysis.signal.presentation?.score} == ${swingAnalysis.signal.presentation?.score})`);
  }

  const readersSource = readFileSync(path.join(root, 'src/data/runtime-readers.js'), 'utf8');
  const facade = readFileSync(path.join(root, 'src/legacy/compatibility-facade.js'), 'utf8');
  if (!/input\.mode = normalizeSignalScoreMode\(/.test(readersSource)) fail('P1214 signal-mode: the native runtime reader must thread the declared mode into the score input');
  const legacyCore = readFileSync(path.join(root, 'js/aio-core.js'), 'utf8') + readFileSync(path.join(root, 'src/app/score-entry-points.js'), 'utf8');
  if (/readTradingScoreInputs|runtimeEvidenceStatus/.test(facade) || !/_aioReadTradingScoreInputs/.test(legacyCore)) fail('P1214/P1338 signal-mode: the legacy score must read the shared native inputs (mode included), not its own copy');

  // ── QA-SIG-27: 체크리스트 3상 집계는 모드 독립이고, 집계 결과가 자기 모드 revision을
  // 실어 나른다. 보고되지 않은 조건(ok 없음)은 대기로 센다. 제품 결정: 모드별 판정 임계값 없음.
  const summarize = signalMode.summarizeEntryChecklist;
  const threeStates = [
    { id: 'ec-vix', ok: true }, { id: 'ec-score', ok: true }, { id: 'ec-breadth', ok: false },
    { id: 'ec-streak', ok: null }, { id: 'ec-event', ok: true },
  ];
  const swingSummary = summarize(threeStates, swingMode);
  const daySummary = summarize(threeStates, dayMode);
  if (swingSummary.passed !== 3 || swingSummary.failed !== 1 || swingSummary.pending !== 1 || swingSummary.total !== 5) {
    fail(`QA-SIG-27 checklist: 3-state aggregation drifted, got ${JSON.stringify(swingSummary)}`);
  }
  if (swingSummary.label !== '일부 조건 미수신') fail(`QA-SIG-27 checklist: a pending condition must surface as 미수신, got ${swingSummary.label}`);
  if (!swingSummary.modeRevision.endsWith('.swing') || swingSummary.decisionThreshold != null) {
    fail(`QA-SIG-27 checklist: the summary must carry its mode revision and a null decision threshold, got ${JSON.stringify(swingSummary)}`);
  }
  if (swingSummary.passed !== daySummary.passed || swingSummary.failed !== daySummary.failed || swingSummary.pending !== daySummary.pending || swingSummary.label !== daySummary.label) {
    fail('QA-SIG-27 checklist: the market-health checklist is mode-independent — only the revision binding may differ');
  }
  if (daySummary.modeRevision === swingSummary.modeRevision || daySummary.decisionThreshold != null) {
    fail('QA-SIG-27 checklist: each mode revision must be bound distinctly and must not invent a decision threshold');
  }
  const allPending = summarize([{}, null, { ok: null }], 'swing');
  if (allPending.pending !== 3 || allPending.passed !== 0 || allPending.failed !== 0 || allPending.label !== '일부 조건 미수신') {
    fail(`QA-SIG-27 checklist: unreported conditions must aggregate as pending, got ${JSON.stringify(allPending)}`);
  }
  const allClear = summarize([{ ok: true }, { ok: true }, { ok: true }, { ok: true }, { ok: true }], swingMode);
  if (allClear.label !== '조건 대부분 충족' || allClear.pending !== 0) fail(`QA-SIG-27 checklist: a fully passing checklist must aggregate without a pending label, got ${JSON.stringify(allClear)}`);
  if (swingMode.checklistPolicy?.modeIndependent !== true || swingMode.checklistPolicy?.decisionThreshold != null || dayMode.checklistPolicy?.modeIndependent !== true) {
    fail('QA-SIG-27 checklist: the product decision (mode-independent, no per-mode threshold) must stay recorded on the descriptor');
  }
}

// ── E2/S-C/P1240: screener row resolution shadow comparison ────────────────────────────────────
// The legacy resolver and the facade reader both resolve screener rows, with different fallback
// chains. This harness executes BOTH on the same synthetic inputs and pins the measured divergence
// set, so a new divergence cannot appear silently. It does not declare them equivalent.
{
  const dataSource = readFileSync(path.join(root, 'js/aio-data.js'), 'utf8');
  const anchor = dataSource.indexOf('function _aioGetCanonicalScreenerRows(');
  if (anchor < 0) fail('E2/S-C: the legacy canonical screener-row resolver is missing');
  const braceStart = dataSource.indexOf('{', anchor);
  let depth = 0;
  let braceEnd = -1;
  for (let index = braceStart; index < dataSource.length; index += 1) {
    if (dataSource[index] === '{') depth += 1;
    else if (dataSource[index] === '}') { depth -= 1; if (depth === 0) { braceEnd = index + 1; break; } }
  }
  if (braceEnd < 0) fail('E2/S-C: could not extract the legacy resolver body');
  if (!/function _aioGetCanonicalScreenerRows\(root\)/.test(dataSource.slice(anchor, braceStart))) {
    fail('E2/S-C: the legacy resolver must stay root-injectable for the shadow harness');
  }
  const legacyResolve = new Function('window', `return ${dataSource.slice(anchor, braceEnd)};`)({});
  const policy = await load('src/data/screener-row-policy.js');
  const cases = [
    { id: 'published-rows', nativeRows: [{ sym: 'AAA' }], status: 'current', db: [{ sym: 'DB' }] },
    { id: 'published-empty', nativeRows: [], status: 'current', db: [{ sym: 'DB' }] },
    { id: 'unpublished-empty-db-present', nativeRows: [], status: 'unavailable', db: [{ sym: 'DB' }] },
    { id: 'unpublished-empty-db-absent', nativeRows: [], status: 'unavailable', db: null },
    { id: 'no-reader-db-present', nativeRows: null, status: null, db: [{ sym: 'DB' }] }
  ];
  const shape = (rows) => (Array.isArray(rows) ? rows : []).map((row) => row && row.sym).join(',');
  const measured = cases.map((testCase) => {
    const syntheticRoot = { AIO_ARCH: {}, _aioScreenerRows: [{ sym: 'DEAD' }] };
    if (testCase.db) syntheticRoot.SCREENER_DB = testCase.db;
    if (testCase.nativeRows !== null) syntheticRoot.AIO_ARCH.getScreenerRows = () => testCase.nativeRows;
    if (testCase.status) syntheticRoot.AIO_ARCH.getScreenerState = () => ({ status: testCase.status, rows: testCase.nativeRows || [] });
    syntheticRoot.AIO_ARCH.resolveScreenerRows = (intent) => policy.resolveScreenerRows(syntheticRoot, intent);
    return {
      id: testCase.id,
      legacy: shape(legacyResolve(syntheticRoot)),
      facade: shape(createLegacyFacade(syntheticRoot).readScreener().rows),
      evidenceOnly: shape(policy.resolveScreenerRows(syntheticRoot, policy.SCREENER_ROW_INTENT.EVIDENCE)),
      compat: shape(policy.resolveScreenerRows(syntheticRoot, policy.SCREENER_ROW_INTENT.BUNDLED_COMPAT))
    };
  });
  // The owner decision: a published-but-empty native state is authoritative for BOTH intents,
  // so the old divergence on that case is gone. The only remaining differences are the two declared
  // pre-publication compatibility reads, where the evidence reader deliberately has no substitute.
  const expected = [
    { id: 'published-rows', legacy: 'AAA', facade: 'AAA' },
    { id: 'published-empty', legacy: '', facade: '' },
    { id: 'unpublished-empty-db-present', legacy: 'DB', facade: '' },
    { id: 'unpublished-empty-db-absent', legacy: '', facade: '' },
    { id: 'no-reader-db-present', legacy: 'DB', facade: '' }
  ];
  const mismatches = expected.filter((entry, index) => {
    const actual = measured[index];
    return !actual || actual.id !== entry.id || actual.legacy !== entry.legacy || actual.facade !== entry.facade;
  });
  if (mismatches.length) {
    fail(`E2/S-C: screener row resolution moved off the declared table — ${mismatches.map((entry) => `${entry.id} legacy=${measured.find((m) => m.id === entry.id)?.legacy} facade=${measured.find((m) => m.id === entry.id)?.facade}`).join(' | ')}`);
  }
  // The retired `_aioScreenerRows` global (S-B) must be unreachable from every path.
  const deadReach = measured.filter((entry) => /DEAD/.test(`${entry.legacy},${entry.facade},${entry.evidenceOnly},${entry.compat}`));
  if (deadReach.length) fail(`E2/S-C: the retired _aioScreenerRows global is still reachable (${deadReach.map((entry) => entry.id).join(', ')})`);
  // The evidence intent must never substitute the bundled DB, and intent must not change the
  // published-empty outcome.
  const evidenceLeak = measured.filter((entry) => entry.evidenceOnly === 'DB');
  if (evidenceLeak.length) fail(`E2/S-C: the evidence intent substituted the bundled DB (${evidenceLeak.map((entry) => entry.id).join(', ')})`);
  if (measured.find((entry) => entry.id === 'published-empty').compat !== '') {
    fail('E2/S-C: a published-but-empty native state still falls back to the bundled DB');
  }
}

// ── domain/technical/stage.js: deriveTechnicalStageFromOhlcv ───────────────────────────────────
// 2026-07-21/P756: replaces the retired deriveTechnicalModel toy (src/domain/technical/
// indicators.js, had no legacy formula behind it) as normalizeAnalysis's real technical model. Not
// a legacy-dump golden fixture (there's no single legacy function this extracts from — it composes
// a faithful SMA reimplementation with the already-parity-verified classifyMovingAverageStructure),
// so hand-written expected outputs against the documented status/trend thresholds instead.
{
  const { deriveTechnicalStageFromOhlcv } = await load('src/domain/technical/stage.js');
  const barStart = Date.parse('2026-01-01T00:00:00Z');
  const bars = (n, closeFn) => Array.from({ length: n }, (_, index) => ({ close: closeFn(index), date: new Date(barStart + index * 86_400_000).toISOString() }));
  const technicalNow = barStart + 220 * 86_400_000;

  const unavailable = deriveTechnicalStageFromOhlcv({ symbol: 'spy', ohlcv: bars(1, () => 100) });
  if (unavailable.status !== 'unavailable' || unavailable.symbol !== 'SPY') fail(`technical-stage: 1 bar must be status:unavailable with an uppercased symbol, got ${JSON.stringify(unavailable)}`);

  const partial = deriveTechnicalStageFromOhlcv({ symbol: 'spy', ohlcv: bars(60, (i) => 100 + i) });
  if (partial.status !== 'partial' || partial.indicators.ma20 == null || partial.indicators.ma50 == null) fail(`technical-stage: 60 rising bars (<200) must be status:partial with ma20/ma50 present, got ${JSON.stringify(partial)}`);

  const uptrend = deriveTechnicalStageFromOhlcv({ symbol: 'spy', ohlcv: bars(220, (i) => 100 + i * 0.5), now: technicalNow });
  if (uptrend.status !== 'current' || uptrend.indicators.trend !== 'above-ma20' || uptrend.structure.stageEstimate !== 'STAGE_2_ADVANCE') fail(`technical-stage: 220 steadily rising bars must be status:current, trend:above-ma20, STAGE_2_ADVANCE, got ${JSON.stringify(uptrend)}`);

  const downtrend = deriveTechnicalStageFromOhlcv({ symbol: 'spy', ohlcv: bars(220, (i) => 210 - i * 0.5), now: technicalNow });
  if (downtrend.indicators.trend !== 'below-ma20' || downtrend.structure.stageEstimate !== 'STAGE_4_DECLINE') fail(`technical-stage: 220 steadily falling bars must be trend:below-ma20, STAGE_4_DECLINE, got ${JSON.stringify(downtrend)}`);

  const noInput = deriveTechnicalStageFromOhlcv({});
  if (noInput.status !== 'unavailable' || noInput.symbol !== null || noInput.observedCount !== 0) fail(`technical-stage: no input must fail closed to unavailable/null/0, not throw or guess, got ${JSON.stringify(noInput)}`);
  const invalidPrices = deriveTechnicalStageFromOhlcv({ symbol: 'bad', ohlcv: [{ close: -1 }, { close: 0 }, { close: 'not-a-price' }] });
  if (invalidPrices.status !== 'unavailable' || invalidPrices.observedCount !== 0) fail(`technical-stage: non-positive prices must not form a trend, got ${JSON.stringify(invalidPrices)}`);
  const brokenTailBars = bars(220, (i) => 100 + i);
  brokenTailBars[210] = { ...brokenTailBars[210], close: null };
  const brokenTail = deriveTechnicalStageFromOhlcv({ symbol: 'spy', ohlcv: brokenTailBars, now: technicalNow });
  if (brokenTail.observedCount !== 9 || brokenTail.status !== 'partial' || brokenTail.indicators.ma20 !== null) fail(`technical-stage: invalid middle bar was silently removed instead of breaking the contiguous MA window: ${JSON.stringify(brokenTail)}`);
  const undated = deriveTechnicalStageFromOhlcv({ symbol: 'spy', ohlcv: Array.from({ length: 220 }, (_, index) => ({ close: 100 + index })) });
  if (undated.status !== 'partial' || undated.freshness !== 'unknown' || undated.observedAt !== null) fail(`technical-stage: undated history was promoted to current: ${JSON.stringify(undated)}`);
}

// ── domain/screener/factor-ranks.js: computeFactorRanks NaN/missing/tie handling ───────────────
// 2026-07-21/P759: the golden-fixture parity in ci-domain-parity-check.mjs cannot exercise genuine
// NaN inputs — NaN silently becomes JSON `null` (typeof 'object') across the fixture file's
// save/reload round trip, which would corrupt the very eligibility check this is meant to test.
// Verified here instead as direct in-memory assertions (no serialization involved), alongside two
// other legacy subtleties Fable's design review flagged: sparse factorScores/_z_* keys, and stable
// (no-tiebreaker) sort ordering for exactly-tied composite scores.
{
  const { computeFactorRanks } = await load('src/domain/screener/factor-ranks.js');
  const baseRow = (sym, sector, seed, includeKalman = true) => ({
    sym, sector, ret1m: seed, ret3m: seed * 0.8, ret6m: seed * 0.5, ret12m: seed * 3, pctSma50: seed, pctSma200: seed * 0.6, vol: 20 - seed,
    observedAt: '1970-01-01T00:00:00.000Z', factorObservedAt: '1970-01-01T00:00:00.000Z', factorSourceKind: 'T3_PUBLIC_DELAYED', factorAllowedUse: 'research-relative-ranking-only', factorQuality: { status: 'CURRENT', stale: false },
    ...(includeKalman ? { kalmanVelConf: seed / 10 } : {})
  });

  // A percentile needs peers. Four fully-observed rows plus one row under the 80% evidence floor pass the input guard
  // (five rows with a return) but leave four rankable rows; they used to be spread over 0..100, now they keep a null rank.
  // Five comparable rows are still ranked.
  {
    const partial = (sym) => ({ sym, sector: 'Tech', ret1m: 1, ret3m: 1, observedAt: '1970-01-01T00:00:00.000Z', factorObservedAt: '1970-01-01T00:00:00.000Z', factorSourceKind: 'T3_PUBLIC_DELAYED', factorAllowedUse: 'research-relative-ranking-only', factorQuality: { status: 'CURRENT', stale: false } });
    const four = computeFactorRanks({ rows: [1, 2, 3, 4].map((seed) => baseRow('F' + seed, 'Tech', seed)).concat(partial('P1')), now: 0 });
    const five = computeFactorRanks({ rows: [1, 2, 3, 4, 5].map((seed) => baseRow('F' + seed, 'Tech', seed)).concat(partial('P1')), now: 0 });
    if (!(four.rows || []).every((row) => row.rank == null)) fail('factor-ranks P1553: four rankable rows must keep a null rank (no percentile without five peers)');
    const rankedFive = (five.rows || []).filter((row) => row.rank != null);
    if (rankedFive.length !== 5 || rankedFive.some((row) => row.rank < 0 || row.rank > 100)) fail('factor-ranks P1553: five comparable rows must all be ranked');
  }

  // NaN is an invalid observation: keep it in the input audit, outside the rank denominator.
  {
    const cleanRows = [1, 2, 3, 4, 5, 6].map((seed) => baseRow('S' + seed, 'Tech', seed));
    const withNaN = [...cleanRows, { sym: 'NANROW', sector: 'Tech', ret1m: NaN, ret3m: NaN, ret6m: NaN, pctSma50: NaN, pctSma200: NaN, vol: NaN, kalmanVelConf: NaN }];
    const withoutNaN = computeFactorRanks({ rows: cleanRows, now: 0 });
    const withNaNResult = computeFactorRanks({ rows: withNaN, now: 0 });
    if (withNaNResult.ranked !== 6 || withNaNResult.inputAudit.invalidCoreRows !== 1) fail(`factor-ranks: NaN must be audited outside the rank universe, got ranked=${withNaNResult.ranked}`);
    const nanRowResult = withNaNResult.rows.find((r) => r.sym === 'NANROW');
    if (nanRowResult || JSON.stringify(withNaNResult.rows) !== JSON.stringify(withoutNaN.rows)) fail('factor-ranks: invalid rows must not receive ranks or change peer percentiles');
    const s1Before = withoutNaN.rows.find((r) => r.sym === 'S1');
    const s1After = withNaNResult.rows.find((r) => r.sym === 'S1');
    if (Math.abs(s1Before._compositeZ - s1After._compositeZ) > 1e-9) fail(`factor-ranks: adding a NaN row must not change other rows' z-scores (stats collection must exclude it) — S1 _compositeZ ${s1Before._compositeZ} vs ${s1After._compositeZ}`);
  }

  // 2026-10-19 (expertise review D2): 12-1 momentum is close[t-21]/close[t-252]-1 from ret12m and ret1m; it orders by the
  // year excluding the last month (not by the full year), and a listing without a year of closes has no momentum score.
  {
    const pairs = [[50, 20], [30, -10], [10, 0], [40, 40], [5, -5], [20, 10]]; // [ret12m, ret1m]
    const expected = pairs.map(([r12, r1]) => (1 + r12 / 100) / (1 + r1 / 100) - 1);
    const rows = pairs.map(([r12, r1], i) => ({ ...baseRow('M' + i, 'Tech', i + 1), ret12m: r12, ret1m: r1 }));
    rows.push({ ...baseRow('YOUNG', 'Tech', 3), ret12m: null });
    const result = computeFactorRanks({ rows, weights: { momentum: 1, lowvol: 1 }, weightsPolicy: 'explicit', momentumDefinition: 'twelve-minus-one', now: 0 });
    const score = (sym) => result.rows.find((row) => row.sym === sym)?.factorScores?.momentum;
    const byScore = pairs.map((_, i) => 'M' + i).sort((a, b) => score(b) - score(a));
    const byExpected = pairs.map((_, i) => i).sort((a, b) => expected[b] - expected[a]).map((i) => 'M' + i);
    if (result.factorDefinitions?.momentum !== 'twelve-minus-one' || JSON.stringify(byScore) !== JSON.stringify(byExpected)) fail(`factor-ranks 12-1: momentum must order by the year excluding the last month, got ${byScore} vs ${byExpected}`);
    if (score('YOUNG') != null) fail('factor-ranks 12-1: a listing without a full year of closes must have no momentum score (no shorter window stands in)');
  }

  // Missing factor evidence must be excluded then renormalized, not imputed as z=0. A row
  // with no positive-weight evidence must remain visible but stay outside the rank denominator.
  {
    const sparseRows = [1, 2, 3, 4, 5, 6].map((seed) => baseRow('SP' + seed, 'Tech', seed));
    sparseRows[0] = { ...sparseRows[0], pctSma50: null, pctSma200: null };
    const sparse = computeFactorRanks({ rows: sparseRows, weights: { momentum: 1, trend: 1, lowvol: 1, kalman: 1 }, now: 0 });
    const sparseRow = sparse.rows.find((row) => row.sym === 'SP1');
    const observedKeys = sparse.activeFactors.filter((key) => sparseRow.factorScores[key] != null);
    const observedWeight = observedKeys.reduce((sum, key) => sum + sparse.appliedFactorWeights[key], 0);
    if (!sparse.activeFactors.includes('trend') || sparseRow.factorScores.trend !== null || sparseRow['_z_trend'] !== null) fail(`factor-ranks: missing trend evidence must remain null, got ${JSON.stringify(sparseRow)}`);
    if (sparseRow._compositeZ !== null || Math.abs(sparseRow.factorCoverage - observedWeight) > 1e-9) fail(`factor-ranks: a row below the evidence floor must retain coverage but not a composite, got composite=${sparseRow._compositeZ}, coverage=${sparseRow.factorCoverage}`);
    if (sparse.ranked !== 5 || sparseRow.rank !== null || sparseRow.quantSignal !== null || sparseRow.rankingEligibility !== 'insufficient-row-factor-coverage') fail(`factor-ranks: materially sparse evidence must stay visible but leave the rank denominator, got ranked=${sparse.ranked}, rank=${sparseRow.rank}, eligibility=${sparseRow.rankingEligibility}`);

    const noEvidenceRows = [1, 2, 3, 4, 5, 6].map((seed) => baseRow('NE' + seed, 'Tech', seed));
    noEvidenceRows[0] = { ...noEvidenceRows[0], pctSma50: null, pctSma200: null };
    const noEvidence = computeFactorRanks({ rows: noEvidenceRows, weights: { trend: 1 }, now: 0 });
    const noEvidenceRow = noEvidence.rows.find((row) => row.sym === 'NE1');
    if (noEvidence.ranked !== 5 || noEvidenceRow._compositeZ !== null || noEvidenceRow.rank !== null || noEvidenceRow.quantSignal !== null) fail(`factor-ranks: no weighted evidence must be null and excluded from rank denominator, got ranked=${noEvidence.ranked}, row=${JSON.stringify(noEvidenceRow)}`);

    const staleRows = [1, 2, 3, 4, 5, 6].map((seed) => ({ ...baseRow('ST' + seed, 'Tech', seed), mcap: seed * 1e9, _mcapObservedAt: '2026-08-26', _mcapSourceKind: 'T2_LICENSED', _mcapAllowedUse: 'research-relative-ranking-only', _mcapQuality: { status: 'CURRENT', stale: false } }));
    staleRows[0]._mcapObservedAt = '2020-01-01';
    const stale = computeFactorRanks({ rows: staleRows, weights: { size: 1 }, now: Date.parse('2026-08-27') });
    const staleRow = stale.rows.find((row) => row.sym === 'ST1');
    if (stale.ranked !== 5 || staleRow._compositeZ !== null || staleRow.rank !== null || staleRow.factorScores.size !== null) fail(`factor-ranks: stale size evidence must not enter denominator, got ranked=${stale.ranked}, row=${JSON.stringify(staleRow)}`);
  }

  // A row with neither ret1m nor ret3m present must be excluded entirely (not just zeroed).
  {
    const rows = [1, 2, 3, 4, 5].map((seed) => baseRow('S' + seed, 'Tech', seed));
    rows.push({ sym: 'NOELIGIBLE', sector: 'Tech', vol: 10 });
    const result = computeFactorRanks({ rows, now: 0 });
    if (result.ranked !== 5 || result.rows.some((r) => r.sym === 'NOELIGIBLE')) fail(`factor-ranks: a row with no ret1m/ret3m must be excluded from items entirely, got ranked=${result.ranked}, syms=${JSON.stringify(result.rows.map((r) => r.sym))}`);
  }

  // Fewer than 5 eligible rows must fail closed to available:false (matches legacy's early return).
  {
    const result = computeFactorRanks({ rows: [1, 2, 3].map((seed) => baseRow('S' + seed, 'Tech', seed)), now: 0 });
    if (result.available !== false || result.ranked !== 0) fail(`factor-ranks: fewer than 5 eligible rows must fail closed, got ${JSON.stringify(result)}`);
  }

  // Inactive factors (fundamentals below coverage threshold, no value/quality/kalman data at all)
  // must be entirely ABSENT from factorScores/activeFactors, not present with a null/0 placeholder.
  {
    const result = computeFactorRanks({ rows: [1, 2, 3, 4, 5, 6].map((seed) => baseRow('S' + seed, 'Tech', seed, false)), fundamentalCoveragePct: 0, fmpOk: false, now: 0 });
    if (result.activeFactors.includes('value') || result.activeFactors.includes('quality') || result.activeFactors.includes('kalman')) fail(`factor-ranks: value/quality/kalman must be inactive with no fundamental/kalman data, got activeFactors=${JSON.stringify(result.activeFactors)}`);
    if ('value' in result.rows[0].factorScores || 'quality' in result.rows[0].factorScores) fail(`factor-ranks: inactive factor keys must be entirely absent from factorScores (sparse), not present as null/0 — got ${JSON.stringify(result.rows[0].factorScores)}`);
  }

  // Exactly-tied composite scores must keep the input array's order (stable sort, no tiebreaker).
  {
    const tiedRows = [1, 2, 3, 4, 5, 6].map((seed) => baseRow('S' + seed, 'Tech', seed));
    const identicalPair = [{ ...tiedRows[0], sym: 'TIE_A' }, { ...tiedRows[0], sym: 'TIE_B' }];
    const result = computeFactorRanks({ rows: [...tiedRows.slice(1), ...identicalPair], now: 0 });
    const tieA = result.rows.find((r) => r.sym === 'TIE_A');
    const tieB = result.rows.find((r) => r.sym === 'TIE_B');
    if (tieA._compositeZ !== tieB._compositeZ) fail(`factor-ranks: test setup expected identical composite scores for the tie check, got ${tieA._compositeZ} vs ${tieB._compositeZ}`);
    if (tieA.rank !== tieB.rank) fail(`factor-ranks: equal composites must receive equal midranks, got ranks ${tieA.rank}/${tieB.rank}`);
  }

  // An explicit weight request must not degrade into a different model.
  // quality has no fundamental lineage in baseRow, so a quality-only request is not computable.
  {
    const rows = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => baseRow('W' + seed, 'Tech', seed));
    const unavailableRequest = computeFactorRanks({ rows, weights: { quality: 1 }, now: 0 });
    if (unavailableRequest.rankingState !== 'unavailable' || unavailableRequest.available !== false || unavailableRequest.rankingUnavailableReason !== 'requested-factors-unavailable' || unavailableRequest.ranked !== 0) {
      fail(`W07-A: a fully-unavailable explicit request must fail closed, got ${JSON.stringify({ state: unavailableRequest.rankingState, reason: unavailableRequest.rankingUnavailableReason, ranked: unavailableRequest.ranked })}`);
    }
    const nonPositive = computeFactorRanks({ rows, weights: { momentum: 0, trend: -1, lowvol: NaN }, now: 0 });
    if (nonPositive.rankingUnavailableReason !== 'requested-weights-not-positive' || nonPositive.rankingState !== 'unavailable') {
      fail(`W07-A: a non-positive explicit request must not be promoted to equal/positive weights, got ${JSON.stringify(nonPositive.rankingUnavailableReason)}`);
    }
    // 90/10 quality/momentum: momentum is computable, but losing 90% of the request still withholds.
    const coverageBlocked = computeFactorRanks({ rows, weights: { quality: 0.9, momentum: 0.1 }, now: 0 });
    if (coverageBlocked.rankingUnavailableReason !== 'requested-factor-coverage-below-threshold' || coverageBlocked.rankingState !== 'unavailable') {
      fail(`W07-A: a 90% requested-weight loss must not renormalize onto momentum, got ${JSON.stringify(coverageBlocked.rankingUnavailableReason)}`);
    }
    const allowedPartial = computeFactorRanks({ rows, weights: { momentum: 0.9, quality: 0.1 }, now: 0 });
    if (allowedPartial.rankingState !== 'ranked' || allowedPartial.appliedFactorWeights.momentum !== 1 || allowedPartial.excludedFactorWeights.quality !== 0.1 || Math.abs(allowedPartial.requestedWeightCoveragePct - 90) > 1e-9) {
      fail(`W07-A: an allowed partial request must report requested/applied/excluded weights and lost coverage, got ${JSON.stringify({ state: allowedPartial.rankingState, applied: allowedPartial.appliedFactorWeights, excluded: allowedPartial.excludedFactorWeights, coveragePct: allowedPartial.requestedWeightCoveragePct })}`);
    }
    const modelDefault = computeFactorRanks({ rows, weights: { momentum: 0.27, trend: 0.2, lowvol: 0.16, size: 0.08, value: 0.1, quality: 0.09, kalman: 0.1 }, weightsPolicy: 'model-default', now: 0 });
    if (modelDefault.rankingState !== 'ranked' || modelDefault.weightsPolicy !== 'model-default') {
      fail(`W07-A: the versioned default model must keep renormalizing over available factors, got ${JSON.stringify(modelDefault.rankingState)}`);
    }
  }
}

// ── W07-E/P1146 (M06): monthly performance requires a contiguous monthly grid ────────────────
// A gap must never be filled, and two months must never be spliced into one monthly return sample.
{
  const { buildPortfolioBacktestLab } = await load('src/domain/portfolio/backtest.js');
  const monthKeys = (startYear, startMonth, count) => {
    const keys = [];
    for (let i = 0; i < count; i++) {
      const offset = startMonth - 1 + i;
      keys.push(`${startYear + Math.floor(offset / 12)}-${String((offset % 12) + 1).padStart(2, '0')}`);
    }
    return keys;
  };
  const priceMapFor = (keys) => {
    const timestamps = keys.map((key) => `${key}-28T00:00:00Z`);
    const values = keys.map((_, index) => 100 * Math.pow(1.01, index));
    const series = () => ({ timestamps: [...timestamps], adjustedCloses: [...values], backtestEligible: true, backtestPriceBasis: 'adjusted-close' });
    return { AAA: series(), SPY: series() };
  };
  const positions = [{ ticker: 'AAA', qty: 10, cost: 10 }];

  const fullKeys = monthKeys(2024, 1, 16);
  const full = buildPortfolioBacktestLab(priceMapFor(fullKeys), positions, {});
  if (!full.ok || full.settings?.monthlyGridBasis !== 'contiguous' || (full.settings?.gridGaps || []).length !== 0) {
    fail(`W07-E: a contiguous monthly grid must not be withheld, got ${JSON.stringify(full.settings || full.reason)}`);
  }

  const gapped = buildPortfolioBacktestLab(priceMapFor(fullKeys.filter((key) => key !== '2024-08')), positions, {});
  if (gapped.ok !== false || gapped.reason !== 'monthly grid has gaps and no contiguous window reaches 14 months' || gapped.gridGaps?.[0]?.missingMonths !== 1) {
    fail(`W07-E: a gapped monthly grid must withhold instead of splicing two months into one sample, got ${JSON.stringify({ ok: gapped.ok, reason: gapped.reason, gaps: gapped.gridGaps })}`);
  }

  const longGapped = buildPortfolioBacktestLab(priceMapFor(monthKeys(2024, 1, 30).filter((key) => key !== '2024-02')), positions, {});
  if (longGapped.ok !== true || longGapped.settings?.monthlyGridBasis !== 'longest-contiguous-window' || (longGapped.settings?.excludedMonths || []).join(',') !== '2024-01' || (longGapped.settings?.gridGaps || []).length !== 1) {
    fail(`W07-E: a long gapped grid must fall back to the longest contiguous window and name the exclusion, got ${JSON.stringify({ ok: longGapped.ok, settings: longGapped.settings })}`);
  }
}

// ── domain/portfolio/surface.js + domain/fundamental/sec-report.js ─────────────────────────────
// Deterministic native secondary projections must preserve null/unavailable inputs,
// finite quote derivation, and official-SEC provenance rather than converting missing facts to 0.
{
    // A 5-session 10-year drop with HY OAS widening by the watch amount is a flight to safety, not a supportive rate move.
    const { defensiveYieldDrop } = await load('src/domain/market/regime/regime-radar.js');
    const ty = [{ date: '2026-10-20', value: 5.10 }, { date: '2026-10-27', value: 4.99 }];
    const wide = defensiveYieldDrop(ty, [{ date: '2026-10-20', value: 300 }, { date: '2026-10-27', value: 320 }], '2026-10-27', '2026-10-20');
    const calm = defensiveYieldDrop(ty, [{ date: '2026-10-20', value: 300 }, { date: '2026-10-27', value: 305 }], '2026-10-27', '2026-10-20');
    const rising = defensiveYieldDrop([{ date: '2026-10-20', value: 4.9 }, { date: '2026-10-27', value: 5.0 }], [{ date: '2026-10-20', value: 300 }, { date: '2026-10-27', value: 330 }], '2026-10-27', '2026-10-20');
    if (wide?.yieldBp !== -11 || wide?.oasBp !== 20 || calm !== null || rising !== null) fail(`v59.43 defensive yield drop: got ${JSON.stringify({ wide, calm, rising })}`);
}
{
// ── domain/screener/setup-profile.js: reference-only setup labels fail closed ────────────────
// Setup observations and TradingView evidence are research overlays only;
// missing volume/benchmark evidence must stay visible instead of becoming a trade signal.
{
  const { deriveScreenerSetupProfile } = await load('src/domain/screener/setup-profile.js');
  const pullback = deriveScreenerSetupProfile({
    observedAt: '2026-08-09', rank: 80, ret1m: -2, ret3m: 15, ret6m: 30,
    pctSma50: -1, pctSma200: 1, rsi: 55, benchmarkRet: 5,
  });
  if (pullback.status !== 'partial' || pullback.relativeStrengthPullback !== 'candidate' || pullback.support200 !== 'near') {
    fail(`setup-profile: relative-strength pullback candidate drifted, got ${JSON.stringify(pullback)}`);
  }
  if (pullback.volumeEvidence !== 'unavailable' || pullback.allowedUse !== 'research-relative-ranking-only' || !pullback.missingEvidence.includes('RVOL')) {
    fail(`setup-profile: missing evidence must fail closed, got ${JSON.stringify(pullback)}`);
  }
  const missingBenchmark = deriveScreenerSetupProfile({ observedAt: '2026-08-09', rank: 80, ret1m: -2, ret3m: 15, ret6m: 30, pctSma50: -1, pctSma200: 1, rsi: 55 });
  if (missingBenchmark.relativeStrengthPullback !== 'unavailable' || !missingBenchmark.missingEvidence.includes('benchmark-relative-strength')) {
    fail(`setup-profile: composite rank cannot substitute for benchmark-relative strength, got ${JSON.stringify(missingBenchmark)}`);
  }

  const winner = deriveScreenerSetupProfile({
    observedAt: '2026-08-09', rank: 80, ret1m: 2, ret3m: 15, ret6m: 30,
    pctSma50: 8, pctSma200: 25, rsi: 62, rvol20: 1.8,
    price: 100, adrPct: 5.2, pctFrom52wLow: 85, dollarVolume30d: 20_000_000,
    dollarVolume: 8_000_000, ema8: 102, ema21: 98, ema60: 90,
    benchmarkRet: 1, instrumentRef: { currency: 'USD' }
  });
  if (winner.winnerFilter !== 'candidate' || winner.winnerChecks.ema8Above21 !== true) {
    fail(`setup-profile: TradingView winner evidence should pass complete fixture, got ${JSON.stringify(winner)}`);
  }
  const winnerMissing = deriveScreenerSetupProfile({ observedAt: '2026-08-09', price: 100 });
  if (winnerMissing.winnerFilter !== 'unavailable' || winnerMissing.winnerChecks.priceAbove1 !== null || !winnerMissing.missingEvidence.includes('winner-filter:adrAtLeast4_5')) {
    fail(`setup-profile: TradingView winner evidence must fail closed on missing fields, got ${JSON.stringify(winnerMissing)}`);
  }

  const climax = deriveScreenerSetupProfile({
    observedAt: '2026-08-09', rank: 90, ret1m: 10, ret3m: 20,
    pctSma50: 20, pctSma200: 72, rsi: 76,
  });
  if (climax.climaxRisk !== 'watch' || climax.stretch200 !== true || climax.label !== '과열 정점 주의') {
    fail(`setup-profile: 200SMA stretch/climax label drifted, got ${JSON.stringify(climax)}`);
  }

  const empty = deriveScreenerSetupProfile({});
  if (empty.status !== 'unavailable' || empty.label !== '관찰' || empty.relativeStrengthPullback !== 'unavailable') {
    fail(`setup-profile: empty row must remain unavailable, got ${JSON.stringify(empty)}`);
  }

  // 2026-10-13 expert review S04/S13/S14/S09: no per-row tag for an input nobody publishes, no provider name
  // in a visible tag, an observed band instead of a chase warning, and one shared extension band table.
  const { EXTENSION_BANDS } = await load('src/domain/technical/bands.js');
  const { extensionStateFor } = await load('src/domain/technical/definitions.js');
  const stretched = deriveScreenerSetupProfile({ observedAt: '2026-08-09', rank: 70, ret1m: 5, ret3m: 20, pctSma50: 40, adrPct: 5, pctSma200: 30, rsi: 60 });
  if (stretched.tags.some((tag) => /거래량 확인 필요|TradingView|추격/.test(tag)) || !stretched.tags.includes('50일선 확장 7배 이상(참고 구간)')) fail(`S04/S13/S14 setup tags drifted, got ${JSON.stringify(stretched.tags)}`);
  if (!winner.tags.includes('승자 필터 통과(가격·ADR·유동성·EMA)')) fail(`S13 winner tag must name the checks without the provider, got ${JSON.stringify(winner.tags)}`);
  if (EXTENSION_BANDS.nearBase !== 2 || extensionStateFor(3.8) !== 'normal' || extensionStateFor(2) !== 'near-base' || extensionStateFor(7) !== 'stretched') fail('S09 extension bands drifted');

  // S09/S02/S07: the stock summary reads the same bands, judges RSI on the shown digits, and names a lagging factor session.
  const { buildStockRead } = await load('src/domain/entity/stock-read.js');
  const summary = buildStockRead({ symbol: '005930.KS', row: { name: 'KR fixture', pctSma50: 11.4, adrPct: 3, pctSma200: 14, rsi: 69.94, pctFrom52wLow: 50, pctFrom52wHigh: -10 }, sessionLag: { session: '2026-10-08', latest: '2026-10-12', sessions: 1 } });
  const ext = summary.points.find((point) => point.id === 'extension')?.text || '';
  const rsiText = summary.points.find((point) => point.id === 'rsi')?.text || '';
  if (/기준선 가까이에 있는 상태/.test(ext) || !/3\.8배/.test(ext)) fail(`S09 stock summary must not call 3.8x near the line, got ${ext}`);
  if (!/RSI 69\.9/.test(rsiText) || /과열도 과매도도 아닌/.test(rsiText)) fail(`S02 RSI 69.9 must be shown with its digit and not read as neutral, got ${rsiText}`);
  if (!/^1거래일 전 종가 기준\(10\/8\)/.test(summary.headline)) fail(`S07 lagging factor session must lead the headline, got ${summary.headline}`);
  // The 위치 tile read '부담' for 52주 범위 21% — a place in the range is a measurement, not a risk
  // verdict. The point names its zone (범위 하단·중간·상단) and carries no favourable/burden tone.
  for (const [low, high, zone] of [[15, -32.6, '범위 하단'], [50, -25, '범위 중간'], [80, -5, '범위 상단']]) {
    const range = buildStockRead({ symbol: 'X', row: { name: 'X', pctFrom52wLow: low, pctFrom52wHigh: high } }).points.find((point) => point.id === 'range');
    if (range?.zone !== zone || range?.tone !== 'neutral') fail(`v60.30 52-week range point must name its zone ${zone} with a neutral tone, got ${JSON.stringify(range && { zone: range.zone, tone: range.tone, text: range.text })}`);
  }
  // A rank outside its own denominator (KR "890/239") is a mixed row set and is not shown; Korean sector name in the handoff.
  const mixedRank = buildStockRead({ symbol: '005930.KS', row: { name: 'KR fixture', sector: 'Technology', overallRank: 890 }, universeSize: 239 });
  const inRange = buildStockRead({ symbol: '005930.KS', row: { name: 'KR fixture', sector: 'Technology', overallRank: 188 }, universeSize: 239 });
  // The stock summary's rank is the screener's overall rank; the active screen's own order (screenRank) is another list.
  const screenOnly = buildStockRead({ symbol: '005930.KS', row: { name: 'KR fixture', sector: 'Technology', screenRank: 5, overallRank: 188 }, universeSize: 239 });
  if (!/ 188\/239/.test(screenOnly.points.find((point) => point.id === 'rank')?.text || '')) fail('v60.26 the stock summary quotes overallRank, never the active screen order (screenRank)');
  if (mixedRank.ranking || mixedRank.points.some((point) => point.id === 'rank')) fail('v57.54 rank above its denominator must not be shown');
  if (!/스크리너 종합 순위\(여러 요인의 가중 합\) 188\/239/.test(inRange.points.find((point) => point.id === 'rank')?.text || '')) fail('v57.54 in-range market rank must be shown on its own denominator');
  if (!/같은 섹터\(기술\)/.test(inRange.next.find((step) => step.route === 'screener')?.why || '')) fail('v57.54 screener handoff must use the Korean sector name');
  const { benchmarkRowFor } = await load('src/domain/market/indices/benchmarks.js');
  const benchHistory = ['2026-10-06', '2026-10-07', '2026-10-08', '2026-10-12'].map((date, index) => ({ date, kospi: 100 + index }));
  if (benchmarkRowFor('005930.KS', benchHistory, { through: '2026-10-08' }).asOf !== '2026-10-08' || benchmarkRowFor('005930.KS', benchHistory).asOf !== '2026-10-12') fail('S07 benchmark must cut at the factor session when asked');
  {
    // C1: index windows count sessions, not rows. S&P +0.1% per session with 10 sessions missing inside the
    // 63-session window: the true 63-session return is 6.50%; counting rows reached further back (7.57%).
    const { isCloseSessionDate: usSession } = await load('src/domain/briefing/market-read.js');
    const sessions = [];
    for (let t = Date.UTC(2026, 2, 1); t <= Date.UTC(2026, 9, 16); t += 86400000) { const d = new Date(t).toISOString().slice(0, 10); if (usSession(d, 'US')) sessions.push(d); }
    let level = 5000;
    const full = sessions.map((date) => ({ date, spx: (level *= 1.001) }));
    const gapped = full.filter((_, i) => !(i >= sessions.length - 40 && i < sessions.length - 30));
    const truth = (full.at(-1).spx / full.at(-1 - 63).spx - 1) * 100;
    const read = benchmarkRowFor('SPY', gapped).ret3m;
    if (!(Math.abs(read - truth) < 0.01)) fail(`v58.20 benchmark 3m return must span 63 sessions despite missing rows: ${read} vs ${truth}`);
  }

  // v57.81 (analysis audit 2026-10-15, screener + stock): trend labels pass ADR buffers (technical/bands.js), the why-drawer
  // has model-level contrary evidence, the MA stack reads the close first, and one validation count basis. Rows are the
  // audit's 10/14 closes.
  const bands = await load('src/domain/technical/bands.js');
  const { entryTiming } = await load('src/domain/screener/entry-timing.js');
  const pointOf = (read, id) => read.points.find((point) => point.id === id);
  const muRead = buildStockRead({ symbol: 'MU', row: { name: 'MU', pctSma50: -6.94, pctSma200: 28.48, adrPct: 3.82, ret5d: -15.97, rsi: 36.3 } });
  if (pointOf(muRead, 'extension')?.tone !== 'burden' || bands.extensionBand(-1.8) !== 'below') fail(`v57.81 MU -6.9% under the 50-day line must not be favourable, got ${JSON.stringify(pointOf(muRead, 'extension'))}`);
  if (pointOf(muRead, 'rsi')?.tone !== 'neutral') fail('v57.81 RSI between 30 and 70 is neutral, not favourable');
  const pyplRead = buildStockRead({ symbol: 'PYPL', row: { name: 'PYPL', pctSma50: 0.01, pctSma200: 12.55, adrPct: 2.29, ret5d: 2.09 } });
  if (!/^50일선 부근/.test(pyplRead.headline) || pointOf(pyplRead, 'trend')?.tone !== 'neutral' || pointOf(pyplRead, 'extension')?.tone === 'favorable') fail(`v57.81 PYPL +0.01% must read 50일선 부근, got ${pyplRead.headline}`);
  const mrvlRow = { sym: 'MRVL', name: 'MRVL', rank: 81, pctSma20: -4.1, pctSma50: 2.18, pctSma200: 40.72, adrPct: 5.11, ret5d: -13.82, ret1d: -8.73, ret1m: 10.66, rsi: 44.5 };
  const mrvlRead = buildStockRead({ symbol: 'MRVL', row: mrvlRow });
  if (/상승 추세/.test(mrvlRead.headline) || entryTiming(mrvlRow)[0] === '상위권·추세 양호') fail(`v57.81 MRVL after -13.8% in five sessions must not read 상승 추세 / 추세 양호, got ${mrvlRead.headline} / ${entryTiming(mrvlRow)[0]}`);
  const shaken = buildStockRead({ symbol: 'HPE', row: { name: 'HPE', pctSma50: 6.74, pctSma200: 63.71, adrPct: 5.02, ret5d: -12.46 } });
  if (pointOf(shaken, 'trend')?.tone === 'favorable' || /^상승 추세 ·/.test(shaken.headline)) fail(`v57.81 a five-session break past two daily ranges demotes 상승 추세, got ${shaken.headline}`);
  const krRow = { sym: '315640.KQ', name: 'KR fixture', rank: 66, pctSma50: 12, pctSma200: -29.63, adrPct: 4, ret5d: 1, ret1m: 7.25, rsi: 50 };
  if (entryTiming(krRow)[1] === 'entry-ready') fail('v57.81 a price under its 200-day line is not entry-ready');
  if (entryTiming({ ...krRow, pctSma200: 10, pctSma50: null })[1] === 'entry-ready') fail('v57.81 a null 50-day distance must fail the entry-ready label');
  if (!bands.modelContraryEvidence(mrvlRow).hits.some((hit) => /최근 5거래일 -13\.8%/.test(hit))) fail(`v57.81 why-drawer contrary evidence must list MRVL's five-session drop, got ${JSON.stringify(bands.modelContraryEvidence(mrvlRow))}`);
  if (!bands.modelContraryEvidence({ pctSma50: 1 }).unchecked.includes('RSI')) fail('v57.81 a missing input is listed as not checked, never as clear');
  const cleanRow = { sym: 'CLEAN', name: 'clean', rank: 80, pctSma20: 2, pctSma50: 6, pctSma200: 15, adrPct: 2, ret5d: 1.5, ret1m: 4, rsi: 55 };
  const cleanRead = buildStockRead({ symbol: 'CLEAN', row: cleanRow });
  if (!/^상승 추세/.test(cleanRead.headline) || pointOf(cleanRead, 'trend')?.tone !== 'favorable' || entryTiming(cleanRow)[1] !== 'entry-ready' || bands.modelContraryEvidence(cleanRow).hits.length) fail(`v57.81 a stock 3 ADR above its 50-day line, above its 200-day line with a positive week stays 상승 추세 and entry-ready, got ${cleanRead.headline} / ${entryTiming(cleanRow)}`);
  const etfRead = buildStockRead({ symbol: 'SPY', row: { name: 'SPY', sector: 'ETF', pctSma50: 3, pctSma200: 7, adrPct: 0.7, ret5d: 0.5 }, regime: { available: true, overall: '혼조', axes: [{ id: 'breadth', state: 'burden' }], counts: { burden: 1 } } });
  if (/상승 추세 종목에 속합니다/.test(pointOf(etfRead, 'market')?.text || '')) fail('v57.81 an ETF is not one of the few up-trend stocks');
  // RRG: a ratio inside the themes' neutral band is 경계, and a last week against the quadrant withholds the favourable tone.
  const rs = (end) => Array.from({ length: 40 }, (_, index) => ({ value: 100 + (index < 35 ? index * 0.05 : 1.75 + (index - 34) * end) }));
  const sectorRead = (item) => pointOf(buildStockRead({ symbol: 'NVDA', row: { name: 'NVDA', sector: 'Technology', pctSma50: 6, pctSma200: 15, adrPct: 2, ret5d: 1 }, rotation: { XLK: { quadrant: 'Leading', sessionDate: '2026-10-14', ...item } } }), 'sector');
  if (sectorRead({ rsRatio: 100.33, rsMomentum: 102, relativeStrength: rs(0.05) })?.tone !== 'neutral' || !/기준선 부근/.test(sectorRead({ rsRatio: 100.33, rsMomentum: 102, relativeStrength: rs(0.05) })?.text || '')) fail('v57.81 an RS-Ratio within the neutral band is 기준선 부근 (v57.91 wording; was 경계), not 선도');
  const reversed = sectorRead({ rsRatio: 104, rsMomentum: 102, relativeStrength: rs(-0.9) });
  if (reversed?.tone !== 'neutral' || !/최근 5거래일 상대강도 -/.test(reversed?.text || '')) fail(`v57.81 a Leading sector whose last five sessions fell is not favourable, got ${JSON.stringify(reversed)}`);
  if (sectorRead({ rsRatio: 104, rsMomentum: 102, relativeStrength: rs(0.05) })?.tone !== 'favorable') fail('v57.81 a clear Leading sector still reads favourable');
  // MA stack: the close is read against the 20- and 50-day lines before the stack (DELL closed 9.1% under its 20-day line).
  const stage = await load('src/domain/technical/stage.js');
  const stack = { sma5: 590, sma10: 585, sma20: 580, sma50: 540, sma100: 500, sma200: 420, sma50Prior: 530 };
  const pulled = stage.classifyMovingAverageStructure({ ...stack, lastClose: 560 });
  const broken = stage.classifyMovingAverageStructure({ ...stack, lastClose: 527 });
  const bearStack = stage.classifyMovingAverageStructure({ sma5: 400, sma10: 410, sma20: 420, sma50: 450, sma100: 480, sma200: 520, sma50Prior: 460, lastClose: 390 });
  if (pulled.trendState === 'UPTREND' || /정배열/.test(stage.MA_STRUCTURE_LABELS[pulled.stageEstimate] || '') || broken.trendState !== 'TREND_DAMAGED' || !/역배열/.test(stage.MA_STRUCTURE_LABELS[bearStack.stageEstimate] || '')
    || Object.values({ pulled, broken, bearStack }).some((s) => !stage.MA_STRUCTURE_LABELS[s.stageEstimate])) fail(`v57.81 MA stack must read the close first and every stage must have one label, got ${pulled.stageEstimate}/${broken.stageEstimate}/${bearStack.stageEstimate}`);
  // A close over a rising 50-day line that is over the 200-day line is 상승 추세 even when the
  // 5·10·20 order is mixed after two quiet sessions; that order stays its own field.
  const quiet = stage.classifyMovingAverageStructure({ sma5: 584, sma10: 586, sma20: 580, sma50: 540, sma100: 500, sma200: 420, sma50Prior: 530, lastClose: 585 });
  if (quiet.trendState !== 'UPTREND' || quiet.shortMAState !== 'SHORT_MIXED' || !/상승 추세/.test(stage.MA_STRUCTURE_LABELS[quiet.stageEstimate])) fail(`D7 close > rising 50 > 200 with a mixed short order is 상승 추세, got ${quiet.trendState}/${quiet.shortMAState}`);
  const crossDown = stage.classifyMovingAverageStructure({ sma5: 584, sma10: 586, sma20: 580, sma50: 540, sma100: 560, sma200: 550, sma50Prior: 530, lastClose: 585 });
  if (crossDown.trendState === 'UPTREND') fail('D7 a 50-day line under the 200-day line is not 상승 추세');
  const dropBars = Array.from({ length: 220 }, (_, index) => ({ date: new Date(Date.UTC(2026, 0, 1) + index * 86400000).toISOString().slice(0, 10), close: index < 219 ? 100 + index * 0.5 : (100 + 218 * 0.5) * 0.97 }));
  const dellLike = stage.deriveTechnicalStageFromOhlcv({ symbol: 'dell', ohlcv: dropBars, now: Date.UTC(2026, 7, 9) });
  // One validation count basis (net of cost) for the screener read, the stock read and the 과거 검증 tab.
  const { summarizeValidation: summarizeForBasis } = await load('src/ui/components/screener-validation.js');
  const basisSummary = summarizeForBasis([{ date: '2026-10-15', n: 1138, dates: 6, quantileSpreadNet: -1.83, hitRate: 50, netHitRate: 33.3, ic: { composite: -0.005 } }]);
  const { buildScreenerRead } = await load('src/domain/screener/screener-read.js');
  const basisRows = Array.from({ length: 25 }, (_, index) => ({ sym: `R${index}`, sector: 'Technology', overallRank: index + 1, pctSma50: 5, adrPct: 2, ret5d: index < 3 ? -6 : 1, factorScores: { trend: 70 } }));
  const basisRead = buildScreenerRead({ rows: basisRows, validation: { ...basisSummary, modelMatch: true } });
  if (basisSummary.wins !== 2 || basisSummary.winsBasis !== 'net' || !/비용 후 2회/.test(basisRead.headline)) fail(`v57.81 one validation count basis (net) must be named, got ${basisRead.headline}`);
  const health = basisRead.points.find((point) => point.id === 'health');
  if (health?.tone !== 'neutral' || !/추세 팩터/.test(health.text) || !/하루 평균 변동폭의 2배 넘게 하락/.test(health.text)) fail(`v57.81 상위권 추세 is neutral, names the trend factor and the five-session drawdown share, got ${JSON.stringify(health)}`);
  // The trust word follows the spread as printed (two decimals): 0.003%p prints 0.00%p and is neither ahead nor behind.
  const spreadRead = (spreadNet, distinguishable = true) => {
    const read = buildScreenerRead({ rows: basisRows, validation: { available: true, modelMatch: true, distinguishable, spreadNet, rebalances: 12, wins: 6 } });
    return { trust: read.points.find((point) => point.id === 'trust') || {}, headline: read.headline || '' };
  };
  const flatSpread = spreadRead(0.003);
  if (flatSpread.trust.tone !== 'neutral' || /앞섰|뒤처/.test(flatSpread.trust.text || '') || !/0\.00%p/.test(flatSpread.trust.text || '') || !/과거 상위 20%와 하위의 차이 없음/.test(flatSpread.headline) || /하위보다 앞섬/.test(flatSpread.headline)) fail(`v59.97 a 0.003%p spread prints 0.00%p and must read neutral with no 앞섰 word, got ${JSON.stringify(flatSpread)}`);
  const smallSpread = spreadRead(0.006);
  if (smallSpread.trust.tone !== 'favorable' || !/평균 0\.01%p 앞섰습니다/.test(smallSpread.trust.text || '') || !/과거 상위 20%가 하위보다 앞섬/.test(smallSpread.headline)) fail(`v59.97 a 0.006%p spread prints 0.01%p 앞섰습니다, got ${JSON.stringify(smallSpread)}`);
  const flatUndecided = spreadRead(0.003, false);
  if (flatUndecided.trust.tone !== 'neutral' || /앞섰지만|뒤졌지만/.test(flatUndecided.trust.text || '') || !/0\.00%p/.test(flatUndecided.trust.text || '')) fail(`v59.97 an undecided 0.00%p spread carries no 앞섰지만, got ${JSON.stringify(flatUndecided)}`);
  // The fiscal headline carries its FY; an annual filing past the longest 10-K deadline after the next FY end is flagged.
  const { buildFiscalRead: fiscalForHero } = await load('src/domain/fundamental/fiscal-read.js');
  const fyHistory = [{ periodEnd: '2024-06-30', revenue: 10e9, netIncome: 1e9, equity: 8e9 }, { periodEnd: '2025-06-30', revenue: 12e9, netIncome: 1.3e9, equity: 9e9 }];
  const overdueHero = fiscalForHero({ symbol: 'OLD', row: { factorSessionDate: '2026-10-14' }, fundamentals: { symbol: 'OLD', fiscalHistory: fyHistory } });
  const onTimeHero = fiscalForHero({ symbol: 'OLD', row: { factorSessionDate: '2026-08-14' }, fundamentals: { symbol: 'OLD', fiscalHistory: fyHistory } });
  if (!/^FY2025 매출 \+20\.0%/.test(overdueHero.headline || '') || !/다음 연간 공시 예정 지남/.test(overdueHero.headline) || /예정 지남/.test(onTimeHero.headline || '')) fail(`v57.81 fiscal hero FY / overdue flag drifted, got ${overdueHero.headline} | ${onTimeHero.headline}`);
  const flatMargin = fiscalForHero({ symbol: 'FLAT', fundamentals: { symbol: 'FLAT', fiscalHistory: [{ periodEnd: '2024-12-31', revenue: 10e9, netIncome: 1e9 }, { periodEnd: '2025-12-31', revenue: 10.1e9, netIncome: 1.02e9 }] } });
  if (flatMargin.points.some((point) => (point.id === 'margin' || point.id === 'growth') && point.tone !== 'neutral')) fail('v57.81 a change inside the ±2 flat band reads neutral');
  const oneRevision = (await load('src/domain/fundamental/consensus-read.js')).buildConsensusPoint({ valuationPrice: 226.32, factorSessionDate: '2026-10-12' }, { asOf: '2026-10-13T22:00:00Z', fwd: { from: '2026-10', to: '2027-07', eps: 11.91, minEstimates: 11, up4w: 1, down4w: 0 }, trailing: { eps: 6.9 } }, { now: Date.parse('2026-10-14T00:00:00Z') });
  if (oneRevision?.tone !== 'neutral') fail('v57.81 a margin of one revision is not a consensus direction');
  if (!dellLike.structure.fullBull ||dellLike.indicators.trend === 'above-ma20' || dellLike.indicators.current >= dellLike.indicators.ma20 || dellLike.structure.stageEstimate === 'STAGE_2_ADVANCE') fail(`v57.81 a close under the 20-day line is not above-ma20 nor 정배열, got ${JSON.stringify(dellLike.indicators)} ${dellLike.structure.stageEstimate}`);

  // S11: the company headline keeps the return only (the factor rank above has a different denominator).
  const { buildCompanyAnalysis } = await load('src/domain/entity/company-analysis.js');
  const peerRows = ['AAA', 'BBB', 'CCC'].map((sym, index) => ({ sym, name: sym, factorSessionDate: '2026-10-09', ret3m: 10 - index }));
  const company = buildCompanyAnalysis({ symbol: 'BBB', row: peerRows[1], rows: peerRows, nowMs: Date.parse('2026-10-13T12:00:00Z') });
  if (/번째/.test(company.headline || '')) fail(`S11 company headline must not carry a second rank, got ${company.headline}`);
  // A KR theme group whose only sub-theme carries its own name reads once ("반도체 / HBM, 반도체 / HBM").
  const krThemed = buildCompanyAnalysis({ symbol: 'BBB', row: peerRows[1], rows: peerRows, nowMs: Date.parse('2026-10-13T12:00:00Z'), themes: [{ id: 'kr-hbm', nameKr: '반도체 / HBM', subThemes: [{ name: '반도체 / HBM', tickers: ['BBB'] }] }, { id: 'kr-hbm', nameKr: '반도체 / HBM', subThemes: [{ name: '반도체 / HBM', tickers: ['BBB'] }] }] });
  if (krThemed.associations.length !== 1 || krThemed.associations[0].subThemes.length) fail(`v57.54 duplicate theme chip, got ${JSON.stringify(krThemed.associations)}`);

  // S06/S18/S19: PER names its fiscal year and months since; losses read with the sign first; negative ROE says why.
  const { buildFiscalRead, formatUsdShort } = await load('src/domain/fundamental/fiscal-read.js');
  if (formatUsdShort(-147.8e9) !== '-1,478억 달러' || formatUsdShort(416.2e9) !== '4,162억 달러') fail(`S18/F33 signed Korean-unit USD format drifted: ${formatUsdShort(-147.8e9)}`);
  const per = buildFiscalRead({ symbol: 'AAPL', row: { pe: 45, factorSessionDate: '2026-10-12' }, fundamentals: { symbol: 'AAPL', fiscalHistory: [{ periodEnd: '2024-09-28', revenue: 391e9, netIncome: 93.7e9, equity: 57e9 }, { periodEnd: '2025-09-27', revenue: 416e9, netIncome: 112e9, equity: 74e9 }] } });
  {
    // C1: a PER priced on earnings available to common (market cap 1600 / common 80 = 20) is not rebuilt
    // from net income (1600/120 = 13.3 was shown as 16.7) nor divided by net-income growth, and its basis says common.
    const commonRow = { pe: 20, _valuationPeEarningsBasis: 'fy', _valuationPeEarningsConcept: 'common', _fundamentalPeriodEnd: '2025-12-31', factorSessionDate: '2026-06-01' };
    const commonRead = buildFiscalRead({ symbol: 'X', row: commonRow,
      fundamentals: { symbol: 'X', periodType: 'FY', observedAt: '2025-12-31', revenue: 1000, netIncome: 100, fiscalHistory: [{ periodEnd: '2024-12-31', revenue: 900, netIncome: 90 }, { periodEnd: '2025-12-31', revenue: 1000, netIncome: 100 }] },
      quarters: [['2025-06-30', 30], ['2025-09-30', 30], ['2025-12-31', 30], ['2026-03-31', 30]].map(([periodEnd, netIncome]) => ({ periodEnd, netIncome })) });
    const commonPoint = commonRead.points.find((point) => point.id === 'earnings') || {};
    if (commonPoint.peTtm != null || /PEG/.test(commonPoint.text.split('. PEG는')[0]) || !/PER 20\.0배\(FY2025 보통주 귀속 순이익 기준/.test(commonPoint.text)) fail(`v58.20 common-earnings PER must not be rebuilt from net income or paired with PEG: ${commonPoint.text}`);
    const { normalizeScreener: normalizeForConcept } = await load('src/data/normalize/screener.js');
    const carried = normalizeForConcept({ rows: [{ ticker: 'X', sym: 'X', pe: 20, _valuationPeEarningsConcept: 'common' }] }).rows?.[0];
    if (carried?._valuationPeEarningsConcept !== 'common') fail('v58.20 the screener normalizer must carry the PER earnings concept to consumers');
    if (!/_valuationPeEarningsConcept: factor\.peEarningsConcept/.test(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src/data/providers/screener.js'), 'utf8'))) fail('v58.20 the screener provider must map peEarningsConcept');
  }
  const earnings = per.points.find((point) => point.id === 'earnings')?.text || '';
  // 2026-10-14 audit #2: basis reads "FY2025 순이익 기준, 2025-09 마감, 경과 n개월"; four newer quarters add a labelled second figure.
  if (!/PER 45\.0배\(FY2025 순이익 기준, 2025-09 마감, 경과 12개월\)/.test(earnings)) fail(`S06 PER must name its fiscal-year basis and age, got ${earnings}`);
  if (/최근 4개 분기/.test(earnings)) fail(`audit #2 no trailing-quarter PER without newer quarters, got ${earnings}`);
  const perTtm = buildFiscalRead({ symbol: 'AAPL', row: { pe: 45, factorSessionDate: '2026-10-12' }, quarters: [['2025-12-27', 30e9], ['2026-03-28', 25e9], ['2026-06-27', 24e9], ['2025-09-27', 28e9]].map(([periodEnd, netIncome]) => ({ periodEnd, netIncome, revenue: netIncome * 4 })), fundamentals: { symbol: 'AAPL', fiscalHistory: [{ periodEnd: '2024-09-28', revenue: 391e9, netIncome: 93.7e9, equity: 57e9 }, { periodEnd: '2025-09-27', revenue: 416e9, netIncome: 112e9, equity: 74e9 }] } }).points.find((point) => point.id === 'earnings')?.text || '';
  if (!/PER 약 47\.1배\(최근 4개 분기 합, 2026-06 분기까지\), FY2025 기준 45\.0배\(FY2025 순이익 기준[^)]*\)/.test(perTtm)) fail(`audit #2 / v57.54: the trailing four-quarter PER leads and the FY PER sits beside it, labelled, got ${perTtm}`);
  const loss = buildFiscalRead({ symbol: 'LOSS', fundamentals: { symbol: 'LOSS', fiscalHistory: [{ periodEnd: '2024-12-31', revenue: 10e9, netIncome: 1e9, equity: 10e9 }, { periodEnd: '2025-12-31', revenue: 9e9, netIncome: -2e9, equity: 8e9 }] } });
  if (!/순손실로 자본이 줄어든 해/.test(loss.points.find((point) => point.id === 'roe')?.text || '')) fail('S19 negative ROE must be read as a loss year');

  // S01: value/quality freshness is the provider's 456-day fiscal-period rule — a filing 12 months old is current.
  const period = await load('src/domain/fundamental/period.js');
  const providerModule = await load('src/data/providers/screener.js');
  if (period.FUNDAMENTAL_MAX_PERIOD_AGE_DAYS !== 456 || providerModule.FUNDAMENTAL_MAX_PERIOD_AGE_DAYS !== 456 || providerModule.fundamentalPeriodTooOld !== period.fundamentalPeriodTooOld) fail('S01 provider and ranker must share one fundamental period rule');
  const { computeFactorRanks: rankS01 } = await load('src/domain/screener/factor-ranks.js');
  const fundamentalRow = (index, periodEnd) => ({ sym: `F${index}`, sector: 'Tech', ret1m: index, ret3m: index * 0.8, ret6m: index * 0.5, pctSma50: index, pctSma200: index * 0.6, vol: 20 - index,
    observedAt: '2026-10-12T13:30:00.000Z', factorObservedAt: '2026-10-12T13:30:00.000Z', factorSessionDate: '2026-10-12', factorSourceKind: 'T3_PUBLIC_DELAYED', factorAllowedUse: 'research-relative-ranking-only', factorQuality: { status: 'CURRENT', stale: false },
    pe: 10 + index, pb: 1 + index / 10, roe: 10 + index, margin: 5 + index, revGrowth: index,
    _fundamentalObservedAt: '2025-10-31T14:01:26.000Z', _fundamentalPeriodEnd: periodEnd, _fundamentalSourceKind: 'T1_OFFICIAL', _fundamentalAllowedUse: 'research-relative-ranking-only', _fundamentalQuality: { status: 'CURRENT', stale: false } });
  const fresh = rankS01({ rows: Array.from({ length: 8 }, (_, i) => fundamentalRow(i + 1, '2025-09-27')), now: Date.parse('2026-10-13T06:00:00Z') });
  const old = rankS01({ rows: Array.from({ length: 8 }, (_, i) => fundamentalRow(i + 1, '2025-06-30')), now: Date.parse('2026-10-13T06:00:00Z') });
  if (!fresh.activeFactors.includes('value') || !fresh.activeFactors.includes('quality')) fail(`S01 a fiscal period 380 days before the session must keep value/quality active, got ${JSON.stringify(fresh.activeFactors)}`);
  if (old.activeFactors.includes('value') || !/456일/.test(old.inactiveFactorReasons.value || '')) fail(`S01 a fiscal period 469 days old must be held with the 456-day reason, got ${JSON.stringify(old.inactiveFactorReasons)}`);

  // S01/S03/S04/S16 UI: a profile under the 80% computable floor is measured; structure-class aliases are retired.
  const screenerPage = await load('src/ui/pages/screener.js');
  const coverage = { momentum: { active: true }, trend: { active: true }, lowvol: { active: true }, kalman: { active: true }, size: { active: false }, value: { active: false }, quality: { active: false } };
  const swing = screenerPage.profileComputability({ momentum: 0.30, trend: 0.28, lowvol: 0.12, size: 0.07, value: 0.07, quality: 0.07, kalman: 0.09 }, coverage);
  if (!swing || swing.available !== false || swing.pct !== 79 || swing.missing.join(',') !== 'size,value,quality') fail(`S01 swing profile computability drifted, got ${JSON.stringify(swing)}`);
  if (screenerPage.SCREENER_COLUMN_REGISTRY.some((column) => column.key === 'signal')) fail('S03 the always-null structure-class column must be retired');
  const optionDoc = (() => {
    const options = ['', 'WINNER', 'RSPULLBACK'].map((value) => ({ value, textContent: value || '전체', dataset: {}, disabled: false }));
    const nodes = { 'scr-cap': { value: 'MEGA', hidden: false }, 'scr-setup': { value: 'WINNER', options } };
    return { getElementById: (id) => nodes[id] || null, querySelectorAll: () => [], nodes };
  })();
  screenerPage.syncScreenerControlAvailability(optionDoc, { rows: [{ sym: '005930.KS', setupProfile: { winnerFilter: 'unavailable', relativeStrengthPullback: 'not-confirmed' } }], listingMarket: 'KR' });
  if (optionDoc.nodes['scr-cap'].hidden !== true || optionDoc.nodes['scr-cap'].value !== '' || optionDoc.nodes['scr-setup'].options[1].disabled !== true || !/자료 미발행/.test(optionDoc.nodes['scr-setup'].options[1].textContent) || optionDoc.nodes['scr-setup'].options[2].disabled !== false || optionDoc.nodes['scr-setup'].value !== '') fail('S04/S16 controls without published input must be disabled or hidden with the reason');

  // S04: a US row compares its 3-month return with SPY from the same artifact session; KR stays unavailable.
  const spyArtifact = { asOf: '2026-10-13T04:07:00.000Z', factorObservedAt: '2026-10-12T13:30:00.000Z', data: {
    SPY: { ret3m: 3.75, factorSessionDate: '2026-10-12' }, AAA: { ret3m: 10, factorSessionDate: '2026-10-12' }, OLD: { ret3m: 5, factorSessionDate: '2026-10-09' }, '005930.KS': { ret3m: -17, factorSessionDate: '2026-10-08' } } };
  const spyProvider = providerModule.createScreenerProvider({ httpClient: { requestJson: async (url) => url.includes('screener.json') ? { ok: true, data: spyArtifact } : { ok: false, error: 'HTTP_404' } }, clock: { now: () => Date.parse('2026-10-13T06:00:00Z') }, yieldImpl: async () => {} });
  const spyRows = (await spyProvider.readCurrent()).rows;
  const byBench = Object.fromEntries(spyRows.map((row) => [row.sym, row.benchmarkRet]));
  if (byBench.AAA !== 3.75 || byBench.OLD !== null || byBench['005930.KS'] !== null || byBench.SPY !== null) fail(`S04 SPY benchmark must apply only to same-session US rows, got ${JSON.stringify(byBench)}`);

  // Forward PER — close over next-four-quarter consensus EPS; growth on the same adjusted basis; stale or
  // missing consensus shows nothing; a big expected jump carries the cyclical-peak caution; never a score input.
  const consensus = await load('src/domain/fundamental/consensus-read.js');
  const consensusNow = Date.parse('2026-10-14T00:00:00Z');
  const consensusRow = { asOf: '2026-10-13T22:00:00Z', fwd: { from: '2026-10', to: '2027-07', eps: 11.91, hi: 13.11, lo: 11, minEstimates: 11, up4w: 2, down4w: 0 }, trailing: { from: '2025-10', to: '2026-07', eps: 6.9 } };
  const consensusPoint = consensus.buildConsensusPoint({ valuationPrice: 226.32, factorSessionDate: '2026-10-12' }, consensusRow, { now: consensusNow });
  if (!consensusPoint || Math.abs(consensusPoint.fwdPe - 19.0) > 0.05 || Math.abs(consensusPoint.trailingPe - 32.8) > 0.05 || Math.round(consensusPoint.growth) !== 73
    || !/^Forward PER 약 19\.0배, 직전 4개 분기 조정 기준 32\.8배, 예상 이익 \+73% — 종가 \$226\.32\(2026-10-12\)/.test(consensusPoint.text) || /정점 근처/.test(consensusPoint.text) /* v60.50: the caution moved to priced-in.js (ci-stock-reading-defects-check §9) */ || !/점수에는 쓰지 않습니다/.test(consensusPoint.text) || consensusPoint.tone !== 'favorable') fail(`v57.54 forward PER reading drifted: ${JSON.stringify(consensusPoint)}`);
  if (consensus.consensusView({ valuationPrice: 226.32 }, { ...consensusRow, asOf: '2026-09-01T00:00:00Z' }, { now: consensusNow }) !== null
    || consensus.consensusView({}, consensusRow, { now: consensusNow }) !== null || consensus.consensusView({ valuationPrice: 10 }, { unavailable: true }, { now: consensusNow }) !== null) fail('v57.54 stale, priceless or unavailable consensus must read as nothing');
  const lossView = consensus.consensusView({ valuationPrice: 10, factorSessionDate: '2026-10-12' }, { ...consensusRow, fwd: { ...consensusRow.fwd, eps: -0.4 } }, { now: consensusNow });
  if (!lossView || lossView.fwdPe !== null) fail('v57.54 an expected loss has no forward PER');
  // Codex audit F29: a stale close beside a fresh consensus builds no "current" Forward PER.
  if (consensus.consensusView({ valuationPrice: 226.32, factorSessionDate: '2020-01-02' }, consensusRow, { now: consensusNow }) !== null
    || !consensus.consensusView({ valuationPrice: 226.32, factorSessionDate: '2026-10-12' }, consensusRow, { now: consensusNow })) fail('v57.83 the consensus view checks the close date as well as the estimate date');
  if (consensus.consensusView({ valuationPrice: 226.32 }, consensusRow, { now: consensusNow }) !== null) fail('v57.84 an undated close fails closed (no Forward PER without its close date)');
  const { buildConsensusRow, nextConsensusRow } = await load('scripts/fetch-consensus-estimates.mjs');
  const goodRow = { asOf: '2026-10-01T00:00:00Z', fwd: { eps: 4 } };
  if (nextConsensusRow(goodRow, null, '2026-10-14T00:00:00Z') !== goodRow
    || !nextConsensusRow(goodRow, null, '2026-10-30T00:00:00Z').unavailable || !nextConsensusRow(undefined, null, '2026-10-14T00:00:00Z').unavailable
    || nextConsensusRow(goodRow, { asOf: 'x' }, '2026-10-14T00:00:00Z').asOf !== 'x') fail('v57.54 an empty consensus answer keeps a good row inside 21 days instead of hiding it for 14');
  const builtRow = buildConsensusRow({ quarterlyForecast: { rows: ['Jul 2026', 'Oct 2026', 'Jan 2027', 'Apr 2027', 'Jul 2027'].map((fiscalEnd, i) => ({ fiscalEnd, consensusEPSForecast: 1 + i, highEPSForecast: 2 + i, lowEPSForecast: i, noOfEstimates: 5, up: 1, down: 0 })) } },
    { earningsSurpriseTable: { rows: ['Jul 2026', 'Apr 2026', 'Jan 2026', 'Oct 2025'].map((fiscalQtrEnd) => ({ fiscalQtrEnd, eps: 1, dateReported: '8/26/2026' })) } }, 'now');
  if (builtRow?.fwd?.from !== '2026-10' || builtRow.fwd.eps !== 14 || builtRow.trailing.eps !== 4 || builtRow.fwd.up4w !== 4) fail(`v57.54 a forecast row already reported is not "ahead", got ${JSON.stringify(builtRow)}`);
  // never-fetched symbols go by index weight, then 30-session dollar volume, before older rows.
  const { pickBatch, consensusPriority } = await load('scripts/fetch-consensus-estimates.mjs');
  const consensusPriorityMap = consensusPriority({ indexWeights: { columns: ['sym', 'sector', 'weight', 'name'], rows: [['MSFT', 'IT', 6.1, 'Microsoft'], ['AAPL', 'IT', 6.5, 'Apple']] },
    data: { AAPL: { dollarVolume30d: 1e10, dollarVolumeCurrency: 'USD' }, ZZZ: { dollarVolume30d: 5e9, dollarVolumeCurrency: 'USD' }, AAA: { dollarVolume30d: 1e6, dollarVolumeCurrency: 'USD' } } });
  const pickNow = Date.parse('2026-10-14T00:00:00Z');
  const picked = pickBatch(['AAA', 'OLD', 'ZZZ', 'MSFT', 'AAPL'], { OLD: { asOf: '2026-09-01T00:00:00Z' } }, pickNow, 5, consensusPriorityMap);
  if (picked.join(',') !== 'AAPL,MSFT,ZZZ,AAA,OLD' || pickBatch(['B', 'A'], {}, pickNow, 2).join(',') !== 'A,B') fail(`consensus batch must order first-time symbols by weight then dollar volume, got ${picked.join(',')}`);

  // v57.54 (owner image 3): per-market price temperature — five three-year ranks side by side, an extreme spell only
  // when three components sit in the same decile, no average (D02); US markets first; the producer never ranks an
  // intraday print and fills an empty provider close from the exchange series.
  const temp = await load('src/domain/market/sentiment/market-temperature.js');
  const tempDates = [];
  for (let t = Date.UTC(2020, 0, 1); tempDates.length < 1300; t += 86400000) { const day = new Date(t).getUTCDay(); if (day && day < 6) tempDates.push(new Date(t).toISOString().slice(0, 10)); }
  const wave = (i) => 100 * Math.exp(i * 0.0004) * (1 + 0.01 * Math.sin(i / 7) + 0.006 * Math.sin(i / 3.1));
  const selloff = tempDates.map((date, i) => [date, i < 1285 ? wave(i) : wave(1284) * (1 - 0.018 * (i - 1284))]);
  const cold = temp.buildMarketTemperature(selloff);
  if (!cold || cold.state !== 'cold' || cold.cold < 3 || cold.streak < 1 || cold.components.length !== 5 || cold.history.length !== 504 || !cold.outcomes.all?.h63?.n || !('h21' in cold.outcomes.cold)) fail(`v57.54 a sharp selloff after a steady rise must read as a cold spell with outcomes, got ${JSON.stringify(cold && { state: cold.state, cold: cold.cold, streak: cold.streak })}`);
  if ('score' in cold || 'average' in cold || cold.components.some((row) => !(row.score >= 0 && row.score <= 100))) fail('v57.54 D02: the temperature carries component ranks, never an averaged score');
  if (temp.buildMarketTemperature(selloff.slice(0, 400)) !== null) fail('v57.54 fewer than two years of closes is not ranked');
  {
    // v58.80 (first-users bundle 1): the 20-session return is stored precisely enough that the screen rounds it once.
    const n = selloff.length - 1;
    const ret20 = selloff[n][1] / selloff[n - 20][1] - 1;
    const stored = cold.components.find((row) => row.id === 'ret20')?.raw;
    if (!(Math.abs(stored - ret20) < 1e-6)) fail(`v58.80 temperature raw must keep six places, got ${stored} for ${ret20}`);
  }
  if (temp.TEMPERATURE_MARKETS.slice(0, 2).some((market) => market.region !== 'us') || temp.TEMPERATURE_MARKETS.findIndex((market) => market.id === 'kospi') < 2) fail('v57.54 US markets lead the temperature list; Korea and Japan follow');
  const { mergeSessions } = await load('scripts/build-market-temperature.mjs');
  const merged = mergeSessions([['2026-10-12', 6384.24], ['2026-10-13', null], ['2026-10-14', 6123.29]], [['2026-10-13', 6035.35]], 'kospi', Date.parse('2026-10-14T03:00:00Z'));
  if (JSON.stringify(merged.rows) !== JSON.stringify([['2026-10-12', 6384.24], ['2026-10-13', 6035.35]]) || merged.gaps.length) fail(`v57.54 the exchange close fills the empty provider session and today's intraday KOSPI print is not a close, got ${JSON.stringify(merged)}`);
  // The portal daily series is the merged KRX + Nextrade last price, so it fills an
  // empty KRX session but never replaces a provider KRX close (SK hynix 10/20 1,223,000 was rewritten to 1,190,000).
  const { reconcileKrExchangeCloses } = await load('scripts/producer/kr-exchange.mjs');
  const krRows = [{ date: '2026-10-16', close: 1272000, adjClose: 1272000, high: 1325000, low: 1247000 }, { date: '2026-10-19', close: 1277000, adjClose: 1277000, high: 1309000, low: 1208000 }, { date: '2026-10-21', close: 1250000, adjClose: 1250000, high: 1260000, low: 1240000 }];
  const krExchange = [{ date: '2026-10-16', close: 1265000, high: 1325000, low: 1247000 }, { date: '2026-10-19', close: 1304000, high: 1309000, low: 1208000 }, { date: '2026-10-20', close: 1190000, high: 1267000, low: 1183000 }];
  const krRec = reconcileKrExchangeCloses(krRows, krExchange, { nowMs: Date.parse('2026-10-21T09:00:00Z') });
  // After 2026-09-13 the portal close is the merged price, so an empty KRX session stays empty (listed) instead of taking it.
  const krOld = reconcileKrExchangeCloses([{ date: '2026-09-09', close: 100, adjClose: 100, high: 101, low: 99 }, { date: '2026-09-11', close: 102, adjClose: 102, high: 103, low: 101 }], [{ date: '2026-09-09', close: 100, high: 101, low: 99 }, { date: '2026-09-10', close: 101, high: 102, low: 100 }], { nowMs: Date.parse('2026-09-12T09:00:00Z'), nullCloseDates: ['2026-09-10'] });
  if (krRec.rows.find((row) => row.date === '2026-10-19')?.close !== 1277000 || krRec.rows.some((row) => row.date === '2026-10-20') || krRec.report.correctedCloses !== 0 || krRec.report.divergentCloses !== 2 || krRec.report.filledSessions !== 0
    || krOld.rows.find((row) => row.date === '2026-09-10')?.close !== 101 || krOld.report.filledSessions !== 1) fail(`v58.52 the portal series fills only a pre-Nextrade empty KRX session and never replaces a KRX close, got ${JSON.stringify({ krRec, krOld })}`);
  const gapped = mergeSessions([['2026-10-09', 69030.92], ['2026-10-13', null]], [], 'nikkei', Date.parse('2026-10-14T03:00:00Z'));
  if (gapped.rows.length !== 1 || gapped.gaps[0] !== '2026-10-13') fail(`v57.54 a session still empty after reconciliation is dropped and listed, got ${JSON.stringify(gapped)}`);
  // 11/10 01:22Z Yahoo blanked the 11/9 Tokyo close while 11/10 traded; the merged series ended at
  // 11/6 and the published Nikkei basis stepped back (11-09 → 11-06, change1d -5.96%). An older basis keeps the published body.
  const { nextMarketBody } = await load('scripts/build-market-temperature.mjs');
  const tokyoMorning = mergeSessions([['2026-11-05', 50000], ['2026-11-06', 47020.0], ['2026-11-09', null], ['2026-11-10', null]], [], 'nikkei', Date.parse('2026-11-10T01:22:00Z'));
  const publishedNikkei = { label: '닛케이 225', asOf: '2026-11-09', change1d: 2.33 };
  const kept = nextMarketBody({ label: '닛케이 225', asOf: tokyoMorning.rows.at(-1)[0], change1d: -5.96 }, publishedNikkei);
  const advanced = nextMarketBody({ label: '닛케이 225', asOf: '2026-11-10', change1d: 0.4 }, publishedNikkei);
  if (tokyoMorning.rows.at(-1)[0] !== '2026-11-06' || !kept.retained || kept.body !== publishedNikkei || advanced.retained || advanced.body.asOf !== '2026-11-10' || nextMarketBody(null, null).body !== null)
    fail(`v60.18 D11 the temperature basis never steps back: ${JSON.stringify({ tokyoMorning: tokyoMorning.rows.at(-1), kept, advanced })}`);
  // The recent direction is the leg from the window's latest turn to today, with its points;
  // a turn of any age counts, and a leg under one typical day after it is a pause, never "… 중".
  const { recentDirection, directionPredicate, directionKey } = await load('src/domain/market/signal/recent-direction.js');
  const pts = (list) => list.map(([date, value]) => ({ date, value }));
  const typicalPad = (from, value, n, half = 0.005) => Array.from({ length: n }, (_, i) => [`2026-10-${String(from + i).padStart(2, '0')}`, value * (1 + (i % 2 ? half : -half))]); // a typical day of about 2×half
  const vixPath = [...typicalPad(1, 18, 22, 0.035), ['2026-11-03', 20.83], ['2026-11-04', 16.61], ['2026-11-05', 28.18], ['2026-11-06', 25.64], ['2026-11-09', 19.92], ['2026-11-10', 19.46], ['2026-11-11', 17.49]];
  const vix11 = recentDirection(pts(vixPath)), vix12 = recentDirection(pts([...vixPath, ['2026-11-12', 18.7]])), vix13 = recentDirection(pts([...vixPath, ['2026-11-12', 18.7], ['2026-11-13', 19.3]]));
  const soxx13 = recentDirection(pts([...typicalPad(1, 150, 22), ['2026-11-06', 136.53], ['2026-11-09', 146.76], ['2026-11-10', 146.59], ['2026-11-11', 155.4], ['2026-11-12', 155.0], ['2026-11-13', 149.3]]));
  const netRise = recentDirection(pts([...typicalPad(1, 15, 22), ['2026-11-09', 15], ['2026-11-10', 14.95], ['2026-11-11', 15.5], ['2026-11-12', 16], ['2026-11-13', 16.5], ['2026-11-16', 16.8]]));
  const flat = recentDirection(pts([...typicalPad(1, 100, 22), ['2026-11-09', 100], ['2026-11-10', 100.2], ['2026-11-11', 99.9], ['2026-11-12', 100.1], ['2026-11-13', 100], ['2026-11-14', 100.3]]));
  const said = { vix11: directionPredicate(vix11, { digits: 0 }), vix12: directionPredicate(vix12, { digits: 0 }), vix13: directionPredicate(vix13, { digits: 0 }), soxx13: directionPredicate(soxx13, { below: true }), netRise: directionPredicate(netRise) };
  if (said.vix11 !== '11/4 16.61에서 +70% 오른 뒤 11/5 28.18부터 나흘 -38% 하락 중입니다'
    || said.vix12 !== '11/5 28.18에서 -38% 내려온 뒤 11/11 17.49부터 하루 +7%로 방향이 뚜렷하지 않습니다' || directionKey(vix12) !== 'holdAfterDown'
    || said.vix13 !== '11/6 25.64에서 -32% 내려온 뒤 11/11 17.49부터 이틀 +10% 반등 중입니다' || directionKey(vix13) !== 'up'
    || said.soxx13 !== '11/6 136.53에서 +13.8% 오른 뒤 11/11 155.40부터 이틀 -3.9% 하락 중입니다' || directionKey(soxx13) !== 'downAfterUp'
    || netRise?.turned || said.netRise !== '5거래일 +12.0% 상승 중입니다'
    || flat?.dir !== 'flat' || flat.turned || recentDirection(pts([['2026-11-13', 1]])) !== null) fail(`v60.18 D6/D8 recent direction: ${JSON.stringify({ said, flat })}`);
  // The hero composes the leaders' and the index's level and direction the same way, says a shared state once, and keeps the
  // hero contract (one sentence, no digits, at most 45 characters) in every combination.
  const { leaderStateLine, leaderCapLine } = await load('src/domain/briefing/market-read.js');
  const shapes = [null, vix13, soxx13, vix12, recentDirection(pts([...vixPath.slice(0, -1), ['2026-11-11', 30]])), { ...vix12, prior: { ...vix12.prior, dir: 'up' } }, flat, netRise];
  const heroBad = [];
  for (const belowMa50 of [true, false]) for (const brk of [true, false]) for (const lead of shapes) {
    const leadership = { belowMa50, break: brk };
    for (const index of [null, ...[true, false].flatMap((below) => shapes.map((move) => ({ below, move })))]) {
      const line = leaderStateLine(leadership, lead, index);
      if (line.length > 45 || /\d/.test(line) || (line.match(/[.]/g) || []).length !== 1) heroBad.push(line);
    }
    const cap = leaderCapLine(leadership, lead);
    if (cap.length > 45 || /\d/.test(cap)) heroBad.push(cap);
  }
  const shared = leaderStateLine({ belowMa50: true, break: true }, vix13, { below: true, move: vix13 });
  if (heroBad.length || shared !== '주도주와 지수 모두 추세선 아래에서 반등 중입니다.' || /약세도 겹쳤/.test(leaderStateLine({ belowMa50: true, break: true }, vix13, { below: true, move: soxx13 })))
    fail(`v60.18 D6 hero composition: ${JSON.stringify({ heroBad: [...new Set(heroBad)].slice(0, 5), shared })}`);
  const tempUi = await load('src/ui/components/market-temperature.js');
  const spans = tempUi.extremeSpans([['2026-01-01', 1, 3, 0], ['2026-01-02', 1, 4, 0], ['2026-01-05', 1, 0, 0], ['2026-01-06', 1, 0, 3]]);
  if (JSON.stringify(spans) !== JSON.stringify([{ start: '2026-01-01', end: '2026-01-02', tone: 'cold' }, { start: '2026-01-06', end: '2026-01-06', tone: 'hot' }])) fail(`v57.54 extreme spans group consecutive sessions by tone, got ${JSON.stringify(spans)}`);
  const evidence = tempUi.temperatureEvidence({ label: '코스피', from: '1999-01-05', state: 'cold', outcomes: { cold: { h63: { n: 39, mean: 5.6, se: 2.5, hitRate: 67, p10: -11.8 } }, all: { h63: { n: 6800, mean: 3.1, se: 1.25, hitRate: 60 } } } });
  if (!/1999년 이후 강한 냉각 구간이 시작된 첫날 중 서로 겹치지 않는 39번/.test(evidence) || !/두 범위가 겹쳐 평균 차이는 구별되지 않습니다/.test(evidence) || /예측은 아닙니다/.test(evidence)) fail(`v57.54/v57.84 the past-spell line (overlap verdict carries the caveat; the boilerplate 예측 sentence is gone) names n, the ± range and whether it clears the baseline, got ${evidence}`);
  const tempModel = await load('src/domain/market/sentiment/market-temperature.js');
  const staleIds = tempModel.staleMarketIds({ retained: ['kosdaq'] }, [{ id: 'spx', asOf: '2026-10-13' }, { id: 'kosdaq', asOf: '2026-10-12' }, { id: 'nikkei', asOf: '2026-10-02' }, { id: 'kospi', asOf: '2026-10-09' }], Date.parse('2026-10-14T00:00:00Z'));
  if ([...staleIds].sort().join(',') !== 'kosdaq,nikkei') fail(`v57.54 a retained market behind its session or one more than a week behind is stale and leaves the "now" lead, got ${[...staleIds]}`);
  // A retained body that already holds its market's latest completed close is not stale — 11/17 01:52Z showed
  // "닛케이 225 갱신 지연" beside "11/16 종가", the latest Nikkei close at that hour (Tokyo still trading).
  const heldClose = tempModel.staleMarketIds({ retained: ['nikkei', 'kospi'], generatedAt: '2026-11-17T01:52:00Z' },
    [{ id: 'spx', asOf: '2026-11-16' }, { id: 'kospi', asOf: '2026-11-16' }, { id: 'nikkei', asOf: '2026-11-16' }], Date.parse('2026-11-17T03:00:00Z'));
  const behindClose = tempModel.staleMarketIds({ retained: ['nikkei', 'kospi'], generatedAt: '2026-11-17T09:00:00Z' },
    [{ id: 'spx', asOf: '2026-11-16' }, { id: 'kospi', asOf: '2026-11-16' }, { id: 'nikkei', asOf: '2026-11-14' }], Date.parse('2026-11-17T10:00:00Z'));
  if (heldClose.size !== 0 || [...behindClose].sort().join(',') !== 'kospi,nikkei') fail(`v60.30 a retained market is stale only behind its latest session: ${[...heldClose]} / ${[...behindClose]}`);
  // Pipeline audit DATA-03: every market failing leaves them equally old; the artifact age and the calendar catch it.
  const allOld = tempModel.staleMarketIds({ retained: [], generatedAt: '2025-01-02T00:00:00Z' }, [{ id: 'spx', asOf: '2025-01-01' }, { id: 'kospi', asOf: '2025-01-01' }], Date.parse('2026-10-14T00:00:00Z'));
  const weekend = tempModel.staleMarketIds({ retained: [], generatedAt: '2026-10-18T20:00:00Z' }, [{ id: 'spx', asOf: '2026-10-16' }, { id: 'kospi', asOf: '2026-10-16' }], Date.parse('2026-10-18T22:00:00Z'));
  if (allOld.size !== 2 || weekend.size !== 0) fail(`v58.77 DATA-03 an unchanged artifact after a full outage is stale; a weekend is not, got ${[...allOld]} / ${[...weekend]}`);
  // The file's clock stands still over a weekend with no new close (the published bytes are kept): 50 hours after the
  // Saturday write the producer is alive and every market is current. A dead producer is the ledger's grade.
  const quietMarkets = [{ id: 'spx', asOf: '2026-11-06' }, { id: 'kospi', asOf: '2026-11-06' }];
  const quietAt = Date.parse('2026-11-09T07:00:00Z');
  const quietFile = { retained: [], generatedAt: '2026-11-07T05:23:39Z' };
  const quietSizes = ['unknown', 'current', 'late', 'stale', 'blocked'].map((producer) => tempModel.staleMarketIds(quietFile, quietMarkets, quietAt, { producer }).size);
  const ownClockPast = tempModel.staleMarketIds(quietFile, quietMarkets, Date.parse('2026-11-11T06:00:00Z'), { producer: 'unknown' }).size;
  if (quietSizes.join(',') !== '0,0,0,2,2' || ownClockPast !== 2) fail(`v60.57 temperature-liveness: an unchanged weekend file is current while its producer is alive, got ${quietSizes} / ${ownClockPast}`);
  // Codex audit F05 + R706: under 10 non-overlapping windows no average; 10-29 carries the small-sample note;
  // every kept 63-session window starts at least 63 sessions after the previous one.
  const tempEv = (n) => tempUi.temperatureEvidence({ label: 'x', from: '2000', state: 'hot', outcomes: { hot: { h63: { n, mean: 1, se: 1, hitRate: 50, p10: -5 } }, all: { h63: { n: 4000, mean: 2, se: 1, hitRate: 60 } } } });
  // The 10-29 note is the shared evidence-strength one (사례 N개라 참고로만 봅니다).
  if (!/9번뿐/.test(tempEv(9)) || /평균 \+/.test(tempEv(9)) || !/사례 10개라 참고로만/.test(tempEv(10)) || !/사례 29개라 참고로만/.test(tempEv(29)) || /참고로만/.test(tempEv(30))) fail(`v57.83 the temperature evidence follows R706 at n 9/10/29/30, got ${[9, 10, 29, 30].map(tempEv).join(' | ')}`);
  {
    const spikes = tempDates.map((date, i) => [date, wave(i) * (i > 700 && i % 40 < 3 ? 0.9 : 1)]);
    const spiky = temp.buildMarketTemperature(spikes);
    const h63 = spiky?.outcomes?.cold?.h63;
    if (!h63 || h63.nonOverlapping !== true || !(h63.spells >= h63.n)) fail(`v57.83 temperature outcomes keep only starts a full horizon apart, got ${JSON.stringify(h63)}`);
  }
  // The 2026-10-14 packet — three frames reach the lessons and the claim ledger; dated claims carry a verification state.
  const packet = await load('src/domain/research/packet-20261014.js');
  const learning = await load('src/domain/knowledge/learning-core.js');
  if (packet.PACKET_20261014_FRAMES.some((frame) => !learning.lessonById(frame.id)) || packet.PACKET_20261014_CLAIMS.length !== 3) fail('v57.54 packet frames must be lessons and claims');
  const checks = packet.PACKET_20261014_SOURCES.flatMap((row) => row.checks);
  if (packet.PACKET_20261014_SOURCES.length !== 16 || !checks.length || checks.some((check) => !['VERIFIED', 'CONSISTENT', 'UNVERIFIED'].includes(check.state) || !check.basis)) fail('v57.54 every dated claim in the packet carries a verification state and its basis');
  // The 2026-10-15 crash-day note — three frames become lessons on a learning path; a misattributed figure stays UNVERIFIED.
  const packet15 = await load('src/domain/research/packet-20261015.js');
  const onPath = new Set(learning.PATHS.flatMap((path) => path.lessons));
  if (packet15.PACKET_20261015_FRAMES.some((frame) => !learning.lessonById(frame.id) || !onPath.has(frame.id)) || packet15.PACKET_20261015_CLAIMS.length !== 3) fail('v57.74 crash-day frames must be lessons on a path and claims');
  const checks15 = packet15.PACKET_20261015_SOURCES.flatMap((row) => row.checks);
  if (checks15.some((check) => !['VERIFIED', 'CONSISTENT', 'UNVERIFIED'].includes(check.state) || !check.basis) || checks15.find((check) => /Gartner/.test(check.claim))?.state !== 'UNVERIFIED') fail('v57.74 the crash-day drivers carry verification states; the misattributed Gartner figure stays unverified');
  // Chat retrieval finds the crash-day frames from a Korean question with particles ("연준이", "거품이").
  {
    const retrieval = await load('src/ai/retrieval/knowledge.js');
    const supplied = await load('src/domain/research/supplied-materials.js');
    const index = retrieval.createAIKnowledgeIndex([], { suppliedMaterials: supplied.SUPPLIED_MATERIALS_REFERENCE });
    const top = (query) => retrieval.retrieveAIKnowledge(index, query).matches[0]?.articleId;
    if (top('AI 거품이 터지면 연준이 돈을 풀어서 받쳐줄까?') !== 'supplied-material:claim-20261015-policy-floor-limits'
      || top('AI 투자 회수 언제 되나') !== 'supplied-material:claim-20261015-ai-capex-payback') fail('v57.75 chat retrieval must reach the crash-day frames through Korean particles and frame titles');
    // The full X-bookmark read — every frame is a lesson on a path and a claim; the audit adds up; chat reaches the new frames.
    const packet16 = await load('src/domain/research/packet-20261016-x-bookmarks.js');
    const audit = packet16.PACKET_20261016_AUDIT;
    const ids16 = new Set(packet16.PACKET_20261016_SOURCES.map((row) => row.id));
    if (packet16.PACKET_20261016_FRAMES.length !== 19 || packet16.PACKET_20261016_FRAMES.some((frame) => !learning.lessonById(frame.id) || !onPath.has(frame.id) || frame.sourceRefs.some((id) => !ids16.has(id)))
      || packet16.PACKET_20261016_CLAIMS.length !== 19 || !supplied.SUPPLIED_MATERIALS_REFERENCE.claimLedger.claims.some((claim) => claim.id === 'claim-20261016-reserve-buffer-regime')) fail('v57.87 bookmark frames must be lessons on a path, cite listed sources and reach the claim ledger');
    const checks16 = packet16.PACKET_20261016_SOURCES.flatMap((row) => row.checks);
    if (audit.fetched + audit.fetchErrors !== audit.bookmarks || Object.values(audit.repoState).reduce((a, b) => a + b, 0) !== audit.analyzed || audit.analyzed + audit.nonInvestment !== audit.bookmarks
      || checks16.some((row) => !['VERIFIED', 'CONSISTENT', 'UNVERIFIED'].includes(row.state) || !row.basis)) fail('v57.87 the bookmark audit must add up and every dated claim carries a verification state');
    const follow16 = audit.itemFollowUp;
    if (!follow16 || follow16.reflected + follow16.partial + follow16.proposed + follow16.declined !== follow16.items || packet16.PACKET_20261016_SOURCES.length !== 63 + follow16.sourcesAdded
      || new Set(packet16.PACKET_20261016_SOURCES.map((row) => row.id)).size !== packet16.PACKET_20261016_SOURCES.length) fail('v57.91 the bookmark item pass must add up and its added sources stay unique');
    if (top('역레포가 바닥이면 TGA가 준비금을 줄이나') !== 'supplied-material:claim-20261016-reserve-buffer-regime' || top('사모신용 환매 대기열') !== 'supplied-material:claim-20261016-private-credit-redemption'
      || top('구리랑 광학 중에 뭐가 이겨') !== 'supplied-material:claim-20261016-interconnect-distance-time') fail('v57.87 chat retrieval must reach the bookmark frames');
    // x-bookmarks 2026-10-18: the bookmarks added after the 10/16 ledger — twelve frames, each a lesson on a path that cites
    // listed sources and reaches the claim ledger; dated claims carry a verification state; chat reaches the new frames.
    const packet18 = await load('src/domain/research/packet-20261018-x-bookmarks.js');
    const ids18 = new Set(packet18.PACKET_20261018_SOURCES.map((row) => row.id));
    const claimIds = new Set(supplied.SUPPLIED_MATERIALS_REFERENCE.claimLedger.claims.map((claim) => claim.id));
    if (packet18.PACKET_20261018_FRAMES.length !== packet18.PACKET_20261018_AUDIT.framesAdded || packet18.PACKET_20261018_FRAMES.length !== 12
      || packet18.PACKET_20261018_FRAMES.some((frame) => !learning.lessonById(frame.id) || !onPath.has(frame.id) || frame.sourceRefs.some((id) => !ids18.has(id)) || !claimIds.has(`claim-20261018-${frame.id}`))
      || ids18.size !== packet18.PACKET_20261018_SOURCES.length || [...ids18].some((id) => ids16.has(id))
      || packet18.PACKET_20261018_SOURCES.flatMap((row) => row.checks).some((row) => !['VERIFIED', 'CONSISTENT', 'UNVERIFIED'].includes(row.state) || !row.basis)
      || packet18.PACKET_20261018_CLAIMS.some((claim) => !claim.blockedConsumers.includes('rank') || !claim.blockedConsumers.includes('score'))) fail('x-bookmarks 2026-10-18 frames must be lessons on a path, cite unique listed sources, reach the claim ledger and stay out of rank/score');
    if (top('강제 매도인지 펀더멘털 하락인지 어떻게 구분해') !== 'supplied-material:claim-20261018-forced-seller-chain' || top('VIX로 하루 예상 변동폭 계산') !== 'supplied-material:claim-20261018-volatility-base-rates'
      || top('메모리 주가가 D램 가격보다 먼저 움직이나') !== 'supplied-material:claim-20261018-memory-cycle-lead') fail('x-bookmarks 2026-10-18 chat retrieval must reach the new frames');
    // x-bookmarks 2026-10-28: the same contract for the bookmarks added after the 10/18 read; the audit rows add up
    // to the new bookmarks and no source repeats an earlier packet.
    const packet28 = await load('src/domain/research/packet-20261028-x-bookmarks.js');
    const ids28 = new Set(packet28.PACKET_20261028_SOURCES.map((row) => row.id));
    const audit28 = packet28.PACKET_20261028_AUDIT;
    if (packet28.PACKET_20261028_FRAMES.length !== audit28.framesAdded
      || packet28.PACKET_20261028_FRAMES.some((frame) => !learning.lessonById(frame.id) || !onPath.has(frame.id) || frame.sourceRefs.some((id) => !ids28.has(id)) || !claimIds.has(`claim-20261028-${frame.id}`))
      || ids28.size !== packet28.PACKET_20261028_SOURCES.length || [...ids28].some((id) => ids16.has(id) || ids18.has(id))
      || audit28.inScope + audit28.agentPractice + audit28.unrelated !== audit28.newSinceLedger || Object.values(audit28.repoState).reduce((a, b) => a + b, 0) !== audit28.newSinceLedger
      || packet28.PACKET_20261028_SOURCES.flatMap((row) => row.checks).some((row) => !['VERIFIED', 'CONSISTENT', 'UNVERIFIED'].includes(row.state) || !row.basis)
      || packet28.PACKET_20261028_CLAIMS.some((claim) => !claim.blockedConsumers.includes('rank') || !claim.blockedConsumers.includes('score'))) fail('v59.43 x-bookmarks 2026-10-28 frames must be lessons on a path, cite unique listed sources, reach the claim ledger, add up and stay out of rank/score');
    if (top('풋콜 비율이 높으면 하락 대비 수요야') !== 'supplied-material:claim-20261028-put-flow-direction' || top('장기 공급 계약 기간이 PER 배수를 바꾸나') !== 'supplied-material:claim-20261028-contract-duration-multiple'
      || top('하이퍼스케일러 실적에서 설비투자 늘리면 왜 주가가 빠져') !== 'supplied-material:claim-20261028-hyperscaler-capex-grid') fail('v59.43 x-bookmarks 2026-10-28 chat retrieval must reach the new frames');
    // x-bookmarks 2026-10-30: the same contract, and every source carries its timeline and four grades (owner
    // 2026-10-30, "시간과 시계열 · 퀄리티 · 커버리지 · 로직 · 관점").
    const packet30 = await load('src/domain/research/packet-20261030-x-bookmarks.js');
    const ids28set = new Set(packet28.PACKET_20261028_SOURCES.map((row) => row.id));
    const ids30 = new Set(packet30.PACKET_20261030_SOURCES.map((row) => row.id));
    const audit30 = packet30.PACKET_20261030_AUDIT;
    const grades = (q) => q && ['data', 'coverage', 'logic', 'insight'].every((key) => ['A', 'B', 'C'].includes(q[key]));
    if (packet30.PACKET_20261030_FRAMES.length !== audit30.framesAdded
      || packet30.PACKET_20261030_FRAMES.some((frame) => !learning.lessonById(frame.id) || !onPath.has(frame.id) || frame.sourceRefs.some((id) => !ids30.has(id)) || !claimIds.has(`claim-20261030-${frame.id}`))
      || ids30.size !== packet30.PACKET_20261030_SOURCES.length || [...ids30].some((id) => ids16.has(id) || ids18.has(id) || ids28set.has(id))
      || audit30.inScope + audit30.agentPractice + audit30.unrelated !== audit30.newSinceLedger || Object.values(audit30.repoState).reduce((a, b) => a + b, 0) !== audit30.newSinceLedger
      || packet30.PACKET_20261030_SOURCES.some((row) => !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(row.timeline?.postedAtUtc || '') || !row.timeline.laterOutcome || !grades(row.quality))
      || packet30.PACKET_20261030_SOURCES.flatMap((row) => row.checks).some((row) => !['VERIFIED', 'CONSISTENT', 'UNVERIFIED'].includes(row.state) || !row.basis)
      || packet30.PACKET_20261030_CLAIMS.some((claim) => !claim.blockedConsumers.includes('rank') || !claim.blockedConsumers.includes('score'))) fail('v59.44 x-bookmarks 2026-10-30 frames must be lessons on a path, cite unique graded sources with a timeline, reach the claim ledger, add up and stay out of rank/score');
    if (top('AI 수요 때문에 메모리 부족이 PC 휴대폰 비용이 되나') !== 'supplied-material:claim-20261030-ai-demand-cost-squeeze' || top('AI 검색 이용은 느는데 단위 수익이 줄면') !== 'supplied-material:claim-20261030-usage-up-yield-down'
      || top('연산 약정을 부채처럼 현재가치로') !== 'supplied-material:claim-20261030-commitment-present-value' || top('실적 급락 뒤 사흘 경로') !== 'supplied-material:claim-20261030-post-report-path') fail('v59.44 x-bookmarks 2026-10-30 chat retrieval must reach the new frames');
    // x-bookmarks 2026-11-01: the same contract (replies and quoted posts read, sources graded with a timeline).
    const packet01 = await load('src/domain/research/packet-20261101-x-bookmarks.js');
    const ids30set = new Set(packet30.PACKET_20261030_SOURCES.map((row) => row.id));
    const ids01 = new Set(packet01.PACKET_20261101_SOURCES.map((row) => row.id));
    const audit01 = packet01.PACKET_20261101_AUDIT;
    if (packet01.PACKET_20261101_FRAMES.length !== audit01.framesAdded
      || packet01.PACKET_20261101_FRAMES.some((frame) => !learning.lessonById(frame.id) || !onPath.has(frame.id) || frame.sourceRefs.some((id) => !ids01.has(id)) || !claimIds.has(`claim-20261101-${frame.id}`))
      || ids01.size !== packet01.PACKET_20261101_SOURCES.length || [...ids01].some((id) => ids16.has(id) || ids18.has(id) || ids28set.has(id) || ids30set.has(id))
      || audit01.inScope + audit01.agentPractice + audit01.unrelated !== audit01.newSinceLedger || Object.values(audit01.repoState).reduce((a, b) => a + b, 0) !== audit01.newSinceLedger
      || packet01.PACKET_20261101_SOURCES.some((row) => !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(row.timeline?.postedAtUtc || '') || !row.timeline.laterOutcome || !grades(row.quality))
      || packet01.PACKET_20261101_SOURCES.flatMap((row) => row.checks).some((row) => !['VERIFIED', 'CONSISTENT', 'UNVERIFIED'].includes(row.state) || !row.basis)
      || packet01.PACKET_20261101_CLAIMS.some((claim) => !claim.blockedConsumers.includes('rank') || !claim.blockedConsumers.includes('score'))) fail('v59.56 x-bookmarks 2026-11-01 frames must be lessons on a path, cite unique graded sources with a timeline, reach the claim ledger, add up and stay out of rank/score');
    if (top('이익 레버리지 신용 상장 네 계기판') !== 'supplied-material:claim-20261101-truth-leverage-gauges' || top('주도주 교체인지 강세장 끝인지 동일가중 하이일드 조건') !== 'supplied-material:claim-20261101-leadership-handoff-criteria'
      || top('병목 제품 증설 가동률 세 수혜층') !== 'supplied-material:claim-20261101-bottleneck-beneficiary-tiers') fail('v59.56 x-bookmarks 2026-11-01 chat retrieval must reach the new frames');
    // x-bookmarks 2026-11-02: the same contract.
    const packet02 = await load('src/domain/research/packet-20261102-x-bookmarks.js');
    const ids02 = new Set(packet02.PACKET_20261102_SOURCES.map((row) => row.id));
    const audit02 = packet02.PACKET_20261102_AUDIT;
    if (packet02.PACKET_20261102_FRAMES.length !== audit02.framesAdded
      || packet02.PACKET_20261102_FRAMES.some((frame) => !learning.lessonById(frame.id) || !onPath.has(frame.id) || frame.sourceRefs.some((id) => !ids02.has(id)) || !claimIds.has(`claim-20261102-${frame.id}`))
      || ids02.size !== packet02.PACKET_20261102_SOURCES.length || [...ids02].some((id) => ids16.has(id) || ids18.has(id) || ids28set.has(id) || ids30set.has(id) || ids01.has(id))
      || audit02.inScope + audit02.agentPractice + audit02.unrelated !== audit02.newSinceLedger || Object.values(audit02.repoState).reduce((a, b) => a + b, 0) !== audit02.newSinceLedger
      || packet02.PACKET_20261102_SOURCES.some((row) => !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(row.timeline?.postedAtUtc || '') || !row.timeline.laterOutcome || !grades(row.quality))
      || packet02.PACKET_20261102_SOURCES.flatMap((row) => row.checks).some((row) => !['VERIFIED', 'CONSISTENT', 'UNVERIFIED'].includes(row.state) || !row.basis)
      || packet02.PACKET_20261102_CLAIMS.some((claim) => !claim.blockedConsumers.includes('rank') || !claim.blockedConsumers.includes('score'))) fail('v59.57 x-bookmarks 2026-11-02 frames must be lessons on a path, cite unique graded sources with a timeline, reach the claim ledger, add up and stay out of rank/score');
    if (top('바닥 확인일 FTD 뒤 주도주 신고가') !== 'supplied-material:claim-20261102-follow-through-day-leaders' || top('횡보장 하락장 쉬는 규칙 신규 매수 잠금') !== 'supplied-material:claim-20261102-regime-fit-pause-rules'
      || top('매출 증가율 가속도 기저효과 반도체 고점') !== 'supplied-material:claim-20261102-growth-acceleration-peak') fail('v59.57 x-bookmarks 2026-11-02 chat retrieval must reach the new frames');
    // x-bookmarks 2026-11-04: the same contract.
    const packet04 = await load('src/domain/research/packet-20261104-x-bookmarks.js');
    const ids04 = new Set(packet04.PACKET_20261104_SOURCES.map((row) => row.id));
    const audit04 = packet04.PACKET_20261104_AUDIT;
    if (packet04.PACKET_20261104_FRAMES.length !== audit04.framesAdded
      || packet04.PACKET_20261104_FRAMES.some((frame) => !learning.lessonById(frame.id) || !onPath.has(frame.id) || frame.sourceRefs.some((id) => !ids04.has(id)) || !claimIds.has(`claim-20261104-${frame.id}`))
      || ids04.size !== packet04.PACKET_20261104_SOURCES.length || [...ids04].some((id) => ids16.has(id) || ids18.has(id) || ids28set.has(id) || ids30set.has(id) || ids01.has(id) || ids02.has(id))
      || audit04.inScope + audit04.agentPractice + audit04.unrelated !== audit04.newSinceLedger || Object.values(audit04.repoState).reduce((a, b) => a + b, 0) !== audit04.newSinceLedger
      || packet04.PACKET_20261104_SOURCES.some((row) => !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(row.timeline?.postedAtUtc || '') || !row.timeline.laterOutcome || !grades(row.quality))
      || packet04.PACKET_20261104_SOURCES.flatMap((row) => row.checks).some((row) => !['VERIFIED', 'CONSISTENT', 'UNVERIFIED'].includes(row.state) || !row.basis)
      || packet04.PACKET_20261104_CLAIMS.some((claim) => !claim.blockedConsumers.includes('rank') || !claim.blockedConsumers.includes('score'))) fail('v59.70 x-bookmarks 2026-11-04 frames must be lessons on a path, cite unique graded sources with a timeline, reach the claim ledger, add up and stay out of rank/score');
    if (top('조정 기저율 몇 번 중 몇 번 약세장 닮은 사례') !== 'supplied-material:claim-20261104-correction-base-rates' || top('사이클 고점 가속도 시계 부호 시계 선행 PER') !== 'supplied-material:claim-20261104-cycle-top-two-clocks'
      || top('신용 스트레스 CCC 하이일드 투자등급 층') !== 'supplied-material:claim-20261104-credit-stress-tiers' || top('팔고 뭐 할 건데 매도 뒤 현금 숏 재진입') !== 'supplied-material:claim-20261104-sell-decision-alternatives') fail('v59.70 x-bookmarks 2026-11-04 chat retrieval must reach the new frames');
    // x-bookmarks 2026-11-08: the same contract; sources unique across every earlier packet.
    const packet08 = await load('src/domain/research/packet-20261108-x-bookmarks.js');
    const ids08 = new Set(packet08.PACKET_20261108_SOURCES.map((row) => row.id));
    const audit08 = packet08.PACKET_20261108_AUDIT;
    if (packet08.PACKET_20261108_FRAMES.length !== audit08.framesAdded
      || packet08.PACKET_20261108_FRAMES.some((frame) => !learning.lessonById(frame.id) || !onPath.has(frame.id) || frame.sourceRefs.some((id) => !ids08.has(id)) || !claimIds.has(`claim-20261108-${frame.id}`))
      || ids08.size !== packet08.PACKET_20261108_SOURCES.length || [...ids08].some((id) => ids16.has(id) || ids18.has(id) || ids28set.has(id) || ids30set.has(id) || ids01.has(id) || ids02.has(id) || ids04.has(id))
      || audit08.inScope + audit08.agentPractice + audit08.unrelated !== audit08.newSinceLedger || Object.values(audit08.repoState).reduce((a, b) => a + b, 0) !== audit08.newSinceLedger
      || packet08.PACKET_20261108_SOURCES.some((row) => !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(row.timeline?.postedAtUtc || '') || !row.timeline.laterOutcome || !grades(row.quality))
      || packet08.PACKET_20261108_SOURCES.flatMap((row) => row.checks).some((row) => !['VERIFIED', 'CONSISTENT', 'UNVERIFIED'].includes(row.state) || !row.basis)
      || packet08.PACKET_20261108_CLAIMS.some((claim) => !claim.blockedConsumers.includes('rank') || !claim.blockedConsumers.includes('score'))) fail('v59.79 x-bookmarks 2026-11-08 frames must be lessons on a path, cite unique graded sources with a timeline, reach the claim ledger, add up and stay out of rank/score');
    if (top('일정 지연 수요 감소 가동 연도 주문 취소') !== 'supplied-material:claim-20261108-delay-or-demand-loss' || top('보증 한도 정책 목표 LTV 기준일') !== 'supplied-material:claim-20261108-exposure-cap-policy-line'
      || top('사례 차트 사건일 실적 발표 시각 미래 정보') !== 'supplied-material:claim-20261108-case-chart-timing' || top('사업부 합 연결 매출 내부거래 FCF 정의') !== 'supplied-material:claim-20261108-segment-sum-consolidated') fail('v59.79 x-bookmarks 2026-11-08 chat retrieval must reach the new frames');
    // The FTD lesson states an observation, not who bought; the credit packet names the proxy as a yield gap, not OAS.
    const ftdFrame = packet02.PACKET_20261102_FRAMES.find((frame) => frame.id === 'follow-through-day-leaders');
    if (/큰 자금이 (다시 사기 시작했다는|들어온) 흔적/.test(`${ftdFrame.answer} ${ftdFrame.mechanism.join(' ')}`)) fail('v59.79 the FTD lesson must not read price and total volume as proof of who bought');
    const creditSource = packet04.PACKET_20261104_SOURCES.find((row) => row.id === 'JunDo1050-2117559780537422297');
    if (!creditSource.checks.some((row) => row.state === 'VERIFIED' && /85\.5bp/.test(row.basis) && /OAS/.test(row.basis))) fail('v59.79 the 3–5 year IG proxy check must carry the FRED recomputation and its difference from OAS');
  }

  // S12: the Korean filing button opens a receipt only when one is published; otherwise the DART search.
  const fiscalUi = await load('src/ui/components/fiscal-read.js');
  if (fiscalUi.dartLinkHref({ receiptNo: '20250311001085' }) !== 'https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20250311001085' || fiscalUi.dartLinkHref(null) !== 'https://dart.fss.or.kr/dsab007/main.do') fail('S12 DART link format drifted');
  if (fiscalUi.formatFiscalCompact(416161e6) !== '4,162억 달러' || fiscalUi.formatFiscalCompact(-7126000) !== '-713만 달러') fail('S20/F33 fiscal table must use 조·억·만 달러 units');
}

// ── domain/technical/follow-through.js ─────────────────────────────────────────────
{
  const ft = await load('src/domain/technical/follow-through.js');
  const conditions = { ...await load('src/domain/screener/custom-conditions.js'), ...await load('src/domain/screener/condition-text-parser.js') }; // Parser split
  const presentation = await load('src/domain/screener/row-presentation.js');
  // Pocket pivot: the last up close on more volume than any down close in the 10 sessions before it.
  const pcl = Array.from({ length: 30 }, (_, i) => 100 + (i % 2 ? -1 : 1));
  const pvol = Array.from({ length: 30 }, () => 100);
  pcl[29] = pcl[28] + 2; pvol[29] = 150;
  const pocket = ft.pocketPivotAgo(pcl, pvol);
  if (pocket.ago !== 0 || !(pocket.count >= 1) || ft.pocketPivotAgo(pcl.slice(0, 15), pvol.slice(0, 15)).ago !== null) fail(`v57.87 pocket pivot must read the last session and stay null on short history, got ${JSON.stringify(pocket)}`);
  pvol[29] = 90;
  if (ft.pocketPivotAgo(pcl, pvol).ago === 0) fail('v57.87 an up close on lighter volume than the largest down close is not a pocket pivot');
  // Heavy down days: a 1%+ lower close on volume above the stock's own 50-session average. Shallow drops
  // and light-volume drops do not count; the index rule (0.2%, more than the prior session) was too loose for stocks.
  const hcl = [100];
  const hvol = [100];
  const step = (pct, vol) => { hcl.push(hcl[hcl.length - 1] * (1 + pct / 100)); hvol.push(vol); };
  for (let i = 0; i < 59; i += 1) step(0, 100);
  for (let i = 0; i < 5; i += 1) step(-1.5, 150);
  for (let i = 0; i < 3; i += 1) step(-0.5, 150);
  for (let i = 0; i < 2; i += 1) step(-2, 90);
  for (let i = 0; i < 15; i += 1) step(0.2, 100);
  if (ft.heavyDownDays(hcl, hvol) !== 5 || ft.heavyDownDays(hcl.slice(-60), hvol.slice(-60)) !== null) fail(`v57.88 heavy down days must count 1%+ drops above the 50-session average volume only, got ${ft.heavyDownDays(hcl, hvol)}`);
  // Base number: a 10% pullback for 20 sessions then a new high = base 1; a second 9% pullback still open = base 2 forming.
  const series = [];
  for (let i = 0; i < 160; i += 1) series.push(100 + i * 0.3125);
  for (let i = 1; i <= 20; i += 1) series.push(150 - i * 0.75);
  for (let i = 1; i <= 40; i += 1) series.push(135 + i * 0.625);
  for (let i = 1; i <= 25; i += 1) series.push(160 - i * 0.6);
  const base = ft.baseCount(series);
  if (base?.count !== 2 || base.forming !== true || !(base.depthPct > 8) || ft.baseCount(series.slice(0, 100)) !== null) fail(`v57.87 base count must count completed and forming bases, got ${JSON.stringify(base)}`);
  // A close below the completed base's low (135) means the base failed — the count restarts.
  const failed = series.slice(0, -25);
  for (let i = 1; i <= 25; i += 1) failed.push(160 - i * 1.2);
  if (ft.baseCount(failed)?.count !== 0) fail(`v57.88 a close below the last completed base low must restart the base count, got ${JSON.stringify(ft.baseCount(failed))}`);
  // The count starts at the first close given, so without a restart after a full 52-week window it is a floor: the
  // same last 245 closes read 2 bases with history and 1 without, and only the first says which it is.
  const restarted = [...Array.from({ length: 260 }, (_, i) => 200 - i * 0.5), ...series];
  if (base.lowerBound !== true || ft.baseCount(restarted)?.lowerBound !== false || ft.baseCount(restarted).count !== 2) fail(`v60.16 a base count with no restart inside the series is a lower bound, got ${JSON.stringify([base, ft.baseCount(restarted)])}`);
  if (conditions.evaluateCondition({ id: 'early-base', value: 2 }, { baseCount: 2, baseCountLowerBound: true }, (row, key) => row[key] ?? null) !== false
    || conditions.evaluateCondition({ id: 'early-base', value: 2 }, { baseCount: 2, baseCountLowerBound: false }, (row, key) => row[key] ?? null) !== true) fail('v60.16 a lower-bound base count cannot pass 초기 베이스');
  if (!/베이스 2번째 이상/.test(presentation.followThroughSummary({ baseCount: 2, baseCountLowerBound: true }).text)) fail('v60.16 a lower-bound base count reads N번째 이상');
  // Pocket pivot: the up day must close above its 10- or 50-day line. A heavy-volume bounce inside a downtrend is not one.
  const slide = Array.from({ length: 80 }, (_, i) => 200 - i * 1.5);
  const slideVol = Array.from({ length: 80 }, () => 100);
  slide[79] = slide[78] + 0.5; slideVol[79] = 500;
  const climb = Array.from({ length: 80 }, (_, i) => 100 + i + (i % 3 === 0 ? -1.5 : 0));
  const climbVol = Array.from({ length: 80 }, () => 100); climbVol[79] = 500; climb[79] = climb[78] + 2;
  if (ft.pocketPivotAgo(slide, slideVol).count !== 0 || ft.pocketPivotAgo(climb, climbVol).ago !== 0) fail(`v60.16 a pocket pivot needs a close above the 10- or 50-day line, got ${JSON.stringify([ft.pocketPivotAgo(slide, slideVol), ft.pocketPivotAgo(climb, climbVol)])}`);
  {
    // Price levels read raw closes: a stock 2% under its raw closing high is not a 52-week high because dividends
    // lowered the adjusted history. Returns stay on adjusted closes.
    const pf = await import('../src/domain/screener/price-factors.js');
    const n = 260;
    const raw = Array.from({ length: n }, (_, i) => (i === 100 ? 102 : 100));
    const adjusted = raw.map((value, i) => value * (0.9 + 0.1 * i / (n - 1)));
    const history = { sym: 'DIV', closes: raw, adjCloses: adjusted, highs: raw.map((v) => v + 1), lows: raw.map((v) => v - 1), volumes: raw.map(() => 1000),
      dates: raw.map((_, i) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10)), adjustedCloseStatus: 'complete', observedAt: '2025-09-17T13:30:00.000Z', nullCloseDates: [] };
    const levelRow = pf.priceFactorRow(history, { computedAt: '2025-09-18T00:00:00.000Z' });
    if (levelRow.pctFromCloseHigh52w !== -1.96 || !(pf.closesToFactors(adjusted).pctFromCloseHigh52w === 0) || !(levelRow.ret12m > 5)) fail(`v60.16 52-week closing high and average distances read raw closes while returns stay adjusted, got ${JSON.stringify([levelRow.pctFromCloseHigh52w, levelRow.ret12m])}`);
    if (levelRow.breakoutAgo !== pf.BREAKOUT_SCAN_SESSIONS || pf.breakoutAgoOf(raw.slice(0, 40), raw, raw, raw) !== null) fail('v60.16 breakoutAgo is the scan length when no breakout day was found and null when the pattern cannot be computed');
    const kr = pf.priceFactorRow({ ...history, sym: '005930.KS' }, { computedAt: '2025-09-18T00:00:00.000Z', benchmarks: new Map([['kr', { symbol: '^KS11', closeByDate: new Map(history.dates.map((date, i) => [date, 2000 + i])) }]]) });
    if (kr.benchmarkSymbol !== '^KS11' || kr.benchmarkRet !== Number(((2259 / 2196 - 1) * 100).toFixed(2)) || levelRow.benchmarkRet !== undefined) fail(`v60.16 a Korean row carries its index's return over the same 3-month dates, got ${JSON.stringify([kr.benchmarkSymbol, kr.benchmarkRet])}`);
  }
  // Climax: a run from 50 with nine up closes in the last ten and the year's largest gain at the end.
  const run = Array.from({ length: 250 }, (_, i) => 50 + i * 0.25);
  run[249] = run[248] * 1.08;
  const runVol = Array.from({ length: 250 }, (_, i) => (i === 249 ? 1000 : 100));
  const signs = ft.climaxSigns(run, runVol);
  if (!['run-up-days', 'largest-gain', 'largest-volume'].every((sign) => signs.includes(sign)) || ft.climaxSigns(Array(250).fill(10), Array(250).fill(1)).length !== 0) fail(`v57.87 climax signs drifted, got ${JSON.stringify(signs)}`);
  // Down-day resilience against the index on matched dates only.
  const dates = Array.from({ length: 61 }, (_, i) => `2026-07-${String(i).padStart(2, '0')}`);
  const index = new Map(dates.slice(1).map((date, i) => [date, i % 2 ? -1 : 0.5]));
  const stock = dates.map((_, i) => 100 + (i % 2 ? 0.2 : 0));
  const resilience = ft.downDayResilience(dates, stock, index);
  if (!resilience || resilience.days !== 30 || resilience.holdRatePct !== 100 || ft.downDayResilience(dates, stock, new Map()) !== null) fail(`v57.87 down-day resilience must compare matched index down days, got ${JSON.stringify(resilience)}`);
  // Conditions: missing data is not a pass; an empty climax list is.
  const read = (row, key) => row[key] ?? null;
  const judge = (id, row, value) => conditions.evaluateCondition({ id, value }, row, read);
  if (judge('no-climax', { climaxSigns: [] }) !== true || judge('no-climax', { climaxSigns: ['stretch-200'] }) !== false || judge('no-climax', {}) !== null
    || judge('early-base', { baseCount: 0 }, 2) !== false || judge('early-base', { baseCount: 2 }, 2) !== true || judge('pocket-pivot', { pocketPivots10: 0 }) !== false
    || judge('not-extended', { pctSma50: 12, adrPct: 2 }, 4) !== false || judge('not-extended', { pctSma50: 6, adrPct: 2 }, 4) !== true || judge('down-day-hold', { downDayHoldPct: 65 }, 60) !== true) fail('v57.87 follow-through conditions misjudge a row');
  // Far below the 50-day line is not "before extension"; the sentence parser must not invert or misread.
  if (judge('not-extended', { pctSma50: -25, adrPct: 2 }, 4) !== false || judge('not-extended', { pctSma50: -1.5, adrPct: 2 }, 4) !== true) fail('v57.88 not-extended must keep the 50-day 부근 floor');
  const parsedFollow = (text) => JSON.stringify(conditions.parseConditionText(text));
  if (parsedFollow('거래량 실린 하락일 3일 이하') !== '{"conditions":[{"id":"few-heavy-down","value":3}],"unknown":""}'
    || /not-extended/.test(parsedFollow('확장 전체에서 VCP')) || !/"adr-min","value":3/.test(parsedFollow('변동폭 3% 넘게'))) fail('v57.88 follow-through sentence rules misread a phrase');
  const summary = presentation.followThroughSummary({ baseCount: 2, baseForming: true, baseDepthPct: 9.4, pocketPivotAgo: 3, downDayHoldPct: 70, downDayCount: 20, downDayExcessPp: 0.6, heavyDownDays25: 2, climaxSigns: ['largest-gain'] });
  if (summary.text !== '베이스 2번째(형성 중), 포켓 피벗 3일 전, 하락일 버팀 70%, 클라이맥스 징후 1' || presentation.followThroughSummary({}).text !== '—' || /매수|매도|진입|손절|목표/.test(summary.title)) fail(`v57.87 follow-through summary drifted, got ${summary.text}`);
}

// ── data/providers/entity.js ─────────────────────────────────────────────────────────────────
{
  const { createEntityProvider } = await load('src/data/providers/entity.js');
  let requests = 0;
  const provider = createEntityProvider({
    read: () => ({ id: 'AAPL' }),
    fundamentalWatchlist: ['MSFT', 'MISSING'],
    httpClient: {
      requestJson: async () => {
        requests += 1;
        if (requests === 1) return { ok: false, error: 'HTTP_ABORTED' };
        return {
          ok: true,
          data: {
            generatedAt: '2026-07-28T10:00:00Z',
            source: 'SEC EDGAR companyfacts',
            model: 'sec-fy-normalized-v2',
            data: {
              AAPL: { symbol: 'AAPL', observedAt: '2026-07-28', revenue: 100, acceptedAt: '2026-07-29T20:30:00.000Z' },
              MSFT: { symbol: 'MSFT', observedAt: '2026-06-30', revenue: 200 }
            }
          }
        };
      }
    },
    now: () => Date.parse('2026-07-28T12:00:00Z')
  });
  const failed = await provider.readCurrent();
  const retried = await provider.readCurrent();
  if (failed.fundamentals !== null || requests !== 2 || retried.fundamentals?.revenue !== 100) {
    fail(`entity provider: transient empty response was cached instead of retried: ${JSON.stringify({ requests, failed: failed.fundamentals, retried: retried.fundamentals })}`);
  }
  // The projection drops availableAt where it equals acceptedAt (1 MiB bound); the provider restores it.
  if (retried.fundamentals?.availableAt !== '2026-07-29T20:30:00.000Z') fail(`entity provider: availableAt not restored from acceptedAt: ${JSON.stringify(retried.fundamentals)}`);
  if (retried.fundamentalsWatchlist?.length !== 1 || retried.fundamentalsWatchlist[0]?.symbol !== 'MSFT'
    || retried.fundamentalsMeta?.model !== 'sec-fy-normalized-v2') {
    fail(`entity provider: bounded SEC watchlist projection or metadata drifted: ${JSON.stringify({ rows: retried.fundamentalsWatchlist, meta: retried.fundamentalsMeta })}`);
  }
}

// ── router.js (route-dynamic-import lifecycle) ──────────────────────────────────────────────
{
  const makeNode = () => {
    let errorMarker = null;
    return {
      dataset: {},
      querySelector: (selector) => selector === '[data-aio-route-module-error]' ? errorMarker : null,
      prepend: (node) => { errorMarker = node; }
    };
  };
  const nodes = { guide: makeNode(), masters: makeNode(), signal: makeNode() };
  const documentRef = {
    getElementById: (id) => nodes[id.replace('page-', '')] || null,
    createElement: () => ({
      dataset: {},
      className: '',
      textContent: '',
      setAttribute() {},
      remove() {}
    })
  };
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  let resolveGuide;
  let guideLoads = 0;
  let guideMounts = 0;
  let guideDisposes = 0;
  const guide = createLazyPage({
    route: 'guide',
    loader: () => {
      guideLoads += 1;
      return new Promise((resolve) => { resolveGuide = resolve; });
    },
    factory: (module) => module.createGuidePage()
  });
  let mastersLoads = 0;
  let mastersMounts = 0;
  const masters = createLazyPage({
    route: 'masters',
    loader: async () => {
      mastersLoads += 1;
      if (mastersLoads === 1) throw new Error('fixture-load-failure');
      return { createMastersPage: () => ({ mount: () => { mastersMounts += 1; } }) };
    },
    factory: (module) => module.createMastersPage(),
    retryDelaysMs: [] // the automatic retry is exercised below; this case checks the fail-closed state
  });
  // A transient import failure (429) is retried automatically before the route reads 'failed'.
  {
    let flakyLoads = 0;
    const flaky = createLazyPage({ route: 'breadth', loader: async () => { flakyLoads += 1; if (flakyLoads < 3) throw new Error('429'); return { page: { mount: () => () => {} } }; }, factory: (module) => module.page, retryDelaysMs: [1, 1] });
    const flakyNode = { dataset: {}, querySelector: () => null, prepend() {} };
    flaky.mount({ documentRef: { getElementById: (id) => (id === 'page-breadth' ? flakyNode : null), createElement: () => ({ dataset: {}, setAttribute() {} }) } });
    // Waits for the state, not a fixed 30 ms: two 1 ms retries ran late on a loaded machine and the check failed.
    for (let waited = 0; waited < 2000 && flakyNode.dataset.aioRouteModuleState !== 'ready'; waited += 10) await new Promise((resolve) => setTimeout(resolve, 10));
    if (flakyLoads !== 3 || flakyNode.dataset.aioRouteModuleState !== 'ready') fail(`lazy-router: a transient import failure must be retried before failing, got ${flakyLoads}/${flakyNode.dataset.aioRouteModuleState}`);
  }
  const target = new EventTarget();
  const registry = createRouteRegistry({ modules: {
    guide,
    masters,
    signal: { mount: () => () => {} }
  } });
  const router = createLifecycleRouter({ root: target, registry, context: { documentRef } });

  router.transition('guide');
  await Promise.resolve();
  router.transition('signal');
  resolveGuide({ createGuidePage: () => ({
    mount: () => { guideMounts += 1; return () => { guideDisposes += 1; }; }
  }) });
  await flush();
  if (guideMounts !== 0) fail('lazy-router: a module resolved after route disposal mounted stale UI');
  router.transition('guide');
  await flush();
  if (guideLoads !== 1 || guideMounts !== 1 || nodes.guide.dataset.aioRouteModuleState !== 'ready') fail('lazy-router: successful module was not cached and mounted on re-entry');
  router.transition('signal');
  if (guideDisposes !== 1) fail('lazy-router: loaded page disposer was not owned by the route scope');

  router.transition('masters');
  await flush();
  if (mastersLoads !== 1 || nodes.masters.dataset.aioRouteModuleState !== 'failed') fail('lazy-router: load failure did not expose a fail-closed route state');
  router.transition('masters');
  await flush();
  if (mastersLoads !== 2 || mastersMounts !== 1 || nodes.masters.dataset.aioRouteModuleState !== 'ready') fail('lazy-router: failed dynamic import was not retryable on route re-entry');
  router.dispose();
}

  const { derivePortfolioSurface } = await load('src/domain/portfolio/surface.js');
  const empty = derivePortfolioSurface({ state: { status: 'unavailable', holdings: [], cash: null }, liveData: {}, vix: null });
  if (empty.status !== 'unavailable' || empty.dailyChange !== null || 'exposureCap' in empty || empty.sectorBreakdown.length !== 0) fail(`portfolio-surface: empty input must remain unavailable, got ${JSON.stringify(empty)}`);
  const quoteNow = Date.parse('2026-09-12T15:00:00Z');
  const currentQuote = (price, extra = {}) => ({ price, observedAt: '2026-09-12T14:55:00Z', source: 'runtime-test-provider', sourceKind: 'LIVE', sourceTier: 'T2_LICENSED', rightsId: 'runtime-test-rights', revisionId: 'runtime-test-r1', allowedUse: 'decision', allowedUseCeiling: 'decision', quality: { status: 'live', freshness: 'live', timestampValid: true, ageMs: 5 * 60 * 1000, freshnessMs: 15 * 60 * 1000 }, ...extra, dailyPct: extra.dailyPct ?? extra.pct ?? null, changeBasis: extra.changeBasis || 'previous-close' });
  const live = derivePortfolioSurface({ state: { status: 'current', holdings: [{ symbol: 'ABC', shares: 2, avgCost: 10, sector: 'Technology' }], cash: 50 }, liveData: { ABC: currentQuote(12, { pct: 2 }) }, vix: currentQuote(22), now: quoteNow });
  if (live.modelVersion !== 'portfolio-surface.v3' || live.positionValue !== 24 || live.totalAssets !== 74 || live.totalPnl !== 4 || 'exposureCap' in live ||live.sectorBreakdown.length !== 2 || live.valuationState !== 'complete' || live.allowedUse !== 'reference-only' || live.decisionEligible !== false || live.snapshotFallbackBlocked !== true || live.costFallbackBlocked !== true) fail(`portfolio-surface: live/cash derivation or reference boundary drifted, got ${JSON.stringify(live)}`);
  // v58.80 (first-users bundle 2): "평가 완료" with no cash entered still splits the stock value by sector.
  const noCash = derivePortfolioSurface({ state: { status: 'current', holdings: [{ symbol: 'ABC', shares: 2, avgCost: 10, sector: 'Technology' }], cashBalances: [] }, liveData: { ABC: currentQuote(12, { pct: 2 }) }, vix: currentQuote(22), now: quoteNow });
  if (noCash.valuationState !== 'complete' || noCash.sectorBreakdown.length !== 1 || noCash.sectorBreakdown[0].pct !== 100 || noCash.sectorBreakdown[0].basis !== 'positions-only') fail(`v58.80 portfolio-surface: a valued book without cash splits the stock value, got ${JSON.stringify(noCash.sectorBreakdown)}`);
  const partial = derivePortfolioSurface({ state: { status: 'current', holdings: [{ symbol: 'ABC', shares: 2, avgCost: 10 }, { symbol: 'XYZ', shares: 1, avgCost: 20 }], cash: null }, liveData: { ABC: currentQuote(12, { pct: 2 }) }, vix: currentQuote(22), now: quoteNow });
  if (partial.positionValue !== null || partial.totalPnl !== null || partial.dailyChange !== null || partial.sectorBreakdown.length !== 0) fail(`portfolio-surface: partial holdings must not sum unknown rows as zero, got ${JSON.stringify(partial)}`);
  const closed = derivePortfolioSurface({ state: { status: 'current', holdings: [{ symbol: 'ABC', shares: 2, avgCost: 10 }, { symbol: 'XYZ', shares: 1, avgCost: 20 }], cash: 0 }, liveData: { ABC: currentQuote(12, { pct: 2 }) }, vix: null, now: quoteNow, closeOf: (symbol) => (symbol === 'XYZ' ? { price: 25, date: '2026-10-13' } : { price: 99, date: '2026-10-13' }) });
  if (closed.valuationState !== 'complete' || closed.positionValue !== 49 || closed.closeValuedCount !== 1 || closed.closeDate !== '2026-10-13' || closed.rows[0].price !== 12 || closed.rows[1].sourceKind !== 'completed-close' || closed.decisionEligible === true) fail(`v57.54 review: a holding without a live quote is valued at the dated completed close (live still wins), got ${JSON.stringify({ state: closed.valuationState, value: closed.positionValue, n: closed.closeValuedCount })}`);
  // v57.58 (KRX holdings): a ~20-minute delayed public KRX quote values a Korean holding as a delayed reference; a
  // quote older than 72 h, or a snapshot source, still does not; a published close keeps priority.
  const krxQuote = (minutesAgo, source = 'live:yahoo-proxy') => ({ price: 160100, currency: 'KRW', source, sourceKind: 'LIVE', stale: true, observedAt: new Date(quoteNow - minutesAgo * 60000).toISOString() });
  const krx = derivePortfolioSurface({ state: { status: 'current', holdings: [{ symbol: '105560.KS', shares: 3, avgCost: 150000 }], cash: 0 }, liveData: { '105560.KS': krxQuote(20) }, vix: null, now: quoteNow });
  if (krx.rows[0].value !== 480300 || krx.rows[0].sourceKind !== 'delayed-reference-quote' || krx.delayedValuedCount !== 1 || krx.decisionEligible === true) fail(`v57.58: a delayed KRX quote values the holding as a delayed reference, got ${JSON.stringify({ value: krx.rows[0].value, kind: krx.rows[0].sourceKind })}`);
  const krxOld = derivePortfolioSurface({ state: { status: 'current', holdings: [{ symbol: '105560.KS', shares: 3, avgCost: 150000 }], cash: 0 }, liveData: { '105560.KS': krxQuote(73 * 60) }, vix: null, now: quoteNow });
  const krxSnap = derivePortfolioSurface({ state: { status: 'current', holdings: [{ symbol: '105560.KS', shares: 3, avgCost: 150000 }], cash: 0 }, liveData: { '105560.KS': krxQuote(20, 'snapshot:data.json') }, vix: null, now: quoteNow });
  const krxClose = derivePortfolioSurface({ state: { status: 'current', holdings: [{ symbol: 'XYZ', shares: 1, avgCost: 20 }], cash: 0 }, liveData: { XYZ: krxQuote(20) }, vix: null, now: quoteNow, closeOf: () => ({ price: 25, date: '2026-10-13' }) });
  if (krxOld.rows[0].value != null || krxSnap.rows[0].value != null || krxClose.rows[0].sourceKind !== 'completed-close') fail('v57.58: an old or snapshot quote must not value a holding, and a completed close keeps priority over a delayed quote');
  // Custom screener conditions: sentence parsing, MA order from distances, missing data never passes.
  const custom = { ...await load('src/domain/screener/custom-conditions.js'), ...await load('src/domain/screener/condition-text-parser.js') }; // Parser split
  const parsedCustom = custom.parseConditionText('5/10/20 정배열이면서 신고가 종목, PER 20 이하 반도체');
  if (parsedCustom.conditions.map((item) => item.id).sort().join() !== 'ma-short,new-high,pe-max' || parsedCustom.unknown !== '반도체') fail(`v57.58: custom condition parser, got ${JSON.stringify(parsedCustom)}`);
  const screenWords = custom.parseConditionText('52주 신고가, 50일선 200일선 정배열');
  if (screenWords.unknown || screenWords.conditions.map((item) => item.id).sort().join() !== 'ma-long,new-high' || custom.normalizeConditions([{ id: 'pe-max', value: '' }])[0].value !== 20) fail(`v57.58: the screen's own words parse fully and an emptied threshold returns to its default, got ${JSON.stringify(screenWords)}`);
  const readRaw = (row, key) => row[key] ?? null;
  const stacked = { pctSma5: 1, pctSma10: 2, pctSma20: 3, pctFromCloseHigh52w: 0, pe: 15 };
  if (!custom.matchesConditions(stacked, parsedCustom.conditions, readRaw)
    || custom.matchesConditions({ ...stacked, pctSma10: 0.5 }, parsedCustom.conditions, readRaw)
    || custom.matchesConditions({ ...stacked, pe: null }, parsedCustom.conditions, readRaw)
    || custom.matchesConditions({ ...stacked, pe: -5 }, parsedCustom.conditions, readRaw)) fail('v57.58: custom conditions must require the MA order, a positive PER under the cap and present data');
  const vcpOnly = [{ id: 'vcp' }];
  const usable = custom.availableConditionIds([{ vcpStage: 'base', pe: null }], readRaw);
  if (!custom.matchesConditions({ vcpStage: 'contracting' }, vcpOnly, readRaw) || !custom.matchesConditions({ vcpStage: 'near_pivot' }, vcpOnly, readRaw)
    || custom.matchesConditions({ vcpStage: 'near_pivot', vcpShrinking: false }, vcpOnly, readRaw) || custom.matchesConditions({ vcpStage: 'breakout' }, vcpOnly, readRaw)
    || custom.matchesConditions({ vcpStage: 'near_pivot', vcpContractions: 1, vcpShrinking: null }, vcpOnly, readRaw)
    || !custom.matchesConditions({ vcpStage: 'near_pivot', vcpContractions: 3, vcpShrinking: true }, vcpOnly, readRaw)
    || custom.matchesConditions({ vcpStage: 'near_pivot', vcpContractions: 3, vcpShrinking: false }, vcpOnly, (await load('src/ui/pages/screener.js')).customRead)
    || !usable.has('vcp') || usable.has('pe-max')) fail('v57.59: VCP 수렴 needs contraction (near pivot only while still shrinking) and a market without a field greys that condition out');
  // x-bookmarks 2026-10-18: 하방 과확장 reads the same 50-day ADR multiple as 확장 전, from below; the two phrases stay apart.
  const downExt = [{ id: 'down-extended', value: 4 }];
  if (!custom.matchesConditions({ pctSma50: -15, adrPct: 3 }, downExt, readRaw) || custom.matchesConditions({ pctSma50: -6, adrPct: 3 }, downExt, readRaw)
    || custom.matchesConditions({ pctSma50: -15, adrPct: null }, downExt, readRaw)
    || custom.parseConditionText('하방 과확장').conditions[0]?.id !== 'down-extended' || custom.parseConditionText('확장 전').conditions[0]?.id !== 'not-extended') fail('x-bookmarks 2026-10-18: 하방 과확장 must need a 50-day distance of at least n ADRs below and parse apart from 확장 전');
  // v57.58 (live review 4f): the long-history position is the share of months at or below the latest one.
  const { longHistoryRows } = await load('src/domain/macro/long-history.js');
  const months = Array.from({ length: 200 }, (_, index) => [`${1990 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`, index < 199 ? index : 49.5]);
  const [longRow] = longHistoryRows({ series: { vix: { label: 'VIX', unit: 'index', observations: months } } });
  if (!longRow || longRow.percentile !== 26 || longRow.max.value !== 198 || longRow.min.value !== 0 || longHistoryRows({ series: { vix: { observations: months.slice(0, 50) } } }).length !== 0) fail(`v57.58: long-history position, got ${JSON.stringify(longRow && { p: longRow.percentile, max: longRow.max, min: longRow.min })}`);
  const daily = derivePortfolioSurface({ state: { holdings: [{ symbol: 'ABC', shares: 10, avgCost: 80, price: 110, dailyPct: 10 }], cash: 0 } });
  if (daily.dailyChange !== null || daily.dailyPct !== null) fail('portfolio-surface: non-envelope dailyPct must not enter aggregate daily return');
  const missingCost = derivePortfolioSurface({ state: { holdings: [{ symbol: 'ABC', shares: 10, avgCost: null, price: 110 }], cash: 0, totals: { totalCost: 0, totalPnl: 1100, totalPnlPct: 100 } } });
  if (missingCost.totalPnl !== null || missingCost.totalPnlPct !== null) fail('portfolio-surface: unknown cost became a gain');
  const staleTotals = derivePortfolioSurface({ state: { holdings: [{ symbol: 'ABC', shares: 10, avgCost: 80, price: 100, dailyPct: 99 }], cash: 100, totals: { totalValue: 1000, totalAssets: 1100, totalCost: 800, dailyChange: 999, totalPnlPct: 25 } }, liveData: { ABC: currentQuote(200, { pct: 0 }) }, now: quoteNow });
  if (staleTotals.positionValue !== 2000 || staleTotals.totalAssets !== 2100 || staleTotals.totalPnlPct !== 150 || staleTotals.dailyChange !== 0 || Math.abs(staleTotals.sectorBreakdown.reduce((sum, row) => sum + row.pct, 0) - 100) > 1e-9) fail('portfolio-surface: stored aggregate or daily return overrode current row valuation');
  const stalePartial = derivePortfolioSurface({ state: { holdings: [{ symbol: 'ABC', shares: 10 }], cash: 100, totals: { totalValue: 1000, totalAssets: 1100 } } });
  if (stalePartial.totalAssets !== null || stalePartial.exposurePct !== null) fail('portfolio-surface: incomplete rows reused stale totals');
  const invalidPortfolio = derivePortfolioSurface({ state: { status: 'current', holdings: [{ symbol: 'BAD', shares: -2, avgCost: -10 }], cash: -5 }, liveData: { BAD: { price: 12 } }, vix: -1 });

  const unprovenRuntime = derivePortfolioSurface({ state: { status: 'current', holdings: [{ symbol: 'ABC', shares: 2, avgCost: 10, price: 11 }], cash: 0 }, liveData: { ABC: { price: 99, pct: 4 }, '^VIX': { price: 40 } }, vix: { price: 40 }, now: quoteNow });
  if (unprovenRuntime.rows[0]?.price !== 11 || unprovenRuntime.rows[0]?.sourceKind !== 'portfolio-state' ||unprovenRuntime.vix !== null) throw new Error('portfolio surface must not promote undated/source-less runtime prices or VIX');
  const staleRuntime = derivePortfolioSurface({ state: { status: 'current', holdings: [{ symbol: 'ABC', shares: 2, avgCost: 10, price: 11 }], cash: 0 }, liveData: { ABC: { price: 99, observedAt: '2026-09-12T13:00:00Z', source: 'runtime-test-provider' } }, vix: { price: 40, observedAt: '2026-09-12T14:55:00Z', source: 'snapshot:last-known-good' }, now: quoteNow });
  if (staleRuntime.rows[0]?.price !== 11 || staleRuntime.sourceKind !== 'portfolio-state') throw new Error('portfolio surface must reject stale quotes and snapshot VIX as current runtime evidence');
  if (invalidPortfolio.positionValue !== null || invalidPortfolio.cash !== null ||invalidPortfolio.exposurePolicyStatus !== 'reference-only') fail(`portfolio-surface: invalid balances or VIX entered the portfolio projection, got ${JSON.stringify(invalidPortfolio)}`);
  // cash-only reads as total=cash, partial never sums unknown rows as zero.
  const cashOnly = derivePortfolioSurface({ state: { readState: 'ready', holdingsKnown: true, holdings: [], cash: 10000, cashKnown: true }, liveData: {}, vix: null });
  if (cashOnly.modelVersion !== 'portfolio-surface.v3' || cashOnly.valuationState !== 'cash-only' || cashOnly.positionValue !== 0 || cashOnly.totalAssets !== 10000 || cashOnly.cashPct !== 100 || cashOnly.status !== 'current') fail(`W02/P1143 portfolio-surface: cash-only must read total=cash, got ${JSON.stringify(cashOnly)}`);
  const lockedCash = derivePortfolioSurface({ state: { readState: 'locked', holdings: [], cash: 10000 }, liveData: {}, vix: null });
  if (lockedCash.totalAssets === 0 || lockedCash.totalAssets === 10000 || lockedCash.valuationState !== 'unavailable') fail(`W02/P1143 portfolio-surface: locked/failed must never read as $0 or cash, got ${JSON.stringify(lockedCash)}`);
  const w02Partial = derivePortfolioSurface({ state: { readState: 'ready', holdingsKnown: true, status: 'current', holdings: [{ symbol: 'AAA', shares: 1, avgCost: 10 }, { symbol: 'BBB', shares: 1, avgCost: 10 }], cash: 100, cashKnown: true }, liveData: { AAA: currentQuote(12, { pct: 2 }) }, vix: currentQuote(22), now: quoteNow });
  if (w02Partial.valuationState !== 'partial' || w02Partial.totalAssets !== null || w02Partial.valuedHoldingCount !== 1) fail(`W02/P1143 portfolio-surface: partial must withhold totals with n/m state, got ${JSON.stringify(w02Partial)}`);
  // The provider read result is the only source. An explicitly empty Vault
  // read must stay empty instead of falling back to a stored copy, a real 0 cash must
  // survive, and locked/failed reads must reach the surface without a valuation.
  const { createPortfolioProvider } = await load('src/data/providers/portfolio.js');
  const emptyRead = createPortfolioProvider({ read: () => ({ holdings: [], holdingsKnown: true, cash: 0, cashKnown: true, readState: 'ready', status: 'empty' }) }).readCurrent();
  if (!emptyRead.holdingsKnown || emptyRead.holdings.length !== 0 || emptyRead.cash !== 0 || emptyRead.readState !== 'ready') fail(`W02/P1143 portfolio-provider: an explicit empty read was not preserved, got ${JSON.stringify(emptyRead)}`);
  const lockedRead = createPortfolioProvider({ read: () => ({ holdings: [], holdingsKnown: false, cash: null, cashKnown: false, readState: 'locked', status: 'locked' }) }).readCurrent();
  const lockedSurface = derivePortfolioSurface({ state: lockedRead, liveData: {}, vix: null });
  if (lockedSurface.readState !== 'locked' || lockedSurface.totalAssets !== null) fail(`W02/P1143 portfolio-provider: locked read leaked a valuation, got ${JSON.stringify(lockedSurface)}`);

  // 통화는 합산의 단위다. 100 USD와 70000 KRW를 환산 근거 없이 더해 complete라고
  // 말하지 않는다. 반대 방향(같은 통화)은 그대로 합산되어야 하므로 검사가 판별력을 갖는다.
  const mixedCurrency = derivePortfolioSurface({
    state: { readState: 'ready', holdingsKnown: true, status: 'current', cash: 0, cashKnown: true, holdings: [
      { symbol: 'AAA', shares: 1, avgCost: 90, price: 100, currency: 'USD' },
      { symbol: 'BBB', shares: 1, avgCost: 60000, price: 70000, currency: 'KRW' }
    ] },
    liveData: {}, vix: null
  });
  if (mixedCurrency.totalAssets !== null || mixedCurrency.positionValue !== null
    || mixedCurrency.valuationState === 'complete' || mixedCurrency.currencyState !== 'mixed-without-conversion'
    || mixedCurrency.currencyBasis !== 'mixed' || mixedCurrency.baseCurrency !== null
    || mixedCurrency.declaredCurrencies.join(',') !== 'USD,KRW') {
    fail(`P1175/P11-02 portfolio-surface: mixed currencies were summed into one complete valuation, got ${JSON.stringify(mixedCurrency)}`);
  }
  if (mixedCurrency.totalPnl !== null || mixedCurrency.sectorBreakdown.length !== 0) fail(`P1175/P11-02 portfolio-surface: a mixed-currency portfolio still produced derived percentages, got ${JSON.stringify(mixedCurrency)}`);
  // v59.84 (screen review SCRPF-01/02): a priced US + KR book is not "모두 가격 없음". It is its own state with one total per
  // unit (never one sum), the hero names those subtotals, and the mix names its units even when none were declared.
  {
    const undeclared = derivePortfolioSurface({
      state: { readState: 'ready', holdingsKnown: true, status: 'current', cash: 0, cashKnown: true, holdings: [
        { symbol: 'AAA', shares: 2, avgCost: 90, price: 100, listingCurrency: 'USD' },
        { symbol: '005930.KS', shares: 1, avgCost: 60000, price: 70000, listingCurrency: 'KRW', costCurrency: 'KRW' }
      ] },
      liveData: {}, vix: null
    });
    const { renderPortfolioStatus, heldCurrencyList } = await import(pathToFileURL(path.join(root, 'src/ui/pages/portfolio.js')).href);
    const line = (surface) => { const el = { textContent: '', hidden: false, setAttribute() {}, removeAttribute() {} }; renderPortfolioStatus({ getElementById: () => el }, {}, surface); return el.textContent; };
    const heroMixed = line(mixedCurrency), heroUndeclared = line(undeclared);
    if (mixedCurrency.valuationState !== 'mixed-currency' || mixedCurrency.currencySubtotals?.map((row) => `${row.currency}:${row.value}`).join(',') !== 'USD:100,KRW:70000'
      || /모두 가격 없음/.test(heroMixed) || !/통화별 평가 달러 \$100.*원화/.test(heroMixed) || mixedCurrency.totalAssets !== null
      || !/USD/.test(heldCurrencyList(undeclared)) || !/KRW/.test(heldCurrencyList(undeclared)) || /\(\)/.test(heroUndeclared)) {
      fail(`v59.84 a priced mixed-currency book reads per-currency subtotals, never "모두 가격 없음" or "()": ${JSON.stringify({ state: mixedCurrency.valuationState, sub: mixedCurrency.currencySubtotals, heroMixed, heroUndeclared, held: undeclared.heldCurrencies })}`);
    }
  }
  const singleCurrency = derivePortfolioSurface({
    state: { readState: 'ready', holdingsKnown: true, status: 'current', cash: 50, cashKnown: true, baseCurrency: 'USD', holdings: [
      { symbol: 'AAA', shares: 1, avgCost: 90, price: 100, currency: 'USD' },
      { symbol: 'BBB', shares: 2, avgCost: 10, price: 20, currency: 'USD' }
    ] },
    liveData: {}, vix: null
  });
  if (singleCurrency.totalAssets !== 190 || singleCurrency.valuationState !== 'complete'
    || singleCurrency.currencyState !== 'declared-single' || singleCurrency.baseCurrency !== 'USD') {
    fail(`P1175/P11-02 portfolio-surface: a declared single currency must still total, got ${JSON.stringify(singleCurrency)}`);
  }
  const undeclaredCurrency = derivePortfolioSurface({ state: { readState: 'ready', holdingsKnown: true, status: 'current', holdings: [{ symbol: 'AAA', shares: 1, avgCost: 90, price: 100 }], cash: 0, cashKnown: true }, liveData: {}, vix: null });
  // The valuation unit is known (USD from the listing) while the base currency stays undeclared (null).
  if (undeclaredCurrency.totalAssets !== 100 || undeclaredCurrency.currencyState !== 'undeclared-single-basis-assumed' || undeclaredCurrency.valuationCurrency !== 'USD' || undeclaredCurrency.baseCurrency !== null || undeclaredCurrency.declaredBaseCurrency !== null) {
    fail(`P1175/P11-02 portfolio-surface: an undeclared currency must keep single-basis behaviour and disclose the assumption, got ${JSON.stringify(undeclaredCurrency)}`);
  }
  const { normalizePortfolio } = await load('src/data/normalize/portfolio.js');
  {
    // The listing symbol the runtime reader resolves for a stored KR code survives the provider -> normalize ->
    // reducer -> surface chain. normalizePortfolio dropped it, so the page asked the quote providers for the bare code
    // (Yahoo chart/005930 -> 404) and read the quote under the wrong key ('시세 대기').
    const { createPortfolioProvider } = await load('src/data/providers/portfolio.js');
    const { createNormalizedSync } = await load('src/data/orchestrators/normalized-sync.js');
    const { portfolioReducer } = await load('src/state/slices/portfolio.js');
    let stored = null;
    createNormalizedSync({
      normalize: normalizePortfolio,
      provider: createPortfolioProvider({ read: () => ({ readState: 'ready', holdingsKnown: true, holdings: [{ symbol: '005930', listingSymbol: '005930.KS', shares: 10, avgCost: 55000 }, { symbol: '999999', listingSymbol: null, shares: 1 }] }) }),
      commands: { setData: (payload, meta) => { stored = portfolioReducer(undefined, { type: 'data/portfolio', payload, meta }); } },
    }).sync();
    const krNow = Date.parse('2026-09-12T15:00:00Z');
    const krQuote = { price: 60000, currency: 'KRW', source: 'live:yahoo-proxy', sourceKind: 'LIVE', stale: true, observedAt: new Date(krNow - 20 * 60000).toISOString() };
    const krSurface = derivePortfolioSurface({ state: stored, liveData: { '005930.KS': krQuote }, vix: null, now: krNow });
    const kr = krSurface.rows.find((row) => row.symbol === '005930');
    const unknown = krSurface.rows.find((row) => row.symbol === '999999');
    if (stored?.holdings?.[0]?.listingSymbol !== '005930.KS' || kr?.listingSymbol !== '005930.KS' || kr?.value !== 600000) {
      fail(`v59.87 portfolio listing symbol: a KR holding must keep 005930.KS from the reader to the surface and read that quote, got store=${JSON.stringify(stored?.holdings?.[0])} row=${JSON.stringify(kr)}`);
    }
    if (stored?.holdings?.[1]?.listingSymbol !== null || unknown?.listingSymbol !== '999999') fail('v59.87 portfolio listing symbol: an unresolved code is not given a guessed exchange');
  }
  const normalizedCurrency =normalizePortfolio({ baseCurrency: 'usd', cashCurrency: 'KRW', holdings: [{ symbol: 'AAA', shares: 1, currency: 'krw', costCurrency: 'usd' }] });
  if (normalizedCurrency.baseCurrency !== 'USD' || normalizedCurrency.cashCurrency !== 'KRW'
    || normalizedCurrency.holdings[0].currency !== 'KRW' || normalizedCurrency.holdings[0].costCurrency !== 'USD') {
    fail(`P1175/P11-02 normalize: the declared currency basis was dropped, got ${JSON.stringify(normalizedCurrency)}`);
  }
  if (normalizePortfolio({ holdings: [{ symbol: 'AAA', shares: 1 }] }).holdings[0].currency !== null) fail('P1175/P11-02 normalize: a missing currency was inferred instead of staying unknown');

  // P1176 (22 PFR01/PFR06): 목표가와 목표비중은 서로 다른 타입이다. legacy 입력은 빈 칸을 0으로
  // 직렬화했고(runtime reader의 `Number(null)===0`이 그 0을 보존), 표는 그것을 $0.00 + -100%
  // 잠재수익으로 그렸다. 0원 목표가는 의미가 없으므로 미설정이고, 0% 비중은 실제 값이다.
  const unsetTarget = normalizePortfolio({ holdings: [{ symbol: 'AAA', shares: 1, avgCost: 90, price: 100, target: 0 }] });
  if (unsetTarget.holdings[0].target !== null) fail(`P1176/PFR06 normalize: a legacy blank target (0) still read as a real price, got ${JSON.stringify(unsetTarget.holdings[0])}`);
  for (const blank of [null, undefined, NaN, '', 'abc', -5]) {
    if (normalizePortfolio({ holdings: [{ symbol: 'AAA', shares: 1, target: blank }] }).holdings[0].target !== null) fail(`P1176/PFR06 normalize: an absent/invalid price target (${String(blank)}) became a value`);
  }
  if (normalizePortfolio({ holdings: [{ symbol: 'AAA', shares: 1, target: 150 }] }).holdings[0].target !== 150) fail('P1176/PFR06 normalize: a real price target did not survive');
  const weightZero = normalizePortfolio({ holdings: [{ symbol: 'AAA', shares: 1, target: 0, targetWeight: 0 }] });
  if (weightZero.holdings[0].targetWeight !== 0 || weightZero.holdings[0].target !== null) {
    fail(`P1176/PFR01 normalize: an explicit 0% weight and an absent price target were conflated, got ${JSON.stringify(weightZero.holdings[0])}`);
  }
  if (normalizePortfolio({ holdings: [{ symbol: 'AAA', shares: 1, targetWeight: 150 }] }).holdings[0].targetWeight !== null) fail('P1176/PFR01 normalize: an out-of-range target weight became a value');

  const { createRuntimeReaders } = await load('src/data/runtime-readers.js');
  const legacyRead = createRuntimeReaders({
    root: { isPortfolioLocked: () => false, localStorage: { getItem: () => null }, getPortfolioData: () => [
      { ticker: 'AAA', qty: 1, cost: 90, target: 0 },
      { ticker: 'BBB', qty: 1, cost: 90, target: 25, targetWeight: 0 }
    ] },
    now: () => Date.parse('2026-09-22T00:00:00Z')
  }).readPortfolio();
  if (legacyRead.holdings[0]?.target !== null) fail(`P1176/PFR06 runtime-reader: Number(null)===0 resurrected the blank target, got ${JSON.stringify(legacyRead.holdings[0])}`);
  if (legacyRead.holdings[1]?.target !== 25 || legacyRead.holdings[1]?.targetWeight !== 0) {
    fail(`P1176/PFR01 runtime-reader: a real target or an explicit 0% weight was lost, got ${JSON.stringify(legacyRead.holdings[1])}`);
  }
  // P1176 (22 PFR01): 같은 값의 두 번째 read 경계 — compatibility facade도 `Number(null)===0`으로
  // 미설정을 0으로 만들고 있었다. 두 경로가 같은 값을 다르게 읽으면 소비자마다 화면이 갈린다.
  const { createLegacyFacade } = await load('src/legacy/compatibility-facade.js');
  const facadeRead = createLegacyFacade({ getPortfolioData: () => [{ ticker: 'AAA', qty: 1, cost: 90, target: 0 }, { ticker: 'BBB', qty: 1, cost: 90, target: 25 }] }, {}).readPortfolio();
  if (facadeRead.holdings[0]?.target !== null || facadeRead.holdings[1]?.target !== 25) {
    fail(`P1176/PFR01 legacy-facade: the facade resurrected a blank target while the runtime reader did not, got ${JSON.stringify(facadeRead.holdings.map((row) => [row.symbol, row.target]))}`);
  }

  // E0/P1280 (P-A/P-E): the facade no longer keeps a second Vault mapping — one reader owns it
  // and the two surfaces must be byte-identical for the same host, including the fields the old
  // facade copy dropped (targetWeight, declared currencies, ledger, fxLegs, readState, locked).
  // A dead `getPortfolioState` host branch must no longer change any answer either.
  const shadowRoot = { isPortfolioLocked: () => false, localStorage: { getItem: () => null }, getPortfolioData: () => [
    { ticker: 'AAA', qty: 1, cost: 90, target: 0 },
    { ticker: 'BBB', qty: 1, cost: 90, target: 25, targetWeight: 0, sector: 'Tech', currency: 'KRW', costCurrency: 'KRW' }
  ] };
  const facadeShadow = createLegacyFacade(shadowRoot, {}).readPortfolio();
  const runtimeShadow = createRuntimeReaders({ root: shadowRoot }).readPortfolio();
  if (JSON.stringify(facadeShadow) !== JSON.stringify(runtimeShadow)) {
    fail(`P1280 portfolio-reader: the facade and the runtime reader drifted for one host, facade=${JSON.stringify(facadeShadow)} runtime=${JSON.stringify(runtimeShadow)}`);
  }
  if (facadeShadow.holdings[1]?.targetWeight !== 0 || facadeShadow.holdings[1]?.currency !== 'KRW' || facadeShadow.holdings[1]?.costCurrency !== 'KRW') {
    fail(`P1280 portfolio-reader: the shared reader dropped the declared weight or currency, got ${JSON.stringify(facadeShadow.holdings[1])}`);
  }
  if (facadeShadow.readState !== 'ready' || facadeShadow.holdingsKnown !== true || facadeShadow.cashKnown !== false || facadeShadow.totals !== null) {
    fail(`P1280 portfolio-reader: the shared reader lost read-state honesty or re-adopted a second totals owner: ${JSON.stringify({ readState: facadeShadow.readState, holdingsKnown: facadeShadow.holdingsKnown, cashKnown: facadeShadow.cashKnown, totals: facadeShadow.totals })}`);
  }
  const lockedShadow = createLegacyFacade({ isPortfolioLocked: () => true, getPortfolioData: () => [{ ticker: 'AAA', qty: 1, cost: 90 }] }, {}).readPortfolio();
  if (lockedShadow.readState !== 'locked' || lockedShadow.holdingsKnown !== false || lockedShadow.holdings.length !== 0) {
    fail(`P1280 portfolio-reader: a locked Vault leaked holdings through the facade surface: ${JSON.stringify(lockedShadow)}`);
  }
  if (createLegacyFacade({ getPortfolioData: () => [] }, {}).readPortfolio().status !== 'empty') fail('P1280 portfolio-reader: the empty portfolio lost its status');

  // 22 단위 1 인수 fixture: 주식 100 + 현금 900의 주식 노출은 총자산 대비 10%다.
  const exposureFixture = derivePortfolioSurface({
    state: { readState: 'ready', holdingsKnown: true, holdings: [{ symbol: 'AAA', shares: 1, avgCost: 90, price: 100 }], cash: 900, cashKnown: true },
    liveData: {}, vix: null
  });
  if (exposureFixture.totalAssets !== 1000 || exposureFixture.positionValue !== 100
    || exposureFixture.exposurePct !== 10 || exposureFixture.cashPct !== 90 || exposureFixture.valuationState !== 'complete') {
    fail(`22/PFR01 portfolio-surface: equity exposure must be measured against total assets including cash, got ${JSON.stringify(exposureFixture)}`);
  }
}
// ── E3/P1181 — 23:PFR07 배분 정책, 22:PFR08 누락 멤버, 통화 체인, durable ack ──────────────
// 무언 재배분(시장가치 폴백이 명시 제외를 되살림), 무환산 P&L(단위가 다른 뺄셈), 거짓 저장 완료를
// 각각 음성 fixture로 고정하고, 정상 경로(명시 100·단일 통화·persist 성공)를 양성 대조로 남긴다.
{
  const { buildPortfolioBacktestLab } = await load('src/domain/portfolio/backtest.js');
  const { createPortfolioProvider } = await load('src/data/providers/portfolio.js');
  const { normalizePortfolio } = await load('src/data/normalize/portfolio.js');
  const { derivePortfolioSurface } = await load('src/domain/portfolio/surface.js');

  const e3MonthKeys = Array.from({ length: 15 }, (_, i) => `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`);
  const e3PriceMap = ({ drop = [], terminalA = null } = {}) => {
    const timestamps = e3MonthKeys.map((key) => `${key}-28T00:00:00Z`);
    const series = (fn) => ({ timestamps: [...timestamps], adjustedCloses: e3MonthKeys.map((_, index) => fn(index)), backtestEligible: true, backtestPriceBasis: 'adjusted-close' });
    const map = { AAA: series((i) => 100 + i * 10), BBB: series((i) => 100 - i), SPY: series(() => 100) };
    if (terminalA != null) map.AAA.adjustedCloses[map.AAA.adjustedCloses.length - 1] = terminalA;
    drop.forEach((ticker) => { delete map[ticker]; });
    return map;
  };
  const e3Positions = (weights) => [
    { ticker: 'AAA', qty: 1, cost: 100, ...(weights && weights[0] !== undefined ? { targetWeight: weights[0] } : {}) },
    { ticker: 'BBB', qty: 1, cost: 100, ...(weights && weights[1] !== undefined ? { targetWeight: weights[1] } : {}) }
  ];

  // [0,100] — A의 명시 제외가 결과까지 살아남는 양성 대조.
  const explicitRun = buildPortfolioBacktestLab(e3PriceMap(), e3Positions([0, 100]), {});
  if (explicitRun.ok !== true || explicitRun.settings?.targetWeightBasis !== 'explicit-target-weight'
    || explicitRun.weights?.AAA !== 0 || explicitRun.weights?.BBB !== 1) {
    fail(`P1181/23:PFR07 [0,100] must resolve as explicit with the exclusion preserved, got ${JSON.stringify({ ok: explicitRun.ok, basis: explicitRun.settings?.targetWeightBasis, weights: explicitRun.weights, reason: explicitRun.reason })}`);
  }
  // [0,0] — 합0은 현금 모드의 질문이지 폴백 트리거가 아니다. 거짓 provenance 없이 차단되어야 한다.
  const zeroRun = buildPortfolioBacktestLab(e3PriceMap(), e3Positions([0, 0]), {});
  if (zeroRun.ok !== false || zeroRun.reason !== 'explicit-zero-allocation'
    || zeroRun.allocationBlocked?.code !== 'explicit-zero-allocation' || zeroRun.targetWeightBasis !== undefined) {
    fail(`P1181/23:PFR07 [0,0] must block without a lying basis, got ${JSON.stringify({ ok: zeroRun.ok, reason: zeroRun.reason, blocked: zeroRun.allocationBlocked, basis: zeroRun.targetWeightBasis })}`);
  }
  // [0,null] — 제외(A=0)와 미지정(B)을 구분하고 미지정 멤버를 이름으로 안내한다.
  const partialRun = buildPortfolioBacktestLab(e3PriceMap(), e3Positions([0, null]), {});
  if (partialRun.ok !== false || partialRun.reason !== 'partial-allocation-unresolved'
    || !(partialRun.allocationBlocked?.unspecified || []).includes('BBB')
    || !(partialRun.warnings || []).join(' ').includes('BBB')) {
    fail(`P1181/23:PFR07 [0,null] must hold as partial with member guidance instead of renormalizing A back in, got ${JSON.stringify({ ok: partialRun.ok, reason: partialRun.reason, blocked: partialRun.allocationBlocked, warnings: partialRun.warnings })}`);
  }
  // 음수·과다합계는 비율로 눌러 정규화하지 않고 차단한다.
  const overRun = buildPortfolioBacktestLab(e3PriceMap(), e3Positions([60, 60]), {});
  if (overRun.ok !== false || overRun.reason !== 'invalid-allocation-sum') {
    fail(`P1181/23:PFR07 a sum above 100 must block, got ${JSON.stringify({ ok: overRun.ok, reason: overRun.reason })}`);
  }
  const negativeRun = buildPortfolioBacktestLab(e3PriceMap(), e3Positions([-10, 110]), {});
  if (negativeRun.ok !== false || negativeRun.allocationBlocked?.code !== 'partial-allocation-unresolved') {
    fail(`P1181/23:PFR07 a negative weight must block (its slot is not a valid declaration), got ${JSON.stringify({ ok: negativeRun.ok, reason: negativeRun.reason, blocked: negativeRun.allocationBlocked })}`);
  }
  // legacy(무게치 미입력) 폴백 — P1181 시점의 라벨은 'terminal-adjusted-close-market-value'였다.
  // E4/P1182(22:PFR01)가 종점 가격 폴백을 시작 시점 basis로 교체했으므로 라벨은 실제 실행된
  // 정책을 말해야 한다(라벨과 정책이 갈라지는 순간 이 fixture가 먼저 깨진다).
  const legacyRun = buildPortfolioBacktestLab(e3PriceMap(), e3Positions([undefined, undefined]), {});
  if (legacyRun.ok !== true || legacyRun.settings?.targetWeightBasis !== 'start-date-adjusted-close-market-value') {
    fail(`P1181/P1182/23:PFR07 the no-weight fallback must carry the policy it actually ran (start-date basis after E4), got ${JSON.stringify({ ok: legacyRun.ok, basis: legacyRun.settings?.targetWeightBasis, reason: legacyRun.reason })}`);
  }
  // 22:PFR08 — 가격 이력 없는 보유 멤버는 커버리지 공백이지 제외가 아니다.
  const missingRun = buildPortfolioBacktestLab(e3PriceMap({ drop: ['BBB'] }), e3Positions([50, 50]), {});
  if (missingRun.ok !== false || missingRun.reason !== 'member price series missing'
    || !(missingRun.allocationBlocked?.members || []).includes('BBB')
    || missingRun.weights !== undefined || missingRun.performance !== undefined) {
    fail(`P1181/22:PFR08 a missing member must block with intent preserved instead of AAA 100%, got ${JSON.stringify({ ok: missingRun.ok, reason: missingRun.reason, blocked: missingRun.allocationBlocked, weights: missingRun.weights })}`);
  }
  // P1252/BT-01 — 원가 미신고 보유(증여·스핀오프·이전 롯)는 시작 배분에서 조용히 제외되지 않는다.
  // qty>0·cost=null 멤버는 의도 목록(intendedTickers)에 남고 비중을 받는다 — 원가는 어떤 계산에도
  // 쓰이지 않고 공개 필드(missingCostMembers)로만 남는다.
  const costlessTimestamps = e3MonthKeys.map((key) => `${key}-28T00:00:00Z`);
  const costlessPriceMap = e3PriceMap();
  costlessPriceMap.CCC = {
    timestamps: [...costlessTimestamps],
    adjustedCloses: e3MonthKeys.map((_, index) => 100 + index * 10),
    backtestEligible: true, backtestPriceBasis: 'adjusted-close'
  };
  const costlessRun = buildPortfolioBacktestLab(costlessPriceMap, [
    { ticker: 'AAA', qty: 1, cost: 100 },
    { ticker: 'CCC', qty: 1, cost: null }
  ], {});
  if (costlessRun.ok !== true || !(costlessRun.intendedTickers || []).includes('CCC')
    || costlessRun.weights?.AAA !== 0.5 || costlessRun.weights?.CCC !== 0.5
    || !(costlessRun.missingCostMembers || []).includes('CCC')) {
    fail(`P1252/BT-01 a qty>0 cost=null member must stay intended and weighted instead of being silently dropped, got ${JSON.stringify({ ok: costlessRun.ok, intended: costlessRun.intendedTickers, weights: costlessRun.weights, missingCost: costlessRun.missingCostMembers, reason: costlessRun.reason })}`);
  }
  // 명시 배분의 시작 가격 불변 — 미래 종점 가격이 명시 배분을 옮기면 실패다.
  const invariantBase = buildPortfolioBacktestLab(e3PriceMap(), e3Positions([50, 50]), {});
  const invariantMoved = buildPortfolioBacktestLab(e3PriceMap({ terminalA: 99999 }), e3Positions([50, 50]), {});
  if (invariantBase.ok !== true || invariantMoved.ok !== true
    || JSON.stringify(invariantBase.weights) !== JSON.stringify(invariantMoved.weights)
    || invariantBase.performance?.startBalance !== invariantMoved.performance?.startBalance) {
    fail(`P1181/explicit-invariance: a terminal price change moved the explicit starting allocation, got ${JSON.stringify({ base: invariantBase.weights, moved: invariantMoved.weights })}`);
  }

  // ── P1247 (E3/E4): 랩의 통화축 — 통화 없는 합산 금지 ────────────────────────────────────────
  // 종전에는 비중의 분모가 `qty × 시작가`를 통화 구분 없이 더한 값이었다. KRW 멤버와 USD 멤버를 함께
  // 보유하면 그 합계는 성립하지 않는다. 선언된 관측 leg가 있으면 기준 통화로 환산하고, 없으면 보류한다.
  const { FX_LEG_MAX_AGE_MS: fxAxisMaxAgeMs } = await load('src/domain/portfolio/fx.js');
  const mixedPositions = (weights) => e3Positions(weights).map((p, index) => ({
    ...p, currency: index === 0 ? 'USD' : 'KRW', costCurrency: index === 0 ? 'USD' : 'KRW'
  }));
  const fxNow = Date.parse('2026-09-25T00:00:00Z');

  // 기준 통화 미선언 — 통화를 모르는 채 서로 다른 단위를 더하지 않는다.
  const noBaseRun = buildPortfolioBacktestLab(e3PriceMap(), mixedPositions([undefined, undefined]), { asOfMs: fxNow });
  if (noBaseRun.ok !== false || noBaseRun.reason !== 'base-currency-undeclared'
    || noBaseRun.currencyAxis?.basis !== 'mixed' || noBaseRun.weights !== undefined) {
    fail(`P1247 a mixed-currency composition without a declared base must hold, got ${JSON.stringify({ ok: noBaseRun.ok, reason: noBaseRun.reason, axis: noBaseRun.currencyAxis, weights: noBaseRun.weights })}`);
  }
  // 기준 통화 선언 + leg 없음 — 환산 근거가 없으므로 여전히 보류한다(1:1 합산 금지).
  const noLegRun = buildPortfolioBacktestLab(e3PriceMap(), mixedPositions([undefined, undefined]), { baseCurrency: 'USD', asOfMs: fxNow });
  if (noLegRun.ok !== false || noLegRun.reason !== 'fx-rate-not-declared'
    || noLegRun.allocationBlocked?.baseCurrency !== 'USD') {
    fail(`P1247 a mixed-currency composition with no declared leg must hold, got ${JSON.stringify({ ok: noLegRun.ok, reason: noLegRun.reason, blocked: noLegRun.allocationBlocked })}`);
  }
  // leg는 있으나 선언 창(72h)을 넘은 관측 — 컷 이후·만료 rate를 오늘의 환산 근거로 쓰지 않는다.
  const staleLegRun = buildPortfolioBacktestLab(e3PriceMap(), mixedPositions([undefined, undefined]), {
    baseCurrency: 'USD', asOfMs: fxNow,
    fxLegs: [{ from: 'KRW', to: 'USD', rate: 1 / 1350, observedAt: '2026-09-01T00:00:00Z' }]
  });
  if (staleLegRun.ok !== false || staleLegRun.reason !== 'fx-conversion-unavailable'
    || staleLegRun.allocationBlocked?.held?.[0]?.reason !== 'rate-stale'
    || staleLegRun.currencyAxis?.maxAgeMs !== fxAxisMaxAgeMs || staleLegRun.weights !== undefined) {
    fail(`P1247 a stale leg must hold the composition rather than convert, got ${JSON.stringify({ ok: staleLegRun.ok, reason: staleLegRun.reason, held: staleLegRun.allocationBlocked?.held, axis: staleLegRun.currencyAxis })}`);
  }
  // 양성 대조: 신선한 leg가 있으면 기준 통화로 환산한 비중을 만들고, 사용한 leg와 수익 기준을 발행한다.
  // KRW 100은 USD 100과 같지 않으므로 1:1 합산(50/50)이었다면 여기서 깨진다.
  const convertedRun = buildPortfolioBacktestLab(e3PriceMap(), mixedPositions([undefined, undefined]), {
    baseCurrency: 'USD', asOfMs: fxNow,
    fxLegs: [{ from: 'KRW', to: 'USD', rate: 1 / 1350, observedAt: '2026-09-24T00:00:00Z', source: 'test-leg' }]
  });
  if (convertedRun.ok !== true || convertedRun.currencyAxis?.applied !== true
    || convertedRun.currencyAxis?.legs?.[0]?.from !== 'KRW'
    || convertedRun.returnCurrencyBasis !== 'local-currency-weighted'
    || convertedRun.fxTranslation !== 'excluded-requires-fx-series'
    || !(convertedRun.weights?.BBB > 0) || !(convertedRun.weights?.BBB < 0.01)
    || !(convertedRun.weights?.AAA > 0.99)) {
    fail(`P1247 a fresh leg must convert the composition instead of summing KRW and USD 1:1, got ${JSON.stringify({ ok: convertedRun.ok, axis: convertedRun.currencyAxis, weights: convertedRun.weights, basis: convertedRun.returnCurrencyBasis })}`);
  }
  if (!(convertedRun.warnings || []).join(' ').includes('현지 통화')) {
    fail('P1247 a converted run must disclose that the return series is local-currency-weighted');
  }
  // P1252/BT-02 — 환산이 필요한데 멤버 통화가 미선언이면(시세·원가 통화 모두 없음) rate 1 암묵
  // 통과로 기준 통화로 눕히지 않는다 — 미확인 통화는 기준 통화(USD)라는 뜻이 아니므로 시작 배분
  // 전체를 'member-currency-undeclared'로 보류한다(추정 금지).
  const undeclaredMemberRun = buildPortfolioBacktestLab(e3PriceMap(), [
    { ticker: 'AAA', qty: 1, cost: 100, currency: 'KRW', costCurrency: 'KRW' },
    { ticker: 'BBB', qty: 1, cost: 100 }
  ], {
    baseCurrency: 'USD', asOfMs: fxNow,
    fxLegs: [{ from: 'KRW', to: 'USD', rate: 1 / 1350, observedAt: '2026-09-24T00:00:00Z', source: 'test-leg' }]
  });
  if (undeclaredMemberRun.ok !== false || undeclaredMemberRun.reason !== 'member-currency-undeclared'
    || undeclaredMemberRun.allocationBlocked?.code !== 'member-currency-undeclared'
    || !(undeclaredMemberRun.allocationBlocked?.members || []).includes('BBB')
    || undeclaredMemberRun.weights !== undefined) {
    fail(`P1252/BT-02 an undeclared member currency must hold the whole start allocation instead of silently becoming the base currency, got ${JSON.stringify({ ok: undeclaredMemberRun.ok, reason: undeclaredMemberRun.reason, blocked: undeclaredMemberRun.allocationBlocked, weights: undeclaredMemberRun.weights })}`);
  }
  // 단일 통화(선언 없음)는 종전과 같다 — 환산도, 수익 기준 변경도 없다.
  const singleRun = buildPortfolioBacktestLab(e3PriceMap(), e3Positions([50, 50]), { asOfMs: fxNow });
  if (singleRun.ok !== true || singleRun.currencyAxis?.applied !== false
    || singleRun.currencyAxis?.basis !== 'undeclared'
    || singleRun.returnCurrencyBasis !== 'single-currency' || singleRun.fxTranslation !== 'not-applicable') {
    fail(`P1247 an undeclared single-currency run must keep the existing behaviour, got ${JSON.stringify({ ok: singleRun.ok, axis: singleRun.currencyAxis, basis: singleRun.returnCurrencyBasis })}`);
  }

  // 명시 목표비중은 단위 없는 비율이므로 혼합 통화여도 환산 없이 성립한다 — 필요하지 않은 곳에서 막지 않는다.
  const explicitMixedRun = buildPortfolioBacktestLab(e3PriceMap(), mixedPositions([50, 50]), { baseCurrency: 'USD', asOfMs: fxNow });
  if (explicitMixedRun.ok !== true || explicitMixedRun.settings?.targetWeightBasis !== 'explicit-target-weight'
    || explicitMixedRun.weights?.AAA !== 0.5 || explicitMixedRun.currencyAxis?.applied !== false
    || explicitMixedRun.returnCurrencyBasis !== 'local-currency-weighted') {
    fail(`P1247 explicit target weights are unitless and must not be held for a missing leg, got ${JSON.stringify({ ok: explicitMixedRun.ok, reason: explicitMixedRun.reason, basis: explicitMixedRun.settings?.targetWeightBasis, weights: explicitMixedRun.weights, axis: explicitMixedRun.currencyAxis })}`);
  }

  // ── P1259 (QA-FX-SERIES): 기준 통화 수익률 — 월말 FX 정렬 + 두 결과의 라벨·수치 대조 ─────────
  // 같은 입력에서 현지 통화 결과와 기준 통화 결과를 함께 발행하고 라벨을 분리한다. 월말 정렬 계약:
  // 월 키의 **마지막 관측**만 쓰고(월 중간 관측 무시), 관측이 없는 달 경계는 보류한다(추정 금지).
  const fxFlat = (flat) => ({
    timestamps: e3MonthKeys.map((k) => `${k}-28T00:00:00Z`),
    adjustedCloses: e3MonthKeys.map(() => flat), backtestEligible: true, backtestPriceBasis: 'adjusted-close'
  });
  const krwFlatMap = { AAA: fxFlat(100), SPY: fxFlat(100) };
  const krwFlatPositions = [{ ticker: 'AAA', qty: 1, cost: 100, currency: 'KRW', costCurrency: 'KRW' }];
  // usdkrw: 2024-01에 1200 → 2024-02에 1320(원화 10% 절하). 2024-02 중간(14일)에 99999라는
  // 비현실 관측을 두어 월말 정렬이 그것을 쓰지 않는지 검증하고, 2024-03은 관측을 비운다.
  const fxTimestamps = e3MonthKeys.map((k, i) => (i === 2 ? null : `${k}-28T00:00:00Z`)).filter(Boolean).concat('2024-02-14T00:00:00Z');
  const fxCloses = e3MonthKeys.map((_, i) => (i === 2 ? null : 1200 + i * 120)).filter((v) => v != null).concat(99999);
  const fxOptions = {
    baseCurrency: 'USD', asOfMs: fxNow,
    fxLegs: [{ from: 'KRW', to: 'USD', rate: 1 / 1350, observedAt: '2026-09-24T00:00:00Z', source: 'test-leg' }],
    fxSeries: { usdkrw: { timestamps: fxTimestamps, closes: fxCloses } }
  };
  const fxRun = buildPortfolioBacktestLab(krwFlatMap, krwFlatPositions, fxOptions);
  const bcr = fxRun.baseCurrencyReturns || {};
  const firstMonth = (bcr.months || [])[0] || {};
  // 현지 통화 월 수익률은 평평한 가격에서 0이고, 기준 통화(USD) 결과는 환율 움직임(-9.09%)을 먹는다 —
  // 두 결과는 같은 입력에서 다른 수로 발행되어야 한다.
  const expectedKrwToUsd = (1200 / 1320) - 1;
  const month2 = (bcr.months || [])[1] || {};
  const month3 = (bcr.months || [])[2] || {};
  if (fxRun.ok !== true || fxRun.returnCurrencyBasis !== 'local-currency-weighted'
    || bcr.returnCurrencyBasis !== 'base-currency-month-end-fx' || bcr.label == null
    || bcr.returnCurrencyBasis === fxRun.returnCurrencyBasis
    || Math.abs(firstMonth.return - expectedKrwToUsd) > 1e-9
    || firstMonth.return === 0
    || (firstMonth.fxUsed || [])[0]?.value !== 1320 || (firstMonth.fxUsed || [])[0]?.observedAt !== '2024-02-28'
    || month2.return !== null || month2.held !== 'fx-month-observation-missing:2024-03'
    || month3.return !== null || month3.held !== 'fx-month-observation-missing:2024-03') {
    fail(`P1259 the base-currency series must align to month-end observations and differ from the local series, got ${JSON.stringify({ ok: fxRun.ok, local: fxRun.returnCurrencyBasis, base: bcr, first: firstMonth, m2: month2, m3: month3, expected: expectedKrwToUsd })}`);
  }
  // 월 중간 관측(99999)이 쓰였다면 첫 달 환산이 -98%대가 됐을 것이다 — 위 수치 대조가 이를 고정한다.
  // FX 시계열이 아예 없으면 기준 통화 결과를 보류하고 추정하지 않는다.
  const fxSerieslessRun = buildPortfolioBacktestLab(krwFlatMap, krwFlatPositions, {
    baseCurrency: 'USD', asOfMs: fxNow,
    fxLegs: [{ from: 'KRW', to: 'USD', rate: 1 / 1350, observedAt: '2026-09-24T00:00:00Z', source: 'test-leg' }]
  });
  if (fxSerieslessRun.baseCurrencyReturns?.status !== 'held'
    || fxSerieslessRun.baseCurrencyReturns?.reason !== 'fx-series-missing'
    || (fxSerieslessRun.baseCurrencyReturns?.months || []).length !== 0) {
    fail(`P1259 without an observed FX series the base-currency result must hold instead of estimating, got ${JSON.stringify(fxSerieslessRun.baseCurrencyReturns)}`);
  }

  // 통화 체인 reader→provider→normalize: 선언이 어느 계층에서도 지워지지 않는다.
  const readerShaped = {
    holdings: [
      { symbol: 'AAA', shares: 1, avgCost: 90, price: 110, currency: 'USD', costCurrency: 'USD', target: 150, targetWeight: 0 },
      { symbol: '005930', shares: 1, avgCost: 70000, price: 71000, currency: 'KRW', costCurrency: 'KRW' }
    ],
    holdingsKnown: true, cash: 500, cashKnown: true, baseCurrency: 'USD', cashCurrency: 'USD',
    readState: 'ready', status: 'current', updatedAt: '2026-09-23T00:00:00.000Z'
  };
  const chained = normalizePortfolio(createPortfolioProvider({ read: () => readerShaped }).readCurrent());
  if (chained.baseCurrency !== 'USD' || chained.cashCurrency !== 'USD'
    || chained.holdings[0]?.currency !== 'USD' || chained.holdings[0]?.costCurrency !== 'USD'
    || chained.holdings[0]?.target !== 150 || chained.holdings[0]?.targetWeight !== 0
    || chained.holdings[1]?.currency !== 'KRW') {
    fail(`P1181/11 P11-02 the currency chain dropped a declaration, got ${JSON.stringify({ base: chained.baseCurrency, cashCurrency: chained.cashCurrency, rows: chained.holdings.map((row) => [row.symbol, row.currency, row.costCurrency, row.target, row.targetWeight]) })}`);
  }
  // USD+KRW 선언 → 합계 보류(무환산 P&L 금지).
  const mixedSurface = derivePortfolioSurface({ state: chained, liveData: {}, vix: null });
  if (mixedSurface.currencyState !== 'mixed-without-conversion' || mixedSurface.positionValue !== null
    || mixedSurface.totalAssets !== null || mixedSurface.totalPnl !== null || mixedSurface.totalCost !== null) {
    fail(`P1181/11 P11-02 declared USD+KRW must hold every aggregate instead of summing units, got ${JSON.stringify({ currencyState: mixedSurface.currencyState, positionValue: mixedSurface.positionValue, totalAssets: mixedSurface.totalAssets, totalCost: mixedSurface.totalCost, totalPnl: mixedSurface.totalPnl })}`);
  }
  // 원가/시세 통화 불일치(단일 기준 portfolio에서도) → P&L만 보류. 대조: 일치하면 계산된다.
  const mismatchInput = {
    holdings: [{ symbol: 'AAA', shares: 1, avgCost: 90, price: 110, currency: 'USD', costCurrency: 'KRW' }],
    holdingsKnown: true, cash: 500, cashKnown: true, cashCurrency: 'USD', readState: 'ready', status: 'current'
  };
  const mismatchSurface = derivePortfolioSurface({ state: normalizePortfolio(createPortfolioProvider({ read: () => mismatchInput }).readCurrent()), liveData: {}, vix: null });
  if (mismatchSurface.costCurrencyState !== 'cost-price-mismatch-held' || mismatchSurface.totalCost !== null || mismatchSurface.totalPnl !== null) {
    fail(`P1181/11 P11-02 a KRW cost against a USD price must hold the P&L, got ${JSON.stringify({ costCurrencyState: mismatchSurface.costCurrencyState, totalCost: mismatchSurface.totalCost, totalPnl: mismatchSurface.totalPnl })}`);
  }
  const alignedInput = { ...mismatchInput, holdings: [{ ...mismatchInput.holdings[0], costCurrency: 'USD' }] };
  const alignedSurface = derivePortfolioSurface({ state: normalizePortfolio(createPortfolioProvider({ read: () => alignedInput }).readCurrent()), liveData: {}, vix: null });
  if (alignedSurface.costCurrencyState !== 'cost-declared' || alignedSurface.totalCost !== 90 || alignedSurface.totalPnl !== 20) {
    fail(`P1181/11 P11-02 an aligned cost basis must still compute (positive control), got ${JSON.stringify({ costCurrencyState: alignedSurface.costCurrencyState, totalCost: alignedSurface.totalCost, totalPnl: alignedSurface.totalPnl })}`);
  }

  // 11 P11-01 durable ack — 소스 계약: 완료 알림은 persist 결과 뒤에만 온다.
  const workspaceSource = workspaceWithPanels();
  if (!/return persist\.then\(/.test(workspaceSource)) fail('P1181/11 P11-01 savePortfolioData must return the durable acknowledgement');
  if (!/async function addPortfolioPosition\(/.test(workspaceSource)) fail('P1181/11 P11-01 the add path must await the acknowledgement');
  if (!/showToast\(saved\.ok|if \(saved\.ok\)/.test(workspaceSource) || !/영구 저장 실패/.test(workspaceSource)) {
    fail('P1181/11 P11-01 the completion toast must be gated on the save result with an explicit failure message');
  }

  // ── E3/P1187 — 통화 writer, import/전체삭제 ack ────────────────────────────────
  // 통화를 선언할 writer가 없으면 선언은 import로만 들어오고(11 P11-02), 통째 교체하는 수정 경로는
  // 그 선언을 지우며, 반환을 버리는 경로는 persist 거부에도 완료를 말한다(P11-01의 미커버 경로).
  const indexSource = readFileSync(path.join(root, 'index.html'), 'utf8');
  if (!/id="pf-add-cost-currency"/.test(indexSource)) {
    fail('P1187/11 P11-02 the portfolio form must expose a cost-currency declaration input');
  }
  if (!/pf-add-cost-currency/.test(workspaceSource) || !/costCurrency, addedAt/.test(workspaceSource)) {
    fail('P1187/11 P11-02 the add path must persist the declared cost currency');
  }
  if (!/\.\.\.positions\[existing\]/.test(workspaceSource)) {
    fail('P1187 the update path must preserve non-form fields instead of replacing the position object');
  }
  // The import path now restores a full backup bundle; the positions write is `c.positions`.
  if (!/await savePortfolioData\((?:data|c\.positions)(?:, \{ replace: true \})?\)/.test(workspaceSource) || !/가져오기가 확정되지 않았습니다/.test(workspaceSource)) {
    fail('P1187/11 P11-01 the import path must gate completion on the durable acknowledgement');
  }
  if (!/await savePortfolioData\(\[\](?:, \{ replace: true \})?\)/.test(workspaceSource) || !/전체 삭제가 확정되지 않았습니다/.test(workspaceSource)) {
    fail('P1187/11 P11-01 clear-all must gate confirmation on the durable acknowledgement');
  }
}
// ── E4/P1182 — 22:PFR01 시작 배분 종점 불변, 22:PFR05 표본·꼬리 인증 보류 ·
//               22:PFR02/03/09 범위·현금·RF 선언, 22:PFR10 구성 스냅샷, 계좌 원장 보류 ─────────
// 미래 종점 가격이 과거(시작) 배분을 움직이면 안 되고, 선언 없는 RF·분모·꼬리 표본은 인증되지
// 않는다. 원장 없는 account TWR/MWR는 보류가 정답이다 — 없는 것을 있는 척 만들지 않는다.
{
  const { buildPortfolioBacktestLab } = await load('src/domain/portfolio/backtest.js');
  const { createCompositionSnapshot, deriveRiskEstimate, assessAccountPerformance } = await load('src/domain/portfolio/risk.js');

  const e4MonthKeys = Array.from({ length: 15 }, (_, i) => `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`);
  const e4Series = (fn) => ({
    timestamps: e4MonthKeys.map((key) => `${key}-28T00:00:00Z`),
    adjustedCloses: e4MonthKeys.map((_, index) => fn(index)),
    backtestEligible: true, backtestPriceBasis: 'adjusted-close'
  });
  const e4PriceMap = ({ terminalA = null } = {}) => {
    const map = { AAA: e4Series((i) => 100 + i * 10), BBB: e4Series((i) => 100 - i), SPY: e4Series(() => 100) };
    if (terminalA != null) map.AAA.adjustedCloses[map.AAA.adjustedCloses.length - 1] = terminalA;
    return map;
  };
  const e4Positions = [{ ticker: 'AAA', qty: 1, cost: 100 }, { ticker: 'BBB', qty: 1, cost: 100 }];

  // 22:PFR01 — 무게치 미입력 폴백의 시작 배분은 미래 종점 가격에 불변해야 한다.
  // 시작 가격이 같으므로(100/100) 50/50이어야 하고, 종점 가격을 바꿔도 배분·잔액이 그대로여야 한다.
  const startBase = buildPortfolioBacktestLab(e4PriceMap(), e4Positions, {});
  const startMoved = buildPortfolioBacktestLab(e4PriceMap({ terminalA: 99999 }), e4Positions, {});
  if (startBase.ok !== true || startBase.settings?.targetWeightBasis !== 'start-date-adjusted-close-market-value'
    || startBase.weights?.AAA !== 0.5 || startBase.weights?.BBB !== 0.5
    || JSON.stringify(startBase.weights) !== JSON.stringify(startMoved.weights)
    || startBase.performance?.startBalance !== startMoved.performance?.startBalance) {
    fail(`P1182/22:PFR01 the start allocation must derive from the first month and stay invariant to the terminal price, got ${JSON.stringify({ ok: startBase.ok, basis: startBase.settings?.targetWeightBasis, baseWeights: startBase.weights, movedWeights: startMoved.weights, baseStart: startBase.performance?.startBalance, movedStart: startMoved.performance?.startBalance })}`);
  }

  // 22:PFR05 — 13수익률(14개월)·꼬리 1개의 5% VaR/CVaR는 인증될 수 없다.
  // 표본·꼬리 수를 결과에 노출하고 certification을 held로 고정한다.
  const tailPrices = [100, 80];
  for (let i = 1; i < 13; i += 1) tailPrices.push(80 * Math.pow(1.01, i));
  const tailKeys = Array.from({ length: 14 }, (_, i) => `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`);
  const tailTimestamps = tailKeys.map((key) => `${key}-28T00:00:00Z`);
  const tailRun = buildPortfolioBacktestLab({
    AAA: { timestamps: tailTimestamps, adjustedCloses: tailPrices, backtestEligible: true, backtestPriceBasis: 'adjusted-close' },
    SPY: { timestamps: tailTimestamps, adjustedCloses: tailTimestamps.map(() => 100), backtestEligible: true, backtestPriceBasis: 'adjusted-close' }
  }, [{ ticker: 'AAA', qty: 1, cost: 100, targetWeight: 100 }], {});
  const vc = tailRun.performance?.varCertification;
  if (tailRun.ok !== true || !vc || vc.sampleN !== 13 || vc.tailN !== 1 || vc.certification !== 'held'
    || Math.abs((tailRun.performance?.historicalVar5 ?? 1) - 0.074) > 1e-9
    || Math.abs((tailRun.performance?.conditionalVar5 ?? 1) - 0.2) > 1e-9) {
    fail(`P1182/22:PFR05 a 13-return/1-tail sample must publish its facts and HOLD certification, got ${JSON.stringify({ ok: tailRun.ok, vc, var5: tailRun.performance?.historicalVar5, cvar5: tailRun.performance?.conditionalVar5 })}`);
  }

  // 22:PFR02/PFR09 — cash 50 / equity 50, equity -10%, cash 0%(명시) → 계좌 전체 -5%, 주식 부분 -10%.
  // 같은 수치가 두 scope 제목으로 나뉘고, RF 없이는 estimate가 보류를 선언한다.
  const scopeSnapshot = createCompositionSnapshot({
    members: [{ ticker: 'AAA', qty: 1, price: 50, priceObservedAt: '2026-09-23T00:00:00.000Z', priceSource: 'fixture' }],
    cash: { amount: 50, currency: 'USD' },
    asOf: '2026-09-23T00:00:00.000Z',
    weightBasis: 'whole_account',
    baseCurrency: 'USD'
  });
  const scopeInput = {
    snapshot: scopeSnapshot,
    returnsMap: { AAA: [-0.10] },
    cashReturn: { mode: 'explicit_assumption', annualRate: 0 },
    rfAnnual: null,
    exposureHistoryMode: 'current_composition_retrospective',
    rebalancePolicy: 'daily',
    sampleDates: ['2026-09-22']
  };
  const scopeEstimate = deriveRiskEstimate(scopeInput);
  if (scopeSnapshot.status !== 'ready' || scopeSnapshot.members[0]?.resolvedWeight !== 0.5 || scopeSnapshot.cashWeight !== 0.5
    || scopeEstimate.status !== 'ready'
    || Math.abs((scopeEstimate.wholeAccountReturns?.[0] ?? 1) + 0.05) > 1e-12
    || Math.abs((scopeEstimate.investedSleeveReturns?.[0] ?? 1) + 0.10) > 1e-12
    || scopeEstimate.publishedScope !== 'whole_account'
    || scopeEstimate.rf?.status !== 'not-supplied'
    || scopeEstimate.exposureHistoryMode !== 'current_composition_retrospective'
    // `rebalancePolicy`는 **적용된** 값이다 — 회고 경로는 정책을 소비하지 않으므로 null이고,
    // 선언은 `rebalancePolicyDeclared`로 따로 발행된다(소비되지 않는 선언이 정체성을 바꾸지 않는다).
    || scopeEstimate.rebalancePolicy !== null || scopeEstimate.rebalancePolicyDeclared !== 'daily'
    || scopeEstimate.rebalancePolicyApplied !== false) {
    fail(`P1182/22:PFR02/PFR09 whole-account -5% and invested-sleeve -10% must publish as distinct declared scopes, got ${JSON.stringify({ snapStatus: scopeSnapshot.status, snapWeight: scopeSnapshot.members[0]?.resolvedWeight, cashWeight: scopeSnapshot.cashWeight, est: { status: scopeEstimate.status, whole: scopeEstimate.wholeAccountReturns, sleeve: scopeEstimate.investedSleeveReturns, scope: scopeEstimate.publishedScope, rf: scopeEstimate.rf, mode: scopeEstimate.exposureHistoryMode, rebalance: scopeEstimate.rebalancePolicy } })}`);
  }
  // 같은 입력 → 같은 estimateId (replay). RF만 바꿔도 계산 입력이 갈라진다(양성 대조).
  const scopeReplay = deriveRiskEstimate(scopeInput);
  const scopeWithRf = deriveRiskEstimate({ ...scopeInput, rfAnnual: 0.03 });
  if (scopeReplay.estimateId !== scopeEstimate.estimateId || scopeWithRf.estimateId === scopeEstimate.estimateId) {
    fail(`P1182/22:PFR09 estimate identity must replay on identical inputs and split on a changed RF input, got ${JSON.stringify({ base: scopeEstimate.estimateId, replay: scopeReplay.estimateId, withRf: scopeWithRf.estimateId })}`);
  }
  // 현금 통화 미선언 → 계좌 전체 보류, 주식 부분만 게시(무언 축소 금지).
  const sleeveSnapshot = createCompositionSnapshot({
    members: [{ ticker: 'AAA', qty: 1, price: 50 }],
    cash: { amount: 50, currency: null },
    asOf: '2026-09-23T00:00:00.000Z',
    weightBasis: 'invested_sleeve',
    baseCurrency: null
  });
  const heldEstimate = deriveRiskEstimate({ ...scopeInput, snapshot: sleeveSnapshot, cashReturn: { mode: 'unresolved' } });
  if (sleeveSnapshot.status !== 'limited' || !sleeveSnapshot.issues.includes('cash-currency-unverified')
    || heldEstimate.publishedScope !== 'invested_sleeve'
    || heldEstimate.wholeAccountReturns !== null
    || heldEstimate.wholeAccountHold !== 'cash-declaration-unresolved'
    || Math.abs((heldEstimate.investedSleeveReturns?.[0] ?? 1) + 0.10) > 1e-12) {
    fail(`P1182/22:PFR02 undeclared cash must hold the whole-account view instead of vanishing into a sleeve denominator, got ${JSON.stringify({ snapStatus: sleeveSnapshot.status, issues: sleeveSnapshot.issues, scope: heldEstimate.publishedScope, whole: heldEstimate.wholeAccountReturns, hold: heldEstimate.wholeAccountHold, sleeve: heldEstimate.investedSleeveReturns })}`);
  }
  // actual_account_history는 보유 이력이 없다면 차단 — 현재 수량을 과거로 복사하지 않는다.
  const actualBlocked = deriveRiskEstimate({ ...scopeInput, exposureHistoryMode: 'actual_account_history' });
  if (actualBlocked.status !== 'blocked' || actualBlocked.code !== 'account-history-unavailable') {
    fail(`P1182/22:PFR09 an actual-account-history claim without holdings history must block, got ${JSON.stringify(actualBlocked)}`);
  }

  // 22:PFR10 — 구성 스냅샷은 입력에서 파생된 ID로 재현되고, 멤버 가격이 없으면 비중 없이 차단된다.
  const snapshotInput = {
    members: [{ ticker: 'AAA', qty: 2, price: 50, priceObservedAt: '2026-09-23T00:00:00.000Z', priceSource: 'fixture' }],
    cash: { amount: 0, currency: null },
    asOf: '2026-09-23T00:00:00.000Z',
    weightBasis: 'whole_account',
    baseCurrency: null
  };
  const snapA = createCompositionSnapshot(snapshotInput);
  const snapReplay = createCompositionSnapshot(snapshotInput);
  const snapPriceMoved = createCompositionSnapshot({
    ...snapshotInput,
    members: [{ ...snapshotInput.members[0], price: 51 }]
  });
  const snapBlocked = createCompositionSnapshot({
    ...snapshotInput,
    members: [{ ...snapshotInput.members[0], price: null }]
  });
  if (snapA.status !== 'ready' || snapA.compositionSnapshotId !== snapReplay.compositionSnapshotId
    || snapPriceMoved.compositionSnapshotId === snapA.compositionSnapshotId
    || snapA.members[0]?.resolvedWeight !== 1
    || snapBlocked.status !== 'blocked' || snapBlocked.blocked?.code !== 'member-price-missing'
    || snapBlocked.members[0]?.resolvedWeight !== undefined) {
    fail(`P1182/22:PFR10 the composition snapshot must replay on identical inputs, split on a price move, and block without a member price, got ${JSON.stringify({ a: snapA.compositionSnapshotId, replay: snapReplay.compositionSnapshotId, moved: snapPriceMoved.compositionSnapshotId, blocked: snapBlocked })}`);
  }

  // 계좌 성과 — 원장 없이 TWR/MWR를 만들지 않는다.
  const noLedger = assessAccountPerformance({ ledger: null });
  const emptyLedger = assessAccountPerformance({ ledger: { transactions: [] } });
  if (noLedger.status !== 'blocked' || noLedger.code !== 'ledger-not-available' || noLedger.twr !== null || noLedger.mwr !== null
    || emptyLedger.status !== 'blocked' || emptyLedger.code !== 'ledger-not-available') {
    fail(`P1182/account-performance without a ledger must hold TWR/MWR, got ${JSON.stringify({ noLedger, emptyLedger })}`);
  }
  { // An account that declared its coverage and had no external flow is computed from its valuations (100 → 110 = +10%).
    const coverage = Object.fromEntries(['trades', 'deposits-withdrawals', 'dividends-splits', 'fees-taxes', 'fx', 'valuation-cuts'].map((id) => [id, true]));
    const base = { currency: 'USD', dayCount: 'actual-365', flowTiming: 'end-of-period', transactions: [], valuations: [{ date: '2026-01-02', amount: 100 }, { date: '2026-07-02', amount: 110 }] };
    const noFlow = assessAccountPerformance({ ledger: { ...base, coverage } });
    const undeclared = assessAccountPerformance({ ledger: { ...base, coverage: {} } });
    if (noFlow.status === 'blocked' || Math.abs(noFlow.twr - 0.1) > 1e-9 || undeclared.code !== 'account-input-incomplete') fail(`v60.70 a declared ledger with no external flow computes from its valuations; an undeclared one names the missing coverage: ${JSON.stringify({ noFlow, undeclared })}`);
  }

  // 소스 계약 — 패널의 선언·표시가 코드에 실제로 존재한다.
  // 위험 입력 조립(스냅샷·returnsMap·estimate 호출)이 src/ui/panels/portfolio-risk-input.js로
  // 분해됐다 — 계약은 코드의 새 소유자를 따라간다: 선언 기본값·추정 호출은 모듈, lineage 문구는 셸.
  const e4WorkspaceSource = workspaceWithPanels();
  const e4RiskInputSource = readFileSync(path.join(root, 'src/ui/panels/portfolio-risk-input.js'), 'utf8');
  if (/0\.043/.test(e4WorkspaceSource)) fail('P1182/22:PFR03 the risk panel must not carry a hidden fixed RF assumption (0.043) any more');
  if (!/무위험 수익률을 넣으면 계산합니다/.test(e4WorkspaceSource)) fail('P1182/22:PFR03 the panel must publish the withheld-RF state instead of a bare dash');
  if (!/current_composition_retrospective/.test(e4RiskInputSource) || !/legacy-risk-path/.test(e4WorkspaceSource)) {
    fail('P1182/22:PFR09 the panel must declare its exposure path and legacy-risk-path lineage');
  }
  if (!/createCompositionSnapshot/.test(e4RiskInputSource) || !/deriveRiskEstimate/.test(e4RiskInputSource) || !/_pfAssembleRiskEstimateInput/.test(e4WorkspaceSource)) {
    fail('P1182/22:PFR10 the panel must read weights through the frozen composition snapshot');
  }
  const e4HtmlSource = readFileSync(path.join(root, 'index.html'), 'utf8');
  // The chart is native (portfolio-value-trend.js) on adjusted closes at six fixed windows — no raw close, no
  // interpolation — and discloses the held-fixed composition and the basis under the line.
  const e4TrendSource = readFileSync(path.join(root, 'src/ui/components/portfolio-value-trend.js'), 'utf8');
  if (!/지금 비중을 그대로 들고 있었다고 본 값이라 계좌 수익률과 다릅니다/.test(e4TrendSource) || !/수정 종가\(배당 포함\)/.test(e4TrendSource)) {
    fail('P1182/22:PFR04 v59.70 the benchmark chart must disclose the retrospective (held-fixed) basis and its adjusted-close basis');
  }
  if (!/TWR\/MWR/.test(e4HtmlSource) || !/원장/.test(e4HtmlSource)) {
    fail('P1182/account-performance the risk surface must state the ledger hold before any computation runs');
  }
  if (/id="pf-sharpe-val"|id="pf-mdd-val"|id="pf-drift-val"|id="pf-analysis-dashboard"/.test(e4HtmlSource)) { // text-pin-ok: retirement absence
    fail('P1182/22 v57.77 the writerless Sharpe/MDD/drift example cards must stay retired');
  }
}
// ── E3/E4/P1188 — 11 P11-02 계좌·현금 통화·수익률 선언 writer, 22 계좌 성과 TWR/MWR ·
//                  전략 경로(fixed_target_weight_strategy) ───────────────────────────────
// 통화·수익률은 입력이지 추정값이 아니다(빈 선언→보류). 계좌 성과는 원장·규약·평가액이 모두
// 선언될 때만 계산하고(무언 0 금지), 목표 비중 유지 전략 경로는 목표비중·리밸런싱 정책을 요구한다.
{
  const { createCompositionSnapshot, deriveRiskEstimate, assessAccountPerformance } = await load('src/domain/portfolio/risk.js');
  const { readPortfolioAssumptions, normalizeCurrencyCode, normalizeAnnualRate, PORTFOLIO_ASSUMPTION_KEYS } = await load('src/data/portfolio-assumptions.js');

  // 선언 정규화 — 부재·무효는 null이고 0으로 승격되지 않는다.
  if (normalizeCurrencyCode('usd') !== 'USD' || normalizeCurrencyCode('US') !== null || normalizeCurrencyCode('') !== null
    || normalizeAnnualRate('4') !== 0.04 || normalizeAnnualRate('') !== null || normalizeAnnualRate('abc') !== null
    || normalizeAnnualRate('200') !== null) {
    fail(`P1188/11 P11-02 currency/rate declarations must normalize or stay absent, got ${JSON.stringify({ ccy: normalizeCurrencyCode('usd'), short: normalizeCurrencyCode('US'), rate: normalizeAnnualRate('4'), bad: normalizeAnnualRate('abc'), outOfRange: normalizeAnnualRate('200') })}`);
  }
  const declaredAssumptions = readPortfolioAssumptions({ getItem: (key) => ({ [PORTFOLIO_ASSUMPTION_KEYS.baseCurrency]: 'usd', [PORTFOLIO_ASSUMPTION_KEYS.cashCurrency]: 'KRW', [PORTFOLIO_ASSUMPTION_KEYS.cashReturn]: '4', [PORTFOLIO_ASSUMPTION_KEYS.riskFreeRate]: '3' })[key] });
  if (declaredAssumptions.baseCurrency !== 'USD' || declaredAssumptions.cashCurrency !== 'KRW'
    || declaredAssumptions.cashReturn !== 0.04 || declaredAssumptions.riskFreeRate !== 0.03) {
    fail(`P1188/11 P11-02 the reader must surface every declared assumption, got ${JSON.stringify(declaredAssumptions)}`);
  }
  const undeclaredAssumptions = readPortfolioAssumptions({ getItem: () => null });
  if (undeclaredAssumptions.baseCurrency !== null || undeclaredAssumptions.cashCurrency !== null
    || undeclaredAssumptions.cashReturn !== null || undeclaredAssumptions.riskFreeRate !== null) {
    fail(`P1188/11 P11-02 an empty storage must read as undeclared, never inferred, got ${JSON.stringify(undeclaredAssumptions)}`);
  }

  // 전략 경로 — 고정 목표비중. daily 리밸런싱은 매 bar 목표비중을 적용한다(+5% = 0.5·10%).
  const strategySnapshot = createCompositionSnapshot({
    members: [{ ticker: 'AAA', qty: 1, price: 100, priceObservedAt: '2026-09-24T00:00:00.000Z', priceSource: 'fixture' },
      { ticker: 'BBB', qty: 1, price: 100, priceObservedAt: '2026-09-24T00:00:00.000Z', priceSource: 'fixture' }],
    cash: { amount: 0, currency: null }, asOf: '2026-09-24T00:00:00.000Z', weightBasis: 'whole_account', baseCurrency: null
  });
  const strategyInput = {
    snapshot: strategySnapshot, targetWeights: { AAA: 0.5, BBB: 0.5 },
    exposureHistoryMode: 'fixed_target_weight_strategy', rebalancePolicy: 'daily',
    sampleDates: ['2026-09-01', '2026-09-02'], rfAnnual: null
  };
  const strategyDaily = deriveRiskEstimate({ ...strategyInput, returnsMap: { AAA: [0.10, 0.10], BBB: [0, 0] } });
  if (strategyDaily.status !== 'ready' || Math.abs(strategyDaily.investedSleeveReturns[0] - 0.05) > 1e-12
    || Math.abs(strategyDaily.investedSleeveReturns[1] - 0.05) > 1e-12
    || strategyDaily.publishedScope !== 'invested_sleeve'
    || strategyDaily.wholeAccountReturns !== null || strategyDaily.wholeAccountHold !== 'strategy-account-scope-not-declared'
    || strategyDaily.pathLineage !== 'fixed-target-weight-strategy' || strategyDaily.strategy?.targetWeights?.AAA !== 0.5) {
    fail(`P1188/fixed-target-weight-strategy a daily-rebalanced 50/50 of +10%/+0% must publish a +5% sleeve and hold the account scope, got ${JSON.stringify({ status: strategyDaily.status, sleeve: strategyDaily.investedSleeveReturns, scope: strategyDaily.publishedScope, hold: strategyDaily.wholeAccountHold, lineage: strategyDaily.pathLineage })}`);
  }
  // buy-and-hold는 가중치가 표류한다 — AAA가 2배가 되면 둘째 bar의 AAA 기여가 2/3이 된다(양성 대조).
  const strategyHold = deriveRiskEstimate({ ...strategyInput, rebalancePolicy: 'buy-and-hold', returnsMap: { AAA: [1.0, 0], BBB: [0, 0] } });
  if (strategyHold.status !== 'ready' || Math.abs(strategyHold.investedSleeveReturns[0] - 0.5) > 1e-12 || Math.abs(strategyHold.investedSleeveReturns[1]) > 1e-12) {
    fail(`P1188/fixed-target-weight-strategy buy-and-hold must drift the weights, got ${JSON.stringify(strategyHold.investedSleeveReturns)}`);
  }
  // 부분 목표비중은 이제 **현금 몫**이다(합 100% 미만 = 계좌 범위 선언). 무효는 초과 배분이다.
  const strategyPartialSum = deriveRiskEstimate({ ...strategyInput, targetWeights: { AAA: 0.5, BBB: 0.4 }, returnsMap: { AAA: [0.1, 0.1], BBB: [0, 0] } });
  const strategyOverSum = deriveRiskEstimate({ ...strategyInput, targetWeights: { AAA: 0.7, BBB: 0.5 }, returnsMap: { AAA: [0.1, 0.1], BBB: [0, 0] } });
  const strategyNoWindow = deriveRiskEstimate({ ...strategyInput, rebalancePolicy: 'monthly', sampleDates: undefined, returnsMap: { AAA: [0.1], BBB: [0] } });
  if (strategyPartialSum.status !== 'ready' || Math.abs(strategyPartialSum.strategy.cashWeight - 0.1) > 1e-9
    || strategyOverSum.status !== 'blocked' || strategyOverSum.code !== 'strategy-target-weights-invalid'
    || strategyNoWindow.status !== 'blocked' || strategyNoWindow.code !== 'strategy-rebalance-window-required') {
    fail(`P1188/P1200 a sub-100% target must read as a cash remainder, an over-allocation must block, and an unbounded periodic rebalance must block, got ${JSON.stringify({ partial: { status: strategyPartialSum.status, cash: strategyPartialSum.strategy && strategyPartialSum.strategy.cashWeight }, over: strategyOverSum.code, noWindow: strategyNoWindow.code })}`);
  }

  // 계좌 성과 — 원장·규약·평가액이 모두 선언될 때만 TWR/MWR를 계산한다.
  const ledgerCoverage = ['trades', 'deposits-withdrawals', 'dividends-splits', 'fees-taxes', 'fx', 'valuation-cuts']
    .reduce((acc, name) => ({ ...acc, [name]: true }), {});
  const ledgerBase = { currency: 'USD', dayCount: 'actual-365', flowTiming: 'end-of-period', coverage: ledgerCoverage };
  const flatPerf = assessAccountPerformance({ ledger: { ...ledgerBase, transactions: [{ date: '2026-03-01', kind: 'trade', amount: 0 }], valuations: [{ date: '2026-01-01', amount: 100 }, { date: '2026-07-01', amount: 110 }, { date: '2027-01-01', amount: 121 }] } });
  if (flatPerf.status !== 'ready' || Math.abs(flatPerf.twr - 0.21) > 1e-9 || Math.abs(flatPerf.mwr - 0.21) > 1e-9
    || flatPerf.currency !== 'USD' || flatPerf.flowTiming !== 'end-of-period' || flatPerf.periods.length !== 2
    || flatPerf.conventions?.returnBasis !== 'time-weighted-subperiod-chain') {
    fail(`P1188/account-performance a two-period 100→110→121 ledger with no flows must publish TWR=MWR=0.21, got ${JSON.stringify({ status: flatPerf.status, twr: flatPerf.twr, mwr: flatPerf.mwr, periods: flatPerf.periods?.length, conventions: flatPerf.conventions })}`);
  }
  // 흐름 시점 규약이 TWR을 바꾼다: 같은 원장에서 end-of-period 0.10 vs start-of-period 1/15.
  const flowLedger = { ...ledgerBase, transactions: [{ date: '2026-06-30', kind: 'deposit', amount: 50 }], valuations: [{ date: '2026-01-01', amount: 100 }, { date: '2027-01-01', amount: 160 }] };
  const flowEnd = assessAccountPerformance({ ledger: flowLedger });
  const flowStart = assessAccountPerformance({ ledger: { ...flowLedger, flowTiming: 'start-of-period' } });
  if (flowEnd.status !== 'ready' || Math.abs(flowEnd.twr - 0.10) > 1e-9 || flowEnd.mwr == null
    || flowStart.status !== 'ready' || Math.abs(flowStart.twr - 1 / 15) > 1e-9
    || Math.abs(flowEnd.twr - flowStart.twr) < 1e-6) {
    fail(`P1188/account-performance the declared flow timing must change the TWR (deposit at a boundary), got ${JSON.stringify({ end: flowEnd.twr, start: flowStart.twr, mwr: flowEnd.mwr })}`);
  }
  // Codex audit F04: MWR uses the TWR cash-flow window — a first-day deposit under start-of-period and a last-day
  // deposit under end-of-period both read TWR = MWR = 10% (it was TWR 10% / MWR 120%).
  {
    const oneYear = (flowTiming, date, from, to) => assessAccountPerformance({ ledger: { ...ledgerBase, flowTiming, transactions: [{ date, kind: 'deposit', amount: 100 }], valuations: [{ date: '2025-01-01', amount: from }, { date: '2026-01-01', amount: to }] } });
    const firstDay = oneYear('start-of-period', '2025-01-01', 100, 220);
    const lastDay = oneYear('end-of-period', '2026-01-01', 100, 210);
    if (![firstDay, lastDay].every((r) => r.status === 'ready' && Math.abs(r.twr - 0.10) < 1e-9 && Math.abs(r.mwr - 0.10) < 1e-6)) {
      fail(`v57.83 account-performance boundary flows must give TWR = MWR, got ${JSON.stringify([firstDay, lastDay].map((r) => ({ twr: r.twr, mwr: r.mwr })))}`);
    }
  }
  // 각 미선언 입력은 자기 사유로 보류한다 — 계산 불가를 0으로 만들지 않는다.
  const holds = [
    ['account-input-incomplete', { ...ledgerBase, coverage: {}, valuations: [{ date: '2026-01-01', amount: 100 }, { date: '2026-07-01', amount: 110 }] }],
    ['account-convention-required', { ...ledgerBase, currency: null, valuations: [{ date: '2026-01-01', amount: 100 }, { date: '2026-07-01', amount: 110 }] }],
    ['account-valuation-marks-required', { ...ledgerBase, valuations: [{ date: '2026-01-01', amount: 100 }] }],
    ['account-valuation-marks-unordered', { ...ledgerBase, valuations: [{ date: '2026-07-01', amount: 110 }, { date: '2026-01-01', amount: 100 }] }],
    ['account-ledger-kind-unrecognized', { ...ledgerBase, transactions: [{ date: '2026-03-01', kind: 'mystery', amount: 1 }], valuations: [{ date: '2026-01-01', amount: 100 }, { date: '2026-07-01', amount: 110 }] }]
  ];
  holds.forEach(([code, ledger]) => {
    const held = assessAccountPerformance({ ledger: { transactions: [{ date: '2026-03-01', kind: 'trade', amount: 0 }], ...ledger } });
    if (held.status !== 'blocked' || held.code !== code || held.twr !== null || held.mwr !== null) {
      fail(`P1188/account-performance a declared-missing account input must hold with its own reason, expected ${code}, got ${JSON.stringify({ status: held.status, code: held.code, twr: held.twr, mwr: held.mwr })}`);
    }
  });

  // 소스 계약 — writer/reader 두 끝이 실제로 존재하고 같은 키를 쓴다.
  const p1188Index = readFileSync(path.join(root, 'index.html'), 'utf8');
  // The cash-currency field is retired — each cash balance carries its own currency (src/data/portfolio-cash.js).
  if (p1188Index.includes('id="pf-cash-currency-input"')) fail('v57.81 the retired cash-currency declaration field came back'); // text-pin-ok: retirement absence
  ['pf-base-currency-input', 'pf-cash-return-input', 'pf-rf-input'].forEach((id) => {
    if (!p1188Index.includes(`id="${id}"`) || !/data-on-change="_aioSavePortfolioAssumption"/.test(p1188Index)) {
      fail(`P1188/11 P11-02 the risk surface must expose the ${id} declaration input`);
    }
  });
  const p1188Workspace = workspaceWithPanels();
  if (!/function savePortfolioAssumption\(/.test(p1188Workspace) || !/readPortfolioAssumptionDeclarations\(\)/.test(p1188Workspace)) {
    fail('P1188/11 P11-02 the classic shell must own the assumption writer and read its own declarations');
  }
  // 위험 입력 조립이 네이티브 모듈로 분해됐다 — 선언 전달 계약은 모듈이, 셸은 브리지 배선이 소유한다.
  const p1188RiskInput = readFileSync(path.join(root, 'src/ui/panels/portfolio-risk-input.js'), 'utf8');
  if (!/cash: \{ amount: cashAmount, currency: cashCurrency \}/.test(p1188RiskInput) // Cash converted into the base, or unresolved
    || !/const baseCurrency = String\(decl0\.baseCurrency \|\| ''\)/.test(p1188RiskInput) // Declared base wins, then the single shared price currency
    || !/cashReturn: decl\.cashReturn != null/.test(p1188RiskInput)
    || !/rfAnnual: decl\.riskFreeRate/.test(p1188RiskInput)) {
    fail('P1188/11 P11-02 the risk path must pass the declared currency/return/RF instead of nulls');
  }
  if (!/cashValue: cashValue/.test(p1188Workspace) || !/declarations: declarations/.test(p1188Workspace)) {
    fail('P1188/11 P11-02 the shell must hand its declarations to the assembled risk input');
  }
  const p1188Bootstrap = readFileSync(path.join(root, 'src/app/compatibility-globals.js'), 'utf8');
  if (!/window\._pfPortfolioAssumptions = \{ keys: PORTFOLIO_ASSUMPTION_KEYS/.test(p1188Bootstrap)) {
    fail('P1188/11 P11-02 bootstrap must expose the shared assumption keys/normalizers to the writer');
  }
  const p1188Readers = readFileSync(path.join(root, 'src/data/runtime-readers.js'), 'utf8');
  if (!/readPortfolioAssumptions\(root\?\.localStorage\)/.test(p1188Readers)) {
    fail('P1188/11 P11-02 runtime-readers must read the declared account/cash currency');
  }
}
// ── E4/P1190 — 22:PFR05 표본 안정성 bootstrap·민감도 검증 ───────────────────────────────
// 인증은 표본이 안정적이고 추정량 선택에 둔감할 때만 준다. 부트스트랩은 표본에서 시드를
// 파생해 재현되고(시계·난수 없음), 민감도는 같은 표본에 다른 규칙을 적용한 편차를 잰다.
// 임계값은 결과와 함께 선언되며, 조이면 같은 표본이 다시 보류된다(양성 대조).
{
  const { deriveVarStability, buildPortfolioBacktestLab } = await load('src/domain/portfolio/backtest.js');
  const stableSample = Array.from({ length: 120 }, (_, i) => 0.008 + Math.sin(i / 7) * 0.02 + ((i * 37) % 11 - 5) / 500);
  stableSample[40] = -0.12;
  stableSample[41] = -0.08;
  // A time-ordered sample must declare (or be verified for) its order before the `recent-half`
  // variant is computed, so the fixture declares the chronological contract it is built with.
  const certified = deriveVarStability({ returns: stableSample, iterations: 400, order: 'chronological' });
  const certifiedReplay = deriveVarStability({ returns: stableSample, iterations: 400, order: 'chronological' });
  if (certified.status !== 'ready' || certified.certification !== 'certified' || certified.certificationReasons.length !== 0
    || certified.sampleN !== 120 || !(certified.tailN >= 3)
    || certified.bootstrap?.seed !== 'sample-derived-fnv1a' || certified.bootstrap.iterations !== 400
    || certified.bootstrap.band?.p05 == null || !(certified.bootstrap.band.p05 <= certified.bootstrap.band.median && certified.bootstrap.band.median <= certified.bootstrap.band.p95)
    || !(certified.bootstrap.relativeBand <= certified.thresholds.maxRelativeBand)
    || !(certified.sensitivity.relativeSensitivity <= certified.thresholds.maxRelativeSensitivity)
    || JSON.stringify(certified.bootstrap.band) !== JSON.stringify(certifiedReplay.bootstrap.band)
    || certified.sensitivity.variants.length !== 3
    || certified.sensitivity.recentHalfOrder !== 'declared'
    || !certified.sensitivity.variants.some((variant) => variant.id === 'leave-one-worst-out')
    || !certified.sensitivity.variants.some((variant) => variant.id === 'recent-half')
    || !certified.sensitivity.variants.some((variant) => variant.id === 'nearest-rank')) {
    fail(`P1190/22:PFR05 a stable 120-observation sample must certify with a replayed bootstrap band and three sensitivity variants, got ${JSON.stringify({ status: certified.status, cert: certified.certification, band: certified.bootstrap?.band, relBand: certified.bootstrap?.relativeBand, sens: certified.sensitivity, reasons: certified.certificationReasons })}`);
  }
  // The `recent-half` variant must not run on an unverified sample order. An undeclared order
  // withholds the variant and holds certification; dated observations upgrade it to `verified`, and a
  // non-monotonic sample is `violated`.
  const undeclaredOrder = deriveVarStability({ returns: stableSample, iterations: 400 });
  if (undeclaredOrder.sensitivity.recentHalfOrder !== 'undeclared'
    || undeclaredOrder.sensitivity.variants.some((variant) => variant.id === 'recent-half')
    || undeclaredOrder.certification !== 'held'
    || !undeclaredOrder.certificationReasons.includes('recent-half-order-undeclared')) {
    fail(`P1243 var-order: an undeclared sample order must withhold the recent-half variant, got ${JSON.stringify({ order: undeclaredOrder.sensitivity.recentHalfOrder, variants: undeclaredOrder.sensitivity.variants.map((v) => v.id), cert: undeclaredOrder.certification, reasons: undeclaredOrder.certificationReasons })}`);
  }
  const monthlyStamps = stableSample.map((_, index) => Date.UTC(2016, index, 1));
  const verifiedOrder = deriveVarStability({ returns: stableSample, iterations: 400, observedAt: monthlyStamps });
  if (verifiedOrder.sensitivity.recentHalfOrder !== 'verified'
    || !verifiedOrder.sensitivity.variants.some((variant) => variant.id === 'recent-half')) {
    fail(`P1243 var-order: a non-decreasing dated sample must verify the order, got ${JSON.stringify({ order: verifiedOrder.sensitivity.recentHalfOrder, variants: verifiedOrder.sensitivity.variants.map((v) => v.id) })}`);
  }
  const unorderedStamps = monthlyStamps.slice();
  [unorderedStamps[10], unorderedStamps[20]] = [unorderedStamps[20], unorderedStamps[10]];
  const violatedOrder = deriveVarStability({ returns: stableSample, iterations: 400, observedAt: unorderedStamps });
  if (violatedOrder.sensitivity.recentHalfOrder !== 'violated'
    || violatedOrder.sensitivity.variants.some((variant) => variant.id === 'recent-half')
    || violatedOrder.certification !== 'held'
    || !violatedOrder.certificationReasons.includes('recent-half-order-violated')) {
    fail(`P1243 var-order: a non-monotonic dated sample must fail the order contract, got ${JSON.stringify({ order: violatedOrder.sensitivity.recentHalfOrder, variants: violatedOrder.sensitivity.variants.map((v) => v.id), cert: violatedOrder.certification, reasons: violatedOrder.certificationReasons })}`);
  }
  const smallSample = deriveVarStability({ returns: [0.02, -0.01, 0.03, -0.02, 0.01, -0.05, 0.04, -0.03, 0.02, 0.01, -0.02, 0.03, -0.08], iterations: 400, order: 'chronological' });
  if (smallSample.status !== 'ready' || smallSample.certification !== 'held'
    || !smallSample.certificationReasons.includes('sample-below-declared-minimum')
    || !smallSample.certificationReasons.includes('tail-below-declared-minimum')
    || deriveVarStability({ returns: [] }).status !== 'unavailable'
    || deriveVarStability({ returns: [0.01] }).certification !== 'held') {
    fail(`P1190/22:PFR05 a 13-return/single-tail sample must hold with its declared reasons, got ${JSON.stringify({ status: smallSample.status, cert: smallSample.certification, reasons: smallSample.certificationReasons })}`);
  }
  const tightened = deriveVarStability({ returns: stableSample, iterations: 400, thresholds: { maxRelativeBand: 0.1 } });
  if (tightened.certification !== 'held' || !tightened.certificationReasons.includes('bootstrap-band-exceeds-declared-maximum')) {
    fail(`P1190/22:PFR05 tightening the declared band must re-hold the same sample, got ${JSON.stringify({ cert: tightened.certification, reasons: tightened.certificationReasons })}`);
  }
  const e4Months = Array.from({ length: 14 }, (_, i) => `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`);
  const stabilityRun = buildPortfolioBacktestLab({
    AAA: { timestamps: e4Months.map((key) => `${key}-28T00:00:00Z`), adjustedCloses: e4Months.map((_, i) => 100 + (i % 3) - 1), backtestEligible: true, backtestPriceBasis: 'adjusted-close' },
    SPY: { timestamps: e4Months.map((key) => `${key}-28T00:00:00Z`), adjustedCloses: e4Months.map(() => 100), backtestEligible: true, backtestPriceBasis: 'adjusted-close' }
  }, [{ ticker: 'AAA', qty: 1, cost: 100, targetWeight: 100 }], {});
  const stabilityCert = stabilityRun.performance?.varCertification;
  if (stabilityRun.ok !== true || stabilityCert?.certification !== 'held' || stabilityCert?.stability?.sampleN !== 13
    || !Array.isArray(stabilityCert?.stability?.certificationReasons)
    || !stabilityCert.stability.certificationReasons.includes('sample-below-declared-minimum')) {
    fail(`P1190/22:PFR05 the backtest must publish the stability facts beside the held certification, got ${JSON.stringify({ ok: stabilityRun.ok, vc: stabilityCert })}`);
  }
}
// ── E4/P1191 — 계좌 원장 입력 → TWR/MWR (writer·engine 배선) ─────────────────────────────
// 원장을 선언할 입력 경로가 없으면 엔진은 영원히 '원장 없음'으로 보류한다. 폼이 쓰는 모양의
// 원장이 그대로 계약을 통과해 TWR/MWR를 내는지, 셀렉터·패널이 그 판정을 소비하는지 고정한다.
{
  const { assessAccountPerformance } = await load('src/domain/portfolio/risk.js');
  const { LEDGER_COVERAGE_INPUTS, appendLedgerTransaction, appendLedgerValuation, ledgerCoverageState, normalizeLedger, removeLedgerEntry, setLedgerCoverage, setLedgerFlowTiming } = await load('src/data/portfolio-ledger.js');
  // 원장 계약은 브라우저 없이 단위로 검증한다 — 셸은 DOM과 Vault 쓰기만 맡는다.
  const grownTx = appendLedgerTransaction(null, { date: '2026-06-30', kind: 'deposit', amount: 50 });
  const grownV2 = appendLedgerValuation(grownTx.ledger, { date: '2027-01-01', amount: 160 });
  const grown = appendLedgerValuation(grownV2.ledger, { date: '2026-01-01', amount: 100 });
  const grownAgain = appendLedgerValuation(grown.ledger, { date: '2026-01-01', amount: 111 });
  if (grown.ok !== true || grown.ledger.transactions.length !== 1 || grown.ledger.valuations.length !== 2
    || grown.ledger.valuations.map((mark) => mark.date).join(',') !== '2026-01-01,2027-01-01'
    || grownAgain.ledger.valuations.length !== 2 || grownAgain.ledger.valuations[0].amount !== 111) {
    fail(`P1191/E4 the ledger must append, order and keep one valuation per date, got ${JSON.stringify({ grown: grown.ledger, again: grownAgain.ledger.valuations })}`);
  }
  // 형태를 잘못 넘긴 호출은 빈 원장으로 위장하지 않고 거부된다(계약 오용 감지).
  if (normalizeLedger({ ok: true, reason: null }) !== null || normalizeLedger({}) !== null) {
    fail('P1191/E4 a non-ledger object must not normalize into an empty ledger');
  }
  const badEntry = appendLedgerTransaction(null, { date: '2026-06-30', kind: 'deposit', amount: 0 });
  const badKind = appendLedgerTransaction(null, { date: '2026-06-30', kind: 'mystery', amount: 10 });
  if (badEntry.ok !== false || badEntry.reason !== 'invalid-ledger-entry' || badKind.ok !== false || badKind.reason !== 'invalid-ledger-kind') {
    fail(`P1191/E4 an unpriceable or unknown-kind ledger entry must be rejected, got ${JSON.stringify({ badEntry, badKind })}`);
  }
  // 정규화는 저장된 원장을 신뢰하지 않는다 — 날짜/금액이 없는 항목은 0으로 승격하지 않고 버린다.
  const dirty = normalizeLedger({ currency: 'usd', flowTiming: 'start-of-period', coverage: { trades: true, fx: 'yes' }, transactions: [{ date: '2026-06-30', kind: 'deposit', amount: 50 }, { date: 'nope', kind: 'deposit', amount: 10 }, { date: '2026-07-01', kind: 'withdrawal', amount: null }], valuations: [{ date: '2026-01-01', amount: 100 }, { date: '2026-02-01' }] });
  if (dirty.currency !== 'USD' || dirty.flowTiming !== 'start-of-period' || dirty.transactions.length !== 1 || dirty.valuations.length !== 1
    || dirty.coverage.trades !== true || 'fx' in dirty.coverage || normalizeLedger([]) !== null || normalizeLedger(null) !== null) {
    fail(`P1191/E4 normalize must drop undated/unpriced entries and only declared coverage, got ${JSON.stringify(dirty)}`);
  }
  const declaredAll = LEDGER_COVERAGE_INPUTS.reduce((acc, entry) => setLedgerCoverage(acc, entry.id, true).ledger, null);
  const removed = removeLedgerEntry(declaredAll, 'transaction', 0);
  const undeclared = setLedgerCoverage(declaredAll, 'fx', false);
  const timing = setLedgerFlowTiming(declaredAll, 'start-of-period');
  if (ledgerCoverageState(declaredAll).complete !== true || ledgerCoverageState(undeclared.ledger).complete !== false
    || ledgerCoverageState(undeclared.ledger).missing.join(',') !== 'fx'
    || ledgerCoverageState(null).complete !== false || ledgerCoverageState(null).inputs.length !== LEDGER_COVERAGE_INPUTS.length
    || timing.ledger.flowTiming !== 'start-of-period'
    || setLedgerCoverage(declaredAll, 'mystery', true).ok !== false) {
    fail(`P1191/E4 the coverage declaration must be per-input and traceable, got ${JSON.stringify({ complete: ledgerCoverageState(declaredAll).complete, missing: ledgerCoverageState(undeclared.ledger).missing, timing: timing.ledger.flowTiming })}`);
  }
  if (removed.ok !== false || removed.reason !== 'invalid-ledger-index') {
    fail(`P1191/E4 removing a missing ledger entry must fail instead of silently succeeding, got ${JSON.stringify(removed)}`);
  }
  const p1191Index = readFileSync(path.join(root, 'index.html'), 'utf8');
  const p1191Workspace = workspaceWithPanels();
  const p1191Readers = readFileSync(path.join(root, 'src/data/runtime-readers.js'), 'utf8');
  ['pf-ledger-section', 'pf-ledger-flow-timing', 'pf-ledger-coverage', 'pf-ledger-kind', 'pf-ledger-date', 'pf-ledger-amount', 'pf-ledger-valuation-date', 'pf-ledger-valuation-amount', 'pf-ledger-list', 'pf-ledger-status'].forEach((id) => {
    if (!p1191Index.includes(`id="${id}"`)) fail(`P1191/E4 the ledger surface must expose ${id}`);
  });
  if (!/data-action="_aioAddLedgerEntry"/.test(p1191Index) || !/data-action="_aioAddLedgerValuation"/.test(p1191Index) || !/data-on-change="_aioSaveLedgerConvention"/.test(p1191Index)) {
    fail('P1191/E4 the ledger surface must wire its add/valuation/convention handlers through the delegates');
  }
  // 저장 *형태*(읽기 규칙·ack 분리)는 네이티브 모듈로 갔지만, 저장 *정책*은 셸이 계속 소유한다 —
  // safeLS ack 경로와 Vault 동기 캐시를 주입하는 주체가 셸이어야 한다.
  if (!/function getPortfolioLedger\(/.test(p1191Workspace) || !/function savePortfolioLedger\(/.test(p1191Workspace)
    || !/function _pfDeclarations\(\)/.test(p1191Workspace) || !/function _pfVaultRuntime\(\)/.test(p1191Workspace)
    || !/secureSet: function\(key, json\) \{/.test(p1191Workspace) || !/safeLS\(key, json\)/.test(p1191Workspace)
    || !/getRuntimeCache: _pfVaultRuntime/.test(p1191Workspace)
    || !/function savePortfolioLedger\(ledger\) \{ return _pfDeclarationWrite\(PF_LEDGER_KEY/.test(p1191Workspace)
    || !/window\._aioAddLedgerEntry = /.test(p1191Workspace)
    || !/window\._aioRemoveLedgerEntry = /.test(p1191Workspace) || !/window\._aioSetLedgerCoverage = /.test(p1191Workspace)
    || !/function _pfLedgerApi\(\)/.test(p1191Workspace)) {
    fail('P1191/E4 the classic shell must own the ledger writer through the Vault path, delegate the contract, and expose every handler');
  }
  if (!/root\._pfPortfolioLedger = \{/.test(readFileSync(path.join(root, 'src/app/portfolio-screen-bridges.js'), 'utf8'))) { // Installed with the 포트폴리오 route
    fail('P1191/E4 bootstrap must expose the ledger contract to the shell');
  }
  if (!/ledger: accountLedger/.test(p1191Workspace) || !/status === 'ready'/.test(p1191Workspace)) {
    fail('P1191/E4 the risk path must pass the declared ledger and render the ready account performance');
  }
  if (!/clone\(root\.getPortfolioLedger\(\)\)/.test(p1191Readers)) {
    fail('P1191/E4 runtime-readers must pass the declared ledger through');
  }
  { // The lab renderer lives in src/ui/components/portfolio-backtest-lab.js; probe what it renders.
    const lab = await import('../src/ui/components/portfolio-backtest-lab.js');
    const out = {}; const cert = { sampleN: 13, tailN: 1, certification: 'held', stability: { certificationReasons: ['sample-below-declared-minimum'], thresholds: { minSampleN: 41 } } };
    lab.renderPortfolioBacktestLab({ ok: true, performance: { varCertification: cert }, settings: {}, warnings: [] }, { root: {}, documentRef: { getElementById: () => out } });
    // A held estimate reads as a reference value with the reason and the fix in plain words, never the check's jargon.
    if (lab.varCertLabel({ certification: 'certified' }) !== '확정' || !String(out.innerHTML).includes('VaR 참고값: 기간이 짧음, 시작 달을 앞당겨 기간을 늘리면 (41개월 이상) 확정값이 됩니다')
      || /인증|보류|sample-below/.test(String(out.innerHTML))) fail('P1190/E4 the lab must render the actual VaR check as a plain reason and fix instead of a hard-coded hold label');
  }
  const uiLedger = {
    currency: 'USD',
    dayCount: 'actual-365',
    flowTiming: 'end-of-period',
    coverage: { trades: true, 'deposits-withdrawals': true, 'dividends-splits': true, 'fees-taxes': true, fx: true, 'valuation-cuts': true },
    transactions: [{ date: '2026-06-30', kind: 'deposit', amount: 50 }],
    valuations: [{ date: '2026-01-01', amount: 100 }, { date: '2027-01-01', amount: 160 }]
  };
  const uiPerf = assessAccountPerformance({ ledger: uiLedger });
  if (uiPerf.status !== 'ready' || Math.abs(uiPerf.twr - 0.10) > 1e-9 || uiPerf.mwr == null || uiPerf.currency !== 'USD') {
    fail(`P1191/E4 the ledger shape the form writes must produce a ready account performance, got ${JSON.stringify({ status: uiPerf.status, code: uiPerf.code, twr: uiPerf.twr, mwr: uiPerf.mwr })}`);
  }
  const partialPerf = assessAccountPerformance({ ledger: { ...uiLedger, coverage: { ...uiLedger.coverage, fx: false } } });
  if (partialPerf.status !== 'blocked' || partialPerf.code !== 'account-input-incomplete') {
    fail(`P1191/E4 dropping a declared ledger input must hold the same ledger, got ${JSON.stringify({ status: partialPerf.status, code: partialPerf.code })}`);
  }
}
// ── E4/P1193 — 측정 경로·리밸런싱 정책 선언 ────────────────────────────────────────────────
// 경로와 정책도 선언 입력이다. 열거형 선언은 정규화가 기본값으로 되돌리고(모르는 값이 전략 주장이
// 되지 않게), 셸은 포지션의 목표비중(%)이 합 100%일 때만 전략 경로로 넘긴다.
{
  const { EXPOSURE_PATHS, REBALANCE_POLICIES, PORTFOLIO_ASSUMPTION_KEYS, normalizeExposurePath, normalizeRebalancePolicy, readPortfolioAssumptions } = await load('src/data/portfolio-assumptions.js');
  // 열거형도 미선언·미인식은 null이고 기본값을 지어내지 않는다(P1193의 'fallback to default'를
  // 대체). 인식 불가 여부는 read가 `unrecognized`로 발행한다 — 미선언과 구분해 말할 수 있어야 한다.
  const assumptionRead = readPortfolioAssumptions({ getItem: (key) => (key === PORTFOLIO_ASSUMPTION_KEYS.rebalancePolicy ? 'weekly' : null) });
  if (normalizeExposurePath('fixed_target_weight_strategy') !== 'fixed_target_weight_strategy'
    || normalizeExposurePath('current_composition_retrospective') !== 'current_composition_retrospective'
    || normalizeExposurePath('strategy') !== null || normalizeExposurePath(null) !== null || normalizeExposurePath('') !== null
    || normalizeRebalancePolicy('buy-and-hold') !== 'buy-and-hold' || normalizeRebalancePolicy('monthly') !== 'monthly'
    || normalizeRebalancePolicy('weekly') !== null || normalizeRebalancePolicy('') !== null || normalizeRebalancePolicy(null) !== null
    || assumptionRead.rebalancePolicy !== null || assumptionRead.unrecognized.rebalancePolicy !== true
    || assumptionRead.unrecognized.exposurePath !== false || assumptionRead.exposurePath !== null) {
    fail(`P1198 an undeclared or unrecognized enum must stay null and be reported as unrecognized, got ${JSON.stringify({ path: normalizeExposurePath('strategy'), policy: normalizeRebalancePolicy('weekly'), blank: normalizeRebalancePolicy(''), read: { policy: assumptionRead.rebalancePolicy, unrecognized: assumptionRead.unrecognized } })}`);
  }
  const p1193Index = readFileSync(path.join(root, 'index.html'), 'utf8');
  const p1193Workspace = workspaceWithPanels();
  if (!/id="pf-exposure-path-input"/.test(p1193Index) || !/id="pf-rebalance-policy-input"/.test(p1193Index)
    || !/value="fixed_target_weight_strategy"/.test(p1193Index) || !/value="buy-and-hold"/.test(p1193Index)) {
    fail('P1193 the risk surface must expose the exposure path and rebalance policy declarations');
  }
  // 조립이 네이티브 모듈로 분해됐다 — 경로/정책/목표비중 전달은 모듈이, lineage 표기는 셸이 소유한다.
  const p1193RiskInput = readFileSync(path.join(root, 'src/ui/panels/portfolio-risk-input.js'), 'utf8');
  if (!/exposureHistoryMode: exposurePath/.test(p1193RiskInput) || !/rebalancePolicy,/.test(p1193RiskInput)
    || !/targetWeights: strategyTargetWeights/.test(p1193RiskInput) || !/declaredWeight \/ 100/.test(p1193RiskInput)
    || !/declaredWeightSum > 100 \+ 1e-6/.test(p1193RiskInput)
    || /Math\.abs\(declaredWeightSum - 100\)/.test(p1193RiskInput)
    || !/pathLineage === 'fixed-target-weight-strategy'/.test(p1193Workspace)) {
    fail('P1193/P1200 the risk path must pass the declared path/policy and hand the target weights through, leaving the cash remainder to the engine');
  }
  const { createCompositionSnapshot, deriveRiskEstimate } = await load('src/domain/portfolio/risk.js');
  const p1193Snapshot = createCompositionSnapshot({
    members: [{ ticker: 'AAA', qty: 1, price: 100, priceObservedAt: '2026-09-24T00:00:00.000Z', priceSource: 'fixture' }],
    cash: { amount: 0, currency: null }, asOf: '2026-09-24T00:00:00.000Z', weightBasis: 'whole_account', baseCurrency: null
  });
  const p1193Input = { snapshot: p1193Snapshot, returnsMap: { AAA: [0.01, 0.02] }, exposureHistoryMode: 'fixed_target_weight_strategy', rebalancePolicy: 'daily', sampleDates: ['2026-09-01', '2026-09-02'], rfAnnual: null };
  const noWeights = deriveRiskEstimate({ ...p1193Input, targetWeights: {} });
  const withWeights = deriveRiskEstimate({ ...p1193Input, targetWeights: { AAA: 1 } });
  if (noWeights.status !== 'blocked' || noWeights.code !== 'strategy-target-weights-invalid'
    || withWeights.status !== 'ready' || withWeights.pathLineage !== 'fixed-target-weight-strategy'
    || withWeights.publishedScope !== 'invested_sleeve' || withWeights.strategy?.targetWeights?.AAA !== 1) {
    fail(`P1193 an incomplete target-weight declaration must hold the strategy path and a complete one must publish its lineage, got ${JSON.stringify({ noWeights: noWeights.code, withWeights: { status: withWeights.status, lineage: withWeights.pathLineage, scope: withWeights.publishedScope } })}`);
  }
}
// ── E3/P1194 — 선언된 FX leg로 혼합 통화 합계를 환산 ─────────────────────────────────────
// 환산은 관측 rate leg가 있을 때만 성립한다. leg가 없거나 컷 이후·창 초과면 합계를 만들지 않고,
// 사용한 leg와 실패 사유를 발행한다 — 1로 나누거나 다른 통화를 섞어 합계를 만들지 않는다.
{
  const { FX_LEG_MAX_AGE_MS, appendFxLeg, convertWithDeclaredRates, fxLegsState, normalizeFxLegs, removeFxLeg, resolveFxRate } = await load('src/domain/portfolio/fx.js');
  const { derivePortfolioSurface } = await load('src/domain/portfolio/surface.js');
  const now = Date.UTC(2026, 8, 24, 0, 30);
  const observedAt = new Date(now - 3 * 3600000).toISOString();
  const declared = appendFxLeg(appendFxLeg([], { from: 'usd', to: 'krw', rate: 1350, observedAt }).legs, { from: 'KRW', to: 'USD', rate: 1400, observedAt });
  const normalized = normalizeFxLegs([{ from: 'usd', to: 'US', rate: 1, observedAt }, { from: 'USD', to: 'KRW', rate: 0, observedAt }, { from: 'USD', to: 'KRW', rate: 1350, observedAt: 'nope' }, { from: 'USD', to: 'USD', rate: 1, observedAt }]);
  const stale = resolveFxRate([{ from: 'USD', to: 'KRW', rate: 1350, observedAt: new Date(now - FX_LEG_MAX_AGE_MS - 1000).toISOString() }], { from: 'KRW', to: 'USD', asOfMs: now });
  const future = resolveFxRate([{ from: 'USD', to: 'KRW', rate: 1350, observedAt: new Date(now + 60000).toISOString() }], { from: 'KRW', to: 'USD', asOfMs: now });
  const inverted = resolveFxRate([{ from: 'USD', to: 'KRW', rate: 1350, observedAt }], { from: 'KRW', to: 'USD', asOfMs: now });
  const fxChecks = [
    ['append keeps both directions', declared.ok === true && declared.legs.length === 2],
    ['normalize drops malformed legs', normalized.length === 0],
    ['stale leg rejected', stale.reason === 'rate-stale'],
    ['after-cut leg rejected', future.reason === 'rate-observed-after-cut' && future.pair === 'USD/KRW'],
    ['declared inverse is inverted', inverted.ok === true && inverted.inverted === true && Math.abs(inverted.rate - 1 / 1350) <= 1e-15],
    ['undeclared pair refused', resolveFxRate([], { from: 'KRW', to: 'USD', asOfMs: now }).reason === 'rate-not-declared'],
    ['undeclared currency refused', resolveFxRate([], { from: null, to: 'USD', asOfMs: now }).reason === 'currency-undeclared'],
    ['missing value refused', convertWithDeclaredRates({ value: null, from: 'KRW', to: 'USD', legs: [], asOfMs: now }).reason === 'value-missing'],
    ['same currency is identity', convertWithDeclaredRates({ value: 1350, from: 'USD', to: 'USD', legs: [], asOfMs: now }).value === 1350],
    ['fresh leg is usable', fxLegsState([{ from: 'USD', to: 'KRW', rate: 1350, observedAt }], { asOfMs: now }).legs[0].usable === true],
    ['missing index refused', removeFxLeg([{ from: 'USD', to: 'KRW', rate: 1350, observedAt }], 3).ok === false]
  ];
  const failedFx = fxChecks.filter(([, ok]) => !ok).map(([name]) => name);
  if (failedFx.length) {
    fail(`P1194 FX contract checks failed: ${failedFx.join(' | ')} — ${JSON.stringify({ declared: declared.legs, normalized: normalized.length, stale: stale.reason, future: future, inverted: { ok: inverted.ok, inverted: inverted.inverted, rate: inverted.rate } })}`);
  }
  const mixedHoldings = [
    { symbol: 'AAA', shares: 10, avgCost: 100, price: 150, currency: 'USD', costCurrency: 'USD', sector: 'Tech' },
    { symbol: 'BBB', shares: 10, avgCost: 10000, price: 15000, currency: 'KRW', costCurrency: 'KRW', sector: 'Health' }
  ];
  const mixedState = { readState: 'ready', holdingsKnown: true, holdings: mixedHoldings, cash: 0, cashKnown: true, baseCurrency: 'USD', cashCurrency: 'USD' };
  const heldSurface = derivePortfolioSurface({ state: mixedState, liveData: {}, now });
  const convertedSurface = derivePortfolioSurface({ state: { ...mixedState, fxLegs: [{ from: 'KRW', to: 'USD', rate: 1 / 1350, observedAt }] }, liveData: {}, now });
  if (heldSurface.currencyState !== 'mixed-without-conversion' || heldSurface.totalAssets !== null || heldSurface.conversion.applied !== false
    || convertedSurface.currencyState !== 'converted-with-declared-rates' || convertedSurface.conversion.applied !== true
    || convertedSurface.conversion.legs.length !== 1 || convertedSurface.conversion.legs[0].from !== 'KRW'
    || convertedSurface.baseCurrency !== 'USD'
    || Math.abs(convertedSurface.positionValue - (10 * 150 + 10 * 15000 / 1350)) > 1e-6
    || Math.abs(convertedSurface.totalCost - (10 * 100 + 10 * 10000 / 1350)) > 1e-6
    || Math.abs(convertedSurface.totalPnl - (convertedSurface.positionValue - convertedSurface.totalCost)) > 1e-6
    || convertedSurface.rows.find((row) => row.symbol === 'BBB').convertedFrom !== 'KRW'
    || convertedSurface.rows.find((row) => row.symbol === 'AAA').convertedFrom !== null) {
    fail(`P1194 the surface must convert with a declared pair or hold the mixed total, got ${JSON.stringify({ held: { state: heldSurface.currencyState, total: heldSurface.totalAssets }, converted: { state: convertedSurface.currencyState, applied: convertedSurface.conversion.applied, position: convertedSurface.positionValue, legs: convertedSurface.conversion.legs } })}`);
  }
  const unrelatedSurface = derivePortfolioSurface({ state: { ...mixedState, fxLegs: [{ from: 'EUR', to: 'USD', rate: 1.1, observedAt }] }, liveData: {}, now });
  if (unrelatedSurface.currencyState !== 'mixed-without-conversion' || unrelatedSurface.totalAssets !== null
    || unrelatedSurface.conversion.applied !== false
    || !unrelatedSurface.conversion.held.some((entry) => entry.pair === 'KRW/USD' && entry.reason === 'rate-not-declared')) {
    fail(`P1194 a mixed total with an unrelated declared leg must stay held and publish the missing pair, got ${JSON.stringify({ state: unrelatedSurface.currencyState, total: unrelatedSurface.totalAssets, held: unrelatedSurface.conversion.held })}`);
  }
  // The app's own USD/KRW close fills a missing USD<->KRW leg (labelled app-close); a declared leg still
  // wins, and a pair the app has no close for (JPY) stays held.
  const appFx = { rate: 1400, date: '2026-10-15', label: 'USD/KRW 10/15 종가' };
  const appSurface = derivePortfolioSurface({ state: mixedState, liveData: {}, now, cashFx: appFx });
  const declaredWins = derivePortfolioSurface({ state: { ...mixedState, fxLegs: [{ from: 'KRW', to: 'USD', rate: 1 / 1350, observedAt }] }, liveData: {}, now, cashFx: appFx });
  const jpySurface = derivePortfolioSurface({ state: { ...mixedState, holdings: mixedHoldings.map((row) => row.symbol === 'BBB' ? { ...row, currency: 'JPY', costCurrency: 'JPY' } : row) }, liveData: {}, now, cashFx: appFx });
  if (appSurface.currencyState !== 'converted-with-declared-rates' || appSurface.conversion.legs[0]?.source !== 'app-close'
    || Math.abs(appSurface.positionValue - (10 * 150 + 10 * 15000 / 1400)) > 1e-6
    || declaredWins.conversion.legs.some((leg) => leg.source === 'app-close') || Math.abs(declaredWins.positionValue - (10 * 150 + 10 * 15000 / 1350)) > 1e-6
    || jpySurface.currencyState !== 'mixed-without-conversion' || jpySurface.totalAssets !== null) {
    fail(`v57.84 P1864 app USD/KRW close fallback: ${JSON.stringify({ app: { state: appSurface.currencyState, legs: appSurface.conversion.legs, value: appSurface.positionValue }, declared: declaredWins.positionValue, jpy: jpySurface.currencyState })}`);
  }
  const p1194Readers = readFileSync(path.join(root, 'src/data/runtime-readers.js'), 'utf8');
  const p1194Provider = readFileSync(path.join(root, 'src/data/providers/portfolio.js'), 'utf8');
  const p1194Normalize = readFileSync(path.join(root, 'src/data/normalize/portfolio.js'), 'utf8');
  const p1194Workspace = workspaceWithPanels();
  const p1194Html = readFileSync(path.join(root, 'index.html'), 'utf8');
  if (!/clone\(root\.getPortfolioFxLegs\(\)\)/.test(p1194Readers) || !/fxLegs: Array\.isArray\(runtime\.fxLegs\)/.test(p1194Provider)
    || !/fxLegs: Object\.freeze/.test(p1194Normalize) || !/safeLS\(key, json\)/.test(p1194Workspace)
    || !/fxLegs: Array\.isArray\(payload\.fxLegs\)/.test(readFileSync(path.join(root, 'src/state/slices/portfolio.js'), 'utf8'))
    || !/window\._aioAddFxLeg = /.test(p1194Workspace) || !/window\._aioRemoveFxLeg = /.test(p1194Workspace)
    || !/from '\.\/fx\.js'/.test(readFileSync(path.join(root, 'src/domain/portfolio/surface.js'), 'utf8'))
    || !/id="pf-fx-from"/.test(p1194Html) || !/data-action="_aioAddFxLeg"/.test(p1194Html)
    || !/converted-with-declared-rates/.test(readFileSync(path.join(root, 'src/ui/pages/portfolio.js'), 'utf8'))) {
    fail('P1194 the declared FX legs must cross reader→provider→normalize→surface and be writable from the risk surface');
  }
}
// ── P1195 — 선언 패널(원장·FX leg)의 마크업과 ack 문구는 네이티브가 소유한다 ──────────────
// 이 블록은 ratchet에서 가장 빨리 자라던 부분이었다. 마크업·문구를 셸에
// 두면 두 목록이 서로 어긋나고, 영구 저장 실패가 성공처럼 읽히는 것도 문구가 흩어져서였다.
{
  const { applyFxPanel, applyLedgerPanel, declarationStatus, fxLegListMarkup, ledgerListMarkup, readDeclaredFields, showDeclarationStatus } = await load('src/ui/panels/portfolio-declarations.js');
  const coverageMarkup = (await load('src/ui/panels/portfolio-declarations.js')).coverageMarkup;
  const coverage = coverageMarkup({ inputs: [{ id: 'transactions', label: '거래<x>', declared: true }, { id: 'valuations', label: '평가', declared: false }] });
  const ledgerMarkup = ledgerListMarkup({ transactions: [{ date: '2026-01-02', kind: 'withdrawal', amount: 100 }], valuations: [{ date: '2026-01-31', amount: 1000 }] });
  const fxMarkup = fxLegListMarkup({ legs: [
    { from: 'USD', to: 'KRW', rate: 1350, observedAt: '2026-09-23T21:30:00.000Z', ageMs: 3 * 3600000, usable: true },
    { from: 'EUR', to: 'USD', rate: 1.1, observedAt: '2026-09-01T00:00:00.000Z', ageMs: 500 * 3600000, usable: false }
  ] }, { maxAgeMs: 72 * 3600000 });
  const persistFail = declarationStatus({ kind: 'ledger', phase: 'persist', result: { ok: false, reason: 'persist-rejected' } });
  const invalidFx = declarationStatus({ kind: 'fx', phase: 'apply', result: { ok: false, reason: 'invalid-fx-leg' } });
  const invalidLedger = declarationStatus({ kind: 'ledger', phase: 'apply', result: { ok: false, reason: 'invalid-ledger-entry' } });
  const saved = declarationStatus({ kind: 'ledger', phase: 'persist', result: { ok: true, memoryApplied: true }, okMessage: '원장 항목을 삭제했습니다.' });
  const fakeList = { innerHTML: '' };
  const fakeInput = { value: 'USD' };
  const fakeDocument = {
    getElementById(id) {
      if (id === 'pf-fx-list') return fakeList;
      if (id === 'pf-fx-from') return fakeInput;
      if (id === 'pf-ledger-status') return { textContent: '', style: {} };
      return null;
    }
  };
  const applied = applyFxPanel({ documentRef: fakeDocument, legsState: { legs: [] }, maxAgeMs: 72 * 3600000 });
  const appliedEmpty = applyLedgerPanel({ documentRef: fakeDocument, ledger: null, coverageState: { inputs: [] } });
  const readBack = readDeclaredFields(fakeDocument, ['pf-fx-from', 'pf-fx-to']);
  const statusWritten = showDeclarationStatus({ documentRef: fakeDocument, statusId: 'pf-ledger-status', kind: 'fx', phase: 'apply', result: { ok: false, reason: 'invalid-fx-leg' } });
  const usableFxRow = fxMarkup.slice(0, fxMarkup.indexOf('is-unusable'));
  const panelChecks = [
    ['coverage marks only the declared input', (coverage.match(/checked/g) || []).length === 1],
    ['coverage escapes the label', coverage.includes('거래&lt;x&gt;') && coverage.includes('data-field="transactions"')],
    ['ledger rows keep kind and index', ledgerMarkup.includes('data-arg="transaction:0"') && ledgerMarkup.includes('data-arg="valuation:0"') && ledgerMarkup.includes('출금')],
    ['empty ledger says so', ledgerListMarkup(null) === '입출금 기록 없음' && ledgerListMarkup({ transactions: [], valuations: [] }) === '입출금 기록 없음'],
    ['usable fx leg stays plain', usableFxRow.includes('USD→KRW') && !usableFxRow.includes('is-unusable') && !usableFxRow.includes('사용 불가')],
    ['unusable fx leg names the declared budget', fxMarkup.includes('지금은 쓰지 않음(입력한 지 72시간이 지났거나 기준 시각 이후 관측)') && fxMarkup.includes('is-unusable')],
    ['fx list indexes its remove buttons', fxMarkup.includes('data-arg="0"') && fxMarkup.includes('data-arg="1"')],
    ['persist failure never reads as success', persistFail.ok === false && persistFail.tone === 'var(--color-text-warning)' && persistFail.text.includes('영구 저장 실패')],
    ['persist failure must not borrow the invalid-entry wording', !persistFail.text.includes('FX leg는') && !persistFail.text.includes('날짜(YYYY-MM-DD)')],
    ['invalid fx names what is missing', invalidFx.text.includes('FX leg는 통화 2개')],
    ['invalid ledger names what is missing', invalidLedger.text.includes('원장 항목은 날짜(YYYY-MM-DD)')],
    ['a durable success keeps its message', saved.ok === true && saved.tone === 'var(--color-text-secondary)' && saved.text === '원장 항목을 삭제했습니다.'],
    ['apply writes the list and reports it', applied === true && fakeList.innerHTML.includes('입력한 환율 없음')],
    ['apply without its elements reports false', appliedEmpty === false],
    ['fields read from the document', readBack['pf-fx-from'] === 'USD' && readBack['pf-fx-to'] === ''],
    ['status write lands on the element', statusWritten && statusWritten.text.includes('FX leg는')]
  ];
  const failedPanels = panelChecks.filter(([, ok]) => !ok).map(([name]) => name);
  if (failedPanels.length) fail(`P1195 declared-panel checks failed: ${failedPanels.join(' | ')}`);
  const p1195Workspace = workspaceWithPanels();
  const p1195Bootstrap = readFileSync(path.join(root, 'src/app/portfolio-screen-bridges.js'), 'utf8'); // Installed with the 포트폴리오 route
  if (/data-action="_aioRemoveLedgerEntry"/.test(p1195Workspace) || /data-action="_aioRemoveFxLeg"/.test(p1195Workspace)
    || /function _pfVaultListPersist\(options\)/.test(p1195Workspace) === false
    || !/root\._pfDeclarationPanels = \{/.test(p1195Bootstrap)
    || !/showDeclarationStatus\(\{ documentRef: document, statusId: statusId/.test(p1195Workspace)) {
    fail('P1195 the shell must keep storage and ordering while the native panel owns the markup and the acknowledgement wording');
  }
}
// ── E3/P1196 — 원가 통화 불일치도 선언된 leg로 환산하면 P&L이 성립한다 ─────────────────────
// 값은 USD, 원가는 KRW인 보유는 환산 근거가 없으면 P&L을 만들 수 없다. 근거가 선언되면
// 두 축이 같은 기준 통화가 되어 P&L이 성립하고, 원가쌍만 없으면 **P&L만** 보류한다(합계는 유지).
{
  const { derivePortfolioSurface } = await load('src/domain/portfolio/surface.js');
  const now = Date.UTC(2026, 8, 24, 0, 30);
  const observedAt = new Date(now - 3 * 3600000).toISOString();
  const leg = { from: 'KRW', to: 'USD', rate: 1 / 1350, observedAt };
  const mismatchHoldings = [{ symbol: 'AAA', shares: 10, avgCost: 15000, price: 200, currency: 'USD', costCurrency: 'KRW', sector: 'Tech' }];
  const mismatchState = { readState: 'ready', holdingsKnown: true, holdings: mismatchHoldings, cash: 0, cashKnown: true, baseCurrency: 'USD', cashCurrency: 'USD' };
  const held = derivePortfolioSurface({ state: mismatchState, liveData: {}, now });
  const converted = derivePortfolioSurface({ state: { ...mismatchState, fxLegs: [leg] }, liveData: {}, now });
  const convertedCost = 10 * 15000 / 1350;
  const convertedValue = 10 * 200;
  // 원가쌍이 없는 leg만 선언하면 값 합계는 만들어지되 P&L만 보류되고, 어느 쌍이 없는지 발행된다.
  const wrongLeg = derivePortfolioSurface({ state: { ...mismatchState, fxLegs: [{ from: 'EUR', to: 'USD', rate: 1.1, observedAt }] }, liveData: {}, now });
  const p1196Checks = [
    ['no basis holds the P&L and names the mismatch', held.costCurrencyState === 'cost-price-mismatch-held' && held.totalPnl === null && held.positionValue === convertedValue],
    ['declared basis converts the cost axis', converted.costCurrencyState === 'cost-price-mismatch-converted' && converted.conversion.costApplied === true],
    ['converted P&L equals value minus converted cost', Math.abs(converted.totalCost - convertedCost) < 1e-6 && Math.abs(converted.totalPnl - (convertedValue - convertedCost)) < 1e-6],
    ['converted row keeps its original cost currency', converted.rows[0].costConvertedFrom === 'KRW'],
    ['the aggregate stays single-currency', converted.currencyState === 'declared-single' && converted.conversion.applied === false],
    ['cost-only conversion still publishes its leg', converted.conversion.legs.length === 1 && converted.conversion.legs[0].from === 'KRW'],
    ['a missing cost pair holds only the P&L', wrongLeg.costCurrencyState === 'cost-price-mismatch-held' && wrongLeg.totalPnl === null && wrongLeg.totalCost === null
      && wrongLeg.conversion.costHeld.some((entry) => entry.pair === 'KRW/USD' && entry.reason === 'rate-not-declared')],
    ['cost basis conflict is judged before conversion', held.rows[0].costCurrency === 'KRW']
  ];
  const failedP1196 = p1196Checks.filter(([, ok]) => !ok).map(([name]) => name);
  if (failedP1196.length) {
    fail(`P1196 cost-axis conversion checks failed: ${failedP1196.join(' | ')} — ${JSON.stringify({ held: { state: held.costCurrencyState, pnl: held.totalPnl, value: held.positionValue }, converted: { state: converted.costCurrencyState, cost: converted.totalCost, pnl: converted.totalPnl, legs: converted.conversion.legs }, wrong: { state: wrongLeg.costCurrencyState, costHeld: wrongLeg.conversion.costHeld } })}`);
  }
  if (!/cost-price-mismatch-converted/.test(readFileSync(path.join(root, 'src/ui/pages/portfolio.js'), 'utf8'))) {
    fail('P1196 the surface note must distinguish a converted cost axis from a held one');
  }
}
// ── P1197 — 소비되지 않는 선언은 요구하지도, 정체성을 바꾸지도 않는다 ─────────────────────────
// 리밸런싱 정책은 전략 경로에서만 결과를 바꾼다. 회고 경로에서 정책을 **필수**로 요구하면 사용자가
// 의미 없는 입력을 선언해야 하고, 그 값이 정체성 해시에 들어가면 같은 입력이 다른 estimateId를 받아
// 재현·비교가 깨진다(결과는 같은데 id만 다른 상태).
{
  const { createCompositionSnapshot, deriveRiskEstimate } = await load('src/domain/portfolio/risk.js');
  const p1197Series = [0.01, -0.005, 0.012, 0.003, -0.002, 0.004, 0.001, -0.001, 0.002, 0.003, 0.001, 0.002, 0.001];
  const p1197Snapshot = createCompositionSnapshot({
    members: [{ ticker: 'AAA', qty: 1, price: 100, priceObservedAt: '2026-09-23T00:00:00.000Z', priceSource: 'fixture' }],
    cash: { amount: 100, currency: 'USD' },
    asOf: '2026-09-23T00:00:00.000Z',
    weightBasis: 'whole_account',
    baseCurrency: 'USD'
  });
  const base = {
    snapshot: p1197Snapshot,
    returnsMap: { AAA: p1197Series },
    cashReturn: { mode: 'explicit_assumption', annualRate: 0.02 },
    rfAnnual: 0.03,
    exposureHistoryMode: 'current_composition_retrospective',
    targetWeights: { AAA: 1 }
  };
  const noPolicy = deriveRiskEstimate({ ...base });
  const withMonthly = deriveRiskEstimate({ ...base, rebalancePolicy: 'monthly' });
  const withQuarterly = deriveRiskEstimate({ ...base, rebalancePolicy: 'quarterly' });
  const p1197Dates = Array.from({ length: 13 }, (_, index) => `2026-09-${String(index + 1).padStart(2, '0')}`);
  const strategyNoPolicy = deriveRiskEstimate({ ...base, exposureHistoryMode: 'fixed_target_weight_strategy' });
  const strategyMonthly = deriveRiskEstimate({ ...base, exposureHistoryMode: 'fixed_target_weight_strategy', rebalancePolicy: 'monthly', sampleDates: p1197Dates });
  const sameSeries = JSON.stringify(noPolicy.publishedReturns) === JSON.stringify(withMonthly.publishedReturns)
    && JSON.stringify(withMonthly.publishedReturns) === JSON.stringify(withQuarterly.publishedReturns);
  const p1197Checks = [
    ['retrospective path does not require a policy', noPolicy.status !== 'blocked' && noPolicy.rebalancePolicy === null && noPolicy.rebalancePolicyApplied === false],
    ['an unused policy does not change the numbers', sameSeries],
    ['an unused policy does not change the identity', noPolicy.estimateId === withMonthly.estimateId && withMonthly.estimateId === withQuarterly.estimateId],
    ['a declared-but-unused policy is still published', withMonthly.rebalancePolicyDeclared === 'monthly' && withMonthly.rebalancePolicyApplied === false],
    ['the unused policy is named in a warning', withMonthly.warnings.some((line) => line.includes('monthly') && line.includes('쓰이지 않습니다'))],
    ['the strategy path still requires a policy', strategyNoPolicy.status === 'blocked' && strategyNoPolicy.code === 'rebalance-policy-required'],
    ['the strategy path applies and hashes its policy', strategyMonthly.rebalancePolicyApplied === true && strategyMonthly.rebalancePolicy === 'monthly'
      && strategyMonthly.estimateId !== noPolicy.estimateId && strategyMonthly.strategy && strategyMonthly.strategy.targetWeightSum === 1],
    ['the strategy path keeps its own warning', strategyMonthly.warnings.some((line) => line.includes('목표 비중 유지 전략 경로'))]
  ];
  const failedP1197 = p1197Checks.filter(([, ok]) => !ok).map(([name]) => name);
  if (failedP1197.length) {
    fail(`P1197 policy-consumption checks failed: ${failedP1197.join(' | ')} — ${JSON.stringify({ noPolicy: { status: noPolicy.status, id: noPolicy.estimateId, applied: noPolicy.rebalancePolicyApplied }, monthly: { id: withMonthly.estimateId, declared: withMonthly.rebalancePolicyDeclared, applied: withMonthly.rebalancePolicyApplied }, strategyNo: { status: strategyNoPolicy.status, code: strategyNoPolicy.code } })}`);
  }
  if (!/선언 정책 ' \+ _escHtmlSafe\(est\.rebalancePolicyDeclared\) \+ ' 미사용/.test(workspaceWithPanels())) {
    fail('P1197 the risk panel must say that a declared policy was not used on the retrospective path');
  }
}
// ── P1198 — 셸은 선언되지 않은 정책을 지어내지 않는다 ────────────────────────────────────────
// P1197이 엔진에서 선언/적용을 분리했는데, 셸이 `|| 'daily'`로 기본값을 만들면 사용자가 선언하지 않은
// 정책이 '선언'으로 게시된다 — 지어낸 선언은 선언이 아니다. 전략 경로에서 미선언이면 엔진이 보류한다.
{
  const p1198Workspace = workspaceWithPanels();
  const p1198RiskInput = readFileSync(path.join(root, 'src/ui/panels/portfolio-risk-input.js'), 'utf8');
  const p1198Index = readFileSync(path.join(root, 'index.html'), 'utf8');
  const p1198Checks = [
    ['the shell does not invent a policy', !/rebalancePolicy \|\| 'daily'/.test(p1198Workspace) && !/rebalancePolicy \|\| 'daily'/.test(p1198RiskInput)],
    ['the shell passes the declared value through', /const rebalancePolicy = decl\.rebalancePolicy;/.test(p1198RiskInput) && /declarations: declarations/.test(p1198Workspace)],
    ['the panel distinguishes applied / declared / undeclared', /est\.rebalancePolicyApplied \? est\.rebalancePolicy : \(est\.rebalancePolicyDeclared \? est\.rebalancePolicyDeclared \+ '\(미사용\)' : '미선언'\)/.test(p1198Workspace)],
    ['the panel never prints a raw null', !/'rebalance ' \+ est\.rebalancePolicy\b/.test(p1198Workspace)],
    ['an unrecognized declaration is deleted, not stored as a default', /if \(normalized == null\) localStorage\.removeItem\(key\);/.test(p1198Workspace)],
    ['undeclared is selectable in the surface', /<option value="">선택 안 함 \(목표 비중 유지 방식에서 필요\)<\/option>/.test(p1198Index)]
  ];
  const failedP1198 = p1198Checks.filter(([, ok]) => !ok).map(([name]) => name);
  if (failedP1198.length) fail(`P1198 shell policy-declaration checks failed: ${failedP1198.join(' | ')}`);
}
// ── P1199 — 선언 저장소: 메모리 반영과 영구 저장은 다른 사실이다 ──────────────────────────────
// P1191이 "영구 저장 실패 — 변경이 확정되지 않았습니다"를 만들었지만, 그 ack 계산은 ratcheted 셸
// 안에 있어 테스트되지 않았다. 이제 형태가 네이티브로 나왔으니 계약으로 고정한다: 영구 저장 실패를
// 성공으로 보고하지 않고, 암호문을 평문 선언으로 읽지 않으며, 동기 캐시가 같은 턴의 진실이다.
{
  const { ENCRYPTED_VALUE_PREFIX, createDeclarationsStore } = await load('src/data/portfolio-declarations-store.js');
  const cache = {};
  let durable = null;
  let storageWrites = 0;
  const store = createDeclarationsStore({
    getRuntimeCache: () => cache,
    getAdapter: () => null,
    getLocalStorage: () => ({ getItem: (key) => (key in durable ? durable[key] : null), setItem: (key, value) => { durable = { ...durable, [key]: value }; storageWrites += 1; } }),
    optedOut: () => false,
    secureSet: (key, json) => { durable = { ...durable, [key]: json }; storageWrites += 1; return Promise.resolve(); }
  });
  const accepted = await store.write('aio_test_ledger', { transactions: [{ amount: 1 }] });
  const readBack = store.read('aio_test_ledger');
  const stored = readBack && readBack.transactions && readBack.transactions[0];
  // 영구 저장이 거부되어도 메모리에는 남는다 — 두 사실을 분리해 보고해야 한다.
  const rejecting = createDeclarationsStore({
    getRuntimeCache: () => cache,
    optedOut: () => false,
    secureSet: () => Promise.reject(new Error('quota'))
  });
  const rejected = await rejecting.write('aio_test_fx', [{ from: 'USD', to: 'KRW' }]);
  const rejectedRead = rejecting.read('aio_test_fx');
  // 메모리 캐시가 없으면 영구 저장이 성공해도 ok가 아니다(변경이 확정되지 않았다는 뜻은 그대로다).
  const noCache = createDeclarationsStore({ getRuntimeCache: () => null, optedOut: () => false, getLocalStorage: () => null });
  const noCacheResult = await noCache.write('aio_test_x', 1);
  // 암호문은 평문 선언으로 읽지 않는다.
  const encryptedStore = createDeclarationsStore({
    getRuntimeCache: () => null,
    optedOut: () => true,
    getLocalStorage: () => ({ getItem: () => ENCRYPTED_VALUE_PREFIX + 'AAAA', setItem: () => {} })
  });
  const plainStore = createDeclarationsStore({
    getRuntimeCache: () => null,
    optedOut: () => true,
    getLocalStorage: () => ({ getItem: () => '{"ok":true}', setItem: () => {} })
  });
  const p1199Checks = [
    ['a durable write reads back the same declaration', accepted.ok === true && accepted.memoryApplied === true && stored && stored.amount === 1],
    ['a rejected durable write still reports memory applied', rejected.ok === false && rejected.memoryApplied === true && rejected.reason === 'persist-rejected'],
    ['the rejected declaration is still visible in this turn', Array.isArray(rejectedRead) && rejectedRead.length === 1],
    ['no cache means the change is never confirmed', noCacheResult.ok === false && noCacheResult.memoryApplied === false && noCacheResult.reason === 'memory-write-failed'],
    ['an encrypted value is not read as a declaration', encryptedStore.read('aio_test_ledger') === null],
    ['plaintext survives opt-out', plainStore.read('aio_test_ledger') && plainStore.read('aio_test_ledger').ok === true],
    ['an absent key reads as null', store.read('aio_test_missing') === null]
  ];
  const failedP1199 = p1199Checks.filter(([, ok]) => !ok).map(([name]) => name);
  if (failedP1199.length) fail(`P1199 declaration-store checks failed: ${failedP1199.join(' | ')}`);
  const p1199Workspace = workspaceWithPanels();
  if (!/window\._pfDeclarationsStore = \{ create: createDeclarationsStore \}/.test(readFileSync(path.join(root, 'src/app/compatibility-globals.js'), 'utf8')) // v57.62
    || /function _pfVaultListWrite\(/.test(p1199Workspace)
    || !/_pfDeclarationWrite\(options\.key, options\.value\)/.test(p1199Workspace)
    || !/showDeclarationStatus\(\{ documentRef: document, statusId: statusId/.test(p1199Workspace)) {
    fail('P1199 the shell must inject the storage policy into the native store instead of owning the shape');
  }
}
// ── P1200 — 전략 목표비중의 현금 몫이 계좌 범위를 선언한다 ───────────────────────────────────
// 목표비중 합이 1 미만이면 그 차액은 현금 목표비중이다 — 선언이 계좌 범위를 말한 것이므로 현금
// 수익률이 있으면 계좌 전체 보기를 만들 수 있다. 합이 1을 넘으면 선언이 성립하지 않는다.
{
  const { createCompositionSnapshot, deriveRiskEstimate } = await load('src/domain/portfolio/risk.js');
  const p1200Series = [0.02, -0.01, 0.01, 0.005, -0.004, 0.003, 0.002, -0.002, 0.004, 0.001, 0.002, 0.003, 0.001];
  const p1200Dates = p1200Series.map((_, index) => `2026-09-${String(index + 1).padStart(2, '0')}`);
  const p1200Snapshot = createCompositionSnapshot({
    members: [{ ticker: 'AAA', qty: 1, price: 100, priceObservedAt: '2026-09-23T00:00:00.000Z', priceSource: 'fixture' }],
    cash: { amount: 0, currency: 'USD' },
    asOf: '2026-09-23T00:00:00.000Z',
    weightBasis: 'whole_account',
    baseCurrency: 'USD'
  });
  const p1200Base = {
    snapshot: p1200Snapshot,
    returnsMap: { AAA: p1200Series },
    exposureHistoryMode: 'fixed_target_weight_strategy',
    rebalancePolicy: 'daily',
    sampleDates: p1200Dates
  };
  const withCash = deriveRiskEstimate({ ...p1200Base, targetWeights: { AAA: 0.8 }, cashReturn: { mode: 'explicit_assumption', annualRate: 0.0365 } });
  const overAllocated = deriveRiskEstimate({ ...p1200Base, targetWeights: { AAA: 1.2 }, cashReturn: { mode: 'explicit_assumption', annualRate: 0.0365 } });
  const cashUnresolved = deriveRiskEstimate({ ...p1200Base, targetWeights: { AAA: 0.8 }, cashReturn: { mode: 'unresolved' } });
  const fullSleeve = deriveRiskEstimate({ ...p1200Base, targetWeights: { AAA: 1 }, cashReturn: { mode: 'explicit_assumption', annualRate: 0.0365 } });
  // 현금 수익률의 일간 환산은 모듈이 선언한 규약을 따른다: (1+연율)^(1/252)-1 (거래일 복리).
  const dailyCashRate = Math.pow(1 + 0.0365, 1 / 252) - 1;
  const expectedFirst = 0.8 * p1200Series[0] + 0.2 * dailyCashRate;
  const p1200Checks = [
    ['a cash remainder is published as the cash weight', withCash.status === 'ready' && withCash.strategy.cashWeight != null && Math.abs(withCash.strategy.cashWeight - 0.2) < 1e-9],
    ['the declared remainder opens the account scope', withCash.wholeAccountHold === null && withCash.publishedScope === 'whole_account' && withCash.cashTreatment === 'declared_strategy_cash_weight'],
    ['the account return blends sleeve and declared cash', Math.abs(withCash.wholeAccountReturns[0] - expectedFirst) < 1e-12],
    ['over-allocation is still invalid', overAllocated.status === 'blocked' && overAllocated.code === 'strategy-target-weights-invalid'],
    ['a cash remainder without a cash return holds only the account view', cashUnresolved.wholeAccountHold === 'cash-return-unresolved' && cashUnresolved.publishedScope === 'invested_sleeve' && cashUnresolved.status === 'ready'],
    ['a full sleeve keeps the previous hold', fullSleeve.strategy.cashWeight === 0 && fullSleeve.wholeAccountHold === 'strategy-account-scope-not-declared']
  ];
  const failedP1200 = p1200Checks.filter(([, ok]) => !ok).map(([name]) => name);
  if (failedP1200.length) {
    fail(`P1200 strategy cash-weight checks failed: ${failedP1200.join(' | ')} — ${JSON.stringify({ withCash: { status: withCash.status, cashWeight: withCash.strategy && withCash.strategy.cashWeight, hold: withCash.wholeAccountHold, scope: withCash.publishedScope, first: withCash.wholeAccountReturns && withCash.wholeAccountReturns[0] }, over: { status: overAllocated.status, code: overAllocated.code }, unresolved: { hold: cashUnresolved.wholeAccountHold, scope: cashUnresolved.publishedScope }, full: { weight: fullSleeve.strategy && fullSleeve.strategy.cashWeight, hold: fullSleeve.wholeAccountHold } })}`);
  }
  const p1200Workspace = workspaceWithPanels();
  const p1200RiskInput = readFileSync(path.join(root, 'src/ui/panels/portfolio-risk-input.js'), 'utf8');
  // 합 검증은 조립 모듈이, 현금 몫 표기는 셸 패널이 소유한다.
  if (!/declaredWeightSum > 100 \+ 1e-6/.test(p1200RiskInput) || !/est\.strategy\.cashWeight > 0 \? ', 현금 '/.test(p1200Workspace)) {
    fail('P1200 the shell must accept a sub-100% target sum and the panel must publish the cash share');
  }
}
// ── P1258 — 위험 입력 조립 분해: 조립 fixture (QA1986 verify_by) ─────────────────────────────────
// 셸에서 분리된 순수 조립이 입력 자격·returnsMap·구성 스냅샷·estimate 호출까지 한 계약에서 수행하고,
// 보류는 사유 코드로 돌려준다(문구는 셸이 고른다). 무효 입력을 조용히 제외하지 않는다.
{
  const { assembleRiskEstimateInput } = await load('src/ui/panels/portfolio-risk-input.js');
  const p1258Days = ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-07', '2026-09-08'];
  const p1258Series = (base) => Object.fromEntries(p1258Days.map((d, i) => [d, base * (1 + i * 0.01)]));
  const p1258Evidence = (value) => ({ value, ts: '2026-09-25T00:00:00.000Z', source: 'fixture', allowedUse: true });
  const p1258Declarations = { baseCurrency: null, cashCurrency: null, cashReturn: null, riskFreeRate: null, exposurePath: null, rebalancePolicy: null };
  const p1258Input = {
    positions: [{ ticker: 'AAA', qty: 10 }, { ticker: 'BBB', qty: 5 }],
    priceEvidenceMap: { AAA: p1258Evidence(100), BBB: p1258Evidence(50) },
    historyMap: { AAA: p1258Series(100), BBB: p1258Series(50) },
    validTickers: ['AAA', 'BBB'],
    commonDates: p1258Days,
    cashValue: 0,
    declarations: p1258Declarations,
    // 스냅샷 ID는 asOf를 포함한다 — 재현성 검사를 결정적으로 만들려면 관측 시각을 고정한다.
    nowIso: '2026-09-25T00:00:00.000Z'
  };
  const p1258Happy = assembleRiskEstimateInput(p1258Input);
  const p1258Replay = assembleRiskEstimateInput(p1258Input);
  const p1258Missing = assembleRiskEstimateInput({ ...p1258Input, priceEvidenceMap: { AAA: p1258Evidence(100), BBB: { value: null, allowedUse: false } } });
  // 'no-current-value'는 가격 결측(→ missing-current)이 아니라, 가격은 있으나 평가액이 0인 경우다.
  const p1258NoValue = assembleRiskEstimateInput({ ...p1258Input, positions: [{ ticker: 'AAA', qty: 0 }, { ticker: 'BBB', qty: 0 }] });
  const p1258ShortGrid = assembleRiskEstimateInput({ ...p1258Input, commonDates: p1258Days.slice(0, 5) });
  const p1258OverWeight = assembleRiskEstimateInput({
    ...p1258Input,
    declarations: { ...p1258Declarations, exposurePath: 'fixed_target_weight_strategy' },
    positions: [{ ticker: 'AAA', qty: 10, targetWeight: 60 }, { ticker: 'BBB', qty: 5, targetWeight: 60 }]
  });
  const { deriveRiskEstimate } = await load('src/domain/portfolio/risk.js');
  for (const targetWeight of [null, '', '  ', false, undefined, 0, '0']) {
    const strategy = assembleRiskEstimateInput({
      ...p1258Input,
      declarations: { exposurePath: 'fixed_target_weight_strategy', rebalancePolicy: 'daily', cashReturn: 0 },
      positions: [{ ticker: 'AAA', qty: 10, targetWeight: 50 }, { ticker: 'BBB', qty: 5, targetWeight }]
    });
    const direct = deriveRiskEstimate({
      snapshot: strategy.snapshot, returnsMap: strategy.returnsMap,
      exposureHistoryMode: strategy.exposurePath, rebalancePolicy: strategy.rebalancePolicy,
      targetWeights: { AAA: 0.5, BBB: targetWeight }
    });
    const explicitZero = targetWeight === 0 || targetWeight === '0';
    for (const estimate of [strategy.estimate, direct]) {
      if (explicitZero ? estimate.status !== 'ready' : estimate.code !== 'strategy-target-weights-invalid') {
        fail(`v60.25 a missing strategy target holds the risk estimate while declared zero remains valid: ${JSON.stringify(targetWeight)} → ${estimate.status}`);
      }
    }
  }
  const p1258Ok = p1258Happy.ok === true && p1258Happy.minLen === p1258Days.length - 1
    && Array.isArray(p1258Happy.returnsMap?.AAA) && p1258Happy.returnsMap.AAA.length === p1258Days.length - 1
    && p1258Happy.snapshot?.status === 'ready' && p1258Happy.estimate?.status === 'ready'
    && p1258Happy.exposurePath === 'current_composition_retrospective'
    && p1258Happy.strategyTargetWeights === undefined
    && p1258Replay.snapshot?.compositionSnapshotId === p1258Happy.snapshot?.compositionSnapshotId;
  const p1258Holds = p1258Missing.ok === false && p1258Missing.code === 'missing-current' && (p1258Missing.tickers || []).includes('BBB')
    && p1258NoValue.ok === false && p1258NoValue.code === 'no-current-value'
    && p1258ShortGrid.ok === false && p1258ShortGrid.code === 'common-dates-insufficient';
  const p1258Over = p1258OverWeight.ok === true && p1258OverWeight.strategyTargetWeights
    && Object.keys(p1258OverWeight.strategyTargetWeights).length === 0;
  if (!p1258Ok || !p1258Holds || !p1258Over) {
    fail(`P1258 the assembled risk input must qualify, hold with codes, and refuse over-allocation, got ${JSON.stringify({ ok: { ok: p1258Happy.ok, minLen: p1258Happy.minLen, snap: p1258Happy.snapshot?.status, estimate: p1258Happy.estimate?.status, path: p1258Happy.exposurePath, weights: p1258Happy.strategyTargetWeights, replay: p1258Replay.snapshot?.compositionSnapshotId === p1258Happy.snapshot?.compositionSnapshotId }, missing: p1258Missing, noValue: p1258NoValue.code, short: p1258ShortGrid.code, over: p1258OverWeight.strategyTargetWeights })}`);
  }
  // A weight needs today's value, not a live tick. A holding without a decision-grade quote takes the value the
  // valuation screen shows (completed close or delayed quote, in the surface's currency); a stored price still holds.
  const closeSurface = (kind) => ({ currencyState: 'declared-single', baseCurrency: 'USD', rows: [
    { symbol: 'AAA', value: 400, sourceKind: 'completed-close', closeDate: '2026-09-23' }, { symbol: 'AAA', value: 600, sourceKind: 'completed-close', closeDate: '2026-09-24' },
    { symbol: 'BBB', value: 1000, sourceKind: kind, observedAt: '2026-09-24T06:30:00Z' }] });
  const noLive = { ...p1258Input, positions: [{ ticker: 'AAA', qty: 4 }, { ticker: 'AAA', qty: 6 }, { ticker: 'BBB', qty: 5 }], priceEvidenceMap: {} };
  const closeValued = assembleRiskEstimateInput({ ...noLive, surface: closeSurface('delayed-reference-quote') });
  const storedPrice = assembleRiskEstimateInput({ ...noLive, surface: closeSurface('portfolio-state') });
  const liveWins = assembleRiskEstimateInput({ ...p1258Input, surface: closeSurface('completed-close') });
  const closeMembers = closeValued.snapshot?.members || [];
  if (closeValued.ok !== true || closeValued.estimate?.status !== 'ready' || Math.abs(closeMembers.filter((m) => m.ticker === 'AAA').reduce((sum, m) => sum + m.resolvedWeight, 0) - 0.5) > 1e-12
    || closeMembers.find((m) => m.ticker === 'BBB')?.priceSource !== 'delayed-reference-quote' || closeValued.referenceValued?.count !== 2 || closeValued.referenceValued?.date !== '2026-09-23'
    || storedPrice.ok !== false || storedPrice.code !== 'missing-current' || storedPrice.tickers.join() !== 'BBB'
    || liveWins.referenceValued !== null || liveWins.snapshot?.compositionSnapshotId !== p1258Happy.snapshot?.compositionSnapshotId) {
    fail(`v60.16 risk weights must come from the valuation screen's close when no live quote exists, got ${JSON.stringify({ ok: closeValued.ok, code: closeValued.code, ref: closeValued.referenceValued, weights: closeMembers.map((m) => [m.ticker, m.resolvedWeight, m.priceSource]), stored: storedPrice.code, live: liveWins.referenceValued })}`);
  }
  // The risk read-out. A Korea+US book is measured on non-overlapping 5-session returns; CVaR is never below
  // VaR; risk contributions sum to 100%; a shifted (non-synchronous) pair reads its real co-movement on the 5-session basis.
  const { buildRiskReadout, blockReturns, riskContributions } = await load('src/domain/portfolio/risk-readout.js');
  const { _calcSharpe } = await load('src/domain/portfolio/return-stats.js');
  let seed = 7; const rand = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647 - 0.5; };
  const usDaily = Array.from({ length: 250 }, () => rand() * 0.04);
  const krDaily = usDaily.map((_, i) => (i ? usDaily[i - 1] : 0) + rand() * 0.004); // the Korean close follows the previous US session
  const bookDaily = usDaily.map((value, i) => 0.5 * value + 0.5 * krDaily[i]);
  const members = (us, kr) => ({ members: [{ ticker: us, marketValue: 50 }, { ticker: kr, marketValue: 50 }] });
  const mixedRead = buildRiskReadout({ estimate: { publishedReturns: bookDaily }, snapshot: members('SPY', '069500.KS'), returnsMap: { SPY: usDaily, '069500.KS': krDaily }, rfAnnual: 0.03 });
  const sameRead = buildRiskReadout({ estimate: { publishedReturns: bookDaily }, snapshot: members('SPY', 'QQQ'), returnsMap: { SPY: usDaily, QQQ: krDaily }, rfAnnual: 0.03 });
  const blocks = blockReturns([0.1, 0.1, -0.5, 0.2, 0.1], 2);
  const shares = riskContributions([{ ticker: 'A', weight: 0.5 }, { ticker: 'B', weight: 0.5 }], { A: [0.02, -0.02, 0.02, -0.02], B: [0.01, -0.01, 0.01, -0.01] });
  if (mixedRead.sessions !== 5 || mixedRead.n !== 50 || mixedRead.dailyN !== 250 || sameRead.sessions !== 1 || sameRead.n !== 250
    || !(Math.abs(sameRead.corr.matrix[0][1]) < 0.25) || !(mixedRead.corr.matrix[0][1] > 0.6)
    || !(mixedRead.cvar95 >= mixedRead.var95) || !(sameRead.cvar95 >= sameRead.var95)
    || Math.abs(mixedRead.contributions.reduce((sum, row) => sum + row.contributionPct, 0) - 100) > 1e-9
    || Math.abs(mixedRead.sharpe - _calcSharpe(blockReturns(bookDaily, 5), 0.03, 252 / 5)) > 1e-12 || Math.abs(sameRead.sharpe - _calcSharpe(bookDaily, 0.03)) > 1e-12
    || blocks.length !== 2 || Math.abs(blocks[0] - (1.1 * 0.5 - 1)) > 1e-12 || Math.abs(blocks[1] - (1.2 * 1.1 - 1)) > 1e-12
    || Math.abs(shares[0].contributionPct - 200 / 3) > 1e-9 || shares[0].ticker !== 'A') {
    fail(`v60.16 the risk read-out must measure a Korea+US book on 5-session returns with CVaR and contributions, got ${JSON.stringify({ mixed: [mixedRead.sessions, mixedRead.n, mixedRead.corr?.matrix[0][1], mixedRead.var95, mixedRead.cvar95], same: [sameRead.sessions, sameRead.n, sameRead.corr?.matrix[0][1]], blocks, shares })}`);
  }
  // 실질 분산 is the book's own concentration (effective number of holdings); the bond test is its own line,
  // 채권 완충, and a book without bonds is not judged on it. A 30-stock equal-weight book used to read 기준 밖.
  const { portfolioCriteria } = await load('src/ui/components/portfolio-checklist.js');
  const criteria = (rows, types) => {
    const model = portfolioCriteria({ surface: { rows, currencyState: 'declared-single', baseCurrency: 'USD' }, root: {}, checks: { breakdowns: { types }, checks: [] } });
    return Object.fromEntries(model.items.map((item) => [item.id, item]));
  };
  const even = criteria(Array.from({ length: 30 }, (_, i) => ({ symbol: `S${i}`, value: 100, sector: 'Technology' })), [{ name: '개별 주식', value: 3000 }]);
  const lumped = criteria([{ symbol: 'AAA', value: 900, sector: 'Technology' }, { symbol: 'BBB', value: 100, sector: 'Energy' }], [{ name: '개별 주식', value: 1000 }]);
  const fund = criteria([{ symbol: 'QQQ', value: 900, sector: 'ETF' }, { symbol: 'BBB', value: 100, sector: 'Energy' }], [{ name: 'ETF', value: 900 }, { name: '개별 주식', value: 100 }]);
  if (even.spread?.ok !== true || even.cushion?.ok !== null || even.cushion?.held !== '채권 없음' || even.cushion?.label !== '채권 완충' || lumped.spread?.ok !== false || fund.spread?.ok !== null || fund.spread?.held !== 'ETF 구성 미확인') {
    fail(`v60.16 실질 분산 must read the book's concentration and leave a bond-less book unjudged on 채권 완충, got ${JSON.stringify({ even: [even.spread?.ok, even.cushion?.ok, even.cushion?.held], lumped: lumped.spread?.ok, fund: [fund.spread?.ok, fund.spread?.held] })}`);
  }
  // The backtest lab's start. The December before the start year is the base month (the start year has twelve
  // months); the start weights use the traded close and the USD/KRW month-end of that month, not today's declared rate.
  const { buildPortfolioBacktestLab } = await load('src/domain/portfolio/backtest.js');
  const monthly = (growth, rawFactor = 1) => {
    const timestamps = []; const adjustedCloses = []; const closes = []; let value = 100;
    for (let y = 2019; y <= 2026; y++) for (let mo = 0; mo < 12 && !(y === 2026 && mo > 9); mo++) { timestamps.push(Date.UTC(y, mo + 1, 0, 21) / 1000); value *= 1 + growth(mo); adjustedCloses.push(value); closes.push(value * rawFactor); }
    return { timestamps, adjustedCloses, closes, backtestEligible: true, backtestPriceBasis: 'adjusted-close' };
  };
  const labPrices = { AAA: monthly((mo) => (mo % 2 ? 0.03 : -0.01), 2), BBB: monthly(() => 0.005), SPY: monthly((mo) => (mo % 3 ? 0.02 : -0.02)) };
  const labAt = { startYear: 2020, rebalanceType: 'annual', asOfMs: Date.UTC(2026, 10, 14) };
  const labRun = buildPortfolioBacktestLab(labPrices, [{ ticker: 'AAA', qty: 1 }, { ticker: 'BBB', qty: 1 }], labAt);
  const decAdj = (ticker) => labPrices[ticker].adjustedCloses[11];
  const rawWeight = 2 * decAdj('AAA') / (2 * decAdj('AAA') + decAdj('BBB'));
  const fxAtStart = { usdkrw: Object.fromEntries(labPrices.AAA.timestamps.map((ts, i) => [new Date(ts * 1000).toISOString().slice(0, 10), i === 11 ? 1000 : 1500])) };
  const krwLab = { ...labAt, baseCurrency: 'KRW', fxLegs: [{ from: 'USD', to: 'KRW', rate: 1500, observedAt: '2026-11-13T00:00:00Z', source: 'fixture' }] };
  const krwPositions = [{ ticker: 'AAA', qty: 1, currency: 'USD' }, { ticker: 'BBB', qty: 1000, currency: 'KRW' }];
  const withSeries = buildPortfolioBacktestLab(labPrices, krwPositions, { ...krwLab, fxSeries: fxAtStart });
  const withoutSeries = buildPortfolioBacktestLab(labPrices, krwPositions, krwLab);
  const startFxWeight = (rate) => 2 * decAdj('AAA') * rate / (2 * decAdj('AAA') * rate + 1000 * decAdj('BBB'));
  if (labRun.ok !== true || labRun.settings.startMonth !== '2019-12' || labRun.annualRows[0].label !== '2020' || labRun.annualRows[0].months !== 12
    || labRun.settings.startWeightPriceBasis !== 'raw-close' || Math.abs(labRun.weights.AAA - rawWeight) > 1e-12
    || labRun.settings.turnoverMeasured !== true || labRun.settings.turnoverCosted !== false || !labRun.promotionBlockers.includes('turnover-measured-not-costed')
    || !labRun.warnings.some((line) => line.includes('첫 달(2019-12)부터')) || labRun.warnings.some((line) => line.includes('상장일 이후부터'))
    || withSeries.currencyAxis?.compositionFx?.basis !== 'start-month-end-series' || Math.abs(withSeries.weights.AAA - startFxWeight(1000)) > 1e-12
    || withoutSeries.currencyAxis?.compositionFx?.basis !== 'declared-rate-as-of-run' || Math.abs(withoutSeries.weights.AAA - startFxWeight(1500)) > 1e-12 || !withoutSeries.warnings.some((line) => line.includes('지금 선언된 환율로 환산'))) {
    fail(`v60.16 the backtest lab must start on the prior December with traded-close, start-month-FX weights, got ${JSON.stringify({ start: labRun.settings?.startMonth, first: labRun.annualRows?.[0]?.label, basis: labRun.settings?.startWeightPriceBasis, weight: labRun.weights?.AAA, fx: [withSeries.currencyAxis?.compositionFx, withSeries.weights?.AAA, withoutSeries.currencyAxis?.compositionFx, withoutSeries.weights?.AAA] })}`);
  }
}
// ── P1192 — 완료 컷 행의 previous-completed-close 경계 ──────────────────────────────────────
// 행의 완료 컷을 넘는 스탬프는 그 행에 실릴 수 없다. 값은 실제 확정 종가이므로 버리지 않고
// 직전 bar 경계로 앉히고, 그마저 컷을 넘으면 값을 싣지 않는다 — 시각만 바꾸는 위장은 금지다.
{
  const { boundPreviousCloseToCut } = await load('scripts/fetch-data.mjs');
  const cut = '2026-09-23T23:00:00.000Z';
  const quoteMap = (observedAt, previousBarOpenedAt) => ({
    '^GSPC': { observedAt: '2026-09-23T20:36:00.000Z', observationRelation: 'latest-completed-close', observedAtSource: 'provider-current' },
    'DX-Y.NYB': { observedAt, previousBarOpenedAt, observationRelation: 'previous-completed-close', observedAtSource: 'provider-previous-close' }
  });
  const bounded = { bySym: { '^GSPC': 1, 'DX-Y.NYB': 2 }, bySymQuote: quoteMap('2026-09-24T00:16:00.000Z', '2026-09-23T04:00:00.000Z') };
  const adjusted = boundPreviousCloseToCut({ ...bounded, cycleEnd: cut });
  const kept = bounded.bySymQuote['DX-Y.NYB'];
  if (adjusted.adjusted.length !== 1 || adjusted.dropped.length !== 0 || bounded.bySym['DX-Y.NYB'] !== 2
    || kept.observedAt !== '2026-09-23T04:00:00.000Z' || kept.observedAtBoundary !== 'previous-bar-open'
    || kept.observedAtCandidate !== '2026-09-24T00:16:00.000Z'
    || kept.observationRelation !== 'previous-completed-close' || kept.observedAtSource !== 'provider-previous-close'
    || !(Date.parse(kept.observedAt) <= Date.parse(cut)) || !(bounded.bySym['^GSPC'] === 1)) {
    fail(`P1192 a previous-close boundary that exceeds the row cut must fall back to the previous bar, keep the value and the previous-close relation, got ${JSON.stringify({ adjusted: adjusted.adjusted, kept, value: bounded.bySym['DX-Y.NYB'] })}`);
  }
  const droppedFixture = { bySym: { '^GSPC': 1, 'DX-Y.NYB': 2 }, bySymQuote: quoteMap('2026-09-24T00:16:00.000Z', '2026-09-23T23:30:00.000Z') };
  const droppedResult = boundPreviousCloseToCut({ ...droppedFixture, cycleEnd: cut });
  if (droppedResult.dropped.join(',') !== 'DX-Y.NYB' || droppedFixture.bySym['DX-Y.NYB'] !== null || 'DX-Y.NYB' in droppedFixture.bySymQuote) {
    fail(`P1192 a row must not carry a previous close whose candidates all fall after its cut, got ${JSON.stringify({ dropped: droppedResult.dropped, value: droppedFixture.bySym['DX-Y.NYB'] })}`);
  }
  const untouched = { bySym: { 'DX-Y.NYB': 3 }, bySymQuote: quoteMap('2026-09-23T04:00:00.000Z', '2026-09-22T04:00:00.000Z') };
  const untouchedResult = boundPreviousCloseToCut({ ...untouched, cycleEnd: cut });
  if (untouchedResult.adjusted.length !== 0 || untouchedResult.dropped.length !== 0
    || untouched.bySymQuote['DX-Y.NYB'].observedAt !== '2026-09-23T04:00:00.000Z'
    || untouched.bySymQuote['DX-Y.NYB'].observedAtBoundary !== undefined || untouched.bySym['DX-Y.NYB'] !== 3) {
    fail(`P1192 a previous close inside the cut must pass through untouched, got ${JSON.stringify({ untouched: untouchedResult, quote: untouched.bySymQuote['DX-Y.NYB'] })}`);
  }
}
{
  const { deriveSecReport } = await load('src/domain/fundamental/sec-report.js');
  const report = deriveSecReport({ symbol: 'AAPL', entityName: 'Apple', form: '10-K', coverage: ['revenue', 'margin', 'pe'], revenue: 100, margin: 25, pe: 30, sourceTier: 'official-regulator' });
  if (report.modelVersion !== 'sec-report.v3' || report.status !== 'current' || report.metrics.length !== 3 || report.sourceKind !== 'official-regulator' || report.freshness.state !== 'unknown' || report.decisionEligible !== false || report.pointInTime.status !== 'unavailable') fail(`sec-report: complete official record drifted, got ${JSON.stringify(report)}`);
  const producerAnomaly = deriveSecReport({ symbol: 'AAPL', coverage: ['revenue', 'unknown'], revenue: 100, anomaly: true, anomalies: [] });
  if (producerAnomaly.status !== 'quarantined' || !producerAnomaly.anomalies.includes('producer-flagged-anomaly') || producerAnomaly.coverage.includes('unknown')) fail(`sec-report: producer anomaly or unknown coverage escaped quarantine, got ${JSON.stringify(producerAnomaly)}`);
  const pitReport = deriveSecReport({ symbol: 'AAPL', form: '10-K/A', acceptedAt: '2026-08-01T20:30:00Z', coverage: ['revenue'], revenue: 100, pit: { status: 'accepted-time', observationCount: 4, acceptedTimeCount: 4 } });
  if (pitReport.pointInTime.status !== 'accepted-time' || pitReport.pointInTime.observationCount !== 4 || pitReport.pointInTime.acceptedTimeCount !== 4 || pitReport.filingMetadata.acceptedAt !== '2026-08-01T20:30:00Z') fail(`sec-report: PIT metadata contract drifted, got ${JSON.stringify(pitReport)}`);
  const missing = deriveSecReport({ coverage: ['revenue'], revenue: null });
  if (missing.status !== 'unavailable' || missing.metrics.length !== 0) fail(`sec-report: null fact must remain unavailable, got ${JSON.stringify(missing)}`);
  const recent = deriveSecReport({ symbol: 'NVDA', coverage: ['revenue'], revenue: 10, observedAt: new Date().toISOString(), allowedUse: 'decision' });
  if (recent.freshness.state !== 'current' || recent.decisionEligible !== true) fail(`sec-report: current filing freshness drifted, got ${JSON.stringify(recent)}`);
  const old = deriveSecReport({ symbol: 'NVDA', coverage: ['revenue'], revenue: 10, observedAt: '2022-01-01', allowedUse: 'decision' });
  if (old.freshness.state !== 'historical' || old.freshness.ageDays == null || old.decisionEligible !== false) fail(`sec-report: historical filing must fail closed, got ${JSON.stringify(old)}`);
}

// A late canonical close must re-derive analysis with or without a bridge.
{
  const { createAIOArchitecture } = await load('src/app/bootstrap.js');
  const { createMarketSnapshot, validateMarketSnapshot, TIER_0_INSTRUMENTS } = await load('src/data/contracts/market-snapshot.js');
  const { createRuntimeReaders } = await load('src/data/runtime-readers.js');
  const { computeTradingScoreModel } = await load('src/domain/market/signal/trading-score.js');
  const now = Date.parse('2026-09-30T02:00:00Z');
  const observedAt = '2026-09-29T20:00:00Z';
  const values = { '^GSPC': 7670, '^VIX': 16, '^TNX': 4.2, 'DX-Y.NYB': 101, 'CL=F': 70 };
  const snapshot = createMarketSnapshot({ status: 'published', revision: 'P1345-late-close', generatedAt: observedAt,
    attemptedAt: observedAt, lastSuccessfulAt: observedAt, source: 'P1345-fixture',
    coverage: { required: TIER_0_INSTRUMENTS.length, observed: TIER_0_INSTRUMENTS.length },
    quotes: TIER_0_INSTRUMENTS.map((identity) => ({ ...identity, value: values[identity.instrumentId] ?? 100,
      observedAt, fetchedAt: observedAt, source: 'P1345-fixture', sourceKind: 'T3_PUBLIC_DELAYED',
      session: 'MARKET_CLOSED', quality: 'CLOSED_CURRENT', valueBasis: 'regular-session-close', changePct: 0 })) });
  const validation = validateMarketSnapshot(snapshot);
  if (!validation.ok) fail(`P1345: invalid late-close fixture ${validation.errors.join('|')}`);
  for (const withBridge of [true, false]) {
    const runtimeRoot = new EventTarget();
    const timers = new Map();
    let nextTimer = 0;
    let resolveFetch;
    Object.assign(runtimeRoot, { location: { hash: '#home' }, visibilityState: 'visible',
      getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], _liveData: {},
      _aioHistory: Array.from({ length: 200 }, (_, i) => ({ date: new Date(Date.parse('2026-09-29T00:00:00Z') - (199-i)*86400000).toISOString().slice(0,10), spx: 7000 })),
      setTimeout: (task, delay) => { const id = ++nextTimer; timers.set(id, { task, delay }); return id; },
      clearTimeout: (id) => timers.delete(id),
      AIO: { getTradingDecisionInputEvidence: () => ({ rows: [['dxy-dollar',101],['tnx-yield',4.2],['fg-sentiment',34],['hy-spread-bp',320]]
        .map(([id,value]) => ({ id, value, observedAt, source: 'P1345-fixture' })) }) } });
    runtimeRoot.document = runtimeRoot;
    if (withBridge) runtimeRoot._aioSetLiveData = (symbol, quote) => { runtimeRoot._liveData[symbol] = quote; return true; };
    const architecture = createAIOArchitecture({ root: runtimeRoot, documentRef: runtimeRoot, now: () => now,
      fetchImpl: () => new Promise((resolve) => { resolveFetch = resolve; }) });
    const stop = architecture.start();
    try {
      const before = architecture.getState().analysis.signal.score;
      await Promise.resolve();
      if (typeof resolveFetch !== 'function') fail('P1345: canonical snapshot fetch did not start');
      resolveFetch({ ok: true, status: 200, json: async () => snapshot });
      const loaded = await stop.ready;
      const after = architecture.getState().analysis.signal.score;
      const expected = computeTradingScoreModel(createRuntimeReaders({ root: runtimeRoot, now: () => now }).readTradingScoreInputs()).total;
      runtimeRoot.computeTradingScore = () => ({ total: 99 }); // Stale legacy cache must not feed sentiment.
      if (createRuntimeReaders({ root: runtimeRoot, now: () => now }).readSentiment().tradingScoreTotal !== expected) fail('P1357 sentiment must derive the canonical current inputs before analysis sync');
      runtimeRoot.computeTradingScore = () => ({ total: 99 }); // Stale legacy cache must not feed sentiment.
      if (createRuntimeReaders({ root: runtimeRoot, now: () => now }).readSentiment().tradingScoreTotal !== expected) fail('P1357 sentiment must derive the canonical current inputs before analysis sync');
      if (before !== null || loaded.ok !== true || typeof after !== 'number' || !Number.isFinite(after) || after !== expected)
        fail(`P1345: late close left analysis stale ${JSON.stringify({ withBridge, before, after, expected, ok: loaded.ok })}`);
    } finally { stop(); }
    if (timers.size) fail('P1345: late snapshot fixture leaked startup timers');
  }
}

// ── bootstrap.js (stop cancels late startup publication) ─────────────────────────────────────
{
  const { createAIOArchitecture } = await load('src/app/bootstrap.js');
  const runtimeRoot = new EventTarget();
  const timers = new Map();
  let nextTimer = 0;
  let resolveFetch;
  runtimeRoot.setTimeout = (task, delay) => {
    const id = ++nextTimer;
    timers.set(id, { task, delay });
    return id;
  };
  runtimeRoot.clearTimeout = (id) => timers.delete(id);
  runtimeRoot.location = { hash: '#home' };
  runtimeRoot.document = runtimeRoot;
  runtimeRoot.visibilityState = 'visible';
  runtimeRoot.getElementById = () => null;
  runtimeRoot.querySelector = () => null;
  runtimeRoot.querySelectorAll = () => [];
  const fetchImpl = () => new Promise((resolve) => { resolveFetch = resolve; });
  const architecture = createAIOArchitecture({ runtimeRoot, root: runtimeRoot, documentRef: runtimeRoot, now: () => Date.parse('2026-09-01T00:00:00Z'), fetchImpl });
  let lateSnapshotEvents = 0;
  runtimeRoot.addEventListener('aio:marketSnapshot', () => { lateSnapshotEvents += 1; });
  const stop = architecture.start();
  const beforeStop = architecture.getState().marketSnapshot;
  stop();
  stop();
  await Promise.resolve();
  resolveFetch({ ok: true, status: 200, json: async () => ({ schemaVersion: 'market-snapshot.v1', status: 'published', revision: 'late-fixture', generatedAt: '2026-09-01T00:00:00Z', quotes: [] }) });
  await stop.ready;
  await Promise.resolve();
  for (const { task } of [...timers.values()]) task();
  await Promise.resolve();
  if (architecture.getState().marketSnapshot !== beforeStop || lateSnapshotEvents !== 0 || timers.size !== 0) {
    fail(`bootstrap: stop allowed late startup publication: ${JSON.stringify({ lateSnapshotEvents, pendingTimers: timers.size })}`);
  }
}

// ── v58.77 pipeline audit RUNTIME-01: a failed first snapshot read recovers on the next announced revision ──────
{
  const { createAIOArchitecture } = await load('src/app/bootstrap.js');
  const runtimeRoot = new EventTarget();
  runtimeRoot.setTimeout = () => 0;
  runtimeRoot.clearTimeout = () => {};
  runtimeRoot.location = { hash: '#home' };
  runtimeRoot.document = runtimeRoot;
  runtimeRoot.visibilityState = 'visible';
  runtimeRoot.getElementById = () => null;
  runtimeRoot.querySelector = () => null;
  runtimeRoot.querySelectorAll = () => [];
  const realSnapshot = JSON.parse(readFileSync(new URL('../public-data/market-snapshot.json', import.meta.url), 'utf8'));
  let snapshotReads = 0;
  const fetchImpl = async (url) => {
    if (!/market-snapshot\.json/.test(String(url))) return { ok: false, status: 404, json: async () => ({}) };
    snapshotReads += 1;
    if (snapshotReads === 1) return { ok: false, status: 503, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ ...realSnapshot, revision: 'rev-2' }) };
  };
  const architecture = createAIOArchitecture({ runtimeRoot, root: runtimeRoot, documentRef: runtimeRoot, now: () => Date.parse(realSnapshot.generatedAt), fetchImpl });
  const stop = architecture.start();
  await stop.ready;
  const before = architecture.getState().marketSnapshot;
  runtimeRoot._serverDataMeta = { marketSnapshotRevision: 'rev-2' };
  runtimeRoot.dispatchEvent(new Event('aio:serverDataLoaded'));
  for (let i = 0; i < 20 && architecture.getState().marketSnapshot?.revision !== 'rev-2'; i += 1) await new Promise((resolve) => setImmediate(resolve));
  const after = architecture.getState().marketSnapshot;
  stop();
  if (before !== null || after?.revision !== 'rev-2' || snapshotReads !== 2) fail(`v58.77 RUNTIME-01 a failed first snapshot must retry on an announced revision: ${JSON.stringify({ before: before?.revision || null, after: after?.revision || null, snapshotReads })}`);
}

// ── P1389/P1390: briefing connected read + schedule ─────────────────────────────────────────
{
  const { buildMarketRead, buildCloseSeries } = await load('src/domain/briefing/market-read.js');
  const { buildBriefingSchedule } = await load('src/domain/briefing/schedule.js');
  const day = (i) => new Date(Date.UTC(2026, 6, 1) + i * 86400000).toISOString().slice(0, 10);
  const rows = Array.from({ length: 260 }, (_, i) => ({ date: day(i), spx: 7000 + i * 3, tnx: i === 10 ? 0 : 4.6 + i * 0.0025 + (i > 254 ? (i - 254) * 0.04 : 0), breadth50: 26, vix: 16, gold: 4400 - i, nasdaq: 26000 + i * 4 }));
  const last = day(259);
  const read = buildMarketRead({ history: rows, credit: { hyBp: 308, hyAsOf: last, fg: 28, fgAsOf: last, hyDelta5Bp: null } });
  const ids = read.statements.map((row) => row.id);
  if (!read.available || !ids.includes('narrow-rally') || !ids.includes('fear-without-credit-stress')) fail(`P1389 briefing read missed cross-asset statements: ${ids}`);
  if (buildCloseSeries(rows, 'tnx').some((point) => point.value === 0)) fail('P1389 a zero yield is a producer gap, not a close');
  // A Saturday live F&G reading re-dated to Friday never replaces that Friday's historical-graph close.
  const fgRows = [
    { date: '2026-10-16', fg: 22.07, fieldMeta: { fg: { observedAt: '2026-10-16T00:00:00.000Z', allowedUse: 'reference-history' } } },
    { date: '2026-10-17', fg: 18, fieldMeta: { fg: { observedAt: '2026-10-16T23:59:49.000Z', allowedUse: 'reference' } } }
  ];
  if (buildCloseSeries(fgRows, 'fg').find((point) => point.date === '2026-10-16')?.value !== 22.07) fail('v58.74 a live F&G reading must not overwrite the historical close for its day');
  if (/HY 5일/.test(read.statements.find((row) => row.id === 'fear-without-credit-stress').text)) fail('P1389 a missing HY change must not print as 0bp');
  if (ids.some((id) => ['real-yield-led', 'breakeven-led', 'bear-steepening', 'bear-flattening', 'bull-steepening', 'bull-flattening'].includes(id))) fail('P1390 rate decomposition must stay silent without FRED inputs');
  const decomposed = buildMarketRead({ history: rows, credit: { hyBp: 308, hyAsOf: last, fg: 28, fgAsOf: last }, rates: { asOf: last, realYield10Delta5: 0.14, breakeven10Delta5: 0.03, dgs2Delta5: -0.02, dgs10Delta5: 0.17 } }).statements.map((row) => row.id);
  if (!decomposed.includes('real-yield-led') || !decomposed.includes('bear-steepening')) fail(`P1390 rate decomposition rules did not fire: ${decomposed}`);
  // The real/breakeven split ends on the FRED date; a day behind the 10-year quote, the sentence names its own window.
  const splitText = (asOf) => buildMarketRead({ history: rows, credit: { hyBp: 308, hyAsOf: last, fg: 28, fgAsOf: last }, rates: { asOf, realYield10Delta5: 0.14, breakeven10Delta5: 0.03 } }).statements.find((row) => row.id === 'real-yield-led')?.text || '';
  const priorSession = buildCloseSeries(rows, 'tnx').at(-2).date;
  const dated = (date) => `10년물 ${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}까지 5거래일 변화 중`;
  if (!splitText(last).startsWith(dated(last)) || !splitText(priorSession).startsWith(dated(priorSession))) fail(`v60.16 a split a session behind names its window: ${splitText(last)} | ${splitText(priorSession)}`);
  const texts = [read.headline, ...read.points.map((row) => row.text), ...read.drivers.flatMap((row) => row.reads.map((statement) => statement.text))];
  if (!read.headline || new Set(texts).size !== texts.length) fail('P1389 a statement must appear once on the page');
  // A driver card for an asset the move chart draws carries only its level; the archived fact keeps the moves.
  const cardValues = Object.fromEntries(read.drivers.flatMap((row) => row.values));
  const chartedLabels = read.moves.map((row) => row.label);
  if (!chartedLabels.includes('S&P 500') || !chartedLabels.includes('미 10년물') || chartedLabels.some((label) => /1일|5일/.test(cardValues[label] || ''))) fail(`v57.77 driver cards must not repeat the chart's 1-day/5-day moves: ${JSON.stringify(cardValues)}`);
  if (!/^[\d,.]+$/.test(cardValues['S&P 500'] || '')) fail(`v57.77 the S&P 500 card shows only its level: ${cardValues['S&P 500']}`);
  if (!/^[\d.]+%$/.test(cardValues['미 10년물'] || '')) fail(`v57.77 the 10-year card shows only its yield: ${cardValues['미 10년물']}`);
  const archived = Object.fromEntries(read.facts.map((fact) => [fact.label, fact.value]));
  if (!/\(1일 .*, 5일 .*\)/.test(archived['S&P 500'] || '') || !/^[\d.]+% \(1일 [^)]*bp, 5일 [^)]*bp\)$/.test(archived['미 10년물'] || '')) fail(`v57.77 archived facts keep the level with its moves (bp for the 10-year): ${JSON.stringify(archived)}`);

  // One basis, missing is not a reading, stale inputs are excluded, observation apart from interpretation.
  const { buildMarketRegime, alignInput } = await load('src/domain/briefing/market-read.js');
  const { buildSentimentModel, termRatioDistance, sentimentCounter } = await load('src/domain/market/sentiment/sentiment-model.js');
  const sparse = buildMarketRegime({ history: [{ date: '2026-09-30', spx: 6600, wti: 70 }] });
  if (sparse.overall !== '판정 보류' || sparse.axes.find((row) => row.id === 'commodities').state === 'favorable') fail(`P1399 one S&P and one WTI value produced a verdict: ${sparse.overall}`);
  // A held verdict has no hero sentence; a full one has one plain sentence without rule brackets.
  if (sparse.heroLine != null) fail(`v58.56 a held verdict must not carry a hero line: ${sparse.heroLine}`);
  {
    const fullRegime = buildMarketRegime({ history: rows, credit: { hyBp: 308, hyAsOf: last } });
    const hero = fullRegime.heroLine || '';
    if (!hero || hero.length > 45 || /[()]|\d/.test(hero) || (hero.match(/[.?!]/g) || []).length !== 1) fail(`v58.56 the 오늘 hero must be one plain sentence: ${hero}`);
  }
  if (!/^(양호|다소|중립|부담|방어|경계|혼조|대체로)/.test(buildMarketRegime({ history: rows, credit: { hyBp: 308, hyAsOf: last } }).overall)) fail('P1399 a full history must still produce a verdict');
  // P1399 (the synthesis sentence became the tally of state words): no input is no state, never a balanced or calm one.
  { const empty = buildSentimentModel({}); if (empty.tally.length || empty.cards.some((card) => card.state)) fail(`P1399 no sentiment input must not read as balanced: ${JSON.stringify(empty.tally)}`); }
  {
    // v60.30 → v60.31: the VIX term distance follows its printed value — 1.00 is at the edge, not "near" it; below is the
    // distance to the edge, above the margin over it.
    const terms = [0.97, 0.998, 1.03].map(termRatioDistance);
    if (terms.some((line) => /차이/.test(line)) || !/역전 기준 1\.00까지 \+0\.03$/.test(terms[0]) || terms[1] !== '역전 기준 1.00' || !/역전 기준 1\.00 대비 \+0\.03$/.test(terms[2])) {
      fail(`v60.30 VIX term ratio distance must follow below/at/above 1: ${JSON.stringify(terms)}`);
    }
  }
  // x-bookmarks 2026-10-18: the term card carries VIX ÷ √252 as the implied one-sigma daily move, on the ratio's own date.
  const vixRows = Array.from({ length: 10 }, (_, i) => ({ date: `2026-10-${String(i + 1).padStart(2, '0')}`, spx: 6600, vix: 22.2, vix3m: 20 }));
  if (!/VIX 22\.20 → S&P 500 하루 약 ±1\.4%/.test(buildSentimentModel({ history: vixRows }).cards.find((card) => card.id === 'term')?.change || '')
    || /하루 약/.test(buildSentimentModel({}).cards.find((card) => card.id === 'term')?.change || '')) fail('x-bookmarks 2026-10-18: the VIX term card must show the implied daily move only when VIX is measured');
  {
    // F&G alone claims nothing about credit — the tally names only measured cards, and the counter line
    // reads the credit axis only when the regime measured it.
    const alone = buildSentimentModel({ credit: { fg: 20, fgAsOf: '2026-09-30' }, history: [{ date: '2026-09-30', spx: 6600 }] });
    const fearRegime = { watchAxes: [{ id: 'sentiment', state: 'burden', evidence: [['판정 사유', '공포 쪽 쏠림 (4/4)']] }], axes: [{ id: 'credit', title: '신용', state: 'unknown', stateLabel: '확인 불가', evidence: [] }] };
    if (alone.tally.some((item) => /신용|스프레드/.test(item)) || sentimentCounter({ model: alone, regime: fearRegime }) !== null) fail(`P1399 F&G alone must not claim credit stress: ${JSON.stringify(alone.tally)}`);
  }
  {
    const { PAGE_SOURCES } = await load('src/ui/components/page-sources.js');
    const { BREADTH_GROUPS, buildBreadthCards } = await load('src/ui/components/breadth-board.js');
    if (!PAGE_SOURCES.breadth?.length || !PAGE_SOURCES.sentiment?.length) fail('v57.77 breadth and sentiment need a 데이터 출처 entry');
    const model = buildSentimentModel({});
    if ('aaiiNote' in model) fail('v57.77 the always-null sentiment aaiiNote must stay retired');
    if (model.cards.some((card) => card.source)) fail('v57.77 sentiment cards must not carry hover-only providers');
    for (const id of ['composite']) {
      const card = model.cards.find((row) => row.id === id);
      if (!card || !card.rules || card.note.length > 90 || /\d{3}bp/.test(card.note)) fail(`v57.77 ${id} note must be one short line with the thresholds in rules: ${card?.note}`);
    }
    if (model.cards.some((row) => row.id === 'hy')) fail('v59.51 credit is read once, on the market-state credit axis; the sentiment page must not repeat an HY card');
    const breadthIds = new Set(buildBreadthCards([]).map((card) => card.id));
    if (BREADTH_GROUPS.map((group) => group.lead).join(',') !== 'b50,hl,dd' || BREADTH_GROUPS.some((group) => !breadthIds.has(group.lead))) fail('v59.51 breadth group leads must be b50, hl, dd');
    if (buildBreadthCards([]).some((card) => card.source)) fail('v57.77 breadth cards must not carry hover-only conventions');
  }
  const intraday = [...rows, { date: day(260), breadth50: 80, fieldMeta: { breadth50: { observedAt: `${day(260)}T13:30:00.000Z` } } }];
  if (buildMarketRead({ history: intraday }).drivers[0].values.some(([label, value]) => label === '50일선 위 종목' && value === '80%')) fail('P1399 an observation after the S&P 500 close basis must be dropped');
  const staleHy = buildMarketRegime({ history: rows, credit: { hyBp: 300, hyAsOf: day(240), hyDelta5Bp: -3 } }).axes.find((row) => row.id === 'credit');
  // The exclusion is the 판정 사유 row (fixed vocabulary, with the observation it set aside), not a sentence.
  if (staleHy.state !== 'unknown' || !staleHy.evidence.some(([label, value]) => label === '판정 사유' && /^기준일과 다른 관측이라 판정 제외 \(최근 관측 /.test(value))) fail(`P1399 a stale HY reading must be excluded: ${staleHy.state} ${JSON.stringify(staleHy.evidence)}`);
  if (alignInput('2026-09-29', '2026-09-30').status !== 'lagged' || alignInput('2026-10-01T13:51:11Z', '2026-09-30').status !== 'ahead' || alignInput('2026-09-30T00:00:00.000Z', '2026-09-30').status !== 'aligned') fail('P1399 input alignment states wrong');
  const smallcap = buildMarketRead({ history: rows.map((row, i) => ({ ...row, rut: 2400 - i * 4 })), credit: { hyBp: 300, hyAsOf: last, hyDelta5Bp: -2 } }).statements.find((row) => row.id === 'smallcap-lags');
  if (!smallcap || /원인은/.test(smallcap.text) || !/그럴듯한 설명/.test(smallcap.reading || '')) fail('P1399 an interpretation must be worded as a hypothesis apart from the observation');
  const { isSessionComplete } = await import('./fetch-data.mjs');
  {
    // Headlines are translated once in Actions — last run's translation reused, only new English titles
    // asked, a reply that is not a matching Korean list leaves titleKo unset.
    const { translateHeadlines } = await import('./fetch-data.mjs');
    const items = [{ title: 'Fed holds rates' }, { title: 'Oil jumps 5%' }, { title: '코스피 급반등' }];
    let asked = null;
    const done = await translateHeadlines(items, { previous: [{ title: 'Fed holds rates', titleKo: '연준 금리 동결' }], request: async (prompt) => { asked = prompt; return { text: '["유가 5% 급등"]' }; } });
    const bad = [{ title: 'Gold rises' }];
    await translateHeadlines(bad, { request: async () => ({ text: '["Gold rises"]' }) });
    if (items[0].titleKo !== '연준 금리 동결' || items[1].titleKo !== '유가 5% 급등' || items[2].titleKo || done.reused !== 1 || done.translated !== 1 || /Fed holds/.test(asked) || bad[0].titleKo) fail(`v57.55 review: headline translation reuse/new/guard wrong ${JSON.stringify({ items, done, bad })}`);
  }
  // v60.73: an early close (11/27, 13:00 ET) completes the same 15-minute buffer after that day's close, not at 16:15.
  if (!isSessionComplete('2026-11-27', 'us', Date.parse('2026-11-27T18:20:00Z')) || isSessionComplete('2026-11-27', 'us', Date.parse('2026-11-27T18:05:00Z')) || isSessionComplete('2026-11-25', 'us', Date.parse('2026-11-25T18:20:00Z'))) fail('v60.73 early-close completion: 13:15 ET on a half day, 16:15 on a regular day');
  if (isSessionComplete('2026-10-01', 'us', Date.parse('2026-10-01T13:52:00Z')) || !isSessionComplete('2026-10-01', 'us', Date.parse('2026-10-01T20:30:00Z')) || !isSessionComplete('2026-09-30', 'us', Date.parse('2026-10-01T13:52:00Z'))) fail('P1399 an in-session bar must not count as a completed close');
  const nowMs = Date.parse('2026-10-02T01:00:00Z');
  const schedule = buildBriefingSchedule({ releases: { 'us-nfp': { nextRelease: '2026-10-02' }, 'us-cpi': { nextRelease: '2026-10-14' } }, snapshot: { nfp: 162, unemployment: 4.1 }, nowMs,
    earnings: [{ symbol: 'NKE', date: '2026-10-05', hour: 'amc', epsEstimate: 0.44 }, { symbol: 'TINY', date: '2026-10-05', hour: 'amc' }], names: { NKE: 'Nike' } });
  if (schedule.length !== 2 || schedule[0].when !== '10/2(금) 21:30 KST' || !/직전 \+16\.2만 명/.test(schedule[0].last) || schedule[1].label !== 'Nike (NKE) 실적') fail(`P1389 briefing schedule wrong: ${JSON.stringify(schedule)}`);
  // rule-derived market-structure dates (FOMC minutes, KRX expiry, exchange holidays).
  const week = buildBriefingSchedule({ fomcDecisions: ['2026-09-16', '2026-10-28'], nowMs: Date.parse('2026-10-06T12:00:00+09:00'), days: 7 });
  const labels = week.map((row) => `${row.when} ${row.label}`);
  if (labels.join('|') !== '10/8(목) 03:00 KST FOMC 의사록 (9/16 회의)|10/8(목) 15:20 KST 한국 옵션 만기|10/9(금) 09:00 KST 한국 증시 휴장 (한글날)') fail(`P1501 structure events wrong: ${JSON.stringify(labels)}`);
  const december = buildBriefingSchedule({ fomcDecisions: [], nowMs: Date.parse('2026-12-07T00:00:00Z'), days: 14 }).map((row) => row.label);
  if (!december.includes('한국 선물·옵션 동시 만기') || !december.includes('미국 지수 선물·옵션 분기 만기')) fail(`P1501 quarterly expiry missing: ${JSON.stringify(december)}`);
  // An earnings-season day keeps the largest index weights, listed by time.
  const small = ['EFX', 'GPC', 'HAS', 'KEY'].map((symbol) => ({ symbol, date: '2026-10-20', hour: 'bmo', indexWeight: 0.03 }));
  const big = [{ symbol: 'NFLX', date: '2026-10-20', hour: 'amc', indexWeight: 0.44 }, { symbol: 'META', date: '2026-10-21', hour: 'amc', indexWeight: 2.6 }];
  const names = Object.fromEntries([...small, ...big].map((row) => [row.symbol, row.symbol]));
  const season = buildBriefingSchedule({ earnings: [...small, ...big], names, nowMs: Date.parse('2026-10-20T08:00:00Z'), days: 3, maxEarnings: 3 });
  const kept = season.filter((row) => row.kind === 'earnings').map((row) => row.label.split(' ')[0]);
  if (kept.join('|') !== 'EFX|NFLX|META' || season.omittedEarnings !== 3) fail(`v58.52 earnings rows are picked by index weight and listed by time, got ${JSON.stringify({ kept, omitted: season.omittedEarnings })}`);
  // v58.75 (persona review): perDay keeps each date's heaviest reports beside the week's heaviest (KO on 10/27 was cut
  // behind the next week's megacaps), and the estimate shows without a provider name, with the revenue estimate.
  const week2 = buildBriefingSchedule({ earnings: [{ symbol: 'KO', date: '2026-10-27', hour: 'bmo', indexWeight: 0.5, epsEstimate: 0.9071, revenueEstimate: 13307860929 }, ...['MSFT', 'GOOGL', 'AMZN'].map((symbol) => ({ symbol, date: '2026-10-29', hour: 'amc', indexWeight: 5 }))],
    names: { KO: 'Coca-Cola', MSFT: 'MSFT', GOOGL: 'GOOGL', AMZN: 'AMZN' }, nowMs: Date.parse('2026-10-24T03:00:00Z'), days: 7, maxEarnings: 2, perDay: 1 });
  const ko = week2.find((row) => row.label.startsWith('Coca-Cola'));
  if (!ko || ko.last !== 'EPS 예상 0.91, 매출 예상 133억 달러' || week2.filter((row) => row.kind === 'earnings').length !== 3) fail(`v58.75 per-day earnings and estimate line wrong: ${JSON.stringify(week2.map((row) => [row.label, row.last]))}`);
}
// v58.75 (persona review): a mover's headline names the company exactly (ticker word or proper name), never a guess; a
// channel post needs the ticker in its extracted list; v59.55: it shows only the producer-extracted fact about
// that ticker in the app's sentence (channel-lines.js), never the post's text, and a post without one is passed over.
{
  const { headlineForCompany, companyMatcher, pickImportantNews } = await load('src/domain/briefing/news-picks.js');
  const session = '2026-10-23';
  const at = '2026-10-23T15:00:00Z';
  const news = [{ title: 'Stocks slide as oil jumps', pubDate: at }, { title: 'Credo Technology shares sink after guidance cut', pubDate: at, source: 'Reuters' }, { title: 'Now is the time for AI', pubDate: at }];
  const credo = headlineForCompany({ symbol: 'CRDO', name: 'Credo Technology Group' }, { news, session });
  const telegram = [{ id: 'x/1', datetime: at, tickers: ['WDC'], summary: '프리마켓 동향 • SBAC (+9.3%) 상회 • Western Digital 목표주가 하향', url: 'https://t.me/x/1', channel: 'x' }];
  const signals = [{ kind: 'pt', post: 'x/1', ticker: 'WDC', broker: 'BofA', ptFrom: 120, ptTo: 100, currency: 'USD', direction: 'cut', date: '2026-10-23' }];
  const wdc = headlineForCompany({ symbol: 'WDC', name: 'Western Digital' }, { news, telegram, signals, session });
  if (headlineForCompany({ symbol: 'WDC', name: 'Western Digital' }, { news, telegram, session })) fail('v59.55 a channel post without an extracted fact must not show');
  if (credo?.row?.source !== 'Reuters' || headlineForCompany({ symbol: 'NOW', name: 'ServiceNow' }, { news, session }) || wdc?.text !== 'BofA, WDC 목표주가 $120 → $100 하향'
    || companyMatcher('AI', '')?.test('AI stocks') || pickImportantNews([{ topic: 'macro', score: 60 }, { topic: 'macro', score: 70 }, { topic: 'geo', score: 55 }, { topic: 'semi', score: 40 }], 3).length !== 2)
    fail(`v58.75 move headlines must match the company exactly: ${JSON.stringify({ credo: credo?.row?.title, wdc: wdc?.text })}`);
  // A session's move is explained by what was reported before that market closed; the next morning's headline is not it.
  const { sessionNewsWindow } = await load('src/domain/briefing/news-picks.js');
  // v60.51: a mover's report states the move in its own words (reportAboutMove), so the session's report says "fall".
  const nvda = [{ title: 'Nvidia shares fall as chip stocks retreat', pubDate: '2026-11-12T18:00:00Z' }, { title: 'Nvidia beats estimates, raises guidance after the bell', pubDate: '2026-11-12T21:25:00Z' },
    { title: 'Nvidia jumps premarket on blowout forecast', pubDate: '2026-11-13T11:30:00Z' }];
  const pick = (move, list = nvda) => headlineForCompany({ symbol: 'NVDA', name: 'NVIDIA', move }, { news: list, session: '2026-11-12' })?.row?.title || null;
  const us = sessionNewsWindow('2026-11-12', 'US'), kr = sessionNewsWindow('2026-11-12', 'KR'), friday = sessionNewsWindow('2026-11-13', 'US');
  if (pick(-2.1) !== nvda[0].title || pick(-2.1, nvda.slice(1)) !== null || pick(3, nvda.slice(1)) !== nvda[2].title || pick(null, nvda.slice(1)) !== null
    || pick(-2, [{ title: 'Nvidia Moves Higher on AI demand', pubDate: '2026-11-12T15:00:00Z' }]) !== null
    || new Date(us.start).toISOString() !== '2026-11-11T21:00:00.000Z' || new Date(us.end).toISOString() !== '2026-11-13T14:30:00.000Z'
    || new Date(kr.start).toISOString() !== '2026-11-11T06:30:00.000Z' || new Date(friday.end).toISOString() !== '2026-11-16T14:30:00.000Z')
    fail(`v60.16 a mover's headline must come from before that market's close (earliest first), or be an after-close recap that states the move's direction: ${JSON.stringify([pick(-2.1), pick(-2.1, nvda.slice(1)), pick(3, nvda.slice(1)), us, kr])}`);
  // One issuer rule: any letter case, the Korean name, a cue for a legal name cut to one word; never a substring.
  const named = (sym, name, text, aliases = []) => companyMatcher(sym, name, { aliases }).test(text);
  if (!named('NVDA', 'NVIDIA', 'Gold falls as Nvidia slides') || !named('NVDA', 'NVIDIA', '뉴욕증시 혼조…엔비디아 2%↓') || !named('MU', 'Micron Technology', 'Micron, Other Memory Chip Stocks Fall')
    || named('MU', 'Micron Technology', 'A micron-scale sensor') || named('AAPL', 'Apple', '애플라이드 머티리얼즈 주가 하락') || !named('AAPL', 'Apple', '애플, 신제품 공개')
    || named('META', 'Meta Platforms', '메타버스 열풍') || named('META', 'Meta Platforms', 'A meta analysis of rates') || named('V', 'Visa', 'New visa rules for workers')
    || !named('005930.KS', 'Samsung Electronics', '삼성전자가 3% 올랐다', ['삼성전자']) || companyMatcher('', '') !== null)
    fail('v60.16 the mover matcher must follow the news issuer rule (letter case, Korean name, corporate cue), not a case-sensitive pattern');
  // The article reading (alias map) and the chat's stock-news filter read names by the same rule. A name is a
  // whole word with a particle or a source suffix, never a substring; a Latin alias is a proper noun; a symbol that is
  // also a glossed word is not read from "인공지능(AI)".
  const { articleTickers } = await load('src/domain/news/article-tickers.js');
  const lists = { knownTickers: new Set(['NVDA', 'V']), nameMap: { 카카오: '035720.KS', 삼성전자: '005930.KS', 테슬라: 'TSLA', visa: 'V', 엔비디아: 'NVDA', 델: 'DELL' } };
  const read = (title) => articleTickers({ title }, lists).join();
  const chat = (sym, name, aliases, text) => companyMatcher(sym, name, { aliases })?.test(text) === true;
  const readings = [read('카카오뱅크 상장 첫날 급등'), read('삼성전자우 배당 확대'), read('테슬라이트 조명 신제품'), read('New visa rules for workers'),
    read('엔비디아에 집중된 관심'), read('엔비디아발 충격'), read('Nvidia는 실적 발표, 엔비디아부터 본다'), read('델이 서버 신제품을 발표')];
  if (readings.join('|') !== '||||NVDA|NVDA|NVDA|DELL'
    || chat('DE', 'Deere', ['디어', 'deere'], '미디어텍 10월 매출 최고치') || chat('NVMI', 'Nova', ['노바'], 'GE 버노바 수주잔고 증가') || chat('AI', 'C3.ai', [], '인공지능(AI) 칩 시장')
    || !chat('AI', 'C3.ai', [], 'C3.ai (AI) shares jump') || !chat('AMD', 'AMD', ['amd', 'advanced micro'], 'AMD는 애프터마켓 4% 상승') || !chat('GOOGL', 'Alphabet', ['알파벳', 'google'], 'Anthropic과 Google의 대조')
    || chat('GOOGL', 'Alphabet', ['google'], 'how to google a ticker') || !chat('000660.KS', 'SK hynix', ['SK하이닉스'], 'SK하이닉스에 대한 기관 보유 현황') || !chat('TSM', 'Taiwan Semiconductor', ['tsmc'], 'TSMC가 DRAM 시장에 진출')
    || !/_aioCompanyMatcher\(sym, enName, names\)/.test(readFileSync(path.join(root, 'src/ui/chat/panel.js'), 'utf8')) || /koreanAliasIn/.test(readFileSync(path.join(root, 'src/domain/news/article-tickers.js'), 'utf8')))
    fail(`v60.16 the article alias map and the chat stock-news filter must read names by the shared issuer rule: ${JSON.stringify(readings)}`);
}
// v58.75 ('고르는 법' E): the event chain names a live branch only from the headline's words; today's checks read the flip,
// the 36-hour schedule and the lead's next trigger; the earnings week ranks by market value and keeps watched names; a
// beat-and-fell quarter leads the reaction cases; the free translator's known misreadings follow the glossary.
{
  const { newsImpactChain, eventPreviews, buildEarningsWeek } = await load('src/domain/briefing/event-guide.js');
  const { fixKoreanTerms } = await load('src/domain/briefing/headline-terms.js');
  const lead = { id: 'aibust', axes: ['growth', 'credit'], title: 'AI 투자 꺾임 — x', fit: '조건 충족 3/4', weaker: ['aicapex', 'growth', 'liquidity'], firmer: ['defensive'],
    conditions: [['a', true], ['일자리 둔화', false]], triggers: [{ id: 'us-nfp', when: '11/6 고용보고서', text: '일자리 5만~7.5만 명' }], checks: [] };
  // event-guide reads scenarioLead(xr), which holds unless the model is available — match the real model shape.
  const xr = { available: true, tiedIds: [], leadId: 'aibust', altId: null, items: [lead], events: [{ id: 'us-nfp', when: '11/6 고용보고서', name: '고용보고서', atMs: Date.parse('2026-11-06T13:30:00Z') }], rateHub: {} };
  const chain = newsImpactChain('Meta falls as AI spending fears rattle markets', xr);
  const none = newsImpactChain('OpenAI trains models offline after cyber incidents', xr);
  const previews = eventPreviews({ xr, nowMs: Date.parse('2026-10-30T00:00:00Z'), earnings: [{ symbol: 'MSFT', date: '2026-10-31', hour: 'amc', indexWeight: 5, epsEstimate: 4.82, revenueEstimate: 92500000000 }], names: { MSFT: 'Microsoft' },
    themeMap: [{ id: 'software', nameKr: '소프트웨어', subThemes: [{ tickers: ['MSFT'] }] }] });
  const week = buildEarningsWeek({ earnings: [{ symbol: 'AAA', date: '2026-10-27', hour: 'bmo' }, { symbol: 'BIG', date: '2026-10-27', hour: 'bmo' }, { symbol: 'KO', date: '2026-10-27', hour: 'bmo' }],
    rows: [{ sym: 'BIG', mcap: 9e11 }, { sym: 'AAA', mcap: 1e9 }, { sym: 'KO', mcap: 1e8 }], watched: new Set(['KO']), perSession: 1, weekStart: '2026-10-26', weekEnd: '2026-11-02' });
  const msft = previews.find((row) => row.kind === 'earnings');
  if (!chain || chain.text !== "AI 투자 → 'AI 투자 꺾임'(선두, 조건 충족 3/4) → 부담: AI 설비투자 사이클, 장기 성장 등 → 수혜: 경기 방어 → 확인: 11/6 고용보고서, 일자리 5만~7.5만 명" || none
    || !previews.some((row) => row.id === 'us-nfp' && row.branches.length === 1) || !msft || msft.expect.join(', ') !== 'EPS 예상 4.82, 매출 예상 925억 달러' || !/부담 쪽/.test(msft.branches[0] || '')
    || week.days[0].sessions[0].rows.map((row) => row.symbol).join('|') !== 'BIG|KO' || week.mine.length !== 1
    || fixKoreanTerms('Apple earnings may push it over the top', '다가오는 수익으로, 수익률은') !== '다가오는 실적으로, 수익률은' || fixKoreanTerms('Stocks rally', '주식 집회') !== '주식 랠리' || fixKoreanTerms('Stocks rise', '수익 증가') !== '수익 증가')
    fail(`v58.75 event guide wrong: ${JSON.stringify({ chain: chain?.text, previews, week: week.days[0]?.sessions[0]?.rows.map((row) => row.symbol) })}`);
}

// ── v59.57: Nasdaq rally attempt / follow-through day and Treasury auction comparison ────
{
  const { rallyAttemptSeries, rallyAttemptRead } = await load('src/domain/market/regime/rally-attempt.js');
  // 30 flat sessions at 100, a slide to 90 (the lowest close is day 0 since v60.52), three quiet sessions, then +2% on rising volume.
  const closes = [...Array(30).fill(100), 97, 94, 92, 90, 90.5, 90.8, 91, 92.82, 93, 89];
  const bars = closes.map((close, i) => ({ date: `2026-0${i < 20 ? 7 : 8}-${String((i % 20) + 1).padStart(2, '0')}`, close, volume: i === 37 ? 2000 : 1000 }));
  const series = rallyAttemptSeries(bars);
  const day1 = series[33], ftd = series[37], failed = series[39];
  if (day1.phase !== 1 || day1.day !== 0 || ftd.phase !== 2 || !ftd.followThrough || ftd.day !== 4 || !failed.failed || failed.phase !== 1 || failed.day !== 0
    || series[36].followThrough || rallyAttemptSeries(bars.map((bar) => ({ ...bar, volume: 1000 })))[37].followThrough) fail(`v59.57 rally attempt series wrong: ${JSON.stringify([day1, ftd, failed])}`);
  const history = series.map((point, i) => ({ date: bars[i].date, nasdaq: bars[i].close, rallyPhase: point.phase, rallyDay: point.day, followThroughDay: point.followThrough ? 1 : 0, breadthNewHighs: 10 + i }));
  const atFtd = rallyAttemptRead(history, { through: bars[38].date });
  const attempt = rallyAttemptRead(history, { through: bars[34].date });
  if (atFtd?.phase !== 'confirmed' || !/\+2\.00%/.test(atFtd.state) || attempt?.phase !== 'attempt' || attempt.day !== 1 || !/저점 8\/14\(종가 90\) 다음 거래일을 1일째로 세어/.test(attempt.rule)
    || rallyAttemptRead(history, { through: bars[10].date }) !== null) fail(`v59.57 rally attempt read wrong: ${JSON.stringify({ atFtd, attempt })}`);
  const { buildTreasuryAuctions, auctionTenor } = await load('src/domain/macro/treasury-auctions.js');
  const fixture = JSON.parse(readFileSync(path.join(root, 'scripts/fixtures/treasury-auctions/ta-ws-20261102.json'), 'utf8'));
  const auctions = buildTreasuryAuctions(fixture.rows, { nowMs: Date.parse('2026-11-02T00:00:00Z') });
  const seven = auctions.rows[0];
  if (auctionTenor('9-Year 10-Month') !== 10 || auctionTenor('29-Year 11-Month') !== 30 || auctionTenor('26-Week') !== null
    || seven.tenor !== 7 || seven.date !== '2026-10-29' || seven.prior !== 6 || seven.read !== 'weak' || Math.abs(seven.indirectPct - 57.8) > 0.1
    || buildTreasuryAuctions([{ ...fixture.rows[0], type: 'TIPS' }]).rows.length !== 0 || !/^최근 3주 5건/.test(auctions.summary)) fail(`v59.57 treasury auctions wrong: ${JSON.stringify({ seven, summary: auctions.summary })}`);
}

// ── P1416: breadth signals — 4% movers, 52-week highs/lows, 40-day ratio, distribution days ────
{
  const { evaluateSymbolSignals, distributionDaySeries } = await load('src/domain/market/breadth/breadth-signals.js');
  const n = 260;
  const closes = Array.from({ length: n }, (_, i) => 100 + Math.sin(i / 9) * 5);
  closes[n - 1] = closes[n - 2] * 1.05; // +5% last session
  const volumes = closes.map((_, i) => (i === n - 1 ? 900000 : 500000));
  const highs = closes.map((c, i) => (i === n - 1 ? 130 : c * 1.01));
  const lows = closes.map((c) => c * 0.99);
  const signals = evaluateSymbolSignals({ closes, adjCloses: closes, highs, lows, volumes });
  const last = signals[n - 1];
  if (last.mover !== 'up' || !last.highLowEligible || !last.newHigh || last.newLow || !last.above40Eligible) fail(`P1416 last-session signals wrong: ${JSON.stringify(last)}`);
  if (signals[100].highLowEligible) fail('P1416 a session without ~1 year of prior bars must not count as a 52-week high/low');
  const quiet = evaluateSymbolSignals({ closes, adjCloses: closes, highs, lows, volumes: volumes.map(() => 500000) });
  if (quiet[n - 1].mover !== null) fail('P1416 a 4% move without rising volume is not a StockBee mover');
  const noVolume = evaluateSymbolSignals({ closes, adjCloses: closes, highs, lows, volumes: [] });
  if (noVolume[n - 1].moverEligible) fail('P1416 missing volume must be unknown, not a zero count');
  // A 2:1 split (raw halves, adjusted continuous) is not a 52-week low.
  const raw = closes.map((c, i) => (i >= n - 5 ? c / 2 : c));
  const split = evaluateSymbolSignals({ closes: raw, adjCloses: closes, highs: highs.map((h, i) => (i >= n - 5 ? h / 2 : h)), lows: lows.map((l, i) => (i >= n - 5 ? l / 2 : l)), volumes });
  if (split[n - 2].newLow) fail('P1416 a split must not register as a 52-week low');
  const bars = Array.from({ length: 40 }, (_, i) => ({ date: `2026-08-${String(i + 1).padStart(2, '0')}`, close: 100 - (i % 3 === 0 ? i * 0.5 : 0), volume: 1000 + i * 10 }));
  const dist = distributionDaySeries(bars);
  if (dist[10].count !== null || !Number.isInteger(dist[39].count) || dist[39].count < 1) fail(`P1416 distribution count wrong: ${JSON.stringify(dist.slice(-2))}`);
  // A distribution day is retired once a later close is 5% above it.
  const rally = Array.from({ length: 31 }, (_, i) => ({ date: `2026-09-${String(i + 1).padStart(2, '0')}`, close: i < 10 ? 100 : 99 + (i - 10) * 0.25, volume: i === 10 ? 2000 : 1000 + i }));
  const rallied = distributionDaySeries(rally);
  // Day 10 (-1% on heavier volume) is the one distribution day; day 29 closes at 103.75 (+4.8%), day 30 at 104 (+5.1%).
  if (rallied[29].count !== 1 || rallied[30].count !== 0) fail(`D8 a 5% rally retires the distribution day: ${JSON.stringify(rallied.slice(29, 31))}`);
  const { computeScreenerBreadthHistory } = await import('./fetch-data.mjs');
  const dates = Array.from({ length: n }, (_, i) => new Date(Date.UTC(2025, 8, 1) + i * 86400000).toISOString().slice(0, 10));
  const rows = computeScreenerBreadthHistory(['AAA'], [{ sym: 'AAA', dates, closes, adjCloses: closes, highs, lows, volumes }], 252, Date.parse('2027-01-01T00:00:00Z'));
  const point = rows[rows.length - 1].us;
  if (point.breadthUp4 !== 1 || point.breadthNewHighs !== 1 || point.contributors.up4[0][0] !== 'AAA' || point.breadth40 == null) fail(`P1416 producer aggregation wrong: ${JSON.stringify({ up4: point.breadthUp4, nh: point.breadthNewHighs, b40: point.breadth40 })}`);
  // Recent closing lows. A close below every one of the prior 20 (63) closes counts; a gap in
  // the window is unknown, not "no low"; the +5% last session is no low; a close under the last 20 closes after a long rise is a 20-session
  // low but not a 63-session one while the window still holds the earlier trough.
  const dip = closes.slice(0, n - 1).concat([closes[n - 2] * 0.5]);
  const dipSig = evaluateSymbolSignals({ closes: dip, adjCloses: dip, highs, lows, volumes })[n - 1];
  const rise = Array.from({ length: 100 }, (_, i) => (i < 40 ? 100 - i : 60 + (i - 40)));
  rise[99] = 90; // below the last 20 closes (99..118), above the 63-session trough (60)
  const riseSig = evaluateSymbolSignals({ closes: rise, adjCloses: rise })[99];
  const gap = rise.slice(); gap[90] = null;
  const gapSig = evaluateSymbolSignals({ closes: gap, adjCloses: gap })[99];
  if (last.low20 || !last.low20Eligible || !dipSig.low20 || !dipSig.low63 || !riseSig.low20 || riseSig.low63 || !riseSig.low63Eligible || gapSig.low20Eligible || gapSig.low20)
    fail(`v58.68 recent closing lows wrong: ${JSON.stringify({ last: [last.low20, last.low20Eligible], dip: [dipSig.low20, dipSig.low63], rise: [riseSig.low20, riseSig.low63], gap: [gapSig.low20Eligible, gapSig.low20] })}`);
  const dipRows = computeScreenerBreadthHistory(['AAA', 'BBB'], [{ sym: 'AAA', dates, closes: dip, adjCloses: dip, highs, lows, volumes }, { sym: 'BBB', dates, closes, adjCloses: closes, highs, lows, volumes }], 252, Date.parse('2027-01-01T00:00:00Z'));
  const dipPoint = dipRows[dipRows.length - 1].us;
  if (dipPoint.breadthLow20 !== 1 || dipPoint.breadthLow63 !== 1 || dipPoint.signalEligible.low20 !== 2 || dipPoint.signalEligible.low63 !== 2)
    fail(`v58.68 producer recent-low aggregation wrong: ${JSON.stringify({ l20: dipPoint.breadthLow20, l63: dipPoint.breadthLow63, eligible: dipPoint.signalEligible })}`);
  // v59.70 (lens plan step 3): above a rising 50-day line. UP rises throughout; BOUNCE falls for 80 sessions then jumps
  // over its still-falling 50-day line — it counts in breadth50, not in breadth50Rising.
  const upSeries = Array.from({ length: 90 }, (_, i) => 100 + i);
  const bounce = Array.from({ length: 90 }, (_, i) => (i < 89 ? 200 - i : 190));
  const rDates = Array.from({ length: 90 }, (_, i) => new Date(Date.UTC(2025, 8, 1) + i * 86400000).toISOString().slice(0, 10));
  const risingRows = computeScreenerBreadthHistory(['UP', 'BOUNCE'], [{ sym: 'UP', dates: rDates, adjCloses: upSeries }, { sym: 'BOUNCE', dates: rDates, adjCloses: bounce }], 252, Date.parse('2027-01-01T00:00:00Z'));
  const risingPoint = risingRows.at(-1).us;
  if (risingPoint.breadth50 !== 100 || risingPoint.breadth50Rising !== 50 || risingPoint.eligibleByWindow.rising50 !== 2)
    fail(`v59.70 breadth above a rising 50-day line wrong: ${JSON.stringify({ b50: risingPoint.breadth50, rising: risingPoint.breadth50Rising, eligible: risingPoint.eligibleByWindow })}`);
}

// The leaders' verdict line — a 6% semiconductor session is named 급락일 beside the break state,
// a missing previous session leaves the day out (no change across a gap), and the six-axis count is not its input.
{
  const { buildLeadershipVerdict } = await import(pathToFileURL(path.join(root, 'src/domain/market/regime/leadership-verdict.js')).href);
  const leadership = { available: true, state: 'break', drop5: -4.1 };
  // The semiconductor line is SOXX, the leadership proxy (its 급락일 edge is 4.5%).
  const rows = [{ date: '2026-10-20', soxx: 400, ndx: 25000 }, { date: '2026-10-21', soxx: 400, ndx: 25000 }, { date: '2026-10-22', soxx: 376, ndx: 24350, breadthLow20: 189, fieldMeta: { breadthLow20: { eligible: 900 } } }];
  const day = buildLeadershipVerdict({ history: rows, leadership, basis: '2026-10-22' });
  const gapped = buildLeadershipVerdict({ history: rows.filter((row) => row.date !== '2026-10-21'), leadership, basis: '2026-10-22' });
  const none = buildLeadershipVerdict({ history: rows, leadership: { available: false } });
  if (!day.shock || day.label !== '이탈, 급락일' || Math.round(day.semis1d) !== -6 || day.low20 !== 189 || !/20거래일 종가 신저가 189개\(미국 종목의 21%\)/.test(day.line) || !/ \/ 나스닥 100/.test(day.line) || !/^반도체\(SOXX\) 10\/22 -6\.0%/.test(day.line)
    || gapped.semis1d !== null || gapped.shock || !/하루 변화는 일부 생략/.test(gapped.line) || none.available)
    fail(`v58.68 leadership verdict wrong: ${JSON.stringify({ day: [day.label, day.semis1d, day.line], gapped: [gapped.label, gapped.semis1d, gapped.line], none: none.available })}`);
}

// The money-flow line — defensives up and growth down by 3pp+ is a move into defensives, nine
// sectors down is a market-wide fall, a 10-year change of another session is left out, and a sector whose sub-themes
// moved apart (regulated utilities up, nuclear power down) is named as a split.
{
  const { buildMarketFlow, buildThemeFlow } = await import(pathToFileURL(path.join(root, 'src/domain/market/regime/market-flow.js')).href);
  const session = '2026-10-22', nowMs = Date.parse('2026-10-23T01:00:00Z');
  const rotation = (daily) => ({ schemaVersion: 'rotation-history.v1', modelVersion: 'rrg.v3', benchmark: 'SPY', timeframe: '1d', priceBasis: 'adjusted-close', decisionUse: false, allowedUseCeiling: 'reference', latestCompletedSession: session,
    items: Object.fromEntries(Object.entries(daily).map(([symbol, pct]) => [symbol, { status: 'CURRENT', sessionDate: session, rsRatio: 101, rsMomentum: 101, quadrant: 'Leading', dailyPct: pct, weeklyPct: pct, alignedSessionCount: 60, observedAt: '2026-10-22T20:00:00.000Z', fetchedAt: '2026-10-22T20:20:00.000Z' }])) });
  const day = { XLP: 3.3, XLU: 2.1, XLV: 1.3, XLF: 1.1, XLRE: 1.1, XLB: 0.7, XLY: -0.5, XLE: -0.9, XLI: -1, XLC: -1.4, XLK: -3.3, SMH: -6 };
  const flow = buildMarketFlow({ rotationHistory: rotation(day), history: [{ date: '2026-10-21', tnx: 4.17, smh: 100 }, { date: session, fg: 19.8, tnx: 4.00, smh: 94 }], nowMs });
  const broad = buildMarketFlow({ rotationHistory: rotation(Object.fromEntries(Object.keys(day).map((symbol) => [symbol, -1.5]))), history: [{ date: '2026-10-20', tnx: 4.17 }, { date: '2026-10-21', tnx: 4.00 }], nowMs });
  const themes = [{ id: 'utilities', nameKr: '유틸리티', subThemes: [{ name: '규제 유틸리티', tickers: ['A1', 'A2', 'A3'] }, { name: '원전/독립발전', tickers: ['B1', 'B2', 'B3'] }] },
    ...Array.from({ length: 8 }, (_, i) => ({ id: `t${i}`, nameKr: `테마${i}`, subThemes: [{ name: `세부${i}`, tickers: [`C${i}a`, `C${i}b`, `C${i}c`] }] }))];
  const rows = [['A1', 2.6], ['A2', 3], ['A3', 2], ['B1', -9.8], ['B2', -5.4], ['B3', -5.7], ...Array.from({ length: 8 }, (_, i) => [[`C${i}a`, 0.1 * i], [`C${i}b`, 0.1 * i], [`C${i}c`, 0.1 * i]]).flat()]
    .map(([sym, ret1d]) => ({ sym, ret1d, factorSessionDate: session }));
  const split = buildThemeFlow({ themes, rows, session });
  const stale = buildThemeFlow({ themes, rows: rows.map((row) => ({ ...row, factorSessionDate: '2026-10-21' })), session });
  if (flow.kind !== 'defensive' || flow.tenYearBp !== -17 || !/미국 10년물 -17bp/.test(flow.line) || !/공포·탐욕 20\(극단 공포\)/.test(flow.line) || !/채권/.test(flow.read)
    || broad.kind !== 'broadDown' || broad.tenYearBp !== null
    || split.splits[0]?.theme !== '유틸리티' || !/규제 유틸리티 \+2\.6%, 원전\/독립발전 -5\.7%/.test(split.splitLines[0]) || stale.available)
    fail(`v58.68 market flow wrong: ${JSON.stringify({ flow: [flow.kind, flow.line, flow.read], broad: [broad.kind, broad.tenYearBp], split: split.splitLines, stale: stale.available })}`);
  // The boot-set copy of the AI chain equals the AI capex layers (minus the broad industrials theme).
  const { AI_CAPEX_CHAIN_THEMES, AI_CAPEX_CHAIN_GROUPS } = await import(pathToFileURL(path.join(root, 'src/domain/market/regime/market-flow.js')).href);
  const { AI_CAPEX_FLOW } = await import(pathToFileURL(path.join(root, 'src/domain/themes/ai-capex-flow.js')).href);
  const capexThemes = [...new Set(AI_CAPEX_FLOW.layers.flatMap((layer) => layer.themes || []).filter((id) => id !== 'industrials'))].sort();
  const capexGroups = [...new Set(AI_CAPEX_FLOW.layers.flatMap((layer) => layer.groups || []))].sort();
  if (JSON.stringify([...AI_CAPEX_CHAIN_THEMES].sort()) !== JSON.stringify(capexThemes) || JSON.stringify([...AI_CAPEX_CHAIN_GROUPS].sort()) !== JSON.stringify(capexGroups))
    fail(`v58.74 AI chain copy drifted from AI_CAPEX_FLOW: ${JSON.stringify({ capexThemes, capexGroups })}`);
  // A sub-theme whose members split (MU up, SNDK/WDC/STX down) is named, AI-chain sub-themes first.
  const memberThemes = [{ id: 'semiconductor', nameKr: '반도체', subThemes: [{ name: '메모리/스토리지', tickers: ['MU', 'SNDK', 'WDC', 'STX'] }] },
    { id: 'financials', nameKr: '금융', subThemes: [{ name: '결제', tickers: ['P1', 'P2', 'P3'] }] }, ...themes.slice(1)];
  const memberRows = [...rows, ['MU', 2.46], ['SNDK', -1.82], ['WDC', -2.97], ['STX', -1.81], ['P1', 4], ['P2', -4], ['P3', 0]].map((row) => (Array.isArray(row) ? { sym: row[0], ret1d: row[1], factorSessionDate: session } : row));
  const members = buildThemeFlow({ themes: memberThemes, rows: memberRows, session });
  if (members.memberSplitLines?.[0] !== '메모리/스토리지: MU +2.5%, WDC -3.0% (상승 1, 하락 3)' || members.memberSplits[1]?.name !== '결제')
    fail(`v58.74 member split wrong: ${JSON.stringify(members.memberSplitLines)}`);
  // An intraday KOSPI crash headline carries the reversed close; a same-direction close or an after-close story does not.
  const { krIndexCloseNote } = await import(pathToFileURL(path.join(root, 'src/domain/news/kr-close-note.js')).href);
  const krHist = [{ date: '2026-10-22', kospi: 5533.7 }, { date: '2026-10-23', kospi: 5550.3 }];
  const crash = { title: "코스피 5,500선 붕괴에 반도체주 '와르르'", pubDate: '2026-10-23T00:19:00Z' };
  if (krIndexCloseNote(crash, krHist) !== '코스피 10/23 마감 +0.30%, 기사 이후 장중에 방향이 바뀌었습니다'
    || krIndexCloseNote({ ...crash, title: '코스피 급등' }, krHist) !== null || krIndexCloseNote({ ...crash, pubDate: '2026-10-23T08:00:00Z' }, krHist) !== null)
    fail('v58.74 KR close note wrong');
  const { usWeekendClosed } = await import(pathToFileURL(path.join(root, 'src/ui/components/home-kpi-trend.js')).href);
  const weekendReads = ['2026-10-23T20:59:00Z', '2026-10-23T21:01:00Z', '2026-10-24T03:00:00Z', '2026-10-25T21:59:00Z', '2026-10-25T22:01:00Z'].map((at) => usWeekendClosed(Date.parse(at)));
  if (JSON.stringify(weekendReads) !== '[false,true,true,true,false]') fail(`v58.74 home weekend heading window wrong: ${JSON.stringify(weekendReads)}`);
  // A theme row pools its members — a 4-name group no longer sets a 10-name theme's numbers.
  const { buildThemePlaybook } = await import(pathToFileURL(path.join(root, 'src/domain/scenarios/theme-playbook.js')).href);
  const stat = (sym, ret, above) => ({ sym, ret1m: ret, ret3m: ret, ret6m: ret, ret5d: 0, vol: 30, pctSma50: above ? 5 : -5 });
  const pooledGroups = [
    { themeId: 'utilities', name: '규제', ret1m: 3, ret3m: 3, ret6m: 3, above50Pct: 100, basis: '2026-10-23', current: true, members: 10, memberStats: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => stat(`R${i}`, 3, true)) },
    { themeId: 'utilities', name: '원전', ret1m: -20, ret3m: -20, ret6m: -20, above50Pct: 0, basis: '2026-10-23', current: true, members: 4, memberStats: [1, 2, 3, 4].map((i) => stat(`N${i}`, -20, false)) },
    { themeId: 'utilities', name: '연료전지', ret1m: -25, ret3m: -25, ret6m: -25, above50Pct: 0, basis: '2026-10-23', current: true, members: 4, memberStats: [stat('N1', -20, false), ...[1, 2, 3].map((i) => stat(`F${i}`, -25, false))] }
  ];
  const pooledRow = buildThemePlaybook({ usGroups: pooledGroups, crossroads: null }).themes[0];
  if (pooledRow?.ret3m !== 3 || pooledRow.above50 !== 59) fail(`v58.74 theme row not pooled from members: ${JSON.stringify({ ret3m: pooledRow?.ret3m, above50: pooledRow?.above50 })}`);
  const { directionLabel } = await import(pathToFileURL(path.join(root, 'src/domain/themes/group-strength.js')).href);
  if (directionLabel({ direction: 'weakening', recent: { surged: true } }) !== '순위 밀렸지만 1주 급반등' || directionLabel({ direction: 'improving', recent: { broken: true } }) !== '순위 올랐지만 1주 급락'
    || directionLabel({ direction: 'weakening', recent: { surged: false, move: 2 } }) !== '순위 밀렸지만 1주 반등' || directionLabel({ direction: 'weakening', recent: { surged: false, move: -1 } }) !== '최근 식음') fail('v58.74 week-aware theme rank label wrong');
  const { fomcDecisionDate } = await import(pathToFileURL(path.join(root, 'src/domain/scenarios/macro-crossroads.js')).href);
  if (fomcDecisionDate('2026-09-17') !== '2026-09-16') fail('v58.74 FOMC change is dated by its decision day');
  const { nextEarningsLine: earningsLine } = await import('./producer/market-narrative.mjs');
  const weekLine = earningsLine({ earnings: [['KO', '2026-10-27', 'bmo', 0.56], ['V', '2026-10-27', 'amc', 1.07], ['MSFT', '2026-10-28', 'amc', 5.85], ['GOOGL', '2026-10-28', 'amc', 2.88], ['AMZN', '2026-10-29', 'amc', 3.9]].map(([symbol, date, hour, indexWeight]) => ({ symbol, date, hour, indexWeight }) ) }, '2026-10-23');
  if (!/^다음 대형주 실적\(10\/27, 미국 시각\): 장 전 KO \/ 장 마감 후 V \/ 이어서 비중이 큰 실적\(미국 시각\): 10\/28 장 마감 후 MSFT, 10\/28 장 마감 후 GOOGL, 10\/29 장 마감 후 AMZN$/.test(weekLine)) fail(`v58.74 the week's heaviest reports follow the next session: ${weekLine}`);
  const { priorSessionMoveLines } = await import('./fetch-data.mjs');
  // The semiconductor line is SOXX (the leadership proxy).
  const us = priorSessionMoveLines([['2026-10-20', 546.36, 7712], ['2026-10-21', 557, 7757], ['2026-10-22', 523.35, 7663]].map(([date, soxx, spx]) => ({ date, soxx, spx })));
  const gapped = priorSessionMoveLines([['2026-10-20', 557], ['2026-10-22', 523.35]].map(([date, soxx]) => ({ date, soxx })));
  if (!/^직전 완료 세션의 큰 움직임: 반도체\(SOXX\) 10\/22 종가 -6\.04%/.test(us) || gapped)
    fail(`v58.68 US-first prior-session lines wrong: ${JSON.stringify({ us, gapped })}`);
  // WTI's last close (10/23) behind the latest S&P 500 close (10/26) is not the prior session's move
  const staleOil = priorSessionMoveLines([['2026-10-22', 99.47, 7650], ['2026-10-23', 103.27, 7623.68], ['2026-10-26', null, 7676.77]].map(([date, wti, spx]) => ({ date, wti, spx })));
  const freshOil = priorSessionMoveLines([['2026-10-22', 99.47, 7650], ['2026-10-23', 103.27, 7623.68]].map(([date, wti, spx]) => ({ date, wti, spx })));
  if (staleOil || !/WTI 10\/23 종가 \+3\.82%/.test(freshOil)) fail(`v59.24 a WTI close older than the latest US close must not lead: ${JSON.stringify({ staleOil, freshOil })}`);
  // the S&P 500's session move split by sector: weight x member return, summed per sector
  { const { indexSplitOf } = await import('../src/domain/market/day/facts.js');
    const got = indexSplitOf({ factorSessionDateByMarket: { US: '2026-11-24' }, data: { AAA: { ret1d: -4 }, 'BBB-B': { ret1d: -2 }, CCC: { ret1d: 3 }, DDD: {} } },
      [{ sym: 'AAA', sector: 'Information Technology', weight: 20 }, { sym: 'BBB.B', sector: 'Information Technology', weight: 10 }, { sym: 'CCC', sector: 'Health Care', weight: 10 }, { sym: 'DDD', sector: 'Energy', weight: 5 }]);
    const want = { index: 'spx', date: '2026-11-24', coverage: 40, total: -0.7, sectors: [{ sector: 'Information Technology', weight: 30, contribution: -1, change: -3.33 }, { sector: 'Health Care', weight: 10, contribution: 0.3, change: 3 }] };
    if (JSON.stringify(got) !== JSON.stringify(want)) fail(`v60.55 index split by sector wrong: ${JSON.stringify(got)}`); }
  // after-hours lane — the day's amc reporters, the last 16:00-20:00 ET print against the regular close
  const ah = await import('./producer/after-hours.mjs');
  const t = (iso) => Date.parse(iso) / 1000;
  const chart = (close, prints) => ({ chart: { result: [{ meta: { regularMarketPrice: close, regularMarketTime: t('2026-10-26T20:00:00Z') },
    timestamp: prints.map(([iso]) => t(iso)), indicators: { quote: [{ close: prints.map(([, v]) => v) }] } }] } });
  const whr = chart(80, [['2026-10-26T19:55:00Z', 80.1], ['2026-10-26T20:30:00Z', 75], ['2026-10-26T23:55:00Z', 73.2], ['2026-10-27T00:05:00Z', 70]]);
  const whrMove = ah.afterHoursMoveFromChart(whr, '2026-10-26');
  // the highest and lowest prints of that after-hours session, from each bar's own high and low when the chart has them
  const swung = chart(80, [['2026-10-26T20:30:00Z', 88], ['2026-10-26T23:55:00Z', 81]]);
  swung.chart.result[0].indicators.quote[0].high = [90, 82]; swung.chart.result[0].indicators.quote[0].low = [86, 79.2];
  const swungMove = ah.afterHoursMoveFromChart(swung, '2026-10-26');
  if (whrMove?.highPct !== -6.25 || whrMove?.lowPct !== -8.5 || swungMove?.changePct !== 1.25 || swungMove?.highPct !== 12.5 || swungMove?.lowPct !== -1 || swungMove?.highAt !== '2026-10-26T20:30:00.000Z')
    fail(`v60.55 after-hours extremes wrong: ${JSON.stringify({ whrMove, swungMove })}`);
  const cal = { earnings: [['WHR', 'amc', null, -0.21, 0.8], ['CDNS', 'amc', 0.13, 2.11, 2.09], ['KO', 'bmo', 0.56], ['ARE', 'amc', 0.01]].map(([symbol, hour, indexWeight, epsActual, epsEstimate]) => ({ symbol, date: '2026-10-26', hour, indexWeight, epsActual, epsEstimate })) };
  const picked = ah.afterHoursCandidates(cal, '2026-10-26').map((row) => row.symbol);
  const collected = await ah.collectAfterHours({ calendar: cal, sessionDate: '2026-10-26', nowMs: Date.parse('2026-10-26T23:20:00Z'),
    fetchChart: async (symbol) => (symbol === 'WHR' ? whr : symbol === 'CDNS' ? chart(300, [['2026-10-26T23:50:00Z', 307.2]]) : chart(50, [['2026-10-26T21:00:00Z', 50.2]])) });
  const lines = ah.afterHoursContextLines(collected);
  const beforeClose = await ah.collectAfterHours({ calendar: cal, sessionDate: '2026-10-26', nowMs: Date.parse('2026-10-26T18:00:00Z'), fetchChart: async () => whr });
  const kept = await ah.collectAfterHours({ calendar: cal, sessionDate: '2026-10-26', previous: collected, nowMs: Date.parse('2026-10-27T09:00:00Z'), fetchChart: async () => { throw new Error('offline'); } });
  if (whrMove?.last !== 73.2 || whrMove.changePct !== -8.5 || picked.join() !== 'CDNS,ARE,WHR'
    || !/^- WHR 10\/26 시간외 19:55 ET 기준 -8\.50% \(정규장 종가 80 대비 73\.2, EPS -0\.21 \(예상 0\.80\)\)/m.test(lines) || !/CDNS 10\/26 시간외 19:50 ET 기준 \+2\.40%/.test(lines) || /ARE/.test(lines)
    || ah.afterHoursContextLines({ sessionDate: '2026-10-26', rows: [{ symbol: 'X', changePct: 5, regularClose: 1, last: 1.05, observedAt: '2026-10-26T21:00:00Z', epsActual: null, epsEstimate: null }] }).includes('EPS')
    || (await ah.collectAfterHours({ calendar: cal, sessionDate: '2026-10-26', previous: collected, nowMs: Date.parse('2026-10-27T00:20:00Z'), fetchChart: async (symbol) => { if (symbol === 'WHR') throw new Error('offline'); return chart(300, [['2026-10-26T23:58:00Z', 309]]); } })).rows.map((row) => `${row.symbol}${row.changePct}`).join() !== 'CDNS3,ARE3,WHR-8.5'
    || beforeClose !== null || kept !== collected || ah.afterHoursMoveFromChart(whr, '2026-10-27') !== null || ah.afterHoursSignature(collected) !== '2026-10-26:CDNS2, EPS 2.11 (예상 2.09),WHR-8, EPS -0.21 (예상 0.80)'
    || ah.afterHoursSignature({ sessionDate: '2026-10-26', rows: [{ symbol: 'X', changePct: 5, epsActual: null, epsEstimate: 1 }] }) === ah.afterHoursSignature({ sessionDate: '2026-10-26', rows: [{ symbol: 'X', changePct: 5, epsActual: 1.2, epsEstimate: 1 }] })
    || ah.afterHoursSignature({ sessionDate: '2026-10-26', rows: [{ symbol: 'X', changePct: 2.6 }] }) === ah.afterHoursSignature({ sessionDate: '2026-10-26', rows: [{ symbol: 'X', changePct: 3.1 }] }))
    fail(`v59.25 after-hours lane: ${JSON.stringify({ whrMove, picked, lines, beforeClose, kept: kept === collected, sig: ah.afterHoursSignature(collected) })}`);
}

// ── P1417: sub-theme relative strength — medians, exclusion, direction (no composite rating) ──
{
  const { buildGroupStrength, median } = await load('src/domain/themes/group-strength.js');
  if (median([3, 1, 2]) !== 2 || median([1, 2, 3, 4]) !== 2.5 || median([null]) !== null) fail('P1417 median wrong');
  const themes = [{ id: 't1', nameKr: '테마1', subThemes: [{ name: 'A', tickers: ['A1', 'A2', 'A3'] }, { name: 'B', tickers: ['B1', 'B2', 'B3'] }, { name: 'C', tickers: ['C1', 'C2'] }] }];
  const row = (sym, ret1m, ret3m) => ({ sym, ret1m, ret3m, ret6m: ret3m, pctSma50: ret1m, factorSessionDate: '2026-10-09' });
  const rows = [row('A1', 10, 5), row('A2', 12, 6), row('A3', 8, 4), row('B1', -5, 30), row('B2', -4, 28), row('B3', -6, 25), row('C1', 1, 1), row('C2', 1, 1)];
  const model = buildGroupStrength({ themes, rows, sortKey: 'ret3m', benchmark: { ret3m: 2, asOf: '2026-10-09' } });
  const [first, second] = model.groups;
  if (model.groups.length !== 2 || model.excluded[0]?.name !== 'C') fail('P1417 a sub-theme with fewer than 3 priced members must be excluded');
  if (first.name !== 'B' || first.ret3m !== 28 || first.vsBenchmark !== 26 || second.name !== 'A') fail(`P1417 ranking by median wrong: ${JSON.stringify(model.groups.map((g) => [g.name, g.ret3m]))}`);
  if (/score|rating|grade/i.test(Object.keys(first).join(','))) fail('P1417 group strength must not publish a composite rating');
  if (model.themes.t1.members !== 8) fail('P1417 theme-level summary must count each member once');
  // All listed constituents remain visible even when a return is missing.
  const listed = buildGroupStrength({ themes: [{ ...themes[0], subThemes: [{ name: 'A', tickers: ['A1', 'A2', 'A3', 'A4', 'A1'] }] }], rows });
  if (listed.groups[0].constituents.length !== 4 || listed.groups[0].constituents[3].included || listed.groups[0].members !== 3) fail('P1620 missing returns must not hide listed members or enter the ranking denominator');
  // intra-theme ranks depend on the selected window, preserve ties and missingness.
  const comparison = buildGroupStrength({ themes: [{ ...themes[0], subThemes: [{ name: 'A', tickers: ['A1', 'A2', 'A3', 'A4'] }] }], rows: [row('A1', 10, 5), row('A2', 12, 5), row('A3', 8, 4)], benchmark: { ret3m: 2, asOf: '2026-10-09' } }).groups[0];
  if (comparison.rankedMembers.map((member) => member.rank).join(',') !== '1,1,3,' || comparison.rankedMembers[0].vsBenchmark !== 3) fail('P1622 tied leaders and a missing return must not receive arbitrary ranks');
  const shortWindow = buildGroupStrength({ themes: [{ ...themes[0], subThemes: [{ name: 'A', tickers: ['A1', 'A2', 'A3', 'A4'] }] }], rows, sortKey: 'ret1m' }).groups[0];
  if (shortWindow.rankedMembers[0].sym !== 'A2') fail('P1622 intra-theme leader must change with the selected return window');
  const mismatched = buildGroupStrength({ themes, rows, benchmark: { ret3m: 2, asOf: '2026-10-02' } }).groups[0];
  if (mismatched.vsBenchmark != null || mismatched.rankedMembers.some(member => member.vsBenchmark != null)) fail('P1623 different close dates must hold S&P comparisons');
  const mixed = buildGroupStrength({ themes, rows: rows.map(item => item.sym === 'A1' ? { ...item, factorSessionDate: '2026-10-02' } : item) }).groups.find(group => group.name === 'A');
  if (mixed.ret3m != null || mixed.rank != null || mixed.rankedMembers.some(member => member.rank != null)) fail('P1623 mixed close dates must hold group medians and intra-theme ranks');
  const unknown = buildGroupStrength({ themes, rows: rows.map(item => ({ ...item, factorSessionDate: null })) }).groups[0];
  if (unknown.ret3m != null || unknown.rankedMembers.some(member => member.rank != null)) fail('P1623 missing close dates cannot certify relative strength');
  // Expert review M15: one member on an older close is held out of the theme-level value (and counted), not the whole theme.
  const lagged = buildGroupStrength({ themes, rows: rows.map(item => item.sym === 'A1' ? { ...item, factorSessionDate: '2026-10-08' } : item) }).themes.t1;
  if (lagged.value == null || lagged.members !== 7 || lagged.excluded !== 1 || lagged.basis !== '2026-10-09') fail(`M15 a theme summary must drop the older-close member and keep its median: ${JSON.stringify(lagged)}`);
  // M10/M20: the AI capex power layer never links the oil-and-gas energy theme; provider names stay off the body text.
  const { AI_CAPEX_FLOW, AI_BOTTLENECK_LEAD_TIMES } = await load('src/domain/themes/ai-capex-flow.js');
  const power = AI_CAPEX_FLOW.layers.find((layer) => layer.id === 'power');
  if (power.themes.includes('energy') || !power.groups?.includes('industrials:전력장비/그리드')) fail('M10 the power layer must link utilities and the power-equipment sub-theme, not the energy theme');
  const capexSource = readFileSync(path.join(root, 'src/ui/components/theme-strength.js'), 'utf8');
  if (!AI_CAPEX_FLOW.asOf || !AI_BOTTLENECK_LEAD_TIMES.asOf || /el\(doc, 'p', `[^`]*\$\{AI_(CAPEX_FLOW|BOTTLENECK_LEAD_TIMES)\.source\}/.test(capexSource)) fail('M20 the capex body must show the date and keep the provider in the hover title');
  // The split is a dated, published reference (source kept in AI_CAPEX_FLOW.source), never labelled as an AIO estimate.
  if (!/\d{4}/.test(AI_CAPEX_FLOW.source) || /추정 배분/.test(capexSource)) fail('v57.79 the AI capex split must be a cited, dated reference'); // text-pin-ok: retirement absence
  // Lineage metadata stays in data-aio-lineage; value-basis.js turns any `title` into a visible reader card.
  if (/el\.title\s*=\s*sym\s*\+/.test(readFileSync(path.join(root, 'js/aio-core.js'), 'utf8'))) fail('v57.79 annotateLiveDataSinks must not write lineage into title'); // text-pin-ok: retirement absence
}

// same-session breadth facts, zero events and question-selected prompt parity.
{
  const { buildBreadthSnapshot } = await load('src/domain/market/breadth/breadth-snapshot.js');
  const { buildMarketContentContext } = await load('src/ai/context/market-content.js');
  const history = [{ date: '2026-10-09', spx: 7800, advanceRatio: .639, breadthNewHighs: 24, breadthNewLows: 13, breadth50: 34.7, breadth200: 49.9 }, { date: '2026-10-10', spx: null, breadth50: 99 }];
  const snap = buildBreadthSnapshot(history);
  if (snap.asOf !== '2026-10-09' || snap.cards.length !== 4 || snap.cards[0].second !== '하락 36.1%' || snap.cards[2].share !== 34.7) fail('P1620 weekend/future observations must not enter a common close snapshot');
  if (buildBreadthSnapshot([{ date: '2026-10-09', spx: 7800, breadthNewHighs: 0, breadthNewLows: 0 }]).cards[0]?.share !== null) fail('P1620 zero high/low events must not invent a percentage');
  if (buildBreadthSnapshot([]).cards.length) fail('P1620 missing breadth must remain absent');
  {
    // The screener lane lags the S&P 500 close by hours; the previous session shows, labelled, never mixed.
    const lag = buildBreadthSnapshot([{ date: '2026-10-12', spx: 7807, breadth50: 35.7 }, { date: '2026-10-13', spx: 7805 }]);
    if (lag.asOf !== '2026-10-12' || lag.laggingFrom !== '2026-10-13' || !lag.cards.some((card) => card.id === 'breadth50')) fail('v57.54 lagging breadth must show the previous session with laggingFrom, got ' + JSON.stringify(lag));
    const stale = buildBreadthSnapshot([{ date: '2026-10-01', spx: 7700, breadth50: 40 }, { date: '2026-10-13', spx: 7805 }]);
    if (stale.cards.length) fail('v57.54 breadth older than the previous session must stay absent');
  }
  const prompt = buildMarketContentContext({ query: '신고가와 시장 폭', history });
  if (!prompt.includes('신고가 24개') || !prompt.includes('34.7%') || prompt.includes('99.0%')) fail('P1621 chat breadth facts must match the same completed-session UI model');
  if (buildMarketContentContext({ query: '안녕', history })) fail('P1621 unrelated questions must not inject extra market facts');
  const { homeParticipationSeries } = await load('src/ui/components/home-kpi-trend.js');
  const low = [{ date: '2026-10-09', spx: 7800, breadth50: .5 }];
  if (homeParticipationSeries(low).b50[0]?.value !== .5 || buildBreadthSnapshot(low).cards[0]?.share !== .5) fail('P1623 sub-one percent breadth must retain the same percent unit in chart and snapshot');
  // The AI scenario context reads the screen's inputs (credit, rates, macro history), not history alone.
  const { buildQuestionDomainContext } = await load('src/ai/context/market-content.js');
  const marketSource = readFileSync(path.join(root, 'src/ai/context/market-content.js'), 'utf8');
  // Through the shared interpretation, whose browser adapter collects collectMarketInputs(root).
  if (!/renderMarketScenarioModel\(marketInterpretation\(root\)\.scenarios\)/.test(marketSource) || /renderMarketScenarioContext\(\{\s*history\s*:/.test(marketSource) || !/market: collectMarketInputs\(root(?:, \{ now: nowMs \})?\)/.test(readFileSync(path.join(root, 'src/data/selectors/interpretation.js'), 'utf8'))) fail('P1729 the AI scenario context must be built from collectMarketInputs(root)');
  if (typeof buildQuestionDomainContext !== 'function') fail('P1729 buildQuestionDomainContext export missing');
}

// A Korean quote's change comes from the verified previous KRX close (2026-10-13: the provider's previous close
// was one session behind after the 10/9 holiday — ^KQ11 -6.19% against -1.43%, 005930 -6.59% against -5.58%).
// A US index quote's change is measured from the history close before its own New York session (A1: ^VIX 30.88 printed
// +8.58% against a close two sessions old). Both rules live in src/domain/market/session/quote-basis.js; the page side and
// its pending store in src/data/quote-basis.js.
{
  const { verifyKrQuoteChange, krIndexCloseRead, verifyUsQuoteChange } = await load('src/domain/market/session/quote-basis.js');
  const { installQuoteBasis, quoteBasisContext } = await load('src/data/quote-basis.js');
  const krNow = Date.parse('2026-10-13T08:00:00.000Z');
  const history = [
    { date: '2026-10-08', kosdaq: 892.27, kospi: 6625.93, fieldMeta: { kosdaq: { observedAt: '2026-10-08T00:00:00.000Z' } } },
    { date: '2026-10-09', kosdaq: 892.27, kospi: 6625.93, fieldMeta: { kosdaq: { observedAt: '2026-10-08T11:05:40.000Z' } } },
    { date: '2026-10-11', kosdaq: 892.27, kospi: 6625.93, fieldMeta: { kosdaq: { observedAt: '2026-10-08T11:05:40.000Z' } } },
    { date: '2026-10-12', kosdaq: 849.19, kospi: 6384.24, fieldMeta: { kosdaq: { observedAt: '2026-10-12T00:00:00.000Z' } } },
    { date: '2026-10-13', kosdaq: 837.03, kospi: 6035.35, fieldMeta: { kosdaq: { observedAt: '2026-10-13T06:32:50.000Z', valueBasis: 'latest-completed-close' } } }];
  const rows = [{ sym: '005930.KS', ret1d: -5.58, factorSessionDate: '2026-10-13' }];
  const win = { _aioHistory: history, _aioGetCanonicalScreenerRows: () => rows };
  const verify = (q, price, pct) => verifyKrQuoteChange(q, price, pct, quoteBasisContext(win, krNow));
  const kq = verify({ symbol: '^KQ11', _source: 'live:yahoo-proxy', _atomicObservedAt: '2026-10-13T06:32:50.000Z', regularMarketPreviousClose: 892.27 }, 837.03, -6.19);
  if (!kq || kq.status !== 'corrected' || Math.abs(kq.pct + 1.432) > 0.01 || kq.prevClose !== 849.19 || kq.basisDate !== '2026-10-12') fail(`P1728 ^KQ11 must be recomputed from the verified 10/12 close: ${JSON.stringify(kq)}`);
  const samsung = verify({ symbol: '005930.KS', _source: 'live:yahoo-proxy', _atomicObservedAt: '2026-10-13T06:30:12.000Z', regularMarketPreviousClose: 250500 }, 234000, -6.59);
  if (!samsung || samsung.pct !== -5.58 || samsung.basis !== 'screener-reconciled-session-change') fail(`P1728 005930 must use the reconciled same-session change: ${JSON.stringify(samsung)}`);
  const nextDay = verify({ symbol: '005930.KS', _source: 'live:yahoo-proxy', _atomicObservedAt: '2026-10-14T02:00:00.000Z', regularMarketPreviousClose: 250500 }, 236000, -5.8);
  if (!nextDay || nextDay.pct !== null || nextDay.basis !== 'kr-previous-close-unverified') fail(`P1728 a KR change with no verified basis must be withheld: ${JSON.stringify(nextDay)}`);
  win._aioHistory = history.slice(0, 3);
  const stale = verify({ symbol: '^KQ11', _source: 'live:yahoo-proxy', _atomicObservedAt: '2026-10-13T06:32:50.000Z', regularMarketPreviousClose: 892.27 }, 837.03, -6.19);
  if (!stale || stale.status !== 'unverified') fail('P1728 a history that stops before the previous day must not verify the change');
  if (verify({ symbol: '^KQ11', _source: 'live:naver' }, 837, -1.4) !== null || verify({ symbol: 'NVDA' }, 100, 1) !== null) fail('P1728 KRX-origin and non-KR quotes pass through unchanged');
  win._aioHistory = history;
  win._aioHistoryMeta = { loadedAt: krNow - 7 * 3600000 };
  if (verify({ symbol: '^KQ11', _source: 'live:yahoo-proxy', _atomicObservedAt: '2026-10-13T06:32:50.000Z', regularMarketPreviousClose: 892.27 }, 837.03, -6.19).status !== 'unverified') fail('P1728 a history loaded more than six hours ago must not verify the change');
  delete win._aioHistoryMeta;
  const read = krIndexCloseRead('kosdaq', history, { now: krNow });
  if (!read || read.date !== '2026-10-13' || read.prevDate !== '2026-10-12' || Math.abs(read.pct + 1.432) > 0.01) fail(`P1729 the AI header KR close read must name both sessions: ${JSON.stringify(read)}`);

  // US: the stated rows are the A1 week (closes 11/19 28.44 and 11/20 35.89, weekend rows carried forward).
  const usNow = Date.parse('2026-11-23T13:00:00.000Z');
  const vixRow = (date, vix, observedAt, relation = 'latest-completed-close') => ({ date, vix, fieldMeta: { vix: { observedAt, sessionDate: observedAt.slice(0, 10), observationRelation: relation } } });
  const usHistory = [vixRow('2026-11-19', 28.44, '2026-11-19T21:15:01.000Z'), vixRow('2026-11-20', 35.89, '2026-11-20T21:15:01.000Z'),
    vixRow('2026-11-21', 35.89, '2026-11-20T21:15:01.000Z', 'carried-forward'), vixRow('2026-11-22', 35.89, '2026-11-20T21:15:01.000Z', 'carried-forward')];
  const vixQuote = (prev, pct, at = '2026-11-23T12:30:00.000Z') => ({ symbol: '^VIX', _atomicObservedAt: at, regularMarketPreviousClose: prev, regularMarketPrice: 30.88, regularMarketChangePercent: pct });
  const usCtx = { history: usHistory, now: usNow };
  const same = verifyUsQuoteChange(vixQuote(35.89, -13.96), 30.88, -13.96, usCtx);
  if (!same || same.status !== 'agree' || same.pct !== -13.96 || same.prevClose !== 35.89) fail(`A1 a same-session provider pair must stay: ${JSON.stringify(same)}`);
  const stalePair = verifyUsQuoteChange(vixQuote(28.44, 8.58), 30.88, 8.58, usCtx);
  if (!stalePair || stalePair.status !== 'corrected' || stalePair.prevClose !== 35.89 || stalePair.basisDate !== '2026-11-20' || Math.abs(stalePair.pct + 13.96) > 0.01) fail(`A1 a pair against an older close must be replaced from the history close: ${JSON.stringify(stalePair)}`);
  const holiday = [vixRow('2026-11-25', 24.1, '2026-11-25T21:15:01.000Z')];
  // v60.68: an exchange holiday is no missed session — the close before it is the basis (11/27 the provider's pair read
  // VIX -11.2% against 26.80 while the 11/25 close was 28.29, -15.8%); a history that lacks an open session still is none.
  const overHoliday = verifyUsQuoteChange(vixQuote(22.6, 7.5, '2026-11-27T15:00:00.000Z'), 24.3, 7.5, { history: holiday, now: Date.parse('2026-11-27T16:00:00.000Z') });
  if (overHoliday?.status !== 'corrected' || overHoliday.basisDate !== '2026-11-25' || Math.abs(overHoliday.pct - (24.3 / 24.1 - 1) * 100) > 1e-9) fail(`v60.68 A1 the close before an exchange holiday is the quote's basis: ${JSON.stringify(overHoliday)}`);
  if (verifyUsQuoteChange(vixQuote(22.6, 7.5, '2026-11-27T15:00:00.000Z'), 24.3, 7.5, { history: [vixRow('2026-11-24', 24.1, '2026-11-24T21:15:01.000Z')], now: Date.parse('2026-11-27T16:00:00.000Z') }) !== null) fail('v60.68 A1 a history one open session short keeps the provider pair');
  if (verifyUsQuoteChange(vixQuote(28.44, 8.58), 30.88, 8.58, { history: [], now: usNow }) !== null) fail('A1 a missing history keeps the provider pair');
  if (verifyUsQuoteChange(vixQuote(28.44, 8.58), 30.88, 8.58, { ...usCtx, loadedAt: usNow - 7 * 3600000 }) !== null) fail('A1 a history loaded more than six hours ago keeps the provider pair');

  // The page side: a batch before install waits in the store and is applied on install; a corrected quote is re-based;
  // a US index checked before the history arrived is applied again when it lands.
  const applied = [];
  const listeners = {};
  const page = { _liveData: {}, applyLiveQuotes: (quotes) => applied.push(...quotes), addEventListener: (type, fn) => { listeners[type] = fn; },
    _aioQuotePending: { '^VIX': { quote: vixQuote(28.44, 8.58), revision: null } } };
  const basis = installQuoteBasis(page, { now: () => usNow });
  if (applied.length !== 1 || applied[0].symbol !== '^VIX') fail('A1 a batch parked before install must be applied once the basis owner installs');
  const before = basis.batch([vixQuote(28.44, 8.58)], 'r1')(vixQuote(28.44, 8.58), 30.88, 8.58, null);
  if (before.pct !== 8.58 || !page._aioQuotePending['^VIX']) fail(`A1 with no history the provider pair stays and the quote waits for the history: ${JSON.stringify(before)}`);
  page._liveData['^VIX'] = { revision: 'r1' };
  page._aioHistory = usHistory;
  applied.length = 0;
  listeners['aio:historyLoaded']();
  if (applied.length !== 1) fail('A1 a quote waiting for the history is applied again when it lands');
  const card = basis.batch([vixQuote(28.44, 8.58)], 'r2')(vixQuote(28.44, 8.58), 30.88, 8.58, null);
  if (Math.abs(card.pct + 13.96) > 0.01 || card.quote.regularMarketPreviousClose !== 35.89 || Math.abs(card.quote.regularMarketChange + 5.01) > 1e-9 || card.quote.changeBasis !== 'history-previous-close') fail(`A1 the VIX card must read 30.88 and -13.96% on the 11/20 close: ${JSON.stringify(card)}`);
  // Batches parked before install are applied once, in arrival order, each symbol with its latest quote.
  const order = { _liveData: {}, AIO: {}, addEventListener() {} };
  const park = (quotes) => quotes.forEach((q) => { (order._aioQuotePending = order._aioQuotePending || {})[q.symbol] = { quote: q, revision: null }; });
  const late = { ...vixQuote(28.44, 8.58), regularMarketPrice: 31 };
  park([vixQuote(28.44, 8.58), { symbol: '^GSPC', regularMarketPrice: 7000 }]);
  park([late]);
  const orderRuns = [];
  order.applyLiveQuotes = (quotes) => orderRuns.push(quotes);
  installQuoteBasis(order, { now: () => usNow });
  if (orderRuns.length !== 1 || orderRuns[0].map((q) => q.symbol).join() !== '^VIX,^GSPC' || orderRuns[0][0] !== late) fail(`A1 parked batches must be applied once in arrival order: ${JSON.stringify(orderRuns)}`);
  // The lazy load fails: parked quotes are applied on the provider's pair; the next batch retries and the one after is verified.
  const { loadQuoteBasis } = await load('src/app/bootstrap.js');
  const offline = { _liveData: {}, AIO: {}, _aioHistory: usHistory, addEventListener() {}, _aioQuotePending: { '^VIX': { quote: vixQuote(28.44, 8.58), revision: null } } };
  const offlineRuns = [];
  offline.applyLiveQuotes = (quotes) => offlineRuns.push(quotes);
  let loads = 0;
  const quoteBasisModule = await load('src/data/quote-basis.js');
  await loadQuoteBasis(offline, () => usNow, () => (++loads === 1 ? Promise.reject(new Error('offline')) : Promise.resolve(quoteBasisModule)));
  if (offlineRuns.length !== 1 || offlineRuns[0][0].symbol !== '^VIX') fail('A1 a failed basis load must still apply the parked quotes');
  const plain = offline.AIO.quoteBasis.batch([vixQuote(28.44, 8.58)], 'o1')(vixQuote(28.44, 8.58), 30.88, 8.58, null);
  if (plain.pct !== 8.58 || plain.quote.regularMarketPreviousClose !== 28.44) fail(`A1 without the basis owner a quote keeps the provider pair: ${JSON.stringify(plain)}`);
  await new Promise((resolve) => setTimeout(resolve, 0));
  const retried = offline.AIO.quoteBasis.batch([vixQuote(28.44, 8.58)], 'o2')(vixQuote(28.44, 8.58), 30.88, 8.58, null);
  if (loads !== 2 || Math.abs(retried.pct + 13.96) > 0.01) fail(`A1 the retried load must verify the next batch: loads ${loads}, ${JSON.stringify(retried)}`);
  const held = { pct: 0.5, quote: vixQuote(30.73, 0.5) };
  if (basis.batch([], 'r3')(vixQuote(28.44, 8.58), 30.88, 8.58, held).pct !== 0.5) fail('A1 a published close the quote may not replace keeps its change');
  const technicalSource = readFileSync(path.join(root, 'src/ai/context/technical-lines.js'), 'utf8');
  if (!/krDayChange\(symbol, analysis\.asOf, analysis\.last\.close\)/.test(technicalSource)) fail('v60.42 P1728 the technical block must use the verified KR change');
}

// The news exclusion lists match English keywords as whole words — 'nfl' inside "inflation" dropped every
// inflation headline (2 of 5 blocked items in the 2026-10-28 feed). Korean keywords stay substring matches.
// Every news list uses one matcher (src/domain/news/keyword-match.js) — scoring, topics, exclusion, Telegram.
{
  const hit = (await load('src/domain/news/selection.js')).isBlacklistedNewsText;
  const kept = ['Stocks Rise Pre-Bell as Traders Await Fed Policy Decision, Inflation Report', 'Iran Seeks to Curb Inflation, Expand Food Subsidies', 'Updating guidance, Nvidia lifts outlook', 'Unbanked users drive fintech growth', '밈주식 열풍에 거래대금 급증'];
  const dropped = ['NFL ratings slip again', 'Kardashian launches brand', 'Best laptops of the year', '아파트값 상승', '강원도 산불', 'This token could reach $100 by 2027'];
  const wrong = [...kept.filter(hit).map((t) => `dropped: ${t}`), ...dropped.filter((t) => !hit(t)).map((t) => `kept: ${t}`)];
  if (wrong.length) fail(`P2116 news blacklist matches whole English words and Korean substrings: ${wrong.join(' | ')}`);
  const { keywordHit } = await load('src/domain/news/keyword-match.js');
  const rule = [['taxi drivers', 'tax', false], ['new taxes', 'tax', true], ['surgery partners', 'surge', false], ['ai chips', 'chip', true], ['금리가 오른다', '금리', true], ['금리 상승', '금', false], ['핵심 인재', '핵', false], ['북한 핵 실험', '핵', true]];
  const misses = rule.filter(([text, keyword, expected]) => keywordHit(text, keyword) !== expected);
  if (misses.length) fail(`P2117 one keyword rule (whole English words + plural, Korean substrings, lone syllables stand alone): ${JSON.stringify(misses)}`);
  const excluded = [['투자 분위기 살아나', '위기', false], ['금융 위기 우려', '위기', true], ['위기감 확산', '위기', true], ['분위기 반전 속 금융 위기', '위기', true]];
  const excludedMisses = excluded.filter(([text, keyword, expected]) => keywordHit(text, keyword) !== expected);
  const { classifyNewsTextStance: stanceOf } = await load('src/domain/news/scoring.js');
  if (excludedMisses.length || stanceOf('연말 랠리 분위기, 코스피 강세') === 'warn') fail(`v59.97 a Korean keyword does not hit inside a listed longer word ('위기' in '분위기'): ${JSON.stringify(excludedMisses)} / stance ${stanceOf('연말 랠리 분위기, 코스피 강세')}`);
  const moreExcluded = [['부도덕한 경영 논란', '부도', false], ['건설사 부도 우려', '부도', true], ['상향식 예산 편성', '상향', false], ['목표가 상향', '상향', true], ['하향식 접근', '하향', false], ['전망 하향', '하향', true]];
  const moreMisses = moreExcluded.filter(([text, keyword, expected]) => keywordHit(text, keyword) !== expected);
  if (moreMisses.length) fail(`v59.98 '부도' in '부도덕', '상향' in '상향식' and '하향' in '하향식' are not stance hits: ${JSON.stringify(moreMisses)}`);
  const { installTelegramCollector } = await load('src/data/providers/telegram-direct.js');
  const tg = {};
  installTelegramCollector(tg);
  // Coverage pass: the AI chat ranks Telegram posts for a question by shared keywords; '엔' matched inside
  // '엔비디아' and 'ai' inside 'said', so an Nvidia question pulled yen posts. One keyword rule here too.
  const { telegramItemQueryRelevance } = await load('src/domain/news/selection.js');
  const tgRel = typeof telegramItemQueryRelevance === 'function' ? [
    telegramItemQueryRelevance({ text: '엔비디아 실적 발표 앞두고 반도체 강세', tickers: [] }, '엔비디아 전망은?'),
    telegramItemQueryRelevance({ text: '엔화 약세에 엔/달러 150 돌파', tickers: [] }, '엔화 전망'),
    telegramItemQueryRelevance({ text: 'He said again the market is fine', tickers: [] }, 'ai 반도체'),
    telegramItemQueryRelevance({ text: 'NVDA beats', tickers: ['NVDA'] }, 'nvda 어때'),
  ] : null;
  if (!tgRel || tgRel.join() !== '0,1,0,4') fail(`v59.42 Telegram chat relevance uses the one keyword rule (엔비디아≠엔, said≠ai): ${JSON.stringify(tgRel)}`);
  // Coverage pass: the 뉴스 page source label reads the audit's market-news eligibility, which counted through a
  // global that never existed and was always 0, so the page was held at SNAPSHOT however many articles it showed.
  const { installNewsSelection } = await load('src/app/news-selection-entry-points.js');
  const { briefingWindowKST } = await load('src/domain/news/scoring.js');
  // The audit ages rows against Date.now(), and the row sat 2 h before the completed cycle's end. At 06-08 KST
  // (21-23Z) that end is the previous 08:00, so the row was ~25 h old and read stale (CI failed 10-29 22:39Z, 10-30 22:36Z).
  // The block runs on fixed clocks, so the wall-clock hour no longer decides the result. v59.49: the audit now ages rows
  // with the page's completed-cycle rule, so 07:00 KST (row ~25 h old, still the latest cycle) counts as current too.
  const host = { extractTickers: () => [], getDisplayTickers: () => [], getDisplayTitle: (item) => item.title, _serverDataMeta: {} };
  installNewsSelection(host);
  const realNow = Date.now;
  for (const fixedNow of [Date.parse('2026-10-13T03:00:00Z'), Date.parse('2026-10-12T22:00:00Z')]) {
    Date.now = () => fixedNow;
    let newsAudit;
    try {
      const nowIso = new Date(briefingWindowKST(fixedNow).end - 2 * 3600000).toISOString(); // inside the completed cycle
      const auditRows = ['Fed holds rates as inflation cools', 'Nvidia chips rally on AI demand', 'Treasury yields slip after jobs report']
        .map((title, k) => ({ title, desc: '', source: 'Reuters', tier: 1, country: 'us', topic: 'macro', score: 80 - k, pubDate: nowIso, link: `https://e.test/${k}` }));
      newsAudit = { rows: auditRows.length, ...host.AIO.getNewsSelectionAudit(auditRows) };
    } finally { Date.now = realNow; }
    if (!(newsAudit.marketNewsEligible > 0) || newsAudit.verification.stale !== 0 || newsAudit.verification['headline-only'] !== newsAudit.rows) fail(`v59.42 the news selection audit counts market-news eligibility and current rows (now ${new Date(fixedNow).toISOString()}): ${JSON.stringify({ eligible: newsAudit.marketNewsEligible, verification: newsAudit.verification })}`);
  }
  if (!tg.isTelegramMsgRelevant('Lead time for chips shrinks as stock market earnings beat') || tg.isTelegramMsgRelevant('Join our ad channel for stock market tips')) fail('P2116 Telegram spam words match whole words: "lead " is kept, "ad " still drops');
}

// The provisional post-08:00 news slot — after the bundle end, not already in the bundle, newest first, at most six.
{
  const { selectIntradayNews } = await load('src/domain/news/stories.js');
  const end = Date.parse('2026-10-12T23:00:00Z');
  const row = (minutes, title, link) => ({ title, link, source: 'Wire', publishedAt: new Date(end + minutes * 60000).toISOString() });
  const rows = [row(-5, 'before cut', 'https://a/1'), row(30, 'kept one', 'https://a/2'), row(60, 'in bundle', 'https://a/3?utm=x'),
    row(90, 'dup title', 'https://a/4'), ...Array.from({ length: 8 }, (_, i) => row(100 + i, `extra ${i}`, `https://b/${i}`))];
  const canonical = [{ title: 'other', link: 'https://a/3' }, { title: 'Dup  Title', link: 'https://c/9' }];
  const picked = selectIntradayNews(rows, { cycleEndMs: end, canonical, nowMs: end + 6 * 3600000, max: 6 });
  if (picked.length !== 6 || picked.some((item) => ['before cut', 'in bundle', 'dup title'].includes(item.title)) || picked[0].title !== 'extra 7') fail(`P1730 intraday slot selection wrong: ${picked.map((item) => item.title).join(',')}`);
  if (selectIntradayNews(rows, { cycleEndMs: NaN }).length || selectIntradayNews(null, { cycleEndMs: end }).length) fail('P1730 no bundle end or no rows must hide the slot');
  const newsPage = readFileSync(path.join(root, 'src/ui/pages/news.js'), 'utf8');
  if (!/08:00 이후 속보, 잠정/.test(newsPage) || !/한국장 시간대 기사는 속보 칸에, 정식 묶음은 다음 08:00 수집본/.test(newsPage)) fail('P1730 the news screen must label the slot and the post-close header');
}

// ── P1418: portfolio 점검 — published-default verdicts only, hidden currency mix detected ─────
{
  const { derivePortfolioChecks } = await load('src/domain/portfolio/checks.js');
  const { derivePortfolioSurface } = await load('src/domain/portfolio/surface.js');
  const surface = { currencyState: 'declared-single', baseCurrency: 'USD', totalAssets: 1100, positionValue: 1000, rows: [
    { symbol: 'AAA', value: 600, currency: 'USD', sector: 'Technology' }, { symbol: 'BBB', value: 300, currency: 'USD', sector: 'Technology' }, { symbol: 'CCC', value: 100, currency: 'USD', sector: 'Energy' }, { symbol: 'DDD', value: null, currency: 'USD' }] };
  const result = derivePortfolioChecks({ surface, assetTypeOf: () => '개별 주식' });
  const byId = Object.fromEntries(result.checks.map((check) => [check.id, check]));
  if (result.excluded !== 1 || byId['single-holding'].status !== 'attention' || !/AAA 60\.0%/.test(byId['single-holding'].value)) fail(`P1418 single-holding check wrong: ${JSON.stringify(byId['single-holding'])}`);
  if (byId['single-currency'].status !== 'info' || byId.region.status !== 'info' || byId.fees.status !== 'unknown') fail('P1418 only rules with a published default may carry a verdict');
  if (derivePortfolioChecks({ surface: { ...surface, currencyState: 'mixed-without-conversion' } }).status !== 'unavailable') fail('P1418 an unconverted currency mix must hold the checks');
  // Entered cash is read from surface.cash, and a mostly-unpriced book holds the concentration verdict.
  const sparse = derivePortfolioChecks({ surface: { currencyState: 'declared-single', baseCurrency: 'USD', totalAssets: null, positionValue: null, cash: 5000, rows: [{ symbol: 'QQQ', value: 900, currency: 'USD' }, { symbol: 'TSLA', value: null }, { symbol: '105560', value: null }] } });
  const sparseById = Object.fromEntries(sparse.checks.map((check) => [check.id, check]));
  if (sparseById['single-holding'].value !== '판정 보류' || sparseById['single-holding'].status !== 'unknown' || sparseById.cash.value !== '비중 보류') fail(`v57.55 review: unpriced holdings must hold the concentration verdict and entered cash must not read '미입력', got ${JSON.stringify([sparseById['single-holding'], sparseById.cash])}`);
  // Undeclared US + Korean holdings are a hidden mix: held, not summed as one unit.
  const hidden = derivePortfolioSurface({ state: { readState: 'ready', holdingsKnown: true, status: 'current', cash: 0, cashKnown: true, holdings: [{ symbol: 'AAPL', shares: 1, price: 100 }, { symbol: '005930.KS', shares: 1, price: 100000 }] }, liveData: {}, vix: null });
  if (hidden.totalAssets === 100100 || hidden.currencyState !== 'mixed-without-conversion') fail(`P1418 undeclared USD + KRW holdings were summed: ${hidden.totalAssets} ${hidden.currencyState}`);
}

// ── P1419: screener position instead of a letter grade; post-hoc validation summary ─────────
{
  const { rankGrade } = await load('src/ui/pages/screener.js');
  if (rankGrade(85) !== '상위 15%' || rankGrade(100) !== '상위 1%' || rankGrade(null) !== null || /^[A-F]$/.test(String(rankGrade(90)))) fail('P1419 the rank cell must show the percentile position, not a letter grade');
  const { summarizeValidation } = await load('src/ui/components/screener-validation.js');
  const sample = summarizeValidation([{ date: '2026-09-30', n: 800, dates: 6, quantileSpreadNet: 1.2, netHitRate: 66.7, transactionCostPct: 0.2, ic: { composite: 0.05 } }, { date: '2026-10-01', n: 845, dates: 6, quantileSpreadNet: -3.27, netHitRate: 33.3, transactionCostPct: 0.23, ic: { composite: -0.039 } }], { status: 'BLOCKED', predictiveValidation: 'not-established' });
  if (sample.wins !== 2 || sample.tone !== 'neutral' || sample.distinguishable !== false || !/아직 우연과 구별 안 됨\(표본 6회\)/.test(sample.undecided) || sample.series.length !== 2 || !/생존 편향/.test(sample.validation)) fail(`P1419/D11 a 6-rebalance record without |t|>=2 must read as undecided, not 뒤처짐: ${JSON.stringify(sample)}`);
  // The verdict needs the spread's own per-rebalance t; an IC t alone no longer decides.
  const decided = summarizeValidation([{ date: '2026-10-01', n: 845, dates: 12, quantileSpreadNet: -3.27, quantileSpreadNetByDate: [-3.1, -3.4, -2.9, -3.6, -3.0, -3.3, -3.2, -3.5, -2.8, -3.7, -3.3, -3.0], netHitRate: 25, transactionCostPct: 0.23, ic: { composite: -0.039, compositeT: -2.4 } }], null);
  if (decided.tone !== 'burden' || decided.distinguishable !== true) fail(`D11 12 rebalances with a spread |t|>=2 keep the sign verdict: ${JSON.stringify(decided)}`);
  const icOnly = summarizeValidation([{ date: '2026-10-01', n: 845, dates: 12, quantileSpreadNet: -3.27, netHitRate: 25, transactionCostPct: 0.23, ic: { composite: -0.039, compositeT: -2.4 } }], null);
  if (icOnly.tone !== 'neutral' || icOnly.distinguishable !== false) fail(`v58.63 A11: an IC t without the spread series must not colour the spread: ${JSON.stringify(icOnly)}`);
  if (summarizeValidation([], null).available) fail('P1419 no history must not read as a result');
}

// ── P1449: stored validation rows must prove they were produced by the live model ───────────
{
  const { summarizeValidation } = await load('src/ui/components/screener-validation.js');
  const { buildScreenerModelFingerprint, renormalizedWeightsOver } = await load('src/domain/screener/model-fingerprint.js');
  const { MODEL_DEFAULT_WEIGHTS } = await load('src/domain/screener/factor-weights.js');
  // The canonical renormalization over the backtest's computable factors is pinned so a second
  // weights vector cannot drift in silently (the 37.0/27.4/21.9/13.7 vs 39.0/28.0/22.0/11.0 split).
  const renormed = renormalizedWeightsOver(MODEL_DEFAULT_WEIGHTS);
  if (JSON.stringify(renormed) !== JSON.stringify({ momentum: 0.3333, trend: 0.1667, lowvol: 0.3333, kalman: 0.1667 })) {
    fail(`P1449 the model-default renormalization shifted: ${JSON.stringify(renormed)}`);
  }
  const live = buildScreenerModelFingerprint();
  const matchRow = { date: '2026-10-01', n: 845, dates: 6, quantileSpreadNet: 1.2, netHitRate: 66.7, transactionCostPct: 0.2, ic: { composite: 0.05 }, modelFingerprint: live };
  if (summarizeValidation([matchRow], { status: 'BLOCKED' }).modelMatch !== true) fail('P1449 a same-fingerprint record must read as the live ranking validation');
  const stale = summarizeValidation([matchRow], { status: 'BLOCKED' });
  if (!/같은 순위를|앞섰습니다|아직 구별 불가|우연과 구별 안 됨/.test(stale.verdict)) fail('P1449 a matched record keeps the performance claim');
  const mismatchRow = { ...matchRow, modelFingerprint: buildScreenerModelFingerprint({ weights: { momentum: 0.39, trend: 0.28, lowvol: 0.22, kalman: 0.11 } }) };
  const mismatch = summarizeValidation([mismatchRow], { status: 'BLOCKED' });
  if (mismatch.modelMatch !== false || !/다른 이전 모델|모델 지문/.test(mismatch.verdict)) fail(`P1449 a mismatching fingerprint must read as a different-model disclosure: ${JSON.stringify(mismatch)}`);
  const legacyRow = { date: '2026-10-01', n: 845, dates: 6, quantileSpreadNet: 1.2, netHitRate: 66.7, transactionCostPct: 0.2, ic: { composite: 0.05 } };
  const legacy = summarizeValidation([legacyRow], { status: 'BLOCKED' });
  if (legacy.modelMatch !== false || !/다른 이전 모델|모델 지문/.test(legacy.verdict)) fail('P1449 a pre-fingerprint record must read as a different-model disclosure');
}

// ── v57.77: one validation view — #screener-validation adds the history curve and decision rule to the 과거 검증 tab,
// never a second verdict/summary fold ──────────────────────────────────────────────────────
{
  const { renderScreenerValidation, summarizeValidation } = await load('src/ui/components/screener-validation.js');
  const node = (tag) => ({ tag, children: [], className: '', textContent: '', dataset: {}, append(...kids) { this.children.push(...kids); }, replaceChildren(...kids) { this.children = [...kids]; } });
  const host = node('section');
  const doc = { getElementById: (id) => id === 'screener-validation' ? host : null, createElement: node };
  const history = [{ date: '2026-10-01', n: 845, dates: 6, quantileSpreadNet: -1.8, netHitRate: 33.3, transactionCostPct: 0.4, ic: { composite: -0.005 } }];
  renderScreenerValidation({ documentRef: doc, root: { _aioScreenerBacktestHistory: history, _aioModelValidationStatus: { status: 'BLOCKED' } } });
  const tags = host.children.map((child) => child.tag);
  const text = host.children.map((child) => child.textContent).join(' ');
  const verdict = summarizeValidation(history, { status: 'BLOCKED' }).verdict;
  if (tags.includes('details') || tags.includes('summary') || text.includes(verdict) || !/판정은 기록이 12회 이상/.test(text) || host.dataset.aioScreenerValidationRenderer !== 'native') {
    fail(`v57.77 the validation block must add only the curve and decision rule, not repeat the 과거 검증 verdict: ${JSON.stringify({ tags, text })}`);
  }
}

// ── P1397: chart analysis — VCP run, pivot, state (no grade) ─────────────────────────────────
{
  const { analyzeChart, detectContractions } = await load('src/domain/technical/chart-analysis.js');
  // Uptrend, then a base whose pullbacks shrink 15% → 8% → 4% with the close just under the last high.
  const path = [];
  let p = 100;
  for (let i = 0; i < 220; i++) path.push(p *= 1.004);
  const legs = [[1.0, 0.85], [0.85, 0.96], [0.96, 0.883], [0.883, 0.955], [0.955, 0.917], [0.917, 0.95]];
  const top = p;
  for (const [a, b] of legs) for (let k = 1; k <= 8; k++) path.push(top * (a + (b - a) * k / 8));
  const bars = path.map((close, i) => ({ time: new Date(Date.UTC(2025, 0, 1) + i * 86400000).toISOString().slice(0, 10), open: close * 0.999, high: close * 1.004, low: close * 0.996, close, volume: 1e6 }));
  const vcp = detectContractions(bars);
  if (!vcp.valid || vcp.contractions.length < 3 || !(vcp.contractions[0].depth > vcp.contractions[vcp.contractions.length - 1].depth)) fail(`P1397 VCP run not detected: ${JSON.stringify(vcp.contractions.map((row) => row.depth.toFixed(1)))}`);
  const result = analyzeChart(bars);
  if (!result.available || !['setup', 'none', 'extended', 'breakout', 'failed', 'downtrend'].includes(result.state) || /등급|grade/i.test(JSON.stringify(result.evidence))) fail(`P1397 chart analysis contract: ${result.state}`);
  if (!result.evidence.some(([label]) => label === '미너비니 템플릿(변형: 6개월 S&P 초과)') || !result.evidence.some(([label]) => label === '마지막 수축 저점') || result.evidence.some(([label]) => /무효화/.test(label))) fail('P1397/S14 evidence rows missing or carry instruction wording');
  if (analyzeChart(bars.slice(0, 40)).available) fail('P1397 fewer than 60 bars must not be analysed');
  // The screener producer finds the same contractions and the same pivot as the chart.
  const { _calcVCPServer } = await load('src/domain/technical/vcp.js');
  const server = _calcVCPServer(bars.map((bar) => bar.close), bars.map((bar) => bar.high), bars.map((bar) => bar.low), bars.map((bar) => bar.volume));
  if (server.pivotLevel !== result.pivot || server.contractionCount !== result.vcp.contractions.length || server.isShrinking !== result.vcp.valid) fail(`v57.84 producer VCP must equal the chart detector: ${JSON.stringify({ server: [server.pivotLevel, server.contractionCount, server.isShrinking], chart: [result.pivot, result.vcp.contractions.length, result.vcp.valid] })}`);
  const flat = bars.slice(0, 220);
  const flatServer = _calcVCPServer(flat.map((bar) => bar.close), flat.map((bar) => bar.high), flat.map((bar) => bar.low), flat.map((bar) => bar.volume));
  if (flatServer.pivotLevel !== null || ['near_pivot', 'breakout', 'pivot_down'].includes(flatServer.vcpStage)) fail(`v57.84 no valid contraction run, no pivot state: ${JSON.stringify(flatServer)}`);
  // Two swing highs with no swing low between them (a shallow dip held on equal lows). The
  // pullback starts from the higher one (116), not the first (112) — otherwise the pivot sits under the real peak.
  const knots = [[0, 80], [10, 89], [20, 120], [30, 100], [38, 112], [41, 110], [44, 116], [52, 106], [57, 114]];
  const twinHighs = [];
  for (let k = 0; k < knots.length - 1; k++) for (let i = knots[k][0]; i < knots[k + 1][0]; i++) twinHighs.push(knots[k][1] + (knots[k + 1][1] - knots[k][1]) * (i - knots[k][0]) / (knots[k + 1][0] - knots[k][0]));
  twinHighs.push(knots.at(-1)[1]);
  const twinBars = twinHighs.map((high, i) => ({ high, low: i >= 39 && i <= 43 ? 109 : high - 1, close: high - 0.5 }));
  const twin = detectContractions(twinBars);
  const lastTwin = twin.contractions.at(-1);
  if (twin.pivot !== 116 || lastTwin?.high !== 116 || !(Math.abs(lastTwin.depth - (116 - 105) / 116 * 100) < 1e-9)) fail(`audit 2026-10-17 a pullback must start from the highest swing high before the next swing low: ${JSON.stringify(twin.contractions)}`);
  // A tight last contraction (1.6%) stays in the run and sets the pivot (113, not the earlier 114).
  const tightKnots = [[0, 80], [10, 90], [20, 120], [30, 102], [40, 114], [48, 107], [56, 113], [62, 112.2], [68, 113.5]];
  const tightHighs = [];
  for (let k = 0; k < tightKnots.length - 1; k++) for (let i = tightKnots[k][0]; i < tightKnots[k + 1][0]; i++) tightHighs.push(tightKnots[k][1] + (tightKnots[k + 1][1] - tightKnots[k][1]) * (i - tightKnots[k][0]) / (tightKnots[k + 1][0] - tightKnots[k][0]));
  tightHighs.push(tightKnots.at(-1)[1]);
  const tight = detectContractions(tightHighs.map((high) => ({ high, low: high - 1, close: high - 0.5 })));
  if (tight.pivot !== 113 || !tight.valid || tight.contractions.length !== 3 || !(tight.contractions.at(-1).depth < 2)) fail(`D9 a tight last contraction sets the pivot: ${JSON.stringify(tight.contractions)}`);
  // One breakout day — prior 50-session volume (the day excluded), up close, at most +5% over the pivot.
  const { isBreakoutDay } = await load('src/domain/technical/definitions.js');
  const flatVol = Array(60).fill(1000);
  const closesAt = (last) => [...Array(59).fill(99), last];
  if (!isBreakoutDay({ closes: closesAt(102), volumes: [...flatVol.slice(0, 59), 1400], i: 59, pivot: 100 })) fail('D6 +2% over the pivot on 1.4x the prior 50-session volume is a breakout day');
  if (isBreakoutDay({ closes: closesAt(106), volumes: [...flatVol.slice(0, 59), 2000], i: 59, pivot: 100 })) fail('D6 +6% over the pivot is extended, not a breakout day');
  if (isBreakoutDay({ closes: [...Array(58).fill(99), 103, 102], volumes: [...flatVol.slice(0, 59), 2000], i: 59, pivot: 100 })) fail('D6 a down close is not a breakout day');
  if (isBreakoutDay({ closes: closesAt(102), volumes: [...flatVol.slice(0, 59), 1390], i: 59, pivot: 100 })) fail('D6 1.39x the prior average is not breakout volume');
}

console.log(JSON.stringify({ ok: true, modules: ['store', 'lifecycle', 'router', 'evidence-store', 'compatibility-facade', 'orchestrators/screener', 'orchestrators/entity', 'domain/market/breadth', 'domain/technical/stage:deriveTechnicalStageFromOhlcv', 'domain/screener/factor-ranks:computeFactorRanks', 'domain/screener/setup-profile:deriveScreenerSetupProfile', 'domain/portfolio/surface', 'domain/fundamental/sec-report', 'bootstrap:stop-lifecycle'] }));

// Missing facts and mismatched fiscal periods remain distinct.
{
  const { finiteFact, sameFiscalPeriod } = await load('src/domain/fundamental/period.js');
  for (const value of [null, undefined, '', ' ', false, true, [], {}]) {
    if (finiteFact(value) !== null) fail('SEC missing fact coerced to a number');
  }
  if (finiteFact(-10) !== -10 || finiteFact('0') !== 0) fail('SEC valid loss or zero rejected');
  if (sameFiscalPeriod({end:'2025-12-31',start:'2025-01-01'}, {end:'2025-12-31',start:'2025-10-01'})) fail('SEC annual/quarterly period joined');
  const { selectSecFundamentalsAsOf, deriveSecReport, reconcileSecEquity } = await load('src/domain/fundamental/sec-report.js');
  const fact = (value, periodEnd) => ({value, periodEnd, filedAt:'2026-02-01'});
  const record = {pit:{observations:{revenue:[fact(100,'2025-12-31'),fact(50,'2023-12-31')],netIncome:[fact(10,'2024-12-31')],equity:[fact(40,'2024-12-31')]}}};
  const result = selectSecFundamentalsAsOf(record,'2026-03-01');
  if (result.revenue !== 100 || result.netIncome !== null || result.equity !== null || result.margin != null || result.revGrowth != null) fail('SEC mismatched years created ratios or annual growth');
  if (deriveSecReport({coverage:['netIncome'],netIncome:-10}).status === 'quarantined') fail('SEC loss quarantined');
  // Agilent FY2025 — the NCI-inclusive tag carried accumulated OCI (-$226M) beside $6,741M parent equity.
  const eqRow = (value, concept) => ({ field: 'equity', value, periodEnd: '2025-10-31', accession: 'acc-1', acceptedAt: '2025-12-19T23:00:46Z', concept });
  const agilent = { symbol: 'A', observedAt: '2025-10-31', accession: 'acc-1', revenue: 6948e6, netIncome: 1303e6, equity: -226e6, coverage: ['revenue', 'netIncome', 'equity'],
    pit: { observations: { revenue: [{ value: 6948e6, periodStart: '2024-11-01', periodEnd: '2025-10-31', acceptedAt: '2025-12-19T23:00:46Z' }], equity: [eqRow(-226e6, 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'), eqRow(6741e6, 'StockholdersEquity')] } } };
  const agReport = deriveSecReport(agilent);
  const agEquity = agReport.metrics.find((row) => row.key === 'equity')?.value;
  // The card no longer repeats an end-of-year ROE; the reconciled record still carries it.
  if (agEquity !== 6741e6 || reconcileSecEquity(agilent).roe !== 19.3 || agReport.metrics.some((row) => row.key === 'roe')) fail(`P1402 parent equity must replace a conflicting NCI-inclusive tag: ${agEquity}`);
  if (selectSecFundamentalsAsOf(agilent, '2026-01-01').equity !== 6741e6) fail('P1402 point-in-time equity must prefer the parent concept');
  // The shipped projection strips PIT observations, so the reconcile must have run on
  // the builder side; reconcile must be idempotent and must survive an observations-less shape.
  const shippedShape = { ...agilent, equity: 6741e6, equityConcept: 'StockholdersEquity', pit: { status: 'present', observationCount: 2, acceptedTimeCount: 2 } };
  const shippedReport = deriveSecReport(shippedShape);
  if (shippedReport.metrics.find((row) => row.key === 'equity')?.value !== 6741e6) fail('P1449 a reconciled record stripped of PIT observations must keep the parent equity');
  if (JSON.stringify(reconcileSecEquity(shippedShape)) !== JSON.stringify(shippedShape)) fail('P1449 reconcile must be a no-op on an already-reconciled records-shape');
  if (reconcileSecEquity(agilent) === agilent) fail('P1449 reconcile must repair the pre-fix shipped record');
}
{
  const { createLearningState } = await load('src/domain/knowledge/learning-state.js');
  const state = createLearningState({storage:{getItem:()=>null,setItem:()=>{throw new Error('quota');}}});
  const first = state.setNote('fixture','saved in memory');
  if(first.persistence !== 'memory-only' || first.notes.fixture.value !== 'saved in memory' || !Object.isFrozen(first.notes.fixture)) fail('learning storage failure or mutable snapshot');
  state.setNote('fixture','changed');
  if(first.notes.fixture.value !== 'saved in memory') fail('learning snapshot mutated retroactively');
  if(state.setNote('__proto__','unsafe').notes.__proto__?.value) fail('learning unsafe id accepted');
}
// ── P1316/R661 — 전체 개인 데이터 백업: 모든 섹션이 한 묶음으로 왕복하고 구형 배열도 받는다 ─────────
// 포지션만 내보내던 export는 원장·FX·현금·가정·일지·관심목록을 기기 변경·주소 이전 때 조용히 잃었다.
{
  const { BACKUP_FORMAT, BACKUP_VERSION, buildPortfolioBackup, parsePortfolioBackup, describeBackupCounts } = await load('src/data/portfolio-backup.js');
  const { normalizeLedger } = await load('src/data/portfolio-ledger.js');
  const { normalizeFxLegs } = await load('src/domain/portfolio/fx.js');
  const { normalizeCurrencyCode, normalizeAnnualRate, normalizeExposurePath, normalizeRebalancePolicy } = await load('src/data/portfolio-assumptions.js');
  const deps = {
    normalizeLedger, normalizeFxLegs,
    assumptionKinds: { baseCurrency: 'currency', cashCurrency: 'currency', cashReturn: 'rate', riskFreeRate: 'rate', exposurePath: 'path', rebalancePolicy: 'policy' },
    assumptionNormalizers: { currency: normalizeCurrencyCode, rate: normalizeAnnualRate, path: normalizeExposurePath, policy: normalizeRebalancePolicy }
  };
  const snapshot = {
    positions: [{ ticker: 'nvda', qty: '3', cost: '120.5', costCurrency: 'USD' }, { ticker: '005930.KS', qty: 10, cost: 70000, costCurrency: 'KRW' }],
    ledger: { currency: 'KRW', transactions: [{ date: '2026-09-01', kind: 'deposit', amount: 1000000 }], valuations: [{ date: '2026-09-27', amount: 1050000 }] },
    fxLegs: [{ from: 'USD', to: 'KRW', rate: 1390.5, observedAt: '2026-09-27T06:00:00Z' }],
    cash: '250000',
    assumptions: { baseCurrency: 'krw', cashReturn: '3.1', rebalancePolicy: 'monthly', riskFreeRate: 'bogus' },
    journal: [{ ts: 1790000000000, date: '2026-09-20T00:00:00Z', note: '추세 확인 후 분할 매수', tickers: ['NVDA'] }],
    watchlists: [{ id: 'wl_1', name: '반도체', tickers: ['nvda', '<script>'], createdAt: 1 }],
    activeWatchlistId: 'wl_1'
  };
  const bundle = buildPortfolioBackup(snapshot, { exportedAt: '2026-09-28T12:00:00Z', appVersion: 'v56.77', origin: 'https://example.test' });
  const round = parsePortfolioBackup(JSON.stringify(bundle), deps);
  const legacy = parsePortfolioBackup(JSON.stringify([{ ticker: 'aapl', qty: 1, cost: 150 }, { ticker: 'bad ticker!', qty: 1 }]), deps);
  const c = round.contents || {};
  const p1316Checks = [
    ['bundle declares format and version', bundle.format === BACKUP_FORMAT && bundle.version === BACKUP_VERSION && bundle.counts.total > 0],
    ['bundle round-trips as a bundle', round.ok === true && round.kind === 'bundle'],
    ['positions keep both markets and normalize ticker/number', c.positions?.length === 2 && c.positions[0].ticker === 'NVDA' && c.positions[0].qty === 3 && c.positions[1].ticker === '005930.KS'],
    ['ledger survives through its own normalizer', c.ledger && c.ledger.transactions.length === 1 && c.ledger.currency === 'KRW'],
    ['fx legs survive through their own normalizer', c.fxLegs?.length === 1 && c.fxLegs[0].rate === 1390.5],
    ['cash, journal and watchlists survive', c.cash === '250000' && c.journal?.length === 1 && c.watchlists?.length === 1 && c.activeWatchlistId === 'wl_1'],
    ['invalid watchlist ticker is dropped (P1350)', c.watchlists?.[0].tickers.length === 1 && c.watchlists[0].tickers[0].sym === 'NVDA'],
    ['valid assumptions restore; invalid ones are not resurrected', c.assumptions?.baseCurrency === 'KRW' && c.assumptions.cashReturn === '3.1' && c.assumptions.rebalancePolicy === 'monthly' && !('riskFreeRate' in c.assumptions)],
    ['legacy positions array still imports positions only', legacy.ok === true && legacy.kind === 'positions' && legacy.contents.positions.length === 1 && legacy.contents.positions[0].ticker === 'AAPL' && !('ledger' in legacy.contents)],
    ['unknown format, future version and empty inputs are refused', parsePortfolioBackup('{"format":"other"}', deps).ok === false
      && parsePortfolioBackup(JSON.stringify({ ...bundle, version: 2 }), deps).reason === 'unsupported-version'
      && parsePortfolioBackup('[]', deps).ok === false && parsePortfolioBackup('not json', deps).reason === 'invalid-json'
      && parsePortfolioBackup(JSON.stringify(buildPortfolioBackup({})), deps).reason === 'empty-bundle'],
    ['counts are described for the confirm dialog', /포지션 2/.test(describeBackupCounts(round.counts)) && /관심목록 1/.test(describeBackupCounts(round.counts))]
  ];
  const failedP1316 = p1316Checks.filter(([, ok]) => !ok).map(([name]) => name);
  if (failedP1316.length) fail(`P1316 portfolio backup checks failed: ${failedP1316.join(' | ')}`);
  const p1316Workspace = workspaceWithPanels();
  const p1316Bootstrap = readFileSync(path.join(root, 'src/app/portfolio-screen-bridges.js'), 'utf8'); // Installed with the 포트폴리오 route
  if (!/root\._pfPortfolioBackup = \{/.test(p1316Bootstrap)
    || !/api\.build\(_pfBackupSnapshot\(\)/.test(p1316Workspace)
    || !/getPortfolioLedger\(\), fxLegs: getPortfolioFxLegs\(\)/.test(p1316Workspace)
    || !/PIN 잠금을 해제한 뒤 내보내세요/.test(p1316Workspace)
    || !/savePortfolioLedger\(c\.ledger\), savePortfolioFxLegs\(c\.fxLegs\)/.test(p1316Workspace)
    || !/영구 저장 실패 — 가져오기가 확정되지 않았습니다/.test(p1316Workspace)) {
    fail('P1316 the shell must export every personal section through the native bundle, refuse locked data and ack every restored section');
  }
}
// ── P1317~P1320 — 한국 종목 상세·참고 시총·셀별 stale 소음·툴팁 위치 ─────────────────────
{
  const { normalizeTickerInput, tickerDisplayName } = await load('src/domain/instruments/ticker-symbol.js');
  const krStockDb = { '005930': { name: '삼성전자' }, '000660': { name: 'SK하이닉스' }, '247540': { name: '에코프로비엠' }, '005935': { name: '삼성전자우' } };
  const krToYahoo = (code) => code + (code === '247540' ? '.KQ' : '.KS');
  const n = (value) => normalizeTickerInput(value, { krStockDb, krToYahoo });
  const { referenceMarketCapFrom } = await load('src/data/providers/screener.js');
  const { capFilterValue, describeStaleDates } = await load('src/ui/pages/screener.js');
  const { placeTooltipBody } = await load('src/ui/components/term-tooltip.js');
  const nvdaRef = referenceMarketCapFrom({ pePrice: 225.07, valuationSharesOutstanding: 24.3e9, dollarVolume30d: 27.1e9, pePriceBasis: 'adjusted-close', valuationSharesObservedAt: '2026-02-20' }, 'USD');
  const pkgScaleError = referenceMarketCapFrom({ pePrice: 237.18, valuationSharesOutstanding: 89.2e9, dollarVolume30d: 1.3e8 }, 'USD');
  const placedLeft = placeTooltipBody({ left: 4, width: 15, top: 400, bottom: 415 }, { width: 260, height: 60 }, { width: 1024, height: 768 });
  const placedTop = placeTooltipBody({ left: 500, width: 15, top: 20, bottom: 35 }, { width: 260, height: 60 }, { width: 1024, height: 768 });
  const placedNarrow = placeTooltipBody({ left: 300, width: 15, top: 400, bottom: 415 }, { width: 260, height: 60 }, { width: 320, height: 640 });
  const p1317Checks = [
    ['P1317 a bare KRX code resolves to its exchange symbol', n('005930') === '005930.KS' && n('247540') === '247540.KQ'],
    ['P1317 an explicit suffix is kept as declared', n('005930.ks') === '005930.KS'],
    ['P1317 an exact Korean name resolves; spaces are ignored', n('삼성전자') === '005930.KS' && n('SK 하이닉스') === '000660.KS'],
    ['P1317 an ambiguous partial name is never guessed', n('삼성') === '삼성'.toUpperCase()],
    ['P1345 even a unique Korean company-name prefix is never guessed', n('에코프로') === '에코프로' && n('SK하이') === 'SK하이'.toUpperCase()],
    ['P1317 US tickers are unchanged', n(' nvda ') === 'NVDA' && n('BRK.B') === 'BRK.B'],
    ['v57.55 review (8p): a class share takes the listed dash spelling only when that form is listed', normalizeTickerInput('brk.b', { isListed: (sym) => sym === 'BRK-B' }) === 'BRK-B' && normalizeTickerInput('BRK/B', { isListed: (sym) => sym === 'BRK-B' }) === 'BRK-B' && normalizeTickerInput('ABC.D', { isListed: () => false }) === 'ABC.D'],
    ['P1317 display name comes from the KR registry only', tickerDisplayName('005930.KS', { krStockDb }) === '삼성전자' && tickerDisplayName('NVDA', { krStockDb }) === null],
    ['P1318 SEC shares x artifact close gives a USD reference cap', nvdaRef && nvdaRef.billions > 5000 && nvdaRef.allowedUse === 'reference-only'],
    ['P1318 implausible turnover (share-scale error) stays unknown', pkgScaleError === null],
    ['P1318 non-USD or missing inputs stay unknown', referenceMarketCapFrom({ pePrice: 1, valuationSharesOutstanding: 1e9, dollarVolume30d: 1e7 }, 'KRW') === null && referenceMarketCapFrom({}, 'USD') === null],
    ['P1318 the size bucket prefers the live cap, then the reference cap, never zero', capFilterValue({ mcap: 120 }) === 120 && capFilterValue({ mcap: null, referenceMarketCap: { billions: 45.5 } }) === 45.5 && capFilterValue({}) === null],
    ['P1319 stale dates are stated once per table', describeStaleDates(['2026-09-25', '2026-09-25']).includes('2026-09-25 기준') && describeStaleDates(['2026-09-24', '2026-09-25']).includes('2026-09-24 ~ 2026-09-25') && describeStaleDates([]) === ''],
    ['P1320 a tooltip near the left edge is kept inside the viewport', placedLeft.left >= 8 && placedLeft.left + placedLeft.width <= 1024 - 8],
    ['P1320 a tooltip without room above opens below its icon', placedTop.top >= 35],
    ['P1320 a tooltip is narrowed to fit a narrow window', placedNarrow.width <= 320 - 16 && placedNarrow.left >= 8]
  ];
  const failedP1317 = p1317Checks.filter(([, ok]) => !ok).map(([name]) => name);
  if (failedP1317.length) fail(`P1317~P1320 checks failed: ${failedP1317.join(' | ')}`);
  const p1317Core = readFileSync(path.join(root, 'js/aio-core.js'), 'utf8');
  const p1317Boot = readFileSync(path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'src/app/bootstrap.js'), 'utf8');
  if (!/window\._aioNormalizeTickerInput\(tkr\)/.test(p1317Core) || !/window\._aioTickerDisplayName\(tkr\)/.test(p1317Core)
    || !/requestSelectedTickerQuote/.test(p1317Boot) || !/installTermTooltips\(documentRef/.test(p1317Boot)) {
    fail('P1317/P1320 showTicker must normalize through the native module, request a missing quote, and install term tooltips');
  }
}

// The home KPI trend and 시장 상태 draw the same "20거래일" series; both stop at the S&P 500's last completed close.
// Observed 2026-10-08: the home included a pre-market 10-year-yield row dated after the basis (+45bp, 09/09 to 10/08) while
// 시장 상태 read +47bp (09/08 to 10/07).
// The home KPI trend tiles (trendPoints) are retired; the home now draws the participation pair
// (homeParticipationSeries: S&P 500 + breadth50). The same intent holds — one close-basis series shared with 시장 상태, and
// no row dated after the S&P 500's last completed close.
{
  const { homeParticipationSeries } = await load('src/ui/components/home-kpi-trend.js');
  const { buildCloseSeries, closeBasis } = await load('src/domain/briefing/market-read.js');
  const history = [];
  const cursor = new Date(Date.UTC(2026, 8, 8));
  while (history.length < 22) {
    const weekday = cursor.getUTCDay();
    if (weekday !== 0 && weekday !== 6) {
      const date = cursor.toISOString().slice(0, 10);
      const meta = { observedAt: `${date}T20:00:00Z` };
      history.push({ date, spx: 5000 + history.length, tnx: 4 + history.length * 0.01, breadth50: 40 + history.length, fieldMeta: { spx: meta, tnx: meta, breadth50: meta } });
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  const basis = history[history.length - 1].date;
  history.push({ date: '2026-10-08', tnx: 5.5, breadth50: 90, fieldMeta: { tnx: { observedAt: '2026-10-08T13:16:05Z' }, breadth50: { observedAt: '2026-10-08T13:16:05Z' } } });
  if (closeBasis(history) !== basis) fail('P1527 fixture: the close basis must be the last S&P 500 close');
  const home = homeParticipationSeries(history);
  const market = buildCloseSeries(history, 'spx', { through: basis });
  if (home.spx.length !== market.length || JSON.stringify(home.spx) !== JSON.stringify(market)) fail('v59.51 (content audit): P1527 the home participation S&P 500 line must be the same close-basis series 시장 상태 uses');
  if (home.spx.some((point) => point.date > basis) || home.b50.some((point) => point.date > basis)) fail('v59.51 (content audit): P1527 the home participation pair must not include a row dated after the common close basis');
  if (JSON.stringify(home.b50) !== JSON.stringify(buildCloseSeries(history, 'breadth50', { through: basis }))) fail('v59.51 (content audit): P1527 the home participation breadth line must match the shared series');
}

// A real yield (TIPS) and a breakeven observed on different days must not be compared. The briefing holds
// them apart; the macro transmission chain used to draw "1주 +Nbp" and a "실질금리 우위" sentence from both regardless.
{
  const { buildMacroChain } = await load('src/domain/macro/macro-chain.js');
  const base = { breakeven10Delta5: 0.08, realYield10Delta5: 0.2, dgs2: 4.1, fedTargetLower: 3.75, fedTargetUpper: 4.0 };
  const chainOf = (asOf) => buildMacroChain({ macro: { ...base, ...asOf }, rateFx: { tnx20: 30 } });
  const breakevenOf = (chain) => chain.nodes.find((node) => node.id === 'breakeven').value;
  const split = chainOf({ _asOf_realYield10: '2026-10-06', _asOf_breakeven10: '2026-10-07' });
  const same = chainOf({ _asOf_realYield10: '2026-10-07', _asOf_breakeven10: '2026-10-07' });
  const unknown = chainOf({});
  // v59.74 (macro review): the breakeven node is the breakeven's own move and needs no real yield; only the comparison is held.
  if (breakevenOf(split) !== '5거래일 +8bp') fail('v59.74 the chain must show the breakeven 5-session move even when the real yield posted on another day');
  if (split.links.some((link) => /실질금리 우위/.test(link))) fail('P1528 the chain must not claim real-yield dominance across different observation dates');
  if (breakevenOf(same) !== '5거래일 +8bp' || !same.links.some((link) => /실질금리 우위/.test(link))) fail('P1528 same-day real yield and breakeven must still be compared');
  if (breakevenOf(unknown) !== '5거래일 +8bp') fail('P1528 without observation dates the chain keeps its previous reading');
}

// v59.74 (macro review): gold is read against the real yield and the dollar past the cross-asset lines; the volatility
// chapter places VVIX/MOVE inside their own record and names the market the shaking comes from.
{
  const { goldRead } = await load('src/domain/macro/macro-chapters.js');
  if (!/설명되지 않아/.test(goldRead({ pct: -3.4 }, { bp: -27 }, { pct: 0.05 }))) fail('v59.74 gold down while the real yield fell 27bp must read as unexplained by rates, not as the usual relation');
  if (!/평소 관계/.test(goldRead({ pct: -4 }, { bp: 20 }, { pct: 0 }))) fail('v59.74 gold down with a 20bp real-yield rise is the usual relation');
  if (!/달러/.test(goldRead({ pct: 3 }, { bp: 2 }, { pct: -2 }))) fail('v59.74 a gold rise with a 2% weaker dollar names the dollar');
  // The sentence names the cross-asset line instead of a size word (scripts/ci-move-size-word-check.mjs).
  if (!/기준\(±2%\) 안입니다/.test(goldRead({ pct: 1 }, { bp: -30 }, { pct: 0 })) || /실질금리/.test(goldRead({ pct: 1 }, { bp: -30 }, { pct: 0 }))) fail('v59.74 a gold move under 2% is not read against rates');
  const goldBig = goldRead({ pct: -7.1 }, { bp: 8 }, { pct: 1.5 });
  if (!/평소 관계/.test(goldBig) || !/설명되는 크기를 넘어/.test(goldBig) || /설명되는 크기를 넘어/.test(goldRead({ pct: -4 }, { bp: 20 }, { pct: 0 }))) fail(`v60.16 gold -7.1% beside a +1.5% dollar fits in direction but not in size: ${goldBig}`);
  const { volatilityChapter } = await load('src/domain/macro/volatility.js');
  const days = Array.from({ length: 200 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)).filter((d) => ![0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay()));
  const rows = days.map((date, i) => ({ date, spx: 6000 + i, vix: i === days.length - 1 ? 30 : 15 + (i % 5), vix3m: i === days.length - 1 ? 27 : 18, vvix: 90 + (i % 10), move: i === days.length - 1 ? 140 : 80 + (i % 10) }));
  const vol = volatilityChapter(rows, []);
  if (!vol || !/기간 구조 역전, 단기 불안/.test(vol.mean)) fail('v59.74 the volatility chapter must name an inverted VIX term structure (VIX 30 over VIX3M 27)');
  if (!vol.bond || vol.bond.pct < 99) fail('v59.74 MOVE at a record high must sit at the top of its own record');
  if (volatilityChapter([], []) !== null) fail('v59.74 the volatility chapter is left out without a VIX close');
}

// 2026-10-19 (expertise review): shelter and services ex-shelter split sticky core CPI on the inflation axis (evidence only),
// and the macro board reads a FRED-history-only indicator (building permits) from its own series.
{
  const { buildMacroRead } = await load('src/domain/macro/macro-read.js');
  const { buildMacroBoard } = await load('src/domain/macro/indicators.js');
  const months = Array.from({ length: 16 }, (_, i) => new Date(Date.UTC(2025, 5 + i, 1)).toISOString().slice(0, 10));
  const index = (start, monthly) => months.map((date, i) => [date, start * (1 + monthly) ** i]);
  const shelterBase = index(100, 0.003);
  const shelter = shelterBase.map(([date, value], i) => [date, i >= 13 ? value * 0.999 ** (i - 12) : value]); // slows in the last three months
  const series = { shelterCpiIndex: { observations: shelter }, supercoreCpiIndex: { observations: index(100, 0.004) },
    buildingPermits: { observations: months.map((date, i) => [date, 1400 + i * 5]) } };
  const read = buildMacroRead({ macro: { corePce: 2.8 }, macroHistory: { schemaVersion: 'macro-history.v1', series } });
  const inflation = read.axes.find((row) => row.id === 'inflation');
  const row = inflation.evidence.find(([label]) => label.startsWith('근원 CPI 구성'));
  const parts = inflation.detail.composition;
  if (!row || !parts || !(parts[0].pace < parts[0].yoy) || Math.abs(parts[1].pace - parts[1].yoy) > 0.05) fail(`composition: shelter must read slowing and supercore steady, got ${JSON.stringify(parts)}`);
  if (!/주거비 .*느려짐/.test(row[1]) || !/26년 9월/.test(row[1])) fail(`composition text must name the month and the slowing shelter pace: ${row[1]}`);
  const noParts = buildMacroRead({ macro: { corePce: 2.8 }, macroHistory: { schemaVersion: 'macro-history.v1', series: { shelterCpiIndex: { observations: shelter } } } });
  if (noParts.axes.find((r) => r.id === 'inflation').evidence.some(([label]) => label.startsWith('근원 CPI 구성'))) fail('composition needs both parts on the same month');
  if (inflation.state !== buildMacroRead({ macro: { corePce: 2.8 }, macroHistory: { schemaVersion: 'macro-history.v1', series: {} } }).axes.find((r) => r.id === 'inflation').state) fail('composition is evidence only; it must not change the axis state');
  const board = buildMacroBoard({ macro: {}, macroHistory: { schemaVersion: 'macro-history.v1', series } });
  const permits = board.groups.flatMap((group) => group.items).find((item) => item.id === 'buildingPermits');
  if (permits?.status !== 'observed' || permits.valueText !== '147.5만 호' || permits.deltaText !== '전월 대비 +0.5만 호' || permits.asOf !== '2026-09-01') fail(`history-only permits card: ${JSON.stringify(permits)}`);
  const empty = buildMacroBoard({ macro: {}, macroHistory: null }).groups.flatMap((group) => group.items).find((item) => item.id === 'supercoreCpi');
  if (empty?.status !== 'missing') fail('a history-only card without its series reads missing');
}

// The trend chart labelled every month, so once a range grew the widest label ("26년 1월") sat on top of the
// preceding "12월" (browser-viewport failed on the macro route at every width). Labels are now thinned by available spacing.
{
  const { createTrendChart } = await load('src/ui/components/trend-chart.js');
  const makeNode = (tag) => ({ tag, attrs: {}, children: [], style: {}, textContent: '', className: '', setAttribute(key, value) { this.attrs[key] = String(value); }, append(...kids) { this.children.push(...kids); }, appendChild(kid) { this.children.push(kid); return kid; }, addEventListener() {}, getBoundingClientRect() { return { left: 0, top: 0, width: 520, height: 210 }; } });
  const doc = { createElement: makeNode, createElementNS: (ns, tag) => makeNode(tag) };
  const walk = (node, out = []) => { out.push(node); (node.children || []).forEach((kid) => walk(kid, out)); return out; };
  for (const months of [3, 6, 9, 12, 14, 16, 18, 24, 36, 60]) {
    const series = [];
    const cursor = new Date(Date.UTC(2026, 9, 7));
    cursor.setUTCMonth(cursor.getUTCMonth() - months);
    for (let i = 0; i <= months * 4; i += 1) { series.push({ date: cursor.toISOString().slice(0, 10), value: 100 + (i % 17) }); cursor.setUTCDate(cursor.getUTCDate() + 7); }
    const chart = createTrendChart(doc, { series: series.filter((point) => point.date <= '2026-10-07'), label: 'x' });
    const labels = walk(chart).filter((node) => node.tag === 'text' && node.attrs['text-anchor'] === 'middle' && Number(node.attrs.y) === 202).map((node) => ({ x: Number(node.attrs.x), text: node.textContent }));
    if (labels.length < 1) fail(`P1529 a ${months}-month chart must keep at least one month label`);
    for (let i = 1; i < labels.length; i += 1) {
      const wide = [labels[i - 1], labels[i]].some((label) => /년/.test(label.text));
      if (labels[i].x - labels[i - 1].x < (wide ? 40 : 28)) fail(`P1529 month labels overlap on a ${months}-month range: ${labels[i - 1].text} and ${labels[i].text}`);
    }
    const januaries = walk(chart).filter((node) => node.tag === 'text' && /년 1월$/.test(node.textContent || '')).length;
    const januaryTicks = labels.filter((label) => /년 1월$/.test(label.text)).length;
    if (januaryTicks !== januaries) fail('P1529 internal: january count');
  }
  // The stock price line's 1개월 window had no month start inside the plot and drew no date at all; a window
  // under two months labels three observation days. A won price widens the value column instead of running off the edge.
  const month = [];
  for (let day = 2; day <= 31; day += 1) month.push({ date: `2026-10-${String(day).padStart(2, '0')}`, value: 55000 + day * 300 });
  const short = createTrendChart(doc, { series: month, label: 'x', width: 900, format: (value) => `₩${Math.round(value).toLocaleString('en-US')}` });
  const shortSvg = short.children[0];
  const days = walk(short).filter((node) => node.tag === 'text' && node.attrs['text-anchor'] === 'middle' && Number(node.attrs.y) === 202).map((node) => node.textContent);
  if (days.length !== 3 || days.some((text) => !/^10\/\d{1,2}$/.test(text))) fail(`v59.55 a one-month chart labels three M/D days: ${JSON.stringify(days)}`);
  if (shortSvg.attrs.viewBox !== '0 0 900 210' || shortSvg.style.aspectRatio !== '900 / 210') fail(`v59.55 the width option sets the viewBox and aspect ratio: ${shortSvg.attrs.viewBox} ${shortSvg.style.aspectRatio}`);
  const grid = walk(short).find((node) => node.tag === 'line' && node.attrs.class === 'trend-chart-grid');
  if (!(Number(grid.attrs.x1) > 48)) fail(`v59.55 a ₩ axis label widens the value column: x1=${grid?.attrs.x1}`);
}

// The producer translates headlines; a failed translation (titleKoFailed) keeps the original with a '원문' mark.
{
  const { untranslatedMark } = await load('src/ui/pages/news.js');
  const doc = { createElement: (tag) => ({ tag, className: '', textContent: '', title: '' }) };
  const failed = untranslatedMark(doc, { title: 'Fed holds rates', titleKoFailed: true });
  if (failed?.textContent !== '원문' || failed.className !== 'news-item-untranslated') fail(`v59.70 D6 a failed translation is marked: ${JSON.stringify(failed)}`);
  if (untranslatedMark(doc, { title: 'Fed holds rates', titleKo: '연준 금리 동결' }) !== null) fail('v59.70 D6 a translated headline carries no mark');
  if (untranslatedMark(doc, { title: 'Fed holds rates' }) !== null) fail('v59.70 D6 no flag, no mark');
}

// The 시장 상태 한국 board's 금리·물가·수출 card reads the settled snapshot; a held reference (null) is not 0.
{
  const { koreaPolicyCard } = await load('src/domain/market/korea/korea-policy.js');
  const card = koreaPolicyCard({ bokRate: 3, bokNext: '2026-11-26', _fieldTs: { bok_rate: '2026-08-27' }, krCpi: 2.4, krExportReference: { status: 'verified', periodLabel: '2026-10', exportsBillionUsd: 115.3, exportsYoyPct: 93.7 } });
  if (card?.value !== '기준금리 3.00%' || card.caption !== '한국은행 공식 발표, 8/27 결정' || card.lines[0] !== '다음 금통위 2026-11-26' || card.lines[1] !== '소비자물가 전년 대비 +2.4%, 목표 2%보다 0.4%p 높음' || !/^수출\(2026-10 잠정\) 1,153억 달러, 전년 같은 기간 대비 \+93\.7%\(같은 날짜 구간/.test(card.lines[2])) fail(`v59.70 D5 Korea policy card: ${JSON.stringify(card)}`);
  if (koreaPolicyCard({ bokRate: null, krCpi: '', krExportReference: { status: 'stale-reference', exportsBillionUsd: 1 } }) !== null) fail('v59.70 D5 a held rate, a blank CPI and a stale export reference draw no card (never 0)');
  if (koreaPolicyCard({ bokRate: null, krCpi: 1.9 })?.value !== '기준금리 기한 지남') fail('v59.70 D5 a held rate says so instead of printing a number');
}

// self-computed sentiment composite — withholds below four components, ranks each against its own
// trailing year, labels the stand-in junk-bond basis, and never borrows CNN's value.
{
  const { computeCompositeFearGreed } = await import(pathToFileURL(path.join(root, 'src/domain/market/sentiment/composite-fear-greed.js')).href);
  const day = (i) => new Date(Date.UTC(2025, 0, 1) + i * 86400000).toISOString().slice(0, 10);
  const rising = Array.from({ length: 300 }, (_, i) => ({ date: day(i), spx: 5000 + i * 5, vix: 20 - i * 0.02, advanceRatio: 0.5 + Math.sin(i / 9) * 0.1 + i * 0.0004, fg: 99 }));
  // The spread series must reach the price basis (within two sessions) to count as current.
  const hy = { series: { hyOas: { observations: Array.from({ length: 300 }, (_, i) => [day(i), 4 - i * 0.004]) } } };
  const thin = computeCompositeFearGreed({ history: rising.slice(0, 80), macroHistory: null });
  if (thin.spread !== null || thin.status !== 'withheld') fail(`P1586 composite must withhold below four ready components: ${JSON.stringify({ spread: thin.spread, ready: thin.componentsReady })}`);
  const full = computeCompositeFearGreed({ history: rising, macroHistory: hy });
  const rank = (id) => full.components.find((c) => c.id === id)?.score;
  if (full.componentsReady !== 4 || !(rank('volatility') >= 65) || !(rank('junkBond') >= 65)) fail(`P1586 falling VIX and spreads must rank on the greed side: ${JSON.stringify(full.components.map((c) => [c.id, c.score]))}`);
  if (!/대체/.test(full.components.find((c) => c.id === 'junkBond').basis)) fail('P1586 the HY-only junk-bond stand-in must say so');
  if (full.components.some((c) => c.raw === 99)) fail('P1586 composite must not read the CNN fg column');
  // No averaged 0-100 score and no 공포~탐욕 band; the lowest and highest component are named instead.
  if ('score' in full || 'band' in full || !full.spread || full.spread.low.score > full.spread.high.score || full.spread.gap !== Math.round((full.spread.high.score - full.spread.low.score) * 10) / 10) fail(`v57.50 D02 composite must expose the component spread, not a score or band: ${JSON.stringify({ spread: full.spread, score: full.score, band: full.band })}`);
}
// Korean particles follow the spoken final syllable of an interpolated word (F72 '스프레드을 본다').
{
  const { withObjectParticle, withTopicParticle, withDirectionParticle } = await load('src/domain/content/korean-particle.js');
  const cases = [[withObjectParticle, '스프레드', '스프레드를'], [withObjectParticle, '전망 3.1%', '전망 3.1%를'], [withObjectParticle, '재고', '재고를'], [withObjectParticle, 'HBM', 'HBM을'], [withObjectParticle, '범위', '범위를'], [withObjectParticle, '웨이퍼당 비트', '웨이퍼당 비트를'], [withObjectParticle, '수율', '수율을'],
    [withTopicParticle, 'NVDA', 'NVDA는'], [withTopicParticle, 'Warren Buffett', 'Warren Buffett은'], [withTopicParticle, '최소 백분위', '최소 백분위는'], [withDirectionParticle, 'AI 가치사슬', 'AI 가치사슬로'], [withDirectionParticle, '반도체 공정', '반도체 공정으로'], [withDirectionParticle, '서울', '서울로']];
  for (const [fn, word, expected] of cases) if (fn(word) !== expected) fail(`P1592 particle: ${word} -> ${fn(word)} (expected ${expected})`);
}
// Each column chapter links to its own existing analysis notes — not one shared list of four.
{
  const { COLUMN_FRAME_LINKS, lessonById } = await load('src/domain/knowledge/learning-core.js');
  const journey = JSON.parse((await import('node:fs')).readFileSync(path.join(root, 'public-data/principles/narrative-journey.json'), 'utf8'));
  const chapterIds = journey.parts.flatMap((part) => part.chapters.map((chapter) => chapter.id));
  const missing = chapterIds.filter((id) => !(COLUMN_FRAME_LINKS[id] || []).length);
  const dangling = Object.values(COLUMN_FRAME_LINKS).flat().filter((id) => !lessonById(id));
  const signatures = new Set(Object.values(COLUMN_FRAME_LINKS).map((ids) => ids.join('|')));
  if (missing.length || dangling.length || signatures.size < chapterIds.length - 1) fail(`P1592 column note links must cover every chapter with existing, chapter-specific notes: ${JSON.stringify({ missing, dangling, distinct: signatures.size })}`);
}
// Concurrent screener reads share one in-flight artifact fetch; a later refresh fetches again,
// and a read whose caller aborted is not reused by the next caller.
{
  const { createScreenerProvider } = await load('src/data/providers/screener.js');
  let calls = 0;
  const gates = [];
  const httpClient = { requestJson: (url, { signal } = {}) => { calls++; return new Promise((resolve) => gates.push(() => resolve(signal?.aborted ? { ok: false, error: 'HTTP_ABORTED' } : { ok: false, status: 404, data: null }))); } };
  const provider = createScreenerProvider({ httpClient, yieldImpl: () => Promise.resolve() });
  const flush = async () => { while (gates.length) gates.shift()(); await new Promise((resolve) => setTimeout(resolve, 0)); };
  const first = provider.readCurrent();
  const second = provider.readCurrent();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flush();
  await Promise.all([first, second]);
  if (calls !== 3) fail(`P1668 two concurrent screener reads must share one artifact fetch (3 requests), saw ${calls}`);
  const third = provider.readCurrent();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flush();
  await third;
  if (calls !== 6) fail(`P1668 a later refresh must fetch again, saw ${calls} requests`);
  const controller = new AbortController();
  const aborted = provider.readCurrent({ signal: controller.signal }).catch(() => null);
  controller.abort();
  const after = provider.readCurrent();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flush();
  await Promise.all([aborted, after]);
  if (calls !== 12) fail(`P1668 a read must not reuse a fetch whose caller aborted, saw ${calls} requests`);
}
// The normalizer keeps the one/five-session returns the map's 1일/1주 tabs read (it dropped them, so the
// tabs stayed disabled on the deployed site even after the producer published ret1d/ret5d).
{
  const { normalizeScreener } = await load('src/data/normalize/screener.js');
  const normalized = normalizeScreener({ rows: [{ sym: 'AAPL', ret1d: 1.29, ret5d: 2.43, ret1m: 2.62 }] });
  const row = (normalized.rows || [])[0] || {};
  if (row.ret1d !== 1.29 || row.ret5d !== 2.43) fail('P1686 normalizeScreener must keep ret1d/ret5d for the map tabs');
}
// S&P 500 map domain — tiles stay inside the canvas, the fallback names what is missing, a member on an
// older close is greyed and kept out of the averages, and a tab is enabled only by the members' own returns.
{
  const { buildSectorMap, layoutSectorMap, squarify } = await load('src/domain/market/indices/sector-map.js');
  const tiles = squarify([{ value: 6 }, { value: 6 }, { value: 4 }, { value: 3 }, { value: 2 }, { value: 2 }, { value: 1 }], { x: 0, y: 0, w: 600, h: 400 });
  if (tiles.length !== 7 || tiles.some((t) => t.x < -1e-6 || t.y < -1e-6 || t.x + t.w > 600 + 1e-6 || t.y + t.h > 400 + 1e-6)) fail('P1679 squarify tiles must stay inside the rectangle');
  const sectors = ['Technology', 'Financial Services', 'Healthcare', 'Energy'];
  const members = Array.from({ length: 40 }, (_, i) => ({ sym: `S${i}`, name: `S${i}`, index: 'SP500', sector: sectors[i % 4], _valuationPePrice: 100, _valuationSharesOutstanding: 1e9 * (i + 1), dollarVolume30d: 1e9 * (i + 1) * 100 * 0.005, ret1m: i % 2 ? 2 : -1, factorSessionDate: i === 39 ? '2026-10-08' : '2026-10-09' }));
  members.push({ sym: 'MEGA', index: 'SP500', sector: 'Technology', _valuationPePrice: 100, ret1m: 50, factorSessionDate: '2026-10-09' });
  members.push({ sym: '005930.KS', index: 'KOSPI', sector: 'Technology', ret1d: 1 });
  const map = buildSectorMap({ rows: members, period: 'ret1m', expectedSession: '2026-10-09' });
  if (!map.available || map.sizeBasis !== 'shares-times-close' || !map.missingNames.includes('MEGA') || !/MEGA/.test(map.lead)) fail('P1679 the fallback map must name the member it could not size');
  if (map.staleCount !== 1 || !/회색/.test(map.lead) || map.sectors.flatMap((s) => s.members).find((m) => m.sym === 'S39')?.ret !== null) fail('P1681 a member on an older close must be greyed and left out of the averages');
  if (map.periods.ret1d !== false || map.periods.ret1m !== true) fail('P1681 a Korean row ret1d must not enable the S&P 500 map 1일 tab');
  const notYet = buildSectorMap({ rows: [], period: 'ret1m' });
  if (notYet.available || /0개/.test(notYet.reason) || !/불러오는 중/.test(notYet.reason)) fail('P2068 a map with no screener rows yet must say it is loading, not "0 members"');
  const laid = layoutSectorMap(map, 960, 520);
  if (laid.tiles.length !== map.drawn || laid.tiles.some((t) => t.x + t.w > 960 + 1e-6 || t.y + t.h > 520 + 1e-6)) fail('P1679 every drawn member must get one tile inside the map');
  // Expert review M02: averages weight each member by its START-of-window size, w0 ∝ w_now / (1 + r). A member that
  // doubled to half the index started at a third of it: (25×100 + 50×0) / 75 = +33.3%, not today's-weight +50%.
  const weightRows = [{ sym: 'BIG', sector: 'Information Technology', weight: 50, name: 'BIG' }, ...Array.from({ length: 449 }, (_, i) => ({ sym: `W${i}`, sector: i % 2 ? 'Financials' : 'Energy', weight: 50 / 449, name: `W${i}` }))];
  const weightMembers = weightRows.map((item) => ({ sym: item.sym, name: item.name, index: 'SP500', ret3m: item.sym === 'BIG' ? 100 : 0, ret1d: item.sym === 'BIG' ? 100 : 0, factorSessionDate: '2026-10-12' }));
  weightMembers.push({ sym: 'SPY', ret3m: 33.3, ret1d: 50, factorSessionDate: '2026-10-12' });
  const startWeighted = buildSectorMap({ rows: weightMembers, weights: { asOf: '2026-10-12', rows: weightRows }, period: 'ret3m', expectedSession: '2026-10-12' });
  if (Math.abs(startWeighted.weightedReturn - 100 / 3) > 1e-6 || startWeighted.weightBasis !== 'period-start' || /SPY/.test(startWeighted.lead)) fail(`M02 the map average must use start-of-window weights: ${startWeighted.weightedReturn}`);
  // Holdings dated before the close are already the 1일 window's start weights — no back-out there.
  const dayMap = buildSectorMap({ rows: weightMembers, weights: { asOf: '2026-10-09', rows: weightRows }, period: 'ret1d', expectedSession: '2026-10-12' });
  if (Math.abs(dayMap.weightedReturn - 50) > 1e-6) fail(`M02 the 1일 map must weight by holdings dated at the window start: ${dayMap.weightedReturn}`);
  // A gap to the index's own return is stated beside the average, not hidden.
  const gapMap = buildSectorMap({ rows: weightMembers.map((row) => (row.sym === 'SPY' ? { ...row, ret3m: 20 } : row)), weights: { asOf: '2026-10-12', rows: weightRows }, period: 'ret3m', expectedSession: '2026-10-12' });
  if (gapMap.benchmarkReturn !== 20 || !/SPY \+20\.0%/.test(gapMap.lead)) fail(`M02 a gap to SPY must be stated in the lead: ${gapMap.lead}`);
  // M21: share classes are one issuer in the top 10; the sector table counts over members with a return; the lead
  // carries the equal-weight average; no "소수 대형주가 끌었습니다" verdict.
  const classRows = [...weightRows.slice(0, 448), { sym: 'GOOGL', sector: 'Communication', weight: 0.06, name: 'ALPHABET CLASS A' }, { sym: 'GOOG', sector: 'Communication', weight: 0.06, name: 'ALPHABET CLASS C' }];
  const classMembers = [...weightMembers.filter((row) => row.sym !== 'W447' && row.sym !== 'W446'), { sym: 'GOOGL', index: 'SP500', ret3m: 5, factorSessionDate: '2026-10-12' }];
  const classMap = buildSectorMap({ rows: classMembers, weights: { asOf: '2026-10-12', rows: classRows }, period: 'ret3m', expectedSession: '2026-10-12' });
  if (!classMap.top10Issuers.includes('GOOGL·GOOG') || classMap.top10Issuers.length !== 10) fail(`M21 GOOGL and GOOG must be one issuer in the top 10: ${classMap.top10Issuers}`);
  const comm = classMap.sectors.find((sector) => sector.sector === 'Communication');
  if (comm.count !== 2 || comm.withRet !== 1) fail('M21 the sector table denominator must be the members with a return');
  if (!/같은 비중을 두면 평균/.test(classMap.lead) || /끌었습니다/.test(classMap.lead)) fail(`M21 the concentration sentence must carry the equal-weight average: ${classMap.lead}`);
  // M07, v58.80 (owner-delegated 2026-10-26): the map follows the app-wide direction rule — rising red, falling blue,
  // the Korean brokerage convention the candles already used — and its guide says so.
  const mapCss = readFileSync(path.join(root, 'src/ui/styles/regime-quality.css'), 'utf8');
  if (!/\.sector-map \.is-u3 \{ background: var\(--red-11\)/.test(mapCss) || !/\.sector-map \.is-d3 \{ background: var\(--blue-11\)/.test(mapCss) || !/오르면 빨강, 내리면 파랑/.test(readFileSync(path.join(root, 'src/ui/components/sector-map.js'), 'utf8'))) fail('M07 v58.80 the S&P 500 map must colour rises red and falls blue');
}
// Shared request/event/router lifecycle ownership under adversarial scheduling.
// T01/T02/T05/T19/T04/T15 (expert review v57.48, 2026-10-13): the shared close series keeps one value per session of the
// field's own market. A Sunday-evening FX/oil tick was a "close" (20 rows = ~16 sessions, basis chip 10/11(일), won 20일
// -2.57% vs weekdays +0.13% -> 환율 축 '양호'); the credit axis ignored a 20-session HY widening.
{
  const { buildCloseSeries, alignMarketInputs, buildMarketRegime } = await load('src/domain/briefing/market-read.js');
  const { hyDelta20Bp } = await load('src/domain/market/credit/credit-read.js');
  const { formatPayrollChange, buildBriefingSchedule } = await load('src/domain/briefing/schedule.js');
  const { openSessionDatesBetween } = await load('src/domain/market/session/market-calendar.js');
  const sessions = openSessionDatesBetween('2026-01-30', '2026-10-12', { market: 'US' });
  const history = sessions.map((date, i) => ({ date, spx: 6000 + i, usdkrw: 1400, kospi: 3000 + i,
    fieldMeta: { spx: { observedAt: `${date}T20:10:00Z` }, usdkrw: { observedAt: `${date}T20:10:00Z` } } }));
  // Sunday-evening 24h ticks (NY 19:00) far below the weekday level, plus a US-holiday tick.
  const sundays = [];
  for (const row of history) {
    const sunday = new Date(Date.parse(`${row.date}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
    if (new Date(`${sunday}T12:00:00Z`).getUTCDay() === 0) sundays.push(sunday);
  }
  for (const sunday of sundays) history.push({ date: sunday, usdkrw: 1300, fieldMeta: { usdkrw: { observedAt: `${sunday}T23:00:00Z` } } });
  history.push({ date: '2026-09-07', usdkrw: 1300, fieldMeta: { usdkrw: { observedAt: '2026-09-07T15:00:00Z' } } });
  const krw = buildCloseSeries(history, 'usdkrw');
  if (krw.some((point) => [0, 6].includes(new Date(`${point.date}T12:00:00Z`).getUTCDay()) || point.date === '2026-09-07' || point.value !== 1400)) fail('T01 a weekend or US-holiday tick must not become a close of a US-basis field');
  if (buildCloseSeries(history, 'usdkrw', { market: null }).length !== krw.length + sundays.length + 1) fail('T01 market:null keeps every observation (24/7 fields)');
  const aligned = alignMarketInputs({ history, now: Date.parse(`${sessions.at(-1)}T23:00:00Z`) });
  if (aligned.s.usdkrw?.date !== sessions.at(-1) || aligned.s.usdkrw.d20 !== 1400 || aligned.s.usdkrw.d20Date !== sessions.at(-21)) fail(`T01 the won 20일 must start 20 sessions back on a weekday close: ${JSON.stringify(aligned.s.usdkrw && { date: aligned.s.usdkrw.date, d20: aligned.s.usdkrw.d20, from: aligned.s.usdkrw.d20Date })}`);
  const fx = buildMarketRegime({ history, now: Date.parse(`${sessions.at(-1)}T23:00:00Z`) }).axes.find((axis) => axis.id === 'korea');
  if (fx?.state !== 'neutral') fail(`T01 a flat weekday won must not read as 원화 강세·양호 (got ${fx?.state})`);
  // v57.75 (10/15 crash): a 20-day won strength that turned weak on the last session holds the verdict at neutral.
  {
    // The won must move across the window (the 20-session mean agrees), not only on the last two closes.
    const glide = sessions.slice(-20, -1);
    const withLast = (prev, last) => history.map((row) => glide.includes(row.date) ? { ...row, usdkrw: 1400 - (1400 - prev) * (glide.indexOf(row.date) + 1) / glide.length } : row.date === sessions.at(-1) ? { ...row, usdkrw: last } : row);
    const axisFor = (prev, last) => buildMarketRegime({ history: withLast(prev, last), now: Date.parse(`${sessions.at(-1)}T23:00:00Z`) }).axes.find((axis) => axis.id === 'korea');
    const strong = axisFor(1345, 1340), turned = axisFor(1340, 1360);
    if (strong?.state !== 'favorable' || turned?.state !== 'neutral' || !(turned?.evidence || []).some(([label, value]) => label === '판정 사유' && /^직전 거래일 원화 약세 전환 \(직전 거래일 원\/달러 \+/.test(value)) /* v60.31: the reason row */) fail(`v57.75 a won that turned weak on the last session must not stay 양호 (got ${strong?.state}/${turned?.state})`);
  }
  // T01: "20일" counts sessions; a gappy series (no Friday bars) still finds the point at least 20 sessions back.
  const gappy = history.filter((row) => !(row.usdkrw === 1400 && new Date(`${row.date}T12:00:00Z`).getUTCDay() === 5));
  const gap = alignMarketInputs({ history: gappy.map((row) => row.date === sessions.at(-1) ? row : row), now: Date.parse(`${sessions.at(-1)}T23:00:00Z`) }).s.usdkrw;
  if (!gap || gap.d20 == null) fail('T01 a series missing one weekday a week keeps a session-counted 20-day change');
  // T19: a Korean field is checked against the KRX calendar (10/5, 10/9 closed), not the US one.
  const krHistory = sessions.map((date, i) => ({ date, spx: 6000 + i, kospi: 3000 + i, fieldMeta: { kospi: { observedAt: `${date}T06:30:00Z` } } }))
    .filter((row) => !['2026-10-05', '2026-10-09', '2026-09-24', '2026-09-25'].includes(row.date));
  const kr = alignMarketInputs({ history: krHistory, now: Date.parse(`${sessions.at(-1)}T09:00:00Z`) }).s.kospi;
  if (!kr || kr.d20 == null) fail('T19 KRX holidays must not withhold the KOSPI 20-day change');
  // T05: +45bp over 20 sessions keeps the credit axis at 중립 at best and the read names the 20-day change.
  const hyObs = sessions.slice(-30).map((date, i) => [date, i < 9 ? 2.7 : 2.7 + (i - 9) * 0.0215]);
  const macroHistory = { series: { hyOas: { observations: hyObs } } };
  const hy20 = hyDelta20Bp(macroHistory, sessions.at(-1));
  if (!hy20 || Math.round(hy20.value) !== 43) fail(`T05 hyDelta20Bp must be the 20-session change in bp: ${JSON.stringify(hy20)}`);
  const credit = { hyBp: 315, hyDelta5Bp: -9, hyAsOf: sessions.at(-1) };
  const creditAxis = (extra) => buildMarketRegime({ history, credit, now: Date.parse(`${sessions.at(-1)}T23:00:00Z`), ...extra }).axes.find((axis) => axis.id === 'credit');
  if (creditAxis({}).state !== 'favorable') fail('T05 fixture: without the 20-day change the old favorable rule still applies');
  const widened = creditAxis({ macroHistory });
  if (widened.state !== 'neutral' || !widened.evidence.some(([label, value]) => label === '판정 사유' && value === '20거래일 확대') || !widened.evidence.some(([, value]) => /20거래일 \+43bp/.test(value))) fail(`T05 (v60.31 reason row) a 20-session widening keeps credit at 중립 with the change named: ${widened.state} ${JSON.stringify(widened.evidence)}`);
  // T04: a payroll loss is signed once and shown in 만 명.
  if (formatPayrollChange(-15) !== '-1.5만 명' || formatPayrollChange(29) !== '+2.9만 명' || formatPayrollChange(null) !== null) fail('T04 payroll change format');
  const nfp = buildBriefingSchedule({ releases: { 'us-nfp': { nextRelease: '2026-10-02' } }, snapshot: { nfp: -15, unemployment: 4.3 }, nowMs: Date.parse('2026-10-02T01:00:00Z') });
  if (/\+-/.test(nfp[0]?.last || '') || !/직전 -1\.5만 명/.test(nfp[0]?.last || '')) fail(`T04 negative payrolls printed as "+-": ${nfp[0]?.last}`);
  // T15: no provider name or '미제공' in the earnings line; the provider goes to the hover title.
  const earn = buildBriefingSchedule({ nowMs: Date.parse('2026-10-09T00:00:00Z'), names: { NVDA: 'NVIDIA' }, earningsMeta: { source: 'Finnhub calendar/earnings' },
    earnings: [{ symbol: 'NVDA', date: '2026-10-09', hour: 'amc', epsEstimate: 1 }] });
  if (/Finnhub|미제공/.test(earn[0]?.last || '') || !/Finnhub/.test(earn[0]?.sourceTitle || '')) fail(`T15 earnings line must keep provider names in the hover: ${JSON.stringify(earn[0])}`);
}

// v57.79 (UI review): page titles follow one rule. The breadcrumb is <sidebar hub label>/<tab label> (a hub with one
// visible tab shows its label alone); the page <h1> is the tab label on a multi-tab hub and the hub label on a single-tab hub.
{
  const { ROUTE_HUBS } = await load('src/ui/navigation/route-hubs.js');
  const { RESEARCH_PAGES } = await load('src/ui/knowledge/research-shell.js');
  const core = readFileSync(path.join(root, 'js/aio-core.js'), 'utf8');
  const html = readFileSync(path.join(root, 'index.html'), 'utf8');
  const body = /var breadcrumbMap = \{([\s\S]*?)\n\};/.exec(core)?.[1];
  if (!body) fail('v57.79 breadcrumbMap literal not found in js/aio-core.js');
  const breadcrumbs = Function(`return {${body}};`)();
  const staticH1 = (id) => {
    const at = html.indexOf(`id="page-${id}"`);
    if (at < 0) return null;
    const end = html.indexOf('<div class="page"', at + 1);
    // The shell finds the title by the page-title class, so extra classes on the h1 (the briefing masthead) still count.
    return /<h1 class="page-title(?:\s[^"]*)?"[^>]*>([^<]+)<\/h1>/.exec(html.slice(at, end < 0 ? undefined : end))?.[1]?.trim() ?? null;
  };
  for (const hub of ROUTE_HUBS) {
    const tabs = hub.routes.filter((route) => route.tab !== false);
    for (const route of tabs) {
      const expected = tabs.length > 1 ? [hub.label, route.label] : [hub.label];
      if (JSON.stringify(breadcrumbs[route.id]) !== JSON.stringify(expected)) fail(`v57.79 breadcrumb for ${route.id} must be ${expected.join('/')}, got ${JSON.stringify(breadcrumbs[route.id])}`);
      // v58.55 (owner 2026-10-20, design 2b): the intent is that the h1 names the screen the user is on. On a multi-tab
      // hub that is the tab label or the hub (screen) label — 오늘's first tab is titled "오늘" with the sub-tab "요약",
      // as the design shows; any other text is still a mismatch.
      const allowed = tabs.length > 1 ? [route.label, hub.label] : [hub.label];
      const research = RESEARCH_PAGES.find((page) => page.route === route.id);
      const h1 = research ? research.title : staticH1(route.id);
      if (route.id !== 'ticker' && !allowed.includes(h1)) fail(`v57.79/v58.55 ${route.id} page title must be one of ${allowed.map((t) => `"${t}"`).join(' / ')}, got "${h1}"`); // 요약: the h1 names the selected company
    }
  }
}

// 판단이 바뀌는 조건까지의 거리 — the search asks the axis rule itself where the state changes.
{
  const { flipDistanceSearch, typicalDailyMove } = await load('src/domain/briefing/market-read.js');
  const show = (to, current) => [to - current, '%p', 0];
  const pt = (at) => ({ at, subject: 'X가', mark: `${at}%`, short: `${at}%`, show });
  // A breadth-like rule: <40 부담, both >=60 양호, 부담 latched until 45.
  const rule = (latched) => ({ a, b }, assume = new Set()) => (a < 40 || b < 40) ? 'burden' : (a >= 60 && b >= 60) ? 'favorable' : latched && Math.min(a, b) < 45 ? 'burden' : 'neutral';
  const levers = (a, b) => [{ key: 'a', current: a, typical: 2, points: [pt(40), pt(45), pt(60)] }, { key: 'b', current: b, typical: 1, points: [pt(40), pt(45), pt(60)] }];
  const neutral = flipDistanceSearch({ state: 'neutral', stateAt: rule(false), levers: levers(50, 44) });
  if (neutral?.primary?.toward !== 'burden' || neutral.primary.lever !== 'b' || neutral.primary.text !== '-4%p' || neutral.primary.direction !== 'worsen') fail(`v58.55 the nearest flip (in typical moves) is reported in the lever's own unit: ${JSON.stringify(neutral?.primary)}`);
  const up = neutral.all.find((item) => item.toward === 'favorable');
  if (!up || up.also.length !== 1 || up.lever !== 'b' || up.also[0].text !== '+10%p') fail(`v58.55 two conditions together: the farther one is the distance, the other is named in also: ${JSON.stringify(up)}`);
  const held = flipDistanceSearch({ state: 'burden', stateAt: rule(true), levers: levers(50, 42) });
  if (held?.primary?.toward !== 'neutral' || held.primary.threshold !== 45 || held.primary.label !== '중립까지 +3%p') fail(`v58.55 hysteresis: from a latched 부담 the exit line (45) applies, not the entry line (40): ${JSON.stringify(held?.primary)}`);
  if (flipDistanceSearch({ state: 'favorable', stateAt: rule(false), levers: levers(50, 44) }) !== null) fail('v58.55 a rule that disagrees with the axis state today reports no distance (drift guard)');
  const gated = flipDistanceSearch({ state: 'neutral', stateAt: ({ a }, assume) => a >= 60 && assume.has('slope') ? 'favorable' : a < 40 ? 'burden' : 'neutral',
    levers: [{ key: 'a', current: 55, typical: 1, points: [pt(40), pt(60)] }], assumptions: [{ key: 'slope', label: '50일선 상승 전환', holds: false }] });
  const gatedUp = gated?.all?.find((item) => item.toward === 'favorable');
  if (!gatedUp?.needsMore || gatedUp.also[0]?.condition !== '50일선 상승 전환' || gated.primary.toward !== 'burden') fail(`v58.55 a condition no number measures is named and ranks after measured distances: ${JSON.stringify(gated)}`);
  if (typicalDailyMove([{ value: 1 }, { value: 3 }, { value: 2 }], 2) !== 1.5) fail('v58.55 the typical move is the mean absolute daily change');
  // 오늘's flip tile is retired (시장 상태's six axes carry each distance); the flipDistanceSearch checks above stay.
}

// v57.79 (UI review): the home 코스피 chip names its basis and never shows an unlabeled number that conflicts with the
// last KRX close; the close tiles carry a "지금" line only when a quote is newer than the compared US close.
{
  const dailyLoop = await load('src/ui/components/daily-loop.js');
  const { koreaQuoteChip } = dailyLoop;
  {
    // Codex audit F25/F26: more than eight names says the count and the way to the rest; an empty schedule says
    // "없습니다" only when the calendars were read.
    const dailySrc = readFileSync(path.join(root, 'src/ui/components/daily-loop.js'), 'utf8');
    if (!/전체 \$\{model\.names\.length\}개 중 8개 표시/.test(dailySrc) || !/scr-watchlist-only/.test(dailySrc)) fail('v57.83 the home name list names its total and links to the watchlist'); // text-pin-ok: renderDailyLoop needs a full document and store; the browser check exercises the button
    // 다가오는 일정 and 지난 마감 이후 변화 left 오늘 (they repeated 브리핑); the not-received copy moved with them.
    if (/home-schedule|home-daily-changes|renderSchedule\(/.test(dailySrc)) fail('v59.51 (content audit): the retired home schedule / close-change blocks must not come back to 오늘 (브리핑 owns the 7-day schedule)'); // text-pin-ok: retirement absence check on renderer source
  }
  const closes = [{ date: '2026-10-13', value: 6035 }, { date: '2026-10-14', value: 6008.81 }];
  const session = { price: 5498.42, pct: -8.494, observedAt: '2026-10-15T05:35:00.000Z', regularMarketPreviousClose: 6008.81, marketState: 'DELAYED_IN_SESSION' };
  const live = koreaQuoteChip({ live: session, closes });
  if (live?.basis !== 'live' || live.date !== '2026-10-15' || live.time !== '14:35' || !live.delayed) fail(`v57.79 a newer KRX quote whose previous close matches the close series is shown with its KST time: ${JSON.stringify(live)}`);
  const older = koreaQuoteChip({ live: { ...session, observedAt: '2026-10-13T05:35:00.000Z' }, closes });
  if (older?.basis !== 'close' || older.reason !== 'live-older' || older.date !== '2026-10-14') fail(`v57.79 a quote older than the last close falls back to that close with its date: ${JSON.stringify(older)}`);
  const disagree = koreaQuoteChip({ live: { ...session, regularMarketPreviousClose: 5500 }, closes });
  if (disagree?.basis !== 'close' || disagree.reason !== 'live-disagrees') fail(`v57.79 a quote whose previous close is >5% off the close series shows the close: ${JSON.stringify(disagree)}`);
  if (koreaQuoteChip({ live: null, closes: [] }) !== null) fail('v57.79 with neither a quote nor a close the 코스피 chip hides');
  // The published mid-session quote carries no change and no previous close.
  const bare = koreaQuoteChip({ live: { price: 6150, pct: null, regularMarketPreviousClose: null, observedAt: '2026-10-15T00:31:00.000Z', marketState: 'DELAYED_IN_SESSION' }, closes });
  if (bare?.basis !== 'live' || !(Math.abs(bare.pct - (6150 / 6008.81 - 1) * 100) < 1e-9)) fail(`v60.58 a live KRX quote without its own change is measured from the last completed close, never shown as 0.00%: ${JSON.stringify(bare)}`);
  const alone = koreaQuoteChip({ live: { price: 6150, pct: null, observedAt: '2026-10-15T00:31:00.000Z' }, closes: [] });
  if (alone?.basis !== 'live' || alone.pct !== null) fail(`v60.58 a live KRX quote with no change and no close series shows no change: ${JSON.stringify(alone)}`);
  // The close-change tiles and their 지금 line (liveSinceClose) are retired with 지난 마감 이후 변화.
  if ('liveSinceClose' in dailyLoop) fail('v59.51 (content audit): liveSinceClose belonged to the retired home close tiles and must not be exported again');
}

// history.json held one session under two row dates. Rows before v57.70 stamp a previous close with a bar
// boundary and no sessionDate; the 10/14 23:21Z run's WTI 94.14 (the 10/13 close) read as a 10/14 value beside the
// 10/15 row's real 10/14 close 95.09, and the 10/12 DXY close sat on both 10/12 and 10/13.
{
  const { buildCloseSeries } = await load('src/domain/briefing/market-read.js');
  const { historyFieldSessionDate, inferPreviousCloseSession } = await load('src/domain/market/session/history-session.js');
  const prev = (observedAt, fetchedAt, extra = {}) => ({ observedAt, fetchedAt, valueBasis: 'previous-completed-close', observationRelation: 'previous-completed-close', observedAtSource: 'provider-previous-close', ...extra });
  const spxMeta = (date) => ({ observedAt: `${date}T20:30:00Z`, valueBasis: 'latest-completed-close', observationRelation: 'latest-completed-close' });
  const rows = [
    { date: '2026-10-12', spx: 7807.24, dxy: 102.58, wti: 91.85, fieldMeta: { spx: spxMeta('2026-10-12'), dxy: { observedAt: '2026-10-12T04:00:00Z', observationRelation: 'latest-completed-close' }, wti: prev('2026-10-09T04:00:00Z', '2026-10-12T19:23:21Z') } },
    { date: '2026-10-13', spx: 7805.45, dxy: 102.58, wti: 93.74, fieldMeta: { spx: spxMeta('2026-10-13'), dxy: prev('2026-10-13T04:00:00Z', '2026-10-13T23:51:06Z'), wti: prev('2026-10-13T04:00:00Z', '2026-10-13T23:51:06Z') } },
    { date: '2026-10-14', spx: 7718.94, dxy: 102.18, wti: 94.14, fieldMeta: { spx: spxMeta('2026-10-14'), dxy: prev('2026-10-14T04:00:00Z', '2026-10-14T23:21:26Z'), wti: prev('2026-10-14T04:00:00Z', '2026-10-14T23:21:26Z') } },
    { date: '2026-10-15', spx: 7718.94, dxy: 102.55, wti: 95.09, fieldMeta: { spx: { ...spxMeta('2026-10-14'), observationRelation: 'carried-forward', carriedFrom: '2026-10-14' }, dxy: prev('2026-10-14T04:00:00Z', '2026-10-15T07:51:34Z', { sessionDate: '2026-10-14' }), wti: prev('2026-10-14T04:00:00Z', '2026-10-15T07:51:34Z', { sessionDate: '2026-10-14' }) } },
  ];
  // The same bar-boundary stamp names two sessions: whether a newer bar had opened by the fetch decides which.
  if (inferPreviousCloseSession(rows[2].fieldMeta.wti, 'wti') !== '2026-10-13' || inferPreviousCloseSession({ ...rows[3].fieldMeta.wti, sessionDate: null }, 'wti') !== '2026-10-14'
    || historyFieldSessionDate(rows[0].fieldMeta.wti, 'wti') !== '2026-10-09' || historyFieldSessionDate(rows[3].fieldMeta.spx, 'spx') !== null) fail('v57.81 a previous close is dated by its bar boundary and fetch time; a held copy has no session of its own');
  // Duplicate-session rows collapse to one session.
  const wti = buildCloseSeries(rows, 'wti');
  if (JSON.stringify(wti) !== JSON.stringify([{ date: '2026-10-09', value: 91.85 }, { date: '2026-10-12', value: 93.74 }, { date: '2026-10-13', value: 94.14 }, { date: '2026-10-14', value: 95.09 }])) fail(`v57.81 one WTI value per session (the 10/14 row holds the 10/13 close): ${JSON.stringify(wti)}`);
  const dxy = buildCloseSeries(rows, 'dxy');
  if (dxy.filter((point) => point.value === 102.58).length !== 1 || dxy.find((point) => point.date === '2026-10-13')?.value !== 102.18) fail(`v57.81 the repeated 10/12 DXY close collapses to one session: ${JSON.stringify(dxy)}`);
  // A held value is not a change, and the 1-day change compares the previous distinct session.
  const spx = buildCloseSeries(rows, 'spx');
  if (spx.length !== 3 || spx.at(-1).date !== '2026-10-14') fail(`v57.81 a held (carried-forward) S&P 500 copy is not a session: ${JSON.stringify(spx)}`);
}

// Cash is one balance per currency (원화·달러). A legacy single value migrates by a pure read,
// the legacy copy is dropped only after the new key reads back, totals convert with the app's published USD/KRW close
// (or a declared rate) with its date, and with no rate the total is held — never estimated. Backups old and new round-trip.
{
  const { readCashBalances, writeCashBalances, setCashBalance, legacyCashCurrency, PORTFOLIO_CASH_KEY, LEGACY_CASH_KEY } = await load('src/data/portfolio-cash.js');
  const { appUsdKrwClose, convertCashBalances } = await load('src/domain/portfolio/cash.js');
  const { derivePortfolioSurface } = await load('src/domain/portfolio/surface.js');
  const { buildPortfolioBackup, parsePortfolioBackup, describeBackupCounts } = await load('src/data/portfolio-backup.js');
  const memory = (initial = {}, { failWrite = false, mangle = false } = {}) => {
    const values = new Map(Object.entries(initial));
    return { writes: 0, getItem: (k) => (values.has(k) ? values.get(k) : null), setItem(k, v) { this.writes++; if (failWrite) throw new Error('quota'); values.set(k, mangle ? `${v} ` : String(v)); }, removeItem(k) { this.writes++; values.delete(k); }, dump: () => Object.fromEntries(values) };
  };
  // Migration: the legacy value keeps its declared currency (then the base, then USD); reading never writes and is stable.
  const legacy = memory({ [LEGACY_CASH_KEY]: '5000', aio_portfolio_cash_currency: 'KRW' });
  const first = readCashBalances(legacy);
  const second = readCashBalances(legacy);
  if (first.source !== 'legacy-single' || JSON.stringify(first.balances) !== '[{"currency":"KRW","amount":5000}]' || legacy.writes !== 0 || JSON.stringify(first) !== JSON.stringify(second)) fail(`v57.81 a legacy single cash value must read as one KRW balance without a write, twice the same: ${JSON.stringify({ first, writes: legacy.writes })}`);
  if (readCashBalances(memory({ [LEGACY_CASH_KEY]: '700', aio_portfolio_base_currency: 'krw' })).balances[0]?.currency !== 'KRW'
    || readCashBalances(memory({ [LEGACY_CASH_KEY]: '700' })).balances[0]?.currency !== 'USD' || legacyCashCurrency({}) !== 'USD') fail('v57.81 an undeclared legacy cash value takes the base currency, else USD (the unit the screen printed)');
  if (readCashBalances(memory({})).known !== false || readCashBalances(memory({ [PORTFOLIO_CASH_KEY]: '[]' })).known !== true) fail('v57.81 never-entered cash and cleared cash must stay distinct');
  const next = setCashBalance(first.balances, 'usd', '1200');
  const ack = writeCashBalances(legacy, next);
  const after = legacy.dump();
  if (!ack.ok || after[PORTFOLIO_CASH_KEY] !== '[{"currency":"KRW","amount":5000},{"currency":"USD","amount":1200}]' || LEGACY_CASH_KEY in after || readCashBalances(legacy).source !== 'balances') fail(`v57.81 the new model must save both balances and only then drop the legacy copy: ${JSON.stringify(after)}`);
  for (const [label, store] of [['write failure', memory({ [LEGACY_CASH_KEY]: '5000' }, { failWrite: true })], ['readback mismatch', memory({ [LEGACY_CASH_KEY]: '5000' }, { mangle: true })]]) {
    const failed = writeCashBalances(store, next);
    if (failed.ok || store.getItem(LEGACY_CASH_KEY) !== '5000') fail(`v57.81 a ${label} must keep the legacy cash copy: ${JSON.stringify(store.dump())}`);
  }
  if (JSON.stringify(setCashBalance(next, 'KRW', '')) !== '[{"currency":"USD","amount":1200}]') fail('v57.81 a blank box removes only its own currency');
  // Totals with and without FX.
  const history = [{ date: '2026-10-13', spx: 6000, usdkrw: 1340 }, { date: '2026-10-14', spx: 6010, usdkrw: 1350 }];
  const now = Date.parse('2026-10-15T03:00:00Z');
  const fx = appUsdKrwClose(history, { now });
  if (fx?.rate !== 1350 || fx.label !== 'USD/KRW 10/14 종가 기준' || appUsdKrwClose(history, { now: Date.parse('2026-11-30T00:00:00Z') }) !== null || appUsdKrwClose([], { now }) !== null) fail(`v57.81 the app USD/KRW close carries its date and a stale or missing close is refused: ${JSON.stringify(fx)}`);
  const state = { readState: 'ready', holdingsKnown: true, status: 'current', baseCurrency: 'USD', cashKnown: true, cashBalances: [{ currency: 'KRW', amount: 1350000 }, { currency: 'USD', amount: 500 }], holdings: [{ symbol: 'AAA', shares: 10, avgCost: 90, price: 100, currency: 'USD' }] };
  const withFx = derivePortfolioSurface({ state, liveData: {}, now, cashFx: fx });
  if (withFx.cash !== 1500 || withFx.totalAssets !== 2500 || withFx.cashPct !== 60 || withFx.currencyState !== 'declared-single' || withFx.cashConversion.basisLabel !== 'USD/KRW 10/14 종가 기준' || withFx.cashConversion.appRate !== 1350 || withFx.cashBalances.length !== 2) fail(`v57.81 KRW+USD cash must total in the base with the app close named: ${JSON.stringify({ cash: withFx.cash, total: withFx.totalAssets, conv: withFx.cashConversion })}`);
  const noFx = derivePortfolioSurface({ state, liveData: {}, now, cashFx: null });
  if (noFx.cash !== null || noFx.totalAssets !== null || noFx.cashHeld !== true || noFx.cashConversion.held.join() !== 'KRW' || noFx.positionValue !== 1000 || noFx.cashBalances.map((row) => row.amount).join() !== '1350000,500') fail(`v57.81 without a rate the cash total is held (never estimated) and each balance is kept: ${JSON.stringify({ cash: noFx.cash, total: noFx.totalAssets, held: noFx.cashConversion })}`);
  const declaredLeg = derivePortfolioSurface({ state: { ...state, fxLegs: [{ from: 'USD', to: 'KRW', rate: 1500, observedAt: '2026-10-14T20:00:00Z' }] }, liveData: {}, now, cashFx: fx });
  if (declaredLeg.cash !== 1400 || declaredLeg.cashConversion.basisLabel !== '선언 환율 기준') fail(`v57.81 a rate the user declared wins over the app close: ${JSON.stringify(declaredLeg.cashConversion)}`);
  const cashOnly = derivePortfolioSurface({ state: { ...state, baseCurrency: null, holdings: [] }, liveData: {}, now, cashFx: null });
  if (cashOnly.valuationState !== 'cash-only' || cashOnly.totalAssets !== null || !cashOnly.cashHeld) fail(`v57.81 two-currency cash with no rate stays a cash-only portfolio with the total held: ${JSON.stringify({ state: cashOnly.valuationState, total: cashOnly.totalAssets })}`);
  if (convertCashBalances({ balances: [{ currency: 'EUR', amount: 10 }], target: 'USD', appFx: fx }).ok !== false) fail('v57.81 the app close converts USD/KRW only; another pair without a declared rate is held');
  // Backup: the new bundle carries the balances; a pre-v57.81 bundle's single cash becomes one balance in its declared unit.
  const deps = { assumptionKinds: { baseCurrency: 'currency', cashCurrency: 'currency' }, assumptionNormalizers: { currency: (v) => (/^[A-Za-z]{3}$/.test(String(v || '').trim()) ? String(v).trim().toUpperCase() : null) } };
  const bundle = buildPortfolioBackup({ positions: [{ ticker: 'AAA', qty: 1, cost: 1 }], cashBalances: next }, { exportedAt: '2026-10-15T00:00:00Z' });
  const round = parsePortfolioBackup(JSON.stringify(bundle), deps);
  const old = parsePortfolioBackup(JSON.stringify({ format: 'aio-backup', version: 1, contents: { cash: '250000', assumptions: { cashCurrency: 'usd' } } }), deps);
  const none = parsePortfolioBackup(JSON.stringify({ format: 'aio-backup', version: 1, contents: { positions: [{ ticker: 'AAA', qty: 1, cost: 1 }] } }), deps);
  if (JSON.stringify(round.contents?.cashBalances) !== JSON.stringify(next) || !/현금 2개 통화/.test(describeBackupCounts(round.counts))
    || JSON.stringify(old.contents?.cashBalances) !== '[{"currency":"USD","amount":250000}]' || none.contents?.cashBalances !== null) fail(`v57.81 backup cash round-trip failed: ${JSON.stringify({ round: round.contents?.cashBalances, old: old.contents?.cashBalances, none: none.contents?.cashBalances })}`);
}

// A US listing outside the screener universe is read on demand with the producer's own
// functions and placed against the published universe by the same ranking model; missing inputs stay missing, an
// unlisted symbol is never fetched, two symbols load at a time and a symbol is read once per session.
{
  const pf = await load('src/domain/screener/price-factors.js');
  const secNorm = await load('src/domain/fundamental/sec-normalize.js');
  const { secFundamentalRowFields } = await load('src/domain/fundamental/sec-row-fields.js');
  const producer = await load('scripts/fetch-data.mjs');
  const factorsLib = await load('scripts/lib/factors.mjs');
  const producerMath = await load('scripts/lib/producer-math.mjs');
  const secProducer = await load('scripts/fetch-sec-fundamentals.mjs');
  const od = await load('src/data/on-demand-symbol.js');
  const { computeFactorRanks } = await load('src/domain/screener/factor-ranks.js');
  const { buildOutOfUniverseRead, OUT_OF_UNIVERSE_TITLE } = await load('src/domain/entity/out-of-universe-read.js');
  const fx = await load('scripts/lib/out-of-universe-fixtures.mjs');
  // One implementation: the producer's exports are the browser module's own function objects.
  for (const [label, a, b] of [['deriveFactorQuality', producer.deriveFactorQuality, pf.deriveFactorQuality], ['isSessionComplete', producer.isSessionComplete, pf.isSessionComplete],
    ['closesToFactors', factorsLib.closesToFactors, pf.closesToFactors], ['_calcVCPServer', factorsLib._calcVCPServer, (await load('src/domain/technical/vcp.js'))._calcVCPServer], ['round', producerMath.round, pf.round],
    ['normalizeSecCompanyFacts', secProducer.normalizeSecCompanyFacts, secNorm.normalizeSecCompanyFacts]]) if (!a || a !== b) fail(`v57.81 producer ${label} must be the shared src function`);
  const producerText = readProducerSource(); // The screener lane lives in scripts/producer/screener.mjs
  for (const call of ['dailyRowsFromYahooChart(res', 'priceHistoryFromRows(sym, fetched', 'priceFactorRow(r, { computedAt, fxSeries, indexReturns, benchmarks, rsBenchmarks, sessionCalendars })', 'secFundamentalRowFields(row,']) if (!producerText.includes(call)) fail(`v57.81 the producer must build rows through ${call}`);
  const nowMs = Date.parse('2026-10-15T12:00:00Z');
  const computedAt = new Date(nowMs).toISOString();
  // The on-demand raw row equals the producer path run on the same chart.
  const chart = fx.chartFixture('UFPT', { nowMs, name: 'UFP Technologies' }).chart.result[0];
  const built = od.buildOnDemandArtifactRow('UFPT', chart, { nowMs });
  const fetched = pf.dailyRowsFromYahooChart(chart, { fetchedAt: computedAt });
  const direct = pf.priceFactorRow(pf.priceHistoryFromRows('UFPT', fetched, { providerMeta: fetched.meta, nullCloseDates: fetched.nullCloseDates, market: 'us', nowMs }), { computedAt });
  if (!built.raw || JSON.stringify(built.raw) !== JSON.stringify(direct)) fail('v57.81 the on-demand factor row must equal the producer factor row for the same chart');
  // A synthetic published universe (same session) built through the same provider normalization.
  const peers = [];
  for (let i = 0; i < 24; i += 1) {
    const sym = `PEER${String.fromCharCode(65 + i)}`;
    const cik = String(1000 + i).padStart(10, '0');
    // Peers carry annual filings so the quality family is active in the universe (above the 80% coverage floor).
    const raw = od.buildOnDemandArtifactRow(sym, fx.chartFixture(sym, { nowMs, drift: -0.0012 + i * 0.0001, wave: 0.02 + (i % 5) * 0.02, start: 20 + i }).chart.result[0],
      { nowMs, secFacts: fx.companyFactsFixture({ cik, name: sym, revenue: [500e6 + i * 10e6, 520e6 + i * 25e6], netIncome: [40e6 + i * 2e6, 45e6 + i * 3e6], shares: 30e6 + i * 1e6 }), secSubmissions: fx.submissionsFixture({ cik, name: sym, ticker: sym }) }).raw;
    peers.push(await od.canonicalOnDemandRow(sym, raw, { name: sym, computedAt, now: () => nowMs }));
  }
  if (peers.some((row) => !row)) fail('v57.81 fixture peers must normalize');
  const calls = { chart: [], json: [] };
  const listing = { UFPT: { listed: true, name: 'UFP Technologies', exchange: 'Q', etf: false, asOf: '2026-10-15', cik: '0000914156' }, HALO: { listed: true, name: 'Halozyme', exchange: 'Q', etf: false, asOf: '2026-10-15' } };
  const charts = { UFPT: chart, HALO: fx.chartFixture('HALO', { nowMs, drift: 0.0004 }).chart.result[0] };
  const toTransport = (result) => ({ meta: result.meta, timestamps: result.timestamp, closes: result.indicators.quote[0].close, highs: result.indicators.quote[0].high, lows: result.indicators.quote[0].low, volumes: result.indicators.quote[0].volume, adjCloses: result.indicators.adjclose[0].adjclose });
  const reader = od.createOnDemandSymbolReader({
    fetchChart: async (id) => { calls.chart.push(id); return charts[id] ? toTransport(charts[id]) : null; },
    fetchJson: async (url) => { calls.json.push(url); return /companyfacts/.test(url) ? fx.companyFactsFixture({ cik: '0000914156', name: 'UFP Technologies' }) : fx.submissionsFixture({ cik: '0000914156', name: 'UFP Technologies', ticker: 'UFPT' }); },
    isListed: async (id) => listing[id] || { listed: false, directoryAvailable: true },
    universeRows: () => peers, rankInputs: () => ({ fundamentalCoveragePct: 0, fmpOk: false }), now: () => nowMs
  });
  const ufpt = await reader.load('UFPT');
  if (ufpt?.status !== 'ready' || ufpt.secStatus !== 'ready' || !(ufpt.row.roe > 0) || ufpt.row.identitySource !== 'on-demand:us-listing') fail(`v57.81 a listed symbol with a CIK reads chart and SEC facts: ${JSON.stringify({ status: ufpt?.status, sec: ufpt?.secStatus })}`);
  if (!calls.json.every((url) => url.startsWith('https://data.sec.gov/'))) fail(`v57.81 SEC reads stay on the allowlisted data.sec.gov host: ${calls.json.join(' ')}`);
  // The SEC SIC code (fixture 3089 Plastics Products) becomes the row's sector and industry,
  // named as a classification; an unmapped or missing code stays null.
  {
    const sic = await load('src/domain/fundamental/sic-sector.js');
    if (ufpt.row.sector !== 'Materials' || !/SIC 3089/.test(ufpt.row.industry || '') || ufpt.classification?.sic !== '3089') fail(`v57.83 the on-demand row carries the SEC SIC sector: ${JSON.stringify({ sector: ufpt.row.sector, industry: ufpt.row.industry })}`);
    if (sic.sectorFromSic('3674') !== 'Technology' || sic.sectorFromSic('2834') !== 'Healthcare' || sic.sectorFromSic('6798') !== 'Real Estate' || sic.sectorFromSic('6770') !== null || sic.sectorFromSic('9995') !== null || sic.sectorFromSic('') !== null) fail('v57.83 SIC to sector keeps the documented mapping and leaves unmapped codes null');
    if (sic.sectorFromSic('1531') !== 'Consumer' || sic.sectorFromSic('3533') !== 'Energy' || sic.sectorFromSic('3826') !== 'Healthcare' || sic.sectorFromSic('3559') !== 'Industrials' || sic.sectorFromSic('1540') !== 'Industrials' || sic.sectorFromSic('3829') !== 'Technology' || ufpt.row.sectorSource !== sic.SIC_SECTOR_SOURCE) fail('v57.96 SIC v2: homebuilders, oil-field machinery and lab instruments follow the published sectors; neighbours keep the division default; the on-demand row names its sector source');
  }
  const expected = computeFactorRanks({ rows: [...peers, ufpt.row], fundamentalCoveragePct: 0, fmpOk: false, now: nowMs, inputVersion: `${od.ON_DEMAND_MODEL_VERSION}:UFPT` }).rows.find((row) => row.sym === 'UFPT');
  if (!ufpt.placement?.available || ufpt.placement.rank !== expected?.rank || ufpt.placement.ranked !== peers.length + 1) fail(`v57.81 the placement must be the ranking model's own rank over universe + candidate: ${ufpt.placement?.rank} vs ${expected?.rank}`);
  if (ufpt.row.screenRank != null || ufpt.lastClose?.date !== ufpt.sessionDate) fail('v57.81 an on-demand row carries no published screen rank and its close keeps its session date');
  // No CIK: fundamentals stay missing (never estimated) and the read says which inputs were missing.
  const halo = await reader.load('HALO');
  if (halo?.status !== 'ready' || halo.secStatus !== 'no-cik' || halo.sec !== null) fail(`v57.81 a listing without a CIK reads no filing: ${halo?.secStatus}`);
  if (['pe', 'pb', 'roe', 'margin', 'revGrowth', 'mcap'].some((key) => halo.row[key] != null)) fail('v57.81 missing fundamentals must stay null on the on-demand row');
  const quality = halo.placement.inputs.find((input) => input.key === 'quality');
  if (!ufpt.placement.inputs.find((input) => input.key === 'quality')?.usable) fail('v57.81 fixture: the CIK-bearing candidate uses the active quality family');
  if (!quality || !quality.active || quality.usable || quality.present.length || quality.missing.length !== 3) fail(`v57.81 the quality input must be reported missing: ${JSON.stringify(quality)}`);
  const read = buildOutOfUniverseRead(halo);
  if (read.title !== OUT_OF_UNIVERSE_TITLE || read.inputs.find((input) => input.key === 'quality')?.status !== '빠짐' || !read.lines.some((line) => /요청 시 계산/.test(line))) fail('v57.81 the read labels its placement as on-demand and lists the missing inputs');
  if (calls.json.length !== 2) fail(`v57.81 only the CIK-bearing listing reads SEC (2 calls), got ${calls.json.length}`);
  // Session cache: a second ask is the same record without another fetch; unlisted and in-universe symbols never fetch.
  const before = calls.chart.length;
  if ((await reader.load('UFPT')) !== ufpt || reader.peek('UFPT') !== ufpt) fail('v57.81 a ready record is reused for the session');
  if ((await reader.load('ZZZZ'))?.status !== 'not-listed' || (await reader.load('PEERA'))?.status !== 'in-universe' || calls.chart.length !== before) fail('v57.81 unlisted / in-universe symbols must not fetch a chart');
  if (od.onDemandEligibleSymbol('005930.KS') !== null || od.onDemandEligibleSymbol('BTC-USD') !== null) fail('v57.81 KRX codes and crypto pairs are not on-demand US listings');
  // Two at a time.
  let active = 0, peak = 0;
  const slow = od.createOnDemandSymbolReader({ fetchChart: async () => { active += 1; peak = Math.max(peak, active); await new Promise((resolve) => setTimeout(resolve, 5)); active -= 1; return null; },
    isListed: async () => ({ listed: true }), universeRows: () => peers, now: () => nowMs });
  const results = await Promise.all(['AAA', 'BBB', 'CCC', 'DDD', 'EEE'].map((sym) => slow.load(sym)));
  if (peak > od.ON_DEMAND_MAX_CONCURRENT || od.ON_DEMAND_MAX_CONCURRENT !== 2 || results.some((record) => record?.status !== 'unavailable' || record.reason !== 'chart-unavailable')) fail(`v57.81 on-demand reads run at most two at once (peak ${peak}) and a failed chart is unavailable, not estimated`);
  if (typeof secFundamentalRowFields !== 'function') fail('v57.81 the SEC row-field builder is shared');
}

// A 5-session move ranked 2nd lowest of 252 rounded to 0% and read as 최저 (KOSPI -18.4% on 10/15; 7/30 was -21.2%).
{
  const { recordPercentile, recordSide } = await load('src/domain/briefing/market-read.js');
  const series = Array.from({ length: 252 }, (_, i) => ({ date: `d${i}`, value: i === 10 ? -21.2 : i === 251 ? -18.4 : (i % 17) - 5 }));
  const second = recordPercentile(series);
  if (recordSide(second) === '최저' || second.lowest !== false || recordSide(second) !== '하위 1% 이내(252거래일 중 2번째로 낮음)') fail(`v57.81 the second-lowest of 252 is not 최저: ${JSON.stringify(second)} ${recordSide(second)}`);
  const lowest = recordPercentile(series.map((point, i) => (i === 10 ? { ...point, value: 0 } : point)));
  if (recordSide(lowest) !== '최저') fail(`v57.81 the lowest of 252 still reads 최저: ${JSON.stringify(lowest)}`);
}

await import('./fixtures/architecture-lifecycle-regressions.mjs');

// v57.81 (거시 analysis audit, group X): the shared macro signal rules — dead zone, PCE·CPI direction, one Brent/WTI rule,
// the shared 4-week window and the sentiment record rank.
{
  const ms = await load('src/domain/macro/macro-signals.js');
  // Dead zone: +2bp against a 7.9bp spread of 20-session changes (band 0.5 sd = 3.95bp) is not a move.
  if (ms.bandDirection(0.02, 0.5 * 0.079) !== 'flat' || ms.bandDirection(0.2, 0.5 * 0.079) !== 'up' || ms.bandDirection(-0.05, 0.0395) !== 'down') fail('v57.81 a change counts only past 0.5 sd of its own n-period changes');
  if (ms.bandDirection(0.001, null) !== 'up' || ms.bandDirection(null, 0.1) !== null) fail('v57.81 without a band the sign decides; without a value there is no direction');
  const wave = Array.from({ length: 300 }, (_, i) => ({ date: `d${String(i).padStart(3, '0')}`, value: 2.3 + 0.05 * Math.sin(i / 4) }));
  const band = ms.changeBand(wave, 20);
  if (!band || !(band.sd > 0) || Math.abs(band.band - band.sd * 0.5) > 1e-12 || band.samples !== 252) fail(`v57.81 changeBand is 0.5 sd over one year of 20-observation changes: ${JSON.stringify(band)}`);
  if (ms.changeBand(wave.slice(0, 30), 20) !== null) fail('v57.81 fewer than 20 changes give no band');
  // PCE slowing (8월 2.05 vs 3.01) and CPI re-accelerating (9월 3.41 vs 2.57) is 엇갈림 with both months named.
  const mixed = ms.inflationDirection({ pce: { pace: 2.05, yoy: 3.01, date: '2026-08-01' }, cpi: { pace: 3.41, yoy: 2.57, date: '2026-09-01' } });
  if (mixed.state !== 'mixed' || mixed.dir !== null || mixed.label !== '엇갈림' || !/근원 PCE\(8월\) 둔화/.test(mixed.text) || !/근원 CPI\(9월\) 재가속/.test(mixed.text) || !mixed.anyUp) fail(`v57.81 PCE slowing with CPI re-accelerating is 엇갈림: ${JSON.stringify(mixed)}`);
  if (ms.inflationDirection({ pce: { pace: 2.0, yoy: 3.0 }, cpi: { pace: 2.0, yoy: 2.8 } }).dir !== 'down') fail('v57.81 both measures slowing past the step is 둔화');
  if (ms.inflationDirection({ pce: { pace: 3.6, yoy: 3.0 }, cpi: { pace: 2.9, yoy: 2.8 } }).state !== 'flat') fail('v57.81 one measure past the step and the other flat is held, not a direction');
  if (ms.inflationDirection({ pce: { pace: 2.5, yoy: 3.0 } }).dir !== 'down' || ms.inflationDirection({}).state !== 'unknown') fail('v57.81 one published measure decides alone; none is unknown');
  // One Brent/WTI rule.
  const base = { basis: 'futures', abnormal: false, diverges: false };
  if (!ms.oilDivergence({ ...base, brent20: 0.2, wti20: -7.2 }).held) fail('v57.81 Brent +0.2% beside WTI -7.2% holds the WTI read');
  if (ms.oilDivergence({ ...base, brent20: -1, wti20: -8 }).kind !== 'unconfirmed') fail('v57.81 a WTI fall Brent does not follow by half is unconfirmed');
  if (ms.oilDivergence({ ...base, brent20: -6, wti20: -8 }).held || ms.oilDivergence({ ...base, basis: 'spot', brent20: 5, wti20: -8 }).held) fail('v57.81 a confirmed move, or a spot Brent, does not hold the WTI read');
  if (!ms.oilDivergence({ abnormal: true }).held) fail('v57.81 an abnormal same-day gap holds every oil read');
  // WTI lags Brent only below half of Brent's move — +10.1% beside +9.9% is not a divergence.
  const ramp = (start, pctMove) => Array.from({ length: 30 }, (_, i) => ({ date: new Date(Date.UTC(2026, 0, 2) + i * 86400000).toISOString().slice(0, 10), value: start * (1 + (i < 9 ? 0 : pctMove / 100 * (i - 9) / 20)) }));
  if (ms.brentWtiFromSeries({ brent: ramp(70, 10.1), wti: ramp(66, 9.9) }).diverges) fail('macro audit 2026-10-17 Brent +10.1% beside WTI +9.9% is not "WTI만 덜 올라"');
  if (!ms.brentWtiFromSeries({ brent: ramp(70, 12), wti: ramp(66, 3) }).diverges) fail('macro audit 2026-10-17 Brent +12% beside WTI +3% still diverges');
  const mr = await load('src/domain/macro/macro-read.js');
  const wideRange = mr.buildMacroRead({ macro: { fedTargetUpper: 4.5, fedTargetLower: 4.0, dgs2: 4.5, corePce: 2.4 } });
  const policyNode = (await load('src/domain/macro/macro-chain.js')).buildMacroChain({ macro: { fedTargetUpper: 4.5, fedTargetLower: 4.0, dgs2: 4.5, corePce: 2.4 } }).nodes.find((node) => node.id === 'policy');
  const policyAxis = wideRange.axes.find((row) => row.id === 'policy');
  if (policyNode.dir !== 'up' || Math.abs(policyAxis.detail.pricing - 0.25) > 1e-9) fail(`macro audit 2026-10-17 the chain's policy node reads the same range midpoint as the policy axis: ${JSON.stringify({ policyNode, pricing: policyAxis.detail.pricing })}`);
  const belowTarget = mr.buildMacroRead({ macro: { corePce: 1.8 } }).axes.find((row) => row.id === 'inflation');
  // The macro axes carry no sentence; the same facts are held on the 판정 사유 evidence row (fixed vocabulary).
  const macroReason = (axis) => String(axis?.evidence?.find((row) => row[0] === '판정 사유')?.[1] || '');
  if (!/수준 기준 미만/.test(macroReason(belowTarget)) || /기준 이상|목표보다 높/.test(macroReason(belowTarget))) fail(`macro audit 2026-10-17 core PCE under 2% is not read as above target: ${macroReason(belowTarget)}`);
  // The sentence of a level-fired axis names the line the rule compares against, with the rule's own comparison (at or above).
  const { RULES: levelRules } = await load('src/domain/rules/thresholds.js');
  const realTight = mr.buildMacroRead({ macro: { fedTargetUpper: 5.25, fedTargetLower: 5.0, dgs2: 5.1, corePce: 3.0 } }).axes.find((row) => row.id === 'policy');
  const atLevel = mr.buildMacroRead({ macro: { corePce: 3.12 } }).axes.find((row) => row.id === 'inflation');
  const tightReason = macroReason(realTight), levelReason = macroReason(atLevel);
  if (realTight.state !== 'burden' || !tightReason.includes('긴축 기준 이상') || !tightReason.includes(`기준 ${levelRules.policy.restrictiveRealPct}%`) || /훨씬/.test(tightReason)
    || atLevel.state !== 'burden' || !/수준 기준 이상 \(3\.1%, 기준 3\.1%\)/.test(levelReason) || /넘었/.test(levelReason))
    fail(`v60.16 a level-fired policy or inflation axis states the rule's line and comparison: ${JSON.stringify({ policy: tightReason, inflation: levelReason })}`);
  const an = await load('src/domain/scenarios/analogs.js');
  const analogRows = Array.from({ length: 200 }, (_, i) => ({ date: `r${String(i).padStart(3, '0')}`, spx: 100 + i, ...(i >= 100 ? { wti: 50 } : {}) }));
  const analogFreq = an.analogOutcome(analogRows, an.BRANCH_ANALOGS.oilshock);
  if (!analogFreq || analogFreq.baseN !== 60) fail(`macro audit 2026-10-17 the base rate counts only sessions where the analog could be tested: ${JSON.stringify(analogFreq)}`);
  // Audit D3/D5: cuts priced while growth is a burden are not 양호; one negative payroll month is not a burden.
  const shrinking = { schemaVersion: 'macro-history.v1', series: { payrolls: { observations: Array.from({ length: 8 }, (_, i) => [`2026-0${i + 1}-01`, 159000 - i * 40]) } } };
  const cutBase = { fedTargetUpper: 4.5, fedTargetLower: 4.25, dgs2: 3.5, corePce: 2.4 };
  const recessionCut = mr.buildMacroRead({ macro: cutBase, macroHistory: shrinking });
  if (recessionCut.axes.find((row) => row.id === 'growth').state !== 'burden' || recessionCut.axes.find((row) => row.id === 'policy').state !== 'neutral' || !/성장 부담으로 양호 제한/.test(macroReason(recessionCut.axes.find((row) => row.id === 'policy')))) fail(`audit D3 cuts priced beside a growth burden read neutral: ${JSON.stringify(recessionCut.axes.find((row) => row.id === 'policy'))}`);
  if (mr.buildMacroRead({ macro: cutBase }).axes.find((row) => row.id === 'policy').state !== 'favorable') fail('audit D3 the same pricing without a growth burden stays favorable');
  const oneMonth = mr.buildMacroRead({ macro: { nfp: -30 } }).axes.find((row) => row.id === 'growth');
  if (oneMonth.state !== 'neutral' || !/최근 1개월 일자리 감소/.test(macroReason(oneMonth))) fail(`audit D5 one negative payroll month is held at neutral: ${JSON.stringify({ state: oneMonth.state, reason: macroReason(oneMonth) })}`);
  // Audit D6/D8: the briefing's oil-and-rates line is the axes' line, and every large-move threshold lives in RULES.largeMove.
  const { RULES: rules } = await load('src/domain/rules/thresholds.js');
  if ('oilRates20dPct' in rules.briefing || !/wti20 >= RULES\.oil\.rise20dPct && tnx20 >= RULES\.rates\.move20dBp/.test(readFileSync(path.join(root, 'src/domain/briefing/market-read.js'), 'utf8'))) fail('audit D6 the oil-and-rates sentence uses oil.rise20dPct and rates.move20dBp');
  const mav = await load('scripts/lib/market-analysis-validate.mjs');
  if (mav.LARGE_MOVE_ATTRIBUTION_PCT !== rules.largeMove.attributionUsPct || mav.KOREA_MOVE_MENTION_PCT !== rules.largeMove.attributionKospiPct) fail('audit D8 the validator reads RULES.largeMove');
  // Audit D9: macro evidence carries what the number measures.
  const macroEvidence = mav.buildMarketAnalysisEvidence({ macro: { _source: 'fred', cpi: 3.7, _asOf_cpi: '2026-09-01', nfp: 120, _asOf_nfp: '2026-09-01' } });
  const cpiRow = macroEvidence.find((row) => row.metricId === 'macro.cpi'), nfpRow = macroEvidence.find((row) => row.metricId === 'macro.nfp-mom');
  if (!/전년 대비/.test(cpiRow?.basis || '') || !/전월 대비 증감, 천 명/.test(nfpRow?.basis || '')) fail(`audit D9 macro evidence names its basis: ${JSON.stringify({ cpiRow, nfpRow })}`);
  const day = (i) => new Date(Date.UTC(2026, 0, 2) + i * 86400000).toISOString().slice(0, 10);
  const wti = Array.from({ length: 60 }, (_, i) => ({ date: day(i), value: i < 39 ? 100 : 100 * (1 - 0.072 * (i - 39) / 20) }));
  const brent = wti.map((row, i) => ({ date: row.date, value: i < 39 ? 103.4 : 103.4 * (1 + 0.002 * (i - 39) / 20) }));
  const fromSeries = ms.brentWtiFromSeries({ brent, wti });
  if (!fromSeries?.held || Math.abs(fromSeries.wti20 + 7.2) > 0.01 || !(fromSeries.spread > 10) || Math.abs(fromSeries.spread20Back - 3.4) > 0.01) fail(`v57.81 brentWtiFromSeries (the helper market-read wires) holds the 10/14 pair: ${JSON.stringify(fromSeries)}`);
  // Shared 4-week window on a weekly series (a session count read one week).
  const weekly = Array.from({ length: 10 }, (_, i) => ({ date: new Date(Date.UTC(2026, 6, 3) + i * 7 * 86400000).toISOString().slice(0, 10), value: -0.6 + 0.0125 * i }));
  if (Math.abs(ms.changeOverDays(weekly, 28).value - 0.05) > 1e-9) fail('v57.81 changeOverDays reads the 4-week change of a weekly series');
  // Survey rebased on its own record, with its month.
  const survey = Array.from({ length: 36 }, (_, i) => ({ date: `${2023 + Math.floor((i + 9) / 12)}-${String(((i + 9) % 12) + 1).padStart(2, '0')}-01`, value: 50 + (i % 10) }));
  const rank = ms.sentimentRank(survey);
  if (!rank || rank.month !== `${Number(survey.at(-1).date.slice(5, 7))}월` || !(rank.percentile >= 0 && rank.percentile <= 100)) fail(`v57.81 sentimentRank names the month and a percentile: ${JSON.stringify(rank)}`);
  if (ms.sentimentRank(survey.slice(-10)).percentile !== null) fail('v57.81 fewer than 24 releases give no percentile');
}
{
  // Legacy unification: the chat's screener query engine is a pure module fed the canonical rows.
  const sq = await load('src/ai/context/screener-query.js');
  const sectors = ['Technology', 'Energy', 'Utilities', 'Healthcare', 'Financials', 'Industrials'];
  const rows = Array.from({ length: 24 }, (_, i) => ({ sym: `T${String.fromCharCode(65 + i)}X`, name: `Co ${i}`, sector: sectors[i % 6], rank: i + 1, score: 90 - i, mcap: 5e9 * (i + 1), rsi: 25 + i * 2, signal: i % 3 ? 'HOLD' : 'BUY' }));
  if (sq.readScreenSentence('오늘 기분 어때') !== null) fail('screener-query: a question with no screen condition reads no spec');
  const rsi = sq.runScreen(sq.readScreenSentence('rsi 30 이하'), { rows });
  if (sq.buildScreenerAiContext('rsi 30 이하', [], { rows }).prompt !== '') fail('v60.42 screener-query: a condition sentence injects nothing (the screen tool answers it)');
  if (!rsi?.matched || !rsi.rows.length || !rsi.rows.every((row) => row.rsi <= 30)) fail(`screener-query: RSI ceiling filters rows: ${JSON.stringify(rsi?.criteria)}`);
  const recent = sq.extractRecentRecommendationTickers([{ content: 'TAX와 TBX, NOPE를 봤어' }], { rows });
  if (recent.join(",") !== "TAX,TBX") fail(`screener-query: recent tickers are the known symbols in the conversation: ${recent}`);
  const ctx = sq.buildScreenerAiContext('종목 추천해줘', [{ content: 'TAX, TBX' }], { rows });
  if (ctx.result?.mode !== 'diversified-recommendation' || !(ctx.result.recentSuppressed >= 1) || !ctx.prompt) fail(`screener-query: a broad ask diversifies and suppresses recent picks: ${JSON.stringify({ mode: ctx.result?.mode, suppressed: ctx.result?.recentSuppressed })}`);
  if (sq.buildScreenerAiContext('오늘 기분 어때', [], { rows }).prompt !== '') fail('screener-query: no match gives an empty prompt');
}
{
  // Legacy unification follow-up: a live-quote tick re-derives only the rows whose quote changed.
  const { createScreenerProvider } = await load('src/data/providers/screener.js');
  const artifact = { asOf: '2026-10-16T21:00:00Z', factorObservedAt: '2026-10-16T20:00:00Z', data: { AAA: { ret3m: 4, rsi: 50, observedAt: '2026-10-16T20:00:00Z' }, BBB: { ret3m: 2, rsi: 40, observedAt: '2026-10-16T20:00:00Z' } } };
  const httpClient = { requestJson: async (url) => url.includes('screener.json') ? { ok: true, data: artifact } : { ok: false, error: 'HTTP_404' } };
  let nowMs = Date.parse('2026-10-17T06:00:00Z');
  let live = {};
  const provider = createScreenerProvider({ httpClient, readLiveData: () => live, clock: { now: () => nowMs, iso: () => new Date(nowMs).toISOString() }, yieldImpl: async () => {} });
  const bySym = (read) => Object.fromEntries(read.rows.map((row) => [row.sym, row]));
  const base = bySym(await provider.readCurrent());
  live = { AAA: { price: 101, currency: 'USD', marketCap: 2e10 } };
  const tick = bySym(await provider.readCurrent({ refresh: false, quotesOnly: true }));
  if (tick.BBB !== base.BBB || tick.AAA === base.AAA || tick.AAA.nativeMarketCap?.value !== 2e10) fail('quote tick: an unchanged quote reuses its row and a changed quote re-derives it');
  const plain = bySym(await provider.readCurrent({ refresh: false }));
  if (plain.BBB === tick.BBB) fail('quote tick: a read that is not quotes-only re-derives every row');
  nowMs += 6 * 60 * 1000;
  const late = bySym(await provider.readCurrent({ refresh: false, quotesOnly: true }));
  if (late.BBB === plain.BBB) fail('quote tick: rows re-derive once the reuse window has passed');
}
{
  // Legacy unification: one checked screener-breadth read replaces the projected breadth globals.
  const { readScreenerBreadth } = await load('src/domain/market/breadth/screener-breadth.js');
  const now = Date.parse('2026-10-17T06:00:00Z');
  const seg = (extra) => ({ above5: 40, above20: 35, above50: 36, above200: 52, advanceRatio: 0.6, coveragePct: 97, eligible: 700, advances: 400, declines: 300, observedAt: '2026-10-16T20:00:00Z', ...extra });
  const read = readScreenerBreadth({ schemaVersion: '1.0', source: 'fixture', segments: { us: seg({}), kr: seg({ eligible: 150, unchanged: 5 }) } }, now);
  if (read.state.status !== 'verified_current' || read.us.sma50 !== 36 || read.us.ts !== Date.parse('2026-10-16T20:00:00Z') || read.kr?.unchanged !== 5) fail(`screener breadth: a covered current observation reads for both markets: ${JSON.stringify(read)}`);
  const krThin = readScreenerBreadth({ schemaVersion: '1.0', source: 'fixture', segments: { us: seg({}), kr: seg({ eligible: 90 }) } }, now);
  if (!krThin.us || krThin.kr !== null) fail('screener breadth: a thin KR segment is held while US stays');
  const wrongSchema = readScreenerBreadth({ schemaVersion: '2.0', source: 'fixture', segments: { us: seg({}), kr: seg({}) } }, now);
  if (wrongSchema.us !== null || wrongSchema.kr !== null || wrongSchema.state.checks.schema !== false) fail('screener breadth: an unknown schema blocks both markets');
}
{
  // Legacy unification: per-screen completeness reads the screener artifact's state from the native slice.
  const { screenerLoadState, producerState } = await load('src/data/page-completeness.js');
  const cases = {
    pending: screenerLoadState({ status: 'unavailable', revision: null, updatedAt: null, metadata: {} }).status,
    failed: screenerLoadState({ status: 'unavailable', updatedAt: '2026-10-17T00:00:00Z', metadata: { detail: 'HTTP 503' } }),
    ready: screenerLoadState({ status: 'current', metadata: { backtest: true } }).status,
    noBacktest: screenerLoadState({ status: 'current', metadata: {} }).status,
    staleUniverse: screenerLoadState({ status: 'current', metadata: { backtest: true, universeFreshnessStatus: 'stale' } }).status
  };
  if (JSON.stringify(cases) !== JSON.stringify({ pending: 'loading', failed: { status: 'unavailable', detail: 'HTTP 503' }, ready: 'ready', noBacktest: 'partial', staleUniverse: 'partial' })) fail(`page completeness: screener load states: ${JSON.stringify(cases)}`);
  const meta = { generatedAt: '2026-10-17T00:00:00Z' };
  const schedule = { screenerArtifact: { _status: 'loaded', _lastOk: Date.parse('2026-10-16T00:00:00Z') } };
  const artifact = producerState('screenerArtifact', { meta, refreshSchedule: schedule, screener: { status: 'unavailable', updatedAt: meta.generatedAt, metadata: { detail: 'HTTP 503' } }, now: Date.parse(meta.generatedAt) });
  if (artifact.status !== 'unavailable' || artifact.failureReason !== 'HTTP 503' || artifact.attemptedAt !== '2026-10-17T00:00:00.000Z') fail(`page completeness: the slice state overrides the schedule for the screener artifact: ${JSON.stringify(artifact)}`);
  // v59.45 (P28-COMPLETENESS-01): breadth has no measured coverage and takes the screener's own time, not data.json's.
  const breadth = producerState('breadth', { meta, screener: { status: 'current', updatedAt: '2026-10-16T21:00:00Z', metadata: { backtest: true } } });
  if (breadth.status !== 'loaded' || breadth.coverage !== null || breadth.lastSuccessfulAt !== '2026-10-16T21:00:00Z') fail(`page completeness: a ready screener loads breadth: ${JSON.stringify(breadth)}`);
}
{
  // Legacy unification: the data.json loader's fetch and market-cycle gate.
  const { assessServerCycle, fetchServerData } = await load('src/data/server-data.js');
  const now = Date.parse('2026-10-17T12:00:00Z');
  const base = { generatedAt: '2026-10-17T11:00:00Z', cycleStatus: 'PUBLISHED', marketSnapshotPublished: true };
  const legacyCoverage = assessServerCycle({ ...base, marketSnapshotCoverage: { required: 16, observed: 16 } }, now);
  if (!legacyCoverage.eligible || legacyCoverage.coverage.tier0Required !== 16 || legacyCoverage.ageMin !== 60) fail(`server data: the older {required, observed} coverage form still publishes: ${JSON.stringify(legacyCoverage)}`);
  const reasons = [
    assessServerCycle({ ...base, marketSnapshotCoverage: { tier0Required: 16, tier0Observed: 16 }, failedSymbols: ['SPY'] }, now).staleReason,
    assessServerCycle({ ...base, generatedAt: null, marketSnapshotCoverage: { tier0Required: 16, tier0Observed: 16 } }, now).staleReason,
    assessServerCycle({ ...base, generatedAt: '2026-10-16T23:00:00Z', marketSnapshotCoverage: { tier0Required: 16, tier0Observed: 16 } }, now).staleReason
  ];
  if (JSON.stringify(reasons) !== JSON.stringify(['market-cycle-not-published', 'generatedAt-missing-or-invalid', 'market-cycle-freshness-sla-exceeded'])) fail(`server data: stale reasons: ${JSON.stringify(reasons)}`);
  const failed = await fetchServerData({ fetch: async () => ({ ok: false, status: 503 }), now: () => now });
  const invalid = await fetchServerData({ fetch: async () => ({ ok: true, json: async () => ({}) }), now: () => now });
  const brokenReconciliation = await fetchServerData({ fetch: async (url) => (String(url).includes('data.json') ? { ok: true, json: async () => ({ meta: {} }) } : { ok: false, status: 404 }), now: () => now });
  if (failed.reason !== 'data.json HTTP 503' || invalid.reason !== 'invalid data.json payload' || brokenReconciliation.reconciliation.status !== 'unavailable' || brokenReconciliation.reconciliation.detail !== 'HTTP 404') fail(`server data: fetch failures: ${JSON.stringify({ failed, invalid, rec: brokenReconciliation.reconciliation })}`);
}
{
  // Legacy unification: the server macro projection.
  const { applyServerMacro } = await load('src/data/server-macro.js');
  const snapshot = { _fieldTs: {}, _dgs10Delta5: 0.3 };
  const evidence = {};
  const macro = { unemployment: 4.2, dgs10: 4.1, dgs10Delta5: 0.1, _source_dgs10: 'us-treasury-official-primary', _asOf_dgs10: '2026-10-16', _deltaAsOf_dgs10: '2026-10-15', pce: 2.5, _bea: { status: 'ok', lastSuccessfulAt: 'b' } };
  const result = applyServerMacro({ data: { meta: { fredFetchOk: true, fredLastSuccessfulAt: 'f' }, macro }, snapshot, evidence });
  if (snapshot.usUnemploy !== 4.2 || '_dgs10Delta5' in snapshot || evidence.pce?.source !== 'bea-official-primary' || evidence.pce.fetchedAt !== 'b' || evidence.unemployment?.fetchedAt !== 'f' || result.fredApplied !== 1 || result.beaApplied !== 1 || result.applied !== 3) {
    fail(`server macro: unemployment mirror, misaligned Treasury delta and BEA source: ${JSON.stringify({ snapshot, evidence, result })}`);
  }
}

// ── v58.32 expertise review: curve dynamics, index earnings, chart RS line / timeframe conflict, total debt ──
{
  const { curveDynamics } = await load('src/domain/macro/rates-fx.js');
  const day = (i) => new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString().slice(0, 10);
  const curve = (twos, tens) => ({ series: { dgs2: { observations: twos.map((v, i) => [day(i), v]) }, dgs10: { observations: tens.map((v, i) => [day(i), v]) } } });
  const flat = (n, v) => Array.from({ length: n }, () => v);
  const ramp = (n, from, step) => Array.from({ length: n }, (_, i) => from + i * step);
  const kind = (twos, tens) => curveDynamics(curve(twos, tens))?.kind;
  if (kind(ramp(30, 4.5, -0.02), flat(30, 4.3)) !== 'bull-steepening') fail('curve: short end falling must read bull-steepening');
  if (kind(flat(30, 4), ramp(30, 4, 0.01)) !== 'bear-steepening') fail('curve: long end rising must read bear-steepening');
  if (kind(ramp(30, 4, 0.006), ramp(30, 4.3, -0.015)) !== 'twist-flattening') fail('curve: opposite legs must read as a twist');
  if (kind(flat(30, 4), ramp(30, 4.3, 0.002)) !== null) fail('curve: a sub-10bp move carries no direction');
  const spreadRun = (spreads) => curveDynamics(curve(flat(spreads.length, 4), spreads.map((v) => 4 + v)));
  const sustained = spreadRun([...flat(50, 0.2), ...flat(30, -0.3), ...flat(5, 0.1), ...flat(2, -0.01), ...flat(10, 0.2)]);
  if (!sustained.uninverted || sustained.inversion.start !== day(50) || sustained.inversion.end !== day(80)) fail(`curve: a sustained inversion before a brief dip must be found: ${JSON.stringify(sustained.inversion)}`);
  if (spreadRun([...flat(50, 0.2), ...flat(5, -0.1), ...flat(25, 0.1)]).uninverted) fail('curve: a five-session dip is not an inversion');
  if (spreadRun([...flat(50, 0.2), -0.1]).uninverted) fail('curve: a curve still inverted has not un-inverted');
  const truncated = spreadRun([...flat(5, -0.2), ...flat(30, 0.2)]);
  if (!truncated.uninverted || truncated.inversion.start !== null || !/이전부터/.test(truncated.uninversionReading)) fail('curve: a run that starts with the history has an unknown start');
  if (spreadRun([...flat(30, -0.2), ...flat(200, 0.2)]).uninverted) fail('curve: an inversion that ended long ago is not news');
  const withCut = curveDynamics(curve(flat(30, 4), flat(30, 4.3)), undefined, { date: day(30), short: 3.8, long: 4.3 });
  if (withCut.asOf !== day(30) || withCut.shortBp !== -20) fail(`v58.72: the official curve cut extends the FRED window to the curve's date: ${JSON.stringify({ asOf: withCut.asOf, shortBp: withCut.shortBp })}`);
  if (curveDynamics(curve(flat(30, 4), flat(30, 4.3)), undefined, { date: day(10), short: 3, long: 4 }).asOf !== day(29)) fail('v58.72: an older official cut does not replace the FRED tail');

  const { buildIndexEarnings } = await load('src/domain/market/indices/index-earnings.js');
  const weights = { asOf: '2026-10-15', rows: [['AAA', 'Energy', 50], ['GOOGL', 'Communication Services', 25], ['GOOG', 'Communication Services', 20], ['ZZZ', 'Energy', 5]] };
  const est = (eps, trailing, up, down) => ({ asOf: '2026-10-18T00:00:00Z', fwd: { eps, up4w: up, down4w: down }, trailing: { eps: trailing } });
  const consensus = { rows: { AAA: est(5, 4, 3, 1), GOOGL: est(10, 8, 4, 0), GOOG: est(10, 8, 4, 0) } };
  const rows = [{ sym: 'AAA', valuationPrice: 100, factorSessionDate: '2026-10-17' }, { sym: 'GOOGL', valuationPrice: 200, factorSessionDate: '2026-10-17' }, { sym: 'GOOG', valuationPrice: 200, factorSessionDate: '2026-10-17' }];
  const indexNow = Date.parse('2026-10-20T00:00:00Z');
  const index = buildIndexEarnings({ rows, weights, consensus, realYield10: 2, now: indexNow });
  if (!index.available || index.up !== 7 || index.down !== 1 || index.members !== 2) fail(`index earnings: a dual share class must count once: ${JSON.stringify(index)}`);
  if (Math.abs(index.earningsYield - 0.05) > 1e-9 || Math.abs(index.forwardPe - 20) > 1e-9 || Math.abs(index.erp - 3) > 1e-9) fail(`index earnings: weighted yield / P/E / ERP: ${index.earningsYield} ${index.forwardPe} ${index.erp}`);
  if (buildIndexEarnings({ rows, weights: { rows: [...weights.rows, ['BIG', 'Energy', 100]] }, consensus, realYield10: 2, now: indexNow }).breadth !== null) fail('index earnings: under 80% of index weight must withhold the index figure');
  // v58.63 (architecture audit F-DELTA-01): the stock card's age limits apply per member — an estimate older than 21 days
  // leaves the coverage and a close older than 10 days leaves the forward P/E, the same inputs consensusView refuses.
  const staleEstimates = buildIndexEarnings({ rows, weights, consensus, realYield10: 2, now: Date.parse('2026-11-20T00:00:00Z') });
  const staleCloses = buildIndexEarnings({ rows: rows.map((row) => ({ ...row, factorSessionDate: '2020-01-02' })), weights, consensus, realYield10: 2, now: indexNow });
  if (staleEstimates.available !== false || staleCloses.forwardPe != null || staleCloses.breadth == null) fail(`v58.63 F-DELTA-01 index earnings must drop expired estimates and closes: ${JSON.stringify({ staleEstimates, pe: staleCloses.forwardPe, breadth: staleCloses.breadth })}`);
  // The revision-breadth gauge caption ("label, +25%") names the measure and window beside the bare percent.
  const { breadthGauge } = await load('src/ui/components/index-earnings.js');
  const breadthLabel = breadthGauge(0.25).label;
  if (!/4주/.test(breadthLabel) || !/수정 건수/.test(breadthLabel)) fail(`v60.30 the revision-breadth gauge must name its window and that it counts revisions: ${breadthLabel}`);
  // The opening's earnings line: the index's price side (a diagnosed fall or not) beside the revision tilt.
  {
    const { earningsReadOf } = await load('src/domain/market/story/earnings-read.js');
    const { revisionTiltOf, REVISION_TILT } = await load('src/domain/market/indices/index-earnings.js');
    const { claim: makeClaim, say: sayIt } = await load('src/domain/shared/claim.js');
    if (revisionTiltOf(REVISION_TILT) !== 'up' || revisionTiltOf(-REVISION_TILT) !== 'down' || revisionTiltOf(0.05) !== 'even' || revisionTiltOf(null) !== null) fail('v60.57 earnings-read: the tilt classes share one line with the 매크로 headline');
    const spx = { claims: { fall: makeClaim({ subject: 'spx', measure: 'fall', asOf: '2026-11-24', figures: [{ value: -7.9, unit: 'pct', basis: 'fall', label: 'S&P 500' }] }) } };
    const fallSaid = (row) => sayIt('고점(10/6) 대비 {fall}', { fall: row.claims.fall });
    const model = (up, down, more = {}) => ({ available: true, asOf: '2026-11-25', up, down, breadth: (up - down) / (up + down), forwardPe: 17.63,
      sectors: [{ sector: 'Information Technology', up: 787, down: 209 }], ...more });
    const read = (earnings, state) => earningsReadOf({ earnings, spx, diagnosis: state ? { state } : null, fallSaid });
    const fallUp = read(model(2930, 1739), 'unwind');
    const expected = 'S&P 500 고점(10/6) 대비 -7.9%, 최근 4주 이익 전망 수정은 상향 2,930건·하향 1,739건(기술 상향 787건·하향 209건), 선행 PER 17.6배. 이익 전망이 꺾여서 내린 하락이 아니라, 같은 이익에 매기는 값이 내려간 하락입니다. 수정이 하향 우세로 돌면 하락의 성격이 달라집니다.';
    if (fallUp?.word !== '이익 전망 상향 우세' || fallUp.said.text !== expected) fail(`v60.57 earnings-read: a fall with estimates rising is a fall of the multiple: ${fallUp?.said.text}`);
    if (!fallUp.said.claims.some((item) => item.measure === 'revisionsUp4w' && item.figures[0].value === 2930)) fail('v60.57 earnings-read: the revision counts are claims');
    if (!/함께 내려가는 중/.test(read(model(100, 300), 'unwind').said.text)) fail('v60.57 earnings-read: a fall with estimates cut says both fell');
    if (!/이익에서 찾기는 어렵습니다/.test(read(model(100, 105), 'hold').said.text)) fail('v60.57 earnings-read: an even tilt in a fall');
    if (!/주가를 받치는 쪽/.test(read(model(300, 100), 'none').said.text) || read(model(300, 100), 'none').side !== 'hold') fail('v60.57 earnings-read: no diagnosed fall is the hold side');
    if (!/값 부담이 커지는 쪽/.test(read(model(100, 300), null).said.text)) fail('v60.57 earnings-read: price holding while estimates fall');
    if (/선행 PER|기술/.test(read(model(300, 100, { forwardPe: null, sectors: [] }), 'unwind').said.text)) fail('v60.57 earnings-read: a withheld multiple and a thin sector are left out');
    if (read(model(300, 100, { breadth: null }), 'unwind') !== null || read({ available: false }, 'unwind') !== null || earningsReadOf({ earnings: model(3, 1), spx: {}, fallSaid }) !== null) fail('v60.57 earnings-read: no breadth, no model or no fall claim gives no line');
  }

  const { analyzeChart, chartReading } = await load('src/domain/technical/chart-analysis.js');
  const bars = []; const bench = []; let price = 100; let index2 = 100;
  for (let i = 0; i < 300; i += 1) {
    const date = day(i);
    price *= i < 280 ? 1.002 : 0.995; // price peaks at bar 279, then slips below its high
    index2 *= i < 280 ? 1.002 : 0.99; // the index falls faster, so the RS line keeps making highs
    bars.push({ time: date, open: price, high: price * 1.01, low: price * 0.99, close: price, volume: 1e6 });
    bench.push({ date, value: index2 });
  }
  const chart = analyzeChart(bars, { benchmark: bench });
  if (!chart.rsAtHigh || !chart.rsLeadsPrice || !chartReading(chart).why.includes('상대강도선')) fail(`chart: an RS line at its high while price is under its high must read as leading: ${chart.rsFromHigh} ${chart.fromHigh}`);
  const conflict = chartReading({ ...chart, state: 'breakout', timeframeConflict: true, weinstein: { ...chart.weinstein, stage: 4 } });
  if (!/상위 시간대/.test(conflict.headline)) fail('chart: a breakout against a weekly downtrend must say so');
  // The benchmark a session behind the stock: RS ends on the last common close and names it, never yesterday's index vs today's stock.
  const flatBars = Array.from({ length: 200 }, (_, i) => ({ time: day(i), open: 100, high: 101, low: 99, close: i === 199 ? 110 : 100, volume: 1e6 }));
  const lagBench = flatBars.slice(0, 199).map((bar) => ({ date: bar.time, value: 100 }));
  const lagChart = analyzeChart(flatBars, { benchmark: lagBench });
  const lagRow = lagChart.evidence.find(([label]) => /대비 6개월/.test(label))?.[1] || '';
  if (Math.abs(lagChart.rs) > 1e-9 || lagChart.rsAsOf !== day(198) || lagChart.rsLine.at(-1) != null || !lagRow.includes(`${Number(day(198).slice(5, 7))}/${Number(day(198).slice(8))} 지수 종가까지`)) fail(`v60.52 chart RS with the benchmark a session behind must end on the common close: ${lagChart.rs} ${lagChart.rsAsOf} ${lagRow}`);
  const fullChart = analyzeChart(flatBars, { benchmark: [...lagBench, { date: day(199), value: 120 }] });
  if (Math.abs(fullChart.rs + 10) > 1e-9 || fullChart.rsAsOf !== day(199) || /지수 종가까지/.test(chartReading(fullChart).why)) fail(`v60.52 chart RS on a shared last close reads both ends on that date: ${fullChart.rs} ${fullChart.rsAsOf}`);
  if (analyzeChart(flatBars, { benchmark: flatBars.slice(0, 60).map((bar) => ({ date: bar.time, value: 100 })) }).rs !== null) fail('v60.52 chart RS with no common close inside the 6-month window is empty');
  if (lagChart.templateChecks.at(-1)[1] !== null || fullChart.templateChecks.at(-1)[1] === null) fail(`v60.66 the chart's template RS check is unknown while the benchmark is a session behind, as the screener's is: ${lagChart.templateChecks.at(-1)} ${fullChart.templateChecks.at(-1)}`);
}

// ── v58.XX expertise review: past outcomes of the chart's own signals on the stock's history ──
{
  const { signalHistory, SIGNAL_MIN_COUNT } = await load('src/domain/technical/signal-history.js');
  const closes = Array.from({ length: 200 }, (_, i) => 100 + i);
  const rsLine = closes.map((close) => close / 100);
  const events = [10, 12, 40, 70, 100, 130].map((index) => ({ kind: 'power-gap', index })).concat([{ kind: 'squeeze', index: 5 }]);
  const read = signalHistory({ events, closes, rsLine });
  const gap = read.kinds['power-gap'];
  if (gap.count !== SIGNAL_MIN_COUNT || !(gap.medianPct > 0) || gap.upShare !== 1 || gap.beatShare !== 1) fail(`signal history: overlapping occurrences count once and the forward move is read: ${JSON.stringify(gap)}`);
  if (read.kinds.squeeze.count !== 1 || read.kinds.squeeze.medianPct !== null) fail('signal history: below the minimum count no figure is printed');
}

// ── v58.XX expertise review (macro audit §6-2): backtest weights drift in the base currency; a running month is left out ──
{
  const { buildPortfolioBacktestLab } = await load('src/domain/portfolio/backtest.js');
  const keys = Array.from({ length: 15 }, (_, i) => `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`);
  const series = (values) => ({ timestamps: keys.map((k) => `${k}-28T00:00:00Z`), adjustedCloses: values, backtestEligible: true, backtestPriceBasis: 'adjusted-close' });
  // 120,000 won is $100 at the start month's 1,200 — start weights convert at the start-month rate — so the book starts 50/50.
  const krw = keys.map((_, i) => (i >= 2 ? 240000 : 120000)); // flat, then +100% in the second month
  const map = { AAA: series(krw), BBB: series(keys.map(() => 100)), SPY: series(keys.map(() => 100)) };
  const fx = { timestamps: keys.map((k) => `${k}-28T00:00:00Z`), closes: keys.map((_, i) => (i >= 1 ? 1320 : 1200)) };
  const positions = [{ ticker: 'AAA', qty: 1, cost: 120000, currency: 'KRW', costCurrency: 'KRW' }, { ticker: 'BBB', qty: 1, cost: 100, currency: 'USD', costCurrency: 'USD' }];
  const opts = { baseCurrency: 'USD', rebalanceType: 'none', fxLegs: [{ from: 'KRW', to: 'USD', rate: 1 / 1350, observedAt: '2026-09-24T00:00:00Z', source: 'test-leg' }], fxSeries: { usdkrw: fx } };
  const run = buildPortfolioBacktestLab(map, positions, { ...opts, asOfMs: Date.parse('2026-09-25T00:00:00Z') });
  const [m1, m2] = run.baseCurrencyReturns?.months || [];
  const w = 0.5 * (1200 / 1320) / (0.5 * (1200 / 1320) + 0.5);
  if (Math.abs(m1?.return - 0.5 * (1200 / 1320 - 1)) > 1e-9 || Math.abs(m2?.return - w) > 1e-9) fail(`backtest: the base-currency month after a won move must weight the KRW holding by its base value (${w}), got ${JSON.stringify([m1, m2])}`);
  const partial = buildPortfolioBacktestLab(map, positions, { ...opts, fxLegs: [{ ...opts.fxLegs[0], observedAt: '2025-03-14T00:00:00Z' }], asOfMs: Date.parse('2025-03-15T00:00:00Z') });
  if (partial.settings?.partialMonthExcluded !== '2025-03' || (partial.baseCurrencyReturns?.months || []).some((row) => row.month === '2025-03')) fail(`backtest: the month containing asOf is still running and must be left out, got ${partial.settings?.partialMonthExcluded}`);
}

// ── v58.XX expertise review (macro audit §6-2/§5-2): unknown exchange suffixes are not dollars; open-market rows are not closes ──
{
  const { listingCurrency, listingRegion } = await load('src/domain/portfolio/fx.js');
  if (listingCurrency('VOD.L') !== null || listingCurrency('SHOP.TO') !== null || listingRegion('VOD.L') === '미국 상장') fail('fx: an unknown exchange suffix must stay unknown, not USD');
  if (listingCurrency('BRK.B') !== 'USD' || listingCurrency('AAPL') !== 'USD' || listingCurrency('005930.KS') !== 'KRW') fail('fx: share classes and known listings keep their currency');
  const { MARKET_ANALYSIS_CLOSED_SESSIONS } = await import(new URL('./lib/market-analysis-validate.mjs', import.meta.url));
  if (MARKET_ANALYSIS_CLOSED_SESSIONS.includes('REGULAR') || !MARKET_ANALYSIS_CLOSED_SESSIONS.includes('PREVIOUS_CLOSE_EXPECTED')) fail('market analysis: an open-market (REGULAR) row is not a completed close; a previous-close row is');
}

// ── v58.55 개편 v2 (3g) 채권 완충: exact-ticker bond map, bond share (0% is a reading), stock–bond weekly correlation ──
{
  const { bondCushion, assetClassOf } = await load('src/domain/portfolio/asset-class.js');
  const { bondCushionCard } = await load('src/ui/components/portfolio-read.js');
  if (assetClassOf('tlt')?.kind !== 'treasury' || assetClassOf('HYG')?.kind !== 'high-yield') fail('bond map: exact tickers classify');
  if (assetClassOf('TLTW') || assetClassOf('NVDA') || assetClassOf('148070')) fail('bond map: no prefix, name or unlisted-code guessing');
  const none = bondCushion({ rows: [{ symbol: 'NVDA', value: 600 }, { symbol: 'AAPL', value: 400 }] });
  if (!none.available || none.bondPct !== 0 || !/^0%$/.test(bondCushionCard(none).value)) fail('bond cushion: an all-stock book reads 채권 비중 0%');
  if (bondCushion({ rows: [] }).available) fail('bond cushion: no holdings renders nothing');
  const day = (i) => new Date(Date.UTC(2025, 0, 1) + i * 86400000).toISOString().slice(0, 10);
  const historyMap = { NVDA: {}, TLT: {}, HYG: {} }; const commonDates = [];
  let s = 100; let b = 100; let h = 100;
  for (let i = 0; i < 260; i += 1) { const m = Math.sin(i / 4) * 0.01; s *= 1 + m; b *= 1 - 0.5 * m; h *= 1 + 0.3 * m; historyMap.NVDA[day(i)] = s; historyMap.TLT[day(i)] = b; historyMap.HYG[day(i)] = h; commonDates.push(day(i)); }
  const book = bondCushion({ rows: [{ symbol: 'NVDA', value: 800 }, { symbol: 'TLT', value: 150 }, { symbol: 'HYG', value: 50 }], stressInput: { historyMap, commonDates } });
  if (Math.abs(book.bondPct - 20) > 1e-9 || Math.abs(book.governmentPct - 15) > 1e-9 || Math.abs(book.highYieldPct - 5) > 1e-9) fail(`bond cushion: shares ${JSON.stringify(book)}`);
  if (!book.correlation.available || !(book.correlation.r < 0) || book.correlation.weeks < 30 || !(book.correlation.downBondMean > 0)) fail(`bond cushion: an opposite-moving treasury reads a negative correlation ${JSON.stringify(book.correlation)}`);
  const card = bondCushionCard(book);
  if (card.tone !== 'favorable' || !/하이일드 회사채 5%/.test(card.text) || !/함께 내릴 수 있습니다/.test(card.text)) fail(`bond cushion card: ${JSON.stringify(card)}`);
  const short = bondCushion({ rows: [{ symbol: 'NVDA', value: 800 }, { symbol: 'TLT', value: 200 }], stressInput: { historyMap, commonDates: commonDates.slice(-60) } });
  if (short.correlation.available || short.correlation.reason !== 'weeks-insufficient') fail('bond cushion: fewer than 30 weeks prints no correlation');
  // A KRW book of a Korean stock + TLT reads TLT in won (USD/KRW on the same dates); a flat-dollar TLT whose
  // won value follows a USD/KRW that moves with the stock correlates positively, not 0/undefined.
  const krMap = { '005930.KS': {}, TLT: {} }; const fxHist = [];
  let k = 100; let fx = 1300;
  for (let i = 0; i < 260; i += 1) { const m = Math.sin(i / 4) * 0.01; k *= 1 + m; fx *= 1 + 0.5 * m; krMap['005930.KS'][day(i)] = k; krMap.TLT[day(i)] = 90 + (i % 2) * 1e-6; fxHist.push({ date: day(i), usdkrw: fx }); }
  const krRows = [{ symbol: '005930.KS', value: 700 }, { symbol: 'TLT', value: 300 }];
  const won = bondCushion({ rows: krRows, stressInput: { historyMap: krMap, commonDates }, baseCurrency: 'KRW', history: fxHist });
  if (!won.correlation.available || won.correlation.translatedTo !== 'KRW' || !(won.correlation.r > 0.9)) fail(`bond cushion: KRW base translates the dollar ETF ${JSON.stringify(won.correlation)}`);
  if (bondCushion({ rows: krRows, stressInput: { historyMap: krMap, commonDates } }).correlation.reason !== 'currency-mixed') fail('bond cushion: mixed listing currencies without a base are not correlated');
  if (bondCushion({ rows: krRows, stressInput: { historyMap: krMap, commonDates }, baseCurrency: 'KRW', history: [] }).correlation.reason !== 'fx-missing') fail('bond cushion: no USD/KRW record, no correlation');
  if (!/원화 환산/.test(bondCushionCard(won).text)) fail('bond cushion card: the translation is named');
}

// ── v58.80 ETF look-through: S&P 500 trackers expanded with the published weights and merged with direct holdings ──
{
  const { lookThrough, lookThroughSentence } = await load('src/domain/portfolio/look-through.js');
  const { portfolioLens } = await load('src/ui/components/portfolio-read.js');
  const { assetClassOf } = await load('src/domain/portfolio/asset-class.js');
  const sp500 = { asOf: '2026-10-22', totalWeight: 50, rows: [
    { sym: 'NVDA', sector: 'Information Technology', weight: 10 }, { sym: 'AAPL', sector: 'Information Technology', weight: 10 },
    { sym: 'GOOGL', sector: 'Communication', weight: 5 }, { sym: 'GOOG', sector: 'Communication', weight: 5 },
    { sym: 'JPM', sector: 'Financials', weight: 10 }, { sym: 'BRK-B', sector: 'Financials', weight: 10 }] };
  const isBond = (symbol) => !!assetClassOf(symbol);
  // NVDA 300 direct + SPY 500 + VOO 300 (each 20% NVDA after the 50 → 100 rescale) + BRK.B 100 direct + TLT 200.
  const rows = [{ symbol: 'NVDA', value: 300, sector: 'Technology' }, { symbol: 'SPY', value: 500, sector: 'ETF' }, { symbol: 'VOO', value: 300, sector: 'ETF' },
    { symbol: 'BRK.B', value: 100, sector: 'Financial Services' }, { symbol: 'TLT', value: 200, sector: 'ETF' }];
  const look = lookThrough({ rows, sp500, isBond, unpriced: ['IVV', 'QQQ'] });
  const bySym = Object.fromEntries((look.exposures || []).map((line) => [line.symbol, line]));
  // Stock part = 1200 (TLT out). NVDA = 300 + 160 = 460 → 38.3%; Alphabet = 160 as one line; BRK.B joins BRK-B.
  if (!look.available || Math.abs(bySym.NVDA?.total - 460) > 1e-9 || Math.abs(bySym.NVDA.directPct - 25) > 1e-9 || bySym.NVDA.etfs.join() !== 'SPY,VOO') fail(`look-through: NVDA direct + via trackers ${JSON.stringify(bySym.NVDA)}`);
  if (bySym.GOOG || Math.abs(bySym.GOOGL?.total - 160) > 1e-9 || Math.abs(bySym['BRK-B']?.direct - 100) > 1e-9 || bySym['BRK.B']) fail('look-through: share classes and dotted tickers merge into one line');
  if (bySym.TLT || look.exposures[0].symbol !== 'NVDA' || look.overlap[0]?.symbol !== 'NVDA' || look.unpriced.join() !== 'IVV') fail('look-through: bonds stay out of the stock part, overlap leads with the largest tracker part, only trackers are named unpriced');
  const tech = look.sectors.find((item) => item.key === 'Technology');
  if (look.sectors[0].key !== 'Technology' || Math.abs(tech.pct - (460 + 160) / 1200 * 100) > 1e-9) fail(`look-through: GICS sectors fold into the screener keys ${JSON.stringify(look.sectors)}`);
  // Effective N counts TLT as one line over the whole 1400, as the holdings-only figure does.
  const expectN = 1 / [460, 160, 160, 260, 160, 200].reduce((sum, v) => sum + (v / 1400) ** 2, 0);
  if (Math.abs(look.effectiveN - expectN) > 1e-9) fail(`look-through: effective N over expanded lines ${look.effectiveN} vs ${expectN}`);
  const text = lookThroughSentence(look);
  if (!/^NVDA는 직접 25\.0%에 SPY·VOO를 통해 13\.3%가 더해져 주식 부분의 38\.3%입니다\./.test(text) || !/IVV는 가격이 없어 펼치지 않았습니다/.test(text)) fail(`look-through sentence: ${text}`);
  if (lookThrough({ rows: [{ symbol: 'NVDA', value: 1 }, { symbol: 'QQQ', value: 1 }], sp500, isBond }).available || lookThrough({ rows, sp500: null, isBond }).available) fail('look-through: no priced S&P 500 tracker or no weights renders nothing');
  if (!/겹치지 않습니다/.test(lookThroughSentence(lookThrough({ rows: [{ symbol: 'SPY', value: 100 }], sp500, isBond })))) fail('look-through sentence: a tracker alone names no overlap');
  const lens = portfolioLens({ surface: { rows: [...rows, { symbol: 'IVV', value: null, sector: 'ETF' }] }, sp500, sectorLabel: (name) => name });
  if (!lens.lookThrough || lens.topSector?.name !== 'Technology' || Math.abs(lens.effectiveN - 1 / [300, 500, 300, 100, 200].reduce((sum, v) => sum + (v / 1400) ** 2, 0)) > 1e-9 || lens.lookThrough.unpriced.join() !== 'IVV')
    fail('portfolioLens: trackers held → the look-through drives the sector card while the holdings-only effective N stays beside it');
  if (portfolioLens({ surface: { rows: [{ symbol: 'NVDA', value: 1, sector: 'Technology' }] }, sp500 }).lookThrough !== null) fail('portfolioLens: no tracker held → no look-through');
}

// ── v58.XX expertise review: portfolio stress sensitivities from the book's own weekly returns ──
{
  const { estimateBookSensitivities, scenarioImpact, krwTranslationPct, regressOne } = await load('src/domain/portfolio/stress-sensitivity.js');
  if (regressOne([1, 2], [2, 4]) !== null) fail('stress: fewer than the minimum weeks is no slope');
  const day = (i) => new Date(Date.UTC(2025, 0, 1) + i * 86400000).toISOString().slice(0, 10);
  const history = []; const book = {}; let spx = 100; let tnx = 4; let px = 100;
  for (let i = 0; i < 400; i += 1) {
    const move = Math.sin(i / 9) * 0.004;
    spx *= 1 + move; tnx += -move * 2; px *= 1 + 1.5 * move;
    history.push({ date: day(i), spx, tnx, wti: 70 + Math.cos(i), usdkrw: 1300 + Math.sin(i / 3) * 10, kospi: 2500 });
    book[day(i)] = px;
  }
  const est = estimateBookSensitivities({ historyMap: { AAA: book }, commonDates: Object.keys(book), weights: { AAA: 1 }, history });
  if (!est.available || Math.abs(est.fits.equity.beta - 1.5) > 0.15) fail(`stress: equity beta must be estimated from the book (got ${est.fits?.equity?.beta})`);
  const rate = scenarioImpact(est.fits.rate, 100);
  if (!(rate.mid < 0) || !rate.distinct) fail(`stress: a book that falls when yields rise must show a negative rate shock: ${JSON.stringify(rate)}`);
  if (estimateBookSensitivities({ historyMap: { AAA: book }, commonDates: Object.keys(book).slice(-60), weights: { AAA: 1 }, history }).available) fail('stress: under 30 weeks of history no sensitivity is printed');
  if (krwTranslationPct({ weights: { AAA: 0.5, '005930.KS': 0.5 }, baseCurrency: 'KRW', shockPct: 10 }) !== 5) fail('stress: a KRW book gains on USD holdings when the won weakens');
}

// ── v58.52: the trade journal — FIFO results, the reader's own statistics and rule mirrors ──
{
  const { normalizeTrade, normalizeJournal, realizeTrades, journalStats, journalReview, rulesMirror } = await load('src/domain/portfolio/trade-journal.js');
  if (normalizeTrade({ symbol: 'NVDA', date: '2026-10-01', side: 'buy', qty: 0, price: 100 }).error !== 'qty') fail('journal: a zero quantity is rejected');
  if (normalizeTrade({ symbol: '005930.KS', date: '2026-10-01', side: 'buy', qty: 1, price: 200000 }).currency !== 'KRW') fail('journal: a KRX listing trades in won');
  let n = 0;
  const t = (date, side, qty, price, extra = {}) => ({ id: `x${n += 1}`, symbol: 'AAA', date, side, qty, price, fee: 0, ...extra });
  const journal = normalizeJournal({ trades: [
    t('2026-01-02', 'buy', 10, 100, { reason: 'breakout', stop: 92 }), t('2026-01-05', 'buy', 10, 110, { reason: 'fomo', mood: 'fomo' }),
    t('2026-01-09', 'sell', 15, 120, { reason: 'target' }), t('2026-03-01', 'sell', 10, 90, { reason: 'stop' }),
    { id: 'y1', symbol: 'BBB', date: '2026-02-01', side: 'sell', qty: 5, price: 50 }
  ], rules: { maxPositionPct: 20, minCashPct: 10, stopLossPct: 8, maxPositions: 2 } });
  const { closed, open, unmatched } = realizeTrades(journal.trades);
  // FIFO: 10@100 and 5@110 close at 120; the other 5@110 closes at 90 with 5 still unmatched (sold more than recorded).
  if (closed.length !== 3 || Math.abs(closed[0].pnl - 200) > 1e-9 || Math.abs(closed[1].pnl - 50) > 1e-9 || Math.abs(closed[2].pnl - -100) > 1e-9 || open.length !== 0 || unmatched.length !== 2) fail(`journal: FIFO lots wrong ${JSON.stringify({ closed, open, unmatched })}`);
  const stats = journalStats(closed);
  if (stats.wins !== 2 || stats.losses !== 1 || Math.round(stats.winRate) !== 67 || stats.pnlByCurrency.USD !== 150 || !(stats.holdLossDays > stats.holdWinDays)) fail(`journal: stats wrong ${JSON.stringify(stats)}`);
  const review = journalReview(closed, journal.rules);
  if (!review.small || !review.notes.some((note) => note.id === 'hold-losers') || !review.notes.some((note) => note.id === 'stop-breach') || !review.notes.some((note) => note.id === 'sample')) fail(`journal: review must name the held losers, the stop breach and the small sample ${JSON.stringify(review.notes)}`);
  if (review.notes.some((note) => /사세요|파세요|매수하|매도하|추천/.test(note.text))) fail('journal: a review line never tells the reader to trade');
  const mirror = rulesMirror(journal.rules, { weights: [{ symbol: 'AAA', pct: 30 }, { symbol: 'BBB', pct: 5 }, { symbol: 'CCC', pct: 5 }], cashPct: 4, losses: [{ symbol: 'AAA', pnlPct: -12 }] });
  if (mirror.map((row) => `${row.id}:${row.ok}`).join(',') !== 'max-position:false,min-cash:false,max-positions:false,stop-loss:false') fail(`journal: the rule mirror compares the declared rules with the book ${JSON.stringify(mirror)}`);
}

// ── v58.52: the top pulse bar shows the 시장 상태 verdict, not the retired swing score ──
{
  const { regimePulse } = await load('src/domain/briefing/regime-pulse.js');
  const burden = regimePulse({ available: true, overall: '부담 우세', counts: { burden: 4, favorable: 0 }, asOf: '2026-10-19' });
  if (burden.value !== '부담 우세' || burden.label !== '부담 4, 양호 0, 10/19 종가' || burden.color !== 'var(--color-text-error)') fail(`pulse: the bar carries the regime verdict ${JSON.stringify(burden)}`);
  if (regimePulse(null).value !== '판정 보류' || regimePulse({ available: true, overall: '판정 보류' }).label !== '종가 기록 대기') fail('pulse: no verdict is held, never a number');
}

// ── v58.55 (개편 v2 3e/5e): Taylor-rule reference and the yield curve's "1개월 전" line ──
{
  const { taylorRule } = await load('src/domain/macro/taylor-rule.js');
  const months = (n, from, step) => Array.from({ length: n }, (_, i) => [new Date(Date.UTC(2025, i, 1)).toISOString().slice(0, 10), from * (1 + step) ** i]);
  const pce = months(20, 100, 0.0025); // ~3.04% a year
  const series = { corePceIndex: { observations: pce }, unemployment: { observations: [['2026-07-01', 4.3], ['2026-08-01', 4.4]] } };
  const macro = { fedTargetLower: 3.75, fedTargetUpper: 4 };
  const waiting = taylorRule({ macroHistory: { series }, macro });
  if (waiting.available || !waiting.missing.includes('naturalUnemployment') || !waiting.inflation || waiting.rule !== undefined) fail(`taylor: without CBO NROU the rule waits and never assumes u* ${JSON.stringify(waiting)}`);
  // NROU carries CBO projections; the quarter after the unemployment month must not be used.
  const nrou = { observations: [['2026-04-01', 4.2], ['2026-07-01', 4.2], ['2026-10-01', 9.9]] };
  const t = taylorRule({ macroHistory: { series: { ...series, naturalUnemployment: nrou } }, macro });
  const pi = (pce.at(-1)[1] / pce.at(-13)[1] - 1) * 100;
  const expected = 0.5 + pi + 0.5 * (pi - 2) + 0.5 * (-2 * (4.4 - 4.2));
  if (!t.available || t.natural.value !== 4.2 || Math.abs(t.rule - expected) > 1e-9 || Math.abs(t.diff - (3.875 - expected)) > 1e-9) fail(`taylor: rule = r* + π + 0.5(π-2) + 0.5·(-2·(u−u*)) ${JSON.stringify(t)}`);
  const one = taylorRule({ macroHistory: { series: { ...series, naturalUnemployment: nrou } }, macro, rStar: 1 });
  if (Math.abs(one.rule - t.rule - 0.5) > 1e-9 || one.range.lo !== t.range.lo || one.rStar !== 1 || taylorRule({ macroHistory: { series: { ...series, naturalUnemployment: nrou } }, macro, rStar: 3 }).rStar !== 0.5) fail('taylor: r* is one of the two offered assumptions and shifts the rule one for one');
  if (taylorRule({ macroHistory: { series: { ...series, naturalUnemployment: nrou } }, macro: {} }).diff !== null) fail('taylor: no target range, no comparison');
  if (t.stale || t.spreadMonths !== 1) fail(`taylor (v58.55 review): PCE and UNRATE 2026-08 with NROU 2026-07 are one month apart and current ${t.spreadMonths}`);
  const kept = taylorRule({ macroHistory: { series: { ...series, unemployment: { ...series.unemployment, stale: true }, naturalUnemployment: nrou } }, macro });
  if (!kept.stale || kept.staleSeries.join() !== 'unemployment') fail('taylor (v58.55 review): a series kept from an earlier run marks the reading stale');
  const apart = taylorRule({ macroHistory: { series: { ...series, naturalUnemployment: { observations: [['2025-10-01', 4.2]] } } }, macro });
  if (!apart.stale || apart.spreadMonths <= 3) fail('taylor (v58.55 review): inputs more than three months apart mark the reading stale');
  // v60.19 (Codex numbers audit): the target range is one observation — bounds dated differently give no midpoint
  // anywhere (library, policy axis, Taylor comparison, macro card); the same-date pair still reads.
  {
    const { fedTargetRange } = await load('src/domain/macro/fed-target-range.js');
    const { policyPricing } = await load('src/domain/macro/macro-read.js');
    const { liveCurrentObservations } = await load('src/ui/knowledge/current-observations.js');
    const split = { fedTargetLower: 3.5, fedTargetUpper: 4.5, _asOf_fedTargetLower: '2026-11-14', _asOf_fedTargetUpper: '2026-10-29', dgs2: 3.6 };
    const paired = { ...split, fedTargetLower: 3.75, fedTargetUpper: 4, _asOf_fedTargetUpper: '2026-11-14' };
    const ref = { observations: [{ id: 'fed-funds-midpoint-2025', label: '연준 정책금리', value: 3.875, observedAt: '2025-12-10' }] };
    const lib = (lowerAt, upperAt) => liveCurrentObservations(ref, { DATA_SNAPSHOT: { fedTargetLower: 3.5, fedTargetUpper: 4.5, _fieldTs: { macro_fedTargetLower: lowerAt, macro_fedTargetUpper: upperAt } } }).observations[0];
    const splitTaylor = taylorRule({ macroHistory: { series: { ...series, naturalUnemployment: nrou } }, macro: split });
    if (policyPricing(split).mid !== null || policyPricing(paired).mid !== 3.875 || splitTaylor.diff !== null
      || lib('2026-11-14', '2026-10-29').value !== 3.875 || lib('2026-11-14', '2026-10-29').live || lib('2026-11-14', '2026-11-14').value !== 4 || lib('2026-11-14', '2026-11-14').observedAt !== '2026-11-14'
      || fedTargetRange(4, 3.75) !== null || fedTargetRange(3.75, 4, '2026-10-29', '2026-10-29')?.mid !== 3.875
      || (await load('src/domain/macro/indicators.js')).buildMacroBoard({ macro: split }).groups?.flatMap((group) => group.items || []).find((item) => item.id === 'fedTarget')?.valueText !== '—'
      ) fail('v60.19 fed target range: both bounds from one observation date or no midpoint');
  }

  const { curveMonthAgo } = await load('src/domain/macro/rates-fx.js');
  const days = [];
  for (let ms = Date.UTC(2026, 7, 3); days.length < 45; ms += 86400000) { const d = new Date(ms); if (![0, 6].includes(d.getUTCDay())) days.push(d.toISOString().slice(0, 10)); }
  const asOf = days.at(-1);
  const hist = (offset) => ({ observations: days.slice(0, -1).map((date, i) => [date, 4 + offset + i * 0.001]) });
  const mh = { series: { dgs10: hist(0.5), dgs2: hist(0), t10y3m: hist(-3.6), dgs5: hist(0.2) } };
  const yields = [{ id: 'dgs3mo', label: '3개월', years: 0.25, value: 4.2 }, { id: 'dgs2', label: '2년', years: 2, value: 4.1 }, { id: 'dgs5', label: '5년', years: 5, value: 4.3 }, { id: 'dgs10', label: '10년', years: 10, value: 4.6 }, { id: 'dgs30', label: '30년', years: 30, value: 5 }];
  const prev = curveMonthAgo(mh, yields, asOf);
  if (!prev || prev.date >= asOf || prev.points.map((row) => row.id).join() !== 'dgs3mo,dgs2,dgs5,dgs10' || prev.pending.join() !== '30년') fail(`curve month-ago: one common earlier date, only tenors present on both dates ${JSON.stringify(prev)}`);
  if (Math.abs(prev.points[0].value - 4.1) > 0.006) fail('curve month-ago: the 3-month point is 10-year minus T10Y3M on that date');
  if (curveMonthAgo({ series: { dgs10: { observations: days.slice(-5, -1).map((date) => [date, 4]) } } }, yields, asOf) !== null) fail('curve month-ago: history shorter than 21 sessions draws no line');

  const { macroHistoryUrl, MACRO_HISTORY_SERIES } = await import('./producer/macro-history.mjs');
  const now = Date.UTC(2026, 9, 20, 12);
  if (!macroHistoryUrl(MACRO_HISTORY_SERIES.naturalUnemployment, 'k', now).includes('series_id=NROU') || !macroHistoryUrl(MACRO_HISTORY_SERIES.naturalUnemployment, 'k', now).endsWith('&observation_end=2026-10-20')) fail('producer: NROU stops at today so CBO projections are not the latest row');
  if (macroHistoryUrl(MACRO_HISTORY_SERIES.dgs5, 'k', now).includes('observation_end') || !(MACRO_HISTORY_SERIES.dgs30?.limit >= 45)) fail('producer: curve tenors keep a bounded window covering 21 sessions');
}

// ── v58.56: short/middle curve tenors on the official cut, and the SEP-dated r* default ──
{
  const { MACRO_HISTORY_SERIES } = await import('./producer/macro-history.mjs');
  for (const [field, id] of [['dgs1mo', 'DGS1MO'], ['dgs3mo', 'DGS3MO'], ['dgs6mo', 'DGS6MO'], ['dgs1', 'DGS1'], ['dgs3', 'DGS3'], ['dgs7', 'DGS7'], ['sepLongRunFedFunds', 'FEDTARMDLR']]) {
    if (MACRO_HISTORY_SERIES[field]?.id !== id) fail(`producer v58.56: ${field} is FRED ${id}`);
  }
  const { MACRO_LONG_SERIES, MACRO_CALENDAR_RELEASES } = await import('./producer/macro-history.mjs');
  const fredRequests = Object.keys(MACRO_HISTORY_SERIES).length + Object.keys(MACRO_LONG_SERIES).length + Object.keys(MACRO_CALENDAR_RELEASES).length;
  if (fredRequests > 100) fail(`producer v58.56: one run stays well under FRED's 120 requests/minute (${fredRequests})`);
  const { buildRatesFx, extraTenorPoints } = await load('src/domain/macro/rates-fx.js');
  const core = { dgs2: 4.1, dgs5: 4.2, dgs10: 4.5, dgs20: 4.9, dgs30: 4.8 };
  const macro = Object.fromEntries(Object.entries(core).flatMap(([k, v]) => [[k, v], [`_asOf_${k}`, '2026-10-20'], [`_source_${k}`, 'us-treasury-official-primary']]));
  macro._treasury = { observedAt: '2026-10-20', values: { ...core, dgs1mo: 4.3, dgs3mo: 4.25, dgs1: 4.0 }, series: [{ observedAt: '2026-10-20', values: { dgs3mo: 4.25 } }, { observedAt: '2026-10-17', values: { dgs3mo: 4.2 } }] };
  const mh = { series: { dgs6mo: { observations: [['2026-10-17', 4.15], ['2026-10-20', 4.18]] }, dgs7: { observations: [['2026-10-17', 4.3]] }, t10y3m: { observations: [['2026-10-20', 0.3]] } } };
  const curve = buildRatesFx({ macro, macroHistory: mh }).treasury;
  const ids = curve.yields.map((row) => row.id).join();
  if (ids !== 'dgs1mo,dgs3mo,dgs6mo,dgs1,dgs2,dgs5,dgs10,dgs20,dgs30') fail(`curve v58.56: tenors sorted by maturity from the official cut + same-date FRED, 7년 (no 10/20 value) left out ${ids}`);
  const three = curve.yields.find((row) => row.id === 'dgs3mo');
  if (three.value !== 4.25 || three.derived || Math.abs(three.day - 0.05) > 1e-9) fail(`curve v58.56: 3개월 is the feed's own value (not 10Y − T10Y3M) with its 1-day change ${JSON.stringify(three)}`);
  if (curve.yields.find((row) => row.id === 'dgs6mo')?.source !== 'fred' || curve.pendingTenors.join() !== '3년,7년') fail(`curve v58.56: FRED fills a tenor only on the cut's date; the rest are named as pending ${curve.pendingTenors}`);
  if (/10년–3개월 금리차를 빼서/.test(curve.fact)) fail('curve v58.56: no derivation sentence when the 3-month yield is observed');
  if (extraTenorPoints({ _treasury: { observedAt: '2026-10-17', values: { dgs1mo: 4 } } }, null, '2026-10-20').length) fail('curve v58.56: a feed row from another date is never used for today');
  const old = { ...macro, _treasury: null };
  const legacy = buildRatesFx({ macro: old, macroHistory: { series: { t10y3m: { observations: [['2026-10-20', 0.3]] } } } }).treasury;
  if (legacy.yields[0].id !== 'dgs3mo' || !legacy.yields[0].derived || legacy.yields[0].value !== 4.2) fail('curve v58.56: without DGS3MO the 3-month point is still 10Y − T10Y3M on the same date');

  const { taylorRule } = await load('src/domain/macro/taylor-rule.js');
  const pce = Array.from({ length: 20 }, (_, i) => [new Date(Date.UTC(2025, i, 1)).toISOString().slice(0, 10), 100 * 1.0025 ** i]);
  const series = { corePceIndex: { observations: pce }, unemployment: { observations: [['2026-08-01', 4.4]] }, naturalUnemployment: { observations: [['2026-07-01', 4.2]] } };
  const nowMs = Date.UTC(2026, 9, 21);
  const withSep = { series: { ...series, sepLongRunFedFunds: { observations: [['2026-06-17', 3.0], ['2026-09-16', 3.125]] } } };
  const def = taylorRule({ macroHistory: withSep, macro: { fedTargetLower: 3.75, fedTargetUpper: 4 }, nowMs });
  if (def.rStarSource !== 'sep' || def.rStar !== 1.125 || def.sep.date !== '2026-09-16' || def.sep.old || Math.abs(def.rule - def.sepRule) > 1e-12) fail(`taylor v58.56: default r* = latest SEP longer-run median − 2%, with its date ${JSON.stringify(def.sep)}`);
  const alt = taylorRule({ macroHistory: withSep, macro: {}, rStar: 0.5, nowMs });
  if (alt.rStarSource !== 'assumed' || alt.rStar !== 0.5 || Math.abs(def.rule - alt.rule - 0.625) > 1e-9) fail('taylor v58.56: 0.5%/1.0% stay as explicit alternatives');
  const none = taylorRule({ macroHistory: { series }, macro: {}, nowMs });
  if (none.rStarSource !== 'assumed' || none.rStar !== 0.5 || none.sep !== null) fail('taylor v58.56: without a collected SEP median the rule falls back to the 0.5% assumption and says so');
  if (!taylorRule({ macroHistory: withSep, macro: {}, nowMs: Date.UTC(2027, 2, 1) }).sep.old) fail('taylor v58.56: an SEP median older than one release cycle is marked old');
}

{
  // v58.74 (text audit): one sign style, one people unit, particles after slots, and the rendered-copy rules.
  const { signedText, peopleText } = await import(pathToFileURL(path.join(root, 'src/domain/shared/number.js')).href);
  const signs = [signedText(-0.04, 1, '%'), signedText(0, 2, '%p'), signedText(2.6, 1, '%'), signedText(-3.24, 1, '%'), signedText(null), signedText('x'), signedText(17.4, 0, 'bp')];
  if (JSON.stringify(signs) !== JSON.stringify(['0.0%', '0.00%p', '+2.6%', '-3.2%', '—', '—', '+17bp'])) fail(`v58.74 signedText wrong: ${JSON.stringify(signs)}`);
  const people = [peopleText(5), peopleText(51), peopleText(100), peopleText(-25, { sign: true }), peopleText(56, { sign: true }), peopleText(null)];
  if (JSON.stringify(people) !== JSON.stringify(['5천 명', '5.1만 명', '10만 명', '-2.5만 명', '+5.6만 명', '—'])) fail(`v58.74 peopleText wrong: ${JSON.stringify(people)}`);
  const { withSubjectParticle, withAndParticle, withDirectionParticle } = await import(pathToFileURL(path.join(root, 'src/domain/content/korean-particle.js')).href);
  const particles = [withSubjectParticle('시장 폭 부담'), withSubjectParticle('추세 양호'), withSubjectParticle('나스닥 100'), withAndParticle('PCE'), withAndParticle('나스닥 100'), withDirectionParticle("'유가 충격'"), withDirectionParticle('-70')];
  if (JSON.stringify(particles) !== JSON.stringify(['시장 폭 부담이', '추세 양호가', '나스닥 100이', 'PCE와', '나스닥 100과', "'유가 충격'으로", '-70으로'])) fail(`v58.74 particles wrong: ${JSON.stringify(particles)}`);
  const { lintLines } = await import(pathToFileURL(path.join(root, 'scripts/ci-rendered-copy-lint-check.mjs')).href);
  const hits = lintLines("대안 시나리오가 '유가 충격'(으)로 바뀌었습니다\n나스닥 100 10/23 -0.0%\n2년물 − 기준금리 0.82%p, 코스피 +0.3%", 'home').map((hit) => hit.rule);
  if (JSON.stringify(hits) !== JSON.stringify(['placeholder-particle', 'negative-zero'])) fail(`v58.74 copy lint rules wrong: ${JSON.stringify(hits)}`);
  if (lintLines('−50%를 메우려면 +100%', 'principles').length) fail('v58.74 copy lint: long-form arithmetic keeps the typographic minus');
  // v60.18 (failure class: a sign or direction on a change that rounds to zero): the live-data browser watchdog failed on
  // "원/달러 0.0%(원화 강세)" (11/10) and "중앙값 +0.0%" (11/13, 11/14); both came from a module's own `v >= 0 ? '+' : ''`
  // helper instead of signedText/directionOf, and only the rendered-copy lint on a day whose value rounded to zero saw
  // them. No module adds a hand-made sign prefix; the copies left in modules other work owns (counts below) only shrink.
  const SIGN_PREFIX = /(?:>=|>)\s?0\s?\?\s?['"`]\+['"`]\s?:\s?['"`]['"`]/g;
  const LEFT = {
    'src/ai/context/chat-macro-lines.js': 1, 'src/ai/context/portfolio-rows.js': 1, 'src/ai/context/stock-trend-line.js': 1,
    'src/domain/briefing/event-aftermath.js': 1, 'src/domain/briefing/event-briefs.js': 1, 'src/domain/briefing/macro-releases.js': 1, 'src/domain/briefing/market-read.js': 1,
    'src/domain/fundamental/quarterly-cashflow.js': 2, 'src/domain/macro/liquidity-growth.js': 1, 'src/domain/macro/macro-read.js': 1, 'src/domain/macro/release-zones.js': 1,
    'src/domain/market/regime/scenario-outlook.js': 1, 'src/domain/masters/holdings-format.js': 1,
    'src/domain/narrative/narrative-cards.js': 1, 'src/domain/scenarios/analogs.js': 1, 'src/ui/components/event-briefs.js': 2,
    'src/ui/panels/portfolio-trade-journal.js': 1,
  };
  const grown = [];
  const walk = (dir) => { for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) walk(rel);
    else if (rel.endsWith('.js')) { const count = (readFileSync(path.join(root, rel), 'utf8').match(SIGN_PREFIX) || []).length; if (count > (LEFT[rel] || 0)) grown.push(`${rel} ${count} (allowed ${LEFT[rel] || 0})`); }
  } };
  walk('src');
  if (grown.length) fail(`v60.18 a hand-made sign prefix prints "+0.0%" for a change that rounds to zero; use signedText/directionOf from src/domain/shared/number.js: ${grown.join('; ')}`);
  const { signedText: signedOf } = await import(pathToFileURL(path.join(root, 'src/domain/shared/number.js')).href);
  if ([signedOf(0.04, 1, '%'), signedOf(-0.04, 1, '%'), signedOf(0.4, 0, 'bp'), signedOf(-0.03, 1, '만')].join() !== '0.0%,0.0%,0bp,0.0만') fail('v60.18 signedText prints a change that rounds to zero unsigned');
}

{
  // 오늘 opens with the four index ETFs' last regular session — change from the previous close,
  // an open/closed flag from the trading period, and nothing drawn from an empty payload.
  const { sessionModel, INDEX_STRIP } = await load('src/ui/components/home-index-strip.js');
  if (INDEX_STRIP.map((row) => row.sym).join(',') !== 'SPY,QQQ,SOXX,IWM') fail('v59.70 index strip: SPY, QQQ, SOXX (one semiconductor gauge app-wide, the leadership proxy), IWM in that order');
  const start = 1792762200; // 2026-10-23 09:30 New York
  const payload = { timestamps: [start, start + 300, start + 600], opens: [100, 101, null], highs: [102, 103, 104], lows: [99, 100, 101], closes: [101, 102, 103],
    meta: { chartPreviousClose: 100, currentTradingPeriod: { regular: { start, end: start + 23400 } } } };
  const closed = sessionModel(payload, start + 30000);
  if (!closed || closed.bars.length !== 2 || closed.last !== 102 || Math.abs(closed.changePct - 2) > 1e-9 || closed.open || closed.min !== 99 || closed.max !== 103
    || closed.session.month !== 10 || closed.session.day !== 23 || closed.session.weekday !== 'Fri') fail(`v58.78 index strip session model wrong: ${JSON.stringify(closed && { n: closed.bars.length, last: closed.last, pct: closed.changePct, open: closed.open, s: closed.session })}`);
  if (!sessionModel(payload, start + 900).open) fail('v58.78 index strip: a session inside its regular period reads as open (and re-reads every five minutes)');
  if (sessionModel({ timestamps: [] }) !== null || sessionModel(null) !== null) fail('v58.78 index strip: an empty payload draws nothing');
  if (sessionModel({ ...payload, meta: {} }, start + 30000).change !== null) fail('v58.78 index strip: without a previous close the change stays empty, never guessed');
  // chart-scale: Yahoo sent the closed 11/18 SPY session with bars 14–77 null; each candle keeps its own time slot
  // (the 16:00 bar is slot 78 of 79) instead of its array position, and the gap is counted, never filled.
  const day = Array.from({ length: 79 }, (_, i) => start + i * 300);
  const gapped = (values) => values.map((value, i) => (i >= 14 && i <= 77 ? null : value));
  const flat = day.map(() => 100);
  const holes = sessionModel({ timestamps: day, opens: gapped(flat), highs: gapped(flat.map((v) => v + 1)), lows: gapped(flat.map((v) => v - 1)), closes: gapped(flat), meta: payload.meta }, start + 30000);
  if (!holes || holes.bars.length !== 15 || holes.bars[13].slot !== 13 || holes.bars[14].slot !== 78 || holes.slots !== 79 || holes.missing !== 64) fail(`v60.31 index strip: candles must keep their 5-minute time slot across null bars: ${JSON.stringify(holes && { n: holes.bars.length, slots: holes.slots, missing: holes.missing, tail: holes.bars.slice(-2).map((bar) => bar.slot) })}`);
}

{
  // A soft-card reset in soft-ui.css set every S&P 500 map tile to the same faint ink with !important, so the
  // return shades never showed and the biggest movers' dark labels vanished. No soft-ui rule may set a tile background.
  const softCss = readFileSync(path.join(root, 'src/ui/styles/soft-ui.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = softCss.split('}').map((chunk) => chunk.split('{')).filter((parts) => parts.length === 2)
    .map(([selector, body]) => ({ selectors: selector.split(',').map((item) => item.trim()), props: Object.fromEntries(body.split(';').map((decl) => decl.split(':')).filter((pair) => pair.length >= 2).map(([key, ...rest]) => [key.trim(), rest.join(':').trim()])) }));
  const painting = rules.filter((rule) => rule.selectors.some((item) => item === '.sector-map-tile' || item.endsWith(' .sector-map-tile')) && (rule.props.background || rule.props['background-color']));
  if (painting.length) fail(`P2061 soft-ui.css must not paint .sector-map-tile (it hides the return shades): ${painting.map((rule) => rule.selectors.join(',')).join(' | ').slice(0, 200)}`);
}

{
  // The theme ranking reads 1주·2주·1개월 — the 1주 tab ranks by the members' five-session
  // median, 2주 is the ten-session median, and 6개월 stays a valid key for the other readers.
  const { buildGroupStrength, STRENGTH_TABS, GROUP_WINDOWS } = await load('src/domain/themes/group-strength.js');
  {
    // v59.70 (theme-sector): the 테마 screen reads the previous session's rotation artifact (lagging), never two sessions back,
    // and the strict readers keep refusing it.
    const { selectProducedRotation } = await load('src/domain/themes/produced-rotation.js');
    const art = { schemaVersion: 'rotation-history.v1', modelVersion: 'rrg.v3', benchmark: 'SPY', timeframe: '1d', priceBasis: 'adjusted-close', decisionUse: false, allowedUseCeiling: 'reference', sourceKind: 'T3_PUBLIC_DELAYED', latestCompletedSession: '2026-11-02',
      items: { IGV: { status: 'CURRENT', sessionDate: '2026-11-02', rsRatio: 97.1, rsMomentum: 96.9, quadrant: 'Lagging', dailyPct: 0.5, weeklyPct: -1, alignedSessionCount: 60, observedAt: '2026-11-02T21:00:00.000Z', fetchedAt: '2026-11-02T23:00:00.000Z' } } };
    const oneLate = Date.parse('2026-11-04T00:58:00Z'), twoLate = Date.parse('2026-11-05T00:58:00Z');
    if (selectProducedRotation(art, 'IGV', oneLate) !== null) fail('v59.70 strict readers refuse a one-session-old rotation artifact');
    if (selectProducedRotation(art, 'IGV', oneLate, { lagSessions: 1 })?.lagging !== true) fail('v59.70 the 테마 screen reads a one-session-old artifact, flagged lagging');
    if (selectProducedRotation(art, 'IGV', twoLate, { lagSessions: 1 }) !== null) fail('v59.70 two sessions late is refused even with lagSessions 1');
    if (selectProducedRotation(art, 'IGV', Date.parse('2026-11-03T12:00:00Z'), { lagSessions: 1 })?.lagging !== false) fail('v59.70 a current artifact is not flagged lagging');
    // v59.70 (data audit R9, D4): one theme median for the five theme readers (finite values only, optional minimum count).
    const { median: themeMedian, themeMedians } = await load('src/domain/themes/theme-medians.js');
    if (themeMedian([3, null, 1, NaN, 2]) !== 2 || themeMedian([1, 2], { minCount: 3 }) !== null || themeMedians([{ a: 1 }, { a: 3 }], ['a']).a !== 2) fail('v59.70 themeMedians: finite values only, min count, per-field');
    // v60.73: the one median body (shared/number.js) — even and odd counts, null (never NaN) for an empty list, input left in order.
    const { median: plainMedian } = await load('src/domain/shared/number.js');
    const unsorted = [5, 1, 3];
    if (plainMedian(unsorted) !== 3 || plainMedian([4, 1, 3, 2]) !== 2.5 || plainMedian([]) !== null || unsorted.join() !== '5,1,3') fail('v60.73 median: middle value, mean of the two middle values, null when empty, input not reordered');
    // v60.73: one Pearson body; the asset-class read keeps null and the legacy _pearsonCorr keeps 0 for no correlation.
    const { pearson } = await load('src/domain/shared/number.js');
    const { _pearsonCorr } = await load('src/domain/portfolio/return-stats.js');
    if (Math.abs(pearson([1, 2, 3], [2, 4, 7]) - 0.9934) > 1e-4 || pearson([1, 1, 1], [1, 2, 3]) !== null || pearson([1, 2], [1]) !== null || _pearsonCorr([1, 1], [1, 2]) !== 0) fail('v60.73 pearson: correlation, null for constant or mismatched input, legacy 0');
    // v60.73: one keyed loader (artifact-cache.js loadKeyed) and one abort link (platform/http.js linkAbort).
    {
      const { keyedSlot, keyedLoadBusy, loadKeyed } = await load('src/data/artifact-cache.js');
      const slots = {}; const slot = keyedSlot(slots, 'k');
      if (slots.k !== slot || JSON.stringify(slot) !== '{"loadedAt":0,"failedAt":0,"inFlight":null}') fail('v60.73 keyedSlot creates an empty slot once');
      let reads = 0, mode = 'ok', stored = null;
      const opts = (x = {}) => ({ read: () => { reads += 1; return mode === 'none' ? null : Promise.resolve(mode === 'bad' ? { v: 0 } : { v: 1 }); },
        accept: (p) => { if (!p.v) throw new Error('shape'); stored = p; return p.v; }, fallback: () => (stored ? 'kept' : 'empty'), ...x });
      const [a, b] = await Promise.all([loadKeyed(slot, opts()), loadKeyed(slot, opts())]);
      if (a !== 1 || b !== 1 || reads !== 1 || !slot.loadedAt || slot.inFlight !== null) fail('v60.73 concurrent keyed loads share one read');
      mode = 'bad';
      if (await loadKeyed(slot, opts()) !== 'kept' || reads !== 2 || !slot.failedAt) fail('v60.73 a refused payload stamps failedAt and resolves the fallback');
      if (await loadKeyed(slot, opts()) !== 'kept' || reads !== 2 || !keyedLoadBusy(slot)) fail('v60.73 back-off holds the next read');
      if (await loadKeyed(slot, opts({ now: Date.now() + 61_000 })) !== 'kept' || reads !== 3) fail('v60.73 back-off ends after retryAfterMs');
      if (await loadKeyed(slot, opts({ force: true })) !== 'kept' || reads !== 4) fail('v60.73 force skips the back-off');
      const { linkAbort } = await load('src/platform/http.js');
      const caller = new AbortController(); const link = linkAbort(caller.signal, { timeoutMs: 10_000, relayReason: true, timeoutReason: 'timeout' });
      caller.abort('user');
      if (link.kind !== 'external' || link.signal.reason !== 'user') fail('v60.73 linkAbort relays the caller abort and its reason');
      link.release();
    }
    // v60.73 (B3/B4): an n-session return counts exchange sessions, not rows; the one-year range is the last 252 closes;
    // the observation-in-force helper is close-series observationSessionsBack, not a second sessionPointBack.
    {
      const { marketWindowReturns } = await load('src/domain/themes/recent-check.js');
      const { seriesStats } = await load('src/domain/market/session/session-stats.js');
      const ratesFx = await load('src/domain/macro/rates-fx.js');
      const closeSeries = await load('src/domain/market/session/close-series.js');
      const holed = ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-16', '2026-11-18', '2026-11-19', '2026-11-20'].map((date, i) => ({ date, spx: 100 + i }));
      const windows = marketWindowReturns(holed, 'spx', { through: '2026-11-20' });
      if (windows.from.ret5d !== '2026-11-13' || Math.abs(windows.ret5d - (108 / 104 - 1) * 100) > 1e-9) fail(`v60.73 a benchmark n-session return counts exchange sessions, not rows, got ${JSON.stringify([windows.from.ret5d, windows.ret5d])}`);
      const weekdays = []; for (let t = Date.parse('2026-11-20T12:00:00Z'); weekdays.length < 300; t -= 86400000) { const d = new Date(t); if (d.getUTCDay() % 6) weekdays.unshift(d.toISOString().slice(0, 10)); }
      const yearStat = seriesStats(weekdays.map((date, i) => ({ date, value: i === weekdays.length - 258 ? 200 : 100 + (i % 7) })));
      if (yearStat.yearMax !== 106 || yearStat.yearMin !== 100) fail(`v60.73 the one-year range is the last 252 closes, not 365 calendar days, got ${JSON.stringify([yearStat.yearMax, yearStat.yearMin])}`);
      if ('sessionPointBack' in ratesFx || typeof closeSeries.observationSessionsBack !== 'function') fail('v60.73 one sessionPointBack: the observation-in-force helper is close-series observationSessionsBack');
    }
    // v60.73 (B1/B2/B5): the equal-weight gap reads both indexes on the last date both have; R7 risk median; the credit
    // percentile leaves today out of its own record.
    {
      const { isCloseSessionDate } = await load('src/domain/market/session/close-series.js');
      const { breadthMarkers } = await load('src/domain/market/breadth/breadth-markers.js');
      const dates = [];
      for (let ms = Date.parse('2026-09-01T00:00:00Z'); dates.length < 30; ms += 86400000) { const d = new Date(ms).toISOString().slice(0, 10); if (isCloseSessionDate(d, 'US')) dates.push(d); }
      const rows = dates.map((date, i) => ({ date, spx: i === dates.length - 1 ? 110 : 100, ...(i === dates.length - 1 ? {} : { rsp: 50 }) }));
      const ew = breadthMarkers(rows)?.markers.find((m) => m.id === 'equal-weight-lag');
      if (!ew || ew.lit !== false || ew.value !== '동일가중 20거래일 0.0%, 시총가중 0.0%') fail(`v60.73 the equal-weight marker reads both indexes on the last date both have: ${ew?.lit} ${ew?.value}`);
      const { stressRiskSummary } = await load('src/domain/market/signal/stress-outcomes.js');
      const risk = stressRiskSummary([1, 2, 3, 4].map((ret, k) => ({ index: k * 30, drawdown: 0, ret })));
      if (risk.cases !== 4 || risk.median !== 2.5) fail(`v60.73 the VIX-band risk median is the R7 quantile: ${JSON.stringify(risk)}`);
      const { creditRanges } = await load('src/domain/macro/macro-chapters.js');
      const obs = Array.from({ length: 120 }, (_, i) => [new Date(Date.parse('2026-01-01T00:00:00Z') + i * 86400000).toISOString().slice(0, 10), i === 119 ? 3 : i < 4 ? 1 : 5]);
      const hy = creditRanges({ series: { hyOas: { observations: obs } } })?.ranges?.find((r) => r.id === 'hyOas');
      if (hy?.pct !== 3) fail(`v60.73 the credit-tier percentile leaves today out of its own record: ${hy?.pct}`);
    }
    // v60.73 (B6): the AI close-basis rate move is the domain bp (rounded to 0.01bp first) and the % move is closeChange.
    {
      const { buildCloseBasisEvidence } = await load('src/ai/context/close-basis-evidence.js');
      const history = [
        { date: '2026-11-23', spx: 6800, tnx: 4.11, fieldMeta: { spx: { sessionDate: '2026-11-23' }, tnx: { sessionDate: '2026-11-23' } } },
        { date: '2026-11-24', spx: 6810, tnx: 4.1205, fieldMeta: { spx: { sessionDate: '2026-11-24' }, tnx: { sessionDate: '2026-11-24' } } }
      ];
      const rows = buildCloseBasisEvidence({ history, now: Date.parse('2026-11-24T23:30:00Z') });
      const tnx1 = rows.find((row) => row.metric === 'close.us10y.chg1d');
      const spx1 = rows.find((row) => row.metric === 'close.spx.chg1d');
      if (!(tnx1?.value === 1.1 && spx1?.value === Number(((6810 / 6800 - 1) * 100).toFixed(2)))) fail(`v60.73 AI close-basis moves are the domain's: ${JSON.stringify([tnx1?.value, spx1?.value])}`);
    }
    // v60.73 B7: calculations that only shared a name are named for what they compute, and every 정배열 reads the one
    // order rule (technical/ma-order.js) on its own set of lines.
    {
      const assetClass = await load('src/domain/portfolio/asset-class.js');
      const depth = await load('src/domain/market/regime/depth-readouts.js');
      if (typeof assetClass.portfolioWeeklyStockBondCorrelation !== 'function' || 'stockBondCorrelation' in assetClass || typeof depth.stockBondCorrelation !== 'function') {
        fail('v60.73 B7: the holdings weekly stock–bond correlation is portfolioWeeklyStockBondCorrelation; stockBondCorrelation names only the market daily S&P 500 / TLT one');
      }
      const { CUSTOM_CONDITIONS } = await load('src/domain/screener/custom-conditions.js');
      const test = (id) => CUSTOM_CONDITIONS.find((c) => c.id === id).test;
      if (!test('ma-short')({ pctSma5: 1, pctSma10: 2, pctSma20: 3 }) || test('ma-short')({ pctSma5: 1, pctSma10: 1, pctSma20: 3 }) || test('ma-short')({ pctSma5: 0, pctSma10: 2, pctSma20: 3 })
        || !test('ma-long')({ pctSma50: 2, pctSma200: 5 }) || test('ma-long')({ pctSma50: -1, pctSma200: 5 }) || test('ma-long')({ pctSma50: 2, pctSma200: 2 })) {
        fail('v60.73 B7: 단기·중기 정배열 from distances stays strict (close > 5 > 10 > 20, close > 50 > 200; equal neighbours fail)');
      }
      const { classifyMovingAverageStructure } = await load('src/domain/technical/stage.js');
      const flat = classifyMovingAverageStructure({ sma5: 30, sma10: 20, sma20: 20, sma50: 15, sma100: 12, sma200: 10, lastClose: 31 });
      const full = classifyMovingAverageStructure({ sma5: 30, sma10: 25, sma20: 20, sma50: 15, sma100: 12, sma200: 10, lastClose: 31 });
      if (flat.shortBull || flat.shortBear || !flat.longBull || flat.fullBull || !full.fullBull || full.fullBear) fail('v60.73 B7: the 5·10·20 / 50·100·200 / six-line stacks are strict maOrder reads (a flat step is neither)');
      const { trendRead } = await load('src/domain/technical/chart-strategies.js');
      const bars = Array.from({ length: 40 }, (_, i) => ({ time: `2026-01-${String(i + 1).padStart(2, '0')}`, open: 90 + i, high: 91 + i, low: 89 + i, close: 90 + i }));
      const read = trendRead({ available: true, bars, lines: { sma50: [...Array(39).fill(null), 100], sma200: [...Array(39).fill(null), 95] } });
      if (read?.closeSma50Sma200Order !== 'up' || 'order' in read) fail(`v60.73 B7: the trend read names its order closeSma50Sma200Order, got ${JSON.stringify(read && { order: read.order, named: read.closeSma50Sma200Order })}`);
    }
    // v60.73 (D5, P-record shared-reading-abort): an already-aborted reading sends nothing, a finished one drops its
    // listener, and a dropped data.json is { ok: false, reason }.
    {
      const { requestSharedReading } = await load('src/data/providers/shared-reading-request.js');
      const host = { _aioEnsureClaudeRoute: async () => ({ ok: true, target: { url: 'https://worker.test/openai' }, health: { ai: { budgetState: 'ok' } } }), _aioAppToken: () => 'token' };
      let calls = 0; const fetchImpl = async () => { calls += 1; return { ok: true, status: 200, json: async () => ({}) }; };
      const gone = new AbortController(); gone.abort();
      const skipped = await requestSharedReading(host, 'prompt', { fetchImpl, signal: gone.signal });
      if (calls !== 0 || skipped.reason !== 'aborted') fail(`v60.73 an already-aborted reading sends no request: ${JSON.stringify({ calls, skipped })}`);
      const live = new AbortController(); let listeners = 0;
      const add = live.signal.addEventListener.bind(live.signal), remove = live.signal.removeEventListener.bind(live.signal);
      live.signal.addEventListener = (t, f, o) => { if (t === 'abort') listeners += 1; add(t, f, o); };
      live.signal.removeEventListener = (t, f, o) => { if (t === 'abort') listeners -= 1; remove(t, f, o); };
      await requestSharedReading(host, 'prompt', { fetchImpl, signal: live.signal });
      if (calls !== 1 || listeners !== 0) fail(`v60.73 a finished reading removes its abort listener: ${listeners}`);
      const { fetchServerData } = await load('src/data/server-data.js');
      const dropped = await fetchServerData({ fetch: async () => { throw new TypeError('Failed to fetch'); }, now: () => 0 }).catch((e) => ({ threw: e.message }));
      if (dropped.ok !== false || !/Failed to fetch/.test(dropped.reason || '') || dropped.empty) fail(`v60.73 a dropped data.json is { ok: false, reason }: ${JSON.stringify(dropped)}`);
    }
    // v60.73 G10: a forced news refresh that arrives while an unforced fetch runs is queued, not dropped.
    {
      const { default: vm } = await import('node:vm');
      // The classic news fetch is cut out of js/aio-data.js and run in a vm (a behaviour test, not a text match).
      const newsSource = readFileSync(path.join(root, 'js', 'aio-data.js'), 'utf8');
      const cut =(from, to) => { const a = newsSource.indexOf(from); const b = newsSource.indexOf(to, a); return a < 0 || b < 0 ? null : newsSource.slice(a, b); };
      const head = cut('let newsCache = [];', 'window.AIO = window.AIO || {};'), body = cut('async function fetchAllNews(', '// ── 라이브 시세 엔진');
      if (!head || !body) fail('v60.73 news force section missing in js/aio-data.js');
      else {
        let release = null; let feedCalls = 0; let cacheClears = 0; const timers = [];
        const ctx = vm.createContext({
          window: {}, console: { log() {}, warn() {}, error() {} }, Date, Map, Object, Array, Math, JSON, Promise, String, Number, isFinite, encodeURIComponent,
          setTimeout: (fn) => { timers.push(fn); return timers.length; }, clearTimeout() {},
          localStorage: { removeItem() {}, getItem() { return null; }, setItem() {} },
          _aioLog() {}, _aioNewsProgress() {}, _aioNotifyNewsSurfaceInvalidated() {}, _aioServerNewsFresh: () => false, _debugWarn() {},
          _translationCache: { clear() { cacheClears++; } }, _rssSourceHealth: {}, _rss2jsonFailed: 0,
          AIO_NEWS_SOURCES: [{ name: 'feed-a', type: 'rss', tier: 1 }],
          fetchOneFeed: () => { feedCalls++; return new Promise((resolve) => { release = resolve; }); }
        });
        vm.runInContext(head + body, ctx);
        const running = ctx.fetchAllNews(false);
        const forced = await ctx.fetchAllNews(true);
        if (!forced || forced.coalesced !== true || forced.queued !== true) fail('v60.73 a forced news refresh during an unforced fetch must report queued');
        release([]); await running;
        for (const fn of timers.splice(0)) { try { fn(); } catch { /* the follow-up's own feeds */ } }
        if (feedCalls !== 2 || cacheClears !== 1) fail(`v60.73 the queued forced news refresh must run once after the running fetch ends (feeds ${feedCalls}, forced runs ${cacheClears})`);
        const again = await ctx.fetchAllNews(true);
        if (again.queued !== false) fail('v60.73 a forced news refresh during a forced fetch must not queue a second full run');
        release([]); await new Promise((resolve) => setImmediate(resolve));
        // v60.74: a run the 180 s watchdog replaced must not, when it finally ends, release the newer run's lock or
        // start that run's queued forced refresh on top of it.
        {
          const clock = { t: 1e12 };
          const FakeDate = class extends Date { constructor(...a) { super(...(a.length ? a : [clock.t])); } static now() { return clock.t; } };
          const releases = []; let staleClears = 0; const staleTimers = [];
          const stale = vm.createContext({
            window: {}, console: { log() {}, warn() {}, error() {} }, Date: FakeDate, Map, Object, Array, Math, JSON, Promise, String, Number, isFinite, encodeURIComponent,
            setTimeout: (fn) => { staleTimers.push(fn); return staleTimers.length; }, clearTimeout() {},
            localStorage: { removeItem() {}, getItem() { return null; }, setItem() {} },
            _aioLog() {}, _aioNewsProgress() {}, _aioNotifyNewsSurfaceInvalidated() {}, _aioServerNewsFresh: () => false, _debugWarn() {},
            _translationCache: { clear() { staleClears++; } }, _rssSourceHealth: {}, _rss2jsonFailed: 0,
            AIO_NEWS_SOURCES: [{ name: 'feed-a', type: 'rss', tier: 1 }],
            fetchOneFeed: () => new Promise((resolve) => { releases.push(resolve); })
          });
          vm.runInContext(head + body, stale);
          const first = stale.fetchAllNews(false);
          clock.t += 181000;
          const second = stale.fetchAllNews(false);
          const queuedOnSecond = await stale.fetchAllNews(true);
          if (releases.length !== 2 || queuedOnSecond.queued !== true) fail(`v60.74 the watchdog lets a second news run start and queue a forced refresh (runs ${releases.length}, queued ${queuedOnSecond.queued})`);
          releases[0]([]); await first; await new Promise((resolve) => setImmediate(resolve));
          const lockHeld = vm.runInContext('isFetching', stale);
          if (staleTimers.length !== 0 || lockHeld !== true) fail(`v60.74 a stale news run that ends late must leave the current run's lock and queue alone (timers ${staleTimers.length}, lock ${lockHeld})`);
          releases[1]([]); await second;
          for (const fn of staleTimers.splice(0)) fn();
          if (releases.length !== 3 || staleClears !== 1) fail(`v60.74 the current run drains the queued forced refresh exactly once (runs ${releases.length}, forced runs ${staleClears})`);
          releases[2]([]); await new Promise((resolve) => setImmediate(resolve));
        }
      }
    }
    // v60.73 G9: one address grammar (platform/route-hash.js); the theme-detail address carries the selection once; the
    // knowledge route context reads the same grammar.
    {
      const { splitRouteHash } = await load('src/platform/route-hash.js');
      const { applyLegacyThemeDetailAddress, takePendingThemeDetail } = await load('src/ui/navigation/theme-detail.js');
      const { syncKnowledgeRouteContext } = await load('src/ui/navigation/knowledge-route-state.js');
      const p = splitRouteHash('#ticker/NVDA?view=memo');
      if (p?.route !== 'ticker' || p.arg !== 'NVDA' || p.params.get('view') !== 'memo' || splitRouteHash('') !== null) fail('v60.73 one address grammar: #route/arg?query');
      const r = { location: { hash: '#theme-detail' }, _currentThemeId: 'x' };
      applyLegacyThemeDetailAddress(r);
      if (takePendingThemeDetail(r) !== 'x' || '_aioOpenThemeDetailOnThemes' in r) fail('v60.73 the theme-detail address carries the selection, taken once');
      const k = syncKnowledgeRouteContext({ location: { hash: '#macro?knowledgeNode=c1' } });
      if (k.routeId !== 'macro' || !k.active || syncKnowledgeRouteContext({ location: { hash: '' } }).routeId !== 'home') fail('v60.73 the knowledge route context reads the shared grammar');
    }
    // v60.73: 2025 is a registered market-calendar year (Thanksgiving, Chuseok week, the early close and exam-day hours).
    {
      const { countOpenSessionsBetween, resolveMarketCalendarSession } = await load('src/domain/market/session/market-calendar.js');
      const { sessionPointBack } = await load('src/domain/market/session/close-series.js');
      const spx = ['2025-11-21', '2025-11-24', '2025-11-25', '2025-11-26', '2025-11-28', '2025-12-01', '2025-12-02'].map((date, i) => ({ date, value: 100 + i }));
      if (countOpenSessionsBetween('2025-11-26', '2025-11-28', 'US') !== 1 || sessionPointBack(spx, 5, 'US')?.date !== '2025-11-24') fail('v60.73 2025 Thanksgiving is not a session: 11/26 is one session before 11/28 and 5 sessions before 12/02 is 11/24');
      if (countOpenSessionsBetween('2025-10-02', '2025-10-10', 'KR') !== 1) fail('v60.73 KRX 2025 Chuseok week (10/3, 10/6-9) is closed');
      const half = resolveMarketCalendarSession({ market: 'US', date: '2025-11-28' }), exam = resolveMarketCalendarSession({ market: 'KR', date: '2025-11-13' });
      if (half.close !== '13:00' || exam.open !== '10:00' || exam.close !== '16:30') fail('v60.73 2025 NYSE early close and KRX exam-day hours are registered');
    }
    // v60.73 F: the VCP read is technical/vcp.js; the forward-view branch engine is scenarios/macro-crossroads.js.
    {
      const vcp = await load('src/domain/technical/vcp.js');
      const pf = await load('src/domain/screener/price-factors.js');
      const crossroads = await load('src/domain/scenarios/macro-crossroads.js');
      if (typeof vcp._calcVCPServer !== 'function' || vcp._calcVCPServer([1], [1], [1], [1]) !== null) fail('v60.73 technical/vcp.js owns _calcVCPServer (null below 60 bars)');
      if ('_calcVCPServer' in pf || 'VCP_BREAKOUT_LOOKBACK' in pf) fail('v60.73 screener/price-factors.js no longer carries the VCP read');
      if (!Array.isArray(crossroads.BRANCHES) || !crossroads.BRANCHES.length || typeof crossroads.buildMacroCrossroads !== 'function') fail('v60.73 the forward-view branch engine is src/domain/scenarios/macro-crossroads.js');
    }
    // v60.73 F: shared vocabulary, listing rules and technical bands live in their own folders.
    {
      const { AXIS_LABELS, STATE_LABELS, creditStable, isDefensiveSector } = await load('src/domain/shared/market-vocabulary.js');
      if (AXIS_LABELS.credit !== '신용' || STATE_LABELS.unknown !== '확인 불가' || creditStable('neutral') !== false || creditStable('unknown') !== null || !isDefensiveSector('xlu') || isDefensiveSector('XLRE')) fail('v60.73 shared/market-vocabulary.js lost a shared axis/state word or the credit/defensive rule');
      const { listingMarket, screenerMarket, marketPopulation, formatScreenerPrice } = await load('src/domain/instruments/listing-market.js');
      if (listingMarket({ sym: '005930.KS' }) !== 'KR' || screenerMarket({ sym: '7203.T' }) !== 'US' || marketPopulation([{ sym: 'AAPL' }, { sym: '7203.T' }], 'US').length !== 1 || formatScreenerPrice(1234.5, 'KRW') !== '₩1,235') fail('v60.73 instruments/listing-market.js listing or price rule drifted');
      const { marketRankingMetadata } = await load('src/domain/screener/factor-ranks.js');
      if (marketRankingMetadata({ ranking: { byMarket: { KR: { n: 1 } } } }, 'KR').n !== 1) fail('v60.73 factor-ranks marketRankingMetadata lost the per-market ranking');
      const { EXTENSION_BANDS } = await load('src/domain/technical/bands.js');
      const { RULES } = await load('src/domain/rules/thresholds.js');
      if (EXTENSION_BANDS !== RULES.technical.extension) fail('v60.73 technical/bands.js EXTENSION_BANDS is not the RULES constant');
      const profile = await load('src/domain/screener/setup-profile.js');
      if ('EXTENSION_BANDS' in profile || 'extensionStateFor' in profile) fail('v60.73 setup-profile re-exports a technical rule again');
    }
    // v59.70 (data audit R1): no browser recompute — flat session ticks and a definition's own rsRatio/quadrant never
    // become a point; without a produced row the item has no coordinates (every 세부 업종 ETF once landed on one point).
    const { createThemesProvider } = await load('src/data/providers/themes.js');
    const spyDaily = Array.from({ length: 100 }, (_, i) => 600 + i);
    const tickProvider = createThemesProvider({ readLiveData: () => ({ SPY: { price: 699 }, IGV: { price: 95 } }), readHistory: () => ({ SPY: spyDaily, IGV: Array(40).fill(95) }),
      readRotationHistory: () => null, readDefinitions: () => ({ subsectors: [{ sym: 'IGV', name: '소프트웨어', rsRatio: 101.7, rsMomentum: 101.8, quadrant: 'Leading' }] }) });
    const tickItem = tickProvider.readCurrent().items.find((item) => item.symbol === 'IGV');
    if (!tickItem || tickItem.rsRatio !== null || tickItem.rsMomentum !== null || tickItem.quadrant !== 'neutral') fail(`v59.70 the themes provider reads the RRG point only from the produced artifact: ${JSON.stringify(tickItem)}`);
  }
  {
    // v59.70 (X bookmarks #2): a sector's share of S&P 500 members within 5% of the 52-week closing high counts only
    // members measured on the bars' session, holds back below ten measured, and maps all 11 sector ETFs.
    const { sectorNearHigh, SECTOR_ETF_GICS, NEAR_HIGH_MIN_MEASURED } = await load('src/domain/themes/near-high.js');
    const weights = { rows: [...Array.from({ length: 12 }, (_, i) => [`T${i}`, 'Information Technology', 1]), ...Array.from({ length: 4 }, (_, i) => [`R${i}`, 'Real Estate', 1])] };
    const rows = [...Array.from({ length: 12 }, (_, i) => ({ sym: `T${i}`, pctFromCloseHigh52w: [-1, -5, -5.1, -20][i % 4], factorSessionDate: i === 11 ? '2026-10-30' : '2026-11-03' })),
      ...Array.from({ length: 4 }, (_, i) => ({ sym: `R${i}`, pctFromCloseHigh52w: 0, factorSessionDate: '2026-11-03' }))];
    const near = sectorNearHigh({ weights, rows, session: '2026-11-03' });
    const tech = near.bySector['Information Technology'];
    // T0..T10 measured (T11 is another session): within 5% are the -1 and -5 rows → 6 of 11.
    if (tech?.measured !== 11 || tech.near !== 6 || tech.share !== 55 || near.bySector['Real Estate']?.share !== null || NEAR_HIGH_MIN_MEASURED !== 10) fail(`v59.70 sector near-high share: ${JSON.stringify(near.bySector)}`);
    if (Object.keys(SECTOR_ETF_GICS).length !== 11 || near.total.listed !== 16) fail('v59.70 the 11 sector ETFs map to GICS sectors and every member is listed');
    // #7: each layer's trailing and forward PER from the consensus EPS pair only — a member without a positive pair or
    // a current close is left out, a thinly covered layer is hidden, and the SEC PER on the row is never read.
    const { layerValuation } = await load('src/domain/themes/layer-valuation.js');
    const now = Date.parse('2026-11-04T03:00:00Z');
    const layerThemes = [{ id: 'semiconductor', subThemes: [{ name: 'A', tickers: ['A1', 'A2', 'A3', 'A4'] }, { name: 'B', tickers: ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7'] }] }, { id: 'software', subThemes: [{ name: 'S', tickers: ['A1', 'A2', 'A3'] }] }];
    const close = (sym, price) => ({ sym, valuationPrice: price, pe: 999, factorSessionDate: '2026-11-03' });
    const est = (trailing, forward) => ({ asOf: '2026-11-03T22:00:00Z', trailing: { eps: trailing }, fwd: { eps: forward } });
    const lv = layerValuation({ themes: layerThemes, now,
      rows: [close('A1', 100), close('A2', 60), close('A3', 40), close('A4', 50), close('B1', 10), close('B2', 10), close('B3', 10)],
      consensus: { rows: { A1: est(4, 5), A2: est(2, 3), A3: est(1, 2), A4: est(-1, 2), B1: est(1, 1), B2: est(1, 1), B3: est(1, 1) } } });
    const a = lv.layers.find((layer) => layer.name === 'A');
    // A: A1 25→20, A2 30→20, A3 40→20 (A4 has a loss) → medians 30 and 20. B: 3 of 7 covered (<50%) → hidden. S is not an AI-chain theme.
    if (!a || a.trailingPe !== 30 || a.forwardPe !== 20 || a.measured !== 3 || lv.layers.length !== 1 || lv.hidden[0]?.name !== 'B' || lv.hidden[0].measured !== 3) fail(`v59.70 layer PER: ${JSON.stringify(lv)}`);
    if (layerValuation({ themes: layerThemes, rows: [], consensus: null, now }).available !== false) fail('v59.70 layer PER without the consensus artifact is unavailable, not empty');
  }
  // v59.70 (theme-sector): 1일 leads the tabs (owner: which theme led the day and the week).
  if (STRENGTH_TABS.join(',') !== 'ret1d,ret5d,ret1m,ret3m' || GROUP_WINDOWS.ret1d !== '1일' || GROUP_WINDOWS.ret10d !== '2주' || GROUP_WINDOWS.ret6m !== '6개월') fail('v59.70 ranking tabs are 1일·1주·1개월·3개월, with 2주 and 6개월 still named');
  {
    const dayThemes = [{ id: 'd', nameKr: 'D', subThemes: [{ name: 'X', tickers: ['X1', 'X2', 'X3'] }] }];
    const day = buildGroupStrength({ themes: dayThemes, rows: ['X1', 'X2', 'X3'].map((sym, i) => ({ sym, ret1d: [1, -2, 3][i], ret1m: 1, factorSessionDate: '2026-11-03' })), sortKey: 'ret1d' });
    if (day.windowLabel !== '1일' || day.groups[0].ret1d !== 1 || day.groups[0].rankedMembers[0].sym !== 'X3') fail(`v59.70 the 1일 tab ranks by the one-session median: ${JSON.stringify(day.groups[0])}`);
  }
  const themes = [{ id: 't', nameKr: 'T', subThemes: [{ name: 'A', tickers: ['A1', 'A2', 'A3'] }, { name: 'B', tickers: ['B1', 'B2', 'B3'] }] }];
  const row = (sym, ret5d, ret10d, ret1m) => ({ sym, ret5d, ret10d, ret1m, ret3m: ret1m, ret6m: ret1m, pctSma50: 1, factorSessionDate: '2026-10-23' });
  const rows = [row('A1', 5, 6, -1), row('A2', 4, 7, -2), row('A3', 6, 8, -3), row('B1', -1, -2, 9), row('B2', -2, -3, 8), row('B3', -3, -4, 7)];
  const week = buildGroupStrength({ themes, rows, sortKey: 'ret5d' });
  if (week.sortKey !== 'ret5d' || week.groups[0].name !== 'A' || week.groups[0].ret5d !== 5 || week.groups[0].ret10d !== 7 || week.windowLabel !== '1주') fail(`v58.78 1주 ranking wrong: ${JSON.stringify(week.groups.map((g) => [g.name, g.ret5d, g.ret10d]))}`);
  if (buildGroupStrength({ themes, rows, sortKey: 'ret1m' }).groups[0].name !== 'B') fail('v58.78 the 1개월 tab ranks by the one-month median');
  const { closesToFactors } = await load('src/domain/screener/price-factors.js');
  const closes = Array.from({ length: 60 }, (_, i) => 100 + i);
  const factors = closesToFactors ? closesToFactors(closes) : null;
  if (!factors || Math.abs(factors.ret10d - (159 / 149 - 1) * 100) > 0.01) fail(`v58.78 ret10d must be the ten-session return on the same closes: ${factors.ret10d}`);
}

{
  // Per-stock daily returns between two recent sessions: producer `rets`, its date lists, the row encoding, the
  // validator rules, the ledger block and the reader.
  const pf = await load('src/domain/screener/price-factors.js');
  const rr = await load('src/domain/market/day/recent-returns.js');
  const { retDatesByMarketOf } = await load('scripts/producer/screener.mjs');
  const { encodeShardRows, expandShardRows } = await load('src/data/screener-extended.js');
  const { normalizeScreener } = await load('src/data/normalize/screener.js');
  const { buildMarketDay } = await load('src/domain/market/day/facts.js');
  const day = (i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
  const calendar = Array.from({ length: 61 }, (_, i) => day(i));
  const closes = calendar.map((_, i) => 100 + i);
  const ret = (i) => Number(((closes[i] / closes[i - 1] - 1) * 100).toFixed(2));
  const plain = pf.recentSessionReturns({ dates: calendar, series: closes, calendar });
  if (!plain || plain.length !== 20 || plain[19] !== ret(60) || plain[0] !== ret(41)) fail(`v60.55 rets are the last 20 daily returns, oldest first: ${JSON.stringify(plain)}`);
  // A provider gap on calendar day 55: that session and the one after it have no one-session return.
  const gapDates = calendar.filter((_, i) => i !== 55);
  const gapCloses = closes.filter((_, i) => i !== 55);
  const gapped = pf.recentSessionReturns({ dates: gapDates, series: gapCloses, gaps: [day(55)], calendar });
  if (gapped[14] !== null || gapped[15] !== null || gapped[13] !== ret(54) || gapped[16] !== ret(57)) fail(`v60.55 a session with an empty provider close and the one after it are null: ${JSON.stringify(gapped)}`);
  if (JSON.stringify(pf.recentSessionReturns({ dates: gapDates, series: gapCloses, calendar })) !== JSON.stringify(gapped)) fail('v60.55 a calendar session the stock skipped is null even without a provider gap entry');
  // The index calendar lacks day 50, the stock had an empty close there: the 49→51 step is two sessions, not one.
  const thinCalendar = calendar.filter((_, i) => i !== 50);
  const thin = pf.recentSessionReturns({ dates: calendar.filter((_, i) => i !== 50), series: closes.filter((_, i) => i !== 50), gaps: [day(50)], calendar: thinCalendar });
  if (thin[thinCalendar.indexOf(day(51)) - (thinCalendar.length - 20)] !== null) fail(`v60.55 a provider gap between two calendar sessions makes that return null: ${JSON.stringify(thin)}`);
  if (pf.recentSessionReturns({ dates: calendar.slice(0, 60), series: closes, calendar: calendar.slice(30, 50) }) !== null) fail('v60.55 a calendar that does not hold the row\'s last date gives no rets');
  // priceFactorRow: rets from the adjusted series ret1d reads, only with the market's calendar.
  const history = { sym: 'RR', closes: closes.map((v) => v * 2), adjCloses: closes, highs: closes, lows: closes, volumes: closes.map(() => 1000), dates: calendar,
    adjustedCloseStatus: 'complete', observedAt: `${day(60)}T14:30:00.000Z`, nullCloseDates: [] };
  const withRets = pf.priceFactorRow(history, { computedAt: `${day(61)}T00:00:00.000Z`, sessionCalendars: new Map([['US', calendar]]) });
  const noRets = pf.priceFactorRow(history, { computedAt: `${day(61)}T00:00:00.000Z` });
  if (withRets.rets?.length !== 20 || withRets.rets[19] !== withRets.ret1d || 'rets' in noRets) fail(`v60.55 priceFactorRow publishes rets on the ret1d series only with a calendar: ${JSON.stringify([withRets.rets, withRets.ret1d, noRets.rets])}`);
  if (pf.priceFactorRow({ ...history, sym: '005930.KS' }, { computedAt: `${day(61)}T00:00:00.000Z`, sessionCalendars: new Map([['US', calendar]]) }).rets !== undefined) fail('v60.55 a Korean row is not dated on the US calendar');
  const producerSource = readFileSync(path.join(root, 'scripts/producer/screener.mjs'), 'utf8');
  const extendedSource = readFileSync(path.join(root, 'scripts/producer/screener-extended.mjs'), 'utf8');
  if (!producerSource.includes('_enrichPriceFactors(syms, { recentReturns: true })') || !extendedSource.includes('_enrichPriceFactors(syms, { concurrency })')) fail('v60.55 only the core screener asks for rets; the extended shard keeps its call without them');
  // retDatesByMarket ends on the market's published session date.
  const byMarket = retDatesByMarketOf(new Map([['US', calendar], ['KR', calendar.slice(0, 10)]]), { US: day(58), KR: day(9) });
  if (byMarket.US?.length !== 20 || byMarket.US[19] !== day(58) || 'KR' in byMarket) fail(`v60.55 retDatesByMarket holds 20 dates ending on the session date, none for a short calendar: ${JSON.stringify(byMarket)}`);
  // Row encoding: an array most rows share is never a row default, and the encoding stays lossless.
  const sameRets = Array(20).fill(null);
  const encoded = encodeShardRows({ A: { rets: sameRets, x: 1 }, B: { rets: [...sameRets], x: 1 }, C: { rets: [...sameRets], x: 1 } });
  const expandedRows = expandShardRows(encoded);
  if ('rets' in encoded.rowDefaults || !Array.isArray(encoded.data.A.rets) || ['A', 'B', 'C'].some((sym) => expandedRows[sym].x !== 1 || JSON.stringify(expandedRows[sym].rets) !== JSON.stringify(sameRets))
    || expandedRows.A.rets === expandedRows.B.rets) fail(`v60.55 rets stays on each row: ${JSON.stringify(encoded.rowDefaults)}`);
  // Normalizer: passes a well-formed array, null otherwise.
  const norm = normalizeScreener({ rows: [{ sym: 'A', rets: plain }, { sym: 'B', rets: plain.slice(1) }, { sym: 'C' }] }).rows;
  // The browser reads the returns it can name from the ledger (market-day.json recent); the screener rows it keeps in memory do not carry 1,100 arrays.
  if (norm.some((row) => 'rets' in row)) fail('v60.55 the browser screener rows do not carry rets');
  // Validator rules.
  if (rr.recentReturnsRowErrors({}).length || rr.recentReturnsRowErrors({ rets: plain }).length || !rr.recentReturnsRowErrors({ rets: plain.slice(1) }).length || !rr.recentReturnsRowErrors({ rets: [...plain.slice(1), 'x'] }).length) fail('v60.55 the validator accepts absent or 20 finite-or-null rets only');
  if (rr.recentReturnDatesErrors(undefined).length || rr.recentReturnDatesErrors({ US: calendar.slice(0, 20) }).length || !rr.recentReturnDatesErrors({ US: [...calendar.slice(0, 19), day(0)] }).length) fail('v60.55 retDatesByMarket must be 20 ascending dates per market');
  // Ledger + reader on a US frame: US low on Fri, Korea answers it the next Korean session.
  const usDates = ['2026-10-28', '2026-10-29', '2026-10-30', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-23', '2026-11-24'];
  const flat = (tail) => [...Array(20 - tail.length).fill(-1), ...tail];
  const screener = { factorSessionDateByMarket: { US: '2026-11-24', KR: '2026-11-24' }, retDatesByMarket: { US: usDates, KR: usDates },
    data: { NVDA: { rets: flat([2, 3]), factorSessionDate: '2026-11-24' }, MU: { rets: flat([6, 3]), factorSessionDate: '2026-11-24' }, WDC: { rets: flat([5, 2]), factorSessionDate: '2026-11-24' },
      STX: { rets: flat([4, null]), factorSessionDate: '2026-11-24' }, AMD: { rets: flat([9, 4]), factorSessionDate: '2026-11-23' }, ZZZ: { rets: flat([1, 1]), factorSessionDate: '2026-11-24' },
      '000660.KS': { rets: flat([-2, 7, 2]), factorSessionDate: '2026-11-24' } } };
  const themes = [{ id: 'semi', nameKr: '반도체', leaders: ['NVDA', 'AMD'], subThemes: [{ name: '메모리', tickers: ['MU', 'WDC', 'STX'] }] }];
  const ledger = buildMarketDay({ screener, themes, krThemeMap: { semi: [{ code: '000660' }, { code: '999999' }] }, nowMs: Date.parse('2026-11-25T03:00:00Z') });
  const recent = ledger.recent;
  if (!recent || Object.keys(recent.rows).sort().join(',') !== '000660.KS,AMD,MU,NVDA,STX,WDC' || recent.dates.US.length !== 20) fail(`v60.55 the ledger's recent block holds theme leaders, sub-theme tickers and the Korean chip names only: ${JSON.stringify(recent && Object.keys(recent.rows))}`);
  if (recent.rows.AMD[18] !== 4 || recent.rows.AMD[19] !== null) fail(`v60.55 a row a session behind is shifted onto the market's dates: ${JSON.stringify(recent.rows.AMD)}`);
  if ('recent' in buildMarketDay({ screener: { ...screener, retDatesByMarket: undefined }, themes, nowMs: Date.parse('2026-11-25T03:00:00Z') })) fail('v60.55 the ledger omits recent when the screener has no rets');
  const nv = rr.returnBetween(recent, 'NVDA', 'US', '2026-11-20', '2026-11-24');
  if (nv?.value !== Number(((1.02 * 1.03 - 1) * 100).toFixed(2)) || nv.from !== '2026-11-20' || nv.to !== '2026-11-24' || nv.sessions !== 2) fail(`v60.55 returnBetween compounds the sessions after fromDate through toDate: ${JSON.stringify(nv)}`);
  if (rr.returnBetween(recent, 'STX', 'US', '2026-11-20', '2026-11-24') !== null || rr.returnBetween(recent, 'NVDA', 'US', '2026-10-01', '2026-11-24') !== null || rr.returnBetween(recent, 'NVDA', 'US', '2026-11-24', '2026-11-20') !== null) fail('v60.55 returnBetween is null on a missing return, a date outside the window or an empty span');
  const hynix = rr.returnBetween(recent, '000660.KS', 'US', '2026-11-20', '2026-11-24');
  if (hynix?.from !== '2026-11-23' || hynix.to !== '2026-11-24' || hynix.value !== 2 || hynix.endsBefore !== true) fail(`v60.55 a Korean name against a US low starts after the first Korean session following the US close: ${JSON.stringify(hynix)}`);
  if (rr.answeringSession(usDates, 'US', 'KR', '2026-11-20') !== '2026-11-20' || rr.answeringSession(usDates, 'KR', 'US', '2026-11-20') !== '2026-11-23' || rr.answeringSession(usDates, 'KR', 'US', '2026-10-01') !== null) fail('v60.55 answeringSession: KR→US same date or later, US→KR strictly later, nothing before the window');
  const memory = rr.medianBetween(recent, ['MU', 'WDC', 'STX'], 'US', '2026-11-20', '2026-11-23');
  if (memory?.value !== 5 || memory.count !== 3 || memory.from !== '2026-11-20' || memory.to !== '2026-11-23') fail(`v60.55 medianBetween is the members' median with shared dates: ${JSON.stringify(memory)}`);
  if (rr.medianBetween(recent, ['MU', 'WDC', 'STX'], 'US', '2026-11-20', '2026-11-24') !== null) fail('v60.55 medianBetween needs 3 members with a value');
}

{
  // The stage table says the run in words, and the theme map keeps a readable scale.
  const { stageRun, robustSpan } = await load('src/ui/components/theme-playbook-view.js');
  const day = (date, state) => ({ date, state, ret1m: 1 });
  const run = stageRun([day('2026-10-14', 'leading'), day('2026-10-15', 'leading'), day('2026-10-16', 'fading'), day('2026-10-17', undefined), day('2026-10-20', 'fading'), day('2026-10-21', 'fading')]);
  if (!run || run.state !== 'fading' || run.sessions !== 3 || run.from?.state !== 'leading' || run.from?.date !== '2026-10-15' || run.atLeast) fail(`v58.78 stageRun wrong: ${JSON.stringify(run)}`);
  // '최근 3거래일' counts session positions; unrecorded days inside the window no longer reach an older change.
  const { recentStageChange } = await load('src/ui/components/theme-playbook-view.js');
  const gapped = [day('2026-10-01', 'leading'), day('2026-10-27', 'fading'), day('2026-10-28', undefined), day('2026-10-29', undefined), day('2026-10-30', 'fading')];
  const near = [day('2026-10-27', 'leading'), day('2026-10-28', undefined), day('2026-10-29', 'fading'), day('2026-10-30', 'fading')];
  if (recentStageChange(gapped) !== null || recentStageChange(near)?.date !== '2026-10-27') fail(`v59.49 recentStageChange counts sessions, not records: ${JSON.stringify([recentStageChange(gapped), recentStageChange(near)])}`);
  const held = stageRun([day('2026-10-20', 'weak'), day('2026-10-21', 'weak')]);
  if (!held || held.sessions !== 2 || held.from !== null || !held.atLeast) fail('v58.78 a stage held through the whole record reads "이상 유지"');
  if (stageRun([]) !== null) fail('v58.78 no record, no run');
  const values = [1, -2, 3, -4, 2, 5, -3, 4, -1, 2, -45];
  const span = robustSpan(values);
  if (!(span >= 5 && span < 20)) fail(`v58.78 one extreme theme must not set the map scale: span ${span}`);
  if (robustSpan([1, 2]) !== 5 || robustSpan([]) !== 5) fail('v58.78 the map scale is at least 5%p');
}

{
  // v58.79 (owner 2026-10-25, "let the layout do the explaining"): the section frame and the secondary-text budget.
  const frame = await load('src/ui/components/section-frame.js');
  if (!frame.isSecondaryClass('sector-map-basis') || !frame.isSecondaryClass('sx-card__meta') || !frame.isSecondaryClass('home-flips-order')
    || frame.isSecondaryClass('xr-lead') || frame.isSecondaryClass('sx-lede') || frame.isSecondaryClass('leaders-line__head') || frame.isSecondaryClass('aio-frame-reading'))
    fail('v58.79 secondary class words: basis/meta/order count, an analysis reading (xr-lead, sx-lede) and a frame reading do not');
  if (frame.closeChipText('미국 10/23, 한국 10/23 확정 종가') !== '10/23 종가' || frame.closeChipText('미국 10/23, 한국 10/22 확정 종가') !== '미국 10/23, 한국 10/22'
    || frame.closeChipText('10/23 미국 종가 기준') !== '10/23 종가') fail('v58.79 close chip: one date reads "M/D 종가", two dates keep both');
  // A minimal document: enough of the DOM for the frame builders.
  const node = (tag) => ({ tag, children: [], className: '', textContent: '', title: '', dataset: {}, attrs: {},
    classList: { add(name) { this.owner.className = `${this.owner.className} ${name}`.trim(); } },
    append(...parts) { for (const part of parts) if (part) { part.parentNode = this; this.children.push(part); } },
    setAttribute(key, value) { this.attrs[key] = String(value); } });
  const doc = { createElement: (tag) => { const n = node(tag); n.classList.owner = n; return n; }, createTextNode: (text) => ({ tag: '#text', textContent: text }) };
  const head = frame.frameHead(doc, { title: '다가오는 일정', asOf: '5일', asOfDetail: '앞으로 5일, 한국 시간' });
  const [title, chip] = head.children;
  if (!/aio-frame-head/.test(head.className) || title.tag !== 'h2' || title.textContent !== '다가오는 일정' || chip.className !== 'aio-asof' || chip.textContent !== '5일' || chip.title !== '앞으로 5일, 한국 시간' || head.children.length !== 2)
    fail(`v58.79 frame head: title, then one as-of chip with its method in the hover, nothing else: ${JSON.stringify(head.children.map((c) => [c.tag, c.className, c.textContent]))}`);
  // v60.28 (테마 시나리오 chip "미국 11/16 종가 기준, 11/17 반영" — a cut "… 반영 전"): the chip never cuts its text; the
  // callers' short forms fit ASOF_MAX (the browser budget gate fails a longer rendered chip).
  if (frame.asOfChip(doc, '가'.repeat(40)).textContent.length !== 40) fail('v60.28 an as-of chip shows its whole text (the chip never cuts mid-phrase)');
  const oldChip = frame.asOfChip(doc, '5일');
  if (frame.setAsOf(doc, { querySelector: (sel) => (sel.includes('aio-asof') ? oldChip : null) }, '가'.repeat(30), 'd')?.textContent.length !== 30) fail('v60.28 setAsOf shows its whole text (the chip never cuts mid-phrase)');
  const lagChip = (await load('src/ui/components/session-lag.js')).sessionChipText;
  for (const chip of [`미국 ${lagChip('2026-12-30', '2026-12-31')}`, `한국 ${lagChip('2026-11-28', '2026-12-01')}`, lagChip('2026-12-31', '')])
    if (chip.length > frame.ASOF_MAX || (/반영/.test(chip) && !/반영 전$/.test(chip))) fail(`v60.28 a market session chip fits ASOF_MAX whole: ${chip} (${chip.length})`);
  const longClose = frame.closeChipText('미국 10/23 종가, 한국 10/24 종가, 일본 10/24 종가 확정 종가');
  if (longClose.length > frame.ASOF_MAX || longClose !== '10/23, 10/24 종가') fail(`v60.28 close chip: a sentence past ASOF_MAX falls back to its dates, never a cut phrase: ${longClose}`);
  if (!/sr-only/.test(frame.frameHead(doc, { title: '지수 하루 흐름', hiddenTitle: true }).children[0].className)) fail('v58.79 a hidden frame title stays for screen readers');
  const section = frame.frameSection(doc, { frame: 'home.test', title: 'T', titleId: 't', reading: '읽기' });
  if (section.dataset.frame !== 'home.test' || section.attrs['aria-labelledby'] !== 't' || section.children[1]?.className !== 'aio-frame-reading') fail('v58.79 frameSection: data-frame name, labelled by its title, reading after the head');
  // A story frame wraps its visual in .aio-frame-visual and names its contract; an unknown contract is ignored.
  const story = frame.frameSection(doc, { frame: 'home.story', title: 'T', contract: 'story', visual: node('svg'), reading: '읽기' });
  if (story.dataset.frameContract !== 'story' || story.children[1]?.className !== 'aio-frame-visual' || story.children[1].children[0]?.tag !== 'svg' || story.children[2]?.className !== 'aio-frame-reading'
    || frame.frameSection(doc, { title: 'T', contract: 'poster' }).dataset.frameContract !== undefined || frame.FRAME_CONTRACTS.story.visuals !== 1)
    fail('v59.70 story frame: head, one wrapped visual, one reading; only a known contract is named');
  // v59.70 (ui-states follow-up): the boot route of every route in every address form. #technical/AAPL booted on home
  // (the 오늘 hub tabs over the 차트 page) because the route was cut only at '?'. Browser half:
  // scripts/ci-entity-deep-link-browser-check.mjs.
  const { ROUTE_IDS: bootRoutes } = await load('src/app/routes.js');
  const { parseRouteDeepLink } = await load('src/app/router.js');
  const bootMisses = [];
  for (const routeId of bootRoutes) {
    for (const hash of [`#${routeId}`, `#${routeId}?sym=AAPL`, `#${routeId}/AAPL`]) {
      const booted = resolveInitialRoute({ root: {}, hash });
      if (routeId !== 'theme-detail' && booted !== routeId) bootMisses.push(`${hash} -> ${booted}`);
      const link = parseRouteDeepLink(hash);
      if (['ticker', 'fundamental'].includes(routeId) && hash !== `#${routeId}` && link?.entityId !== 'AAPL') bootMisses.push(`${hash} entity ${link?.entityId}`);
      // The retired 종목 › 차트 tab's address opens 기술적 분석 with the symbol in its analysis slot.
      if (['technical', 'charts'].includes(routeId) && hash !== `#${routeId}` && (link?.routeId !== 'charts' || link?.chartSymbol !== 'AAPL' || link?.entityId !== null)) bootMisses.push(`${hash} chart ${link?.routeId}/${link?.chartSymbol}`);
    }
  }
  if (bootMisses.length) fail(`v59.70 every route boots on itself in bare, query and path form: ${bootMisses.join(', ')}`);
  const { headroom } = await import(pathToFileURL(path.join(root, 'scripts/ci-secondary-text-budget-check.mjs')).href);
  if (headroom(0) !== 40 || headroom(1000) !== 1140) fail('v58.79 budget headroom is 10% + 40 characters');
  const { syncHomeQuoteRow } = await load('src/ui/components/home-kpi-trend.js');
  const futuresChips = ['ES=F', 'NQ=F'].map((sym) => ({ dataset: { futures: sym }, hidden: false }));
  const quoteDoc = { getElementById: (id) => (id === 'home-cross-assets' ? { querySelectorAll: () => futuresChips } : null) };
  const quoteRoot = { _liveData: { 'ES=F': { price: 6800 }, 'NQ=F': { price: 0 } } };
  const openShown = syncHomeQuoteRow({ documentRef: quoteDoc, root: quoteRoot, nowMs: Date.parse('2026-10-28T15:00:00Z') });
  if (openShown !== 1 || futuresChips[0].hidden || !futuresChips[1].hidden) fail('v59.51 (content audit): on an open CME week only a futures chip with a live price shows');
  const weekendShown = syncHomeQuoteRow({ documentRef: quoteDoc, root: quoteRoot, nowMs: Date.parse('2026-10-31T15:00:00Z') });
  if (weekendShown !== 0 || futuresChips.some((chip) => !chip.hidden)) fail('v59.51 (content audit): on a CME weekend every futures chip hides');
}

{
  // The breadth headline is S&P 500 members; the AIO US universe is the fallback.
  const producer = await import(pathToFileURL(path.join(root, 'scripts/producer/screener-breadth.mjs')).href);
  const client = await load('src/domain/market/breadth/screener-breadth.js');
  if (producer.SP500_SCOPE !== client.SP500_BREADTH_SCOPE) fail('v58.79 producer and client name the S&P 500 breadth scope the same');
  const sp = { eligible: 497 }, us = { eligible: 840 };
  if (producer.headlineBreadthSegment({ sp500: sp, us })?.segment !== sp || producer.headlineBreadthSegment({ sp500: { eligible: 120 }, us })?.segment !== us
    || producer.headlineBreadthSegment({ us })?.scope !== producer.AIO_US_SCOPE || producer.headlineBreadthSegment({}) !== null)
    fail('v58.79 headline breadth: S&P 500 when at least 300 members are judged, else the AIO US universe');
  const dates = [];
  for (let day = new Date(Date.UTC(2025, 0, 6)); dates.length < 60; day = new Date(day.getTime() + 86400000)) if (day.getUTCDay() % 6) dates.push(day.toISOString().slice(0, 10));
  const series = (sym, step) => ({ sym, dates, adjCloses: dates.map((_, i) => 100 + i * step) });
  const points = producer.computeScreenerBreadthHistory(['AAA', 'BBB'], [series('AAA', 1), series('BBB', -1)], 252, Date.UTC(2026, 0, 1), null, new Set(['AAA']));
  const last = points.at(-1);
  if (last?.sp500?.universe !== 1 || last?.us?.universe !== 2) fail(`v58.79 the S&P 500 bucket counts members only: ${JSON.stringify({ sp500: last?.sp500?.universe, us: last?.us?.universe })}`);
  if ('sp500' in (producer.computeScreenerBreadthHistory(['AAA'], [series('AAA', 1)], 252, Date.UTC(2026, 0, 1)).at(-1) || {})) fail('v58.79 no membership set, no S&P 500 bucket');
  const row = (scope) => ({ date: '2026-10-23', breadth50: 40, fieldMeta: { breadth50: { universeScope: scope, eligible: 497 } } });
  if (!client.breadthScopeOf([row(client.SP500_BREADTH_SCOPE)]).sp500 || client.breadthScopeOf([row(producer.AIO_US_SCOPE)]).sp500 || client.breadthScopeOf([]).sp500)
    fail('v58.79 breadthScopeOf reads the latest breadth row\'s own scope');
}

{
  // The theme-stage record before 10/12 is recomputed from closes with the live rule.
  const { mergeThemeHistory, loadThemeMaps } = await import(pathToFileURL(path.join(root, 'scripts/build-scenario-state.mjs')).href);
  const { buildThemeStageBackfill, THEME_STAGE_HISTORY_SCHEMA } = await import(pathToFileURL(path.join(root, 'scripts/producer/theme-stage-backfill.mjs')).href);
  const { THEME_STAGE_RULE } = await load('src/domain/scenarios/analogs.js');
  const backfill = { schemaVersion: THEME_STAGE_HISTORY_SCHEMA, rule: THEME_STAGE_RULE, history: [
    { date: '2026-10-08', themes: { 'US:a': [1, 'leading'], 'US:b': [2, 'weak'] } },
    { date: '2026-10-12', themes: { 'US:a': [9, 'weak'], 'US:b': [3, 'weak'] } },
    { date: '2026-10-13', themes: { 'US:a': [9, 'weak'], 'US:b': [3, 'weak'] } }] };
  const recorded = [{ date: '2026-10-12', themes: { 'US:a': [1.5, 'leading'] } }, { date: '2026-10-13', themes: { 'US:a': [1.6, 'leading'] } }];
  const merged = mergeThemeHistory(recorded, backfill);
  if (merged.length !== 3 || merged[0].recomputed !== true || merged[1].themes['US:a'][1] !== 'leading' || merged[1].recomputed
    || 'US:b' in merged[2].themes || 'US:b' in merged[1].themes)
    fail(`v58.79 theme history merge: recorded days and themes win, only days before the record are filled: ${JSON.stringify(merged)}`);
  if (mergeThemeHistory(recorded, { ...backfill, rule: 'theme-stage.v0' }).length !== 2) fail('v58.79 a recomputed copy on another stage rule is ignored');
  // Two years of synthetic closes for every listed member: one recomputed day per completed session, every theme keyed.
  const maps = loadThemeMaps(root);
  const dates = [];
  for (let day = new Date(Date.UTC(2026, 9, 23)); dates.length < 300; day = new Date(day.getTime() - 86400000)) if (day.getUTCDay() % 6) dates.unshift(day.toISOString().slice(0, 10));
  const history = dates.map((date, i) => ({ date, spx: 5000 * (1 + i * 0.0005), rsp: 170 * (1 + i * 0.0004), kospi: 2500 * (1 + i * 0.0003) }));
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const syms = [...new Set([...maps.usThemes.flatMap((theme) => theme.subThemes.flatMap((sub) => sub.tickers)), ...Object.values(maps.krThemeMap).flat().map((row) => `${row.code}.KS`)])];
  const results = syms.map((sym) => { let p = 100; const drift = (rnd() - 0.45) * 0.004; return { sym, dates, adjCloses: dates.map(() => (p *= 1 + drift + (rnd() - 0.5) * 0.03)) }; });
  const out = buildThemeStageBackfill({ results, themeMaps: maps, history, sessions: 5, nowMs: Date.UTC(2026, 9, 25) });
  const keys = Object.keys(out.history.at(-1)?.themes || {});
  if (out.rule !== THEME_STAGE_RULE || out.sessions !== 5 || out.history.at(-1).date !== '2026-10-23' || keys.length !== maps.usThemes.length + Object.keys(maps.krThemeMap).length)
    fail(`v58.79 theme stage backfill: one day per completed session on the live rule, every US and KR theme: ${JSON.stringify({ rule: out.rule, sessions: out.sessions, last: out.history.at(-1)?.date, keys: keys.length })}`);
  const view = await load('src/ui/components/theme-playbook-view.js');
  const days = view.stageHistoryOf(merged, { market: 'US', id: 'a', basis: '2026-10-14', state: 'leading', ret1m: 2 }, view.RUN_DAYS);
  if (days.length !== 4 || view.stageRun(days).sessions !== 4 || !/10\/12 이전/.test(view.recomputedNote(days))) fail('v58.79 the stage run spans the whole record and names where the recomputed part ends');
  // v60.28 (테마 시나리오 미국 헬스케어 "4/6", detail "6개 중 5개"): the table painted before the consensus and calendar
  // arrived repainted only when its own request replaced a copy; a copy another screen loaded first left it stale. The
  // load now settles (even with changed=false) and the paint key says the counts read other copies.
  if (typeof view.loadTeachArtifacts !== 'function' || typeof view.teachPaintKey !== 'function' || typeof view.teachArtifactsPending !== 'function') fail('v60.28 THEME_CRITERIA_REPAINT: loadTeachArtifacts / teachPaintKey / teachArtifactsPending exported');
  else {
    const { CONSENSUS_KEY } = await load('src/data/consensus-estimates.js');
    const { EARNINGS_CALENDAR } = await load('src/data/artifact-registry.js');
    const teachRoot = { setTimeout: (fn) => fn(), fetch: async () => { throw new Error('offline'); } };
    const painted = view.teachPaintKey(teachRoot);
    if (!view.teachArtifactsPending(teachRoot)) fail('v60.28 THEME_CRITERIA_REPAINT: counts painted before the artifacts load are pending');
    teachRoot[CONSENSUS_KEY] = { generatedAt: '2026-11-17T00:00:00Z', rows: {} }; // loaded by the theme detail meanwhile
    teachRoot[EARNINGS_CALENDAR.key] = { generatedAt: '2026-11-17T00:00:00Z', earnings: [] };
    let settled = 0;
    await new Promise((resolve) => { view.loadTeachArtifacts(teachRoot, () => { settled += 1; resolve(); }, 0); setTimeout(resolve, 2000); });
    if (settled !== 1 || view.teachPaintKey(teachRoot) === painted || view.teachArtifactsPending(teachRoot)) fail(`v60.28 THEME_CRITERIA_REPAINT: the load settles once and the table repaints on copies it did not read: ${JSON.stringify({ settled, painted, now: view.teachPaintKey(teachRoot) })}`);
  }
}

{
  // Theme <-> research-library links; every id must resolve and every copied title must match.
  const links = await load('src/domain/knowledge/theme-research-links.js');
  const { lessonById } = await load('src/domain/knowledge/learning-core.js');
  const { loadThemeMaps } = await import(pathToFileURL(path.join(root, 'scripts/build-scenario-state.mjs')).href);
  const themeIds = new Set(loadThemeMaps(root).usThemes.map((theme) => theme.id));
  const guides = JSON.parse(readFileSync(path.join(root, 'public-data/atlas/domain-guides.json'), 'utf8'));
  const domainIds = new Set((guides.domains || guides.guides || []).map((row) => row.id));
  const problems = [];
  for (const [id, entry] of Object.entries(links.THEME_RESEARCH)) {
    if (!themeIds.has(id)) problems.push(`theme ${id} not in THEME_MAP`);
    for (const note of entry.notes) if (!lessonById(note) || links.NOTE_TITLES[note] !== lessonById(note).title) problems.push(`note ${note} missing or title drifted`);
    if (entry.domain && !domainIds.has(entry.domain)) problems.push(`domain ${entry.domain} not in 산업 지도`);
  }
  for (const id of themeIds) if (!(id in links.THEME_RESEARCH)) problems.push(`theme ${id} has no research entry`);
  for (const note of links.CHART_NOTES) if (lessonById(note.id)?.title !== note.title) problems.push(`chart note ${note.id} missing or title drifted`);
  if (!links.themesForNote('insurance').includes('financials') || !links.themesForDomain('domain-power-grid').includes('utilities')) problems.push('reverse lookups');
  if (problems.length) fail(`v58.79 theme research links: ${problems.join('; ')}`);
}

{
  // Rule drawings — a trendline through two confirmed swing points no close has broken since,
  // anchored VWAP from dated events, and the user's lines read against the level map.
  const draw = await load('src/domain/technical/chart-drawings.js');
  // A rising zigzag: swing lows every 20 bars climbing by 2, highs in between; the last close sits above the support.
  const bars = Array.from({ length: 160 }, (_, i) => {
    const phase = i % 20, base = 100 + i * 0.1, wave = phase < 10 ? phase : 20 - phase;
    const close = base + wave * 0.8;
    return { time: `t${i}`, open: close, high: close + 0.5, low: close - 0.5, close, volume: 1000 + i };
  });
  const lines = draw.ruleTrendLines(bars);
  if (!lines.available || !lines.support || lines.support.slopePerBar <= 0 || lines.support.touches < 3 || lines.support.status !== 'confirmed' || lines.support.value >= bars.at(-1).close)
    fail(`v58.79 rule trendline: a rising support through confirmed swing lows, confirmed by a third touch: ${JSON.stringify(lines.support)}`);
  const broken = bars.map((bar, i) => (i === 150 ? { ...bar, close: 50, low: 49.5 } : bar));
  if (draw.ruleTrendLines(broken).support?.from.index < 150 && draw.ruleTrendLines(broken).support?.to.index < 150) fail('v58.79 a close through the line breaks every line drawn before it');
  const vwap = draw.anchoredVwap([{ high: 11, low: 9, close: 10, volume: 1 }, { high: 22, low: 18, close: 20, volume: 3 }], 0);
  if (vwap?.[0] !== 10 || Math.abs(vwap[1] - 17.5) > 1e-9 || draw.anchoredVwap(bars, 999) !== null) fail('v58.79 anchored VWAP is the volume-weighted typical price from the anchor');
  const anchors = draw.vwapAnchors(bars);
  if (!anchors.some((row) => row.id === 'low6m') || anchors.some((row) => row.index >= bars.length - 1)) fail(`v58.79 VWAP anchors are dated past bars: ${JSON.stringify(anchors)}`);
  const map = { available: true, close: 100, adrPct: 2, above: [{ price: 104 }], below: [{ price: 97 }] };
  const near = draw.nearestMappedLevel(map, 98);
  if (near?.level.price !== 97 || Math.abs(near.pct - (98 / 97 - 1) * 100) > 1e-9 || Math.abs(near.vsClose + 2) > 1e-9) fail('v58.79 a user line is read against the nearest mapped level');
}

{
  // v58.79 (owner 2026-10-25, chart review): trend direction and turn, the same chart under four trading styles, the
  // reward-to-risk breakeven win rate, and the compare overlay's rebasing and period returns.
  const { analyzeChart } = await load('src/domain/technical/chart-analysis.js');
  const strat = await load('src/domain/technical/chart-strategies.js');
  const cmp = await load('src/domain/technical/chart-compare.js');
  const mk = (n, f) => Array.from({ length: n }, (_, i) => { const close = f(i); return { time: new Date(Date.UTC(2025, 0, 1) + i * 86400000).toISOString().slice(0, 10), open: close, high: close * 1.01, low: close * 0.99, close, volume: 1e6 }; });
  const up = mk(300, (i) => 100 + i * 0.5 + 6 * Math.sin(i / 6));
  const down = mk(300, (i) => 300 - i * 0.5 + 6 * Math.sin(i / 6));
  const readOf = (bars) => strat.trendRead(analyzeChart(bars, { benchmark: [], benchmarkLabel: 'S&P 500' }));
  if (readOf(up)?.direction !== 'up' || readOf(down)?.direction !== 'down') fail('v58.79 trendRead: rising and falling zigzags read as up and down');
  const turned = [...down.slice(0, -1), { ...down.at(-1), close: down.at(-1).close * 1.2, high: down.at(-1).close * 1.21 }];
  if (!/전환 시도/.test(readOf(turned)?.turn || '')) fail(`v58.79 trendRead: a close above the last swing high in a downtrend is a turn: ${readOf(turned)?.turn}`);
  const lenses = strat.strategyLenses(analyzeChart(up, { benchmark: [], benchmarkLabel: 'S&P 500' }), null, { rsi: 55 });
  if (lenses.map((lens) => lens.id).join() !== 'breakout,pullback,position,reversion' || lenses.some((lens) => !(lens.met <= lens.total) || !lens.stop || !lens.target || !lens.invalidation))
    fail('v58.79 strategyLenses: four styles, each with a count of met conditions and its own stop, target and invalidation rule');
  const byId = Object.fromEntries(lenses.map((lens) => [lens.id, lens]));
  if (!(byId.pullback.met > byId.reversion.met)) fail('v58.79 strategyLenses: a steady uptrend fits the pullback style better than the oversold style');
  if (Math.abs(strat.rewardRiskFacts(2).breakevenWinRate - 100 / 3) > 1e-9 || strat.rewardRiskFacts(1).breakevenWinRate !== 50 || strat.rewardRiskFacts(0) !== null) fail('v58.79 breakeven win rate = 1 / (1 + R)');
  const peers = cmp.chartPeers([{ name: 'AI', leaders: ['NVDA', 'AMD'], subThemes: [{ tickers: ['NVDA', 'AMD', 'AVGO', 'MRVL'] }, { tickers: ['NVDA', 'TSM'] }] }], 'nvda');
  if (peers.peers.join() !== 'TSM,AMD,AVGO,MRVL') fail(`v58.79 chartPeers: smallest sub-theme first, then the rest, self excluded: ${peers.peers}`);
  const line = cmp.rebasedLine(up, up.map((bar) => ({ ...bar, close: bar.close * 2 })));
  if (line?.points.length !== cmp.COMPARE_WINDOW || Math.abs(line.points.at(-1).value - up.at(-1).close) > 1e-9) fail('v58.79 rebasedLine: a symbol moving in proportion lands on the stock line');
  const returns = cmp.periodReturns(up);
  if (Math.abs(returns['1개월'] - (up.at(-1).close / up.at(-22).close - 1) * 100) > 1e-9 || cmp.periodReturns(up.slice(0, 30))['3개월'] !== null) fail('v58.79 periodReturns: close against the close n sessions earlier');
}

// v58.80 (first-users bundle 1): one name, one length, one number. The skeptic read the S&P 500 month as -1.5% (20) and
// -1.0% (21) and the quarter as +2.6% (62 rows) and +2.8% (63): every screen that says 3개월/1개월 measures it the same way.
{
  const { MARKET_WINDOWS, closeChange, windowLabel } = await load('src/domain/market/session/market-windows.js');
  const { indexReturns } = await load('src/domain/market/indices/benchmarks.js');
  const { homeParticipationSeries } = await load('src/ui/components/home-kpi-trend.js');
  const { buildAssetPerformance } = await load('src/ui/components/macro-board.js');
  const { RULES } = await load('src/domain/rules/thresholds.js');
  const rows = [];
  for (let t = Date.UTC(2026, 0, 2), i = 0; rows.length < 160; t += 86400000) {
    const day = new Date(t).getUTCDay();
    if (!day || day === 6) continue;
    rows.push({ date: new Date(t).toISOString().slice(0, 10), spx: 6000 * (1 + 0.002 * i + 0.01 * Math.sin(i / 5)), breadth50: 50 });
    i += 1;
  }
  const idx = indexReturns(rows, 'spx');
  const macro = buildAssetPerformance(rows).rows.find((row) => row.field === 'spx');
  const part = homeParticipationSeries(rows).spx;
  const partMove = (part.at(-1).value / part[0].value - 1) * 100;
  const near = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 1e-9;
  if (!near(idx.ret3m, closeChange(rows, 'spx', MARKET_WINDOWS.quarter)?.pct) || !near(partMove, idx.ret3m) || !near(macro?.m3, idx.ret3m)) fail(`v58.80 3개월 must be one number: ${JSON.stringify({ idx: idx.ret3m, part: partMove, macro: macro?.m3 })}`);
  if (!near(macro?.m1, idx.ret1m) || near(idx.ret1m, closeChange(rows, 'spx', MARKET_WINDOWS.rule)?.pct)) fail('v58.80 1개월 (21) is one number and is not the 20-session rule window');
  if (RULES.crossAsset.window !== MARKET_WINDOWS.rule || windowLabel(MARKET_WINDOWS.quarter) !== '3개월' || windowLabel(MARKET_WINDOWS.rule) !== '20거래일') fail('v58.80 the rule window and the labels come from one owner');
}

// v58.80 (first-users bundle 3): loading, failed and absent are three facts with one wording each, on every screen.
{
  const ds = await load('src/domain/content/data-state.js');
  if (ds.artifactState({ value: undefined }) !== 'loading' || ds.artifactState({ value: null }) !== 'absent' || ds.artifactState({ value: null, failed: true }) !== 'failed' || ds.artifactState({ value: {} }) !== 'ready') fail('v58.80 artifactState: undefined = loading, null = absent, failed wins');
  if (ds.dataStateText('loading', '실적 일정') !== '실적 일정을 불러오는 중입니다' || !/^공시 요약을 받지 못했습니다/.test(ds.dataStateText('failed', '공시 요약')) || ds.dataStateText('absent', '기록') !== '기록이 없습니다') fail('v58.80 dataStateText wording/particles');
  const entity = { id: 'NVDA', fundamentals: null };
  if (ds.entityFundamentalsState(entity, { requestedId: 'MSFT' }) !== 'loading' || ds.entityFundamentalsState(entity) !== 'failed' || ds.entityFundamentalsState({ ...entity, fundamentalsMeta: { checkedFor: 'NVDA' } }) !== 'absent' || ds.entityFundamentalsState({ ...entity, fundamentals: {} }) !== 'ready') fail('v58.80 entityFundamentalsState separates loading, failed and absent');
  const { sharedArtifactState, screenerRowsState } = await load('src/data/shared-artifacts.js');
  const fake = { __aioSharedArtifacts: { cal: { failedAt: 1, inFlight: null } } };
  if (sharedArtifactState(fake, 'cal') !== 'failed' || sharedArtifactState({}, 'cal') !== 'loading' || sharedArtifactState({ cal: {} }, 'cal') !== 'ready' || screenerRowsState({}) !== 'loading') fail('v58.80 shared artifact state');
  const { buildEarningsSchedule } = await load('src/domain/fundamental/analysis-read.js');
  const failed = buildEarningsSchedule({ symbol: 'MSFT', calendar: null, calendarState: 'failed' });
  const loading = buildEarningsSchedule({ symbol: 'MSFT', calendar: null, calendarState: 'loading' });
  if (failed?.state !== 'failed' || /미확정/.test(failed.text) || loading?.state !== 'loading' || !/불러오는 중/.test(loading.text)) fail(`v58.80 a missing calendar is not "미확정": ${JSON.stringify({ failed, loading })}`);
}

// The earnings calendar snapshot and the AI earnings reader read the registry's one shared copy, so a session
// downloads the 400 KB file once per max age; a failed first load is null and a failed refresh keeps the last good copy.
{
  const { fetchEarningsCalendarSnapshot } = await load('src/data/earnings-calendar-snapshot.js');
  const { createPublicEarningsReader } = await load('src/data/providers/earnings.js');
  const { EARNINGS_CALENDAR } = await load('src/data/artifact-registry.js');
  const artifact = {
    schemaVersion: 'earnings-calendar.v1', status: 'current-reference', generatedAt: '2026-11-10T00:00:00Z',
    weekStart: '2026-11-09', weekEnd: '2026-11-15', source: 'Fixture', sourceUrl: 'https://example.test/cal',
    earnings: [{ symbol: 'NVDA', date: '2026-11-12' }], ipos: [{ symbol: 'NEWC', date: '2026-11-13' }],
    largeCapCoverage: { unconfirmed: ['AAPL'] }
  };
  const text = JSON.stringify(artifact);
  const fakeRoot = (okFn) => {
    const r = { calls: 0 };
    r.fetch = async () => { r.calls += 1; return okFn(r.calls) ? { ok: true, status: 200, headers: { get: () => String(Buffer.byteLength(text)) }, text: async () => text, json: async () => JSON.parse(text) } : { ok: false, status: 503 }; };
    r.fetchWithTimeout = (url, options) => r.fetch(url, options); // the boot global a direct reader would use
    return r;
  };
  const good = fakeRoot(() => true);
  const first = await fetchEarningsCalendarSnapshot({ root: good });
  const second = await fetchEarningsCalendarSnapshot({ root: good });
  if (good.calls !== 1) fail(`v59.94: two earnings calendar snapshot reads made ${good.calls} requests, expected 1`);
  const want = { earnings: artifact.earnings, ipos: artifact.ipos, weekStart: '2026-11-09', weekEnd: '2026-11-15', generatedAt: '2026-11-10T00:00:00Z', source: 'Fixture', sourceUrl: 'https://example.test/cal', unconfirmed: ['AAPL'] };
  if (JSON.stringify(first) !== JSON.stringify(want) || JSON.stringify(second) !== JSON.stringify(want)) fail(`v59.94: earnings calendar snapshot shape changed ${JSON.stringify(first)}`);
  const ai = await createPublicEarningsReader(good)('NVDA', '2026-11-09', '2026-11-20');
  if (good.calls !== 1 || ai?.length !== 1 || ai[0].date !== '2026-11-12' || ai[0].source !== 'Fixture') fail(`v59.94: the AI earnings reader must reuse the shared copy ${JSON.stringify({ calls: good.calls, ai })}`);
  const down = fakeRoot(() => false);
  if (await fetchEarningsCalendarSnapshot({ root: down }) !== null) fail('v59.94: a failed first earnings calendar load must read null');
  const flaky = fakeRoot((n) => n === 1);
  await fetchEarningsCalendarSnapshot({ root: flaky });
  flaky.__aioSharedArtifacts[EARNINGS_CALENDAR.key].loadedAt = 0; // the copy is past its max age
  const kept = await fetchEarningsCalendarSnapshot({ root: flaky });
  if (flaky.calls !== 2 || JSON.stringify(kept) !== JSON.stringify(want)) fail(`v59.94: a failed refresh must keep the last good earnings snapshot ${JSON.stringify({ calls: flaky.calls, kept })}`);
}

// v58.80 (first-users bundle 6): one reader for typed numbers — refusals carry a reason, nothing is silently emptied.
{
  const { readNumericInput, NUMERIC_LIMITS } = await load('src/domain/shared/numeric-input.js');
  const spec = { label: '달러 현금', min: 0, max: NUMERIC_LIMITS.cash.USD };
  const cases = { '-100': false, '1e309': false, '99999999999999999999': false, abc: false, '1,000': 1000, ' 12.5 ': 12.5, '': null };
  for (const [raw, want] of Object.entries(cases)) {
    const read = readNumericInput(raw, spec);
    if (want === false ? read.ok || !read.reason : !read.ok || read.value !== want) fail(`v58.80 readNumericInput(${JSON.stringify(raw)}) -> ${JSON.stringify(read)}`);
  }
  if (readNumericInput('', { ...spec, badInput: true }).ok || readNumericInput('2017.5', { label: '시작 연도', integer: true }).ok) fail('v58.80 badInput and integer refusals');
  if (!/^달러 현금은 0 이상/.test(readNumericInput('-1', spec).reason)) fail('v58.80 refusal names its field with the right particle');
}

// One slot for the floating layers — opening a second popover closes the first, and the
// body class that moves 맨 위로 aside follows the slot.
{
  const { claimPopover, releasePopover, openPopoverCount, placePopover } = await load('src/ui/components/popover.js');
  const { placeTermPopover } = await load('src/ui/components/term-marks.js');
  const classes = new Set();
  const doc = { body: { classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } } };
  const closed = [];
  const closeA = () => { closed.push('A'); releasePopover(doc, closeA); };
  const closeB = () => { closed.push('B'); releasePopover(doc, closeB); };
  claimPopover(doc, closeA);
  claimPopover(doc, closeA);
  claimPopover(doc, closeB);
  if (closed.join() !== 'A' || openPopoverCount() !== 1 || !classes.has('aio-popover-open')) fail(`v58.80 a second popover closes the first: ${closed.join()}`);
  closeB();
  if (openPopoverCount() !== 0 || classes.has('aio-popover-open')) fail('v58.80 closing the open popover clears the slot and the body class');
  if (placeTermPopover !== placePopover) fail('v58.80 the term popover uses the shared placement rule');
  { const at = placePopover({ left: 312, right: 334, top: 259, bottom: 279, width: 22, height: 20 }, { width: 320, height: 90 }, { width: 1440, height: 900 }); if (at.left !== 312 || at.top !== 285) fail(`v59.70 (screen review #27) the popover starts at its term, not centred back over the sidebar: ${JSON.stringify(at)}`); }
  { const at = placePopover({ left: 1400, right: 1430, top: 259, bottom: 279, width: 30, height: 20 }, { width: 320, height: 90 }, { width: 1440, height: 900 }); if (at.left !== 1440 - 320 - 8) fail(`v59.70 the popover stays inside the right edge: ${JSON.stringify(at)}`); }
  {
    // Shared behaviours. Escape closes the top layer only; a segmented group moves by arrow keys and wraps.
    const { openLayer, openLayerCount } = await load('src/ui/behaviors/layers.js');
    const { rovingTarget } = await load('src/ui/behaviors/roving.js');
    const listeners = [];
    const doc = { body: {}, activeElement: null, addEventListener: (type, fn) => { if (type === 'keydown') listeners.push(fn); } };
    const layerRoot = () => ({ ownerDocument: doc, tabIndex: -1, querySelectorAll: () => [], contains: () => false });
    const closed = [];
    const closeLower = openLayer({ root: layerRoot(), documentRef: doc, onDismiss: () => { closed.push('lower'); closeLower(); } });
    const closeUpper = openLayer({ root: layerRoot(), documentRef: doc, onDismiss: () => { closed.push('upper'); closeUpper(); } });
    const escape = () => { const event = { key: 'Escape', defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }; listeners.forEach((fn) => fn(event)); return event; };
    if (listeners.length !== 1) fail('v60.05 the layer stack keeps one key listener per document: ' + listeners.length);
    const first = escape();
    if (closed.join() !== 'upper' || !first.defaultPrevented || openLayerCount(doc) !== 1) fail('v60.05 one Escape closes the top layer only: ' + closed.join());
    escape();
    if (closed.join() !== 'upper,lower' || openLayerCount(doc) !== 0) fail('v60.05 the next Escape reaches the layer below: ' + closed.join());
    if (escape().defaultPrevented) fail('v60.05 Escape with no layer open is left to the page');
    if (rovingTarget('ArrowRight', 2, 3) !== 0 || rovingTarget('ArrowLeft', 0, 3) !== 2) fail('v60.05 roving focus wraps at both ends');
    if (rovingTarget('ArrowRight', 0, 3, { rtl: true }) !== 2) fail('v60.05 roving focus follows right-to-left');
    if (rovingTarget('Home', 2, 3) !== 0 || rovingTarget('End', 0, 3) !== 2) fail('v60.05 Home and End reach the ends');
    if (rovingTarget('ArrowDown', 0, 3) !== -1 || rovingTarget('ArrowDown', 0, 3, { vertical: true }) !== 1) fail('v60.05 a horizontal group leaves Up and Down to the page');
    // A popover layer: a press outside its root and trigger closes it; a press inside either does not.
    const pointerListeners = [];
    const popDoc = { body: {}, addEventListener: (type, fn) => { if (type === 'pointerdown') pointerListeners.push(fn); } };
    const inside = {}, onTrigger = {}, elsewhere = {};
    let dismissed = 0;
    const closePop = openLayer({ root: { contains: (node) => node === inside }, trigger: { contains: (node) => node === onTrigger }, modal: false, outside: true, documentRef: popDoc, onDismiss: () => { dismissed += 1; closePop(); } });
    pointerListeners.forEach((fn) => fn({ target: inside }));
    pointerListeners.forEach((fn) => fn({ target: onTrigger }));
    if (dismissed !== 0) fail('v60.05 a press inside a popover or on its trigger keeps it open');
    pointerListeners.forEach((fn) => fn({ target: elsewhere }));
    pointerListeners.forEach((fn) => fn({ target: elsewhere }));
    if (dismissed !== 1 || openLayerCount(popDoc) !== 0) fail('v60.05 a press outside closes the popover once: ' + dismissed);
    const { nextOptionIndex } = await load('src/ui/behaviors/listbox.js');
    if (nextOptionIndex('ArrowDown', -1, 4) !== 0 || nextOptionIndex('ArrowUp', -1, 4) !== 3) fail('v60.05 the first arrow enters the option list at its near end');
    if (nextOptionIndex('ArrowDown', 3, 4) !== 0 || nextOptionIndex('ArrowUp', 0, 4) !== 3) fail('v60.05 the option highlight wraps');
    if (nextOptionIndex('ArrowDown', -1, 0) !== -1) fail('v60.05 an empty option list has no highlight');
    // A popover claimed twice by the same closer keeps one layer, so Escape is free again after release.
    {
      const { claimPopover, releasePopover } = await load('src/ui/components/popover.js');
      const keys = [];
      const claimDoc = { body: { classList: { add() {}, remove() {} } }, addEventListener: (type, fn) => { if (type === 'keydown') keys.push(fn); } };
      const closer = () => {};
      claimPopover(claimDoc, closer);
      claimPopover(claimDoc, closer);
      releasePopover(claimDoc, closer);
      const event = { key: 'Escape', defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
      keys.forEach((fn) => fn(event));
      if (openLayerCount(claimDoc) !== 0 || event.defaultPrevented) fail('v60.06 a popover claimed twice leaves no layer behind: ' + openLayerCount(claimDoc));
      // The user's dismissal is its own callback: Escape restores focus, a takeover by another popover does not.
      const calls = [];
      claimPopover(claimDoc, () => calls.push('quiet'), { dismiss: () => calls.push('dismiss') });
      keys.forEach((fn) => fn({ key: 'Escape', preventDefault() {} }));
      if (calls.join() !== 'dismiss') fail('v60.06 Escape on a popover runs its dismiss callback: ' + calls.join());
    }
    // A layer opened over a modal one is usable: the lower layer's inert flag comes off the new root and returns after.
    {
      const noListeners = { body: {}, addEventListener() {} };
      const body = noListeners.body;
      const node = (parent) => ({ parentElement: parent, inert: false, isConnected: true, id: '', children: [], querySelectorAll: () => [], contains: () => false, hasAttribute: () => false });
      const lower = node(body), upper = node(body), page = node(body);
      body.children = [lower, upper, page];
      const closeLowerModal = openLayer({ root: lower, documentRef: noListeners, focus: false, onDismiss() {} });
      if (!upper.inert || !page.inert || lower.inert) fail('v60.06 a modal layer makes its siblings inert');
      const closeUpperModal = openLayer({ root: upper, documentRef: noListeners, focus: false, onDismiss() {} });
      if (upper.inert || !lower.inert) fail('v60.06 a layer opened over a modal is not inert, and the modal under it is');
      closeUpperModal();
      if (!upper.inert || lower.inert) fail('v60.06 closing the upper layer gives the lower modal its page back');
      closeLowerModal();
      if (upper.inert || page.inert) fail('v60.06 closing the last modal leaves nothing inert');
    }
    // Tab stays inside the nearest modal layer even when a popover sits on top, and Shift+Tab from the root wraps.
    {
      const keys = [];
      const tabDoc = { body: {}, activeElement: null, addEventListener: (type, fn) => { if (type === 'keydown') keys.push(fn); } };
      const focused = [];
      const item = (name) => ({ name, tabIndex: 0, closest: () => null, getClientRects: () => [1], focus() { focused.push(name); tabDoc.activeElement = this; } });
      const first = item('first'), last = item('last');
      const sheet = { isConnected: true, tabIndex: -1, querySelectorAll: () => [first, last], contains: (n) => n === first || n === last || n === sheet };
      const closeSheet = openLayer({ root: sheet, documentRef: tabDoc, inert: false, focus: false, onDismiss() {} });
      const closeTip = openLayer({ documentRef: tabDoc, modal: false, onDismiss() {} });
      tabDoc.activeElement = last;
      const forward = { key: 'Tab', shiftKey: false, prevented: false, preventDefault() { this.prevented = true; } };
      keys.forEach((fn) => fn(forward));
      if (!forward.prevented || focused.join() !== 'first') fail('v60.06 Tab wraps inside the modal under a popover: ' + focused.join());
      tabDoc.activeElement = sheet;
      keys.forEach((fn) => fn({ key: 'Tab', shiftKey: true, preventDefault() {} }));
      if (focused.join() !== 'first,last') fail('v60.06 Shift+Tab from the sheet itself goes to its last control: ' + focused.join());
      closeTip(); closeSheet();
      // A layer whose root left the document is dropped instead of swallowing keys.
      const gone = { isConnected: false, querySelectorAll: () => [], contains: () => false };
      openLayer({ root: gone, documentRef: tabDoc, inert: false, focus: false, onDismiss() { fail('v60.06 a detached layer is not dismissed'); } });
      const stray = { key: 'Escape', defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
      keys.forEach((fn) => fn(stray));
      if (stray.defaultPrevented || openLayerCount(tabDoc) !== 0) fail('v60.06 a layer whose root is detached is dropped');
    }
    {
      if (existsSync(path.join(root, 'src/ui/components/page-outline.js'))) fail('v60.09 the section-jump row is gone: every long screen is cut into views');
      const { topicName } = await load('src/domain/macro/macro-chapters.js');
      if (topicName('물가 — PCE · CPI') !== '물가' || topicName('성장 · 소비 · 한국') !== '성장 · 소비 · 한국') fail('v60.08 the topic picker shows the name before the dash');
      const { toastDuration, toastPriority, TOAST_MIN_MS, TOAST_MAX_MS } = await load('src/ui/behaviors/toast.js');
      if (toastDuration('저장했습니다') !== TOAST_MIN_MS || toastDuration('가'.repeat(400)) !== TOAST_MAX_MS) fail('v60.06 a toast stays between its floor and ceiling');
      if (toastDuration('가'.repeat(60)) <= TOAST_MIN_MS) fail('v60.06 a longer toast stays longer');
      const { signMark, directionColor } = await load('src/domain/shared/number.js');
      if (signMark(0.004, 2) !== '' || signMark(-0.4, 0) !== '' || signMark(-0.6, 0) !== '-' || signMark(12, 0) !== '+') fail('v60.07 an amount that rounds to zero carries no sign');
      if (directionColor(-0.004, 2, 'n') !== 'n' || directionColor(1, 1) !== 'var(--color-data-up)') fail('v60.07 the colour follows the printed value');
      if (toastPriority('포트폴리오를 저장하지 못했습니다') !== 'assertive' || toastPriority('관심 종목에 추가했습니다') !== 'polite') fail('v60.06 a failure toast is announced at once');
    }
  }
  // run-5: after a route change hover waits for a real pointer move (a synthetic move has no movement).
  const { watchScroll, hoverSuppressed } = await load('src/ui/components/popover.js');
  const listeners = {};
  const win = { performance: { now: () => 1e6 }, addEventListener: (type, fn) => { listeners[type] = fn; } };
  watchScroll(win);
  if (hoverSuppressed(win)) fail('v58.80 hover is allowed before any scroll or navigation');
  listeners.hashchange();
  listeners.pointermove({ movementX: 0, movementY: 0 });
  if (!hoverSuppressed(win)) fail('v58.80 a route change suppresses hover until the pointer really moves');
  listeners.pointermove({ movementX: 3, movementY: 0 });
  if (hoverSuppressed(win)) fail('v58.80 a real pointer move lifts the navigation hover suppression');
}

// Company selection keeps its session subject without writing the retired recent-search store.
// The sentence parser names only the refusal that applied; the stock watch line names its benchmark.
{
  const { readSavedStockSubject } = await load('src/data/stock-subject-store.js');
  const { setStockSubject } = await load('src/ui/navigation/route-hubs.js');
  const store = new Map([['aio_fund_recent', JSON.stringify(['AAPL', 'MSFT'])]]);
  const session = new Map();
  let persistentWrites = 0;
  const fakeRoot = { localStorage: { getItem: (key) => store.get(key) ?? null, setItem: () => { persistentWrites++; } },
    sessionStorage: { getItem: (key) => session.get(key) ?? null, setItem: (key, value) => session.set(key, value) } };
  setStockSubject({ root: fakeRoot, documentRef: { dispatchEvent() {} }, symbol: 'MSFT', name: 'Microsoft' });
  if (readSavedStockSubject(fakeRoot)?.symbol !== 'MSFT' || persistentWrites || store.get('aio_fund_recent') !== JSON.stringify(['AAPL', 'MSFT'])) fail('v59.52 selection persists the session subject and leaves retired recent history untouched');
  const { parseConditionText } = await load('src/domain/screener/condition-text-parser.js');
  const orRead = parseConditionText('PER 10 이하 또는 ROE 20 이상');
  if (JSON.stringify(orRead.reasons) !== '["or"]') fail(`v58.80 an OR sentence names only the OR reason: ${JSON.stringify(orRead.reasons)}`);
  const { buildWatchList } = await load('src/domain/fundamental/stock-lens.js');
  const watch = buildWatchList({ row: { ret3m: 10 }, benchmarkRet3m: 3.1, benchmarkLabel: 'S&P 500(SPY, 배당 포함)' });
  if (!watch.find((item) => item.id === 'relative')?.now.includes('S&P 500(SPY, 배당 포함) +3.1%')) fail('v58.80 the relative-strength line names the benchmark basis it compares against');
}

// v58.80 (first-users R2-27, owner-delegated colour rule): the direction colour follows the printed sign.
{
  const { directionOf, signedText } = await load('src/domain/shared/number.js');
  const cases = [[0.04, 1, null], [-0.04, 1, null], [0.05, 1, 'up'], [-0.004, 2, null], [-0.006, 2, 'down'], [null, 1, null], ['1.2', 1, 'up']];
  for (const [value, digits, want] of cases) if (directionOf(value, digits) !== want) fail(`v58.80 directionOf(${value}, ${digits}) -> ${directionOf(value, digits)}`);
  if (signedText(0.04, 1) !== '0.0' || directionOf(0.04, 1) !== null) fail('v58.80 an unsigned "0.0" carries no direction colour');
}

// The critical-data gate holds screener work until data.json and history arrive (or the
// fallback fires), runs it at once for a rows-first screen, and the <head> prefetch is taken once and never when stale.
{
  const { createCriticalDataGate, ROWS_FIRST_ROUTES } = await load('src/app/critical-data-gate.js');
  const { takeBootPrefetch } = await load('src/data/boot-prefetch.js');
  let ready = false; let notify = null; let fallback = null; const ran = [];
  const gate = createCriticalDataGate({ isReady: () => ready, subscribe: (fn) => { notify = fn; return () => { notify = null; }; }, schedule: (fn) => { fallback = fn; } });
  const task = () => ran.push('screener');
  gate.run(task); gate.run(task);
  if (ran.length || gate.open) fail('v58.80 the gate holds work until the critical artifacts arrive');
  gate.run(() => ran.push('rows-first'), { now: true });
  ready = true; notify();
  if (ran.join() !== 'rows-first,screener' || !gate.open) fail(`v58.80 a queued task runs once when both artifacts land: ${ran.join()}`);
  const late = createCriticalDataGate({ isReady: () => false, subscribe: () => null, schedule: (fn) => { fallback = fn; } });
  const lateRan = []; late.run(() => lateRan.push(1)); fallback();
  if (lateRan.length !== 1 || !ROWS_FIRST_ROUTES.has('screener') || ROWS_FIRST_ROUTES.has('home')) fail('v58.80 the fallback releases the gate; 오늘 is not a rows-first screen');
  // A failed core read settles the gate, so the held screener read starts at once instead of after the 20 s
  // fallback (history+data refused: old code made no screener request in 12 s, new code at ~2.9 s).
  {
    const gateModule = await load('src/app/critical-data-gate.js');
    const settled = gateModule.coreReadsSettled;
    if (typeof settled !== 'function') fail('v59.70 critical-data-gate exports coreReadsSettled');
    else {
      const cases = [
        [{}, false],
        [{ _serverDataMeta: {}, __aioHistoryLoadState: 'loading' }, false],
        [{ _serverDataMeta: {}, __aioHistoryLoadState: 'failed' }, true],
        [{ __aioServerDataLoadState: 'empty', _aioHistory: [1] }, true],
        [{ __aioServerDataLoadState: 'failed', __aioHistoryLoadState: 'failed' }, true],
        [{ _serverDataMeta: {}, _aioHistoryMeta: {} }, true]
      ];
      for (const [state, want] of cases) if (settled(state) !== want) fail(`v59.70 coreReadsSettled(${JSON.stringify(state)}) should be ${want}`);
    }
    const bootSource = readFileSync(path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'src/app/bootstrap.js'), 'utf8');
    const gateBlock = bootSource.slice(bootSource.indexOf('createCriticalDataGate({'), bootSource.indexOf('createCriticalDataGate({') + 900);
    if (!/isReady:\s*\(\)\s*=>\s*coreReadsSettled\(root\)/.test(gateBlock) || !gateBlock.includes("'aio:serverDataFailed'") || !gateBlock.includes("'aio:historyFailed'")) {
      fail('v59.70 bootstrap opens the critical-data gate on a settled read (coreReadsSettled) and listens to aio:serverDataFailed / aio:historyFailed');
    }
  }
  const res = Promise.resolve({ ok: true });
  const root = { __aioBootPrefetch: { data: { url: 'x', minute: 42, at: 1000, res } } };
  const first = takeBootPrefetch(root, 'data', { now: 2000 });
  if (first?.response !== res || first.minute !== 42 || takeBootPrefetch(root, 'data', { now: 2000 }) !== null) fail('v58.80 the boot prefetch is taken once');
  const stale = { __aioBootPrefetch: { data: { minute: 1, at: 0, res } } };
  if (takeBootPrefetch(stale, 'data', { now: 6 * 60 * 1000 }) !== null) fail('v58.80 a prefetch older than five minutes is not used');
}

// RSI and period-return sentences become conditions; a bare number is reported, never guessed.
{
  const { parseConditionText } = await load('src/domain/screener/condition-text-parser.js');
  const { evaluateCondition } = await load('src/domain/screener/custom-conditions.js');
  const ids = (text) => parseConditionText(text).conditions.map((c) => `${c.id}:${c.value}${c.strict ? '!' : ''}`).join(',');
  const cases = { 'RSI 30 이하': 'rsi-max:30', '3개월 수익률 20% 이상': 'ret3m-min:20', '1개월 수익률 -5% 이하': 'ret1m-max:-5', '과매도': 'rsi-max:30', '3개월 수익률 20% 미만': 'ret3m-max:20!', 'RSI 30': '' };
  for (const [text, want] of Object.entries(cases)) if (ids(text) !== want) fail(`v58.80 parse "${text}" -> ${ids(text)}`);
  if (parseConditionText('RSI 30').unknown !== 'RSI 30') fail('v58.80 a bare RSI number is reported back');
  const row = { rsi: 28, ret3m: 21 };
  const read = (r, field) => r[field];
  if (evaluateCondition({ id: 'rsi-max', value: 30 }, row, read) !== true && evaluateCondition({ id: 'rsi-max', value: 30 }, row, read)?.pass !== true) fail('v58.80 rsi-max keeps RSI 28');
}

// v59.44 (X bookmarks 10/30, "the market is pricing cash"): FCF margin and capex ÷ revenue from the latest filed fiscal
// year; financials and a year past the filing budget are left out; the sentences parse to the two conditions.
{
  const { cashMetrics } = await load('src/domain/fundamental/cash-metrics.js');
  const { parseConditionText } = await load('src/domain/screener/condition-text-parser.js');
  const { evaluateCondition } = await load('src/domain/screener/custom-conditions.js');
  const nowMs = Date.parse('2026-10-30T00:00:00Z');
  const years = [{ periodEnd: '2024-12-31', revenue: 350018e6, operatingCashFlow: 125299e6, capex: 52535e6 }, { periodEnd: '2025-12-31', revenue: 402836e6, operatingCashFlow: 164713e6, capex: 91447e6 }];
  const read = cashMetrics(years, { sic: 7370, nowMs });
  if (read?.fcfMargin !== 18.2 || read?.capexIntensity !== 22.7 || read?.periodEnd !== '2025-12-31') fail(`v59.44 cash metrics read the latest year (${JSON.stringify(read)})`);
  if (cashMetrics(years, { sic: 6022, nowMs }) !== null) fail('v59.44 cash metrics leave banks out');
  if (cashMetrics(years.slice(0, 1), { nowMs }) !== null) fail('v59.44 cash metrics refuse a year past the filing budget');
  const ids = (text) => parseConditionText(text).conditions.map((c) => `${c.id}:${c.value}`).join(',');
  if (ids('FCF 마진 10% 이상') !== 'fcf-margin-min:10' || ids('설비투자 매출의 15% 이하') !== 'capex-intensity-max:15' || ids('순이익률 10% 이상') !== 'margin-min:10') fail(`v59.44 cash sentences parse (${ids('FCF 마진 10% 이상')} / ${ids('설비투자 매출의 15% 이하')})`);
  const pick = (r, field) => r[field];
  if (evaluateCondition({ id: 'fcf-margin-min', value: 10 }, read, pick) !== true || evaluateCondition({ id: 'capex-intensity-max', value: 15 }, read, pick) !== false) fail('v59.44 cash conditions judge the read');
}

// The cost-comparison words have one owner, read by the screens and the AI prompts alike.
{
  const { CHOICE_WORDS } = await load('src/domain/content/choice-words.js');
  const walk = (dir) => readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? walk(`${dir}/${entry.name}`) : entry.name.endsWith('.js') ? [`${dir}/${entry.name}`] : []);
  const literal = walk('src').filter((file) => file !== 'src/domain/content/choice-words.js' && Object.values(CHOICE_WORDS).some((word) => readFileSync(path.join(root, file), 'utf8').includes(word)));
  if (CHOICE_WORDS.favored !== '비용이 작은 쪽' || literal.length) fail(`v58.80 choice words are written only in choice-words.js: ${literal.join(', ')}`);
}

// The holding form is read in src; the first refused field takes focus and is marked.
{
  const { readHoldingInputs } = await load('src/ui/components/input-check.js');
  const fakeForm = (values) => {
    const nodes = new Map();
    const doc = { getElementById: (id) => nodes.get(id) || null, createElement: () => ({ id: '', className: '', textContent: '', setAttribute() {}, remove() { nodes.delete(this.id); } }) };
    for (const [id, value] of Object.entries(values)) {
      const attrs = new Map();
      nodes.set(id, { id, value, ownerDocument: doc, focused: false, validity: { badInput: false }, setAttribute: (k, v) => attrs.set(k, v), removeAttribute: (k) => attrs.delete(k), getAttribute: (k) => attrs.get(k) ?? null, focus() { this.focused = true; }, closest: () => null, insertAdjacentElement: (_, note) => nodes.set(note.id, note) });
    }
    return doc;
  };
  const ok = readHoldingInputs(fakeForm({ 'pf-add-ticker': 'nvda', 'pf-add-qty': '10', 'pf-add-cost': '1,200.5' }));
  if (!ok.ok || ok.qty !== 10 || ok.cost !== 1200.5) fail(`v58.80 holding form reads quantity and cost: ${JSON.stringify(ok)}`);
  const zero = fakeForm({ 'pf-add-ticker': 'NVDA', 'pf-add-qty': '0', 'pf-add-cost': '5' });
  const zeroRead = readHoldingInputs(zero);
  if (zeroRead.ok || zeroRead.reason !== '수량은 0보다 커야 합니다.' || !zero.getElementById('pf-add-qty').focused || zero.getElementById('pf-add-qty').getAttribute('aria-invalid') !== 'true') fail(`v58.80 a zero quantity is refused on its field: ${JSON.stringify(zeroRead)}`);
  const huge = readHoldingInputs(fakeForm({ 'pf-add-ticker': 'NVDA', 'pf-add-qty': '1', 'pf-add-cost': '1e12' }));
  const blank = readHoldingInputs(fakeForm({ 'pf-add-ticker': '  ', 'pf-add-qty': '1', 'pf-add-cost': '1' }));
  if (huge.ok || !/매수 단가는 1,000,000,000 이하/.test(huge.reason) || blank.ok || !/종목/.test(blank.reason)) fail(`v58.80 holding refusals: ${JSON.stringify({ huge, blank })}`);
}

// The cash box says who owns it (data-cash-entry). The render paints only a box nobody owns; a refused box keeps
// the typed text and its note until it is checked again, a written one goes back to the render, a focused one is left alone.
{
  const { paintCashBox, checkCashEntry } = await load('src/ui/panels/portfolio-cash-entry.js');
  const doc = { activeElement: null, getElementById: () => null, createElement: () => ({ id: '', textContent: '', setAttribute() {}, remove() {} }) };
  const attrs = new Map();
  const box = { id: 'pf-cash-usd-input', value: '-100', dataset: { currency: 'USD', cashEntry: 'saving' }, ownerDocument: doc, validity: { badInput: false }, setAttribute: (k, v) => attrs.set(k, v), removeAttribute: (k) => attrs.delete(k), getAttribute: (k) => attrs.get(k) ?? null, closest: () => null, insertAdjacentElement() {} };
  const whileSaving = paintCashBox(box, 1200);
  const refusal = checkCashEntry(box, { value: '-100', badInput: false });
  const afterRefusal = paintCashBox(box, 1200);
  if (whileSaving || afterRefusal || refusal.ok || box.value !== '-100' || box.dataset.cashEntry !== 'refused' || attrs.get('aria-invalid') !== 'true')
    fail(`v59.92 a cash box being saved or refused is not repainted with the stored amount: ${JSON.stringify({ whileSaving, afterRefusal, value: box.value, mark: box.dataset.cashEntry })}`);
  box.value = '700';
  box.dataset.cashEntry = 'saving';
  const accepted = checkCashEntry(box, { value: '700', badInput: false });
  const repainted = paintCashBox(box, 700);
  doc.activeElement = box;
  const typing = paintCashBox(box, 5);
  if (!accepted.ok || accepted.value !== 700 || 'cashEntry' in box.dataset || !repainted || typing || box.value !== '700' || attrs.has('aria-invalid'))
    fail(`v59.92 an accepted cash amount hands the box back to the render, and a focused box is left alone: ${JSON.stringify({ accepted, repainted, typing, value: box.value })}`);
}

// The screener star and 포트폴리오 관심 종목 share one store; the old star array is folded in once.
{
  const { readWatchlistSymbols, toggleWatchlistSymbol, LEGACY_STAR_KEY, WATCHLISTS_KEY } = await load('src/data/watchlist-store.js');
  const mem = new Map([[LEGACY_STAR_KEY, JSON.stringify(['NVDA'])], [WATCHLISTS_KEY, JSON.stringify([{ id: 'a', name: '반도체', tickers: [{ sym: 'MU' }] }])]]);
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  if (readWatchlistSymbols(storage, 1).join() !== 'MU,NVDA' || mem.has(LEGACY_STAR_KEY)) fail('v58.80 legacy star folded into the 관심 종목 list once');
  const added = toggleWatchlistSymbol(storage, 'AAPL', 2);
  if (!added.added || added.listName !== '반도체' || !added.watchlist.includes('AAPL')) fail(`v58.80 star adds to the chosen list: ${JSON.stringify(added)}`);
  const removed = toggleWatchlistSymbol(storage, 'MU', 3);
  if (removed.added || removed.watchlist.includes('MU')) fail('v58.80 un-star removes the symbol from every list');
  const empty = new Map();
  const bare = { getItem: (k) => (empty.has(k) ? empty.get(k) : null), setItem: (k, v) => empty.set(k, String(v)), removeItem: (k) => empty.delete(k) };
  if (toggleWatchlistSymbol(bare, 'MSFT', 4).listName !== '관심 종목') fail('v58.80 star with no list makes "관심 종목"');
  { // A symbol in two lists, or with a memo, is not removed by the star: both lists and both memos stay.
    const two = new Map([[WATCHLISTS_KEY, JSON.stringify([{ id: 'a', name: '반도체', tickers: [{ sym: 'NVDA', note: '실적 뒤 재확인' }, { sym: 'MU', note: '메모' }] }, { id: 'b', name: 'AI', tickers: [{ sym: 'NVDA', note: '수주 확인' }] }])]]);
    const twoStore = { getItem: (k) => (two.has(k) ? two.get(k) : null), setItem: (k, v) => two.set(k, String(v)), removeItem: (k) => two.delete(k) };
    const before = two.get(WATCHLISTS_KEY);
    const held = toggleWatchlistSymbol(twoStore, 'NVDA', 5);
    const memo = toggleWatchlistSymbol(twoStore, 'MU', 6);
    if (!held.kept || held.heldIn.join() !== '반도체,AI' || !memo.kept || memo.withMemo !== true || two.get(WATCHLISTS_KEY) !== before) fail(`v60.70 the star keeps a symbol held in several lists or with a memo: ${JSON.stringify([held, memo])}`);
  }
  // The portfolio list CRUD shares this store; a list with no tickers array is repaired, not dropped (and so deleted).
  const { readWatchlists, writeWatchlists } = await load('src/data/watchlist-store.js');
  const kept = new Map([[WATCHLISTS_KEY, JSON.stringify([{ id: 'a', name: 'x', tickers: [{ sym: 'MU' }] }, { id: 'b', name: 'old' }, null])], [LEGACY_STAR_KEY, JSON.stringify(['NVDA'])]]);
  const keptStore = { getItem: (k) => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
  const lists = readWatchlists(keptStore, 5);
  if (lists.map((l) => l.id + ':' + l.tickers.map((t) => t.sym).join('/')).join() !== 'a:MU/NVDA,b:' || !writeWatchlists(keptStore, lists) || JSON.parse(kept.get(WATCHLISTS_KEY)).length !== 2) fail(`v59.42 one watchlist store keeps a list without tickers: ${JSON.stringify(lists)}`);
}

// The AI question cues match English words whole (no 'per' in "operating", 'now' in "know", 'hold' in
// "threshold") and Korean cues as substrings, as before.
{
  const c = await load('src/ai/intent/question-cues.js');
  const wrong = [
    [c.asksSimpleCue('What is the operating margin?'), false], [c.asksSimpleCue('삼성전자 PER이 뭐야'), true],
    [c.looksFreshCue('I know corporate bonds'), false], [c.looksFreshCue('오늘 시장 상황'), true], [c.looksFreshCue('rates this week'), true],
    [c.asksDecisionCue('the 50-day threshold'), false], [c.asksDecisionCue('NVDA 지금 사도 돼?'), true], [c.asksDecisionCue('hold or trim MSFT'), true],
    [c.asksMissingCue('데이터가 없어요'), true], [c.asksEvidenceCue('이 숫자 출처'), true]
  ].map(([got, want], i) => (got === want ? null : i)).filter((i) => i != null);
  if (wrong.length) fail(`v59.42 question cues: cases ${wrong.join(',')} wrong`);
}

// v58.80 (first-users F01, run-5 phone): the static shell paints the produced verdict; the record is the shared interpretation's
// regime fields only (the shell's request order is driven in verify-aio today).
{
  const { todayVerdictFrom } = await import(new URL('./build-scenario-state.mjs', import.meta.url));
  if (todayVerdictFrom({ available: false, overall: '판정 대기' }, 'x') !== null) fail('v58.80 F01 no verdict record without an available regime');
  const record = todayVerdictFrom({ available: true, overall: '다소 부담', asOf: '2026-10-23', heroLine: '한 줄', holdReason: null, counts: { burden: 3 }, axes: [1] }, '2026-10-26T00:00:00Z');
  if (record?.overall !== '다소 부담' || record.asOf !== '2026-10-23' || 'axes' in record || record.schemaVersion !== 'today-verdict.v1') fail(`v58.80 F01 verdict record fields: ${JSON.stringify(record)}`);
  // The record names the model that wrote it; a record from other code is stale-model (named),
  // the same model with another verdict is a mismatch (a defect), never silent.
  const { verdictModelFingerprint, verdictRecordStatus, verdictModelFiles } = await import(new URL('./lib/verdict-model.mjs', import.meta.url));
  const liveModel = verdictModelFingerprint();
  const stamped = todayVerdictFrom({ available: true, overall: '혼조', asOf: '2026-11-13', heroLine: '한 줄', counts: { favorable: 1, neutral: 3, burden: 2, unknown: 0 } }, 'x', liveModel);
  const regimeNow = { asOf: '2026-11-13', overall: '혼조', heroLine: '한 줄', counts: { favorable: 1, neutral: 3, burden: 2, unknown: 0 } };
  if (stamped?.model !== liveModel || !/^today-verdict:[0-9a-f]{16}$/.test(liveModel) || !verdictModelFiles().includes('src/domain/briefing/market-read.js') || !verdictModelFiles().includes('src/domain/rules/thresholds.js')
    || verdictRecordStatus(stamped, regimeNow, liveModel).status !== 'match'
    || verdictRecordStatus({ ...stamped, model: null, counts: { favorable: 1, neutral: 4, burden: 1, unknown: 0 } }, regimeNow, liveModel).status !== 'stale-model'
    || verdictRecordStatus({ ...stamped, counts: { favorable: 1, neutral: 4, burden: 1, unknown: 0 } }, regimeNow, liveModel).status !== 'mismatch') fail(`v60.18 D7 today-verdict model stamp and status: ${JSON.stringify({ stamped, liveModel })}`);

}

// v58.82 (multi-user edge-case audit): bad imports, holiday/weekend clocks, producer partial failures and input forms.
{
  const { parsePortfolioBackup } = await load('src/data/portfolio-backup.js');
  const imported = parsePortfolioBackup(JSON.stringify([{ ticker: 'aapl', qty: 1, cost: 150, costCurrency: '<img src=x onerror=alert(1)>' }, { ticker: 'msft', qty: -5, cost: 10 }, { ticker: 'nvda', qty: 2, cost: -1 }, { ticker: 'tsla', qty: '', cost: 1 }, { ticker: '005930.KS', qty: 3, cost: 70000, costCurrency: 'krw' }]), {});
  const rows = imported.contents?.positions || [];
  if (rows.map((p) => p.ticker).join() !== 'AAPL,005930.KS' || 'costCurrency' in rows[0] || rows[1].costCurrency !== 'KRW') fail(`v58.82 backup import keeps only qty>0, cost>=0 and a 3-letter currency: ${JSON.stringify(rows)}`);

  const { mergeWithPrevious } = await import(new URL('./fetch-dart-fundamentals.mjs', import.meta.url));
  const previous = { generatedAt: '2026-10-19T00:00:00Z', count: 4, companies: { 'A.KS': { fiscalYear: 2025 }, 'B.KS': { fiscalYear: 2025 }, 'C.KS': { fiscalYear: 2025 }, 'D.KS': { fiscalYear: 2025 } } };
  const quota = mergeWithPrevious({ 'A.KS': { fiscalYear: 2025 } }, [{ sym: 'B.KS', reason: 'DART status 020' }, { sym: 'C.KS', reason: 'stopped: DART status 020' }, { sym: 'D.KS', reason: 'no-annual-report' }], previous);
  const empty = mergeWithPrevious({}, [{ sym: 'A.KS', reason: 'no-annual-report' }, { sym: 'B.KS', reason: 'no-annual-report' }, { sym: 'C.KS', reason: 'no-annual-report' }], previous);
  const allCarried = mergeWithPrevious({}, [{ sym: 'A.KS', reason: 'DART status 020' }, { sym: 'B.KS', reason: 'HTTP 500' }], previous);
  if (allCarried.publish) fail('v58.82 a DART run that read nothing new keeps the previous file (its generatedAt)');
  if (quota.count !== 3 || quota.companies['B.KS'].carriedFrom !== previous.generatedAt || 'D.KS' in quota.companies || !quota.publish || empty.publish) fail(`v58.82 DART carries transient failures forward and never publishes a collapsed artifact: ${JSON.stringify({ quota, empty })}`);

  const { sentimentFieldDefinitions, sentimentMaxAgeMs } = await load('src/data/normalize/sentiment.js');
  const { classifyFreshness } = await load('src/data/quality/freshness.js');
  const fields = Object.fromEntries(sentimentFieldDefinitions().map((f) => [f.metric, f]));
  const fresh = (metric, observedAt, nowIso) => { const now = Date.parse(nowIso); return classifyFreshness({ observedAt, now, maxAgeMs: sentimentMaxAgeMs(fields[metric], observedAt, now) }); };
  if (fresh('fearGreed', '2026-10-23T20:00:00Z', '2026-10-25T22:00:00Z') !== 'fresh' || fresh('fearGreed', '2026-10-23T20:00:00Z', '2026-10-26T18:00:00Z') !== 'fresh'
    || fresh('fearGreed', '2026-10-23T20:00:00Z', '2026-10-27T01:00:00Z') !== 'stale' || fresh('fearGreed', '2026-10-23T20:00:00Z', '2026-10-27T14:00:00Z') !== 'stale'
    || fresh('hySpread', '2026-10-22', '2026-10-26T12:00:00Z') !== 'fresh' || fresh('hySpread', '2026-10-21', '2026-10-27T14:00:00Z') !== 'stale'
    || fresh('vix', '2026-10-23T20:00:00Z', '2026-10-25T22:00:00Z') !== 'stale') fail('v58.82 daily sentiment staleness follows NYSE sessions, not a flat 48h');

  const { normalizeTickerInput } = await load('src/domain/instruments/ticker-symbol.js');
  const { resolveHoldingInput } = await load('src/domain/instruments/resolve-name.js');
  if (normalizeTickerInput('ＡＡＰＬ') !== 'AAPL' || normalizeTickerInput('００５９３０') !== '005930.KS' || resolveHoldingInput('ｎｖｄａ').symbol !== 'NVDA') fail('v58.82 full-width tickers fold to ASCII');

  const { marketStructureEvents } = await load('src/domain/briefing/schedule.js');
  const opex = (iso) => marketStructureEvents({ nowMs: Date.parse(iso), days: 7 }).filter((row) => row.id.startsWith('us-expiry-')).map((row) => row.id).join();
  if (opex('2027-06-14T00:00:00Z') !== 'us-expiry-2027-06-17' || opex('2026-11-16T00:00:00Z') !== 'us-expiry-2026-11-20') fail('v58.82 US monthly expiry moves off an NYSE holiday third Friday');

  const { deriveMarketSession } = await import(new URL('./build-market-snapshot.mjs', import.meta.url));
  const seollal = Date.parse('2027-02-09T01:00:00Z');
  if (deriveMarketSession({ instrumentId: '^KS11', observedAt: '2027-02-05T06:30:00Z', providerSession: 'REGULAR', now: seollal }) !== 'MARKET_CLOSED'
    || deriveMarketSession({ instrumentId: '^KS11', observedAt: '2027-02-04T06:30:00Z', providerSession: 'REGULAR', now: seollal }) !== 'STALE_UNEXPECTED') fail('v58.82 a weekday KRX holiday is a closed venue for the KR index');

  const { describeOtherFx } = await load('src/ui/components/macro-board.js');
  const fx = describeOtherFx({ 'EURUSD=X': { price: 1.08, observedAt: '2026-10-26T15:30:00Z' } });
  if (!/10\/27 00:30 관측/.test(fx.text)) fail(`v58.82 FX observation label is KST regardless of the browser zone: ${fx.text}`);
  // v59.75 (macro audit 11/7): with no live quote the fold reads the last completed close of each currency, named as a close.
  // Each currency shows its own last close with that close's date (USD/CNY's 11/5), and a close over ten days old is no fallback.
  const fxHistory = [{ date: '2026-11-05', eurusd: 1.1512, usdcny: 7.1234 }, { date: '2026-11-06', eurusd: 1.1544 }];
  const fxNow = Date.parse('2026-11-08T00:00:00Z');
  const fxFallback = describeOtherFx({}, fxHistory, fxNow);
  if (fxFallback.text !== '11/6 종가' || !fxFallback.reference || fxFallback.closes['EURUSD=X']?.value !== 1.1544 || fxFallback.closes['CNY=X']?.date !== '2026-11-05' || fxFallback.closes['GBPUSD=X']
    || describeOtherFx({}, [], fxNow).text !== '시세 대기' || describeOtherFx({}, fxHistory, Date.parse('2026-11-20T00:00:00Z')).text !== '시세 대기') fail(`v59.75 other-currency fold falls back to the label day's completed closes: ${JSON.stringify(fxFallback)}`);
  // The fold currencies keep four places from the provider bar and file a summer 23:00Z bar on its London day.
  const { dailyRowsFromYahooChart } = await load('src/domain/screener/price-factors.js');
  const fxBar = { timestamp: [1783897200], indicators: { quote: [{ close: [1.15437], open: [1.15], high: [1.16], low: [1.14], volume: [0] }] }, meta: {} };
  const { barSessionDateForField } = await load('src/domain/market/session/history-session.js');
  if (dailyRowsFromYahooChart(fxBar, { closeDigits: 4 })[0]?.close !== 1.1544 || dailyRowsFromYahooChart(fxBar, { closeDigits: 2 })[0]?.close !== 1.15
    || barSessionDateForField('eurusd', '2026-07-12T23:00:00Z') !== '2026-07-13') fail('v59.75 fold currency history keeps four places and its London session day');
  // High, low and adjusted close keep the close's digits, so a four-place FX bar never reads a high below its close.
  const fxBar4 = { timestamp: [1783897200], indicators: { quote: [{ close: [1.15444], open: [1.15], high: [1.15991], low: [1.15012], volume: [0] }], adjclose: [{ adjclose: [1.15444] }] }, meta: {} };
  const fxRow4 = dailyRowsFromYahooChart(fxBar4, { closeDigits: 4 })[0];
  const fxRow2 = dailyRowsFromYahooChart(fxBar4, { closeDigits: 2 })[0];
  // Without closeDigits a price under 10 keeps four places (a $0.18 listing read whole-number % returns), the rest two.
  const pennyBar = { timestamp: [1783897200, 1783983600], indicators: { quote: [{ close: [0.18449, 152.337], high: [0.19, 153], low: [0.18, 151], volume: [1, 1] }] }, meta: {} };
  const pennyRows = dailyRowsFromYahooChart(pennyBar);
  if (pennyRows[0]?.close !== 0.1845 || pennyRows[1]?.close !== 152.34) fail(`v60.13 default bar digits follow the price: ${JSON.stringify(pennyRows.map((row) => row.close))}`);
  if (fxRow4?.close !== 1.1544 || fxRow4.high !== 1.1599 || fxRow4.low !== 1.1501 || fxRow4.adjClose !== 1.1544 || !(fxRow4.high >= fxRow4.close && fxRow4.close >= fxRow4.low)
    || fxRow2?.close !== 1.15 || fxRow2.high !== 1.16 || fxRow2.low !== 1.15 || fxRow2.adjClose !== 1.15) fail(`v59.94 daily bar high/low/adjClose keep the close digits: ${JSON.stringify({ fxRow4, fxRow2 })}`);
  // Repeated stale snapshot applies keep one waiting listener pair and one fallback timer for the stale banner.
  {
    const { installDataStatusSurface } = await load('src/ui/components/data-status-surface.js');
    const listeners = new Map();
    let added = 0;
    let timers = 0;
    const staleEl = { style: { display: '' }, textContent: '' };
    const fakeWindow = {
      AIO: {},
      addEventListener(type, fn) { added += 1; if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); },
      removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    };
    const fakeDocument = { getElementById: (id) => (id === 'snapshot-stale-warning' ? staleEl : null) };
    const realSetTimeout = globalThis.setTimeout;
    const realClearTimeout = globalThis.clearTimeout;
    globalThis.setTimeout = () => { timers += 1; return timers; };
    globalThis.clearTimeout = () => {};
    try {
      installDataStatusSurface(fakeWindow, fakeDocument);
      const stale = { _marketDataUpdated: new Date(Date.now() - 3 * 86400000).toISOString(), _marketDataDate: '2026-11-07' };
      for (let i = 0; i < 3; i += 1) fakeWindow._aioApplySnapshotStaleWarning(stale);
      const pending = () => [...listeners.values()].reduce((sum, set) => sum + set.size, 0);
      const firstAdded = added;
      const firstTimers = timers;
      const shown = staleEl.style.display;
      const handler = [...(listeners.get('aio:liveQuotes') || [])][0];
      if (handler) handler({ detail: {} });
      const hidden = staleEl.style.display;
      const afterLive = pending();
      fakeWindow._aioApplySnapshotStaleWarning(stale);
      if (firstAdded !== 2 || firstTimers !== 1 || shown !== 'block' || !handler || hidden !== 'none' || afterLive !== 0 || added !== 4 || pending() !== 2 || timers !== 2)
        fail(`v59.94 stale banner keeps one pending listener set: ${JSON.stringify({ firstAdded, firstTimers, shown, hidden, afterLive, added, pending: pending(), timers })}`);
    } finally {
      globalThis.setTimeout = realSetTimeout;
      globalThis.clearTimeout = realClearTimeout;
    }
  }
  // The US–Japan / US–Korea rate differential on one OECD monthly basis, read against the currency's move between the same month-ends.
  const { rateDifferential } = await load('src/domain/macro/rates-fx.js');
  const months = ['2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09'];
  const oecd = (values) => ({ observations: months.map((month, index) => [`${month}-01`, values[index]]) });
  const rdMacro = { series: { usLongRate: oecd([4.0, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6]), jpLongRate: oecd([1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 1.5]), krLongRate: oecd([3.0, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6]) } };
  const rdHistory = [{ date: '2026-03-31', usdjpy: 145, usdkrw: 1400 }, { date: '2026-09-30', usdjpy: 152, usdkrw: 1380 }];
  const jpDiff = rateDifferential(rdMacro, rdHistory, 'usdjpy');
  const krDiff = rateDifferential(rdMacro, rdHistory, 'usdkrw');
  if (jpDiff?.value !== 3.1 || jpDiff.change !== 0.6 || !/미·일 10년 금리차 3\.10%p\(2026년 9월 월평균\), 6개월 \+0\.60%p\. 같은 기간 엔\/달러 \+4\.8%로 금리차가 벌어진 만큼 달러가 강해진 쪽/.test(jpDiff.text)
    || krDiff?.value !== 1 || krDiff.change !== 0 || !/거의 그대로/.test(krDiff.text) || rateDifferential({}, rdHistory, 'usdjpy') !== null) fail(`v59.75 rate differential read: ${JSON.stringify({ jpDiff, krDiff })}`);
  // BB/B join the credit ladder only when their record starts with the other tiers'.
  const { creditRanges } = await load('src/domain/macro/macro-chapters.js');
  const day = (index) => new Date(Date.UTC(2024, 0, 1) + index * 86400000).toISOString().slice(0, 10);
  const tier = (from, count, base) => ({ observations: Array.from({ length: count }, (_, index) => [day(from + index), base + (index % 10) / 100]) });
  const longTiers = { hyOas: tier(0, 400, 3), igOas: tier(0, 400, 1), cccOas: tier(0, 400, 10) };
  const shortBb = creditRanges({ series: { ...longTiers, bbOas: tier(200, 200, 2), bOas: tier(200, 200, 3.5) } });
  const fullBb = creditRanges({ series: { ...longTiers, bbOas: tier(0, 400, 2), bOas: tier(5, 395, 3.5) } });
  if (shortBb.ranges.some((range) => ['bbOas', 'bOas'].includes(range.id)) || fullBb.ranges.map((range) => range.id).join() !== 'igOas,hyOas,bbOas,bOas,cccOas') fail(`v59.75 BB/B enter the credit ranges only on the same record: ${JSON.stringify({ short: shortBb.ranges.map((r) => r.id), full: fullBb.ranges.map((r) => r.id) })}`);
  // v59.10 (owner 2026-10-26: family codes removed): a health payload with a left-over family field is still ready.
  const { describeSharedConnection } = await load('src/domain/ai/shared-connection.js');
  const ai = { ready: true, provider: 'openai', model: 'gpt-6-luna' };
  const leftOver = describeSharedConnection({ schemaVersion: 'aio-worker-health.v1', ai: { ...ai, familyCodeRequired: true, familyCodeAccepted: false } });
  if (!leftOver.ok || leftOver.reason !== 'SHARED_WORKER') fail(`v59.10 no family-code step remains: ${JSON.stringify(leftOver)}`);
  // v58.82 (roadmap 12) / v59.10: the feedback note sends only the text, a route id and the version, with no family code header.
  const { feedbackRoute } = await load('src/ui/components/feedback-form.js');
  const { sendFeedback } = await load('src/data/feedback.js');
  let sent;
  const result = await sendFeedback({ fetchImpl: async (url, init) => { sent = { url, init }; return { status: 201 }; }, workerUrl: 'https://w.example', appToken: 't', text: '차트가 비어요', route: feedbackRoute('#ticker/AAPL?x=1'), version: 'v58.82' });
  const sentBody = JSON.parse(sent.init.body);
  if (result !== 'sent' || sent.url !== 'https://w.example/feedback' || 'X-AIO-Family-Code' in sent.init.headers || Object.keys(sentBody).join() !== 'text,route,version' || sentBody.route !== 'ticker/AAPL'
    || feedbackRoute('') !== 'home' || feedbackRoute('#<script>') !== 'unknown' || feedbackRoute('#macro/<x>') !== 'macro') fail(`v58.82 feedback note shape: ${JSON.stringify({ result, sentBody })}`);
  const outcomes = await Promise.all([403, 429, 500].map((status) => sendFeedback({ fetchImpl: async () => ({ status }), workerUrl: 'w', text: 't' })));
  if (outcomes.join() !== 'failed,limit,failed' || await sendFeedback({ fetchImpl: async () => { throw new Error('offline'); }, workerUrl: 'w', text: 't' }) !== 'failed') fail(`v59.10 feedback outcomes: ${outcomes}`);
}

// The market clock and Korea↔US link check — Monday 22:13 KST is the US pre-market with the
// open 17 minutes away; a KOSDAQ fall far larger than every outside cue is named Korea-led; old futures are flagged.
{
  const { buildSessionBridge, koreaLinks, marketClock } = await load('src/domain/market/session/session-bridge.js');
  const q = (instrumentId, value, changePct, observedAt) => ({ instrumentId, value, changePct, observedAt });
  const snapshot = { generatedAt: '2026-10-26T09:21:00Z', quotes: [q('^KS11', 5469, -1.46, '2026-10-26T06:32:50Z'), q('^KQ11', 727, -3.26, '2026-10-26T06:33:00Z'), q('^IXIC', 25955, -0.21, '2026-10-23T21:15:59Z'), q('KRW=X', 1323.8, 0.01, '2026-10-26T09:20:59Z'), q('CL=F', 100.7, -2.45, '2026-10-26T09:11:08Z')],
    evidenceQuotes: [q('ES=F', 7683, 0.31, '2026-10-26T09:11:06Z'), q('NQ=F', 29187, 0.24, '2026-10-26T09:11:08Z'), q('^N225', 62189, -0.8, '2026-10-26T06:45:03Z'), q('^HSI', 23211, 0.51, '2026-10-26T08:08:28Z')] };
  const pre = buildSessionBridge({ nowMs: Date.parse('2026-10-26T13:13:00Z'), snapshot });
  const local = pre.links.find((link) => link.id === 'local'), fx = pre.links.find((link) => link.id === 'fx'), us = pre.links.find((link) => link.id === 'us');
  if (pre.clock.us.phase !== 'pre' || pre.clock.us.opensIn !== 17 || !/22:30 KST/.test(pre.clockLine) || pre.clock.kr.phase !== 'closed-today'
    || local?.verdict !== 'supports' || fx?.verdict !== 'against' || us?.verdict !== 'against' || !pre.futuresStale || !/한국 하락이 미국으로 번지는 신호는 아직 없습니다/.test(pre.next) || !/유가/.test(pre.oil || ''))
    fail(`v58.81 session bridge Monday pre-market: ${JSON.stringify({ clock: pre.clock, links: pre.links.map((l) => [l.id, l.verdict]), stale: pre.futuresStale, next: pre.next })}`);
  // EST after 11/1: the open moves to 23:30 KST; Saturday is a weekend for both; the US regular session gives no "next" line.
  if (!/23:30 KST/.test(marketClock(Date.parse('2026-11-03T13:00:00Z')) && buildSessionBridge({ nowMs: Date.parse('2026-11-03T13:00:00Z'), snapshot }).clockLine)
    || marketClock(Date.parse('2026-10-24T05:00:00Z')).us.phase !== 'closed' || marketClock(Date.parse('2026-10-24T05:00:00Z')).kr.phase !== 'closed'
    || buildSessionBridge({ nowMs: Date.parse('2026-10-26T15:00:00Z'), snapshot }).next !== null) fail('v58.81 session clock DST/weekend/regular-session cases');
  if (buildSessionBridge({ nowMs: Date.parse('2026-10-26T13:13:00Z'), snapshot: null }).available) fail('v58.81 no snapshot, no bridge');
  // Review fixes: a US session after the Korean close is not its cause; no "tonight" line on Saturday or after the US
  // close; Friday night futures are not "trading" or stale.
  const tue = { ...snapshot, quotes: snapshot.quotes.map((row) => row.instrumentId === '^IXIC' ? { ...row, changePct: -2, observedAt: '2026-10-26T20:15:00Z' } : row) };
  const morning = buildSessionBridge({ nowMs: Date.parse('2026-10-26T21:00:00Z'), snapshot: tue });
  const sat = buildSessionBridge({ nowMs: Date.parse('2026-10-24T05:00:00Z'), snapshot });
  const friNight = marketClock(Date.parse('2026-10-24T01:30:00Z'));
  const nextDayFx = buildSessionBridge({ nowMs: Date.parse('2026-10-26T23:30:00Z'), snapshot: { ...snapshot, quotes: snapshot.quotes.map((row) => row.instrumentId === 'KRW=X' ? { ...row, changePct: 1, observedAt: '2026-10-26T23:20:00Z' } : row) } });
  if (nextDayFx.links.some((link) => link.id === 'fx')) fail('v58.81 a next-day FX reading is not a cause of the previous Korean session');
  if (morning.links.some((link) => link.id === 'us') || morning.next !== null || sat.next !== null || sat.futuresStale || !/주말 휴장/.test(friNight.us.label))
    fail(`v58.81 bridge review cases: ${JSON.stringify({ links: morning.links.map((l) => l.id), next: [morning.next, sat.next], stale: sat.futuresStale, fri: friNight.us.label })}`);
  // The KOSDAQ gap follows the day's direction — on 10/28 the KOSPI rose 6.6% and the
  // KOSDAQ 3.7%, so the KOSDAQ rose less; it did not "fall more". Down days and an opposite-direction KOSDAQ as well.
  const gapLine = (kospi, kosdaq) => koreaLinks({ kospi: { change: kospi, observedAt: '2026-10-28T06:35:00Z' }, kosdaq: { change: kosdaq, observedAt: '2026-10-28T06:35:00Z' }, nikkei: { change: 0.9, observedAt: '2026-10-28T06:30:00Z' } }).find((link) => link.id === 'local')?.text || '';
  const upLess = gapLine(6.6, 3.7), upMore = gapLine(2, 4), downLess = gapLine(-4, -1.5), downMore = gapLine(-1.5, -3.3), split = gapLine(3, -0.5);
  if (/빠져/.test(upLess) || !/덜 올라/.test(upLess) || !/대형주/.test(upLess) || !/더 올라/.test(upMore) || !/중소형/.test(upMore)
    || !/덜 빠져/.test(downLess) || !/더 빠져/.test(downMore) || !/반대/.test(split) || /더 (올라|빠져)|덜 (올라|빠져)/.test(split))
    fail(`P2127 KOSDAQ gap wording follows the day's direction: ${JSON.stringify({ upLess, upMore, downLess, downMore, split })}`);
  // The 한국 고유 요인 line names the KOSPI's pull candidates (the cause model's one rule: weight × same-session return,
  // the index's way, at least 5bp) and each one's dated item — the filing brief first; a market wrap that tags many
  // symbols is not this name's news. The US session's pull is no bridge line (v60.71: it is a cause-model candidate).
  const { datedItemFor } = await load('src/domain/market/day/korea-pull.js');
  const rows = [{ sym: '000660.KS', name: 'SK하이닉스', ret1d: 10.89, factorSessionDate: '2026-10-28' }, { sym: '005930.KS', name: '삼성전자', ret1d: 9, factorSessionDate: '2026-10-28' },
    { sym: '373220.KS', name: 'LG에너지솔루션', ret1d: -2.3, factorSessionDate: '2026-10-28' }, { sym: '402340.KS', name: 'SK스퀘어', ret1d: 13, factorSessionDate: '2026-10-27' }, { sym: '035420.KS', name: 'NAVER', ret1d: 0.1, factorSessionDate: '2026-10-28' }];
  const weightRow = (code, weightPct) => ({ code, weightPct });
  const krWeights = { schemaVersion: 'kr-index-weights.v1', markets: { KOSPI: { rows: [weightRow('005930', 29.6), weightRow('000660', 22.7), weightRow('373220', 1.9), weightRow('402340', 2.5), weightRow('035420', 2)] } } };
  const wrap = { tickers: ['005930.KS', '000660.KS', 'NVDA', 'AAPL', 'MU', 'TSM'], datetime: '2026-10-28T01:00:00Z', summary: '삼성전자 SK하이닉스 미국 증시 브리핑' };
  const attribution = { rows, krWeights, briefs: [{ symbol: '000660.KS', period: '2026년 3분기', publishedAt: '2026-10-28T00:00:00+09:00' }], telegram: [wrap],
    news: [{ title: 'Samsung Electronics shares jump on buyback', pubDate: '2026-10-28T02:00:00Z' }] };
  const kq = (instrumentId, value, changePct, observedAt) => ({ instrumentId, value, changePct, observedAt });
  const bridge = buildSessionBridge({ nowMs: Date.parse('2026-10-28T09:00:00Z'), attribution, snapshot: { generatedAt: '2026-10-28T08:00:00Z', quotes: [kq('^KS11', 4000, 6.6, '2026-10-28T06:35:00Z'), kq('^KQ11', 900, 3.7, '2026-10-28T06:35:00Z')],
    evidenceQuotes: [kq('^N225', 50000, 0.9, '2026-10-28T06:30:00Z'), kq('^IXIC', 23000, 0.8, '2026-10-27T21:00:00Z')] } });
  const leaders = bridge.krLeaders;
  const closeMs = Date.parse('2026-10-28T15:30:00+09:00');
  const leaderLine = bridge.links.find((link) => link.id === 'local')?.text || '';
  if (leaders?.candidates.map((item) => item.subject).join() !== '005930.KS,000660.KS' || leaders.candidates.some((item) => item.kind !== 'stock' || item.result !== 'attributed') || 'usLeaders' in bridge
    || !/SK하이닉스 \+10\.9%\(기여 \+2\.5%p, 10\/28 2026년 3분기 실적 발표\)/.test(leaderLine)
    || !/삼성전자 \+9\.0%\(기여 \+2\.7%p, 10\/28 Samsung Electronics shares jump/.test(leaderLine) || /SK스퀘어/.test(leaderLine)
    || datedItemFor({ sym: '000660.KS', name: 'SK하이닉스' }, { sessionCloseMs: closeMs, telegram: [wrap] }) !== null
    || datedItemFor({ sym: 'GE', name: 'GE' }, { sessionCloseMs: closeMs, news: [{ title: 'GE shares rise', pubDate: '2026-10-28T02:00:00Z' }] }) !== null)
    fail(`v59.42 Korea contributors and dated items: ${JSON.stringify({ leaders, leaderLine })}`);
}

// The probabilistic lean — a frequency votes only beyond its sampling noise on 30+ cases, the
// condition count votes at a two-axis gap, opposite votes read 엇갈림, and the base rate is always stated.
{
  const { buildMarketLean: buildLean, frequencyEvidence } = await load('src/domain/market/regime/market-lean.js');
  // The rule's labels are read under a verdict that passed both directions; without one the card shows the counts
  // (scripts/ci-market-lean-validation-check.mjs).
  // A direction is spoken only when the verdict also holds that key's past frequency (leanSpoken), so the
  // passing verdict carries one for each directional key these scenes reach.
  const freq = { rate: 60, base: 64, n: 40 };
  const passed = { marketLean: { ruleVersion: 'market-lean.v1', horizon: 21, status: 'PASS', directions: { buy: true, defend: true }, frequencies: { 2: freq, 1: freq, [-1]: freq, [-2]: freq } } };
  const buildMarketLean = (input) => buildLean({ validation: passed, ...input });
  const unchecked = buildLean({ regime: { available: true, counts: { favorable: 4, neutral: 1, burden: 1 } } });
  if (unchecked.us.label !== '양호 4 · 중립 1 · 부담 1' || unchecked.us.spoken || 'choices' in unchecked.us || /매수|매도|우위/.test(`${unchecked.us.read} ${unchecked.us.basis}`))
    fail(`v60.19 without a published lean verdict the lean is the condition count with no direction word: ${JSON.stringify(unchecked.us)}`);
  const stress = { fingerprint: (await load('src/domain/scenarios/outcome-fingerprints.js')).stressOutcomesFingerprint(), all: { 21: { hitRate: 64 } }, bands: [{ id: 'normal', horizons: { 21: { hitRate: 63.4, nEff: 136 } } }, { id: 'stress', horizons: { 21: { hitRate: 80, nEff: 60 } } }] };
  const regime = (favorable, burden) => ({ available: true, counts: { favorable, neutral: 6 - favorable - burden, burden } });
  const today = buildMarketLean({ regime: regime(0, 3), stress, vix: 19.2 });
  // Codex review: the VIX band rate pools overlapping windows, so it never votes; a retained or older temperature body
  // is held out; the won counts only on the Korean session's KST date.
  const temp = (state, asOf) => ({ retained: [], markets: { spx: { state, asOf, outcomes: { [state]: { h21: { n: 60, hitRate: 85 } }, all: { h21: { hitRate: 64 } } } } } });
  const mixed = buildMarketLean({ regime: { ...regime(0, 3), asOf: '2026-10-23' }, stress, vix: 33, temperature: temp('cold', '2026-10-23') });
  const up = buildMarketLean({ regime: { ...regime(3, 0), asOf: '2026-10-23' }, stress, vix: 33, temperature: temp('cold', '2026-10-23') });
  const vixOnly = buildMarketLean({ regime: regime(1, 1), stress, vix: 33 });
  const held = buildMarketLean({ regime: { ...regime(1, 1), asOf: '2026-10-23' }, temperature: { ...temp('cold', '2026-10-23'), retained: ['spx'] } });
  const older = buildMarketLean({ regime: { ...regime(1, 1), asOf: '2026-10-23' }, temperature: temp('cold', '2026-10-16') });
  if (vixOnly.us.label !== '뚜렷한 우위 없음' || held.us.items.some((i) => i.id === 'temp-spx') || older.us.items.some((i) => i.id === 'temp-spx'))
    fail(`v58.81 lean holds overlapping/retained evidence: ${JSON.stringify({ vixOnly: vixOnly.us.label, held: held.us.items.map((i) => i.id), older: older.us.items.map((i) => i.id) })}`);
  const none = buildMarketLean({ regime: regime(1, 2), stress, vix: 19.2 });
  const small = frequencyEvidence({ id: 'x', label: 'x', condition: 'x', rate: 90, base: 60, n: 20 });
  const tiny = frequencyEvidence({ id: 'x', label: 'x', condition: 'x', rate: 90, base: 60, n: 9.4 });
  // One sample rule with the stress card (evidence-strength.js, rounded once) — the VIX 40+ row at nEff 9.9 is
  // 참고 here exactly as it is on the card, not hidden on one surface and shown on the other.
  const { evidenceStrength: strength } = await load('src/domain/shared/evidence-strength.js');
  const edge = frequencyEvidence({ id: 'x', label: 'x', condition: 'x', rate: 90, base: 60, n: 9.9 });
  if (edge?.n !== 10 || !edge.small || edge.rate !== 90 || strength(9.9, { approx: true }).figures !== true || strength(9.9, { approx: true }).n !== edge.n)
    fail(`v60.19 nEff 9.9 reads the same on the lean and the stress card: ${JSON.stringify(edge)}`);
  if (today.us.label !== '약한 매도 우위 (조건 기준)' || !today.us.countOnly || buildMarketLean({ regime: regime(0, 3) }).us.read.includes('구분되지 않아') || !/64%/.test(today.us.read) || /가능성/.test(today.us.read) || today.us.items.find((i) => i.id === 'vix-band')?.vote !== 0
    || mixed.us.label !== '엇갈림' || up.us.label !== '매수 우위' || none.us.label !== '뚜렷한 우위 없음'
    || small.vote !== 0 || !small.small || tiny.rate !== undefined || !/비율을 내지 않습니다/.test(tiny.text))
    fail(`v58.81 market lean: ${JSON.stringify({ today: today.us.label, mixed: mixed.us.label, up: up.us.label, none: none.us.label, small, tiny })}`);
}

// v60.16 (verdict review): a rebound inside an open correction is not "before a correction"; the lean says when only
// the count decides; the correlation band is the sampling error; a thrust arms on the day the low is touched; the
// depth row carries four record-relative read-outs.
{
  const { correctionReading } = await load('src/domain/scenarios/correction-base-rates.js');
  const rates = { n: 12, bear: 4, fastN: 8, fastBear: 0, from: '1990-01-02', rule: { depthPct: 7, bearPct: 20, fastSessions: 20 }, high: { date: '2026-10-01', close: 100 }, open: null };
  const at = (close, extra = {}, block = rates) => correctionReading(block, { close, ...extra });
  const rebound = at(95, { series: [{ date: '2026-10-01', value: 100 }, { date: '2026-10-20', value: 90 }, { date: '2026-11-02', value: 95 }] });
  const published = at(95, {}, { ...rates, open: { troughPct: -11.9 } });
  const renewed = correctionReading({ ...rates, open: { troughPct: -11.9 } }, { close: 101, series: [{ date: '2026-11-10', value: 102 }, { date: '2026-11-11', value: 101 }] });
  if (!rebound.open || rebound.inCorrection || Math.abs(rebound.trough + 10) > 1e-9 || !/7% 조정이 아직 끝나지 않았습니다\(가장 깊은 종가 -10\.0%/.test(rebound.text) || !/12번 중 4번/.test(rebound.text)
    || !published.open || !/-11\.9%/.test(published.text) || at(95).open || !/7% 조정 전입니다/.test(at(95).text) || renewed.open || !/조정 전입니다/.test(renewed.text))
    fail(`v60.16 a -5% close after a -10% close is still inside the correction until a new record close: ${JSON.stringify({ rebound: rebound.text, published: published.text, before: at(95).text, renewed: renewed.text })}`);
  // v60.73: the record close is the domain's, from the series the screen and the AI tool both pass.
  const fresh = correctionReading(rates, { close: 104, series: [{ date: '2026-11-01', value: 110 }, { date: '2026-11-02', value: 104 }] });
  if (fresh?.high !== 110 || Math.abs(fresh.depth - (104 / 110 - 1) * 100) > 1e-9)
    fail(`v60.73 correctionReading takes the record close from its series: ${JSON.stringify(fresh && { high: fresh.high, depth: fresh.depth })}`);
  // v60.73: the chart's day change and the price-vs-average side have one domain owner each.
  {
    const { analyzeChart } = await load('src/domain/technical/chart-analysis.js');
    const { priceVsAverage } = await load('src/domain/technical/chart-read.js');
    const bars = Array.from({ length: 80 }, (_, i) => ({ time: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), open: 100 + i, high: 101 + i, low: 99 + i, close: 100 + i, volume: 1000 }));
    const chart = analyzeChart(bars);
    if (!Number.isFinite(chart.dayChangePct) || Math.abs(chart.dayChangePct - (179 / 178 - 1) * 100) > 1e-9 || priceVsAverage(100, 100)?.above !== true || priceVsAverage(100, 101)?.above !== false)
      fail(`v60.73 analyzeChart returns dayChangePct and an equal close counts as above its average: ${JSON.stringify({ day: chart.dayChangePct })}`);
  }
  const { buildMarketLean: buildLean, renderMarketLeanContext } = await load('src/domain/market/regime/market-lean.js');
  // A spoken direction needs the verdict's past frequency for that key (leanSpoken).
  const held = { rate: 60, base: 64, n: 40 };
  const buildMarketLean = (input) => buildLean({ validation: { marketLean: { ruleVersion: 'market-lean.v1', horizon: 21, status: 'PASS', directions: { buy: true, defend: true }, frequencies: { 2: held, 1: held, [-1]: held, [-2]: held } } }, ...input });
  const body = (hitRate) => ({ state: 'cold', asOf: '2026-10-23', outcomes: { cold: { h21: { n: 60, hitRate } }, all: { h21: { hitRate: 64 } } } });
  const lean = (hitRate) => buildMarketLean({ regime: { available: true, asOf: '2026-10-23', counts: { favorable: 0, neutral: 3, burden: 3 } }, temperature: { retained: [], markets: { spx: body(hitRate) } } });
  const quiet = lean(61), loud = lean(85);
  if (quiet.us.measured || !/6개 지표 개수만으로 정한 기울기/.test(quiet.us.basis) || !/지금 나오지 않습니다/.test(quiet.us.basis) || !loud.us.measured || /개수만으로/.test(loud.us.basis) || !renderMarketLeanContext(quiet).includes(`구성: ${quiet.us.basis}`))
    fail(`v60.16 the lean states when no frequency clears its gate and only the count decides: ${JSON.stringify({ quiet: quiet.us.basis, loud: loud.us.basis })}`);
  const depth = await load('src/domain/market/regime/depth-readouts.js');
  const { isCloseSessionDate } = await load('src/domain/briefing/market-read.js');
  const sessions = [];
  for (let t = Date.UTC(2025, 0, 2); sessions.length < 300; t += 86400000) { const date = new Date(t).toISOString().slice(0, 10); if (isCloseSessionDate(date, 'US')) sessions.push(date); }
  // Stock and bond returns that share a small common part: |r| about 0.2 on 60 sessions is inside ±2/√60 = 0.26.
  const noise = (i, k) => Math.sin(i * (k === 1 ? 12.9898 : 4.1414) + k) * 0.01;
  let spx = 5000, tlt = 90;
  const weak = sessions.map((date, i) => { spx *= 1 + noise(i, 1); tlt *= 1 + 0.2 * noise(i, 1) + noise(i, 2); return { date, spx, tlt, vix: 18, vix3m: 20, rsp: 100 + i * 0.01, tnx: 4 + i * 0.001, advanceRatio: 0.5 }; });
  const corr = depth.stockBondCorrelation(weak);
  const text = depth.depthReadout({ history: weak }).text;
  if (Math.abs(corr.flat - 2 / Math.sqrt(60)) > 1e-9 || !(Math.abs(corr.value) > 0.1 && Math.abs(corr.value) < corr.flat) || !/뚜렷한 관계 없음\(±0\.26 안은 표본 오차\)/.test(text))
    fail(`v60.16 a 60-session correlation inside ±2 standard errors (0.26) reads as no clear relation: ${JSON.stringify(corr)} ${text}`);
  // The 10-session average first under 0.40 today: armed today with the whole window left.
  const touch = sessions.map((date, i) => ({ date, advanceRatio: i < 290 ? 0.5 : 0.3 }));
  const firstLow = Array.from({ length: 10 }, (_, k) => depth.breadthThrust(touch.slice(0, 291 + k))).find((row) => row?.armed);
  if (!firstLow || firstLow.armed.date !== firstLow.asOf || firstLow.armed.remaining !== depth.DEPTH_RULES.thrust.sessions)
    fail(`v60.16 a thrust arms on the session the low is touched, with the remaining sessions stated: ${JSON.stringify(firstLow)}`);
  const macroHistory = { series: Object.fromEntries([['hyOas', 3], ['cccOas', 9], ['igOas', 1]].map(([id, level]) => [id, { observations: sessions.map((date, i) => [date, level + (id === 'cccOas' ? i * 0.004 : 0)]) }])) };
  const row = depth.depthReadout({ history: weak, macroHistory });
  const ids = row.more.map((item) => item.id);
  if (!['rate-shock', 'concentration', 'credit-ladder', 'vol-structure'].every((id) => ids.includes(id)) || row.more.some((item) => !item.label || !item.text || /매수|매도/.test(item.text)) || !/CCC÷하이일드 \d\.\d\d배/.test(row.more.find((item) => item.id === 'credit-ladder').text))
    fail(`v60.16 the depth row carries rate speed, concentration, the credit ladder and volatility structure as reference lines: ${JSON.stringify(row.more)}`);
}

// Correlated readings are one vote — two index temperatures in the lean, the price legs of the
// temperature itself — and a rank states the sample it was taken over.
{
  const { buildMarketLean } = await load('src/domain/market/regime/market-lean.js');
  const body = (state) => ({ state, asOf: '2026-10-23', outcomes: { [state]: { h21: { n: 60, hitRate: 85 } }, all: { h21: { hitRate: 64 } } } });
  const regime = { available: true, asOf: '2026-10-23', counts: { favorable: 2, neutral: 3, burden: 1 } };
  const both = buildMarketLean({ regime, temperature: { retained: [], markets: { spx: body('cold'), nasdaq: body('cold'), kospi: body('cold'), kosdaq: body('cold') } } });
  const one = buildMarketLean({ regime, temperature: { retained: [], markets: { spx: body('cold') } } });
  if (both.us.score !== 1 || both.us.score !== one.us.score || both.kr.score !== 1 || both.us.items.filter((item) => item.vote > 0).length !== 2)
    fail(`v60.16 S&P 500 and Nasdaq temperature voting the same way are one vote (both stay listed): ${JSON.stringify({ both: [both.us.score, both.kr.score], one: one.us.score })}`);
  const temp = await load('src/domain/market/sentiment/market-temperature.js');
  const dates = [];
  for (let t = Date.UTC(2020, 0, 1); dates.length < 1300; t += 86400000) { const day = new Date(t).getUTCDay(); if (day && day < 6) dates.push(new Date(t).toISOString().slice(0, 10)); }
  const wave = (i) => 100 * Math.exp(i * 0.0004) * (1 + 0.01 * Math.sin(i / 7) + 0.006 * Math.sin(i / 3.1));
  const selloff = dates.map((date, i) => [date, i < 1285 ? wave(i) : wave(1284) * (1 - 0.018 * (i - 1284))]);
  const cold = temp.buildMarketTemperature(selloff);
  const pathOf = Object.fromEntries(temp.TEMPERATURE_COMPONENTS.map((item) => [item.id, item.path]));
  const coldIds = cold.components.filter((row) => row.score <= temp.TEMPERATURE_RULES.coldAtOrBelow).map((row) => row.id);
  const expected = temp.TEMPERATURE_PATHS.filter(({ id }) => temp.TEMPERATURE_COMPONENTS.filter((item) => item.path === id).every((item) => coldIds.includes(item.id))).length;
  if (cold.coldPaths !== expected || cold.coldPaths > cold.cold || pathOf.trend !== pathOf.range || pathOf.rsi !== pathOf.ret20 || pathOf.calm === pathOf.trend)
    fail(`v60.16 the temperature publishes how many independent paths are cold beside the component count: ${JSON.stringify({ cold: cold.cold, coldPaths: cold.coldPaths, expected })}`);
  const pathRule = temp.buildMarketTemperature(selloff, { rules: { ...temp.TEMPERATURE_RULES, extremeMinPaths: 4 } });
  if (pathRule.state !== 'none') fail('v60.16 with extremeMinPaths set the state follows the path count, not the component count');
  const evenStats = temp.buildMarketTemperature(selloff).outcomes.all.h21;
  if (!Number.isFinite(evenStats.median)) fail('v60.16 temperature outcome median stays finite');
  const { computeCompositeFearGreed } = await load('src/domain/market/sentiment/composite-fear-greed.js');
  const rows = dates.slice(0, 290).map((date, i) => ({ date, spx: 5000 + i * 3 + 40 * Math.sin(i / 5), vix: 15 + 3 * Math.sin(i / 9), tlt: 90 + Math.sin(i / 11) }));
  const composite = computeCompositeFearGreed({ history: rows });
  const momentum = composite.components.find((row) => row.id === 'momentum');
  const volatility = composite.components.find((row) => row.id === 'volatility');
  if (momentum?.sample !== momentum?.observations || !(momentum.sample < 252) || volatility?.sample !== Math.min(volatility.observations, 252))
    fail(`v60.16 a composite rank carries its sample (a 125-day ratio on a 290-session record ranks over ~166, not a year): ${JSON.stringify({ momentum, volatility })}`);
  const { sentimentReadOf } = await load('src/domain/briefing/market-read.js');
  if (!sentimentReadOf(rows).composite.components.every((row) => row.status !== 'ok' || Number.isFinite(row.sample))) fail('v60.16 the sentiment read sees each rank sample');
  const storyModule = await load('src/domain/market/story/market-story.js');
  if ('creditLead' in storyModule || typeof storyModule.diagnoseFall !== 'function') fail('v60.50 the story credit clause lives in the opening diagnosis (diagnoseFall), not a second creditLead');
  // Depth read-outs (reference only): a Zweig thrust on the advancing share, credit against equity, the stock–bond
  // correlation sign and the variance premium, as one row under the paired readings.
  const depth = await load('src/domain/market/regime/depth-readouts.js');
  const { crossReadings } = await load('src/domain/market/regime/cross-readings.js');
  const { isCloseSessionDate } = await load('src/domain/briefing/market-read.js');
  const sessions = [];
  for (let t = Date.UTC(2025, 0, 2); sessions.length < 300; t += 86400000) { const date = new Date(t).toISOString().slice(0, 10); if (isCloseSessionDate(date, 'US')) sessions.push(date); }
  const ratio = (i) => i < 270 ? 0.5 : i < 285 ? 0.2 : 0.95;
  const hist = sessions.map((date, i) => ({ date, spx: 5000 * (1 + 0.001 * i) * (i % 2 ? 1.004 : 0.996), tlt: 90 * (i % 2 ? 0.997 : 1.003), vix: 30, advanceRatio: ratio(i) }));
  const at = (n) => depth.breadthThrust(hist.slice(0, n));
  const fired = Array.from({ length: 15 }, (_, k) => at(286 + k)).find((row) => row?.fired);
  if (at(270)?.fired || at(270)?.armed || !at(284)?.armed || !fired || !(fired.fired.from <= 0.40 && fired.fired.to >= 0.615) || at(300)?.armed)
    fail(`v60.16 Zweig thrust: quiet, armed under 0.40, fired on the way to 0.615 within 10 sessions: ${JSON.stringify({ quiet: at(270), armed: at(284), fired })}`);
  const slow = sessions.map((date, i) => ({ date, advanceRatio: i < 250 ? 0.2 : Math.min(0.95, 0.2 + (i - 250) * 0.012) }));
  if (depth.breadthThrust(slow)?.fired) fail('v60.16 a recovery slower than 10 sessions is not a thrust');
  const corr = depth.stockBondCorrelation(hist);
  const vrp = depth.varianceRiskPremium(hist);
  if (!(corr.value < -0.9) || !(vrp.realised > 0 && Math.abs(vrp.premium - (900 - vrp.realised ** 2)) < 1e-6)) fail(`v60.16 stock–bond correlation sign and VIX² − realised variance: ${JSON.stringify({ corr, vrp })}`);
  const hyAt = (bp) => ({ series: { hyOas: { observations: sessions.map((date, i) => [date, 3 + (i >= 290 ? bp / 100 : 0)]) } } });
  if (!depth.creditEquityDivergence(hist, hyAt(40))?.diverging || depth.creditEquityDivergence(hist, hyAt(5))?.diverging) fail('v60.16 credit–equity divergence needs the index near its high and a 20-session HY widening');
  const row = crossReadings({ history: hist, macroHistory: hyAt(40) }).find((item) => item.id === 'depth');
  if (!row || row.map || !/폭 급반전\(Zweig\)/.test(row.text) || !/신용·주가 엇갈림 — /.test(row.text) || !/주식·장기채 60일 상관 -/.test(row.text) || !/변동성 프리미엄/.test(row.text) || /매수|매도/.test(row.text))
    fail(`v60.16 the depth row carries four read-outs and no order: ${row?.text}`);
  // A bar that opened over a zone and closed under it broke through; only a bar that starts on its closing side reacts.
  const { buildPriceLevels } = await load('src/domain/technical/price-levels.js');
  const levelBars = (open) => Array.from({ length: 90 }, (_, i) => { const base = i > 70 ? 97 : 100; return i === 70 ? { time: `d${i}`, open, high: 103, low: 97, close: 97 } : { time: `d${i}`, open: base, high: base + 0.5, low: base - 0.5, close: base }; });
  const lineReactions = (open) => buildPriceLevels(levelBars(open)).above.find((level) => level.kinds.includes('50일선'))?.reactions;
  if (lineReactions(103) !== 0 || lineReactions(98.5) !== 1) fail(`v60.16 a break-through bar is not a reaction at the zone: ${lineReactions(103)} / ${lineReactions(98.5)}`);
  // Earnings names moving with the index are stated as that; the story does not say they led it (no contribution measured).
  const storySource = readFileSync(new URL('../src/domain/market/story/market-story.js', import.meta.url), 'utf8');
  if (/실적 다음 날[^\n]*이끌었습니다/.test(storySource) || !/로 지수와 같은 방향이었습니다/.test(storySource)) fail('v60.16 the earnings clause states direction, not leadership');
  // Breadth "narrow"/"broad" on the charts page are the cross-reading lines (RULES.breadthCross), not literals.
  const chartsSource = readFileSync(new URL('../src/domain/technical/market-charts.js', import.meta.url), 'utf8');
  if (!/\{ broadAbovePct, narrowBelowPct \} = RULES\.breadthCross/.test(chartsSource) || /above50 (?:<|>=) \d/.test(chartsSource)) fail('v60.16 market-charts reads breadth lines from RULES.breadthCross');
  // The pair lines are the axis's own constants: VIX equal to its 3-month is inverted (ratio ≥ 1), F&G 75 is not yet 과열.
  const edge = (vix, vix3m, fg) => crossReadings({ history: sessions.slice(0, 80).map((date) => ({ date, spx: 5000, vix, vix3m, fg })) }).find((item) => item.id === 'volatility-sentiment').text;
  if (!/기간 구조 역전/.test(edge(20, 20, 50)) || /과열/.test(edge(15, 18, 75)) || !/과열/.test(edge(15, 18, 76))) fail(`v60.16 cross readings use RULES.volatility / RULES.fearGreed edges: ${edge(20, 20, 50)} | ${edge(15, 18, 75)}`);
}

// The portfolio backup reminder appears only when there is something to lose and no backup in 30 days.
{
  const { backupReminder, BACKUP_REMINDER_DAYS } = await load('src/data/portfolio-backup.js');
  const now = Date.parse('2026-11-02T00:00:00Z');
  if (backupReminder({ holdingCount: 0, now }) !== null) fail('v58.84 an empty portfolio shows no backup reminder');
  if (backupReminder({ holdingCount: 3, now })?.days !== null) fail('v58.84 holdings never backed up show the first-backup reminder');
  if (backupReminder({ holdingCount: 3, lastBackupAt: 'not a date', now })?.days !== null) fail('v58.84 an unreadable backup time counts as never');
  if (backupReminder({ holdingCount: 3, lastBackupAt: '2026-10-20T00:00:00Z', now }) !== null) fail('v58.84 a backup within 30 days stays quiet');
  const due = backupReminder({ holdingCount: 3, lastBackupAt: '2026-10-01T00:00:00Z', now });
  if (BACKUP_REMINDER_DAYS !== 30 || due?.days !== 32 || !due.text.includes('32일')) fail(`v58.84 a 32-day-old backup reminds with its age: ${JSON.stringify(due)}`);
}

// The AioVault cryptography (src/storage/vault-crypto.js) round-trips a value, reads a v1 envelope, and refuses
// a wrong key.
{
  const { deriveVaultKey, encryptVaultBytes, packVaultEnvelope, parseVaultEnvelope, decryptVaultBytes } = await load('src/storage/vault-crypto.js');
  const magic = [0x41, 0x49, 0x4f, 2], salt = new Uint8Array(16).fill(7);
  const key = await deriveVaultKey('2468', salt, 1000), wrong = await deriveVaultKey('1357', salt, 1000);
  const sealed = await encryptVaultBytes(key, '개인 키 sk-test');
  const stored = packVaultEnvelope(magic, sealed.iv, salt, sealed.ciphertext);
  const parts = parseVaultEnvelope(stored, magic);
  if (!stored.startsWith('aio_enc::') || !parts.isV2 || await decryptVaultBytes(key, parts.iv, parts.ciphertext) !== '개인 키 sk-test') fail('v59.30 a v2 vault envelope round-trips its value');
  if (await decryptVaultBytes(wrong, parts.iv, parts.ciphertext).then(() => true, () => false)) fail('v59.30 a wrong vault key does not decrypt');
  const legacy = await encryptVaultBytes(key, 'v1 value'), v1 = new Uint8Array(28 + legacy.ciphertext.byteLength);
  v1.set(legacy.iv, 0); v1.set(salt, 12); v1.set(new Uint8Array(legacy.ciphertext), 28);
  const v1Parts = parseVaultEnvelope('aio_enc::' + btoa(String.fromCharCode.apply(null, v1)), magic);
  if (v1Parts.isV2 || await decryptVaultBytes(key, v1Parts.iv, v1Parts.ciphertext) !== 'v1 value') fail('v59.30 a v1 vault envelope is read as v1');
}

// The screener trader profiles (src/domain/screener/trader-profiles.js) keep the weight vectors they had in
// js/aio-data.js, and deriveFactorWeights treats each as an explicit user profile. A change here is a model change.
{
  const { TRADER_PROFILES } = await load('src/domain/screener/trader-profiles.js');
  const { deriveFactorWeights } = await load('src/domain/screener/factor-weights.js');
  const expected = {
    balanced: null,
    momentum: { momentum: 0.40, trend: 0.25, lowvol: 0.08, size: 0.05, value: 0.06, quality: 0.06, kalman: 0.10 },
    swing: { momentum: 0.30, trend: 0.28, lowvol: 0.12, size: 0.07, value: 0.07, quality: 0.07, kalman: 0.09 },
    value: { momentum: 0.12, trend: 0.15, lowvol: 0.15, size: 0.08, value: 0.30, quality: 0.15, kalman: 0.05 },
    lowrisk: { momentum: 0.10, trend: 0.15, lowvol: 0.38, size: 0.05, value: 0.12, quality: 0.15, kalman: 0.05 }
  };
  if (JSON.stringify(Object.keys(TRADER_PROFILES)) !== JSON.stringify(Object.keys(expected))) fail(`v59.40 trader profile keys drifted: ${Object.keys(TRADER_PROFILES)}`);
  for (const [key, weights] of Object.entries(expected)) {
    if (JSON.stringify(TRADER_PROFILES[key]?.weights) !== JSON.stringify(weights)) fail(`v59.40 trader profile ${key} weights drifted: ${JSON.stringify(TRADER_PROFILES[key]?.weights)}`);
    if (weights && deriveFactorWeights({ profile: TRADER_PROFILES[key] }).source !== 'explicit-user-profile') fail(`v59.40 trader profile ${key} resolves as an explicit user profile`);
  }
}

// AIO.diagnoseBreadthConsensus moved to src/domain/market/breadth/breadth-consensus.js unchanged; the registry is passed
// in. The weights (5SMA .10 · 20SMA .20 · 50SMA .30 · McClellan .20 · Weinstein .10 · golden cross .10), the band scores
// and the verdict cut-offs are pinned here. A change here is a model change.
{
  const { diagnoseBreadthConsensus } = await load('src/domain/market/breadth/breadth-consensus.js');
  const reg = { BREADTH: { getLabel: (v) => v < 20 ? { signal: 'capitulation', label: 'low' } : v < 40 ? { signal: 'bearish', label: 'weak' } : v < 60 ? { signal: 'mixed', label: 'mid' } : v < 80 ? { signal: 'bullish', label: 'good' } : { signal: 'overbought', label: 'hot' } } };
  const empty = diagnoseBreadthConsensus({}, reg), noReg = diagnoseBreadthConsensus({ sma50: 70 }, null);
  if (empty.verdict !== '—' || empty.score !== null || noReg.verdict !== '—') fail('v59.41 breadth consensus without inputs or registry is held');
  const mixed = diagnoseBreadthConsensus({ sma5: 10, sma20: 50, sma50: 70, mcclellan: 'bearish', weinstein: 'bullish', goldenCross: 'neutral' }, reg);
  if (Math.abs(mixed.consensus - 0.25) > 1e-12 || mixed.verdict !== '강세 우위' || mixed.conflict?.positiveCount !== 3 || mixed.conflict?.negativeCount !== 1) fail(`v59.41 breadth consensus weights drifted: ${JSON.stringify(mixed)}`);
  if (diagnoseBreadthConsensus({ sma50: 30, mcclellan: 'bearish' }, reg).verdict !== '약세 합의') fail('v59.41 breadth consensus reads two bearish signals as 약세 합의');
}

// v59.55 (flow review): the menu, the phone tab bar and the number keys put 스크리너 before 종목; the empty 종목 screen's
// start block lists only passed US screener rows by rank (percentiles are per market) and the holdings/watchlist union.
{
  const { ROUTE_HUBS } = await load('src/ui/navigation/route-hubs.js');
  const ids = ROUTE_HUBS.map((hub) => hub.id);
  if (!(ids.indexOf('screener') >= 0 && ids.indexOf('screener') < ids.indexOf('stock'))) fail(`v59.55 hub order must put screener before stock: ${ids}`);
  const { buildTickerStart, chipLabel } = await load('src/ui/components/ticker-start.js');
  if (chipLabel('LYFT', 'Lyft') !== 'LYFT Lyft' || chipLabel('MU', 'Micron Technology') !== 'MU Micron Technology' || chipLabel('XYZ', 'XYZ') !== 'XYZ') fail(`v60.18 a chip names the company unless the name is the symbol: ${chipLabel('LYFT', 'Lyft')}`);
  // The gate reads the 200-day distance and the five-session move in daily ranges; EEE (under its 200-day line)
  // outranks both but is not offered.
  const trend = { pctSma200: 8, ret5d: 1, adrPct: 2 };
  const rows = [
    { sym: 'AAA', name: 'A Co', rank: 90, screenStatus: 'passed', ...trend },
    { sym: 'BBB', rank: 99, screenStatus: 'excluded', ...trend },
    { sym: '005930.KS', rank: 99, screenStatus: 'passed', ...trend },
    { sym: 'CCC', rank: 95, screenStatus: 'passed', ...trend },
    { sym: 'DDD', rank: null, screenStatus: 'passed', ...trend },
    { sym: 'EEE', rank: 100, screenStatus: 'passed', ...trend, pctSma200: -4 }
  ];
  const model = buildTickerStart({ holdings: [{ symbol: 'aaa' }], watchlist: ['ccc', 'AAA'], rows, limit: 5 });
  if (JSON.stringify(model.top.map((row) => row.symbol)) !== '["CCC","AAA"]') fail(`v59.55 ticker start top rows (v60.50 EEE under its 200-day line held): ${JSON.stringify(model.top)}`);
  if (JSON.stringify(model.mine.map((row) => row.symbol)) !== '["AAA","CCC"]' || model.mine[0].name !== 'A Co') fail(`v59.55 ticker start 내 종목: ${JSON.stringify(model.mine)}`);
}

// v59.55 (visual review): the briefing's 7-day strip places the schedule rows on Korean days — official releases named,
// earnings counted — starting today; a row without a time is not placed.
{
  const { weekStripDays } = await load('src/ui/components/briefing-read.js');
  const now = Date.parse('2026-11-01T03:00:00Z'); // 12:00 KST, Sunday
  const days = weekStripDays([
    { kind: 'macro', label: 'ISM', atMs: Date.parse('2026-11-02T15:00:00Z') }, // 11/3 00:00 KST
    { kind: 'earnings', label: 'A', atMs: Date.parse('2026-11-02T21:00:00Z') }, // 11/3 06:00 KST
    { kind: 'structure', label: 'vote', major: true, atMs: Date.parse('2026-11-04T00:00:00Z') },
    { kind: 'macro', label: 'no time' }
  ], now);
  if (days.length !== 7 || days[0].date !== '2026-11-01' || !days[0].today || days[0].weekday !== 0) fail(`v59.55 week strip starts today in KST: ${JSON.stringify(days[0])}`);
  if (days[2].date !== '2026-11-03' || days[2].events[0]?.label !== 'ISM' || days[2].earnings !== 1) fail(`v59.55 week strip places rows on KST days: ${JSON.stringify(days[2])}`);
  if (!days[3].events[0]?.major || days.reduce((n, day) => n + day.events.length, 0) !== 2) fail('v59.55 week strip keeps major marks and skips rows without a time');
}

// One two-sided bar for the five signed comparisons (briefing moves, 종목 and screener vs the index, the
// validation spread, the portfolio's gap). A negative fill ends at the zero line, a positive one starts there, the scale
// keeps its floor, and the colour follows the printed sign (0.0 is grey, never falling).
{
  const { signedScale, signedFill, signedBar } = await load('src/ui/components/signed-bar.js');
  const node = () => ({ className: '', style: {}, dataset: {}, children: [], append(...kids) { this.children.push(...kids); } });
  const doc = { createElement: node };
  if (signedScale([0.1, -0.2, null], 0.5) !== 0.5 || signedScale([3, -4]) !== 4) fail('v59.55 signed scale: max abs with a floor, non-numbers ignored');
  const down = signedFill(doc, -2, 4);
  const up = signedFill(doc, 1, 4, { tone: 'bench' });
  const zero = signedFill(doc, 0.04, 4);
  if (down.style.left !== '25.00%' || down.style.width !== '25.00%' || !/is-down/.test(down.className) || down.dataset.sign !== 'down') fail(`v59.55 a falling fill ends at zero in blue: ${JSON.stringify(down)}`);
  if (up.style.left !== '50.00%' || up.style.width !== '12.50%' || !/is-bench/.test(up.className)) fail(`v59.55 a bench fill starts at zero in light ink: ${JSON.stringify(up)}`);
  if (!/is-flat/.test(zero.className) || zero.style.width !== '0.60%') fail(`v59.55 a move printed 0.0 is grey and keeps a sliver: ${JSON.stringify(zero)}`);
  if (!/is-burden/.test(signedBar(doc, -0.3, 1, { tone: 'verdict', trackClass: 'x' }).children[0].className)) fail('v59.55 the verdict tone marks a negative spread 부담');
}

// The HY 20-session latch let go on a one-day base spike while HY widened +16bp in five
// sessions (the axis read 부담 → 중립 beside '5일 +22bp'); the 20-session USD/KRW move gets one reading in every chapter.
{
  const { isCloseSessionDate } = await load('src/domain/briefing/market-read.js');
  const { hyWidening20Record } = await load('src/domain/market/credit/credit-read.js');
  const days = [];
  for (let d = new Date(Date.UTC(2025, 5, 2)); days.length < 331; d = new Date(d.getTime() + 864e5)) { const s = d.toISOString().slice(0, 10); if (isCloseSessionDate(s, 'US')) days.push(s); }
  const v = days.map((_, i) => i < 300 ? 3 + (i % 2) * 0.01 : i <= 320 ? 3 + (i - 300) * 0.0165 : i <= 325 ? 3.33 - (i - 320) * 0.01 : 3.28 + (i - 325) * 0.032);
  v[310] = 3.40;
  const h = { series: { hyOas: { observations: days.map((d, i) => [d, +v[i].toFixed(2)]) } } };
  const easing = hyWidening20Record(h, days[325]);
  const spikeBase = hyWidening20Record(h, days[330]);
  if (easing?.stress !== false) fail(`v59.76 the HY latch lets go when the 20-session change is under 25bp and five sessions narrowed: ${JSON.stringify(easing)}`);
  if (!(spikeBase?.value < 25) || spikeBase.stress !== true) fail(`v59.76 the HY latch holds while HY widened 16bp in five sessions, even when a spiked base pulls the 20-session change under 25bp: ${JSON.stringify(spikeBase)}`);
  // The latch's state reaches every reader — the credit judgement and the 시장 상태 axis say 부담 in the hold
  // window (20-session change back under +25bp, five sessions still +15bp or more) and let go with the latch.
  {
    const { creditJudgement } = await load('src/domain/briefing/credit-reading.js');
    const { buildMarketRegime } = await load('src/domain/briefing/market-read.js');
  const { oasDelta20Bp } = await load('src/domain/market/credit/credit-read.js');
    const readersAt = (index) => {
      const day = days[index];
      const hy = oasDelta20Bp(h, 'hyOas', day);
      const history = days.slice(0, index + 1).map((date, i) => ({ date, spx: 6000 + i }));
      const axis = buildMarketRegime({ history, macroHistory: h, credit: { hyBp: hy.level * 100, hyDelta5Bp: hy.d5, hyAsOf: hy.date }, now: Date.parse(`${day}T23:00:00Z`) }).axes.find((row) => row.id === 'credit');
      return { judgement: creditJudgement(h, day), axis };
    };
    const hold = readersAt(330);
    if (hold.judgement?.state !== 'burden' || hold.judgement.cause?.wide20 !== true) fail(`v59.97 the credit judgement holds 부담 while the HY latch holds: ${JSON.stringify(hold.judgement)}`);
    if (hold.axis?.state !== 'burden') fail(`v59.97 the 시장 상태 credit axis holds 부담 while the HY latch holds: ${hold.axis?.state} ${JSON.stringify(hold.axis?.evidence)}`);
    const base5 = hold.judgement.hyBp - hold.judgement.hy5;
    if (hold.axis.flipDistance?.toward !== 'neutral' || Math.abs(hold.axis.flipDistance.threshold - (base5 + 15)) > 1e-6) fail(`v59.97 the credit flip search names the latch's five-session release leg (5일 전 +15bp): ${JSON.stringify(hold.axis.flipDistance)}`);
    const released = readersAt(325);
    if (released.judgement?.state === 'burden' || released.axis?.state === 'burden') fail(`v59.97 once both release legs clear neither reader says 부담: ${released.judgement?.state} ${released.axis?.state}`);
  }
  // The latch start is judged on each session's own record line, so it no longer moves when today's line rises.
  const macroFile = JSON.parse(readFileSync(path.join(root, "public-data/macro-history.json"), "utf8"));
  if ((macroFile.series?.hyOas?.observations || []).some(([date, value]) => date === '2026-10-30' && value === 3.44)) {
    const starts = ['2026-11-02', '2026-11-05'].map((date) => hyWidening20Record(macroFile, date)?.since);
    if (starts[0] !== '2026-10-30' || starts[1] !== '2026-10-30') fail(`v59.77 the HY latch keeps its 10/30 start through 11/5: ${JSON.stringify(starts)}`);
  }
  const { wonMoveSentence } = await load('src/domain/macro/rates-fx.js');
  if (!/조금 약해졌습니다/.test(wonMoveSentence(1.5)) || /안정/.test(wonMoveSentence(1.5))) fail(`v59.76 a +1.5% 20-session won move is a mild weakening, never '안정적': ${wonMoveSentence(1.5)}`);
  // 보합권 follows the caller's move-size grade (the won's own volatility), not a fixed ±0.5%.
  if (!/보합권/.test(wonMoveSentence(0.3, { grade: 'small' })) || /보합권/.test(wonMoveSentence(0.3, { grade: 'ordinary' })) || !/환차손/.test(wonMoveSentence(2.4)) || !/강해졌습니다/.test(wonMoveSentence(-2.1))) fail('v59.76 the won sentence follows the 환율 axis edges (0.5% flat, 2% move)');
  // v59.85 (macro/AI review 11/8): one owner per macro read, shared by the chapters, the chain, the tiles, the release
  // bands and the AI blocks.
  if (!/원화만 약해졌습니다/.test(wonMoveSentence(1.5, { dxy20: 0 })) || /원화만/.test(wonMoveSentence(1.5, { dxy20: 1.4 }))) fail(`v59.85 a won move with the dollar index flat is named as won-specific: ${wonMoveSentence(1.5, { dxy20: 0 })}`);
  {
    const ms85 = await load('src/domain/macro/macro-signals.js');
    const fed = (rows) => rows.map(([date, value]) => ({ date, value }));
    if (ms85.policyCycle(fed([['2026-06-01', 3.75], ['2026-09-17', 4.0], ['2026-11-06', 4.0]])).state !== 'hiking' || ms85.policyCycle(fed([['2025-01-01', 4.5], ['2025-03-01', 4.25], ['2026-11-06', 4.25]])).state !== 'hold' || ms85.policyCycle([]).state !== 'unknown') fail('v59.85 the policy cycle is the last target move within 180 days (hiking / hold / unknown)');
    const brentLed = ms85.oilDivergence({ basis: 'futures', abnormal: false, diverges: false, brent20: -6.1, wti20: -1.1 });
    if (!brentLed.held || brentLed.kind !== 'brent-led') fail(`v59.85 a Brent fall WTI does not follow by half holds the WTI read as brent-led: ${JSON.stringify(brentLed)}`);
    const { verdictHorizonLine } = await load('src/domain/briefing/market-read.js');
  const { creditReleaseText } = await load('src/domain/market/credit/credit-read.js');
    const release = creditReleaseText({ hyBp: 348, hy5: 22, hy20: 33, latched: true });
    if (/450bp/.test(release) || !/\+15bp/.test(release) || !/\+25bp/.test(release) || !/중립$/.test(release)) fail(`v59.85 the HY release names only the unmet legs (5d < +15bp, 20d < +25bp): ${release}`);
    const fast5 = creditReleaseText({ hyBp: 400, hy5: 40, hy20: 10 });
    if (!/\+25bp 아래/.test(fast5) || /\+15bp|20거래일/.test(fast5)) fail(`v59.85 without the 20-session latch the five-session leg is creditState's +25bp: ${fast5}`);
    const stat = (value, d1) => ({ value, d1, date: '2026-11-06' });
    const upDay = verdictHorizonLine({ overall: '다소 부담', indexes: [['S&P 500', stat(100.3, 100)], ['나스닥 100', stat(101.4, 100)]] });
    if (!/^11\/6 지수는 올랐지만/.test(upDay?.text || '') || !/20거래일/.test(upDay.text) || !/나스닥 100 \+1\.4%/.test(upDay.detail)) fail(`v59.85 a burden verdict beside an up session names its horizon: ${JSON.stringify(upDay)}`);
    if (verdictHorizonLine({ overall: '혼조', indexes: [['S&P 500', stat(102, 100)]] }) || verdictHorizonLine({ overall: '다소 부담', indexes: [['S&P 500', stat(101, 100)], ['러셀 2000', stat(99, 100)]] }) || verdictHorizonLine({ overall: '다소 부담', indexes: [['S&P 500', stat(100.2, 100)]] })) fail('v59.85 the horizon line stays silent on 혼조, a split day, or a small move');
    // Missing and stale inputs: a month-over-month change needs the calendar month before; a direction
    // from one published measure names that measure only; a stale core PCE series publishes no derived rows.
    const { monthChangeAt } = await load('src/domain/macro/macro-read.js');
    if (monthChangeAt([{ date: '2025-09-01', value: 100 }, { date: '2025-11-01', value: 101 }], '2025-11') !== null || Math.abs(monthChangeAt([{ date: '2025-10-01', value: 100 }, { date: '2025-11-01', value: 101 }], '2025-11-15') - 1) > 1e-9) fail('v59.85 a month-over-month change spans exactly one calendar month');
    const pceMonths = Array.from({ length: 16 }, (_, i) => new Date(Date.UTC(2025, 6 + i, 1)).toISOString().slice(0, 10));
    let pceLevel = 100; const pceObs = pceMonths.map((date, i) => { pceLevel *= 1 + (i >= 13 ? 0.006 : 0.0022); return [date, Number(pceLevel.toFixed(3))]; });
    const { buildMacroChapters: chapters85 } = await load('src/domain/macro/macro-chapters.js');
    const pceOnly = chapters85({ macroHistory: { series: { corePceIndex: { observations: pceObs } } } }).chapters.find((row) => row.id === 'inflation');
    if (!pceOnly || /PCE·CPI/.test(pceOnly.mean || '') || !/다른 지표는 아직 확인되지 않았습니다/.test(pceOnly.mean || '')) fail(`v59.85 a PCE-only direction names core PCE alone: ${pceOnly?.mean}`);
    const { buildMacroReleaseEvidence } = await load('src/ai/context/macro-release-evidence.js');
    const staleRows = buildMacroReleaseEvidence({ macro: { corePce: 3.1, _asOf_corePce: pceObs.at(-1)[0] }, macroHistory: { series: { corePceIndex: { observations: pceObs, stale: true } } }, now: Date.parse('2026-12-01') }).map((row) => row.metric);
    if (staleRows.some((metric) => /core_pce_(?:3m_ann|mom)/.test(metric))) fail(`v59.85 a stale core PCE series publishes no derived pace rows: ${staleRows}`);
    const curveMacro = { t10y2y: 0.4, dgs2: 4.1, dgs10: 4.5, _asOf_t10y2y: '2026-11-06', _asOf_dgs2: '2026-11-06', _asOf_dgs10: '2026-11-06' };
    const curveNow = Date.parse('2026-11-08');
    const curveOf = (macro) => buildMacroReleaseEvidence({ macro, now: curveNow }).some((row) => row.metric === 'macro.curve_2s10s');
    if (!curveOf(curveMacro) || curveOf({ ...curveMacro, _freshness_t10y2y: 'stale-reference' }) || curveOf({ ...curveMacro, _freshness_dgs10: 'stale-reference' })) fail('v59.85 the 2s10s row needs the spread and both legs current');
    if (!/revalidate: \(summary\) => validator\([^)]*inflationDirection/.test(readFileSync(path.join(root, 'scripts/producer/market-narrative.mjs'), 'utf8'))) fail('v59.85 the retained reading is re-checked with the same inflation direction as a new one');
    const { buildChatMacroLines } = await load('src/ai/context/chat-macro-lines.js');
    const chat = buildChatMacroLines({ ctxId: 'macro', root: { _aioScreenBasisEvidence: () => [{ metric: 'macro.core_pce_yoy', value: 3.12, unit: 'percent', asOf: '2026-09-01', period: 'month', source: 'macro-release', evidenceId: 'mr:core_pce' }] }, timeLabel: 't' });
    if (!chat.some((line) => /근원 PCE 3\.12% \(2026-09 기준월, evidenceId=mr:core_pce\)/.test(line))) fail(`v59.85 the chat macro block cites the typed release row with its month and evidenceId: ${JSON.stringify(chat)}`);
    // A release the producer could not refresh stays out of the evidence rows, and the block says so with the held value.
    const heldMacro = { cpi: 3.7, _asOf_cpi: '2026-09-01', _freshness_cpi: 'stale-reference', pce: 3.6, _asOf_pce: '2026-09-01', _freshness_pce: 'observed' };
    const heldRows = buildMacroReleaseEvidence({ macro: heldMacro, now: Date.parse('2026-11-14') });
    const heldChat = buildChatMacroLines({ ctxId: 'macro', root: { _aioScreenBasisEvidence: () => heldRows, _aioServerMacro: heldMacro }, timeLabel: 't' });
    if (heldRows.some((row) => row.metric === 'macro.cpi_yoy') || !heldChat.some((line) => /최신 발표 미반영.*CPI 전년 대비 3\.7% \(2026-09 기준월\)/.test(line)) || heldChat.some((line) => /미반영.*PCE/.test(line)))
      fail(`v60.16 a stale release dropped from the AI evidence must be named as not yet reflected, with its held value and month: ${JSON.stringify(heldChat)}`);
    // Round 3: a core CPI pace whose year-ago month is missing has no same-month yoy beside it, and the direction row says
    // it read core PCE only; a +2.2% dollar near its 1-year low says where it sits, not '범위 중간'.
    const cpiGap = pceObs.filter(([date]) => date !== '2025-10-01');
    const { coreInflationRead } = await load('src/domain/macro/macro-read.js');
    const gapRead = coreInflationRead({ mh: { series: { corePceIndex: { observations: pceObs }, coreCpiIndex: { observations: cpiGap } } } });
    const gapChapter = chapters85({ macroHistory: { series: { corePceIndex: { observations: pceObs }, coreCpiIndex: { observations: cpiGap } } } }).chapters.find((row) => row.id === 'inflation');
    const gapRow = (gapChapter?.detail || []).find(([label]) => label === '근원 CPI 3개월 연율')?.[1] || '';
    // A missing 12-month base (October 2025) reads the 13-month change at a yearly rate and names the base month, so
    // core CPI still counts toward the direction; with the 13- and 11-month bases missing too there is no yoy.
    const exactYoy = coreInflationRead({ mh: { series: { corePceIndex: { observations: pceObs }, coreCpiIndex: { observations: pceObs } } } }).coreCpiYoy;
    // v60.19 (Codex numbers audit): the derived 13-month rate carries its own name and basis — never '전년 대비'/'1년치'.
    // The basis is a ", …" clause inside the reader's own parentheses — it names the missing month, and no
    // macro text nests a second pair of parentheses ('3.7% (10월, 13개월 연율 2.6% (25년 9월 대비, …))').
    const { maxParenDepth } = await load('scripts/ci-sentence-join-check.mjs');
    if (!gapRead.coreCpiYoy || gapRead.coreCpiYoy.label !== '13개월 연율' || gapRead.coreCpiYoy.note !== ', 25년 10월 지수가 없어 25년 9월 대비' || Math.abs(gapRead.coreCpiYoy.value - exactYoy.value) > 0.5 || exactYoy.note !== '' || exactYoy.label !== '전년 대비'
      || gapRead.direction.single || gapRead.directionLabel !== '물가 방향 (PCE·CPI)' || !/13개월 연율 [\d.]+%, 25년 10월 지수가 없어 25년 9월 대비\)/.test(gapRow) || /1년치 [\d.]+%/.test(gapRow) || !/10월/.test(gapRow)
      || !/13개월 연율 [\d.]+%, 25년 10월 지수가 없어 25년 9월 대비/.test(gapRead.direction.cpi?.text || '') || /전년 대비 [\d.]+%, 25년/.test(gapRead.direction.cpi?.text || '')
      || [gapRow, gapRead.direction.cpi?.text || '', ...(gapChapter?.detail || []).map(([, value]) => String(value))].some((text) => maxParenDepth(text) > 1)) {
      fail(`v60.16 a core CPI month without its 12-month base reads the 13-month base and names it, without nested parentheses: ${JSON.stringify({ yoy: gapRead.coreCpiYoy, exact: exactYoy, label: gapRead.directionLabel, gapRow, cpi: gapRead.direction.cpi?.text })}`);
    }
    // v60.19 (Codex numbers audit): every CPI print outside the board card names the month it shows — the 물가 axis's
    // '지금 숫자' (a held September CPI beside October readings) and the calendar's '직전' (read as the latest release).
    {
      const { buildMacroRead } = await load('src/domain/macro/macro-read.js');
      const { buildBriefingSchedule } = await load('src/domain/briefing/schedule.js');
      const heldMacro6 = { corePce: 2.9, _asOf_corePce: '2026-09-01', cpi: 3.7, _asOf_cpi: '2026-09-01', _freshness_cpi: 'stale-reference', _comparatorGapSeries: ['cpi', 'coreCpi'], pce: 2.8, _asOf_pce: '2026-09-01', _freshness_pce: 'observed' };
      const rowOf = (read) => { let text = null; JSON.stringify(read, (k, v) => { if (Array.isArray(v) && v[0] === '헤드라인 CPI, PCE') text = v[1]; return v; }); return text; };
      const axisText = rowOf(buildMacroRead({ macro: heldMacro6, macroHistory: { schemaVersion: 'macro-history.v1', series: {} } }));
      const sched = buildBriefingSchedule({ releases: { 'us-cpi': { nextRelease: '2026-12-10' } }, snapshot: { cpi: 3.7, coreCpi: 2.6, _fieldTs: { macro_cpi: '2026-09-01', macro_coreCpi: '2026-09-01' } }, nowMs: Date.parse('2026-12-08T00:00:00Z') }).find((row) => row.id === 'macro:us-cpi:2026-12-10');
      if (axisText !== '3.7%(9월분), 2.8%(9월분)' || sched?.last !== '직전 3.7%(9월분), 근원 2.6%(9월분)')
        fail(`v60.19 every CPI print names the month it shows: ${JSON.stringify({ axisText, last: sched?.last })}`);
    }
    const cpiNone = pceObs.filter(([date]) => !['2025-09-01', '2025-10-01', '2025-11-01'].includes(date));
    const noneRead = coreInflationRead({ mh: { series: { corePceIndex: { observations: pceObs }, coreCpiIndex: { observations: cpiNone } } } });
    const noneChapter = chapters85({ macroHistory: { series: { corePceIndex: { observations: pceObs }, coreCpiIndex: { observations: cpiNone } } } }).chapters.find((row) => row.id === 'inflation');
    const noneRow = (noneChapter?.detail || []).find(([label]) => label === '근원 CPI 3개월 연율')?.[1] || '';
    if (noneRead.coreCpiYoy !== null || !noneRead.direction.single || noneRead.directionLabel !== '물가 방향 (근원 PCE만)' || !/같은 달 1년치 없음/.test(noneRow)
      || !(noneChapter.detail || []).some(([label]) => label === '물가 방향 (근원 PCE만)')) fail(`v59.85 the core CPI pace pairs only with its own month: ${JSON.stringify({ yoy: noneRead.coreCpiYoy, label: noneRead.directionLabel, noneRow })}`);
    const dxyRows = []; for (let t = Date.UTC(2025, 9, 1); dxyRows.length < 260; t += 864e5) { const d = new Date(t); if (d.getUTCDay() % 6) dxyRows.push({ date: d.toISOString().slice(0, 10), dxy: dxyRows.length < 30 ? 110 : 100 }); }
    dxyRows.at(-1).dxy = 102.2;
    const dollar85 = chapters85({ history: dxyRows }).chapters.find((row) => row.id === 'dollar');
    if (!dollar85 || /범위 중간/.test(dollar85.mean) || !/1년 범위의 22% 위치로 상위 20%가 아니라/.test(dollar85.mean)) fail(`v59.85 the dollar sentence states only the computed range position: ${dollar85?.mean}`);
    // The growth chapter words real retail sales by the real change itself (near flat ±0.2% reads 버티는 정도), not by how
    // much CPI took off the nominal print.
    const growthOf = (cpiTo) => chapters85({ macroHistory: { series: { consumerSentiment: { observations: [['2026-09-01', 55]] }, retailSales: { observations: [['2026-08-01', 100], ['2026-09-01', 100.8]] }, cpiIndex: { observations: [['2026-08-01', 100], ['2026-09-01', cpiTo]] } } } }).chapters.find((row) => row.id === 'growth')?.mean || '';
    if (!/버티는 정도/.test(growthOf(100.65)) || /버티는 정도/.test(growthOf(100.45)) || !/실질로도 늘었지만/.test(growthOf(100.45)) || !/실질로 줄었습니다/.test(growthOf(101.1))) fail(`v59.86 real retail wording follows the real change: ${growthOf(100.65)} / ${growthOf(100.45)} / ${growthOf(101.1)}`);
    // Brent and WTI are compared on their last common close: a missing Brent print does not pair 11/6 WTI with 11/5 Brent.
    const oilRows = dxyRows.slice(-50).map((row) => ({ date: row.date, wti: 90, brent: 95 }));
    oilRows[oilRows.length - 1] = { date: oilRows.at(-1).date, wti: 75 };
    const oil85 = chapters85({ history: oilRows }).chapters.find((row) => row.id === 'oil');
    const oilGap = (oil85?.detail || []).find(([label]) => label === '브렌트 − WTI (같은 날)')?.[1] || '';
    if (!/^\$5\.0 \(/.test(oilGap) || /엇갈려/.test(oil85.mean)) fail(`v59.85 the oil chapter compares Brent and WTI on one common close: ${oilGap} / ${oil85?.mean}`);
    // The validator blocks an unqualified 재가속 when the direction is slowing, split or held; a named measure is allowed.
    const v85 = await import(pathToFileURL(path.join(root, 'scripts/lib/market-analysis-validate.mjs')).href);
    const held = { state: 'flat' };
    if (!v85.inflationReaccelContradicts(held) || v85.inflationReaccelContradicts({ state: 'up' }) || v85.inflationReaccelContradicts(null)
      || !v85.assertsInflationReaccel('물가가 재가속되고 있습니다.') || v85.assertsInflationReaccel('근원 CPI는 재가속 신호를 보였습니다.') || v85.assertsInflationReaccel('물가 재가속 경로라면 금리 부담이 커질 수 있습니다.')
      || v85.marketSentenceRejectReason('물가가 다시 빨라지며 금리 부담이 커진 하루였다.', { inflationNotReaccelerating: true }) !== 'inflation-direction'
      || v85.marketSentenceRejectReason('물가가 다시 빨라지며 금리 부담이 커진 하루였다.', {}) === 'inflation-direction') fail('v59.85 the 재가속 assertion is blocked symmetrically with 둔화');
    // A hedge in a later clause qualifies the consequence, not the 재가속 assertion; a hedge on the predicate or a leading
    // condition still makes the sentence a branch.
    if (!v85.assertsInflationReaccel('물가가 재가속되고 있어 금리가 더 오를 수 있습니다.')
      || v85.assertsInflationReaccel('물가가 재가속되고 있는지 확인해야 합니다.') || v85.assertsInflationReaccel('물가가 재가속되고 있을 가능성이 있습니다.') || v85.assertsInflationReaccel('물가가 재가속되고 있을 수 있습니다.')
      || v85.assertsInflationReaccel('CPI가 예상을 웃돌 경우 물가 재가속 신호로 읽힐 수 있습니다.')) fail('v59.86 the conditional marker must sit on the 재가속 predicate or a leading condition');
    // The trailing-year revenue growth needs the year-earlier quarters' revenue only: a derived Q4 without net income
    // blanks the income comparison, not the revenue growth (TSLA·PLTR·AVGO fell back to a ten-month-old fiscal year).
    const { buildTrailingYearRead } = await import(pathToFileURL(path.join(root, 'src/domain/fundamental/analysis-read.js')).href);
    const qEnds = ['2024-09-30', '2024-12-31', '2025-03-31', '2025-06-30', '2025-09-30', '2025-12-31', '2026-03-31', '2026-06-30'];
    const ttm = buildTrailingYearRead(qEnds.map((periodEnd, index) => ({ periodEnd, revenue: index < 4 ? 100 : 120, netIncome: index === 1 ? null : 10 })));
    if (!ttm || Math.abs(ttm.revenueYoy - 20) > 1e-9 || ttm.netIncomeYoy !== null || ttm.priorMargin !== null) fail(`v59.86 trailing-year revenue growth reads the year-earlier revenue alone: ${JSON.stringify(ttm)}`);
  }
}

// The arrow, the sign and the up/down colour follow the printed value: a change that prints 0.00% is flat.
{
  const { createFakeDocument } = await import(pathToFileURL(path.join(root, 'scripts/lib/fake-dom.mjs')).href);
  const { renderTickerHero } = await load('src/ui/pages/entity.js');
  const { renderDailyLoop } = await load('src/ui/components/daily-loop.js');
  const hero = (pct) => {
    const doc = createFakeDocument({ ids: ['ticker-hero-chg'] });
    renderTickerHero(doc, { id: 'AAPL', quote: { value: 100, pct, currency: 'USD' } }, { _currentTickerId: 'AAPL' });
    const node = doc.getElementById('ticker-hero-chg');
    return { text: node.textContent, up: node.classList.contains('up'), down: node.classList.contains('down') };
  };
  const kospi = (pct) => {
    const doc = createFakeDocument({ ids: ['home-daily-loop', 'home-kospi-chip', 'home-kospi-label', 'home-kospi-value', 'home-kospi-chg'] });
    renderDailyLoop({ documentRef: doc, root: { _liveData: { '^KS11': { price: 2500, pct, observedAt: '2026-11-10T05:00:00Z' } }, _aioHistory: [] }, store: null, regime: {} });
    const node = doc.getElementById('home-kospi-chg');
    return { text: node.textContent, up: node.classList.contains('pos'), down: node.classList.contains('neg') };
  };
  for (const pct of [0, -0.001, 0.004]) {
    const h = hero(pct), k = kospi(pct);
    if (h.text !== '0.00%' || h.up || h.down) fail(`v59.94 the ticker hero prints a change that rounds to zero flat, without an arrow or colour (${pct}): ${JSON.stringify(h)}`);
    if (k.text !== '0.00%' || k.up || k.down) fail(`v59.94 the 코스피 chip prints a change that rounds to zero without a rising or falling colour (${pct}): ${JSON.stringify(k)}`);
  }
  const heroUp = hero(1.234), heroDown = hero(-1.234), kospiUp = kospi(1.234), kospiDown = kospi(-1.234);
  if (heroUp.text !== '▲ +1.23%' || !heroUp.up || heroUp.down) fail(`v59.94 a rising ticker hero change reads ▲ +1.23% in the rising colour: ${JSON.stringify(heroUp)}`);
  if (heroDown.text !== '▼ 1.23%' || !heroDown.down || heroDown.up) fail(`v59.94 a falling ticker hero change reads ▼ 1.23% in the falling colour: ${JSON.stringify(heroDown)}`);
  if (kospiUp.text !== '+1.23%' || !kospiUp.up || kospiUp.down) fail(`v59.94 a rising 코스피 chip change is +1.23% in the rising colour: ${JSON.stringify(kospiUp)}`);
  if (kospiDown.text !== '-1.23%' || !kospiDown.down || kospiDown.up) fail(`v59.94 a falling 코스피 chip change is -1.23% in the falling colour: ${JSON.stringify(kospiDown)}`);
}

// Comparison words follow the printed difference, and the sector sentence counts the sectors it read.
{
  const { createFakeDocument } = await import(pathToFileURL(path.join(root, 'scripts/lib/fake-dom.mjs')).href);
  const { writeSectorHero } = await load('src/ui/pages/themes/sectors.js');
  const { createInspectorController } = await load('src/ui/pages/screener/inspector.js');
  const sectorDoc = createFakeDocument({ ids: ['rrg-rotation-read'] });
  writeSectorHero(sectorDoc, {}, { session: '2026-11-27', sectors: [{ label: 'A', cell: 'neither' }, { label: 'G', cell: null }] });
  const sectorRead = sectorDoc.getElementById('rrg-rotation-read').textContent;
  if (!sectorRead.includes('가격·추정 함께 약함 A') || sectorRead.includes('G') || sectorRead.includes('약한 섹터')) fail(`v60.71 the sector head names only the sectors the evidence table placed in a cell: ${sectorRead}`);
  const session = '2026-11-09';
  const row = { sym: 'AAA', name: 'A', ret3m: 10.0, ret1m: 1, factorSessionDate: session, screenStatus: 'passed', instrumentRef: { market: 'US', currency: 'USD' } };
  const spy = { sym: 'SPY', ret3m: 10.04, factorSessionDate: session, instrumentRef: { market: 'US', currency: 'USD' } };
  const inspectorDoc = createFakeDocument();
  const ctx = { documentRef: inspectorDoc, root: {}, store: createStore({ initialState: { screener: { rows: [row, spy] } } }), bag: createResourceBag(), actions: [],
    liveReader: () => null, watchlistReader: () => [], profileReader: () => null, selectedSymbols: new Set(), compareSymbols: new Set() };
  createInspectorController(ctx);
  ctx.renderWhyDrawer(row);
  const preview = inspectorDoc.getElementById('scr-why-preview').textContent;
  if (!preview.includes('S&P 500과 비슷합니다') || preview.includes('낮습니다')) fail(`v59.94 a 3-month gap that prints 0.0%p reads 비슷합니다, not 낮습니다: ${preview}`);
  ctx.renderWhyDrawer({ ...row, ret3m: 8.5 });
  const lower = inspectorDoc.getElementById('scr-why-preview').textContent;
  if (!lower.includes('S&P 500보다 1.5%p 낮습니다')) fail(`v59.94 a real 3-month gap still names its size and direction: ${lower}`);
}

// The refresh scheduler announces aio:refresh:done on window: a mounted page repaints from it and lets it go on teardown.
// The screener's population line keeps the ranking weights in its hover beside the fixed sentence.
{
  const { createFakeDocument, shellIds } = await import(pathToFileURL(path.join(root, 'scripts/lib/fake-dom.mjs')).href);
  const { createScreenerPage } = await load('src/ui/pages/screener.js');
  const listeners = new Map();
  const win = {
    fetch: () => Promise.reject(new Error('offline gate')), _liveData: {},
    addEventListener: (type, fn) => { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); },
    removeEventListener: (type, fn) => { listeners.get(type)?.delete(fn); },
    dispatchEvent: (event) => { for (const fn of [...(listeners.get(event.type) || [])]) fn(event); return true; }
  };
  const doc = createFakeDocument({ ids: shellIds(readFileSync(path.join(root, 'index.html'), 'utf8')) });
  const screenerStore = createStore({ initialState: { screener: { rows: [{ sym: 'AAA', ret3m: 5, screenRank: 1, screenStatus: 'passed' }], metadata: { ranking: { ranked: 1, appliedFactorWeights: { momentum: 0.6, trend: 0.4 } } } } } });
  const dispose = createScreenerPage({ documentRef: doc, store: screenerStore, root: win, readLiveData: () => ({}), workbench: { run: async () => null, getDefaultScreens: () => [] } }).mount();
  const note = doc.getElementById('scr-population-note');
  if (!note.title.includes('모멘텀 60%') || !note.title.includes('백분위는 같은 시장')) fail(`v59.94 the screener population hover names the ranking weights and the fixed sentence: ${note.title}`);
  note.title = '';
  win.dispatchEvent({ type: 'aio:refresh:done' });
  if (!note.title.includes('모멘텀')) fail('v59.94 aio:refresh:done dispatched on window repaints the mounted screener');
  if (typeof dispose === 'function') dispose();
  const left = ['aio:refresh:done', 'aio:liveDataReceived'].reduce((sum, type) => sum + (listeners.get(type)?.size || 0), 0);
  if (typeof dispose !== 'function' || left) fail(`v59.94 the screener's window refresh listeners are removed on teardown (left ${left})`);
}

// A value that rounds to zero at the digits a site prints carries no sign and no up/down class; a real move keeps both.
{
  const { createFakeDocument } = await import(pathToFileURL(path.join(root, 'scripts/lib/fake-dom.mjs')).href);
  const { createInspectorController } = await load('src/ui/pages/screener/inspector.js');
  const { renderPortfolioBacktestLab } = await load('src/ui/components/portfolio-backtest-lab.js');
  const { renderBacktest } = await load('src/ui/pages/screener/validation-tab.js');
  const probes = (digits) => { const tiny = 0.4 * 10 ** -digits; return { flat: [0, -tiny, tiny], up: 1.26, down: -1.26 }; };
  const inspectorMove = (ret1m) => {
    const doc = createFakeDocument();
    const row = { sym: 'AAA', name: 'A', ret1m, ret3m: 5, factorSessionDate: '2026-11-09', screenStatus: 'passed', instrumentRef: { market: 'US', currency: 'USD' } };
    const ctx = { documentRef: doc, root: {}, store: createStore({ initialState: { screener: { rows: [row] } } }), bag: createResourceBag(), actions: [],
      liveReader: () => null, watchlistReader: () => [], profileReader: () => null, selectedSymbols: new Set(), compareSymbols: new Set() };
    createInspectorController(ctx);
    ctx.renderWhyDrawer(row);
    const node = doc.getElementById('scr-why-move');
    return { text: node.textContent, up: node.classList.contains('sx-up'), down: node.classList.contains('sx-down') };
  };
  const labActive = (pct) => {
    const out = {};
    renderPortfolioBacktestLab({ ok: true, performance: { activeReturn: pct / 100, informationRatio: 0.5, trackingError: 0.02 }, settings: {}, warnings: [] }, { root: {}, documentRef: { getElementById: () => out } });
    const [, cls = '', text = ''] = String(out.innerHTML).match(/초과 수익 \/ 정보비율<\/div><div class="wsl-bt-kpi-v ([\w-]*)">([^<]*)</) || [];
    return { text, up: cls === 'is-up', down: cls === 'is-loss', cls };
  };
  const icBar = (value) => {
    const doc = createFakeDocument();
    renderBacktest(doc, { backtest: { ic: { momentum: value, composite: 0.01 } } }, {}, []);
    const bars = doc.getElementById('screener-backtest-panel').children.find((node) => node.classList.contains('scr-ic-bars'));
    const line = bars.children[0];
    const fill = line.children[1].children[0];
    return { text: line.children[2].textContent, up: fill.classList.contains('is-up'), down: fill.classList.contains('is-down'), width: fill.style.width };
  };
  const { returnColor, returnText } = await load('src/ui/pages/screener/model.js');
  const screenerReturn = (value) => ({ text: returnText(value), up: returnColor(value) === 'var(--color-data-up)', down: returnColor(value) === 'var(--color-data-down)' });
  const labAnnual = (pct) => {
    const out = {};
    renderPortfolioBacktestLab({ ok: true, performance: {}, annualRows: [{ year: 2025, return: pct / 100, balance: 1, benchmarkReturn: null, benchmarkBalance: 1 }], settings: {}, warnings: [] }, { root: {}, documentRef: { getElementById: () => out } });
    const [, cls = '', text = ''] = String(out.innerHTML).match(/<td class="wsl-bt-c is-fig">2025<\/td><td class="wsl-bt-c is-fig is-r ?([\w-]*)">([^<]*)</) || [];
    return { text, up: cls === 'is-up', down: cls === 'is-down', cls };
  };
  const { renderKrThemeArtifact } = await load('src/ui/pages/themes/sectors.js');
  const krThemeBar = (ret1m) => {
    const doc = createFakeDocument();
    const codes = ['000001', '000002', '000003'];
    const rows = codes.map((code) => ({ sym: `${code}.KS`, ret1m, ret3m: 1, factorSessionDate: '2026-11-10' }));
    renderKrThemeArtifact({ documentRef: doc, root: { KR_THEME_MAP: { semis: codes.map((code) => ({ code })) } }, store: { getState: () => ({ screener: { rows } }) } });
    const findBar = (node) => node?.classList?.contains('thp-strength-bar') ? node : (node?.children || []).map(findBar).find(Boolean) || null;
    const findValue = (node) => node?.classList?.contains('stock-read-bar-value') ? node : (node?.children || []).map(findValue).find(Boolean) || null;
    const host = doc.getElementById('kr-themes-artifact-read');
    const bar = findBar(host);
    // A bar drawn left of the zero line reads as a fall as much as the falling class does.
    return { text: findValue(host)?.textContent || '', up: !!bar?.classList.contains('is-up'), down: !!bar?.classList.contains('is-down') || /^calc/.test(bar?.style?.left || '') };
  };
  const sites = [
    ['screener inspector 1-month move', inspectorMove, 1, 1, (t) => t.replace(/^1개월 /, '')],
    ['portfolio backtest active return', labActive, 2, 1, (t) => t.split(' / ')[0]],
    ['screener validation IC bar', icBar, 3, 0.1, (t) => t],
    ['screener table return colour', screenerReturn, 1, 1, (t) => t, 'v59.98'],
    ['portfolio backtest annual return', labAnnual, 2, 1, (t) => t, 'v59.98'],
    ['Korean theme 1-month bar', krThemeBar, 1, 1, (t) => t.replace(/^1개월 /, '').split(',')[0], 'v59.98']
  ];
  for (const [label, read, digits, scale, printed, release = 'v59.97'] of sites) {
    const { flat, up, down } = probes(digits);
    for (const value of flat) {
      const got = read(value);
      if (got.up || got.down || /^[+-]/.test(printed(got.text)) || (got.width && got.width !== '0%')) fail(`${release} the ${label} prints a value that rounds to zero flat, with no sign or up/down class (${value}): ${JSON.stringify(got)}`);
    }
    const rising = read(up * scale), falling = read(down * scale);
    if (!rising.up || rising.down || /^-/.test(printed(rising.text))) fail(`${release} a rising ${label} keeps its rising class: ${JSON.stringify(rising)}`);
    if (!falling.down || falling.up || !/^-/.test(printed(falling.text))) fail(`${release} a falling ${label} keeps its minus sign and falling class: ${JSON.stringify(falling)}`);
  }
}
// A market sentence reads the series it prints and the bands the other screens share.
{
  // The 10-year direction word follows the printed span (^TNX); the FRED legs only split it when the FRED total agrees.
  const { buildMarketStory } = await load('src/domain/market/story/market-story.js');
  const { buildMacroChapters } = await load('src/domain/macro/macro-chapters.js');
  const days = []; let t = Date.parse('2026-09-14T00:00:00Z');
  while (days.length < 40) { const at = new Date(t); if (at.getUTCDay() >= 1 && at.getUTCDay() <= 5) days.push(at.toISOString().slice(0, 10)); t += 86400000; }
  const last = days.length - 1;
  const ratesCase = (tnxBp, fredBp, realBp, beBp) => {
    const history = days.map((date, i) => ({ date, spx: 6000 + i * 5, ndx: 20000 + i * 20, rsp: 180 + i * 0.1, tnx: +(4.2 + (i === last ? tnxBp / 100 : 0)).toFixed(4) }));
    const obs = (base, bp) => days.map((date, i) => [date, +(base + (i === last ? bp / 100 : 0)).toFixed(4)]);
    const macroHistory = { series: { dgs10: { observations: obs(4.2, fredBp) }, realYield10: { observations: obs(1.9, realBp) }, breakeven10: { observations: obs(2.3, beBp) } } };
    const story = buildMarketStory({ history, macroHistory, nowMs: Date.parse(`${days[last]}T23:00:00Z`) });
    const chapter = buildMacroChapters({ macroHistory, history }).chapters.find((row) => row.id === 'rates');
    return { kind: story.rates?.kind, read: story.checks?.find((row) => row.id === 'rates')?.read || '', lead: story.lead || '', mean: chapter?.mean || '' };
  };
  const tnxMoved = ratesCase(11, 8, 5, 3);
  if (tnxMoved.kind === 'flat' || /큰 변화가 없습니다/.test(tnxMoved.read) || !/10년 금리 \+11bp/.test(tnxMoved.lead) || /실질금리 상승|기대인플레 상승/.test(tnxMoved.read)) fail(`v59.97 a +11bp printed 10-year with FRED +8bp is not read flat and claims no real/breakeven split: ${JSON.stringify(tnxMoved)}`);
  if (/큰 변화가 없습니다/.test(tnxMoved.mean) || /실질금리에서|기대인플레에서/.test(tnxMoved.mean)) fail(`v59.97 the 매크로 rates chapter reads a +11bp printed 10-year (FRED +8bp) as moved, without a split claim: ${tnxMoved.mean}`);
  const opposite = ratesCase(11, -12, -9, -3);
  if (opposite.kind === 'growth-fear' || /하락/.test(opposite.read) || /하락/.test(opposite.mean)) fail(`v59.97 a printed +11bp never reads as a fall because FRED fell: ${JSON.stringify(opposite)}`);
  const fredMoved = ratesCase(8, 11, 7, 4);
  if (fredMoved.kind !== 'flat' || !/큰 변화가 없습니다/.test(fredMoved.read) || !/큰 변화가 없습니다/.test(fredMoved.mean)) fail(`v59.97 a +8bp printed 10-year reads flat even when FRED moved +11bp: ${JSON.stringify(fredMoved)}`);
  const hidden = ratesCase(1, 1, 12, -11); const hiddenDown = ratesCase(1, 1, -12, 11); const small = ratesCase(1, 1, 6, -5);
  if (hidden.kind !== 'offset' || /큰 변화가 없습니다/.test(hidden.read) || !/실질금리 \+12bp를 기대인플레 -11bp가 상쇄/.test(hidden.read) || !/상쇄/.test(hidden.lead) || hiddenDown.kind !== 'offset' || small.kind !== 'flat' || !/큰 변화가 없습니다/.test(small.read))
    fail(`v60.16 the week's rates line names two cancelling legs by the 매크로 chapter's rule: ${JSON.stringify({ hidden, hiddenDown: hiddenDown.kind, small: small.kind })}`);
  // The week's weak CCC tail is CCC's own record: +30bp is a tail on a quiet record and an ordinary week on a wide one.
  const { cccTailLine } = await load('src/domain/briefing/credit-reading.js');
  const { RULES: tailRules } = await load('src/domain/rules/thresholds.js');
  const long = []; let lt = Date.parse('2026-01-05T00:00:00Z');
  while (long.length < 200) { const at = new Date(lt); if (at.getUTCDay() >= 1 && at.getUTCDay() <= 5) long.push(at.toISOString().slice(0, 10)); lt += 86400000; }
  const tailCase = (swing) => {
    const ccc = long.map((date, i) => [date, +(9 + swing * Math.sin(i / 2)).toFixed(4)]);
    ccc[ccc.length - 1][1] = +(ccc[ccc.length - 6][1] + 0.30).toFixed(4);
    const macroHistory = { series: { hyOas: { observations: long.map((date) => [date, 3]) }, cccOas: { observations: ccc } } };
    const history = long.map((date, i) => ({ date, spx: 6000 + i, ndx: 20000 + i * 4, rsp: 180 + i * 0.02 }));
    const credit = buildMarketStory({ history, macroHistory, nowMs: Date.parse(`${long.at(-1)}T23:00:00Z`) }).credit;
    return { bp: Math.round(credit?.ccc?.bp), tail: credit?.cccTail, line: Math.round(cccTailLine(macroHistory, 5, tailRules.credit.widen5dBp, long.at(-1))) };
  };
  const quietTail = tailCase(0); const wideTail = tailCase(0.5);
  if (quietTail.bp !== 30 || quietTail.tail !== true || quietTail.line !== tailRules.credit.widen5dBp || wideTail.bp !== 30 || wideTail.tail !== false || !(wideTail.line > 30))
    fail(`v60.16 the story's weak CCC tail reads CCC's own five-session record with the axis floor: ${JSON.stringify({ quietTail, wideTail })}`);
  if (/큰 변화가 없습니다/.test(hidden.mean) || !/실질금리 \+12bp를 기대인플레 -11bp가 상쇄/.test(hidden.mean) || !/할인율 부담은 커진/.test(hidden.mean) || !/물가 기대가 올라/.test(hiddenDown.mean) || !/큰 변화가 없습니다/.test(small.mean)) {
    fail(`v60.16 a quiet 10-year whose real-yield and breakeven legs cancel names both legs: ${JSON.stringify({ hidden: hidden.mean, hiddenDown: hiddenDown.mean, small: small.mean })}`);
  }
  const realUp = ratesCase(12, 12, 9, 3);
  if (realUp.kind !== 'real-up' || !/실질금리 상승/.test(realUp.read) || !/상승이 실질금리에서/.test(realUp.mean)) fail(`v59.97 both +12bp with a real-yield share of 0.75 keep the real-up reading: ${JSON.stringify(realUp)}`);
  // With the 10-year two sessions behind the S&P 500 close, the story and the rates axis quote one 5-session change.
  {
    const { buildMarketRegime } = await load('src/domain/briefing/market-read.js');
    const lagged = days.map((date, i) => ({ date, spx: 6000 + i * 5, ndx: 20000 + i * 20, rsp: 180 + i * 0.1, ...(i > last - 2 ? {} : { tnx: +(4.2 + i * 0.03).toFixed(4) }) }));
    const obs = (base) => days.map((date, i) => [date, +(base + i * 0.01).toFixed(4)]);
    const macroHistory = { series: { dgs10: { observations: obs(4.2) }, realYield10: { observations: obs(1.9) }, breakeven10: { observations: obs(2.3) } } };
    const nowMs = Date.parse(`${days[last]}T23:00:00Z`);
    const regime = buildMarketRegime({ history: lagged, macroHistory, now: nowMs });
    const tenRow = (regime.axes || []).find((axis) => axis.id === 'rates')?.evidence?.find(([label]) => label === '미 10년물')?.[1] || '';
    const axis5 = Number((tenRow.match(/5거래일 ([+-]?\d+)bp/) || [])[1]);
    const story = buildMarketStory({ history: lagged, macroHistory, nowMs });
    const storyValue = story.checks?.find((row) => row.id === 'rates')?.value || '';
    const story5 = Number((storyValue.match(/\(([+-]?\d+)bp\)/) || [])[1]);
    if (!Number.isFinite(axis5) || axis5 !== story5 || story.rates?.ten?.toDate !== days[last - 2]) fail(`v59.98 a 10-year two sessions behind: the 시장 상태 story quotes the rates axis's 5-session change (axis ${tenRow} | story ${storyValue}, through ${story.rates?.ten?.toDate})`);
  }

  // The breadth pair states the edge it flips on, and extreme fear is the gauge's own band.
  const { crossReadings } = await load('src/domain/market/regime/cross-readings.js');
  const xdays = []; for (let d = Date.parse('2026-06-01T12:00:00Z'); xdays.length < 80; d += 86400000) { const day = new Date(d); if (![0, 6].includes(day.getUTCDay())) xdays.push(day.toISOString().slice(0, 10)); }
  const pairOf = (b50, fg) => Object.fromEntries(crossReadings({ history: xdays.map((date, i) => ({ date, spx: i < 79 ? 5000 : 4800, breadth50: b50, vix: 15, vix3m: 18, fg })), day: null }).map((row) => [row.id, row.text]));
  const mid = pairOf(48, 50)['trend-breadth'] || '', wide = pairOf(44, 50)['trend-breadth'] || '', held = pairOf(60, 50)['trend-breadth'] || '';
  if (!/폭 방향 미정/.test(mid) || !/넓은 하락/.test(wide) || !/좁은 조정/.test(held) || !/45% 미만이면/.test(held)) fail(`v59.97 the breadth pair flips at the 45% edge it names: ${JSON.stringify({ mid, wide, held })}`);
  const fearAt = (fg) => pairOf(60, fg)['volatility-sentiment'] || '';
  if (/겁만 난 상태/.test(fearAt(25)) || /겁만 난 상태/.test(fearAt(24.6)) || !/겁만 난 상태/.test(fearAt(24))) fail(`v59.97 the sentiment pair calls extreme fear only where the gauge does (24 yes; 25 and 24.6 no): ${[25, 24.6, 24].map(fearAt).join(' | ')}`);

  // Sector counts follow the printed one-decimal move.
  const { buildMarketFlow } = await load('src/domain/market/regime/market-flow.js');
  const fsession = '2026-10-22';
  const frotation = (daily) => ({ schemaVersion: 'rotation-history.v1', modelVersion: 'rrg.v3', benchmark: 'SPY', timeframe: '1d', priceBasis: 'adjusted-close', decisionUse: false, allowedUseCeiling: 'reference', latestCompletedSession: fsession,
    items: Object.fromEntries(Object.entries(daily).map(([symbol, value]) => [symbol, { status: 'CURRENT', sessionDate: fsession, rsRatio: 101, rsMomentum: 101, quadrant: 'Leading', dailyPct: value, weeklyPct: value, alignedSessionCount: 60, observedAt: '2026-10-22T20:00:00.000Z', fetchedAt: '2026-10-22T20:20:00.000Z' }])) });
  const flatSector = buildMarketFlow({ rotationHistory: frotation({ XLP: 0.04, XLU: 2.1, XLV: 1.3, XLF: 1.1, XLRE: 1.1, XLB: 0.7, XLY: -0.5, XLE: -0.9, XLI: -1, XLC: -1.4, XLK: -0.03 }), history: [], nowMs: Date.parse('2026-10-23T01:00:00Z') });
  if (flatSector.up !== 5 || flatSector.down !== 4 || /필수소비재|기술/.test(flatSector.line || '') || !/11개 업종 중 5개 상승/.test(flatSector.line || '')) fail(`v59.97 a sector printing 0.0% is in neither the counts nor the lists: ${flatSector.up}/${flatSector.down} ${flatSector.line}`);

  // One rank phrase for a record percentile, shared by the 시장 상태 분배일 card and the page-flow line.
  const { recordRankPhrase } = await load('src/domain/briefing/market-read.js');
  if (recordRankPhrase(55) !== '중간쯤' || recordRankPhrase(65) !== '상위 35%에 드는 많은 편' || recordRankPhrase(35) !== '하위 35%에 드는 적은 편' || recordRankPhrase(null) !== '') fail(`v59.97 the record rank phrase uses the 60/40 bands: ${[55, 65, 35].map(recordRankPhrase).join(' | ')}`);
}

// v60.46 (UI behaviour audit): what the reader can do with ranges, the compare tray, Back, a composing Escape, a failed
// chart load, the shelf's opened marks and a refused holding.
{
  const { createFakeDocument } = await import(pathToFileURL(path.join(root, 'scripts/lib/fake-dom.mjs')).href);
  const focusable = (doc) => {
    const make = doc.createElement.bind(doc);
    doc.createElement = (tag) => Object.assign(make(tag), { focus() { doc.activeElement = this; }, getClientRects: () => [1] });
    return doc;
  };
  // 1. One range rule: RSI 80~20 is invalid at the inputs, and the run preview reads the same min and max the table does.
  const { rangeInverted, invertedConditionPairs } = await load('src/domain/screener/custom-conditions.js');
  if (!rangeInverted(80, 20) || rangeInverted(20, 80) || rangeInverted(null, 20) || rangeInverted(30, 30) || !rangeInverted(30, 30, { strict: true })) fail('v60.46 one range rule: a lower bound above the upper bound is inverted');
  const pairs = invertedConditionPairs([{ id: 'rsi-min', value: 80 }, { id: 'rsi-max', value: 20 }, { id: 'ret3m-min', value: 5 }, { id: 'ret3m-max', value: 10 }]);
  if (pairs.length !== 1 || pairs[0][0].id !== 'rsi-min' || pairs[0][1].id !== 'rsi-max') fail(`v60.46 the 맞춤 조건 pairs use the same range rule: ${JSON.stringify(pairs)}`);
  const { filterRows, readRsiRange, renderFilterChips } = await load('src/ui/pages/screener/filters.js');
  const { builderConditions } = await load('src/ui/pages/screener/workbench.js');
  const rangeDoc = createFakeDocument();
  const box = rangeDoc.createElement('span');
  const rsiMin = rangeDoc.getElementById('scr-rsi-min'), rsiMax = rangeDoc.getElementById('scr-rsi-max');
  box.append(rsiMin, rsiMax);
  rsiMax.value = '20';
  const onlyMax = builderConditions(rangeDoc).find((item) => item.field === 'rsi');
  if (!onlyMax || onlyMax.max !== 20 || onlyMax.min != null) fail(`v60.46 the run preview takes the RSI upper bound the table applies: ${JSON.stringify(onlyMax)}`);
  rsiMin.value = '80';
  const rows = [{ sym: 'AAA', rsi: 85, instrumentRef: { market: 'US', currency: 'USD' } }, { sym: 'BBB', rsi: 15, instrumentRef: { market: 'US', currency: 'USD' } }];
  const both = builderConditions(rangeDoc).find((item) => item.field === 'rsi');
  if (!readRsiRange(rangeDoc).inverted || filterRows(rows, rangeDoc).length || both?.min !== 80 || both?.max !== 20) fail('v60.46 an inverted RSI range keeps no row in the table and reaches the preview as typed (the contract refuses it)');
  renderFilterChips(rangeDoc);
  const rangeNote = rangeDoc.getElementById('scr-rsi-min-error');
  if (rsiMin.getAttribute('aria-invalid') !== 'true' || rsiMax.getAttribute('aria-invalid') !== 'true' || rsiMax.getAttribute('aria-describedby') !== 'scr-rsi-min-error' || rangeNote?.textContent !== '최소값이 최대값보다 큽니다') fail('v60.46 an inverted RSI range is marked on both inputs with one short message');
  rsiMin.value = '10';
  renderFilterChips(rangeDoc);
  if (rsiMin.hasAttribute('aria-invalid') || rsiMax.hasAttribute('aria-describedby')) fail('v60.46 a corrected range clears both marks');

  // 2. Each compare item has its own 빼기, and focus lands on the next item, else back on the control that added it.
  const { createInspectorController } = await load('src/ui/pages/screener/inspector.js');
  const trayDoc = focusable(createFakeDocument());
  const addButton = trayDoc.createElement('button');
  addButton.dataset.aioScreenerAction = 'why-compare';
  trayDoc.body.append(addButton);
  const compareSymbols = new Set();
  const trayCtx = { documentRef: trayDoc, root: {}, store: createStore({ initialState: { screener: { rows: [{ sym: 'AAA', name: 'A' }, { sym: 'BBB', name: 'B' }] } } }), bag: createResourceBag(), actions: [],
    liveReader: () => null, watchlistReader: () => [], profileReader: () => null, selectedSymbols: new Set(), compareSymbols };
  createInspectorController(trayCtx);
  trayCtx.renderNow = () => {}; trayCtx.showCompareNotice = () => {};
  const act = (action, argument) => trayCtx.actions.some((handle) => handle(action, argument, null));
  trayDoc.activeElement = addButton; trayCtx.toggleCompare('AAA');
  trayDoc.activeElement = addButton; trayCtx.toggleCompare('BBB');
  const removers = () => trayDoc.getElementById('scr-compare-list').querySelectorAll('[data-aio-screener-action="remove-compare"]');
  if (removers().map((node) => node.getAttribute('aria-label')).join() !== 'AAA 비교에서 빼기,BBB 비교에서 빼기') fail('v60.46 each compare item has a 빼기 button named with its ticker');
  act('remove-compare', 'AAA');
  if (compareSymbols.has('AAA') || trayDoc.activeElement !== removers()[0] || removers()[0].dataset.aioScreenerArg !== 'BBB') fail('v60.46 removing a compare item moves focus to the item now in its place');
  act('clear-compare');
  if (compareSymbols.size || trayDoc.activeElement !== addButton) fail('v60.46 비교 비우기 returns focus to the control that added the compare');

  // 3/4. Back closes the layers that follow navigation (drawer, search) without returning focus to the old screen, and focus
  // left on nothing lands on the new screen's heading. Escape while composing keeps a search field's text.
  const { openLayer, openLayerCount } = await load('src/ui/behaviors/layers.js');
  const viewListeners = new Map();
  const navDoc = focusable(createFakeDocument());
  navDoc.defaultView = { setTimeout: (fn) => fn(), addEventListener: (type, fn) => { viewListeners.set(type, [...(viewListeners.get(type) || []), fn]); } };
  const keyListeners = [];
  const addDocListener = navDoc.addEventListener?.bind(navDoc);
  navDoc.addEventListener = (type, fn, options) => { if (type === 'keydown') keyListeners.push(fn); addDocListener?.(type, fn, options); };
  const pageNode = navDoc.createElement('section'); pageNode.id = 'page-home'; pageNode.className = 'page active';
  const heading = navDoc.createElement('h1'); heading.className = 'page-title';
  pageNode.append(heading); navDoc.body.append(pageNode);
  const calls = [];
  const layerRoot = navDoc.createElement('div'); navDoc.body.append(layerRoot);
  const closeDrawer = openLayer({ root: layerRoot, documentRef: navDoc, inert: false, focus: false, onDismiss: () => { calls.push('dismiss'); closeDrawer(); }, onNavigate: () => { calls.push('navigate'); closeDrawer(); } });
  const keepTip = openLayer({ documentRef: navDoc, modal: false, onDismiss() {} });
  navDoc.activeElement = navDoc.body;
  (viewListeners.get('popstate') || []).forEach((fn) => fn({ type: 'popstate' }));
  if (calls.join() !== 'navigate' || openLayerCount(navDoc) !== 1 || navDoc.activeElement !== heading) fail(`v60.46 Back closes the navigation layers through onNavigate and focuses the new screen's heading: ${calls.join()} ${openLayerCount(navDoc)}`);
  (viewListeners.get('hashchange') || []).forEach((fn) => fn({ type: 'hashchange' }));
  if (calls.join() !== 'navigate') fail('v60.46 the hashchange after a popstate closes nothing twice');
  keepTip();
  // The search modal and the drawer are wired to that rule: Back closes each, and the drawer leaves focus on the heading.
  const backWindow = () => {
    const listeners = new Map();
    return { listeners, setTimeout: (fn) => fn(), addEventListener: (type, fn) => { listeners.set(type, [...(listeners.get(type) || []), fn]); }, removeEventListener() {},
      back() { for (const type of ['popstate', 'hashchange']) (listeners.get(type) || []).forEach((fn) => fn({ type })); } };
  };
  const withHeading = (doc) => {
    const screen = doc.getElementById('page-home'); screen.className = 'page active';
    const title = doc.createElement('h1'); title.className = 'page-title'; screen.append(title);
    return title;
  };
  {
    const { createCommandSearch } = await load('src/ui/navigation/command-search.js');
    const searchDoc = focusable(createFakeDocument());
    const searchWindow = backWindow();
    searchDoc.defaultView = searchWindow;
    const searchHeading = withHeading(searchDoc);
    const dialogNode = searchDoc.getElementById('aio-command-search');
    Object.assign(dialogNode, { open: false, showModal() { this.open = true; }, close() { this.open = false; } });
    const opener = searchDoc.createElement('button'); searchDoc.body.append(opener);
    const search = createCommandSearch({ root: { setTimeout, clearTimeout, _aioFocusOrigin: () => opener }, documentRef: searchDoc });
    search.open();
    searchWindow.back();
    if (search.isOpen() || openLayerCount(searchDoc) || searchDoc.activeElement !== searchHeading) fail(`v60.46 Back closes the command search and focuses the new screen's heading, not the old opener (open ${search.isOpen()}, layers ${openLayerCount(searchDoc)})`);
  }
  {
    const { installResponsiveShell } = await load('src/ui/components/responsive-shell.js');
    const shellDoc = focusable(createFakeDocument());
    const shellWindow = Object.assign(backWindow(), {
      matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
      MutationObserver: class { observe() {} disconnect() {} },
      requestAnimationFrame: () => 0, cancelAnimationFrame() {}, getComputedStyle: () => ({ visibility: 'visible' })
    });
    shellDoc.defaultView = shellWindow;
    const shellHeading = withHeading(shellDoc);
    const sidebar = shellDoc.getElementById('aio-navigation'); sidebar.className = 'sidebar';
    // As in a browser, the inert property is the attribute (focus left inside the closed drawer is then inside [inert]).
    Object.defineProperty(sidebar, 'inert', { get() { return this.hasAttribute('inert'); }, set(on) { if (on) this.setAttribute('inert', ''); else this.removeAttribute('inert'); } });
    shellDoc.getElementById('main-content').className = 'main';
    const toggle = shellDoc.getElementById('sidebar-toggle-btn');
    const dispose = installResponsiveShell(shellWindow, shellDoc);
    shellDoc.dispatchEvent({ type: 'click', target: toggle, preventDefault() {}, stopImmediatePropagation() {} });
    if (!shellDoc.body.classList.contains('aio-navigation-open')) fail('v60.46 the drawer opens from its toggle in the test shell');
    shellWindow.back();
    if (shellDoc.body.classList.contains('aio-navigation-open') || shellDoc.activeElement !== shellHeading) fail('v60.46 Back closes the drawer and focus lands on the new screen\'s heading, not BODY');
    dispose();
  }
  const composingClose = [];
  const closeSearch = openLayer({ root: navDoc.createElement('div'), documentRef: navDoc, inert: false, focus: false, onDismiss: () => { composingClose.push('closed'); closeSearch(); } });
  const composingEscape = { key: 'Escape', isComposing: true, keyCode: 229, target: { type: 'search' }, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  keyListeners.forEach((fn) => fn(composingEscape));
  if (!composingEscape.defaultPrevented || composingClose.length) fail('v60.46 Escape while composing keeps the search text (no native clear) and closes no layer');
  closeSearch();

  // 5. A failed timeframe load leaves no layer chips of the previous chart: the shared reset clears them.
  const { renderStockChart } = await load('src/ui/components/stock-chart.js');
  const chartDoc = createFakeDocument();
  const chartSection = chartDoc.getElementById('stock-chart-section');
  chartSection.append(chartDoc.getElementById('stock-chart-layers'));
  const staleRead = chartDoc.createElement('div'); staleRead.className = 'stock-chart-layer-read'; staleRead.textContent = '상승 추세 12봉'; chartSection.append(staleRead);
  const chartRoot = { _aioFetchYahooChartData: async () => null };
  await renderStockChart({ documentRef: chartDoc, root: chartRoot, symbol: 'AAPL', interval: '1mo' });
  if (chartSection.querySelectorAll('#stock-chart-layers, .stock-chart-layer-read').length) fail('v60.46 a timeframe that failed to load leaves no layer row or read line of the previous chart');

  // 6. The shelf marks what was opened, not what was read.
  const { OPENED_WORDS, SHELF_SORTS } = await load('src/ui/knowledge/research-shell.js');
  const shelfWords = [...Object.values(OPENED_WORDS || {}), ...SHELF_SORTS.map(([, label]) => label)];
  if (!OPENED_WORDS || shelfWords.some((word) => /읽/.test(word)) || OPENED_WORDS.count !== '편 열어 봄') fail(`v60.46 the research shelf says 열어 봄 for a document that was only opened: ${shelfWords.join(', ')}`);

  // 8. Every refusal of the 보유 종목 추가 form marks the field and focuses it; the legacy form only calls the owner.
  const { refuseField, HOLDING_REFUSALS } = await load('src/ui/components/input-check.js');
  const formDoc = focusable(createFakeDocument());
  const tickerField = formDoc.createElement('input'); tickerField.id = 'pf-add-ticker'; tickerField.value = 'ZZZZQ'; formDoc.body.append(tickerField);
  refuseField(tickerField, { ok: false, reason: HOLDING_REFUSALS.ticker });
  if (formDoc.activeElement !== tickerField || tickerField.getAttribute('aria-invalid') !== 'true' || tickerField.value !== 'ZZZZQ') fail('v60.46 a refused holding field is marked, focused and keeps its text');
  const optionalFold = formDoc.createElement('details'); optionalFold.open = false;
  const currencyField = formDoc.createElement('input'); currencyField.id = 'pf-add-cost-currency'; optionalFold.append(currencyField); formDoc.body.append(optionalFold);
  refuseField(currencyField, { ok: false, reason: HOLDING_REFUSALS.currency });
  if (optionalFold.open !== true || formDoc.activeElement !== currencyField) fail('v60.47 a refused field inside a closed fold opens the fold and takes focus');
  // The legacy add runs as written (its one function, in a sandbox): each late refusal goes through window._aioRefuseField.
  const legacyAdd = (() => {
    const workspace = readFileSync(path.join(root, 'js/aio-workspace.js'), 'utf8');
    const start = workspace.indexOf('async function _pfAddOnce()');
    return workspace.slice(start, workspace.indexOf('\n}\n', start) + 2);
  })();
  const addWith = async (values) => {
    const refused = [];
    const fields = Object.fromEntries(['pf-add-ticker', 'pf-add-target', 'pf-add-memo', 'pf-add-cost-currency'].map((id) => [id, { value: values[id] || '', validity: {}, focus() {} }]));
    const sandbox = {
      document: { getElementById: (id) => fields[id] || null, querySelector: () => null },
      showToast() {}, _pfFormSnapshot: () => '', KNOWN_TICKERS: new Set(), _SNAP_FALLBACK: {},
      window: { _liveData: {}, _aioReadHoldingInputs: async () => ({ ok: true, qty: 1, cost: 10 }), _aioCheckUsListing: async () => ({ listed: false }), _aioUsListingSymbol: (s) => s,
        _aioToastWithNameHint: async () => {}, _aioRefuseField: (id, kind) => { refused.push(`${id}:${kind}`); }, _aioClearField() {} }
    };
    const vm = await import('node:vm');
    vm.createContext(sandbox);
    await vm.runInContext(`${legacyAdd}; _pfAddOnce()`, sandbox);
    return refused.join();
  };
  const refusedTicker = await addWith({ 'pf-add-ticker': 'ZZZZQ' });
  const refusedCurrency = await addWith({ 'pf-add-ticker': 'AAPL', 'pf-add-cost-currency': '12' });
  const refusedTarget = await addWith({ 'pf-add-ticker': 'AAPL', 'pf-add-target': '-1' });
  if (refusedTicker !== 'pf-add-ticker:ticker' || refusedCurrency !== 'pf-add-cost-currency:currency' || refusedTarget !== 'pf-add-target:target') fail(`v60.46 the legacy holding form refuses ticker, currency and target through the one refusal path: ${[refusedTicker, refusedCurrency, refusedTarget].join(' | ')}`);
}
// The setup board: one trend-template definition for the chart and the screener rows, the ladder, its reasons and the
// aggregates on a small fixture of rows; the producer publishes the template's remaining inputs.
{
  const tt = await import('../src/domain/technical/trend-template.js');
  const sb = await import('../src/domain/technical/setup-board.js');
  const { analyzeChart } = await import('../src/domain/technical/chart-analysis.js');
  // Levels and the same levels as distances read the same eight checks.
  const levels = { close: 110, sma50: 104, sma150: 99, sma200: 95, sma200Then: 93, low52: 60, high52: 120, fullYear: true, rs: 4 };
  const fromLevels = tt.trendTemplateChecks(levels).map((check) => check.ok);
  const fromDistances = tt.trendTemplateFromDistances({ pctSma50: (110 / 104 - 1) * 100, pctSma150: (110 / 99 - 1) * 100, pctSma200: (110 / 95 - 1) * 100, sma200Rise21Pct: (95 / 93 - 1) * 100, pctFrom52wLow: (110 / 60 - 1) * 100, pctFrom52wHigh: (110 / 120 - 1) * 100, rs6m: 4 }).map((check) => check.ok);
  if (JSON.stringify(fromLevels) !== JSON.stringify(fromDistances) || !fromLevels.every((ok) => ok === true)) fail(`v60.59 the trend template reads the same from levels and from row distances: ${fromLevels} vs ${fromDistances}`);
  if (tt.trendTemplateFromDistances({ pctSma50: 5 }).filter((check) => check.ok == null).length !== 7) fail('v60.59 a template input that is not published is unknown, never unmet');
  // The chart reads the shared checks (labels and order), not a copy of its own.
  const bars = Array.from({ length: 300 }, (_, i) => { const close = 50 + i * 0.3; return { time: new Date(Date.UTC(2025, 0, 1) + i * 86400000).toISOString().slice(0, 10), open: close, high: close * 1.01, low: close * 0.99, close, volume: 1e6 }; });
  const chart = analyzeChart(bars);
  if (JSON.stringify(chart.templateChecks.map(([label]) => label)) !== JSON.stringify(tt.trendTemplateChecks({ close: 1 }).map((check) => check.label))) fail('v60.59 the chart template is the shared trend-template definition');
  if (readFileSync(path.join(root, 'src/domain/technical/chart-analysis.js'), 'utf8').includes("['종가 > 150·200일선'")) fail('v60.59 chart-analysis keeps no copy of the template checks');
  // Fixture rows: close = dollarVolume ÷ lastVolume (USD), pivot 100.
  const passing = { pctSma50: 5, pctSma150: 10, pctSma200: 15, sma200Rise21Pct: 2, pctFrom52wLow: 60, pctFrom52wHigh: -5, ret6m: 20, rsBenchmarkRet6m: 5, currency: 'USD', lastVolume: 1000, factorSessionDate: '2026-11-25' };
  const row = (sym, sector, extra) => ({ sym, symbol: sym, sector, ...passing, ...extra });
  const rows = [
    row('RDY', 'Healthcare', { vcpPivot: 100, dollarVolume: 97000, vcpDepths: [20, 10, 6], vcpVolumeRatio: 0.7 }),
    row('FAR', 'Healthcare', { vcpPivot: 100, dollarVolume: 90000, vcpDepths: [25, 12], vcpVolumeRatio: 0.9 }),
    row('TPL', 'Technology', { dollarVolume: 50000 }),
    row('PRT', 'Technology', { pctSma50: -3, rsBenchmarkRet6m: 30, dollarVolume: 50000 }),
    row('UNK', 'Technology', { pctSma150: null, dollarVolume: 50000 }),
    row('SPYX', 'ETF', { dollarVolume: 50000 })
  ];
  const states = Object.fromEntries(rows.map((r) => [r.sym, sb.rowSetup(r)]));
  if (states.RDY.state !== 'ready' || states.RDY.stopPct !== 6 || Math.abs(states.RDY.pivotPct + 3) > 1e-9) fail(`v60.59 a template row within 5% of the pivot with a 6% stop is 돌파 대기: ${JSON.stringify(states.RDY)}`);
  if (states.FAR.state !== 'base' || states.FAR.reasons.join() !== 'farFromPivot,stopWide,volumeNotDry') fail(`v60.59 a base 10% under the pivot with a 12% stop is 베이스 완성 with its reasons: ${states.FAR.reasons}`);
  if (states.TPL.state !== 'template' || states.TPL.reasons.join() !== 'noBase') fail('v60.59 a template row without a valid pivot is 템플릿 통과, reason 베이스 없음');
  if (states.PRT.state !== 'partial' || states.PRT.met !== 6 || states.PRT.reasons.join() !== 'above50,relativeStrength') fail(`v60.59 a row short of the template counts n/8 and names each unmet check: ${states.PRT.met} ${states.PRT.reasons}`);
  if (states.UNK.state !== null) fail('v60.59 a row with an unpublished template input has no state');
  const board = sb.buildSetupBoard(rows);
  if (sb.buildSetupBoard(rows) !== board) fail('v60.59 the board is built once per rows array');
  const mixed = sb.buildSetupBoard([...rows, row('OLD', 'Healthcare', { vcpPivot: 100, dollarVolume: 97000, vcpDepths: [20, 10, 6], vcpVolumeRatio: 0.7, factorSessionDate: '2026-11-24', retainedFrom: '2026-11-24' })]);
  if (mixed.asOf !== '2026-11-25' || mixed.carried !== 1 || mixed.judged !== board.judged || mixed.counts.ready !== board.counts.ready || mixed.bySymbol.has('OLD') || sb.setupCandidates(mixed, 'ready').some((setup) => setup.symbol === 'OLD')) fail(`v60.66 a row kept from an earlier close is outside the board's counts and candidates: ${JSON.stringify([mixed.asOf, mixed.carried, mixed.judged, mixed.counts])}`);
  if (board.listed !== 5 || board.judged !== 4 || JSON.stringify(board.counts) !== JSON.stringify({ template: 3, base: 2, ready: 1 })) fail(`v60.59 the universe counts leave out ETFs and unjudged rows: ${JSON.stringify([board.listed, board.judged, board.counts])}`);
  const health = board.sectors[0];
  if (health.sector !== 'Healthcare' || health.template !== 2 || health.base !== 2 || !health.defensive) fail(`v60.59 the sector bars count template and base per sector and tag defensives: ${JSON.stringify(board.sectors)}`);
  if (sb.buildSetupBoard([row('X', 'Technology', { pctSma150: null })]).counts !== null) fail('v60.59 no judged row gives no counts (not zeros)');
  const tiles = sb.themeTiles(board, ['PRT', 'TPL', 'RDY', 'UNK', 'NONE']);
  if (tiles.listed !== 5 || tiles.measured !== 4 || tiles.tiles[0].band !== 'template' || tiles.template !== 2) fail(`v60.59 theme tiles put template rows first and count only measured members: ${JSON.stringify(tiles)}`);
  const near = sb.themeTiles(sb.buildSetupBoard([row('N1', 'Technology', { pctSma200: -4, pctSma150: null }), row('N2', 'Technology', { pctSma200: -40, pctSma150: null })]), ['N1', 'N2']);
  if (near.tiles.map((t) => t.band).join() !== 'near,far' || near.template !== null || near.recovering.map((t) => t.symbol).join() !== 'N1') fail(`v60.59 200-day bands without a template verdict and the nearest recovery: ${JSON.stringify(near)}`);
  const points = sb.setupBoardPoints({ highsLows: { newHighs: 11, newLows: 144, asOf: '2026-11-25' }, board });
  if (points[0]?.text !== '52주 신고가 11개, 신저가 144개' || !points.some((point) => point.text.startsWith('추세 템플릿 통과 3개, 그중 베이스 완성 2개 — 헬스케어가 2개로')) || !points.some((point) => point.text.startsWith('돌파 대기 1개'))) fail(`v60.59 the 요점 lines are computed: ${points.map((p) => p.text).join(' | ')}`);
  if (sb.setupBoardPoints({ highsLows: { newHighs: null, newLows: 3 } }).length !== 0) fail('v60.59 a 요점 line whose inputs are missing is dropped');
  if (/매수|매도/.test(points.map((point) => point.text).join(''))) fail('v60.59 the 요점 lines give no order');
  // The producer's new inputs, and the normaliser keeps them.
  const pf = await import('../src/domain/screener/price-factors.js');
  const n = 260;
  const dates = Array.from({ length: n }, (_, i) => new Date(Date.UTC(2025, 0, 1) + i * 86400000).toISOString().slice(0, 10));
  const closes = dates.map((_, i) => 100 + i);
  const history = { sym: 'TT', closes, adjCloses: closes, highs: closes.map((c) => c * 1.01), lows: closes.map((c) => c * 0.99), volumes: closes.map(() => 1e6), dates, adjustedCloseStatus: 'complete', observedAt: `${dates[n - 1]}T14:30:00.000Z`, nullCloseDates: [] };
  const index = new Map(dates.map((date, i) => [date, 1000 + i]));
  const factors = pf.priceFactorRow(history, { computedAt: `${dates[n - 1]}T22:00:00.000Z`, rsBenchmarks: new Map([['us', { symbol: '^GSPC', closeByDate: index }]]) });
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const rise = Math.round((mean(closes.slice(-200)) / mean(closes.slice(-221, -21)) - 1) * 10000) / 100;
  if (factors.pctSma150 !== Math.round((closes[n - 1] / mean(closes.slice(-150)) - 1) * 10000) / 100 || factors.sma200Rise21Pct !== rise) fail(`v60.59 the producer publishes the 150-day distance and the 200-day rise: ${factors.pctSma150} ${factors.sma200Rise21Pct}`);
  if (factors.rsBenchmarkRet6m !== Math.round(((1000 + n - 1) / (1000 + n - 127) - 1) * 10000) / 100) fail(`v60.59 the producer publishes the benchmark 6-month return over the row's own sessions: ${factors.rsBenchmarkRet6m}`);
  if ('rsBenchmarkRet6m' in pf.priceFactorRow(history, { computedAt: `${dates[n - 1]}T22:00:00.000Z` })) fail('v60.59 no benchmark, no rsBenchmarkRet6m');
  const { normalizeScreener } = await import('../src/data/normalize/screener.js');
  const normalized = normalizeScreener({ rows: [{ symbol: 'TT', pctSma150: 1.5, sma200Rise21Pct: 0.4, rsBenchmarkRet6m: 3, vcpDepths: [12, 'x', 5], vcpVolumeRatio: 0.8 }] }).rows[0];
  if (normalized.pctSma150 !== 1.5 || normalized.sma200Rise21Pct !== 0.4 || normalized.rsBenchmarkRet6m !== 3 || normalized.vcpDepths.join() !== '12,5' || normalized.vcpVolumeRatio !== 0.8) fail('v60.59 the normaliser keeps the setup-board inputs');
}

// Case files under scripts/unit-cases/ each own one module group's facts and verdicts.
for (const file of readdirSync(path.join(root, 'scripts/unit-cases')).filter((name) => name.endsWith('.mjs')).sort()) {
  const { default: run } = await load(`scripts/unit-cases/${file}`);
  await run({ root, load, fail });
}
