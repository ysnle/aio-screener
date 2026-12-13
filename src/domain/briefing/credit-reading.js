// The credit judgement, its sentence and what would flip it, for the surfaces that speak about the HY spread outside
// the 시장 상태 axis (매크로 신용 장, 시장 이야기). Both load with their routes, so this stays out of the boot set.
import { RULES } from '../rules/thresholds.js';
import { readNumber } from '../shared/number.js';
import { STATE_LABELS } from '../shared/market-vocabulary.js';
import { RECORD_FULL_YEAR } from '../market/session/close-series.js';
import { hyObservation, hyWidening20Record, creditReleaseLegs, creditDispersion, creditNeutralCause, oasDelta20Bp, oasLevelRecord, hyWindowName, creditBasis, creditJudgementOf } from '../market/credit/credit-read.js';
// creditBasis lives with creditState (credit-read.js) so the 시장 상태 axis reads it without loading this module.
export { creditBasis };
import { spreadBp, spreadMoveBp } from '../market/credit/credit-units.js';
import { digitsApart } from '../shared/claim.js';
import { APP_READING } from '../content/value-bands.js';
import { MARKET_WINDOWS } from '../market/session/market-windows.js';

/**
 * The basis of a credit verdict — the one input that decided it (부담) or that holds it off 양호 (중립), in creditState's
 * order. Every credit sentence opens with it, so a narrowing spread is never called '확대' without naming whether the
 * verdict reads the level, the five-session change or the 20-session record.
 *   level      부담: the level at or over stressAtBp
 *   fast5      부담: five sessions at or over widen5dBp
 *   record20   부담: the 20-session change at or over its own record's entry line
 *   held20     부담: the 20-session latch still on, the change back under the entry line
 *   widen20    중립: the 20-session change at or over widen20dBp, under the entry line
 *   lowerRated 중립: level and changes 양호, CCC pulling away over 60 observations
 *   edge       중립: anything else (the level at or over tightBelowBp, a five-session rise, no five-session reading)
 *   calm       양호
 */
export const CREDIT_BASIS_WORDS = Object.freeze({ level: '수준', fast5: '5거래일 변화', record20: '20거래일 기록', held20: '20거래일 기록', widen20: '20거래일 변화',
  lowerRated: '등급 간 차이', edge: '수준·방향', calm: '수준과 5·20거래일 변화' });
const WIDENING_BASES = new Set(['fast5', 'record20', 'held20', 'widen20']);


/**
 * The one typed credit reading, from the published OAS history alone — the same inputs the 시장 상태 axis aligns
 * (20-session change, 5-session change, the 20-session record test). Every surface that speaks about the HY spread
 * (매크로 신용 장, 시장 이야기, the funding chain) reads this, creditReading and creditFlip; none re-derives a part of it.
 * It owns: the level and its place in its own record (`levelRecord`), the 5- and 20-session changes with their windows,
 * the 20-session change's percentile and entry line (`record`), the verdict (`state`, `verdict`), its `basis`, the
 * `lines` every sentence prints, and the reader's own window (`span`: { label, bp }, e.g. 시장 이야기's week) when the
 * reader prints one beside the sentence.
 */
export function creditJudgement(macroHistory, through = null, { span = null } = {}) {
  const obs = hyObservation({ macroHistory, through });
  if (!obs) return null;
  const C = RULES.credit;
  const record = hyWidening20Record(macroHistory, through);
  const lowerRated = creditDispersion(macroHistory, through)?.lowerRated === true;
  const { hy20Stress, ...judged } = creditJudgementOf({ hyBp: obs.level, hy5: obs.change5, hy20: obs.change20, record, lowerRated });
  return { ...judged, verdict: STATE_LABELS[judged.state],
    levelRecord: oasLevelRecord(macroHistory, 'hyOas', obs.asOf || through), date: obs.asOf, window5: obs.window5 || null, window20: obs.window20 || null,
    lines: { tight: C.tightBelowBp, stress: C.stressAtBp, fast5: C.widen5dBp, widen20: C.widen20dBp, enter20: record?.enterBp ?? C.stress20dMultiple * C.widen20dBp },
    span: span && Number.isFinite(span.bp) && span.label ? { label: span.label, bp: span.bp } : null };
}

/**
 * The change (bp) CCC must reach to be widening faster than usual for CCC: the stress20dPct-th percentile of its own
 * `window`-observation changes over the last year, never under `floor` (the floor alone while the record is short).
 * A flat +50bp over 20 observations was 28% of CCC's last year.
 */
export function tierTailLine(macroHistory, id, window, floor, through = null) {
  const C = RULES.credit;
  const rows = (macroHistory?.series?.[id]?.observations || []).filter(([day, value]) => day && readNumber(value) !== null && (!through || String(day).slice(0, 10) <= through));
  const changes = rows.slice(window).map((row, index) => (Number(row[1]) - Number(rows[index][1])) * 100).slice(-RECORD_FULL_YEAR).sort((a, b) => a - b);
  return Math.max(floor, changes.length >= C.recordMin ? changes[Math.floor((C.stress20dPct / 100) * (changes.length - 1))] : 0);
}
export const cccTailLine = (macroHistory, window, floor, through = null) => tierTailLine(macroHistory, 'cccOas', window, floor, through);

/**
 * How far credit stress has spread down the rating ladder over one 20-session span (2108953697267208335): CCC widening
 * faster than usual for CCC while B and BB do not follow is 선별 (the weakest borrowers first); B and BB both widening
 * faster than usual for each is 전염; investment grade joining them is 시장 전체 (2116235808109986188). Every tier is
 * read on the same start and end dates, or there is no state. Each tier is measured against its own record
 * (tierTailLine), so no fixed spread line is borrowed from indexes defined differently.
 */
export const CONTAGION_WORDS = Object.freeze({ quiet: '조용', selective: '선별', contagion: '전염', broad: '시장 전체' });
const LADDER_TIERS = Object.freeze({ ig: 'igOas', bb: 'bbOas', b: 'bOas', ccc: 'cccOas' });
export function creditContagion(macroHistory, through = null) {
  const C = RULES.credit;
  const legs = Object.fromEntries(Object.entries(LADDER_TIERS).map(([key, id]) => [key, oasDelta20Bp(macroHistory, id, through)]));
  const all = Object.values(legs);
  if (all.some((leg) => !leg) || new Set(all.map((leg) => `${leg.from}|${leg.date}`)).size !== 1) return null;
  // CCC keeps the credit chapter's floor (2 × the axis's 20-session widening line); the other tiers only need to widen.
  const floor = (key) => (key === 'ccc' ? C.stress20dMultiple * C.widen20dBp : 0);
  const widening = Object.fromEntries(Object.entries(LADDER_TIERS).map(([key, id]) => [key, legs[key].value > 0 && legs[key].value >= tierTailLine(macroHistory, id, MARKET_WINDOWS.rule, floor(key), through)]));
  const contagion = widening.b && widening.bb;
  const state = contagion ? (widening.ig ? 'broad' : 'contagion') : widening.ccc ? 'selective' : 'quiet';
  return { state, label: CONTAGION_WORDS[state], from: legs.ccc.from, date: legs.ccc.date, bp: Object.fromEntries(Object.entries(legs).map(([key, leg]) => [key, leg.value])), widening };
}

// The printed form of a value and the line it is read against, each with the decimals that keep it on its own side
// (claim.js digitsApart): a +37.6bp change under a 37.9bp entry line never prints "+38bp … 확대 기준선 +38bp 아래".
const apart = (value, line) => (Number.isFinite(value) && Number.isFinite(line) ? digitsApart(value, line, 0) : 0);
const monthOf = (day) => `${String(day).slice(0, 4)}년 ${Number(String(day).slice(5, 7))}월`;
const dayOf = (day) => `${Number(String(day).slice(5, 7))}/${Number(String(day).slice(8, 10))}`;

/**
 * The one credit sentence, a function of the typed reading (creditJudgement) and nothing else: owner text in bp
 * (credit-units.js; a face prints it through faceCreditTerms in %p), at most three figures per sentence.
 *   1. When the reader's window (`span`, else the five-session change) moves against the basis — narrowing under a
 *      widening basis, widening under 양호 — the sentence opens with that move and names the basis the verdict reads.
 *   2. The basis sentence: the verdict, its input and the line it is read against, the same line creditFlip prints.
 *   3. The level in its own record when it is at the record's top (≥ 90th percentile) and the verdict is not the level's,
 *      or the level against the 부담 line under a speed 부담.
 *   4. The app's interpretation, marked APP_READING (value-bands.js), only for 양호 and a level 부담.
 * How far down the rating ladder it has spread is one state word, the contagion stage (`reach`, creditContagion).
 *
 * The contradiction this replaced (12/9 close, 시장 이야기 fold and 매크로 신용 장 side by side):
 *   value  "하이일드 이야기 구간(11/25 → 12/9) 3.77 → 3.65% (-12bp)"
 *   read   "하이일드가 20거래일(11/10 → 12/9) +35bp 벌어져 경계 쪽으로 움직이고 있습니다."
 *   flip   "하이일드가 4.5% 이상이거나 5거래일 +25bp 벌어지면 부담으로 바꿉니다." (face: "4.5% … +0.25%p")
 *   range  "하이일드 기록 상단" (95th percentile since 2023-12) beside the verdict 중립, no sentence saying why;
 *   burden "하이일드가 … 빠르게 벌어졌습니다. 수준 3.68%는 부담 기준 4.5% 아래입니다." — % for a gap, bp for its moves.
 */
export function creditReading(j, { reach = null } = {}) {
  if (!j || j.state === 'unknown') return `신용 지표 ${STATE_LABELS.unknown} — 스프레드 기록을 기다립니다.`;
  const C = RULES.credit;
  const basis = j.basis || creditBasis(j);
  const verdict = j.verdict || STATE_LABELS[j.state];
  const enter = j.record?.enterBp ?? j.lines?.enter20 ?? C.stress20dMultiple * C.widen20dBp;
  const level = spreadBp(j.hyBp), stressLine = spreadBp(C.stressAtBp), tightLine = spreadBp(C.tightBelowBp);
  const hy20 = j.hy20 == null ? '—' : spreadMoveBp(j.hy20, apart(j.hy20, enter));
  const enterLine = `+${spreadBp(enter, apart(enter, j.hy20))}`;
  const w5 = hyWindowName(j, 5), w20 = hyWindowName(j, 20);
  const sentences = [];

  // 1. the reader's own window against the basis
  const recent = j.span || (j.hy5 != null ? { label: w5, bp: j.hy5 } : null);
  const printed = recent ? Math.round(recent.bp) : 0;
  if (recent && WIDENING_BASES.has(basis) && printed < 0) sentences.push(`최근 ${recent.label} ${spreadMoveBp(recent.bp)}로 좁아졌지만, 판정 근거는 ${CREDIT_BASIS_WORDS[basis]}입니다.`);
  else if (recent && basis === 'calm' && printed > C.calm5dBp) sentences.push(`최근 ${recent.label} ${spreadMoveBp(recent.bp)} 벌어졌지만, 판정 근거는 ${CREDIT_BASIS_WORDS.calm}입니다.`);

  // 2. the basis
  const rank = j.record?.pct == null ? null : j.record.highest ? '지난 1년 20거래일 변화 중 가장 큰 폭' : `지난 1년 20거래일 변화의 상위 ${Math.max(1, 100 - j.record.pct)}%`;
  const high = j.levelRecord?.pct != null && j.levelRecord.pct >= 90 ? j.levelRecord : null;
  const highText = high ? `${high.since ? `${monthOf(high.since)} 이후 ` : ''}기록 상단(상위 ${Math.max(1, 100 - high.pct)}%)` : '';
  if (basis === 'level') sentences.push(`하이일드 스프레드 ${level}는 부담 기준 ${stressLine} 이상이라 ${verdict}입니다.`);
  else if (basis === 'fast5') sentences.push(`하이일드 스프레드가 ${w5} ${spreadMoveBp(j.hy5)} 벌어져 빠른 확대 기준 +${spreadBp(C.widen5dBp)} 이상이라 ${verdict}입니다.`);
  else if (basis === 'record20') sentences.push(`하이일드 스프레드가 ${w20} ${hy20} 벌어져${rank ? ` ${rank}에 들어` : ''} 확대 기준선 ${enterLine} 이상이라 ${verdict}입니다.`);
  else if (basis === 'held20') sentences.push(`20거래일 확대 ${hy20}는 확대 기준선 ${enterLine} 아래로 내려왔지만, ${j.record?.since ? `${dayOf(j.record.since)}에 시작된 ` : ''}확대 ${verdict} 판정이 해제 조건을 채울 때까지 이어집니다.`);
  else if (basis === 'widen20') sentences.push(`하이일드 스프레드가 ${w20} ${hy20} 벌어졌지만 확대 기준선 ${enterLine}(지난 1년 상위 ${100 - C.stress20dPct}%)에는 못 미쳐 ${verdict}입니다.`);
  else if (basis === 'lowerRated') sentences.push(`하이일드 스프레드 ${level}와 5·20거래일 변화는 양호 조건이지만, 최하위 등급이 하이일드보다 더 빠르게 벌어져 ${verdict}입니다.`);
  else if (basis === 'edge') {
    const misses = creditNeutralCause({ hyBp: j.hyBp, hy5: j.hy5, hy20: j.hy20 });
    sentences.push(j.hyBp >= C.tightBelowBp ? `하이일드 스프레드 ${level}는 ${high ? `${highText}이지만 ` : `양호 기준 ${tightLine} 이상, `}부담 기준 ${stressLine} 아래라 ${verdict}입니다.`
      : `하이일드 스프레드 ${level}는 양호 수준이지만 ${misses[0] || '방향이 경계선'}이라 ${verdict}입니다.`);
  } else sentences.push(`하이일드 스프레드 ${level}가 양호 기준 ${tightLine} 아래이고 5·20거래일 모두 기준만큼 벌어지지 않아 ${verdict}입니다.`);

  // 3. the level in its record, or against the 부담 line under a speed 부담 (the edge sentence already placed it)
  if (basis !== 'level' && basis !== 'edge' && basis !== 'lowerRated' && basis !== 'calm') {
    sentences.push(high ? `수준 ${level}는 ${highText}이지만 부담 기준 ${stressLine} 아래입니다.` : `수준 ${level}는 부담 기준 ${stressLine} 아래입니다.`);
  } else if ((basis === 'lowerRated' || basis === 'calm') && high) sentences.push(`수준은 ${highText}입니다.`);

  // 4. the app's interpretation, marked as such
  if (basis === 'level') sentences.push(`${APP_READING}: 주가 조정이 신용 문제로 번질 수 있는 수준입니다.`);
  else if (basis === 'calm') sentences.push(`${APP_READING}: 주가가 움직여도 신용 시장으로 번진 신호는 없습니다.`);

  const tail = reach && reach.state !== 'quiet' ? ` 등급별 번짐: ${reach.label}.` : '';
  return `${sentences.join(' ')}${tail}`;
}

/** What would change the credit judgement — only the conditions that are not already met. */
export function creditFlip(j) {
  if (!j || j.state === 'unknown') return null;
  const C = RULES.credit;
  // The release legs are the axis's own (creditReleaseLegs): every leg still open, with the latch's +15bp five-session
  // leg only while the 20-session latch holds — one sentence per leg, three figures at most in each.
  if (j.state === 'burden') {
    const legs = creditReleaseLegs({ hyBp: j.hyBp, hy5: j.hy5, hy20: j.hy20, latched: !!j.cause?.wide20 });
    if (!legs.length) return '해제 조건은 모두 충족해, 다음 종가에서 부담을 풉니다.';
    return legs.map((leg, index) => `${index ? '' : '부담을 풀려면 '}${leg.subject}${index ? '도' : '가'} ${leg.line} ${leg.must} 합니다${leg.now}.`).join(' ');
  }
  // One unit (bp, credit-units.js) and the reading's own lines: the 20-session entry line is the record's, the same
  // figure creditReading prints, so "확대 기준선 +38bp" never sits beside a flip that names only "상위 10%".
  const enter = j.record?.enterBp ?? j.lines?.enter20 ?? C.stress20dMultiple * C.widen20dBp;
  // The CCC gap is one leg of 양호 (creditState): the sentence names the legs still open from the same rule, so a closing
  // gap is never said to turn the axis 양호 alone.
  const open = creditNeutralCause({ hyBp: j.hyBp, hy5: j.hy5, hy20: j.hy20, lowerRated: false });
  const gap = `CCC와 하이일드의 60관측 확대 차이가 ${spreadBp(C.cccGap60dBp)} 미만으로 줄고`;
  const easier = (j.basis || creditBasis(j)) === 'lowerRated'
    ? (open.length ? `${gap} ${open.join(', ')}도 풀려야 양호로 바꿉니다. ` : `${gap} 다른 조건이 지금처럼 유지되면 양호로 바꿉니다. `)
    : '';
  return `${easier}하이일드 스프레드가 ${spreadBp(C.stressAtBp)} 이상이거나 5거래일 +${spreadBp(C.widen5dBp)} 벌어지면 부담으로 바꿉니다. 20거래일 확대가 확대 기준선 +${spreadBp(enter, apart(enter, j.hy20))}(지난 1년 상위 ${100 - C.stress20dPct}%)에 닿아도 부담입니다.`;
}
