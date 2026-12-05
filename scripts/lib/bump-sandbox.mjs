// Runs scripts/bump-version.mjs on a throwaway copy of the files it may touch and reports what changed, so a gate can
// assert the bump's write set without bumping the working tree. The copy holds the R1 surfaces, scripts/lib, every
// public-data/*.json under 512 KB (the producers' artifacts a version rewrite could reach; operations-status.json is one)
// and a no-op generate-workspace-state.mjs (the generator reads the whole repository and is not what is checked).
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const BUMP_SANDBOX_FILES = Object.freeze([
  'index.html', 'js/aio-core.js', 'sw.js', 'version.json', 'CHANGELOG.md', 'public-config.json',
  'architecture/asset-manifest.json', 'architecture/release-manifest.json', 'architecture/operations-slo.json',
  'architecture/visual-state-matrix.json', 'architecture/public-readiness.json', 'worker/wrangler.proxy.toml'
]);
const PUBLIC_DATA_MAX_BYTES = 512 * 1024;

function listFiles(dir, base = dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listFiles(full, base));
    else out.push(full.slice(base.length + 1).replace(/\\/g, '/'));
  }
  return out;
}

/** The release after `version` (v60.85 -> v60.86, v60.99 -> v61.01), as bump-version accepts it. */
export function followingVersion(version) {
  const match = /^v(\d+)(?:\.(\d{1,2}))?$/.exec(String(version || ''));
  if (!match) throw new Error(`unusable version: ${version}`);
  const patch = Number(match[2] || 0);
  return patch >= 99 ? `v${Number(match[1]) + 1}.01` : `v${match[1]}.${String(patch + 1).padStart(2, '0')}`;
}

/**
 * Copies the files from `dataRoot` and the bump script with its scripts/lib from `scriptRoot` (the same tree unless a
 * check replays an older script), runs the bump to the following version and returns
 * { status, output, changed: [relative paths whose bytes differ], publicData: [the public-data files copied] }.
 */
export function runBumpInSandbox({ dataRoot, scriptRoot = dataRoot } = {}) {
  const sandbox = mkdtempSync(join(tmpdir(), 'aio-bump-sandbox-'));
  try {
    const copy = (from, rel) => { const to = join(sandbox, rel); mkdirSync(dirname(to), { recursive: true }); cpSync(join(from, rel), to, { recursive: true }); };
    for (const rel of BUMP_SANDBOX_FILES) if (existsSync(join(dataRoot, rel))) copy(dataRoot, rel);
    const publicData = readdirSync(join(dataRoot, 'public-data'))
      .filter((name) => name.endsWith('.json') && statSync(join(dataRoot, 'public-data', name)).size < PUBLIC_DATA_MAX_BYTES)
      .map((name) => `public-data/${name}`);
    for (const rel of publicData) copy(dataRoot, rel);
    copy(scriptRoot, 'scripts/bump-version.mjs');
    copy(scriptRoot, 'scripts/lib');
    writeFileSync(join(sandbox, 'scripts/generate-workspace-state.mjs'), '// sandbox stand-in: the bump write set is what is checked\n');
    const before = new Map(listFiles(sandbox).map((rel) => [rel, readFileSync(join(sandbox, rel))]));
    const version = JSON.parse(readFileSync(join(sandbox, 'version.json'), 'utf8')).version;
    const result = spawnSync(process.execPath, [join(sandbox, 'scripts/bump-version.mjs'), followingVersion(version)], { cwd: sandbox, encoding: 'utf8' });
    const changed = listFiles(sandbox).filter((rel) => !before.has(rel) || !before.get(rel).equals(readFileSync(join(sandbox, rel))));
    return { status: result.status, output: `${result.stdout || ''}${result.stderr || ''}`, changed, publicData };
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
}
