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
import { buildScreenerSnapshots } from './lib/screener-builder';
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
          date: '2026-12-19', // Saturday: SPX carried forward, breadth null
          spx: 7301.33,
          breadth50: null,
          fieldMeta: { spx: { huge: 'blob' } },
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
          breadth50: 43.2,
          fieldMeta: { spx: { huge: 'blob' } },
        },
      ],
    });

    expect(converted.dates).toEqual(['2026-12-17', '2026-12-18', '2026-12-19']);
    expect('fieldMeta' in converted.series).toBe(false);
    expect('emptySeries' in converted.series).toBe(false);
    expect(converted.series.breadth50).toEqual([36.4, 43.2, null]);

    // Raw final cell is null on Saturday, but latestValid returns Friday's real breadth!
    const breadth = latestValid(converted, 'breadth50');
    expect(breadth?.value).toBe(43.2);
    expect(breadth?.asOf).toBe('2026-12-18');

    const spxChange = pctChangeSessionsBack(converted, 'spx', 1, asIsoDay('2026-12-18'));
    expect(spxChange).not.toBeNull();
    expect(spxChange).toBeCloseTo(((7301.33 - 7196.6) / 7196.6) * 100, 3);
  });

  it('merges macro series onto history dates with honest carry-forward and bp units', () => {
    const base = convertColumnarHistory({
      rows: [
        { date: '2026-10-01', spx: 7000 },
        { date: '2026-11-01', spx: 7100 },
        { date: '2026-12-18', spx: 7301.33 },
      ],
    });
    const merged = mergeMacroHistorySeries(base, {
      series: {
        dgs10: { observations: [['2026-11-01', 4.9], ['2026-12-18', 4.98]] },
        hyOas: { observations: [['2026-12-17', 3.71]] },
        sofr: { observations: [['2026-12-17', 4.17]] },
        iorb: { observations: [['2026-12-17', 4.15]] },
      },
    });
    // Never backfills before the first observation.
    expect(merged.series.dgs10).toEqual([null, 4.9, 4.98]);
    expect(merged.series.hyOas).toEqual([null, null, 371]);
    expect(merged.meta.hyOas?.asOf).toBe('2026-12-17');
    expect(merged.meta.hyOas?.unit).toBe('bp');
    expect(merged.series.sofrIorb).toEqual([null, null, 2]);
  });
});

describe('buildScreenerSnapshots diff compatibility & range52 without price', () => {
  it('does not manufacture a previous session from returns and computes range52 algebraically', () => {
    const bundle = buildScreenerSnapshots({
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
