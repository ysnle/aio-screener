import { describe, expect, it } from 'vitest';
import { asIsoDay } from '@aio/contracts';
import { buildScreenerSnapshots, fiscalMargins, krDartFundamentals } from './screener-builder';
import { lookupIssuers } from './company-context';
import { mapKrIndustryToSector, sectorFromSic } from './sector-mapping';
import { buildMarketFlowMap } from './market-flow-builder';

const EMPTY_REGISTRIES = {
  screenerDb: [],
  krStockDb: {},
  themeMap: [],
  krThemeMap: {},
  koreanNames: {},
} as const;

describe('sector-mapping (SEC SIC & KRX KSIC)', () => {
  it('maps canonical SEC SIC codes and keeps blank-check SPAC 6770 null', () => {
    expect(sectorFromSic('7372')).toBe('Technology');
    expect(sectorFromSic('3826')).toBe('Healthcare');
    expect(sectorFromSic('3533')).toBe('Energy');
    expect(sectorFromSic('1531')).toBe('Consumer');
    expect(sectorFromSic('6798')).toBe('Real Estate');
    expect(sectorFromSic('6022')).toBe('Financials');
    expect(sectorFromSic('6770')).toBeNull();
    expect(sectorFromSic('9999')).toBeNull();
    expect(sectorFromSic(null)).toBeNull();
  });

  it('maps official KRX KSIC industry names into consistent Korean sector labels', () => {
    expect(mapKrIndustryToSector('반도체 제조업')).toBe('반도체');
    expect(mapKrIndustryToSector('특수 목적용 기계 제조업')).toBe('반도체장비');
    expect(mapKrIndustryToSector('의약품 제조업')).toBe('제약');
    expect(mapKrIndustryToSector('자연과학 및 공학 연구개발업')).toBe('바이오');
    expect(mapKrIndustryToSector('보험업')).toBe('보험');
    expect(mapKrIndustryToSector('은행 및 저축기관')).toBe('금융');
    expect(mapKrIndustryToSector('금융 지원 서비스업')).toBe('증권');
    expect(mapKrIndustryToSector('일차전지 및 이차전지 제조업')).toBe('2차전지');
    expect(mapKrIndustryToSector('')).toBeNull();
  });

  it('hydrates extended lookup issuer sectors from SEC SIC while keeping SPACs uncategorized', () => {
    const out = lookupIssuers(
      {
        identity: [
          { sym: 'SOFT', name: 'Soft Co', sector: null, sic: '7372' },
          { sym: 'SPAC', name: 'Blank Check Corp', sector: null, sic: '6770' },
          { sym: 'CUR', name: 'Curated Corp', sector: 'Healthcare', sic: '7372' },
        ],
      },
      new Map(),
    );
    expect(out).toEqual([
      { sym: 'SOFT', name: 'Soft Co', sector: 'Technology' },
      { sym: 'SPAC', name: 'Blank Check Corp' },
      { sym: 'CUR', name: 'Curated Corp', sector: 'Healthcare' },
    ]);
  });
});

describe('krDartFundamentals & KR screener projection', () => {
  it('derives exact DART margins & ROE and guards stale, future, negative-equity, and >100% holding margins', () => {
    const asOf = asIsoDay('2026-12-30')!;
    const samsung = krDartFundamentals(
      {
        symbol: '005930.KS',
        name: '삼성전자',
        asOf: '2026-12-29',
        statement: {
          receipt: 'r1',
          periodEnd: '2025-12-31',
          asOf: '2026-12-29',
          revenue: 333_600_000_000_000,
          operatingIncome: 43_600_000_000_000,
          netIncome: 45_200_000_000_000,
          equity: 436_300_000_000_000,
        },
      },
      asOf,
    );
    expect(samsung.opMargin).toBeCloseTo(13.1, 1);
    expect(samsung.netMargin).toBeCloseTo(13.5, 1);
    expect(samsung.roe).toBeCloseTo(10.4, 1);
    expect(samsung.periodEnd).toBe('2025-12-31');
    expect(samsung.peLoss).toBe(false);

    // Holding company with equity-method earnings > revenue: margins held back, ROE preserved
    const holding = krDartFundamentals(
      {
        symbol: '402340.KS',
        name: 'SK스퀘어',
        asOf: '2026-12-29',
        statement: {
          receipt: 'r2',
          periodEnd: '2025-12-31',
          asOf: '2026-12-29',
          revenue: 1_411_521_000_000,
          operatingIncome: 8_797_421_000_000,
          netIncome: 8_818_695_000_000,
          equity: 28_000_000_000_000,
        },
      },
      asOf,
    );
    expect(holding.opMargin).toBeNull();
    expect(holding.netMargin).toBeNull();
    expect(holding.roe).toBeCloseTo(31.5, 1);

    // Pre-revenue loss-making biotech: extreme margins held back, peLoss preserved
    const lossBio = krDartFundamentals(
      {
        symbol: '347850.KQ',
        name: '디앤디파마텍',
        asOf: '2026-12-29',
        statement: {
          receipt: 'r3',
          periodEnd: '2025-12-31',
          asOf: '2026-12-29',
          revenue: 4_297_604_947,
          operatingIncome: -33_992_611_604,
          netIncome: -23_979_675_414,
          equity: -10_000_000_000,
        },
      },
      asOf,
    );
    expect(lossBio.opMargin).toBeNull();
    expect(lossBio.netMargin).toBeNull();
    expect(lossBio.roe).toBeNull();
    expect(lossBio.peLoss).toBe(true);
    expect(lossBio.pbDeficit).toBe(true);

    // Stale (>550d) or future periodEnd returns empty
    const stale = krDartFundamentals(
      {
        symbol: '000001.KS',
        name: '지연기업',
        asOf: '2026-12-29',
        statement: { receipt: 'r4', periodEnd: '2024-12-31', asOf: '2025-03-31', revenue: 100, operatingIncome: 20, netIncome: 10, equity: 100 },
      },
      asOf,
    );
    expect(stale.opMargin).toBeNull();
    expect(stale.periodEnd).toBeNull();
  });

  it('hydrates KR names, KRX sectors, DART fundamentals, and activates KR quality factor', () => {
    const data: Record<string, Record<string, unknown>> = {};
    const companies: Record<string, {
      symbol: string; name: string; industry: string; asOf: string;
      statement: { receipt: string; periodEnd: string; asOf: string; revenue: number; operatingIncome: number; netIncome: number; equity: number };
    }> = {};
    for (let i = 0; i < 8; i += 1) {
      const sym = `00000${i}.KS`;
      data[sym] = {
        listingMarket: 'KR',
        currency: 'KRW',
        observedAt: '2026-12-30',
        price: 50000 + i * 1000,
        ret1d: 0.5 + i * 0.1,
        ret1m: 2 + i,
        ret3m: 5 + i,
        ret12m: 10 + i * 2,
        pctSma50: 3 + i,
        pctSma200: 8 + i,
        vol: 25 + i,
        kalmanVel: 0.1 * i,
      };
      companies[sym] = {
        symbol: sym,
        name: `한국기업${i}`,
        industry: i % 2 === 0 ? '반도체 제조업' : '의약품 제조업',
        asOf: '2026-12-29',
        statement: {
          receipt: `rc-${i}`,
          periodEnd: '2025-12-31',
          asOf: '2026-12-29',
          revenue: 1000,
          operatingIncome: 100 + i * 20,
          netIncome: i === 0 ? -50 : 80 + i * 15,
          equity: 1000,
        },
      };
    }

    const bundle = buildScreenerSnapshots({
      snapshotId: 'kr-dart-test',
      fallbackAsOf: asIsoDay('2026-12-31')!,
      registries: EMPTY_REGISTRIES,
      screenerFile: {
        asOf: '2026-12-31',
        factorSessionDateByMarket: { US: '2026-12-31', KR: '2026-12-30' },
        krIssuers: { companies },
        data,
      },
    });

    expect(bundle.core.activeFactors?.KR).toContain('quality');
    const lossRow = bundle.core.rows.find((r) => r.symbol === '000000.KS');
    expect(lossRow?.name).toBe('한국기업0');
    expect(lossRow?.sector).toBe('반도체');
    expect(lossRow?.opMargin).toBe(10);
    expect(lossRow?.netMargin).toBe(-5);
    expect(lossRow?.roe).toBe(-5);
    expect(lossRow?.fundamentalPeriodEnd).toBe('2025-12-31');
    expect(lossRow?.peLoss).toBe(true);
    expect(lossRow?.cautionFlags).toContain('pe_loss');
    expect(lossRow?.rankPercentile).not.toBeNull();
  });
});

describe('US outlier bounds & extended split-corruption guards', () => {
  it('guards extreme pre-revenue operating margins in fiscalMargins symmetrically with FCF margin', () => {
    const preRev = '2025-12-31:3.51:-660:500:-600:10:0:80:700:500:0:-664.571';
    expect(fiscalMargins(preRev, '2026-12-31')).toEqual({ operating: null, fcf: null });

    const healthy = '2025-12-31:1000:250:800:320:40:100:50:1500:120:600:300';
    expect(fiscalMargins(healthy, '2026-12-31')).toEqual({ operating: 30, fcf: 28 });
  });

  it('hydrates fundamentalPeriodEnd from marginThrough and holds back corrupt lookup split prints with cautionFlags', () => {
    const bundle = buildScreenerSnapshots({
      snapshotId: 'lookup-guard-test',
      fallbackAsOf: asIsoDay('2026-12-31')!,
      referenceOnly: true,
      registries: EMPTY_REGISTRIES,
      screenerFile: {
        asOf: '2026-12-31',
        factorSessionDateByMarket: { US: '2026-12-31' },
        data: {
          RUBI: {
            price: 0.72,
            ret1d: -5,
            ret3m: -98,
            ret12m: -100,
            pctSma50: -99,
            pctSma200: -99.8,
            pctFrom52wHigh: -99.9,
            pctFrom52wLow: 5,
            ema8: 0.85,
            ema60: 179.53,
            vol: 12796.31,
            margin: -1701066.7,
            marginThrough: '2026-09-30',
            pe: 11132.23,
            pb: 43806.34,
            revGrowth: 216600,
          },
          ZTG: {
            price: 12.5,
            ret1d: 842.86,
            vol: 1734.93,
            ema8: 3.1,
            ema60: 2.8,
          },
        },
      },
    });

    const rubi = bundle.core.rows.find((r) => r.symbol === 'RUBI');
    expect(rubi?.volatility).toBeNull();
    expect(rubi?.vs50).toBeNull();
    expect(rubi?.vs200).toBeNull();
    expect(rubi?.ret12m).toBeNull();
    expect(rubi?.range52).toBeNull();
    expect(rubi?.netMargin).toBeNull();
    expect(rubi?.pe).toBeNull();
    expect(rubi?.pb).toBeNull();
    expect(rubi?.revGrowth).toBeNull();
    expect(rubi?.peLoss).toBe(true);
    expect(rubi?.fundamentalPeriodEnd).toBe('2026-09-30');
    expect(rubi?.adjustedCloseStatus).toBe('raw');
    expect(rubi?.cautionFlags).toContain('unadjusted_price_basis');
    expect(rubi?.cautionFlags).toContain('pe_loss');

    const ztg = bundle.core.rows.find((r) => r.symbol === 'ZTG');
    expect(ztg?.ret1d).toBeNull();
    expect(ztg?.volatility).toBeNull();
    expect(ztg?.adjustedCloseStatus).toBe('raw');
    expect(ztg?.cautionFlags).toContain('unadjusted_price_basis');
  });
});

describe('buildMarketFlowMap headline accuracy', () => {
  it('labels broad US declines as 동반 약세 마감 and never duplicates 국면', () => {
    const flow = buildMarketFlowMap({
      usSession: asIsoDay('2026-12-31')!,
      krSession: asIsoDay('2026-12-30')!,
      indexCards: [
        {
          symbol: '^GSPC',
          name: 'S&P 500',
          market: 'US',
          referenceProduct: 'SPY',
          close: 6845.5,
          change1dPct: -0.9,
          change5dPct: -1.2,
          change20dPct: -0.5,
          pctFrom52wHigh: -1.1,
          asOf: asIsoDay('2026-12-31')!,
        },
        {
          symbol: '^NDX',
          name: '나스닥 100',
          market: 'US',
          referenceProduct: 'QQQ',
          close: 25200,
          change1dPct: -1.06,
          change5dPct: -1.5,
          change20dPct: -0.8,
          pctFrom52wHigh: -1.8,
          asOf: asIsoDay('2026-12-31')!,
        },
      ],
      marketRegime: {
        verdict: 'neutral',
        verdictLabelKo: '중립',
        oneLineSummary: '금리·달러·유가 동시 부담 국면',
        axes: [],
        watchAxes: [],
        flips: [],
        asOf: asIsoDay('2026-12-31')!,
      } as never,
      rallyTracking: { phase: 'none', phaseLabel: '없음', rallyDay: null, distributionDays: null, lastFtdDate: null, baseLowDate: null, asOf: null, summary: '' },
      crossAsset: { status: 'stressed', headline: '금리·달러·유가 동시 부담 국면', summary: '', signals: [] },
      breadth: { asOf: asIsoDay('2026-12-31')!, indices: [] },
      psychology: { fearGreed: null, aaii: null, volStructure: {}, narrativeBalance: {}, investorFocus: [] } as never,
      livePulse: undefined,
      krFlows: undefined,
      themes: {
        schemaVersion: 'v2.0',
        snapshotId: 'test',
        asOf: asIsoDay('2026-12-31')!,
        usThemes: [],
        krThemes: [],
        sectors: [],
        aiSupplyChain: [],
        sp500Map: [],
      } as never,
    });

    expect(flow.headline).toContain('동반 약세 마감');
    expect(flow.headline).not.toContain('혼조·숨고르기');
    expect(flow.headline).not.toContain('국면\' 국면입니다');
    expect(flow.headline).toContain('\'금리·달러·유가 동시 부담\' 국면입니다.');
  });
});
