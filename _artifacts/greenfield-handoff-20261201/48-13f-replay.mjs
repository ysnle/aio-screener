import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { runInNewContext } from 'node:vm';
import { composeAmendmentChain, composedRowSource } from '../scripts/lib/13f-compose.mjs';
import { detectValueUnit, normalizeFilingValueUnit } from '../scripts/lib/13f-value-unit.mjs';
import { thirteenFCurrentness, thirteenFStale } from '../src/domain/masters/filing-deadline.js';
import { detectValueScaleSuspects, withholdSuspectValues } from '../src/domain/masters/value-scale.js';
import { annotateCorporateActions, detectSplitSuspects, pairCusipChanges } from '../src/domain/masters/corporate-actions.js';
import { buildReferenceTickerMap, resolveExactTicker } from '../src/domain/instruments/ticker-exact.js';
import { displayActionOf } from '../src/domain/masters/holdings-format.js';
import { actionLabelOf, createSecurityLookup } from '../src/ui/pages/masters-views.js';

const [output, gitRoot, input] = process.argv.slice(2);
const baseline = 'e4a17715db36dc9db2528dcdc3b3509af013ee09';
const observedDataRef = '6a1bfab4f269b7dd07788dc795e876967eca9e90';
const readSource = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const read = (path) => JSON.parse(readSource(`public-data/masters/${path}.json`));
const sec = JSON.parse(readFileSync(input || new URL('./long-audit-13f-sec-columns.json', import.meta.url), 'utf8'));
const cases = [];
const sha256 = (body) => createHash('sha256').update(body).digest('hex');
function check(id, unit, expected, run) {
  try {
    const actual = run();
    cases.push({ id, unit, expected, actual, match: isDeepStrictEqual(actual, expected) });
  } catch (error) {
    cases.push({ id, unit, expected, error: error.message, match: false });
  }
}
const asJson = (value) => JSON.parse(JSON.stringify(value));
const rejected = (run) => { try { run(); return false; } catch { return true; } };
const holdings = read('holdings');
const summary = read('holdings-summary');
const history = read('history-holdings');
const discovery = read('filing-discovery');
const filings = read('filings');
const manager = 'berkshire-hathaway';
const descriptor = summary.managerShards[manager];
const publishedProjection = JSON.parse(readSource(descriptor.url.replace(/^\.\//, '')));
const sourceCurrentRows = holdings.allHoldings.filter((row) => row.managerId === manager && row.reportPeriod === sec.filings[0].quarter);
const sourceHistoricalRows = history.rows.filter((row) => row.managerId === manager && row.reportPeriod === sec.filings[1].quarter);
const secTotal = ({ rows }) => rows.reduce((sum, row) => sum + row[3], 0);
const rowKey = (row) => JSON.stringify([row.cusip, row.shareType, row.putCall || '', row.value, row.shares]);
const secKey = (row) => JSON.stringify(row.slice(0, 5));
const priceKey = (r) => [r[0], r[2], r[1]].join('|');
const tally = (keys) => [...keys].sort();
const duplicates = (values) => values.length - new Set(values).size;
const rowFile = (key) => `public-data/masters/${key}.json`;
const fixture = '<x:infoTable xmlns:x="urn:fixture"><x:nameOfIssuer>A &amp; B</x:nameOfIssuer><x:titleOfClass>COM</x:titleOfClass><x:cusip>02005N100</x:cusip><x:value>42</x:value><x:shrsOrPrnAmt><x:sshPrnamt>7</x:sshPrnamt><x:sshPrnamtType>SH</x:sshPrnamtType></x:shrsOrPrnAmt><x:votingAuthority><x:Sole>5</x:Sole><x:Shared>0</x:Shared><x:None>2</x:None></x:votingAuthority></x:infoTable>';

// Load the actual private pure parser functions without executing SEC fetches or producer writes.
function parserFrom(path) {
  const source = readSource(path);
  const functions = ['decodeXml', 'tagValue', 'numberValue', 'parseRows'].map((name) => {
    const match = source.match(new RegExp(`^function ${name}\\([^\\n]*\\n[\\s\\S]*?^}`, 'm'));
    if (!match) throw new Error(`Cannot isolate ${name} in ${path}`);
    return match[0];
  });
  const parser = runInNewContext(`${functions.join('\n')}\nparseRows`, Object.create(null), { timeout: 1000 });
  return (xml) => asJson(parser(xml));
}
const referenceParser = parserFrom('scripts/collect-13f-reference.mjs');
const historyParser = parserFrom('scripts/collect-13f-history-rows.mjs');
check('13F-01', 'both collectors parse namespaced scalar elements', ['A & B', 42, 7, 'SH'], () => {
  const [r] = referenceParser(fixture);
  if (!isDeepStrictEqual(referenceParser(fixture), historyParser(fixture))) throw new Error('parsers diverged');
  return [r.issuer, r.value, r.shares, r.shareType];
});
check('13F-02', 'both collectors preserve nested voting and explicit zero', [[5, 0, 2], [5, 0, 2]],
  () => [referenceParser, historyParser].map((parser) => {
    const [r] = parser(fixture);
    return [r.votingSole, r.votingShared, r.votingNone];
  }));
check('13F-03', 'current parsed rows and public web projection match SEC row multiset', [true, true, 89, 304196581325], () => [
  isDeepStrictEqual(tally(sourceCurrentRows.map(rowKey)), tally(sec.filings[0].rows.map(secKey))),
  isDeepStrictEqual(tally(publishedProjection.holdings.map(rowKey)), tally(sec.filings[0].rows.map(secKey))),
  sourceCurrentRows.length, sourceCurrentRows.reduce((sum, row) => sum + row.value, 0)
]);
check('13F-04', 'history ledger matches SEC row multiset and aggregate', [true, 110, 274160086701], () => [
  isDeepStrictEqual(tally(sourceHistoricalRows.map(rowKey)), tally(sec.filings[1].rows.map(secKey))),
  sourceHistoricalRows.length, sourceHistoricalRows.reduce((sum, row) => sum + row.value, 0)
]);
check('13F-05', 'current and historical distinguish reported voting from null', [89, 110], () => [sourceCurrentRows, sourceHistoricalRows].map((rows) => rows.filter((row) => [row.votingSole, row.votingShared, row.votingNone].every((value) => value != null)).length));
check('13F-06', 'raw evidence id is unique for each distinct filed row', [0, 0], () => [sourceCurrentRows, sourceHistoricalRows].map((rows) => duplicates(rows.map((row) => row.evidenceId))));
check('13F-07', 'summary top ten aggregates each security within a filing', [30, true], () => {
  const totals = new Map();
  for (const row of sec.filings[0].rows) {
    const key = priceKey(row);
    const [value, shares] = totals.get(key) || [0, 0];
    totals.set(key, [value + row[3], shares + row[4]]);
  }
  const best = [...totals].sort((a, b) => b[1][0] - a[1][0]).slice(0, 10);
  const display = summary.holdings.filter((row) => row.managerId === manager).map((row) => [row.key, [row.value, row.shares]]);
  return [totals.size, isDeepStrictEqual(best, display)];
});
check('13F-08', 'evidence link is exact SEC document-format URL', sec.filings[0].source, () => sourceCurrentRows[0].sourceUrl);
check('13F-09', 'raw position rows do not claim a prior share comparison', true, () => publishedProjection.holdings.every((row) => row.action === 'UNAVAILABLE' && row.priorShares === null));

const projectionFacts = Object.entries(summary.managerShards).map(([id, desc]) => {
  const bytes = readFileSync(new URL(`../${desc.url.replace(/^\.\//, '')}`, import.meta.url));
  const row = JSON.parse(bytes);
  return { id, digest: sha256(bytes) === desc.sha256, bytes: bytes.length === desc.bytes, manager: row.managerId === id,
    period: row.latestFiling.periodOfReport === desc.reportPeriod, sameCount: row.holdings.length === desc.projectionRows && row.comparisons.length === desc.comparisonProjectionRows,
    rows: row.holdings.length, comparisons: row.comparisons.length, rowTotal: desc.fullRows, comparisonTotal: desc.comparisonRows,
    optionRows: row.comparisons.filter((item) => item.putCall).length,
    optionSplitLabels: row.comparisons.filter((item) => item.putCall && displayActionOf(item) === 'SPLIT_SUSPECT').map(({ cusip, action, putCall, corporateAction }) => ({ cusip, action, putCall, corporateAction: corporateAction ?? null })) };
});
check('13F-10', 'all public shard manifests point to matching bytes, entity, period and count', [], () => projectionFacts.filter((row) => ![row.digest, row.bytes, row.manager, row.period, row.sameCount].every(Boolean)));
check('13F-11', 'all raw and bounded totals are independently summed', [198271, 91463, 37], () => [projectionFacts.reduce((n, row) => n + row.rowTotal, 0), projectionFacts.reduce((n, row) => n + row.comparisonTotal, 0), projectionFacts.length]);
check('13F-12', 'curated and FIGI ticker disagreement fails closed', null, () => resolveExactTicker({ titleOfClass: 'COM', reference: { ticker: 'AAA' }, figi: { s: 'EXACT', t: 'BBB' } }));
check('13F-13', 'contradicting curated records for a single CUSIP have no selected ticker', [null, null], () => {
  const records = ['AAA', 'BBB'].map((tickerReference) => ({ cusipNormalized: '02005N100', tickerReference, issuerCanonical: 'Issuer' }));
  return [records, [...records].reverse()].map((list) => buildReferenceTickerMap({ records: list }).get('02005N100')?.ticker ?? null);
});
check('13F-14', 'runtime ticker lookup keeps unmapped records and malformed strings clear', [null, null], () => {
  const lookup = createSecurityLookup({ tickerExactPolicy: true });
  return [lookup.tickerOf({ issuer: 'AAA INC' }), lookup.tickerOf({ tickerExact: 'bad!symbol' })];
});

const bundle = (accession, amendmentType, shares, value) => ({
  filing: { accession, form: amendmentType ? '13F-HR/A' : '13F-HR', periodOfReport: '2026-09-30', informationTableHtml: `https://example.invalid/${accession}` },
  cover: { amendmentType, tableValueTotal: value, tableEntryTotal: 1 },
  rows: [{ shares, value }]
});
const original = bundle('original', null, 1, 20);
const addition = bundle('addition', 'NEW HOLDINGS', 2, 30);
const restatement = bundle('restatement', 'RESTATEMENT', 3, 60);
check('13F-15', 'new holdings append with the previous and new accession kept separately', [50, ['original', 'addition']], () => {
  const out = composeAmendmentChain([original, addition]);
  return [out.cover.tableValueTotal, out.rows.map((_, i) => composedRowSource(out.rowProvenance, i, out.filing).accession)];
});
check('13F-16', 'restatement replaces rows and an unknown amendment fails composition', [60, 1, true], () => {
  const out = composeAmendmentChain([original, addition, restatement]);
  return [out.cover.tableValueTotal, out.rows.length, rejected(() => composeAmendmentChain([original, { ...addition, cover: {} }]))];
});
check('13F-17', 'duplicate accession in a replay cannot inflate the effective holding', 50, () => composeAmendmentChain([original, addition, addition]).cover.tableValueTotal);

const date = (stamp) => Date.parse(stamp);
check('13F-18', 'next report uses SEC due cutoff Nov 16 17:30 New York, before and after', [false, true, true],
  () => ['2026-11-16T22:29:59Z', '2026-11-16T22:30:01Z', '2026-11-17T00:00:00Z'].map((time) => thirteenFStale('2026-06-30', date(time))));
check('13F-19', 'invalid reporting date is unavailable', null, () => thirteenFCurrentness({ quarterEnd: '2026-02-31', now: date('2026-12-02T12:00Z') }));
check('13F-20', '13F notice is distinguishable from missing filings', ['NOTICE_FILED', 'NEXT_FILING_DUE'], () => {
  const common = { quarterEnd: '2026-06-30', holdingsAccession: 'old', now: date('2026-12-02T00:00Z') };
  return [thirteenFCurrentness({ ...common, latestSubmission: { baseForm: '13F-NT', accession: 'new', periodOfReport: '2026-09-30', filedAt: '2026-11-16' } }).reason, thirteenFCurrentness(common).reason];
});

const issued = (prices) => prices.map((value) => ({ shareType: 'SH', shares: 100, value }));
check('13F-21', 'known valid dollar filing with sub-dollar equity is not multiplied', 'USD', () => detectValueUnit(issued([25, 50, 75])).reportedUnit);
check('13F-22', 'inference is numerically idempotent even when the receipt changes', [50000, 50000], () => {
  const once = normalizeFilingValueUnit({ rows: issued([25, 50, 75]) });
  return [once.rows[1].value, normalizeFilingValueUnit(once).rows[1].value];
});
check('13F-23', 'scale check counts distinct prior peers and distinct securities', [], () => {
  const rows = ['A', 'B'].flatMap((cusip) => [
    { managerId: 'target', value: 1 }, { managerId: 'peer', value: 1000 }, { managerId: 'peer', value: 1000 }
  ].map((item) => ({ ...item, cusip, reportPeriod: '2026-09-30', shares: 10, shareType: 'SH' })));
  return [...detectValueScaleSuspects(rows).keys()];
});
check('13F-24', 'scale-review hold covers dollar value while retaining filed shares', [null, 10], () => {
  const suspects = new Map([['subject|2026-09-30', { ratio: 0.001 }]]);
  const [row] = withholdSuspectValues([{ managerId: 'subject', reportPeriod: '2026-09-30', value: 1, shares: 10 }], suspects);
  return [row.value, row.shares];
});
check('13F-25', 'stock split suspicion does not stamp an option under the same CUSIP', [null, '콜 증가'], () => {
  const common = { cusip: '02005N100', reportPeriod: '2026-09-30', shares: 20, priorShares: 10, value: 100, priorValue: 100, shareType: 'SH', action: 'INCREASED' };
  const split = detectSplitSuspects(['m1', 'm2', 'm3'].map((managerId) => ({ ...common, managerId })));
  const [option] = annotateCorporateActions([{ ...common, key: 'option', putCall: 'Call', managerId: 'option-manager' }], split);
  return [option.corporateAction ?? null, actionLabelOf(option, option.corporateAction || option.action)];
});
check('13F-26', 'stock split suspicion still marks a share row from agreeing distinct filers', 'SPLIT_SUSPECT', () => {
  const common = { cusip: '02005N100', reportPeriod: '2026-09-30', shares: 20, priorShares: 10, value: 100, priorValue: 100, shareType: 'SH', action: 'INCREASED' };
  const shares = ['a', 'b', 'c'].map((managerId) => ({ ...common, managerId }));
  return annotateCorporateActions(shares, detectSplitSuspects(shares))[0].corporateAction;
});
check('13F-27', 'conflicting same-name corporate-action candidates are left unpaired', 0, () => {
  const base = { managerId: 'a', reportPeriod: '2026-09-30', shareType: 'SH', titleOfClass: 'COM', issuer: 'EXAMPLE COMPANY' };
  return pairCusipChanges(['NEW', 'NEW', 'EXITED'].map((action, index) => ({ ...base, action, key: `fixture-${index}`, cusip: `00000000${index}` }))).size;
});
check('13F-28', 'row-level split inference preserves option direction as well', 'INCREASED', () => displayActionOf({
  putCall: 'Call', action: 'INCREASED', shares: 20, priorShares: 10, value: 100, priorValue: 100
}));

const current = gitRoot ? JSON.parse(execFileSync('git', ['-C', gitRoot, 'show', `${observedDataRef}:${rowFile('filing-discovery')}`], { encoding: 'utf8' })) : null;
const secReconciliation = sec.filings.map((filing) => ({ quarter: filing.quarter, source: filing.source, rows: filing.rows.length, total: secTotal(filing), withVoting: filing.rows.filter((row) => row.slice(7).every((value) => value != null)).length }));
const report = { baseline, observedDataRef: current ? observedDataRef : null,
  totals: { cases: cases.length, match: cases.filter((row) => row.match).length, differing: cases.filter((row) => !row.match).length },
  secReconciliation, counts: { fileRegistry: filings.managers.length, fixedDiscovery: discovery.managers.length, lastDiscovery: current?.managers.length ?? null,
    fixedDiscoveryPeriod: discovery.latestAvailablePeriod, lastDiscoveryPeriod: current?.latestAvailablePeriod ?? null,
    boundedRows: projectionFacts.reduce((n, item) => n + item.rows, 0), boundedComparisons: projectionFacts.reduce((n, item) => n + item.comparisons, 0),
    boundedOptionComparisons: projectionFacts.reduce((n, item) => n + item.optionRows, 0),
    boundedOptionSplitLabels: projectionFacts.reduce((n, item) => n + item.optionSplitLabels.length, 0),
    coverage: Object.fromEntries(['EXACT', 'MISMATCH', 'NOT_REPORTED', 'EXCEPTION_DISCLOSED'].map((key) => [key, summary.managers.filter((row) => row.verification?.valueReconciliationStatus === key).length])),
    projectedDuplicateIds: duplicates(publishedProjection.holdings.map((row) => row.evidenceId)),
    observationVoting: [holdings.allHoldings, history.rows].map((rows) => ({ rows: rows.length, withVoting: rows.filter((row) => row.votingSole != null || row.votingShared != null || row.votingNone != null).length }))
  }, projectionFacts, cases };
if (output) writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ totals: report.totals, secReconciliation, counts: report.counts, differing: cases.filter((row) => !row.match) }, null, 2));
