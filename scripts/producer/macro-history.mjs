// macro-history.json and macro-calendar.json lanes: raw FRED observations and official release schedules.
// Split out of scripts/fetch-data.mjs (pipeline redesign, 2026-10-19); fetch-data.mjs keeps the run order and re-exports
// every name it exported before.
import { readFile } from 'node:fs/promises';
import { atomicWriteFile } from '../lib/atomic-write.mjs';
import { buildIsmRuleEvents, buildMacroCalendarPayload, resolveFomcSchedule } from '../lib/official-calendars.mjs';
import { fetchJSON, _fetchRss } from '../lib/producer-http.mjs';
import { REPO_ROOT } from './paths.mjs';
import { seriesFetchDue } from '../lib/series-fetch-due.mjs';
import { isIsoDay } from '../../src/domain/shared/session-date.js';

// The 거시 screen needs direction, not just the latest print — the
// three-month pace of inflation, the Sahm-rule unemployment gap, the payroll trend, weekly claims and
// a year of daily rates/credit. One raw-observation artifact from FRED (the operator key in Actions);
// every derived figure is computed in src/domain/macro so the rule and its inputs stay inspectable.
// A series that fails keeps its previous observations, marked stale, instead of disappearing.
export const MACRO_HISTORY_SERIES = Object.freeze({
  cpiIndex:       { id: 'CPIAUCSL',      frequency: 'monthly', limit: 40,  unit: 'index', label: 'CPI-U (계절조정 지수)' },
  coreCpiIndex:   { id: 'CPILFESL',      frequency: 'monthly', limit: 40,  unit: 'index', label: '근원 CPI-U (계절조정 지수)' },
  // The official headline YoY is the NSA index; cards plot NSA so their history matches the value shown.
  cpiIndexNsa:    { id: 'CPIAUCNS',      frequency: 'monthly', limit: 40,  unit: 'index', label: 'CPI-U (계절조정 전 지수)' },
  coreCpiIndexNsa:{ id: 'CPILFENS',      frequency: 'monthly', limit: 40,  unit: 'index', label: '근원 CPI-U (계절조정 전 지수)' },
  pceIndex:       { id: 'PCEPI',         frequency: 'monthly', limit: 40,  unit: 'index', label: 'PCE 물가지수' },
  corePceIndex:   { id: 'PCEPILFE',      frequency: 'monthly', limit: 40,  unit: 'index', label: '근원 PCE 물가지수' },
  unemployment:   { id: 'UNRATE',        frequency: 'monthly', limit: 40,  unit: 'percent', label: '실업률' },
  // v58.55 (개편 v2 3e): CBO's natural rate of unemployment for the Taylor-rule reference (Okun gap). FRED also carries CBO's
  // projections years ahead, so the request stops at today — the latest row is the current quarter's estimate, not 2036.
  naturalUnemployment: { id: 'NROU',     frequency: 'quarterly', limit: 12, unit: 'percent', label: '자연실업률 (CBO 추정)', throughToday: true },
  payrolls:       { id: 'PAYEMS',        frequency: 'monthly', limit: 40,  unit: 'thousands', label: '비농업 고용자 수' },
  hourlyEarnings: { id: 'CES0500000003', frequency: 'monthly', limit: 40,  unit: 'usd-per-hour', label: '평균 시간당 임금' },
  retailSales:    { id: 'RSAFS',         frequency: 'monthly', limit: 40,  unit: 'usd-millions', label: '소매판매' },
  housingStarts:  { id: 'HOUST',         frequency: 'monthly', limit: 40,  unit: 'thousands-saar', label: '주택 착공' },
  // 2026-10-19 (expertise review): permits lead starts; shelter and services ex-shelter ("supercore") split sticky CPI.
  buildingPermits:{ id: 'PERMIT',        frequency: 'monthly', limit: 40,  unit: 'thousands-saar', label: '건축 허가' },
  shelterCpiIndex:{ id: 'CUSR0000SAH1',  frequency: 'monthly', limit: 40,  unit: 'index', label: 'CPI 주거비 (계절조정 지수)' },
  supercoreCpiIndex:{ id: 'CUSR0000SASL2RS', frequency: 'monthly', limit: 40, unit: 'index', label: 'CPI 주거비 제외 서비스 (계절조정 지수)' },
  fedFunds:       { id: 'FEDFUNDS',      frequency: 'monthly', limit: 40,  unit: 'percent', label: '실효 연방기금금리' },
  initialClaims:  { id: 'ICSA',          frequency: 'weekly',  limit: 110, unit: 'claims', label: '신규 실업수당 청구' },
  fedTargetUpper: { id: 'DFEDTARU',      frequency: 'daily',   limit: 400, unit: 'percent', label: '연준 목표 상단' },
  // v59.45 (P18-POLICY-01): the lower bound the crossroads policy path reads (it fell back to upper − 0.25 without it).
  fedTargetLower: { id: 'DFEDTARL',      frequency: 'daily',   limit: 400, unit: 'percent', label: '연준 목표 하단' },
  dgs2:           { id: 'DGS2',          frequency: 'daily',   limit: 280, unit: 'percent', label: '미 국채 2년' },
  dgs10:          { id: 'DGS10',         frequency: 'daily',   limit: 280, unit: 'percent', label: '미 국채 10년' },
  // v58.55 (개편 v2 5e): the remaining tenors of the 금리 · 환율 curve, so its dashed "1개월 전" line can be drawn. The
  // Treasury XML feed the curve reads carries only the current month (~8 sessions); FRED's H.15 constant-maturity series
  // are the same Treasury par yields with history. 50 observations (~10 weeks with holidays) cover 21 sessions back.
  dgs5:           { id: 'DGS5',          frequency: 'daily',   limit: 50,  unit: 'percent', label: '미 국채 5년' },
  dgs20:          { id: 'DGS20',         frequency: 'daily',   limit: 50,  unit: 'percent', label: '미 국채 20년' },
  dgs30:          { id: 'DGS30',         frequency: 'daily',   limit: 50,  unit: 'percent', label: '미 국채 30년' },
  // The short and middle tenors the curve was missing (1개월·3개월·6개월·1년·3년·7년). The Treasury
  // XML feed now carries them for today's cut (scripts/lib/macro-sources.mjs); these H.15 series give the same par yields
  // with history for the dashed "1개월 전" line, and DGS3MO replaces the 3-month point derived from T10Y3M.
  dgs1mo:         { id: 'DGS1MO',        frequency: 'daily',   limit: 50,  unit: 'percent', label: '미 국채 1개월' },
  dgs3mo:         { id: 'DGS3MO',        frequency: 'daily',   limit: 50,  unit: 'percent', label: '미 국채 3개월' },
  dgs6mo:         { id: 'DGS6MO',        frequency: 'daily',   limit: 50,  unit: 'percent', label: '미 국채 6개월' },
  dgs1:           { id: 'DGS1',          frequency: 'daily',   limit: 50,  unit: 'percent', label: '미 국채 1년' },
  dgs3:           { id: 'DGS3',          frequency: 'daily',   limit: 50,  unit: 'percent', label: '미 국채 3년' },
  dgs7:           { id: 'DGS7',          frequency: 'daily',   limit: 50,  unit: 'percent', label: '미 국채 7년' },
  // The FOMC Summary of Economic Projections' longer-run federal funds rate median (FRED FEDTARMDLR,
  // "Longer Run FOMC Summary of Economic Projections for the Fed Funds Rate, Median", one observation per SEP release date,
  // four a year). The Taylor tile's default r* = this median − the 2% inflation target, shown with the SEP date.
  sepLongRunFedFunds: { id: 'FEDTARMDLR', frequency: 'sep-release', limit: 8, unit: 'percent', label: 'FOMC 장기 연방기금금리 전망 중앙값 (SEP)' },
  t10y3m:         { id: 'T10Y3M',        frequency: 'daily',   limit: 280, unit: 'percentage-point', label: '10년-3개월 금리차' },
  realYield10:    { id: 'DFII10',        frequency: 'daily',   limit: 280, unit: 'percent', label: '10년 실질금리 (TIPS)' },
  breakeven10:    { id: 'T10YIE',        frequency: 'daily',   limit: 280, unit: 'percent', label: '10년 기대인플레이션' },
  // The expectations-anchor legs: the market 5y5y forward beside the breakeven, and Michigan's one-year survey. The
  // 5-10 year survey (the anchor's survey leg) is not on FRED and stays unread.
  fiveYearForward:{ id: 'T5YIFR',        frequency: 'daily',   limit: 280, unit: 'percent', label: '5년 후 5년 기대인플레이션' },
  michInflation1y:{ id: 'MICH',          frequency: 'monthly', limit: 40,  unit: 'percent', label: '미시간대 1년 기대인플레이션' },
  // P1469 (review 2026-10-04, term premium): the Federal Reserve Board's Kim-Wright 10-year term premium
  // (model estimate, official FRED series). NY Fed ACM is published only as a spreadsheet, so the same
  // concept is taken from the official FRED path and named by its model on screen.
  termPremium10:  { id: 'THREEFYTP10',   frequency: 'daily',   limit: 280, unit: 'percent', label: '10년 기간 프리미엄 (Kim-Wright)' },
  // v59.70 (X bookmarks #4): HY, IG and CCC keep everything FRED serves (ICE BofA series: the last three years, about 790
  // observations) so 매크로's credit chapter can place today's level in its own long range (quantile bands, no fixed line).
  hyOas:          { id: 'BAMLH0A0HYM2',  frequency: 'daily',   limit: 800, unit: 'percent', label: '하이일드 스프레드' },
  // investment-grade OAS — the junk-bond component is HY minus IG.
  igOas:          { id: 'BAMLC0A0CM',    frequency: 'daily',   limit: 800, unit: 'percent', label: '투자등급 회사채 스프레드' },
  // Rating tiers — stress usually starts in the weakest borrowers (CCC) before the HY average moves.
  // v59.75 (macro audit 11/7): BB and B keep the same three-year record as HY/IG/CCC. At 280 they held one year, so the
  // credit chapter could not place them in the same range as the other tiers and left them unread.
  bbOas:          { id: 'BAMLH0A1HYBB',  frequency: 'daily',   limit: 800, unit: 'percent', label: 'BB 등급 스프레드' },
  bOas:           { id: 'BAMLH0A2HYB',   frequency: 'daily',   limit: 800, unit: 'percent', label: 'B 등급 스프레드' },
  cccOas:         { id: 'BAMLH0A3HYC',   frequency: 'daily',   limit: 800, unit: 'percent', label: 'CCC 이하 스프레드' },
  // The yield a borrower actually pays (Treasury yield + spread). A spread can sit still while the yield rises with
  // Treasuries, so refinancing cost is read from these, not from the OAS rows.
  hyYield:        { id: 'BAMLH0A0HYM2EY', frequency: 'daily',  limit: 800, unit: 'percent', label: '하이일드 채권 금리' },
  cccYield:       { id: 'BAMLH0A3HYCEY', frequency: 'daily',   limit: 800, unit: 'percent', label: 'CCC 이하 채권 금리' },
  igYield:        { id: 'BAMLC0A0CMEY',  frequency: 'daily',   limit: 800, unit: 'percent', label: '투자등급 채권 금리' },
  // P1654 (owner 2026-10-12: fill free official data gaps): liquidity, growth and wider commodity/FX context from the
  // same operator FRED key. Raw observations only; readings are derived in src/domain/macro.
  fedBalanceSheet:{ id: 'WALCL',         frequency: 'weekly',  limit: 110, unit: 'usd-millions', label: '연준 총자산' },
  reverseRepo:    { id: 'RRPONTSYD',     frequency: 'daily',   limit: 280, unit: 'usd-billions', label: '역레포 잔액' },
  // v59.59 (logic refactor): WDTGAL, the Wednesday level — net liquidity is WALCL (Wednesday level) − TGA − RRP (that day),
  // and WTREGEN is the week average, so the three legs were not the same day. The series is refetched whole each run.
  treasuryAccount:{ id: 'WDTGAL',        frequency: 'weekly',  limit: 110, unit: 'usd-millions', label: '재무부 일반계정(TGA)' },
  sofr:           { id: 'SOFR',          frequency: 'daily',   limit: 280, unit: 'percent', label: 'SOFR 단기금리' },
  // The funding-plumbing gauge (SOFR − IORB on one date) and the third tank. IORB is published every calendar day, so the
  // same 280 rows reach back further than SOFR's business days; reserves are the Wednesday level beside WDTGAL.
  iorb:           { id: 'IORB',          frequency: 'daily',   limit: 280, unit: 'percent', label: '지급준비금 이자율(IORB)' },
  reserves:       { id: 'WRBWFRBL',      frequency: 'weekly',  limit: 110, unit: 'usd-millions', label: '은행 지급준비금' },
  financialConditions: { id: 'NFCI',     frequency: 'weekly',  limit: 110, unit: 'index', label: '시카고 연은 금융여건지수' },
  realGdp:        { id: 'GDPC1',         frequency: 'quarterly', limit: 24, unit: 'usd-billions-chained', label: '실질 GDP' },
  ppiFinalDemand: { id: 'PPIFIS',        frequency: 'monthly', limit: 40,  unit: 'index', label: '생산자물가(최종수요)' },
  consumerSentiment: { id: 'UMCSENT',    frequency: 'monthly', limit: 40,  unit: 'index', label: '미시간대 소비자심리' },
  jobOpenings:    { id: 'JTSJOL',        frequency: 'monthly', limit: 40,  unit: 'thousands', label: '구인 건수(JOLTS)' },
  // The labour-slowdown ladder's rungs (JOLTS hires/layoffs, private weekly hours, CPS re-entrants) and the household-survey
  // pair the unemployment-rate change is split into (unemployed and labour force, both thousands of persons), with U-6.
  jobHires:       { id: 'JTSHIL',        frequency: 'monthly', limit: 40,  unit: 'thousands', label: '채용 건수(JOLTS)' },
  jobLayoffs:     { id: 'JTSLDL',        frequency: 'monthly', limit: 40,  unit: 'thousands', label: '해고 건수(JOLTS)' },
  weeklyHours:    { id: 'AWHAETP',       frequency: 'monthly', limit: 40,  unit: 'hours', label: '민간 주당 평균 근로시간' },
  reentrants:     { id: 'LNS13023557',   frequency: 'monthly', limit: 40,  unit: 'thousands', label: '노동시장 재진입 실업자' },
  unemployed:     { id: 'UNEMPLOY',      frequency: 'monthly', limit: 40,  unit: 'thousands', label: '실업자 수' },
  laborForce:     { id: 'CLF16OV',       frequency: 'monthly', limit: 40,  unit: 'thousands', label: '경제활동인구' },
  u6:             { id: 'U6RATE',        frequency: 'monthly', limit: 40,  unit: 'percent', label: '광의 실업률(U-6)' },
  brent:          { id: 'DCOILBRENTEU',  frequency: 'daily',   limit: 280, unit: 'usd-per-barrel', label: '브렌트유' },
  natGas:         { id: 'DHHNGSP',       frequency: 'daily',   limit: 280, unit: 'usd-per-mmbtu', label: '천연가스(헨리허브)' },
  copper:         { id: 'PCOPPUSDM',     frequency: 'monthly', limit: 40,  unit: 'usd-per-ton', label: '구리' },
  usdCny:         { id: 'DEXCHUS',       frequency: 'daily',   limit: 280, unit: 'cny-per-usd', label: '위안/달러' },
  // v59.75 (macro audit 11/7): the rate-differential driver behind USD/JPY and USD/KRW. FRED carries Japan's and Korea's
  // 10-year government yields only as the OECD monthly series (long-term rates, monthly mean), so the US leg is the same
  // OECD series rather than daily DGS10 — the two legs of a spread share one basis and one month.
  usLongRate:     { id: 'IRLTLT01USM156N', frequency: 'monthly', limit: 40, unit: 'percent', label: '미국 장기금리 (OECD, 10년 국채 월평균)' },
  jpLongRate:     { id: 'IRLTLT01JPM156N', frequency: 'monthly', limit: 40, unit: 'percent', label: '일본 장기금리 (OECD, 10년 국채 월평균)' },
  krLongRate:     { id: 'IRLTLT01KRM156N', frequency: 'monthly', limit: 40, unit: 'percent', label: '한국 장기금리 (OECD, 10년 국채 월평균)' },
  // v59.75 (macro audit 11/7): industrial production (Fed G.17), the official monthly output series the growth chapter reads
  // beside retail sales — its flip line named ISM, which is not collected (ISM data is licensed and not on FRED).
  industrialProduction: { id: 'INDPRO',  frequency: 'monthly', limit: 40,  unit: 'index', label: '산업생산 지수 (연준 G.17)' }
});
export const MACRO_HISTORY_OUT = `${REPO_ROOT}/public-data/macro-history.json`;

export function parseFredObservations(payload) {
  return (payload?.observations || [])
    .map((row) => ({ date: String(row?.date || ''), value: Number.parseFloat(row?.value) }))
    .filter((row) => /^\d{4}-\d{2}-\d{2}$/.test(row.date) && Number.isFinite(row.value))
    .sort((a, b) => a.date.localeCompare(b.date));
}

// 2026-10-14 (live review 4f): decades of context for the few gauges a reader compares with history — monthly means since
// 1990 (or the series' start) via FRED's own aggregation/transformation. Carried inside macro-history.json as `long`
// and refetched at most once a day. The screen reads where today's value sits in that history; a range, not a forecast.
export const MACRO_LONG_SERIES = Object.freeze({
  fedFunds:     { id: 'FEDFUNDS',     units: 'lin', unit: 'percent', label: '기준금리(실효 연방기금금리)' },
  dgs10:        { id: 'DGS10',        units: 'lin', unit: 'percent', label: '미국 10년물 금리' },
  dgs2:         { id: 'DGS2',         units: 'lin', unit: 'percent', label: '미국 2년물 금리' },
  t10y3m:       { id: 'T10Y3M',       units: 'lin', unit: 'percentage-points', label: '10년물 − 3개월물 금리차' },
  realYield10:  { id: 'DFII10',       units: 'lin', unit: 'percent', label: '10년 실질금리' },
  coreCpiYoY:   { id: 'CPILFESL',     units: 'pc1', unit: 'percent', label: '근원 CPI 전년 대비' },
  unemployment: { id: 'UNRATE',       units: 'lin', unit: 'percent', label: '실업률' },
  vix:          { id: 'VIXCLS',       units: 'lin', unit: 'index', label: 'VIX' }
});
export async function collectMacroLongHistory(key, previousLong, { fetchFn = fetchJSON, nowMs = Date.now(), minAgeMs = 20 * 3600000 } = {}) {
  const previousMs = Date.parse(previousLong?.generatedAt || '');
  if (previousLong?.series && Number.isFinite(previousMs) && nowMs - previousMs >= 0 && nowMs - previousMs < minAgeMs) return previousLong; // a series FRED cannot serve is retried next day, not every run
  const series = {};
  const failed = [];
  for (const [field, spec] of Object.entries(MACRO_LONG_SERIES)) {
    const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${spec.id}&api_key=${key}&file_type=json&observation_start=1990-01-01&frequency=m&aggregation_method=avg&units=${spec.units}`;
    try {
      const observations = parseFredObservations(await fetchFn(url));
      if (observations.length < 120) throw new Error('too-few-observations');
      series[field] = { id: spec.id, label: spec.label, unit: spec.unit, transform: spec.units === 'pc1' ? 'percent-change-from-year-ago' : 'monthly-mean', fetchedAt: new Date(nowMs).toISOString(), observations: observations.map((row) => [row.date.slice(0, 7), Math.round(row.value * 100) / 100]) };
    } catch (error) {
      failed.push(field);
      const kept = previousLong?.series?.[field];
      // v59.45 (P18-LONG-01): a kept series keeps the date it was fetched, so its mid-month mean stays a partial month.
      if (kept?.observations?.length) series[field] = { ...kept, stale: true, ...(kept.fetchedAt || previousLong?.generatedAt ? { fetchedAt: kept.fetchedAt || previousLong.generatedAt } : {}) };
      console.warn(`[fetch-data] macro long history ${spec.id} failed: ${error?.message || error}`);
    }
  }
  if (!Object.keys(series).length) return previousLong || null;
  return { generatedAt: new Date(nowMs).toISOString(), frequency: 'monthly', columns: ['month', 'value'], failed, series };
}

// The newest `limit` observations of one series; a series with published projections (NROU) stops at today.
export function macroHistoryUrl(spec, key, nowMs = Date.now()) {
  const end = spec.throughToday ? `&observation_end=${new Date(nowMs).toISOString().slice(0, 10)}` : '';
  return `https://api.stlouisfed.org/fred/series/observations?series_id=${spec.id}&api_key=${key}&file_type=json&sort_order=desc&limit=${spec.limit}${end}`;
}

// v59.70 (data audit R3): every 30-minute cycle used to refetch all 53 series (~2,500 FRED calls a day) although FRED
// publishes a daily series once a day and a monthly one once a month. The refetch rule (frequency interval plus the
// release watch of a series with an official calendar) lives in scripts/lib/series-fetch-due.mjs, shared with the
// data.json FRED plane (fred.mjs) since v60.46.
/** Whether one series should be fetched this run, given its previously published entry. */
export function macroSeriesDue(spec, kept, { nowMs = Date.now(), schedules = null } = {}) {
  if (!kept?.observations?.length || kept.stale) return true;
  return seriesFetchDue(spec, Date.parse(kept.fetchedAt || ''), { nowMs, schedules });
}

// v60.72 (producer-dates): FRED posts the H.15 tenors a day or two after the Treasury publishes the same par yields, so
// the 2-year here ended 11/25 while data.json's macro.dgs2 (macro-merge.mjs, Treasury promoted over FRED) was 11/27:
// the policy-path gap read +74bp(11/25) on 시장 상태 and +0.82%p(11/27) on 매크로 and 금리와 환율. Each daily tenor takes
// the Treasury rows dated after its last FRED observation (same par yields: 11/17–11/25 match to the hundredth), marked
// `officialTail`, so every reader of the history sees the date data.json shows. The tail is rebuilt each run from the
// previous tail and the fresh Treasury plane; a FRED fetch that reaches those dates replaces them.
export const TREASURY_TAIL_FIELDS = Object.freeze(['dgs1mo', 'dgs3mo', 'dgs6mo', 'dgs1', 'dgs2', 'dgs3', 'dgs5', 'dgs7', 'dgs10', 'dgs20', 'dgs30']);
const TREASURY_TAIL_SOURCE = 'us-treasury-official-primary';
const tailRows = (entry) => (entry?.officialTail?.from ? (entry.observations || []).filter(([date]) => date >= entry.officialTail.from) : []);

/**
 * One series entry with the Treasury rows newer than its last FRED observation appended. `treasury` is the fresh
 * Treasury plane (caller applies planeFresh) or null; `prior` is the previously published entry.
 */
export function withTreasuryTail(entry, prior, field, treasury) {
  if (!entry?.observations?.length) return entry;
  const { officialTail: _tail, ...base } = entry;
  const fred = entry.officialTail?.from ? entry.observations.filter(([date]) => date < entry.officialTail.from) : entry.observations;
  const last = fred.at(-1)?.[0] || '';
  const rows = new Map(tailRows(prior).concat(tailRows(entry)));
  for (const row of Array.isArray(treasury?.series) ? treasury.series : []) {
    const value = Number(row?.values?.[field]);
    if (isIsoDay(row?.observedAt) && row?.values?.[field] != null && Number.isFinite(value)) rows.set(row.observedAt, value);
  }
  const tail = [...rows].filter(([date]) => date > last).sort((a, b) => a[0].localeCompare(b[0]));
  if (!tail.length) return { ...base, observations: fred };
  return { ...base, observations: [...fred, ...tail], officialTail: { source: TREASURY_TAIL_SOURCE, from: tail[0][0], through: tail.at(-1)[0] } };
}

export async function writeMacroHistory(key, { fetchFn = fetchJSON, nowMs = Date.now(), schedules: givenSchedules, treasury: treasuryPlane = null } = {}) {
  let previous = null;
  try { previous = JSON.parse(await readFile(MACRO_HISTORY_OUT, 'utf8')); } catch { /* first producer run */ }
  if (!key) return { written: false, reason: 'api-key-not-configured' };
  const schedules = givenSchedules !== undefined ? givenSchedules
    : await readFile(MACRO_CALENDAR_OUT, 'utf8').then((text) => JSON.parse(text)?.schedules || null).catch(() => null);
  const series = {};
  const failed = [];
  const kept = [];
  for (const [field, spec] of Object.entries(MACRO_HISTORY_SERIES)) {
    const prior = previous?.series?.[field];
    if (prior?.id === spec.id && !macroSeriesDue(spec, prior, { nowMs, schedules })) { series[field] = prior; kept.push(field); continue; }
    const url = macroHistoryUrl(spec, key, nowMs);
    try {
      const observations = parseFredObservations(await fetchFn(url));
      if (observations.length < 3) throw new Error('too-few-observations');
      series[field] = { id: spec.id, label: spec.label, frequency: spec.frequency, unit: spec.unit, fetchedAt: new Date(nowMs).toISOString(), stale: false, observations: observations.map((row) => [row.date, row.value]) };
    } catch (error) {
      failed.push(field);
      const kept = previous?.series?.[field];
      if (kept?.observations?.length) series[field] = { ...kept, stale: true };
      console.warn(`[fetch-data] macro history ${spec.id} failed: ${error?.message || error}`);
    }
  }
  if (!Object.keys(series).length) return { written: false, reason: 'all-series-failed' };
  const treasury = await Promise.resolve(treasuryPlane).catch(() => null);
  for (const field of TREASURY_TAIL_FIELDS) if (series[field]) series[field] = withTreasuryTail(series[field], previous?.series?.[field], field, treasury);
  const payload = {
    schemaVersion: 'macro-history.v1',
    generatedAt: new Date(nowMs).toISOString(),
    source: 'FRED, Federal Reserve Bank of St. Louis',
    sourceKind: 'T1_OFFICIAL',
    status: failed.length ? 'partial' : 'ok',
    failed,
    columns: ['date', 'value'],
    series,
    long: await collectMacroLongHistory(key, previous?.long || null, { fetchFn, nowMs }).catch(() => previous?.long || null)
  };
  await atomicWriteFile(MACRO_HISTORY_OUT, JSON.stringify(payload));
  return { written: true, series: Object.keys(series).length, fetched: Object.keys(series).length - kept.length, kept: kept.length, failed };
}

// The release dates of the four FRED-published indicators the calendar shows. The browser calendar was a
// hand-maintained array that ran out after 2026-12; the producer now writes the official FRED release schedule each
// run (BOK is not a FRED release and stays on its annual official calendar; FOMC/ISM: see P1731/P1733 below).
export const MACRO_CALENDAR_OUT = `${REPO_ROOT}/public-data/macro-calendar.json`;
export const MACRO_CALENDAR_RELEASES = Object.freeze({ 'us-retail': 9, 'us-cpi': 10, 'us-nfp': 50, 'us-pce': 54 });
// The same artifact now also carries the FOMC meetings (official Fed page, rechecked at most every 12h,
// previous parse kept on failure) and the rule-derived ISM PMI dates; neither needs the FRED key. I/O is injectable
// so the gate can run this end to end on fixtures without touching public-data.
export async function writeMacroCalendar(key, { fetchFn = fetchJSON, fetchTextFn = (url) => _fetchRss(url, 15000), nowMs = Date.now(), outPath = MACRO_CALENDAR_OUT, readFn = readFile, writeFn = atomicWriteFile } = {}) {
  let previous = null;
  try { previous = JSON.parse(await readFn(outPath, 'utf8')); } catch { /* first producer run */ }
  const start = new Date(nowMs - 45 * 86400000).toISOString().slice(0, 10);
  const end = new Date(nowMs + 400 * 86400000).toISOString().slice(0, 10);
  const schedules = {};
  const failed = [];
  for (const [calendarId, releaseId] of Object.entries(MACRO_CALENDAR_RELEASES)) {
    if (!key) { failed.push(calendarId); continue; }
    const url = `https://api.stlouisfed.org/fred/release/dates?release_id=${releaseId}&realtime_start=${start}&realtime_end=${end}&include_release_dates_with_no_data=true&sort_order=asc&limit=60&api_key=${key}&file_type=json`;
    try {
      const payload = await fetchFn(url);
      const dates = [...new Set((payload?.release_dates || []).map((row) => String(row?.date || '')).filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)))].sort();
      if (!dates.length) throw new Error('no-dates');
      schedules[calendarId] = dates;
    } catch (error) {
      failed.push(calendarId);
      console.warn(`[fetch-data] macro calendar ${calendarId} failed: ${error?.message || error}`);
    }
  }
  const fomc = await resolveFomcSchedule({ previous, fetchHtml: fetchTextFn, nowMs });
  if (fomc.meta.fomcStatus !== 'ok') console.warn(`[fetch-data] FOMC calendar ${fomc.meta.fomcStatus}: ${fomc.meta.fomcReason}`);
  const ismEvents = buildIsmRuleEvents({ fromMs: nowMs - 45 * 86400000, toMs: nowMs + 400 * 86400000 });
  const payload = buildMacroCalendarPayload({ nowMs, fredSchedules: schedules, fredFailed: failed, fredFailureReason: key ? null : 'api-key-not-configured', previous, fomc, ismEvents });
  if (!payload) return { written: false, reason: 'nothing-to-publish' };
  await writeFn(outPath, JSON.stringify(payload));
  return { written: true, releases: Object.keys(payload.schedules).length, failed, fomcStatus: payload.meta.fomcStatus, fomcReason: payload.meta.fomcReason, fomcFetched: fomc.fetched };
}
