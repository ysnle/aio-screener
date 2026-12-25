#!/usr/bin/env node
// Unified weekly hygiene, bundle/CSS optimization, and git worktree audit runner.
// Read-only by default — never mutates tracked files or removes dirty/unmerged worktrees.
// Usage:
//   node scripts/weekly-hygiene-routine.mjs [--markdown|--json] [--skip-dead-code] [--self-test]
//   node scripts/weekly-hygiene-routine.mjs --prune-safe   # prunes only missing (prunable) & clean-merged worktrees
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildWorkspaceState } from './workspace-state-lib.mjs';
import { collectAiOpsHealth } from './ai-ops-health.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));

export function parseWorktreePorcelain(text) {
  const entries = [];
  let current = null;
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      if (current) { entries.push(current); current = null; }
      continue;
    }
    if (line.startsWith('worktree ')) {
      if (current) entries.push(current);
      current = { path: line.slice('worktree '.length).trim(), head: null, branch: null, detached: false, prunable: false, prunableReason: null };
    } else if (current) {
      if (line.startsWith('HEAD ')) current.head = line.slice(5).trim();
      else if (line.startsWith('branch ')) current.branch = line.slice(7).trim().replace(/^refs\/heads\//, '');
      else if (line === 'detached') current.detached = true;
      else if (line.startsWith('prunable')) {
        current.prunable = true;
        current.prunableReason = line.slice('prunable'.length).trim() || 'missing';
      }
    }
  }
  if (current) entries.push(current);
  return entries;
}

export function classifyWorktree(entry, { isMain = false, exists = true, dirtyCount = 0, mergedIntoMain = false } = {}) {
  if (isMain) return 'main';
  if (entry.prunable || !exists) return 'prunable';
  if (dirtyCount > 0) return 'dirty';
  return mergedIntoMain ? 'clean-merged' : 'clean-unmerged';
}

function runCmd(cmd, cmdArgs, cwd = root) {
  const res = spawnSync(cmd, cmdArgs, { cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 120_000 });
  return { status: res.status ?? 1, stdout: res.stdout || '', stderr: res.stderr || '' };
}

function auditWorktrees() {
  const raw = runCmd('git', ['worktree', 'list', '--porcelain']);
  if (raw.status !== 0) return { ok: false, error: raw.stderr.trim() || 'git worktree list failed', counts: {}, items: [] };
  const parsed = parseWorktreePorcelain(raw.stdout);
  const normRoot = resolve(root).toLowerCase();
  const items = parsed.map((entry) => {
    const isMain = resolve(entry.path).toLowerCase() === normRoot;
    const exists = existsSync(entry.path);
    let dirtyCount = 0;
    let mergedIntoMain = false;
    if (!isMain && exists && !entry.prunable) {
      const st = runCmd('git', ['-C', entry.path, 'status', '--porcelain']);
      dirtyCount = st.status === 0 ? st.stdout.split(/\r?\n/).filter(Boolean).length : -1;
      if (entry.head) {
        const mb = runCmd('git', ['merge-base', '--is-ancestor', entry.head, 'main']);
        mergedIntoMain = mb.status === 0;
      }
    }
    const status = classifyWorktree(entry, { isMain, exists, dirtyCount: dirtyCount < 0 ? 1 : dirtyCount, mergedIntoMain });
    return { ...entry, status, dirtyCount, mergedIntoMain };
  });
  const counts = items.reduce((acc, item) => ({ ...acc, [item.status]: (acc[item.status] || 0) + 1 }), {});
  return { ok: true, total: items.length, counts, items };
}

function auditBootBudget() {
  const res = runCmd(process.execPath, ['scripts/ci-boot-bundle-budget-check.mjs', '--inputs', '15']);
  let summary = null;
  try { summary = JSON.parse(res.stdout); } catch { summary = null; }
  const topInputs = res.stderr.split(/\r?\n/)
    .map((line) => line.match(/^\s*(\d+)\s+(.+)$/))
    .filter(Boolean)
    .map((m) => ({ bytes: Number(m[1]), file: m[2].trim() }));
  return {
    ok: res.status === 0 && Boolean(summary?.ok),
    bootFiles: summary?.bootFiles ?? null,
    rawBytes: summary?.rawBytes ?? null,
    gzipBytes: summary?.gzipBytes ?? null,
    rawBudget: summary?.budget?.rawBytes ?? null,
    gzipBudget: summary?.budget?.gzipBytes ?? null,
    rawHeadroom: summary ? summary.budget.rawBytes - summary.rawBytes : null,
    gzipHeadroom: summary ? summary.budget.gzipBytes - summary.gzipBytes : null,
    classicRawBytes: summary?.classicBoot?.rawBytes ?? null,
    classicGzipBytes: summary?.classicBoot?.gzipBytes ?? null,
    topInputs: topInputs.slice(0, 10)
  };
}

function auditUnusedCss() {
  const res = runCmd(process.execPath, ['scripts/prune-unreferenced-css.mjs']);
  const match = res.stdout.match(/would remove:\s*(\d+)\s+rules,\s*(\d+)\s+selectors,\s*(\d+)\s+of\s+(\d+)\s+bytes/);
  return {
    ok: res.status === 0,
    rules: match ? Number(match[1]) : 0,
    selectors: match ? Number(match[2]) : 0,
    bytes: match ? Number(match[3]) : 0,
    totalCssBytes: match ? Number(match[4]) : 0
  };
}

function auditDeadCode() {
  if (args.has('--skip-dead-code')) return { skipped: true, ok: true, candidates: null, lines: null };
  const res = runCmd(process.execPath, ['scripts/dead-code.mjs', 'report']);
  const match = res.stdout.match(/candidates=(\d+)\s+lines=(\d+)/);
  return {
    ok: res.status === 0,
    candidates: match ? Number(match[1]) : 0,
    lines: match ? Number(match[2]) : 0
  };
}

export function formatMarkdown(report) {
  const lines = [
    `# AIO Weekly Hygiene & Optimization Report (${report.generatedAt.slice(0, 10)})`,
    '',
    `- **App Version**: \`${report.workspace.version}\` (${report.workspace.activeRoutes} routes, ${report.workspace.workflows} workflows, ${report.workspace.ciScripts} CI scripts)`,
    `- **Open QA Items**: ${report.workspace.openQaUniqueIds} unique IDs`,
    `- **Boot Module Bundle**: ${report.boot.rawBytes?.toLocaleString() ?? '?'} / ${report.boot.rawBudget?.toLocaleString() ?? '?'} B raw (headroom ${report.boot.rawHeadroom?.toLocaleString() ?? '?'} B), ${report.boot.gzipBytes?.toLocaleString() ?? '?'} / ${report.boot.gzipBudget?.toLocaleString() ?? '?'} B gzip (${report.boot.bootFiles ?? '?'} files)`,
    `- **Classic Boot Scripts**: ${report.boot.classicRawBytes?.toLocaleString() ?? '?'} B raw / ${report.boot.classicGzipBytes?.toLocaleString() ?? '?'} B gzip`,
    `- **Unused CSS**: ${report.css.rules} rules, ${report.css.selectors} selectors, ${report.css.bytes.toLocaleString()} bytes`,
    `- **Classic Dead Code**: ${report.deadCode.skipped ? 'skipped' : `${report.deadCode.candidates} candidates (${report.deadCode.lines} lines)`}`,
    `- **AI Operations Health**: ${report.aiOps ? `[${report.aiOps.status.toUpperCase()}] ${report.aiOps.screenReadings.verified}/${report.aiOps.screenReadings.total} readings verified (${report.aiOps.screenReadings.blocked} blocked), batch spend ${report.aiOps.activeMonth || 'n/a'} $${report.aiOps.budgetSummary.trackedBatchUsd.toFixed(4)} (${report.aiOps.budgetSummary.trackedBatchPercent}% of $${report.aiOps.budgetSummary.softTargetUsd} target)` : 'unavailable'}`,
    `- **Git Worktrees (${report.worktrees.total ?? 0})**: main=${report.worktrees.counts?.main || 0}, prunable=${report.worktrees.counts?.prunable || 0}, clean-merged=${report.worktrees.counts?.['clean-merged'] || 0}, clean-unmerged=${report.worktrees.counts?.['clean-unmerged'] || 0}, dirty=${report.worktrees.counts?.dirty || 0}`,
    ''
  ];
  if (report.boot.topInputs?.length) {
    lines.push('## Top Boot Module Inputs (Next Lazy-Split Candidates)', '');
    for (const item of report.boot.topInputs) lines.push(`- \`${item.file}\` — ${item.bytes.toLocaleString()} B`);
    lines.push('');
  }
  if (report.aiOps && (report.aiOps.alerts.length || report.aiOps.warnings.length)) {
    lines.push('## AI Operations & Token Efficiency Flags', '');
    for (const item of report.aiOps.alerts) lines.push(`- [ALERT] ${item}`);
    for (const item of report.aiOps.warnings) lines.push(`- [WARN] ${item}`);
    for (const item of report.aiOps.recommendations) lines.push(`- [TIP] ${item}`);
    lines.push('');
  }
  const safePrune = (report.worktrees.items || []).filter((w) => w.status === 'prunable' || w.status === 'clean-merged');
  const reviewKeep = (report.worktrees.items || []).filter((w) => w.status === 'dirty' || w.status === 'clean-unmerged');
  lines.push('## Worktree Classification', '');
  lines.push(`- **Safe to prune (prunable + clean-merged)**: ${safePrune.length}`);
  lines.push(`- **Keep / review first (dirty + clean-unmerged)**: ${reviewKeep.length}`);
  for (const w of reviewKeep.slice(0, 15)) {
    lines.push(`  - [${w.status}${w.dirtyCount > 0 ? `:${w.dirtyCount}` : ''}] \`${w.branch || 'detached'}\` (${w.path})`);
  }
  if (reviewKeep.length > 15) lines.push(`  - ... and ${reviewKeep.length - 15} more`);
  return lines.join('\n') + '\n';
}

function runSelfTest() {
  const sample = [
    'worktree C:/repo',
    'HEAD aaaaaaa',
    'branch refs/heads/main',
    '',
    'worktree C:/repo/.claude/worktrees/old',
    'HEAD bbbbbbb',
    'branch refs/heads/old',
    'prunable gitdir file points to non-existent location',
    ''
  ].join('\n');
  const parsed = parseWorktreePorcelain(sample);
  if (parsed.length !== 2 || !parsed[1].prunable || parsed[0].branch !== 'main') {
    throw new Error(`parseWorktreePorcelain failed: ${JSON.stringify(parsed)}`);
  }
  if (classifyWorktree(parsed[0], { isMain: true }) !== 'main') throw new Error('main classification failed');
  if (classifyWorktree(parsed[1], { exists: false }) !== 'prunable') throw new Error('prunable classification failed');
  if (classifyWorktree({ prunable: false }, { exists: true, dirtyCount: 2, mergedIntoMain: true }) !== 'dirty') throw new Error('dirty classification must never be safe-pruned');
  if (classifyWorktree({ prunable: false }, { exists: true, dirtyCount: 0, mergedIntoMain: false }) !== 'clean-unmerged') throw new Error('unmerged classification must never be safe-pruned');
  if (classifyWorktree({ prunable: false }, { exists: true, dirtyCount: 0, mergedIntoMain: true }) !== 'clean-merged') throw new Error('clean-merged classification failed');
  console.log('weekly-hygiene-routine self-test OK');
}

function main() {
  if (args.has('--self-test')) { runSelfTest(); return 0; }
  const startedMs = Date.now();
  const ws = buildWorkspaceState(root);
  const worktrees = auditWorktrees();
  const pruned = [];
  if (args.has('--prune-safe') && worktrees.ok) {
    runCmd('git', ['worktree', 'prune']);
    for (const item of worktrees.items) {
      if (item.status === 'clean-merged') {
        const res = runCmd('git', ['worktree', 'remove', item.path]);
        pruned.push({ path: item.path, branch: item.branch, ok: res.status === 0, detail: res.stderr.trim() || 'removed' });
      }
    }
  }
  const report = {
    schemaVersion: 'aio-weekly-hygiene.v1',
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - startedMs,
    workspace: {
      version: ws.application.version,
      activeRoutes: ws.application.activeRoutes,
      workflows: ws.workspace.workflows,
      ciScripts: ws.workspace.ciScripts,
      openQaUniqueIds: ws.workspace.qa?.uniqueOpenIds ?? null
    },
    boot: auditBootBudget(),
    css: auditUnusedCss(),
    deadCode: auditDeadCode(),
    aiOps: collectAiOpsHealth(root),
    worktrees: args.has('--prune-safe') ? auditWorktrees() : worktrees,
    ...(pruned.length ? { pruned } : {})
  };
  report.durationMs = Date.now() - startedMs;
  if (args.has('--json')) console.log(JSON.stringify(report, null, 2));
  else process.stdout.write(formatMarkdown(report));
  return report.boot.ok && report.css.ok && report.deadCode.ok && report.worktrees.ok ? 0 : 1;
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  process.exitCode = main();
}
