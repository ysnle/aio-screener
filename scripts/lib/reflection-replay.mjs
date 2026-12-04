// The data-replay axis of scripts/ci-reflection-sweep-check.mjs (--replay <n>): the clock matrix moves the clock over
// frozen data, so real data states (pre-market snapshot, mid-session, the Korean session done and the US not, a weekend,
// a report evening, a producer lagging) are never exercised. The data bot commits public-data/ about every 30 minutes;
// this module samples those commits across the history the clone holds (it never fetches or deepens), names each by its
// session phase from the product's own classifiers (src/domain/market/session/session-phase.js), and writes the
// artifacts as they stood at that commit into a directory the sweep reads instead of public-data/.
//
// git runs through spawnSync with an argument array (cmd.exe eats '^' in a shell string).
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { repoRoot } from './repo-fs.mjs';

const git = (args, { maxBuffer = 512 * 1024 * 1024, encoding = 'utf8' } = {}) => {
  const result = spawnSync('git', args, { cwd: repoRoot, maxBuffer, encoding: encoding === 'buffer' ? undefined : encoding });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${String(result.stderr || '').slice(0, 200)}`);
  return result.stdout;
};

// What the sweep and the rendered screens read (public-data/ paths). The large research stores (masters/, knowledge/,
// sec-fundamentals.json) are not data-state dependent and are read from the working tree.
const REPLAY_PATHS = ['public-data/*.json', 'public-data/company-profiles', 'public-data/freshness'];
const SKIP = new Set(['public-data/sec-fundamentals.json']);

/** Data commits (a public-data/ change of the market artifacts), newest first: [{ sha, ms, iso }], and the clone's span. */
export function dataCommits() {
  const out = git(['log', '--format=%H %cI', '--', 'public-data/screener.json', 'public-data/history.json', 'public-data/data.json', 'public-data/earnings-calendar.json']);
  const commits = out.trim().split('\n').filter(Boolean).map((line) => { const [sha, iso] = line.split(' '); return { sha, iso, ms: Date.parse(iso) }; }).filter((c) => Number.isFinite(c.ms));
  const shallow = String(git(['rev-parse', '--is-shallow-repository'])).trim() === 'true';
  const total = Number(String(git(['rev-list', '--count', 'HEAD'])).trim());
  return { commits, shallow, total, span: commits.length ? { from: commits.at(-1).iso, to: commits[0].iso } : null };
}

/** The phase of an instant: US and KRX phases from the product's classifiers, joined ("US after · KR closed"). */
export function phaseOf(ms, { usSessionPhase, krxSessionPhase }) {
  const us = usSessionPhase(ms), kr = krxSessionPhase(ms);
  // The first 3.5 hours after the bell are their own phase: history.json carries the Nasdaq 100 and SOX at the previous
  // close until then (git history 11/23–11/30: first own-session row 3.4–4.4 h after the close, S&P 500 0.4 h), so the
  // screens read the session before (market-story.js buildMarketOpening pendingSession). Half days follow their own close.
  const pending = us === 'after' && usSessionPhase(ms - PENDING_CLOSE_MS) === 'open';
  return `US ${pending ? 'after (closes pending)' : us} · KR ${kr}`;
}
const PENDING_CLOSE_MS = 3.5 * 3600000;

/**
 * n commits spread over the span with at least one per distinct phase found (the newest of each phase first, then evenly
 * spaced fill). Deterministic.
 */
export function sampleCommits(commits, n, phase) {
  const tagged = commits.map((c) => ({ ...c, phase: phase(c.ms) }));
  const picked = new Map();
  const phases = [...new Set(tagged.map((c) => c.phase))];
  for (const p of phases) { const c = tagged.find((x) => x.phase === p); if (c) picked.set(c.sha, c); }
  // The rest evenly spaced over the span (newest to oldest), skipping commits already taken.
  const fill = Math.max(0, n - picked.size);
  for (let k = 0; k < fill && tagged.length; k += 1) {
    let i = fill === 1 ? 0 : Math.round((k * (tagged.length - 1)) / (fill - 1));
    while (i < tagged.length && picked.has(tagged[i].sha)) i += 1;
    if (tagged[i]) picked.set(tagged[i].sha, tagged[i]);
  }
  return { sample: [...picked.values()].sort((a, b) => a.ms - b.ms), phases };
}

// A ustar reader: git archive writes 512-byte headers, the size in octal, the long-name pax header ('x') ahead of a file.
function* untar(buffer) {
  let at = 0, longName = null;
  while (at + 512 <= buffer.length) {
    const header = buffer.subarray(at, at + 512);
    if (header.every((b) => b === 0)) break;
    const field = (o, l) => header.subarray(o, o + l).toString('utf8').replace(/\0.*$/s, '');
    const size = parseInt(field(124, 12).trim() || '0', 8);
    const type = field(156, 1);
    const name = (field(345, 155) ? `${field(345, 155)}/` : '') + field(0, 100);
    const body = buffer.subarray(at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
    if (type === 'x') { const m = /\d+ path=([^\n]+)\n/.exec(body.toString('utf8')); longName = m ? m[1] : null; continue; }
    if (type === 'g') continue;
    if (type === '0' || type === '') { yield { name: longName || name, body }; }
    longName = null;
  }
}

/** Writes public-data/ as of `sha` under `dir` (dir/<path below public-data>). Returns the file count. */
/**
 * Why a commit's artifacts cannot be swept by today's readers, or null: the two the sweep cannot run without
 * (screener.json, the universe; history.json, the closes), each read through the current contract readers. An older
 * commit (June 2026 data commits carry data.json alone) is skipped and reported with the contract it fails, not run.
 * @param {{ expand: { expandScreenerArtifact: Function }, readHistoryRows: Function }} readers
 */
export function replayContractFailure(dir, { expand, readHistoryRows }) {
  const read = (file) => JSON.parse(readFileSync(join(dir, file), 'utf8'));
  for (const file of ['screener.json', 'history.json']) if (!existsSync(join(dir, file))) return `${file} absent at this commit (required: ${file === 'screener.json' ? 'the symbol universe' : 'the index closes'})`;
  try {
    const rows = expand.expandScreenerArtifact(read('screener.json'))?.data;
    if (!rows || !Object.keys(rows).length) return 'screener.json: expandScreenerArtifact (src/data/screener-extended.js) yields no rows (an older row shape)';
  } catch (error) { return `screener.json: expandScreenerArtifact threw (${String(error?.message || error).slice(0, 120)})`; }
  try {
    if (!readHistoryRows(read('history.json'))?.length) return 'history.json: readHistoryRows (src/domain/market/indices/history-rows.js) yields no rows (an older shape)';
  } catch (error) { return `history.json: readHistoryRows threw (${String(error?.message || error).slice(0, 120)})`; }
  return null;
}

export function extractAt(sha, dir) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const listed = String(git(['ls-tree', '--name-only', sha, 'public-data/'])).trim().split('\n').filter(Boolean);
  const paths = listed.filter((p) => !SKIP.has(p) && REPLAY_PATHS.some((pattern) => (pattern.endsWith('*.json') ? p.endsWith('.json') && !p.slice('public-data/'.length).includes('/') : p === pattern)));
  if (!paths.length) return 0;
  const tar = spawnSync('git', ['archive', '--format=tar', sha, '--', ...paths], { cwd: repoRoot, maxBuffer: 1024 * 1024 * 1024 });
  if (tar.status !== 0) throw new Error(`git archive ${sha}: ${String(tar.stderr || '').slice(0, 200)}`);
  let count = 0;
  for (const { name, body } of untar(tar.stdout)) {
    if (!name.startsWith('public-data/')) continue;
    const target = join(dir, name.slice('public-data/'.length));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, body);
    count += 1;
  }
  return count;
}
