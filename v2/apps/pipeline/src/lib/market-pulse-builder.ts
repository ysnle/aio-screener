import { catalystTime } from './catalyst-time';
import {
  asIsoDay,
  type CalendarEvent,
  type CentralBankHeadline,
  type ColumnarHistory,
  type CrossAssetDivergence,
  type GlobalFxBoard,
  type GlobalFxItem,
  type InvestorFocusItem,
  type IsoDay,
  type MarketBreadthSnapshot,
  type MarketCheckpoint,
  type NarrativeSample,
  type PsychologyPulse,
  type RallyTracking,
  type ResearchReferenceGroup,
  type ResearchReferenceRow,
  type SovereignRateItem,
} from '@aio/contracts';
import type { V1HistoryInput } from '../history-converter';
import { latestValid, pctChangeSessionsBack, recentValidPoints, smaValid } from '../history-converter';
import { isLowQualityNoiseHeadline } from '../noise-filter';
import { finiteOrNull, isRecord, nonEmptyStringOrNull, roundTo } from './fs-utils';

function deltaAbsSessionsBack(
  history: ColumnarHistory,
  key: string,
  sessionsBack: number,
  through: IsoDay,
): number | null {
  const pts = recentValidPoints(history, key, sessionsBack + 1, through);
  if (pts.length < sessionsBack + 1) return null;
  return pts[pts.length - 1]!.value - pts[0]!.value;
}

function fmtSignedPct(v: number | null, digits = 1): string | null {
  if (v === null || !Number.isFinite(v)) return null;
  return `${v > 0 ? '+' : ''}${v.toFixed(digits)}%`;
}

function fmtSignedBp(v: number | null): string | null {
  if (v === null || !Number.isFinite(v)) return null;
  const bp = Math.round(v);
  return `${bp > 0 ? '+' : ''}${bp}bp`;
}

export function buildRallyTracking(v1History: V1HistoryInput, through: IsoDay): RallyTracking {
  const rows = (v1History.rows ?? [])
    .filter((r) => isRecord(r))
    .map((r) => ({
      date: asIsoDay(r.date),
      rallyPhase: finiteOrNull(r.rallyPhase),
      rallyDay: finiteOrNull(r.rallyDay),
      followThroughDay: finiteOrNull(r.followThroughDay),
      distributionDays: finiteOrNull(r.distributionDays),
    }))
    .filter((r): r is { date: IsoDay; rallyPhase: number | null; rallyDay: number | null; followThroughDay: number | null; distributionDays: number | null } =>
      r.date !== null && r.date <= through,
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  let latest: (typeof rows)[number] | null = null;
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    if (rows[i]!.rallyPhase !== null || rows[i]!.distributionDays !== null) {
      latest = rows[i]!;
      break;
    }
  }

  let lastFtdDate: IsoDay | null = null;
  let baseLowDate: IsoDay | null = null;
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const r = rows[i]!;
    if (!lastFtdDate && r.followThroughDay === 1) {
      lastFtdDate = r.date;
    }
    if (!baseLowDate && r.rallyDay === 0) {
      baseLowDate = r.date;
    }
    if (lastFtdDate && baseLowDate) break;
  }

  const phaseNum = latest?.rallyPhase ?? 0;
  const phase: RallyTracking['phase'] =
    phaseNum === 2 ? 'confirmed' : phaseNum === 1 ? 'attempt' : 'none';
  const rallyDay = latest?.rallyDay !== null && latest?.rallyDay !== undefined ? Math.max(0, Math.round(latest.rallyDay)) : null;
  const distributionDays =
    latest?.distributionDays !== null && latest?.distributionDays !== undefined
      ? Math.max(0, Math.round(latest.distributionDays))
      : null;

  const phaseLabel =
    phase === 'confirmed'
      ? '반등 확인(FTD 이후)'
      : phase === 'attempt'
        ? '반등 시도(FTD 대기)'
        : '일반 국면';

  const summaryParts: string[] = [];
  if (phase === 'confirmed') {
    summaryParts.push(
      `저점 이후 ${rallyDay ?? '—'}일째로, 직전 확인 상승일(FTD)${lastFtdDate ? `(${lastFtdDate})` : ''}이 기록됐습니다.`,
    );
  } else if (phase === 'attempt') {
    summaryParts.push(`저점 이후 ${rallyDay ?? '—'}일째 반등 시도 중이며, 거래량 동반 +1.25% 이상 상승(FTD)이 아직 없습니다.`);
  } else {
    summaryParts.push('현재 진행 중인 하락 후 반등 시도 카운트가 없습니다.');
  }

  if (distributionDays !== null) {
    if (distributionDays >= 6) {
      summaryParts.push(`최근 25거래일 분배일이 ${distributionDays}일로 많아 추격 매수보다 방어·선별 확인이 우선입니다.`);
    } else if (distributionDays >= 4) {
      summaryParts.push(`분배일이 ${distributionDays}일로 경계 구간입니다.`);
    } else {
      summaryParts.push(`분배일은 ${distributionDays}일로 매도 압력이 제한적입니다.`);
    }
  }

  return {
    phase,
    phaseLabel,
    rallyDay,
    distributionDays,
    lastFtdDate,
    baseLowDate,
    asOf: latest?.date ?? null,
    summary: summaryParts.join(' '),
  };
}

export function buildCrossAssetDivergence(
  history: ColumnarHistory,
  macroObj: Record<string, unknown>,
  through: IsoDay,
): CrossAssetDivergence {
  const spx5d = pctChangeSessionsBack(history, 'spx', 5, through);
  const spx20d = pctChangeSessionsBack(history, 'spx', 20, through);
  const vix = latestValid(history, 'vix', through)?.value ?? null;
  const vix5d = deltaAbsSessionsBack(history, 'vix', 5, through);
  const vix20d = deltaAbsSessionsBack(history, 'vix', 20, through);
  const dgs3m = latestValid(history, 'dgs3mo', through)?.value ?? finiteOrNull(macroObj.dgs3mo);
  const dgs3m20d = deltaAbsSessionsBack(history, 'dgs3mo', 20, through);
  const dgs2 = latestValid(history, 'dgs2', through)?.value ?? finiteOrNull(macroObj.dgs2);
  const dgs2_20d = deltaAbsSessionsBack(history, 'dgs2', 20, through);
  const dgs10 = latestValid(history, 'dgs10', through)?.value ?? finiteOrNull(macroObj.dgs10);
  const dgs10_5d = deltaAbsSessionsBack(history, 'dgs10', 5, through);
  const dgs10_20d = deltaAbsSessionsBack(history, 'dgs10', 20, through);
  const dxy = latestValid(history, 'dxy', through)?.value ?? null;
  const dxy5d = pctChangeSessionsBack(history, 'dxy', 5, through);
  const dxy20d = pctChangeSessionsBack(history, 'dxy', 20, through);
  const wti = latestValid(history, 'wti', through)?.value ?? null;
  const wti5d = pctChangeSessionsBack(history, 'wti', 5, through);
  const wti20d = pctChangeSessionsBack(history, 'wti', 20, through);
  const brent = latestValid(history, 'brent', through)?.value ?? null;
  const gold = latestValid(history, 'gold', through)?.value ?? null;
  const gold5d = pctChangeSessionsBack(history, 'gold', 5, through);
  const gold20d = pctChangeSessionsBack(history, 'gold', 20, through);
  const bei10y = latestValid(history, 'bei10y', through)?.value ?? finiteOrNull(macroObj.breakeven10);
  const f5y5 = latestValid(history, 'fiveYearForward', through)?.value ?? null;
  const tp10 = latestValid(history, 'termPremium10', through)?.value ?? null;
  const tp20d = deltaAbsSessionsBack(history, 'termPremium10', 20, through);

  const equityUp = (spx5d ?? 0) > 0.5 || (spx20d ?? 0) > 0.5;
  const ratesTight = (dgs10 !== null && dgs10 >= 4.85) || (dgs10_20d !== null && dgs10_20d >= 0.15);
  const dxyStrong = (dxy !== null && dxy >= 105) || (dxy20d !== null && dxy20d >= 1.5);
  const oilHot = (wti !== null && wti >= 78) || (wti20d !== null && wti20d >= 6);

  const headwinds = [ratesTight, dxyStrong, oilHot].filter(Boolean).length;
  const status: CrossAssetDivergence['status'] =
    equityUp && headwinds >= 2
      ? 'diverging'
      : headwinds >= 3
        ? 'stressed'
        : 'aligned';

  const headline =
    status === 'diverging'
      ? '주가는 반등하나 채권·달러·유가 신호는 엇갈림'
      : status === 'stressed'
        ? '금리·달러·유가 동시 부담 국면'
        : '주식과 교차자산 방향이 비교적 일치';

  const summaryParts: string[] = [];
  if (spx5d !== null) summaryParts.push(`S&P 500 5일 ${fmtSignedPct(spx5d)}`);
  if (dgs10 !== null) summaryParts.push(`10년물 ${dgs10.toFixed(2)}%`);
  if (dxy !== null) summaryParts.push(`DXY ${dxy.toFixed(2)}`);
  if (wti !== null) summaryParts.push(`WTI $${wti.toFixed(1)}`);
  const summary =
    status === 'diverging'
      ? `${summaryParts.join(' · ')} — 위험자산 반등과 별개로 금리·달러·유가에서 긴축 경계감이 남아 있어 지속성을 확인해야 합니다.`
      : `${summaryParts.join(' · ')} — 교차자산 간 금융여건 신호를 함께 점검합니다.`;

  const dgs3m5d = deltaAbsSessionsBack(history, 'dgs3mo', 5, through);
  const dgs2_5d = deltaAbsSessionsBack(history, 'dgs2', 5, through);

  const signals: CrossAssetDivergence['signals'] = [
    {
      id: 'dgs3mo',
      label: '미국채 3개월',
      valueText: dgs3m !== null ? `${dgs3m.toFixed(2)}%` : '—',
      delta5dText: fmtSignedBp(dgs3m5d !== null ? dgs3m5d * 100 : null),
      delta20dText: fmtSignedBp(dgs3m20d !== null ? dgs3m20d * 100 : null),
      tone: dgs3m20d !== null && dgs3m20d > 0.1 ? 'bad' : 'muted',
      reading: dgs3m20d !== null && dgs3m20d > 0.1 ? '단기 정책금리 경계 상승' : '단기물 박스권',
    },
    {
      id: 'dgs2',
      label: '미국채 2년',
      valueText: dgs2 !== null ? `${dgs2.toFixed(2)}%` : '—',
      delta5dText: fmtSignedBp(dgs2_5d !== null ? dgs2_5d * 100 : null),
      delta20dText: fmtSignedBp(dgs2_20d !== null ? dgs2_20d * 100 : null),
      tone: dgs2_20d !== null && dgs2_20d > 0.15 ? 'bad' : dgs2 !== null && dgs2 > 4.7 ? 'warn' : 'muted',
      reading: dgs2 !== null && dgs2 > 4.7 ? '인상·고금리 장기화 반영' : '정책 민감도 안정',
    },
    {
      id: 'dgs10',
      label: '미국채 10년',
      valueText: dgs10 !== null ? `${dgs10.toFixed(2)}%` : '—',
      delta5dText: fmtSignedBp(dgs10_5d !== null ? dgs10_5d * 100 : null),
      delta20dText: fmtSignedBp(dgs10_20d !== null ? dgs10_20d * 100 : null),
      tone: dgs10 !== null && dgs10 >= 5.0 ? 'bad' : dgs10 !== null && dgs10 >= 4.85 ? 'warn' : 'good',
      reading: dgs10 !== null && dgs10 >= 5.0 ? '5.0% 상회 — 밸류 압박' : dgs10 !== null && dgs10 >= 4.85 ? '5.0% 임계 테스트' : '할인율 부담 제한',
    },
    {
      id: 'dxy',
      label: '달러 인덱스(DXY)',
      valueText: dxy !== null ? dxy.toFixed(2) : '—',
      delta5dText: fmtSignedPct(dxy5d, 2),
      delta20dText: fmtSignedPct(dxy20d, 2),
      tone: dxy !== null && dxy >= 106 ? 'bad' : dxy !== null && dxy >= 104 ? 'warn' : 'good',
      reading: dxy !== null && dxy >= 106 ? '강달러 저항선 압박' : '글로벌 유동성 무난',
    },
    {
      id: 'wti',
      label: 'WTI 원유',
      valueText: wti !== null ? `$${wti.toFixed(2)}` : '—',
      delta5dText: fmtSignedPct(wti5d, 1),
      delta20dText: fmtSignedPct(wti20d, 1),
      tone: wti !== null && wti >= 80 ? 'bad' : wti !== null && wti >= 75 ? 'warn' : 'good',
      reading: wti !== null && wti >= 80 ? '$80 돌파 — 물가 전이 경계' : '에너지 물가 압력 보통',
    },
    {
      id: 'gold',
      label: '금 선물',
      valueText: gold !== null ? `$${gold.toFixed(0)}` : '—',
      delta5dText: fmtSignedPct(gold5d, 1),
      delta20dText: fmtSignedPct(gold20d, 1),
      tone: gold20d !== null && gold20d < -3 ? 'warn' : 'muted',
      reading: gold20d !== null && gold20d < -3 ? '실질금리 상승 부담 반영' : '안전자산 수요 유지',
    },
    {
      id: 'vix',
      label: 'VIX 변동성',
      valueText: vix !== null ? vix.toFixed(2) : '—',
      delta5dText: vix5d !== null ? `${vix5d > 0 ? '+' : ''}${vix5d.toFixed(1)}` : null,
      delta20dText: vix20d !== null ? `${vix20d > 0 ? '+' : ''}${vix20d.toFixed(1)}` : null,
      tone: vix !== null && vix >= 25 ? 'bad' : vix !== null && vix > 18 ? 'warn' : 'good',
      reading: vix !== null && vix < 17 ? '17 하회 — 안정 구간' : vix !== null && vix < 20 ? '17 지지선 테스트 중' : '경계 변동성 구간',
    },
  ];

  const chainVerdict =
    oilHot && ratesTight
      ? '유가 강세와 높은 10년물이 동시에 유지되어 기대인플레·텀프리미엄을 통한 금리 상방 위험이 열려 있습니다.'
      : oilHot
        ? '유가가 높은 수준이나 장기금리 급등 전이는 아직 제한적입니다. BEI·텀프리미엄 동반 상승 여부를 주시합니다.'
        : ratesTight
          ? '유가보다 재정·통화 긴축 요인이 10년물 상방 압력을 주도하고 있습니다.'
          : '유가→기대인플레→장기금리 연쇄 압력이 뚜렷하지 않습니다.';

  return {
    status,
    headline,
    summary,
    signals,
    oilToYieldChain: {
      wti: wti !== null ? roundTo(wti, 2) : null,
      brent: brent !== null ? roundTo(brent, 2) : null,
      bei10y: bei10y !== null ? roundTo(bei10y, 2) : null,
      fiveYearForward: f5y5 !== null ? roundTo(f5y5, 2) : null,
      termPremium10: tp10 !== null ? roundTo(tp10, 2) : null,
      us10y: dgs10 !== null ? roundTo(dgs10, 2) : null,
      wtiChg20dPct: wti20d !== null ? roundTo(wti20d, 1) : null,
      us10yChg20dBp: dgs10_20d !== null ? Math.round(dgs10_20d * 100) : null,
      tpChg20dBp: tp20d !== null ? Math.round(tp20d * 100) : null,
      chainVerdict,
    },
  };
}

export function buildCheckpoints(params: {
  readonly session: IsoDay;
  readonly history: ColumnarHistory;
  readonly rallyTracking: RallyTracking;
  readonly breadth: MarketBreadthSnapshot;
  readonly crossAsset: CrossAssetDivergence;
  readonly calendarAhead: readonly CalendarEvent[];
}): MarketCheckpoint[] {
  const { session, history, rallyTracking, breadth, crossAsset, calendarAhead } = params;
  const closeValue = (key: string) => {
    const point = latestValid(history, key, session);
    return point?.asOf === session ? point.value : null;
  };
  const spx = closeValue('spx');
  const spx200 = smaValid(history, 'spx', 200, session);
  const vix = closeValue('vix');
  const yieldPoint = latestValid(history, 'dgs10', session);
  const dgs10 = yieldPoint?.value ?? null;
  const dxy = closeValue('dxy');
  const wti = closeValue('wti');
  const sp500Card = breadth.indices.find((i) => i.id === 'sp500');
  const bothPct = sp500Card?.bothSma50And200Pct ?? null;

  const nextMacro = calendarAhead.find((e) => (e.kind === 'macro' || e.kind === 'central_bank') && e.importance === 'high');

  const items: MarketCheckpoint[] = [
    {
      id: 'cp-ftd',
      label: '반등 확인(FTD) · 분배일',
      category: '추세 전환',
      currentValue: `${rallyTracking.phaseLabel}${rallyTracking.distributionDays !== null ? ` · 분배 ${rallyTracking.distributionDays}일` : ''}`,
      threshold: '반등 확인 및 최근 25거래일 중 분배일 4일 이하',
      status:
        rallyTracking.distributionDays === null || rallyTracking.asOf !== session ? 'missing'
        : rallyTracking.distributionDays >= 6
          ? 'alert'
          : rallyTracking.phase === 'confirmed' && rallyTracking.distributionDays <= 4
            ? 'pass'
            : 'watch',
      detail:
        rallyTracking.rallyDay !== null
          ? `저점 후 ${rallyTracking.rallyDay}일째${rallyTracking.lastFtdDate ? ` · 직전 FTD ${rallyTracking.lastFtdDate}` : ''}`
          : '기관 매집·분배 압력 추적',
      linkTo: '/market?tab=regime',
    },
    {
      id: 'cp-spx-200',
      label: 'S&P 500 · 200일선 회복',
      category: '지수 레벨',
      currentValue: spx !== null ? `${spx.toFixed(0)}pt` : '—',
      threshold: spx200 !== null ? `200일선 ${spx200.toFixed(0)}pt` : '200일선 상회',
      status:
        spx !== null && spx200 !== null
          ? spx >= spx200
            ? 'pass'
            : spx >= spx200 * 0.97
              ? 'watch'
              : 'alert'
          : 'missing',
      detail:
        spx !== null && spx200 !== null
          ? `200일선 대비 ${(((spx - spx200) / spx200) * 100).toFixed(1)}%`
          : '장기 추세선 복귀 여부',
      linkTo: '/market?tab=indices',
    },
    {
      id: 'cp-breadth-both',
      label: '50·200일선 동시 상회 비율',
      category: '시장 폭',
      currentValue: bothPct !== null ? `${bothPct.toFixed(1)}%` : '—',
      threshold: '50% 이상 통과 · 30% 미만 주의',
      status:
        bothPct === null ? 'missing' : bothPct >= 50 ? 'pass' : bothPct >= 30 ? 'watch' : 'alert',
      detail: `S&P 500 구성 종목 기준 (SMA50 ${sp500Card?.sma50Pct?.toFixed(1) ?? '—'}%)`,
      linkTo: '/market?tab=breadth',
    },
    {
      id: 'cp-vix',
      label: 'VIX 변동성 하향 안정',
      category: '심리·변동성',
      currentValue: vix !== null ? vix.toFixed(2) : '—',
      threshold: '17 미만 통과 · 22 이상 주의',
      status: vix === null ? 'missing' : vix < 17 ? 'pass' : vix < 22 ? 'watch' : 'alert',
      detail: vix !== null && vix < 17 ? '위험회피 해소 구간' : vix !== null && vix < 22 ? '17pt 지지선 하향 이탈 대기' : '고변동성 경계 구간',
      linkTo: '/market?tab=sentiment',
    },
    {
      id: 'cp-us10y',
      label: '미국채 10년물 금리',
      category: '금리·할인율',
      currentValue: dgs10 !== null ? `${dgs10.toFixed(2)}%` : '—',
      threshold: '4.75% 미만 통과 · 5% 이상 주의',
      status: dgs10 === null ? 'missing' : dgs10 < 4.75 ? 'pass' : dgs10 < 5.0 ? 'watch' : 'alert',
      detail: crossAsset.oilToYieldChain?.us10yChg20dBp != null ? `20거래일 ${fmtSignedBp(crossAsset.oilToYieldChain.us10yChg20dBp)}` : '5% 돌파 시 고PER 압박',
      linkTo: '/market?tab=macro',
    },
    {
      id: 'cp-dxy',
      label: '달러 인덱스(DXY)',
      category: '외환·유동성',
      currentValue: dxy !== null ? dxy.toFixed(2) : '—',
      threshold: '104 이하 통과 · 105 초과 주의',
      status: dxy === null ? 'missing' : dxy <= 104 ? 'pass' : dxy <= 105 ? 'watch' : 'alert',
      detail: dxy !== null && dxy > 105 ? '강달러 저항선(105) 상회 상태' : '신흥국·미국 대형주 환율 부담 제한',
      linkTo: '/market?tab=macro',
    },
    {
      id: 'cp-wti',
      label: 'WTI 원유 · 물가 전이',
      category: '원자재',
      currentValue: wti !== null ? `$${wti.toFixed(1)}` : '—',
      threshold: '75달러 미만 통과 · 80달러 이상 주의',
      status: wti === null ? 'missing' : wti < 75 ? 'pass' : wti < 80 ? 'watch' : 'alert',
      detail: crossAsset.oilToYieldChain?.chainVerdict ?? '에너지발 인플레 압력 확인',
      linkTo: '/market?tab=macro',
    },
    {
      id: 'cp-event',
      label: '다음 핵심 거시 일정',
      category: '이벤트',
      currentValue: nextMacro ? `${nextMacro.date.slice(5)} ${nextMacro.title}` : '임박한 고중요 일정 없음',
      threshold: nextMacro?.timeKst ?? '발표 전후 변동성 주의',
      status: nextMacro ? 'watch' : 'missing',
      detail: nextMacro?.consensus ? `컨센서스 ${nextMacro.consensus}` : nextMacro?.detail ?? '공식 발표 일정 확인',
      linkTo: '/today',
    },
  ];

  return items.map(item => {
    if (item.status === 'missing') return { ...item, currentValue: '—',
      detail: item.id === 'cp-event' ? '확인된 주요 일정 없음' : '판정에 필요한 자료 부족' };
    if (item.id === 'cp-us10y' && yieldPoint && yieldPoint.asOf !== session) {
      return { ...item, detail: yieldPoint.asOf + ' 관측 · ' + item.detail };
    }
    return item;
  });
}

const POSITIVE_WORDS = [
  'rally', 'rallies', 'surge', 'surges', 'gain', 'gains', 'rise', 'rises', 'rebound', 'rebounds',
  'boost', 'beat', 'beats', 'record', 'upgrade', 'optimism', 'recovery', 'ease', 'eases',
  'easing', 'cooling', 'strong', 'breakout', 'tops', 'raises guidance', 'bullish', 'confidence',
  '반등', '상승', '급등', '돌파', '회복', '상회', '호조', '신고가', '완화', '신뢰', '강세', '사상 최대', '기대', '순매수',
];

const NEGATIVE_WORDS = [
  'fall', 'falls', 'drop', 'drops', 'slump', 'plunge', 'selloff', 'sell-off', 'tumble', 'tumbles', 'fear',
  'risk', 'warn', 'warning', 'downgrade', 'miss', 'misses', 'cut', 'cuts', 'stall', 'stalls',
  'weak', 'tighten', 'tightening', 'inflation', 'spike', 'tariff', 'restriction', 'war', 'geopolitical',
  'default', 'stress', 'concern', 'drag', 'pressure', 'bubble', 'bearish', 'recession', 'layoff', 'delay',
  'undermine', 'undermines', 'erode', 'erodes', 'shatter', 'shatters', 'weigh', 'weighs', 'curb', 'curbs',
  '하락', '급락', '부담', '우려', '둔화', '위험', '긴축', '규제', '갈등', '경계', '실망', '약세', '압박',
  '축소', '하회', '충격', '인상', '무너뜨리', '무너져', '무너졌', '훼손', '꺾', '반납', '이탈', '급감', '매도', '하향',
];

const NEGATION_FLIP_RE =
  /무너뜨리|무너져|무너졌|훼손|꺾[이였었]|반납|지우[며고]|실패|위협|발목|주춤|냉각|\b(?:undermin(?:e|es|ed|ing)|erod(?:e|es|ed|ing)|shatter(?:s|ed|ing)?|derail(?:s|ed|ing)?|dampen(?:s|ed|ing)?|erase(?:s|d)?|fail(?:s|ed|ing)?|stall(?:s|ed|ing)?|weigh(?:s|ed|ing)?\s+on|hits?\s+confidence|dents?)\b/i;

function matchesSentimentWord(text: string, word: string): boolean {
  if (/^[a-z0-9 -]+$/i.test(word)) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(text);
  }
  return text.includes(word);
}

/**
 * Negation-aware headline sentiment scorer so destructive framing of positive nouns
 * (e.g., "시장 변동성이 미국 소비자 신뢰 회복을 무너뜨리고 있다") is classified negative.
 */
export function scoreHeadlineSentiment(rawText: string): { pos: number; neg: number; sign: -1 | 0 | 1 } {
  const lower = rawText.toLowerCase();
  let pos = 0;
  let neg = 0;
  for (const w of POSITIVE_WORDS) if (matchesSentimentWord(lower, w)) pos += 1;
  for (const w of NEGATIVE_WORDS) if (matchesSentimentWord(lower, w)) neg += 1;
  if (NEGATION_FLIP_RE.test(lower)) {
    // Flip positive noun hits that sit inside a destructive/negating predicate.
    neg += Math.max(1, pos);
    pos = 0;
  }
  const sign: -1 | 0 | 1 = pos > neg ? 1 : neg > pos ? -1 : 0;
  return { pos, neg, sign };
}

const FOCUS_BUCKETS: readonly {
  readonly id: string;
  readonly topic: string;
  readonly re: RegExp;
  readonly bullCase: string;
  readonly bearCase: string;
  readonly nextTrigger: string;
}[] = [
  {
    id: 'ai-capex-semis',
    topic: 'AI 설비투자 · 반도체 실적',
    re: /\b(ai|nvidia|nvda|micron|mu|chip|chips|semi|semiconductor|gpu|hbm|data ?center|hyperscaler|oracle|orcl|broadcom|avgo|amd|tsmc|capex|token)\b|인공지능|반도체|엔비디아|마이크론|데이터센터|클라우드|HBM/i,
    bullCase: '대만 공급망 월간 매출과 하이퍼스케일러 주문이 이어지며 실적 상향 흐름이 유지될 때',
    bearCase: '컨센서스를 넘겨도 가이던스·마진 눈높이에 못 미치거나 CapEx 대비 FCF 부담이 부각될 때',
    nextTrigger: 'AI 공급망 대장주(NVDA·MU·AVGO) 핵심 이평선 사수 및 빅테크 분기 CapEx 가이던스',
  },
  {
    id: 'inflation-fed',
    topic: '물가 · 연준 통화정책',
    re: /\b(fed|fomc|powell|cpi|pce|ppi|inflation|rate|rates|hike|cut|boj|ecb|central bank|treasury)\b|연준|금리|물가|인플레|PCE|CPI|긴축|FOMC|한은/i,
    bullCase: '근원 물가가 예상 수준 이하로 진정되며 추가 긴축·할인율 압력이 꺾일 때',
    bearCase: '에너지·서비스 물가가 재가속해 글로벌 긴축 동조화와 장기금리 5% 안착으로 번질 때',
    nextTrigger: '다가오는 PCE·CPI 공식 발표 및 2년물-기준금리 스프레드 변화',
  },
  {
    id: 'energy-geo',
    topic: '유가 · 지정학 · 무역규제',
    re: /\b(oil|wti|brent|opec|iran|hormuz|tariff|tariffs|china|sanction|export|geopolitical|war|middle east|congress|regulation)\b|유가|원유|중동|관세|수출규제|중국|규제|지정학/i,
    bullCase: '공급 차질 우려가 진정되고 WTI가 $75~80 아래로 안정되며 물가 전이가 차단될 때',
    bearCase: '지정학 프리미엄으로 유가가 급등하고 수출·AI 규제가 동시 심화될 때',
    nextTrigger: 'WTI $80 공방 및 의회·행정부 대중·AI 규제 발표',
  },
  {
    id: 'credit-funding',
    topic: '신용 · 데이터센터 자금조달',
    re: /\b(credit|bond|yield|spread|oas|debt|cds|loan|financing|private credit|liquidity|auction)\b|신용|회사채|국채|경매|부채|자금조달|스프레드|대출/i,
    bullCase: '국채 경매 수요가 양호하고 HY OAS가 400bp 이하에서 안정 유지될 때',
    bearCase: '개별 빅테크·AI 인프라 부채 비용이 치솟고 신용 스프레드가 추세적으로 확대될 때',
    nextTrigger: '미국채 10년물 입찰 응찰률·HY OAS 400bp 돌파 여부',
  },
  {
    id: 'breadth-volatility',
    topic: '시장 폭 · 반등 지속성',
    re: /\b(rally|breadth|vix|volatility|s&p|nasdaq|russell|small ?cap|rotation|equal weight|earnings season|santa|positioning|opex|witching)\b|반등|시장 폭|변동성|VIX|만기|순환매|소형주|코스피|코스닥/i,
    bullCase: 'VIX 17 하회와 함께 50·200일선 동시 상회 종목 비율이 50% 이상으로 확산될 때',
    bearCase: '소수 대형주 숏커버만 이어진 뒤 분배일 증가로 저점을 재이탈할 때',
    nextTrigger: 'FTD 이후 분배일 누적 및 S&P 500·나스닥·러셀 50일선 동시 회복',
  },
];

export function buildPsychologyPulse(params: {
  readonly v1Data: Record<string, unknown>;
  readonly v1MarketDay: { readonly facts?: readonly Record<string, unknown>[] } | null;
  readonly history: ColumnarHistory;
  readonly session: IsoDay;
}): PsychologyPulse {
  const { v1Data, v1MarketDay, history, session } = params;

  // 1. Fear & Greed with 6-month history (~126 points)
  const fgRaw = isRecord(v1Data.fearGreed) ? v1Data.fearGreed : null;
  const fgHistRaw = Array.isArray(fgRaw?.history) ? fgRaw.history : [];
  const fgHist = fgHistRaw
    .map((h) => {
      if (!isRecord(h)) return null;
      const d = asIsoDay(typeof h.observedAt === 'string' ? h.observedAt.slice(0, 10) : h.date);
      const s = finiteOrNull(h.score);
      if (!d || s === null) return null;
      return { date: d, score: roundTo(s, 1) };
    })
    .filter((x): x is { date: IsoDay; score: number } => x !== null)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-126);

  const fgScore = finiteOrNull(fgRaw?.score);
  const fearDay = asIsoDay(nonEmptyStringOrNull(fgRaw?.asOf)?.slice(0, 10));
  const fearGreed =
    fearDay && fgScore !== null
      ? {
          score: roundTo(fgScore, 1),
          rating: nonEmptyStringOrNull(fgRaw?.rating) ?? 'neutral',
          asOf: fearDay,
          previousScore: finiteOrNull(fgRaw?.previousScore) !== null ? roundTo(finiteOrNull(fgRaw?.previousScore)!, 1) : null,
          previousWeek: finiteOrNull(fgRaw?.previousWeek) !== null ? roundTo(finiteOrNull(fgRaw?.previousWeek)!, 1) : null,
          history: fgHist,
        }
      : null;

  // 2. AAII survey
  const surveysRaw = isRecord(v1Data.marketSurveys) ? v1Data.marketSurveys : null;
  const aaiiRaw = isRecord(surveysRaw?.aaii) ? surveysRaw.aaii : null;
  const bull = finiteOrNull(aaiiRaw?.bullish);
  const bear = finiteOrNull(aaiiRaw?.bearish);
  const neut = finiteOrNull(aaiiRaw?.neutral);
  const surveyDay = asIsoDay(aaiiRaw?.observedAt) ?? asIsoDay(aaiiRaw?.asOf);
  const aaii =
    surveyDay && bull !== null && bear !== null && neut !== null
      ? {
          asOf: surveyDay,
          bullish: roundTo(bull, 1),
          neutral: roundTo(neut, 1),
          bearish: roundTo(bear, 1),
          spread: roundTo(bull - bear, 1),
        }
      : null;

  // 3. Volatility Term Structure (VIX9D / VIX / VIX3M + VVIX + MOVE + SKEW)
  const vix = latestValid(history, 'vix', session)?.value ?? null;
  const vix9d = latestValid(history, 'vix9d', session)?.value ?? null;
  const vix3m = latestValid(history, 'vix3m', session)?.value ?? null;
  const vvix = latestValid(history, 'vvix', session)?.value ?? null;
  const move = latestValid(history, 'move', session)?.value ?? null;
  const skew = latestValid(history, 'skew', session)?.value ?? null;
  let termState: PsychologyPulse['volStructure']['termState'] = 'unknown';
  let termLabel = '기간구조 자료 없음';
  if (vix !== null && vix3m !== null && vix3m > 0) {
    const ratio = vix / vix3m;
    if (ratio >= 1.02) {
      termState = 'backwardation';
      termLabel = `역전(백워데이션 ${ratio.toFixed(2)}) — 단기 공포 급등`;
    } else if (ratio >= 0.96) {
      termState = 'flat';
      termLabel = `평탄(${ratio.toFixed(2)}) — 경계 중립`;
    } else {
      termState = 'contango';
      termLabel = `정상(콘탱고 ${ratio.toFixed(2)}) — 단기 공포 진정`;
    }
  }

  // 4. Verified Headline Narrative Tug-of-War & Investor Focus Clustering
  const seen = new Set<string>();
  const corpus: Array<{ headline: string; rawText: string; source: string; date: string | null; category: string; url?: string }> = [];

  for (const fact of v1MarketDay?.facts ?? []) {
    if (fact.kind !== 'headline') continue;
    const titleKo = nonEmptyStringOrNull(fact.titleKo);
    const titleEn = nonEmptyStringOrNull(fact.title);
    const headline = titleKo ?? titleEn;
    if (!headline || isLowQualityNoiseHeadline(headline) || (titleEn && isLowQualityNoiseHeadline(titleEn))) continue;
    const norm = headline.toLowerCase().slice(0, 60);
    if (seen.has(norm)) continue;
    seen.add(norm);
    const src = isRecord(fact.src) ? fact.src : null;
    const url = nonEmptyStringOrNull(src?.link);
    corpus.push({
      headline,
      rawText: `${titleKo ?? ''} ${titleEn ?? ''}`.toLowerCase(),
      source: nonEmptyStringOrNull(src?.source) ?? 'Market Wire',
      date: catalystTime(fact, 'ledger').publishedAt?.slice(0, 10) ?? null,
      category: Array.isArray(fact.topics) && typeof fact.topics[0] === 'string' ? fact.topics[0] : 'market',
      ...(url && /^https?:\/\//i.test(url) ? { url } : {}),
    });
  }

  const newsRows = [
    ...(Array.isArray(v1Data.news) ? v1Data.news : []),
    ...(Array.isArray(v1Data.newsIntraday) ? v1Data.newsIntraday : []),
  ];
  for (const raw of newsRows) {
    if (!isRecord(raw)) continue;
    const titleKo = nonEmptyStringOrNull(raw.titleKo);
    const titleEn = nonEmptyStringOrNull(raw.title);
    const headline = titleKo ?? titleEn;
    if (!headline || isLowQualityNoiseHeadline(headline) || (titleEn && isLowQualityNoiseHeadline(titleEn))) continue;
    const norm = headline.toLowerCase().slice(0, 60);
    if (seen.has(norm)) continue;
    seen.add(norm);
    const url = nonEmptyStringOrNull(raw.link);
    corpus.push({
      headline,
      rawText: `${titleKo ?? ''} ${titleEn ?? ''}`.toLowerCase(),
      source: nonEmptyStringOrNull(raw.source) ?? 'Wire',
      date: catalystTime(raw, 'article').publishedAt?.slice(0, 10) ?? asIsoDay(raw.pubDate),
      category: nonEmptyStringOrNull(raw.topic) ?? 'market',
      ...(url && /^https?:\/\//i.test(url) ? { url } : {}),
    });
  }

  let posCount = 0;
  let negCount = 0;
  let neuCount = 0;
  const posHits: Array<{ score: number; sample: NarrativeSample }> = [];
  const negHits: Array<{ score: number; sample: NarrativeSample }> = [];
  const bucketCounts = new Map<string, { total: number; pos: number; neg: number }>();

  for (const item of corpus) {
    const { pos: p, neg: n, sign: itemSign } = scoreHeadlineSentiment(item.rawText);

    const sample: NarrativeSample = {
      headline: item.headline,
      source: item.source,
      date: asIsoDay(item.date),
      category: item.category,
      ...(item.url ? { url: item.url } : {}),
    };

    if (itemSign > 0) {
      posCount += 1;
      posHits.push({ score: p - n, sample });
    } else if (itemSign < 0) {
      negCount += 1;
      negHits.push({ score: n - p, sample });
    } else {
      neuCount += 1;
    }

    for (const b of FOCUS_BUCKETS) {
      if (b.re.test(item.rawText)) {
        const cur = bucketCounts.get(b.id) ?? { total: 0, pos: 0, neg: 0 };
        cur.total += 1;
        if (itemSign > 0) cur.pos += 1;
        if (itemSign < 0) cur.neg += 1;
        bucketCounts.set(b.id, cur);
      }
    }
  }

  const total = corpus.length;
  const posPct = total > 0 ? roundTo((posCount / total) * 100, 1) : 0;
  const negPct = total > 0 ? roundTo((negCount / total) * 100, 1) : 0;
  const neuPct = total > 0 ? roundTo((neuCount / total) * 100, 1) : 0;
  const polarTotal = posCount + negCount;
  const balanceScore = polarTotal > 0 ? Math.round(((posCount - negCount) / polarTotal) * 100) : 0;
  const stanceLabel =
    balanceScore >= 25
      ? '회복·낙관 내러티브 우세'
      : balanceScore <= -25
        ? '공포·경계 내러티브 우세'
        : '낙관·경계 내러티브 팽팽';

  posHits.sort((a, b) => b.score - a.score);
  negHits.sort((a, b) => b.score - a.score);

  const investorFocus: InvestorFocusItem[] = FOCUS_BUCKETS.map((b) => {
    const stat = bucketCounts.get(b.id) ?? { total: 0, pos: 0, neg: 0 };
    const tone: InvestorFocusItem['tone'] =
      stat.pos > stat.neg + 2 ? 'positive' : stat.neg > stat.pos + 2 ? 'caution' : 'mixed';
    return {
      id: b.id,
      topic: b.topic,
      mentionCount: stat.total,
      sharePct: total > 0 ? roundTo((stat.total / total) * 100, 1) : 0,
      bullCase: b.bullCase,
      bearCase: b.bearCase,
      nextTrigger: b.nextTrigger,
      tone,
    };
  })
    .filter((x) => x.mentionCount > 0)
    .sort((a, b) => b.mentionCount - a.mentionCount);

  return {
    fearGreed,
    aaii,
    volStructure: {
      vix: vix !== null ? roundTo(vix, 2) : null,
      vix9d: vix9d !== null ? roundTo(vix9d, 2) : null,
      vix3m: vix3m !== null ? roundTo(vix3m, 2) : null,
      vvix: vvix !== null ? roundTo(vvix, 2) : null,
      move: move !== null ? roundTo(move, 2) : null,
      skew: skew !== null ? roundTo(skew, 2) : null,
      termState,
      termLabel,
    },
    narrativeBalance: {
      corpusCount: total,
      positiveCount: posCount,
      negativeCount: negCount,
      neutralCount: neuCount,
      positivePct: posPct,
      negativePct: negPct,
      neutralPct: neuPct,
      balanceScore,
      stanceLabel,
      positiveSamples: posHits.slice(0, 4).map((x) => x.sample),
      negativeSamples: negHits.slice(0, 4).map((x) => x.sample),
    },
    investorFocus,
  };
}

function formatRefValue(value: unknown, unit: unknown, range?: unknown): string {
  if (typeof value === 'string') return value;
  const u = typeof unit === 'string' ? unit : '';
  const fmtOne = (v: number): string => {
    if (u === 'bp') return `${v.toFixed(0)}bp`;
    if (u === 'pct') return `${v.toFixed(1)}%`;
    if (u === 'qoqPct') return `${v > 0 ? '+' : ''}${v.toFixed(0)}% QoQ`;
    if (u === 'amountUsdBn' || u === 'usdBn') return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2 })}B`;
    if (u === 'usdPerHour') return `$${v.toFixed(2)}/h`;
    if (u === 'usd') return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US')}`;
    if (u === 'count') return `${v}`;
    return u ? `${v} ${u}` : String(v);
  };
  if (typeof value === 'number' && Number.isFinite(value)) return fmtOne(value);
  if (Array.isArray(range) && range.length >= 2) {
    const lo = finiteOrNull(range[0]);
    const hi = finiteOrNull(range[1]);
    if (lo !== null && hi !== null) {
      if (u === 'pct') return `${lo.toFixed(1)}~${hi.toFixed(1)}%`;
      if (u === 'qoqPct') return `${lo > 0 ? '+' : ''}${lo}~${hi > 0 ? '+' : ''}${hi}% QoQ`;
      if (u === 'count') return `${lo}~${hi}`;
      return `${fmtOne(lo)}~${fmtOne(hi)}`;
    }
  }
  return '—';
}

function daysBetweenIso(a: string | null, b: string): number | null {
  if (!a || !/^\d{4}-\d{2}-\d{2}/.test(a)) return null;
  const t1 = Date.parse(`${a.slice(0, 10)}T00:00:00Z`);
  const t2 = Date.parse(`${b.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(t1) || !Number.isFinite(t2)) return null;
  return Math.round((t2 - t1) / 86400000);
}

export function buildResearchReference(
  rawRef: Record<string, unknown> | null,
  asOf: IsoDay,
): ResearchReferenceGroup[] {
  if (!rawRef || !Array.isArray(rawRef.groups)) return [];
  const checkedAt = nonEmptyStringOrNull(rawRef.checkedAt);
  const groups: ResearchReferenceGroup[] = [];

  for (const g of rawRef.groups) {
    if (!isRecord(g)) continue;
    const rawRows = Array.isArray(g.rows) ? g.rows : Array.isArray(g.items) ? g.items : [];
    const rows: ResearchReferenceRow[] = [];
    for (const r of rawRows) {
      if (!isRecord(r)) continue;
      const id = nonEmptyStringOrNull(r.id);
      const label = nonEmptyStringOrNull(r.label);
      if (!id || !label) continue;
      const rowAsOf = nonEmptyStringOrNull(r.asOf);
      const validDays = finiteOrNull(r.validDays) ?? 21;
      const age = daysBetweenIso(rowAsOf, asOf);
      const url = nonEmptyStringOrNull(r.sourceUrl);
      rows.push({
        id,
        label,
        entity: nonEmptyStringOrNull(r.entity),
        displayValue: formatRefValue(r.value, r.unit, r.range),
        asOf: rowAsOf,
        period: nonEmptyStringOrNull(r.period),
        record: nonEmptyStringOrNull(r.record),
        note: nonEmptyStringOrNull(r.note) ?? '',
        stale: age !== null && age > validDays,
        sourceName: nonEmptyStringOrNull(r.sourceName),
        ...(url && /^https?:\/\//i.test(url) ? { sourceUrl: url } : {}),
      });
    }
    if (rows.length === 0) continue;
    groups.push({
      id: nonEmptyStringOrNull(g.id) ?? `group-${groups.length}`,
      title: nonEmptyStringOrNull(g.title) ?? '기타 참고',
      checkedAt,
      rows,
    });
  }
  return groups;
}

const FX_META: readonly {
  readonly id: string;
  readonly label: string;
  readonly decimals: number;
  readonly highNote: string;
  readonly lowNote: string;
  readonly midNote: string;
}[] = [
  { id: 'dxy', label: '달러 인덱스(DXY)', decimals: 2, highNote: '1년 고점권 초강세 — 신흥국·원자재·다국적 매출 압박', lowNote: '1년 저점권 약세 — 비달러 자산 우호적', midNote: '1년 밴드 중립 구간' },
  { id: 'usdjpy', label: '엔/달러 (USD/JPY)', decimals: 2, highNote: '엔화 약세 극단권 — BOJ 인상에도 미·일 금리차 부담', lowNote: '엔화 강세 급반전 — 엔캐리 청산 경계', midNote: '엔/달러 박스권 흐름' },
  { id: 'usdkrw', label: '원/달러 (USD/KRW)', decimals: 1, highNote: '원화 약세 구간 — 외국인 수급 경계·수출주 환효과', lowNote: '원화 강세 구간 — 외국인 수급 완화', midNote: '원/달러 중립 구간' },
  { id: 'eurusd', label: '유로/달러 (EUR/USD)', decimals: 4, highNote: '유로 강세 — 달러 약세 동반 확인', lowNote: '유로 약세 — 달러 독주 반영', midNote: '유로/달러 중립' },
  { id: 'usdcny', label: '위안/달러 (USD/CNY)', decimals: 4, highNote: '위안화 약세 압력 — 아시아 통화 동조 경계', lowNote: '위안화 강세 안정', midNote: '위안/달러 관리 구간' },
  { id: 'gbpusd', label: '파운드/달러 (GBP/USD)', decimals: 4, highNote: '파운드 강세 흐름', lowNote: '파운드 약세 압력', midNote: '파운드/달러 중립' },
];

export function buildGlobalFxBoard(params: {
  readonly history: ColumnarHistory;
  readonly v1MacroHistory: Record<string, unknown> | null;
  readonly v1Data: Record<string, unknown>;
  readonly v1MarketDay: { readonly facts?: readonly Record<string, unknown>[] } | null;
  readonly session: IsoDay;
}): GlobalFxBoard {
  const { history, v1MacroHistory, v1Data, v1MarketDay, session } = params;

  const currencies: GlobalFxItem[] = [];
  for (const meta of FX_META) {
    const pts = recentValidPoints(history, meta.id, 252, session);
    if (pts.length === 0) continue;
    const last = pts[pts.length - 1]!;
    const min = Math.min(...pts.map((p) => p.value));
    const max = Math.max(...pts.map((p) => p.value));
    const span = max - min;
    const rangePct = span > 0 ? roundTo(((last.value - min) / span) * 100, 1) : null;
    const isNearExtreme: GlobalFxItem['isNearExtreme'] =
      rangePct === null || pts.length < 252 ? 'mid' : rangePct >= 88 ? 'high' : rangePct <= 12 ? 'low' : 'mid';
    const note = rangePct === null ? '관측 범위가 없어 위치를 계산할 수 없습니다.'
      : pts.length < 252 ? '관측 기간이 짧아 고점·저점 판정을 보류합니다.'
      : isNearExtreme === 'high' ? meta.highNote : isNearExtreme === 'low' ? meta.lowNote : meta.midNote;
    const chg5dRaw = pctChangeSessionsBack(history, meta.id, 5, session);
    const chg20dRaw = pctChangeSessionsBack(history, meta.id, 20, session);
    const chg60dRaw = pctChangeSessionsBack(history, meta.id, 60, session);
    currencies.push({
      id: meta.id,
      label: meta.label,
      value: roundTo(last.value, meta.decimals),
      decimals: meta.decimals,
      asOf: last.asOf,
      chg5dPct: chg5dRaw !== null ? roundTo(chg5dRaw, 2) : null,
      chg20dPct: chg20dRaw !== null ? roundTo(chg20dRaw, 2) : null,
      chg60dPct: chg60dRaw !== null ? roundTo(chg60dRaw, 2) : null,
      range1yMin: roundTo(min, meta.decimals),
      range1yMax: roundTo(max, meta.decimals),
      range1yPct: rangePct,
      rangeObservations: pts.length,
      isNearExtreme,
      sparkline: pts.slice(-30).map((p) => roundTo(p.value, meta.decimals)),
      note,
    });
  }

  // Sovereign 10Y / long-term rates comparison (US vs Japan vs Korea)
  const mhSeries = isRecord(v1MacroHistory?.series) ? v1MacroHistory.series : {};
  const extractLastObs = (key: string): { rawValue:number; value: number; asOf: IsoDay; delta3mBp: number | null } | null => {
    const entry = isRecord(mhSeries[key]) ? mhSeries[key] : null;
    const raw = Array.isArray(entry?.observations) ? entry.observations : [];
    const valid = raw
      .map((pair) => {
        if (!Array.isArray(pair)) return null;
        const d = asIsoDay(pair[0]);
        const v = finiteOrNull(pair[1]);
        return d && d <= session && v !== null ? { d, v } : null;
      })
      .filter((x): x is { d: IsoDay; v: number } => x !== null)
      .sort((a, b) => a.d.localeCompare(b.d));
    if (valid.length === 0) return null;
    const last = valid[valid.length - 1]!;
    const prev = valid.length >= 4 ? valid[valid.length - 4]! : null;
    return {
      rawValue: last.v,
      value: roundTo(last.v, 2),
      asOf: last.d,
      delta3mBp: prev ? Math.round((last.v - prev.v) * 100) : null,
    };
  };

  const usDaily = latestValid(history, 'dgs10', session);
  const usDailyDelta3m = deltaAbsSessionsBack(history, 'dgs10', 63, session);
  const usMonthly = extractLastObs('usLongRate');
  const usRate = usDaily
    ? {
        value: roundTo(usDaily.value, 2),
        asOf: usDaily.asOf,
        delta3mBp: usDailyDelta3m !== null ? Math.round(usDailyDelta3m * 100) : null,
        frequency: 'daily' as const,
      }
    : usMonthly
      ? { ...usMonthly, frequency: 'monthly' as const }
      : null;
  const jpRate = extractLastObs('jpLongRate');
  const krRate = extractLastObs('krLongRate');

  const sovereignRates: SovereignRateItem[] = [];
  if (usRate) sovereignRates.push({ id: 'us', country: '미국', label: '미국 국채 10Y', valuePct: usRate.value, asOf: usRate.asOf, delta3mBp: usRate.delta3mBp, frequency: usRate.frequency });
  if (jpRate) sovereignRates.push({ id: 'jp', country: '일본', label: '일본 장기금리(JGB)', valuePct: jpRate.value, asOf: jpRate.asOf, delta3mBp: jpRate.delta3mBp, frequency: 'monthly' });
  if (krRate) sovereignRates.push({ id: 'kr', country: '한국', label: '한국 장기금리(KTB)', valuePct: krRate.value, asOf: krRate.asOf, delta3mBp: krRate.delta3mBp, frequency: 'monthly' });

  // A daily US yield and a foreign monthly average have different observation windows.
  const monthlySpread = (other: typeof jpRate) =>
    usMonthly && other && usMonthly.asOf.slice(0, 7) === other.asOf.slice(0, 7)
      ? Math.round((usMonthly.rawValue - other.rawValue) * 100) : null;
  const usJpSpreadBp = monthlySpread(jpRate);
  const usKrSpreadBp = monthlySpread(krRate);

  // Central bank & FX headlines (BOJ, Fed, ECB, BOK, DXY)
  const seen = new Set<string>();
  const cbHeadlines: CentralBankHeadline[] = [];
  const rawList: Array<{ headline: string; rawText: string; source: string; date: string | null; url?: string }> = [];

  for (const fact of v1MarketDay?.facts ?? []) {
    if (fact.kind !== 'headline') continue;
    const h = nonEmptyStringOrNull(fact.titleKo) ?? nonEmptyStringOrNull(fact.title);
    if (!h) continue;
    const src = isRecord(fact.src) ? fact.src : null;
    const u = nonEmptyStringOrNull(src?.link);
    rawList.push({
      headline: h,
      rawText: `${h} ${nonEmptyStringOrNull(fact.title) ?? ''}`,
      source: nonEmptyStringOrNull(src?.source) ?? 'Wire',
      date: catalystTime(fact, 'ledger').publishedAt?.slice(0, 10) ?? null,
      ...(u && /^https?:\/\//i.test(u) ? { url: u } : {}),
    });
  }
  for (const r of [...(Array.isArray(v1Data.news) ? v1Data.news : []), ...(Array.isArray(v1Data.newsIntraday) ? v1Data.newsIntraday : [])]) {
    if (!isRecord(r)) continue;
    const h = nonEmptyStringOrNull(r.titleKo) ?? nonEmptyStringOrNull(r.title);
    if (!h) continue;
    const u = nonEmptyStringOrNull(r.link);
    rawList.push({
      headline: h,
      rawText: `${h} ${nonEmptyStringOrNull(r.title) ?? ''}`,
      source: nonEmptyStringOrNull(r.source) ?? 'Wire',
      date: catalystTime(r, 'article').publishedAt?.slice(0, 10) ?? asIsoDay(r.pubDate),
      ...(u && /^https?:\/\//i.test(u) ? { url: u } : {}),
    });
  }

  for (const item of rawList) {
    const key = item.headline.toLowerCase().slice(0, 48);
    if (seen.has(key)) continue;
    let bank: CentralBankHeadline['bank'] | null = null;
    if (/\bboj\b|bank of japan|일본은행|일본\s*중앙은행|엔화/i.test(item.rawText)) bank = 'BOJ';
    else if (/\becb\b|유럽중앙은행/i.test(item.rawText)) bank = 'ECB';
    else if (/\bbok\b|한국은행|금통위/i.test(item.rawText)) bank = 'BOK';
    else if (/\bfomc\b|\bfed\b|연준/i.test(item.rawText)) bank = 'Fed';
    else if (/달러\s*인덱스|dxy|환율|달러\s*강세|약달러/i.test(item.rawText)) bank = 'Global';
    if (!bank) continue;
    seen.add(key);
    cbHeadlines.push({
      headline: item.headline,
      source: item.source,
      date: asIsoDay(item.date),
      bank,
      ...(item.url ? { url: item.url } : {}),
    });
  }
  // Put BOJ & Global FX headlines first so yen/dollar moves are never buried behind generic Fed chatter
  const rankBank = (b: CentralBankHeadline['bank']) => (b === 'BOJ' ? 0 : b === 'Global' ? 1 : b === 'ECB' ? 2 : b === 'BOK' ? 3 : 4);
  cbHeadlines.sort((a, b) => rankBank(a.bank) - rankBank(b.bank));

  const dxyItem = currencies.find((c) => c.id === 'dxy');
  const jpyItem = currencies.find((c) => c.id === 'usdjpy');
  const parts: string[] = [];
  for (const item of [dxyItem, jpyItem]) {
    if (item) parts.push(item.label + ' ' + item.value.toFixed(item.decimals) + ' (' + item.asOf + ')');
  }
  if (usJpSpreadBp !== null && usMonthly && jpRate) {
    const usPeriod = usMonthly.asOf.slice(0, 7) + ' 월평균';
    parts.push(`미·일 장기금리차 ${usJpSpreadBp}bp (미국 ${usPeriod}, 일본 ${jpRate.asOf.slice(0, 7)} 월평균)`);
  }
  const summary = parts.length ? parts.join(' · ') : '주요 통화와 국채금리 자료가 부족합니다.';

  return {
    currencies,
    sovereignRates,
    spreadMonth: usMonthly?.asOf,
    usJpSpreadBp,
    usKrSpreadBp,
    centralBankHeadlines: cbHeadlines.slice(0, 8),
    summary,
  };
}
