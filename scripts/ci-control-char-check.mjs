// scripts/ci-control-char-check.mjs — WO-0 (CODEX-COMPREHENSIVE-DIAGNOSIS-2026-07-10.md, P0)
//
// 왜: data-watchdog.yml에 U+0080 C1 제어문자 5개가 mojibake로 유입돼 PyYAML이
// "unacceptable character #x0080"로 파싱 자체를 거부했고, GitHub Data Watchdog 워크플로가
// job 생성 전에 즉시 실패했다(run 29059996134). 이 클래스의 재발을 막는 게이트가 전혀 없었다.
//
// 1) .github/workflows/*.yml: 제어문자 0건 + js-yaml 구조 파싱 PASS를 하드 게이트(예외 없음) —
//    워크플로 파일은 작고 사람이 자주 편집하지 않으므로 즉시 완전히 깨끗해야 한다.
// 2) 저장소 전체(문서/코드, public-data 생성물 제외): 같은 세션에서 발견한 대규모 기존 손상
//    (CHANGELOG.md, BUG-POSTMORTEM.md 등)은 git 히스토리 대조로 가능한 만큼 즉시 복구했지만
//    (P659 참조), 히스토리에 깨끗한 선행 버전이 없는("애초에 손상된 채로 추가된") 잔여분은
//    문자 단위 무결성 없이는 안전하게 재구성할 수 없다 — baseline으로 기록해 회귀만 차단한다.
//    baseline보다 늘어나면 실패(새 손상 유입 차단), 줄어들면 baseline을 갱신해 개선을 인정한다.

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { loadAll } from 'js-yaml';
import { countControlChars } from './lib/control-chars.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const BASELINE_PATH = '_context/control-char-baseline.json';

const errors = [];
const warnings = [];

// C0 (tab/lf/cr 제외) + C1 제어문자 범위 — mojibake의 실제 시그니처(U+0080 등)를 잡는다.
// 규칙은 scripts/lib/control-chars.mjs 하나다 (agent-hook post-edit 경고가 같은 규칙을 쓴다).

// ── 1) 워크플로 YAML: 하드 게이트 (baseline 없음, 0건 필수) ─────────────────────
const workflowFiles = readdirSync(join(root, '.github', 'workflows'))
  .filter((name) => name.endsWith('.yml') || name.endsWith('.yaml'))
  .map((name) => `.github/workflows/${name}`)
  .sort();

for (const wf of workflowFiles) {
  const text = read(wf);
  const n = countControlChars(text);
  if (n > 0) errors.push(`${wf}: 제어문자 ${n}건 발견 (workflow YAML은 0건 필수)`);
  try {
    // Validate literal Node entry points as well as YAML syntax, including block scripts.
    for (const doc of loadAll(text)) {
      for (const job of Object.values(doc?.jobs ?? {})) {
        for (const step of job.steps ?? []) {
          for (const line of (step.run ?? '').split('\n')) {
            if (line.trimStart().startsWith('#')) continue;
            for (const [, script] of line.matchAll(/\bnode\s+(?:\.\/)?(scripts\/[\w./-]+\.mjs)\b/g)) {
              if (!existsSync(join(root, script))) errors.push(wf + ': missing Node entry point ' + script);
            }
          }
        }
      }
    }
  } catch (e) {
    errors.push(`${wf}: YAML 파싱 실패 — ${e.message.split('\n')[0]}`);
  }
}
if (workflowFiles.length === 0) errors.push('워크플로 파일을 찾지 못함 — glob 경로 확인 필요');

// ── 2) 저장소 전체: baseline 대비 회귀만 차단 ────────────────────────────────
const allTracked = execSync('git ls-files --cached --others --exclude-standard', { cwd: root, encoding: 'utf8' }).split('\n').map((s) => s.trim());
const scanTargets = allTracked.filter(
  (f) =>
    /\.(md|yml|yaml|js|mjs|json|html)$/.test(f) &&
    !f.startsWith('public-data/') && // 30분마다 자동 갱신되는 생성물 — 사람이 편집하지 않고 stale corruption이 누적되지 않음
    !f.startsWith('node_modules/')
);

const currentCounts = {};
for (const f of scanTargets) {
  let text;
  try {
    text = read(f);
  } catch (e) {
    continue; // 바이너리 등 read 실패는 스캔 대상 아님
  }
  const n = countControlChars(text);
  if (n > 0) currentCounts[f] = n;
}

let baseline = {};
if (existsSync(join(root, BASELINE_PATH))) {
  try {
    baseline = JSON.parse(read(BASELINE_PATH)).counts || {};
  } catch (e) {
    errors.push(`${BASELINE_PATH} 파싱 실패: ${e.message}`);
  }
} else {
  errors.push(`${BASELINE_PATH} 없음 — node scripts/ci-control-char-check.mjs --write-baseline 로 최초 생성 필요`);
}

for (const [f, n] of Object.entries(currentCounts)) {
  const base = baseline[f] || 0;
  if (n > base) {
    errors.push(`${f}: 제어문자 ${n}건 (baseline ${base}건보다 증가 — 새 mojibake 유입 의심)`);
  } else if (n < base) {
    warnings.push(`${f}: 제어문자 ${n}건 (baseline ${base}건보다 감소 — baseline 갱신 권장: --write-baseline)`);
  }
}
for (const f of Object.keys(baseline)) {
  if (!(f in currentCounts) && baseline[f] > 0) {
    warnings.push(`${f}: baseline엔 ${baseline[f]}건 있었으나 현재 0건(완전 해소) — baseline 갱신 권장`);
  }
}

// ── --write-baseline: 현재 상태를 새 baseline으로 기록 (감소/해소 인정용, CI에서는 사용 안 함) ──
if (process.argv.includes('--write-baseline')) {
  writeFileSync(
    join(root, BASELINE_PATH),
    JSON.stringify(
      {
        note:
          'WO-0/P659: control character (mojibake) baseline. 새 파일에 제어문자가 생기거나 기존 건수가 늘면 ' +
          'ci-control-char-check.mjs가 실패한다. 이 파일에 없는 잔여분은 git 히스토리에 깨끗한 선행 버전이 없어 ' +
          '(애초에 손상된 채로 커밋됨) 문자 단위 재구성이 불가능하다고 판단한 항목이다.',
        updated: new Date().toISOString().slice(0, 10),
        counts: currentCounts,
      },
      null,
      2
    ) + '\n'
  );
  console.log(`baseline 기록 완료: ${Object.keys(currentCounts).length}개 파일, 총 ${Object.values(currentCounts).reduce((a, b) => a + b, 0)}건`);
  process.exit(0);
}

// ── 3) P1500: no emoji or pictographs in product code ─────────────────────
// The shell, legacy modules and native ESM render no emoji. Arrows ↔ ↗ ↙ ▶ ◀ and the UI glyphs ★ ☆ ☰
// (watchlist star, menu icon) are typography, not emoji. Lines that remove pictographs from external text
// keep their character classes. The glyphs are listed explicitly because \p{Extended_Pictographic} is
// Unicode-data dependent: Node 20.20.2 (Unicode 17) does not match ★ U+2605 or ☰ U+2630, Node 22.22.0
// (Unicode 16) does, which made this preflight gate fail on one runtime and pass on the other.
{
  const PICTOGRAPH = /\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]/u;
  const ALLOWED = /[↔↗↙▶◀★☆☰]/gu;
  const FILTER_LINE = /_AIO_PICTOGRAPH_RE|replace\(\/\[\\u\{1F300\}|if \(\/\^\(받\\\)|if \(\/\^\[📍|PICTOGRAPH|redCount = \(txt\.match/;
  const productFiles = [];
  for (const dir of ['src']) {
    if (!existsSync(join(root, dir))) continue;
    (function walk(rel) {
      for (const entry of readdirSync(join(root, rel), { withFileTypes: true })) {
        const next = `${rel}/${entry.name}`;
        if (entry.isDirectory()) walk(next);
        else if (/\.(m?js)$/.test(entry.name)) productFiles.push(next);
      }
    })(dir);
  }
  const hits = [];
  for (const file of productFiles) {
    read(file).split('\n').forEach((line, index) => {
      if (/\[DEBUG-[0-9a-f]{4}\]/i.test(line)) errors.push(file + ':' + (index + 1) + ' temporary diagnostic tag in product code');
      if (FILTER_LINE.test(line)) return;
      if (PICTOGRAPH.test(line.replace(ALLOWED, ''))) hits.push(`${file}:${index + 1}`);
    });
  }
  if (hits.length) errors.push(`P1500 emoji/pictograph in product code (${hits.length}): ${hits.slice(0, 12).join(', ')}`);

  // Trading instructions, certainty claims and unsourced probabilities that were rewritten as observation
  // conditions must not come back. Exact phrases only (the audit found them in live legacy text), so educational
  // descriptions of a method elsewhere never trip this.
  const INSTRUCTION_PHRASES = [
    ['매수 기회', /매수 기회/], ['강력한 매수', /강력한 매수/], ['최적 매수', /최적 매수/], ['비중 확대 구간', /비중 확대 구간/],
    ['현금비중 확대 필수', /현금\s*비중 확대 필수/], ['진입 타이밍 질문', /진입 타이밍 어때/], ['시나리오 확률 요청', /확률 매겨/],
    ['무출처 지속 확률', /지속 상승 70%/], ['무출처 초과수익', /역사적 \+?[0-9.]+% 초과수익/], ['베팅 질문', /어디에 베팅해야/],
    ['테스트 매수', /소량 테스트 매수/], ['분할 진입 검토', /분할 진입 검토/], ['신규 매수 중단', /신규 매수 중단/],
    ['현재 행동 지시', /현재 행동:/], ['추격 매수 자제 권고', /추격 ?매수는 자제/], ['비중 축소 검토 라벨', /비중 축소 검토/],
    ['관망 우선 라벨', /관망 우선/], ['세력 단정', /물량 털기/], ['진짜 추세 단정', /가 진짜 추세/], ['파산 확률 단정', /파산 확률 최소화/],
    ['신호 사다리 라벨', /'(?:중립 · 관망|주의 · 축소|위험 · 방어)'/],
    // Action enums are internal; the reader sees load levels, and prompts state conditions instead of a verdict.
    ['매수 우호 라벨', /매수 우호/], ['포지션 사이즈 지시 표시', /포지션 사이즈: |포지션 사이즈 축소 권장/], ['센티먼트 행동 라벨', /센티먼트 행동:/],
    ['진입 전략 요청', /진입 전략 알려줘/], ['행동 결론 강제', /행동 결론\(/], ['확실한 우위 단정', /확실한 우위/], ['비중 제한 권장', /비중 제한 권장/],
    ['최종 추천 강제', /최종 추천 시/], ['행동 코드 직접 표시', /_itbBadge\((?:item|result|sp|sellPressure|lock|blowoffTop)\.action/],
    // Letter grades, composite verdicts and per-line instructions retired from the technical and portfolio analysis.
    ['진입 등급 카드', /진입 등급/], ['기관급 판정 라벨', /기관급 (?:후보|미너비니)/], ['등급 진입 문구', /등급\s*진입\s*(?:기회|품질)/], ['손절 검토 대상 목록', /손절 검토 대상/],
    ['현금비중 권고', /현금비중\s*30%\+?\s*권장/], ['매도 계획 준비 문구', /매도 계획 준비/], ['이익실현 재배치 지시', /승자 일부 이익실현/], ['해자 등급 판정', /verdict\s*=\s*score\s*>=\s*7\s*\?/], ['생태계 점수 판정', /Strong Platform\/Ecosystem|ecosystemScore\s*[:=]/],
    ['리스크 등급 n/5', /등급\s*'\s*\+\s*riskGrade/], ['엔진 점수 직접 표시', /instEngine\.(?:score|verdict)/],
    // The score's own long-run validation shows no positive relation to forward returns, so its bands name the stress signals
    // observed, not a favourable environment; the band explanations no longer tell the reader to trim, hold cash or stay out.
    ['환경 우호 라벨', /환경 우호/], ['환경 양호 밴드 라벨', /(?:>=\s*60\s*\?\s*|● )'?환경 양호|환경 양호 —/], ['신규 진입 자제 문구', /신규 진입 자제/], ['리스크 자산 비중 축소 문구', /리스크 자산 비중 축소/],
    ['공격적 포지셔닝 문구', /공격적 포지셔닝/], ['동반 상승 기대 문구', /동반 상승 기대/],
    ['P1557 포지션 비율 직접 표시', /대응: 포지션|% 포지션 —|plan\.position\.sizePct|position\.sizePct/],
    ['P1551 패턴·KR 서술 지시 문구', /기존 전략을 유지하세요|빠른 진입 준비|방어적 포지션 유지|방어적 포지션 우선|패닉 매도 진행 중|트레이딩 스코어 <b|현금비중 50% 이상|방산·필수소비재 방어 전략|성장 테마에 유리한 환경|하락 압력 극대화|가장 우호적인 국면|채권 강한 매수|매수 검토|현금 비중 50%/],
    ['P1546 영어 매매 지시 문구', /Trim the trading lot|Exit the tactical lot|Reduce roughly half|Raise stops and let|keep normal position sizing/],
    ['P1546 기술 브리프 점수 표기', /_itbNum\((?:sellPressure|sp|lock|blowoffTop|result)\.(?:score|heatScore), 0\) \+ '\/100/],
    ['P1546 전술 프레임 지시 문구', /성급한 진입 금지|지지\/리클레임 미확정 구간에서는 숏 금지|무효화 라인을 먼저 둔다|먼저 구분한 뒤 실행한다|분리해 태깅한다/]
  ];
  const instructionHits = [];
  for (const file of productFiles) {
    // js/aio-tests.js holds negative assertions that must name the forbidden phrases (e.g. noPrescriptiveAction).
    if (file === 'js/aio-tests.js') continue;
    read(file).split('\n').forEach((line, index) => {
      for (const [name, pattern] of INSTRUCTION_PHRASES) if (pattern.test(line)) instructionHits.push(`${file}:${index + 1} (${name})`);
    });
  }
  if (instructionHits.length) errors.push(`P1523 trading-instruction phrase in product code (${instructionHits.length}): ${instructionHits.slice(0, 12).join(', ')}`);
}

if (errors.length) {
  console.error('Control character check failed:');
  errors.forEach((e) => console.error(' - ' + e));
  if (warnings.length) {
    console.error('Warnings:');
    warnings.forEach((w) => console.error(' - ' + w));
  }
  process.exit(1);
}

console.log(
  `Control character check OK: ${workflowFiles.length} workflow YAML(s) clean+parseable, ` +
    `${Object.keys(currentCounts).length} file(s) with baseline-tracked pre-existing control chars, 0 regressions.`
);
if (warnings.length) warnings.forEach((w) => console.warn('WARN: ' + w));
