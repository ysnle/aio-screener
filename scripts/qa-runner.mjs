#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { freemem } from 'node:os';
import { createHash } from 'node:crypto';
import { appendFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, unlinkSync, rmSync } from 'node:fs';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { StringDecoder } from 'node:string_decoder';
import { dirname, join, relative, resolve } from 'node:path';
import { atomicWriteJsonSync } from './lib/atomic-write.mjs';
import { fileURLToPath } from 'node:url';
import { validateBrowserEvidence, evidenceDigest } from './lib/browser-evidence.mjs';
import { failureCauseLines } from './lib/qa-failure-cause.mjs';
import { DATA_RUN_ENV, HELD_CHECKS_ENV, PROPERTY_RUN_ENV, WATCHDOG_PROFILE, failureBlocks, qaOrigin, runsInDataRun, runsInPropertyReport } from './lib/qa-live-data.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const manifestPath = process.env.AIO_QA_MANIFEST_PATH ? resolve(process.env.AIO_QA_MANIFEST_PATH) : join(root, 'architecture', 'qa-pipeline.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const cacheDir = process.env.AIO_QA_CACHE_DIR ? resolve(process.env.AIO_QA_CACHE_DIR) : join(root, '.cache', 'aio-qa');
const cachePath = join(cacheDir, 'success-cache.json');
const reportPath = join(cacheDir, 'last-run.json');
const sessionDir = join(cacheDir, 'sessions');
const runsDir = join(cacheDir, 'runs');
const failedBatchPath = join(cacheDir, 'failed-batch.json');
const KEEP_RUNS = 150;
/** Removes run reports (<runId>.json) and run directories (<runId>/) beyond the newest `keep`; run ids sort by time. */
export function pruneRuns(dir, { keep = KEEP_RUNS, protect = [] } = {}) {
  let names;
  try { names = readdirSync(dir); } catch { return 0; }
  const ids = [...new Set(names.filter((name) => /^\d.*-\d+-[a-z0-9]{6}(?:\.json)?$/.test(name)).map((name) => name.replace(/\.json$/, '')))].sort();
  const keepSet = new Set([...ids.slice(-keep), ...protect.filter(Boolean)]);
  let removed = 0;
  for (const id of ids) {
    if (keepSet.has(id)) continue;
    for (const target of [join(dir, `${id}.json`), join(dir, id)]) {
      try { rmSync(target, { recursive: true, force: true }); removed += 1; } catch { /* a locked file stays for the next run */ }
    }
  }
  return removed;
}
const verifiedTreePath = join(cacheDir, 'verified-tree.json');
mkdirSync(cacheDir, { recursive: true });
mkdirSync(sessionDir, { recursive: true });
mkdirSync(runsDir, { recursive: true });

// P1265/E2-C6 P0: every cache/report write goes through tmp+rename so a reader can
// never observe a half-written file and a concurrent writer cannot interleave JSON.
// The tmp+rename and the Windows rename retry are scripts/lib/atomic-write.mjs; a persistent failure is reported with
// its cause instead of being swallowed.
function writeJsonAtomic(path, value) {
  try { atomicWriteJsonSync(path, value); } catch (error) {
    console.error(`[qa] WARN atomic write failed for ${path}: ${error.code || ""} ${error.message}`);
    throw error;
  }
}

// P1265/E2-C6 P0: a corrupt cache is an explicit re-run with a named cause, never a
// silent empty fallback that hides what happened. `strict` callers fail instead.
function readJsonLogged(path, fallback, label, { strict = false } = {}) {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    if (strict) {
      console.error(`[qa] ${label} unreadable at ${path}: ${error.message} — fix or remove it; nothing is guessed from a damaged file`);
      process.exit(2);
    }
    console.error(`[qa] WARN ${label} unreadable at ${path}: ${error.message} — treating as empty; affected gates will re-run instead of trusting it`);
    return fallback;
  }
}

const argv = process.argv.slice(2);
const option = (name) => {
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] : null;
};
const has = (name) => argv.includes(name);
const requestedGroup = option('--group');
const profile = argv[0] && !argv[0].startsWith('-') ? argv[0] : (requestedGroup ? 'group' : 'affected');
const explicitFilesOption = option('--files');
// `--files a b` kept only `a` and dropped the rest without a word, so a task's QA ran on one file.
const strayFile = explicitFilesOption !== null ? argv[argv.indexOf('--files') + 2] : undefined;
if (strayFile !== undefined && !strayFile.startsWith('-')) {
  console.error(`[qa] --files takes one comma-separated list; "${strayFile}" was given as a separate argument. Use --files ${explicitFilesOption},${strayFile}`);
  process.exit(2);
}
const sinceRef = option('--since');
const sessionName = option('--session');
const noCache = has('--no-cache') || process.env.CI === 'true';
const listOnly = has('--list');
// --keep-going (local only): a FAIL in an earlier phase no longer SKIPs later phases, so one run shows every
// failure. CI ignores it (fail-fast phases stay the CI contract) and certification is unchanged: `full --no-cache`
// still writes verified-tree only when every gate PASSes, and `candidate` still requires that proof.
const keepGoing = has('--keep-going') && process.env.CI !== 'true';
if (has('--keep-going') && !keepGoing) console.log('[qa] NOTE --keep-going is ignored under CI=true');
const explain = has('--explain');
// A data run (producer pre-push, reduced-scope CI of a data-only commit) runs only gates declared inputClass "data",
// and each of them skips its `code` sections (scripts/lib/qa-live-data.mjs, gate-sections.mjs). The data-commit profile is
// only ever a producer's pre-push run.
// --properties (with data-commit or --group): the producer's property report — only the gates and sections declared
// `property` (code properties evaluated over the candidate data: as-of invariance, history depth, wall-clock bounds,
// scripts/lib/qa-live-data.mjs). The workflow step that runs it never blocks the data commit; it reports and escalates.
const propertyRun = has('--properties');
const dataRun = !propertyRun && (has('--data-run') || profile === 'data-commit');
// A ci.yml contract shard reports live-content gate failures instead of failing on them.
const origin = qaOrigin();
const positiveInteger = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 1 ? Math.floor(number) : fallback;
};
// 6 static + 3 browser jobs (each heavy gate now opening 3 pages) froze the owner's 16 GB laptop.
const maxStaticJobs = positiveInteger(option('--jobs') || process.env.AIO_QA_JOBS, 4);
// Browser gates own separate ports and processes. Timing measurements run alone;
// CI keeps one worker inside each existing matrix shard.
// Locally, one browser job when free memory is under 6 GB; heavy viewport gates already run their pages in parallel.
const localBrowserJobs = freemem() < 6 * 1024 ** 3 ? 1 : 2;
const maxBrowserJobs = Math.min(4, positiveInteger(option('--browser-jobs') || process.env.AIO_QA_BROWSER_JOBS, process.env.CI === 'true' ? 1 : localBrowserJobs));

const globRegexCache = new Map();
function globRegex(pattern) {
  const key = String(pattern);
  let compiled = globRegexCache.get(key);
  if (!compiled) {
    const escaped = key
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replaceAll('**', '\u0000')
      .replaceAll('*', '[^/]*')
      .replaceAll('?', '[^/]')
      .replaceAll('\u0000', '.*');
    compiled = new RegExp(`^${escaped}$`);
    globRegexCache.set(key, compiled);
  }
  return compiled;
}

const matches = (file, patterns = []) => patterns.some((pattern) => globRegex(pattern).test(file));

function gitOutput(args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  return result.status === 0 ? result.stdout : '';
}

// Git emits raw, repository-relative paths in NUL mode even when core.quotePath is enabled.
function gitPaths(command, ...args) {
  return gitOutput([command, '-z', ...args]).split('\0').filter(Boolean);
}

function changedFiles() {
  return [...new Set([
    ...gitPaths('diff', '--name-only', 'HEAD'),
    ...gitPaths('ls-files', '--others', '--exclude-standard')
  ])].sort();
}

function repositoryFiles() {
  return gitPaths('ls-files', '--cached', '--others', '--exclude-standard');
}

function readJson(path, fallback) {
  return readJsonLogged(path, fallback, path);
}

const allFiles = repositoryFiles();
const normalizeFile = (value) => String(value || '').trim().replaceAll('\\', '/').replace(/^\.\//, '');
const validateSelectedFiles = (files, label) => {
  const invalid = files.filter((file) => !file || file.startsWith('/') || /^[A-Za-z]:\//.test(file) || file.split('/').includes('..'));
  if (invalid.length) {
    console.error(`Invalid ${label} path(s): ${invalid.join(', ')}`);
    process.exit(2);
  }
  return [...new Set(files)].sort();
};
const fileDigests = new Map();
// Stat-keyed SHA-256 cache for local runs: avoids re-reading and re-hashing thousands of untouched files
// on every session-start and affected run. Strictly bypassed under CI, --no-cache, and candidate mode,
// and never trusts entries modified within the last 2 seconds (racy-mtime guard).
const statDigestCachePath = join(cacheDir, 'stat-digest-cache.json');
const useStatDigestCache = !noCache && profile !== 'candidate';
const statCacheCutoffMs = Date.now() - 2000;
const statDigestCache = useStatDigestCache ? readJsonLogged(statDigestCachePath, { schemaVersion: 'aio-qa-stat-digests.v1', files: {} }, 'stat digest cache') : null;
const statDigestFiles = statDigestCache?.schemaVersion === 'aio-qa-stat-digests.v1' && statDigestCache.files && typeof statDigestCache.files === 'object' ? statDigestCache.files : {};
let statDigestDirty = false;
function flushStatDigestCache() {
  if (!useStatDigestCache || !statDigestDirty) return;
  try {
    writeJsonAtomic(statDigestCachePath, { schemaVersion: 'aio-qa-stat-digests.v1', files: statDigestFiles });
    statDigestDirty = false;
  } catch { /* non-fatal: next run simply hashes directly */ }
}
const fileDigest = (file) => {
  if (!fileDigests.has(file)) {
    const fullPath = join(root, file);
    if (useStatDigestCache) {
      try {
        const st = statSync(fullPath);
        const cached = statDigestFiles[file];
        if (Array.isArray(cached) && cached.length === 4 && cached[0] === st.size && cached[1] === st.mtimeMs && cached[2] === st.ctimeMs && st.mtimeMs < statCacheCutoffMs) {
          fileDigests.set(file, cached[3]);
          return cached[3];
        }
        const digest = createHash('sha256').update(readFileSync(fullPath)).digest('hex');
        fileDigests.set(file, digest);
        if (st.mtimeMs < statCacheCutoffMs) {
          statDigestFiles[file] = [st.size, st.mtimeMs, st.ctimeMs, digest];
          statDigestDirty = true;
        }
        return digest;
      } catch {
        fileDigests.set(file, null);
        return null;
      }
    }
    try { fileDigests.set(file, createHash('sha256').update(readFileSync(fullPath)).digest('hex')); }
    catch { fileDigests.set(file, null); }
  }
  return fileDigests.get(file);
};
const sessionId = String(sessionName || 'current').replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 80) || 'current';
const sessionPath = join(sessionDir, `${sessionId}.json`);
const runId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
const runReportPath = join(runsDir, `${runId}.json`);
const outputStagingDir = join(runsDir, '.failure-output-staging', runId);

if (profile === 'session-start') {
  const baseline = Object.fromEntries(allFiles.map((file) => [file, fileDigest(file)]));
  flushStatDigestCache();
  writeJsonAtomic(sessionPath, { schemaVersion: 'aio-qa-session.v1', sessionId, createdAt: new Date().toISOString(), gitHead: gitOutput(['rev-parse', 'HEAD']).trim() || null, files: baseline });
  console.log(`[qa] SESSION ${sessionId} captured ${Object.keys(baseline).length} files at ${sessionPath}`);
  process.exit(0);
}

// P1265/E2-C6 P0 — 커밋 후보 identity: 로컬 QA가 통과시킨 working tree와 실제로 커밋될
// staged tree가 같은지 결속한다. 일부만 staged됐거나 QA 뒤 파일이 바뀌면 출시 준비로
// 통과하지 않는다. CI는 push 뒤 exact commit을 다시 검증한다(그 경계는 유지).
if (profile === 'candidate') {
  const candidateRepo = process.env.AIO_QA_CANDIDATE_REPO ? resolve(process.env.AIO_QA_CANDIDATE_REPO) : root;
  const candidateGit = (args, input) => {
    const result = spawnSync('git', args, { cwd: candidateRepo, encoding: 'utf8', input, maxBuffer: 32 * 1024 * 1024 });
    if (result.status !== 0) {
      console.error(`[qa] CANDIDATE FAIL — git ${args[0]}: ${result.error?.message || result.stderr}`);
      process.exit(2);
    }
    return result.stdout;
  };
  const candidateDigest = (file) => {
    try { return createHash('sha256').update(readFileSync(join(candidateRepo, file))).digest('hex'); } catch { return null; }
  };
  const verified = readJsonLogged(join(process.env.AIO_QA_CACHE_DIR ? resolve(process.env.AIO_QA_CACHE_DIR) : join(candidateRepo, '.cache', 'aio-qa'), 'verified-tree.json'), null, 'verified-tree', { strict: true });
  if (!verified || !verified.files) {
    console.error('[qa] CANDIDATE FAIL — QA 검증 트리(verified-tree.json)가 없습니다. 커밋 후보는 QA가 통과시킨 tree와만 결속됩니다 — 먼저 QA 런을 실행하세요.');
    process.exit(2);
  }
  // A content inventory from fast/affected/retry is not release certification.
  const requiredIds = (manifest.profiles.full || []).flatMap(group => (manifest.groups[group]?.gates || []).map(gate => gate.id)).sort();
  const evidenceIds = (verified.gateIds || []).slice().sort();
  if (verified.schemaVersion !== 'aio-qa-verified-tree.v2' || verified.profile !== 'full' || verified.noCache !== true
      || !requiredIds.length || JSON.stringify(evidenceIds) !== JSON.stringify(requiredIds)
      || verified.manifestDigest !== createHash('sha256').update(readFileSync(manifestPath)).digest('hex')
      || verified.runnerDigest !== fileDigest('scripts/qa-runner.mjs')
      || verified.counts?.PASS !== requiredIds.length || verified.counts?.FAIL || verified.counts?.SKIP || verified.counts?.CACHED) {
    console.error('[qa] CANDIDATE FAIL — full --no-cache의 전체 PASS 증명이 필요합니다. 부분 QA와 실패 재검사는 출시 검증을 대체하지 않습니다.');
    process.exit(2);
  }
  const taskFiles = explicitFilesOption != null
    ? validateSelectedFiles(explicitFilesOption.split(',').map(normalizeFile).filter(Boolean), '--files')
    : Object.keys(verified.taskFiles || {});
  const staged = new Set(candidateGit(['diff', '--cached', '--no-renames', '--name-only', '-z', 'HEAD']).split('\0').filter(Boolean));
  const indexObjects = new Map();
  for (const entry of candidateGit(['ls-files', '--stage', '-z']).split('\0').filter(Boolean)) {
    const tab = entry.indexOf('\t');
    const [mode, object, stage] = entry.slice(0, tab).split(' ');
    if (stage !== '0' || !['100644', '100755'].includes(mode)) {
      console.error(`[qa] CANDIDATE FAIL — unverified index mode or conflict: ${entry}`);
      process.exit(2);
    }
    indexObjects.set(entry.slice(tab + 1), object);
  }
  // A checkout can contain CRLF while the index contains LF. Ask Git to apply the same per-path
  // clean filters as staging, then separately check the exact working bytes from the QA receipt.
  const present = [...indexObjects.keys()].filter((file) => existsSync(join(candidateRepo, file)));
  const objectIds = present.length ? candidateGit(['hash-object', '--stdin-paths'], present.map((file) => JSON.stringify(file)).join('\n') + '\n').trimEnd().split('\n') : [];
  if (objectIds.length !== present.length) {
    console.error('[qa] CANDIDATE FAIL — Git returned an incomplete worktree object inventory');
    process.exit(2);
  }
  const workObjects = new Map(present.map((file, index) => [file, objectIds[index].trim()]));
  const matchesIndex = (file) => indexObjects.has(file)
    ? workObjects.get(file) === indexObjects.get(file)
    : !existsSync(join(candidateRepo, file));
  const mismatches = [];
  for (const file of taskFiles) {
    const workDigest = candidateDigest(file);
    if (!staged.has(file)) {
      mismatches.push({ file, reason: 'missing-from-staged', detail: '작업 파일이 staged에 없습니다 — 커밋에서 누락됩니다' });
      continue;
    }
    if (!matchesIndex(file)) {
      mismatches.push({ file, reason: 'staged-differs-from-worktree', detail: 'staged 내용이 working tree와 다릅니다(부분 staging)' });
      continue;
    }
    if (verified.files[file] !== workDigest && !(workDigest === null && verified.taskFiles?.[file] === null)) {
      mismatches.push({ file, reason: 'changed-after-qa-verification', detail: `QA 검증(${verified.runId || 'unknown'}) 이후 파일이 바뀌었습니다` });
    }
  }
  for (const file of staged) {
    if (taskFiles.includes(file)) continue;
    const workDigest = candidateDigest(file);
    // Every staged file must match, including files outside the task list.
    if (!matchesIndex(file)) {
      mismatches.push({ file, reason: 'staged-differs-from-worktree', detail: '추가 staged 파일이 working tree와 다릅니다(부분 staging)' });
      continue;
    }
    if (verified.files[file] !== workDigest && !(workDigest === null && verified.taskFiles?.[file] === null)) {
      mismatches.push({ file, reason: 'staged-file-not-verified', detail: 'QA가 검증하지 않은 파일이 staged에 있습니다' });
    }
  }
  // Unchanged index entries are part of the commit too. A QA-only edit to
  // tracked dependency B must not certify a commit that stages only caller A.
  for (const file of indexObjects.keys()) {
    if (staged.has(file)) continue;
    if (!matchesIndex(file) || verified.files[file] !== candidateDigest(file)) {
      mismatches.push({ file, reason: 'index-dependency-not-verified', detail: '커밋의 의존 파일이 전체 QA가 읽은 내용과 다릅니다' });
    }
  }
  const certifiedInputs = (manifest.profiles.full || []).flatMap(name => {
    const group = manifest.groups[name];
    return (group?.gates || []).flatMap(gate => [gate.script, ...(gate.inputs || group.inputs || [])]);
  });
  for (const [file, digest] of Object.entries(verified.files)) {
    if (digest != null && !indexObjects.has(file) && matches(file, certifiedInputs)) {
      mismatches.push({ file, reason: 'qa-input-missing-from-index', detail: 'QA가 사용한 새 의존 파일이 커밋에서 누락됩니다' });
    }
  }
  const candidateReport = {
    schemaVersion: 'aio-qa-candidate.v1',
    checkedAt: new Date().toISOString(),
    candidateRepo,
    qaRunId: verified.runId || null,
    qaSkips: verified.skips ?? null,
    taskFiles,
    stagedCount: staged.size,
    mismatches
  };
  writeJsonAtomic(join(cacheDir, 'candidate-report.json'), candidateReport);
  if (mismatches.length) {
    console.error('[qa] CANDIDATE FAIL — QA를 통과한 tree가 커밋 후보와 다릅니다:');
    for (const item of mismatches) console.error(`  - ${item.file}: ${item.reason} (${item.detail})`);
    console.error(`[qa] REPORT ${join(cacheDir, 'candidate-report.json')}`);
    process.exit(1);
  }
  console.log(`[qa] CANDIDATE OK — ${taskFiles.length} task file(s), ${staged.size} staged, QA run ${verified.runId || 'unknown'}${verified.skips ? ` (skips ${verified.skips})` : ''}`);
  console.log(`[qa] REPORT ${join(cacheDir, 'candidate-report.json')}`);
  process.exit(0);
}

function changedFromSession(path) {
  if (!existsSync(path)) {
    console.error(`QA session baseline not found: ${path}. Run: node scripts/qa-runner.mjs session-start --session ${sessionId}`);
    process.exit(2);
  }
  const baseline = readJson(path, null);
  if (baseline?.schemaVersion !== 'aio-qa-session.v1' || !baseline.files) {
    console.error(`Invalid QA session baseline: ${path}`);
    process.exit(2);
  }
  const current = Object.fromEntries(allFiles.map((file) => [file, fileDigest(file)]));
  return [...new Set([...Object.keys(baseline.files), ...Object.keys(current)])]
    .filter((file) => baseline.files[file] !== current[file])
    .sort();
}

let changed;
let changeSource = 'working-tree-vs-head';
if (explicitFilesOption != null) {
  changed = validateSelectedFiles(explicitFilesOption.split(',').map(normalizeFile).filter(Boolean), '--files');
  changeSource = 'explicit-files';
} else if (sinceRef) {
  const verified = spawnSync('git', ['rev-parse', '--verify', `${sinceRef}^{commit}`], { cwd: root, encoding: 'utf8' });
  if (verified.status !== 0) {
    console.error(`Invalid --since git reference: ${sinceRef}`);
    process.exit(2);
  }
  changed = [...new Set([...gitPaths('diff', '--name-only', sinceRef, '--'), ...gitPaths('ls-files', '--others', '--exclude-standard')])].sort();
  changeSource = `git-since:${sinceRef}`;
} else if (sessionName) {
  changed = changedFromSession(sessionPath);
  changeSource = `session:${sessionId}`;
} else {
  changed = changedFiles();
}

const allGates = Object.entries(manifest.groups).flatMap(([groupName, group]) =>
  group.gates.map((gate) => ({
    ...gate,
    group: groupName,
    phase: Number(group.phase || 0),
    kind: group.kind || 'static',
    cache: gate.cache ?? group.cache ?? true,
    inputs: gate.inputs || group.inputs || [],
    // Operator hint printed on FAIL; deliberately absent from gateFingerprint().
    remedy: typeof gate.remedy === 'string' ? gate.remedy : null
  }))
);
let selectedGroups = [];
let requestedGateIds = null;
let previousReport = null;
let changedGateIds = [];

if (requestedGroup) {
  selectedGroups = [requestedGroup];
} else if (profile === 'affected') {
  // A registered test edit selects that test, not every product surface it
  // inspects. Runner/manifest changes retain the infrastructure impact rules.
  const infrastructure = ['scripts/qa-runner.mjs', 'scripts/ci-qa-runner-behavior-check.mjs', 'scripts/ci-qa-pipeline-contract-check.mjs'];
  const directScripts = new Set(allGates.filter((gate) => changed.includes(gate.script) && gate.kind !== 'external' && gate.script.startsWith('scripts/ci-') && !infrastructure.includes(gate.script)).map((gate) => gate.script));
  changedGateIds = allGates.filter((gate) => gate.kind !== 'external' && directScripts.has(gate.script)).map((gate) => gate.id);
  if (changedGateIds.length && allGates.some((gate) => gate.id === 'qa-pipeline-contract')) changedGateIds.push('qa-pipeline-contract');
  const productChanges = changed.filter((file) => !directScripts.has(file));
  const impacted = manifest.impactRules
    .filter((rule) => productChanges.some((file) => matches(file, rule.patterns)))
    .flatMap((rule) => rule.groups ?? [])
    .filter((group) => group !== 'external');
  // P1265/E2-C6 P1: gate-level impact entries add specific gates without widening to
  // their whole group — this is how a single-owner gate stays reachable from sibling
  // surfaces (worker/** still pulls the data-plane contract after its duplicate
  // registration was removed). Additive only: nothing is excluded here.
  const impactedGateIds = manifest.impactRules
    .filter((rule) => productChanges.some((file) => matches(file, rule.patterns)))
    .flatMap((rule) => rule.gates || []);
  if (impactedGateIds.length) changedGateIds = [...new Set([...changedGateIds, ...impactedGateIds])];
  selectedGroups = ['preflight', ...impacted];
} else if (profile === 'data-commit') {
  // What a data producer runs before it pushes — the groups ci.yml will run on that commit (preflight plus the
  // origin's contract groups, read from qa-pipeline.json originScopes), minus the ones the job already ran (--except).
  // Bot data commits passed the data group and then failed CI on gates outside it (data-pipeline 11/12,
  // metric-consistency 11/10), which stopped Pages for 14.7 h and 6.8 h until a person fixed main.
  const origin = option('--origin');
  const scope = manifest.originScopes?.[origin];
  if (!Array.isArray(scope)) { console.error(`[qa] data-commit needs --origin <${Object.keys(manifest.originScopes || {}).join('|')}>`); process.exit(2); }
  const except = String(option('--except') || '').split(',').filter(Boolean);
  selectedGroups = ['preflight', ...scope].filter((group) => !except.includes(group));
} else if (profile === 'rerun-failed') {
  // P1265/E2-C6 P0: rerun the EXACT failed batch. `failed-batch.json` preserves the
  // failure set even when an unrelated successful run overwrote last-run.json (the
  // observed loss), and `--report` selects a specific run report explicitly.
  const explicitReport = option('--report');
  if (explicitReport) {
    previousReport = readJsonLogged(resolve(explicitReport), null, 'report', { strict: true });
  } else if (existsSync(failedBatchPath)) {
    const batch = readJsonLogged(failedBatchPath, null, 'failed batch', { strict: true });
    const batchReport = batch.reportPath && existsSync(resolve(batch.reportPath))
      ? readJsonLogged(resolve(batch.reportPath), null, 'failed batch report', { strict: true })
      : readJson(reportPath, {});
    const batchIds = batch.gateIds || [];
    const kept = (batchReport?.results || []).filter((result) => batchIds.includes(result.id));
    for (const id of batchIds) {
      if (!kept.some((result) => result.id === id)) {
        const gate = allGates.find((item) => item.id === id);
        kept.push({ id, group: gate?.group || 'unknown', status: 'FAIL' });
      }
    }
    previousReport = { ...(batchReport || {}), results: kept };
    console.error(`[qa] rerun-failed: batch ${batch.runId || 'unknown'} (${batchIds.length} gate(s))`);
  } else {
    previousReport = readJson(reportPath, {});
  }
  requestedGateIds = (previousReport.results || []).filter((result) => result.status === 'FAIL').map((result) => result.id);
  if (!requestedGateIds.length) {
    console.error('[qa] rerun-failed: 선택된 리포트에 FAIL gate가 없습니다. 실패 배치(failed-batch.json)도 없고 last-run.json에도 FAIL이 없습니다 — --report <path>로 실패 배치 리포트를 지정하세요. 빈 배치를 PASS로 치환하지 않습니다.');
    process.exit(2);
  }
  selectedGroups = (previousReport.results || []).filter((result) => requestedGateIds.includes(result.id)).map((result) => result.group);
} else {
  selectedGroups = manifest.profiles[profile] || [];
}

selectedGroups = [...new Set(selectedGroups)];
const invalidGroups = selectedGroups.filter((group) => !manifest.groups[group]);
if (!selectedGroups.length || invalidGroups.length) {
  console.error(`Unknown QA profile/group: profile=${profile}, groups=${invalidGroups.join(',') || 'none'}`);
  process.exit(2);
}

let selectedGates = allGates.filter((gate) => selectedGroups.includes(gate.group) || changedGateIds.includes(gate.id));
// The watchdog re-runs the data gates flagged `watchdog` on live data beside its own groups: uncached, in the watchdog
// group's phase and kind (so a red data gate never skips the external planes), with the flag's args when it names them.
if (profile === WATCHDOG_PROFILE) {
  const home = manifest.groups[selectedGroups[0]];
  const watched = allGates.filter((gate) => gate.watchdog && !selectedGroups.includes(gate.group)).map((gate) => ({
    ...gate,
    group: selectedGroups[0],
    phase: Number(home.phase || 0),
    kind: home.kind || 'static',
    cache: false,
    // 2026-12-10: the watchdog's red verdict opens the assigned PIPELINE-DOWN issue ("사이트 멈춤"), so a re-run data
    // gate turns it red only when it is a publish guard; the others are reported (ADVISORY + held-check list).
    watched: true,
    args: Array.isArray(gate.watchdog?.args) ? gate.watchdog.args : (gate.args || []),
  }));
  selectedGates = [...selectedGates, ...watched];
}

if (requestedGateIds || changedGateIds.length) {
  const byId = new Map(allGates.map((gate) => [gate.id, gate]));
  const expanded = new Set();
  const visit = (id) => {
    if (expanded.has(id)) return;
    const gate = byId.get(id);
    if (!gate) return;
    for (const dependency of gate.dependsOn || []) visit(dependency);
    expanded.add(id);
  };
  (requestedGateIds || selectedGates.map((gate) => gate.id)).forEach(visit);
  selectedGates = allGates.filter((gate) => expanded.has(gate.id));
  // v58.63 (architecture audit A26/QR02): a failed id that no longer names a gate (renamed or retired) was skipped by
  // visit(), so a retry could select nothing and exit 0. Every requested failure must resolve to a gate to be retried.
  const unresolvedIds = (requestedGateIds || []).filter((id) => !byId.has(id));
  if (unresolvedIds.length) {
    console.error(`[qa] rerun-failed: 실패했던 gate가 현재 manifest에 없습니다: ${unresolvedIds.join(', ')} — 이름이 바뀌었거나 퇴역했다면 대응 gate를 직접 실행해 확인하세요. 실패 배치는 그대로 둡니다.`);
    process.exit(2);
  }
}
const dataRunSkipped = dataRun ? selectedGates.filter((gate) => !runsInDataRun(gate)).map((gate) => gate.id) : [];
if (dataRun) {
  selectedGates = selectedGates.filter(runsInDataRun);
  console.error(`[qa] data run: ${dataRunSkipped.length} code/property gate(s) skipped (full push CI tests them on the code this data ships on), ${selectedGates.length} data gate(s) run, code and property sections skipped inside them`);
}
if (propertyRun) {
  selectedGates = selectedGates.filter(runsInPropertyReport);
  console.error(`[qa] property report: ${selectedGates.length} gate(s) with code properties over the data (${selectedGates.map((gate) => gate.id).join(', ') || 'none'}); only their property sections run`);
  if (!selectedGates.length) { console.log('[qa] property report: no property gate in the selected groups'); process.exit(0); }
}
selectedGroups = [...new Set(selectedGates.map((gate) => gate.group))];
if (requestedGateIds) {
  const previousById = new Map((previousReport?.results || []).map((result) => [result.id, result]));
  selectedGates = selectedGates.map((gate) => {
    if (gate.script !== 'scripts/ci-headless-tests.mjs') return gate;
    const previous = previousById.get(gate.id);
    const priorOutput = `${previous?.output || ''}\n${previous?.error || ''}`;
    const failedGroups = priorOutput.match(/AIO_FAILED_GROUPS=(G\d{3}(?:,G\d{3})*)/)?.[1];
    if (!failedGroups) return gate;
    return { ...gate, args: [...(gate.args || []).filter((arg) => !String(arg).startsWith('--shard=') && !String(arg).startsWith('--groups=')), `--groups=${failedGroups}`] };
  });
}

const duplicateIds = selectedGates.map((gate) => gate.id).filter((id, index, ids) => ids.indexOf(id) !== index);
if (duplicateIds.length) {
  console.error(`Duplicate selected gate IDs: ${[...new Set(duplicateIds)].join(', ')}`);
  process.exit(2);
}

if (listOnly || explain) {
  flushStatDigestCache();
  console.log(JSON.stringify({ profile, groups: selectedGroups, changeSource, changedFiles: changed, dataRun, propertyRun, dataRunSkipped, gates: selectedGates.map(({ id, group, phase, kind, script, inputClass }) => ({ id, group, phase, kind, script, inputClass })) }, null, 2));
  process.exit(0);
}

const successCache = readJson(cachePath, { schemaVersion: manifest.schemaVersion, cacheVersion: manifest.cacheVersion, gates: {} });
if (successCache.schemaVersion !== manifest.schemaVersion || successCache.cacheVersion !== manifest.cacheVersion) successCache.gates = {};
successCache.schemaVersion = manifest.schemaVersion;
successCache.cacheVersion = manifest.cacheVersion;

const inputDigestCache = new Map();
function inputFingerprint(patterns) {
  const key = JSON.stringify([...(patterns || [])].sort());
  if (inputDigestCache.has(key)) return inputDigestCache.get(key);
  const hash = createHash('sha256');
  for (const file of allFiles.filter((path) => matches(path, patterns)).sort()) {
    hash.update(`\0${file}\0`);
    hash.update(fileDigest(file) || 'MISSING');
  }
  const digest = hash.digest('hex');
  inputDigestCache.set(key, digest);
  return digest;
}

// The fingerprint hashed the gate script but not the local modules it imports, so a
// change in an imported checker or src/ module left the cache key unchanged and an old PASS was reused. The static
// relative-import closure of the script (import ... from './x', import('./x'), export ... from './x') joins the key.
const importClosureCache = new Map();
const IMPORT_SPEC = /(?:\bimport\s*(?:[^'"()]*?\bfrom\s*)?|\bexport\s+[^'";]*?\bfrom\s*|\bimport\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g;
function importClosure(entry) {
  if (importClosureCache.has(entry)) return importClosureCache.get(entry);
  const seen = new Set();
  const stack = [entry];
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    let text = '';
    try { text = readFileSync(join(root, file), 'utf8'); } catch { continue; }
    for (const match of text.matchAll(IMPORT_SPEC)) {
      const target = relative(root, resolve(dirname(join(root, file)), match[1])).replace(/\\/g, '/');
      if (!target.startsWith('..') && /\.(?:mjs|js|cjs|json)$/.test(target)) stack.push(target);
    }
  }
  seen.delete(entry);
  const closure = [...seen].sort();
  importClosureCache.set(entry, closure);
  return closure;
}

function gateFingerprint(gate) {
  const hash = createHash('sha256');
  // A data-run PASS skipped the gate's code sections, so it is never reused as a full PASS (or the other way round).
  hash.update(JSON.stringify({ cacheVersion: manifest.cacheVersion, id: gate.id, script: gate.script, args: gate.args || [], env: gate.env || {}, dataRun, propertyRun, platform: process.platform, node: process.versions.node.split('.')[0] }));
  hash.update(`\0${gate.script}\0`);
  try { hash.update(readFileSync(join(root, gate.script))); } catch { hash.update('MISSING'); }
  hash.update(inputFingerprint(gate.inputs));
  for (const file of importClosure(gate.script)) hash.update(`\0import\0${file}\0${fileDigest(file) || 'MISSING'}`);
  return hash.digest('hex');
}

const outputLimit = 200_000;
const maxFailureConsoleChars = 12_000;
const maxProgressConsoleCharsPerGate = 8_000;
const maxProgressConsoleCharsPerRun = 32_000;
const maxProgressLineChars = 1_500;
const maxProgressBufferChars = 16_384;
const REDACTED_OUTPUT = '[REDACTED]';
// CI uploads failed-gate sidecars as public run artifacts; mask configured credentials before they are retained.
const secretEnvName = /(?:^|_)(?:KEY|TOKEN|SECRET|PASSWORD|CREDENTIALS?)(?:_|$)/i;
const knownSecretEnvNames = new Set([
  'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN', 'AZURE_CLIENT_SECRET',
  'AZURE_CLIENT_CERTIFICATE_PASSWORD', 'GOOGLE_APPLICATION_CREDENTIALS', 'GOOGLE_CLOUD_KEYFILE_JSON',
  'DOCKER_AUTH_CONFIG', 'NPM_TOKEN', 'NODE_AUTH_TOKEN', 'SENTRY_AUTH_TOKEN', 'PULUMI_ACCESS_TOKEN',
  'GITHUB_TOKEN', 'GH_TOKEN', 'VERCEL_TOKEN', 'NETLIFY_AUTH_TOKEN', 'CLOUDFLARE_API_TOKEN', 'CF_API_TOKEN'
]);
let progressConsoleChars = 0;

function collectSecretValues(env) {
  const values = new Set();
  for (const [name, rawValue] of Object.entries(env || {})) {
    if (!secretEnvName.test(name) && !knownSecretEnvNames.has(name.toUpperCase())) continue;
    if (rawValue == null) continue;
    const value = String(rawValue);
    for (const candidate of new Set([value, value.trim()])) {
      if (candidate && !/^(?:true|false|yes|no|on|off|0|1)$/i.test(candidate)) values.add(candidate);
    }
  }
  return [...values].sort((a, b) => b.length - a.length || a.localeCompare(b));
}

function secretPattern(secrets) {
  if (!secrets.length) return null;
  const escaped = secrets.map((value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(escaped.join('|'), 'g');
}

function redactText(value, secrets) {
  const pattern = secretPattern(secrets);
  return pattern ? String(value).replace(pattern, REDACTED_OUTPUT) : String(value);
}

function redactStablePrefix(input, safeEnd, pattern) {
  let output = '';
  let cursor = 0;
  let processedEnd = safeEnd;
  for (const match of input.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start >= safeEnd) break;
    const end = start + match[0].length;
    if (end > safeEnd) {
      processedEnd = start;
      break;
    }
    output += input.slice(cursor, start) + REDACTED_OUTPUT;
    cursor = end;
  }
  output += input.slice(cursor, processedEnd);
  return { output, processedEnd };
}

function createSecretRedactionTransform(secrets) {
  const pattern = secretPattern(secrets);
  if (!pattern) return new Transform({ transform(chunk, encoding, callback) { callback(null, chunk); } });
  const maxSecretLength = Math.max(...secrets.map((value) => value.length));
  const decoder = new StringDecoder('utf8');
  let carry = '';
  return new Transform({
    transform(chunk, encoding, callback) {
      const input = carry + decoder.write(chunk);
      const safeEnd = Math.max(0, input.length - maxSecretLength + 1);
      const stable = redactStablePrefix(input, safeEnd, pattern);
      carry = input.slice(stable.processedEnd);
      callback(null, stable.output);
    },
    flush(callback) {
      callback(null, redactText(carry + decoder.end(), secrets));
    }
  });
}

function safeUnlink(path) {
  try { unlinkSync(path); } catch (error) { if (error.code !== 'ENOENT') throw error; }
}

function gateFileStem(id) {
  const label = String(id).replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 72) || 'gate';
  return `${label}-${createHash('sha256').update(String(id)).digest('hex').slice(0, 10)}`;
}

function endSpool(stream) {
  if (!stream || stream.destroyed || stream.closed || stream.writableFinished) return Promise.resolve();
  return new Promise((resolveFinished) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolveFinished();
    };
    stream.once('finish', done);
    stream.once('close', done);
    stream.once('error', done);
    stream.end();
  });
}

async function persistFailureOutput(rawPaths, outputPaths, secrets) {
  let completed = false;
  try {
    mkdirSync(dirname(outputPaths.stdout), { recursive: true });
    await Promise.all([
      pipeline(createReadStream(rawPaths.stdout), createSecretRedactionTransform(secrets), createWriteStream(outputPaths.stdout, { flags: 'wx', mode: 0o600 })),
      pipeline(createReadStream(rawPaths.stderr), createSecretRedactionTransform(secrets), createWriteStream(outputPaths.stderr, { flags: 'wx', mode: 0o600 }))
    ]);
    completed = true;
    return outputPaths;
  } finally {
    for (const path of Object.values(rawPaths)) {
      try { safeUnlink(path); } catch { /* do not retain or print raw gate output after a failed redaction */ }
    }
    if (!completed) {
      for (const path of Object.values(outputPaths)) {
        try { safeUnlink(path); } catch { /* best-effort cleanup of partial redacted files */ }
      }
    }
  }
}

function writeGateSpool(path, failures) {
  try {
    const stream = createWriteStream(path, { flags: 'wx', mode: 0o600 });
    stream.on('error', (error) => failures.push(error));
    return stream;
  } catch (error) {
    failures.push(error);
    return null;
  }
}

function writeGateOutput(spool, source, chunk, failures) {
  if (!spool || spool.destroyed) return;
  let accepted;
  try { accepted = spool.write(chunk); }
  catch (error) { failures.push(error); source.resume(); return; }
  if (!accepted && !spool.destroyed) {
    source.pause();
    const resume = () => source.resume();
    spool.once('drain', resume);
    spool.once('error', resume);
  }
}

function logProgressLine(line, secrets, state) {
  if (!line.includes('[qa-progress]')) return;
  const safeLine = redactText(line.trim(), secrets);
  const prefix = '[qa] ';
  const available = Math.min(
    maxProgressConsoleCharsPerGate - state.loggedChars,
    maxProgressConsoleCharsPerRun - progressConsoleChars
  );
  if (available <= prefix.length) return;
  const bodyLimit = Math.min(maxProgressLineChars, available - prefix.length);
  const body = safeLine.length > bodyLimit
    ? `${safeLine.slice(0, Math.max(0, bodyLimit - 14))}...[truncated]`
    : safeLine;
  if (!body) return;
  console.log(`${prefix}${body}`);
  const logged = prefix.length + body.length;
  state.loggedChars += logged;
  progressConsoleChars += logged;
}

function terminateChildTree(child) {
  if (!child?.pid) return;
  if (process.platform === 'win32') {
    const killer = spawn('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], {
      windowsHide: true,
      stdio: 'ignore'
    });
    killer.on('error', () => { try { child.kill('SIGTERM'); } catch {} });
    setTimeout(() => { if (child.exitCode == null) { try { child.kill('SIGTERM'); } catch {} } }, 2000).unref();
    return;
  }
  try { child.kill('SIGTERM'); } catch {}
  setTimeout(() => { if (child.exitCode == null) { try { child.kill('SIGKILL'); } catch {} } }, 2000).unref();
}

function runGate(gate) {
  return new Promise((resolveResult) => {
    const fingerprint = gateFingerprint(gate);
    // v58.63 (architecture audit A25/QR01): a gate being retried after a failure runs for real — an older success with the
    // same fingerprint cannot resolve a later failure.
    const cached = gate.cache && !noCache && !(requestedGateIds && requestedGateIds.includes(gate.id)) && successCache.gates[gate.id]?.fingerprint === fingerprint;
    if (cached) {
      const durationMs = Number(successCache.gates[gate.id]?.durationMs || 0);
      console.log(`[qa] CACHED ${gate.id} (${durationMs}ms prior)`);
      resolveResult({ id: gate.id, group: gate.group, phase: gate.phase, kind: gate.kind, status: 'CACHED', durationMs, fingerprint });
      return;
    }

    const args = [gate.script, ...(gate.args || []).map((value) => String(value).replaceAll('{cacheDir}', cacheDir))];
    const started = Date.now();
    const evidencePath = join(runsDir, runId, gateFileStem(gate.id), 'evidence.json');
    // AIO_QA_NO_CACHE tells gates with their own internal caches (ci-syntax-check) to bypass them too.
    const childEnv = { ...process.env, ...(gate.env || {}), AIO_QA_RUN_ID: runId, ...(noCache ? { AIO_QA_NO_CACHE: '1' } : {}),
      ...(gate.evidence ? { AIO_QA_EVIDENCE_PATH: evidencePath } : {}), [DATA_RUN_ENV]: dataRun ? '1' : '', [PROPERTY_RUN_ENV]: propertyRun ? '1' : '' };
    const secrets = collectSecretValues(childEnv);
    const fileStem = gateFileStem(gate.id);
    const rawPaths = {
      stdout: join(outputStagingDir, `${fileStem}.stdout.raw`),
      stderr: join(outputStagingDir, `${fileStem}.stderr.raw`)
    };
    const outputDir = join(runsDir, runId, 'failure-output');
    const outputPaths = {
      stdout: join(outputDir, `${fileStem}.stdout.txt`),
      stderr: join(outputDir, `${fileStem}.stderr.txt`)
    };
    const spoolFailures = [];
    let stdoutSpool = null;
    let stderrSpool = null;
    try {
      mkdirSync(outputStagingDir, { recursive: true });
      stdoutSpool = writeGateSpool(rawPaths.stdout, spoolFailures);
      stderrSpool = writeGateSpool(rawPaths.stderr, spoolFailures);
    } catch (error) {
      spoolFailures.push(error);
    }
    console.log(`[qa] RUN ${gate.id}`);
    const child = spawn(process.execPath, args, {
      cwd: root,
      env: childEnv,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    const append = (current, chunk) => (current + chunk).slice(-outputLimit);
    const progressState = { loggedChars: 0 };
    let progressBuffer = '';
    child.stdout.on('data', (chunk) => {
      stdout = append(stdout, chunk);
      writeGateOutput(stdoutSpool, child.stdout, chunk, spoolFailures);
      const lines = `${progressBuffer}${chunk.toString('utf8')}`.split(/\r?\n/);
      progressBuffer = lines.pop() || '';
      for (const line of lines) logProgressLine(line, secrets, progressState);
      if (progressBuffer.length > maxProgressBufferChars) progressBuffer = progressBuffer.slice(-maxProgressBufferChars);
    });
    child.stderr.on('data', (chunk) => {
      stderr = append(stderr, chunk);
      writeGateOutput(stderrSpool, child.stderr, chunk, spoolFailures);
    });
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      terminateChildTree(child);
    }, Number(gate.timeoutMs || 120_000));
    child.on('error', (error) => {
      const detail = error.stack || error.message;
      stderr = append(stderr, detail);
      try { stderrSpool?.write(detail); } catch (spoolError) { spoolFailures.push(spoolError); }
    });
    child.on('close', (code, signal) => {
      clearTimeout(timeout);
      void (async () => {
        await Promise.all([endSpool(stdoutSpool), endSpool(stderrSpool)]);
        const durationMs = Date.now() - started;
        let status = code === 0 && !timedOut ? 'PASS' : 'FAIL';
        let browserEvidence = null;
        if (gate.evidence && status === 'PASS') {
          try {
            const raw = readFileSync(evidencePath, 'utf8');
            const observed = JSON.parse(raw);
            const errors = validateBrowserEvidence(observed, { secrets });
            if (observed.runId !== runId) errors.push('P1603: evidence run identity mismatch');
            if (errors.length) throw Error(errors.join('; '));
            browserEvidence = { path: evidencePath, digest: evidenceDigest(raw), authority: observed.environment.mode,
              coverage: observed.coverage, semanticReview: observed.semanticReview, target: observed.target };
          } catch (error) { status = 'FAIL'; stderr = append(stderr, `\nP1603: evidence contract failed: ${error.message}`); }
        }
        let failureOutput = null;
        let failureOutputError = spoolFailures[0] || null;
        if (status === 'FAIL' && !failureOutputError && stdoutSpool && stderrSpool) {
          try {
            failureOutput = await persistFailureOutput(rawPaths, outputPaths, secrets);
          } catch (error) {
            failureOutputError = error;
          }
        } else {
          for (const path of Object.values(rawPaths)) {
            try { safeUnlink(path); } catch (error) { failureOutputError ||= error; }
          }
        }

        const advisory = status === 'FAIL' && !failureBlocks(gate, origin, { dataRun: dataRun || gate.watched === true });
        const result = {
          id: gate.id,
          group: gate.group,
          phase: gate.phase,
          kind: gate.kind,
          status: advisory ? 'ADVISORY' : status,
          durationMs,
          fingerprint,
          exitCode: code,
          signal,
          timedOut,
          evidenceLevel: gate.kind === 'browser' ? 'runtime/headless' : gate.kind === 'external' ? 'live/external' : 'static',
          ...(browserEvidence ? { browserEvidence } : {}),
          output: redactText(stdout, secrets).trim(),
          error: redactText(stderr, secrets).trim(),
          ...(failureOutput ? { failureOutput } : {}),
          ...(status === 'FAIL' && gate.remedy ? { remedy: gate.remedy } : {}),
          ...(failureOutputError && status === 'FAIL' ? { failureOutputError: failureOutputError.code || 'capture-failed' } : {})
        };
        if (status === 'PASS') {
          successCache.gates[gate.id] = { fingerprint, passedAt: new Date().toISOString(), durationMs };
          // P1265/E2-C6 P0: merge-on-write + atomic replace — a concurrent runner's
          // entries are kept instead of being lost to a whole-file rewrite.
          const fresh = readJson(cachePath, null);
          if (fresh && fresh.gates) successCache.gates = { ...fresh.gates, ...successCache.gates };
          successCache.schemaVersion = manifest.schemaVersion;
          successCache.cacheVersion = manifest.cacheVersion;
          writeJsonAtomic(cachePath, successCache);
          console.log(`[qa] PASS ${gate.id} (${durationMs}ms)`);
        } else {
          console.error(`[qa] ${advisory ? 'ADVISORY' : 'FAIL'} ${gate.id} (${durationMs}ms${timedOut ? ', timeout' : ''})${advisory ? (gate.liveData === 'content' && origin === 'ci' ? ' — live content in a CI contract shard; its watchdog twin keeps watching it' : ' — not a publish guard: the data commit goes ahead and this check is escalated') : ''}`);
          // Job logs expire and their download host is not reachable from every agent session, but check-run
          // annotations stay readable through the API, so the quarterly gate cleanup can count failures per gate.
          const level = advisory ? 'warning' : 'error';
          if (process.env.GITHUB_ACTIONS === 'true') console.log(`::${level} title=qa-gate-${advisory ? 'advisory' : 'fail'}::${gate.id}`);
          // A failure invalidates this gate's cached success (from this run's view and on disk).
          const fresh = readJson(cachePath, null);
          if (successCache.gates[gate.id] || fresh?.gates?.[gate.id]) {
            delete successCache.gates[gate.id];
            if (fresh && fresh.gates) { successCache.gates = { ...fresh.gates, ...successCache.gates }; delete successCache.gates[gate.id]; }
            writeJsonAtomic(cachePath, successCache);
          }
          // The failing lines first — the 30-line tail can be all warnings (data-lineage printed 30 NESTED-WARN
          // rows after its one FAIL row), which sent the reader into a 34KB failure file to find the cause.
          const causes = failureCauseLines(redactText([stdout, stderr].filter(Boolean).join('\n'), secrets));
          if (causes.length) console.error(`[qa] CAUSE ${gate.id}: ${causes.join(' | ')}`);
          // A data-run check that is not a publish guard does not stop the commit; the workflow reads this list and
          // escalates it (one JSON row per held check: scripts/lib/qa-live-data.mjs, report-held-checks.mjs).
          if (advisory && (dataRun || gate.watched === true) && process.env[HELD_CHECKS_ENV]) {
            const lastLine = redactText([stdout, stderr].filter(Boolean).join('\n'), secrets).split(/\r?\n/).filter((line) => line.trim()).pop();
            appendFileSync(process.env[HELD_CHECKS_ENV], `${JSON.stringify({ id: gate.id, cause: (causes[0] || lastLine || 'failed without output').slice(0, 400) })}\n`);
          }
          // On GitHub Actions the cause also becomes a check annotation — it shows on the run summary and through
          // the checks API, where the job log and artifacts are not always reachable (redacted, bounded, one line).
          if (process.env.GITHUB_ACTIONS === 'true') {
            const tail = redactText([stdout, stderr].filter(Boolean).join('\n'), secrets).split(/\r?\n/).filter(Boolean).slice(-6);
            const annotation = [...causes, ...tail.filter((line) => !causes.includes(line))].join(' | ')
              .replace(/%/g, '%25').replace(/\r?\n/g, ' ').slice(0, 1800);
            console.log(`::${level} title=qa ${gate.id}${timedOut ? ' (timeout)' : ''}::${annotation || 'failed without output'}`);
          }
          const capturedDetail = [stderr, stdout].filter(Boolean).join('\n').split(/\r?\n/).slice(-30).join('\n');
          const detail = redactText(capturedDetail, secrets);
          const truncation = '\n...[console detail truncated; full redacted output is in the run artifact]';
          const boundedDetail = detail.length > maxFailureConsoleChars
            ? `${detail.slice(-(maxFailureConsoleChars - truncation.length))}${truncation}`
            : detail;
          if (boundedDetail) console.error(boundedDetail);
          if (failureOutput) console.error(`[qa] FAILURE-OUTPUT ${failureOutput.stdout} ${failureOutput.stderr}`);
          if (failureOutputError) console.error(`[qa] WARN could not retain redacted failure output for ${gate.id} (${failureOutputError.code || 'capture-failed'})`);
          if (gate.remedy) console.error(`[qa] NEXT ${gate.id}: ${gate.remedy}`);
        }
        resolveResult(result);
      })();
    });
  });
}

// The pool budgets gate weight, not job count. A gate's optional manifest `weight` (default 1)
// marks heavy multi-page browser gates; a single gate heavier than the limit still runs alone.
const gateWeight = (gate) => {
  const weight = Number(gate.weight);
  return Number.isFinite(weight) && weight > 0 ? weight : 1;
};

async function runPool(gates, concurrency) {
  const results = [];
  const active = new Set();
  let cursor = 0;
  let activeWeight = 0;
  let exclusiveRunning = false;
  while (cursor < gates.length || active.size) {
    while (cursor < gates.length && !exclusiveRunning) {
      const gate = gates[cursor];
      const weight = gateWeight(gate);
      if (active.size && (gate.exclusive || activeWeight + weight > concurrency)) break;
      cursor++;
      activeWeight += weight;
      exclusiveRunning = !!gate.exclusive;
      const task = runGate(gate).then((result) => results.push(result)).finally(() => {
        active.delete(task);
        activeWeight -= weight;
        if (gate.exclusive) exclusiveRunning = false;
      });
      active.add(task);
    }
    if (active.size) await Promise.race(active);
  }
  return results;
}

const startedAt = new Date().toISOString();
const startedMs = Date.now();
// Bind certification to the bytes present BEFORE gates run.
if (profile === 'full' && noCache) allFiles.forEach(fileDigest);
const results = [];
const phases = [...new Set(selectedGates.map((gate) => gate.phase))].sort((a, b) => a - b);
let blockedBy = [];

for (const phase of phases) {
  const gates = selectedGates.filter((gate) => gate.phase === phase);
  const browserPhase = gates.some((gate) => gate.kind === 'browser');
  const externalPhase = gates.some((gate) => gate.kind === 'external');
  // A local run finishes every static phase even after a failure, so one run lists all static failures (seconds to
  // minutes). Only the slow browser and external phases wait for a clean static result. CI keeps fail-fast phases.
  const staticPhaseRunsAnyway = !browserPhase && !externalPhase && process.env.CI !== 'true';
  if (blockedBy.length && !staticPhaseRunsAnyway) {
    for (const gate of gates) results.push({ id: gate.id, group: gate.group, phase, kind: gate.kind, status: 'SKIP', durationMs: 0, blockedBy });
    continue;
  }
  // Longest-Processing-Time-first (LPT) ordering within static non-exclusive phases cuts tail drag
  // when heavy gates (model checks, runner behavior) would otherwise start after fast gates finish.
  const orderedGates = !browserPhase && !externalPhase && !gates.some((gate) => gate.exclusive)
    ? [...gates].sort((a, b) => (Number(successCache.gates[b.id]?.durationMs) || 0) - (Number(successCache.gates[a.id]?.durationMs) || 0))
    : gates;
  const phaseResults = await runPool(orderedGates, browserPhase ? maxBrowserJobs : (externalPhase ? 2 : maxStaticJobs));
  results.push(...phaseResults);
  if (!keepGoing) blockedBy = [...blockedBy, ...phaseResults.filter((result) => result.status === 'FAIL').map((result) => result.id)];
}

try { rmSync(outputStagingDir, { recursive: true, force: true }); }
catch (error) { console.error(`[qa] WARN could not clean failure-output staging (${error.code || 'cleanup-failed'})`); }
// v59.81 (hosting review 2026-11-08): run reports and their evidence directories were never removed (1,930 runs,
// 801 MB of the local QA cache). The newest KEEP_RUNS runs stay, and so does the run the preserved failed batch points
// to (rerun-failed reads it); this run is the newest, so it is always kept.
pruneRuns(runsDir, { keep: KEEP_RUNS, protect: [runId, (() => { try { return JSON.parse(readFileSync(failedBatchPath, 'utf8')).runId; } catch { return null; } })()] });

const counts = results.reduce((acc, result) => ({ ...acc, [result.status]: (acc[result.status] || 0) + 1 }), {});
// Codex audit F13: gate PASS and the operations-slo performance target are different facts. A boot
// report written by this run that missed its target is carried in the run report and printed beside the counts.
const targets = {};
{
  const boot = readJsonLogged(join(root, '_artifacts', 'boot-interaction-report.json'), null, 'boot report');
  if (boot && Date.parse(boot.observedAt || '') >= startedMs && boot.targetStatus) targets.boot = { status: boot.targetStatus, policy: boot.targetPolicy || 'report-not-blocking', failures: boot.targetFailures || [] };
}
const report = {
  schemaVersion: 'aio-qa-run.v1',
  runId,
  manifestVersion: manifest.schemaVersion,
  profile,
  groups: selectedGroups,
  changeSource,
  changedFiles: changed,
  startedAt,
  completedAt: new Date().toISOString(),
  durationMs: Date.now() - startedMs,
  noCache,
  keepGoing,
  concurrency: { static: maxStaticJobs, browser: maxBrowserJobs, external: 2 },
  counts,
  targets,
  results
};
if (targets.boot?.status === 'TARGET_MISS') console.log(`[qa] TARGET_MISS boot performance (reported, not blocking): ${targets.boot.failures.join('; ')}`);
// P1265/E2-C6 P0: per-run report + compat pointer, both atomic. The per-run copy
// survives any later run overwriting last-run.json.
writeJsonAtomic(runReportPath, report);
writeJsonAtomic(reportPath, report);
flushStatDigestCache();

// P1265/E2-C6 P0 — 커밋 후보 결속: 이 런이 실제로 통과시킨 파일 hash를 남긴다.
// `candidate`는 커밋 후보가 이 검증 트리와 같은지 확인한다.
if (profile === 'full' && noCache && results.length > 0 && results.every(result => result.status === 'PASS')) {
  writeJsonAtomic(verifiedTreePath, {
    schemaVersion: 'aio-qa-verified-tree.v2',
    runId,
    verifiedAt: report.completedAt,
    profile,
    noCache,
    gateIds: results.map(result => result.id),
    manifestDigest: createHash('sha256').update(readFileSync(manifestPath)).digest('hex'),
    runnerDigest: fileDigest('scripts/qa-runner.mjs'),
    changeSource,
    counts,
    skips: counts.SKIP || 0,
    taskFiles: Object.fromEntries(changed.map((file) => [file, fileDigest(file)])),
    files: Object.fromEntries(allFiles.map((file) => [file, fileDigest(file)]))
  });
}

// P1265/E2-C6 P0 — 실패 배치 보존: 실패가 있으면 배치를 고정하고, 이 런이 그 배치의
// 모든 gate를 실제로 실행해 통과시켰을 때만 지운다(무관한 성공 런이 실패를 덮지 못함).
const failedIds = results.filter((result) => result.status === 'FAIL').map((result) => result.id);
const previousBatch = readJsonLogged(failedBatchPath, null, 'failed batch');
if (failedIds.length) {
  writeJsonAtomic(failedBatchPath, {
    schemaVersion: 'aio-qa-failed-batch.v1',
    runId,
    recordedAt: report.completedAt,
    profile,
    reportPath: runReportPath,
    gateIds: failedIds
  });
  console.log(`[qa] FAILED-BATCH preserved (${failedIds.length}): ${failedIds.join(', ')}`);
} else if (previousBatch) {
  const batchIds = previousBatch.gateIds || [];
  const covered = results.filter((result) => batchIds.includes(result.id));
  const resolved = batchIds.length > 0 && covered.length === batchIds.length && covered.every((result) => result.status === 'PASS' || result.status === 'CACHED');
  if (resolved) {
    try { unlinkSync(failedBatchPath); } catch { /* keep going; next rerun still sees it */ }
    console.log(`[qa] FAILED-BATCH resolved by this run (${previousBatch.runId || 'unknown'}) — cleared`);
  } else {
    console.log(`[qa] NOTE failed batch ${previousBatch.runId || 'unknown'} preserved: this run did not cover every gate in it`);
  }
}
console.log(`[qa] SUMMARY profile=${profile} run=${runId} groups=${selectedGroups.join(',')} pass=${counts.PASS || 0} cached=${counts.CACHED || 0} fail=${counts.FAIL || 0} skip=${counts.SKIP || 0}${counts.ADVISORY ? ` advisory=${counts.ADVISORY}` : ''} duration=${Math.round(report.durationMs / 100) / 10}s`);
console.log(`[qa] REPORT ${runReportPath}`);
console.log(`[qa] REPORT ${reportPath}`);
if (counts.FAIL) process.exit(1);
