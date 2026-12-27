import type { OhlcvBar, ScreenerStockRow, StockDossier } from '@aio/contracts';
import {
  adrPctOf,
  classifyTrend,
  computeDupont,
  detectVcp,
  evaluateFundamentalVerdict,
  extensionInAdr,
  findSwingLevels,
  maOrder,
  range52Position,
  rsiWilder,
  smaLast,
  type ReverseDcfResult,
} from '@aio/domain';
import type { PriceLevelLine } from '@/components/charts/CandleChart';

export type StockTab = 'overview' | 'chart' | 'financials' | 'thesis';

export interface FundamentalCard {
  readonly id: string;
  readonly title: string;
  readonly value: string;
  readonly tone: string;
  readonly badge: string;
}

export interface LiveDupontState {
  readonly state: 'ready' | 'missing' | 'stale' | 'negative_equity';
  readonly periodEnd: string | null;
  readonly basis: string | null;
  readonly netMargin: number | null;
  readonly assetTurnover: number | null;
  readonly equityMultiplier: number | null;
  readonly roe: number | null;
  readonly driver: string | null;
}

export function computeStockTechnicals(
  bars: readonly OhlcvBar[],
  rowMatch: ScreenerStockRow | null,
) {
  if (bars.length === 0) return null;
  const closes = bars.map((b) => b.close);
  const last = bars[bars.length - 1]!;
  const ma20 = smaLast(closes, 20);
  const rawMa50 = smaLast(closes, 50);
  const rawMa200 = smaLast(closes, 200);

  const refPrice = rowMatch?.price ?? last.close;
  const ma50FromRow =
    rowMatch?.vs50 !== null && rowMatch?.vs50 !== undefined && 1 + rowMatch.vs50 / 100 > 0
      ? refPrice / (1 + rowMatch.vs50 / 100)
      : null;
  const ma200FromRow =
    rowMatch?.vs200 !== null && rowMatch?.vs200 !== undefined && 1 + rowMatch.vs200 / 100 > 0
      ? refPrice / (1 + rowMatch.vs200 / 100)
      : null;

  const ma50 = rawMa50 ?? ma50FromRow;
  const ma200 = rawMa200 ?? ma200FromRow;
  const vs50 = rawMa50 !== null && rawMa50 > 0 ? ((last.close - rawMa50) / rawMa50) * 100 : (rowMatch?.vs50 ?? null);
  const vs200 =
    rawMa200 !== null && rawMa200 > 0 ? ((last.close - rawMa200) / rawMa200) * 100 : (rowMatch?.vs200 ?? null);
  const adr = (bars.length >= 45 ? adrPctOf(bars) : null) ?? rowMatch?.adrPct ?? adrPctOf(bars) ?? null;
  // Only compute Wilder RSI from bars when sufficient warmup history exists (>=45 bars);
  // otherwise use the full-history screener RSI so chart & screener never disagree.
  const rsi = (bars.length >= 45 ? rsiWilder(closes, 14) : null) ?? rowMatch?.rsi ?? rsiWilder(closes, 14) ?? null;
  const alignment = maOrder([last.close, ma20, ma50, ma200]);
  const ext50 = extensionInAdr(vs50, adr);

  // Never label a 20-day bar slice as 52-week high/low. Use full-year screener fields unless >=200 bars exist.
  const range52 = (() => {
    if (bars.length >= 200) return range52Position(bars);
    const pctFromHigh = rowMatch?.pctFrom52wHigh ?? null;
    const derivedHigh =
      rowMatch?.high52w ??
      (refPrice > 0 && pctFromHigh !== null && pctFromHigh > -99.5 ? refPrice / (1 + pctFromHigh / 100) : null);
    const derivedLow = rowMatch?.low52w ?? null;
    if (derivedHigh !== null || pctFromHigh !== null) {
      return {
        high: derivedHigh,
        low: derivedLow,
        pctFromHigh,
        position: rowMatch?.range52 ?? null,
      };
    }
    return null;
  })();

  const trend = classifyTrend({
    vs50,
    vs200,
    adrPct: adr,
    ret5d: rowMatch?.ret1w ?? null,
    positionOnly: rowMatch?.ret1w === null || rowMatch?.ret1w === undefined,
  });
  const vcp = detectVcp(bars);
  const swings = findSwingLevels(bars.slice(-180));

  const levels: PriceLevelLine[] = [];
  const nearSupport = swings.lows
    .filter((l) => l.price < last.close)
    .sort((a, b) => b.price - a.price)[0];
  const nearRes = swings.highs
    .filter((h) => h.price > last.close)
    .sort((a, b) => a.price - b.price)[0];
  if (nearSupport) levels.push({ price: nearSupport.price, label: '지지', kind: 'support' });
  if (nearRes) levels.push({ price: nearRes.price, label: '저항', kind: 'resistance' });
  if (vcp?.pivot) levels.push({ price: vcp.pivot, label: '피벗', kind: 'pivot' });

  return {
    last,
    barsLength: bars.length,
    hasFullHistory: bars.length >= 240,
    ma20,
    ma50,
    ma200,
    vs50,
    vs200,
    adr,
    rsi,
    alignment,
    ext50,
    range52,
    trend,
    vcp,
    levels,
  };
}

export type StockTechnicals = NonNullable<ReturnType<typeof computeStockTechnicals>>;

export function computeLiveDupont(dossier: StockDossier | null): LiveDupontState | null {
  if (!dossier) return null;
  if (dossier.dupont.state === 'ready') return dossier.dupont;
  const annual = dossier.financials.annual;
  const latest = annual[annual.length - 1];
  if (!latest) return null;
  const prior = annual.length >= 2 ? annual[annual.length - 2] : null;
  const computed = computeDupont(latest, prior);
  return {
    state: computed.state === 'ready' ? 'ready' : 'missing',
    periodEnd: latest.periodEnd,
    basis: computed.basis,
    netMargin: computed.netMargin,
    assetTurnover: computed.assetTurnover,
    equityMultiplier: computed.equityMultiplier,
    roe: computed.roe,
    driver: null,
  };
}

export function buildFundamentalTrio(params: {
  readonly dossier: StockDossier | null;
  readonly rowMatch: ScreenerStockRow | null;
  readonly dupontLive: LiveDupontState | null;
  readonly reverseDcf: ReverseDcfResult | null;
}): readonly [FundamentalCard, FundamentalCard, FundamentalCard] {
  const { dossier, rowMatch, dupontLive, reverseDcf } = params;
  const verdicts = dossier
    ? evaluateFundamentalVerdict({
        latest: dossier.financials.ttm ?? dossier.financials.annual[dossier.financials.annual.length - 1] ?? null,
        prior: dossier.financials.annual.length >= 2 ? dossier.financials.annual[dossier.financials.annual.length - 2] : null,
        forwardPe: rowMatch?.fpe ?? null,
        peerMedianForwardPe: null,
        peakEarningsCaution: false,
      })
    : [];

  const healthBase = verdicts.find((v) => v.id === 'health');
  const healthCard: FundamentalCard = {
    id: 'health',
    title: '재무 건전성',
    value:
      healthBase?.word ??
      (rowMatch?.fcfMargin !== null && rowMatch?.fcfMargin !== undefined
        ? `FCF ${rowMatch.fcfMargin.toFixed(1)}%`
        : '확인 대기'),
    tone: healthBase?.tone ?? 'neutral',
    badge: healthBase
      ? healthBase.tone === 'favorable'
        ? '긍정적'
        : healthBase.tone === 'burden'
          ? '점검 필요'
          : '중립'
      : '참고',
  };

  const roeVal =
    dupontLive && dupontLive.state === 'ready' && dupontLive.roe !== null
      ? dupontLive.roe * 100
      : rowMatch?.roe ?? null;
  const opMarginVal = rowMatch?.opMargin ?? null;
  const profitabilityCard: FundamentalCard = {
    id: 'profitability',
    title: '수익성 · 자본효율',
    value:
      roeVal !== null
        ? `ROE ${roeVal.toFixed(1)}%`
        : opMarginVal !== null
          ? `영업이익률 ${opMarginVal.toFixed(1)}%`
          : '자료 없음',
    tone:
      roeVal !== null
        ? roeVal >= 15
          ? 'favorable'
          : roeVal >= 5
            ? 'neutral'
            : 'burden'
        : opMarginVal !== null
          ? opMarginVal >= 15
            ? 'favorable'
            : opMarginVal >= 5
              ? 'neutral'
              : 'burden'
          : 'unknown',
    badge:
      roeVal !== null
        ? roeVal >= 15
          ? '우수'
          : roeVal >= 5
            ? '보통'
            : '낮음'
        : opMarginVal !== null
          ? opMarginVal >= 15
            ? '고마진'
            : opMarginVal >= 5
              ? '보통'
              : '낮음'
          : '미확인',
  };

  const expectationCard: FundamentalCard = {
    id: 'expectation',
    title: '시장 기대치 · Reverse DCF',
    value:
      reverseDcf?.state === 'ready'
        ? `연 ${(reverseDcf.impliedGrowth * 100).toFixed(1)}% 성장`
        : reverseDcf?.state === 'above_range'
          ? `상한 ${(reverseDcf.bound * 100).toFixed(0)}%+`
          : reverseDcf?.state === 'below_range'
            ? `하한 ${(reverseDcf.bound * 100).toFixed(0)}%-`
            : reverseDcf?.state === 'financial_excluded'
              ? '금융업 적용 제외'
              : rowMatch?.pe !== null && rowMatch?.pe !== undefined
                ? `P/E ${rowMatch.pe.toFixed(1)}x`
                : '산출 불가',
    tone:
      reverseDcf?.state === 'ready'
        ? reverseDcf.impliedGrowth > 0.25
          ? 'burden'
          : reverseDcf.impliedGrowth < 0.08
            ? 'favorable'
            : 'neutral'
        : reverseDcf?.state === 'above_range'
          ? 'burden'
          : reverseDcf?.state === 'below_range'
            ? 'favorable'
            : reverseDcf?.state === 'financial_excluded'
              ? 'unknown'
              : 'neutral',
    badge:
      reverseDcf?.state === 'ready'
        ? reverseDcf.impliedGrowth > 0.25
          ? '높은 기대'
          : reverseDcf.impliedGrowth < 0.08
            ? '보수적 기대'
            : '중간 기대'
        : reverseDcf?.state === 'above_range'
          ? '매우 높은 기대'
          : reverseDcf?.state === 'below_range'
            ? '하한 미만'
            : reverseDcf?.state === 'financial_excluded'
              ? '적용 제외'
              : '참고',
  };

  return [healthCard, profitabilityCard, expectationCard];
}

export function reverseDcfReasonKo(state: string | undefined, raw: string | undefined): string {
  if (state === 'scale_mismatch') return '공시 단위·통화 검증을 통과하지 못해 역 DCF 산출을 보류했습니다.';
  if (state === 'fcf_negative') return '잉여현금흐름(FCF)이 0 이하라 역 DCF를 산출할 수 없습니다.';
  if (state === 'financial_excluded') return '금융·은행 업종은 FCF 기반 역 DCF 적용 대상에서 제외됩니다.';
  if (state === 'rate_below_terminal') return '할인율이 영구성장률보다 높아야 역 DCF를 산출할 수 있습니다.';
  if (state === 'invalid_inputs') return '시가총액 또는 FCF 공시 자료가 부족해 역 DCF를 산출하지 않았습니다.';
  if (!raw) return '입력 자료가 부족해 역 DCF를 산출하지 않았습니다.';
  const lower = raw.toLowerCase();
  if (lower.includes('scale check')) return '공시 단위·통화 검증을 통과하지 못해 역 DCF 산출을 보류했습니다.';
  if (lower.includes('negative') || lower.includes('zero') || lower.includes('fcf')) {
    return '잉여현금흐름(FCF)이 0 이하이거나 누락되어 역 DCF를 산출할 수 없습니다.';
  }
  return raw;
}
