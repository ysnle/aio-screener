import { isFiniteNumber, type FactorScores, type MarketCode } from '@aio/contracts';
import { THRESHOLDS } from '../rules/thresholds';

export const FACTOR_RANKS_MODEL_VERSION = 'factor-ranks.v11-ts' as const;

export type FactorKey = 'momentum' | 'trend' | 'lowvol' | 'size' | 'value' | 'quality' | 'kalman';
export type MomentumDefinition = 'twelve-minus-one' | 'six-minus-one' | 'blend-1-3-6';
export type ValueDefinition = 'positive-multiples' | 'signed-yields';
export type QualityDefinition = 'profitability' | 'roe-margin-growth';

export interface FactorInputRow {
  readonly symbol: string;
  readonly market: MarketCode;
  readonly sector: string | null;
  readonly ret1m: number | null;
  readonly ret3m: number | null;
  readonly ret6m: number | null;
  readonly ret12m: number | null;
  readonly vs50: number | null;
  readonly vs200: number | null;
  readonly volatility: number | null;
  readonly adrPct?: number | null;
  readonly ret5d?: number | null;
  readonly rsi?: number | null;
  readonly mcap: number | null;
  readonly pe: number | null;
  readonly pb: number | null;
  readonly roe: number | null;
  readonly netMargin: number | null;
  readonly revGrowth: number | null;
  readonly kalmanVel?: number | null;
  readonly peOneOff?: boolean;
  readonly peLoss?: boolean;
  readonly pbDeficit?: boolean;
  readonly earningsYieldTtm?: number | null;
  readonly bookYield?: number | null;
  readonly adjustedCloseStatus?: 'complete' | 'partial' | 'raw';
  readonly fundamentalFresh?: boolean;
  readonly priceFresh?: boolean;
  readonly mcapFresh?: boolean;
  readonly universeTier?: 'core' | 'extended';
}

export interface RankedFactorRow {
  readonly symbol: string;
  readonly market: MarketCode;
  readonly factorScores: FactorScores;
  readonly compositeZ: number | null;
  readonly rankPercentile: number | null;
  readonly quantBand: '상위 20%' | '상위 40%' | '중간 20%' | '하위 40%' | null;
  readonly weightCoverage: number;
  readonly missingFactors: readonly FactorKey[];
  readonly rankingEligibility: 'eligible' | 'insufficient_row_coverage' | 'excluded_raw_basis' | 'fewer_than_min_peers';
  readonly cautionFlags: readonly string[];
}

export interface FactorRankResult {
  readonly modelVersion: typeof FACTOR_RANKS_MODEL_VERSION;
  readonly market: MarketCode;
  readonly activeFactors: readonly FactorKey[];
  readonly appliedWeights: Readonly<Record<FactorKey, number>>;
  readonly factorCoveragePct: Readonly<Record<FactorKey, number>>;
  readonly rankedCount: number;
  readonly rows: readonly RankedFactorRow[];
}

function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? null;
  const left = sorted[mid - 1];
  const right = sorted[mid];
  return left !== undefined && right !== undefined ? (left + right) / 2 : null;
}

interface DistStats {
  readonly mu: number;
  readonly sd: number;
}

function sampleStats(values: readonly number[]): DistStats {
  if (values.length === 0) return { mu: 0, sd: 0 };
  const mu = mean(values);
  if (values.length === 1) return { mu, sd: 0 };
  let sumSq = 0;
  for (const v of values) sumSq += (v - mu) * (v - mu);
  const sd = Math.sqrt(sumSq / (values.length - 1));
  return { mu, sd: Number.isFinite(sd) && sd > 0 ? sd : 0 };
}

function guardedStats(values: readonly number[]): DistStats {
  const S = THRESHOLDS.screener;
  if (values.length < S.minRobustObservations) return sampleStats(values);
  const center = median(values);
  if (center === null) return sampleStats(values);
  const absDevs = values.map((v) => Math.abs(v - center));
  const mad = median(absDevs);
  const robustScale = mad !== null ? mad * 1.4826 : 0;
  if (!(robustScale > 1e-12)) return sampleStats(values);

  const hasOutlier = values.some((v) => Math.abs((v - center) / robustScale) > S.robustZThreshold);
  if (!hasOutlier) return sampleStats(values);

  const lower = center - S.robustClipZ * robustScale;
  const upper = center + S.robustClipZ * robustScale;
  const clipped = values.map((v) => Math.max(lower, Math.min(upper, v)));
  return sampleStats(clipped);
}

function winsorizedZ(value: number | null, stats: DistStats): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  if (!(stats.sd > 0)) return 0;
  const z = (value - stats.mu) / stats.sd;
  if (!Number.isFinite(z)) return null;
  return Math.max(-3, Math.min(3, z));
}

function zToScore(z: number): number {
  return Math.max(0, Math.min(100, Math.round(50 + z * 16.67)));
}

function rawMomentum(row: FactorInputRow, def: MomentumDefinition): number | null {
  if (row.priceFresh === false) return null;
  if (def === 'twelve-minus-one') {
    if (isFiniteNumber(row.ret12m) && isFiniteNumber(row.ret1m) && row.ret1m > -100) {
      return (((1 + row.ret12m / 100) / (1 + row.ret1m / 100)) - 1) * 100;
    }
    return null;
  }
  if (def === 'six-minus-one') {
    if (isFiniteNumber(row.ret6m) && isFiniteNumber(row.ret1m) && row.ret1m > -100) {
      return (((1 + row.ret6m / 100) / (1 + row.ret1m / 100)) - 1) * 100;
    }
    return null;
  }
  const parts: Array<{ v: number; w: number }> = [];
  if (isFiniteNumber(row.ret1m)) parts.push({ v: row.ret1m, w: 0.4 });
  if (isFiniteNumber(row.ret3m)) parts.push({ v: row.ret3m, w: 0.4 });
  if (isFiniteNumber(row.ret6m)) parts.push({ v: row.ret6m, w: 0.2 });
  const denom = parts.reduce((s, p) => s + p.w, 0);
  return denom > 0 ? parts.reduce((s, p) => s + p.v * p.w, 0) / denom : null;
}

function rawTrend(row: FactorInputRow): number | null {
  if (row.priceFresh === false) return null;
  const parts: Array<{ v: number; w: number }> = [];
  if (isFiniteNumber(row.vs50)) parts.push({ v: row.vs50, w: 0.6 });
  if (isFiniteNumber(row.vs200)) parts.push({ v: row.vs200, w: 0.4 });
  const denom = parts.reduce((s, p) => s + p.w, 0);
  return denom > 0 ? parts.reduce((s, p) => s + p.v * p.w, 0) / denom : null;
}

function rawLowVol(row: FactorInputRow): number | null {
  if (row.priceFresh === false) return null;
  return isFiniteNumber(row.volatility) && row.volatility >= 0 ? -row.volatility : null;
}

function rawSize(row: FactorInputRow): number | null {
  if (row.mcapFresh === false) return null;
  return isFiniteNumber(row.mcap) && row.mcap > 0 ? -Math.log(row.mcap) : null;
}

function rawValue(row: FactorInputRow, def: ValueDefinition): number | null {
  if (row.fundamentalFresh === false) return null;
  if (def === 'signed-yields') {
    const parts: number[] = [];
    if (isFiniteNumber(row.earningsYieldTtm)) {
      parts.push(Math.max(-0.2, Math.min(0.2, row.earningsYieldTtm)) / 0.2);
    }
    if (isFiniteNumber(row.bookYield)) {
      parts.push(Math.max(-1, Math.min(2, row.bookYield)) / 2);
    }
    return parts.length > 0 ? mean(parts) : null;
  }
  const parts: number[] = [];
  if (!row.peOneOff && isFiniteNumber(row.pe) && row.pe > 0) {
    parts.push(Math.min(0.2, 1 / row.pe) / 0.2);
  } else if (
    (isFiniteNumber(row.pe) && row.pe <= 0) ||
    (row.pe === null && (row.peLoss === true || (isFiniteNumber(row.netMargin) && row.netMargin < 0)))
  ) {
    parts.push(0);
  }
  if (isFiniteNumber(row.pb) && row.pb > 0) {
    parts.push(Math.min(2.0, 1 / row.pb) / 2.0);
  } else if ((isFiniteNumber(row.pb) && row.pb <= 0) || (row.pb === null && row.pbDeficit === true)) {
    parts.push(0);
  }
  return parts.length > 0 ? mean(parts) : null;
}

function rawQuality(row: FactorInputRow, def: QualityDefinition): number | null {
  if (row.fundamentalFresh === false) return null;
  const parts: number[] = [];
  if (isFiniteNumber(row.roe)) parts.push(Math.max(-30, Math.min(60, row.roe)) / 60);
  if (isFiniteNumber(row.netMargin)) parts.push(Math.max(-20, Math.min(40, row.netMargin)) / 40);
  if (def === 'roe-margin-growth' && isFiniteNumber(row.revGrowth)) {
    parts.push(Math.max(-30, Math.min(60, row.revGrowth)) / 60);
  }
  return parts.length > 0 ? mean(parts) : null;
}

function rawKalman(row: FactorInputRow): number | null {
  if (row.priceFresh === false) return null;
  return isFiniteNumber(row.kalmanVel) ? row.kalmanVel : null;
}

function buildCautionFlags(
  row: FactorInputRow,
  eligibility: RankedFactorRow['rankingEligibility'],
  missingFactors: readonly FactorKey[],
): string[] {
  const flags: string[] = [];
  const T = THRESHOLDS.technical;
  if (row.peOneOff) flags.push('pe_one_off');
  if (row.peLoss || (isFiniteNumber(row.pe) && row.pe <= 0) || (isFiniteNumber(row.netMargin) && row.netMargin < 0)) {
    flags.push('pe_loss');
  }
  if (row.pbDeficit || (isFiniteNumber(row.pb) && row.pb <= 0)) flags.push('pb_deficit');
  if (isFiniteNumber(row.rsi) && row.rsi >= T.rsi.overbought) flags.push('rsi_overbought');
  if (isFiniteNumber(row.rsi) && row.rsi <= T.rsi.oversold) flags.push('rsi_oversold');
  if (isFiniteNumber(row.vs50) && isFiniteNumber(row.adrPct) && row.adrPct > 0) {
    if (row.vs50 / row.adrPct >= T.extension.extended) flags.push('extended_from_50d');
  }
  if (isFiniteNumber(row.ret5d) && isFiniteNumber(row.adrPct) && row.adrPct > 0) {
    if (row.ret5d < -T.recentDropAdr * row.adrPct) flags.push('recent_drop');
  }
  if (
    row.fundamentalFresh === false ||
    (row.pe === null && row.pb === null && row.roe === null && !row.peLoss && !row.pbDeficit && !isFiniteNumber(row.netMargin))
  ) {
    flags.push('missing_fundamentals');
  }
  if (eligibility === 'insufficient_row_coverage' || missingFactors.length > 0) {
    flags.push('low_factor_coverage');
  }
  if (eligibility === 'excluded_raw_basis') {
    flags.push('unadjusted_price_basis');
  }
  return flags;
}

const ALL_FACTORS: readonly FactorKey[] = ['momentum', 'trend', 'lowvol', 'size', 'value', 'quality', 'kalman'];

export interface ComputeFactorRanksOptions {
  readonly market: MarketCode;
  readonly weights?: Partial<Record<FactorKey, number>>;
  readonly momentumDefinition?: MomentumDefinition;
  readonly valueDefinition?: ValueDefinition;
  readonly qualityDefinition?: QualityDefinition;
}

/**
 * Pure market-scoped cross-sectional factor ranking engine.
 * Preserves AIO v1 mathematical guarantees:
 * - Market scoping: US and KR equities are never ranked in one cohort.
 * - Raw/partial adjusted-close rows are excluded from comparison.
 * - Cross-sectional factor activation requires >= 80% valid inputs (judged on core tier when extended rows exist).
 * - Sector-relative z-scores with shrinkage toward universe stats below 6 sector peers.
 * - MAD-triggered winsorization prevents single bad prints from skewing peers.
 * - Row-level evidence floor: >= 80% of active composite weight required; otherwise rank is null (fail-closed).
 * - Tie-aware midrank percentile: round(((start + end - 1) / 2 / (n - 1)) * 100) for n >= 5.
 */
export function computeFactorRanks(
  inputRows: readonly FactorInputRow[],
  options: ComputeFactorRanksOptions,
): FactorRankResult {
  const S = THRESHOLDS.screener;
  const momDef = options.momentumDefinition ?? 'twelve-minus-one';
  const valDef = options.valueDefinition ?? 'positive-multiples';
  const qualDef = options.qualityDefinition ?? 'profitability';

  // Filter strictly to requested market and deduplicate by uppercase symbol.
  const seen = new Set<string>();
  const excluded: FactorInputRow[] = [];
  const eligible: FactorInputRow[] = [];

  for (const row of inputRows) {
    if (row.market !== options.market) continue;
    const sym = row.symbol.trim().toUpperCase();
    if (!sym || seen.has(sym)) continue;
    seen.add(sym);
    if (row.adjustedCloseStatus !== undefined && row.adjustedCloseStatus !== 'complete') {
      excluded.push({ ...row, symbol: sym });
      continue;
    }
    eligible.push({ ...row, symbol: sym });
  }

  const zeroCoverage: Record<FactorKey, number> = {
    momentum: 0,
    trend: 0,
    lowvol: 0,
    size: 0,
    value: 0,
    quality: 0,
    kalman: 0,
  };
  const zeroWeights: Record<FactorKey, number> = {
    momentum: 0,
    trend: 0,
    lowvol: 0,
    size: 0,
    value: 0,
    quality: 0,
    kalman: 0,
  };

  if (eligible.length < S.minRankedRows) {
    const rows: RankedFactorRow[] = [
      ...eligible.map((row) => ({
        symbol: row.symbol,
        market: row.market,
        factorScores: { momentum: null, trend: null, lowvol: null, value: null, quality: null, size: null, kalman: null },
        compositeZ: null,
        rankPercentile: null,
        quantBand: null,
        weightCoverage: 0,
        missingFactors: ALL_FACTORS,
        rankingEligibility: 'fewer_than_min_peers' as const,
        cautionFlags: buildCautionFlags(row, 'fewer_than_min_peers', ALL_FACTORS),
      })),
      ...excluded.map((row) => ({
        symbol: row.symbol,
        market: row.market,
        factorScores: { momentum: null, trend: null, lowvol: null, value: null, quality: null, size: null, kalman: null },
        compositeZ: null,
        rankPercentile: null,
        quantBand: null,
        weightCoverage: 0,
        missingFactors: ALL_FACTORS,
        rankingEligibility: 'excluded_raw_basis' as const,
        cautionFlags: buildCautionFlags(row, 'excluded_raw_basis', ALL_FACTORS),
      })),
    ];
    return {
      modelVersion: FACTOR_RANKS_MODEL_VERSION,
      market: options.market,
      activeFactors: [],
      appliedWeights: zeroWeights,
      factorCoveragePct: zeroCoverage,
      rankedCount: 0,
      rows,
    };
  }

  const rawByRow = eligible.map((row, idx) => ({
    idx,
    row,
    sectorKey: row.sector?.trim() || null,
    raw: {
      momentum: rawMomentum(row, momDef),
      trend: rawTrend(row),
      lowvol: rawLowVol(row),
      size: rawSize(row),
      value: rawValue(row, valDef),
      quality: rawQuality(row, qualDef),
      kalman: rawKalman(row),
    } satisfies Record<FactorKey, number | null>,
  }));

  // Coverage judged on core tier when both core and extended rows exist.
  const coreOnly = rawByRow.filter((item) => item.row.universeTier !== 'extended');
  const coveragePool =
    coreOnly.length >= S.minRankedRows && coreOnly.length < rawByRow.length ? coreOnly : rawByRow;

  const baseWeights: Record<FactorKey, number> = {
    momentum: options.weights?.momentum ?? S.defaultWeights.momentum,
    trend: options.weights?.trend ?? S.defaultWeights.trend,
    lowvol: options.weights?.lowvol ?? S.defaultWeights.lowvol,
    size: options.weights?.size ?? S.defaultWeights.size,
    value: options.weights?.value ?? S.defaultWeights.value,
    quality: options.weights?.quality ?? S.defaultWeights.quality,
    kalman: options.weights?.kalman ?? S.defaultWeights.kalman,
  };

  const coveragePct = { ...zeroCoverage };
  const activeFactors: FactorKey[] = [];
  for (const key of ALL_FACTORS) {
    const validCount = coveragePool.filter((item) => item.raw[key] !== null).length;
    const cov = validCount / coveragePool.length;
    coveragePct[key] = Math.round(cov * 1000) / 10;
    if (cov >= S.minCrossSectionCoverage && baseWeights[key] > 0) {
      activeFactors.push(key);
    }
  }

  const appliedWeights = { ...zeroWeights };
  const activeWeightSum = activeFactors.reduce((sum, key) => sum + Math.max(0, baseWeights[key]), 0);
  if (activeWeightSum > 0) {
    for (const key of activeFactors) {
      appliedWeights[key] = Math.max(0, baseWeights[key]) / activeWeightSum;
    }
  }

  // Group by sector for sector-relative z-score normalization with universe shrinkage.
  const bySector = new Map<string | null, typeof rawByRow>();
  for (const item of rawByRow) {
    const group = bySector.get(item.sectorKey) ?? [];
    group.push(item);
    bySector.set(item.sectorKey, group);
  }

  const zByRow: Array<Record<FactorKey, number | null>> = rawByRow.map(() => ({
    momentum: null,
    trend: null,
    lowvol: null,
    size: null,
    value: null,
    quality: null,
    kalman: null,
  }));

  for (const key of activeFactors) {
    const allVals: number[] = [];
    for (const item of rawByRow) {
      const v = item.raw[key];
      if (v !== null) allVals.push(v);
    }
    const universeStats = guardedStats(allVals);

    for (const [sectorKey, group] of bySector.entries()) {
      const groupVals: number[] = [];
      for (const item of group) {
        const v = item.raw[key];
        if (v !== null) groupVals.push(v);
      }
      let stats = universeStats;
      if (sectorKey !== null) {
        if (groupVals.length >= S.minSectorObservations) {
          const secStats = guardedStats(groupVals);
          stats = secStats.sd > 0 ? secStats : { mu: secStats.mu, sd: universeStats.sd };
        } else if (groupVals.length >= 2) {
          const secStats = guardedStats(groupVals);
          const blend = groupVals.length / S.minSectorObservations;
          stats = {
            mu: blend * secStats.mu + (1 - blend) * universeStats.mu,
            sd: secStats.sd > 0 ? blend * secStats.sd + (1 - blend) * universeStats.sd : universeStats.sd,
          };
        }
      }
      for (const item of group) {
        const target = zByRow[item.idx];
        if (target) target[key] = winsorizedZ(item.raw[key], stats);
      }
    }
  }

  // Compute composite z-score enforcing 80% row-level weight coverage floor.
  interface WorkingRank {
    readonly row: FactorInputRow;
    readonly factorScores: FactorScores;
    readonly missingFactors: readonly FactorKey[];
    readonly weightCoverage: number;
    readonly compositeZ: number | null;
    rankPercentile: number | null;
    quantBand: RankedFactorRow['quantBand'];
  }

  const working: WorkingRank[] = rawByRow.map((item, idx) => {
    const zRow = zByRow[idx];
    let weightedSum = 0;
    let observedWeight = 0;
    const missingFactors: FactorKey[] = [];
    const scores: Record<FactorKey, number | null> = {
      momentum: null,
      trend: null,
      lowvol: null,
      size: null,
      value: null,
      quality: null,
      kalman: null,
    };

    for (const key of ALL_FACTORS) {
      const z = zRow ? zRow[key] : null;
      if (z !== null && activeFactors.includes(key)) {
        scores[key] = zToScore(z);
        weightedSum += z * appliedWeights[key];
        observedWeight += appliedWeights[key];
      } else if (activeFactors.includes(key)) {
        missingFactors.push(key);
      }
    }

    const compositeZ =
      activeFactors.length > 0 && observedWeight + Number.EPSILON >= S.minRowWeightCoverage
        ? weightedSum / observedWeight
        : null;

    return {
      row: item.row,
      factorScores: {
        momentum: scores.momentum,
        trend: scores.trend,
        lowvol: scores.lowvol,
        value: scores.value,
        quality: scores.quality,
        size: scores.size,
        kalman: scores.kalman,
      },
      missingFactors,
      weightCoverage: Math.round(observedWeight * 1000) / 1000,
      compositeZ,
      rankPercentile: null,
      quantBand: null,
    };
  });

  // Tie-aware midrank percentile across eligible rows with compositeZ.
  const rankable = working
    .filter((w): w is WorkingRank & { compositeZ: number } => w.compositeZ !== null)
    .sort((a, b) => a.compositeZ - b.compositeZ);

  const n = rankable.length;
  for (let start = 0; start < n; ) {
    let end = start + 1;
    const startItem = rankable[start];
    if (!startItem) break;
    while (end < n && rankable[end]?.compositeZ === startItem.compositeZ) end += 1;
    const rank = n >= S.minRankedRows ? Math.round((((start + end - 1) / 2) / (n - 1)) * 100) : null;
    if (rank !== null) {
      const band: RankedFactorRow['quantBand'] =
        rank >= 80 ? '상위 20%' : rank >= 60 ? '상위 40%' : rank >= 40 ? '중간 20%' : '하위 40%';
      for (let i = start; i < end; i += 1) {
        const entry = rankable[i];
        if (entry) {
          entry.rankPercentile = rank;
          entry.quantBand = band;
        }
      }
    }
    start = end;
  }

  const outputRows: RankedFactorRow[] = [
    ...working.map((w) => {
      const elig: RankedFactorRow['rankingEligibility'] =
        w.compositeZ === null
          ? 'insufficient_row_coverage'
          : n < S.minRankedRows
            ? 'fewer_than_min_peers'
            : 'eligible';
      return {
        symbol: w.row.symbol,
        market: w.row.market,
        factorScores: w.factorScores,
        compositeZ: w.compositeZ,
        rankPercentile: w.rankPercentile,
        quantBand: w.quantBand,
        weightCoverage: w.weightCoverage,
        missingFactors: w.missingFactors,
        rankingEligibility: elig,
        cautionFlags: buildCautionFlags(w.row, elig, w.missingFactors),
      };
    }),
    ...excluded.map((row) => ({
      symbol: row.symbol,
      market: row.market,
      factorScores: { momentum: null, trend: null, lowvol: null, value: null, quality: null, size: null, kalman: null },
      compositeZ: null,
      rankPercentile: null,
      quantBand: null,
      weightCoverage: 0,
      missingFactors: ALL_FACTORS,
      rankingEligibility: 'excluded_raw_basis' as const,
      cautionFlags: buildCautionFlags(row, 'excluded_raw_basis', ALL_FACTORS),
    })),
  ];

  return {
    modelVersion: FACTOR_RANKS_MODEL_VERSION,
    market: options.market,
    activeFactors,
    appliedWeights,
    factorCoveragePct: coveragePct,
    rankedCount: n >= S.minRankedRows ? n : 0,
    rows: outputRows,
  };
}
