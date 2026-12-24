// The one reading of a scheduled US release that has happened. The November jobs report
// (payrolls -6천 명, unemployment 4.0% against a 4.1% forecast) was read from payrolls alone as '급랭 — 경기 침체 경계'
// although unemployment fell, the 10-year's -6bp that day was linked nowhere, the labour chapter's next date read
// '발표 일정을 확인하지 못했습니다', and a retail-sales "figures coming" notice stood 18 days. Every screen that names a
// release quotes this owner: what came out against the forecast and the previous print (all headline components), one
// reading that reconciles them, the market on the release day (10-year, dollar, S&P 500 from the day ledger) and the next
// date of the same release (the official schedule only; after it runs out the face says so plainly).
import { releaseZones } from './release-zones.js';
import { monthIndex, seriesOf } from './macro-read.js';
import { RULES } from '../rules/thresholds.js';
import { formatKstWhen, releaseAtMs, RELEASE_NAMES } from '../briefing/schedule.js';
import { buildCloseSeries } from '../market/session/close-series.js';
import { signedText, readNumber } from '../shared/number.js';
import { isIsoDay as isoDay } from '../shared/session-date.js';

const DAY = 86400000;
export { RELEASE_NAMES };
const CLAUSE_NAMES = Object.freeze({ 'us-nfp': '고용', 'us-ppi': 'PPI', 'us-cpi': 'CPI', 'us-pce': 'PCE', 'us-retail': '소매판매' });
// A release the calendar says is out but whose figures are not in yet says so for this long; after it the card says the
// figures were not received (with the release date), never "공식 수치는 다음 데이터 갱신 때" 18 days on.
export const PENDING_NOTICE_MAX_MS = 2 * DAY;
// A reading leads a screen (the 발표 head, 브리핑·오늘 bridge, 금리 reaction line) for this many days after the release.
export const RELEASE_LEAD_DAYS = 3;
// A one-day 10-year move smaller than this is "거의 그대로" in the reaction clause.
export const RATE_DAY_MOVE_BP = 3;

const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const monthName = (date) => `${Number(String(date).slice(5, 7))}월`;
const pp = (value, digits = 2) => signedText(value, digits, '%p');
const pct = (value, digits = 2) => signedText(value, digits, '%');
const man = (thousands) => (thousands === 0 ? '0명' : `${signedText(thousands / 10, 1, '')}만 명`);

/** A release day in Korean time with its weekday and clock ("12/10(목) 22:30 KST"), the one face form of a release date. */
export function releaseWhen(id, date) {
  const at = releaseAtMs(id, date);
  return Number.isFinite(at) ? `${formatKstWhen(at).label} KST` : null;
}

/**
 * The next release of `id` after `nowMs` (its clock time not yet passed), from the official schedule only: no date is
 * derived by rule or month advance (aio-core.js refreshMacroCalendarFromOfficialSchedule). { date, atMs, when } or, once
 * the published schedule has run out, { expired: true, lastDate, said } — said plainly, not as an error. null without any
 * schedule rows for `id`.
 */
export function nextReleaseOf(id, { schedules = {}, nowMs = Date.now() } = {}) {
  const dates = (Array.isArray(schedules?.[id]) ? schedules[id] : []).filter(isoDay).sort();
  if (!dates.length) return null;
  const due = (date) => { const at = releaseAtMs(id, date); return Number.isFinite(at) ? at > nowMs : date > iso(nowMs); };
  const listed = dates.find(due);
  if (listed) return { date: listed, atMs: releaseAtMs(id, listed), when: releaseWhen(id, listed) };
  const lastDate = dates.at(-1);
  return { expired: true, date: null, lastDate, when: null,
    said: `공식 일정 자료가 ${Number(lastDate.slice(5, 7))}/${Number(lastDate.slice(8, 10))}까지라 다음 ${RELEASE_NAMES[id] || '발표'} 날짜는 아직 자료에 없습니다` };
}
/** The next-date words of a chapter or card: the KST date when scheduled, the expiry sentence after the schedule ends. */
export const nextReleaseText = (next) => (next?.when ? next.when : next?.said || '');

// The day the release of `id` most recently came out (its clock time passed), from the official schedule.
function lastPublished(id, { schedules, nowMs }) {
  const out = (date) => { const at = releaseAtMs(id, date); return Number.isFinite(at) ? at <= nowMs : date <= iso(nowMs); };
  return (Array.isArray(schedules?.[id]) ? schedules[id] : []).filter((date) => isoDay(date) && out(date)).sort().pop() || null;
}

// The ledger's release facts of that day (channel posts carry the forecast), matched to a component by its label.
const COMPONENT_MATCH = Object.freeze({
  payrolls: /비농업|nonfarm|payroll|\bnfp\b/i, unemployment: /실업률|unemployment/i, wages: /시간당|hourly|earnings|임금/i,
  coreCpi: /근원.*(\bcpi\b|소비자물가)|core cpi/i, cpi: /\bcpi\b|소비자물가/i, corePce: /근원.*\bpce\b|core pce/i, retail: /소매|retail/i
});
function ledgerRelease(day, date, component) {
  const re = COMPONENT_MATCH[component];
  return (Array.isArray(day?.facts) ? day.facts : []).find((fact) => fact?.kind === 'release' && fact.date === date && re.test(String(fact.label || fact.id || ''))
    && !(component === 'retail' && /근원|자동차 제외|\bcore\b|ex[- ]?autos?/i.test(fact.label || fact.id || ''))
    && !(component === 'cpi' && COMPONENT_MATCH.coreCpi.test(String(fact.label || fact.id || '')))) || null;
}
const num = readNumber;

// Each release's headline components from macro-history (the official series) for the month `period`.
function componentsOf(id, macroHistory, day, date) {
  const step = (field) => { const rows = seriesOf(macroHistory, field); const [a, b] = rows.slice(-2); return a && b && monthIndex(b.date) - monthIndex(a.date) === 1 ? { a, b } : null; };
  const forecastOf = (component) => { const fact = ledgerRelease(day, date, component); return fact ? num(fact.forecast) : null; };
  if (id === 'us-nfp') {
    const levels = seriesOf(macroHistory, 'payrolls');
    const k = levels.length;
    const adjacent = (i) => i > 0 && monthIndex(levels[i].date) - monthIndex(levels[i - 1].date) === 1;
    if (k < 2 || !adjacent(k - 1)) return null;
    const payroll = levels[k - 1].value - levels[k - 2].value;
    const prevPayroll = k > 2 && adjacent(k - 2) ? levels[k - 2].value - levels[k - 3].value : null;
    const u = step('unemployment');
    const unemployment = u && u.b.date === levels[k - 1].date ? { actual: u.b.value, previous: u.a.value } : null;
    return { period: levels[k - 1].date, list: [
      { id: 'payrolls', label: '일자리', unit: 'k', actual: payroll, previous: prevPayroll, forecast: forecastOf('payrolls') },
      ...(unemployment ? [{ id: 'unemployment', label: '실업률', unit: '%', ...unemployment, forecast: forecastOf('unemployment') }] : [])] };
  }
  const mom = (field) => { const s = step(field); return s ? { period: s.b.date, value: (s.b.value / s.a.value - 1) * 100 } : null; };
  if (id === 'us-cpi') {
    const core = mom('coreCpiIndex'); const head = mom('cpiIndex');
    if (!core) return null;
    return { period: core.period, list: [{ id: 'coreCpi', label: '근원 전월 대비', unit: 'mom', actual: core.value, previous: null, forecast: forecastOf('coreCpi') },
      ...(head && head.period === core.period ? [{ id: 'cpi', label: '전체 전월 대비', unit: 'mom', actual: head.value, previous: null, forecast: forecastOf('cpi') }] : [])] };
  }
  if (id === 'us-pce') {
    const core = mom('corePceIndex');
    return core ? { period: core.period, list: [{ id: 'corePce', label: '근원 전월 대비', unit: 'mom', actual: core.value, previous: null, forecast: forecastOf('corePce') }] } : null;
  }
  if (id === 'us-ppi') {
    const price = mom('ppiFinalDemand');
    return price ? { period: price.period, list: [{ id: 'ppi', label: '최종수요 전월 대비', unit: 'mom', actual: price.value, previous: null, forecast: null }] } : null;
  }
  if (id === 'us-retail') {
    const retail = mom('retailSales');
    const [older, prior] = seriesOf(macroHistory, 'retailSales').slice(-3);
    const previous = older?.value > 0 && prior && retail && monthIndex(prior.date) === monthIndex(retail.period) - 1
      && monthIndex(prior.date) === monthIndex(older.date) + 1 ? (prior.value / older.value - 1) * 100 : null;
    return retail ? { period: retail.period, list: [{ id: 'retail', label: '전월 대비', unit: 'mom', actual: retail.value, previous, forecast: forecastOf('retail') }] } : null;
  }
  return null;
}

export const componentValue = (c) => valueText(c, c.actual);
const valueText = (c, value) => (c.unit === 'k' ? man(value) : c.unit === '%' ? `${value.toFixed(1)}%` : pct(value, c.unit === 'mom' && (c.id === 'retail' || c.id === 'ppi') ? 1 : 2));
// "실업률 4.0%(예상 4.1%, 직전 4.1%)": the actual with the forecast and the previous print when known.
export function componentText(c) {
  const around = [c.forecast != null ? `예상 ${valueText(c, c.forecast)}` : null, c.previous != null ? `직전 ${valueText(c, c.previous)}` : null].filter(Boolean);
  return `${c.label} ${valueText(c, c.actual)}${around.length ? `(${around.join(', ')})` : ''}`;
}

/**
 * The jobs report's components read together. Payrolls under the slow line with unemployment at or below the forecast and
 * not above the previous print is 엇갈림 (mixed), as is solid payrolls with unemployment up 0.2%p or more; weak payrolls
 * with a rising rate is 둔화 (weak); otherwise the payroll band stands.
 */
export const RELEASE_KIND_WORDS = Object.freeze({ mixed: '엇갈림', weak: '둔화 확인', band: null });
function nfpKind(list) {
  const payroll = list.find((c) => c.id === 'payrolls'); const rate = list.find((c) => c.id === 'unemployment');
  if (!payroll || !rate) return 'band';
  const JOB = RULES.payrollPrintK;
  const rateDelta = rate.previous != null ? rate.actual - rate.previous : null;
  const rateBetter = (rateDelta != null && rateDelta < -1e-9) || (rate.forecast != null && rate.actual < rate.forecast - 1e-9);
  const rateWorse = (rateDelta != null && rateDelta > 1e-9) || (rate.forecast != null && rate.actual > rate.forecast + 1e-9);
  if (payroll.actual < JOB.slow) return rateBetter && !rateWorse ? 'mixed' : rateWorse ? 'weak' : 'band';
  return rateDelta != null && rateDelta >= 0.2 - 1e-9 ? 'mixed' : 'band';
}

/**
 * The release day's market close moves (US session of the release): the 10-year (bp), the dollar index and the S&P 500 (%),
 * from the day ledger's price facts of that date, else the close history. null when no 10-year move of that day is known.
 */
export function releaseDayReaction({ day = null, history = [], date } = {}) {
  const fact = (asset) => (Array.isArray(day?.facts) ? day.facts : []).find((row) => row?.kind === 'price' && row.asset === asset && row.date === date && readNumber(row.change) != null) || null;
  const close = (field, bp) => {
    const rows = buildCloseSeries(history, field);
    const i = rows.findIndex((row) => row.date === date);
    if (i < 1) return null;
    const [a, b] = [Number(rows[i - 1].value), Number(rows[i].value)];
    return Number.isFinite(a) && Number.isFinite(b) && a ? (bp ? (b - a) * 100 : (b / a - 1) * 100) : null;
  };
  const tnx = fact('tnx') ? Number(fact('tnx').change) : close('tnx', true);
  if (tnx == null) return null;
  const dxy = fact('dxy') ? Number(fact('dxy').change) : close('dxy', false);
  const spx = fact('spx') ? Number(fact('spx').change) : close('spx', false);
  const parts = [`10년 금리 ${pp(tnx / 100)}`, dxy != null ? `달러 ${pct(dxy)}` : null, spx != null ? `S&P 500 ${pct(spx)}` : null].filter(Boolean);
  return { date, tnxBp: tnx, dxyPct: dxy, spxPct: spx, text: parts.join(', ') };
}

// What the bond market did with the print, direction only: a weak print with the 10-year down is the print's side.
/**
 * The release head's why: how the release day's market took it. Rates that barely moved beside a stock move of 1% or more
 * say the move's reason lies outside this release; a rate move says the release was taken that way. '' without a reaction.
 */
function headWhy(reaction, reactionSaid) {
  if (!reaction || !reactionSaid) return ' 발표일 금리 반응이 확인되지 않아 시장에 미친 영향은 아직 판단하기 어렵습니다.';
  if (Math.abs(reaction.tnxBp) < RATE_DAY_MOVE_BP && Number.isFinite(reaction.spxPct) && Math.abs(reaction.spxPct) >= 1) {
    return ` 발표일 채권 금리가 거의 그대로여서, 그날 S&P 500 ${reaction.spxPct < 0 ? '하락' : '상승'}의 이유를 이 발표에서 찾기는 어렵습니다.`;
  }
  if (Math.abs(reaction.tnxBp) < RATE_DAY_MOVE_BP) return ' 발표일 채권 금리가 거의 그대로여서 금리에 미친 영향은 뚜렷하지 않습니다.';
  return ` 발표일 ${reactionSaid}.`;
}

function reactionRead(kind, reaction, payrollWeak) {
  if (!reaction) return '';
  const moved = Math.abs(reaction.tnxBp) >= RATE_DAY_MOVE_BP;
  if (!moved) return '채권 금리는 거의 그대로였습니다';
  if (payrollWeak) return reaction.tnxBp < 0 ? '채권은 약한 일자리 쪽으로 반응해 금리가 내렸습니다' : '일자리가 약했는데도 금리는 올라 다른 재료가 더 컸습니다';
  return reaction.tnxBp > 0 ? '금리가 올라 발표를 금리 부담 쪽으로 받았습니다' : '금리가 내려 발표를 부담 완화 쪽으로 받았습니다';
}

/**
 * One release's reading for the clock `nowMs`, or null when the release has no date. `state`: 'in' (figures in hand),
 * 'pending' (out per the calendar, figures not in, within PENDING_NOTICE_MAX_MS) or 'missing' (past it).
 * Inputs: macroHistory (official series), day (market-day.json), history (closes), schedules (official dates).
 */
export function releaseReading(id, { macroHistory = null, day = null, history = [], schedules = {}, nowMs = Date.now() } = {}) {
  if (!RELEASE_NAMES[id]) return null;
  const comps = componentsOf(id, macroHistory, day, null);
  const date = lastPublished(id, { schedules, nowMs });
  if (!date) return null;
  const name = RELEASE_NAMES[id];
  const next = nextReleaseOf(id, { schedules, nowMs });
  const base = { id, name, date, when: releaseWhen(id, date), next };
  // The figures belong to this release when their month is the one it reports: one to two months before the release day.
  const gap = comps ? (Date.parse(date) - Date.parse(comps.period)) / DAY : NaN;
  const matches = comps && (id === 'us-ppi' ? monthIndex(date) - monthIndex(comps.period) === 1 : gap > 28 && gap < 62);
  // Figures of a later month than this release reports (a clock set back over newer data) are not this release's: no reading.
  const newer = comps && gap <= 28;
  if (newer) return null;
  if (!matches) {
    const ageMs = nowMs - (releaseAtMs(id, date) ?? Date.parse(`${date}T13:30:00Z`));
    const state = ageMs <= PENDING_NOTICE_MAX_MS ? 'pending' : 'missing';
    return { ...base, state, text: state === 'pending' ? `${name} ${base.when || date} 발표 — 공식 수치를 받는 중입니다.` : `${name} ${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))} 발표분 공식 수치를 받지 못했습니다.` };
  }
  const { list } = componentsOf(id, macroHistory, day, date);
  const zone = releaseZones(id, macroHistory);
  const kind = id === 'us-nfp' ? nfpKind(list) : 'band';
  const payroll = list.find((c) => c.id === 'payrolls');
  const rate = list.find((c) => c.id === 'unemployment');
  const payrollWeak = !!payroll && payroll.actual < RULES.payrollPrintK.slow;
  const reaction = releaseDayReaction({ day, history, date });
  const figures = list.map(componentText).join(', ');
  const band = zone?.latest && String(zone.latest.period).slice(0, 7) === String(comps.period).slice(0, 7) ? zone.latest : null;
  const lead = id === 'us-nfp' ? payroll : list[0];
  const read = kind === 'mixed' && payrollWeak
    ? `일자리는 '${band?.label || '둔화'}' 구간이지만 실업률이 ${rate.forecast != null && rate.actual < rate.forecast ? '예상보다' : '직전보다'} 낮아, 경기 침체 쪽으로 단정하기 어려운 엇갈린 결과입니다`
    : kind === 'mixed' ? `일자리는 '${band?.label || '견조'}' 구간이지만 실업률이 ${pp(rate.actual - rate.previous, 1)} 올라 엇갈린 결과입니다`
      : kind === 'weak' ? `일자리 '${band?.label || '둔화'}'에 실업률도 올라 고용 둔화가 함께 확인됩니다`
        : band ? `'${band.label}' 구간 — ${band.read}` : '';
  const reactionSaid = id === 'us-retail' && reaction
    ? '소매판매에는 물가 영향도 있어 실제 구매량 변화는 아직 불분명합니다'
    : reactionRead(kind, reaction, payrollWeak);
  const month = monthName(comps.period);
  const kindWord = RELEASE_KIND_WORDS[kind] || band?.label || '';
  const print = `${month} ${name}: ${list.map((c) => componentText({ ...c, previous: null })).join(', ')}${kindWord ? ` — ${kindWord}` : ''}`;
  return {
    ...base, state: 'in', period: comps.period, components: list, kind, kindWord, band, figures, read, reaction, reactionSaid,
    // The 발표 view's head and the card's first line.
    // A short sentence (the head rank's 45 characters), the figures as the next, then why the release-day market moved or did not with it (12/10 CPI:
    // "'조금 높음'입니다: …%)." was no sentence and carried no why beside S&P 500 -2.91%).
    head: `${month} ${name}${kindWord ? `는 ${kindWord === '엇갈림' ? '엇갈렸습니다' : `'${kindWord}'입니다`}` : '가 나왔습니다'}. ${list.map((c) => componentText({ ...c, previous: null })).join(', ')}였습니다.${id === 'us-retail' ? ' 물가 영향이 섞여 실제 구매량 변화를 판단하기 어렵습니다. 다음 단서는 실질 소비지출입니다.' : headWhy(reaction, reactionSaid)}`,
    // The chapter's so-what clause (매크로 요약 고용 row): the components read together, no figure.
    summary: kind === 'mixed' && payrollWeak ? `${month} 고용은 일자리 ${payroll.actual < 0 ? '감소' : '부진'}와 실업률 하락으로 엇갈렸습니다`
      : kind === 'mixed' ? `${month} 고용은 일자리는 버텼지만 실업률이 올라 엇갈렸습니다`
        : kind === 'weak' ? `${month} 고용은 일자리 부진에 실업률도 올라 둔화가 확인됐습니다`
          : band ? `${month} ${name}는 '${band.label}' 구간입니다` : '',
    // One sentence another screen quotes (브리핑, 오늘, 금리): figures, the kind and the 10-year that day.
    print, line: `${print}${reaction ? `. 발표일 10년 금리 ${pp(reaction.tnxBp / 100)}` : ''}.`,
    // 금리와 환율's line: the 10-year on the release day and how the bond market took the print.
    rateLine: reaction ? `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))} ${name} 뒤 10년 금리는 하루 ${pp(reaction.tnxBp / 100)} — ${reactionSaid}.` : '',
    // At most 20 characters, for a bridge link ("11월 고용 엇갈림").
    clause: `${month} ${CLAUSE_NAMES[id]}${kindWord ? ` ${kindWord}` : ''}`,
    nextText: next?.when ? `다음 ${name} ${next.when}` : next?.said ? `${next.said}.` : ''
  };
}

/** Every release with a reading at `nowMs`, newest first. `withinDays` keeps those released in that many days (KST). */
export function releaseReadings(input = {}, { withinDays = null } = {}) {
  const nowMs = input.nowMs ?? Date.now();
  return Object.keys(RELEASE_NAMES).map((id) => releaseReading(id, { ...input, nowMs })).filter(Boolean)
    .filter((row) => withinDays == null || nowMs - (releaseAtMs(row.id, row.date) ?? Date.parse(row.date)) <= withinDays * DAY)
    .sort((a, b) => b.date.localeCompare(a.date));
}

// A dated editorial reference only. No PMI feed, carry-forward, score or numeric series.
const surveyNotes = new Map([
  ['2026-12-16', {
    period: '2026-11', available: '2026-12-16T14:55:00Z',
    note: '12월 미국 종합 PMI 속보치는 53.7에서 51.3으로 내려갔습니다. 기업 활동은 여전히 확장 중이지만 공장 생산은 줄고 투입 비용은 올랐습니다.',
    source: 'https://www.investing.com/news/economy-news/us-business-activity-slows-sharply-as-factory-output-contracts-survey-shows-5090427'
  }]
]);

export function releaseBrief(reading, { day, asOf, nowMs }) {
  const { date, reaction, components, period } = reading;
  const closed = date <= asOf && reaction?.date === date;
  const market = closed ? Number(date.slice(5, 7)) + '/' + Number(date.slice(8)) + ' 종가 기준 ' + reaction.text + '.' : '';
  if (reading.id !== 'us-retail') {
    const ppi = reading.id === 'us-ppi' ? components[0]?.actual : null;
    const context = !Number.isFinite(ppi) ? reading.read
      : ppi <= -0.05 ? '생산자 물가는 내렸습니다. 소비자 물가도 둔화하면 추가 인상 부담이 줄어들 근거가 강해집니다.'
        : ppi >= 0.05 ? '생산자 물가는 올랐습니다. 기업이 비용을 흡수하면 이익률에, 판매가에 반영하면 소비자 물가에 부담이 됩니다.'
          : '생산자 물가는 전월과 비슷합니다. 한 달 수치만으로 물가 압력이 사라졌다고 보기 어렵습니다.';
    const muted = closed && Math.abs(reaction.tnxBp) < RATE_DAY_MOVE_BP && Math.abs(reaction.spxPct) >= 1;
    return { text: reading.figures, context, market: muted ? market + ' 금리 변화가 작아 주가 움직임을 이 발표만으로 설명하기 어렵습니다.' : market };
  }
  const retail = components[0];
  const ref = surveyNotes.get(date);
  const survey = ref?.period === period.slice(0, 7) && nowMs >= Date.parse(ref.available) ? ref : null;
  const cooling = retail.previous != null && retail.actual < retail.previous && retail.actual < 0.05;
  const together = survey && cooling ? '두 지표는 성장 둔화 쪽에 무게를 싣습니다. 다음 고용과 실질 소비가 버티면 이 해석은 약해집니다.' : '';
  const split = day?.indexSplit;
  const tech = split?.date === date && split.index === 'spx' && split.sectors?.find(row => row.sector === 'Information Technology');
  const contribution = closed && reaction.spxPct > 0 && Number.isFinite(tech?.contribution) && tech.contribution > 0
    ? '기술주가 지수 상승에 ' + pp(tech.contribution) + ' 기여했습니다.' : '';
  return {
    text: '명목 판매액 ' + componentText(retail),
    context: [survey?.note, together || reading.band?.read].filter(Boolean).join(' '),
    market: [market, contribution, closed ? '하루 등락에는 다른 뉴스도 함께 반영됩니다.' : ''].filter(Boolean).join(' '),
    source: survey?.source
  };
}

/** The release that leads a screen now: the newest with figures in hand within RELEASE_LEAD_DAYS, or null. */
export function leadReleaseReading(input = {}) {
  return releaseReadings(input, { withinDays: RELEASE_LEAD_DAYS }).find((row) => row.state === 'in') || null;
}

/** The page-global inputs every screen reads the release owner from. */
export function releaseInputsOf(root, nowMs = Date.now()) {
  return { macroHistory: root?._aioMacroHistory || null, day: root?._aioMarketDay || null, history: root?._aioHistory || [], schedules: root?.AIO_MACRO_OFFICIAL_SCHEDULES || {}, nowMs };
}
