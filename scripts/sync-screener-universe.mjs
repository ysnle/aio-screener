// Phase 2 [B6] (FABLE-SYSTEM-DIAGNOSIS-2026-07-02.md §4): "유니버스 데이터 승격" — extracts the
// hand-curated SCREENER_DB array (js/aio-data.js) into a real JSON artifact
// (public-data/screener-universe.json) so scripts/fetch-data.mjs's getScreenerSymbols() can
// read it directly instead of regex-scraping js/aio-data.js's source text.
//
// SCREENER_DB와 SCREENER_DB_META는 scripts/lib/classic-registries.mjs가 읽는다: 선언을 찾아 짝 괄호까지
// 자르고(문자열·주석 건너뜀) 리터럴만 vm에서 평가하며, 선언이 없거나 비면 표 이름과 함께 실패한다.
//
// 사용법:
//   node scripts/sync-screener-universe.mjs         — 동기화 실행 + 파일 갱신
//   node scripts/sync-screener-universe.mjs --check — 갱신 없이 drift만 검사 (CI용, exit 1 시 drift)
//
// SSOT는 여전히 js/aio-data.js의 SCREENER_DB (/data-refresh 스킬이 편집하는 대상) — 이 JSON은
// 그로부터 생성되는 미러다. 클라이언트 부팅 시 비동기 로드로 전환(Fable 원안의 "클라는 부팅 시
// 로드")은 SCREENER_DB가 144개 참조 지점(src/ui/chat/panel.js·aio-core.js·aio-data.js·aio-tests.js·
// aio-ui.js·index.html)에서 쓰이고 이를 안전하게 감싸는 기존 비동기 부팅 게이트가 없어 —
// Fable이 Phase 3 [A2](defer 전환 + 참조 시점 전수 감사)로 이미 분리해둔 것과 동일한 작업량이라
// 이번 Phase 2 세션에서는 하지 않는다(BUG-POSTMORTEM P590 참조).

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readScreenerDb, readScreenerDbMeta } from './lib/classic-registries.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dir, '..');
const OUT = resolve(ROOT, 'public-data/screener-universe.json');

async function build() {
  // The source literals come from the shared classic-table reader (scripts/lib/classic-registries.mjs).
  const meta = readScreenerDbMeta({ rootDir: ROOT });
  const universe = readScreenerDb({ rootDir: ROOT });
  if (!Array.isArray(universe) || universe.length < 100) {
    throw new Error(`universe 배열이 비정상적으로 작음: ${Array.isArray(universe) ? universe.length : typeof universe}건 (최소 100건 기대)`);
  }
  const bad = universe.filter(r => !r || typeof r.sym !== 'string' || !r.sym);
  if (bad.length) throw new Error(`sym 필드 없는 레코드 ${bad.length}건`);
  const uniqueSymbols = new Set(universe.map((row) => row.sym)).size;
  meta.recordCount = universe.length;
  meta.uniqueSymbols = uniqueSymbols;
  meta.duplicateSymbols = Math.max(0, universe.length - uniqueSymbols);
  // The mirror holds only what the source holds. Whether the universe is past its review window depends on the day it
  // is read, so readers derive it from lastBulkUpdate and staleAfterDays; a value written here made the checked-in
  // file differ from a rebuild on day 31 with no change to the source.
  delete meta.currentness;
  return { meta, universe, generatedFrom: 'js/aio-data.js:SCREENER_DB', generatedBy: 'scripts/sync-screener-universe.mjs' };
}

async function main() {
  const checkOnly = process.argv.includes('--check');
  const fresh = await build();
  const freshText = JSON.stringify(fresh, null, 1) + '\n';

  if (checkOnly) {
    let existingText = null;
    try { existingText = await readFile(OUT, 'utf8'); } catch (_) {}
    if (existingText === freshText) {
      console.log(`[sync-screener-universe] OK — ${fresh.universe.length}건, drift 없음.`);
      return;
    }
    console.error(`[sync-screener-universe] ❌ drift 감지 — public-data/screener-universe.json이 js/aio-data.js의 SCREENER_DB와 어긋남.`);
    console.error(`  고치려면: node scripts/sync-screener-universe.mjs`);
    process.exit(1);
  }

  await writeFile(OUT, freshText, 'utf8');
  console.log(`[sync-screener-universe] ${fresh.universe.length}건 동기화 완료 → public-data/screener-universe.json`);
}

main().catch(e => { console.error('[sync-screener-universe] 실패:', e && e.message || e); process.exit(1); });
