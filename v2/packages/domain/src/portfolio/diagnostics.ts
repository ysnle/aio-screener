import type { CashBalance, CurrencyCode, FxLeg, MarketCode, ScreenerStockRow } from '@aio/contracts';
import { resolveFxRate } from './ledger';
import type { valuePortfolio } from './valuation';

type PortfolioValuation = ReturnType<typeof valuePortfolio>;

export type PortfolioFactorKey = 'momentum' | 'trend' | 'lowvol' | 'value' | 'quality';

export interface FactorExposureItem {
  readonly key: PortfolioFactorKey;
  readonly label: string;
  readonly score: number | null;
  readonly coveredWeightPct: number;
}

export interface ThemeExposureItem {
  readonly theme: string;
  readonly weightPct: number;
  readonly symbols: readonly string[];
}

export interface CurrencyExposureItem {
  readonly currency: CurrencyCode;
  readonly weightPct: number;
  readonly equityPartPct: number;
  readonly cashPartPct: number;
}

export interface PortfolioStressRow {
  readonly id: string;
  readonly label: string;
  readonly kind: 'equity' | 'fx';
  readonly shockText: string;
  readonly impactPct: number;
  readonly impactBaseAmount: number | null;
  readonly note: string;
}

export interface PortfolioXRay {
  readonly basis: 'confirmed' | 'reference';
  readonly evaluatedHoldings: number;
  readonly totalHoldings: number;
  readonly factors: readonly FactorExposureItem[];
  readonly validFactorCount: number;
  readonly tiltSummary: string | null;
  readonly themes: readonly ThemeExposureItem[];
  readonly currencies: readonly CurrencyExposureItem[];
  readonly foreignCurrencies: readonly CurrencyCode[];
  readonly weightedVolPct: number | null;
  readonly benchmarkVolPct: number | null;
  /** Uncapped observed ratio of portfolio volatility to market-matched median volatility. */
  readonly rawVolRatio: number | null;
  /** Clamped multiplier [0.5, 2.2] applied to mechanical equity shock scenarios. */
  readonly stressVolMultiplier: number;
  readonly volRatioCapped: boolean;
  readonly volCoveredCount: number;
  readonly actualCashWeightPct: number;
  readonly fxEquityWeightPct: number;
  readonly fxCashWeightPct: number;
  readonly totalEquityBase: number | null;
  readonly displayCurrency: CurrencyCode;
}

const FACTOR_META: readonly { readonly key: PortfolioFactorKey; readonly label: string }[] = [
  { key: 'momentum', label: '모멘텀' },
  { key: 'trend', label: '추세' },
  { key: 'lowvol', label: '저변동' },
  { key: 'value', label: '가치' },
  { key: 'quality', label: '퀄리티' },
];

function medianOf(nums: readonly number[]): number | null {
  if (nums.length === 0) return null;
  const sorted = nums.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/**
 * Computes empirical client-side Portfolio Factor DNA, Hidden Theme Overlap,
 * Currency Exposure, and Market-Matched Observed Volatility Profile.
 * Uses confirmed valuation when fresh, or falls back transparently to latest snapshot close
 * (`basis: 'reference'`) when a snapshot is temporarily behind the latest session.
 */
export function computePortfolioXRay(params: {
  readonly valuation: PortfolioValuation;
  readonly rowsBySymbol: ReadonlyMap<string, ScreenerStockRow>;
  /** Core-universe rows used exclusively for per-market median volatility benchmark (never polluted by lookup small-caps). */
  readonly benchmarkRows?: readonly ScreenerStockRow[];
  readonly allRows?: readonly ScreenerStockRow[];
  readonly cashBalances?: readonly CashBalance[];
  readonly activeFx: readonly FxLeg[];
  readonly displayCurrency: CurrencyCode;
}): PortfolioXRay | null {
  const { valuation, rowsBySymbol, benchmarkRows, allRows = [], cashBalances = [], activeFx, displayCurrency } = params;
  if (valuation.holdings.length === 0) return null;

  const isConfirmed = valuation.showConcentration;
  const rawStockItems: Array<{
    readonly symbol: string;
    readonly currency: CurrencyCode;
    readonly valueBase: number;
    readonly row: ScreenerStockRow | null;
  }> = [];

  for (const pos of valuation.holdings) {
    const row = rowsBySymbol.get(pos.symbol.toUpperCase()) ?? null;
    const fx = resolveFxRate(activeFx, pos.currency, displayCurrency, valuation.asOfMs);
    if (!fx.ok) continue;

    let mvNative: number | null = pos.marketValue;
    if (mvNative === null && !isConfirmed && row && typeof row.price === 'number' && row.price > 0) {
      // Only use reference price if listing currency matches position currency.
      const rowCurr: CurrencyCode = row.market === 'KR' ? 'KRW' : 'USD';
      if (rowCurr === pos.currency) mvNative = pos.qty * row.price;
    }
    if (mvNative === null || !(mvNative > 0)) continue;
    rawStockItems.push({
      symbol: pos.symbol,
      currency: pos.currency,
      valueBase: mvNative * fx.rate,
      row,
    });
  }
  if (rawStockItems.length === 0) return null;

  const totalStockBase = rawStockItems.reduce((sum, it) => sum + it.valueBase, 0);
  if (!(totalStockBase > 0)) return null;

  const stockItems = rawStockItems.map((it) => ({
    ...it,
    weight: (it.valueBase / totalStockBase) * 100, // 0..100 share of stock book
  }));

  // Compute cash in displayCurrency base explicitly from cashBalances (or valuation.cashBase when confirmed)
  const cashByCurrencyBase = new Map<CurrencyCode, number>();
  let totalCashBase = 0;
  for (const c of cashBalances) {
    if (!(c.amount > 0)) continue;
    const fx = resolveFxRate(activeFx, c.currency, displayCurrency, valuation.asOfMs);
    if (!fx.ok) continue;
    const val = c.amount * fx.rate;
    cashByCurrencyBase.set(c.currency, (cashByCurrencyBase.get(c.currency) ?? 0) + val);
    totalCashBase += val;
  }
  if (cashBalances.length === 0 && valuation.cashBase !== null && valuation.cashBase > 0) {
    totalCashBase = valuation.cashBase;
  }

  const totalEquityBase = isConfirmed && valuation.totalEquity !== null
    ? valuation.totalEquity
    : totalStockBase + totalCashBase;
  const actualCashWeightPct =
    totalEquityBase > 0 ? round1((totalCashBase / totalEquityBase) * 100) : 0;
  const actualEquityShare = totalEquityBase > 0 ? totalStockBase / totalEquityBase : 1;

  // 1. Value-weighted 5-Factor DNA (hold back below 50% weight coverage)
  const factors: FactorExposureItem[] = FACTOR_META.map(({ key, label }) => {
    let weightedSum = 0;
    let coveredWeight = 0;
    for (const item of stockItems) {
      const val = item.row?.factorScores?.[key];
      if (typeof val === 'number' && Number.isFinite(val)) {
        weightedSum += val * item.weight;
        coveredWeight += item.weight;
      }
    }
    const score = coveredWeight >= 50 ? round1(weightedSum / coveredWeight) : null;
    return { key, label, score, coveredWeightPct: round1(coveredWeight) };
  });

  const validFactors = factors.filter((f): f is FactorExposureItem & { score: number } => f.score !== null);
  let tiltSummary: string | null = null;
  if (validFactors.length >= 3) {
    const sorted = validFactors.slice().sort((a, b) => b.score - a.score);
    const high = sorted.filter((f) => f.score >= 60).slice(0, 2);
    const low = sorted.slice().reverse().filter((f) => f.score <= 45).slice(0, 2);
    if (high.length > 0 && low.length > 0) {
      tiltSummary = `${high.map((h) => `${h.label}(${Math.round(h.score)})`).join('·')} 우세, ${low.map((l) => `${l.label}(${Math.round(l.score)})`).join('·')} 상대 약세 구조입니다.`;
    } else if (high.length > 0) {
      tiltSummary = `${high.map((h) => `${h.label}(${Math.round(h.score)})`).join('·')} 중심의 상위권 성향입니다.`;
    } else if (low.length > 0) {
      tiltSummary = `${low.map((l) => `${l.label}(${Math.round(l.score)})`).join('·')} 점수가 낮아 시장 평균 대비 방어력이 얇은 편입니다.`;
    } else {
      tiltSummary = '5개 핵심 팩터가 시장 중앙값(50) 부근에 고르게 분포해 있습니다.';
    }
  }

  // 2. Hidden Theme Overlap Concentration (deduplicated per holding)
  const themeAgg = new Map<string, { weight: number; symbols: string[] }>();
  for (const item of stockItems) {
    const uniqueThemes = new Set(item.row?.themes ?? []);
    for (const th of uniqueThemes) {
      const cur = themeAgg.get(th) ?? { weight: 0, symbols: [] };
      cur.weight += item.weight;
      if (!cur.symbols.includes(item.symbol)) cur.symbols.push(item.symbol);
      themeAgg.set(th, cur);
    }
  }
  const themes: ThemeExposureItem[] = Array.from(themeAgg.entries())
    .map(([theme, v]) => ({ theme, weightPct: round1(v.weight), symbols: v.symbols }))
    .sort((a, b) => b.weightPct - a.weightPct)
    .slice(0, 5);

  // 3. Exact Currency Exposure (Stocks & Cash kept strictly separate for stress scaling)
  const currAgg = new Map<CurrencyCode, { eq: number; cash: number }>();
  for (const item of stockItems) {
    const cur = currAgg.get(item.currency) ?? { eq: 0, cash: 0 };
    cur.eq += item.weight * actualEquityShare;
    currAgg.set(item.currency, cur);
  }
  if (totalEquityBase > 0) {
    for (const [curr, baseVal] of cashByCurrencyBase.entries()) {
      const cur = currAgg.get(curr) ?? { eq: 0, cash: 0 };
      cur.cash += (baseVal / totalEquityBase) * 100;
      currAgg.set(curr, cur);
    }
  }
  const currencies: CurrencyExposureItem[] = Array.from(currAgg.entries())
    .map(([currency, v]) => ({
      currency,
      weightPct: round1(v.eq + v.cash),
      equityPartPct: round1(v.eq),
      cashPartPct: round1(v.cash),
    }))
    .sort((a, b) => b.weightPct - a.weightPct);

  const foreignEntries = currencies.filter((c) => c.currency !== displayCurrency && c.weightPct >= 0.5);
  const foreignCurrencies = foreignEntries.map((c) => c.currency);
  const fxEquityWeightPct = round1(foreignEntries.reduce((sum, c) => sum + c.equityPartPct, 0));
  const fxCashWeightPct = round1(foreignEntries.reduce((sum, c) => sum + c.cashPartPct, 0));

  // 4. Market-Matched Observed Volatility Ratio (strictly against core benchmark rows when supplied)
  const universeRows =
    benchmarkRows && benchmarkRows.length > 0
      ? benchmarkRows
      : allRows.length > 0
        ? allRows
        : Array.from(rowsBySymbol.values());
  const volsByMarket = new Map<MarketCode, number[]>();
  const allVols: number[] = [];
  for (const r of universeRows) {
    if (typeof r.volatility === 'number' && Number.isFinite(r.volatility) && r.volatility > 0) {
      allVols.push(r.volatility);
      const list = volsByMarket.get(r.market) ?? [];
      list.push(r.volatility);
      volsByMarket.set(r.market, list);
    }
  }
  const globalMedianVol = medianOf(allVols);
  const medianByMarket = new Map<MarketCode, number>();
  for (const [m, arr] of volsByMarket.entries()) {
    const med = medianOf(arr);
    if (med !== null) medianByMarket.set(m, med);
  }

  let volWeightedSum = 0;
  let benchWeightedSum = 0;
  let volCoveredWeight = 0;
  let volCoveredCount = 0;
  for (const item of stockItems) {
    const v = item.row?.volatility;
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      const mktMed = (item.row ? medianByMarket.get(item.row.market) : null) ?? globalMedianVol;
      volWeightedSum += v * item.weight;
      if (mktMed !== null) benchWeightedSum += mktMed * item.weight;
      volCoveredWeight += item.weight;
      volCoveredCount += 1;
    }
  }

  const weightedVolPct = volCoveredWeight >= 50 ? round1(volWeightedSum / volCoveredWeight) : null;
  const benchmarkVolPct =
    volCoveredWeight >= 50 && benchWeightedSum > 0 ? round1(benchWeightedSum / volCoveredWeight) : null;
  const rawVolRatio =
    weightedVolPct !== null && benchmarkVolPct !== null && benchmarkVolPct > 0
      ? round1(weightedVolPct / benchmarkVolPct)
      : null;
  const stressVolMultiplier = rawVolRatio !== null ? Math.max(0.5, Math.min(2.2, rawVolRatio)) : 1.0;
  const volRatioCapped = rawVolRatio !== null && (rawVolRatio > 2.2 || rawVolRatio < 0.5);

  return {
    basis: isConfirmed ? 'confirmed' : 'reference',
    evaluatedHoldings: stockItems.filter((s) => s.row !== null).length,
    totalHoldings: valuation.holdings.length,
    factors,
    validFactorCount: validFactors.length,
    tiltSummary,
    themes,
    currencies,
    foreignCurrencies,
    weightedVolPct,
    benchmarkVolPct,
    rawVolRatio,
    stressVolMultiplier,
    volRatioCapped,
    volCoveredCount,
    actualCashWeightPct,
    fxEquityWeightPct,
    fxCashWeightPct,
    totalEquityBase,
    displayCurrency,
  };
}

/**
 * Pure mechanical arithmetic stress table showing how cash weight, observed relative volatility,
 * and cross-currency exposure affect total portfolio value under transparent hypothetical shocks.
 * Scales ONLY foreign stock share with hypothetical equity weight; foreign cash stays bounded
 * cleanly without exploding past 100%. Explicitly NOT a forecast or trading order.
 */
export function computePortfolioStressScenarios(
  xray: PortfolioXRay,
  cashOverridePct?: number,
): readonly PortfolioStressRow[] {
  const hasOverride = typeof cashOverridePct === 'number' && Number.isFinite(cashOverridePct);
  const cashPct = Math.max(0, Math.min(90, hasOverride ? cashOverridePct : xray.actualCashWeightPct));
  const equityShare = (100 - cashPct) / 100;
  const volMult = xray.stressVolMultiplier;
  const baseEq = xray.totalEquityBase;

  const equityShock = (id: string, label: string, marketMovePct: number): PortfolioStressRow => {
    const rawImpact = Math.max(-95, marketMovePct * volMult * equityShare);
    const impactPct = round1(rawImpact);
    const multText =
      xray.weightedVolPct !== null
        ? `${volMult.toFixed(1)}x${xray.volRatioCapped ? ' (상한 적용)' : ''}`
        : '기준 1.0x';
    return {
      id,
      label,
      kind: 'equity',
      shockText: `${marketMovePct}%`,
      impactPct,
      impactBaseAmount: baseEq !== null ? Math.round((baseEq * impactPct) / 100) : null,
      note: `주식 비중 ${(equityShare * 100).toFixed(0)}% × 변동성 배수 ${multText}`,
    };
  };

  const rows: PortfolioStressRow[] = [
    equityShock('eq-5', '시장 -5% 단기 조정', -5),
    equityShock('eq-10', '시장 -10% 조정장', -10),
    equityShock('eq-20', '시장 -20% 약세장', -20),
  ];

  // Separate foreign equity scaling from foreign cash scaling (virtual cash delta assumed in displayCurrency).
  const actualEquityPct = Math.max(0, 100 - xray.actualCashWeightPct);
  const fxShareOfStocks =
    actualEquityPct > 0 ? Math.min(1, Math.max(0, xray.fxEquityWeightPct / actualEquityPct)) : 0;
  const effectiveFxEquityPct = fxShareOfStocks * (100 - cashPct);
  const effectiveFxCashPct = hasOverride
    ? Math.min(xray.fxCashWeightPct, cashPct)
    : xray.fxCashWeightPct;
  const effectiveFxTotalPct = Math.min(100, Math.max(0, effectiveFxEquityPct + effectiveFxCashPct));

  if (effectiveFxTotalPct >= 1) {
    const fxRatio = effectiveFxTotalPct / 100;
    const isUsdOnlyInKrw =
      xray.displayCurrency === 'KRW' &&
      xray.foreignCurrencies.length === 1 &&
      xray.foreignCurrencies[0] === 'USD';
    const upLabel = isUsdOnlyInKrw ? '원/달러 +5% (원화 약세)' : '외화 환율 +5% 강세';
    const dnLabel = isUsdOnlyInKrw ? '원/달러 -5% (원화 강세)' : '외화 환율 -5% 약세';
    const upPct = round1(5 * fxRatio);
    const dnPct = round1(-5 * fxRatio);
    rows.push(
      {
        id: 'fx-up5',
        label: upLabel,
        kind: 'fx',
        shockText: '+5%',
        impactPct: upPct,
        impactBaseAmount: baseEq !== null ? Math.round((baseEq * upPct) / 100) : null,
        note: `외화 자산 비중 ${effectiveFxTotalPct.toFixed(0)}% 환산 효과`,
      },
      {
        id: 'fx-dn5',
        label: dnLabel,
        kind: 'fx',
        shockText: '-5%',
        impactPct: dnPct,
        impactBaseAmount: baseEq !== null ? Math.round((baseEq * dnPct) / 100) : null,
        note: `외화 자산 비중 ${effectiveFxTotalPct.toFixed(0)}% 환산 효과`,
      },
    );
  }

  return rows;
}
