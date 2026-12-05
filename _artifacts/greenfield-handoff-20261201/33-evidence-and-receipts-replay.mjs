import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { buildPublishableAnswerPlan, evidenceCanPublish, supportedNumbersFromEvidence, figuresSupported, answerEntities, claimSourceUrl } from '../src/ai/response/publication.js';
import * as answerPublication from '../src/ai/response/publication.js';
import { createAnswerPlan, validateClaimLedger } from '../src/ai/response/claim-ledger.js';
import { renderAnswerPlan } from '../src/ai/response/renderer.js';
import { installAIRequestPipeline } from '../src/ai/response/request-pipeline.js';
import { evaluateEvidenceUse } from '../src/ai/policy/evidence-use.js';
import { prepareOpenAiBudget, verifiedOpenAiCharge, OPENAI_MODEL } from '../worker/openai-budget.mjs';
import { buildDomainReceipt } from '../scripts/lib/domain-receipt.mjs';
import { buildDomainReceipts } from '../scripts/producer/receipts.mjs';
import { deriveFredCycle } from '../scripts/lib/refresh-continuity.mjs';

const source = 'e4a17715db36dc9db2528dcdc3b3509af013ee09';
const main = 'fff0a3f7a166899ef75255de98c877eeea391bb5';
const [repo, output] = process.argv.slice(2);
const cases = [];
function check(id, unit, input, expected, fn) {
  try {
    const actual = fn();
    cases.push({ id, unit, input, expected, actual, match: isDeepStrictEqual(actual, expected) });
  } catch (error) { cases.push({ id, unit, input, expected, error: String(error), match: false }); }
}

const now = Date.parse('2026-12-02T02:00:00Z');
const evidence = (fields = {}) => ({ evidenceId: 'seen-1', asOf: '2026-12-01', status: 'verified', rights: 'APPROVED_LOCAL', allowedUse: 'reference', source: 'close-basis', basis: 'close', entity: 'NVDA', metric: 'price', unit: 'USD', value: 123.45, ...fields });
const claim = (fields = {}) => ({ evidenceIds: ['seen-1'], asOf: '2026-12-01', status: 'verified', allowedUse: 'reference', source: 'close-basis', entity: 'NVDA', metric: 'price', unit: 'USD', value: 123.45, type: 'metric', text: 'NVDA 종가 123.45달러.', ...fields });
const publication = (rows, claims = [], summary = '', currentSensitive = true, entities = ['NVDA']) => buildPublishableAnswerPlan(createAnswerPlan({ summary, claims }), rows, currentSensitive, { nowMs: now, entities });

check('PUB-01', 'ai/publication:buildPublishableAnswerPlan', 'correct entity/metric/source/day/value; published row supplies the display label', ['NVDA 종가', 'USD'], () => { const c = publication([evidence()], [claim({ text: 'NVDA의 값 999다.' })]).plan.claims.claims[0]; return [c?.text, c?.unit]; });
check('PUB-02', 'ai/publication:buildPublishableAnswerPlan', 'same fact, three separate wrong identity/dimension/date cases', [0, 0, 0], () => [{ entity: 'AAPL' }, { unit: 'KRW' }, { asOf: '2026-11-30' }].map((field) => publication([evidence()], [claim(field)]).plan.claims.claims.length));
check('PUB-03', 'ai/publication:buildPublishableAnswerPlan', 'verified claim asks for decision use; bound row is limited to reference', false, () => publication([evidence()], [claim({ allowedUse: 'decision' })]).plan.claims.claims.some((r) => r.allowedUse === 'decision'));
check('PUB-04', 'ai/publication:buildPublishableAnswerPlan', 'two different same-day prices use the same evidence ID', [0, 0], () => { const rows = [evidence(), evidence({ value: 456.78 })]; return [[...rows], [...rows].reverse()].map((input) => publication(input, [claim()]).plan.claims.claims.length); });
check('PUB-05', 'ai/publication:evidenceCanPublish', 'blocked rights, snippet, future, date-free reference metadata', [false, false, false, true], () => [{ rights: 'BLOCKED' }, { contentDepth: 'SNIPPET' }, { asOf: '2026-12-03' }, { asOf: null }].map((prop) => evidenceCanPublish(evidence(prop), now)));
const nvdaSent = 'NVDA 종가는 123.45달러입니다.';
check('PUB-06', 'ai/publication:buildPublishableAnswerPlan', 'only AAPL evidence and a NVDA question', '', () => publication([evidence({ entity: 'AAPL' })], [], nvdaSent).plan.summary);
check('PUB-07', 'ai/publication:buildPublishableAnswerPlan', 'NVDA close with its own evidence', nvdaSent, () => publication([evidence()], [], nvdaSent).plan.summary);
check('PUB-08', 'ai/publication:figuresSupported', 'a stored close, a close named as current, and an intraday value named as close', [true, false, false], () => {
  const entities = answerEntities(['NVDA']);
  const close = supportedNumbersFromEvidence([evidence()], now, { entities });
  const trade = supportedNumbersFromEvidence([evidence({ asOf: '2026-12-01T21:05:00Z', status: 'live', source: 'quote', basis: 'intraday' })], now, { entities });
  return [figuresSupported(nvdaSent, close, { entities }), figuresSupported('NVDA 현재가는 123.45달러입니다.', close, { entities }), figuresSupported(nvdaSent, trade, { entities })];
});
check('PUB-09', 'ai/renderer:renderAnswerPlan', 'the same digits in percentage prose and a bound USD price must be separately labelled', true, () => renderAnswerPlan(createAnswerPlan({ summary: '시장의 변동은 123.45%였습니다.', claims: [claim({ text: 'NVDA 종가' })] })).includes('NVDA 종가'));
check('PUB-10', 'ai/publication:claimSourceUrl', 'HTTPS with tracking parameters and fragment; plain HTTP', ['https://example.org/source?a=1', ''], () => [claimSourceUrl('https://example.org/source?a=1&utm_source=feed#section'), claimSourceUrl('http://example.org/source')]);
check('PUB-11', 'ai/claim-ledger:validateClaimLedger', 'one ledger repeated claim id with distinct meanings', false, () => validateClaimLedger(createAnswerPlan({ claims: [claim({ claimId: 'same' }), claim({ claimId: 'same', value: 123.46 })] }).claims).ok);
check('PUB-12', 'ai/policy:evaluateEvidenceUse', 'failed evidence, known reference evidence, declared decision grant', [false, false, true], () => [{ status: 'failed', allowedUse: 'decision' }, evidence(), evidence({ allowedUse: 'decision' })].map((value) => evaluateEvidenceUse(value, 'decision').allowed));
const collect = (evidence) => installAIRequestPipeline({ AIO_ARCH: { getAIOrchestrator: () => ({ answerPublication }) } })._aioCollectAIClaimEvidence({ evidence });
check('PUB-13', 'ai/request-pipeline:_aioCollectAIClaimEvidence', 'ordinary request catches conflicting same-ID values before publication', ['conflict', 0], () => { const rows = collect([evidence(), evidence({ value: 456.78 })]); return [rows[0].status, publication(rows, [claim()]).plan.claims.claims.length]; });
check('PUB-14', 'ai/request-pipeline:_aioCollectAIClaimEvidence', 'same evidence tuple, permission changes to blocked; either ordering', [0, 0], () => { const rows = [evidence(), evidence({ rights: 'BLOCKED', allowedUse: 'none' })]; return [rows, [...rows].reverse()].map((input) => publication(collect(input), [claim()]).plan.claims.claims.length); });

const budget = prepareOpenAiBudget({ input: '검증된 시장 자료', max_output_tokens: 64 });
const baseReceipt = { id: 'resp_1', object: 'response', model: OPENAI_MODEL, status: 'completed', output: [], usage: { input_tokens: 80, output_tokens: 20, total_tokens: 100 } };
check('AI-COST-01', 'worker/openai-budget:verifiedOpenAiCharge', '80 input and 20 output tokens at the pinned pricing constants', 22, () => verifiedOpenAiCharge(baseReceipt, budget));
check('AI-COST-02', 'worker/openai-budget:verifiedOpenAiCharge', 'total non-conserving, 1 output over budget, absent total, uncapped incomplete', [null, null, null, null], () => [
  { ...baseReceipt, usage: { input_tokens: 80, output_tokens: 20, total_tokens: 99 } },
  { ...baseReceipt, usage: { input_tokens: 80, output_tokens: 65, total_tokens: 145 } },
  { ...baseReceipt, usage: { input_tokens: 80, output_tokens: 20 } },
  { ...baseReceipt, status: 'incomplete', incomplete_details: { reason: 'cancelled' } },
].map((value) => verifiedOpenAiCharge(value, budget)));
const searched = prepareOpenAiBudget({ input: '확인할 시장 자료', max_output_tokens: 64, tools: [{ type: 'web_search', search_context_size: 'low', return_token_budget: 'default' }] }, { AI_WEB_SEARCH_ENABLED: 'true' });
check('AI-COST-03', 'worker/openai-budget:verifiedOpenAiCharge', 'one completed billed search, three searches for a two-search request, missing output', [11022, null, null], () => [
  { ...baseReceipt, output: [{ type: 'web_search_call' }] },
  { ...baseReceipt, output: Array.from({ length: 3 }, () => ({ type: 'web_search_call' })) },
  { ...baseReceipt, output: undefined },
].map((value) => verifiedOpenAiCharge(value, searched)));

const lastSuccess = '2026-12-01T10:15:00Z';
const attempt = '2026-12-01T13:15:00Z';
const ownReceipt = (fields) => buildDomainReceipt({ attemptedAt: attempt, priorReceipt: { lastSuccessfulObservation: lastSuccess }, ...fields });
const state = (value) => [value.publication.status, value.lastSuccessfulObservation, value.counts.retained];
check('OPS-RECEIPT-01', 'scripts/lib/domain-receipt:buildDomainReceipt', 'a fully failed refresh with one carried value', ['NO_REFRESH_RETAINED', lastSuccess, 1], () => state(ownReceipt({ eligible: 1, attempted: 1, updated: 0, stored: 1 })));
check('OPS-RECEIPT-02', 'scripts/lib/domain-receipt:buildDomainReceipt', '2 attempted, 1 updated, failure row carries another attempt timestamp', ['PARTIAL', attempt, 1], () => state(ownReceipt({ eligible: 2, attempted: 2, updated: 1, stored: 2, failures: [{ status: 'TRANSIENT_PROVIDER_FAILURE', attemptedAt: lastSuccess }] })));
check('OPS-RECEIPT-03', 'scripts/producer/receipts:buildDomainReceipts', 'a still-fresh BEA cache copied without another provider attempt', ['NOT_ATTEMPTED', lastSuccess, 1], () => state(buildDomainReceipts({ previousMeta: { domainReceipts: { 'macro-bea': { lastSuccessfulObservation: lastSuccess } } }, attemptedAt: attempt, generatedAt: attempt, symbolCount: 0, quotes: [], failed: [], news: null, previousNews: null, fredSeriesIds: [], fredFetchedKeys: [], fredFailedSeries: [], planes: { bea: { status: 'cached-fresh', attemptedAt: lastSuccess, lastSuccessfulAt: lastSuccess } } })['macro-bea']));
check('OPS-RECEIPT-04', 'scripts/lib/refresh-continuity:deriveFredCycle', 'one failed expected series, last-known-good previous, one fresh series', ['partial', lastSuccess, true], () => { const r = deriveFredCycle({ configured: true, expected: ['a', 'b'], current: { a: 2, _attemptedAt: attempt }, previous: { b: 5 }, previousMeta: { fredLastSuccessfulAt: lastSuccess }, attemptedAt: attempt }); return [r.status, r.lastSuccessfulAt, r.lkgUsed]; });

const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 12 * 1024 * 1024, windowsHide: true }).trim();
const changes = git('log', '--reverse', '--format=%H', `${source}..${main}`, '--', 'public-data/data.json').split(/\r?\n/).filter(Boolean);
const seen = [];
for (const rev of [source, ...changes]) {
  const data = JSON.parse(git('show', `${rev}:public-data/data.json`));
  seen.push({ revision: rev, generatedAt: data.meta.generatedAt, domains: Object.fromEntries([
    ['macro-bea', '_bea'], ['macro-bls', '_bls'], ['treasury-curve', '_treasury'],
  ].map(([id, prop]) => {
    const provider = data.macro?.[prop];
    const receipt = data.meta.domainReceipts?.[id];
    return [id, { upstream: provider?.status ?? null, sourceFetchedAt: provider?.fetchedAt ?? null, sourceSuccess: provider?.lastSuccessfulAt ?? null, receipt: receipt?.publication?.status ?? null, receiptObservation: receipt?.lastSuccessfulObservation ?? null, updated: receipt?.counts?.updated ?? null }];
  })) });
}
const cachedPromotions = Object.fromEntries(['macro-bea','macro-bls','treasury-curve'].map((id) => {
  const candidates = seen.filter((r) => r.domains[id].upstream === 'cached-fresh');
  const promoted = candidates.filter((r) => { const x = r.domains[id]; return x.updated > 0 && Date.parse(x.receiptObservation) > Date.parse(x.sourceSuccess || x.sourceFetchedAt || ''); });
  const delta = (r) => { const x = r.domains[id]; return (Date.parse(x.receiptObservation) - Date.parse(x.sourceSuccess || x.sourceFetchedAt)) / 60000; };
  const project = (r) => r ? { revision: r.revision, recorded: r.domains[id], deltaMinutes: +delta(r).toFixed(1) } : null;
  return [id, { cached: candidates.length, countedAsNewerSuccessfulObservation: promoted.length, first: project(promoted[0]), max: project([...promoted].sort((a, b) => delta(b) - delta(a))[0]) }];
}));
const totals = { cases: cases.length, matched: cases.filter((entry) => entry.match).length, mismatched: cases.filter((entry) => !entry.match).length };
if (output) writeFileSync(output, JSON.stringify({ source, main, totals, cases, receipts: { revisions: seen, cachedPromotions } }, null, 2) + '\n');
console.log(JSON.stringify({ totals, mismatched: cases.filter((entry) => !entry.match), publishRevisions: seen.length, cachedPromotions }, null, 2));
