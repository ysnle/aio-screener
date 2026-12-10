#!/usr/bin/env node
// A data run does not stop on a check that is not a publish guard (scripts/lib/qa-live-data.mjs); qa-runner appends one
// JSON row per held check to the file named by AIO_QA_HELD_CHECKS_FILE. This step turns that list into annotations, a
// step summary and the `held_checks` output the alert job reads. It never fails: the data commit goes ahead.
//
//   node scripts/report-held-checks.mjs [--file <path>] [--github-output]
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { HELD_CHECKS_ENV } from './lib/qa-live-data.mjs';

/** Rows of a held-check file, one per gate id (the first cause wins); malformed lines are dropped. */
export function readHeldChecks(text) {
  const byId = new Map();
  for (const line of String(text || '').split('\n')) {
    if (!line.trim()) continue;
    let row = null;
    try { row = JSON.parse(line); } catch (_) { continue; }
    if (row && typeof row.id === 'string' && /^[a-z0-9-]+$/.test(row.id) && !byId.has(row.id)) byId.set(row.id, { id: row.id, cause: String(row.cause || '').replace(/[\r\n]+/g, ' ').slice(0, 400) });
  }
  return [...byId.values()];
}

const entry = process.argv[1] ? process.argv[1].replace(/\\/g, '/') : '';
if (entry.endsWith('scripts/report-held-checks.mjs')) {
  const args = process.argv.slice(2);
  const fileIndex = args.indexOf('--file');
  const file = fileIndex >= 0 ? args[fileIndex + 1] : process.env[HELD_CHECKS_ENV];
  const held = file && existsSync(file) ? readHeldChecks(readFileSync(file, 'utf8')) : [];
  if (!held.length) console.log('[held-checks] every data-run check passed');
  for (const row of held) console.log(`::warning title=held check ${row.id}::${row.cause.replace(/%/g, '%25')}`);
  if (held.length && process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Checks failing on the published data (${held.length})\n\nThe data commit was not blocked: these are not publish guards. Push CI and the watchdog still fail on them.\n\n${held.map((row) => `- \`${row.id}\` — ${row.cause}`).join('\n')}\n`);
  }
  if (args.includes('--github-output') && process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `held_checks=${held.map((row) => row.id).join(',')}\n`);
}
