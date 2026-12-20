#!/usr/bin/env node
// Skill contract and skill eval fixtures. v58.86 gate consolidation: the sections below were separate gates until v58.86. They check one subject, so one gate
// runs them in order; every section runs even when an earlier one fails, and the failure names the section.
import { runSections } from './lib/gate-sections.mjs';

await runSections('skill-contract', [
// ── section skill-contract (was ci-skill-contract-check.mjs) ──
['skill-contract', async () => {
const { existsSync, readdirSync, readFileSync } = await import('node:fs');
const { dirname, join, relative } = await import('node:path');
const { fileURLToPath } = await import('node:url');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const exists = (path) => existsSync(join(root, path));
const walk = (dir) => {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
};

const errors = [];
const check = (label, condition, detail = '') => {
  if (!condition) errors.push(label + (detail ? ': ' + detail : ''));
};

// R681: exercise the driver without a browser or a paid endpoint.
const { default: panel } = await import('../.claude/skills/verify-aio/scripts/features/ai-panel.mjs');
const { protectAi } = await import('../.claude/skills/verify-aio/scripts/lib/drive.mjs');
for (const sendAi of [false, true]) {
  let presses = 0;
  const page = {
    $$eval: async () => 0, fill: async () => {}, press: async () => { presses++; },
    waitForFunction: async () => {}, evaluate: async () => 'fixture'
  };
  await panel.steps[2][1](page, { baseUrl: 'https://ysnle.github.io/aio-screener/', sendAi, context: { on() {} } });
  check('R681 only explicit AI drive submits to a reachable Worker', presses === Number(sendAi));
}
let blocked = false;
await protectAi({ route: async (matches, handler) => {
  if (matches(new URL('https://worker.invalid/ai?x=1'))) await handler({ abort() { blocked = true; } });
}}, false);
check('R681 default drive intercepts AI before navigation', blocked);

const skills = [
  'bug-fix',
  'data-refresh',
  'integrate',
  'knowledge-lint',
  'post-edit-qa',
  'verify-aio',
  'model-check',
  'deepen'
];
const referencesForSkill = {
  'bug-fix': ['references/workflow.md'],
  'data-refresh': ['references/inventory.md', 'references/workflow.md', 'references/source-policy.md'],
  integrate: ['references/workflow.md', 'references/framework-extraction.md'],
  'knowledge-lint': ['references/workflow.md'],
  'post-edit-qa': ['references/tiers.md', 'references/report-contract.md', 'references/scope-matrix.md', 'references/design-review.md'],
  'verify-aio': ['features/README.md', 'scripts/verify-aio.mjs']
};

check('skill directory is .claude/skills', exists('.claude/skills'));
check('shared operating contract exists', exists('.claude/skills/_shared/operating-contract.md'));
check('command directory exists', exists('.claude/commands'));
check('agent mirror sync script exists', exists('scripts/sync-agent-skills.mjs'));
check('generated current state exists', exists('_context/CURRENT-STATE.md'));
check('skill eval fixture exists', exists('architecture/skill-eval-cases.json'));
check('skill eval fixture gate exists', read('scripts/ci-skill-contract-check.mjs').includes("['skill-evals'"));

const sharedContract = read('.claude/skills/_shared/operating-contract.md');
check('v60.75 shared contract routes through AGENTS.md', sharedContract.includes('AGENTS.md'));
check('shared contract links generated state', sharedContract.includes('_context/CURRENT-STATE.md'));
check('R1 shared version command resolves to its owner', /node\s+scripts\/bump-version\.mjs\b/.test(sharedContract) && exists('scripts/bump-version.mjs'));
check('shared contract owns skill gates', sharedContract.includes('ci-skill-contract-check.mjs') && sharedContract.includes('ci-workflow-compaction-check.mjs'));

for (const skill of skills) {
  const skillPath = `.claude/skills/${skill}/SKILL.md`;
  check(`skill exists: ${skill}`, exists(skillPath));
  if (!exists(skillPath)) continue;

  const text = read(skillPath);
  const lineCount = text.split(/\r?\n/).length;
  const byteCount = Buffer.byteLength(text, 'utf8');
  check(`skill frontmatter name matches: ${skill}`, new RegExp(`^name:\\s*${skill}\\s*$`, 'm').test(text));
  check(`skill frontmatter description exists: ${skill}`, /^description:\s*.+$/m.test(text));
  check(`skill has no frozen contract version: ${skill}`, !/AIO Skill Operating Contract v\d/.test(text));
  check(`skill links shared contract: ${skill}`, /\.claude\/skills\/_shared\/operating-contract\.md/.test(text));
  check(`skill is a concise router: ${skill}`, lineCount <= 90, `${lineCount} lines`);
  check(`skill stays below compaction threshold: ${skill}`, byteCount <= 12000, `${byteCount} bytes`);
  const ids = [...text.matchAll(/^\|\s*([A-Z]+\d+)\s*\|/gm)].map(match => match[1]);
  check('Unique evaluation IDs in ' + skill, new Set(ids).size === ids.length, ids.join(', '));
  for (const [, ref] of text.matchAll(/`((?:references|features)\/[\w./-]+\.md)`/g)) {
    check('Resolvable reference in ' + skill + ': ' + ref, exists('.claude/skills/' + skill + '/' + ref));
  }

  for (const ref of referencesForSkill[skill] || []) {
    const refPath = `.claude/skills/${skill}/${ref}`;
    check(`skill reference exists: ${skill}/${ref}`, exists(refPath));
    check(`skill router points to reference: ${skill}/${ref}`, text.includes(ref));
  }
}

// v60.75: a skill is invoked by its own name, so a command that only says "run that SKILL.md" is a second path to
// the same text. Commands carry their own procedure (assumptions, retro, trim-pr, ...).
const commands = readdirSync(join(root, '.claude', 'commands')).filter((name) => name.endsWith('.md'));
for (const command of commands) {
  const text = read(`.claude/commands/${command}`);
  check(`v60.75 command is not a route-only skill wrapper: ${command}`, !/^Run `\.claude\/skills\/[^`]+\/SKILL\.md`\.?\s*$/m.test(text));
  check(`v60.75 command name is not also a skill name: ${command}`, !skills.includes(command.replace(/\.md$/, '')));
}

const skillAndCommandFiles = [
  ...skills.map((skill) => `.claude/skills/${skill}/SKILL.md`),
  ...commands.map((command) => `.claude/commands/${command}`)
];
for (const file of skillAndCommandFiles) {
  if (!exists(file)) continue;
  const text = read(file);
  check(`${file} must not use stale R1 six-surface wording`, !/(버전\s*6곳|6곳\s*동기화|version\s+6|R1\s+6)/i.test(text));
  check(`${file} must not treat .agents/skills as canonical`, !/(treat|use)\s+`?\.agents[\\/]+skills`?\s+as\s+(the\s+)?(active|canonical)/i.test(text));
}

const evalCases = JSON.parse(read('architecture/skill-eval-cases.json'));
for (const skill of skills) {
  check(`skill has at least three stable eval task prompts: ${skill}`, Array.isArray(evalCases.skills?.[skill]) && evalCases.skills[skill].length >= 3);
}

const canonicalRoot = join(root, '.claude', 'skills');
const mirrorRoot = join(root, '.agents', 'skills');
if (existsSync(mirrorRoot)) {
  const canonicalFiles = walk(canonicalRoot);
  const mirrorFiles = walk(mirrorRoot);
  const canonicalRelative = canonicalFiles.map((path) => relative(canonicalRoot, path)).sort();
  const mirrorRelative = mirrorFiles.map((path) => relative(mirrorRoot, path)).sort();
  check('agent mirror file inventory matches canonical skills',
    JSON.stringify(mirrorRelative) === JSON.stringify(canonicalRelative),
    `${mirrorRelative.length} mirror vs ${canonicalRelative.length} canonical`);
  for (const rel of canonicalRelative) {
    const mirrorPath = join(mirrorRoot, rel);
    if (!existsSync(mirrorPath)) continue;
    check(`agent mirror content matches: ${rel}`,
      readFileSync(join(canonicalRoot, rel)).equals(readFileSync(mirrorPath)));
  }
}

const skillDirs = readdirSync(join(root, '.claude', 'skills'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
for (const skill of skills) {
  check(`tracked skill directory listed: ${skill}`, skillDirs.includes(skill));
}
for (const dir of skillDirs.filter((name) => !name.startsWith('_'))) {
  check(`v60.75 skill directory is registered in this gate: ${dir}`, skills.includes(dir));
}

if (errors.length) {
  console.error('Skill contract check failed:');
  errors.forEach((error) => console.error(' - ' + error));
  process.exit(1);
}

console.log(`Skill contract check OK: ${skills.length} skill(s), ${commands.length} command(s).`);
}, 'code'],
// ── section skill-evals (was ci-skill-eval-fixture-check.mjs) ──
['skill-evals', async () => {
const { existsSync, readFileSync, readdirSync } = await import('node:fs');
const { dirname, join } = await import('node:path');
const { fileURLToPath } = await import('node:url');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const path = join(root, 'architecture', 'skill-eval-cases.json');
const errors = [];
if (!existsSync(path)) errors.push('architecture/skill-eval-cases.json is missing');
const data = errors.length ? null : JSON.parse(readFileSync(path, 'utf8'));
if (data) {
  if (!/do not by themselves prove model output quality/i.test(data.boundary || '')) errors.push('fixture boundary must reject behavioral overclaim');
  const minimum = Number(data.minimumCasesPerSkill || 0);
  if (minimum < 3) errors.push('minimumCasesPerSkill must be at least 3');
  for (const [skill, cases] of Object.entries(data.skills || {})) {
    if (!Array.isArray(cases) || cases.length < minimum) errors.push(`${skill} has fewer than ${minimum} cases`);
    for (const [index, item] of (cases || []).entries()) {
      if (!item.prompt || !Array.isArray(item.mustInclude) || item.mustInclude.length < 3) errors.push(`${skill}[${index}] lacks prompt or observable mustInclude evidence`);
      if (!Array.isArray(item.mustNotClaim) || item.mustNotClaim.length < 1) errors.push(`${skill}[${index}] lacks a negative-control claim`);
    }
  }
  // v57.92 (internal review G08): the required list was a frozen six of nine skills, so deleting the
  // verify/create/maintain fixtures still passed. Every skill directory with a SKILL.md now needs cases.
  const skillsDir = join(root, '.claude', 'skills');
  const canonicalSkills = readdirSync(skillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_') && existsSync(join(skillsDir, entry.name, 'SKILL.md')))
    .map((entry) => entry.name);
  if (canonicalSkills.length < 8) errors.push(`expected at least 8 canonical skills under .claude/skills, found ${canonicalSkills.length}`);
  for (const skill of canonicalSkills) if (!data.skills?.[skill]) errors.push(`missing eval cases for ${skill}`);
}
if (errors.length) {
  console.error('Skill eval fixture check failed:');
  errors.forEach((error) => console.error(` - ${error}`));
  process.exit(1);
}
const caseCount = Object.values(data.skills).reduce((sum, cases) => sum + cases.length, 0);
console.log(`Skill eval fixtures OK: ${Object.keys(data.skills).length} skills, ${caseCount} cases; behavioral execution remains a separate evidence level.`);
}, 'code'],
]);
