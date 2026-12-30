import { describe, expect, it } from 'vitest';
import { IsoTimestampSchema, IsoDaySchema, StockDossierSchema, type ScreenerStockRow } from '@aio/contracts';
import { buildStockDossiers } from './dossiers-builder';
import { connectCompanies, lookupIssuers } from './company-context';
import { quarterEvidence } from './quarter-evidence';
import { researchDetails } from './research-details';

const asOf = IsoDaySchema.parse('2026-11-30');
const history = ['2024-12-31','2025-03-31','2025-06-30','2025-09-30','2025-12-31','2026-03-31','2026-06-30','2026-09-30']
  .map((day,i) => [day, i < 4 ? 50 : 100, 5, i % 4 ? 'r' : 'd', 10 + i, 20 + i].join(':')).join(';');
function issuer(symbol: string, cik: string, overrides: Record<string, unknown> = {}) {
  const row = { symbol, asOf, market: 'US', price: 100, themes: [], sector: null, name: symbol } as unknown as ScreenerStockRow;
  return buildStockDossiers({ asOf, generatedAt: asOf + 'T12:00:00Z', publicDataDir: '__empty__',
    screenerRows: [row], expandedBySymbol: new Map(), secFiscalHistory: null, eventBriefs: null, allCatalysts: [],
    referenceOnly: true, secSummary: { issuerSic: { [symbol]: { sic: '3674' } }, data: { [symbol]: {
      cik, accountingStandard: 'US-GAAP', reportingCurrency: 'USD', fiscalPeriodEnd: '2025-12-31', revenue: 250000000,
      netIncome: 20000000, quarterHistory: history, ...overrides,
    } } } }).get(symbol)!;
}

describe('issuer evidence', () => {
  it('preserves registered issuers on price failure without admitting halted, short or core listings', () => {
    const identity = ['CORE','WAIT','HALT','SHORT'].map(sym => ({ sym, name: sym }));
    expect(lookupIssuers({ identity, data: {}, shortHistories: { SHORT: { sessions: 8, through: asOf } },
      tradingHalts: { rows: [{ symbol: 'HALT', since: asOf }], checkedAt: IsoTimestampSchema.parse(asOf + 'T12:00:00Z') }
    }, new Map([['CORE',true]]))).toEqual([{ sym: 'WAIT',name: 'WAIT' }]);
  });
  it('uses continuous quarters and compares balances to the same quarter', () => {
    expect(quarterEvidence(history, 'A', asOf)).toMatchObject({ margin: 5, priorMargin: 10, revenueYoy: 100,
      revenue: 400000000, hasDerived: true, workingCapital: { revenue: 100 } });
    expect(quarterEvidence(history.replace('2026-06-30', '2026-03-31'), 'A', asOf)).toBeUndefined();
    expect(quarterEvidence(history, 'A', '2026-06-30')).toBeUndefined();
    expect(quarterEvidence(history.replaceAll(':5:', ':110:'), 'A', asOf)).toBeUndefined();
  });
  it('holds SEC subtotals and extreme derived scales even if trailing margin alone looks plausible', () => {
    for (const flags of [{ marginHeld: {} }, { revGrowthHeld: { reason: 'revenue-subtotal' } },
      { quarterHistory: history.replace('100:5:d','103462:5:d') }]) {
      const f = issuer('ABC','1', flags).financials;
      expect(f.trailing).toBeUndefined();
      expect(f.annual[0]?.revenue).toBeNull();
      expect(f.quarterly.at(-1)).toMatchObject({ revenue: null, netIncome: 5000000 });
    }
  });
  it('requires five other issuers, not five listings, and excludes the issuer’s own share classes', () => {
    const data = new Map(['1','1','2','2','3','4','5'].map((cik,i) => ['X'+i, issuer('X'+i,cik)]));
    connectCompanies(data, null);
    expect(data.get('X0')?.financials.trailing?.comparison).toBeUndefined();
    data.set('Z',issuer('Z','6'));
    connectCompanies(data, null);
    expect(data.get('X0')?.financials.trailing?.comparison).toMatchObject({ count: 5, growth: 100, margin: 5 });
    expect(StockDossierSchema.safeParse(data.get('X0')).success).toBe(true);
  });
  it('keeps only attributed details and maps payer to supplier, excluding prospects and stale links', () => {
    const details = researchDetails({ moneyFlow: { src: ['s','t'], steps: [{ from:'A',to:'B',what:'chips' },{ from:'B',to:'A',what:'우선주 배당' }] },
      underTheHood: [{ title:'old',text:'uncited',src:['missing'] }] }, new Set(['s','t']));
    expect(details).toHaveLength(2);
    const a = issuer('A','1'), b = issuer('B','2');
    for (const d of [a,b]) d.research = { asOf, details, sections: [], caveats: [], sources: [{ id: 's', title: 'IR', url:'https://example.org' }, { id: 't',title:'Release',url:'https://example.org/news' }] };
    const data = new Map([['A',a],['B',b]]);
    const edge = { from:'A',to:'B',said:[{ by:'A',field:'moneyFlow',text:'A → B: chips' }] };
    const graph = { nodes: { A:{ researchedAt: asOf },B:{ researchedAt: '2024-12-31' } },
      edges:[{from:'B',to:'A',kind:'supply',said:[{by:'B',field:'moneyFlow',text:'B → A: 우선주 배당'}]}, { ...edge,kind:'supply' },{ ...edge,kind:'prospect' }] };
    connectCompanies(data, graph);
    expect(a.research?.links).toBeUndefined();
    graph.nodes.B.researchedAt = asOf;
    connectCompanies(data, graph);
    expect(a.research?.links?.[0]?.sources).toHaveLength(2);
    expect(a.research?.links).toMatchObject([{ kind:'suppliers',symbol:'B' }]);
    expect(b.research?.links).toMatchObject([{ kind:'buyers',symbol:'A' }]);
  });
});
