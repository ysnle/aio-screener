// 매크로 and 금리와 환율 faces: credit spreads in plain names and %p, the 자산군 head's day event, the chain's short
// quote for its neighbours, the release cards' band reading, the quadrant's so-what clause and the yen clause.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };

  // Credit spreads on a face: one plain name in %p; bp stays in raw tables.
  const { faceCreditTerms, faceUnits } = await load('src/domain/content/face-terms.js');
  const credit = faceUnits(faceCreditTerms('하이일드 351bp (20거래일 -12bp)'));
  ok(credit === '하이일드 국채 대비 추가 금리 3.51%p (20거래일 -0.12%p)', `v60.86 the high-yield spread reads as 국채 대비 추가 금리 in %p (${credit})`);
  ok(!/스프레드/.test(faceCreditTerms('하이일드 스프레드가 넓어졌습니다')), 'v60.86 a bare 하이일드 스프레드 takes the plain name');

  // 자산군 head: the asset row whose close moved most against its usual day leads; a quiet day adds nothing.
  const { assetsDayLine, fxMeaning, faceGauge, assetsWatch } = await load('src/ui/components/macro-board.js');
  ok(/는지$/.test(assetsWatch('rsp', 'btc')) && /는지$/.test(assetsWatch('tlt', 'btc')) && assetsWatch('dxy', 'btc') === '', 'v60.86 the 자산군 head names what to watch next from the same pair; no kind, no line');
  const { ratesWatchLine } = await load('src/ui/components/rate-hub.js');
  const { marketInterpretation } = await load('src/data/selectors/interpretation.js');
  const pathsFor = (jobsDate) => marketInterpretation({
    AIO_MACRO_OFFICIAL_SCHEDULES: { 'us-cpi': ['2027-01-13'], 'us-pce': ['2026-12-23'], 'us-nfp': [jobsDate] }
  }, { nowMs: Date.parse('2026-12-01T00:00:00Z') }).crossroads.rateHub.pathsDown.map((path) => ({ ...path, ok: false }));
  const acrossYear = pathsFor('2027-01-08');
  const inflation = acrossYear.find((row) => row.id === 'disinflation');
  ok(inflation.next.indexOf('PCE') >= 0 && inflation.next.indexOf('PCE') < inflation.next.indexOf('CPI') && ratesWatchLine(acrossYear).includes('PCE'), 'December release must precede January across and within paths');
  const watchLine = ratesWatchLine(pathsFor('2026-12-04'));
  ok(/^다음 갈림길: 12\/4\(금\) 22:30 KST 고용보고서 — 고용이 식으면/.test(watchLine), `v60.86 the 금리 view's next check is the earliest release of a condition not yet moving (${watchLine})`);
  ok(ratesWatchLine(acrossYear.map((path) => ({ ...path, ok: true }))) === '', 'v60.86 every condition moving → no next-check line');
  const { WATCH_LINE } = await load('src/ui/components/krw-read.js');
  ok(['quiet', 'dollar', 'korea+', 'korea-', 'offset-', 'offset+', 'both'].every((key) => /는지$/.test(WATCH_LINE[key] || '')), 'v60.86 every won split carries its next question');
  // The credit gauge beside a %p headline draws its ticks in %p too.
  const gauge = faceGauge({ label: '하이일드 스프레드', value: 351, min: 200, max: 700, unit: 'bp', digits: 0, bands: [{ from: 200, to: 350, tone: 'neutral' }], markers: [{ at: 350, label: '350' }, { at: 25, label: '+25 급확대' }] });
  ok(gauge.unit === '%p' && gauge.value === 3.51 && gauge.markers[0].label === '3.5%p' && gauge.markers[1].label === '+0.25%p 급확대' && gauge.bands[0].to === 3.5 && !/스프레드/.test(gauge.label),
    `v60.86 a bp gauge on the face reads in %p (${JSON.stringify(gauge && { label: gauge.label, markers: gauge.markers })})`);
  const day = { facts: [
    { kind: 'price', asset: 'gold', label: '금', date: '2026-12-03', change: -2.4, z: 2.1 },
    { kind: 'price', asset: 'tlt', label: '미 장기채', date: '2026-12-03', change: 0.3, z: 0.4 },
    { kind: 'price', asset: 'wti', label: '유가', date: '2026-12-03', change: 3.1, z: 1.7 }
  ] };
  const dayLine = assetsDayLine(day, '2026-12-03', Date.parse('2026-12-04T00:00:00Z'));
  ok(/^금이 12\/3 하루 -2\.4%로, 평소 하루 변동의 2\.1배입니다\.$/.test(dayLine), `v60.86 the 자산군 head opens with the day's most unusual asset close (${dayLine})`);
  const quiet = assetsDayLine({ facts: day.facts.map((fact) => ({ ...fact, z: 0.5 })) }, '2026-12-03');
  ok(quiet === '', `v60.86 a day with no unusual asset close adds no head sentence (${quiet})`);

  // The yen clause on the FX card: only on a move of the line's size.
  ok(/한국 수출주/.test(fxMeaning({ id: 'usdjpy', change20: 2.1 }) || ''), 'v60.86 a weak yen says what it means for Korean exporters');
  ok(fxMeaning({ id: 'usdjpy', change20: 0.3 }) === null && fxMeaning({ id: 'eurusd', change20: 3 }) === null, 'v60.86 no yen clause on a small move or another pair');

  // The chain's quote for the 자산군 relation row (one owner; the neighbour quotes at most 20 characters).
  const { buildMacroChain } = await load('src/domain/macro/macro-chain.js');
  const base = { dgs2: 4.1, fedTargetLower: 3.75, fedTargetUpper: 4.0 };
  const up = buildMacroChain({ macro: base, rateFx: { tnx20: 30 } });
  const down = buildMacroChain({ macro: base, rateFx: { tnx20: -30 } });
  ok(typeof up.cite === 'string' && up.cite.length > 0 && up.cite.length <= 20 && up.cite !== up.lead, `v60.86 the chain carries a short quote apart from its lead (${up.cite})`);
  ok(down.cite === '금리 하락, 할인율 부담 완화', `v60.86 falling rates quote the discount-rate relief (${down.cite})`);

  // Release cards: one reading from the band owner; no band, no line.
  const { releaseReading } = await load('src/ui/components/release-zone-bar.js');
  const zone = { measure: '근원 PCE 전월 대비', unit: '%', digits: 2, latest: { value: 0.29, label: '조금 높음', read: '목표보다 조금 높아 금리 경로는 그대로입니다' } };
  ok(releaseReading(zone) === "근원 PCE 전월 대비 +0.29%, '조금 높음' 구간 — 증시 영향: 목표보다 조금 높아 금리 경로는 그대로입니다.", `v60.86 a banded release reads its band on top (${releaseReading(zone)})`);
  ok(releaseReading({ measure: 'CPI', latest: null }) === '' && releaseReading(null) === '', 'v60.86 no band, no reading line');

  // The quadrant's so-what clause: level against target × growth direction; no growth direction, no clause.
  const { buildMacroRead } = await load('src/domain/macro/macro-read.js');
  const months = Array.from({ length: 30 }, (_, i) => `${2024 + Math.floor((i + 5) / 12)}-${String(((i + 5) % 12) + 1).padStart(2, '0')}-01`);
  const series = (fn, unit = 'percent') => ({ unit, observations: months.map((date, i) => [date, fn(i)]) });
  const mh = { schemaVersion: 'macro-history.v1', series: {
    corePce: series((i) => 100 * (1.003 ** i), 'index'), pce: series((i) => 100 * (1.003 ** i), 'index'),
    unemployment: series(() => 4.1), nfp: series((i) => 158000 + i * 200, 'thousands')
  } };
  const held = buildMacroRead({ macroHistory: mh, nowMs: Date.parse('2026-11-20T00:00:00Z') })?.regime;
  ok(held && held.growthDir == null && held.plain === '', `v60.86 no growth direction, no so-what clause (${JSON.stringify(held && { plain: held.plain, growth: held.growthDir })})`);
  // The shipped macro history: whichever quadrant it lands in, a known growth direction carries one clause.
  const { readFileSync } = await import('node:fs');
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const shipped = buildMacroRead({ macroHistory: JSON.parse(readFileSync(path.join(root, 'public-data/macro-history.json'), 'utf8')) })?.regime;
  ok(typeof shipped?.plain === 'string', 'v60.86 the macro regime carries a plain so-what field');
  if (shipped?.growthDir) ok(/금리|증시|이익/.test(shipped.plain), `v60.86 a known growth direction gives the head its so-what clause (${shipped.plain})`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  await run({ root, load: (rel) => import(pathToFileURL(path.join(root, rel)).href), fail: (msg) => { throw new Error(msg); } });
  console.log('unit-cases macro-faces: PASS');
}
