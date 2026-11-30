// scripts/ci-published-artifacts-check.mjs
//
// The published Telegram digest and screener carry what the pages read: every produced digest topic is routed to at
// least one page (_TG_PAGE_TAGS in js/aio-data.js), the digest count matches its observed lineage, the screener rows
// carry VCP scores and stages, and the user-research digest is labelled REFERENCE. Data only: it runs in data runs.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { expandScreenerArtifact } from '../src/data/screener-extended.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const exists = (path) => existsSync(join(root, path));
const errors = [];
const check = (label, condition, detail = '') => { if (!condition) errors.push(label + (detail ? ': ' + detail : '')); };

// The page → Telegram topic routing table, evaluated as the page defines it.
const dataSource = read('js/aio-data.js');
const tagsAt = dataSource.indexOf('var _TG_PAGE_TAGS = {');
const pageTags = tagsAt < 0 ? {} : runInNewContext(`(${dataSource.slice(tagsAt + 'var _TG_PAGE_TAGS = '.length, dataSource.indexOf('\n};', tagsAt) + 2)})`);
const consumedTags = new Set(Object.values(pageTags).flat());
check('the page Telegram topic routing table is readable', consumedTags.size > 0);

if (exists('public-data/telegram-digest.json')) {
  try {
    const digest = JSON.parse(read('public-data/telegram-digest.json'));
    const produced = Object.entries(digest.topicCounts || {}).filter(([, count]) => Number(count) > 0).map(([topic]) => topic);
    const missing = produced.filter((topic) => topic !== 'media-only' && !consumedTags.has(topic));
    check('produced Telegram digest topics are consumed by at least one page', missing.length === 0, missing.join(', '));
    // The lineage rows live in telegram-observed.json once the producer has split them out. That file is producer state
    // carried in the Actions cache, not on main; it is checked where it exists, and a checkout without it checks the name.
    const lineage = Array.isArray(digest.observedItems) ? digest.observedItems : (exists('public-data/telegram-observed.json') ? JSON.parse(read('public-data/telegram-observed.json')).observedItems : null);
    if (!Array.isArray(digest.observedItems)) check('v60.39 P1683 a digest without lineage rows names its lineage artifact', digest.observedLineageArtifact === 'public-data/telegram-observed.json' && (lineage === null || Array.isArray(lineage)));
    if (Array.isArray(lineage)) {
      check('public Telegram digest count matches observed whole-window lineage', digest.count === lineage.length, `count=${digest.count}, observed=${lineage.length}`);
      check('public Telegram digest reports capped-payload coverage funnel', digest.coverage && digest.coverage.observedCount === digest.count && Number.isFinite(digest.coverage.selectedRawCoveragePct));
    }
  } catch (error) {
    check('public Telegram digest topic inventory parses for routing coverage', false, error.message);
  }
}

try {
  const rows = Object.values(expandScreenerArtifact(JSON.parse(read('public-data/screener.json'))).data || {});
  const vcpRows = rows.filter((row) => row && typeof row.vcpScore === 'number');
  check('public screener artifact includes VCP scores', rows.length > 0 && vcpRows.length >= Math.min(50, rows.length), `found ${vcpRows.length}/${rows.length} row(s) with numeric vcpScore`);
  check('public screener artifact includes VCP stage labels', rows.some((row) => row && row.vcpStage), 'expected at least one vcpStage label in public-data/screener.json');
} catch (error) {
  check('public screener artifact includes VCP scores', false, error.message);
}

if (exists('public-data/user-research-digest.json')) {
  check('user research digest declares REFERENCE sourceKind', JSON.parse(read('public-data/user-research-digest.json')).sourceKind === 'REFERENCE');
}

if (errors.length) {
  console.error('Published artifacts check failed:');
  errors.forEach((e) => console.error(' - ' + e));
  process.exit(1);
}
console.log(`Published artifacts OK: ${consumedTags.size} routed Telegram topics, screener VCP fields present.`);
