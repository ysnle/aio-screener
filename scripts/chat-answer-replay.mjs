#!/usr/bin/env node
// QA-CHAT-EVAL-CLAUDE-01: replay the chat answer cases (scripts/fixtures/chat-answer-replay.mjs) through the publication
// path of a checkout and print the counts. Never calls the model.
//   node scripts/chat-answer-replay.mjs                 # this checkout
//   node scripts/chat-answer-replay.mjs --root <dir>    # another tree holding src/ (e.g. HEAD extracted with git archive)
//   node scripts/chat-answer-replay.mjs --verbose       # every case's published text and header
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { REPLAY_CASES } from './fixtures/chat-answer-replay.mjs';
import { loadReplayModules, replayCases } from './lib/chat-answer-replay.mjs';

const args = process.argv.slice(2);
const rootAt = args.indexOf('--root');
const root = rootAt >= 0 ? path.resolve(args[rootAt + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)));
const { results, totals } = replayCases(await loadReplayModules(load), REPLAY_CASES);
for (const result of results) {
  const problems = [...result.lost.map((p) => `sourced deleted: ${p}`), ...result.leaked.map((p) => `invented kept: ${p}`), ...result.holes,
    ...(result.falseNotice ? [`false notice: ${result.header}`] : []), ...(result.wrongNotice ? [`notice does not name the count: ${result.header || '(none)'}`] : [])];
  console.log(`${problems.length ? 'FAIL' : 'PASS'}  ${result.id} (${result.eval}) — ${result.class}${problems.length ? `\n      ${problems.join('\n      ')}` : ''}`);
  if (args.includes('--verbose')) console.log(`      header: ${result.header || '(none)'}\n      ${result.text.replace(/\n/g, '\n      ')}`);
}
console.log(`totals ${JSON.stringify(totals)}`);
