import fs from 'node:fs';
import path from 'node:path';
import { repoRoot as root, readJson } from './lib/repo-fs.mjs';
import { deriveMarketSession } from './build-market-snapshot.mjs';
import { readProducerSource } from './lib/producer-source.mjs'; // fetch-data.mjs + the lib modules split out of it
import { holdRepeatedSessions, continuousReopenPrint, mergeMacroLastKnownGood, normalizeHistoryRows, parseBeaPceHtml, validateMarketAnalysisText, HIST_FIELD_PLAUSIBILITY, histValueWithinPlausibility, parseFredDexkousCsv, compareUsdKrwCrossCheck } from './fetch-data.mjs';
import { readHistoryRows, compactHistoryRows, HISTORY_SCHEMA_V2, HISTORY_SCHEMA_V3, HISTORY_WRITE_SCHEMA } from '../src/domain/market/indices/history-rows.js';
import { artifactBasisSession, artifactContractDrift, artifactProducedAt, sameExceptVolatile, ARTIFACT_FRESHNESS } from '../src/data/contracts/artifact-freshness.js';
import * as macroSources from './lib/macro-sources.mjs';
import { requiresPreviousClose } from './producer/history.mjs';
import { observationSessionDate } from '../src/domain/market/session/history-session.js';

const readText = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const fail = (message) => { throw new Error(`[history-field-time-contract] ${message}`); };

const history = readHistoryRows(readJson('public-data/history.json'));
if (!Array.isArray(history) || history.length < 2) fail('history.json must contain at least two rows');
const fields = ['spx', 'nasdaq', 'dow', 'rut', 'vix', 'vvix', 'tnx', 'dxy', 'wti', 'gold', 'kospi', 'kosdaq', 'btc', 'usdkrw'];
const errors = [];
const fetchDataSource = readProducerSource();
if (!/regularMarketPreviousCloseObservedAt:[\s\S]{0,260}closeBars\[prevIndex \+ 1\]\??\.timestamp/.test(fetchDataSource)) { // The bar after the previous one is the current bar (a weekend reopen bar is not)
  errors.push('fetch-data: previous completed close must use the current daily bar opening boundary, not the previous bar opening time');
}
// P1192 (P1095 권위): 완료 컷 행은 그 컷을 넘는 시각의 previous-completed-close를 담을 수 없다.
// Yahoo가 진행 중 bar를 그 bar의 개시 시각으로 스탬프하는 창(FX/상품 일봉 경계 00:00Z가
// KST-08:00 뉴스 컷 23:00Z보다 뒤)에서 그 경계가 컷을 넘으므로, producer는 값을 **버리지 않고**
// 직전 bar의 개시 경계로 앉히거나(그마저 컷을 넘으면 값을 싣지 않는다) 해야 한다. 시각만 바꾸거나
// 컷을 늘리는 위장은 금지다 — 두 대안의 존재 자체를 코드에서 요구한다.
if (!/previousBarOpenedAt:/.test(fetchDataSource)
  || !/quote\.observationRelation !== 'previous-completed-close'/.test(fetchDataSource)
  || !/stamp <= cutMs/.test(fetchDataSource)
  || !/observedAtBoundary: 'previous-bar-open'/.test(fetchDataSource)) {
  errors.push('fetch-data: a previous-completed-close stamp that exceeds the row cut must fall back to the previous bar boundary or be dropped (P1192)');
}
// Every lane that writes a history fieldMeta must publish the timestamp-source and
// observation-relation markers. The market lane computed them and then dropped them in its
// projection, so the artifact gate that looks for `observedAtSource` skipped its assertions
// forever. Assert each lane emits the marker instead of trusting one of them.
for (const [lane, literal] of [
  ['backfill', /byDate\[row\.date\]\.fieldMeta\[field\] = \{/],
  ['market', /const historyMeta = \(field, quote, fallback = \{\}\) => \(\{/],
  ['screener-breadth', /target\.fieldMeta\[field\] = \{/],
]) {
  const start = fetchDataSource.search(literal);
  const body = start >= 0 ? fetchDataSource.slice(start, start + 1600) : '';
  for (const key of ['observedAtSource:', 'observationRelation:']) {
    if (!body.includes(key)) errors.push(`fetch-data: the ${lane} history fieldMeta lane must publish ${key.replace(':', '')}`);
  }
}
let observedFieldCount = 0;
let numericFieldCount = 0;
let previousDate = null;
// 타당 범위는 producer가 선언한 **하나의** 맵을 그대로 쓴다. 게이트가 자기 리터럴을 따로
// 들고 있으면 선언과 집행이 조용히 어긋난다(P1127이 지적한 바로 그 경로).
const ranges = HIST_FIELD_PLAUSIBILITY;

for (const [index, row] of history.entries()) {
  if (!row || !/^\d{4}-\d{2}-\d{2}$/.test(String(row.date || ''))) {
    errors.push(`row ${index}: date must be YYYY-MM-DD`);
    continue;
  }
  if (previousDate && row.date <= previousDate) errors.push(`row ${row.date}: dates must be unique and strictly increasing`);
  previousDate = row.date;
  for (const field of fields) {
    if (typeof row[field] !== 'number' || !Number.isFinite(row[field])) continue;
    numericFieldCount++;
    const allowed = ranges[field];
    if (allowed && (row[field] < allowed[0] || row[field] > allowed[1])) {
      errors.push(`row ${row.date} field ${field}: value ${row[field]} outside plausibility range ${allowed.join('..')}`);
    }
    const meta = row.fieldMeta?.[field];
    if (!meta || !meta.observedAt || !meta.fetchedAt || !meta.lastSuccessfulAt || !meta.source || !meta.sourceKind || !meta.allowedUse) {
      errors.push(`row ${row.date} field ${field}: incomplete fieldMeta`);
      continue;
    }
    if (!Number.isFinite(Date.parse(meta.observedAt)) || !Number.isFinite(Date.parse(meta.fetchedAt)) || !Number.isFinite(Date.parse(meta.lastSuccessfulAt))) {
      errors.push(`row ${row.date} field ${field}: unparseable timestamp`);
      continue;
    }
    const bucketEnd = Date.parse(`${row.date}T23:59:59.999Z`);
    if (Date.parse(meta.observedAt) > bucketEnd) {
      errors.push(`row ${row.date} field ${field}: observedAt is after the stored date bucket`);
      continue;
    }
    observedFieldCount++;
  }
}

const latest = history[history.length - 1];
if (latest?.seriesMode !== 'completed-market-cut' || !latest?.cycleEnd || !latest?.marketSnapshotRevision) {
  errors.push(`latest row ${latest?.date || 'missing'}: completed-market-cut metadata missing`);
}
// A provisional close (the 17:00 ET halt print of futures and the dollar index before the settle, scripts/producer/history.mjs)
// is typed by its own relation, kept to its five fields, and stamped at or before its session's halt; a held copy of one
// keeps the provisional valueBasis.
const { PROVISIONAL_CLOSE_RELATION, PROVISIONAL_CLOSE_FIELDS } = await import('./producer/history.mjs');
const provisionalMeta = (meta) => meta?.valueBasis === PROVISIONAL_CLOSE_RELATION || meta?.observationRelation === PROVISIONAL_CLOSE_RELATION;
for (const row of history) for (const field of Object.keys(row.fieldMeta || {})) {
  const meta = row.fieldMeta[field];
  if (!provisionalMeta(meta) || !Number.isFinite(row[field])) continue;
  if (!PROVISIONAL_CLOSE_FIELDS.includes(field)) errors.push(`row ${row.date} field ${field}: provisional close outside ${PROVISIONAL_CLOSE_FIELDS.join('/')}`);
  const halt = meta.sessionDate ? Date.parse(`${meta.sessionDate}T23:00:00Z`) : NaN; // 17:00 ET is 21:00Z or 22:00Z
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(meta.sessionDate || '')) || !(Date.parse(meta.observedAt) <= halt) || meta.allowedUse === 'completed-market-series') {
    errors.push(`row ${row.date} field ${field}: provisional close must name its session, be stamped by its halt and never be a completed series value`);
  }
}
for (const field of fields) {
  if (!Number.isFinite(latest?.[field])) continue;
  const meta = latest.fieldMeta?.[field] || {};
  if (provisionalMeta(meta)) continue; // checked above; the snapshot still prices the previous settle, so no comparison
  if (meta.marketSession !== 'COMPLETED' || !['previous-completed-close','latest-completed-close'].includes(meta.valueBasis)) {
    errors.push(`latest row ${latest.date} field ${field}: session/valueBasis is not a completed close`);
  }
  if (['CURRENT_SESSION','DELAYED_IN_SESSION'].includes(meta.observedMarketSession) && meta.valueBasis !== 'previous-completed-close') {
    errors.push(`latest row ${latest.date} field ${field}: in-session observation promoted as daily close`);
  }
}

const snapshot = readJson('public-data/market-snapshot.json');
const snapshotMap = new Map((snapshot.quotes || []).map((row) => [row.instrumentId, row]));
const fieldSymbols = {
  spx:'^GSPC', nasdaq:'^IXIC', dow:'^DJI', rut:'^RUT', vix:'^VIX', tnx:'^TNX',
  dxy:'DX-Y.NYB', wti:'CL=F', gold:'GC=F', kospi:'^KS11', kosdaq:'^KQ11', btc:'BTC-USD',
  usdkrw:'KRW=X'
};
for (const [field, symbol] of Object.entries(fieldSymbols)) {
  const quote = snapshotMap.get(symbol);
  if (!quote || !Number.isFinite(latest?.[field]) || provisionalMeta(latest.fieldMeta?.[field])) continue;
  // A snapshot quote stamped on a day its market has no session (Yahoo's weekend restamp of the won: 1337.8 on Sunday
  // 11/22 against Friday's 1346.13) is not a completed close. The history producer keeps such a read out of the row
  // (dropSessionlessReads) and holds the last session, so the two artifacts differ by design and there is nothing to compare.
  if (!observationSessionDate(field, quote.observedAt)) continue;
  // Both artifacts now carry the same completed close for a 24/7 asset: history publishes
  // regularMarketPreviousClose with the boundary timestamp that closed it, and the snapshot
  // exposes that same previous value. The old continuous special case compared two DIFFERENT
  // live observations through a 2% band precisely because the artifacts deliberately disagreed;
  // they no longer do, so one rule covers every instrument.
  // An extended-hours print (^VIX global trading hours) is not the completed close either.
  // The session is re-derived from the observation with the producer's own classifier, so a snapshot written before the
  // classifier learned about extended-hours prints is judged by today's rule.
  const session = deriveMarketSession({ instrumentId: symbol, observedAt: quote.observedAt, now: Date.parse(quote.fetchedAt || snapshot.generatedAt || '') }) || quote.session;
  // v58.71 (live 2026-10-23 03:53Z): Yahoo left BTC's 10/22 daily close empty, the snapshot published previousValue null,
  // and Number(null) = 0 made this check refuse the refresh ("84011.97 != 0"). A missing value has nothing to compare.
  const numberOrNaN = (value) => (value == null || value === '' ? NaN : Number(value));
  const previous = requiresPreviousClose(symbol, quote.observedAt, session)
    || ['PREMARKET','AFTER_HOURS'].includes(session) || ['CURRENT_SESSION','DELAYED_IN_SESSION'].includes(quote.session);
  const expected = numberOrNaN(previous ? quote.previousValue : quote.value);
  if (continuousReopenPrint(symbol, quote.observedAt) && Number.isFinite(expected)
      && latest.fieldMeta?.[field]?.valueBasis !== 'previous-completed-close') {
    errors.push('evening reopen print used as a completed close: ' + symbol);
  }
  const tolerance = 0.02;
  if (Number.isFinite(expected) && Math.abs(Number(latest[field]) - expected) > tolerance) {
    errors.push(`latest row ${latest.date} field ${field}: ${latest[field]} != ${symbol} completed value ${expected} (${quote.session}, observed=${quote.observedAt}, expectedBasis=${previous ? 'previous' : 'latest'}, historyBasis=${latest.fieldMeta?.[field]?.valueBasis})`);
  }
}

if (numericFieldCount === 0 || observedFieldCount !== numericFieldCount) {
  fail(`${errors.slice(0, 8).join('; ') || 'no numeric fields with complete field-level evidence'}`);
}
if (errors.length) fail(errors.slice(0, 12).join('; '));
// The same five keys after the history.v2 round trip — fetchedAt and lastSuccessfulAt come back from the
// field's checkedAt, source / sourceKind / allowedUse from the field dictionary — whichever shape the file is stored in.
{
  const stored = readJson('public-data/history.json');
  const v2 = Array.isArray(stored) ? compactHistoryRows(history) : stored;
  const expanded = readHistoryRows(JSON.parse(JSON.stringify(v2)));
  const deferred = readHistoryRows(JSON.parse(JSON.stringify(v2)), { deferMeta: true });
  const priced = Object.freeze(deferred.find(row => Object.hasOwn(row, 'fieldMeta')));
  if (priced.fieldMeta !== priced.fieldMeta || JSON.stringify(deferred) !== JSON.stringify(expanded))
    fail('deferred browser history must preserve every observation and reuse its decoded metadata');
  let missing = 0;
  for (const row of expanded) for (const field of fields) {
    if (typeof row[field] !== 'number' || !Number.isFinite(row[field])) continue;
    const meta = row.fieldMeta?.[field];
    if (!meta?.observedAt || !meta.fetchedAt || !meta.lastSuccessfulAt || !meta.source || !meta.sourceKind || !meta.allowedUse) missing += 1;
  }
  if (missing) fail(`v59.70 R2 ${missing} field meta(s) lack one of the five keys after the history.v2 round trip`);
  if (expanded.length !== history.length) fail(`v59.70 R2 history.v2 expands to ${expanded.length} rows, stored ${history.length}`);
}

// v61.01 history.v3 (field-profile table): the whole committed file, written as v3 and read back, is the same rows down to
// the JSON string (values, every field meta, key order), in both stored shapes, and v3 is what the byte budget needs.
// The freshness ledger reads the stored shape by path, so those paths must hold in v3 before producers may write it.
{
  const stored = readJson('public-data/history.json');
  const text = JSON.stringify(history);
  const v3 = compactHistoryRows(history, { schema: HISTORY_SCHEMA_V3 });
  const v3Text = JSON.stringify(v3);
  if (v3.schemaVersion !== HISTORY_SCHEMA_V3 || !Array.isArray(v3.profiles)) fail('v61.01 compactHistoryRows(rows, { schema: history.v3 }) did not write the history.v3 profile table');
  if (JSON.stringify(readHistoryRows(JSON.parse(v3Text))) !== text) fail('v61.01 history.v3 round trip: the committed history written as v3 and read back differs from the original rows');
  const v2 = compactHistoryRows(history, { schema: HISTORY_SCHEMA_V2 });
  if (JSON.stringify(readHistoryRows(JSON.parse(JSON.stringify(v2)))) !== text) fail('v61.01 history.v2 round trip differs from the original rows');
  if (![HISTORY_SCHEMA_V2, HISTORY_SCHEMA_V3].includes(HISTORY_WRITE_SCHEMA) || compactHistoryRows(history).schemaVersion !== HISTORY_WRITE_SCHEMA) fail('v61.01 producers write ' + HISTORY_WRITE_SCHEMA + ', which compactHistoryRows does not produce by default');
  const metas = history.reduce((count, row) => count + Object.keys(row?.fieldMeta || {}).length, 0);
  if (v3.profiles.length > 400 || v3.profiles.length * 20 > metas) fail('v61.01 history.v3 holds ' + v3.profiles.length + ' profiles for ' + metas + ' field metas: a per-row key is being stored in the profile table');
  const v2Bytes = Buffer.byteLength(JSON.stringify(v2)); const v3Bytes = Buffer.byteLength(v3Text);
  if (v3Bytes > v2Bytes * 0.6) fail('v61.01 history.v3 is ' + v3Bytes + ' B against history.v2 ' + v2Bytes + ' B: less than 40% smaller');
  const reference = Array.isArray(stored) ? v2 : stored;
  if (artifactContractDrift('history.json', v3).length) fail('v61.01 history.v3 no longer holds a freshness path: ' + artifactContractDrift('history.json', v3).join(', '));
  if (JSON.stringify(artifactBasisSession('history.json', v3)) !== JSON.stringify(artifactBasisSession('history.json', reference)) || artifactProducedAt('history.json', v3) !== artifactProducedAt('history.json', reference)) fail('v61.01 the freshness ledger reads a different basis session or clock from history.v3');
  // A run that moved only check clocks keeps the published bytes in v3 too; a moved observation time does not.
  const recheck = (rows, shift) => rows.map((row, index) => index < rows.length - 1 || !row.fieldMeta ? row : { ...row, fieldMeta: Object.fromEntries(Object.entries(row.fieldMeta).map(([field, meta]) => [field, meta && meta.fetchedAt && meta.fetchedAt === meta.lastSuccessfulAt ? shift(meta) : meta])) });
  const later = (iso) => new Date(Date.parse(iso) + 1800000).toISOString();
  const clocksOnly = compactHistoryRows(recheck(history, (meta) => ({ ...meta, fetchedAt: later(meta.fetchedAt), lastSuccessfulAt: later(meta.lastSuccessfulAt) })), { schema: HISTORY_SCHEMA_V3 });
  const observed = compactHistoryRows(recheck(history, (meta) => ({ ...meta, observedAt: later(meta.fetchedAt) })), { schema: HISTORY_SCHEMA_V3 });
  const keys = ARTIFACT_FRESHNESS['history.json'].volatileKeys;
  if (JSON.stringify(clocksOnly) === v3Text || !sameExceptVolatile(v3, clocksOnly, keys)) fail('v61.01 a history.v3 run that moved only field check clocks is not read as unchanged by the freshness ledger');
  if (sameExceptVolatile(v3, observed, keys)) fail('v61.01 a moved observation time in history.v3 is read as unchanged');
}

const data = readJson('public-data/data.json');
const beaFixture = parseBeaPceHtml(`
  <h1>Personal Income and Outlays, June 2026</h1>
  <p>EMBARGOED UNTIL RELEASE AT 8:30 a.m. EDT, Thursday, July 30, 2026</p>
  <p>From the preceding month, the PCE price index for June decreased 0.1 percent.
  Excluding food and energy, the PCE price index increased 0.1 percent.</p>
  <p>From the same month one year ago, the PCE price index for June increased 3.7 percent.
  Excluding food and energy, the PCE price index increased 3.3 percent from one year ago.</p>
  <p>Next release: August 26, 2026, at 8:30 a.m. EDT</p>
`, 'https://www.bea.gov/news/fixture', '2026-07-31T00:00:00Z');
if (beaFixture.values.pce !== 3.7 || beaFixture.values.corePce !== 3.3 || beaFixture.values.pceMoM !== -0.1 || beaFixture.values.corePceMoM !== 0.1 || beaFixture.observedAt !== '2026-06-01') {
  fail(`BEA PCE parser fixture failed: ${JSON.stringify(beaFixture)}`);
}
// The live release page interposes the goods/services/food/energy detail
// between the monthly headline and the monthly core sentence. A character
// window that wide crossed into the twelve-month paragraph and published
// corePceMoM 3.3 (== corePce YoY) beside a correct pceMoM. The monthly core
// figure must come from the monthly paragraph regardless of that detail.
const beaLongDetailFixture = parseBeaPceHtml(`
  <h1>Personal Income and Outlays, July 2026</h1>
  <p>From the preceding month, the PCE price index for July increased 0.2 percent. Prices for goods increased 0.1 percent and prices for services increased 0.3 percent. Food prices decreased less than 0.1 percent and energy prices decreased 1.5 percent. Excluding food and energy, the PCE price index increased 0.2 percent.</p>
  <p>From the same month one year ago, the PCE price index for July increased 3.7 percent. Excluding food and energy, the PCE price index increased 3.3 percent from one year ago.</p>
  <p>Next release: September 30, 2026, at 8:30 a.m. EDT</p>
`, 'https://www.bea.gov/news/fixture-long-detail', '2026-08-28T00:00:00Z');
if (beaLongDetailFixture.values.pceMoM !== 0.2 || beaLongDetailFixture.values.corePceMoM !== 0.2 || beaLongDetailFixture.values.corePce !== 3.3) {
  fail(`BEA PCE long-detail fixture failed: ${JSON.stringify(beaLongDetailFixture.values)}`);
}
// P1096 exact reproduction: when the monthly paragraph carries no core clause,
// the old bounded window reached into the adjacent twelve-month paragraph and
// published pceMoM 0.2 with corePceMoM 3.3 (== corePce YoY) — the live shape.
const beaCrossParagraphFixture = parseBeaPceHtml(`
  <h1>Personal Income and Outlays, July 2026</h1>
  <p>From the preceding month, the PCE price index for July increased 0.2 percent. On a monthly basis, energy and food prices partly offset each other.</p>
  <p>From the same month one year ago, the PCE price index for July increased 3.7 percent. Excluding food and energy, the PCE price index increased 3.3 percent from one year ago.</p>
  <p>Next release: September 30, 2026, at 8:30 a.m. EDT</p>
`, 'https://www.bea.gov/news/fixture-cross-paragraph', '2026-08-28T00:00:00Z');
if (beaCrossParagraphFixture.values.pceMoM !== 0.2 || beaCrossParagraphFixture.values.corePceMoM !== null) {
  fail(`BEA PCE cross-paragraph guard failed: ${JSON.stringify(beaCrossParagraphFixture.values)}`);
}
if (beaCrossParagraphFixture.values.corePceMoM === beaCrossParagraphFixture.values.corePce) {
  fail('BEA PCE monthly core was substituted by the twelve-month core');
}
// Fail closed: without a monthly paragraph the monthly figures must be absent,
// never borrowed from the twelve-month paragraph.
const beaYoyOnlyFixture = parseBeaPceHtml(`
  <h1>Personal Income and Outlays, July 2026</h1>
  <p>From the same month one year ago, the PCE price index for July increased 3.7 percent. Excluding food and energy, the PCE price index increased 3.3 percent from one year ago.</p>
  <p>Next release: September 30, 2026, at 8:30 a.m. EDT</p>
`, 'https://www.bea.gov/news/fixture-yoy-only', '2026-08-28T00:00:00Z');
if (beaYoyOnlyFixture.values.pceMoM !== null || beaYoyOnlyFixture.values.corePceMoM !== null) {
  fail(`BEA PCE yoy-only fixture published a monthly figure it could not know: ${JSON.stringify(beaYoyOnlyFixture.values)}`);
}
// The current-releases page can list an earlier month's release first; the newest month's release is read, and a page
// whose title month is not the link's month is refused (the fetch then keeps the previous value with its date).
{
  const { selectBeaPceRelease, assertBeaPceMonth } = macroSources;
  if (typeof selectBeaPceRelease !== 'function' || typeof assertBeaPceMonth !== 'function') fail('BEA PCE release selection checks no month (selectBeaPceRelease/assertBeaPceMonth missing)');
  const index = `<a href="/news/2026/personal-income-and-outlays-june-2026">June</a>
    <a href="/news/2026/personal-income-and-outlays-july-2026-technical-note">note</a>
    <a href="/news/2026/personal-income-and-outlays-july-2026">July</a>`;
  const link = selectBeaPceRelease(index);
  if (link.url !== 'https://www.bea.gov/news/2026/personal-income-and-outlays-july-2026' || link.month !== 6 || link.year !== 2026) fail(`BEA PCE link selection took ${JSON.stringify(link)}`);
  if (assertBeaPceMonth(beaLongDetailFixture, link) !== beaLongDetailFixture) fail('BEA PCE July page refused for the July link');
  let refused = null;
  try { assertBeaPceMonth(beaFixture, link); } catch (error) { refused = error.message; }
  if (!/^BEA_PCE_MONTH_MISMATCH/.test(refused || '')) fail(`BEA PCE June page accepted for the July link: ${refused}`);
  let missing = null;
  try { selectBeaPceRelease('<a href="/news/2026/personal-income-and-outlays">x</a>'); } catch (error) { missing = error.message; }
  if (missing !== 'BEA_PCE_RELEASE_LINK_MISSING') fail(`BEA PCE link without a month accepted: ${missing}`);
}
// Rows written by the market lane and the screener lane must converge on
// one column set, and a fieldMeta entry must never outlive its finite value.
const raggedFixture = normalizeHistoryRows([
  { date: '2026-09-15', seriesMode: 'completed-market-cut', cycleEnd: '2026-09-14T23:00:00.000Z', spx: 7000, fg: 30, breadth20: 55, pcr: 0.92, fieldMeta: { spx: { observedAt: '2026-09-15T20:00:00.000Z' }, fg: { observedAt: '2026-09-15T00:00:00.000Z' }, pcr: { observedAt: '2026-09-15' } } },
  { date: '2026-09-16', fieldMeta: { breadth50: { observedAt: '2026-09-15T13:30:00.000Z' } } },
  { date: '2026-09-17', seriesMode: 'completed-market-cut', cycleEnd: '2026-09-16T23:00:00.000Z', marketSnapshotRevision: 'market-snapshot:x:y', spx: null, fieldMeta: { spx: { observedAt: '2026-09-16T20:00:00.000Z' } } }
]);
const fixtureColumns = raggedFixture.map((row) => Object.keys(row).sort().join(','));
if (new Set(fixtureColumns).size !== 1) fail(`history row normalization left ragged rows: ${JSON.stringify(fixtureColumns)}`);
if (Object.keys(raggedFixture[1].fieldMeta).length !== 0 || Object.keys(raggedFixture[2].fieldMeta).length !== 0) {
  fail(`history row normalization kept fieldMeta for a null value: ${JSON.stringify(raggedFixture.map((row) => row.fieldMeta))}`);
}
if (!fixtureColumns[0].includes('breadth200,') || !fixtureColumns[0].includes('marketSnapshotRevision') || !fixtureColumns[0].includes('spx') || raggedFixture[1].breadth20 !== null || 'pcr' in raggedFixture[0] || 'pcr' in raggedFixture[0].fieldMeta) {
  fail(`history row normalization did not fill the shared column set: ${fixtureColumns[0]}`);
}
// One session is one observation. The 10/12 DXY bar (row 10/12) and the same close read as the previous close
// at the 10/13 run (row 10/13) were two observations of 102.58; a later row repeating a recorded session is held.
{
  const meta = (observedAt, fetchedAt, extra = {}) => ({ observedAt, fetchedAt, lastSuccessfulAt: fetchedAt, source: 'Yahoo chart', sourceKind: 'T3_PUBLIC_DELAYED', allowedUse: 'completed-market-series', ...extra });
  const prevClose = { valueBasis: 'previous-completed-close', observationRelation: 'previous-completed-close', observedAtSource: 'provider-previous-close' };
  const rows = [
    { date: '2026-10-12', dxy: 102.58, usdkrw: 1340.84, fieldMeta: { dxy: meta('2026-10-12T04:00:00Z', '2026-10-12T19:23:21Z', { observationRelation: 'latest-completed-close', observedAtSource: 'provider-current' }), usdkrw: meta('2026-10-11T23:00:00Z', '2026-10-11T23:21:00Z', { ...prevClose, sessionDate: '2026-10-09' }) } },
    { date: '2026-10-13', dxy: 102.58, usdkrw: 1341.63, fieldMeta: { dxy: meta('2026-10-13T04:00:00Z', '2026-10-13T23:51:06Z', prevClose), usdkrw: meta('2026-10-11T23:00:00Z', '2026-10-12T07:51:00Z', { ...prevClose, sessionDate: '2026-10-09' }) } },
    { date: '2026-10-14', dxy: 102.18, fieldMeta: { dxy: meta('2026-10-14T04:00:00Z', '2026-10-14T23:21:26Z', prevClose) } },
  ];
  const first = holdRepeatedSessions(rows, { at: '2026-10-15T08:00:00Z' });
  const heldDxy = rows[1].fieldMeta.dxy;
  if (heldDxy.observationRelation !== 'carried-forward' || heldDxy.carriedFrom !== '2026-10-12' || heldDxy.sessionDate !== '2026-10-12' || heldDxy.heldReason !== 'session-already-recorded' || rows[1].dxy !== 102.58) fail(`v57.81 a repeated session is held, not a second observation: ${JSON.stringify(heldDxy)}`);
  if (rows[2].fieldMeta.dxy.observationRelation !== 'previous-completed-close') fail('v57.81 the 10/14 row holds the 10/13 DXY close — a distinct session stays an observation');
  // Two producer-dated reads of one session that differ: the later read revises the owner and the old value is kept.
  if (rows[0].usdkrw !== 1341.63 || rows[0].fieldMeta.usdkrw.revisions?.[0]?.value !== 1340.84 || rows[1].fieldMeta.usdkrw.observationRelation !== 'carried-forward' || first.revised.length !== 1) fail(`v57.81 a re-read of one session revises the owner with a record: ${JSON.stringify(rows[0].fieldMeta.usdkrw)}`);
  const snapshot = JSON.stringify(rows);
  const second = holdRepeatedSessions(rows, { at: '2026-10-15T08:30:00Z' });
  if (second.held.length || second.revised.length || JSON.stringify(rows) !== snapshot) fail('v57.81 holding repeated sessions is idempotent');
  // today's row is rewritten each run; a value the owner already replaced does not come back, and a previous-close
  // read does not revise a settled latest-close owner.
  const today = (value, extra) => ({ date: '2026-10-14', usdkrw: value, dow: 52495.9, fieldMeta: { usdkrw: meta('2026-10-11T23:00:00Z', '2026-10-14T09:00:00Z', { ...prevClose, sessionDate: '2026-10-09' }), dow: meta('2026-10-13T13:30:00Z', '2026-10-14T09:00:00Z', { ...prevClose, sessionDate: '2026-10-13' }), ...extra } });
  const owned = [rows[0], { date: '2026-10-13', dow: 52495.88, fieldMeta: { dow: meta('2026-10-13T20:46:03Z', '2026-10-13T23:54:00Z', { observationRelation: 'latest-completed-close', observedAtSource: 'provider-current', sessionDate: '2026-10-13' }) } }];
  const flip = holdRepeatedSessions([...owned, today(1340.84)], { at: '2026-10-15T09:00:00Z' });
  if (rows[0].usdkrw !== 1341.63 || owned[1].dow !== 52495.88 || flip.revised.length || flip.held.length !== 2) fail(`v58.71 a replaced value or a previous-close read does not flip the owner back: ${JSON.stringify(flip)}`);
  // An evening reopen print of futures/FX/DXY is not a completed close; a Friday settle print is.
  if (!continuousReopenPrint('CL=F', '2026-10-11T23:01:22Z') || !continuousReopenPrint('DX-Y.NYB', '2026-10-04T23:26:48Z') || continuousReopenPrint('CL=F', '2026-10-09T20:59:58Z') || continuousReopenPrint('^GSPC', '2026-10-11T23:01:22Z')) fail('v57.81 a Sunday-evening futures/DXY print belongs to a session that has not completed');
}
// A holiday halt can change the snapshot state without changing the observed print.
for (const [stamp, previous] of [['2026-12-24T20:11:02Z', false], ['2026-12-24T23:11:02Z', true],
  ['2026-12-25T00:00:00Z', true], ['2026-12-25T22:01:00Z', false]]) {
  if (requiresPreviousClose('DX-Y.NYB', stamp, 'MARKET_CLOSED') !== previous) fail('DXY holiday observation boundary: ' + stamp);
}
// The published won rows as written before sessionDate existed. The 10/12 row carries
// the 10/9 bar (the 10/8 backfill row's own stamp and value) and the 10/14 and 10/15 rows share the 10/14 23:00Z stamp
// with different values. FX bars are dated by the London session they close, so the reader collapses each copy onto
// its session and the producer holds the later repeat.
{
  const { buildCloseSeries } = await import('../src/domain/briefing/market-read.js');
  const fx = (observedAt, fetchedAt, relation) => ({ observedAt, fetchedAt, lastSuccessfulAt: fetchedAt, source: 'Yahoo chart', sourceKind: 'T3_PUBLIC_DELAYED', allowedUse: 'completed-market-series',
    ...(relation === 'prev' ? { valueBasis: 'previous-completed-close', observationRelation: 'previous-completed-close', observedAtSource: 'provider-previous-close' } : { observationRelation: 'latest-completed-close', observedAtSource: 'provider-current' }) });
  const won = [
    { date: '2026-10-07', usdkrw: 1339.08, fieldMeta: { usdkrw: fx('2026-10-07T23:00:00.000Z', '2026-10-14T20:22:02.080Z') } },
    { date: '2026-10-08', usdkrw: 1342.99, fieldMeta: { usdkrw: fx('2026-10-08T23:00:00.000Z', '2026-10-14T20:22:02.080Z') } },
    { date: '2026-10-12', usdkrw: 1342.99, fieldMeta: { usdkrw: fx('2026-10-08T23:00:00.000Z', '2026-10-12T19:23:21.927Z', 'prev') } },
    { date: '2026-10-13', usdkrw: 1339.88, fieldMeta: { usdkrw: fx('2026-10-13T23:00:00.000Z', '2026-10-13T23:51:06.874Z', 'prev') } },
    { date: '2026-10-14', usdkrw: 1340.84, fieldMeta: { usdkrw: fx('2026-10-14T23:00:00.000Z', '2026-10-14T23:21:26.878Z', 'prev') } },
    { date: '2026-10-15', usdkrw: 1341.63, fieldMeta: { usdkrw: fx('2026-10-14T23:00:00.000Z', '2026-10-15T11:30:53.313Z', 'prev') } },
  ];
  const series = buildCloseSeries(won, 'usdkrw');
  const dates = series.map((point) => point.date);
  if (JSON.stringify(dates) !== JSON.stringify(['2026-10-08', '2026-10-09', '2026-10-13', '2026-10-14']) || series.find((point) => point.date === '2026-10-09')?.value !== 1342.99 || series.at(-1).value !== 1341.63) fail(`v57.81 carried usdkrw copies collapse onto their London session: ${JSON.stringify(series)}`);
  const copy = structuredClone(won);
  const { held } = holdRepeatedSessions(copy, { at: '2026-10-15T12:00:00Z', fields: ['usdkrw'] });
  if (!held.some((row) => row.date === '2026-10-12' && row.session === '2026-10-09' && row.carriedFrom === '2026-10-08')) fail(`v57.81 the producer holds the 10/12 copy of the 10/9 won bar: ${JSON.stringify(held)}`);
}
const lkg = mergeMacroLastKnownGood(
  { _source: 'fred:no-key', _failedSeries: ['pce'] },
  { cpi: 3.5, _asOf_cpi: '2026-06-01', _source_cpi: 'fred-official-primary', hyOAS: 2.71, _source_hyOAS: 'fred-official-public-csv', _failedSeries: ['vix'] }
);
// `_failedSeries` lists only the current run's failures (an earlier run's 'vix' is not accumulated).
if (lkg.cpi !== 3.5 || lkg.hyOAS !== 2.71 || !lkg._failedSeries.includes('pce') || lkg._failedSeries.includes('vix')
  || lkg._source_cpi !== 'last-known-good' || lkg._source_hyOAS !== 'last-known-good'
  || lkg._originSource_cpi !== 'fred-official-primary' || lkg._freshness_cpi !== 'stale-reference') {
  fail(`macro LKG merge fixture failed: ${JSON.stringify(lkg)}`);
}
const nfp = Number(data.macro?.nfp);
if (Number.isFinite(nfp)) {
  const good = validateMarketAnalysisText(`NFP ${nfp}천명`, data);
  const bad = validateMarketAnalysisText(`NFP ${nfp}만명`, data);
  if (!good.ok || bad.ok || !bad.issues.includes('nfp-scale-mismatch')) {
    fail(`NFP semantic fixture failed: good=${JSON.stringify(good)} bad=${JSON.stringify(bad)}`);
  }
}

// ── P1246 (E3/E4 FX 축): USD/KRW 정본 열 · 품질 경계 · 공식 교차검증 계약 ────────────────
// (a) FX 열은 같은 producer 경로로 생산된다 — 값과 fieldMeta를 한 번의 열거에서 만든다.
if (!/HIST_SYMBOLS = \{[\s\S]*?'KRW=X': 'usdkrw'/.test(fetchDataSource)) {
  fail('fetch-data: history must map KRW=X to the usdkrw field, or the backtest FX axis has no producer');
}
if (!/const fieldValues = \{\}/.test(fetchDataSource) || !/fieldValues\[field\] = value;/.test(fetchDataSource)) {
  fail('fetch-data: the market lane must derive history values and fieldMeta from one enumeration');
}
// (b) 품질 경계: 선언된 범위 밖 값은 관측으로 승격되지 않는다.
if (!histValueWithinPlausibility('usdkrw', 1380) || histValueWithinPlausibility('usdkrw', 13.8)
  || histValueWithinPlausibility('usdkrw', null) || histValueWithinPlausibility('usdkrw', NaN)
  || !histValueWithinPlausibility('vix', 16) || histValueWithinPlausibility('vix', 4000)) {
  fail('fetch-data: the shared plausibility boundary must accept plausible values and reject implausible ones');
}
if (!/if \(!histValueWithinPlausibility\(field, row\.close\)\) continue;/.test(fetchDataSource)
  || !/const pickField = \(field, symbol\) => \{/.test(fetchDataSource)) {
  fail('fetch-data: both the backfill lane and the market lane must apply the shared plausibility boundary');
}
// (c) 공식 교차검증: FRED DEXKOUS 공개 CSV는 상태를 말하고, 비교는 값을 바꾸지 않는다.
const dexkousFixture = parseFredDexkousCsv('observation_date,DEXKOUS\n2026-09-18,1382.40\n2026-09-21,1391.05\n2026-09-19,.\n', '2026-09-25T00:00:00.000Z');
if (!dexkousFixture || dexkousFixture.value !== 1391.05 || dexkousFixture.observedAt !== '2026-09-21'
  || dexkousFixture.seriesId !== 'DEXKOUS' || dexkousFixture.decisionUse !== false
  || !/DEXKOUS/.test(dexkousFixture.sourceUrl || '')) {
  fail(`DEXKOUS CSV fixture failed: ${JSON.stringify(dexkousFixture)}`);
}
if (parseFredDexkousCsv('observation_date,DEXKOUS\n2026-09-19,.\n', '2026-09-25T00:00:00.000Z') !== null) {
  fail('a DEXKOUS CSV with no numeric observation must stay unavailable, not become zero');
}
const fxProvider = (value, date) => ({ value, date, observedAt: `${date}T00:00:00.000Z` });
// 같은 날짜 비교는 판정한다.
const fxAgreed = compareUsdKrwCrossCheck({ provider: fxProvider(1391.05, '2026-09-21'), official: dexkousFixture });
if (fxAgreed.status !== 'ok' || fxAgreed.comparable !== true || fxAgreed.dayGap !== 0 || fxAgreed.decisionUse !== false
  || fxAgreed.official?.seriesId !== 'DEXKOUS' || fxAgreed.providerValue !== 1391.05) {
  fail(`FX cross-check agreed fixture failed: ${JSON.stringify(fxAgreed)}`);
}
// 공급자 봉이 공식 관측일과 하루 어긋나도(00:00Z 일봉 경계) 판정한다 — 실제 날짜는 레코드에 남는다.
const fxAdjacent = compareUsdKrwCrossCheck({ provider: fxProvider(1385.20, '2026-09-22'), official: dexkousFixture });
if (fxAdjacent.status !== 'ok' || fxAdjacent.comparable !== true || fxAdjacent.dayGap !== 1 || fxAdjacent.providerDate !== '2026-09-22') {
  fail(`FX cross-check must still judge a one-day-stamped FX bar and record its real date: ${JSON.stringify(fxAdjacent)}`);
}
const fxDivergent = compareUsdKrwCrossCheck({ provider: fxProvider(1500, '2026-09-21'), official: dexkousFixture });
if (fxDivergent.status !== 'divergent' || !(fxDivergent.divergencePct > 5) || fxDivergent.providerValue !== 1500 || fxDivergent.officialValue !== 1391.05) {
  fail(`FX cross-check must report an aligned divergence without rewriting either value: ${JSON.stringify(fxDivergent)}`);
}
// 공식 계열의 공표 지연: 시점이 다른 두 값을 비교해 '불일치'라고 말하면 지연을 데이터 오류로 오표기한다.
const fxLagging = compareUsdKrwCrossCheck({ provider: fxProvider(1358.96, '2026-09-25'), official: dexkousFixture, latestProvider: { value: 1358.96, date: '2026-09-25' } });
if (fxLagging.status !== 'not-comparable' || fxLagging.comparable !== false || fxLagging.dayGap !== 4 || fxLagging.latestProviderValue !== 1358.96) {
  fail(`FX cross-check must not call a publication-lagged official series divergent: ${JSON.stringify(fxLagging)}`);
}
// The 11/26 row carried the 11/25 close (observed 11/25 22:00Z): the latest provider value is dated by its observation.
const fxCarried = compareUsdKrwCrossCheck({ provider: fxProvider(1358.96, '2026-09-25'), official: dexkousFixture, latestProvider: { value: 1343.66, date: '2026-11-26', observedAt: '2026-11-25T22:00:00.000Z' } });
const fxSession = compareUsdKrwCrossCheck({ provider: null, official: dexkousFixture, latestProvider: { value: 1343.66, date: '2026-11-26', sessionDate: '2026-11-25', observedAt: '2026-11-26T00:00:00.000Z' } });
const fxBare = compareUsdKrwCrossCheck({ provider: null, official: dexkousFixture, latestProvider: { value: 1343.66, date: '2026-11-26' } });
if (fxCarried.latestProviderDate !== '2026-11-25' || fxSession.latestProviderDate !== '2026-11-25' || fxBare.latestProviderDate !== '2026-11-26') {
  fail(`v60.59 FX cross-check latestProviderDate is the day of the observation it used, not the carrying row: ${JSON.stringify([fxCarried.latestProviderDate, fxSession.latestProviderDate, fxBare.latestProviderDate])}`);
}
if (compareUsdKrwCrossCheck({ provider: null, official: dexkousFixture }).status !== 'unavailable'
  || compareUsdKrwCrossCheck({ provider: fxProvider(1391.05, '2026-09-21'), official: null }).status !== 'unavailable'
  || compareUsdKrwCrossCheck({}).status !== 'unavailable') {
  fail('FX cross-check must report unavailable when either side has no observation, never a fabricated value');
}
// 배선: 교차검증은 크립토 교차검증 옆에 발행되고, 히스토리 레인이 통째로 실패해도 판정 불가를 남긴다.
if (!/data\.providerCrossChecks\.fx = histInfo\?\.fxCrossCheck/.test(fetchDataSource)
  || !/\|\| compareUsdKrwCrossCheck\(\{ provider: null, official: fredDexkous/.test(fetchDataSource)) {
  fail('fetch-data must publish the FX cross-check beside the crypto cross-check, with a verdict even when the history lane fails');
}
// 배선: 비교는 **공식 관측일과 같은 시점**의 확정 종가로 한다(최신값으로 대신하지 않는다).
if (!/const officialDate = String\(officialFx\?\.observedAt/.test(fetchDataSource)
  || !/\.map\(\(candidate\) => hist\.find\(\(row\) => row && row\.date === candidate && Number\.isFinite\(row\.usdkrw\)\)\)/.test(fetchDataSource)) {
  fail('fetch-data must compare the official observation against the aligned provider close, not the latest value');
}

// v58.68 (live 2026-10-21/22): after the refresh outage the 10/21 row held the 10/20 close (valueBasis previous-completed-close),
// the backfill kept it, and the 10/21 US close never entered history. A bar replaces a value from another session; a
// completed record of the bar's own session still wins.
{
  const { mergeBackfillBars } = await import('./producer/history.mjs');
  const { backfillCloseMeta, hasRecordedCoreClose } = await import('./producer/history.mjs');
  const intraday = Date.parse('2026-12-23T19:21:10Z');
  const quotes = { '^GSPC': { observedMarketSession: 'CURRENT_SESSION' } };
  const saved = { date: '2026-12-23', spx: 7300, fieldMeta: { spx: {
    ...backfillCloseMeta('2026-12-22'), observationRelation: 'carried-forward', observedAt: '2026-12-22T21:10:00Z'
  } } };
  if (!hasRecordedCoreClose([saved], intraday, quotes) || hasRecordedCoreClose([], intraday, quotes)
      || hasRecordedCoreClose([saved], intraday, {}) || hasRecordedCoreClose([saved], intraday + 3 * 3600000, quotes))
    fail('reuse a saved core close only during the next open session');
  for (const override of [{ closeApproximate: true }, { sessionDate: '2026-12-21' }, { marketSession: 'CURRENT_SESSION' }]) {
    const row = { ...saved, fieldMeta: { spx: { ...saved.fieldMeta.spx, ...override } } };
    if (hasRecordedCoreClose([row], intraday, quotes)) fail('unverified core close accepted');
  }
  for (const approximate of [false, true]) {
    const date = '2026-12-23';
    const rows = [{ date, fieldMeta: {} }];
    const evidence = backfillCloseMeta(date, approximate);
    mergeBackfillBars(rows, { [date]: { vvix: 90, fieldMeta: { vvix: evidence } } }, ['vvix']);
    const meta = rows[0].fieldMeta.vvix;
    if (meta.marketSession !== 'COMPLETED' || meta.valueBasis !== 'latest-completed-close' ||
        meta.sessionDate !== date || !!meta.closeApproximate !== approximate) fail('VVIX backfill lost close evidence');
    mergeBackfillBars(rows, { [date]: { vvix: 91, fieldMeta: { vvix: backfillCloseMeta(date) } } }, ['vvix']);
    if (rows[0].vvix !== (approximate ? 91 : 90)) fail('only an approximate backfill may yield to a daily close');
  }
  const morningCut = { observedAt: '2026-10-20T13:30:00.000Z', valueBasis: 'previous-completed-close', observationRelation: 'previous-completed-close', sessionDate: '2026-10-20' };
  const closeRecord = { observedAt: '2026-10-22T20:31:48.000Z', valueBasis: 'provider-current-value', observationRelation: 'latest-completed-close' };
  const hist = [
    { date: '2026-10-21', spx: 7712.57, fieldMeta: { spx: morningCut } },
    { date: '2026-10-22', spx: 7663.43, fieldMeta: { spx: closeRecord } }
  ];
  const bar = (date, value) => ({ date, spx: value, fieldMeta: { spx: { observedAt: `${date}T13:30:00.000Z`, observationRelation: 'latest-completed-close', observedAtSource: 'provider-current', sessionDate: date } } });
  mergeBackfillBars(hist, { '2026-10-21': bar('2026-10-21', 7757.17), '2026-10-22': bar('2026-10-22', 7663.4) }, ['spx']);
  if (hist[0].spx !== 7757.17 || hist[0].fieldMeta.spx.sessionDate !== '2026-10-21') fail(`v58.68 a backfill bar must replace a value from another session: ${JSON.stringify(hist[0])}`);
  if (hist[1].spx !== 7663.43 || hist[1].fieldMeta.spx.valueBasis !== 'provider-current-value') fail('P1656/v58.68 a completed record of the same session as the bar must not be overwritten');
}

// The provisional close of futures and the dollar index (17:00 ET halt print, settle pending) on a Wednesday 11/18 and
// the Thursday after it.
{
  const { provisionalCloseTargets, withProvisionalCloses, holdRepeatedSessions: hold, mergeBackfillBars: mergeBars } = await import('./producer/history.mjs');
  const prev = (session, value, at) => ({ value, meta: { observedAt: `${session}T05:00:00.000Z`, fetchedAt: at, lastSuccessfulAt: at, source: 'Yahoo chart', sourceKind: 'T3_PUBLIC_DELAYED', allowedUse: 'completed-market-series', marketSession: 'COMPLETED', valueBasis: 'previous-completed-close', observationRelation: 'previous-completed-close', observedAtSource: 'provider-previous-close', sessionDate: session } });
  const spxClose = (session, at) => ({ observedAt: `${session}T21:00:00.000Z`, fetchedAt: at, lastSuccessfulAt: at, source: 'Yahoo chart', sourceKind: 'T3_PUBLIC_DELAYED', allowedUse: 'completed-market-series', marketSession: 'COMPLETED', valueBasis: 'latest-completed-close', observationRelation: 'latest-completed-close', observedAtSource: 'provider-current', sessionDate: session });
  const rowOf = (date, wti, at) => { const read = prev(wti[0], wti[1], at); return { date, wti: read.value, spx: 7000, fieldMeta: { wti: read.meta, spx: spxClose(date, at) } }; };
  // 60m bars (open stamps): 15:00, 16:00 and the 18:00 ET reopen of 11/18 and 11/19.
  const bars = { wti: { timestamp: ['2026-11-18T20:00:00Z', '2026-11-18T21:00:00Z', '2026-11-18T23:00:00Z', '2026-11-19T20:00:00Z', '2026-11-19T21:00:00Z'].map((at) => Date.parse(at) / 1000), close: [60, 70.123, 50, 61, 71] } };
  const recAt = (date, wti, at) => { const row = rowOf(date, wti, at); return { ...row, fieldMeta: { ...row.fieldMeta } }; };
  const hist = [rowOf('2026-11-17', ['2026-11-17', 80], '2026-11-18T01:51:00Z')];
  if (provisionalCloseTargets(hist, recAt('2026-11-18', ['2026-11-17', 80], '2026-11-18T21:51:00Z'), Date.parse('2026-11-18T21:51:00Z')).length) fail('v60.59 no provisional close before the 17:00 ET halt');
  const at = '2026-11-18T23:51:00Z';
  const rec = recAt('2026-11-18', ['2026-11-17', 80], at);
  const targets = provisionalCloseTargets(hist, rec, Date.parse(at));
  const written = withProvisionalCloses(hist, rec, targets, bars, { fetchedAt: at });
  const meta = rec.fieldMeta.wti;
  if (!targets.some((t) => t.field === 'wti' && t.session === '2026-11-18') || targets.some((t) => t.field === 'spx')
    || written.length !== 1 || rec.wti !== 70.12 || meta.observationRelation !== PROVISIONAL_CLOSE_RELATION || meta.sessionDate !== '2026-11-18' || meta.observedAt !== '2026-11-18T22:00:00.000Z'
    || rec.spx !== 7000 || rec.fieldMeta.spx.observationRelation !== 'latest-completed-close') {
    fail(`v60.59 the 11/18 17:00 ET print is written as the session's provisional close, fields beyond the five untouched: ${JSON.stringify({ targets, written, wti: rec.wti, meta })}`);
  }
  hist.push(rec);
  // Until the settle, only a reader that asks for it sees the print: charts, changes and scenarios read settled closes.
  {
    const { buildCloseSeries } = await import('../src/domain/market/session/close-series.js');
    const settled = buildCloseSeries(hist, 'wti').map((point) => point.value);
    const withPrint = buildCloseSeries(hist, 'wti', { includeProvisional: true }).map((point) => point.value);
    if (settled.includes(70.12) || !withPrint.includes(70.12)) fail(`v60.59 a provisional close is read only with includeProvisional: ${JSON.stringify({ settled, withPrint })}`);
  }
  // The settle arrives as the 11/19 row's previous close: it replaces the provisional value and relation in the 11/18 row.
  hist.push(rowOf('2026-11-19', ['2026-11-18', 82], '2026-11-19T01:51:00Z'));
  hold(hist, { at: '2026-11-19T01:51:00Z', fields: ['wti'] });
  const owner = hist[1].fieldMeta.wti;
  if (hist[1].wti !== 82 || owner.observationRelation !== 'previous-completed-close' || owner.revisions?.at(-1)?.relation !== PROVISIONAL_CLOSE_RELATION || owner.revisions.at(-1).value !== 70.12 || hist[2].fieldMeta.wti.observationRelation !== 'carried-forward') {
    fail(`v60.59 the settle replaces the provisional close whole and keeps the print as a revision: ${JSON.stringify(hist.slice(1).map((row) => [row.date, row.wti, row.fieldMeta.wti]))}`);
  }
  if (provisionalCloseTargets(hist, recAt('2026-11-19', ['2026-11-17', 80], '2026-11-19T03:21:00Z'), Date.parse('2026-11-19T03:21:00Z'), ['wti']).length) fail('v60.59 a settle on record keeps a stale read from bringing the provisional close back');
  // Thursday evening: the provisional close is Thursday's own print, never Wednesday's carried into it.
  const thu = recAt('2026-11-19', ['2026-11-18', 82], '2026-11-19T23:51:00Z');
  withProvisionalCloses(hist, thu, provisionalCloseTargets(hist, thu, Date.parse('2026-11-19T23:51:00Z'), ['wti']), bars, { fetchedAt: '2026-11-19T23:51:00Z' });
  const onlyWed = recAt('2026-11-19', ['2026-11-18', 82], '2026-11-19T23:51:00Z');
  const wedBars = { wti: { timestamp: bars.wti.timestamp.slice(0, 3), close: bars.wti.close.slice(0, 3) } };
  withProvisionalCloses(hist, onlyWed, provisionalCloseTargets(hist, onlyWed, Date.parse('2026-11-19T23:51:00Z'), ['wti']), wedBars, { fetchedAt: '2026-11-19T23:51:00Z' });
  if (thu.wti !== 71 || thu.fieldMeta.wti.sessionDate !== '2026-11-19' || onlyWed.wti !== 82 || onlyWed.fieldMeta.wti.observationRelation !== 'previous-completed-close') {
    fail(`v60.59 a provisional close is never carried into the next session: ${JSON.stringify([thu.wti, thu.fieldMeta.wti, onlyWed.wti])}`);
  }
  // Thanksgiving and the weekend add no session: a run on 11/26 or Saturday 11/21 only fills a missing settle of the last open session.
  const tg = provisionalCloseTargets([], { date: '2026-11-26', fieldMeta: {} }, Date.parse('2026-11-26T23:51:00Z'), ['wti']);
  const settledFri = [rowOf('2026-11-20', ['2026-11-20', 83], '2026-11-21T01:51:00Z')];
  if (tg.length !== 1 || tg[0].session !== '2026-11-25' || provisionalCloseTargets(settledFri, recAt('2026-11-21', ['2026-11-20', 83], '2026-11-21T17:00:00Z'), Date.parse('2026-11-21T17:00:00Z'), ['wti']).length) {
    fail(`v60.59 a holiday or weekend run writes no provisional close of its own day: ${JSON.stringify(tg)}`);
  }
  // A backfill bar of the session replaces its provisional close.
  const barred = [{ date: '2026-11-18', wti: 70.12, fieldMeta: { wti: meta } }];
  mergeBars(barred, { '2026-11-18': { date: '2026-11-18', wti: 82, fieldMeta: { wti: { observedAt: '2026-11-18T05:00:00.000Z', observationRelation: 'latest-completed-close', observedAtSource: 'provider-current', sessionDate: '2026-11-18' } } } }, ['wti']);
  if (barred[0].wti !== 82 || barred[0].fieldMeta.wti.observationRelation !== 'latest-completed-close') fail('v60.59 a backfill bar replaces a provisional close of its session');
}

// v60.85 (live 12/2-12/4 "BTC lag"): a 24-hour instrument's row D holds D's completed close once D's UTC day has ended
// (bar stamped D 00:00Z, closing D+1 00:00Z), never a carried value once the provider has the bar. Three UTC days, a refresh
// every 30 minutes, the run order of updateHistory. The provider leaves a just-completed BTC bar empty (and the quote's
// previous close with it) for seven hours after 00:00Z while the next bar already opens at that close (Yahoo 12/2, 12/4).
{
  const H = await import('./producer/history.mjs');
  const { withHistorySession: intake, dropSessionlessReads, keepDisplacedSessions, keepEarlierSessionReads, holdRepeatedSessions: hold, alignHeldCopies,
    allDayFieldsNeedingBars, allDayCompletedCloses, settleAllDayRows, carryAllDayCells, ALL_DAY_HISTORY_FIELDS, ALL_DAY_BAR_GAP_MS } = H;
  // Ether is a 24-hour column beside bitcoin (ETH-USD, the same UTC daily bar).
  if (ALL_DAY_HISTORY_FIELDS.join() !== 'btc,eth') fail(`v60.86 the 24-hour fields are the instrument table's (closeSessionMarket null): ${ALL_DAY_HISTORY_FIELDS}`);
  const DAY = 86400000;
  const CLOSE = { '2026-11-30': 59535.66, '2026-12-01': 59621.58, '2026-12-02': 58867.99, '2026-12-03': 52761.32, '2026-12-04': 53100 };
  const day0 = (date) => Date.parse(`${date}T00:00:00Z`);
  const iso = (ms) => new Date(ms).toISOString();
  // emptyFor: how long after its day ended a bar stays empty; missing: dates whose bar and next open the provider never serves.
  const provider = (nowMs, { emptyFor = 7 * 3600000, missing = [] } = {}) => {
    const timestamp = []; const open = []; const close = [];
    for (const date of Object.keys(CLOSE)) {
      const start = day0(date);
      if (start > nowMs) continue;
      const prior = iso(start - DAY).slice(0, 10);
      const done = start + DAY <= nowMs;
      timestamp.push(start / 1000);
      open.push(missing.includes(prior) ? null : CLOSE[prior] ?? null);
      close.push(!done ? 52000 : missing.includes(date) || nowMs < start + DAY + emptyFor ? null : CLOSE[date]);
    }
    return { timestamp, open, close };
  };
  // The market lane's read at one run: the previous bar's close (fetchQuote), stamped by boundPreviousCloseToCut's rule.
  const readAt = (nowMs, bars) => {
    const cur = bars.timestamp.length - 1;
    const prev = cur - 1;
    const value = prev >= 0 ? bars.close[prev] : null;
    if (value == null) return null;
    const cut = Date.parse(`${iso(nowMs).slice(0, 10)}T23:00:00Z`) - (nowMs < Date.parse(`${iso(nowMs).slice(0, 10)}T23:00:00Z`) ? DAY : 0);
    const boundary = bars.timestamp[cur] * 1000;
    const observedAt = boundary <= cut ? iso(boundary) : iso(bars.timestamp[prev] * 1000);
    return { value, meta: intake({ observedAt, fetchedAt: iso(nowMs), lastSuccessfulAt: iso(nowMs), source: 'Yahoo chart', sourceKind: 'T3_PUBLIC_DELAYED', allowedUse: 'completed-market-series',
      marketSession: 'COMPLETED', valueBasis: 'previous-completed-close', observationRelation: 'previous-completed-close', observedAtSource: 'provider-previous-close',
      sessionDate: iso(bars.timestamp[prev] * 1000).slice(0, 10) }, 'btc') };
  };
  const run = (hist, nowMs, opts, { lane = true } = {}) => {
    const today = iso(nowMs).slice(0, 10);
    const bars = provider(nowMs, opts);
    const read = readAt(nowMs, bars);
    const rec = { date: today, fieldMeta: {}, ...(read ? { btc: read.value } : {}) };
    if (read) rec.fieldMeta.btc = read.meta;
    if (lane && allDayFieldsNeedingBars(hist, rec, nowMs).length) settleAllDayRows(hist, { btc: allDayCompletedCloses(bars, nowMs) }, { nowMs, fetchedAt: iso(nowMs) });
    dropSessionlessReads(hist, today, rec, { fields: ['btc'] });
    keepDisplacedSessions(hist, today, rec, { fields: ['btc'] });
    keepEarlierSessionReads(hist, today, rec, { fields: ['btc'] });
    const idx = hist.findIndex((row) => row.date === today);
    if (idx >= 0) hist[idx] = { ...hist[idx], ...rec, fieldMeta: { ...(hist[idx].fieldMeta || {}), ...rec.fieldMeta } }; else hist.push(rec);
    hold(hist, { at: iso(nowMs), fields: ['btc'] });
    alignHeldCopies(hist, { fields: ['btc'] });
    hist.sort((a, b) => a.date.localeCompare(b.date));
    return lane ? carryAllDayCells(hist, { nowMs, fetchedAt: iso(nowMs) }) : [];
  };
  const seed = () => [{ date: '2026-11-30', btc: CLOSE['2026-11-30'], fieldMeta: { btc: { observedAt: '2026-11-30T00:00:00.000Z', fetchedAt: '2026-12-01T00:21:00.000Z', lastSuccessfulAt: '2026-12-01T00:21:00.000Z',
    source: 'Yahoo chart', sourceKind: 'T3_PUBLIC_DELAYED', allowedUse: 'research-history', observationRelation: 'latest-completed-close', observedAtSource: 'provider-current', sessionDate: '2026-11-30' } } }];
  const owns = (row) => typeof row?.btc === 'number' && ['latest-completed-close', 'previous-completed-close'].includes(row.fieldMeta?.btc?.observationRelation) && row.fieldMeta.btc.sessionDate === row.date;
  // I1: once a completed day's close is served (its own close or the next bar's open), its row owns it with that value.
  // I2: before its day ends a row's value is the previous completed close, marked carried.
  const walk = (opts, lane) => {
    const hist = seed();
    const violations = [];
    let pending = [];
    for (let at = Date.parse('2026-12-01T00:21:00Z'); at <= Date.parse('2026-12-04T23:51:00Z'); at += 30 * 60000) {
      pending = run(hist, at, opts, { lane });
      for (const date of Object.keys(CLOSE)) {
        const row = hist.find((candidate) => candidate.date === date);
        const ended = day0(date) + DAY <= at;
        const served = ended && !(opts.missing || []).includes(date);
        if (served && (!owns(row) || row.btc !== CLOSE[date])) violations.push(`I1 ${iso(at).slice(5, 16)} row ${date} = ${row?.btc} ${row?.fieldMeta?.btc?.observationRelation || 'empty'} (bar ${CLOSE[date]})`);
        const prior = CLOSE[iso(day0(date) - DAY).slice(0, 10)];
        if (!ended && date === iso(at).slice(0, 10) && lane && (row?.btc !== prior || row?.fieldMeta?.btc?.observationRelation !== 'carried-forward') && !(opts.missing || []).includes(iso(day0(date) - DAY).slice(0, 10))) {
          violations.push(`I2 ${iso(at).slice(5, 16)} row ${date} = ${row?.btc} ${row?.fieldMeta?.btc?.observationRelation || 'empty'} (previous close ${prior})`);
        }
      }
    }
    return { hist, violations, pending };
  };
  const lag = walk({}, true);
  if (lag.violations.length) fail(`v60.85 24-hour rows: ${lag.violations.length} violation(s): ${lag.violations.slice(0, 4).join('; ')}`);
  for (const date of ['2026-12-01', '2026-12-02', '2026-12-03']) {
    const row = lag.hist.find((candidate) => candidate.date === date);
    if (row.btc !== CLOSE[date] || row.fieldMeta.btc.sessionDate !== date) fail(`v60.85 row ${date} holds its own UTC day's close ${CLOSE[date]}: ${row.btc} ${JSON.stringify(row.fieldMeta.btc)}`);
  }
  // The market lane alone (the code before v60.85) leaves the day's close invisible for hours: the check must fail on it.
  const before = walk({}, false);
  if (!before.violations.some((line) => line.startsWith('I1') && line.includes('row 2026-12-03'))) fail('v60.85 self-check: the pre-v60.85 run order must leave the 12/3 row on the 12/2 close after 12/4 00:00Z');
  // A bar the provider never serves keeps the carry, is re-checked every run, and is a gap ALL_DAY_BAR_GAP_MS after its day ended.
  const missing = walk({ missing: ['2026-12-03'] }, true);
  const held = missing.hist.find((row) => row.date === '2026-12-03');
  const gap = missing.pending.find((row) => row.date === '2026-12-03');
  if (held.fieldMeta.btc.observationRelation !== 'carried-forward' || held.fieldMeta.btc.fetchedAt !== '2026-12-04T23:51:00.000Z' || !held.fieldMeta.btc.barPendingSince || !gap?.overdue
    || ALL_DAY_BAR_GAP_MS !== 12 * 3600000 || missing.violations.length) {
    fail(`v60.85 a missing 24-hour bar stays carried, re-checked and counted as a gap: ${JSON.stringify({ meta: held.fieldMeta.btc, gap, violations: missing.violations.slice(0, 3) })}`);
  }
  // The published 12/3 row (origin 383aa73b7, 12/4 00:22Z) repairs itself on the next refresh: the 12/4 bar's open is the 12/3 close.
  const published = [
    { date: '2026-12-02', btc: 58867.99, fieldMeta: { btc: { observedAt: '2026-12-02T00:00:00.000Z', fetchedAt: '2026-12-03T13:41:18.505Z', lastSuccessfulAt: '2026-12-03T13:41:18.505Z', source: 'Yahoo chart', sourceKind: 'T3_PUBLIC_DELAYED', allowedUse: 'research-history', observationRelation: 'latest-completed-close', observedAtSource: 'provider-current', sessionDate: '2026-12-02' } } },
    { date: '2026-12-03', btc: 58867.99, fieldMeta: { btc: { allowedUse: 'reference-only', observedAt: '2026-12-02T00:00:00.000Z', fetchedAt: '2026-12-03T13:41:18.505Z', lastSuccessfulAt: '2026-12-03T13:41:18.505Z', source: 'Yahoo chart', sourceKind: 'T3_PUBLIC_DELAYED', observationRelation: 'carried-forward', observedAtSource: 'provider-current', sessionDate: '2026-12-02', heldRelation: 'previous-completed-close', heldReason: 'session-already-recorded', carriedFrom: '2026-12-02' } } },
    { date: '2026-12-04', btc: null, fieldMeta: {} },
  ];
  const nextRun = Date.parse('2026-12-04T00:51:00Z');
  const liveBars = { timestamp: [day0('2026-12-02') / 1000, day0('2026-12-03') / 1000, day0('2026-12-04') / 1000], open: [59621.58, null, 52761.3203125], close: [58867.9921875, null, 52974.26] };
  settleAllDayRows(published, { btc: allDayCompletedCloses(liveBars, nextRun) }, { nowMs: nextRun, fetchedAt: iso(nextRun) });
  carryAllDayCells(published, { nowMs: nextRun, fetchedAt: iso(nextRun) });
  const [, repaired, today] = published;
  if (repaired.btc !== 52761.32 || repaired.fieldMeta.btc.sessionDate !== '2026-12-03' || repaired.fieldMeta.btc.closeFrom !== 'next-bar-open' || repaired.fieldMeta.btc.replacedCarriedFrom !== '2026-12-02'
    || today.btc !== 52761.32 || today.fieldMeta.btc.observationRelation !== 'carried-forward' || today.fieldMeta.btc.carriedFrom !== '2026-12-03' || today.fieldMeta.btc.heldReason !== 'day-in-progress') {
    fail(`v60.85 the published 12/3 row repairs on the next refresh: ${JSON.stringify(published.map((row) => [row.date, row.btc, row.fieldMeta.btc]))}`);
  }
}

// v60.85 (live 12/1 and 12/3: the sox and ndx closes reached history at 00:22Z, three hours after the 21:00Z bell): Yahoo
// stamps Nasdaq GIDS indices with their 17:16 ET official close (^SOX/^NDX regularMarketTime 22:15:59Z on 12/3). Outside
// the cash-index list that print fell to the continuous-quote leash (two hours DELAYED_IN_SESSION), so the history lane took
// the previous session's close until the print was two hours old. A post-close print of a cash index is its completed close.
for (const [symbol, observedAt] of [['^SOX', '2026-12-03T21:16:00Z'], ['^SOX', '2026-12-03T22:15:59Z'], ['^NDX', '2026-12-03T22:15:59Z']]) {
  for (const run of ['2026-12-03T21:22:00Z', '2026-12-03T22:22:00Z', '2026-12-03T23:52:00Z']) {
    if (Date.parse(observedAt) > Date.parse(run)) continue;
    const session = deriveMarketSession({ instrumentId: symbol, observedAt, now: Date.parse(run) });
    if (session !== 'MARKET_CLOSED') fail(`v60.85 ${symbol} stamped ${observedAt} is the completed close at the ${run} run, not ${session}`);
  }
}

// v60.85: the artifact itself — a completed UTC day of a 24-hour field still carried ALL_DAY_BAR_GAP_MS after it ended
// (measured on the artifact's own latest check time) is a gap, so a bar the producer cannot get is counted, not silent.
{
  const { ALL_DAY_HISTORY_FIELDS, ALL_DAY_BAR_GAP_MS, ALL_DAY_LOOKBACK_DAYS } = await import('./producer/history.mjs');
  const checkedMs = Math.max(...Object.values(latest?.fieldMeta || {}).map((meta) => Date.parse(meta?.fetchedAt || meta?.lastSuccessfulAt || '')).filter(Number.isFinite));
  const gaps = [];
  // A column the producer has not collected yet (eth before its first backfill run) has no row with a value; the
  // gap rule starts with the column, so the artifact before that run is not a gap.
  const collected = ALL_DAY_HISTORY_FIELDS.filter((field) => history.some((row) => typeof row?.[field] === 'number'));
  for (const field of collected) for (const row of history.slice(-(ALL_DAY_LOOKBACK_DAYS + 1))) {
    const meta = row.fieldMeta?.[field];
    const endMs = Date.parse(`${row.date}T00:00:00Z`) + 86400000;
    if (!(checkedMs >= endMs + ALL_DAY_BAR_GAP_MS)) continue;
    const own = typeof row[field] === 'number' && meta && meta.observationRelation !== 'carried-forward' && (meta.sessionDate || row.date) === row.date;
    if (!own) gaps.push(`${field} ${row.date} ${meta?.observationRelation || 'empty'}`);
  }
  if (gaps.length) fail(`v60.85 24-hour daily close missing ${ALL_DAY_BAR_GAP_MS / 3600000} h after its UTC day ended (gap): ${gaps.join(', ')}`);
}

console.log(JSON.stringify({
  ok: true,
  rows: history.length,
  numericFields: numericFieldCount,
  fieldEvidence: observedFieldCount,
  latestSeriesMode: latest.seriesMode,
  completedCloseFields: fields.filter((field) => Number.isFinite(latest?.[field])).length,
  nfpScaleGate: Number.isFinite(nfp) ? 'PASS' : 'SKIPPED_NO_NFP'
}));
