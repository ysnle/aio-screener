import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [snapshotDir, gitRepo, inputFile, outputFile] = process.argv.slice(2);
if (!snapshotDir || !gitRepo || !inputFile) {
  throw new Error('Supply a pinned archive, Git repository, SEC source fixture, and optional output path.');
}

const load = (name) => JSON.parse(readFileSync(resolve(snapshotDir, `public-data/masters/${name}.json`), 'utf8'));
const importPinned = (path) => import(pathToFileURL(resolve(snapshotDir, path)).href);
const [store, unit, composition, sec, discoveryLib] = await Promise.all([
  importPinned('scripts/lib/masters-manager-store.mjs'),
  importPinned('scripts/lib/13f-value-unit.mjs'),
  importPinned('scripts/lib/13f-compose.mjs'),
  importPinned('scripts/lib/sec-edgar.mjs'),
  importPinned('scripts/lib/13f-discovery.mjs')
]);
const source = JSON.parse(readFileSync(inputFile, 'utf8'));
const manifest = load('managers-store');
const publicData = load('holdings-summary');
const discovery = load('filing-discovery');
const history = load('history-index');
const fileByName = new Map(manifest.files.map((item) => [item.name, item]));

function readStore(name) {
  const entry = fileByName.get(name);
  const body = execFileSync('git', ['-C', gitRepo, 'cat-file', 'blob', `${manifest.treeId}:${name}`], { maxBuffer: 40 * 1024 ** 2 });
  if (body.length !== entry.bytes || createHash('sha256').update(body).digest('hex') !== entry.sha256) {
    throw new Error(`Manifest mismatch: ${name}`);
  }
  return body.toString('utf8');
}

function countMatches(officialRows, publishedRows, mapOfficial, mapPublished) {
  const counts = new Map();
  for (const row of publishedRows) {
    const key = JSON.stringify(mapPublished(row));
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  let matched = 0;
  for (const row of officialRows) {
    const key = JSON.stringify(mapOfficial(row));
    const count = counts.get(key) || 0;
    if (count > 0) {
      matched++;
      counts.set(key, count - 1);
    }
  }
  return matched;
}

const clean = (value) => String(value ?? '').trim().toUpperCase();
const sourceIdentity = (r) => [clean(r[1]), clean(r[2]), clean(r[3]), r[5], clean(r[6]), clean(r[7]), clean(r[11])];
const storedIdentity = (r) => [clean(r.cusipNormalized), clean(r.shareType), clean(r.putCall), r.shares, clean(r.investmentDiscretion), clean(r.otherManager), clean(r.figi)];
const identityStages = ['CUSIP', 'security quantity type', 'option side', 'quantity', 'discretion', 'other manager', 'FIGI'];
const sum = (rows, getter) => rows.reduce((total, row) => total + getter(row), 0);
const summaryById = new Map(publicData.managers.map((manager) => [manager.id, manager]));
const tableById = new Map(source.tables.map((table) => [table.id, table]));
const rows = [];
for (const cover of source.covers) {
  const { id, accession } = cover;
  const table = tableById.get(id);
  const assembled = store.assembleManagerRows(JSON.parse(readStore(`${id}.json`)), readStore);
  const holdings = assembled.holdings;
  if (assembled.latestFiling.accession !== accession) throw new Error(`Accession mismatch: ${id}`);
  const multiplier = assembled.verification.valueUnitNormalization.filings.find((f) => f.accession === accession)?.multiplier;
  const published = summaryById.get(id).verification;
  const official = table?.rows ?? [];
  const sourceRowTotal = official.length ? sum(official, (r) => r[4]) : null;
  const contiguous = Boolean(official.length) && official.every((r, i) => r[0] === 16 + i);
  const fullTable = contiguous && table.totalLines === official.length + 16 && official.length === holdings.length;
  const votingSourceCount = official.filter((r) => r.slice(8, 11).every(Number.isFinite)).length;
  const votingPublishedCount = holdings.filter((r) => [r.votingSole, r.votingShared, r.votingNone].some(Number.isFinite)).length;
  const stagedMatches = Object.fromEntries(identityStages.map((name, i) => [name,
    countMatches(official, holdings, (r) => sourceIdentity(r).slice(0, i + 1), (r) => storedIdentity(r).slice(0, i + 1))]));
  const financialValueMatch = countMatches(official, holdings, (r) => [...sourceIdentity(r).slice(0, 5), r[4] * multiplier],
    (r) => [...storedIdentity(r).slice(0, 5), r.value]);
  rows.push({ id, accession, coverUrl: cover.confirmedUrl || cover.coverUrl, indexUrl: cover.officialIndexUrl || cover.indexUrl, tableUrl: table?.url,
    filedName: cover.manager, sourcePeriod: cover.period, sourceForm: cover.form, sourceAmendment: cover.amendmentKind,
    coverRows: cover.secRows, storedRows: holdings.length, coverRowsMatch: cover.secRows === holdings.length,
    coverValue: cover.secValue, storedCoverValue: assembled.verification.cover.tableValueTotal,
    declaredUnit: cover.renderedUnit, multiplier,
    coverValueMatchesLiteral: cover.secValue === assembled.verification.cover.tableValueTotal,
    coverValueMatchesScaled: Number.isFinite(cover.secValue) && cover.secValue * multiplier === assembled.verification.cover.tableValueTotal,
    observedSourceRows: official.length, fullTable, sourceRowTotal,
    fullSourceCoverDelta: fullTable && Number.isFinite(cover.secValue) ? sourceRowTotal - cover.secValue : null,
    identityMatch: stagedMatches.FIGI, stagedMatches, financialValueMatch,
    literalValueMatch: countMatches(official, holdings, (r) => [...sourceIdentity(r), r[4]], (r) => [...storedIdentity(r), r.value]),
    scaledValueMatch: countMatches(official, holdings, (r) => [...sourceIdentity(r), r[4] * multiplier], (r) => [...storedIdentity(r), r.value]),
    votingSourceCount, votingPublishedCount, storedParsedValue: assembled.verification.parsedValueTotal,
    publishedReconciliation: published.valueReconciliationStatus, publishedWithheldByScale: Boolean(published.valueScaleReview),
    compositionPolicy: assembled.verification.amendmentSemantics.policy,
    historyLabelFromSameChain: composition.describeComposition(assembled.verification.amendmentSemantics.chain)
  });
}

const unitInputs = [
  { id: 'genuinely-sub-dollar', contractMultiplier: 1, rows: [{ shares: 400, value: 100 }, { shares: 600, value: 390 }, { shares: 100, value: 60 }] },
  { id: 'two-legacy-positions', contractMultiplier: 1_000, rows: [{ shares: 4_000, value: 100 }, { shares: 6_000, value: 390 }] },
  { id: 'known-current-dollar', contractMultiplier: 1, rows: [{ shares: 10, value: 100 }, { shares: 10, value: 390 }, { shares: 10, value: 60 }] },
  { id: 'known-legacy-thousands', contractMultiplier: 1_000, rows: [{ shares: 4_000, value: 100 }, { shares: 6_000, value: 390 }, { shares: 1_000, value: 60 }] }
];
const unitCases = unitInputs.map((test) => {
  const raw = test.rows.map((row) => ({ ...row, shareType: 'SH' }));
  const original = { rows: raw, cover: { tableValueTotal: sum(raw, (row) => row.value) } };
  const result = unit.normalizeFilingValueUnit(original);
  const repeat = unit.normalizeFilingValueUnit(result);
  return { ...test, actual: result.valueUnit, contractValue: original.cover.tableValueTotal * test.contractMultiplier,
    normalizedValue: result.cover.tableValueTotal, secondValue: repeat.cover.tableValueTotal };
});

const amendmentStates = rows.filter((row) => row.compositionPolicy === 'LATEST_RESTATEMENT_ROWS').map((row) => ({ id: row.id,
  filedAs: row.sourceAmendment, storedPolicy: row.compositionPolicy, computedHistoryLabel: row.historyLabelFromSameChain,
  existingHistoryIndex: (history.managers ?? []).find?.((item) => item.managerId === row.id)?.periods?.find?.((p) => p.periodOfReport === row.sourcePeriod)?.composition ?? null }));

const events = discovery.managers.flatMap((m) => m.ownershipEvents.map((e) => ({ id: m.managerId, ...e })));
const duplicateOwnershipAccessions = events.length - new Set(events.map((e) => e.accession)).size;
const matchedSubjectManager = events.filter((e) => e.subjectCik && e.subjectCik === (discovery.managers.find((m) => m.managerId === e.id)?.cik));
const ownershipCases = [
  { id: '2 zero variants', expected: [0, 0], actual: [sec.parsePercentOfClass('<percentOfClass>0</percentOfClass>'), sec.parsePercentOfClass('<b>Percent of class represented</b> 0.0%')] },
  { id: '2 full ownership variants', expected: [100, 100], actual: [sec.parsePercentOfClass('<percentOfClass>100</percentOfClass>'), sec.parsePercentOfClass('<b>Percent of class represented</b> 100%')] },
  { id: 'invalid structured number', expected: null, actual: sec.parsePercentOfClass('<percentOfClass>105</percentOfClass>') },
  { id: 'multiple reporting persons with distinct values', expected: [8.2, 0], actual: sec.parsePercentOfClass('<reportingPerson><classPercent>8.2</classPercent></reportingPerson><reportingPerson><classPercent>0</classPercent></reportingPerson>') }
];
const previous = { managers: [{ cik: '0000000123', ownershipEvents: [{ accession: 'fixture', subjectCompany: 'Issuer', subjectCik: '0000000456', percentOfClass: null }] }] };
const artifact = { managers: [{ cik: '0000000123', ownershipEvents: [{ accession: 'fixture', primaryDocumentUrl: 'fixture:cover' }] }] };
const recheck = await discoveryLib.enrichOwnershipEvents({ artifact, previous, archiveBaseFor: () => 'fixture:base', fetchText: async (url) => url === 'fixture:cover'
  ? '<percentOfClass>5.1</percentOfClass>' : '<SUBJECT-COMPANY>\n<CONFORMED-NAME>Issuer\n<CIK>0000000456\n</SUBJECT-COMPANY>' });
ownershipCases.push({ id: 'known issuer with missing percentage can recover', expected: [1, 5.1], actual: [recheck.fetched, artifact.managers[0].ownershipEvents[0].percentOfClass] });
const ownership = { events: events.length, duplicateOwnershipAccessions, missingSubjectCik: events.filter((e) => !e.subjectCik).length,
  missingPercent: events.filter((e) => e.percentOfClass == null).length, outOfRangePercent: events.filter((e) => e.percentOfClass < 0 || e.percentOfClass > 100).length,
  forms: Object.fromEntries([...new Set(events.map((e) => e.form))].toSorted().map((form) => [form, events.filter((e) => e.form === form).length])),
  identicalAcceptedTimeWithinManager: events.length - new Set(events.map((e) => `${e.id}|${e.acceptedAt}`)).size,
  notices: discovery.managers.filter((m) => m.noticeStatus === 'NOTICE_FILED').map((m) => ({ id: m.managerId, submitted: m.latestSubmission, positionSource: m.latestHoldings, state: m.freshnessStatus })),
  stale: discovery.managers.filter((m) => m.freshnessStatus === 'STALE_REFERENCE').map((m) => m.managerId),
  subjectIsCatalogManager: matchedSubjectManager.map(({ id, accession, subjectCompany, subjectCik, percentOfClass, indexUrl, primaryDocumentUrl }) => ({ id, accession, subjectCompany, subjectCik, percentOfClass, indexUrl, primaryDocumentUrl })),
  cases: ownershipCases,
  citedObservations: [
    { accession: '0002100119-26-000307', filer: 'Vanguard Capital Management', issuer: 'Citigroup Inc.', percent: 7.22, source: 'https://www.sec.gov/Archives/edgar/data/831001/000210011926000307/xslSCHEDULE_13G_X02/primary_doc.xml' },
    { accession: '0002012383-26-003981', filer: 'BlackRock, Inc.', issuer: 'Wingstop Inc.', percent: 10, source: 'https://www.sec.gov/Archives/edgar/data/2012383/000201238326003981/xslSCHEDULE_13G_X02/primary_doc.xml' }
  ] };
const totals = { managers: rows.length, covers: rows.filter((r) => Number.isFinite(r.coverRows)).length,
  coverCountMatches: rows.filter((r) => r.coverRowsMatch).length, coverValueMatchesLiteral: rows.filter((r) => r.coverValueMatchesLiteral).length,
  coverValueMatchesScaled: rows.filter((r) => r.coverValueMatchesScaled).length, filingsWithRowsObserved: rows.filter((r) => r.observedSourceRows).length,
  fullTables: rows.filter((r) => r.fullTable).length, fullTableRows: sum(rows.filter((r) => r.fullTable), (r) => r.observedSourceRows),
  observedSourceRows: sum(rows, (r) => r.observedSourceRows), identityMatch: sum(rows, (r) => r.identityMatch), financialValueMatch: sum(rows, (r) => r.financialValueMatch),
  literalValueMatch: sum(rows, (r) => r.literalValueMatch), scaledValueMatch: sum(rows, (r) => r.scaledValueMatch),
  votingSourceCount: sum(rows, (r) => r.votingSourceCount), votingPublishedCount: sum(rows, (r) => r.votingPublishedCount) };
const result = { baseline: source.baseline, tree: manifest.treeId, totals, unitCases, amendmentStates, ownership, rows };
if (outputFile) writeFileSync(outputFile, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ totals, amendmentStates, ownership: { ...ownership, subjectIsCatalogManager: matchedSubjectManager.length } }, null, 2));
