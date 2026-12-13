import { normalizeScreenerRow, screenerEnvelope } from '../normalize/screener.js';
import { yieldToMain } from '../../platform/lifecycle.js';
import { deriveScreenerSetupProfile } from '../../domain/screener/setup-profile.js';
import { calculationRow, createScreenDefinition, stableHash } from '../contracts/screener.js';
import { runScreen, summarizeScreenReadiness, SCREEN_ENGINE_VERSION } from '../../domain/screener/screen-engine.js';
import { SUPPLIED_MATERIALS_META, SUPPLIED_MATERIAL_CLAIM_IDS } from '../../domain/research/reference-index.js';
import { NATHAN_PREVIOUS_THREADS_FRAMEWORK_IDS, NATHAN_ANALYSIS_PROTOCOL, nathanConceptId } from '../../domain/research/nathan-framework-ids.js';
import { CONDITIONAL_EVIDENCE_VERSION } from '../../domain/screener/conditional-evidence.js';
import { EVIDENCE_LINEAGE_VERSION } from '../../domain/screener/evidence-lineage.js';
import { RANKING_CONTRACTS } from '../screener-extended.js';
import { withOverallRanks } from '../../domain/screener/overall-rank.js';

const SCREENER_RESEARCH_MAPPING = Object.freeze(SUPPLIED_MATERIALS_META.routeMappings?.screener || {});
const SCREENER_REFERENCE_FRAMEWORK_IDS = Object.freeze([
  ...new Set([
    ...(SCREENER_RESEARCH_MAPPING.sectionIds || []),
    ...(SCREENER_RESEARCH_MAPPING.nathanFrameworkIds || [])
  ])
]);

export function createScreenerOrchestrator({ provider, commands, getState = () => ({}), ranker = null, rankingContext = () => ({}), onRankingResult = null, yieldImpl = yieldToMain } = {}) {
  if (!provider?.readCurrent || !commands?.setData) throw new Error('SCREENER_ORCHESTRATOR_DEPENDENCY_INVALID');
  // ARX-04: provider.readCurrent() now performs a real fetch (src/data/providers/screener.js),
  // so this orchestrator awaits it instead of treating it as a synchronous legacy projection.
  // Route-scoped pageShown dispatch plus the generation guard prevent duplicate artifact reads and
  // stale results during rapid navigation. refresh:done remains global because it publishes a new
  // shared screener artifact to the native consumer.
  let generation = 0;
  let disposed = false;
  // Normalized rows keyed by the provider's row object: a quotes-only read hands back the rows it reused unchanged.
  let normalizedRowCache = new WeakMap();
  // The last full derivation. A quotes-only tick whose provider read reused every row object unchanged (no quote that
  // a row may use arrived) has the same ranking input, so re-ranking ~5,000 rows, re-running the screen and publishing
  // an identical slice (which re-renders the page) is skipped. Any changed row, a new artifact, a different ranking
  // context or an old derivation runs the full path. The age bound matches the provider's own row-reuse window.
  let lastDerivation = null;
  const calculationRowCache = new WeakMap();
  const DERIVATION_REUSE_MAX_MS = 5 * 60 * 1000;
  const sameRows = (left, right) => left.length === right.length && left.every((row, index) => row === right[index]);
  // A full derivation over the 확장 universe is seconds of work on a slow device. Yielding between stages and inside the
  // per-row passes keeps it from becoming one long task that blocks input; a newer sync or a route change then wins.
  // 100 rows: a 400-row slice measured 220–370 ms on a phone-class CPU (4x throttle), a long task of its own.
  const ROW_CHUNK = 100;
  async function mapInChunks(rows, mapRow, isLive) {
    const out = new Array(rows.length);
    for (let start = 0; start < rows.length; start += ROW_CHUNK) {
      if (start) { await yieldImpl(); if (!isLive()) return null; }
      const end = Math.min(rows.length, start + ROW_CHUNK);
      for (let index = start; index < end; index += 1) out[index] = mapRow(rows[index]);
    }
    return out;
  }
  async function sync({ scope, refresh = true, quotesOnly = false } = {}) {
    const thisGeneration = ++generation;
    let raw;
    try { raw = await provider.readCurrent({ signal: scope?.signal, refresh, quotesOnly }); }
    catch (error) {
      if (disposed || thisGeneration !== generation || scope?.signal?.aborted || error?.name === 'AbortError') return null;
      throw error;
    }
    const isLive = () => !disposed && thisGeneration === generation && !(scope && !scope.isCurrent());
    if (!isLive()) return null;
    // The same rows normalizeScreener returns, mapped in chunks: one pass over the whole universe is a long task of its own.
    const normalizedRows = Array.isArray(raw?.rows) ? await mapInChunks(raw.rows, (row) => normalizeScreenerRow(row, normalizedRowCache), isLive) : [];
    if (!normalizedRows || !isLive()) return null;
    const normalized = screenerEnvelope(raw, normalizedRows.filter((row) => row.symbol));
    const context = rankingContext?.() || {};
    const derivationKey = JSON.stringify([
      normalized.revision || null, normalized.metadata?.universeScope || null, normalized.metadata?.fundamentalCoveragePct ?? null,
      !!normalized.metadata?.fmpOk, context.weights || null, context.weightsPolicy || null, context.regimeLabel || null
    ]);
    const derivedAt = Number.isFinite(context.now) ? context.now : Date.now();
    if (quotesOnly && !refresh && lastDerivation && lastDerivation.key === derivationKey
      && derivedAt - lastDerivation.derivedAt < DERIVATION_REUSE_MAX_MS && sameRows(lastDerivation.rows, normalized.rows)) {
      return null;
    }
    // calculationRow is pure on the normalized row, and a quotes-only read hands back unchanged rows as the same
    // objects, so only rows whose quote changed are re-gated.
    const calculationRows = await mapInChunks(normalized.rows, (row) => {
      let calc = calculationRowCache.get(row);
      if (!calc) { calc = calculationRow(row); calculationRowCache.set(row, calc); }
      return calc;
    }, isLive);
    if (!calculationRows) return null;
    const ranking = typeof ranker === 'function' ? ranker({
      rows: calculationRows,
      weights: context.weights || null,
      // Only a user-profile request is explicit. The model's own neutral
      // default keeps model-default (renormalize) semantics.
      weightsPolicy: context.weightsPolicy === 'explicit' || context.weightsPolicy === 'model-default' ? context.weightsPolicy : null,
      regimeLabel: context.regimeLabel || null,
      fundamentalCoveragePct: Number.isFinite(Number(normalized.metadata.fundamentalCoveragePct)) ? Number(normalized.metadata.fundamentalCoveragePct) : 0,
      fmpOk: !!normalized.metadata.fmpOk,
      now: Number.isFinite(context.now) ? context.now : Date.now(),
      inputVersion: normalized.revision || 'unknown'
    }) : null;
    const bySymbol = new Map((ranking?.rows || []).map((row) => [row.sym || row.symbol, row]));
    const universeScope = normalized.metadata?.universeScope === 'extended' ? 'extended' : 'core';
    await yieldImpl();
    if (!isLive()) return null;
    const mergedRows = await mapInChunks(normalized.rows, (row) => {
      const result = bySymbol.get(row.sym || row.symbol);
      const merged = result ? { ...row, ...result, symbol: row.symbol, sym: row.sym } : { ...row, rank: null, score: null, factorScores: {}, quantSignal: null };
      // Under the extended contract every row says so (the ticker page labels its rank from this).
      return { ...merged, ...(universeScope === 'extended' ? { rankingUniverse: 'extended' } : {}), setupProfile: deriveScreenerSetupProfile(calculationRow(merged)) };
    }, isLive);
    if (!mergedRows) return null;
    // The overall rank (ordinal by the unrounded composite inside each market) is set once here, beside the
    // percentile it refines; the screen run below adds its own order (screenRank) and keeps this one.
    const rankedRows = withOverallRanks(mergedRows);
    const screenDefinition = createScreenDefinition({
      screenId: 'native-screener-workbench',
      version: 1,
      name: 'Native Screener Workbench 기본 결과',
      objective: 'research-relative-ranking',
      filtersAST: { type: 'and', children: [] },
      requiredFields: ['price.ret3m', 'price.pctSma200', 'price.rsi14'],
      ranking: { field: 'rank', direction: 'desc' },
      columns: ['identity.symbol', 'identity.name', 'rank', 'price.ret3m', 'price.rsi14'],
      referenceFrameworkIds: SCREENER_REFERENCE_FRAMEWORK_IDS,
      referenceConceptIds: NATHAN_PREVIOUS_THREADS_FRAMEWORK_IDS.map(nathanConceptId),
      referenceQuestionIds: NATHAN_PREVIOUS_THREADS_FRAMEWORK_IDS.flatMap((id) => [`${id}:confirmation`, `${id}:invalidation`]),
      referenceProcessingStages: NATHAN_ANALYSIS_PROTOCOL.stages,
      referenceTimeSeriesIds: SCREENER_RESEARCH_MAPPING.timeSeriesIds,
      referenceClaimIds: SUPPLIED_MATERIAL_CLAIM_IDS,
      referenceBoundary: SUPPLIED_MATERIALS_META.operationalUse,
      minCoverage: 0.8,
      regimePolicy: { mode: 'reference-only', autoPromote: false }
    });
    await yieldImpl();
    if (!isLive()) return null;
    const screenResult = runScreen({
      definition: screenDefinition,
      rows: rankedRows,
      snapshotId: normalized.snapshotId || normalized.revision || 'unknown',
      providerSet: [normalized.metadata?.source || 'screener-artifact'],
      engineVersion: SCREEN_ENGINE_VERSION
    });
    const runBySymbol = new Map(screenResult.rows.map((row) => [row.sym || row.symbol, row]));
    const rows = rankedRows.map((row) => {
      const result = runBySymbol.get(row.sym || row.symbol);
      return result ? { ...row, screenStatus: result.screenStatus, screenRank: result.screenRank, rankExplanation: result.rankExplanation } : row;
    });
    const readiness = summarizeScreenReadiness(rows, screenDefinition.requiredFields);
    // P1168 (13 잔여·SCR-UX-07): 이 이력은 사용자 실행이 아니라 이 producer가 sync마다 도는
    // **파이프라인 기준 run**이다. 그런데 같은 결과를 매번 덧붙여 화면 재진입마다 2→4→6으로
    // 늘었고, 이름은 사용자 실행처럼 읽혔다. 같은 snapshot·같은 정의의 동일 resultHash는 다시
    // 쌓지 않고 마지막 항목을 갱신하며, 기계 실행임을 provenance로 남긴다.
    const priorRuns = getState?.()?.screener?.runHistory || [];
    const pipelineEntry = { ...screenResult.run, origin: 'pipeline-sync' };
    const lastRun = priorRuns[priorRuns.length - 1];
    const runHistory = lastRun && lastRun.origin === 'pipeline-sync'
      && lastRun.resultHash && lastRun.resultHash === pipelineEntry.resultHash
      ? [...priorRuns.slice(0, -1), pipelineEntry]
      : [...priorRuns, pipelineEntry].slice(-20);
    const result = {
      ...normalized,
      rows,
      screenDefinition,
      lastRun: screenResult.run,
      runHistory,
      readiness,
      workbenchHash: stableHash({ screenDefinition: screenDefinition.definitionHash, run: screenResult.run.resultHash }),
      metadata: {
        ...normalized.metadata,
        researchContext: {
          referenceId: SUPPLIED_MATERIALS_META.id,
          sourceKind: SUPPLIED_MATERIALS_META.sourceKind,
          operationalUse: SUPPLIED_MATERIALS_META.operationalUse,
          frameworkIds: [...(screenDefinition.referenceFrameworkIds || [])],
          conceptIds: [...(screenDefinition.referenceConceptIds || [])],
          questionIds: [...(screenDefinition.referenceQuestionIds || [])],
          processingStages: [...(screenDefinition.referenceProcessingStages || [])],
          timeSeriesIds: [...(screenDefinition.referenceTimeSeriesIds || [])],
          claimIds: [...(screenDefinition.referenceClaimIds || [])],
          sourceExtensionPacketId: SUPPLIED_MATERIALS_META.sourceExtensions?.packetId || null,
          pipelineVersion: SUPPLIED_MATERIALS_META.sourceExtensions?.pipeline?.version || null,
          conditionalEvidenceVersion: CONDITIONAL_EVIDENCE_VERSION,
          evidenceLineageVersion: EVIDENCE_LINEAGE_VERSION,
          requiredLineage: [...(SUPPLIED_MATERIALS_META.sourceExtensions?.pipeline?.requiredLineage || [])],
          boundary: screenDefinition.referenceBoundary,
          currentClaimsAllowed: false,
          rankingUse: 'none'
        },
        ranking: ranking ? {
          // The population this ranking was computed over (core universe, or core + extended shard).
          contract: RANKING_CONTRACTS[universeScope].id,
          contractLabel: RANKING_CONTRACTS[universeScope].label,
          universeScope,
          modelVersion: ranking.modelVersion,
          populationPolicy: ranking.populationPolicy,
          populationMarket: ranking.populationMarket,
          byMarket: ranking.byMarket,
          inputVersion: ranking.inputVersion,
          available: ranking.available,
          ranked: ranking.ranked,
         activeFactors: ranking.activeFactors,
         activeFactorRegime: ranking.activeFactorRegime,
         activeFactorWeights: ranking.activeFactorWeights,
          appliedFactorWeights: ranking.appliedFactorWeights,
          inactiveFactorReasons: ranking.inactiveFactorReasons,
          factorCoverage: ranking.factorCoverage,
          qualityStatus: ranking.qualityStatus,
          confidence: ranking.confidence,
          compositeConfidence: ranking.compositeConfidence,
          confidenceMeaning: ranking.confidenceMeaning,
          inputAudit: ranking.inputAudit,
          sectorNeutrality: ranking.sectorNeutrality,
          outlierDiagnostics: ranking.outlierDiagnostics,
          regimeStability: ranking.regimeStability,
          turnoverStability: ranking.turnoverStability,
          researchBoundary: ranking.researchBoundary
          } : null,
        workbench: {
          contractVersion: 'screener-workbench.v1',
          engineVersion: SCREEN_ENGINE_VERSION,
          definitionHash: screenDefinition.definitionHash,
          runId: screenResult.run.runId,
          resultHash: screenResult.resultHash,
          readiness
        }
      }
    };
    // A failed or successful re-rank publishes/discards the hold the same way on both surfaces (the legacy wrapper and
    // the native orchestrator share the semantics, not copies). It is told only about the ranking that is published: a
    // run overtaken after the ranker (a newer sync, a disposed scope) leaves the hold and weights of the shown one.
    if (!isLive()) return null;
    if (typeof onRankingResult === 'function') {
      try { onRankingResult(ranking, context); } catch (_) {}
    }
    commands.setData(result, { updatedAt: result.updatedAt });
    lastDerivation = { key: derivationKey, derivedAt, rows: normalized.rows };
    return result;
  }
  function dispose() { disposed = true; }
  return Object.freeze({ sync, dispose });
}
