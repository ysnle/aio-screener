import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [revision, source, output] = process.argv.slice(2);
assert.ok(revision && source && output, 'usage: node <script> <revision> <complete frozen source> <output>');
function moduleAt(path) {
  const name = resolve(source, path);
  const raw = execFileSync('git', ['show', `${revision}:${path}`]);
  assert.ok(raw.equals(readFileSync(name)), `source revision mismatch: ${path}`);
  return import(pathToFileURL(name).href);
}
const [{ buildMarketDay }, { buildDayAccount }, { oneSessionDay }, { ledgerFacts }, { claimIssues }] = await Promise.all([
  'src/domain/market/day/facts.js', 'src/domain/briefing/day-account.js', 'src/domain/market/day/one-session.js',
  'scripts/lib/claim-facts.mjs', 'scripts/lib/claim-validate.mjs',
].map(moduleAt));
const history = JSON.parse(readFileSync(resolve(source, 'public-data/history.json'))).rows;
const macroHistory = JSON.parse(readFileSync(resolve(source, 'public-data/macro-history.json')));
const snapshot = JSON.parse(execFileSync('git', ['show', `${revision}:public-data/market-snapshot.json`]));
const price = snapshot.quotes.find(({ instrumentId }) => instrumentId === 'BTC-USD');
const checkTime = Date.parse(snapshot.generatedAt) + 60_000;

function replay(name, input, { provideCloseFact = false, changeClaimDate = false } = {}) {
  const ledger = oneSessionDay(input, history);
  const account = buildDayAccount(ledger, { history });
  const story = [...account.stories, ...account.more].find(({ id }) => id.startsWith('story:price:btc:'));
  const fact = ledger.facts.find((row) => row.kind === 'price' && row.asset === 'btc');
  assert.ok(story && fact, name);
  const evidence = ledgerFacts(ledger);
  const reference = story.claims.find(({ measure }) => measure === 'close');
  if (provideCloseFact) {
    evidence.btc.asOfBy.close = fact.closeDate;
    evidence.btc.values.close = fact.closeValue;
  }
  const checked = changeClaimDate && reference ? { ...reference, asOf: fact.date } : reference;
  return { name, text: story.line, fact, evidence: evidence.btc, claim: checked || null,
    issues: checked ? claimIssues(checked, evidence) : [] };
}

const officialOnly = buildMarketDay({ history, macroHistory, nowMs: checkTime });
const completed = officialOnly.facts.find(({ asset }) => asset === 'btc');
const observedLedger = buildMarketDay({ history, snapshot, macroHistory, nowMs: checkTime });
const observedOnDisk = replay('published quote stays below the live materiality threshold', observedLedger);
// The failed workflow reported -4.8%, but its candidate raw quote was not archived. Replay that rounded change
// against the real completed-close basis with a substitute tick and keep the original Git snapshot as the control.
const syntheticPrice = Math.round(completed.value * (1 - 0.048) * 100) / 100;
const substitute = { ...snapshot, quotes: snapshot.quotes.map((row) => row.instrumentId === 'BTC-USD' ? { ...row, value: syntheticPrice } : row) };
const openLedger = buildMarketDay({ history, snapshot: substitute, macroHistory, nowMs: checkTime });
const older = replay('observed BTC and previous close through current producer/validator', openLedger);
const verified = replay('add ticker close date/value from the same ledger fact', openLedger, { provideCloseFact: true });
const wrongDate = replay('same-day close claimed against an explicitly previous close', openLedger, { provideCloseFact: true, changeClaimDate: true });
const noOpen = replay('original completed BTC without a current reading', officialOnly);
assert.equal(older.fact.basis, 'live');
assert.equal(older.claim.asOf, older.fact.closeDate);
assert.notEqual(older.fact.date, older.fact.closeDate);
assert.ok(older.issues.some(({ check }) => check === 'f-asof'));
assert.deepEqual(verified.issues, []);
assert.ok(wrongDate.issues.some(({ check }) => check === 'f-asof'));
assert.equal(noOpen.claim, null);
assert.equal(observedOnDisk.claim, null);
const report = { revision, scenario: 'Original Git closes and market snapshot; substitute BTC tick matches the rounded move from the failed runner log, not its missing raw quote', originalQuote: price,
  replayAt: new Date(checkTime).toISOString(), syntheticPrice, cases: [observedOnDisk, older, verified, wrongDate, noOpen] };
writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ output, oldClaim: older.claim.asOf, oldFact: older.evidence.asOf, snapshotValue: price.value, cases: report.cases.length }));
