// Follow-ups across streams (stream z10). Each block is one class:
//   1. an old single cash value with no declared currency is held, named on the portfolio screen, and a backup carrying
//      one restores it under the legacy key instead of an empty balance list;
//   2. the price-median rotation is 강약 순위 in the model-facing lines, not 자금 쏠림 (measured flows it is not);
//   3. the credit flip names the 양호 legs still open beside the CCC gap;
//   4. the AI map's supply link is a route key;
//   5. the Taiwan revenue view counts the companies its year-over-year sum is over;
//   6. a four-week revision is known only with both counts;
//   7. the after-hours extremes ride on a brief's print only off the same close;
//   8. a 시간외 percent in the market reading is checked against the company's after-hours row;
//   9. a published reading loses a wire name sharing a bracket with a date and the raw "date 기준";
//  10. the briefing's reported-story row opens the original from its headline;
//  11. the S&P 500 trackers come from the one fund table;
//  12. percent thresholds are exact at their boundary (crash day, correction, session gap, power gap).
export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`z10 ${label}${detail ? ` (${detail})` : ''}`); };
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`z10 section ${id} threw: ${error.stack || error.message}`); } };
  const memoryStorage = (entries = {}) => {
    const map = new Map(Object.entries(entries));
    return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key), map };
  };

  await section('1', async () => {
    const { createRuntimeReaders } = await load('src/data/runtime-readers.js');
    const { createPortfolioProvider } = await load('src/data/providers/portfolio.js');
    const { normalizePortfolio } = await load('src/data/normalize/portfolio.js');
    const { portfolioReducer, createPortfolioDataAction } = await load('src/state/slices/portfolio.js');
    const { derivePortfolioSurface } = await load('src/domain/portfolio/surface.js');
    const { legacyCashChoiceText } = await load('src/ui/pages/portfolio.js');
    const storage = memoryStorage({ aio_portfolio_cash: '1500000' });
    const read = createRuntimeReaders({ root: { localStorage: storage, getPortfolioData: () => [], isPortfolioLocked: () => false }, now: () => 0 }).readPortfolio();
    ok(read.cashLegacyHeld === 1500000 && read.cashKnown === false && read.cashBalances.length === 0, 'v61.05 the reader carries an undeclared legacy cash amount as held, not as a balance', JSON.stringify([read.cashLegacyHeld, read.cashKnown]));
    const provided = createPortfolioProvider({ read: () => read }).readCurrent();
    const normalized = normalizePortfolio(provided);
    const state = portfolioReducer(undefined, createPortfolioDataAction(normalized));
    const surface = derivePortfolioSurface({ state, now: 0 });
    ok(provided.cashLegacyHeld === 1500000 && normalized.cashLegacyHeld === 1500000 && state.cashLegacyHeld === 1500000 && surface.cashLegacyHeld === 1500000 && surface.cash == null,
      'v61.05 the held legacy cash reaches the surface and stays out of the cash total', JSON.stringify([provided.cashLegacyHeld, normalized.cashLegacyHeld, state.cashLegacyHeld, surface.cashLegacyHeld, surface.cash]));
    const { placeLegacyCash } = await load('src/ui/panels/portfolio-cash-entry.js');
    const placed = memoryStorage({ aio_portfolio_cash: '1500000' });
    const cash = await load('src/data/portfolio-cash.js');
    const { writeCashBalances } = await load('src/data/portfolio-cash-write.js');
    const ordinary = writeCashBalances(placed, [{ currency: 'USD', amount: 42 }]);
    ok(!ordinary.ok && cash.readCashBalances(placed).held?.amount === 1500000, 'ordinary cash saves cannot replace an undeclared balance before placement');
    const ack = placeLegacyCash({}, 'KRW', placed);
    ok(ack.ok && placed.getItem('aio_portfolio_cash') === null && placed.getItem('aio_portfolio_cash_balances') === '[{"currency":"KRW","amount":1500000}]',
      'v61.05 choosing 원화 moves the held amount into the won balance and drops the old key after the write', JSON.stringify([...placed.map]));
    ok(legacyCashChoiceText(1500000) ==='예전에 입력한 현금 1,500,000, 통화 미정이라 합계에서 뺌', 'v61.05 the screen line names the held amount', legacyCashChoiceText(1500000));

    const backup = await load('src/data/portfolio-backup.js');
    const { restorePlan } = await load('src/data/portfolio-restore.js');
    const bundle = { format: backup.BACKUP_FORMAT, version: backup.BACKUP_VERSION, contents: { positions: [], ledger: null, fxLegs: [], cash: '250', assumptions: {}, journal: [], watchlists: [], activeWatchlistId: null } };
    const parsed = backup.parsePortfolioBackup(JSON.stringify(bundle), { replaceAll: true });
    ok(parsed.ok && parsed.contents.cashBalances === null && parsed.contents.cashLegacyHeld === '250' && parsed.counts.cash === 1 && parsed.adjustments.cashDropped === 0,
      'v61.05 a bundle with undeclared legacy cash keeps it as held cash, not an empty balance list', JSON.stringify(parsed.contents && [parsed.contents.cashBalances, parsed.contents.cashLegacyHeld, parsed.counts?.cash, parsed.adjustments?.cashDropped]));
    const steps = restorePlan(parsed);
    const legacyStep = steps.find((step) => step.key === 'aio_portfolio_cash');
    const balanceStep = steps.find((step) => step.key === 'aio_portfolio_cash_balances');
    ok(legacyStep?.text === '250' && balanceStep?.text === null, 'v61.05 the restore writes the legacy key as it was and no balance list', JSON.stringify([legacyStep?.text, balanceStep?.text]));
    const confirm = backup.describeImportConfirm(parsed);
    ok(confirm.includes('통화가 없는 예전 현금 250은 합계에서 빼고 보관') && !confirm.includes('현금 없음'), 'v61.05 the restore confirm names the held legacy cash', confirm);
    const declared = backup.parsePortfolioBackup(JSON.stringify({ ...bundle, contents: { ...bundle.contents, assumptions: { baseCurrency: 'KRW' } } }), { replaceAll: true });
    ok(declared.contents.cashBalances?.[0]?.currency === 'KRW' && declared.contents.cashLegacyHeld == null, 'v61.05 a bundle that declares its base currency still converts legacy cash to a balance', JSON.stringify(declared.contents.cashBalances));
  });

  await section('2', async () => {
    const shapes = await load('src/domain/ai/answer-shapes.js');
    const all = JSON.stringify(Object.values(shapes).find((value) => value && typeof value === 'object' && value.rotation) || {});
    ok(all.includes('"label":"강약 순위"') && !all.includes('자금 쏠림'), 'v61.05 the rotation answer shape is 강약 순위, not 자금 쏠림');
  });

  await section('3', async () => {
    const { creditFlip, creditBasis } = await load('src/domain/briefing/credit-reading.js');
    const quiet = { state: 'neutral', hyBp: 300, hy5: 2, hy20: 5, lowerRated: true, cause: { level: false, fast5: false, wide20: false } };
    quiet.basis = creditBasis(quiet);
    const said = creditFlip(quiet) || '';
    ok(quiet.basis === 'lowerRated' && said.includes('다른 조건이 지금처럼 유지되면 양호로 바꿉니다') && !said.includes('미만으로 줄면 양호로'), 'v61.05 with the other legs met the CCC flip says they must hold', said);
    const level = { ...quiet, hyBp: 362, basis: 'lowerRated' };
    const open = creditFlip(level) || '';
    ok(open.includes('수준 362bp(양호는 350bp 미만)도 풀려야 양호로 바꿉니다'), 'v61.05 with a 양호 leg open the CCC flip names it', open);
  });

  await section('4', async () => {
    const { parseKnowledgeRouteState, serializeKnowledgeRouteState } = await load('src/ui/navigation/knowledge-route-state.js');
    const state = parseKnowledgeRouteState({ pathname: '/', search: '', hash: '#atlas?mode=aimap&map=value-chain&link=tsmc-nvda' });
    ok(state.link === 'tsmc-nvda', 'v61.05 the route state reads the AI map supply link', JSON.stringify(state));
    ok(serializeKnowledgeRouteState({ pathname: '/', search: '', hash: '#atlas' }, { mode: 'aimap', link: 'tsmc-nvda' }).includes('link=tsmc-nvda'), 'v61.05 the route state writes the supply link');
  });

  await section('5', async () => {
    const { buildTwRevenueView, TW_MONTHLY_REVENUE_SCHEMA } = await load('src/domain/briefing/tw-monthly-revenue.js');
    const view = buildTwRevenueView({ schemaVersion: TW_MONTHLY_REVENUE_SCHEMA, status: 'ok', latestMonth: '2026-11', generatedAt: '2026-12-10T00:00:00Z',
      groups: [{ id: 'fab', name: '파운드리', codes: ['1', '2', '3'] }],
      companies: [{ code: '1', group: 'fab', month: '2026-11', revenue: 120, yearAgo: 100 }, { code: '2', group: 'fab', month: '2026-11', revenue: 90, yearAgo: 100 }, { code: '3', group: 'fab', month: '2026-11', revenue: 50, yearAgo: null }] },
      { nowMs: Date.parse('2026-12-12T00:00:00Z') });
    ok(view.paired === 2 && view.reported === 3 && view.groups[0].paired === 2 && view.reading.startsWith('대만 AI 공급망 2개사의 11월 매출 합계는'), 'v61.05 the revenue view counts the companies with a year-ago month', JSON.stringify([view.paired, view.groups?.[0]?.paired, view.reading]));
  });

  await section('6', async () => {
    const { memberRevision, revisionDirOf } = await load('src/domain/fundamental/consensus-limits.js');
    const now = Date.parse('2026-12-12T00:00:00Z');
    const est = (fwd) => ({ asOf: '2026-12-11T00:00:00Z', fwd });
    ok(memberRevision(est({ up4w: 6 }), now) === null && memberRevision(est({ up4w: 6, down4w: '' }), now) === null, 'v61.05 one four-week count alone is not a revision reading');
    ok(memberRevision(est({ up4w: 6, down4w: 0 }), now) != null && revisionDirOf(6, null) === null && revisionDirOf(6, 0) === 'up', 'v61.05 the revision direction needs both counts', String(revisionDirOf(6, null)));
  });

  await section('7', async () => {
    const { reportReaction } = await load('src/domain/briefing/brief-read.js');
    const afterHours = { sessionDate: '2026-11-30', rows: [{ symbol: 'RBRK', regularClose: 116.73, changePct: -15.21, highPct: 2.72, lowPct: -17.21, observedAt: '2026-12-01T00:59:54.000Z' }] };
    const brief = { basis: 'latest-trade', baseDate: '2026-11-30', baseClose: 116.73, extendedPct: -17.5, extendedAt: '2026-12-01T12:05:55.000Z', sessions: 0 };
    const same = reportReaction(brief, afterHours, 'RBRK');
    const other = reportReaction({ ...brief, baseClose: 120.1 }, afterHours, 'RBRK');
    ok(same.source === 'brief' && same.lowPct === -17.21, 'v61.05 the extremes ride on the brief print off the same close', JSON.stringify(same));
    ok(other.source === 'brief' && other.lowPct === undefined && other.highPct === undefined, 'v61.05 a brief print off another close carries no after-hours extremes', JSON.stringify(other));
  });

  await section('8', async () => {
    const { afterHoursFigureIssues, validateMarketAnalysisText } = await load('scripts/lib/market-analysis-validate.mjs');
    const afterHours = { sessionDate: '2026-12-10', rows: [{ symbol: 'ORCL', changePct: -11.42, highPct: 1.2, lowPct: -12.8 }, { symbol: 'ADBE', changePct: 3.1 }] };
    const check = (text, data = afterHours) => afterHoursFigureIssues(text, { afterHours: data });
    ok(check('ORCL 12/10 시간외 20:00 ET 기준 -11.42%(잠정)로 밀렸습니다.').issues.length === 0, 'v61.05 a 시간외 figure equal to the row passes');
    ok(check('ORCL은 시간외에서 -11.4% 내렸고 한때 -12.8%까지 밀렸습니다.').issues.length === 0, 'v61.05 a rounded print and a 한때 low pass');
    ok(check('ORCL 시간외 -9.8%로 밀렸습니다.').issues.join() === 'after-hours-figure-mismatch:ORCL', 'v61.05 a 시간외 figure that is not the row blocks', check('ORCL 시간외 -9.8%로 밀렸습니다.').issues.join());
    ok(check('ORCL은 시간외에서 11.4% 올랐습니다.').issues.length === 0 && check('ADBE는 시간외에서 3.1% 하락했습니다.').issues.join() === 'after-hours-figure-mismatch:ADBE', 'v61.05 an unsigned figure is read with its direction word');
    const none = check('ORCL 시간외 -9.8%로 밀렸습니다.', null);
    ok(none.issues.length === 0 && none.warnings.join() === 'after-hours-figure-ungrounded', 'v61.05 with no after-hours rows the figure is a warning only', JSON.stringify(none));
    const full = validateMarketAnalysisText('S&P 500은 하락했습니다. ORCL 시간외 -9.8%로 밀렸습니다.', { afterHours }, null, {});
    ok(full.issues.includes('after-hours-figure-mismatch:ORCL'), 'v61.05 the validator blocks the after-hours mismatch', full.issues.join());
  });

  await section('9', async () => {
    const { serverScreenReading } = await load('src/data/server-screen-readings.js');
    const text = '반도체 대형주가 12/11 종가에 크게 올랐고 지수도 따라 올랐습니다(12/12 Reuters 보도, 12/12 date 기준). 금리는 내렸고 달러는 약했습니다. 다음 확인은 물가 발표입니다.';
    const reading = serverScreenReading({ _aioScreenReadings: { schemaVersion: 'screen-readings.v1', readings: { signal: { status: 'verified', text, basis: '2026-12-11' } } } }, 'signal');
    ok(reading && !/Reuters|date 기준/.test(reading.text) && reading.text.includes('(12/12 보도, 12/12 기준)'), 'v61.05 a published reading loses the wire name and the raw field phrase', reading?.text);
  });

  await section('10', async () => {
    const { paintEventBlock } = await load('src/ui/components/briefing-report.js');
    const { pathToFileURL } = await import('node:url');
    const path = await import('node:path');
    const { createFakeDocument } = await import(pathToFileURL(path.join(root, 'scripts/lib/fake-dom.mjs')).href);
    const paint = (link) => {
      const doc = createFakeDocument();
      const anchor = doc.createElement('section'); anchor.id = 'briefing-read'; doc.body.appendChild(anchor);
      paintEventBlock(doc, [], { title: '오라클 클라우드 매출 예상 하회', date: '2026-12-10', link, cause: { label: '오라클', change: -11.4, word: '실적 부진' } });
      const host = doc.getElementById('briefing-events');
      const all = []; const walk = (node) => { all.push(node); (node.children || []).forEach(walk); }; walk(host);
      return all;
    };
    const linked = paint('https://example.com/a');
    const a = linked.find((node) => node.tagName === 'A');
    ok(a && a.href === 'https://example.com/a' && a.target === '_blank' && a.textContent === '오라클 클라우드 매출 예상 하회' && !linked.some((node) => node.textContent === '기사 → 뉴스'),
      'v61.05 the reported-story row opens the original from its headline');
    ok(paint(null).some((node) => node.tagName === 'BUTTON' && node.textContent === '기사 → 뉴스'), 'v61.05 without an address the row keeps the link to 뉴스');
  });

  await section('11', async () => {
    const { SP500_TRACKERS } = await load('src/domain/portfolio/look-through.js');
    const { ETF_TRACKS } = await load('src/domain/content/display-names.js');
    ok(SP500_TRACKERS.join() === Object.keys(ETF_TRACKS).filter((s) => ETF_TRACKS[s] === 'spx').join() && SP500_TRACKERS.includes('SPYM'), 'v61.05 the S&P 500 trackers are the fund table\'s', SP500_TRACKERS.join());
  });

  await section('12', async () => {
    const { crashDayEvents } = await load('src/domain/technical/index-read.js');
    const { rallyAttemptSeries } = await load('src/domain/market/regime/rally-attempt.js');
    const { sessionPathOf } = await load('src/domain/market/story/session-path.js');
    const { analyzeChart } = await load('src/domain/technical/chart-analysis.js');
    const day = (i) => new Date(Date.UTC(2025, 0, 1) + i * 86400000).toISOString().slice(0, 10);
    // Each input sits exactly on its line; (a/b-1)*100 read it a hair inside (-4.999…, 9.399…, -0.2999…, 3.999…).
    const crashCloses = [...Array.from({ length: 251 }, (_, i) => ({ date: day(i), value: 12.7 })), { date: day(251), value: 12 }, { date: day(252), value: 11.4 }];
    const rally = rallyAttemptSeries([{ date: day(0), close: 10 }, { date: day(1), close: 9.4 }]);
    const path = sessionPathOf({ previousClose: 10, bars: [{ t: 0, o: 9.97, h: 9.98, l: 9.95, c: 9.96 }, { t: 7200, o: 9.96, h: 10.05, l: 9.96, c: 10.04 }] });
    const bars = [...Array.from({ length: 70 }, (_, i) => ({ time: day(i), open: 37, high: 37.2, low: 36.8, close: 37, volume: 100 })), { time: day(70), open: 38.48, high: 39.2, low: 38.4, close: 39, volume: 300 }];
    const chart = analyzeChart(bars);
    const rows = [
      ['crash day -5% drop', crashDayEvents(crashCloses)?.today?.date === day(252)],
      ['correction -6%', rally.at(-1)?.phase === 1],
      ['session gap -0.3%', path?.shape === 'gap-down-recovered'],
      ['power gap +4%', (chart?.events || []).some((event) => event.kind === 'power-gap')]
    ];
    for (const [label, passed] of rows) ok(passed, `v61.05 exact boundary: ${label} counts at the line`, JSON.stringify({ path: path?.shape, rally: rally.at(-1)?.phase }));
  });
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const path = await import('node:path');
  const { fileURLToPath, pathToFileURL } = await import('node:url');
  const root = fileURLToPath(new URL('../../', import.meta.url));
  let failed = 0;
  await run({ root, load: (rel) => import(pathToFileURL(path.join(root, rel)).href), fail: (msg) => { failed += 1; console.error(`FAIL ${msg}`); } });
  if (failed) { console.error(`unit-cases z10-follow-ups: ${failed} failed`); process.exit(1); }
  console.log('unit-cases z10-follow-ups: PASS');
}
