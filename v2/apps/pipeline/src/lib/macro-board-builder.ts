import {
  MacroBoardSnapshotSchema,
  asIsoDay,
  type IsoDay,
  type MacroBoardSnapshot,
  type MacroIndicatorCard,
} from '@aio/contracts';
import { finiteOrNull, isRecord, nonEmptyStringOrNull, roundTo } from './fs-utils';

export interface V1MacroHistoryForBoard {
  readonly series?: Readonly<Record<string, { readonly observations?: readonly (readonly [string, number | null])[] }>>;
}

export interface V1MacroCalendarForBoard {
  readonly schedules?: Readonly<Record<string, readonly string[]>>;
}

export interface V1TreasuryAuctionsFile {
  readonly rows?: readonly {
    readonly date?: string;
    readonly tenor?: number;
    readonly highYield?: number;
    readonly bidToCover?: number;
    readonly indirectPct?: number;
    readonly btcGap?: number | null;
    readonly read?: string;
  }[];
}

export interface V1PolicyRates {
  readonly fed?: {
    readonly lower?: number;
    readonly upper?: number;
    readonly asOf?: string;
    readonly decision?: string;
    readonly decisionDate?: string;
  };
}

export interface V1MarketSurveys {
  readonly aaii?: {
    readonly observedAt?: string;
    readonly bullish?: number;
    readonly neutral?: number;
    readonly bearish?: number;
    readonly spread?: number;
  };
}

export interface V1FearGreed {
  readonly score?: number;
  readonly rating?: string;
  readonly previousScore?: number;
  readonly previousWeek?: number;
  readonly asOf?: string;
}

type ObsPair = { readonly date: IsoDay; readonly value: number };

function getValidObs(mh: V1MacroHistoryForBoard | null, key: string): ObsPair[] {
  const raw = mh?.series?.[key]?.observations;
  if (!Array.isArray(raw)) return [];
  const byDate = new Map<IsoDay, number>();
  for (const pair of raw) {
    const d = asIsoDay(pair[0]);
    const v = finiteOrNull(pair[1]);
    if (d && v !== null) byDate.set(d, v);
  }
  return Array.from(byDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, value]) => ({ date, value }));
}

function lagged(series: readonly ObsPair[], date: IsoDay, periods: number, weekly = false) {
  const target = new Date(date + 'T00:00:00Z');
  if (weekly) target.setUTCDate(target.getUTCDate() - 7 * periods);
  else target.setUTCMonth(target.getUTCMonth() - periods, 1);
  const key = target.toISOString().slice(0, weekly ? 10 : 7);
  return series.find(row => row.date.startsWith(key));
}

function yoySeries(obs: readonly ObsPair[]): ObsPair[] {
  const out: ObsPair[] = [];
  for (let i = 1; i < obs.length; i += 1) {
    const prev = lagged(obs, obs[i]!.date, 12)?.value;
    if (prev === undefined) continue;
    const curr = obs[i]!.value;
    if (prev > 0 && curr > 0) {
      out.push({ date: obs[i]!.date, value: ((curr / prev) - 1) * 100 });
    }
  }
  // Do not substitute an older valid estimate when the newest base period is absent.
  return out.at(-1)?.date === obs.at(-1)?.date ? out : [];
}

function ann3mSeries(obs: readonly ObsPair[]): ObsPair[] {
  const out: ObsPair[] = [];
  for (let i = 1; i < obs.length; i += 1) {
    const prev = lagged(obs, obs[i]!.date, 3)?.value;
    if (prev === undefined) continue;
    const curr = obs[i]!.value;
    if (prev > 0 && curr > 0) {
      out.push({ date: obs[i]!.date, value: ((curr / prev) ** 4 - 1) * 100 });
    }
  }
  // Do not substitute an older valid estimate when the newest base period is absent.
  return out.at(-1)?.date === obs.at(-1)?.date ? out : [];
}

function diffSeries(obs: readonly ObsPair[]): ObsPair[] {
  const out: ObsPair[] = [];
  for (let i = 1; i < obs.length; i += 1) {
    const prev = lagged(obs, obs[i]!.date, 1);
    if (prev) out.push({ date: obs[i]!.date, value: obs[i]!.value - prev.value });
  }
  // Do not substitute an older valid estimate when the newest base period is absent.
  return out.at(-1)?.date === obs.at(-1)?.date ? out : [];
}

function momSeries(obs: readonly ObsPair[]): ObsPair[] {
  const out: ObsPair[] = [];
  for (let i = 1; i < obs.length; i += 1) {
    const prev = lagged(obs, obs[i]!.date, 1)?.value;
    if (prev === undefined) continue;
    const curr = obs[i]!.value;
    if (prev !== 0) out.push({ date: obs[i]!.date, value: ((curr / prev) - 1) * 100 });
  }
  // Do not substitute an older valid estimate when the newest base period is absent.
  return out.at(-1)?.date === obs.at(-1)?.date ? out : [];
}

function shortMonthDay(iso: string | null): string | null {
  if (!iso) return null;
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${Number(m[1])}/${Number(m[2])}` : null;
}

function monthLabel(iso: string | null): string | null {
  if (!iso) return null;
  const m = /^\d{4}-(\d{2})/.exec(iso);
  return m ? `${Number(m[1])}월분` : null;
}

function nextScheduleDate(
  calendar: V1MacroCalendarForBoard | null,
  calId: string | undefined,
  session: IsoDay,
): string | null {
  if (!calId) return null;
  const list = calendar?.schedules?.[calId];
  if (!Array.isArray(list)) return null;
  const future = list
    .map((d) => asIsoDay(d))
    .filter((d): d is IsoDay => d !== null && d >= session)
    .sort((a, b) => a.localeCompare(b));
  return future[0] ? shortMonthDay(future[0]) : null;
}

function signed(val: number, digits: number): string {
  const rounded = roundTo(val, digits);
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(digits)}`;
}

function trendCompareText(
  series: readonly ObsPair[],
  fmt: (v: number) => string,
  weekly: boolean,
): string | null {
  if (!series.length) return null;
  const last = series.at(-1)!;
  const m6 = lagged(series, last.date, weekly ? 26 : 6, weekly);
  const m12 = lagged(series, last.date, weekly ? 52 : 12, weekly);
  const parts: string[] = [];
  if (m6) parts.push(`${weekly ? '26주' : '6개월'} 전 ${fmt(m6.value)}`);
  if (m12) parts.push(`${weekly ? '52주' : '1년'} 전 ${fmt(m12.value)}`);
  if (parts.length === 0 && last) return null;
  return parts.join(' · ');
}

function buildCardFromSeries(params: {
  readonly id: string;
  readonly label: string;
  readonly series: readonly ObsPair[];
  readonly unit: string;
  readonly digits: number;
  readonly deltaUnit?: string;
  readonly signedValue?: boolean;
  readonly targetPct?: number;
  readonly extraExpectation?: string | null;
  readonly releaseId?: string;
  readonly source: string;
  readonly note: string;
  readonly session: IsoDay;
  readonly calendar: V1MacroCalendarForBoard | null;
  readonly fallbackValue?: number | null;
  readonly fallbackDelta?: number | null;
  readonly fallbackAsOf?: IsoDay | null;
  readonly peopleUnit?: boolean;
  readonly frequency?: 'monthly' | 'weekly';
}): MacroIndicatorCard {
  const freq = params.frequency ?? 'monthly';
  const comparePrefix = freq === 'weekly' ? '전주 대비' : '전월 대비';
  const last = params.series.at(-1);
  const weekly = params.id === 'initialClaims';
  const prev = last ? lagged(params.series, last.date, 1, weekly) : null;
  const val = last?.value ?? params.fallbackValue ?? null;
  const asOf = last?.date ?? params.fallbackAsOf ?? null;

  const fmtVal = (v: number): string => {
    if (params.peopleUnit) {
      const man = v / 10;
      return `${man > 0 ? '+' : ''}${man.toFixed(1)}만 명`;
    }
    return `${params.signedValue ? signed(v, params.digits) : roundTo(v, params.digits).toFixed(params.digits)}${params.unit}`;
  };

  let deltaText: string | null = null;
  if (last && prev) {
    if (params.peopleUnit) {
      deltaText = `직전 ${fmtVal(prev.value)}`;
    } else {
      const diff = last.value - prev.value;
      deltaText = `${weekly ? '전주' : '전월'} 대비 ${signed(diff, params.digits)}${params.deltaUnit ?? params.unit}`;
    }
  } else if (params.fallbackDelta !== null && params.fallbackDelta !== undefined) {
    deltaText = `${weekly ? '전주' : '전월'} 대비 ${signed(params.fallbackDelta, params.digits)}${params.deltaUnit ?? params.unit}`;
  }

  let targetOrExpectation: string | null = params.extraExpectation ?? null;
  if (val !== null && params.targetPct !== undefined) {
    const gap = val - params.targetPct;
    const tStr = `목표 ${params.targetPct.toFixed(1)}% 대비 ${signed(gap, 1)}%p`;
    targetOrExpectation = targetOrExpectation ? `${tStr} · ${targetOrExpectation}` : tStr;
  }

  const nextRel = nextScheduleDate(params.calendar, params.releaseId, params.session);

  return {
    id: params.id,
    label: params.label,
    valueText: val !== null ? fmtVal(val) : '—',
    deltaText,
    targetOrExpectation,
    trendText: trendCompareText(params.series, fmtVal, weekly),
    periodLabel: weekly ? asOf : monthLabel(asOf),
    nextRelease: nextRel,
    source: params.source,
    note: params.note,
    sparkline: params.series.slice(-18).map((p) => roundTo(p.value, 2)),
  };
}

/**
 * Builds the rich MacroIndicatorBoard with levels, MoM/prior deltas, targets/3M annualized paces,
 * 6M/1Y comparisons, next official release dates, sparklines, market expectations, treasury auctions, and surveys.
 */
export function buildMacroBoardSnapshot(params: {
  readonly session: IsoDay;
  readonly macroObj: Readonly<Record<string, unknown>>;
  readonly policyRates: V1PolicyRates | null;
  readonly macroHistory: V1MacroHistoryForBoard | null;
  readonly macroCalendar: V1MacroCalendarForBoard | null;
  readonly treasuryAuctions: V1TreasuryAuctionsFile | null;
  readonly marketSurveys: V1MarketSurveys | null;
  readonly fearGreed: V1FearGreed | null;
}): MacroBoardSnapshot {
  const mh = params.macroHistory;
  const cal = params.macroCalendar;
  const m = params.macroObj;

  // Policy rate group
  const fedLower = finiteOrNull(params.policyRates?.fed?.lower);
  const fedUpper = finiteOrNull(params.policyRates?.fed?.upper);
  const fedRangeText =
    fedLower !== null && fedUpper !== null ? `${fedLower.toFixed(2)}–${fedUpper.toFixed(2)}%` : null;
  const fedMid = fedLower !== null && fedUpper !== null ? (fedLower + fedUpper) / 2 : null;
  const dgs2Obs = getValidObs(mh, 'dgs2');
  const dgs2Last = dgs2Obs.at(-1)?.value ?? null;
  const us2yVsFedBp = dgs2Last !== null && fedMid !== null ? roundTo((dgs2Last - fedMid) * 100, 0) : null;
  const sepLongRun = getValidObs(mh, 'sepLongRunFedFunds').at(-1)?.value ?? null;
  const fedDecision = nonEmptyStringOrNull(params.policyRates?.fed?.decision);
  const fedDecDate = shortMonthDay(params.policyRates?.fed?.decisionDate ?? null);
  const fedFundsObs = getValidObs(mh, 'fedFunds');

  const fedTargetCard: MacroIndicatorCard = {
    id: 'fedTarget',
    label: '연준 목표 범위',
    valueText: fedRangeText ?? '—',
    deltaText: fedDecision && fedDecDate ? `${fedDecDate} ${fedDecision}` : null,
    targetOrExpectation:
      us2yVsFedBp !== null
        ? `2년물 대비 ${us2yVsFedBp > 0 ? '+' : ''}${us2yVsFedBp}bp (${us2yVsFedBp >= 25 ? '인상 반영' : us2yVsFedBp <= -25 ? '인하 반영' : '동결권'})`
        : null,
    trendText: sepLongRun !== null ? `장기 중립(SEP) ${sepLongRun.toFixed(2)}%` : null,
    periodLabel: shortMonthDay(params.policyRates?.fed?.asOf ?? null) ? `${shortMonthDay(params.policyRates?.fed?.asOf ?? null)} 기준` : null,
    nextRelease: nextScheduleDate(cal, 'us-fomc', params.session),
    source: 'FOMC / FRED',
    note: 'FOMC가 결정하는 연방기금금리 목표 범위입니다.',
    sparkline: fedFundsObs.slice(-18).map((p) => roundTo(p.value, 2)),
  };

  const fedEffCard = buildCardFromSeries({
    id: 'fedRate',
    label: '실효 연방기금금리',
    series: fedFundsObs,
    unit: '%',
    digits: 2,
    deltaUnit: '%p',
    source: 'NY Fed / FRED',
    note: '은행 간 초단기 콜금리 월평균입니다.',
    session: params.session,
    calendar: cal,
    fallbackValue: finiteOrNull(m.fedRate),
    fallbackDelta: finiteOrNull(m.fedRateDelta),
    fallbackAsOf: asIsoDay(m._asOf_fedRate),
  });

  // Inflation group
  const cpiRaw = getValidObs(mh, 'cpiIndexNsa');
  const coreCpiRaw = getValidObs(mh, 'coreCpiIndexNsa');
  const pceRaw = getValidObs(mh, 'pceIndex');
  const corePceRaw = getValidObs(mh, 'corePceIndex');
  const shelterRaw = getValidObs(mh, 'shelterCpiIndex');
  const supercoreRaw = getValidObs(mh, 'supercoreCpiIndex');

  const coreCpi3mLast = ann3mSeries(getValidObs(mh, 'coreCpiIndex')).at(-1)?.value ?? null;
  const corePce3mLast = ann3mSeries(corePceRaw).at(-1)?.value ?? null;

  const inflationItems: MacroIndicatorCard[] = [
    buildCardFromSeries({
      id: 'corePce',
      label: '근원 PCE (전년비)',
      series: yoySeries(corePceRaw),
      unit: '%',
      digits: 1,
      deltaUnit: '%p',
      targetPct: 2.0,
      extraExpectation: corePce3mLast !== null ? `3M 연율 ${corePce3mLast.toFixed(1)}%` : null,
      releaseId: 'us-pce',
      source: 'BEA',
      note: '연준이 공식 물가 목표(2.0%) 기준으로 삼는 지표입니다.',
      session: params.session,
      calendar: cal,
      fallbackValue: finiteOrNull(m.corePce),
      fallbackDelta: finiteOrNull(m.corePceDelta),
      fallbackAsOf: asIsoDay(m._asOf_corePce),
    }),
    buildCardFromSeries({
      id: 'pce',
      label: 'PCE 물가 (전년비)',
      series: yoySeries(pceRaw),
      unit: '%',
      digits: 1,
      deltaUnit: '%p',
      targetPct: 2.0,
      releaseId: 'us-pce',
      source: 'BEA',
      note: '식품·에너지를 포함한 전체 개인소비지출 물가지수입니다.',
      session: params.session,
      calendar: cal,
      fallbackValue: finiteOrNull(m.pce),
      fallbackDelta: finiteOrNull(m.pceDelta),
      fallbackAsOf: asIsoDay(m._asOf_pce),
    }),
    buildCardFromSeries({
      id: 'coreCpi',
      label: '근원 CPI (전년비)',
      series: yoySeries(coreCpiRaw),
      unit: '%',
      digits: 1,
      deltaUnit: '%p',
      extraExpectation: coreCpi3mLast !== null ? `3M 연율 ${coreCpi3mLast.toFixed(1)}%` : null,
      releaseId: 'us-cpi',
      source: 'BLS',
      note: '식품·에너지를 제외한 소비자물가지수(비계절조정 보도 기준)입니다.',
      session: params.session,
      calendar: cal,
      fallbackValue: finiteOrNull(m.coreCpi),
      fallbackAsOf: asIsoDay(m._asOf_coreCpi),
    }),
    buildCardFromSeries({
      id: 'cpi',
      label: 'CPI (전년비)',
      series: yoySeries(cpiRaw),
      unit: '%',
      digits: 1,
      deltaUnit: '%p',
      releaseId: 'us-cpi',
      source: 'BLS',
      note: '소비자가 체감하는 전체 물가 상승률입니다.',
      session: params.session,
      calendar: cal,
      fallbackValue: finiteOrNull(m.cpi),
      fallbackAsOf: asIsoDay(m._asOf_cpi),
    }),
    buildCardFromSeries({
      id: 'shelterCpi',
      label: '주거비 CPI (전년비)',
      series: yoySeries(shelterRaw),
      unit: '%',
      digits: 1,
      deltaUnit: '%p',
      releaseId: 'us-cpi',
      source: 'BLS / FRED',
      note: '근원 CPI의 약 40%를 차지하며 신규 임대료를 후행 반영합니다.',
      session: params.session,
      calendar: cal,
    }),
    buildCardFromSeries({
      id: 'supercoreCpi',
      label: '슈퍼코어 CPI (전년비)',
      series: yoySeries(supercoreRaw),
      unit: '%',
      digits: 1,
      deltaUnit: '%p',
      releaseId: 'us-cpi',
      source: 'BLS / FRED',
      note: '주거비를 제외한 서비스 물가로 임금 압력을 반영합니다.',
      session: params.session,
      calendar: cal,
    }),
  ];

  // Labor group
  const unempObs = getValidObs(mh, 'unemployment');
  const natUnempLast = getValidObs(mh, 'naturalUnemployment').at(-1)?.value ?? null;
  const payrollDiff = diffSeries(getValidObs(mh, 'payrolls'));
  const wageYoy = yoySeries(getValidObs(mh, 'hourlyEarnings'));
  const claimsObs = getValidObs(mh, 'initialClaims');
  const claimsLast = claimsObs.at(-1)?.value ?? null;
  const laborPart = finiteOrNull(m.blsLaborForceParticipation);

  const laborItems: MacroIndicatorCard[] = [
    buildCardFromSeries({
      id: 'unemployment',
      label: '실업률',
      series: unempObs,
      unit: '%',
      digits: 1,
      deltaUnit: '%p',
      extraExpectation: natUnempLast !== null ? `자연실업률 추정 ${natUnempLast.toFixed(1)}%` : null,
      releaseId: 'us-nfp',
      source: 'BLS',
      note: '가계조사 기준 미국 실업률입니다.',
      session: params.session,
      calendar: cal,
      fallbackValue: finiteOrNull(m.unemployment),
      fallbackDelta: finiteOrNull(m.unemploymentDelta),
      fallbackAsOf: asIsoDay(m._asOf_unemployment),
    }),
    buildCardFromSeries({
      id: 'nfp',
      label: '비농업 고용 증감',
      series: payrollDiff,
      unit: '만 명',
      digits: 1,
      signedValue: true,
      peopleUnit: true,
      releaseId: 'us-nfp',
      source: 'BLS',
      note: '전월 대비 늘어난 일자리 수(사업체조사 기준)입니다.',
      session: params.session,
      calendar: cal,
      fallbackValue: finiteOrNull(m.nfp),
      fallbackDelta: finiteOrNull(m.nfpDelta),
      fallbackAsOf: asIsoDay(m._asOf_nfp),
    }),
    buildCardFromSeries({
      id: 'usWageGrowth',
      label: '시간당 임금 (전년비)',
      series: wageYoy,
      unit: '%',
      digits: 1,
      deltaUnit: '%p',
      releaseId: 'us-nfp',
      source: 'BLS',
      note: '민간 부문 평균 시간당 임금 상승률입니다.',
      session: params.session,
      calendar: cal,
      fallbackValue: finiteOrNull(m.usWageGrowth),
      fallbackDelta: finiteOrNull(m.usWageGrowthDelta),
      fallbackAsOf: asIsoDay(m._asOf_usWageGrowth),
    }),
    buildCardFromSeries({
      id: 'initialClaims',
      label: '주간 신규 실업수당',
      series: claimsObs.map((p) => ({ date: p.date, value: p.value / 1000 })),
      unit: '천 건',
      digits: 0,
      deltaUnit: '천 건',
      frequency: 'weekly',
      source: 'DOL / FRED',
      note: '고용 둔화 전환을 가장 빠르게 포착하는 고빈도 지표입니다.',
      session: params.session,
      calendar: cal,
      fallbackValue: claimsLast !== null ? claimsLast / 1000 : null,
      extraExpectation: laborPart !== null ? `경제활동참가율 ${laborPart.toFixed(1)}%` : null,
    }),
  ];

  // Activity group
  const retailMom = momSeries(getValidObs(mh, 'retailSales'));
  const housingObs = getValidObs(mh, 'housingStarts').map((p) => ({ date: p.date, value: p.value / 10 }));
  const permitsObs = getValidObs(mh, 'buildingPermits').map((p) => ({ date: p.date, value: p.value / 10 }));
  const indProdYoy = yoySeries(getValidObs(mh, 'industrialProduction'));

  const activityItems: MacroIndicatorCard[] = [
    buildCardFromSeries({
      id: 'retailSales',
      label: '소매판매 (전월비)',
      series: retailMom,
      unit: '%',
      digits: 1,
      deltaUnit: '%p',
      signedValue: true,
      releaseId: 'us-retail',
      source: 'Census / FRED',
      note: '미국 GDP의 약 70%를 차지하는 민간 소비 흐름입니다.',
      session: params.session,
      calendar: cal,
      fallbackValue: finiteOrNull(m.retailSales),
      fallbackAsOf: asIsoDay(m._asOf_retailSales),
    }),
    buildCardFromSeries({
      id: 'housingStarts',
      label: '주택 착공 (연율)',
      series: housingObs,
      unit: '만 호',
      digits: 1,
      deltaUnit: '만 호',
      source: 'Census / FRED',
      note: '금리 변화에 민감하게 반응하는 신규 주택 착공 건수입니다.',
      session: params.session,
      calendar: cal,
      fallbackValue: finiteOrNull(m.housingStarts) !== null ? (m.housingStarts as number) * 100 : null,
      fallbackAsOf: asIsoDay(m._asOf_housingStarts),
    }),
    buildCardFromSeries({
      id: 'buildingPermits',
      label: '건축 허가 (연율)',
      series: permitsObs,
      unit: '만 호',
      digits: 1,
      deltaUnit: '만 호',
      source: 'Census / FRED',
      note: '주택 착공에 선행하는 대표 경기 선행 지표입니다.',
      session: params.session,
      calendar: cal,
    }),
    buildCardFromSeries({
      id: 'industrialProduction',
      label: '산업생산 (전년비)',
      series: indProdYoy,
      unit: '%',
      digits: 1,
      deltaUnit: '%p',
      signedValue: true,
      source: 'Fed / FRED',
      note: '제조·광업·유틸리티 실물 생산의 전년 대비 추세입니다.',
      session: params.session,
      calendar: cal,
    }),
  ];

  // Market expectations strip
  const bei10yPct = getValidObs(mh, 'breakeven10').at(-1)?.value ?? null;
  const fiveYearForwardPct = getValidObs(mh, 'fiveYearForward').at(-1)?.value ?? null;
  const mich1yPct = getValidObs(mh, 'michInflation1y').at(-1)?.value ?? null;
  const real10yPct = getValidObs(mh, 'realYield10').at(-1)?.value ?? null;

  // Recent US Treasury auctions
  const recentAuctions = (params.treasuryAuctions?.rows ?? [])
    .slice(0, 6)
    .flatMap((row) => {
      const date = asIsoDay(row.date);
      const tenor = finiteOrNull(row.tenor);
      const highYield = finiteOrNull(row.highYield);
      const bidToCover = finiteOrNull(row.bidToCover);
      const indirectPct = finiteOrNull(row.indirectPct);
      if (!date || tenor === null || highYield === null || bidToCover === null || indirectPct === null) {
        return [];
      }
      return [
        {
          date,
          tenor: Math.round(tenor),
          highYield: roundTo(highYield, 3),
          bidToCover: roundTo(bidToCover, 2),
          indirectPct: roundTo(indirectPct, 1),
          btcGap: finiteOrNull(row.btcGap) !== null ? roundTo(row.btcGap as number, 2) : null,
          read: nonEmptyStringOrNull(row.read) ?? 'neutral',
        },
      ];
    });

  // Surveys
  const aaiiRaw = isRecord(params.marketSurveys?.aaii) ? params.marketSurveys!.aaii! : null;
  const surveyDay = asIsoDay(aaiiRaw?.observedAt);
  const aaiiBull = finiteOrNull(aaiiRaw?.bullish);
  const aaiiNeut = finiteOrNull(aaiiRaw?.neutral);
  const aaiiBear = finiteOrNull(aaiiRaw?.bearish);
  const aaiiSpread = finiteOrNull(aaiiRaw?.spread);

  const fgRaw = isRecord(params.fearGreed) ? params.fearGreed : null;
  const fgDay = asIsoDay(nonEmptyStringOrNull(fgRaw?.asOf)?.slice(0, 10));
  const fgScore = finiteOrNull(fgRaw?.score);

  const corePceVal = inflationItems[0]?.valueText ?? '—';
  const unempVal = laborItems[0]?.valueText ?? '—';

  return MacroBoardSnapshotSchema.parse({
    groups: [
      {
        id: 'policy',
        title: '정책금리',
        fact: fedRangeText
          ? `목표 범위 ${fedRangeText}${fedTargetCard.nextRelease ? ` · 다음 FOMC ${fedTargetCard.nextRelease}` : ''}`
          : '목표 범위 수집 대기',
        items: [fedTargetCard, fedEffCard],
      },
      {
        id: 'inflation',
        title: '물가',
        fact: `근원 PCE ${corePceVal}${inflationItems[0]?.targetOrExpectation ? ` (${inflationItems[0].targetOrExpectation})` : ''}`,
        items: inflationItems,
      },
      {
        id: 'labor',
        title: '고용',
        fact: `실업률 ${unempVal}${laborItems[1]?.valueText ? ` · 비농업 고용 ${laborItems[1].valueText}` : ''}`,
        items: laborItems,
      },
      {
        id: 'activity',
        title: '소비 · 주택 · 실물',
        fact: `소매판매 ${activityItems[0]?.valueText ?? '—'} · 주택착공 ${activityItems[1]?.valueText ?? '—'}`,
        items: activityItems,
      },
    ],
    marketExpectations: {
      fedTargetRange: fedRangeText,
      us2yVsFedBp,
      bei10yPct: bei10yPct !== null ? roundTo(bei10yPct, 2) : null,
      fiveYearForwardPct: fiveYearForwardPct !== null ? roundTo(fiveYearForwardPct, 2) : null,
      mich1yPct: mich1yPct !== null ? roundTo(mich1yPct, 1) : null,
      sepLongRunFedPct: sepLongRun !== null ? roundTo(sepLongRun, 2) : null,
      real10yPct: real10yPct !== null ? roundTo(real10yPct, 2) : null,
    },
    ...(recentAuctions.length > 0 ? { recentAuctions } : {}),
    surveys: {
      aaii:
        surveyDay && aaiiBull !== null && aaiiNeut !== null && aaiiBear !== null && aaiiSpread !== null
          ? {
              asOf: surveyDay,
              bullish: roundTo(aaiiBull, 1),
              neutral: roundTo(aaiiNeut, 1),
              bearish: roundTo(aaiiBear, 1),
              spread: roundTo(aaiiSpread, 1),
            }
          : null,
      fearGreed:
        fgDay && fgScore !== null
          ? {
              score: roundTo(fgScore, 1),
              rating: nonEmptyStringOrNull(fgRaw?.rating) ?? 'neutral',
              previousScore: finiteOrNull(fgRaw?.previousScore) !== null ? roundTo(fgRaw!.previousScore as number, 1) : null,
              previousWeek: finiteOrNull(fgRaw?.previousWeek) !== null ? roundTo(fgRaw!.previousWeek as number, 1) : null,
              asOf: fgDay,
            }
          : null,
    },
  });
}
