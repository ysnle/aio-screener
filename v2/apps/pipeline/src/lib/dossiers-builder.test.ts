import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { IsoDaySchema, type ScreenerStockRow } from '@aio/contracts';
import { buildStockDossiers } from './dossiers-builder';
import { buildCalendarAhead } from './calendar-ahead-builder';

const asOf = IsoDaySchema.parse('2026-12-29');
const symbols = ['TSM', 'ARM', 'AEM', 'OLD', 'DOM', ...Array.from({length: 81}, (_, i) => 'TEST' + i)];
const row = (symbol: string) => ({
  symbol, asOf, name: symbol, market: 'US', price: 10, mcap: symbol === 'DOM' ? 50e6 : 1000, sector: null, themes: [],
} as unknown as ScreenerStockRow);

describe('registered issuer snapshots', () => {
  it('separates native amounts, foreign shares, old statements and domestic FCF', () => {
    const annual = '2025-12-31:100:25:100:30:10:8:2.5:150';
    const result = buildStockDossiers({
      publicDataDir: '__no_profiles__', asOf, generatedAt: asOf + 'T12:00:00Z',
      screenerRows: symbols.map(row), expandedBySymbol: new Map([['DOM', {
        valuationSharesOutstanding: 5e6, valuationSharesCheck: 'eps-consistent', valuationSharesObservedAt: '2026-11-30',
      }]]), eventBriefs: null, allCatalysts: [],
      secSummary: {
        recordDefaults: { form: '10-K', reportingCurrency: 'USD', accountingStandard: 'US-GAAP', fiscalPeriodEnd: '2025-12-31' },
        data: {
          TSM: { form: '20-F', accountingStandard: 'IFRS', reportingCurrency: 'TWD',
            fiscalPeriodEnd: '2024-12-31', filedAt: '2025-04-17', accession: '0001193125-25-083423',
            cik: '0001046179', reportedAmounts: { currency: 'TWD', revenue: 1000 } },
          ARM: { form: '20-F/A' }, AEM: { form: '40-F/A', accountingStandard: 'IFRS' }, DOM: {}, OLD: {},
        },
      },
      secFiscalHistory: { data: { ARM: annual, AEM: annual, DOM: annual, OLD: annual.replace('2025', '2023') } },
      twMonthlyRevenue: { status: 'ok', unit: '천 대만달러(仟元)', companies: [
        { code: '2330', month: '2026-11', tableDate: '2026-12-17', revenue: 250 },
      ] },
    });
    expect(result.size).toBe(symbols.length);
    expect(result.get('TSM')?.financials).toMatchObject({
      reported: { currency: 'TWD', revenue: 1000, stale: true }, monthlySales: { revenueTwd: 250000 },
      reportingBasis: 'IFRS', annual: [],
    });
    expect(result.get('TSM')?.filings[0]?.url).toContain('/1046179/000119312525083423/');
    for (const sym of ['TSM', 'ARM', 'AEM', 'OLD']) {
      expect(result.get(sym)?.reverseDcfInputs).toMatchObject({ shares: null, marketValue: null });
    }
    expect(result.get('AEM')?.financials.reportingBasis).toBe('IFRS');
    expect(result.get('DOM')?.reverseDcfInputs).toMatchObject({ state: 'ready', fcf: 20e6, marketValue: 50e6, shares: 5e6 });
    expect(result.get('TEST80')?.financials.monthlySales).toBeUndefined();
  });

  it('labels converted prices separately from native listing currencies', () => {
    const rows = [row('2454.TW'), row('8035.T'), row('TSM')];
    const result = buildStockDossiers({
      publicDataDir: '__no_profiles__', asOf, generatedAt: asOf + 'T12:00:00Z',
      screenerRows: rows, expandedBySymbol: new Map([
        ['2454.TW', { listingMarket: 'INTL', currency: 'TWD' }],
        ['8035.T', { listingMarket: 'INTL', currency: 'JPY' }],
      ]), eventBriefs: null, allCatalysts: [], secSummary: null, secFiscalHistory: null,
    });
    expect(result.get('2454.TW')?.profile.exchange).toBe('대만 · 달러 환산');
    expect(result.get('8035.T')?.profile.exchange).toBe('일본 · 달러 환산');
    expect(result.get('TSM')?.profile.exchange).toBe('US');
  });

  it('attaches supply analysis only to matching dated profiles with usable citations', () => {
    const publicDataDir = mkdtempSync(join(tmpdir(), 'aio-chain-'));
    try {
      mkdirSync(join(publicDataDir, 'company-profiles'));
      for (const symbol of ['CHIP', 'BAD']) {
        writeFileSync(join(publicDataDir, 'company-profiles', symbol + '.json'), JSON.stringify({
          symbol, researchedAt: asOf, sources: [{ id: 'ir', url: 'https://example.org/', title: 'IR' }],
          aiChain: { text: 'interpretation', position: 'foundry', aiRevenue: null,
            src: symbol === 'CHIP' ? ['ir', 'missing'] : ['missing'] },
        }));
      }
      const result = buildStockDossiers({ publicDataDir, asOf, generatedAt: asOf + 'T12:00:00Z',
        screenerRows: [row('CHIP'), row('BAD')], expandedBySymbol: new Map(), eventBriefs: null,
        allCatalysts: [], secFiscalHistory: null, secSummary: null });
      expect(result.get('CHIP')?.research?.sections).toMatchObject([
        { key: 'aiChain', references: ['ir'], insight: { position: 'foundry', exposure: null } },
      ]);
      expect(result.get('BAD')?.research).toBeUndefined();
    } finally {
      rmSync(publicDataDir, { recursive: true, force: true });
    }
  });

  it('keeps a reference FY and dated quarterly history without manufacturing a cash flow', () => {
    const d = buildStockDossiers({
      publicDataDir: '__no_profiles__', asOf, generatedAt: asOf + 'T12:00:00Z',
      screenerRows: [row('EXT')], expandedBySymbol: new Map(), eventBriefs: null, allCatalysts: [],
      referenceOnly: true, secFiscalHistory: null,
      secSummary: { data: { EXT: { fiscalPeriodEnd: '2025-12-31', reportingCurrency: 'USD',
        accountingStandard: 'US-GAAP', revenue: 123456789, netIncome: -123, quarterHistory: '2026-03-31:4:-2:r' } } },
    }).get('EXT')!;
    expect(d.financials.annual[0]).toMatchObject({ revenue: 123456789, operatingCashFlow: null });
    expect(d.financials.quarterly[0]).toMatchObject({ revenue: 4000000, netIncome: -2000000 });
    expect(d.reverseDcfInputs).toMatchObject({ state: 'missing', marketValue: null, fcf: null });
  });

  it('keeps Monday results on Tuesday without calling them upcoming', () => {
    const events = buildCalendarAhead({
      session: asOf, macroCalendar: null, scenarioState: null, marketDay: null, staticCalendarDir: '__no_calendar__',
      knownSymbols: new Set(['DOM']), extendedSymbols: new Set(), macroObj: {},
      earningsCalendar: { earnings: [{ date: '2026-12-28', symbol: 'DOM', epsActual: 0 }] },
    });
    expect(events.find((e) => e.symbol === 'DOM')).toMatchObject({ title: 'DOM 실적 발표', actual: 'EPS $0.00' });
  });
});
