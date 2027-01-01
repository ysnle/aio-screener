import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildCalendarAhead } from './convert-v1';
import { buildAiSupplyChainDashboard } from './lib/ai-chain-dashboard-builder';
import { buildLibraryBundle } from './lib/library-builder';
import { buildMacroBoardSnapshot } from './lib/macro-board-builder';
import { buildBreakoutRadar } from './lib/breakout-radar-builder';
import { describe, expect, it } from 'vitest';
import {
  SNAPSHOT_SCHEMA_VERSION,
  asIsoDay,
  ok,
  type IsoDay,
  type IsoTimestamp,
  type LatestPointer,
  type ObservationFact,
  type SnapshotManifest,
} from '@aio/contracts';
import {
  buildDeterministicSynthesis,
  runBatchClaudeSynthesis,
  verifyBatchSynthesisDraft,
} from './batch-ai';
import { convertColumnarHistory, latestValid, mergeMacroHistorySeries, pctChangeSessionsBack } from './history-converter';
import { buildMarketBreadthSnapshot } from './lib/breadth-builder';
import { buildScreenerSnapshots } from './lib/screener-builder';
import { buildThemesSnapshot } from './lib/themes-builder';
import { buildInstitutionalOutlooks2027 } from './lib/institutional-outlooks-2027';
import { buildAiEcosystemAtlas } from './lib/ai-ecosystem-builder';
import { buildGlobalFxBoard, scoreHeadlineSentiment } from './lib/market-pulse-builder';
import {
  buildKrInvestorFlows,
  buildLiveSessionPulse,
  enrichScenarioSnapshot,
} from './lib/market-flow-builder';
import { FACTOR_RANKS_MODEL_VERSION } from '@aio/domain';
import { classifySourceTier, filterAndDedupeCatalysts, isLowQualityNoiseHeadline } from './noise-filter';
import {
  computeSha256Hex,
  publishSnapshotAtomically,
  type ObjectStorageAdapter,
  type SnapshotUploadObject,
} from './r2-publish';

describe('isLowQualityNoiseHeadline & catalyst filter', () => {
  it('rejects real v1 clickbait, hypothetical P/E comparisons, listicles, and congress spam', () => {
    expect(
      isLowQualityNoiseHeadline(
        "If Apple and Nvidia Traded at the Same P/E Valuation, This Is How Much Nvidia's Stock Would Be Worth",
        'Yahoo Finance',
      ),
    ).toBe(true);
    expect(
      isLowQualityNoiseHeadline('애플과 엔비디아가 같은 PER 평가로 거래될 경우 엔비디아 주가', 'Yahoo Finance'),
    ).toBe(true);
    expect(isLowQualityNoiseHeadline('만약 테슬라 주가가 1000달러가 된다면', 'Blog')).toBe(true);
    expect(isLowQualityNoiseHeadline('Better Buy: Nvidia vs AMD', 'Seeking Alpha')).toBe(true);
    expect(isLowQualityNoiseHeadline('Top 5 Stocks to Buy Right Now', 'Example')).toBe(true);
    expect(
      isLowQualityNoiseHeadline('See How Much Nvidia Stock Is Held by Members of Congress', 'MarketWatch'),
    ).toBe(true);
    expect(isLowQualityNoiseHeadline('This Millionaire-Maker AI Stock Is Ready', 'News')).toBe(true);
    expect(isLowQualityNoiseHeadline('Nvidia earnings beat expectations', 'The Motley Fool')).toBe(true);
  });

  it('keeps legitimate primary wire and official headlines', () => {
    expect(
      isLowQualityNoiseHeadline('Stocks rise for third day but Micron stalls chip rally', 'Reuters'),
    ).toBe(false);
    expect(classifySourceTier('Fed holds policy rate steady at December meeting', 'Federal Reserve')).toBe('primary');
    expect(classifySourceTier('미중 무역전쟁 재발 우려 속 美최대 LA항 밀어내기 선적', '연합뉴스')).toBe('primary');
  });

  it('deduplicates and re-ranks surviving catalysts', () => {
    const out = filterAndDedupeCatalysts([
      {
        id: '1',
        rank: 1,
        tier: 'major',
        headline: 'See How Much Nvidia Stock Is Held by Members of Congress',
        category: 'equity',
        symbols: ['NVDA'],
        source: 'MarketWatch',
        publishedAt: '2026-12-18T21:00:00.000Z' as IsoTimestamp,
        verified: false,
      },
      {
        id: '2',
        rank: 2,
        tier: 'lead',
        headline: 'Stocks rise for third day but Micron stalls chip rally',
        category: 'semi',
        symbols: ['MU'],
        source: 'Reuters',
        publishedAt: '2026-12-18T21:03:32.000Z' as IsoTimestamp,
        verified: true,
      },
      {
        id: '3',
        rank: 3,
        tier: 'major',
        headline: 'Stocks rise for third day but Micron stalls chip rally!',
        category: 'semi',
        symbols: ['MU'],
        source: 'Reuters',
        publishedAt: '2026-12-18T21:04:00.000Z' as IsoTimestamp,
        verified: true,
      },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]?.id).toBe('2');
    expect(out[0]?.rank).toBe(1);
  });
});

describe('convertColumnarHistory & latestValid', () => {
  it('strips fieldMeta bloat, sorts strictly ascending unique dates, and avoids Saturday null breadth', () => {
    const converted = convertColumnarHistory({
      schemaVersion: 'history.v2',
      fieldDictionary: {
        spx: { label: 'S&P 500', unit: 'index' },
        breadth50: { label: 'Breadth 50', unit: 'pct' },
        emptySeries: { label: 'Empty', unit: 'pct' },
      },
      rows: [
        {
          date: '2026-12-19', // Saturday: SPX carried forward, breadth null — MUST be stripped!
          spx: 7301.33,
          breadth50: null,
          fieldMeta: { spx: { observationRelation: 'carried-forward', huge: 'blob' } },
          seriesMode: 'snapshot',
        },
        {
          date: '2026-12-17',
          spx: 7196.6,
          breadth50: 36.4,
          fieldMeta: { spx: { huge: 'blob' } },
        },
        {
          date: '2026-12-18',
          spx: 7301.33,
          breadth50: null,
          fieldMeta: { spx: { huge: 'blob' } },
        },
      ],
    });

    // Saturday row with only non-crypto carried-forward values is dropped!
    expect(converted.dates).toEqual(['2026-12-17', '2026-12-18']);
    expect('fieldMeta' in converted.series).toBe(false);
    expect('emptySeries' in converted.series).toBe(false);
    expect(converted.series.breadth50).toEqual([36.4, null]);

    // Raw final cell is null on Friday, so latestValid falls back to Thursday's real breadth!
    const breadth = latestValid(converted, 'breadth50');
    expect(breadth?.value).toBe(36.4);
    expect(breadth?.asOf).toBe('2026-12-17');

    const spxChange = pctChangeSessionsBack(converted, 'spx', 1, asIsoDay('2026-12-18'));
    expect(spxChange).not.toBeNull();
    expect(spxChange).toBeCloseTo(((7301.33 - 7196.6) / 7196.6) * 100, 3);
  });

  it('does not count a carried close as a new observation or lose a fresh cell on the same date', () => {
    const base = convertColumnarHistory({ rows: [
      { date: '2026-12-17', spx: 100 },
      { date: '2026-12-18', spx: 105 },
      { date: '2026-12-21', spx: 105, kospi: 200,
        fieldMeta: { spx: { observationRelation: 'carried-forward', sessionDate: '2026-12-18' } } },
    ] });
    expect(latestValid(base, 'spx')?.asOf).toBe('2026-12-18');
    expect(latestValid(base, 'kospi')?.asOf).toBe('2026-12-21');
    expect(pctChangeSessionsBack(base, 'spx', 1)).toBeCloseTo(5);
    const merged = mergeMacroHistorySeries(base, { series: {
      dgs10: { observations: [['2026-12-17', 4], ['2026-12-18', 4]] },
    } });
    expect(merged.series.dgs10).toEqual([4, 4, null]);
    expect(latestValid(merged, 'dgs10')?.asOf).toBe('2026-12-18');
  });

  it('merges macro series onto history dates with honest carry-forward and bp units', () => {
    const base = convertColumnarHistory({
      rows: [
        { date: '2026-10-01', spx: 7000 },
        { date: '2026-11-02', spx: 7100 }, // Monday trading session
        { date: '2026-12-18', spx: 7301.33 },
      ],
    });
    const merged = mergeMacroHistorySeries(base, {
      series: {
        dgs10: { observations: [['2026-11-02', 4.9], ['2026-12-18', 4.98]] },
        hyOas: { observations: [['2026-12-17', 3.71]] },
        sofr: { observations: [['2026-12-17', 4.17]] },
        iorb: { observations: [['2026-12-17', 4.15]] },
      },
    });
    // Never backfills before the first observation.
    expect(merged.series.dgs10).toEqual([null, 4.9, 4.98]);
    expect(merged.series.hyOas).toEqual([null, null, 371]);
    expect(latestValid(merged, 'hyOas')?.asOf).toBe('2026-12-17');
    expect(merged.meta.hyOas?.asOf).toBe('2026-12-17');
    expect(merged.meta.hyOas?.unit).toBe('bp');
    expect(merged.series.sofrIorb).toEqual([null, null, 2]);
  });
});

describe('Nasdaq halt coverage', () => {
  it('keeps the notice and excludes the halted symbol even if the vendor repeats a flat close', async () => {
    const { tradableExtended } = await import('./lib/breadth-builder');
    const { ScreenerSnapshotSchema } = await import('@aio/contracts');
    const tradingHalts = ScreenerSnapshotSchema.shape.tradingHalts.parse({
      checkedAt: '2026-12-27T07:03:37.000Z', rows: [{ symbol: 'SVA', since: '2019-02-22' }],
    });
    const before = { data: { SVA: { ret1d: 0 }, SVAQ: { ret1d: 1 } },
      shortHistories: { SVA: { sessions: 1, through: '2026-11-20' } }, tradingHalts };
    const filtered = tradableExtended(before);
    expect(filtered?.tradingHalts).toEqual(tradingHalts);
    expect(filtered?.shortHistories).toEqual({});
    expect(Object.keys(filtered?.data ?? {})).toEqual(['SVAQ']);
    expect(Object.keys(tradableExtended({ ...before, tradingHalts: null })?.data ?? {})).toHaveLength(2);
  });
});

describe('buildScreenerSnapshots diff compatibility & range52 without price', () => {
  it('does not manufacture a previous session from returns and computes range52 algebraically', () => {
    const bundle = buildScreenerSnapshots({
      shortHistories: {
        SHORT: { through: '2026-12-18', sessions: 29 },
        FUTURE: { through: '2026-12-21', sessions: 3 },
        IBKR: { through: '2026-12-18', sessions: 2 },
      },
      snapshotId: 'test-snap',
      fallbackAsOf: asIsoDay('2026-12-18')!,
      registries: {
        screenerDb: [],
        krStockDb: {},
        themeMap: [],
        krThemeMap: {},
        koreanNames: {},
      },
      screenerFile: {
        asOf: '2026-12-18',
        factorSessionDateByMarket: { US: '2026-12-18' },
        retDatesByMarket: { US: ['2026-12-17', '2026-12-18'] },
        data: {
          IBKR: {
            pctFrom52wHigh: -17.6,
            pctFrom52wLow: 30.1,
            ret1d: 1.5,
            rets: [0.5, 1.5],
          },
        },
      },
    });
    expect(bundle.core.shortHistories).toEqual([{ symbol: 'SHORT', through: '2026-12-18', sessions: 29 }]);
    expect(bundle.core.rows.some(row => row.symbol === 'SHORT')).toBe(false);
    expect(bundle).not.toHaveProperty('prev');
    expect(bundle.core.previousAsOf).toBeNull();
    expect(bundle.core.freshness).toBe('fresh');
    const old = buildScreenerSnapshots({
      snapshotId: 'old', fallbackAsOf: asIsoDay('2026-12-18')!,
      registries: { screenerDb: [], krStockDb: {}, themeMap: [], krThemeMap: {}, koreanNames: {} },
      screenerFile: { asOf: '2020-01-10', data: { AAPL: { ret1d: 10, ret1m: 10, breakoutAgo: 0 } } },
    });
    expect(() => buildScreenerSnapshots({
      snapshotId: 'undated', fallbackAsOf: asIsoDay('2026-12-18')!,
      registries: { screenerDb: [], krStockDb: {}, themeMap: [], krThemeMap: {}, koreanNames: {} },
      screenerFile: { asOf: '2026-12-19T01:00:00Z', data: { AAPL: { price: 10 } } },
    })).toThrow('Missing market observation date');
    expect(old.core.freshness).toBe('delayed');
    expect(old.core.rows[0]?.breakoutAgo).toBe(0);
    expect(old.core.previousAsOf).toBeNull();
    expect(old).not.toHaveProperty('prev');
    expect(bundle.core.modelVersion).toBe(FACTOR_RANKS_MODEL_VERSION);
    const ibkr = bundle.core.rows.find((r) => r.symbol === 'IBKR');
    expect(ibkr?.price).toBeNull();
    expect(ibkr?.range52).toBeCloseTo(52.0, 0);
  });
});

describe('publishSnapshotAtomically', () => {
  const sampleBuf = Buffer.from(JSON.stringify({ ok: true }), 'utf8');
  const secondBuf = Buffer.from(JSON.stringify({ rows: [1, 2, 3] }), 'utf8');

  function makeBundle(overrideHash?: string): {
    pointer: LatestPointer;
    manifest: SnapshotManifest;
    files: Map<string, Buffer>;
  } {
    const snapshotId = '2026-12-18-deadbeef';
    const pointer: LatestPointer = {
      schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      snapshotId,
      publishedAt: '2026-12-18T23:00:00.000Z' as IsoTimestamp,
      usSession: '2026-12-18' as IsoDay,
      krSession: '2026-12-18' as IsoDay,
      manifestPath: `snapshots/${snapshotId}/manifest.json`,
    };
    const manifest: SnapshotManifest = {
      schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      snapshotId,
      publishedAt: '2026-12-18T23:00:00.000Z' as IsoTimestamp,
      usSession: '2026-12-18' as IsoDay,
      krSession: '2026-12-18' as IsoDay,
      files: {
        'brief.json': {
          path: `snapshots/${snapshotId}/brief.json`,
          sha256: overrideHash ?? computeSha256Hex(sampleBuf),
          bytes: sampleBuf.byteLength,
          required: true,
        },
        'history.json': {
          path: `snapshots/${snapshotId}/history.json`,
          sha256: computeSha256Hex(secondBuf),
          bytes: secondBuf.byteLength,
          required: true,
        },
      },
    };
    const files = new Map<string, Buffer>([
      [`snapshots/${snapshotId}/brief.json`, sampleBuf],
      [`snapshots/${snapshotId}/history.json`, secondBuf],
    ]);
    return { pointer, manifest, files };
  }

  it('refuses to upload anything or swap latest.json when SHA-256 verification fails', async () => {
    const writes: SnapshotUploadObject[] = [];
    const storage: ObjectStorageAdapter = {
      async putObject(obj) {
        writes.push(obj);
      },
    };
    const bundle = makeBundle('0'.repeat(64));
    const result = await publishSnapshotAtomically(storage, bundle);

    expect(result.ok).toBe(false);
    expect(result.pointerSwapped).toBe(false);
    expect(result.error).toContain('SHA-256 mismatch');
    expect(writes).toHaveLength(0);
  });

  it('never swaps latest.json if an immutable file upload throws midway', async () => {
    const writes: string[] = [];
    const storage: ObjectStorageAdapter = {
      async putObject(obj) {
        if (obj.key.endsWith('history.json')) {
          throw new Error('R2 write timeout');
        }
        writes.push(obj.key);
      },
    };
    const result = await publishSnapshotAtomically(storage, makeBundle());

    expect(result.ok).toBe(false);
    expect(result.pointerSwapped).toBe(false);
    expect(result.error).toContain('R2 write timeout');
    expect(writes).not.toContain('latest.json');
  });

  it('uploads immutable objects first, then manifest, and swaps latest.json strictly last', async () => {
    const writes: string[] = [];
    const storage: ObjectStorageAdapter = {
      async putObject(obj) {
        writes.push(obj.key);
      },
    };
    const result = await publishSnapshotAtomically(storage, makeBundle());

    expect(result.ok).toBe(true);
    expect(result.pointerSwapped).toBe(true);
    expect(writes.at(-1)).toBe('latest.json');
    expect(writes.at(-2)).toBe('snapshots/2026-12-18-deadbeef/manifest.json');
  });
});

describe('batch AI synthesis verification gate', () => {
  const session = asIsoDay('2026-12-18')!;
  const facts: ObservationFact[] = [
    {
      id: 'index:GSPC:1d',
      label: 'S&P 500 1일 등락률',
      symbol: 'GSPC',
      observation: ok(1.45, { asOf: session, unit: 'pct', source: 'SPX' }),
    },
    {
      id: 'regime:breadth',
      label: '시장 폭',
      observation: ok(43.2, { asOf: session, unit: 'pct', source: 'breadth50' }),
    },
    {
      id: 'regime:volatility',
      label: 'VIX',
      observation: ok(17.39, { asOf: session, unit: 'index', source: 'VIX' }),
    },
    {
      id: 'regime:credit',
      label: 'HY OAS',
      observation: ok(371, { asOf: session, unit: 'bp', source: 'FRED' }),
    },
  ];

  it('accepts clean fact-backed Korean prose', () => {
    const res = verifyBatchSynthesisDraft(
      {
        model: 'claude-haiku-5-5',
        headline: '미국 증시가 반등했으나 시장 폭은 중립권입니다.',
        whySummary: '2026-12-18 기준 S&P 500은 +1.45% 마감했습니다.',
        regimeNarrative: '시장 폭은 43.2%, VIX는 17.39, 신용 스프레드는 371bp입니다.',
        citedFactIds: ['index:GSPC:1d', 'regime:breadth', 'regime:volatility', 'regime:credit'],
      },
      facts,
      { allowedDates: [session], generatedAt: '2026-12-18T23:00:00.000Z' },
    );

    expect(res.status).toBe('verified');
    expect(res.rejectedReasons).toHaveLength(0);
    expect(res.headline).toContain('미국 증시');
  });

  it('rejects hallucinated numbers, sign flips, invented % odds, and trade directives', async () => {
    const res = await runBatchClaudeSynthesis({
      session,
      marketRegime: {
        verdict: '다소 부담',
        counts: { favorable: 1, neutral: 2, burden: 3, unknown: 0 },
        axes: [],
        asOf: session,
        sufficient: true,
      },
      facts,
      generatedAt: '2026-12-18T23:00:00.000Z',
      provider: async () => ({
        model: 'claude-haiku-5-5',
        headline: '지금 매수하세요! 상승 확률 75%입니다.',
        whySummary: 'S&P 500은 -1.45% 하락했고 목표가 $8,500입니다.',
        regimeNarrative: '시장 폭은 61.5%입니다.',
        citedFactIds: ['index:GSPC:1d', 'nonexistent:id'],
      }),
    });

    expect(res.status).toBe('rejected');
    expect(res.headline).toBeNull();
    expect(res.rejectedReasons.some((r) => r.includes('trade_order'))).toBe(true);
    expect(res.rejectedReasons.some((r) => r.includes('invented_odds'))).toBe(true);
    expect(res.rejectedReasons.some((r) => r.includes('sign_mismatch'))).toBe(true);
    expect(res.rejectedReasons.some((r) => r.includes('unmatched_number'))).toBe(true);
    expect(res.rejectedReasons.some((r) => r.includes('unknown_fact_id'))).toBe(true);
  });

  it('builds verified deterministic synthesis from index cards and regime axes', () => {
    const res = buildDeterministicSynthesis({
      session,
      marketRegime: {
        verdict: '다소 부담',
        counts: { favorable: 1, neutral: 2, burden: 3, unknown: 0 },
        axes: [
          {
            axis: 'breadth',
            state: 'neutral',
            label: '중립',
            decidedBy: 'middle_band',
            value: 43.2,
            threshold: 60,
            distanceToFlip: 16.8,
            unit: 'pct',
            asOf: session,
          },
          {
            axis: 'volatility',
            state: 'favorable',
            label: '양호',
            decidedBy: 'calm_contango',
            value: 17.39,
            threshold: 18,
            distanceToFlip: 0.61,
            unit: 'index',
            asOf: session,
          },
          {
            axis: 'credit',
            state: 'neutral',
            label: '중립',
            decidedBy: 'edge',
            value: 371,
            threshold: 350,
            distanceToFlip: -21,
            unit: 'bp',
            asOf: session,
          },
        ],
        asOf: session,
        sufficient: true,
      },
      indexCards: [
        {
          symbol: '^GSPC',
          name: 'S&P 500',
          market: 'US',
          referenceProduct: 'SPX 지수',
          asOf: session,
          close: 7301.33,
          change1dPct: 1.45,
          change5dPct: 2.1,
          change20dPct: -0.5,
          pctFrom52wHigh: -4.2,
        },
      ],
      facts,
      generatedAt: '2026-12-18T23:00:00.000Z',
    });

    expect(res.status).toBe('verified');
    expect(res.citedFactIds.length).toBeGreaterThan(0);
  });
});

describe('3-index SMA breadth & S&P 500 map builder', () => {
  it('computes accurate SMA 20/50/200 ratios for S&P 500, NASDAQ, and Russell 2000', () => {
    const history = convertColumnarHistory({
      rows: [
        { date: '2026-12-17', breadth20: 32.5, breadth50: 34.9, breadth200: 47.0 },
        { date: '2026-12-18', breadth20: 42.1, breadth50: 41.7, breadth200: 50.0 },
      ],
    });
    const res = buildMarketBreadthSnapshot({
      asOf: asIsoDay('2026-12-18')!,
      krSession: asIsoDay('2026-12-18')!,
      history,
      screenerFile: {
        data: {
          '005930.KS': { observedAt: '2026-12-18', ret3m: 30, pctSma50: -2, pctSma200: -2 },
          '000660.KS': { observedAt: '2026-12-17', pctSma50: 5, pctSma200: 3 },
          AAPL: { ret3m: 20, pctSma20: 2.0, pctSma50: 5.0, pctSma200: 10.0, ret1d: 1.5 },
          MSFT: { pctSma20: -1.0, pctSma50: -2.0, pctSma200: 3.0, ret1d: -0.5 },
        },
      },
      screenerExtended: {
        coreMembership: { AAPL: ['NASDAQ'], MSFT: ['NASDAQ'] },
        identity: [
          { sym: 'SMALLA', membership: ['RUSSELL2000'] },
          { sym: 'SMALLB', membership: ['RUSSELL2000', 'NASDAQ'] },
        ],
        data: {
          SMALLA: { pctSma20: 3.0, pctSma50: -1.0, pctSma200: -4.0, ret1d: 4.5 },
          SMALLB: { pctSma20: 1.0, pctSma50: 2.0, pctSma200: 1.0, ret1d: -4.2 },
        },
      },
      sp500Weights: {
        rows: [
          { sym: 'AAPL', sector: 'Information Technology', weight: 7.0 },
          { sym: 'MSFT', sector: 'Information Technology', weight: 6.0 },
        ],
      },
      breadthContributors: null,
    });
    expect(res.indices.find(i => i.id === 'korea')).toMatchObject({ memberCount: 1, sma50Pct: 0, sma200Pct: 0 });
    expect(res.leaderTraction).toMatchObject({ eligible: 1, above50And200Count: 1 });

    const sp = res.indices.find((i) => i.id === 'sp500')!;
    const nq = res.indices.find((i) => i.id === 'nasdaq')!;
    const r2k = res.indices.find((i) => i.id === 'russell2000')!;

    expect(sp.sma20Pct).toBe(50);
    expect(sp.sma50Pct).toBe(50);
    expect(sp.sma200Pct).toBe(100);
    expect(sp.sma50Delta1dPp).toBeNull();
    expect(sp.hasHistorySeries).toBe(false);
    const aligned = buildMarketBreadthSnapshot({
      asOf: asIsoDay('2026-12-18')!, krSession:null, history,
      sessionMetadata:{breadth50:{eligible:500, universeScope:'sp500-members-not-official-index-breadth'}},
      screenerFile:{data:{}}, screenerExtended:null, sp500Weights:null, breadthContributors:null,
    }).indices[0]!;
    expect(aligned).toMatchObject({sma50Pct:41.7, eligible50:500, sma50Delta1dPp:6.8, hasHistorySeries:true});

    expect(nq.memberCount).toBe(3); // AAPL, MSFT, SMALLB
    expect(nq.sma20Pct).toBe(66.7);
    expect(nq.hasHistorySeries).toBe(false);

    expect(r2k.memberCount).toBe(2); // SMALLA, SMALLB
    expect(r2k.up4Count).toBe(1);
    expect(r2k.down4Count).toBe(1);
    expect(r2k.sma50Pct).toBe(50);
  });

  it('builds sp500Map and enriches theme members and sector topMembers', () => {
    const snap = buildThemesSnapshot({
      snapshotId: 'test-snap',
      asOf: asIsoDay('2026-12-18')!,
      screenerRows: [
        {
          symbol: 'NVDA',
          name: 'NVIDIA',
          market: 'US',
          sector: 'Technology',
          themes: ['ai'],
          price: 141.22,
          ret1d: 2.5,
          ret1w: 10.7,
          ret1m: -6.3,
          ret3m: -10,
          ret12m: 20,
          vs50: -18.9,
          vs200: -10,
          range52: 40,
          rsi: 46,
          mcap: 3.4e12,
          pe: 15,
          fpe: 14,
          opMargin: 62.5,
          revGrowth: 93,
          fcfMargin: 45,
          factorScores: { momentum: 50, trend: 40, lowvol: 30, value: 60, quality: 90, size: 99 },
          rankPercentile: 75,
          cautionFlags: [],
          asOf: asIsoDay('2026-12-18')!,
        },
      ],
      themeMap: [
        {
          id: 'ai',
          nameKr: 'AI/반도체',
          etf: 'SOXX',
          leaders: ['NVDA'],
          subThemes: [{ name: 'GPU', tickers: ['NVDA'] }],
        },
      ],
      krThemeMap: {},
      krStockDb: {},
      rrgSectors: [],
      rotationItems: {},
      rotationDetail: null,
      sp500Weights: {
        rows: [{ sym: 'NVDA', sector: 'Information Technology', weight: 5.35 }],
      },
    });

    expect(snap.sp500Map).toHaveLength(1);
    expect(snap.sp500Map?.[0]?.sectorKo).toBe('기술');
    expect(snap.usThemes[0]?.members?.[0]?.symbol).toBe('NVDA');
    expect(snap.usThemes[0]?.subThemes?.[0]?.name).toBe('GPU');
    const xlk = snap.sectors.find((s) => s.etf === 'XLK');
    expect(xlk?.topMembers?.[0]?.symbol).toBe('NVDA');
    expect(snap.sp500Map?.[0]?.ret3m).toBe(-10);
    expect(snap.aiSupplyChainDashboard?.layers).toHaveLength(16);
  });

  it('builds 18 attributed 2027 institutional outlooks (including Citrini public preview) and AI ecosystem atlas', () => {
    const outlooks = buildInstitutionalOutlooks2027();
    expect(outlooks.reports).toHaveLength(18);
    expect(outlooks.reports.some((r) => r.id === 'citrini-2027' && r.accessNote?.includes('페이월'))).toBe(true);
    expect(outlooks.reports.every((r) => r.url.startsWith('https://'))).toBe(true);
    expect(outlooks.consensusThemes.length).toBeGreaterThanOrEqual(3);

    const eco = buildAiEcosystemAtlas({
      companyGraph: {
        nodes: {
          NVDA: { name: '엔비디아', layer: 'chips-compute' },
          MSFT: { name: '마이크로소프트', layer: 'cloud-infrastructure' },
        },
        edges: [
          { kind: 'supply', from: 'MSFT', to: 'NVDA', said: [{ text: 'AI 가속기 공급' }] },
        ],
      },
      capitalFlows: {
        reviewedAt: '2026-12-01',
        nodes: [
          { id: 'NVDA', name: '엔비디아', listed: true, role: 'chips' },
          { id: '@OpenAI', name: 'OpenAI', listed: false, role: 'model' },
        ],
        edges: [
          { id: 'e1', from: 'NVDA', to: '@OpenAI', kind: 'equity', what: '지분 투자', amount: 30, unit: 'usd-bn' },
        ],
      },
      relationshipGuides: null,
    });
    expect(eco.valueChainLayers).toHaveLength(7);
    expect(eco.supplyPairs).toHaveLength(1);
    expect(eco.supplyPairs[0]?.supplier).toBe('NVDA');
    expect(eco.capitalFlows.edges).toHaveLength(1);
  });

  it('builds standalone cybersecurity theme, breakout radar, and global FX board', () => {
    const snap = buildThemesSnapshot({
      snapshotId: 'test-cyber',
      asOf: asIsoDay('2026-12-18')!,
      screenerRows: [
        { symbol: 'PANW', name: 'Palo Alto', market: 'US', sector: 'Technology', themes: ['software'], price: 200, ret1d: 4.6, ret1w: 10.8, ret1m: 43.4, ret3m: 31, ret12m: 50, vs50: 25, vs200: 30, range52: 95, rsi: 72, mcap: 1e11, pe: 45, fpe: 38, opMargin: 25, revGrowth: 20, fcfMargin: 30, factorScores: { momentum: 90, trend: 90, lowvol: 40, value: 30, quality: 80, size: 90 }, rankPercentile: 95, cautionFlags: [], asOf: asIsoDay('2026-12-18')! },
        { symbol: 'FTNT', name: 'Fortinet', market: 'US', sector: 'Technology', themes: ['software'], price: 100, ret1d: 5.7, ret1w: 9.6, ret1m: 44.0, ret3m: 8, ret12m: 30, vs50: 22, vs200: 25, range52: 90, rsi: 70, mcap: 7e10, pe: 40, fpe: 35, opMargin: 30, revGrowth: 15, fcfMargin: 35, factorScores: { momentum: 85, trend: 85, lowvol: 45, value: 35, quality: 85, size: 80 }, rankPercentile: 90, cautionFlags: [], asOf: asIsoDay('2026-12-18')! },
        { symbol: 'ZS', name: 'Zscaler', market: 'US', sector: 'Technology', themes: ['software'], price: 220, ret1d: 5.8, ret1w: 10.3, ret1m: 43.8, ret3m: 37, ret12m: 45, vs50: 24, vs200: 28, range52: 92, rsi: 71, mcap: 3e10, pe: 60, fpe: 48, opMargin: 20, revGrowth: 25, fcfMargin: 28, factorScores: { momentum: 88, trend: 88, lowvol: 35, value: 25, quality: 75, size: 70 }, rankPercentile: 92, cautionFlags: [], asOf: asIsoDay('2026-12-18')! },
        { symbol: 'FFIV', name: 'F5', market: 'US', sector: 'Technology', themes: [], price: 300, ret1d: 2.7, ret1w: 13.8, ret1m: 41.4, ret3m: 1, ret12m: 20, vs50: 20, vs200: 22, range52: 88, rsi: 68, mcap: 1.5e10, pe: 22, fpe: 19, opMargin: 26, revGrowth: 10, fcfMargin: 24, factorScores: { momentum: 80, trend: 80, lowvol: 60, value: 60, quality: 78, size: 65 }, rankPercentile: 86, cautionFlags: [], asOf: asIsoDay('2026-12-18')! },
      ],
      themeMap: [],
      krThemeMap: {},
      krStockDb: {},
      rrgSectors: [],
      rotationItems: {},
      rotationDetail: null,
      sp500Weights: null,
      screenerExtended: {
        data: { RDWR: { ret1d: 6.0, ret5d: 16.3, ret1m: 43.5, pctSma50: 36, pctSma200: 59, dollarVolume30d: 23000000 } },
      },
      headlines: [{ headline: '마이크로소프트, AI 지원 해킹 방어 노력 가속', source: 'Reuters', date: '2026-12-18' }],
    });
    const cyber = snap.usThemes.find((t) => t.id === 'cybersecurity');
    expect(cyber).toBeDefined();
    expect(cyber?.memberCount).toBeGreaterThanOrEqual(5);
    expect(snap.breakoutRadar?.subThemeMovers.some((s) => s.parentThemeId === 'cybersecurity')).toBe(true);
    expect(snap.breakoutRadar?.unclassifiedBreakouts.some((s) => s.symbol === 'FFIV')).toBe(true);
    expect(snap.breakoutRadar?.unclassifiedBreakouts.some((s) => s.symbol === 'RDWR')).toBe(true);
    expect(snap.breakoutRadar?.relatedCatalysts).toHaveLength(1);

    const fx = buildGlobalFxBoard({
      history: {
        schemaVersion: 'v2.1' as never,
        asOf: asIsoDay('2026-12-18')!,
        dates: [asIsoDay('2026-10-01')!, asIsoDay('2026-11-15')!, asIsoDay('2026-12-18')!],
        series: { dxy: [96, 102, 106.4], usdjpy: [152, 158, 161.8] },
        meta: {},
      },
      v1MacroHistory: { series: { usLongRate: { observations: [['2026-11-01', 4.97]] }, jpLongRate: { observations: [['2026-11-01', 2.64]] } } },
      v1Data: { news: [{ titleKo: '일본은행, 기준금리 1.5% 인상', source: '연합뉴스', pubDate: '2026-12-18' }], newsIntraday: [
        { title: 'BOJ minutes', publishedAt: '2026-12-21T00:40:00Z' }, { title: 'BOJ preview' },
      ] },
      v1MarketDay: null,
      session: asIsoDay('2026-12-18')!,
    });
    expect(fx.currencies.find((c) => c.id === 'dxy')?.range1yPct).toBe(100);
    expect(fx.usJpSpreadBp).toBe(233);
    expect(fx.centralBankHeadlines.map(h => h.date)).toEqual(['2026-12-18', '2026-12-21', null]);
    expect(fx.centralBankHeadlines[0]?.bank).toBe('BOJ');
  });
});

describe('period and market boundaries', () => {
  const cards = () => buildMacroBoardSnapshot({
    session: asIsoDay('2026-12-18')!, macroObj: {}, macroCalendar: null, policyRates: null,
    fearGreed: null, marketSurveys: null, treasuryAuctions: null,
    macroHistory: { series: {
      initialClaims: { observations: [['2025-12-13', 224000], ['2026-06-13', 227000],
        ['2026-12-05', 195000], ['2026-12-12', 181000]] },
      coreCpiIndexNsa: { observations: Array.from({ length: 13 }, (_, i) => [
        new Date(Date.UTC(2025, i ? 9 + i : 8, 1)).toISOString().slice(0, 10), 100 + i,
      ] as const) },
    } },
  }).groups.flatMap(g => g.items);

  it('uses weekly comparisons and dated claims instead of row offsets', () => {
    expect(cards().find(c => c.id === 'initialClaims')).toMatchObject({
      deltaText: '전주 대비 -14천 건', periodLabel: '2026-12-12',
      trendText: '26주 전 227천 건 · 52주 전 224천 건',
    });
  });
  it('never substitutes September for a missing October CPI base', () => {
    expect(cards().find(c => c.id === 'coreCpi')?.valueText).toBe('—');
  });
  it('retains daily and weekly leaders outside the monthly top list', () => {
    type Row = Parameters<typeof buildBreakoutRadar>[0]['screenerRows'][number];
    const rows = Array.from({ length: 28 }, (_, i) => ({
      symbol: 'A' + i, market: i === 27 ? 'KR' : 'US', themes: ['t'], mcap: 1e9,
      ret1m: i < 25 ? i : null, ret1d: i === 25 ? 20 : 0, ret1w: i >= 26 ? 30 : 0,
    } as unknown as Row));
    const result = buildBreakoutRadar({ usThemes: [], krThemes: [], screenerRows: rows,
      screenerExtended: null, headlines: [] });
    expect(result.leadingStocksUs.map(r => r.symbol)).toEqual(expect.arrayContaining(['A25', 'A26']));
    expect(result.leadingStocksKr.map(r => r.symbol)).toEqual(['A27']);
  });

  it('does not misclassify Korean card-loan (카드론) headlines as defense (방산)', () => {
    const result = buildBreakoutRadar({
      usThemes: [],
      krThemes: [],
      screenerRows: [],
      screenerExtended: null,
      headlines: [
        { headline: '카드론 잔액 사상 최대…연체율 상승 우려', source: '한국경제', date: '2026-12-22' },
        { headline: '방산주 강세, 군수 드론 수출 계약 확대', source: '연합뉴스', date: '2026-12-22' },
      ],
    });
    expect(result.relatedCatalysts).toHaveLength(1);
    expect(result.relatedCatalysts[0]?.tag).toBe('방산');
    expect(result.relatedCatalysts[0]?.headline).toContain('방산주');
  });

  it('maps Korean theme slugs cleanly and elevates Dec 23 PCE, Dec 24 early close, and Dec 25 holidays', () => {
    const cal = buildCalendarAhead({
      session: asIsoDay('2026-12-21')!,
      macroCalendar: { schedules: { 'us-pce': ['2026-12-23'] } },
      earningsCalendar: { earnings: [{ date: '2026-12-23', symbol: 'TINY', epsEstimate: 0.1 }] },
      scenarioState: null,
      marketDay: null,
      staticCalendarDir: '/absent',
      knownSymbols: new Set(),
      extendedSymbols: new Set(),
      macroObj: { corePce: 3.3 },
    });
    const dec23 = cal.filter((e) => e.date === '2026-12-23');
    expect(dec23[0]?.kind).toBe('macro');
    expect(dec23[0]?.timeKst).toBe('22:30 KST');
    const dec24 = cal.find((e) => e.date === '2026-12-24' && e.kind === 'holiday');
    expect(dec24?.importance).toBe('high');
    expect(dec24?.title).toContain('성탄절 이브');
    const dec25 = cal.filter((e) => e.date === '2026-12-25' && e.kind === 'holiday');
    expect(dec25).toHaveLength(2);
    expect(dec25.every((e) => e.title.includes('성탄절') && e.importance === 'high')).toBe(true);

    const th = buildThemesSnapshot({
      snapshotId: 'snap-kr-slugs',
      asOf: asIsoDay('2026-12-21')!,
      screenerRows: [],
      themeMap: [],
      krThemeMap: {
        medtech_kr: [{ code: '338220', name: '뷰노' }],
        photonics_kr: [{ code: '218410', name: 'RFHIC' }],
        'power-grid': [{ code: '267260', name: 'HD현대일렉트릭' }],
        steel_chem: [{ code: '005490', name: 'POSCO홀딩스' }],
        wind_solar: [{ code: '009830', name: '한화솔루션' }],
      },
      krStockDb: {},
      rrgSectors: [],
      rotationItems: {},
      rotationDetail: null,
      sp500Weights: null,
    });
    expect(th.krThemes.every((t) => !/[a-z_]/.test(t.name))).toBe(true);
  });

  it('parses string EPS beat history in AI supply chain dashboard and skips partial alphabetical 13F shards', () => {
    const aiDash = buildAiSupplyChainDashboard({
      layerDefs: [
        { id: 'chips', order: 1, name: 'AI 칩', description: '가속기', symbols: ['NVDA', 'AVGO'] },
      ],
      rowBySymbol: new Map([
        ['NVDA', { symbol: 'NVDA', name: '엔비디아', market: 'US', sector: 'Technology', themes: [], price: 141.44, ret1d: 0.16, ret1w: 14.4, ret1m: 5.0, ret3m: -5, ret12m: 20, vs50: -17.9, vs200: -28.8, range52: 50, rsi: 41, mcap: 3.4e12, pe: 40, fpe: null, opMargin: 60, revGrowth: 50, fcfMargin: 45, factorScores: { momentum: 50, trend: 50, lowvol: 50, value: 50, quality: 90, size: 100 }, rankPercentile: 80, cautionFlags: [], asOf: asIsoDay('2026-12-21')! }],
        ['AVGO', { symbol: 'AVGO', name: '브로드컴', market: 'US', sector: 'Technology', themes: [], price: 399.79, ret1d: 2.4, ret1w: 15.1, ret1m: 15.5, ret3m: 10, ret12m: 40, vs50: 19.1, vs200: 8.5, range52: 80, rsi: 65, mcap: 1.8e12, pe: 55, fpe: null, opMargin: 40, revGrowth: 25, fcfMargin: 42, factorScores: { momentum: 80, trend: 80, lowvol: 50, value: 40, quality: 85, size: 99 }, rankPercentile: 90, cautionFlags: [], asOf: asIsoDay('2026-12-21')! }],
      ]),
      consensusEstimates: {
        rows: {
          NVDA: { hist: '2026-10:2.68:2.47;2026-07:2.22:2.09', fwd: { up4w: 10, down4w: 0 } },
          AVGO: { hist: '2026-10:1.86:1.72', fwd: { up4w: 6, down4w: 1 } },
        },
      },
    });
    expect(aiDash.layers[0]?.beatCount).toBe(2);
    expect(aiDash.layers[0]?.beatMeasured).toBe(2);
    expect(aiDash.layers[0]?.statusTag).toBe('confirmed');

    // Partial alphabetical 13F shard (fullRowCount > shard length) must not pollute top holdings.
    const tmpDir = mkdtempSync(join(tmpdir(), 'aio-13f-'));
    try {
      mkdirSync(join(tmpDir, 'public-data', 'masters'), { recursive: true });
      writeFileSync(
        join(tmpDir, 'public-data', 'masters', 'giant.json'),
        JSON.stringify({
          holdings: [
            { issuer: '22ND CENTURY GROUP INC', cusip: '90137F103', value: 2, shares: 1 },
            { issuer: 'AAR CORP', cusip: '000361105', value: 500, shares: 10 },
          ],
        }),
      );
      const bundle = buildLibraryBundle({
        repoRoot: tmpDir,
        asOf: asIsoDay('2026-12-21')!,
        principlesCatalog: null,
        lessonLibrary: null,
        atlasFoundations: null,
        atlasPlayers: null,
        relationshipGuides: null,
        rawGlossary: [],
        mastersIndex: { managers: [{ id: 'giant', displayName: 'Giant Asset Mgmt', profileType: 'LIVE_13F' }] },
        holdingsSummary: {
          managers: [{
            id: 'giant',
            cik: '0000000001',
            latestAvailablePeriod: '2026-09-30',
            verification: { parsedValueTotal: 1_000_000_000_000, reportedPositionCount: 5000, fullRowCount: 50000 },
          }],
          holdings: [
            { managerId: 'giant', key: 'NVDA', issuer: 'NVIDIA CORP', tickerExact: 'NVDA', value: 400_000_000_000, shares: 3_000_000, priorShares: 2_900_000, action: 'INCREASED' },
          ],
          managerShards: { giant: { url: './public-data/masters/giant.json' } },
        },
      });
      const shard = bundle.masterShards.get('giant');
      expect(shard?.holdings).toHaveLength(1);
      expect(shard?.holdings[0]?.symbol).toBe('NVDA');
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('classifies destructive framing of positive nouns as negative and hydrates ETF prices, FCF margin, Fwd P/E, KR pulse/flows, and scenario branches', () => {
    // Regression: WSJ consumer confidence headline must never score positive.
    expect(scoreHeadlineSentiment('시장 변동성이 미국 소비자 신뢰 회복을 무너뜨리고 있다').sign).toBe(-1);
    expect(scoreHeadlineSentiment('Volatility undermines consumer confidence recovery').sign).toBe(-1);
    expect(scoreHeadlineSentiment('코스피 2%대 강세, 외국인 순매수 전환').sign).toBe(1);

    // Screener hydration: ETF close via dollarVolume/lastVolume, FCF margin via SEC, Fwd P/E via consensus, true 52w high.
    const sc = buildScreenerSnapshots({
      snapshotId: 'snap-test',
      fallbackAsOf: asIsoDay('2026-12-22')!,
      screenerFile: {
        factorSessionDateByMarket: { US: '2026-12-22' },
        data: {
          IWM: {
            ret1d: -0.75,
            dollarVolume: 4181628807,
            lastVolume: 15745270,
            pctFrom52wHigh: -13,
            pctFrom52wLow: 11.3,
            heavyDownDays25: 5,
          },
          NVDA: {
            valuationPrice: 134.93,
            ret1d: -4.6,
            margin: 62.5,
            revGrowth: 93.3,
            pctFrom52wHigh: -44.6,
            pctFrom52wLow: 15,
          },
        },
      },
      registries: { screenerDb: [], krStockDb: {}, themeMap: [], krThemeMap: {}, koreanNames: {} },
      secFiscalHistoryData: { NVDA: '2026-01-25:215938:120067:157293:102718:6042:8468:24300' },
      consensusRows: { NVDA: { fwd: { eps: 14.39 } } },
    });
    const iwm = sc.core.rows.find((r) => r.symbol === 'IWM');
    const nvda = sc.core.rows.find((r) => r.symbol === 'NVDA');
    expect(iwm?.price).toBeCloseTo(265.58, 2);
    expect(iwm?.heavyDownDays25).toBe(5);
    expect(nvda?.fcfMargin).toBeCloseTo(44.8, 1);
    expect(nvda?.fpe).toBeCloseTo(9.38, 1);
    expect(nvda?.high52w).toBeCloseTo(243.56, 1);

    // Live session pulse computes honest 12/23 KR delta vs 12/22 close without mutating history.
    const hist = convertColumnarHistory({
      rows: [
        { date: '2026-12-21', spx: 7349.16, kospi: 5290.34, dgs10: 5.0 },
        { date: '2026-12-22', spx: 7318.07, kospi: 5173.41, dgs10: 5.02 },
      ],
    });
    const pulse = buildLiveSessionPulse(
      {
        generatedAt: '2026-12-23T06:21:15.186Z',
        source: 'Yahoo Finance',
        quotes: [
          { instrumentId: '^KS11', value: 5228.25, observedAt: '2026-12-22T23:50:00Z', quality: 'DELAYED', session: 'DELAYED_IN_SESSION' },
          { instrumentId: 'DX-Y.NYB', value: 105.4, observedAt: '2026-12-24T00:30:00Z', quality: 'DELAYED', session: 'DELAYED_IN_SESSION' },
        ],
      },
      hist,
    );
    expect(pulse?.quotes[0]?.asOf).toBe('2026-12-23');
    expect(pulse?.quotes[0]?.changePct).toBeCloseTo(1.06, 2);
    expect(pulse?.quotes[1]?.asOf).toBe('2026-12-23');

    // Positive rally headlines with 'despite'/'불구' must stay positive (not negated).
    expect(scoreHeadlineSentiment('Stocks rally to record gain despite inflation').sign).toBe(1);
    expect(scoreHeadlineSentiment('악재에도 불구하고 코스피 반등 강세').sign).toBe(1);

    // KR investor flows aggregation
    const flows = buildKrInvestorFlows({
      source: 'KRX',
      unit: '억원',
      markets: {
        kospi: {
          investors: {
            foreign: { series: [{ date: '2026-12-21', value: -4757 }, { date: '2026-12-22', value: -11368 }] },
            institution: { series: [{ date: '2026-12-21', value: 13015 }, { date: '2026-12-22', value: 59 }] },
            individual: { series: [{ date: '2026-12-21', value: -8689 }, { date: '2026-12-22', value: 10074 }] },
          },
        },
      },
    });
    expect(flows?.kospi?.foreign1d).toBe(-11368);
    expect(flows?.kospi?.foreign5d).toBe(-16125);

    // Enriched scenario snapshot builds upcoming event branches & plain-language likelihood (no % odds)
    const enriched = enrichScenarioSnapshot({
      base: {
        asOf: asIsoDay('2026-12-22')!,
        headline: '테스트',
        leadId: 'aibust',
        items: [
          { id: 'softland', title: '물가 둔화', met: 1, total: 4, known: 3, fit: '1/4', conditions: [] },
          { id: 'aibust', title: 'AI 투자 꺾임', met: 2, total: 4, known: 4, fit: '2/4', conditions: [] },
        ],
      },
      rawScenarioFile: { crossroads: { altId: 'softland' }, guide: { headline: '관망 우세', robust: 'wait', situation: [] } },
      calendarAhead: [
        { id: 'macro:us-pce:2026-12-23', date: asIsoDay('2026-12-23')!, market: 'US', kind: 'macro', title: '미국 PCE 물가 발표', importance: 'high', timeKst: '22:30 KST' },
      ],
      macroObj: { corePce: 3.3 },
      history: hist,
      session: asIsoDay('2026-12-22')!,
    });
    expect(enriched?.items[0]?.id).toBe('aibust');
    expect(enriched?.items[0]?.likelihoodWord).toBe('가장 유력 (중심)');
    expect(enriched?.items[0]?.likelihoodWord).not.toMatch(/%/);
    expect(enriched?.eventBranches?.[0]?.branches).toHaveLength(3);
  });
});

it('keeps flat FX ranges unscored and clips future long rates at the US session', () => {
  const session = asIsoDay('2026-12-24')!;
  const fx = buildGlobalFxBoard({
    session, v1Data: {}, v1MarketDay: null,
    history: { schemaVersion: 'v2.0', asOf: session, meta: {}, dates: [session], series: { dxy: [100] } },
    v1MacroHistory: { series: { usLongRate: { observations: [['2026-11-01', 4.97], ['2026-12-28', 5.8]] },
      jpLongRate: { observations: [['2026-11-01', 2.64]] } } },
  });
  expect(fx.currencies[0]?.range1yPct).toBeNull();
  expect(fx.usJpSpreadBp).toBe(233);
  expect(fx.summary).not.toMatch(/undefined|달러 독주/);
  expect(fx.summary).toContain('미국 2026-11 월평균, 일본 2026-11 월평균');
});

it('keeps year-end releases distinct from rate decisions, with sources and Korean publication times', () => {
  const events = buildCalendarAhead({ session: asIsoDay('2026-12-24')!, macroCalendar: null, earningsCalendar: null, scenarioState: null,
    marketDay: null, staticCalendarDir: '/absent', knownSymbols: new Set(), extendedSymbols: new Set(), macroObj: {} });
  const minutes = events.find(e => e.title.includes('FOMC 의사록'));
  expect(minutes?.date).toBe('2026-12-30');
  expect(events.filter(e => e.id.startsWith('release:'))).toHaveLength(17);
  expect(minutes?.timeKst).toBe('익일 04:00 KST');
  expect(minutes?.url).toContain('federalreserve.gov');
  expect(events.some(e => e.title.includes('산업활동동향') && e.date === '2026-12-30')).toBe(true);
  expect(events.some(e => e.title.includes('소비자물가') && e.date === '2026-12-31')).toBe(true);
  expect(events.some(e => e.kind === 'central_bank' && e.date === '2026-12-30')).toBe(false);
});

it('pairs long yields by month, independently of the latest daily quote', () => {
  const session = asIsoDay('2026-12-31')!;
  const fx = buildGlobalFxBoard({
    session, v1Data:{}, v1MarketDay:null,
    history:{schemaVersion:'v2.0',asOf:session,meta:{},dates:[session],series:{dgs10:[5.2]}},
    v1MacroHistory:{series:{
      usLongRate:{observations:[['2026-11-01',4.97]]},
      jpLongRate:{observations:[['2026-11-01',2.755]]},
      krLongRate:{observations:[['2026-10-01',3.902]]},
    }},
  });
  expect(fx.sovereignRates.find(x=>x.id==='us')?.valuePct).toBe(5.2);
  expect(fx.spreadMonth).toBe('2026-11-01');
  expect(fx.usJpSpreadBp).toBe(222);
  expect(fx.usKrSpreadBp).toBeNull();
});

it('pairs overnight rates only on a common observation day', () => {
  const dates = ['2026-12-15','2026-12-16','2026-12-17'].map(d=>asIsoDay(d)!);
  const merged = mergeMacroHistorySeries({schemaVersion:'v2.0',asOf:dates[2]!,dates,series:{},meta:{}},
    {series:{
      sofr:{observations:[['2026-12-15',4.2],['2026-12-17',4.12]]},
      iorb:{observations:[['2026-12-15',4.15],['2026-12-16',4.05],['2026-12-17',4.05]]}
    }});
  expect(merged.series.sofrIorb).toEqual([5,null,7]);
});

it('does not stretch labor windows across absent months', () => {
  const dates = Array.from({length:18},(_,i)=>asIsoDay(new Date(Date.UTC(2025,i,1)).toISOString().slice(0,10))!);
  const obs = dates.slice(0,16).map((date,i):[string,number]=>[date,i===15?6:i===14?4:i===12?12:3]);
  const merged = mergeMacroHistorySeries({schemaVersion:'v2.0',asOf:dates.at(-1)!,dates,series:{},meta:{}},
    {series:{unemployment:{observations:obs.filter((_,i)=>i!==13)},
      payrolls:{observations:[[dates[0]!,100],[dates[1]!,110],[dates[2]!,120],[dates[6]!,150]]}}});
  expect(merged.series.sahmGap?.[15]).toBe(2);
  expect(merged.series.payroll3m?.[6] ?? null).toBeNull();
});
