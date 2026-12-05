import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const [firstPublishedSha, currentSha, frozen, output] = process.argv.slice(2);
assert.ok(firstPublishedSha && currentSha && frozen && output, 'usage: node <script> <initial producer sha> <later sha> <frozen source> <output>');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const artifacts = ['data', 'telegram-digest', 'macro-history', 'market-snapshot', 'freshness/refresh-data', 'event-briefs', 'screener'];

function gitBlob(revision, id) {
  const bytes = execFileSync('git', ['show', `${revision}:public-data/${id}.json`], { maxBuffer: 32_000_000 });
  const data = JSON.parse(bytes);
  return { sha256: hash(bytes), timestamp: data.artifacts?.['data.json']?.checkedAt || data.generatedAt || data.meta?.generatedAt || data.asOf || null };
}
const versions = artifacts.map((id) => {
  const first = gitBlob(firstPublishedSha, id);
  const current = gitBlob(currentSha, id);
  return { id, first, current, same: first.sha256 === current.sha256 };
});

const gate = spawnSync(process.execPath, [resolve(frozen, 'scripts/ci-sentence-claim-replay-check.mjs'), '--verbose'], {
  env: { ...process.env, AIO_QA_DATA_RUN: '1' }, encoding: 'utf8', maxBuffer: 32_000_000,
});
assert.equal(gate.status, 0, `${gate.error || ''}\n${gate.stderr.slice(-1300)}`);
const summary = gate.stdout.split(/\r?\n/).find((line) => line.startsWith('[sentence-claim-replay] OK:'));
assert.ok(summary, 'expected claim coverage summary');
const declared = Number(/(\d+) not compared/.exec(summary)?.[1]);
const issues = gate.stderr.split(/\r?\n/).flatMap((line) => {
  const match = /^- (.+?) \[unlinked\] (.+?)(?: — (.*))?$/.exec(line);
  return match ? [{ where: match[1], detail: match[2], text: match[3] || null }] : [];
});
assert.equal(issues.length, declared, 'all verbose warnings must be parsed');

function summarize(keyOf) {
  const groups = new Map();
  for (const issue of issues) {
    const key = keyOf(issue);
    const row = groups.get(key) || { key, count: 0, example: issue };
    row.count += 1;
    groups.set(key, row);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}
const byReader = summarize(({ where }) => where.replace(/\s+\d{4}-\d{2}-\d{2}\b/, '').replace(/^(fiscal|quarter|filer|fundamentals)[: ]+\S+/, '$1'));
const byReason = summarize(({ detail }) => detail
  .replace(/: no fact for .*$/, ': no fact for the printed value')
  .replace(/filer:[\w.^=-]+/g, 'filer:<symbol>')
  .replace(/\b\d{4}-\d{2}-\d{2}\b/g, '<date>')
  .replace(/\b\d{4}(?:Q[1-4])?\b/g, '<period>'));
const logSha256 = hash(`${gate.stdout}\0${gate.stderr}`);
const evidence = { firstPublishedSha, currentSha, gate: { summary, declared, parsed: issues.length, logSha256, byReader, byReason }, versions };
writeFileSync(output, `${JSON.stringify(evidence, null, 2)}\n`);
console.log(JSON.stringify({ total: issues.length, readers: byReader.length, reasons: byReason.length, unchanged: versions.filter(({ same }) => same).length, output }));
