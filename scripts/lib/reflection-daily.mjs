// The owner's daily report of scripts/ci-reflection-sweep-check.mjs (--daily <out.md>): "is the market reflected?" in
// plain, countable Korean. No emoji. Facts only: data day per market, each artifact's as-of and lag against its expected
// cadence, the invariant table with the change against the ratchet and the previous run, new violations with examples,
// the capability matrix counts, the uncovered block count.
import { writeFileSync } from 'node:fs';

const DAY = 86400000;
const pad = (v) => String(v ?? '-');
const signed = (n) => (n > 0 ? `+${n}` : String(n));

function asOfOf(name, value) {
  if (!value || typeof value !== 'object') return null;
  return value.generatedAt || value.asOf || value.meta?.generatedAt || value.updatedAt || null;
}

export function writeDailyReport(file, { dataDay, nowIso, A, coverage, byInv, ruleCounts, baseline, lastRun, pages, uncovered, capability, absence, replay, freshness, invariants }) {
  const now = Date.parse(nowIso);
  const lines = [];
  const add = (...l) => lines.push(...l);
  add(`# 시장 반영 점검 ${nowIso.slice(0, 10)}`, '', `점검 시각 ${nowIso.slice(0, 16).replace('T', ' ')} UTC. 기준 데이터일 ${dataDay}.`, '');

  add('## 시장별 데이터일', '');
  const byMarket = A.screener?.factorSessionDateByMarket || {};
  const lastHistory = A.history?.at?.(-1)?.date || null;
  add('| 시장 | 스크리너 세션 | 지수 기록 마지막 날 |', '|---|---|---|');
  add(`| 미국 | ${pad(String(byMarket.US || '').slice(0, 10))} | ${pad(String(lastHistory || '').slice(0, 10))} |`);
  add(`| 한국 | ${pad(String(byMarket.KR || '').slice(0, 10))} | ${pad(String(lastHistory || '').slice(0, 10))} |`, '');

  add('## 자료별 기준 시각과 지연', '');
  add('| 자료 | 기준 시각 | 경과(시간) | 기대 주기(시간) | 상태 |', '|---|---|---|---|---|');
  const artifacts = [['screener.json', A.screener], ['data.json', A.data], ['earnings-calendar.json', A.calendar], ['consensus-estimates.json', A.consensus], ['event-briefs.json', A.briefs], ['sec-fundamentals-summary.json', A.secSummary], ['sec-fiscal-history.json', A.fiscal], ['market-snapshot.json', A.marketSnapshot], ['kr-index-weights.json', A.krWeights]];
  for (const [name, value] of artifacts) {
    const at = asOfOf(name, value);
    const ms = Date.parse(at || '');
    const ageH = Number.isFinite(ms) ? Math.round((now - ms) / 3600000) : null;
    const cadence = freshness[name]?.staleAfterMinutes ? Math.round(freshness[name].staleAfterMinutes / 60) : null;
    const state = ageH == null ? '기준 시각 없음' : cadence == null ? '주기 미등록' : ageH > cadence ? '지연' : '정상';
    add(`| ${name} | ${at ? String(at).slice(0, 16).replace('T', ' ') : '-'} | ${pad(ageH)} | ${pad(cadence)} | ${state} |`);
  }
  add('');
  const late = coverage.rows.filter((c) => c.olderThanCadence > 0);
  add(`종목별 자료 중 기대 주기보다 오래된 행: ${late.length ? late.map((c) => `${c.artifact} ${c.olderThanCadence}개`).join(', ') : '없음'}.`, '');

  add('## 불변식 점검', '');
  add('| 항목 | 점검 칸 | 위반 | 기준선 대비 | 직전 실행 대비 | 뜻 |', '|---|---|---|---|---|---|');
  const base = baseline?.max || {};
  const prev = lastRun?.ruleCounts || {};
  for (const b of byInv) {
    const ids = Object.keys(ruleCounts).filter((id) => id.startsWith(`${b.inv}:`));
    const baseSum = ids.reduce((s, id) => s + (base[id] ?? 0), 0);
    const prevSum = lastRun ? ids.reduce((s, id) => s + (prev[id] ?? 0), 0) : null;
    add(`| ${b.inv} | ${b.cells} | ${b.violations} | ${b.inv === 'S' ? '-' : signed(b.violations - baseSum)} | ${prevSum == null ? '첫 실행' : signed(b.violations - prevSum)} | ${invariants[b.inv]} |`);
  }
  add('');
  const fresh = Object.entries(ruleCounts).filter(([id, v]) => v.violations > (lastRun ? prev[id] ?? 0 : base[id] ?? 0)).sort((a, b) => b[1].violations - a[1].violations);
  add(`## ${lastRun ? '직전 실행 뒤' : '기준선 대비'} 새로 생긴 위반 (${fresh.length}개 규칙)`, '');
  if (!fresh.length) add('없음.');
  for (const [id, v] of fresh.slice(0, 12)) {
    add(`- ${id}: ${v.violations}건 (${lastRun ? `직전 ${prev[id] ?? 0}` : `기준선 ${base[id] ?? 0}`})`);
    for (const e of v.examples || []) add(`  - 예: ${JSON.stringify(e).slice(0, 220)}`);
  }
  add('');

  add('## 화면별 한 페이지 한 기준 (렌더 블록)', '');
  add('| 화면 | 블록 | 읽음 | 비교된 블록 | 읽지 못함 | 비교 쌍 | 일치 | 날짜 다름 | 판정 보류 | 불일치 |', '|---|---|---|---|---|---|---|---|---|---|');
  for (const [route, s] of Object.entries(pages)) add(`| ${route} | ${s.blocks} | ${s.read} | ${s.paired} | ${s.uncovered} | ${s.pairs} | ${s.agree} | ${s.datedApart} | ${s.unresolved} | ${s.violations} |`);
  add('', `읽지 못한 블록 합계 ${uncovered}개 (목록: scripts/reflection-sweep-uncovered.json).`, '');

  add('## 종목별 자료 보유 (전체 종목)', '');
  const caps = Object.keys(capability.capabilities);
  add(`| 구분 | 종목 수 | ${caps.join(' | ')} |`, `|---|---|${caps.map(() => '---').join('|')}|`);
  for (const [segment, s] of Object.entries(capability.bySegment).sort((a, b) => b[1].symbols - a[1].symbols)) add(`| ${segment} | ${s.symbols} | ${caps.map((id) => s[id]).join(' | ')} |`);
  add('', `스크리너 행 말고는 자료가 없는 종목: ${capability.nothing.length}개.`, '');
  const verdicts = {};
  for (const a of absence) { verdicts[a.verdict] = (verdicts[a.verdict] || 0) + 1; }
  add(`자료가 없는 항목을 종목 화면이 말하는 방식(표본 종목): 없음이라고 밝힘 ${verdicts.truthful || 0}, 빈칸 ${verdicts.silent || 0}, 다른 값 ${verdicts.wrong || 0}, 다른 내용 ${verdicts.present || 0}.`, '');

  if (replay) {
    add('## 과거 데이터 재생', '');
    add(`데이터 커밋 ${replay.commits}개(${replay.span?.from?.slice(0, 10)} ~ ${replay.span?.to?.slice(0, 10)}) 중 ${replay.runs.length}개, 장 상태 ${replay.phases.length}종.`, '');
    add('| 커밋 | 시각(UTC) | 장 상태 | 위반 합계 | 많은 항목 |', '|---|---|---|---|---|');
    for (const r of replay.runs) add(`| ${r.sha} | ${r.iso.slice(0, 16)} | ${r.phase} | ${r.byInv ? Object.entries(r.byInv).filter(([inv]) => inv !== 'S').reduce((s, [, n]) => s + n, 0) : '실패'} | ${r.top.join('; ')} |`);
    add('');
  }
  writeFileSync(file, `${lines.join('\n')}\n`);
}
