import { describe, expect, it } from 'vitest';
import {
  AiBudgetStatusSchema,
  ColumnarHistorySchema,
  DailyBriefSchema,
  LatestPointerSchema,
  LibrarySnapshotSchema,
  SNAPSHOT_SCHEMA_VERSION,
  ScreenDefinitionSchema,
  ScreenerFunnelSchema,
  ScreenerSnapshotSchema,
  SnapshotManifestSchema,
  StockDossierSchema,
  ThemesSnapshotSchema,
  UserVaultBackupV2Schema,
  asIsoDay,
  isIsoDay,
  isMissing,
  isOk,
  missing,
  ok,
  okNumber,
  parseFiniteNumber,
  requireSameAsOf,
  requireSameUnit,
  unwrapOrNull,
} from './index';

describe('observation primitives & Invariants 1-3', () => {
  it('validates real calendar dates and rejects impossible ones', () => {
    expect(isIsoDay('2024-02-29')).toBe(true); // leap year
    expect(isIsoDay('2025-02-29')).toBe(false);
    expect(isIsoDay('2026-02-30')).toBe(false);
    expect(isIsoDay('2026-13-01')).toBe(false);
    expect(isIsoDay('2026-12-18')).toBe(true);
    expect(asIsoDay('2026-12-18T21:00:00Z')).toBe('2026-12-18');
    expect(asIsoDay('2026-02-30')).toBeNull();
  });

  it('never coerces null, empty strings, booleans, or arrays to 0', () => {
    expect(parseFiniteNumber(null)).toBeNull();
    expect(parseFiniteNumber(undefined)).toBeNull();
    expect(parseFiniteNumber('')).toBeNull();
    expect(parseFiniteNumber('   ')).toBeNull();
    expect(parseFiniteNumber(false)).toBeNull();
    expect(parseFiniteNumber(true)).toBeNull();
    expect(parseFiniteNumber([])).toBeNull();
    expect(parseFiniteNumber(Number.NaN)).toBeNull();
    expect(parseFiniteNumber(Number.POSITIVE_INFINITY)).toBeNull();
    expect(parseFiniteNumber('0')).toBe(0);
    expect(parseFiniteNumber(0)).toBe(0);
    expect(parseFiniteNumber(' -42.5 ')).toBe(-42.5);
  });

  it('constructs fail-closed observations so missing never becomes 0', () => {
    const day = asIsoDay('2026-12-18');
    const miss = okNumber(null, { asOf: day, unit: 'usd' });
    expect(isMissing(miss)).toBe(true);
    expect(unwrapOrNull(miss)).toBeNull();

    const nanObs = okNumber(Number.NaN, { asOf: day, unit: 'pct' });
    expect(nanObs).toEqual({ kind: 'missing', reason: 'non_numeric' });

    const validObs = okNumber(12.5, { asOf: day, unit: 'pct', source: 'FRED' });
    expect(isOk(validObs)).toBe(true);
    expect(unwrapOrNull(validObs)).toBe(12.5);

    const noDate = okNumber(10, { asOf: null, unit: 'usd' });
    expect(noDate.kind).toBe('missing');
    if (noDate.kind === 'missing') expect(noDate.reason).toBe('calendar_unknown');
  });

  it('enforces session alignment (Invariant 2) and unit matching (Invariant 3)', () => {
    const d1 = asIsoDay('2026-12-17')!;
    const d2 = asIsoDay('2026-12-18')!;
    const a = ok(100, { asOf: d1, unit: 'bp' });
    const b = ok(110, { asOf: d2, unit: 'bp' });
    const c = ok(1.1, { asOf: d1, unit: 'pp' });
    const d = ok(120, { asOf: d1, unit: 'bp' });

    expect(requireSameAsOf(a, b).ok).toBe(false);
    expect(requireSameAsOf(a, d).ok).toBe(true);
    expect(requireSameAsOf(missing('unavailable'), d).ok).toBe(false);

    expect(requireSameUnit(a, c).ok).toBe(false);
    expect(requireSameUnit(a, d).ok).toBe(true);
  });
});

describe('snapshot & domain Zod schemas', () => {
  it('validates LatestPointer and SnapshotManifest schemas', () => {
    const sha = 'a'.repeat(64);
    expect(
      LatestPointerSchema.parse({
        schemaVersion: SNAPSHOT_SCHEMA_VERSION,
        snapshotId: 'snap-2026-12-18-abc',
        publishedAt: '2026-12-18T22:00:00Z',
        usSession: '2026-12-18',
        krSession: '2026-12-18',
        manifestPath: 'snapshots/2026-12-18/abc/manifest.json',
      }).snapshotId,
    ).toBe('snap-2026-12-18-abc');

    expect(
      SnapshotManifestSchema.safeParse({
        schemaVersion: SNAPSHOT_SCHEMA_VERSION,
        snapshotId: 'snap-1',
        publishedAt: '2026-12-18T22:00:00Z',
        usSession: '2026-12-18',
        krSession: null,
        files: {
          history: { path: 'history.json.gz', sha256: 'bad-sha', bytes: 100, required: true },
        },
      }).success,
    ).toBe(false);

    expect(
      SnapshotManifestSchema.safeParse({
        schemaVersion: SNAPSHOT_SCHEMA_VERSION,
        snapshotId: 'snap-1',
        publishedAt: '2026-12-18T22:00:00Z',
        usSession: '2026-12-18',
        krSession: null,
        files: {
          history: { path: 'history.json.gz', sha256: sha, bytes: 90000, required: true },
        },
      }).success,
    ).toBe(true);
  });

  it('enforces columnar history length, ascending dates, and meta completeness', () => {
    const valid = ColumnarHistorySchema.safeParse({
      schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      asOf: '2026-12-18',
      dates: ['2026-12-17', '2026-12-18'],
      series: { spx: [7250.1, 7301.33] },
      meta: {
        spx: { unit: 'index', label: 'S&P 500', source: 'Yahoo', frequency: 'daily', market: 'US' },
      },
    });
    expect(valid.success).toBe(true);

    const mismatchedLen = ColumnarHistorySchema.safeParse({
      schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      asOf: '2026-12-18',
      dates: ['2026-12-17', '2026-12-18'],
      series: { spx: [7250.1] },
      meta: {
        spx: { unit: 'index', label: 'S&P 500', source: 'Yahoo', frequency: 'daily' },
      },
    });
    expect(mismatchedLen.success).toBe(false);

    const missingMeta = ColumnarHistorySchema.safeParse({
      schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      asOf: '2026-12-18',
      dates: ['2026-12-17', '2026-12-18'],
      series: { spx: [7250.1, 7301.33] },
      meta: {},
    });
    expect(missingMeta.success).toBe(false);

    const unsortedDates = ColumnarHistorySchema.safeParse({
      schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      asOf: '2026-12-18',
      dates: ['2026-12-18', '2026-12-17'],
      series: { spx: [7301.33, 7250.1] },
      meta: {
        spx: { unit: 'index', label: 'S&P 500', source: 'Yahoo', frequency: 'daily' },
      },
    });
    expect(unsortedDates.success).toBe(false);
  });

  it('enforces single screener funnel arithmetic invariant', () => {
    expect(
      ScreenerFunnelSchema.safeParse({
        totalUniverse: 100,
        evaluable: 80,
        passed: 30,
        rejected: 50,
        unknown: 20,
        ranked: 28,
      }).success,
    ).toBe(true);

    expect(
      ScreenerFunnelSchema.safeParse({
        totalUniverse: 100,
        evaluable: 80,
        passed: 30,
        rejected: 50,
        unknown: 10, // mismatch: 30+50+10 = 90 !== 100
        ranked: 28,
      }).success,
    ).toBe(false);
  });

  it('enforces R681 AI budget status never blocks requests', () => {
    expect(
      AiBudgetStatusSchema.safeParse({
        monthUtc: '2026-12',
        spentUsd: 22.5,
        limitUsd: 20,
        remainingUsd: -2.5,
        warningLevel: 'warn_100',
        blocked: false,
      }).success,
    ).toBe(true);

    expect(
      AiBudgetStatusSchema.safeParse({
        monthUtc: '2026-12',
        spentUsd: 22.5,
        limitUsd: 20,
        remainingUsd: -2.5,
        warningLevel: 'warn_100',
        blocked: true,
      }).success,
    ).toBe(false);
  });

  it('parses recursive screen definitions and core snapshot envelopes', () => {
    const def = ScreenDefinitionSchema.parse({
      screenId: 'quality-trend',
      version: 1,
      name: '퀄리티 추세',
      nullPolicy: 'unknown',
      filtersAST: {
        type: 'and',
        children: [
          { type: 'range', field: 'vs50', min: 0 },
          { type: 'not', child: { type: 'enum', field: 'sector', values: ['Energy'] } },
        ],
      },
      ranking: { field: 'rankPercentile', direction: 'desc' },
    });
    expect(def.filtersAST.type).toBe('and');

    expect(
      DailyBriefSchema.safeParse({
        schemaVersion: SNAPSHOT_SCHEMA_VERSION,
        snapshotId: 'snap-1',
        session: '2026-12-18',
        generatedAt: '2026-12-18T22:00:00Z',
        freshness: 'fresh',
        marketRegime: {
          verdict: '우호',
          counts: { favorable: 4, neutral: 2, burden: 0, unknown: 0 },
          axes: [],
          asOf: '2026-12-18',
          sufficient: true,
        },
        indexCards: [],
        topCatalysts: [],
        calendarAhead: [],
        batchAiSynthesis: {
          status: 'unavailable',
          generatedAt: null,
          model: null,
          headline: null,
          whySummary: null,
          regimeNarrative: null,
          citedFactIds: [],
          rejectedReasons: [],
        },
        facts: [],
      }).success,
    ).toBe(true);

    expect(
      ScreenerSnapshotSchema.safeParse({
        schemaVersion: SNAPSHOT_SCHEMA_VERSION,
        snapshotId: 'snap-1',
        market: 'US',
        asOf: '2026-12-18',
        previousAsOf: '2026-12-17',
        modelVersion: 'factor-ranks.v11-ts',
        freshness: 'fresh',
        funnel: { totalUniverse: 0, evaluable: 0, passed: 0, rejected: 0, unknown: 0, ranked: 0 },
        rows: [],
      }).success,
    ).toBe(true);

    expect(
      StockDossierSchema.safeParse({
        schemaVersion: SNAPSHOT_SCHEMA_VERSION,
        symbol: 'NVDA',
        name: 'NVIDIA',
        market: 'US',
        asOf: '2026-12-18',
        profile: { sector: 'Technology', industry: 'Semiconductors', exchange: 'NASDAQ', summary: 'GPU leader', financialKind: 'operating' },
        valueChain: { layer: 'Compute', upstream: ['TSM'], downstream: ['MSFT'], peers: ['AMD'] },
        catalysts: [],
        thesisAngles: { bull: [], bear: [], issues: [] },
        financials: { currency: 'USD', reportingBasis: 'US-GAAP', ttm: null, annual: [], quarterly: [], scaleVerified: true, anomalies: [] },
        reverseDcfInputs: { state: 'missing', fcf: null, marketValue: null, shares: null, sharesBasis: null, price: null, priceDate: null, periodEnd: null, revenueCagr: null },
        dupont: { state: 'missing', periodEnd: null, basis: null, netMargin: null, assetTurnover: null, equityMultiplier: null, roe: null, driver: null },
        filings: [],
        recentBars: [],
      }).success,
    ).toBe(true);

    expect(
      ThemesSnapshotSchema.safeParse({
        schemaVersion: SNAPSHOT_SCHEMA_VERSION,
        snapshotId: 'snap-1',
        asOf: '2026-12-18',
        usThemes: [],
        krThemes: [],
        sectors: [],
        aiSupplyChain: [],
      }).success,
    ).toBe(true);

    expect(
      LibrarySnapshotSchema.safeParse({
        schemaVersion: SNAPSHOT_SCHEMA_VERSION,
        asOf: '2026-12-18',
        principles: [],
        atlas: { nodes: [], edges: [] },
        masters: [],
        glossary: [],
      }).success,
    ).toBe(true);

    expect(
      UserVaultBackupV2Schema.safeParse({
        schemaVersion: 'aio-vault.v2',
        exportedAt: '2026-12-18T22:00:00Z',
        trades: [],
        cashBalances: [],
        fxLegs: [],
        thesisNotes: [],
        watchlists: [],
        savedScreens: [],
        rules: { maxPositionPct: 25, minCashPct: null, stopLossPct: null, maxPositions: null },
      }).success,
    ).toBe(true);
  });
});
