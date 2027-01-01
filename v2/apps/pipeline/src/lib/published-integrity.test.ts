import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { buildScreenerSnapshots } from './screener-builder';
import { buildStockDossiers } from './dossiers-builder';
import { solveReverseDcf } from '@aio/domain';
import { IsoDaySchema } from '@aio/contracts';

// Replay checked-in inputs only. No network, disk writes, conversion CLI or fresh data.
it('reconciles every current listing, statement and chart anchor against the same observation', () => {
  const rootDir = fileURLToPath(new URL('../../../../../', import.meta.url));
  const publicDataDir = join(rootDir,'public-data');
  const read = (name:string) => JSON.parse(readFileSync(join(publicDataDir,name+'.json'),'utf8'));
  const reg = createRequire(import.meta.url)(join(rootDir, 'scripts/lib/classic-registries.mjs'));
  const options = {rootDir};
  const screenerFile = read('screener');
  const secFiscalHistory = read('sec-fiscal-history');
  const secSummary = read('sec-fundamentals-summary');
  const consensusEstimates = read('consensus-estimates');
  const {core, expandedBySymbol} = buildScreenerSnapshots({
    snapshotId:'audit-local', fallbackAsOf:IsoDaySchema.parse(screenerFile.factorSessionDateByMarket.US),
    screenerFile, registries:{
      screenerDb:reg.readScreenerDb(options), krStockDb:reg.readKrStockDb(options),
      themeMap:reg.readThemeMap(options), krThemeMap:reg.readKrThemeMap(options),
      koreanNames:reg.koreanTickerNames(reg.readTickerNameRegistry(options)),
    },
    secQuality:secSummary.data, secQuarters:secFiscalHistory.quarters,
    secFiscalHistoryData:secFiscalHistory.data, consensusRows:consensusEstimates.rows,
  });
  const dossiers = buildStockDossiers({asOf:core.asOf, generatedAt:core.asOf+'T23:59:00Z',
    publicDataDir, screenerRows:core.rows, expandedBySymbol, secSummary, secFiscalHistory,
    eventBriefs:null, consensusEstimates, allCatalysts:[], retDatesByMarket:core.retDatesByMarket,
    krIssuers:screenerFile.krIssuers});
  const issues:string[] = [];
  let ready=0, fcf=0, op=0, charts=0, solved=0, dupont=0, maxDcfError=0;
  for (const r of core.rows) {
    const fail = (kind:string) => issues.push(r.symbol+' '+kind);
    const dossier = dossiers.get(r.symbol);
    if (!dossier) {fail('missing dossier'); continue;}
    if (screenerFile.data[r.symbol]?.listingMarket === 'INTL') fail('unsupported listing');
    if (screenerFile.data[r.symbol]?.valuationHeldReason === 'share-class-or-unit-mismatch'
      && [r.pe,r.pb,r.mcap].some(v=>v!=null)) fail('held share basis');
    const input = dossier.reverseDcfInputs;
    if (input.state === 'ready') {
      ready++;
      const answer = solveReverseDcf({fcf:input.fcf,marketValue:r.mcap,discountRate:0.09,terminalGrowth:0.025});
      if (answer.state === 'ready' && input.fcf && r.mcap) {
        solved++;
        const ratio = (1 + answer.impliedGrowth) / 1.09;
        const years = answer.years;
        const pv = input.fcf * (Array.from({length:years},(_,k) => ratio ** (k+1)).reduce((a,b)=>a+b,0)
          + ratio**years * 1.025 / (0.09-0.025));
        const err = Math.abs(pv/r.mcap-1);
        maxDcfError = Math.max(maxDcfError,err);
        if (!Number.isFinite(err) || err > 1e-6) fail('DCF residual');
      }
      if (!r.mcap || input.marketValue !== r.mcap) fail('inconsistent market value');
    }
    const last = dossier.recentBars.at(-1);
    if (last) {
      charts++;
      if (last.time !== r.asOf || (r.price != null && last.close !== r.price)) fail('chart anchor');
    }
    const annual = dossier.financials.annual.at(-1);
    if (dossier.dupont.state === 'ready' && annual?.netIncome != null && annual.equity) {
      dupont++;
      const prev = dossier.financials.annual.at(-2);
      const equity = dossier.dupont.basis === 'average' && prev?.equity ? (annual.equity + prev.equity)/2 : annual.equity;
      if (dossier.dupont.roe == null || Math.abs(dossier.dupont.roe - annual.netIncome/equity) > 0.000051) fail('DuPont identity');
    }
    const raw = expandedBySymbol.get(r.symbol);
    if (r.opMargin != null) op++;
    if (r.fcfMargin != null) fcf++;
    if (r.fcfMargin != null && raw?.fcfMargin == null && annual &&
        (annual.operatingCashFlow == null || annual.capex == null)) fail('missing cash flow');
    if (dossier.financials.anomalies.includes('stale_statement') &&
        (r.fcfMargin != null || r.opMargin != null)) fail('stale margins');
  }
  console.info('snapshot reconciliation', {date:core.asOf, rows:core.rows.length,ready,solved,maxDcfError,dupont,fcf,op,charts,issues});
  expect(Math.min(core.rows.length,ready,solved,dupont,charts,fcf)).toBeGreaterThan(0);
  expect(issues).toEqual([]);
}, 30000);
