import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [revision, sourcePath, output] = process.argv.slice(2);
assert.ok(revision && sourcePath && output, 'usage: node <script> <git revision> <frozen source> <output>');
const source = resolve(sourcePath);
function at(path, { extract = false } = {}) {
  const filename = resolve(source, path);
  const bytes = execFileSync('git', ['show', `${revision}:${path}`]);
  if (extract) { mkdirSync(dirname(filename), { recursive: true }); writeFileSync(filename, bytes); }
  else assert.ok(bytes.equals(readFileSync(filename)), `source changed: ${path}`);
  return import(pathToFileURL(filename).href);
}
const [{ buildDayAccount }, { ledgerFacts }, { claimIssues }] = await Promise.all([
  at('src/domain/briefing/day-account.js'), at('scripts/lib/claim-facts.mjs', { extract: true }), at('scripts/lib/claim-validate.mjs', { extract: true }),
]);
const session = '2026-12-04';
const quote = (asset, label, date, change, z, rank = 'major') => ({ id: `price:${asset}:${date}`, kind: 'price', asset,
  assetKind: 'rate', label, date, change, z, unit: 'bp', changeUnit: 'bp', rank,
  materiality: asset === 'tnx' ? 4 : 2, topics: ['rates'], subjects: [] });
const rows = [quote('tnx', '미국 10년 금리', session, -6, 1), quote('breakeven10', '10년 기대인플레', session, -2, 0.6),
  quote('realYield10', '10년 실질금리', '2026-12-03', -8, 1.99)];
const cases = [
  ['older real yield remains in verifier family', rows],
  ['real yield absent from both sets', rows.slice(0, 2)],
  ['real yield in the same session', rows.map((row) => row.asset === 'realYield10' ? quote(row.asset, row.label, session, row.change, row.z) : row)],
  ['older real yield marked context', rows.map((row) => row.asset === 'realYield10' ? { ...row, rank: 'context' } : row)],
].map(([name, facts]) => {
  const day = { facts, sessions: { us: session }, links: [] };
  const account = buildDayAccount(day);
  const story = [...account.stories, ...account.more].find(({ id }) => id === `story:price:tnx:${session}`);
  const proven = ledgerFacts(day);
  const ranking = story.claims.find(({ word }) => word === 'largest');
  return { name, inputs: facts, line: story.line, ranking, members: proven['family:rates'].members, issues: claimIssues(ranking, proven) };
});
assert.deepEqual(cases.map((row) => row.ranking.subject), ['tnx', 'tnx', 'realYield10', 'tnx']);
assert.deepEqual(cases.map((row) => row.issues.filter(({ check }) => check === 'a-rank').length), [1, 0, 0, 0]);
writeFileSync(output, `${JSON.stringify({ revision, syntheticInputs: true, cases }, null, 2)}\n`);
console.log(JSON.stringify({ cases: cases.length, rankFailures: cases.reduce((sum, row) => sum + row.issues.length, 0), output }));
