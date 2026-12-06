#!/usr/bin/env node
// Workspace contract and the live header policy helper. v58.86 gate consolidation: the sections below were separate gates until v58.86. They check one subject, so one gate
// runs them in order; every section runs even when an earlier one fails, and the failure names the section.
import { runSections } from './lib/gate-sections.mjs';

await runSections('workspace-contract', [
// ── section workspace (was ci-workspace-contract-check.mjs) ──
['workspace', async () => {
const { existsSync, readFileSync, readdirSync } = await import('node:fs');
const { spawnSync } = await import('node:child_process');
const { dirname, join } = await import('node:path');
const { fileURLToPath } = await import('node:url');
const { createRequire } = await import('node:module');
const { buildWorkspaceState, canonicalTextBytes, renderCurrentState } = await import('./workspace-state-lib.mjs');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const exists = (path) => existsSync(join(root, path));
const errors = [];
const check = (label, condition, detail = '') => {
  if (!condition) errors.push(label + (detail ? `: ${detail}` : ''));
};

const state = buildWorkspaceState(root);
const expectedState = renderCurrentState(state);
// Byte equality of CURRENT-STATE.md / CONTEXT-CATALOG.json is owned by `generate-workspace-state.mjs --check`
// (preflight generated-state gate); asserting it here too produced a second, less actionable failure.
check('generated workspace byte accounting is checkout-newline invariant', canonicalTextBytes('alpha\nbeta\n') === canonicalTextBytes('alpha\r\nbeta\r\n'));
const renderedOperationsSection = expectedState.split('## Operations Boundary')[1]?.split('## Read Policy')[0] || '';
check('generated operations boundary pins no data-refresh-scoped timestamp', renderedOperationsSection.length > 0 && !/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(renderedOperationsSection), 'a data-refresh timestamp here makes preflight fail on every data promotion (R603/P1079)');
// The timestamp guard above missed a data-scoped VALUE. `operations.overall` flips between
// BLOCKED and OPERATOR_REQUIRED whenever the durable freshness changes, so pinning it made preflight
// fail after every scheduled data commit — and since Pages waits on CI, that alone stopped the site
// from deploying. Pin the shape of the boundary, never a value the bot rewrites.
const liveOverall = (() => {
  try { return String(JSON.parse(read('public-data/operations-status.json')).overall || ''); } catch (_) { return ''; }
})();
// Match the PINNED form (backticked), not any mention: explaining this rule in prose necessarily
// names the values it forbids.
check('P1160 generated operations boundary pins no data-refresh-scoped status value', !liveOverall || !renderedOperationsSection.includes('`' + liveOverall + '`'), `operations.overall is pinned as a value (${liveOverall}); it changes on every data promotion, so preflight would fail each cycle`);

for (const guide of ['AGENTS.md', 'CLAUDE.md']) {
  const text = read(guide);
  check(`${guide} points to generated current state`, /_context\/CURRENT-STATE\.md/.test(text));
  check(`${guide} avoids historical architecture constants`, !/(39,?000\+?|~32,?000|2\.2MB|21개 SPA|라우트 17개|R1~R18|204개 검증|버전 6곳)/i.test(text));
}
// v60.75: CLAUDE.md copies no version (bump-version no longer patches it); the version lives in generated CURRENT-STATE.md.
check('v60.75 root CLAUDE.md hard-codes no app version', !/\bv\d{2}\.\d{1,2}\b/.test(read('CLAUDE.md')));
// Ratchets (v60.75 workspace shrink): AGENTS.md is the one canonical guide, CLAUDE.md a pointer plus environment notes.
// Lower a limit when the file shrinks; raise one only with a reason written here.
check('root AGENTS.md stays below 12,000 bytes', Buffer.byteLength(read('AGENTS.md'), 'utf8') <= 12_000, `${Buffer.byteLength(read('AGENTS.md'), 'utf8')} bytes`);
check('root CLAUDE.md stays below 5,000 bytes', Buffer.byteLength(read('CLAUDE.md'), 'utf8') <= 5_000, `${Buffer.byteLength(read('CLAUDE.md'), 'utf8')} bytes`);

const requiredFrontmatter = ['CURRENT-STATE.md', 'RULES.md', 'BUG-POSTMORTEM.md', 'QA-CHECKLIST.md', 'KNOWLEDGE-BASE.md', 'CODE-MAP.md'];
for (const file of requiredFrontmatter) {
  const text = read(`_context/${file}`);
  check(`${file} has closed YAML frontmatter`, /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/.test(text));
}

const hookConfig = JSON.parse(read('.codex/hooks.json'));
const hookHandlers = Object.values(hookConfig.hooks || {}).flatMap((groups) => groups).flatMap((group) => group.hooks || []);
check('Codex hooks contain no Stop mutation path', !hookConfig.hooks?.Stop);
check('Codex hooks contain no automatic commit/deploy command', hookHandlers.every((handler) => !/(auto-commit|git\s+commit|git\s+push|\/deploy)/i.test(handler.command || '')));
check('Codex hooks use the cross-platform Node hook', hookHandlers.length >= 3 && hookHandlers.every((handler) => /scripts[\\/]agent-hook\.mjs/.test(handler.command || '')));
check('Codex hooks define Windows command overrides', hookHandlers.every((handler) => typeof handler.commandWindows === 'string' && /agent-hook\.mjs/.test(handler.commandWindows)));
check('Codex hooks do not invoke shell-only scripts', hookHandlers.every((handler) => !/\.sh(?:\s|$)/.test(handler.command || '') && !/\.sh(?:\s|$)/.test(handler.commandWindows || '')));
const hookScript = read('scripts/agent-hook.mjs');
check('agent hook parses one JSON object from stdin', /process\.stdin/.test(hookScript) && /JSON\.parse/.test(hookScript));
check('agent hook never commits or deploys', !/execFileSync\([^\n]*(?:commit|push|deploy)/i.test(hookScript));

const runHook = (mode, payload, environment = {}) => spawnSync(process.execPath, [join(root, 'scripts', 'agent-hook.mjs'), mode], {
  cwd: root,
  encoding: 'utf8',
  input: JSON.stringify(payload),
  env: { ...process.env, ...environment },
  timeout: 15_000
});
const safeHook = runHook('guard-command', { cwd: root, hook_event_name: 'PreToolUse', tool_input: { command: 'git status --short' } });
check('safe command hook fixture passes silently', safeHook.status === 0 && safeHook.stdout === '', safeHook.stderr);
const dangerousHook = runHook('guard-command', { cwd: root, hook_event_name: 'PreToolUse', tool_input: { command: 'git reset --hard HEAD' } });
// whole-tree discards are denied like reset --hard; a single-path checkout stays allowed.
for (const command of ['git checkout -- .', 'git restore .', 'git restore --worktree .', 'git restore -s HEAD .', 'git checkout -f', 'git clean -fd', 'git clean --force -d']) {
  const out = runHook('guard-command', { cwd: root, hook_event_name: 'PreToolUse', tool_input: { command } });
  check(`guard denies "${command}" (P1340)`, /"permissionDecision":"deny"/.test(out.stdout || ''));
}
// The reachability tooling lives in the repo (not a session scratchpad) and its splitter/remover stay correct.
const deadCodeSelfTest = spawnSync(process.execPath, [join(root, 'scripts', 'dead-code.mjs'), 'self-test'], { cwd: root, encoding: 'utf8', timeout: 15_000 });
check('dead-code tooling self-test passes (P1342)', deadCodeSelfTest.status === 0, deadCodeSelfTest.stderr);
// The guard matched one spelling per command; these forced pushes and whole-tree discards passed it.
for (const command of ['git push origin main --force', 'git push -f origin main', 'git push --force-with-lease', 'git push --force-with-lease=main origin main', 'git push origin +main', 'git -C . reset --hard HEAD', 'git restore --source=HEAD .', 'git -C . restore .']) {
  const out = runHook('guard-command', { cwd: root, hook_event_name: 'PreToolUse', tool_input: { command } });
  check(`guard denies "${command}" (v59.93)`, /"permissionDecision":"deny"/.test(out.stdout || ''));
}
// A push chained with ";" or "|" runs after a failed step (the v57.82 conflict-marker push).
for (const command of ['git merge origin/main; git push origin main', 'node scripts/qa-runner.mjs affected | tail -3; git push', 'git status | git push origin main']) {
  const out = runHook('guard-command', { cwd: root, hook_event_name: 'PreToolUse', tool_input: { command } });
  check(`guard denies "${command}" (v60.07)`, /"permissionDecision":"deny"/.test(out.stdout || ''));
}
for (const command of ['set -e && git push origin main 2>&1 | tail -3', 'git commit -m "merge; git push later" && git push', 'git fetch origin || git push origin main']) {
  const out = runHook('guard-command', { cwd: root, hook_event_name: 'PreToolUse', tool_input: { command } });
  check(`guard allows "${command}" (v60.07)`, !/deny/.test(out.stdout || ''));
}
for (const command of ['git push origin main', 'git push --follow-tags origin main', 'git push -u origin claude/thread', 'git reset --soft HEAD~1', 'git commit -m "notes" && git push', 'git push origin main\ngit log -f', 'git commit -m "fix: push origin main -f handling"']) {
  const out = runHook('guard-command', { cwd: root, hook_event_name: 'PreToolUse', tool_input: { command } });
  check(`guard allows "${command}" (v59.93)`, !/deny/.test(out.stdout || ''));
}
// A quoted +refspec is a forced push and an index-plus-worktree restore discards; an index-only restore just unstages.
for (const command of ['git push origin "+main"', "git push origin '+main'", 'git push origin "+HEAD:main"', 'git restore --staged --worktree .', 'git restore -SW .']) {
  const out = runHook('guard-command', { cwd: root, hook_event_name: 'PreToolUse', tool_input: { command } });
  check(`v59.94 guard denies ${JSON.stringify(command)}`, /"permissionDecision":"deny"/.test(out.stdout || ''));
}
for (const command of ['git restore --staged .', 'git restore -S .', 'git restore --source=HEAD --staged .', 'git push origin a+b', 'git push origin HEAD:main', 'git push origin HEAD:+main']) {
  const out = runHook('guard-command', { cwd: root, hook_event_name: 'PreToolUse', tool_input: { command } });
  check(`v59.94 guard allows ${JSON.stringify(command)}`, !/deny/.test(out.stdout || ''));
}
check('guard allows a single-path checkout (P1340)', !/deny/.test(runHook('guard-command', { cwd: root, hook_event_name: 'PreToolUse', tool_input: { command: 'git checkout -- js/aio-core.js' } }).stdout || ''));
let dangerousOutput = {};
try { dangerousOutput = JSON.parse(dangerousHook.stdout || '{}'); } catch { dangerousOutput = {}; }
check('destructive command hook fixture returns documented deny output', dangerousHook.status === 0 && dangerousOutput.hookSpecificOutput?.hookEventName === 'PreToolUse' && dangerousOutput.hookSpecificOutput?.permissionDecision === 'deny');
// post-edit warns, never blocks, on a control character in the edited file, using the one rule
// ci-control-char-check uses (scripts/lib/control-chars.mjs).
{
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  // Exercise hosts whose temporary-directory name includes ".codex".
  const dir = mkdtempSync(join(tmpdir(), 'aio.codex-hook-'));
  try {
    const dirty = join(dir, 'dirty.js');
    const clean = join(dir, 'clean.js');
    writeFileSync(dirty, `const re = /${String.fromCharCode(8)}cut${String.fromCharCode(8)}/;\n`);
    writeFileSync(clean, 'const re = /\\bcut\\b/;\t\r\n');
    const warned = runHook('post-edit', { cwd: root, hook_event_name: 'PostToolUse', tool_input: { file_path: dirty } });
    const quiet = runHook('post-edit', { cwd: root, hook_event_name: 'PostToolUse', tool_input: { file_path: clean } });
    check('v59.70 post-edit warns on a U+0008 in the edited file and does not block', warned.status === 0 && /control-character warning[^"]*line 1 U\+0008/.test(warned.stdout || '') && !/"deny"|"block"/.test(warned.stdout || ''), warned.stdout || warned.stderr);
    check('v59.70 post-edit stays silent on tab/CR/LF and a written \\b', quiet.status === 0 && quiet.stdout === '', quiet.stdout);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  check('v59.70 the hook and the gate share one control-character rule', hookScript.includes("import('./lib/control-chars.mjs')")
    && read('scripts/ci-control-char-check.mjs').includes("from './lib/control-chars.mjs'") && !/function isControlCode/.test(read('scripts/ci-control-char-check.mjs')));
}
const archiveHook = runHook('guard-edit', { cwd: root, hook_event_name: 'PreToolUse', tool_input: { command: '*** Update File: _archive/evidence.md' } });
let archiveOutput = {};
try { archiveOutput = JSON.parse(archiveHook.stdout || '{}'); } catch { archiveOutput = {}; }
check('archive edit hook fixture returns documented deny output', archiveOutput.hookSpecificOutput?.permissionDecision === 'deny');
const sessionHook = runHook('session-start', { cwd: root, hook_event_name: 'SessionStart', source: 'startup' });
let sessionOutput = {};
try { sessionOutput = JSON.parse(sessionHook.stdout || '{}'); } catch { sessionOutput = {}; }
check('SessionStart hook fixture injects generated current state', sessionHook.status === 0 && sessionOutput.hookSpecificOutput?.hookEventName === 'SessionStart' && String(sessionOutput.hookSpecificOutput?.additionalContext || '').includes(state.application.version));
// Cloud sessions are told whether setup is needed; local sessions get no cloud line. Browser revisions link to
// the newest installed revision of the same browser and nothing is planned when the pinned one exists.
const cloudOff = runHook('session-start', { cwd: root, hook_event_name: 'SessionStart' }, { CLAUDE_CODE_REMOTE: '' });
const cloudOn = runHook('session-start', { cwd: root, hook_event_name: 'SessionStart' }, { CLAUDE_CODE_REMOTE: 'true' });
check('v59.56 SessionStart mentions cloud setup only in a cloud session', !/Cloud session:/.test(cloudOff.stdout) && /Cloud session: /.test(cloudOn.stdout), cloudOn.stderr);
const { planBrowserLinks } = await import('./cloud-session-setup.mjs');
const plannedLinks = planBrowserLinks([{ name: 'chromium-headless-shell', revision: '1248' }, { name: 'chromium', revision: '1243' }, { name: 'ffmpeg', revision: '1013' }],
  ['chromium-1243', 'chromium_headless_shell-1200', 'chromium_headless_shell-1243', 'ffmpeg']);
check('v59.56 cloud setup links only missing revisions to the newest installed one', JSON.stringify(plannedLinks) === JSON.stringify([{ link: 'chromium_headless_shell-1248', target: 'chromium_headless_shell-1243' }]), JSON.stringify(plannedLinks));
const unrelatedPostEdit = runHook('post-edit', { cwd: root, hook_event_name: 'PostToolUse', tool_input: { command: '*** Update File: notes.txt\n@@\n+Document the version.json format.' } });
check('unrelated PostToolUse hook fixture passes silently', unrelatedPostEdit.status === 0 && unrelatedPostEdit.stdout === '', unrelatedPostEdit.stderr);
const advisoryPostEdit = runHook(
  'post-edit',
  { cwd: root, hook_event_name: 'PostToolUse', tool_input: { command: '*** Update File: AGENTS.md' } },
  { AIO_HOOK_GATE_TIMEOUT_MS: '1' }
);
let advisoryOutput = {};
try { advisoryOutput = JSON.parse(advisoryPostEdit.stdout || '{}'); } catch { advisoryOutput = {}; }
check('PostToolUse fixture defers QA to task closeout without blocking the edit', advisoryPostEdit.status === 0 && /^AIO closeout reminder:/.test(String(advisoryOutput.systemMessage || '')), advisoryPostEdit.stderr || advisoryPostEdit.stdout);

// Every fixture above uses the Codex apply_patch shape, where the patch
// text arrives in `tool_input.command`. Claude Code's Edit/Write tools send
// `tool_input.file_path` and no `command` key, so a hook that reads only
// `command` passed every Codex fixture while being completely inert on Claude.
// These fixtures pin the Claude payload shape so that regression cannot return.
const claudeArchiveGuard = runHook('guard-edit', { cwd: root, hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: '_archive/evidence.md', old_string: 'a', new_string: 'b' } });
let claudeArchiveOutput = {};
try { claudeArchiveOutput = JSON.parse(claudeArchiveGuard.stdout || '{}'); } catch { claudeArchiveOutput = {}; }
check('Claude file_path edit fixture denies archive mutation', claudeArchiveGuard.status === 0 && claudeArchiveOutput.hookSpecificOutput?.permissionDecision === 'deny', claudeArchiveGuard.stderr);
const claudeBackupGuard = runHook('guard-edit', { cwd: root, hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: '_backup/index.html', content: 'x' } });
let claudeBackupOutput = {};
try { claudeBackupOutput = JSON.parse(claudeBackupGuard.stdout || '{}'); } catch { claudeBackupOutput = {}; }
check('Claude file_path write fixture denies backup mutation', claudeBackupOutput.hookSpecificOutput?.permissionDecision === 'deny');
const claudeSafeGuard = runHook('guard-edit', { cwd: root, hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: 'src/app/bootstrap.js', old_string: 'a', new_string: 'b' } });
check('Claude file_path edit fixture allows normal source edits', claudeSafeGuard.status === 0 && claudeSafeGuard.stdout === '', claudeSafeGuard.stderr);
const claudeAdvisory = runHook('post-edit', { cwd: join(root, 'scripts'), hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: '../_context/RULES.md', old_string: 'a', new_string: 'b' } });
let claudeAdvisoryOutput = {};
try { claudeAdvisoryOutput = JSON.parse(claudeAdvisory.stdout || '{}'); } catch { claudeAdvisoryOutput = {}; }
check('Claude file_path post-edit fixture flags workspace surfaces', claudeAdvisory.status === 0 && /^AIO closeout reminder:/.test(String(claudeAdvisoryOutput.systemMessage || '')), claudeAdvisory.stderr || claudeAdvisory.stdout);
const claudeVersionAdvisory = runHook('post-edit', { cwd: root, hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: 'sw.js', old_string: 'a', new_string: 'b' } });
let claudeVersionOutput = {};
try { claudeVersionOutput = JSON.parse(claudeVersionAdvisory.stdout || '{}'); } catch { claudeVersionOutput = {}; }
check('Claude file_path post-edit fixture flags version surfaces', /^AIO closeout reminder:/.test(String(claudeVersionOutput.systemMessage || '')));
const claudeNoise = runHook('post-edit', { cwd: root, hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: 'notes.txt', old_string: 'a', new_string: 'b' } });
check('Claude file_path post-edit fixture stays silent on unrelated files', claudeNoise.status === 0 && claudeNoise.stdout === '', claudeNoise.stderr);

const claudeSettings = JSON.parse(read('.claude/settings.json'));
const claudeCommands = Object.values(claudeSettings.hooks || {})
  .flatMap((groups) => groups)
  .flatMap((group) => group.hooks || [])
  .map((handler) => String(handler.command || ''));
check('Claude hooks wire the same guard modes as Codex', ['guard-command', 'guard-edit', 'post-edit', 'session-start'].every((mode) => claudeCommands.some((entry) => entry.includes('$CLAUDE_PROJECT_DIR/scripts/agent-hook.mjs') && new RegExp(`agent-hook\\.mjs"? ${mode}\\b`).test(entry))));
check('Claude hooks contain no automatic commit/deploy command', claudeCommands.every((entry) => !/(auto-commit|git\s+commit|git\s+push|\/deploy)/i.test(entry)));
check('Claude SessionStart hook receives the generated preflight', claudeCommands.some((entry) => /agent-hook\.mjs"? session-start/.test(entry)));

for (const dir of ['.codex/hooks', '.claude/hooks']) {
  const shellFiles = exists(dir) ? readdirSync(join(root, dir)).filter((name) => name.endsWith('.sh')) : [];
  check(`${dir} contains no legacy shell hooks`, shellFiles.length === 0, shellFiles.join(', '));
}

check('agent profile source exists', exists('architecture/agent-profiles.json'));
check('agent profile generator exists', exists('scripts/sync-agent-profiles.mjs'));
check('skill eval fixtures exist', exists('architecture/skill-eval-cases.json'));
check('skill eval fixture gate exists', read('scripts/ci-skill-contract-check.mjs').includes("['skill-evals'"));
check('portable Codex skill discovery surface is materialized', exists('.agents/skills/knowledge-lint/SKILL.md'));
for (const file of ['.codex/agents/accessibility-auditor.toml', '.codex/agents/code-reviewer.toml', '.codex/agents/performance-analyzer.toml', '.codex/agents/qa-auditor.toml', '.claude/agents/accessibility-auditor.md', '.claude/agents/code-reviewer.md', '.claude/agents/performance-analyzer.md', '.claude/agents/qa-auditor.md']) {
  const text = read(file);
  check(`${file} reads generated current state`, /_context\/CURRENT-STATE\.md/.test(text));
  check(`${file} has no frozen model or historical count`, !/(model:\s*sonnet|model\s*=|39,?000|21개|204개|R1~R18|버전 6곳)/i.test(text));
}

const ci = read('.github/workflows/ci.yml');
const qaPipeline = JSON.parse(read('architecture/qa-pipeline.json'));
const qaScripts = Object.values(qaPipeline.groups || {}).flatMap((group) => group.gates || []).map((gate) => gate.script);
check('push/PR CI runs the canonical QA manifest', /qa-runner\.mjs/.test(ci) && /--group preflight/.test(ci));
check('push/PR CI runs workspace contract', qaScripts.includes('scripts/ci-workspace-contract-check.mjs'));
check('push/PR CI runs knowledge lint', qaScripts.includes('scripts/ci-knowledge-lint-check.mjs'));
check('push/PR CI runs skill eval fixtures', qaScripts.includes('scripts/ci-skill-contract-check.mjs'));
check('push/PR CI runs reference curriculum boundary contract', qaScripts.includes('scripts/ci-service-worker-cache-policy-check.mjs') && read('scripts/ci-service-worker-cache-policy-check.mjs').includes("['reference-curriculum'"));
check('failure escalation workflow exists', exists('.github/workflows/operations-alert.yml'));
const operationsAlert = read('.github/workflows/operations-alert.yml');
check('operations alert monitors each required workflow', ['CI', 'Data freshness watchdog'].every((name) => operationsAlert.includes(`'${name}'`)));
// workflow_run matches by name, so a monitored name with no workflow behind it (a deleted or renamed file) is silently dead.
const workflowNames = new Set(readdirSync(join(root, '.github/workflows')).filter((file) => /\.ya?ml$/.test(file))
  .map((file) => read(`.github/workflows/${file}`).match(/^name:\s*['"]?(.+?)['"]?\s*$/m)?.[1]).filter(Boolean));
const monitoredNames = [...(operationsAlert.match(/^\s+workflows:\s*\[([^\]]*)\]/m)?.[1] || '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
const deadMonitored = monitoredNames.filter((name) => !workflowNames.has(name));
check(`operations alert monitors only workflows that exist (${monitoredNames.length} monitored; dead: ${deadMonitored.join(', ') || 'none'})`, monitoredNames.length > 0 && deadMonitored.length === 0);
check('v57.92 W04 operations alert serializes per workflow, not in one global pending slot', /group: aio-operations-alert-\$\{\{ github\.event\.workflow\.name \|\| github\.event\.workflow_run\.name \}\}/.test(operationsAlert));
// Keyed by the workflow, not the run-name, so a dispatched 'Refresh market data · scheduler' run closes the same issue.
check('v59.78 operations alert keys issues by workflow name, not run-name', /const workflow = context\.payload\.workflow\?\.name \|\| run\.name;/.test(operationsAlert));
check('operations alert deduplicates one issue by workflow marker', /aio-operations-alert:\$\{workflow\}/.test(operationsAlert) && /listForRepo/.test(operationsAlert) && /includes\(marker\)/.test(operationsAlert));
check('operations alert threshold matches the two-consecutive-failure SLO', /consecutiveFailures\s*=\s*1/.test(operationsAlert) && /consecutiveFailures\s*<\s*2/.test(operationsAlert) && /candidate\.conclusion === 'success'/.test(operationsAlert));
check('operations alert updates failures without duplicate-comment spam and closes matching recovery', /state:\s*'open'/.test(operationsAlert) && /listComments/.test(operationsAlert) && /failureSignature/.test(operationsAlert) && /sameSignatureSeen/.test(operationsAlert) && /reopened/.test(operationsAlert) && /signatureChanged/.test(operationsAlert) && !/Still failing:/.test(operationsAlert) && /state:\s*'closed'/.test(operationsAlert) && /if \(succeeded\)/.test(operationsAlert));
check('operations alert body carries failed jobs/gates and a stable signature', /failedGateSummary/.test(operationsAlert) && /Failure signature:/.test(operationsAlert) && /aio-operations-alert-signature/.test(operationsAlert));
// Execute the actual github-script with injected APIs; no GitHub issue is written.
{
  const script = operationsAlert.split('          script: |\n')[1].split('\n').map(line => line.replace(/^            /, '')).join('\n');
  const execute = new (Object.getPrototypeOf(async function () {}).constructor)('github', 'context', 'core', 'require', script);
  const run = { id: 9, workflow_id: 1, name: 'CI', head_branch: 'main', event: 'push', conclusion: 'failure', updated_at: '2026-10-10T12:00:00Z', head_repository: { full_name: 'ysnle/aio-screener' } };
  async function scenario(current, runs, stepName = 'first', jobsFor = null, existing = null, workflowName = null) {
    const mutations = [];
    let jobReads = 0;
    const github = { rest: { actions: {
      listWorkflowRuns: async () => ({ data: { workflow_runs: runs } }),
      listJobsForWorkflowRun: () => { jobReads++; return 'jobs'; }
    }, issues: {
      getLabel: async () => ({}), listForRepo: () => 'issues', listComments: () => 'comments',
      create: async input => mutations.push(input), createComment: async input => mutations.push(input), update: async input => mutations.push(input)
    } }, paginate: async (method, params) => {
      if (method === github.rest.issues.listForRepo) return existing ? [existing] : [];
      if (method !== github.rest.actions.listJobsForWorkflowRun) return [];
      jobReads++;
      if (jobsFor) return jobsFor(params.run_id);
      return [{ name: 'Shared long job prefix '.repeat(8), conclusion: 'failure', steps: [{ name: stepName, conclusion: 'failure' }] }];
    } };
    await execute(github, { payload: { workflow_run: current, ...(workflowName ? { workflow: { name: workflowName } } : {}) }, repo: { owner: 'ysnle', repo: 'aio-screener' } }, { info() {} }, createRequire(import.meta.url));
    return { mutations, jobReads };
  }
  const history = [run, { ...run, id: 8, updated_at: '2026-10-10T11:00:00Z' }];
  const first = await scenario(run, history, 'first');
  const second = await scenario(run, history, 'second');
  const signature = result => result.mutations[0]?.body?.match(/aio-operations-alert-signature:([a-f0-9]+)/)?.[1];
  check('P1598 failures after a shared prefix have distinct full-content signatures', signature(first)?.length === 64 && signature(first) !== signature(second));
  const stale = await scenario({ ...run, id: 8 }, history);
  const skipped = await scenario({ ...run, conclusion: 'skipped' }, history);
  const recovered = await scenario({ ...run, conclusion: 'success' }, [{ ...run, conclusion: 'success' }]);
  check('P1598 stale/skipped completions cannot mutate alerts and success skips failed-job reads', !stale.mutations.length && !skipped.mutations.length && !recovered.jobReads);
  // Pipeline redesign: a refresh run whose cadence gate skipped every work job observed nothing — it neither closes the
  // open alert as recovered nor breaks the failure streak (weekend red-CI stalls used to close their own alert).
  const refresh = { ...run, name: 'Refresh market data' };
  const marker = { number: 7, state: 'open', body: '<!-- aio-operations-alert:Refresh market data -->' };
  const skipJobs = () => [{ name: 'cadence', conclusion: 'success', steps: [] }, { name: 'refresh', conclusion: 'skipped', steps: [] }, { name: 'converge', conclusion: 'skipped', steps: [] }];
  const failJobs = () => [{ name: 'cadence', conclusion: 'success', steps: [] }, { name: 'refresh', conclusion: 'failure', steps: [{ name: 'converge', conclusion: 'failure' }] }];
  const quiet = await scenario({ ...refresh, conclusion: 'success' }, [{ ...refresh, conclusion: 'success' }], 'first', skipJobs, marker);
  check('P1598 a refresh run that skipped every work job does not close the open alert', !quiet.mutations.length);
  const worked = await scenario({ ...refresh, conclusion: 'success' }, [{ ...refresh, conclusion: 'success' }], 'first', failJobs, marker);
  check('P1598 a refresh run that did work still closes the alert as recovered', worked.mutations.some((m) => m.state === 'closed'));
  // Pipeline audit OPS-01: a Pages run that skipped the deploy (main moved on) keeps the alert; a verified deploy closes it.
  const pages = { ...run, name: 'Deploy GitHub Pages' };
  const pagesMarker = { number: 8, state: 'open', body: '<!-- aio-operations-alert:Deploy GitHub Pages -->' };
  const pagesJob = (verify) => () => [{ name: 'deploy', conclusion: 'success', steps: [{ name: 'Deploy to GitHub Pages', conclusion: verify }, { name: 'Verify released Pages and all external planes', conclusion: verify }] }];
  const pagesSkip = await scenario({ ...pages, conclusion: 'success' }, [{ ...pages, conclusion: 'success' }], 'first', pagesJob('skipped'), pagesMarker);
  const pagesDone = await scenario({ ...pages, conclusion: 'success' }, [{ ...pages, conclusion: 'success' }], 'first', pagesJob('success'), pagesMarker);
  check('v58.77 OPS-01 a Pages success without a verified deploy keeps the alert; a verified deploy closes it', !pagesSkip.mutations.length && pagesDone.mutations.some((m) => m.state === 'closed'));
  const ciMarker = { number: 4, state: 'open', body: '<!-- aio-operations-alert:CI -->' };
  const okRun = { ...run, conclusion: 'success' };
  const lonePass = await scenario(okRun, [okRun, { ...run, id: 8, updated_at: '2026-10-10T11:00:00Z' }], 'first', null, ciMarker);
  const secondPass = await scenario(okRun, [okRun, { ...okRun, id: 8, updated_at: '2026-10-10T11:00:00Z' }, { ...run, id: 7, updated_at: '2026-10-10T10:00:00Z' }], 'first', null, ciMarker);
  check('v58.84 a lone pass after a failure keeps the alert open and silent; a second consecutive pass closes it', !lonePass.mutations.length && secondPass.mutations.some((m) => m.state === 'closed'));
  const streak = await scenario(refresh, [refresh, { ...refresh, id: 8, conclusion: 'success', updated_at: '2026-10-10T11:30:00Z' }, { ...refresh, id: 7, updated_at: '2026-10-10T11:00:00Z' }], 'first', (id) => (id === 8 ? skipJobs() : failJobs()));
  check('P1598 a skip run between two refresh failures does not break the failure streak', streak.mutations.some((m) => /Consecutive failures observed in latest 100 main runs: \*\*2\*\*/.test(m.body || '')));
  // The Worker's dispatches carry the run-name 'Refresh market data · scheduler' while the alert key is the workflow
  // name; the streak filtered runs on that name, so two scheduler failures in a row counted as one and opened nothing.
  const scheduled = { ...refresh, name: 'Refresh market data · scheduler', run_started_at: '2026-10-10T12:00:00Z' };
  const schedulerStreak = await scenario(scheduled, [scheduled, { ...scheduled, id: 8, run_started_at: '2026-10-10T11:30:00Z', updated_at: '2026-10-10T11:37:00Z' }], 'first', failJobs, null, 'Refresh market data');
  check('v60.18 two consecutive scheduler-dispatched refresh failures open the workflow alert', schedulerStreak.mutations.some((m) => /Consecutive failures observed in latest 100 main runs: \*\*2\*\*/.test(m.body || '') && /aio-operations-alert:Refresh market data -->/.test(m.body || '')), JSON.stringify(schedulerStreak.mutations.map((m) => (m.body || '').slice(0, 80))));
}
check('operations alert does not mutate source or dispatch deployments', !/(contents:\s*write|git\s+(?:commit|push)|createWorkflowDispatch|deploy-pages)/i.test(operationsAlert));
const liveInvariant = read('scripts/ci-live-invariant-check.mjs');
const watchdog = read('.github/workflows/data-watchdog.yml');
check('live invariant keeps an explicit strict header mode', /LIVE_HEADER_POLICY/.test(liveInvariant) && /enforce/.test(liveInvariant));
check('GitHub Pages default treats unavailable response headers as operator-owned', /resolveLiveHeaderPolicy/.test(liveInvariant) && exists('scripts/live-header-policy.mjs'));
check('data watchdog declares the GitHub Pages header policy', /LIVE_HEADER_POLICY:\s*operator-required/.test(watchdog));
check('header limitations cannot silently become publication-ready', /OPERATOR_REQUIRED|PUBLIC_DEPLOY.*OPERATOR_REQUIRED/s.test(liveInvariant));
check('live header policy has a deterministic behavior gate', qaScripts.includes('scripts/ci-workspace-contract-check.mjs') && read('scripts/ci-workspace-contract-check.mjs').includes("['live-header-policy'"));

// The no-auto-commit policy is enforced in code above (hook config and agent-hook.mjs never commit,
// push or deploy). Its prose is required only in its canonical home (AGENTS.md) and the Codex hook config;
// CLAUDE.md and OPERATOR-RUNBOOK.md may restate or drop it freely when compressed.
const noAutoCommitSurfaces = ['AGENTS.md', '.codex/hooks.json'];
for (const file of noAutoCommitSurfaces) {
  const text = read(file);
  check(`${file} forbids automatic commit/deploy`, /automatic commit|자동 커밋|auto-commit|never commit|commit.*explicit|커밋.*명시/i.test(text));
}

if (errors.length) {
  console.error('Workspace contract check failed:');
  errors.forEach((error) => console.error(` - ${error}`));
  process.exit(1);
}
console.log(`Workspace contract OK: ${state.application.version}, ${state.workspace.contextDocuments} context docs, ${state.workspace.skills} skills, ${state.workspace.agentProfiles} agent profiles, ${state.workspace.workflows} workflows.`);
}, 'code'],
// ── section live-header-policy (was ci-live-header-policy-contract-check.mjs) ──
['live-header-policy', async () => {
const { evaluateLiveHeader, resolveLiveHeaderPolicy } = await import('./live-header-policy.mjs');

const errors = [];
const check = (label, condition) => { if (!condition) errors.push(label); };

check('GitHub Pages defaults to operator-required', resolveLiveHeaderPolicy('https://example.github.io/app') === 'operator-required');
check('custom origins default to enforce', resolveLiveHeaderPolicy('https://markets.example.com') === 'enforce');
check('explicit enforce overrides GitHub Pages default', resolveLiveHeaderPolicy('https://example.github.io/app', 'enforce') === 'enforce');
check('missing GitHub Pages header is an operator warning', evaluateLiveHeader('operator-required', '', 'nosniff').outcome === 'WARN');
check('missing enforced header is a failure', evaluateLiveHeader('enforce', '', 'nosniff').outcome === 'FAIL');
check('matching enforced header passes', evaluateLiveHeader('enforce', 'nosniff', 'nosniff').outcome === 'PASS');

if (errors.length) {
  console.error('Live header policy contract failed:');
  errors.forEach((error) => console.error(` - ${error}`));
  process.exit(1);
}

console.log('Live header policy contract OK: github.io=operator-required/WARN, custom=enforce/FAIL, matching=PASS.');
}, 'code'],
]);
