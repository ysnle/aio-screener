// GitHub Actions produces the universe mirror from the shared registry.
// --check only compares the artifact and never writes it.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLASSIC_TABLE_FILES, readScreenerDb, readScreenerDbMeta } from './lib/classic-registries.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dir, '..');
const OUT = resolve(ROOT, 'public-data/screener-universe.json');

async function build() {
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
  // The last V1 edition was produced before the registry moved. Preserve its
  // provenance only when the entire reconstructed edition matches exactly.
  // A changed row, order or metadata starts a new edition with the current path.
  const edition = { meta, universe, generatedFrom: 'js/aio-data.js:SCREENER_DB', generatedBy: 'scripts/sync-screener-universe.mjs' };
  const lastV1Digest = 'cfa2a10071ecb476355a40a9b1fb05d3ae1a5f01bd1b3bdf36899aafc0c6be60';
  if (createHash('sha256').update(JSON.stringify(edition, null, 1) + '\n').digest('hex') !== lastV1Digest) {
    edition.generatedFrom = CLASSIC_TABLE_FILES.SCREENER_DB + ':SCREENER_DB';
  }
  return edition;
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
    console.error(`[sync-screener-universe] ❌ drift 감지 — public-data/screener-universe.json이 ${CLASSIC_TABLE_FILES.SCREENER_DB}의 SCREENER_DB와 어긋남.`);
    console.error(`  GitHub Actions에서 scripts/sync-screener-universe.mjs로 갱신하세요.`);
    process.exit(1);
  }

  await writeFile(OUT, freshText, 'utf8');
  console.log(`[sync-screener-universe] ${fresh.universe.length}건 동기화 완료 → public-data/screener-universe.json`);
}

main().catch(e => { console.error('[sync-screener-universe] 실패:', e && e.message || e); process.exit(1); });
