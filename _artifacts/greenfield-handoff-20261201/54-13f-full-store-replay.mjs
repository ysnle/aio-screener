import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { assembleManagerRows } from '../scripts/lib/masters-manager-store.mjs';
import { displayActionOf } from '../src/domain/masters/holdings-format.js';

const [repo, output] = process.argv.slice(2);
if (!repo) throw new Error('Supply a Git repository containing the manifest tree.');
const base = 'e4a17715db36dc9db2528dcdc3b3509af013ee09';
const source = (path) => JSON.parse(readFileSync(new URL(`../${path.replace(/^\.\//, '')}`, import.meta.url), 'utf8'));
const manifest = source('public-data/masters/managers-store.json');
const summary = source('public-data/masters/holdings-summary.json');
const sha256 = (body) => createHash('sha256').update(body).digest('hex');
const files = new Map(manifest.files.map((item) => [item.name, item]));
const readLedger = new Map();
const treeNames = execFileSync('git', ['-C', repo, 'ls-tree', '--name-only', manifest.treeId], { encoding: 'utf8' }).trim().split(/\r?\n/);
const rawColumns = (row) => [row.rank, row.key, row.cusipNormalized, row.shares, row.value, row.shareType, row.putCall, row.evidenceId];
const deltaColumns = (row) => [row.rank, row.key, row.value, row.priorValue, row.valueDelta, row.shares, row.priorShares, row.sharesDelta, row.action];
function readText(name) {
  const entry = files.get(name);
  if (!entry) throw new Error(`Absent manifest file ${name}`);
  const bytes = execFileSync('git', ['-C', repo, 'cat-file', 'blob', `${manifest.treeId}:${name}`], { maxBuffer: 40 * 1024 ** 2 });
  const verify = { name, bytes: bytes.length, bytesMatch: entry.bytes === bytes.length, digestMatch: entry.sha256 === sha256(bytes) };
  if (!verify.bytesMatch || !verify.digestMatch) throw new Error(`File integrity failed for ${name}`);
  readLedger.set(name, verify);
  return bytes.toString('utf8');
}

const rows = [];
for (const [id, desc] of Object.entries(manifest.managers)) {
  const index = JSON.parse(readText(`${id}.json`));
  const assembled = assembleManagerRows(index, readText);
  const publicMeta = summary.managerShards[id];
  const publicPart = source(publicMeta.url);
  const raw = assembled.holdings;
  const comparisons = assembled.comparisons;
  const ids = new Set(raw.map((row) => row.evidenceId));
  const combined = new Map();
  for (const row of raw) {
    const last = combined.get(row.key) || { value: 0, shares: 0 };
    last.value += row.value;
    last.shares += row.shares;
    combined.set(row.key, last);
  }
  const top = [...combined.entries()].sort((a, b) => b[1].value - a[1].value).slice(0, 10)
    .map(([key, row]) => [key, row.value, row.shares]);
  const visible = summary.holdings.filter((row) => row.managerId === id).map((row) => [row.key, row.value, row.shares]);
  const duplicates = raw.length - ids.size;
  const total = raw.reduce((sum, row) => sum + row.value, 0);
  rows.push({ id, accession: assembled.latestFiling.accession, raw: raw.length, comparisons: comparisons.length, voting: raw.filter((row) => row.votingSole != null || row.votingShared != null || row.votingNone != null).length,
    duplicates, total, coverDelta: total - assembled.verification.cover.tableValueTotal,
    amountMatchesLedger: total === assembled.verification.parsedValueTotal,
    totalsMatch: raw.length === desc.fullRows && comparisons.length === desc.comparisonRows && assembled.latestFiling.accession === desc.accession,
    storedCountsMatchProjectionMetadata: raw.length === publicMeta.fullRows && comparisons.length === publicMeta.comparisonRows,
    projectionRowsMatch: isDeepStrictEqual(raw.slice(0, publicMeta.projectionRows).map(rawColumns), publicPart.holdings.map(rawColumns)),
    projectionComparisonsMatch: isDeepStrictEqual(comparisons.slice(0, publicMeta.comparisonProjectionRows).map(deltaColumns), publicPart.comparisons.map(deltaColumns)),
    independentlyAggregatedTopMatches: isDeepStrictEqual(top, visible),
    differingDeltas: comparisons.filter((row) => Number.isFinite(row.sharesDelta) && row.shares - row.priorShares !== row.sharesDelta || Number.isFinite(row.valueDelta) && row.value - row.priorValue !== row.valueDelta).length,
    optionRows: comparisons.filter((row) => row.putCall).length,
    optionSingleRowSplitInferences: comparisons.filter((row) => row.putCall && displayActionOf(row) === 'SPLIT_SUSPECT').length
  });
}
const sum = (key) => rows.reduce((total, row) => total + row[key], 0);
const bytes = [...readLedger.values()].reduce((total, row) => total + row.bytes, 0);
const totals = { managers: rows.length, treeFiles: treeNames.length, verifiedFiles: readLedger.size, bytes, matchesDeclaredBytes: bytes === manifest.bytes,
  treeMatchesManifest: isDeepStrictEqual(treeNames.sort(), [...files.keys()].sort()), raw: sum('raw'), comparisons: sum('comparisons'), voting: sum('voting'), duplicateRawEvidenceIds: sum('duplicates'),
  coverDiscrepancies: rows.filter((row) => row.coverDelta !== 0).map(({ id, coverDelta }) => ({ id, coverDelta })),
  optionRows: sum('optionRows'), optionSingleRowSplitInferences: sum('optionSingleRowSplitInferences'), differingDeltas: sum('differingDeltas'),
  amountLedgerFailures: rows.filter((row) => !row.amountMatchesLedger).map((row) => row.id),
  manifestManagerFailures: rows.filter((row) => !row.totalsMatch || !row.storedCountsMatchProjectionMetadata).map((row) => row.id),
  projectedRowFailures: rows.filter((row) => !row.projectionRowsMatch || !row.projectionComparisonsMatch).map((row) => ({ id: row.id, holdings: row.projectionRowsMatch, comparisons: row.projectionComparisonsMatch })),
  topAggregationFailures: rows.filter((row) => !row.independentlyAggregatedTopMatches).map((row) => row.id)
};
const result = { baseline: base, tree: manifest.treeId, totals, files: [...readLedger.values()], rows };
if (output) writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(totals, null, 2));
