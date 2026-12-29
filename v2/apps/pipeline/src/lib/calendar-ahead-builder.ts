import { scheduledReleases } from './release-calendar';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { asIsoDay, type CalendarEvent, type IsoDay } from '@aio/contracts';
import { resolveMarketCalendarSession } from '@aio/domain';
import type {
  V1EarningsCalendarFile,
  V1MacroCalendarFile,
  V1MarketDayFile,
  V1ScenarioStateFile,
} from './brief-sections-builder';
import { finiteOrNull, isRecord, nonEmptyStringOrNull, readOptionalJsonFile, validHttpUrlOrUndefined } from './fs-utils';

interface V1StaticCalendarFile {
  readonly calendarId?: string;
  readonly dates?: readonly string[];
}

const CALENDAR_LABELS: Readonly<
  Record<
    string,
    {
      readonly title: string;
      readonly kind: CalendarEvent['kind'];
      readonly market: CalendarEvent['market'];
      readonly importance: CalendarEvent['importance'];
    }
  >
> = {
  'us-fomc': { title: 'FOMC 금리 결정', kind: 'central_bank', market: 'US', importance: 'high' },
  'us-cpi': { title: '미국 CPI 발표', kind: 'macro', market: 'US', importance: 'high' },
  'us-pce': { title: '미국 PCE 물가 발표', kind: 'macro', market: 'US', importance: 'high' },
  'us-gdp': { title: '미국 GDP 성장률 발표', kind: 'macro', market: 'US', importance: 'high' },
  'us-ppi': { title: '미국 PPI 발표', kind: 'macro', market: 'US', importance: 'medium' },
  'us-nfp': { title: '미국 비농업 고용(NFP)', kind: 'macro', market: 'US', importance: 'high' },
  'us-retail': { title: '미국 소매판매', kind: 'macro', market: 'US', importance: 'medium' },
  'us-ism-mfg': { title: 'ISM 제조업 PMI', kind: 'macro', market: 'US', importance: 'medium' },
  'us-ism-svc': { title: 'ISM 서비스업 PMI', kind: 'macro', market: 'US', importance: 'medium' },
  'kr-bok': { title: '한국은행 기준금리 결정', kind: 'central_bank', market: 'KR', importance: 'high' },
};

const MACRO_DETAIL_HINT: Readonly<Record<string, string>> = {
  'us-pce': '연준 공식 물가 목표(2.0%) 기준 지표 · 금리·성장주 밸류에이션 직결',
  'us-gdp': '미국 실질 GDP 성장률 및 개인소비(PCE) 기여도 점검',
  'us-cpi': '소비자 물가 및 주거비/슈퍼코어 추세 확인',
  'us-ppi': '생산자 물가 · PCE 구성 항목 선행 점검',
  'us-nfp': '비농업 일자리 증감·실업률·시간당 임금 동시 발표',
  'us-retail': '미국 소비 경기 및 실질 수요 탄력 점검',
  'us-fomc': '기준금리 결정 및 연준 의장 기자회견',
  'us-ism-mfg': '제조업 신규주문·가격·고용 지수(50 기준 확장/위축)',
  'us-ism-svc': '서비스업 경기 및 임금·물가 압력 점검',
  'kr-bok': '한국은행 기준금리 및 통화정책방향 결정',
};

const HOLIDAY_NAMES_KO: Readonly<Record<'US' | 'KR', Readonly<Record<string, string>>>> = {
  US: {
    '2026-01-01': '신정', '2026-01-19': '마틴 루서 킹 데이', '2026-02-16': '대통령의 날', '2026-04-03': '성금요일',
    '2026-05-25': '메모리얼 데이', '2026-06-19': '준틴스', '2026-07-03': '독립기념일 대체휴일', '2026-09-07': '노동절',
    '2026-11-26': '추수감사절', '2026-12-25': '성탄절',
    '2027-01-01': '신정', '2027-01-18': '마틴 루서 킹 데이', '2027-02-15': '대통령의 날', '2027-03-26': '성금요일',
    '2027-05-31': '메모리얼 데이', '2027-06-18': '준틴스 대체휴일', '2027-07-05': '독립기념일 대체휴일', '2027-09-06': '노동절',
    '2027-11-25': '추수감사절', '2027-12-24': '성탄절 대체휴일',
    '2028-01-17': '마틴 루서 킹 데이', '2028-02-21': '대통령의 날', '2028-04-14': '성금요일', '2028-05-29': '메모리얼 데이',
    '2028-06-19': '준틴스', '2028-07-04': '독립기념일', '2028-09-04': '노동절', '2028-11-23': '추수감사절', '2028-12-25': '성탄절',
  },
  KR: {
    '2026-01-01': '신정', '2026-02-16': '설 연휴', '2026-02-17': '설 연휴', '2026-02-18': '설 연휴', '2026-03-02': '삼일절 대체휴일',
    '2026-05-01': '근로자의 날', '2026-05-05': '어린이날', '2026-05-25': '부처님오신날 대체휴일', '2026-06-03': '지방선거',
    '2026-07-17': '제헌절', '2026-08-17': '광복절 대체휴일', '2026-09-24': '추석 연휴', '2026-09-25': '추석 연휴',
    '2026-10-05': '개천절 대체휴일', '2026-10-09': '한글날', '2026-12-25': '성탄절', '2026-12-31': '연말 휴장',
    '2027-01-01': '신정', '2027-02-08': '설 연휴', '2027-02-09': '설 대체휴일', '2027-03-01': '삼일절', '2027-05-03': '근로자의 날 대체휴일',
    '2027-05-05': '어린이날', '2027-05-13': '부처님오신날', '2027-07-19': '제헌절 대체휴일', '2027-08-16': '광복절 대체휴일',
    '2027-09-14': '추석 연휴', '2027-09-15': '추석 연휴', '2027-09-16': '추석 연휴', '2027-10-04': '개천절 대체휴일',
    '2027-10-11': '한글날 대체휴일', '2027-12-27': '성탄절 대체휴일', '2027-12-31': '연말 휴장',
  },
};

function halfDayTitleKo(iso: IsoDay): string {
  const mmdd = iso.slice(5);
  if (mmdd === '12-24') return '미국 증시 조기 마감 (성탄절 이브 반일장)';
  if (mmdd === '07-03') return '미국 증시 조기 마감 (독립기념일 전일 반일장)';
  if (mmdd.startsWith('11-')) return '미국 증시 조기 마감 (추수감사절 익일 반일장)';
  return '미국 증시 조기 마감 (반일장)';
}

function isUsDstDate(iso: IsoDay): boolean {
  const probe = new Date(`${iso}T17:00:00Z`);
  const nyHour = Number(
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', hourCycle: 'h23' }).format(probe),
  );
  return nyHour === 13; // 17:00Z = 13:00 EDT (UTC-4) vs 12:00 EST (UTC-5)
}

function standingReleaseTimeKst(calId: string, iso: IsoDay): string | null {
  if (calId === 'kr-bok') return '10:00 KST';
  const dst = isUsDstDate(iso);
  if (calId === 'us-pce' || calId === 'us-gdp' || calId === 'us-cpi' || calId === 'us-ppi' || calId === 'us-nfp' || calId === 'us-retail') {
    return dst ? '21:30 KST' : '22:30 KST';
  }
  if (calId === 'us-ism-mfg' || calId === 'us-ism-svc') {
    return dst ? '23:00 KST' : '익일 00:00 KST';
  }
  if (calId === 'us-fomc') {
    return dst ? '익일 03:00 KST' : '익일 04:00 KST';
  }
  return null;
}

function addDaysIso(iso: IsoDay, days: number): IsoDay {
  const dt = new Date(`${iso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10) as IsoDay;
}

function formatRevCompact(rev: number | null): string | null {
  if (rev === null || !Number.isFinite(rev) || rev <= 0) return null;
  if (rev >= 1e9) return `매출 $${(rev / 1e9).toFixed(2)}B`;
  if (rev >= 1e6) return `매출 $${(rev / 1e6).toFixed(0)}M`;
  return null;
}

export function buildCalendarAhead(params: {
  readonly session: IsoDay;
  readonly macroCalendar: V1MacroCalendarFile | null;
  readonly earningsCalendar: V1EarningsCalendarFile | null;
  readonly scenarioState: V1ScenarioStateFile | null;
  readonly marketDay: V1MarketDayFile | null;
  readonly staticCalendarDir: string;
  readonly knownSymbols: ReadonlySet<string>;
  readonly extendedSymbols: ReadonlySet<string>;
  readonly macroObj: Readonly<Record<string, unknown>>;
}): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  const seen = new Set<string>();
  // The weekly board keeps completed days visible through Sunday.
  const elapsed = (new Date(params.session + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const weekStart = addDaysIso(params.session, -elapsed);
  const weekEnd = addDaysIso(params.session, 10);
  const cutoff14 = addDaysIso(params.session, 14);
  const cutoff45 = addDaysIso(params.session, 45);

  const nextScenarioEvt = params.scenarioState?.crossroads?.nextEvent ?? null;
  const macroPreviousHint = (calId: string): string | null => {
    const m = params.macroObj;
    if (calId === 'us-pce' && finiteOrNull(m.corePce) !== null) return `근원 ${(m.corePce as number).toFixed(1)}%`;
    if (calId === 'us-cpi' && finiteOrNull(m.coreCpi) !== null) return `근원 ${(m.coreCpi as number).toFixed(1)}%`;
    if (calId === 'us-nfp' && finiteOrNull(m.unemployment) !== null) return `실업률 ${(m.unemployment as number).toFixed(1)}%`;
    return null;
  };

  const pushEvent = (evt: CalendarEvent): void => {
    if (evt.date < weekStart || (evt.kind !== 'central_bank' && evt.date > cutoff45)) return;
    const key = `${evt.kind}:${evt.date}:${evt.symbol ?? evt.title}`;
    if (seen.has(key)) return;
    seen.add(key);
    events.push(evt);
  };

  for (const release of scheduledReleases) pushEvent(release);

  // A pinned annual decision list is an allowlist, never a source of actual results.
  const policyDates = new Map<string, Set<string>>();
  for (const id of ['kr-bok', 'us-fomc']) {
    const cal = readOptionalJsonFile<V1StaticCalendarFile>(join(params.staticCalendarDir, id + '-2027.json'));
    if (cal?.calendarId === id && Array.isArray(cal.dates)) policyDates.set(id, new Set(cal.dates));
  }
  // Reconcile both sources before sorting. Older artifacts still call the strategy meeting a decision.
  const addDate = (id: string, raw: unknown, source: 'macro' | 'static') => {
    const date = asIsoDay(raw);
    const calId = id === 'us-fed-rate' ? 'us-fomc' : id;
    if (!date || calId === 'us-fomc-strategy') return;
    if (date.startsWith('2027-')) {
      const official = policyDates.get(calId);
      if (official && !official.has(date)) return;
      if (calId === 'us-fomc' && /^2027-(10|12)-/.test(date)) return;
      if (calId === 'kr-bok' && /^2027-(03|06|09|12)-/.test(date)) return;
    }
    const spec = CALENDAR_LABELS[calId] ?? {
      title: calId, kind: 'macro' as const, market: calId.startsWith('kr-') ? 'KR' as const : 'US' as const, importance: 'medium' as const,
    };
    const tentative = calId === 'us-fomc' && date.startsWith('2027-');
    const isScenarioNext = nextScenarioEvt?.id === calId && nextScenarioEvt?.date === date;
    const whenMatch = isScenarioNext && nextScenarioEvt?.when ? /(\d{2}:\d{2}\s*KST)/.exec(nextScenarioEvt.when) : null;
    pushEvent({
      previous: macroPreviousHint(calId),
      timeKst: whenMatch?.[1] ?? standingReleaseTimeKst(calId, date),
      detail: MACRO_DETAIL_HINT[calId] ?? null,
      id: source + ':' + calId + ':' + date,
      date,
      ...spec,
      title: spec.title + (tentative ? ' (잠정)' : ''),
    });
  };
  for (const row of params.macroCalendar?.events ?? []) {
    const id = nonEmptyStringOrNull(row.calendarId);
    if (id) addDate(id, row.date, 'macro');
  }
  for (const id of Object.keys(params.macroCalendar?.schedules ?? {})) {
    for (const date of params.macroCalendar?.schedules?.[id] ?? []) addDate(id, date, 'macro');
  }
  if (existsSync(params.staticCalendarDir)) {
    for (const fileName of readdirSync(params.staticCalendarDir)) {
      if (!fileName.endsWith('.json')) continue;
      const cal = readOptionalJsonFile<V1StaticCalendarFile>(join(params.staticCalendarDir, fileName));
      const id = nonEmptyStringOrNull(cal?.calendarId);
      if (!id || !Array.isArray(cal?.dates)) continue;
      for (const date of cal.dates) addDate(id, date, 'static');
    }
  }

  // US & KR market holidays / half-days in the next 45 days.
  for (let offset = -elapsed; offset <= 45; offset += 1) {
    const d = addDaysIso(params.session, offset);
    const usCal = resolveMarketCalendarSession('US', d);
    const dayOfWeek = new Date(`${d}T12:00:00Z`).getUTCDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      if (usCal.status === 'closed') {
        const holidayName = HOLIDAY_NAMES_KO.US[d];
        const reasonKo = holidayName ? ` (${holidayName})` : '';
        pushEvent({
          id: `holiday:US:${d}`,
          date: d,
          market: 'US',
          kind: 'holiday',
          title: `미국 증시 휴장${reasonKo}`,
          importance: 'high',
          timeKst: '전일 휴장',
          detail: 'NYSE·Nasdaq 정규장 및 애프터마켓 휴장',
        });
      } else if (usCal.status === 'open' && usCal.halfDay) {
        const closeKst = isUsDstDate(d) ? '익일 02:00 KST 마감' : '익일 03:00 KST 마감';
        pushEvent({
          id: `halfday:US:${d}`,
          date: d,
          market: 'US',
          kind: 'holiday',
          title: halfDayTitleKo(d),
          importance: 'high',
          timeKst: closeKst,
          detail: '13:00 ET 조기 마감 · 거래량 축소에 따른 변동성·FTD 판단 유의',
        });
      }
    }
    const krCal = resolveMarketCalendarSession('KR', d);
    if (dayOfWeek !== 0 && dayOfWeek !== 6 && krCal.status === 'closed') {
      const holidayName = HOLIDAY_NAMES_KO.KR[d];
      const reasonKo = holidayName ? ` (${holidayName})` : '';
      pushEvent({
        id: `holiday:KR:${d}`,
        date: d,
        market: 'KR',
        kind: 'holiday',
        title: `한국 증시 휴장${reasonKo}`,
        importance: 'high',
        timeKst: '전일 휴장',
        detail: 'KRX 정규장 휴장 · 해외 증시 변동은 익거래일 일괄 반영',
      });
    }
  }

  // Keep the complete near-term calendar. Unregistered symbols have no stock detail link.
  const earnCandidates = (params.earningsCalendar?.earnings ?? [])
    .flatMap((row) => {
      const date = asIsoDay(row.date);
      const symbol = nonEmptyStringOrNull(row.symbol)?.toUpperCase();
      if (!date || !symbol || date < weekStart || date > cutoff45) return [];
      const inCore = params.knownSymbols.has(symbol);
      const inExt = params.extendedSymbols.has(symbol);
      const epsEst = finiteOrNull(row.epsEstimate);
      const revEst = finiteOrNull(row.revenueEstimate);
      const weight = finiteOrNull(row.indexWeight);
      if (!/^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(symbol)) return [];
      if (date > weekEnd && !inCore && !(date <= cutoff14 && (inExt || epsEst !== null || revEst !== null))) return [];
      const hourRaw = nonEmptyStringOrNull(row.hour)?.toLowerCase();
      const score = (weight ?? 0) * 100 + (inCore ? 40 : 0) + (revEst ? Math.log10(Math.max(1, revEst)) : 0);
      return [{ date, symbol, linked: inCore || inExt, epsEst, revEst, epsAct: finiteOrNull(row.epsActual), weight, hourRaw, score }];
    })
    .sort((a, b) => b.score - a.score || a.date.localeCompare(b.date))
    .filter((row, index) => row.date <= weekEnd || index < 30);

  for (const row of earnCandidates) {
    const timeKst = row.hourRaw === 'bmo' ? '장 시작 전(BMO)' : row.hourRaw === 'amc' ? '장 마감 후(AMC)' : null;
    pushEvent({
      id: `earn:${row.symbol}:${row.date}`,
      date: row.date,
      market: 'US',
      kind: 'earnings',
      title: `${row.symbol} 실적 ${row.epsAct !== null ? '발표' : row.date < params.session ? '일정' : '발표 예정'}`,
      ...(row.linked ? { symbol: row.symbol } : {}),
      importance: (row.weight !== null && row.weight >= 0.3) || (row.revEst !== null && row.revEst >= 1e9) ? 'high' : 'medium',
      consensus: row.epsEst !== null ? `EPS $${row.epsEst.toFixed(2)}` : null,
      actual: row.epsAct !== null ? `EPS $${row.epsAct.toFixed(2)}` : null,
      timeKst,
      detail: formatRevCompact(row.revEst),
    });
  }

  // Recent major company events / filings / regulatory / conferences from market-day.json.
  const corpEvents = (params.marketDay?.facts ?? [])
    .filter((f) => f.kind === 'company-event' && typeof f.materiality === 'number' && f.materiality >= 35)
    .sort((a, b) => ((b.materiality as number) || 0) - ((a.materiality as number) || 0))
    .slice(0, 8);
  for (const ev of corpEvents) {
    const date = asIsoDay(ev.date);
    const label = nonEmptyStringOrNull(ev.label);
    const subj = Array.isArray(ev.subjects) && typeof ev.subjects[0] === 'string' ? ev.subjects[0].toUpperCase() : null;
    const evType = nonEmptyStringOrNull(ev.event) ?? 'corporate';
    if (!date || !label) continue;
    const kindKo =
      evType === 'results'
        ? '실적 결과'
        : evType === 'filing'
          ? `${nonEmptyStringOrNull(ev.topic) ?? 'SEC'} 공시`
          : evType === 'regulatory'
            ? '규제·소송 이슈'
            : evType === 'conference'
              ? '컨퍼런스'
              : evType === 'deal'
                ? '계약·딜'
                : '주요 이벤트';
    const filingObj = isRecord(ev.filing) ? ev.filing : null;
    const chg = finiteOrNull(ev.change);
    pushEvent({
      id: nonEmptyStringOrNull(ev.id) ?? `corp:${subj ?? label}:${date}`,
      date,
      market: 'US',
      kind: evType === 'filing' ? 'filing' : evType === 'conference' ? 'conference' : 'corporate',
      title: `${label}${subj ? ` (${subj})` : ''} ${kindKo}`,
      symbol: subj,
      importance: ((ev.materiality as number) || 0) >= 42 ? 'high' : 'medium',
      timeKst: '최근 확정',
      detail: chg !== null ? `당일 변동 ${chg > 0 ? '+' : ''}${chg.toFixed(2)}%` : null,
      url: validHttpUrlOrUndefined(filingObj?.url),
    });
  }

  const kindRank = (kind: CalendarEvent['kind']): number => {
    if (kind === 'central_bank') return 0;
    if (kind === 'macro') return 1;
    if (kind === 'holiday') return 2;
    if (kind === 'auction') return 3;
    if (kind === 'corporate' || kind === 'conference' || kind === 'filing') return 4;
    return 5;
  };
  const impRank = (imp: CalendarEvent['importance']): number => (imp === 'high' ? 0 : imp === 'medium' ? 1 : 2);
  const ordered = events.sort(
    (a, b) => a.date.localeCompare(b.date) || kindRank(a.kind) - kindRank(b.kind) || impRank(a.importance) - impRank(b.importance),
  );
  // Reserve space for the next decision in each market even during earnings season.
  const next = new Set(['US', 'KR'].map((m) => ordered.find((e) => e.date >= params.session && e.kind === 'central_bank' && e.market === m)).filter(Boolean));
  // Preserve dated macro releases and closures even when the earnings pool is full.
  for (const event of ordered) {
    if (event.date <= weekEnd || (event.kind !== 'earnings' && event.date <= cutoff14)) next.add(event);
  }
  const others = ordered.filter((e) => !next.has(e)).slice(0, Math.max(0, 100 - next.size));
  return ordered.filter((e) => next.has(e) || others.includes(e));
}
