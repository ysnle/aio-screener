import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { buildDomainReceipt } from './fetch-sec-fundamentals.mjs';
import { reconcileSecEquity, reconcileSecRecord, reconcileSecRevenueShares } from '../src/domain/fundamental/sec-report.js';
import { readSecLedger, secLedgerSkipNote } from './lib/sec-ledger.mjs';
import { expandSecRecords } from '../src/data/contracts/sec-projection.js';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
// The canonical ledger is producer-only (data-store branch). The producer runs this gate with the ledger it
// just wrote; CI restores it only when its digest matches this checkout's manifest. Without it, the projection-only
// contract (identity, size bound, manifest self-consistency, receipt fixtures) still runs and the source-vs-projection
// comparison is skipped with a label, never passed silently.
const ledger = readSecLedger();
const sourceText = ledger.present ? ledger.text : null;
const runtimeText = read('public-data/sec-fundamentals-summary.json');
const source = ledger.present ? ledger.data : null;
const runtimeArtifact = JSON.parse(runtimeText);
// Records are compared after the record-defaults expansion every reader applies.
const runtime = { ...runtimeArtifact, data: expandSecRecords(runtimeArtifact) };
const manifest = JSON.parse(read('public-data/sec-fundamentals-summary.manifest.json'));
const canonicalText = (value) => value.replace(/\r\n?/g, '\n');
const sha256 = (value) => createHash('sha256').update(canonicalText(value)).digest('hex');
const canonicalBytes = (value) => Buffer.byteLength(canonicalText(value));
const fail = (message) => { throw new Error(`[sec-runtime-projection] ${message}`); };

if (sha256('alpha\nbeta\n') !== sha256('alpha\r\nbeta\r\n') || canonicalBytes('alpha\nbeta\n') !== canonicalBytes('alpha\r\nbeta\r\n')) fail('projection digest accounting is checkout-newline dependent');

if (runtime.schemaVersion !== 'sec-fundamentals-runtime-summary.v1' || runtime.artifactRole !== 'BOUNDED_PAGE_PROJECTION') fail('runtime projection identity is invalid');
if (canonicalBytes(runtimeText) > 1024 * 1024) fail(`runtime projection exceeds 1 MiB: ${canonicalBytes(runtimeText)}`);
const runtimeSymbols = Object.keys(runtime.data || {});
if (manifest.runtimeSha256 !== sha256(runtimeText) || manifest.runtimeBytes !== canonicalBytes(runtimeText) || manifest.records !== runtimeSymbols.length) fail('projection runtime digest/byte/count manifest drifted');
if (!/^[0-9a-f]{64}$/.test(String(manifest.sourceSha256 || '')) || !(manifest.sourceBytes > 0)) fail('projection manifest does not name its canonical source digest');
if (!source) console.log(secLedgerSkipNote('sec-runtime-projection', 'source-vs-projection field, equity, digest and published-receipt checks', ledger));
const sourceSymbols = source ? Object.keys(source.data || {}) : [];
// The publish-time heal is idempotent, so a healed source passes through the projection unchanged.
for (const symbol of sourceSymbols) {
  const once = reconcileSecRevenueShares(source.data[symbol]);
  if (reconcileSecRevenueShares(once) !== once) fail(`${symbol} revenue/shares heal is not idempotent`);
}
if (source && (sourceSymbols.length !== runtimeSymbols.length || sourceSymbols.some((symbol) => !runtime.data[symbol]))) fail('runtime symbol coverage differs from canonical source');
for (const symbol of sourceSymbols) {
  // The producer heals revenue/shares at publish time (reconcileSecRevenueShares) before the
  // projection is built, so the projection's own idempotent heal leaves these fields equal to the source.
  const canonical = source.data[symbol];
  const projected = runtime.data[symbol];
  for (const field of ['symbol', 'cik', 'observedAt', 'filedAt', 'accession', 'revenue', 'netIncome']) {
    if (projected?.[field] !== canonical?.[field]) fail(`${symbol} field drift: ${field}`);
  }
  if (projected?.pit?.observations) fail(`${symbol} leaked append-only PIT observations into the page projection`);
  if ((projected?.pit?.observationCount || 0) !== (canonical?.pit?.observationCount || 0)) fail(`${symbol} PIT coverage count drifted`);
}

// ── P1449: the projection is the shipped path, so the P1402 parent-equity reconcile must run
// here. A projection that copied a pre-fix record verbatim ships the NCI/AOCI mis-tag that the
// runtime catch cannot repair — the page-side reconcile needs the observations that are stripped.
const projectionSource = read('scripts/build-sec-runtime-projection.mjs');
for (const token of ['reconcileSecRecord(record)', "from '../src/domain/fundamental/sec-report.js'"]) {
  if (!projectionSource.includes(token)) fail(`the runtime projection builder must reconcile parent equity itself (${token} missing)`);
}
{
  // The builder's reconcileSecRecord carries the parent-equity repair: a same-filing StockholdersEquity row replaces the total.
  const record = { equity: 100, observedAt: '2026-06-30', accession: 'a', pit: { observations: { equity: [{ periodEnd: '2026-06-30', accession: 'a', concept: 'StockholdersEquity', value: 80 }] } } };
  if (reconcileSecRecord(structuredClone(record))?.equity !== 80 || reconcileSecEquity(structuredClone(record))?.equity !== 80) fail('reconcileSecRecord must apply the parent-equity repair (reconcileSecEquity)');
  // P1449 deterministic incident fixture: Agilent FY2025 shipped -226M (AOCI-tagged NCI total)
  // while the same filing's parent StockholdersEquity row held 6,741,000,000 (alongside comparative FY2024 5,898,000,000).
  const agilentFixture = {
    symbol: 'A',
    equity: -226000000,
    observedAt: '2025-10-31',
    accession: '0001090872-25-000019',
    pit: {
      observations: {
        equity: [
          { periodEnd: '2025-10-31', accession: '0001090872-25-000019', concept: 'StockholdersEquity', value: 6741000000 },
          { periodEnd: '2024-10-31', accession: '0001090872-25-000019', concept: 'StockholdersEquity', value: 5898000000 },
        ],
      },
    },
  };
  if (reconcileSecRecord(structuredClone(agilentFixture))?.equity !== 6741000000) {
    fail('P1449 fixture: Agilent FY2025 negative AOCI/NCI equity must reconcile to parent StockholdersEquity 6741000000');
  }
}
for (const symbol of sourceSymbols) {
  const canonical = source.data[symbol];
  const projected = runtime.data[symbol];
  const reconciled = reconcileSecEquity(canonical);
  // The projection drops a redundant `equityConcept: 'StockholdersEquity'` (the shipped
  // record IS the parent basis by policy) but keeps the conflict evidence; the comparator mirrors
  // that rule so the identity the reader sees is exactly what the runtime gets.
  const expectedConcept = reconciled?.equityConcept === 'StockholdersEquity' ? undefined : reconciled?.equityConcept;
  if (projected?.equity !== reconciled?.equity || (projected?.equityConcept ?? undefined) !== (expectedConcept ?? undefined)) {
    fail(`${symbol} projection equity must equal reconcileSecEquity(source record): projected=${projected?.equity} reconciled=${reconciled?.equity}`);
  }
  // P1449 live invariant: whenever Agilent's latest filing carries a same-period, same-filing parent
  // StockholdersEquity observation, the shipped projection must equal that parent row (not an NCI/AOCI mis-tag).
  if (symbol === 'A') {
    const sameFilingParent = (canonical?.pit?.observations?.equity || []).find(
      (row) =>
        row.periodEnd === canonical.observedAt &&
        (!canonical.accession || row.accession === canonical.accession) &&
        row.concept === 'StockholdersEquity' &&
        Number.isFinite(row.value),
    );
    if (sameFilingParent && runtime.data.A.equity !== sameFilingParent.value) {
      fail(`Agilent A shipped equity must equal same-filing parent StockholdersEquity ${sameFilingParent.value}: ${runtime.data.A.equity}`);
    }
  }
}
if (source && (manifest.sourceSha256 !== sha256(sourceText) || manifest.runtimeSha256 !== sha256(runtimeText))) fail('projection digest manifest drifted');
if (source && (manifest.sourceBytes !== canonicalBytes(sourceText) || manifest.runtimeBytes !== canonicalBytes(runtimeText) || manifest.records !== runtimeSymbols.length)) fail('projection byte/count manifest drifted');

// ── P1169 (17 작업 단위 1 / 06 O06): domain receipt ────────────────────────────────────────────
// A SEC batch records per-symbol errors, keeps going and returns normally, so the job's exit code
// is not evidence that the domain was collected. The receipt must separate "this batch updated
// rows" from "previously stored rows stayed published", and it must not treat the file's
// generatedAt as freshness. These fixtures drive the producer's own pure builder.
const batchAt = '2026-09-22T00:00:00.000Z';
const priorReceipt = { lastSuccessfulObservation: '2026-09-19T00:00:00.000Z' };
const row = (symbol, status, attemptedAt = batchAt) => ({ symbol, ...(status ? { status } : {}), attemptedAt });
const rows = (count, status) => Array.from({ length: count }, (unused, index) => row(`${status || 'LEGACY'}-${index}`, status));
const base = { domain: 'sec-fundamentals', attemptedAt: batchAt, priorReceipt, eligible: 655, batchLimit: 24 };

const allFailed = buildDomainReceipt({ ...base, attempted: 24, updated: 0, stored: 562, failures: rows(24, 'TRANSIENT_PROVIDER_FAILURE') });
if (allFailed.publication.status !== 'NO_REFRESH_RETAINED') fail(`a batch whose every attempt failed must not read as collection success: ${allFailed.publication.status}`);
if (allFailed.counts.retained !== 562 || allFailed.counts.retained !== allFailed.counts.eligible - allFailed.counts.pendingEligible - allFailed.counts.updated) fail('a total-failure batch must report the retained rows it kept publishing');
if (allFailed.lastSuccessfulObservation !== priorReceipt.lastSuccessfulObservation) fail('lastSuccessfulObservation advanced without a single updated row');
if (allFailed.thisBatch.transientFailed !== 24 || allFailed.thisBatch.updated !== 0) fail('a total-failure batch must record 24 transient failures and 0 updates');

const partial = buildDomainReceipt({ ...base, attempted: 24, updated: 10, stored: 562, failures: rows(14, 'TRANSIENT_PROVIDER_FAILURE') });
if (partial.publication.status !== 'PARTIAL') fail(`a partially collected batch must not read as either success or total failure: ${partial.publication.status}`);
if (partial.lastSuccessfulObservation !== batchAt) fail('a batch that updated rows must advance lastSuccessfulObservation');
if (partial.counts.updated + partial.counts.retained !== 562) fail('updated + retained must reconcile with stored');

const terminal = buildDomainReceipt({ ...base, attempted: 5, updated: 0, stored: 100, failures: rows(5, 'TERMINAL_UNSUPPORTED') });
if (terminal.thisBatch.terminalUnsupported !== 5 || terminal.thisBatch.transientFailed !== 0) fail('a terminal taxonomy exclusion must not be counted as a transient failure');
if (terminal.publication.status !== 'NO_REFRESH_RETAINED') fail(`an all-terminal batch still collected nothing and must not read as success: ${terminal.publication.status}`);

// status 없는 구형 원장 기록은 이번 batch 실패도 terminal도 아니다.
const legacy = buildDomainReceipt({ ...base, attempted: 0, updated: 0, stored: 562, failures: rows(24, null) });
if (legacy.ledger.legacyUnknown !== 24 || legacy.ledger.transientFailed !== 0 || legacy.ledger.terminalUnsupported !== 0) fail('legacy ledger rows without a status must stay in their own class');
if (legacy.publication.status !== 'NOT_ATTEMPTED') fail(`a batch with nothing due is not a collection result: ${legacy.publication.status}`);

// 발행된 원장 그대로의 성격 구분(문서 17의 terminal 68 / transient 3 / status 없는 구형 24).
if (source) {
  const publishedLedger = buildDomainReceipt({
    ...base,
    attempted: source.attempted || 0,
    updated: source.updated || 0,
    stored: source.stored || 0,
    eligible: source.eligible || 0,
    failures: source.failures || []
  });
  if (publishedLedger.ledger.total !== (source.failures || []).length) fail('receipt ledger total drifted from the published failure ledger');
  if (publishedLedger.ledger.terminalUnsupported + publishedLedger.ledger.transientFailed + publishedLedger.ledger.legacyUnknown !== publishedLedger.ledger.total) fail('every published ledger row must fall into exactly one receipt class');
}

// 배선: 생산자가 receipt를 발행하고 projection이 소비자에게 넘긴다.
// 계약의 정본 구현은 scripts/lib/domain-receipt.mjs로 이전했다 — 본체 토큰은 정본에서,
// SEC 발행 배선 토큰은 생산자 소스에서 검사한다.
const receiptImplSource = read('scripts/lib/domain-receipt.mjs');
for (const token of ['buildDomainReceipt', 'lastSuccessfulObservation', 'NO_REFRESH_RETAINED', 'legacyUnknown', 'generatedAtIsNotFreshness']) {
  if (!receiptImplSource.includes(token)) fail(`the canonical domain-receipt builder must keep its contract (${token} missing)`);
}
const producerSource = read('scripts/fetch-sec-fundamentals.mjs');
for (const token of ['buildDomainReceipt', 'domainReceipt:']) {
  if (!producerSource.includes(token)) fail(`the SEC producer must publish the domain receipt (${token} missing)`);
}
if (!read('scripts/build-sec-runtime-projection.mjs').includes('domainReceipt')) fail('the runtime projection must forward the domain receipt instead of dropping it with the failure ledger');

if (source?.domainReceipt) {
  const receipt = source.domainReceipt;
  if (receipt.schemaVersion !== 'domain-receipt.v1' || receipt.domain !== 'sec-fundamentals') fail('the published receipt identity is invalid');
  if (receipt.counts.updated !== source.updated || receipt.counts.attempted !== source.attempted) fail('the published receipt does not reconcile with the artifact counters');
  if (receipt.counts.retained !== Math.max(0, (source.stored || 0) - (source.updated || 0))) fail('the published receipt retained count does not reconcile with stored - updated');
  if (receipt.counts.updated === 0 && receipt.publication.status === 'SUCCESS') fail('the published receipt claims success for a batch that updated nothing');
} else if (source) {
  console.log('[sec-runtime-projection] domain receipt not yet published in the checked-in artifact; it is written by the next SEC producer run.');
}

console.log(JSON.stringify({ ok: true, ledger: source ? 'compared' : `P1757-skipped-${ledger.stale ? 'stale' : 'absent'}`, records: runtimeSymbols.length, sourceBytes: manifest.sourceBytes, runtimeBytes: manifest.runtimeBytes, reductionPct: Math.round((1 - manifest.runtimeBytes / manifest.sourceBytes) * 1000) / 10, receiptFixtures: 5 }));
