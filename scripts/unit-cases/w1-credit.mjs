// v61.02 review A-02 / C-14 (unit half) / A-05 (credit half): one typed credit reading owns the level, its place in its
// own record, the 5- and 20-session changes, the 20-session percentile and entry line, the verdict and its basis; every
// credit sentence and flip is a function of it, in one unit (bp in the owner text, %p on a face through faceCreditTerms).
//
// The contradiction it replaced (12/9 close; 시장 이야기 fold beside 매크로 신용 장):
//   "하이일드 이야기 구간(11/25 → 12/9) 3.77 → 3.65% (-12bp)"   — the window narrowing, the level in "%"
//   "하이일드가 20거래일(11/10 → 12/9) +35bp 벌어져 경계 쪽으로 움직이고 있습니다." — '확대' with no basis named
//   "하이일드가 4.5% 이상이거나 5거래일 +25bp 벌어지면 부담으로 바꿉니다." — the stress line in "%", its moves in bp
//   "하이일드 기록 상단" (95th percentile of its record) beside the verdict 중립, with no sentence saying why.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const { creditJudgement, creditReading, creditFlip, creditBasis } = await load('src/domain/briefing/credit-reading.js');
  const { APP_READING: APP_JUDGEMENT } = await load('src/domain/content/value-bands.js');
  const { spreadFace, spreadMoveFace, spreadBp, spreadMoveBp, SPREAD_FACE_UNIT } = await load('src/domain/market/credit/credit-units.js');
  const { faceCreditTerms } = await load('src/domain/content/face-terms.js');
  const { RULES } = await load('src/domain/rules/thresholds.js');
  const { resolveMarketCalendarSession } = await load('src/domain/market/session/market-calendar.js');
  const C = RULES.credit;

  // Verdict, sentence and printed lines agree in direction and in unit.
  const agree = (j, text, tag) => {
    ok(!/\d\.\d+%(?!p)/.test(text) && !/%p/.test(text), `v61.02 [${tag}] the owner sentence counts the spread in bp only (no "3.65%", no %p)`, text);
    const face = faceCreditTerms(text);
    ok(!/\dbp/.test(face) && !/\d\.\d+%(?!p)/.test(face), `v61.02 [${tag}] the face form prints every spread figure in ${SPREAD_FACE_UNIT}`, face);
    ok(text.includes(`${j.verdict}입니다`) || text.includes(`${j.verdict} 판정`), `v61.02 [${tag}] the sentence names the verdict ${j.verdict}`, text);
    const level = text.match(/(\d+)bp는[^.]*부담 기준 (\d+)bp (이상|아래)/);
    if (level) ok((Number(level[1]) >= Number(level[2])) === (level[3] === '이상') && (level[3] === '이상') === (j.basis === 'level'), `v61.02 [${tag}] the level and the 부담 line read one way`, level[0]);
    const under = text.match(/([+-][\d.]+)bp 벌어졌지만 확대 기준선 \+([\d.]+)bp/);
    if (under) ok(Number(under[1]) < Number(under[2]) && j.state !== 'burden', `v61.02 [${tag}] a change under the entry line prints under it and is not 부담`, under[0]);
    const over = text.match(/([+-][\d.]+)bp 벌어져[^.]*확대 기준선 \+([\d.]+)bp 이상/);
    if (over) ok(Number(over[1]) >= Number(over[2]) && j.state === 'burden', `v61.02 [${tag}] a change over the entry line prints over it and is 부담`, over[0]);
    const recent = j.span || (j.hy5 != null ? { bp: j.hy5 } : null);
    if (recent && Math.round(recent.bp) < 0 && /벌어|확대/.test(text)) ok(/판정 근거는 (수준|5거래일 변화|20거래일 (기록|변화))/.test(text), `v61.02 [${tag}] a narrowing window never reads '확대' without the basis it is judged on`, text);
    if (j.state !== 'burden') ok(!/이상이라 부담/.test(text), `v61.02 [${tag}] a non-부담 verdict never prints a 부담 line as crossed`, text);
    const flip = creditFlip(j) || '';
    ok(!/\d\.\d+%(?!p)|\d%\s?이상/.test(flip), `v61.02 [${tag}] the flip counts the spread in bp`, flip);
    const enterSaid = text.match(/확대 기준선 (\+[\d.]+bp)/)?.[1];
    const enterFlip = flip.match(/확대 기준선 (\+[\d.]+bp)/)?.[1];
    if (enterSaid && enterFlip) ok(enterSaid === enterFlip, `v61.02 [${tag}] the sentence and the flip print one entry line`, `${enterSaid} vs ${enterFlip}`);
    return text;
  };

  // ── 1. Today's values, as the reading typed them at the 12/9 observation (HY 365bp, 20-session +35bp at the 88th
  //       percentile under a 37.9bp entry line, the level at the 95th percentile of its record since 2023-12).
  const today = { state: 'neutral', verdict: '중립', hyBp: 365, hy5: 17, hy20: 35, cause: { level: false, fast5: false, wide20: false }, lowerRated: true,
    record: { value: 35, enterBp: 37.9, pct: 88, n: 252, highest: false, stress: false, since: null }, levelRecord: { bp: 365, pct: 95, since: '2023-12-11' },
    window5: { label: '5거래일(12/2 → 12/9)' }, window20: { label: '20거래일(11/10 → 12/9)' } };
  today.basis = creditBasis(today);
  ok(today.basis === 'widen20', 'v61.02 today: the 중립 basis is the 20-session change under its entry line', today.basis);
  const said = agree(today, creditReading(today), 'today');
  ok(said.includes('+35bp 벌어졌지만 확대 기준선 +38bp(지난 1년 상위 10%)에는 못 미쳐 중립입니다') && said.includes('수준 365bp는 2023년 12월 이후 기록 상단(상위 5%)이지만 부담 기준 450bp 아래입니다'),
    'v61.02 today: the sentence says why a 95th-percentile level and a +35bp month are 중립', said);
  ok(faceCreditTerms(said).includes('3.65%p') && faceCreditTerms(said).includes('+0.35%p') && faceCreditTerms(said).includes('4.50%p'), 'v61.02 today: the face form is 3.65%p / +0.35%p / 4.50%p', faceCreditTerms(said));
  // The story's own window narrowed (376 → 365bp) while the verdict reads the 20-session record.
  const week = { ...today, span: { label: '이야기 구간(11/25 → 12/9)', bp: -12 } };
  const weekSaid = agree(week, creditReading(week), 'today, narrowing week');
  ok(weekSaid.startsWith('최근 이야기 구간(11/25 → 12/9) -12bp로 좁아졌지만, 판정 근거는 20거래일 변화입니다.'), 'v61.02 today: a narrowing window opens with the move and the basis', weekSaid);
  ok(spreadFace(365) === '3.65%p' && spreadMoveFace(35) === '+0.35%p' && spreadMoveFace(-12) === '-0.12%p' && spreadBp(450) === '450bp' && spreadMoveBp(0) === '0bp',
    'v61.02 the spread formatter: face %p, owner bp, one arithmetic');
  ok(faceCreditTerms(`${spreadBp(376)} → ${spreadBp(365)}`) === '3.76%p → 3.65%p', 'v61.02 both ends of a spread range carry the unit, so the face converts both', faceCreditTerms(`${spreadBp(376)} → ${spreadBp(365)}`));

  // ── 2. Synthetic HY series, one per state, read end to end through creditJudgement.
  const sessions = (from, n) => {
    const out = [];
    for (let t = Date.parse(`${from}T12:00:00Z`); out.length < n; t += 86400000) {
      const date = new Date(t).toISOString().slice(0, 10);
      if (resolveMarketCalendarSession({ market: 'US', date }).status === 'open') out.push(date);
    }
    return out;
  };
  const days = sessions('2025-03-03', 320);
  // A calm record (±6bp wiggle around `base`) and a tail of `tail` bp steps over the last sessions.
  const series = (base, tail) => {
    const values = days.map((_, i) => base + 0.06 * Math.sin(i / 5));
    let level = values[days.length - tail.length - 1];
    tail.forEach((step, k) => { level += step / 100; values[days.length - tail.length + k] = level; });
    return { schemaVersion: 'macro-history.v1', series: { hyOas: { unit: 'percent', observations: days.map((date, i) => [date, Number(values[i].toFixed(2))]) } } };
  };
  const read = (mh, tag, span = null) => {
    const j = creditJudgement(mh, null, { span });
    ok(j && j.basis && j.verdict && j.lines?.stress === C.stressAtBp, `v61.02 [${tag}] the reading is typed (verdict, basis, lines)`, JSON.stringify(j && { state: j.state, basis: j.basis }));
    return { j, text: agree(j, creditReading(j), tag) };
  };
  // narrowing but high level: 480bp, the last five sessions -3bp each
  const high = read(series(4.85, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -3, -3, -3, -3, -3]), 'narrowing, high level', { label: '이야기 구간', bp: -15 });
  ok(high.j.state === 'burden' && high.j.basis === 'level' && /부담 기준 450bp 이상이라 부담입니다/.test(high.text) && !/벌어|확대/.test(high.text) && high.text.includes(APP_JUDGEMENT),
    'v61.02 narrowing at a high level: 부담 on the level, no 확대 word, the interpretation marked as the app\'s', high.text);
  // widening from a low level: 270bp → +60bp over 20 sessions at +3bp a session (five sessions +15bp, under the 5-session line)
  const rising = read(series(2.7, Array(20).fill(3)), 'widening from low level');
  ok(rising.j.state === 'burden' && rising.j.basis === 'record20' && /벌어져[^.]*확대 기준선 \+[\d.]+bp 이상이라 부담입니다/.test(rising.text) && /부담 기준 450bp 아래/.test(rising.text),
    'v61.02 widening from a low level: 부담 on the 20-session record, the level under the 부담 line', rising.text);
  // the same series with the week turning down: the sentence names the basis before any 확대
  const turned = read(series(2.7, [...Array(20).fill(3), -2, -2]), 'widening then narrowing', { label: '이야기 구간', bp: -4 });
  ok(/^최근 이야기 구간 -4bp로 좁아졌지만, 판정 근거는 20거래일 (기록|변화)입니다\./.test(turned.text), 'v61.02 a narrowing week under a 20-session basis opens with the basis', turned.text);
  // calm: 300bp, flat
  const calm = read(series(3.0, Array(20).fill(0)), 'calm');
  ok(calm.j.state === 'favorable' && calm.j.basis === 'calm' && /양호 기준 350bp 아래/.test(calm.text) && calm.text.includes(`${APP_JUDGEMENT}:`) && !/신용 문제는 아닙니다/.test(calm.text),
    'v61.02 calm: 양호 under the 양호 line; "not a credit problem" is the app\'s reading, not a fact', calm.text);
  // crisis: 560bp and five sessions +60bp
  const crisis = read(series(5.0, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 12, 12, 12, 12, 12]), 'crisis');
  ok(crisis.j.state === 'burden' && crisis.j.basis === 'level' && /5\d\dbp는 부담 기준 450bp 이상/.test(crisis.text), 'v61.02 crisis: the level basis comes first even with a fast widening', crisis.text);
  // A 중립 at the edge of its lines: 360bp flat — level over the 양호 line, under the 부담 line.
  const edge = read(series(3.6, Array(20).fill(0)), 'edge');
  ok(edge.j.state === 'neutral' && edge.j.basis === 'edge' && /부담 기준 450bp 아래라 중립입니다/.test(edge.text), 'v61.02 edge: a 중립 level says both lines', edge.text);

  // ── 3. The 12/9 close replayed from the published series, when it is there: the same verdict and basis as pinned above.
  const file = path.join(root, 'public-data/macro-history.json');
  if (existsSync(file)) {
    const mh = JSON.parse(readFileSync(file, 'utf8'));
    const j = creditJudgement(mh, '2026-12-09');
    if (j?.date === '2026-12-09' && Math.round(j.hyBp) === 365) {
      ok(j.basis === 'widen20' && Math.round(j.hy20) === 35 && j.levelRecord?.pct >= 90, 'v61.02 the published 12/9 observation reads 중립 on the 20-session change with the level at its record top', JSON.stringify({ basis: j.basis, hy20: j.hy20, pct: j.levelRecord?.pct }));
      agree(j, creditReading(j), 'published 12/9');
    }
  }
}
