import {
  asIsoDay,
  type CalendarEvent,
  type ColumnarHistory,
  type CrossAssetDivergence,
  type IndexCard,
  type IsoDay,
  type IsoTimestamp,
  type KrInvestorFlowBucket,
  type KrInvestorFlowSummary,
  type LiveSessionPulse,
  type LiveSessionQuote,
  type MarketBreadthSnapshot,
  type MarketFlowMap,
  type MarketFlowNode,
  type PsychologyPulse,
  type RallyTracking,
  type RegimeSummary,
  type ScenarioEventBranch,
  type ScenarioStateSnapshot,
  type ThemesSnapshot,
} from '@aio/contracts';
import { latestValid, recentValidPoints } from '../history-converter';
import { finiteOrNull, isRecord, nonEmptyStringOrNull, roundTo } from './fs-utils';

export interface V1MarketSnapshotFile {
  readonly generatedAt?: string;
  readonly source?: string;
  readonly quotes?: readonly {
    readonly instrumentId?: string;
    readonly value?: number;
    readonly observedAt?: string | null;
    readonly quality?: string;
    readonly session?: string;
  }[];
}

export interface V1KrInvestorFlowsFile {
  readonly generatedAt?: string;
  readonly source?: string;
  readonly unit?: string;
  readonly markets?: {
    readonly kospi?: { readonly investors?: Readonly<Record<string, { readonly series?: readonly { readonly date?: string; readonly value?: number }[] }>> };
    readonly kosdaq?: { readonly investors?: Readonly<Record<string, { readonly series?: readonly { readonly date?: string; readonly value?: number }[] }>> };
  };
}

const LIVE_QUOTE_SPECS: Readonly<
  Record<
    string,
    {
      readonly label: string;
      readonly market: 'US' | 'KR' | 'GLOBAL';
      readonly historyKey: string;
      readonly decimals: number;
    }
  >
> = {
  '^KS11': { label: 'KOSPI', market: 'KR', historyKey: 'kospi', decimals: 2 },
  '^KQ11': { label: 'KOSDAQ', market: 'KR', historyKey: 'kosdaq', decimals: 2 },
  'KRW=X': { label: '원/달러', market: 'KR', historyKey: 'usdkrw', decimals: 2 },
  '^GSPC': { label: 'S&P 500', market: 'US', historyKey: 'spx', decimals: 2 },
  '^IXIC': { label: '나스닥 종합', market: 'US', historyKey: 'nasdaq', decimals: 2 },
  '^DJI': { label: '다우존스', market: 'US', historyKey: 'dow', decimals: 2 },
  '^RUT': { label: '러셀 2000', market: 'US', historyKey: 'rut', decimals: 2 },
  '^VIX': { label: 'VIX', market: 'US', historyKey: 'vix', decimals: 2 },
  '^TNX': { label: '미국 10년물', market: 'US', historyKey: 'tnx', decimals: 2 },
  'DX-Y.NYB': { label: '달러 인덱스(DXY)', market: 'GLOBAL', historyKey: 'dxy', decimals: 2 },
  'CL=F': { label: 'WTI 원유', market: 'GLOBAL', historyKey: 'wti', decimals: 2 },
  'GC=F': { label: '금 선물', market: 'GLOBAL', historyKey: 'gold', decimals: 1 },
  'BTC-USD': { label: '비트코인', market: 'GLOBAL', historyKey: 'btc', decimals: 0 },
};

function priorCloseBefore(history: ColumnarHistory, key: string, targetAsOf: IsoDay): number | null {
  const pts = recentValidPoints(history, key, 10);
  if (pts.length === 0) return null;
  for (let i = pts.length - 1; i >= 0; i -= 1) {
    if (pts[i]!.asOf < targetAsOf) return pts[i]!.value;
  }
  return pts.length >= 2 ? pts[pts.length - 2]!.value : null;
}

function isoDayInTimeZone(iso: string | null | undefined, timeZone: string): IsoDay | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  try {
    const formatted = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(ms));
    return asIsoDay(formatted);
  } catch {
    return asIsoDay(iso.slice(0, 10));
  }
}

/**
 * Surfaces the latest Tier-0 snapshot quotes (including intraday/delayed KR session
 * observations such as ^KS11, ^KQ11, KRW=X, DXY, WTI) with honest status labels
 * without ever mutating completed-session scores.
 */
export function buildLiveSessionPulse(
  rawSnapshot: V1MarketSnapshotFile | null,
  history: ColumnarHistory,
): LiveSessionPulse | undefined {
  if (!rawSnapshot || !Array.isArray(rawSnapshot.quotes) || rawSnapshot.quotes.length === 0) return undefined;
  const generatedAt = nonEmptyStringOrNull(rawSnapshot.generatedAt);
  if (!generatedAt || !Number.isFinite(Date.parse(generatedAt))) return undefined;

  const quotes: LiveSessionQuote[] = [];
  for (const q of rawSnapshot.quotes) {
    const id = nonEmptyStringOrNull(q.instrumentId);
    const val = finiteOrNull(q.value);
    if (!id || val === null || !(val > 0)) continue;
    const spec = LIVE_QUOTE_SPECS[id];
    if (!spec) continue;

    const observedRaw = nonEmptyStringOrNull(q.observedAt);
    const observedAt =
      observedRaw && Number.isFinite(Date.parse(observedRaw))
        ? (new Date(Date.parse(observedRaw)).toISOString() as IsoTimestamp)
        : null;
    const tz = spec.market === 'KR' ? 'Asia/Seoul' : 'America/New_York';
    const asOf = isoDayInTimeZone(observedAt, tz) ?? isoDayInTimeZone(generatedAt, tz);
    if (!asOf) continue;

    const quality = nonEmptyStringOrNull(q.quality) ?? 'DELAYED';
    const session = nonEmptyStringOrNull(q.session) ?? 'UNKNOWN';
    const isIntraday = session.includes('SESSION') || quality === 'DELAYED' || quality === 'CURRENT';
    const statusLabel: LiveSessionQuote['statusLabel'] =
      quality === 'CURRENT'
        ? '최신'
        : quality === 'CLOSED_CURRENT'
          ? '참고'
          : '지연';

    const priorClose = priorCloseBefore(history, spec.historyKey, asOf);
    const changePct =
      priorClose !== null && priorClose > 0 ? roundTo(((val - priorClose) / priorClose) * 100, 2) : null;

    quotes.push({
      id,
      label: spec.label,
      market: spec.market,
      value: roundTo(val, spec.decimals),
      priorClose: priorClose !== null ? roundTo(priorClose, spec.decimals) : null,
      changePct,
      asOf,
      observedAt,
      quality,
      session,
      statusLabel,
      isIntraday,
    });
  }

  if (quotes.length === 0) return undefined;
  return {
    generatedAt: new Date(Date.parse(generatedAt)).toISOString() as IsoTimestamp,
    source: nonEmptyStringOrNull(rawSnapshot.source) ?? 'Yahoo Finance Snapshot',
    quotes,
  };
}

function summarizeFlowMarket(
  investors: Readonly<Record<string, { readonly series?: readonly { readonly date?: string; readonly value?: number }[] }>> | undefined,
): KrInvestorFlowBucket | null {
  if (!investors) return null;
  const extract = (key: string): Array<{ date: IsoDay; value: number }> => {
    const raw = investors[key]?.series;
    if (!Array.isArray(raw)) return [];
    return raw
      .flatMap((pt) => {
        const d = asIsoDay(pt?.date);
        const v = finiteOrNull(pt?.value);
        return d && v !== null ? [{ date: d, value: v }] : [];
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  };

  const foreign = extract('foreign');
  const inst = extract('institution');
  const indiv = extract('individual');
  const asOf = foreign.at(-1)?.date ?? inst.at(-1)?.date ?? indiv.at(-1)?.date ?? null;
  if (!asOf) return null;

  const sumTail = (arr: readonly { date: IsoDay; value: number }[], n: number): number | null => {
    if (arr.length === 0) return null;
    const slice = arr.slice(-n);
    return Math.round(slice.reduce((acc, pt) => acc + pt.value, 0));
  };

  return {
    asOf,
    foreign1d: foreign.at(-1)?.value !== undefined ? Math.round(foreign.at(-1)!.value) : null,
    institution1d: inst.at(-1)?.value !== undefined ? Math.round(inst.at(-1)!.value) : null,
    individual1d: indiv.at(-1)?.value !== undefined ? Math.round(indiv.at(-1)!.value) : null,
    foreign5d: sumTail(foreign, 5),
    institution5d: sumTail(inst, 5),
    individual5d: sumTail(indiv, 5),
    foreign20d: sumTail(foreign, 20),
    institution20d: sumTail(inst, 20),
    individual20d: sumTail(indiv, 20),
  };
}

function fmtEok(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '—';
  const sign = v > 0 ? '+' : '';
  if (Math.abs(v) >= 10000) return `${sign}${(v / 10000).toFixed(2)}조원`;
  return `${sign}${v.toLocaleString('ko-KR')}억원`;
}

export function buildKrInvestorFlows(raw: V1KrInvestorFlowsFile | null): KrInvestorFlowSummary | undefined {
  if (!raw?.markets) return undefined;
  const kospi = summarizeFlowMarket(raw.markets.kospi?.investors);
  const kosdaq = summarizeFlowMarket(raw.markets.kosdaq?.investors);
  const asOf = kospi?.asOf ?? kosdaq?.asOf ?? null;
  if (!asOf) return undefined;

  const parts: string[] = [];
  if (kospi) {
    parts.push(
      `코스피(${kospi.asOf.slice(5)}): 외국인 ${fmtEok(kospi.foreign1d)}(20일 ${fmtEok(kospi.foreign20d)}), 기관 ${fmtEok(kospi.institution1d)}, 개인 ${fmtEok(kospi.individual1d)}`,
    );
  }
  if (kosdaq) {
    parts.push(
      `코스닥: 외국인 ${fmtEok(kosdaq.foreign1d)}, 기관 ${fmtEok(kosdaq.institution1d)}, 개인 ${fmtEok(kosdaq.individual1d)}`,
    );
  }

  return {
    asOf,
    source: nonEmptyStringOrNull(raw.source) ?? 'KRX / Naver Finance',
    unit: nonEmptyStringOrNull(raw.unit) ?? '억원',
    kospi,
    kosdaq,
    summary: parts.join(' · '),
  };
}

function fmtPctSigned(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return `${v > 0 ? '+' : ''}${v.toFixed(digits)}%`;
}

/**
 * Builds the 4-step Cross-Market Causal Flow Map so users grasp how US close,
 * rates/FX/oil, KR market & foreign flows, and sector leadership connect.
 */
export function buildMarketFlowMap(params: {
  readonly usSession: IsoDay;
  readonly krSession: IsoDay | null;
  readonly indexCards: readonly IndexCard[];
  readonly marketRegime: RegimeSummary;
  readonly rallyTracking: RallyTracking;
  readonly crossAsset: CrossAssetDivergence;
  readonly breadth: MarketBreadthSnapshot;
  readonly psychology: PsychologyPulse;
  readonly livePulse: LiveSessionPulse | undefined;
  readonly krFlows: KrInvestorFlowSummary | undefined;
  readonly themes: ThemesSnapshot;
}): MarketFlowMap {
  const {
    usSession,
    krSession,
    indexCards,
    marketRegime,
    rallyTracking,
    crossAsset,
    breadth,
    psychology,
    livePulse,
    krFlows,
    themes,
  } = params;

  const findCard = (sym: string) => indexCards.find((c) => c.symbol.toUpperCase() === sym.toUpperCase());
  const spx = findCard('^GSPC');
  const ndx = findCard('^NDX');
  const sox = findCard('^SOX');
  const rut = findCard('^RUT');
  const kospi = findCard('^KS11');
  const kosdaq = findCard('^KQ11');

  const liveKospi = livePulse?.quotes.find((q) => q.id === '^KS11');
  const liveKosdaq = livePulse?.quotes.find((q) => q.id === '^KQ11');
  const liveKrw = livePulse?.quotes.find((q) => q.id === 'KRW=X');
  const liveDxy = livePulse?.quotes.find((q) => q.id === 'DX-Y.NYB');
  const liveWti = livePulse?.quotes.find((q) => q.id === 'CL=F');

  const krLiveAsOf =
    liveKospi && (!krSession || liveKospi.asOf > krSession) ? liveKospi.asOf : null;

  const trendAxis = marketRegime.axes.find((a) => a.axis === 'trend');
  const breadthAxis = marketRegime.axes.find((a) => a.axis === 'breadth');
  const sp500Breadth = breadth.indices.find((i) => i.id === 'sp500');
  const krBreadth = breadth.indices.find((i) => i.id === 'korea');

  // Step 1: US Close Flow
  const usTone: MarketFlowNode['tone'] =
    marketRegime.verdict === '우호'
      ? 'good'
      : marketRegime.verdict === '부담' || (sox?.change1dPct !== null && (sox?.change1dPct ?? 0) <= -3)
        ? 'bad'
        : 'warn';
  const usHeadline =
    sox?.change1dPct != null && sox.change1dPct <= -2.5
      ? `반도체(${fmtPctSigned(sox.change1dPct)}) 급락이 기술주 조정 주도, 지수는 50일선 아래 공방`
      : spx?.change1dPct != null && spx.change1dPct <= -0.5 && (ndx?.change1dPct == null || ndx.change1dPct <= -0.5)
        ? `S&P 500(${fmtPctSigned(spx.change1dPct)}) · 나스닥 100(${fmtPctSigned(ndx?.change1dPct)}) 동반 약세 마감`
        : spx?.change1dPct != null && spx.change1dPct >= 0.5
          ? `S&P 500(${fmtPctSigned(spx.change1dPct)}) 강세 마감, 반등 지속성 점검 구간`
          : `S&P 500(${fmtPctSigned(spx?.change1dPct)}) · 나스닥 100(${fmtPctSigned(ndx?.change1dPct)}) 혼조·숨고르기 마감`;
  const usBullets: string[] = [
    `SPX ${fmtPctSigned(spx?.change1dPct)} · NDX ${fmtPctSigned(ndx?.change1dPct)} · SOX ${fmtPctSigned(sox?.change1dPct)} · RUT ${fmtPctSigned(rut?.change1dPct)}`,
    `S&P 500 50일선 대비 ${trendAxis?.value != null ? fmtPctSigned(trendAxis.value, 1) : '—'} · 50일선 상회 종목 ${breadthAxis?.value != null ? `${breadthAxis.value.toFixed(1)}%` : '—'} (${breadthAxis?.label ?? '—'})`,
    `랠리 추적: ${rallyTracking.phaseLabel}${rallyTracking.rallyDay != null ? ` ${rallyTracking.rallyDay}일차` : ''}${rallyTracking.distributionDays != null ? ` · 최근 25일 분배일 ${rallyTracking.distributionDays}일` : ''}`,
  ];
  if (sp500Breadth?.advances != null && sp500Breadth?.declines != null) {
    usBullets.push(`S&P 500 당일 상승 ${sp500Breadth.advances} / 하락 ${sp500Breadth.declines} (${sp500Breadth.advanceRatioPct?.toFixed(0) ?? '—'}% 상승)`);
  }

  // Step 2: Rates, FX, Oil & Volatility Transmission
  const macroTone: MarketFlowNode['tone'] =
    crossAsset.status === 'stressed' ? 'bad' : crossAsset.status === 'diverging' ? 'warn' : 'good';
  const oilChain = crossAsset.oilToYieldChain;
  const vol = psychology.volStructure;
  const macroBullets: string[] = [
    `미국 10년물 ${oilChain?.us10y != null ? `${oilChain.us10y.toFixed(2)}%` : '—'}${oilChain?.us10yChg20dBp != null ? ` (20일 ${oilChain.us10yChg20dBp > 0 ? '+' : ''}${oilChain.us10yChg20dBp}bp)` : ''} · 기대인플레(BEI) ${oilChain?.bei10y != null ? `${oilChain.bei10y.toFixed(2)}%` : '—'}`,
    `WTI $${oilChain?.wti?.toFixed(2) ?? '—'}${liveWti ? ` (${liveWti.asOf.slice(5)} ${liveWti.statusLabel} $${liveWti.value.toFixed(2)})` : ''} · 달러(DXY) ${liveDxy ? `${liveDxy.value.toFixed(2)} (${liveDxy.asOf.slice(5)} ${liveDxy.statusLabel})` : crossAsset.signals.find((s) => s.id === 'dxy')?.valueText ?? '—'}`,
    `변동성: VIX ${vol.vix?.toFixed(2) ?? '—'} (${vol.termState === 'contango' ? '정상 콘탱고' : vol.termState === 'backwardation' ? '백워데이션 경계' : '평탄'})${vol.skew != null ? ` · SKEW ${vol.skew.toFixed(1)}` : ''}${vol.move != null ? ` · MOVE ${vol.move.toFixed(1)}` : ''}`,
  ];

  // Step 3: KR Market Pulse & Investor Flow Link
  const krIsNewer = Boolean(krLiveAsOf && liveKospi);
  const krHeadline = krIsNewer && liveKospi
    ? `${liveKospi.asOf.slice(5)} 한국장 참고: 코스피 ${liveKospi.value.toLocaleString('ko-KR')} (${fmtPctSigned(liveKospi.changePct)}) · 코스닥 ${liveKosdaq ? `${liveKosdaq.value.toLocaleString('ko-KR')} (${fmtPctSigned(liveKosdaq.changePct)})` : '—'}`
    : `코스피 ${kospi ? `${kospi.close.toLocaleString('ko-KR')} (${fmtPctSigned(kospi.change1dPct)})` : '—'} · 코스닥 ${kosdaq ? `${kosdaq.close.toLocaleString('ko-KR')} (${fmtPctSigned(kosdaq.change1dPct)})` : '—'}`;
  const krChangeRef = krIsNewer ? (liveKospi?.changePct ?? null) : (kospi?.change1dPct ?? null);
  const krTone: MarketFlowNode['tone'] =
    krChangeRef === null ? 'muted' : krChangeRef >= 0.4 ? 'good' : krChangeRef <= -1.0 ? 'bad' : 'warn';
  const krBullets: string[] = [];
  if (krIsNewer && liveKospi) {
    krBullets.push(
      `직전 확정 종가(${kospi?.asOf.slice(5) ?? '—'}): 코스피 ${kospi?.close.toLocaleString('ko-KR') ?? '—'} (${fmtPctSigned(kospi?.change1dPct)}) → ${liveKospi.asOf.slice(5)} ${liveKospi.statusLabel} ${liveKospi.value.toLocaleString('ko-KR')} (${fmtPctSigned(liveKospi.changePct)})`,
    );
  }
  if (liveKrw) {
    krBullets.push(`원/달러 환율 ${liveKrw.value.toFixed(1)}원 (${liveKrw.asOf.slice(5)} ${liveKrw.statusLabel}${liveKrw.changePct != null ? `, ${fmtPctSigned(liveKrw.changePct)}` : ''})`);
  }
  if (krFlows?.kospi) {
    krBullets.push(
      `수급(${krFlows.kospi.asOf.slice(5)} 확정): 코스피 외국인 ${fmtEok(krFlows.kospi.foreign1d)} (20일 ${fmtEok(krFlows.kospi.foreign20d)}) · 기관 ${fmtEok(krFlows.kospi.institution1d)}`,
    );
  }
  if (krBreadth?.sma50Pct != null) {
    krBullets.push(
      `한국 핵심 ${krBreadth.memberCount}종목 중 50일선 위 ${krBreadth.sma50Pct.toFixed(1)}% · 200일선 위 ${krBreadth.sma200Pct?.toFixed(1) ?? '—'}%`,
    );
  }

  // Step 4: Leadership & Rotation Phenomenon
  const sortedUsThemes = themes.usThemes
    .filter((t) => t.ret1dMedian !== null || t.ret5dMedian !== null)
    .slice()
    .sort((a, b) => (b.pctAbove50d ?? -1) - (a.pctAbove50d ?? -1));
  const strongThemes = sortedUsThemes.filter((t) => t.strengthState === 'leading' || (t.pctAbove50d ?? 0) >= 65).slice(0, 3);
  const weakDayThemes = themes.usThemes
    .filter((t) => t.ret1dMedian !== null)
    .slice()
    .sort((a, b) => (a.ret1dMedian ?? 0) - (b.ret1dMedian ?? 0))
    .slice(0, 2);
  const strongSectors = themes.sectors
    .filter((s) => s.ret1d !== null)
    .slice()
    .sort((a, b) => (b.ret1d ?? -99) - (a.ret1d ?? -99))
    .slice(0, 2);
  const topKrThemes = themes.krThemes
    .filter((t) => t.ret5dMedian !== null)
    .slice()
    .sort((a, b) => (b.ret5dMedian ?? -99) - (a.ret5dMedian ?? -99))
    .slice(0, 2);

  const rotBullets: string[] = [];
  if (strongThemes.length > 0) {
    rotBullets.push(
      `주도 테마(50일선 위 유지): ${strongThemes.map((t) => `${t.name}(50일↑ ${t.pctAbove50d?.toFixed(0) ?? '—'}%)`).join(' · ')}`,
    );
  }
  if (weakDayThemes.length > 0) {
    rotBullets.push(
      `당일 약세 집중: ${weakDayThemes.map((t) => `${t.name}(${fmtPctSigned(t.ret1dMedian, 1)})`).join(' · ')}`,
    );
  }
  if (strongSectors.length > 0) {
    rotBullets.push(
      `당일 강세 섹터: ${strongSectors.map((s) => `${s.name}(${fmtPctSigned(s.ret1d, 1)})`).join(' · ')}`,
    );
  }
  if (breadth.leaderTraction?.above50And200Pct != null) {
    rotBullets.push(
      `주도주 견인력: 후보 ${breadth.leaderTraction.eligible}종목 중 50·200일선 동시 상회 ${breadth.leaderTraction.above50And200Pct.toFixed(1)}% · 신고가 근접 ${breadth.leaderTraction.near52wHighPct?.toFixed(1) ?? '—'}%`,
    );
  }
  if (topKrThemes.length > 0) {
    rotBullets.push(
      `한국 5일 상위 테마: ${topKrThemes.map((t) => `${t.name}(${fmtPctSigned(t.ret5dMedian, 1)})`).join(' · ')}`,
    );
  }

  const rotHeadline =
    strongThemes.length > 0 && weakDayThemes.length > 0
      ? `${weakDayThemes[0]!.name} 약세 속 ${strongThemes[0]!.name}${strongSectors[0] ? ` · ${strongSectors[0]!.name}` : ''}로 자금 선별 이동`
      : '업종·테마 간 차별화 장세 진행 중';

  const nodes: MarketFlowNode[] = [
    {
      id: 'us-close',
      step: 1,
      title: '미국장 마감 흐름',
      badge: `${usSession.slice(5)} 종가 · ${marketRegime.verdict}`,
      tone: usTone,
      headline: usHeadline,
      bullets: usBullets,
      linkTo: '/market?tab=indices',
      linkLabel: '지수 차트·이평선',
    },
    {
      id: 'macro-transmission',
      step: 2,
      title: '금리·달러·유가 전이',
      badge: crossAsset.status === 'stressed' ? '긴축 압력' : crossAsset.status === 'diverging' ? '신호 엇갈림' : '방향 일치',
      tone: macroTone,
      headline: crossAsset.headline,
      bullets: macroBullets,
      linkTo: '/market?tab=macro',
      linkLabel: '매크로·환율 상세',
    },
    {
      id: 'kr-pulse',
      step: 3,
      title: '한국장 · 수급 연동',
      badge: krIsNewer && liveKospi ? `${liveKospi.asOf.slice(5)} ${liveKospi.statusLabel} 참고` : `${(krSession ?? usSession).slice(5)} 종가`,
      tone: krTone,
      headline: krHeadline,
      bullets: krBullets.length > 0 ? krBullets : ['한국 시장 수급·폭 지표를 집계했습니다.'],
      linkTo: '/market?tab=themes&sub=korea',
      linkLabel: '한국 테마·수급',
    },
    {
      id: 'leadership-rotation',
      step: 4,
      title: '자금 이동 · 주도주',
      badge: strongThemes[0] ? `주도: ${strongThemes[0].name.split('·')[0]!.trim()}` : '순환매 점검',
      tone: (breadth.leaderTraction?.above50And200Pct ?? 0) >= 60 ? 'good' : 'warn',
      headline: rotHeadline,
      bullets: rotBullets,
      linkTo: '/market?tab=themes',
      linkLabel: '테마·S&P 지도',
    },
  ];

  const krClause =
    krIsNewer && liveKospi
      ? ` · 한국장 ${liveKospi.asOf.slice(5)} ${liveKospi.statusLabel} 코스피 ${fmtPctSigned(liveKospi.changePct)}`
      : '';
  const crossClean = crossAsset.headline
    .replace(/입니다\.?$/, '')
    .replace(/\s*국면$/, '')
    .trim();
  const headline = `${usHeadline}${krClause} · 20일 거시 흐름은 '${crossClean}' 국면입니다.`;

  return {
    usSession,
    krSession,
    krLiveAsOf,
    headline,
    nodes,
  };
}

const SCENARIO_KNOWLEDGE: Readonly<
  Record<
    string,
    {
      readonly transmission: string;
      readonly invalidation: string;
      readonly favoredApproach: string;
    }
  >
> = {
  aibust: {
    transmission: 'AI 설비투자(CapEx) 수익화 의구심·수출 규제 → 반도체(SOX)·빅테크 멀티플 압박 → 비AI 방어·보안·현금흐름 섹터로 자금 분산 및 한국 메모리 외국인 매도 압력',
    invalidation: 'SOX·NVDA 50일선 회복 + 하이퍼스케일러 분기 CapEx 가이던스 상향 + 대만 AI 공급망 매출 가속 유지 시 약화',
    favoredApproach: '고밸류 AI 단일 쏠림 경계, 50일선 위 실적 확인 주도주(보안·네트워크·헬스케어 등)와 현금 완충을 함께 점검',
  },
  softland: {
    transmission: '물가 둔화 + 고용 완만 → 장기 국채금리 하향 안착 → 성장주 할인율 완화·시장 폭(SMA50) 50% 이상 확산 → 달러 진정 시 한국 외국인 수급 개선',
    invalidation: '근원 PCE/CPI 재상승 또는 국제유가 급등으로 장기 국채금리가 직전 고점 위로 재상승하면 후퇴',
    favoredApproach: '시장 폭 확산과 S&P 500 50·200일선 회복이 확인될 때 실적 성장주 중심으로 점진적 관심 확대',
  },
  reheat: {
    transmission: '물가 재가속 → 연준 금리 인하 후퇴/추가 긴축 경계 → 2년·10년물 금리 동반 상승 + 강달러(DXY) → 고PER 성장주 밸류 압박, 에너지·금융·단기채 상대 방어',
    invalidation: '근원 PCE·CPI 연속 둔화 및 2년물-기준금리 스프레드 축소 시 약화',
    favoredApproach: '듀레이션이 긴 고멀티플 종목 추격 자제, 가격 결정력·현금흐름이 강한 기업과 에너지·실물 방어축 점검',
  },
  oilshock: {
    transmission: '지정학·공급 차질로 WTI 급등 → 기대인플레(BEI) 자극 → 장기금리 상방 압력 + 기업 마진 압박(운송·소비·제조) → 에너지·방산 상대 강세, 한국 원가·무역수지 부담',
    invalidation: 'WTI 직전 돌파선 하회 안정 및 중동/운송 리스크 완화 시 해소',
    favoredApproach: '에너지·방산 등 원가 전가 가능 업종과 유가 민감 업종 간 괴리를 분리 점검',
  },
  dollarsurge: {
    transmission: '미국 금리 우위·안전선호로 강달러(DXY) 고착 → 신흥국 통화 약세(원/달러·엔/달러 상방) → 한국·신흥국 외국인 패시브 자금 이탈 압력, 미국 내수·수출 차별화',
    invalidation: 'DXY 50일선 하향 이탈 및 미·일/미·한 금리차 축소 시 완화',
    favoredApproach: '환율 급등 구간에서는 한국 대형주 외국인 수급 전환 여부를 먼저 확인하고 내수·환혜택 업종 구분',
  },
  reflation: {
    transmission: '경기·설비투자 재가속 → 금리와 기업 이익 추정치 동반 상승 → 산업재·금융·소재·소형주 등 경기민감 순환매 확산, 채권 가격 약세',
    invalidation: 'ISM·고용 지표 둔화 또는 이익 추정치 하향 전환 시 약화',
    favoredApproach: '금리 상승을 이익 성장으로 이길 수 있는 경기민감·자본재·금융 실적 상향주에 주목',
  },
  slowdown: {
    transmission: '고용 급랭·실업률 상승 → 국채금리 하락(안전선호)에도 기업 EPS 하향 → 경기민감·소형주 약세, 장기국채·필수소비·헬스케어 상대 강세',
    invalidation: '신규 실업수당 안정(20만 건 하회) 및 소매판매·고용 반등 시 약화',
    favoredApproach: '금리 하락만 보고 경기민감주 성급히 접근하기보다 방어적 이익 안정주와 신용 스프레드(HY OAS) 점검',
  },
  creditstress: {
    transmission: '회사채·사모신용 부실 우려 → HY OAS 450bp+ 급등 + VIX 백워데이션 → 고부채·적자 성장주 급락 및 위험자산 전반 디레버리징',
    invalidation: 'HY OAS 380bp 이하 안정 및 국채·회사채 발행 수요 정상화 시 완화',
    favoredApproach: '부채비율이 낮고 순현금·잉여현금흐름이 뚜렷한 우량 재무 기업 외 방어 태세 최우선',
  },
  fiscalsteep: {
    transmission: '재정적자·국채 발행 부담 → 10년물 텀프리미엄 확대 + 수익률 곡선 베어 스티프닝 → 밸류에이션 상단 제한, 단기 금리 안정에도 장기 할인율 부담 지속',
    invalidation: '국채 입찰 응찰률 개선 및 10년물 텀프리미엄 하락 반전 시 완화',
    favoredApproach: '국채 경매 결과와 10년물 직전 고점 안착 여부를 확인하며 밸류에이션 여유가 있는 실적주 중심 선별',
  },
  volshock: {
    transmission: '정책·지정학·포지셔닝 충격 → VIX 25+ 및 기간구조 역전(백워데이션) → 단기 투매·유동성 축소 후 공포 극단에서 기술적 반등(FTD) 탐색',
    invalidation: 'VIX 20 하회 및 기간구조 정상 콘탱고 복귀 시 진정',
    favoredApproach: '변동성 급등 직후 성급한 방향 베팅보다 VIX 정상화와 확인 상승일(FTD) 이후 주도주 복귀를 확인',
  },
};

const ROBUST_LABEL_KO: Readonly<Record<string, string>> = {
  wait: '관망 · 확인 우선',
  stage: '조건 충족 시 분할 점검',
  hold: '기존 보유 유지 · 선별 관찰',
  defend: '방어 · 변동성 축소 우선',
};

function likelihoodWordOf(item: { id: string; met: number; known: number; total: number }, leadId: string | null, altId: string | null): string {
  if (item.id === leadId && item.met >= 2) return '가장 유력 (중심)';
  if (item.id === leadId) return '상대 우세 (중심)';
  if (item.id === altId && item.met >= 1) return '유력 대안';
  if (item.met >= 2) return '경합 가능성';
  if (item.met === 1) return '부분 조건 충족';
  return '현재 가능성 낮음';
}

/**
 * Builds concrete upcoming-event If-Then branching tables grounded in the
 * actual upcoming calendar events and current macro baseline (no invented % odds,
 * no buy/sell orders — strictly cause→effect & general research stance per R697/R698).
 */
export function buildEventScenarioBranches(params: {
  readonly calendarAhead: readonly CalendarEvent[];
  readonly macroObj: Readonly<Record<string, unknown>>;
  readonly history: ColumnarHistory;
  readonly session: IsoDay;
}): ScenarioEventBranch[] {
  const { calendarAhead, macroObj, history, session } = params;
  const dgs10 = latestValid(history, 'dgs10', session)?.value ?? finiteOrNull(macroObj.dgs10);
  const corePce = finiteOrNull(macroObj.corePce);
  const coreCpi = finiteOrNull(macroObj.coreCpi);
  const unemp = finiteOrNull(macroObj.unemployment);
  const fedRate = finiteOrNull(macroObj.fedRate);

  const upcoming = calendarAhead
    .filter((e) => (e.kind === 'macro' || e.kind === 'central_bank') && e.importance === 'high');

  const y10Up = dgs10 != null ? `${(dgs10 + 0.05).toFixed(2)}%+` : '직전 고점';
  const y10Band =
    dgs10 != null ? `${(dgs10 - 0.05).toFixed(2)}~${(dgs10 + 0.05).toFixed(2)}%` : '현재 구간';
  const y10Down = dgs10 != null ? `${(dgs10 - 0.08).toFixed(2)}% 이하` : '직전 저점 하향 이탈';

  const out: ScenarioEventBranch[] = [];
  for (const ev of upcoming) {
    if (out.length === 3) break; // Only supported releases consume a scenario slot.
    const idLower = ev.id.toLowerCase();
    if (idLower.includes('us-pce')) {
      out.push({
        eventId: ev.id,
        eventTitle: ev.title,
        date: ev.date,
        timeKst: ev.timeKst ?? '22:30 KST',
        baselineContext: `직전 근원 PCE ${corePce != null ? `${corePce.toFixed(1)}%` : '—'} (연준 목표 2.0%) · 미국 10년물 ${dgs10 != null ? `${dgs10.toFixed(2)}%` : '—'} · 동시 발표 거시지표(성장/소비) 반응 함께 확인`,
        branches: [
          {
            id: 'pce-hot',
            outcomeLabel: '물가 예상 상회 (끈적한 인플레)',
            trigger: '근원 PCE 전월·전년비가 시장 기대를 웃돌고 서비스 물가 재가속 시',
            tone: 'bad',
            ratesFxImpact: `미 10년물 ${y10Up} 상방 돌파 및 달러(DXY) 강세 심화`,
            equitySectorImpact: '고PER 반도체·소프트웨어 추가 압박, 에너지·단기 현금성 자산 상대 방어',
            krImpact: '원/달러 상승 압력 확대 → 코스피 외국인 순매도 재개 경계',
            watchMetric: `발표 직후 10년물 ${y10Up} 안착 여부 & QQQ 21일선 사수 여부`,
            generalStance: '추격보다 금리 진정 확인 우선 · 물가 재가속 시나리오 비중 상향',
          },
          {
            id: 'pce-inline',
            outcomeLabel: '예상 부합 (불확실성 해소)',
            trigger: '근원 PCE가 컨센서스 범위 내 발표되고 유가·임금 전이 우려가 제한될 때',
            tone: 'warn',
            ratesFxImpact: `10년물 ${y10Band} 박스권 등락, DXY 숨고르기`,
            equitySectorImpact: '지수 변동성(VIX) 진정 속 50일선 위 실적 확인 주도주 중심 장세 지속',
            krImpact: '환율 진정 시 최근 조정 업종 충격 소화 및 업종별 순환매 전개',
            watchMetric: 'S&P 500·QQQ 종가 50일선 회복 여부 및 상승 종목 비율(50%+)',
            generalStance: '지수보다 50일선 위 상대강도 유지 주도주 중심 선별 관찰',
          },
          {
            id: 'pce-cool',
            outcomeLabel: '물가 예상 하회 (완화 안도)',
            trigger: '근원 PCE가 기대치를 하회하며 둔화 추세가 재확인될 때',
            tone: 'good',
            ratesFxImpact: `미 10년물 ${y10Down} 하향 이탈 및 달러 약세 전환`,
            equitySectorImpact: '성장주·반도체(SOX)·중소형주(IWM) 동반 안도 반등 및 시장 폭 확산 기대',
            krImpact: '원화 강세 전환 + 외국인 현·선물 순매수 유입 우호적',
            watchMetric: `10년물 ${y10Down} 안착 + S&P 500 50일선 돌파 + 거래량 동반 여부`,
            generalStance: '물가 둔화 시나리오 조건 충족 여부 확인 후 추세 복귀군 관심 확대',
          },
        ],
      });
    } else if (idLower.includes('us-fomc')) {
      out.push({
        eventId: ev.id,
        eventTitle: ev.title,
        date: ev.date,
        timeKst: ev.timeKst ?? '익일 04:00 KST',
        baselineContext: `현재 기준금리 ${fedRate != null ? `${fedRate.toFixed(2)}%` : '—'} · 2년물-기준금리 스프레드와 의장 기자회견 톤이 핵심`,
        branches: [
          {
            id: 'fomc-hawk',
            outcomeLabel: '매파적 기조 (고금리 장기화·추가 인상 열어둠)',
            trigger: '성명서·기자회견에서 물가 상방 위험 강조 및 완화 기대 차단 시',
            tone: 'bad',
            ratesFxImpact: '2년물 금리 급등, 수익률 곡선 평탄화, 달러 강세',
            equitySectorImpact: '밸류에이션 멀티플 압축 → 현금흐름·배당 방어주 상대 우위',
            krImpact: '미·한 금리차 확대 우려로 원화 약세 및 외국인 수급 압박',
            watchMetric: '2년물 금리 급등 폭 및 달러 인덱스(DXY) 직전 고점 돌파 여부',
            generalStance: '금리 민감 고밸류 비중 경계 · 변동성 안정 확인 우선',
          },
          {
            id: 'fomc-balanced',
            outcomeLabel: '데이터 의존 중립 (동결 + 신중 기조)',
            trigger: '기존 정책 기조 유지하며 향후 물가·고용 지표 확인 강조 시',
            tone: 'warn',
            ratesFxImpact: '금리·달러 단기 변동 후 기존 박스권 회귀',
            equitySectorImpact: '거시 영향 중립화 → 실적 시즌·업종별 펀더멘털 차별화 복귀',
            krImpact: '환율 안정 범위 내 실적·수출 모멘텀 종목 장세',
            watchMetric: '기자회견 종료 후 S&P 500 종가 방향과 VIX 추이',
            generalStance: '거시 이벤트 소화 후 실적 추정치 상향 업종 중심 점검',
          },
          {
            id: 'fomc-dove',
            outcomeLabel: '비둘기파적 완화 신호',
            trigger: '물가 둔화 진전 인정 또는 긴축 종료·유동성 안정 시사 시',
            tone: 'good',
            ratesFxImpact: '국채금리 전반 하락(특히 2년·10년물), 달러 약세',
            equitySectorImpact: '성장주·중소형주·금리 민감 섹터(부동산·바이오) 전반 반등',
            krImpact: '위험선호 회복으로 원화 강세 및 코스피 외국인 자금 유입 우호적',
            watchMetric: 'HY OAS 축소 + 시장 폭(SMA50) 50% 돌파 여부',
            generalStance: '추세 회복 확인 구간 진입 여부와 주도 섹터 교체 여부 점검',
          },
        ],
      });
    } else if (idLower.includes('kr-bok')) {
      out.push({
        eventId: ev.id,
        eventTitle: ev.title,
        date: ev.date,
        timeKst: ev.timeKst ?? '10:00 KST',
        baselineContext: '한국은행 기준금리 결정 및 환율·가계부채·수출 경기 코멘트 확인',
        branches: [
          {
            id: 'bok-hawk',
            outcomeLabel: '매파 동결 / 환율 방어 강조',
            trigger: '원/달러 변동성·물가 경계로 금리 인하 시점 지연 시사 시',
            tone: 'warn',
            ratesFxImpact: '국고채 금리 지지, 원/달러 상단 진정 압력',
            equitySectorImpact: '국내 금융·보험주 상대 견조, 내수·부동산 민감주 숨고르기',
            krImpact: '환율 안정 시 외국인 매도 진정 요인이나 내수 탄력은 제한',
            watchMetric: '결정 직후 원/달러 환율 반응 및 코스피 외국인 선물 수급',
            generalStance: '수출 대형주·금융주와 내수주 간 수급 차별화 점검',
          },
          {
            id: 'bok-neutral',
            outcomeLabel: '예상 부합 동결 · 경기/환율 균형',
            trigger: '시장 컨센서스 범위 내 결정 및 점진적 대응 시사 시',
            tone: 'warn',
            ratesFxImpact: '국고채·원화 변동 제한, 미국 금리·달러 방향 재연동',
            equitySectorImpact: '글로벌 반도체·미국장 흐름에 다시 초점 이동',
            krImpact: '코스피 방향성은 미국 기술주·환율 추이에 종속',
            watchMetric: '장중 외국인 순매수 전환 여부 및 반도체 업종 탄력',
            generalStance: '미국장-환율 연동 흐름 중심으로 국장 업종 점검',
          },
          {
            id: 'bok-dove',
            outcomeLabel: '경기 부양·완화 기조 시사',
            trigger: '내수·수출 둔화 우려로 인하 소수의견 증가 또는 완화 신호 시',
            tone: 'good',
            ratesFxImpact: '국고채 금리 하락, 다만 미·한 금리차 확대 시 원화 약세 주의',
            equitySectorImpact: '국내 성장주·바이오·내수 소비주 단기 우호적',
            krImpact: '환율 안정이 동반될 때에만 외국인 수급과 동반 랠리 가능',
            watchMetric: '원/달러 급등 없이 코스닥·내수주 거래대금 확산 여부',
            generalStance: '환율 부작용 동반 여부를 함께 보며 내수·성장주 선별 점검',
          },
        ],
      });
    } else if (idLower.includes('us-cpi') || idLower.includes('us-nfp')) {
      const isCpi = idLower.includes('us-cpi');
      out.push({
        eventId: ev.id,
        eventTitle: ev.title,
        date: ev.date,
        timeKst: ev.timeKst ?? '22:30 KST',
        baselineContext: isCpi
          ? `직전 근원 CPI ${coreCpi != null ? `${coreCpi.toFixed(1)}%` : '—'} · 주거비/슈퍼코어 추세 핵심`
          : `직전 실업률 ${unemp != null ? `${unemp.toFixed(1)}%` : '—'} · 고용 둔화 속도와 임금 상승률 동시 확인`,
        branches: [
          {
            id: `${ev.id}-hot`,
            outcomeLabel: isCpi ? '물가 예상 상회' : '고용 과열 · 임금 강세',
            trigger: isCpi ? '근원 CPI·주거비가 기대를 상회할 때' : '신규 고용·시간당 임금이 예상을 크게 웃돌 때',
            tone: 'bad',
            ratesFxImpact: '국채금리 상승 · 달러 강세 압력',
            equitySectorImpact: '금리 민감 성장주 압박, 에너지·가치주 상대 견조',
            krImpact: '원화 약세 압력 및 외국인 차익실현 경계',
            watchMetric: `10년물 ${y10Up} 돌파 여부 및 달러 인덱스`,
            generalStance: '금리 급등 진정 전까지 고밸류 추격 자제',
          },
          {
            id: `${ev.id}-inline`,
            outcomeLabel: '예상 부합 (골디락스·중립)',
            trigger: isCpi ? '컨센서스 부합하며 점진 둔화 유지 시' : '고용 완만 둔화 + 실업률 급등 없음 확인 시',
            tone: 'good',
            ratesFxImpact: '금리·환율 안정 구간 유지',
            equitySectorImpact: '주도 섹터와 실적 상향 종목 중심 추세 이어감',
            krImpact: '외국인 수급 안정 및 업종별 순환매 우호적',
            watchMetric: 'S&P 500 50일선 회복 및 시장 폭 개선',
            generalStance: '추세·실적 확인 종목 중심으로 차분히 점검',
          },
          {
            id: `${ev.id}-cool`,
            outcomeLabel: isCpi ? '물가 예상 하회 (디스인플레)' : '고용 급랭 · 실업률 상승',
            trigger: isCpi ? '근원 CPI 예상 하회 확인 시' : '고용 크게 하회하고 실업률이 0.2%p 이상 급등 시',
            tone: isCpi ? 'good' : 'bad',
            ratesFxImpact: '국채금리 하락 · 달러 약세',
            equitySectorImpact: isCpi
              ? '성장주·반도체·소형주 광범위한 안도 반등'
              : '경기침체 우려로 경기민감·소형주 약세, 채권·헬스케어·필수소비 방어',
            krImpact: isCpi ? '원화 강세·외국인 순매수 전환 우호적' : '수출 경기 우려로 한국 대형주 변동성 확대 경계',
            watchMetric: isCpi ? '시장 폭(SMA50) 반등 및 VIX 하락' : 'HY 신용 스프레드 확대 여부',
            generalStance: isCpi
              ? '완화 신호 확인과 함께 추세 전환주 점검'
              : '금리 하락보다 이익·신용 훼손 여부를 우선 점검',
          },
        ],
      });
    }
  }
  return out;
}

export function enrichScenarioSnapshot(params: {
  readonly base: ScenarioStateSnapshot | undefined;
  readonly rawScenarioFile: Record<string, unknown> | null;
  readonly calendarAhead: readonly CalendarEvent[];
  readonly macroObj: Readonly<Record<string, unknown>>;
  readonly history: ColumnarHistory;
  readonly session: IsoDay;
}): ScenarioStateSnapshot | undefined {
  const { base, rawScenarioFile, calendarAhead, macroObj, history, session } = params;
  if (!base) return undefined;

  const crossroads = isRecord(rawScenarioFile?.crossroads) ? rawScenarioFile.crossroads : null;
  const altId = nonEmptyStringOrNull(crossroads?.altId);
  const rawGuide = isRecord(rawScenarioFile?.guide) ? rawScenarioFile.guide : null;
  const robust = nonEmptyStringOrNull(rawGuide?.robust);
  const guideSituation = Array.isArray(rawGuide?.situation)
    ? rawGuide.situation.flatMap((s) => {
        if (!isRecord(s)) return [];
        const id = nonEmptyStringOrNull(s.id);
        const label = nonEmptyStringOrNull(s.label);
        const text = nonEmptyStringOrNull(s.text);
        return id && label && text ? [{ id, label, text }] : [];
      })
    : [];
  const guideHeadline = nonEmptyStringOrNull(rawGuide?.headline);

  const enrichedItems = base.items
    .map((item) => {
      const kb = SCENARIO_KNOWLEDGE[item.id];
      return {
        ...item,
        likelihoodWord: likelihoodWordOf(item, base.leadId, altId),
        transmission: kb?.transmission ?? item.implication ?? null,
        invalidation: kb?.invalidation ?? null,
        favoredApproach: kb?.favoredApproach ?? null,
      };
    })
    .sort((a, b) => {
      if (a.id === base.leadId) return -1;
      if (b.id === base.leadId) return 1;
      if (a.id === altId) return -1;
      if (b.id === altId) return 1;
      return b.met - a.met || b.known - a.known;
    });

  const eventBranches = buildEventScenarioBranches({
    calendarAhead,
    macroObj,
    history,
    session,
  });

  return {
    ...base,
    altId,
    ...(guideHeadline
      ? {
          guide: {
            headline: guideHeadline,
            robust,
            favoredActionLabel: robust ? (ROBUST_LABEL_KO[robust] ?? robust) : null,
            situation: guideSituation,
          },
        }
      : {}),
    ...(eventBranches.length > 0 ? { eventBranches } : {}),
    items: enrichedItems,
  };
}
