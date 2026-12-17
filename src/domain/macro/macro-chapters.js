// v59.55 (owner 11/1, "PCE 분석 및 설명은 아예 없고, 유가 분석 없고, 최근 금/은 급락에 대해서도 설명은 없고, 고용/노동 분석
// 없고, 향후 … CPI 발표 체크해야된다라는 내용도 없고"): 매크로's six chapters. Each answers one question with one small
// picture, the latest numbers, what they mean for stocks, the next dated release and the condition that would change the
// read. Every number comes from macro-history.json (FRED) or history.json; every sentence is chosen by a rule here.
import { oneSessionDay } from '../market/day/one-session.js';
import { readNumber, signedText, thresholdDigits, pctChange } from '../shared/number.js';
import { creditRanges, creditRead } from './macro-chain.js';
import { dayLabel } from '../market/story/market-story.js';
import { buildCloseSeries, closeBasis, observationSessionsBack } from '../market/session/close-series.js';
import { MARKET_WINDOWS, closeChange } from '../market/session/market-windows.js';
import { windowPeak } from '../market/session/window-peak.js';
import { rateDifferential } from './rates-fx.js';
import { RULES } from '../rules/thresholds.js';
import { oilCheckOf } from '../briefing/market-read.js';
import { oasDelta20Bp } from '../market/credit/credit-read.js';
import { creditJudgement, creditFlip, creditContagion, creditReading } from '../briefing/credit-reading.js';
import { spreadBp, spreadMoveBp } from '../market/credit/credit-units.js';
import { coreInflationRead, monthChangeAt, monthIndex, monthOverMonth, policyLean, yoySeries } from './macro-read.js';
import { changeOverDays, MACRO_SIGNAL_RULES } from './macro-signals.js';
import { NET_LIQUIDITY_FLAT_BN, netLiquiditySeries } from './liquidity-growth.js';
import { PLUMBING_RULES, fundingCalendar, plumbingRead } from './funding-plumbing.js';
import { OIL_SUSTAIN_RULES, oilSustain } from './oil-sustain.js';
import { policyPathOf } from '../market/story/cross-market.js';
import { laborLadder, unemploymentSplit } from './labor-ladder.js';
import { ANCHOR_RULES, expectationsAnchor } from './expectations-anchor.js';
import { policyCycle } from './macro-signals.js';
import { fedTargetRange } from './fed-target-range.js';
import { crossAssetVerdicts } from './cross-asset-relations.js';
import { crossAssetLegsText } from './cross-asset-breaks.js';
import { formatKstWhen, releaseAtMs } from '../briefing/schedule.js';
import { nextReleaseOf, releaseReading } from './release-reading.js';
import { volatilityChapter } from './volatility.js';
import { closeMoveGrade } from '../market/session/move-size.js';
import { AXIS_LABELS } from '../shared/market-vocabulary.js';
import { shortDate } from '../content/date-labels.js';
import { shownVerdicts, verdict, verdictWords, waitingRows } from '../shared/verdict.js';

// The shared signedText, so a 20-session +0.04% prints 0.0%, never '+0.0%'.
const signed = (value, digits = 2, unit = '%') => signedText(value, digits, unit);
const bp = (value) => signedText(value, 0, 'bp');

function series(macroHistory, id) {
  return (macroHistory?.series?.[id]?.observations || []).filter(([day, value]) => day && readNumber(value) !== null).map(([day, value]) => ({ date: day, value: Number(value) }));
}
// month-over-month only between calendar-adjacent months. Array neighbours across a skipped release
// (October 2025, the shutdown month) printed a two-month change as '전월비'.
const lastMoM = (rows) => { const tail = rows.slice(-2); return tail.length === 2 ? monthOverMonth(tail).at(-1) || null : null; };
const monthName = (date) => `${Number(String(date).slice(5, 7))}월`;
const nextOf = (events, ids) => (events || []).find((event) => ids.includes(event.id)) || null;
// v59.74 (macro review): the release in Korean time, as the page subtitle and the policy-rate card say it — an FOMC decision
// at 14:00 ET is 12/10(목) 04:00 KST, and the chapter read '12/9(수) FOMC 회의' beside it.
const whenOf = (event) => {
  if (!event) return '';
  const at = releaseAtMs(event.id, event.date);
  return Number.isFinite(at) ? `${formatKstWhen(at).label} KST ${event.name}` : `${dayLabel(event.date)} ${event.name}`;
};
// The chapter's next date: the collected event in Korean time; once the official schedule has run out, the release owner's
// plain expiry sentence (release-reading.js nextReleaseOf: no derived dates), not an error-like "확인하지 못했습니다".
const nextLine = (next, ids, { schedules = {}, nowMs = null } = {}) => whenOf(next)
  || ids.map((id) => nextReleaseOf(id, { schedules, nowMs: nowMs ?? Date.now() })).find((row) => row?.said)?.said
  || '발표 일정 자료가 없습니다';
// Every chapter change is the shared 20-session window ('20거래일'), counted in exchange sessions.
// Rows (history.json carries weekend copies) and 21 calendar days gave WTI +12.7% / 달러 -0.3% here beside the six-factor
// table's 20거래일 +14.3% / 0.0% on the same screen.
const WINDOW = MARKET_WINDOWS.rule;
const shortDay = (date) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
function historySpan(history, field) {
  const change = closeChange(history, field, WINDOW);
  // grade: the move against the series' own volatility (move-size.js), the one source of every size word below.
  return change ? { from: change.from.value, to: change.to.value, pct: change.pct, grade: closeMoveGrade(history, field, change.pct, { sessions: WINDOW, through: change.to.date }) } : null;
}
// FRED daily observations; `through` cuts every leg of a decomposition at one common date.
function macroChange(macroHistory, id, through = null) {
  const rows = series(macroHistory, id).filter((row) => !through || row.date <= through);
  if (rows.length < 2) return null;
  const end = rows.at(-1);
  const start = observationSessionsBack(rows, WINDOW);
  return start ? { from: start.value, to: end.value, bp: (end.value - start.value) * 100, date: end.date, fromDate: start.date } : null;
}

function inflation(macroHistory, events, clock = {}) {
  // the pace, the year and the direction come from coreInflationRead — the reading the 물가 axis and the
  // quadrant use (calendar months, PCE·CPI agreement). The chapter's own 'last two months vs the two before' (0.08pp) said
  // '다시 빨라졌습니다' while the axis and the quadrant said 방향 보류 on the same screen.
  const core = coreInflationRead({ mh: macroHistory });
  const pce = core.corePceIndex;
  if (pce.length < 14 || !core.pace) return null;
  const mom = monthOverMonth(pce.slice(-7));
  if (mom.length < 4) return null;
  const last = mom.at(-1);
  const three = core.pace.value;
  const yoy = core.pceYoyForPace ?? yoySeries(pce).at(-1)?.value ?? null;
  if (yoy == null) return null;
  const cpiMom = lastMoM(series(macroHistory, 'coreCpiIndex'));
  const shelter = lastMoM(series(macroHistory, 'shelterCpiIndex'));
  const supercore = lastMoM(series(macroHistory, 'supercoreCpiIndex'));
  const d = core.direction;
  // after a hike the question is whether the Fed goes further, not whether it can cut. the
  // shared policyCycle (the 물가 axis and the release bands read the same one).
  const hiking = policyCycle(series(macroHistory, 'fedTargetUpper')).hiking;
  const I = RULES.inflation;
  const next = nextOf(events, ['us-cpi', 'us-pce']);
  // Expectations: a market leg (5y5y, 10-year breakeven) and the survey leg (Michigan 5-10 years) — expectations-anchor.js.
  const anchor = expectationsAnchor(macroHistory);
  const preYears = `${ANCHOR_RULES.prePandemicFrom.slice(0, 4)}~${ANCHOR_RULES.prePandemicTo.slice(0, 4)}`;
  const marketRow = (leg, name) => [name, `${leg.level.toFixed(2)}% (${shortDay(leg.date)}, 20거래일 ${bp(leg.bp)})`];
  const expectRows = [...anchor.markets.map((leg) => marketRow(leg, leg.id === 'fiveYearForward' ? '5년 뒤 5년 기대인플레 (5y5y)' : '10년 기대인플레 (BEI)')),
    ['미시간 5~10년 기대인플레', anchor.survey ? `${anchor.survey.level.toFixed(1)}% (${monthName(anchor.survey.date)}, 전월비 ${signed(anchor.survey.change, 1, '%p')}${anchor.survey.top == null ? '' : `, ${preYears} 최고 ${anchor.survey.top.toFixed(1)}%`})` : '자료 없음'],
    ...(anchor.oneYear ? [['미시간 1년 기대인플레', `${anchor.oneYear.value.toFixed(1)}% (${monthName(anchor.oneYear.date)})`]] : [])];
  return {
    id: 'inflation', title: `${AXIS_LABELS.inflation} — PCE · CPI`, question: hiking ? '연준의 추가 인상과 동결 사이' : '연준의 금리 인하 여지',
    verdicts: [verdict({ id: 'expectations', name: '기대인플레', label: anchor.label, tone: anchor.state === 'watch' ? 'warn' : anchor.state === 'anchored' ? 'good' : 'neutral',
      known: anchor.state !== 'unknown', waiting: anchor.markets.length ? '미시간 5~10년 기대인플레 자료 없음' : '시장 기대인플레 자료 없음' })],
    viz: { caption: '근원 PCE 전월비 (%)', unit: '%', points: mom.map((row, index) => ({ x: monthName(row.date), value: row.value, hot: index === mom.length - 1 })) },
    now: `${monthName(last.date)} 근원 PCE ${signed(last.value)} · 3개월 연율 ${three.toFixed(1)}% · 전년비 ${yoy.toFixed(1)}%`,
    next: nextLine(next, ['us-cpi', 'us-pce'], clock),
    flip: `근원 PCE·CPI의 3개월 연율이 함께 1년치보다 ${I.reaccelPp}%p 이상 빨라지면 재가속, 함께 그만큼 느려지면 둔화로 정해집니다 — 월 +0.2% 이하가 이어지면 3개월 연율은 약 2.4% 아래로 내려옵니다. 5y5y나 10년 기대인플레가 20거래일 +${RULES.crossAsset.rate20dBp}bp 이상 오르고 미시간 5~10년 기대가 전월보다 올라 ${preYears} 최고치를 넘으면 탈앵커링 감시입니다.`,
    detail: [['근원 CPI 전월비', cpiMom ? `${signed(cpiMom.value)} (${monthName(cpiMom.date)})` : '—'], ['주거비 CPI', shelter ? signed(shelter.value) : '—'], ['주거비 제외 서비스', supercore ? signed(supercore.value) : '—'], ['근원 CPI 3개월 연율', core.coreCpiPace ? `${core.coreCpiPace.value.toFixed(1)}% (${monthName(core.coreCpiPace.date)}${core.coreCpiYoy ? `, ${core.coreCpiYoy.derived ? core.coreCpiYoy.label : '1년치'} ${core.coreCpiYoy.value.toFixed(1)}%${core.coreCpiYoy.note}` : ', 같은 달 1년치 없음'})` : '—'], [core.directionLabel || '물가 방향 (PCE·CPI)', d.label === '방향 보류' ? '뚜렷한 방향 없음' : d.label || '—'], ...expectRows]
  };
}

function labor(macroHistory, events, { day = null, history = [], nowMs = null, schedules = {} } = {}) {
  const payrolls = series(macroHistory, 'payrolls');
  const unemployment = series(macroHistory, 'unemployment');
  if (payrolls.length < 7 || unemployment.length < 13) return null;
  const changes = payrolls.slice(-7).slice(1).map((row, index) => ({ date: row.date, value: row.value - payrolls.slice(-7)[index].value }))
    .filter((row, index) => monthIndex(row.date) - monthIndex(payrolls.slice(-7)[index].date) === 1);
  if (changes.length < 3) return null;
  const avg3 = changes.slice(-3).reduce((sum, row) => sum + row.value, 0) / 3;
  const rate = unemployment.at(-1);
  // The slowdown ladder (labor-ladder.js) decides the stage; the growth axis's Sahm reading and claims trend are its last
  // rung (해고 급증), so the chapter and the axis read one rule.
  const G = RULES.growth;
  const ladder = laborLadder(macroHistory);
  const split = unemploymentSplit(macroHistory);
  const { sahm, claims } = ladder;
  const natural = series(macroHistory, 'naturalUnemployment').at(-1);
  const next = nextOf(events, ['us-nfp']);
  // The jobs report's own reading (release-reading.js): payrolls and unemployment against forecast and previous, read
  // together, with the 10-year that day; the next report from the official schedule (its plain expiry sentence after it ends).
  const clock = nowMs ?? Date.now();
  const release = releaseReading('us-nfp', { macroHistory, day, history, schedules, nowMs: clock });
  const report = release?.state === 'in' ? release : null;
  const sahmLine = sahm ? (sahm.low + G.sahmRecessionAt).toFixed(2) : null;
  const claimsLine = claims ? claims.low * (1 + G.claimsRiseAbovePct / 100) : null;
  const pp = (value) => signed(value, 2, '%p');
  const tenK = (value) => `${(value / 10).toFixed(0)}만`; // thousands → 만
  const yearText = (t, fmt) => (t ? `${fmt(t.now)} (1년 전 ${fmt(t.then)}, ${monthName(t.date)}까지 3개월 평균)` : '자료 없음');
  const rungText = (rung) => {
    const met = rung.met === true ? '해당' : rung.met === false ? '아님' : '자료 없음';
    const f = rung.facts;
    const facts = rung.id === 'openings' ? [`구인 ${yearText(f.openings, tenK)}`, f.hours ? `주당 근로시간 ${yearText(f.hours, (v) => `${v.toFixed(1)}시간`)}` : null]
      : rung.id === 'hiring' ? [`채용 ${yearText(f.hires, tenK)}`, `해고 ${yearText(f.layoffs, tenK)}`]
        : rung.id === 'wages' ? [f.wageNow && f.wageThen ? `전년비 ${f.wageNow.value.toFixed(1)}% (1년 전 ${f.wageThen.value.toFixed(1)}%, ${monthName(f.wageNow.date)})` : '자료 없음']
          : rung.id === 'reentry' ? [`재진입 실업자 ${yearText(f.reentry, tenK)}`]
            : [f.layoffs ? `JOLTS 해고 ${f.layoffs.dir === 'up' ? '증가' : '증가 아님'}` : null, f.claims ? `실업수당 청구 4주 평균 1년 저점 대비 ${signed(f.claims.aboveLow, 0)}` : null, f.sahm ? `Sahm ${f.sahm.value.toFixed(2)}%p` : null];
    return `${met} — ${facts.filter(Boolean).join(' · ')}`;
  };
  const stageTone = ladder.stage >= 5 ? 'warn' : ladder.stage === 0 && ladder.known ? 'good' : 'neutral';
  return {
    id: 'labor', title: '고용 — 둔화 단계', question: '노동 둔화가 어느 단계에 와 있는지',
    verdicts: [verdict({ id: 'labor-stage', name: '노동', label: ladder.label, tone: stageTone, known: ladder.known > 0, waiting: '둔화 단계 계열 자료 없음' }),
      split ? { id: 'unemployment-split', name: `${monthName(split.date)} 실업률`, label: split.label, tone: ['loss', 'exit'].includes(split.kind) ? 'warn' : 'neutral' } : null].filter(Boolean),
    ladder: { stage: ladder.stage, rungs: ladder.rungs.map(({ id, short, label, met }) => ({ id, short, label, met })) },
    // The split of the latest unemployment-rate change when both legs are published; the payroll months otherwise.
    viz: split
      ? { caption: `${monthName(split.from)}→${monthName(split.date)} 실업률 변화 나누기 (%p)`, unit: '%p', points: [{ x: '실업자', value: split.numeratorPp, hot: true }, { x: '경제활동인구', value: split.denominatorPp }, { x: '합', value: split.changePp }] }
      : { caption: '비농업 고용 증감 (천 명)', unit: '', points: changes.map((row, index) => ({ x: monthName(row.date), value: row.value, hot: index === changes.length - 1 })) },
    now: `${monthName(changes.at(-1).date)} 고용 ${signedText(changes.at(-1).value / 10, 1)}만 · 3개월 평균 ${signedText(avg3 / 10, 1)}만 · 실업률 ${rate.value.toFixed(1)}% (${monthName(rate.date)})${claims ? ` · 실업수당 청구 4주 평균 ${(claims.avg4 / 10000).toFixed(1)}만 (${shortDay(claims.date)})` : ''}`,
    next: nextLine(next, ['us-nfp'], { schedules, nowMs: clock }),
    // The latest report read as one (the summary row's clause and the chapter's read line).
    // (the owner's one-line quote: the full reading is 매크로 › 발표's card, never repeated on another view)
    release: report ? { summary: report.summary, read: report.line } : null,
    flip: `JOLTS 해고가 1년 전보다 늘거나, 실업수당 청구 4주 평균이 1년 저점보다 ${G.claimsRiseAbovePct}% 이상${claimsLine ? `(${(claimsLine / 10000).toFixed(1)}만 건)` : ''} 늘거나, ${sahmLine ? `실업률 3개월 평균이 ${sahmLine}% 이상(Sahm ${G.sahmRecessionAt}%p)` : `Sahm 지표 ${G.sahmRecessionAt}%p 이상`}이 되면 5단계(해고 급증)입니다.`,
    detail: [...ladder.rungs.map((rung, index) => [`${index + 1}. ${rung.label}`, rungText(rung)]),
      ...(split ? [[`실업률 변화 나누기 (${monthName(split.from)}→${monthName(split.date)})`, `실업자 ${pp(split.numeratorPp)} + 경제활동인구 ${pp(split.denominatorPp)} = ${pp(split.changePp)}${split.publishedPp == null ? '' : ` (공표 ${signed(split.publishedPp, 1, '%p')})`}${split.u6Pp == null ? '' : ` · U-6 ${signed(split.u6Pp, 1, '%p')}`}`]] : []),
      ['자연실업률 추정', natural ? `${natural.value.toFixed(2)}%` : '—'], ['3개월 평균 고용', `${(avg3 / 10).toFixed(1)}만`]]
  };
}

// 10년 = 실질 + 기대인플레 holds only on one date: the legs are cut at the latest date all three have (FRED posts the
// real yield a day after the others). v59.74: the oil and metals chapters read the same cut, so one screen does not print a
// 20-session breakeven of -11bp (rates) beside -10bp (oil).
// real retail sales within ±0.2% of flat month over month read as 버티는 정도 (the print's own rounding band is ±0.1%p).
const REAL_RETAIL_FLAT_PCT = 0.2;
const splitThrough = (macroHistory) => ['dgs10', 'realYield10', 'breakeven10'].map((id) => series(macroHistory, id).at(-1)?.date || '').sort()[0] || null;

// Whether a fall in the 10-year is a good one: the rate-fall verdict with its credit and earnings legs (rateFallKind).
const RATE_FALL_TONE = Object.freeze({ haven: 'warn', 'earnings-cut': 'warn', 'growth-scare': 'warn', easing: 'good', mixed: 'neutral' });
function rates(macroHistory, events, history = [], earnings = null, clock = {}) {
  // The line names the FRED legs' span, so 4.98% (10/29) beside the market 4.93% (10/30) reads.
  const through = splitThrough(macroHistory);
  const ten = macroChange(macroHistory, 'dgs10', through); const real = macroChange(macroHistory, 'realYield10', through);
  const be = macroChange(macroHistory, 'breakeven10', through); const term = macroChange(macroHistory, 'termPremium10');
  // The 2-year is no leg of that split: its own last date, as 금리와 환율 (curveDynamics) reads it (11/30 +18bp, not 11/27 +8bp).
  const two = macroChange(macroHistory, 'dgs2');
  if (!ten || !real || !be) return null;
  const tnx = closeChange(history, 'tnx', WINDOW, { through: closeBasis(history) });
  const market = tnx ? { from: tnx.from.value, to: tnx.to.value, fromDate: tnx.from.date, date: tnx.to.date, bp: (tnx.to.value - tnx.from.value) * 100 } : null;
  // Which kind of fall (피난·이익 하향·성장 우려·완화) is the one cross-asset verdict.
  // On the close basis the 자산군 block and the 10-year head read, so the chip never names a fall the block does not.
  const fall = crossAssetVerdicts(history, macroHistory, { through: closeBasis(history), earnings }).rateFall;
  const next = nextOf(events, ['us-fed-rate']);
  // the term premium (Kim-Wright, about a week behind) keeps its own span on the bar label and in the numbers.
  const termLabel = term ? `기간 프리미엄(${shortDay(term.date)}까지)` : null;
  // Fold read-outs. The path the short end implies: bills and the 2-year against the target midpoint (they carry a small
  // term premium, so a direction, not a count of priced moves); the word follows the 2-year on the policy axis's line.
  const latest = (id) => series(macroHistory, id).at(-1) || null;
  const levelOf = (id) => { const row = latest(id); return row ? `${row.value.toFixed(2)}% (${shortDay(row.date)})` : '—'; };
  const upper = latest('fedTargetUpper'); const lower = latest('fedTargetLower');
  const mid = fedTargetRange(lower?.value, upper?.value, lower?.date, upper?.date)?.mid ?? null; // both bounds of one date
  // The 2-year leg is the one policy-path gap the 매크로 header and 시장 상태 story read (cross-market.js policyPathOf: the
  // 2-year against both bounds of its own date), so the chapter never prints a second 2-year gap beside them.
  const policy = policyPathOf(macroHistory, latest('dgs2')?.date || null);
  const path2 = policy?.now || null;
  const legs = mid == null ? [] : [['6개월', latest('dgs6mo')], ['1년', latest('dgs1')]].filter(([, row]) => row).map(([name, row]) => [name, (row.value - mid) * 100])
    .concat(path2 ? [['2년', path2.gapBp]] : []);
  const gap2 = path2?.gapBp ?? null;
  const lean = path2?.lean || policyLean(null);
  const path = legs.length < 2 || gap2 == null ? null
    : `${legs.map(([name, gap]) => `${name} ${bp(gap)}`).join(' · ')} — ${lean === 'hike' ? '추가 인상을 반영한 쪽' : lean === 'cut' ? '인하를 반영한 쪽' : '동결 부근'}`;
  // How much of the 10-year move was term premium: both cut on the term premium's own (older) dates.
  const tenTerm = term ? macroChange(macroHistory, 'dgs10', term.date) : null;
  const termSplit = tenTerm && tenTerm.date === term.date && tenTerm.fromDate === term.fromDate
    ? `${shortDay(term.fromDate)}→${shortDay(term.date)} 10년 ${bp(tenTerm.bp)} = 기간 프리미엄 ${bp(term.bp)} + 금리 경로 기대 ${bp(tenTerm.bp - term.bp)}` : null;
  const points = [['10년', market ? market.bp : ten.bp], ['실질', real.bp], ['기대인플레', be.bp], term ? [termLabel, term.bp] : null, two ? ['2년', two.bp] : null].filter(Boolean);
  return {
    id: 'rates', title: `${AXIS_LABELS.rates} — 움직인 이유`, question: '금리 변화의 원인, 물가와 성장 걱정',
    verdicts: fall.state ? [{ id: 'rate-fall', name: '금리 하락의 종류', label: fall.label, tone: RATE_FALL_TONE[fall.state] || 'neutral' }] : [],
    // How rates moved against the other assets is the 금리와 환율 › 자산군 block; the chapter links there in one line.
    relations: { page: 'fxbond', view: 'assets', label: '자산 간 관계 — 금리와 환율 › 자산군' },
    viz: { caption: '20거래일 변화 (bp)', unit: 'bp', points: points.map(([x, value], index) => ({ x, value, hot: index === 1 })) },
    // The 10-year itself is the market close reading every screen shares (closeChange on history tnx); the
    // FRED legs, cut on their own common date, split the move and keep their own span beside them.
    now: market ? `10년 ${market.from.toFixed(2)} → ${market.to.toFixed(2)}% (${shortDay(market.fromDate)}→${shortDay(market.date)}, ${bp(market.bp)}) · 실질 ${bp(real.bp)} · 기대인플레 ${bp(be.bp)} (${shortDay(ten.fromDate)}→${shortDay(ten.date)})`
      : `10년 ${ten.from.toFixed(2)} → ${ten.to.toFixed(2)}% (${shortDay(ten.fromDate)}→${shortDay(ten.date)}, ${bp(ten.bp)}) = 실질 ${bp(real.bp)} + 기대인플레 ${bp(be.bp)}`,
    next: nextLine(next, ['us-fed-rate', 'us-fomc'], clock),
    flip: '기대인플레가 같이 움직이기 시작하면 해석이 물가 쪽으로 바뀝니다.',
    // each FRED leg names its own date — '2년 4.46%' (FRED, 11/5) sat undated beside the policy
    // card's 4.51% (Treasury, 11/6).
    // Levels are each series' own latest observation (12/3 breakeven 2.13% on 금리와 환율 beside 12/2 2.16% here, which was the
    // decomposition's common cut); the split above keeps its cut and names it.
    detail: [['10년 실질금리', levelOf('realYield10')], ['10년 기대인플레', levelOf('breakeven10')], ['기간 프리미엄', term ? `${term.to.toFixed(2)}% (${shortDay(term.date)}, 20거래일 ${bp(term.bp)})` : '—'], ['2년 (FRED)', two ? `${two.to.toFixed(2)}% (${shortDay(two.date)})` : '—'],
      ...(path ? [[`정책금리 ${mid.toFixed(2)}% 대비 단기 금리`, path]] : []),
      ...(policy?.breakdown.text ? [['금리 차가 달라진 이유', policy.breakdown.text + '. ' + policy.meaning + '.'],
        ['다음 확인', '2년물에는 기간 프리미엄도 섞여 있어 인상 횟수로 환산할 수 없습니다. 금리가 내려도 신용 스프레드가 넓어진다면 경기 둔화에 따른 기업 부담을 함께 살펴야 합니다.']] : []),
      ...(termSplit ? [['10년 변화 나누기', termSplit]] : []),
      ...(fall.state ? [[`금리 하락의 종류 (${fall.label})`, crossAssetLegsText(fall.legs)]] : [])]
  };
}

// v59.64 (owner 2026-11-03: "금&은/유가/금리/신용 스프레드 등등 … 각각 분석해서 시장 상황들이랑 연결"): oil, metals and the
// dollar are chapters of their own (oil and gold shared one card, and silver had no reading at all).
// Oil and the 10-year rising together (2094855932027023670): core inflation re-accelerating or the 10-year breakeven moving
// up past the 20-session rate line is 물가 확산; neither, with the labour ladder showing a slowdown, is 공급 충격 (a tax on
// incomes that hits growth first); neither and no slowdown is not split. Null when the two do not rise together.
export const OIL_SHOCK_WORDS = Object.freeze({ supply: '공급 충격', spread: '물가 확산', undecided: '가르지 않음' });
export function oilShockKind({ oil20 = null, ten20Bp = null, be20Bp = null, coreUp = false, laborStage = 0 } = {}) {
  const C = RULES.crossAsset;
  if (oil20 == null || ten20Bp == null || oil20 < C.oil20dPct || ten20Bp < C.rate20dBp) return null;
  if (coreUp || (be20Bp != null && be20Bp >= C.rate20dBp)) return 'spread';
  return be20Bp != null && laborStage >= 1 ? 'supply' : 'undecided';
}

function oil(history, macroHistory) {
  const wti = historySpan(history, 'wti');
  if (!wti) return null;
  // Brent is read against WTI on their last common close (oilCheckOf, the same check the 시장 and 거시 oil reads use): a
  // missing Brent close must not pair one day's WTI with an older Brent.
  const check = buildCloseSeries(history, 'brent').length ? oilCheckOf(history, closeBasis(history)) : null;
  const brent = check && check.brent20 != null && check.wti20 != null ? { pct: check.brent20, wtiPct: check.wti20, to: check.brent, spread: check.spread, date: check.date } : null;
  const wtiDate = buildCloseSeries(history, 'wti', { through: closeBasis(history) }).at(-1)?.date || null;
  const be = macroChange(macroHistory, 'breakeven10', splitThrough(macroHistory));
  const C = RULES.crossAsset;
  // The shared Brent/WTI rule decides which benchmark speaks (Brent -6.1% beside WTI -1.1% is Brent's move).
  const div = brent ? { held: !!check.held, kind: check.kind, text: check.text } : { held: false, kind: null, text: null };
  const lead = !div.held ? { name: 'WTI', pct: wti.pct, grade: wti.grade } : ['brent-led', 'brent-rise'].includes(div.kind)
    ? { name: '브렌트', pct: brent.pct, grade: closeMoveGrade(history, 'brent', brent.pct, { sessions: WINDOW, through: brent.date }) } : null;
  // Oil and the 10-year rising together: a supply shock or spreading inflation (oilShockKind).
  const tnx = closeChange(history, 'tnx', WINDOW, { through: closeBasis(history) });
  const shock = oilShockKind({ oil20: lead?.pct ?? null, ten20Bp: tnx ? (tnx.to.value - tnx.from.value) * 100 : null, be20Bp: be?.bp ?? null,
    coreUp: coreInflationRead({ mh: macroHistory }).direction?.state === 'up', laborStage: laborLadder(macroHistory).stage });
  // Brent carries the seaborne/Middle East premium WTI does not; the two drifting apart says which supply story moved.
  // Both legs on the common close; when that is older than WTI's own last close, the comparison says which day it is.
  // The level that matters is Brent's monthly average and how long it held (oil-sustain.js), not one day's price.
  const sustain = oilSustain(history, { through: closeBasis(history) });
  const S = OIL_SUSTAIN_RULES;
  const usd = (value) => `$${value.toFixed(1)}`;
  const asOf = brent && wtiDate && brent.date !== wtiDate ? `${Number(brent.date.slice(5, 7))}/${Number(brent.date.slice(8, 10))} 종가 기준 ` : '';
  return {
    id: 'oil', title: '유가 — 물가와 경기 사이', question: '유가가 보내는 물가 신호와 경기 신호',
    verdicts: [sustain ? { id: 'oil-sustain', name: `브렌트 ${monthName(sustain.last.month)} 평균 ${usd(sustain.last.avg)}`, label: sustain.line ? `${sustain.label} · ${sustain.line}달러 위 ${sustain.held}개월` : sustain.label, tone: sustain.state === 'below' ? 'neutral' : 'warn' } : null,
      shock ? { id: 'oil-shock', name: '유가·금리 동반 상승', label: OIL_SHOCK_WORDS[shock], tone: shock === 'spread' ? 'warn' : 'neutral' } : null].filter(Boolean),
    viz: { caption: '20거래일 등락 (%)', unit: '%', points: [{ x: 'WTI', value: wti.pct, hot: !lead || lead.name === 'WTI' }, brent ? { x: '브렌트', value: brent.pct, hot: lead?.name === '브렌트' } : null].filter(Boolean) },
    now: `WTI $${wti.to.toFixed(1)} (${signed(wti.pct, 1)})${brent ? ` · 브렌트 $${brent.to.toFixed(1)} (${signed(brent.pct, 1)}${asOf ? `, ${asOf.trim()}` : ''})` : ''}`,
    next: '매일 · 산유국 회의, 중동 정세, 미국 원유 재고(매주 수요일)',
    flip: `브렌트 월평균이 ${S.lines.map((line) => `${line.usd}달러`).reverse().join('·')} 위에 ${S.months}개월 이어지면 각각 성장 감속·침체 위험입니다(진행 중인 달은 세지 않음). 유가(20거래일 +${C.oil20dPct}% 이상)와 10년 금리(+${C.rate20dBp}bp 이상)가 함께 오를 때 근원 물가가 다시 빨라지거나 10년 기대인플레가 +${C.rate20dBp}bp 이상 오르면 물가 확산, 둘 다 아니고 고용 둔화 단계가 1단계 이상이면 공급 충격입니다.`,
    detail: [...(sustain ? [['브렌트 월평균', `${sustain.months.map((row) => `${monthName(row.month)} ${usd(row.avg)}`).join(' · ')}${sustain.current ? ` · ${monthName(sustain.current.month)} 지금까지 ${usd(sustain.current.avg)} (${sustain.current.n}거래일)` : ''}`]] : []),
      ['WTI 20거래일 전', `$${wti.from.toFixed(1)}`], ['브렌트', brent ? `$${brent.to.toFixed(1)}` : '—'], ['브렌트 − WTI (같은 날)', brent ? `$${brent.spread.toFixed(1)}${asOf ? ` (${asOf.replace(' 종가 기준 ', '')})` : ''}` : '—'], ['10년 기대인플레', be ? `${be.to.toFixed(2)}% (${shortDay(be.date)}, 20거래일 ${bp(be.bp)})` : '—'],
      ['10년 금리 20거래일', tnx ? `${bp((tnx.to.value - tnx.from.value) * 100)} (${shortDay(tnx.from.date)}→${shortDay(tnx.to.date)})` : '—']]
  };
}

function metals(history, macroHistory) {
  const gold = historySpan(history, 'gold');
  if (!gold) return null;
  const silver = historySpan(history, 'silver');
  const real = macroChange(macroHistory, 'realYield10', splitThrough(macroHistory)); const dollar = historySpan(history, 'dxy');
  // The six-month peak 시장 상태 names (window-peak.js, exchange sessions); 126 rows of history was a second count.
  const peak = windowPeak(history, 'gold', MARKET_WINDOWS.half);
  const fromPeak = pctChange(gold.to, peak.value) ?? 0; // exact at the -5% line
  const ratio = silver ? gold.to / silver.to : null;
  return {
    id: 'metals', title: '금 · 은 — 안전자산 수요와 포지션', question: '금·은 움직임의 원인, 금리와 자금 쏠림', kind: goldLegs(gold, real, dollar).kind,
    viz: { caption: '20거래일 등락 (%)', unit: '%', points: [{ x: '금', value: gold.pct, hot: true }, silver ? { x: '은', value: silver.pct } : null, dollar ? { x: '달러', value: dollar.pct } : null].filter(Boolean) },
    now: `금 $${Math.round(gold.to).toLocaleString('en-US')} (20거래일 ${signed(gold.pct, 1)}${fromPeak <= -5 ? `, 고점 대비 ${signed(fromPeak, 1)}` : ''})${silver ? ` · 은 $${silver.to.toFixed(2)} (${signed(silver.pct, 1)})` : ''}`,
    next: '매일 · 실질금리와 달러, 중앙은행 매수 소식',
    flip: '금이 실질금리와 다시 반대로 움직이면 금리로 설명되는 국면, 금리와 상관없이 크게 빠지면 포지션 정리 국면입니다.',
    detail: [['금 6개월 고점', `$${Math.round(peak.value).toLocaleString('en-US')} (${dayLabel(peak.date).split('(')[0]})`], ['금/은 비율', ratio ? ratio.toFixed(1) : '—'], ['10년 실질금리 20거래일', real ? bp(real.bp) : '—'], ['달러 지수 20거래일', dollar ? signed(dollar.pct, 1) : '—']]
  };
}

// Gold has no yield: a falling real yield or a weaker dollar lowers what holding it costs, so gold usually moves against
// both. Each leg counts only past the cross-asset lines (gold 2%, real yield 10bp, dollar 1%); the kind is the leg that
// explains the move: quiet (inside the line), rate, dollar, or none — haven (up) / unwind (down). SO_WHAT words each kind.
export function goldLegs(gold, real, dollar) {
  const C = RULES.crossAsset;
  const g = gold.pct; const r = real ? real.bp : null; const d = dollar ? dollar.pct : null;
  const rateFits = r != null && Math.abs(r) >= C.rate20dBp && Math.sign(r) !== Math.sign(g);
  const dollarFits = d != null && Math.abs(d) >= C.dollar20dPct && Math.sign(d) !== Math.sign(g);
  return { kind: Math.abs(g) < C.gold20dPct ? 'quiet' : rateFits ? 'rate' : dollarFits ? 'dollar' : g > 0 ? 'haven' : 'unwind' };
}

function dollarChapter(history, macroHistory = null) {
  const dxy = historySpan(history, 'dxy');
  if (!dxy) return null;
  const jpy = historySpan(history, 'usdjpy'); const krw = historySpan(history, 'usdkrw');
  // A change short of a dollar line never prints as the line (+1.95% is not "+2.0%"): thresholdDigits on every line.
  const D = RULES.dollar;
  const dxyDigits = thresholdDigits(dxy.pct, [D.fall20dPct, D.rise20dPct, D.rise20dPct + D.bufferPct], 1);
  return {
    id: 'dollar', title: '달러 · 환율 — 세계 돈줄의 방향', question: '달러가 세계 유동성을 조이는지 푸는지',
    viz: { caption: '20거래일 등락 (%)', unit: '%', points: [{ x: '달러지수', value: dxy.pct, hot: true }, jpy ? { x: '엔/달러', value: jpy.pct } : null, krw ? { x: '원/달러', value: krw.pct } : null].filter(Boolean) },
    now: `달러지수 ${dxy.to.toFixed(2)} (20거래일 ${signed(dxy.pct, dxyDigits)})${jpy ? ` · 엔/달러 ${jpy.to.toFixed(1)}` : ''}${krw ? ` · 원/달러 ${Math.round(krw.to).toLocaleString('en-US')}` : ''}`,
    next: '매일 · 미국 금리 발표와 일본은행 회의',
    flip: '달러가 오르면서 미국 금리도 오르면 긴축 쪽, 달러가 오르는데 금리가 내리면 위험 회피(안전자산 달러) 쪽입니다.',
    // v59.75 (macro audit 11/7): the rate-differential driver, the same OECD monthly read as the 금리와 환율 FX cards.
    detail: [['달러지수 20거래일 전', dxy.from.toFixed(2)], ['엔/달러 20거래일', jpy ? signed(jpy.pct, 1) : '—'], ['원/달러 20거래일', krw ? signed(krw.pct, 1) : '—'],
      ...[rateDifferential(macroHistory, history, 'usdjpy'), rateDifferential(macroHistory, history, 'usdkrw')].filter(Boolean)
        .map((row) => [`${row.name} 10년 금리차`, `${row.value.toFixed(2)}%p (${Number(row.month.slice(5))}월${row.change == null ? '' : `, 6개월 ${signed(row.change, 2, '%p')}`})`])]
  };
}

// Each chapter's "오늘" line from the market-day ledger (src/domain/market/day/facts.js) — the chapter's own
// gauge that moved most against its usual day, what moved with it (driver links: oil → energy names), and the most
// material report on the same topic. Nothing is said when the ledger is missing or every gauge moved as usual.
const CHAPTER_ASSETS = Object.freeze({ inflation: ['breakeven10'], labor: [], rates: ['tnx', 'dgs2', 'realYield10'], oil: ['wti', 'brent'],
  metals: ['gold', 'silver'], dollar: ['dxy', 'usdjpy', 'usdkrw'], credit: ['hyOas', 'igOas', 'cccOas'], volatility: ['vix'], growth: ['kospi', 'kosdaq'] });
const CHAPTER_TOPICS = Object.freeze({ inflation: ['inflation'], labor: ['jobs'], rates: ['rates'], oil: ['energy'], metals: ['metals'], dollar: ['fx'], credit: ['credit'], volatility: ['volatility'], growth: ['korea'] });
// Word topics of the market-day ledger (src/domain/market/day/facts.js WORD_TOPICS) that name a subject outside the macro fields.
const OFF_FIELD_TOPICS = new Set(['crypto', 'ai-semis', 'deal', 'earnings']);
const koreanTitle = (fact) => [fact?.titleKo, fact?.title].find((title) => /[가-힣]{2}/.test(String(title || ''))) || null;
export function chapterToday(day, chapterId) {
  const facts = Array.isArray(day?.facts) ? day.facts : [];
  if (!facts.length) return null;
  const byId = new Map(facts.map((fact) => [fact.id, fact]));
  const gauges = facts.filter((fact) => fact.kind === 'price' && (CHAPTER_ASSETS[chapterId] || []).includes(fact.asset)).sort((a, b) => Math.abs(b.z ?? 0) - Math.abs(a.z ?? 0));
  const lead = gauges[0] && Math.abs(gauges[0].z ?? 0) >= 1.5 ? gauges[0] : null;
  const unusual = new Set(gauges.filter((fact) => Math.abs(fact.z ?? 0) >= 1.5).map((fact) => fact.id));
  const moved = [...new Map((day.links || []).filter((link) => unusual.has(link.from) && link.basis === 'driver').map((link) => byId.get(link.to))
    .filter((fact) => fact?.kind === 'group-move').map((fact) => [fact.label, fact])).values()]
    // The app's own themes (Korean names) before the sector of the same members.
    .sort((a, b) => Number(b.group.startsWith('theme:')) - Number(a.group.startsWith('theme:'))).filter((fact, index, list) => fact.group.startsWith('theme:') || !list.some((other) => other.group.startsWith('theme:')));
  const topics = CHAPTER_TOPICS[chapterId] || [];
  // The report must be about the chapter by its own words (wordTopics), not only by the feed it came from, and about the
  // field itself: a headline whose words also name a company, a coin, chips or a deal is about that subject reacting to
  // the field ("Crypto market loses $330B as inflation fears mount" is a crypto story). It is shown in Korean or not at all.
  const report = facts.filter((fact) => fact.kind === 'headline' && fact.rank !== 'context' && koreanTitle(fact)
    && !(fact.subjects || []).length && (fact.wordTopics || []).some((topic) => topics.includes(topic))
    && !(fact.wordTopics || []).some((topic) => OFF_FIELD_TOPICS.has(topic)))
    .sort((a, b) => b.materiality - a.materiality)[0] || null;
  if (!lead && !report) return null;
  const size = (fact) => ((fact.changeUnit || fact.unit) === 'bp' ? bp(fact.change) : signed(fact.change, 1));
  const parts = [];
  // The gauge's move is its session's (11/20 Friday), read on Monday night as "오늘"; the line is
  // labelled with that session's date (`label`), and "가장 큰 변화" is that session's.
  if (lead) parts.push(`${lead.label} ${size(lead)}, 평소 하루 변동의 ${Math.abs(lead.z).toFixed(1)}배${lead.rank === 'lead' ? '로 이날 가장 큰 변화 중 하나입니다' : '입니다'}`);
  if (moved.length) parts.push(`같이 움직인 업종은 ${moved.slice(0, 2).map((group) => `${group.label}(${signed(group.change, 1)})`).join(', ')}입니다`);
  return { text: `${parts.join('. ')}${parts.length ? '.' : ''}`, label: shortDate(lead?.date || report?.date) || '최근 거래일', report: report ? { title: koreanTitle(report), date: report.date } : null, rank: lead?.rank || report?.rank || 'minor' };
}

// The spread tiers in their own recorded range are the transmission owner's (macro-chain.js creditRanges), which the one
// credit sentence (creditRead) reads too; re-exported for the chapter's callers.
export { creditRanges };

const CREDIT_YIELDS = Object.freeze([['hyYield', '하이일드 금리'], ['cccYield', 'CCC 금리'], ['igYield', '투자등급 금리']]);
/** [{ label, value }] for each effective yield with a 20-session reading; [] while the series are not published. */
export function creditYields(macroHistory) {
  return CREDIT_YIELDS.map(([id, label]) => {
    const read = oasDelta20Bp(macroHistory, id);
    return read ? { label, value: `${read.level.toFixed(2)}% (20거래일 ${bp(read.value)})` } : null;
  }).filter(Boolean);
}

// v59.70 (X bookmarks #3, owner 11/4): the chapter reads the credit axis's own rule (RULES.credit through creditState) and
// its one 20-session reading (oasDelta20Bp) — '+40bp or 4.5%' and a '3.5% 돌파' flip here said 위기 where 시장 상태 said 중립.
function credit(macroHistory) {
  const hy20 = oasDelta20Bp(macroHistory, 'hyOas');
  if (!hy20) return null;
  const ccc20 = oasDelta20Bp(macroHistory, 'cccOas'); const ig20 = oasDelta20Bp(macroHistory, 'igOas');
  const bb20 = oasDelta20Bp(macroHistory, 'bbOas'); const b20 = oasDelta20Bp(macroHistory, 'bOas');
  const hy = { from: hy20.level - hy20.value / 100, to: hy20.level, bp: hy20.value };
  const ccc = ccc20 ? { to: ccc20.level, bp: ccc20.value } : null; const ig = ig20 ? { to: ig20.level, bp: ig20.value } : null;
  const fci = series(macroHistory, 'financialConditions').at(-1);
  // The judgement and its flip are market-read's (creditJudgement/creditFlip); the sentence is creditRead's; how far down the
  // rating ladder the widening has spread is the one CCC reading (creditContagion), a bridge under the axis head.
  const judgement = creditJudgement(macroHistory);
  const state = judgement?.state || 'unknown';
  const reach = creditContagion(macroHistory);
  const flip = creditFlip(judgement);
  // The financial-conditions index (moved here from the liquidity cards): its level and its 4-week change (the span the credit-stress condition reads).
  const fciRows = series(macroHistory, 'financialConditions');
  const fci4 = changeOverDays(fciRows, MACRO_SIGNAL_RULES.nfciWindowDays);
  return {
    id: 'credit', title: `${AXIS_LABELS.credit} — 위기 신호 점검`, question: '주가 조정이 신용 위기로 번질 위험', state,
    verdicts: reach ? [{ id: 'credit-reach', name: '등급별 번짐', label: reach.label, tone: reach.state === 'quiet' ? 'good' : reach.state === 'selective' ? 'neutral' : 'warn' }] : [],
    viz: { caption: '국채 대비 추가 금리 20거래일 변화 (bp)', unit: 'bp', points: [ig ? { x: '투자등급', value: ig.bp } : null, { x: '하이일드', value: hy.bp }, bb20 ? { x: 'BB', value: bb20.value } : null, b20 ? { x: 'B', value: b20.value } : null, ccc ? { x: 'CCC', value: ccc.bp, hot: true } : null].filter(Boolean) },
    // Owner text counts the spread in bp (credit-units.js); the face prints it through faceCreditTerms in %p. The
    // 하이일드 금리 (the yield) is the 금리(수익률) rows' number, a different figure.
    now: `하이일드 국채 대비 추가 금리 ${spreadBp(hy.from * 100)} → ${spreadBp(hy.to * 100)} (${spreadMoveBp(hy.bp)})${ccc ? ` · CCC ${spreadMoveBp(ccc.bp)}` : ''}`,
    // A daily market series has no release to wait for: the next check is the condition that would move the judgement
    // (the axis's own lines, RULES.credit), never a cadence word.
    next: state === 'unknown' ? null : state === 'burden' ? '하이일드 추가 금리가 다시 좁혀져 부담을 푸는 조건을 채우는지'
      : `하이일드 추가 금리가 ${spreadBp(RULES.credit.stressAtBp)}를 넘거나 5거래일 사이 ${spreadMoveBp(RULES.credit.widen5dBp)} 넘게 벌어지는지`,
    // Why the verdict is what it is, from the typed judgement (a level at the top of its own record that is still 중립
    // says so): the same sentence 시장 이야기 prints (credit-reading.js creditReading).
    reading: judgement ? creditReading(judgement, { reach }) : null,
    flip,
    ranges: creditRanges(macroHistory),
    // The automated 금리(수익률) rows (ICE BofA effective yields from the macro-history producer), printed above the
    // researched single-name rows: what a borrower pays, where the spreads above say only the premium. Empty until published.
    yields: creditYields(macroHistory),
    detail: [['하이일드 추가 금리', `${hy.to.toFixed(2)}%p`], ...(bb20 ? [['BB 추가 금리', `${bb20.level.toFixed(2)}%p`]] : []), ...(b20 ? [['B 추가 금리', `${b20.level.toFixed(2)}%p`]] : []), ['CCC 추가 금리', ccc ? `${ccc.to.toFixed(2)}%p` : '—'], ['투자등급 추가 금리', ig ? `${ig.to.toFixed(2)}%p` : '—'],
      ...(reach ? [[`등급별 20거래일 (${shortDay(reach.from)}→${shortDay(reach.date)})`, `투자등급 ${bp(reach.bp.ig)} · BB ${bp(reach.bp.bb)} · B ${bp(reach.bp.b)} · CCC ${bp(reach.bp.ccc)}`]] : []),
      ['금융여건 지수 (0 아래면 평소보다 돈 빌리기 쉬움)', fci ? `${fci.value.toFixed(2)} (${shortDay(fci.date)}${fci4 ? `, 4주 ${signed(fci4.last.value - fci4.then.value, 2, '')}` : ''})` : '—']]
  };
}

// 자금 배관 (funding-plumbing.js): the SOFR − IORB gauge decides 안정·긴장·스트레스; the reverse repo, the Treasury account
// and reserves are the tanks behind it, each with its own date.
const BN = (value) => (Math.abs(value) >= 1000 ? `${(value / 1000).toFixed(2)}조 달러`
  : `${(value * 10).toLocaleString('en-US', { maximumFractionDigits: Math.abs(value) < 10 ? 1 : 0 })}억 달러`);
const signedBn = (value) => `${value > 0 ? '+' : value < 0 ? '-' : ''}${BN(Math.abs(value))}`;
function plumbing(macroHistory, nowMs = null) {
  const read = plumbingRead(macroHistory);
  if (!read) return null;
  const R = PLUMBING_RULES;
  const { spread, rrp, tga, tgaWeek, reserves, source, sofr } = read;
  const calendar = fundingCalendar(nowMs);
  // The target range on SOFR's own date (both bounds of one date), beside the IORB gauge.
  const upper = sofr ? series(macroHistory, 'fedTargetUpper').filter((row) => row.date <= sofr.date).at(-1) : null;
  const lower = sofr ? series(macroHistory, 'fedTargetLower').filter((row) => row.date <= sofr.date).at(-1) : null;
  const range = fedTargetRange(lower?.value, upper?.value, lower?.date, upper?.date);
  const where = !range || !sofr ? null : sofr.value > range.upper ? `상단 위 ${((sofr.value - range.upper) * 100).toFixed(0)}bp` : sofr.value < range.lower ? `하단 아래 ${((range.lower - sofr.value) * 100).toFixed(0)}bp` : `범위 안, 상단 −${((range.upper - sofr.value) * 100).toFixed(0)}bp`;
  const net = netLiquiditySeries(macroHistory);
  const netEnd = net.at(-1);
  const netStart = netEnd ? net.filter((row) => row.date <= new Date(Date.parse(netEnd.date) - R.sourceDays * 86400000).toISOString().slice(0, 10)).at(-1) : null;
  const tone = { calm: 'good', tension: 'warn', stress: 'warn', unknown: 'neutral' }[read.state];
  // The three tanks side by side: each level on its own date and its four-week change (the Treasury-account split's legs).
  // The reverse repo held at its floor is the empty buffer (plumbingRead buffer).
  const tanks = [['reserves', '준비금', reserves, source?.reservesBn], ['tga', 'TGA', tga, source?.tgaBn], ['rrp', '역레포', rrp, source?.rrpBn]]
    .map(([id, label, row, change]) => ({ id, label, value: row?.value ?? null, text: row ? `${BN(row.value)} (${shortDay(row.date)})` : '수집 대기',
      change: change == null ? null : `4주 ${signedBn(change)}`, low: id === 'rrp' && read.buffer === 'empty' }));
  return {
    id: 'plumbing', title: '단기 자금 시장 — 은행 간 하루짜리 돈의 압력', question: '단기자금 시장이 막히는지', kind: read.state,
    tanks: tanks.some((tank) => tank.value != null) ? tanks : null,
    // Position (the gauge), then what the same shock weighs now (the buffer, a surge week weighed by it), then the source.
    verdicts: [verdict({ id: 'plumbing', name: '단기 자금 금리 차(SOFR − IORB)', label: read.label, tone, known: read.state !== 'unknown', waiting: 'IORB 자료 없음' }),
      read.buffer ? { id: 'rrp-buffer', name: '역레포', label: read.bufferLabel, tone: read.buffer === 'empty' ? 'warn' : 'good' } : null,
      read.surge ? { id: 'tga-surge', name: `${shortDay(tgaWeek.date)} 주 TGA ${signedBn(tgaWeek.changeBn)}`, label: read.surgeLabel, tone: read.surge === 'bare' ? 'warn' : 'neutral' } : null,
      source?.label ? { id: 'tga-source', name: `TGA 4주 ${signedBn(source.tgaBn)}`, label: source.label, tone: source.kind === 'absorb' ? 'warn' : 'neutral' } : null].filter(Boolean),
    // Quarter-ends and US monthly options expiries in the coming weeks (funding-plumbing.js fundingCalendar).
    calendar: calendar.length ? calendar.map((row) => `${dayLabel(row.date)} ${row.label}`).join(' · ') : null,
    // The gauge itself when IORB is published (0bp is the baseline, the stress line is drawn); the four-week split otherwise.
    viz: read.recent.length
      ? { caption: `SOFR − IORB (bp), 점선 ${R.stressAtBp}bp 스트레스 선`, unit: 'bp', lines: [R.stressAtBp], points: read.recent.map((row) => ({ x: shortDay(row.date), value: row.bp, hot: row.bp > R.tensionAboveBp })) }
      : { caption: source ? `${shortDay(source.from)}→${shortDay(source.to)} 4주 변화 (억 달러)` : '4주 변화 (억 달러)', unit: '',
        points: source ? [{ x: 'TGA', value: source.tgaBn * 10, hot: true }, source.rrpBn != null ? { x: '역레포', value: source.rrpBn * 10 } : null, source.reservesBn != null ? { x: '준비금', value: source.reservesBn * 10 } : null].filter(Boolean) : [] },
    now: [spread ? `SOFR − IORB ${signedText(spread.bp, 0, 'bp')} (${shortDay(spread.date)})` : sofr ? `SOFR ${sofr.value.toFixed(2)}% (${shortDay(sofr.date)})` : null,
      rrp ? `역레포 ${BN(rrp.value)} (${shortDay(rrp.date)})` : null, tgaWeek ? `TGA 1주 ${signedBn(tgaWeek.changeBn)} (${shortDay(tgaWeek.date)})` : null,
      reserves ? `준비금 ${BN(reserves.value)} (${shortDay(reserves.date)})` : null].filter(Boolean).join(' · '),
    next: '매일 SOFR · 매주 목요일 연준 대차대조표(TGA·준비금)',
    flip: `SOFR − IORB가 ${R.tensionAboveBp}bp를 넘는 날이 ${R.heldObservations}관측 이어지면 긴장, ${R.stressAtBp}bp 이상이 ${R.heldObservations}관측 이어지면 스트레스입니다. 역레포가 ${BN(R.rrpDepletedBn)} 이하로 ${R.heldObservations}관측 이어지면 완충 없음이고, 그때는 같은 TGA 증가가 SOFR − IORB를 평소의 ${R.bufferlessImpact} 밀어 올려(연구 추정) 한 주 ${BN(R.tgaWeekSurgeBn)} 넘는 증가를 위험으로 봅니다. TGA가 4주 ${BN(NET_LIQUIDITY_FLAT_BN)} 넘게 늘 때 준비금이 역레포보다 더 줄면 흡수, 역레포가 더 줄면 자리바꿈입니다.`,
    detail: [['준비금과 정책금리', '재무부 계좌(TGA)가 늘 때는 준비금과 역레포가 각각 얼마나 줄었는지 함께 봅니다. 연준이 준비금 관리용으로 단기 국채를 사더라도 정책금리 인하를 뜻하지는 않습니다.'],
      ['기업의 자금 조달', '하루짜리 자금 시장이 안정돼도 회사채 금리는 오를 수 있습니다. 신용 항목에서 국채 대비 추가 금리를 확인하세요.'],
      ['SOFR', sofr ? `${sofr.value.toFixed(2)}% (${shortDay(sofr.date)})` : '—'], ['IORB', spread ? `${spread.iorb.toFixed(2)}% (${shortDay(spread.date)})` : '자료 없음'],
      ['SOFR이 IORB보다 높은 날 (연속)', spread ? `${read.heldAbove}관측` : '—'],
      ...(where && range ? [[`목표 범위 ${range.lower.toFixed(2)}–${range.upper.toFixed(2)}% 대비 SOFR`, where]] : []),
      ['역레포', rrp ? `${BN(rrp.value)} (${shortDay(rrp.date)})` : '—'], ['TGA', tga ? `${BN(tga.value)} (${shortDay(tga.date)}${tgaWeek ? `, 1주 ${signedBn(tgaWeek.changeBn)}` : ''})` : '—'],
      ['준비금', reserves ? `${BN(reserves.value)} (${shortDay(reserves.date)})` : '자료 없음'],
      ...(source ? [[`TGA 4주 변화 나누기 (${shortDay(source.from)}→${shortDay(source.to)})`, `TGA ${signedBn(source.tgaBn)} · 역레포 ${source.rrpBn == null ? '—' : signedBn(source.rrpBn)} · 준비금 ${source.reservesBn == null ? '자료 없음' : signedBn(source.reservesBn)}${source.otherBn == null ? '' : ` · 그 밖 ${signedBn(source.otherBn)}`}`]] : []),
      ...(netEnd && netStart ? [[`순유동성 (${shortDay(netStart.date)}→${shortDay(netEnd.date)})`, `${BN(netEnd.value)}, 4주 ${signedBn(netEnd.value - netStart.value)}`]] : [])]
  };
}

function growthKorea(macroHistory, history, events) {
  const kospi = historySpan(history, 'kospi');
  // US semiconductors are SOXX, as on 무슨 일이 있었나.
  const semis = historySpan(history, 'soxx');
  const krw = historySpan(history, 'usdkrw');
  const sentiment = series(macroHistory, 'consumerSentiment').at(-1);
  const retail = lastMoM(series(macroHistory, 'retailSales'));
  // v59.75 (macro audit 11/7): output beside spending — industrial production (Fed G.17), month over month.
  const output = lastMoM(series(macroHistory, 'industrialProduction'));
  // retail sales are nominal. With headline CPI +0.65% in the same month a +0.8% print is about +0.1%
  // in real terms — the release band's '과열' and this chapter's '꺾이지 않았습니다' were reading two different things.
  const cpiSameMoM = retail ? monthChangeAt(series(macroHistory, 'cpiIndex'), retail.date) : null;
  const cpiSame = cpiSameMoM == null ? null : { date: retail.date, value: cpiSameMoM };
  const realRetail = cpiSame ? retail.value - cpiSame.value : null;
  if (!kospi && !sentiment) return null;
  const next = nextOf(events, ['us-retail']);
  return {
    // The 성장 axis heads the 고용 chapter (its deciding legs are jobs); this chapter is spending, output and Korea.
    id: 'growth', title: '소비 · 생산 · 한국', question: '경기의 지속력과 한국 시장이 묶인 고리',
    kind: !retail ? null : (realRetail ?? retail.value) >= REAL_RETAIL_FLAT_PCT ? 'up' : (realRetail ?? retail.value) > -REAL_RETAIL_FLAT_PCT ? 'flat' : 'down',
    viz: { caption: '20거래일 등락 (%)', unit: '%', points: [kospi ? { x: '코스피', value: kospi.pct, hot: true } : null, semis ? { x: 'SOXX', value: semis.pct } : null, krw ? { x: '원/달러', value: krw.pct } : null].filter(Boolean) },
    // each monthly value carries its month — '소비심리 48.1' (September) sat undated beside today's KOSPI.
    now: [sentiment ? `소비심리 ${sentiment.value.toFixed(1)}(${monthName(sentiment.date)})` : null, retail ? `소매판매 ${signed(retail.value, 1)}(${monthName(retail.date)})` : null, output ? `산업생산 ${signed(output.value, 1)}(${monthName(output.date)})` : null, kospi ? `코스피 20거래일 ${signed(kospi.pct, 1)}` : null].filter(Boolean).join(' · '),
    // v59.75 (macro audit 11/7): the flip named ISM, which is not collected (licensed, not on FRED); it now reads the two
    // official monthly series the chapter shows. The '외국인 매매 · 아직 제공하지 않음' row (no source) left.
    next: whenOf(next) || '소매판매 · 산업생산 (매월 중순)',
    flip: '소매판매와 산업생산이 두 달 연속 함께 줄면 경기 둔화로 읽습니다.',
    detail: [['소비심리(미시간)', sentiment ? sentiment.value.toFixed(1) : '—'], ['소매판매 전월비 (명목)', retail ? `${signed(retail.value, 1)}${realRetail != null ? `, 실질 약 ${signed(realRetail, 1)}` : ''}` : '—'], ...(output ? [['산업생산 전월비', `${signed(output.value, 1)} (${monthName(output.date)})`]] : []), ['원/달러 20거래일', krw ? signed(krw.pct, 1) : '—']]
  };
}

// One factor is one chapter: the chapter's head is the verdict of the axis it owns (the 매크로 read's growth, inflation and
// policy axes; the 시장 상태 rates, credit and volatility axes, the same rows that screen shows; oil and the dollar are split
// out of the shared 유가와 달러 axis and take their words from the transmission chain), and the
// chapter's own rule judgements (ladder stage, contagion stage, plumbing gauge, …) are the bridges under it. The chapters
// run in the order of the screen's question: is it risky, does it hold, which way does it act.
export const CHAPTER_GROUPS = Object.freeze([
  Object.freeze({ id: 'risk', title: '위험한가', chapters: Object.freeze(['credit', 'plumbing', 'volatility']) }),
  Object.freeze({ id: 'hold', title: '버틸 만한가', chapters: Object.freeze(['labor', 'growth']) }),
  Object.freeze({ id: 'direction', title: '어느 쪽으로 작용하나', chapters: Object.freeze(['inflation', 'rates', 'oil', 'metals', 'dollar']) })
]);
// Every macro-read axis has one owning chapter. The shared 유가와 달러 axis (commodities, the 시장 상태 row) stays the oil
// chapter's head row and raw table; the oil and dollar chapters' own state words come from the chain (CHAIN_OF).
export const CHAPTER_AXES = Object.freeze({ credit: ['credit'], volatility: ['volatility'], labor: ['growth'], inflation: ['inflation'], rates: ['rates', 'policy'], oil: ['commodities'] });
// The official-release and leading-indicator cards (indicators.js, liquidity-growth.js) are the raw numbers of the chapter
// whose question they answer, drawn there and nowhere else.
export const CHAPTER_INDICATORS = Object.freeze({
  rates: ['fedTarget', 'fedRate'], inflation: ['cpi', 'coreCpi', 'pce', 'corePce', 'shelterCpi', 'supercoreCpi', 'ppiFinalDemand'],
  labor: ['unemployment', 'nfp', 'usWageGrowth', 'participation', 'jobOpenings'], growth: ['retailSales', 'housingStarts', 'buildingPermits', 'realGdp', 'consumerSentiment'],
  oil: ['brent', 'natGas'], metals: ['copper'], dollar: ['usdCny']
});
const CHAPTER_ORDER = CHAPTER_GROUPS.flatMap((group) => group.chapters.map((id) => [id, group.id]));

// What a chapter's state means for stocks, one clause with no figure (state × indicator). The 요약 rows draw it beside the
// state word and the topic head under the verdict. Axis-backed chapters key on the head axis state, the others on their own
// rule word (plumbing gauge, spending, the leg that explains gold); oil, dollar and credit are the transmission owner's.
const SO_WHAT = Object.freeze({
  inflation: { burden: '물가가 목표보다 높아 금리 인하 여지가 좁습니다', neutral: '목표보다 조금 높아 금리 인하는 천천히 갈 쪽입니다', favorable: '목표 근처라 금리 부담이 줄어드는 쪽입니다' },
  rates: { burden: '금리가 올라 비싼 성장주 값을 깎는 구간입니다', neutral: '금리 쪽에서 주가에 더해진 부담은 크지 않습니다', favorable: '금리가 내려 성장주 값에 여유가 생깁니다', growthScare: '금리는 내렸지만 주가도 약해 경기 걱정 쪽입니다' },
  labor: { burden: '고용이 꺾여 경기민감주·소형주부터 부담입니다', neutral: '고용 증가가 느려지는 중이라 다음 발표가 갈림길입니다', favorable: '고용이 버텨 기업 매출의 바탕은 유지됩니다' },
  volatility: { burden: '시장 불안이 커져 주가가 크게 흔들리는 구간입니다', neutral: '불안은 보통 수준이라, 흔들림이 주가 방향을 바꿀 정도는 아닙니다', favorable: '불안이 가라앉아 위험 자산에 우호적입니다' },
  plumbing: { calm: '하루짜리 자금 금리 차에서 지속적인 압박은 보이지 않습니다', tension: '단기 자금 시장이 빡빡해지는 중이라, 빚을 낸 투자 자금의 비용이 오를 수 있습니다', stress: '단기 자금 시장이 빡빡합니다 — 하루짜리 자금 금리가 연준 기준보다 높아, 빚을 낸 투자 자금의 비용이 오르는 쪽입니다' },
  growth: { up: '소비가 버텨 경기는 아직 꺾이지 않았습니다', flat: '소비는 늘었다기보다 버티는 정도라, 기업 매출 전망을 끌어올릴 힘은 약합니다', down: '소비가 줄어 경기 둔화 쪽 신호입니다' },
  metals: { quiet: '금은 금리·달러와 견줄 만큼 움직이지 않았습니다', rate: '금의 움직임은 실질금리로 설명됩니다 — 금리가 방향을 바꾸면 금도 따라 돌아설 쪽입니다', dollar: '금의 움직임은 달러로 설명됩니다 — 달러가 방향을 바꾸면 금도 따라 돌아설 쪽입니다',
    haven: '금리로 설명되지 않는 안전자산 수요가 붙었습니다', unwind: '금리·달러로 설명되지 않는 하락이라 포지션 정리 쪽으로 읽습니다(추정)' }
});
// The chain node or branch a chapter's state word and clause come from (macro-chain.js), when the caller built the chain.
const CHAIN_OF = Object.freeze({ oil: ['nodes', 'oil'], dollar: ['branches', 'dollar'] });

function soWhatOf(chapter, heads, chain) {
  const link = CHAIN_OF[chapter.id];
  const node = link && chain ? (chain[link[0]] || []).find((row) => row.id === link[1]) : null;
  if (node) return { soWhat: node.effectOnStocks, chip: { label: chapter.id === 'oil' ? '유가' : '달러', state: node.state } };
  const head = heads[0];
  const key = chapter.id === 'rates' && head?.state === 'neutral' && head.growthScare ? 'growthScare' : head?.state || chapter.kind;
  return { soWhat: SO_WHAT[chapter.id]?.[key] || null, chip: null };
}

/**
 * The chapters; a chapter whose series are missing is left out. `day` is market-day.json, when loaded. `axes` are the axis
 * rows the heads read (macro read axes and the 시장 상태 volatility axis); without them a chapter has no head.
 * `earnings` is the index revision tilt the rate-fall verdict reads (cross-asset-breaks.js earningsTiltOf). `nowMs` dates the
 * funding calendar (quarter-ends, options expiries); without it the chapter has no calendar. `chain` (buildMacroChain) gives
 * the oil and dollar chapters their state word and clause; `research` (the credit research rows) joins the credit sentence.
 */
export function buildMacroChapters({ macroHistory = null, history = [], events = [], day = null, axes = null, earnings = null, nowMs = null, chain = null, research = null, schedules = {} } = {}) {
  const byAxis = new Map((axes || []).map((axis) => [axis.id, axis]));
  // `schedules`: the official release dates (AIO_MACRO_OFFICIAL_SCHEDULES) — the jobs report's release day and the next-date
  // expiry sentence read them.
  const clock = { schedules, nowMs };
  const built = new Map([inflation(macroHistory, events, clock), labor(macroHistory, events, { day, history, nowMs, schedules }), rates(macroHistory, events, history, earnings, clock), credit(macroHistory), plumbing(macroHistory, nowMs), oil(history, macroHistory),
    metals(history, macroHistory), dollarChapter(history, macroHistory), volatilityChapter(history, events), growthKorea(macroHistory, history, events)].filter(Boolean).map((chapter) => [chapter.id, chapter]));
  const chapters = CHAPTER_ORDER.filter(([id]) => built.has(id)).map(([id, group]) => {
    const chapter = built.get(id);
    const heads = (CHAPTER_AXES[id] || []).map((axisId) => byAxis.get(axisId)).filter(Boolean);
    // Credit: the one sentence that reconciles the market-wide verdict with the lowest tier and the researched names.
    const said = id === 'credit' ? creditRead({ state: heads[0]?.state || chapter.state, macroHistory, research }) : null;
    const own = said ? { soWhat: said.clause, chip: null } : soWhatOf(chapter, heads, chain);
    // The labour row's clause is the latest jobs report read as one when there is one ("다음 발표가 갈림길입니다" stood the
    // day after the report it pointed at).
    const { soWhat, chip } = chapter.release?.summary ? { ...own, soWhat: chapter.release.summary } : own;
    // A judgement waiting on data leaves the face: its row goes to the chapter's raw-table fold (verdict.js), not the face numbers.
    const waits = waitingRows(chapter.verdicts || []);
    return { ...chapter, group, heads, indicators: CHAPTER_INDICATORS[id] || [], soWhat, chip, read: said?.text || chapter.release?.read || null,
      verdicts: shownVerdicts(chapter.verdicts || []), waiting: waits.length > 0, waitingRows: waits, detail: [...chapter.detail], today: chapterToday(oneSessionDay(day, history), id) };
  });
  return { available: chapters.length > 0, chapters, groups: CHAPTER_GROUPS };
}

/** "물가 — PCE · CPI" is "물가": the chapter's name in the picker and in an AI packet. */
export const topicName = (title) => String(title || '').split(/\s[—–-]\s/)[0].trim();

/**
 * The chapters' rule judgements as AI fact lines, one per chapter that has any: the head axis state words, the bridge
 * state words the screen's chips show and the chapter's latest numbers. A chapter without a judgement, or whose judgement
 * waits on data, has no line.
 */
export function macroVerdictLines(model) {
  return (model?.chapters || []).filter((chapter) => chapter.verdicts?.length || chapter.heads?.length)
    .map((chapter) => {
      const heads = (chapter.heads || []).map((axis) => `${axis.title} ${axis.stateLabel}`).join(', ');
      const bridges = chapter.verdicts?.length ? verdictWords(chapter.verdicts) : '';
      return `주제 판정(규칙으로 정함) ${topicName(chapter.title)}: ${[heads, bridges && (heads ? `근거 ${bridges}` : bridges)].filter(Boolean).join(' · ')} · 지금: ${chapter.now}`;
    });
}
