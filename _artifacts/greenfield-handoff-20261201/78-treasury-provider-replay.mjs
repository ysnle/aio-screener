import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const [snapshot, observations, output] = process.argv.slice(2);
if (!snapshot || !observations) throw new Error('Supply a pinned source snapshot and the captured public-source directory.');
const pinned = (file) => import(pathToFileURL(resolve(snapshot, file)).href);
const [{ parseTreasuryYieldCurveHtml, parseTreasuryYieldCurveXml, officialTreasuryDeltas }, { deriveTreasuryCurveEvidence }] = await Promise.all([
  pinned('scripts/lib/macro-sources.mjs'), pinned('src/domain/macro/treasury-curve.js')
]);
const read = (file) => readFileSync(resolve(observations, file), 'utf8');
const files = ['treasury-202611.html', 'treasury-202612.html', 'treasury-current.json', 'treasury-current.csv', 'treasury-2026-archive.csv', 'treasury-current.xml'];
const hash = (text) => createHash('sha256').update(text).digest('hex');
const publicObservation = JSON.parse(read('treasury-live-source.json'));
const manifest = JSON.parse(read('treasury-current.json'));
const archivedHistory = JSON.parse(readFileSync(resolve(snapshot, 'public-data/macro-history.json'), 'utf8'));
const fields = { dgs2: '2 Yr', dgs5: '5 Yr', dgs10: '10 Yr', dgs20: '20 Yr', dgs30: '30 Yr' };
const fieldNames = Object.keys(fields);

function parseOfficialCsv(body) {
  const [header, ...lines] = body.trim().split(/\r?\n/);
  const names = header.split(',').map((cell) => cell.replaceAll('"', ''));
  return lines.map((line) => {
    const cells = line.split(',');
    const date = cells[0].match(/^(\d\d)\/(\d\d)\/(\d{4})$/);
    if (!date || cells.length !== names.length) throw new Error(`Unexpected official CSV row ${line}`);
    const raw = Object.fromEntries(names.map((name, i) => [name, cells[i]]));
    const values = Object.fromEntries(Object.entries(fields).map(([key, label]) => [key, /^-?\d+(?:\.\d+)?$/.test(raw[label] ?? '') ? Number(raw[label]) : null]));
    return { date: `${date[3]}-${date[1]}-${date[2]}`, values };
  }).sort((a, b) => b.date.localeCompare(a.date));
}

const month = parseOfficialCsv(read('treasury-current.csv'));
const annual = parseOfficialCsv(read('treasury-2026-archive.csv'));
const annualByDate = new Map(annual.map((row) => [row.date, row.values]));
const xml = parseTreasuryYieldCurveXml(read('treasury-current.xml'), publicObservation.observedAt);
const html = ['202611', '202612'].map((month) => parseTreasuryYieldCurveHtml(read(`treasury-${month}.html`), publicObservation.observedAt));
const latest = month[0];
const secondary = (key, values = latest.values) => ({ value: values[key], observedAt: latest.date, source: 'FRED H.15' });
const spread = (values) => Number((values.dgs10 - values.dgs2).toFixed(3));
const keyed = (keys, value) => Object.fromEntries(keys.map((key) => [key, value(key)]));
const canonical = publicObservation.values;
const retainedDate = publicObservation.treasury.observedAt;
const previous = annualByDate.get(retainedDate);
const preceding = annual[annual.findIndex(({ date }) => date === retainedDate) + 1];
const compareFields = [...fieldNames, 't10y2y'];
const delta = (a, b) => Number((a - b).toFixed(3));
const obs = [];
for (const key of fieldNames) {
  for (const [date, value] of archivedHistory.series[key].observations) {
    const source = annualByDate.get(date)?.[key];
    if (source == null) continue;
    obs.push({ key, date, published: value, source });
  }
}
const staleVersusNewer = deriveTreasuryCurveEvidence({ treasury: publicObservation.treasury, fred: {
  dgs2: secondary('dgs2'), dgs10: secondary('dgs10'), t10y2y: secondary('t10y2y', { t10y2y: spread(latest.values) })
} });
const partialTreasury = { observedAt: latest.date, values: { dgs10: null }, series: [{ observedAt: retainedDate, values: { dgs10: 4.93 } }] };
const duplicateDay = { observedAt: '2026-12-02', values: { dgs10: 5.2 }, series: [5.06, 5.06, 4.93, 4.94, 4.85, 4.91].map((dgs10, i) => ({ observedAt: [latest.date, latest.date, retainedDate, '2026-11-27', '2026-11-25', '2026-11-24'][i], values: { dgs10 } })) };
const cases = [
  { id: 'tr-01', name: 'prior monthly HTML parser on both newly served documents', expected: ['2026-11', '2026-12'].map((month) => annual.find((row) => row.date.startsWith(month))?.date), actual: html.map((row) => row?.observedAt ?? null) },
  { id: 'tr-02', name: 'public December XML parses the same official values as the current CSV', expected: keyed(fieldNames, (key) => latest.values[key]), actual: keyed(fieldNames, (key) => xml?.values?.[key]) },
  { id: 'tr-03', name: 'official current CSV with matching annual rows', expected: month, actual: month.map((row) => ({ date: row.date, values: annualByDate.get(row.date) ?? null })) },
  { id: 'tr-04', name: 'published last-known print agrees with its date in official annual data', expected: { ...previous, t10y2y: spread(previous) }, actual: keyed(compareFields, (key) => canonical[key]) },
  { id: 'tr-05', name: 'published changes agree with the prior observation in official annual data', expected: keyed(compareFields, (key) => key === 't10y2y' ? delta(spread(previous), spread(preceding.values)) : delta(previous[key], preceding.values[key])), actual: keyed(compareFields, (key) => canonical[`${key}Delta`]) },
  { id: 'tr-06', name: 'actual official release date visible in AIO canonical curve', expected: [latest.date], actual: [...new Set(compareFields.map((key) => canonical[`_asOf_${key}`]))] },
  { id: 'tr-07', name: 'unavailable current tenor must not become zero in a delta', expected: null, actual: officialTreasuryDeltas(partialTreasury, 'dgs10').delta },
  { id: 'tr-08', name: 'two sources select a newer whole cut over an older stale record', expected: [latest.date, latest.values.dgs10, spread(latest.values)], actual: [staleVersusNewer.asOf, staleVersusNewer.tenY, staleVersusNewer.spread2s10s] },
  { id: 'tr-09', name: 'duplicate history dates do not change five-observation lookback', expected: delta(5.2, 4.91), actual: officialTreasuryDeltas(duplicateDay, 'dgs10').delta5 },
  { id: 'tr-10', name: 'provider JSON latest published date and five tenors match the official CSV', expected: latest,
    actual: { date: manifest.effective_date, values: keyed(fieldNames, (key) => Number(manifest.current?.[fields[key]])) } }
].map((row) => ({ ...row, match: isDeepStrictEqual(row.expected, row.actual) }));

const result = { baseline: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', capturedAt: publicObservation.observedAt,
  publicGeneratedAt: publicObservation.generatedAt, providerManifest: { schema: manifest.schema_version, effective: manifest.effective_date, published: manifest.published_at, complete: manifest.complete },
  providerSources: { legacyXmlStatus: [404, 404], activeCsvRows: month.length, annualRows: annual.length, officialLatest: latest, officialPrevious: { date: retainedDate, values: previous },
    currentXmlParsed: xml?.observedAt ?? null, htmlParsedRows: html.filter(Boolean).length, digests: keyed(files, (file) => hash(read(file))) },
  public: { treasury: publicObservation.treasury, receipt: publicObservation.receipt, canonical },
  archivedHistory: { matchedFields: obs.filter((row) => row.published === row.source).length, comparedFields: obs.length,
    byTenor: keyed(fieldNames, (key) => obs.filter((row) => row.key === key).length), differences: obs.filter((row) => row.published !== row.source) }, cases };
if (output) writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ sources: result.providerSources, history: result.archivedHistory, cases }, null, 2));
