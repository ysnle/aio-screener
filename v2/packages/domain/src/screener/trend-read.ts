import type {
  ColumnarHistory,
  IsoDay,
  MarketBreadthSnapshot,
  MarketCode,
  ScreenerStockRow,
} from '@aio/contracts';

export interface BreadthGaugeItem {
  readonly id: 'sma20' | 'sma50' | 'sma200' | 'both50And200';
  readonly label: string;
  readonly pct: number | null;
  readonly above: number;
  readonly total: number;
  readonly delta1dPp: number | null;
  readonly delta5dPp: number | null;
  readonly tone: 'good' | 'neutral' | 'bad' | 'muted';
}

export interface HorizonMedianItem {
  readonly id: 'ret1d' | 'ret1w' | 'ret1m' | 'ret3m';
  readonly label: string;
  readonly median: number | null;
  readonly positivePct: number | null;
  readonly count: number;
}

export interface BreadthHistoryPoint {
  readonly date: IsoDay;
  readonly breadth20: number | null;
  readonly breadth50: number | null;
  readonly breadth200: number | null;
  readonly spx: number | null;
}

export interface ScreenerTrendOverview {
  readonly asOf: IsoDay | null;
  readonly market: MarketCode;
  readonly totalCount: number;
  readonly advancers: number;
  readonly decliners: number;
  readonly up4Count: number;
  readonly down4Count: number;
  readonly gauges: readonly BreadthGaugeItem[];
  readonly medians: readonly HorizonMedianItem[];
  readonly historyPoints: readonly BreadthHistoryPoint[];
  readonly marketBackdrop: {
    readonly indexName: string;
    readonly sma50Pct: number | null;
    readonly sma50Delta1dPp: number | null;
    readonly sma50Delta5dPp: number | null;
    readonly sma200Pct: number | null;
    readonly range12m: { readonly min: number; readonly max: number } | null;
  } | null;
  readonly reading: string;
}

export interface StockRocBar {
  readonly id: 'ret1d' | 'ret1w' | 'ret1m' | 'ret3m' | 'ret6m' | 'ret12m';
  readonly label: string;
  readonly value: number | null;
}

export interface StockDailyTrailPoint {
  readonly index: number;
  readonly date: IsoDay | null;
  readonly dailyPct: number;
  readonly cumPct: number;
}

export interface StockMetricShift {
  readonly id: string;
  readonly label: string;
  readonly valueText: string;
  readonly deltaText: string | null;
  readonly tone: 'good' | 'warn' | 'bad' | 'neutral';
}

export interface StockTrendRead {
  readonly symbol: string;
  readonly asOf: IsoDay;
  readonly rocBars: readonly StockRocBar[];
  readonly trail: readonly StockDailyTrailPoint[];
  readonly trailStats: {
    readonly sessionCount: number;
    readonly netPct: number;
    readonly upDays: number;
    readonly downDays: number;
    readonly bestDayPct: number;
    readonly worstDayPct: number;
    readonly maxDrawdownPct: number;
  } | null;
  readonly shifts: readonly StockMetricShift[];
  readonly alignmentLabel: string;
  readonly alignmentTone: 'good' | 'warn' | 'bad' | 'neutral';
  readonly reading: string;
}

function finite(v: number | null | undefined): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function medianOf(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function fmtSigned(v: number | null, digits = 1, unit = '%'): string {
  if (!finite(v)) return '—';
  return `${v > 0 ? '+' : ''}${v.toFixed(digits)}${unit}`;
}

function shortMd(iso: IsoDay | null): string {
  if (!iso) return '';
  const [, m, d] = iso.split('-');
  return m && d ? `${Number(m)}/${Number(d)}` : iso;
}

function gaugeTone(pct: number | null): 'good' | 'neutral' | 'bad' | 'muted' {
  if (!finite(pct)) return 'muted';
  if (pct >= 60) return 'good';
  if (pct < 40) return 'bad';
  return 'neutral';
}

/**
 * Computes result-set moving-average health, multi-horizon median ROC, optional US breadth
 * time-series backdrop, and a concise factual reading (R697/R698: judgement, never orders).
 */
export function buildScreenerTrendOverview(params: {
  readonly rows: readonly ScreenerStockRow[];
  readonly market: MarketCode;
  readonly history?: ColumnarHistory | null;
  readonly marketBreadth?: MarketBreadthSnapshot | null;
  readonly asOf?: IsoDay | null;
}): ScreenerTrendOverview {
  const { rows, market, history = null, marketBreadth = null } = params;
  const asOf = params.asOf ?? rows[0]?.asOf ?? marketBreadth?.asOf ?? null;

  let above50 = 0;
  let total50 = 0;
  let above200 = 0;
  let total200 = 0;
  let aboveBoth = 0;
  let totalBoth = 0;
  let advancers = 0;
  let decliners = 0;
  let up4Count = 0;
  let down4Count = 0;

  for (const r of rows) {
    if (finite(r.vs50)) {
      total50 += 1;
      if (r.vs50 >= 0) above50 += 1;
    }
    if (finite(r.vs200)) {
      total200 += 1;
      if (r.vs200 >= 0) above200 += 1;
    }
    if (finite(r.vs50) && finite(r.vs200)) {
      totalBoth += 1;
      if (r.vs50 >= 0 && r.vs200 >= 0) aboveBoth += 1;
    }
    if (finite(r.ret1d)) {
      if (r.ret1d > 0) advancers += 1;
      else if (r.ret1d < 0) decliners += 1;
      if (r.ret1d >= 4) up4Count += 1;
      if (r.ret1d <= -4) down4Count += 1;
    }
  }

  const pct50 = total50 > 0 ? round1((above50 / total50) * 100) : null;
  const pct200 = total200 > 0 ? round1((above200 / total200) * 100) : null;
  const pctBoth = totalBoth > 0 ? round1((aboveBoth / totalBoth) * 100) : null;

  const sp500Card = market === 'US' ? marketBreadth?.indices.find((i) => i.id === 'sp500') ?? null : null;

  const gauges: BreadthGaugeItem[] = [];
  if (sp500Card && finite(sp500Card.sma20Pct)) {
    const above20Est = Math.round((sp500Card.sma20Pct / 100) * sp500Card.eligible20);
    gauges.push({
      id: 'sma20',
      label: 'S&P 500 · 20일선 위',
      pct: round1(sp500Card.sma20Pct),
      above: above20Est,
      total: sp500Card.eligible20,
      delta1dPp: sp500Card.sma20Delta1dPp !== null ? round1(sp500Card.sma20Delta1dPp) : null,
      delta5dPp: null,
      tone: gaugeTone(sp500Card.sma20Pct),
    });
  }
  gauges.push(
    {
      id: 'sma50',
      label: '결과군 · 50일선 위',
      pct: pct50,
      above: above50,
      total: total50,
      delta1dPp: null,
      delta5dPp: null,
      tone: gaugeTone(pct50),
    },
    {
      id: 'sma200',
      label: '결과군 · 200일선 위',
      pct: pct200,
      above: above200,
      total: total200,
      delta1dPp: null,
      delta5dPp: null,
      tone: gaugeTone(pct200),
    },
    {
      id: 'both50And200',
      label: '50·200일선 동시 위',
      pct: pctBoth,
      above: aboveBoth,
      total: totalBoth,
      delta1dPp: null,
      delta5dPp: null,
      tone: gaugeTone(pctBoth),
    },
  );

  const horizonSpecs: readonly { readonly id: HorizonMedianItem['id']; readonly label: string }[] = [
    { id: 'ret1d', label: '1일' },
    { id: 'ret1w', label: '5일' },
    { id: 'ret1m', label: '1개월' },
    { id: 'ret3m', label: '3개월' },
  ];
  const medians: HorizonMedianItem[] = horizonSpecs.map(({ id, label }) => {
    const vals = rows.map((r) => r[id]).filter(finite);
    const med = medianOf(vals);
    const pos = vals.length > 0 ? round1((vals.filter((v) => v > 0).length / vals.length) * 100) : null;
    return {
      id,
      label,
      median: med !== null ? round2(med) : null,
      positivePct: pos,
      count: vals.length,
    };
  });

  const historyPoints: BreadthHistoryPoint[] = [];
  if (market === 'US' && history && history.dates.length > 0) {
    const b20 = history.series.breadth20 ?? [];
    const b50 = history.series.breadth50 ?? [];
    const b200 = history.series.breadth200 ?? [];
    const spx = history.series.spx ?? [];
    for (let i = 0; i < history.dates.length; i += 1) {
      const date = history.dates[i]!;
      if (asOf && date > asOf) continue;
      const v50 = b50[i] ?? null;
      const v200 = b200[i] ?? null;
      const v20 = b20[i] ?? null;
      if (!finite(v50) && !finite(v200) && !finite(v20)) continue;
      historyPoints.push({
        date,
        breadth20: finite(v20) ? round1(v20) : null,
        breadth50: finite(v50) ? round1(v50) : null,
        breadth200: finite(v200) ? round1(v200) : null,
        spx: finite(spx[i]) ? round2(spx[i]!) : null,
      });
    }
  }

  const marketBackdrop = sp500Card
    ? {
        indexName: sp500Card.name,
        sma50Pct: finite(sp500Card.sma50Pct) ? round1(sp500Card.sma50Pct) : null,
        sma50Delta1dPp: finite(sp500Card.sma50Delta1dPp) ? round1(sp500Card.sma50Delta1dPp) : null,
        sma50Delta5dPp: finite(sp500Card.sma50Delta5dPp) ? round1(sp500Card.sma50Delta5dPp) : null,
        sma200Pct: finite(sp500Card.sma200Pct) ? round1(sp500Card.sma200Pct) : null,
        range12m: sp500Card.sma50Range12m
          ? { min: round1(sp500Card.sma50Range12m.min), max: round1(sp500Card.sma50Range12m.max) }
          : null,
      }
    : null;

  const reading = composeOverviewReading({
    asOf,
    market,
    totalCount: rows.length,
    pct50,
    pct200,
    med1d: medians[0]?.median ?? null,
    med1w: medians[1]?.median ?? null,
    med1m: medians[2]?.median ?? null,
    advancers,
    decliners,
    marketBackdrop,
  });

  return {
    asOf,
    market,
    totalCount: rows.length,
    advancers,
    decliners,
    up4Count,
    down4Count,
    gauges,
    medians,
    historyPoints,
    marketBackdrop,
    reading,
  };
}

function composeOverviewReading(args: {
  readonly asOf: IsoDay | null;
  readonly market: MarketCode;
  readonly totalCount: number;
  readonly pct50: number | null;
  readonly pct200: number | null;
  readonly med1d: number | null;
  readonly med1w: number | null;
  readonly med1m: number | null;
  readonly advancers: number;
  readonly decliners: number;
  readonly marketBackdrop: ScreenerTrendOverview['marketBackdrop'];
}): string {
  if (args.totalCount === 0) {
    return '현재 필터 조건에 해당하는 종목이 없어 추이 요약을 산출하지 않습니다.';
  }
  const prefix = args.asOf ? `${shortMd(args.asOf)} 기준` : '현재 기준';
  const parts: string[] = [];

  if (finite(args.pct50) && finite(args.pct200)) {
    const posture =
      args.pct50 >= 65 && args.pct200 >= 65
        ? '중·장기 추세 우위가 넓게 유지되는 구간'
        : args.pct50 < 40 && args.pct200 >= 55
          ? '장기 추세 안의 단기 눌림이 겹친 구간'
          : args.pct50 < 40 && args.pct200 < 45
            ? '중·장기 이동평균 아래 종목 비중이 높은 방어 점검 구간'
            : '선별적 추세가 공존하는 혼조 구간';
    parts.push(
      `${prefix} 표시 ${args.totalCount}개 종목 중 50일선 위 ${args.pct50.toFixed(1)}% · 200일선 위 ${args.pct200.toFixed(1)}%로 ${posture}입니다.`,
    );
  } else {
    parts.push(`${prefix} 표시 ${args.totalCount}개 종목의 이동평균 분포를 집계했습니다.`);
  }

  const rocBits: string[] = [];
  if (finite(args.med1w)) rocBits.push(`5일 중앙값 ${fmtSigned(args.med1w, 1)}`);
  if (finite(args.med1m)) rocBits.push(`1개월 중앙값 ${fmtSigned(args.med1m, 1)}`);
  if (args.advancers + args.decliners > 0) {
    rocBits.push(`직전 세션 상승 ${args.advancers} · 하락 ${args.decliners}`);
  }
  if (
    args.market === 'US' &&
    args.marketBackdrop &&
    finite(args.marketBackdrop.sma50Pct) &&
    finite(args.marketBackdrop.sma50Delta5dPp)
  ) {
    rocBits.push(
      `S&P 500 전체 50일선 위 ${args.marketBackdrop.sma50Pct.toFixed(1)}%(5일 ${fmtSigned(args.marketBackdrop.sma50Delta5dPp, 1, '%p')})`,
    );
  }
  if (rocBits.length > 0) parts.push(`${rocBits.join(' · ')}.`);
  return parts.join(' ');
}

/**
 * Builds per-stock multi-horizon ROC bars, 20-session daily/cumulative return trajectory,
 * key metric shift chips (vs previous session when available), and concise factual analysis.
 */
export function buildStockTrendRead(params: {
  readonly stock: ScreenerStockRow;
  readonly prevStock?: ScreenerStockRow | null;
  readonly retDates?: readonly IsoDay[] | null;
}): StockTrendRead {
  const { stock, prevStock = null, retDates = null } = params;

  const rocBars: StockRocBar[] = [
    { id: 'ret1d', label: '1일', value: stock.ret1d },
    { id: 'ret1w', label: '5일', value: stock.ret1w },
    { id: 'ret1m', label: '1개월', value: stock.ret1m },
    { id: 'ret3m', label: '3개월', value: stock.ret3m },
    { id: 'ret6m', label: '6개월', value: stock.ret6m ?? null },
    { id: 'ret12m', label: '12개월', value: stock.ret12m },
  ];

  const rawRets = stock.rets ?? [];
  const alignedDates =
    retDates && retDates.length >= rawRets.length ? retDates.slice(-rawRets.length) : null;
  const trail: StockDailyTrailPoint[] = [];
  let trailStats: StockTrendRead['trailStats'] = null;

  if (rawRets.length > 0) {
    let factor = 1;
    let peak = 1;
    let maxDd = 0;
    let upDays = 0;
    let downDays = 0;
    let bestDayPct = -Infinity;
    let worstDayPct = Infinity;
    let validSessionCount = 0;

    for (let i = 0; i < rawRets.length; i += 1) {
      const daily = rawRets[i];
      if (!finite(daily)) continue;
      factor *= 1 + daily / 100;
      if (factor > peak) peak = factor;
      const dd = ((factor - peak) / peak) * 100;
      if (dd < maxDd) maxDd = dd;
      if (daily > 0) upDays += 1;
      else if (daily < 0) downDays += 1;
      if (daily > bestDayPct) bestDayPct = daily;
      if (daily < worstDayPct) worstDayPct = daily;
      trail.push({
        index: validSessionCount,
        date: alignedDates ? (alignedDates[i] ?? null) : null,
        dailyPct: round2(daily),
        cumPct: round2((factor - 1) * 100),
      });
      validSessionCount += 1;
    }

    if (validSessionCount > 0) {
      trailStats = {
        sessionCount: validSessionCount,
        netPct: round2((factor - 1) * 100),
        upDays,
        downDays,
        bestDayPct: round2(bestDayPct),
        worstDayPct: round2(worstDayPct),
        maxDrawdownPct: round2(maxDd),
      };
    }
  }

  const vs50Delta =
    finite(stock.vs50) && finite(prevStock?.vs50) ? round1(stock.vs50 - prevStock!.vs50!) : null;
  const vs200Delta =
    finite(stock.vs200) && finite(prevStock?.vs200) ? round1(stock.vs200 - prevStock!.vs200!) : null;
  const rvolDelta =
    finite(stock.rvol20) && finite(prevStock?.rvol20) ? round2(stock.rvol20 - prevStock!.rvol20!) : null;

  const shifts: StockMetricShift[] = [
    {
      id: 'vs50',
      label: '50일선 이격',
      valueText: fmtSigned(stock.vs50, 1),
      deltaText: vs50Delta !== null && Math.abs(vs50Delta) >= 0.1 ? `전일 ${fmtSigned(vs50Delta, 1, '%p')}` : null,
      tone: !finite(stock.vs50) ? 'neutral' : stock.vs50 >= 0 ? 'good' : 'bad',
    },
    {
      id: 'vs200',
      label: '200일선 이격',
      valueText: fmtSigned(stock.vs200, 1),
      deltaText: vs200Delta !== null && Math.abs(vs200Delta) >= 0.1 ? `전일 ${fmtSigned(vs200Delta, 1, '%p')}` : null,
      tone: !finite(stock.vs200) ? 'neutral' : stock.vs200 >= 0 ? 'good' : 'bad',
    },
    {
      id: 'rsi',
      label: 'RSI(14)',
      valueText: finite(stock.rsi) ? `${Math.round(stock.rsi)}` : '—',
      deltaText:
        !finite(stock.rsi)
          ? null
          : stock.rsi >= 70
            ? '과열 경계'
            : stock.rsi <= 30
              ? '과매도권'
              : '중립권',
      tone: !finite(stock.rsi) ? 'neutral' : stock.rsi >= 70 ? 'warn' : stock.rsi <= 30 ? 'warn' : 'neutral',
    },
    {
      id: 'rvol',
      label: '상대거래량',
      valueText: finite(stock.rvol20) ? `${stock.rvol20.toFixed(2)}x` : '—',
      deltaText:
        rvolDelta !== null && Math.abs(rvolDelta) >= 0.15
          ? `전일 ${rvolDelta > 0 ? '+' : ''}${rvolDelta.toFixed(2)}x`
          : finite(stock.rvol20) && stock.rvol20 >= 1.5
            ? '거래량 유입'
            : null,
      tone: finite(stock.rvol20) && stock.rvol20 >= 1.5 ? 'good' : 'neutral',
    },
  ];

  const { alignmentLabel, alignmentTone } = classifyAlignment(stock);
  const reading = composeStockReading(stock, trailStats, alignmentLabel);

  return {
    symbol: stock.symbol,
    asOf: stock.asOf,
    rocBars,
    trail,
    trailStats,
    shifts,
    alignmentLabel,
    alignmentTone,
    reading,
  };
}

function classifyAlignment(stock: ScreenerStockRow): {
  readonly alignmentLabel: string;
  readonly alignmentTone: 'good' | 'warn' | 'bad' | 'neutral';
} {
  const above50 = finite(stock.vs50) ? stock.vs50 >= 0 : null;
  const above200 = finite(stock.vs200) ? stock.vs200 >= 0 : null;
  const shortUp = finite(stock.ret1w) ? stock.ret1w > 0 : null;
  const medUp = finite(stock.ret1m) ? stock.ret1m > 0 : null;

  if (above50 === true && above200 === true) {
    if (finite(stock.rsi) && stock.rsi >= 70) {
      return { alignmentLabel: '상승 추세 · 단기 과열 점검', alignmentTone: 'warn' };
    }
    if (shortUp === false && medUp === true) {
      return { alignmentLabel: '상승 추세 속 단기 숨고르기', alignmentTone: 'neutral' };
    }
    return { alignmentLabel: '중·장기 상승 추세 정렬', alignmentTone: 'good' };
  }
  if (above50 === false && above200 === true) {
    return { alignmentLabel: '장기 추세 위 단기 조정', alignmentTone: 'warn' };
  }
  if (above50 === true && above200 === false) {
    return { alignmentLabel: '장기선 아래 반등 시도', alignmentTone: 'neutral' };
  }
  if (above50 === false && above200 === false) {
    return { alignmentLabel: '중·장기 추세선 아래 약세', alignmentTone: 'bad' };
  }
  return { alignmentLabel: '이동평균 확인 대기', alignmentTone: 'neutral' };
}

function composeStockReading(
  stock: ScreenerStockRow,
  trailStats: StockTrendRead['trailStats'],
  alignmentLabel: string,
): string {
  const s1Parts: string[] = [`${alignmentLabel} 구간입니다`];
  const horizonBits: string[] = [];
  if (finite(stock.ret1w)) horizonBits.push(`5일 ${fmtSigned(stock.ret1w, 1)}`);
  if (finite(stock.ret1m)) horizonBits.push(`1개월 ${fmtSigned(stock.ret1m, 1)}`);
  if (finite(stock.ret3m)) horizonBits.push(`3개월 ${fmtSigned(stock.ret3m, 1)}`);
  if (horizonBits.length > 0) {
    s1Parts.push(`기간별 변화율은 ${horizonBits.join(' · ')}입니다`);
  }

  const s2Parts: string[] = [];
  if (trailStats) {
    s2Parts.push(
      `최근 ${trailStats.sessionCount}거래일 누적 ${fmtSigned(trailStats.netPct, 1)}(상승 ${trailStats.upDays}일·하락 ${trailStats.downDays}일, 구간 최대 낙폭 ${trailStats.maxDrawdownPct.toFixed(1)}%)`,
    );
  }
  if (finite(stock.vs50) && finite(stock.vs200)) {
    s2Parts.push(`50일선 ${fmtSigned(stock.vs50, 1)} · 200일선 ${fmtSigned(stock.vs200, 1)}`);
  }
  if (finite(stock.opMargin) || finite(stock.revGrowth)) {
    const fundBits: string[] = [];
    if (finite(stock.opMargin)) fundBits.push(`영업이익률 ${stock.opMargin.toFixed(1)}%`);
    if (finite(stock.revGrowth)) fundBits.push(`매출성장 ${fmtSigned(stock.revGrowth, 1)}`);
    s2Parts.push(`기초 체력은 ${fundBits.join(' · ')} 수준`);
  }
  if (stock.cautionFlags.length > 0) {
    s2Parts.push(`주의 표시 ${stock.cautionFlags.length}건을 함께 확인해야 합니다`);
  }

  const second = s2Parts.length > 0 ? `${s2Parts.join(', ')}.` : '';
  return `${s1Parts.join(' — ')}.${second ? ` ${second}` : ''}`;
}
