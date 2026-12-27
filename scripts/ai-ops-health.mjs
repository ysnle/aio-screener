#!/usr/bin/env node
// Deterministic AIO AI-operations & token-efficiency health diagnostic.
// Inspects tracked production artifacts (data.json, event-briefs.json, public-config.json,
// v2 manifest/snapshot) without making any live API calls or mutating files.
// Usage:
//   node scripts/ai-ops-health.mjs [--markdown|--json] [--public-safe] [--self-test]
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const AI_OPS_THRESHOLDS = Object.freeze({
  monthlySoftTargetUsd: 20,
  monthlyWarnPercent: 80,
  screenReadingOutputTokenWarn: 2500,
  screenReadingAvgOutputWarn: 2200,
  blockedReadingsAlertCount: 3,
  staleSnapshotHoursWarn: 36,
});

function readJsonSafe(path) {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function latestMonthKey(ledger) {
  if (!ledger || typeof ledger !== 'object') return null;
  const keys = Object.keys(ledger).filter((k) => /^\d{4}-\d{2}$/.test(k)).sort();
  return keys.length ? keys[keys.length - 1] : null;
}

function roundUsd(n) {
  return Math.round((Number(n) || 0) * 10000) / 10000;
}

export function evaluateAiOpsHealth({
  dataJson = null,
  eventBriefs = null,
  publicConfig = null,
  v2Manifest = null,
  v2NewsArchive = null,
  nowMs = Date.now(),
} = {}) {
  const warnings = [];
  const alerts = [];
  const recommendations = [];

  // 1. Screen readings telemetry
  const readingsObj = dataJson?.screenReadings?.readings && typeof dataJson.screenReadings.readings === 'object'
    ? dataJson.screenReadings.readings
    : {};
  const screenEntries = Object.entries(readingsObj).map(([screen, rec]) => ({
    screen,
    status: rec?.status || 'unknown',
    reason: rec?.reason || null,
    issues: Array.isArray(rec?.issues) ? rec.issues : [],
    model: rec?.model || null,
    inputTokens: Number(rec?.usage?.inputTokens ?? rec?.usage?.input_tokens ?? 0) || 0,
    outputTokens: Number(rec?.usage?.outputTokens ?? rec?.usage?.output_tokens ?? 0) || 0,
    estimatedUsd: Number(rec?.estimatedUsd ?? 0) || 0,
    blockedSince: rec?.blockedSince || null,
    basis: rec?.basis || null,
  }));

  const verifiedScreens = screenEntries.filter((e) => e.status === 'verified');
  const blockedScreens = screenEntries.filter((e) => e.status === 'blocked');
  const outputBloatScreens = screenEntries.filter((e) => e.outputTokens > AI_OPS_THRESHOLDS.screenReadingOutputTokenWarn);

  if (blockedScreens.length >= AI_OPS_THRESHOLDS.blockedReadingsAlertCount) {
    alerts.push(`screenReadings blocked ${blockedScreens.length}/${screenEntries.length} (${blockedScreens.map((s) => `${s.screen}:${s.reason || 'blocked'}`).join(', ')})`);
  } else if (blockedScreens.length > 0) {
    warnings.push(`screenReadings blocked ${blockedScreens.length}/${screenEntries.length} (${blockedScreens.map((s) => `${s.screen}:${s.issues.join('+') || s.reason || 'blocked'}`).join(', ')})`);
    recommendations.push('차단 사유를 확인하세요. 잔액 부족이면 유료 응답이 재개될 때까지 해설을 갱신할 수 없습니다.');
  }

  if (outputBloatScreens.length > 0) {
    warnings.push(`excessive screen-reading output tokens (> ${AI_OPS_THRESHOLDS.screenReadingOutputTokenWarn}): ${outputBloatScreens.map((s) => `${s.screen}=${s.outputTokens}`).join(', ')}`);
  }

  // 2. Screen readings monthly ledger
  const srLedger = dataJson?.screenReadings?.ledger || {};
  const srMonth = latestMonthKey(srLedger);
  const srCurrent = srMonth ? srLedger[srMonth] : null;
  const srAvgOut = srCurrent && srCurrent.requests > 0
    ? Math.round((srCurrent.outputTokens || 0) / srCurrent.requests)
    : 0;
  if (srAvgOut > AI_OPS_THRESHOLDS.screenReadingAvgOutputWarn) {
    warnings.push(`screenReadings ${srMonth} avg output ${srAvgOut} tok/req exceeds ${AI_OPS_THRESHOLDS.screenReadingAvgOutputWarn} (adaptive thinking bloat signature)`);
  }

  // 3. Last-run pipeline AI usage
  const aiUsage = dataJson?.meta?.aiUsage || null;
  const purposes = aiUsage?.purposes || {};
  const srPurpose = purposes['screen-reading'] || null;
  const srLastAvgOut = srPurpose && srPurpose.requests > 0
    ? Math.round((srPurpose.outputTokens || 0) / srPurpose.requests)
    : 0;
  const workersAiOffload = Number(purposes['headline-translation:workers-ai']?.requests || 0);
  const claudeTranslation = Number(purposes['headline-translation']?.requests || 0);

  // 4. Event briefs ledger
  const ebLedger = eventBriefs?.costLedger || null;
  const ebMonth = ebLedger?.month || null;
  const ebUsd = Number(ebLedger?.estimatedUsd || 0) || 0;
  const ebBriefCount = Array.isArray(eventBriefs?.briefs) ? eventBriefs.briefs.length : 0;
  const ebStatusStr = typeof eventBriefs?.status === 'string'
    ? eventBriefs.status
    : eventBriefs?.status && typeof eventBriefs.status === 'object'
      ? Object.entries(eventBriefs.status).map(([k, v]) => `${k}=${v}`).join(', ')
      : null;

  // 5. Combined monthly budget estimate (same active month when aligned)
  const activeMonth = new Date(nowMs).toISOString().slice(0, 7);
  const investigationUsd = Number(dataJson?.marketInvestigation?.ledger?.[activeMonth]?.estimatedUsd) || 0;
  const monthly = aiUsage?.monthly?.month === activeMonth ? aiUsage.monthly : null;
  const additionalUsd = ['market-analysis', 'headline-translation', 'slot-summary']
    .reduce((sum, key) => sum + (Number(monthly?.purposes?.[key]?.estimatedUsd) || 0), 0);
  const srUsd = srMonth === activeMonth ? (Number(srCurrent?.estimatedUsd || 0) || 0) : 0;
  const ebAlignedUsd = ebMonth === activeMonth ? ebUsd : 0;
  const trackedBatchUsd = roundUsd(srUsd + ebAlignedUsd + investigationUsd + additionalUsd);
  const targetPct = Math.round((trackedBatchUsd / AI_OPS_THRESHOLDS.monthlySoftTargetUsd) * 1000) / 10;

  if (targetPct >= 100) {
    alerts.push(`tracked batch AI spend (${activeMonth}) reached ${targetPct}% of soft monthly target`);
  } else if (targetPct >= AI_OPS_THRESHOLDS.monthlyWarnPercent) {
    warnings.push(`tracked batch AI spend (${activeMonth}) at ${targetPct}% of soft monthly target`);
  }

  // 6. Public config & v2 artifact readiness
  const aiConfig = publicConfig?.ai || null;
  const workerConfigured = Boolean(aiConfig?.workerUrl && aiConfig?.routeStatus === 'PUBLISHED');
  if (!workerConfigured) {
    warnings.push('public-config.json ai.routeStatus is not PUBLISHED');
  }

  const dataGeneratedAt = dataJson?.meta?.generatedAt || null;
  const dataAgeHours = dataGeneratedAt && Number.isFinite(Date.parse(dataGeneratedAt))
    ? Math.round(((nowMs - Date.parse(dataGeneratedAt)) / 3_600_000) * 10) / 10
    : null;

  const v2SnapshotId = v2Manifest?.snapshotId || v2Manifest?.latest || null;
  const v2ArchiveCount = Array.isArray(v2NewsArchive?.items) ? v2NewsArchive.items.length : 0;
  const v2PickCount = Array.isArray(v2NewsArchive?.picks) ? v2NewsArchive.picks.length : 0;
  if (!v2SnapshotId) {
    warnings.push('v2 manifest.json missing or has no latest snapshot');
    recommendations.push('Actions 배포의 스냅샷 변환 결과를 확인하세요.');
  }

  const status = alerts.length > 0 ? 'alert' : warnings.length > 0 ? 'warn' : 'ok';

  return {
    schemaVersion: 'aio-ai-ops-health.v1',
    generatedAt: new Date(nowMs).toISOString(),
    status,
    ok: true,
    activeMonth,
    dataGeneratedAt,
    dataAgeHours,
    worker: {
      configured: workerConfigured,
      model: aiConfig?.model || null,
      routeStatus: aiConfig?.routeStatus || null,
    },
    screenReadings: {
      total: screenEntries.length,
      verified: verifiedScreens.length,
      blocked: blockedScreens.length,
      blockedDetails: blockedScreens.map((s) => ({
        screen: s.screen,
        reason: s.reason,
        issues: s.issues,
        outputTokens: s.outputTokens,
        blockedSince: s.blockedSince,
      })),
      outputBloatScreens: outputBloatScreens.map((s) => ({ screen: s.screen, outputTokens: s.outputTokens })),
      monthlyLedger: srCurrent
        ? {
            month: srMonth,
            requests: srCurrent.requests || 0,
            inputTokens: srCurrent.inputTokens || 0,
            outputTokens: srCurrent.outputTokens || 0,
            avgOutputTokens: srAvgOut,
            estimatedUsd: roundUsd(srCurrent.estimatedUsd || 0),
          }
        : null,
    },
    pipelineLastRun: aiUsage
      ? {
          sharedRequests: aiUsage.sharedRequests || 0,
          workersAiRequests: aiUsage.workersAiRequests || 0,
          inputTokens: aiUsage.inputTokens || 0,
          outputTokens: aiUsage.outputTokens || 0,
          screenReadingAvgOutput: srLastAvgOut,
          translationWorkersAiOffload: workersAiOffload,
          translationClaudeFallback: claudeTranslation,
          marketAnalysisOutcome: purposes['market-analysis']?.outcome || null,
          screenReadingOutcome: srPurpose?.outcome || null,
        }
      : null,
    eventBriefs: {
      month: ebMonth,
      requests: ebLedger?.requests || 0,
      estimatedUsd: roundUsd(ebUsd),
      briefCount: ebBriefCount,
      status: ebStatusStr,
    },
    budgetSummary: {
      activeMonth,
      trackedBatchUsd,
      investigationUsd, additionalUsd: roundUsd(additionalUsd), additionalSince: monthly?.since || null,
      softTargetUsd: AI_OPS_THRESHOLDS.monthlySoftTargetUsd,
      trackedBatchPercent: targetPct,
    },
    v2Sync: {
      latestSnapshot: v2SnapshotId,
      newsArchiveItems: v2ArchiveCount,
      aioPicks: v2PickCount,
    },
    alerts,
    warnings,
    recommendations,
  };
}

export function collectAiOpsHealth(repoRoot = root, nowMs = Date.now()) {
  const dataJson = readJsonSafe(join(repoRoot, 'public-data', 'data.json'));
  const eventBriefs = readJsonSafe(join(repoRoot, 'public-data', 'event-briefs.json'));
  const publicConfig = readJsonSafe(join(repoRoot, 'public-config.json'));
  const v2Latest = readJsonSafe(join(repoRoot, 'v2', 'apps', 'web', 'public', 'data', 'latest.json'));
  const latestId = v2Latest?.snapshotId || v2Latest?.latest || null;
  const v2NewsArchive = latestId
    ? readJsonSafe(join(repoRoot, 'v2', 'apps', 'web', 'public', 'data', 'snapshots', latestId, 'news-archive.json'))
    : null;
  return evaluateAiOpsHealth({ dataJson, eventBriefs, publicConfig, v2Manifest: v2Latest, v2NewsArchive, nowMs });
}

export function formatAiOpsMarkdown(report, { publicSafe = false } = {}) {
  const badge = report.status === 'alert' ? 'ALERT' : report.status === 'warn' ? 'WARN' : 'OK';
  const sr = report.screenReadings;
  const lr = report.pipelineLastRun;
  const eb = report.eventBriefs;
  const budgetLine = publicSafe
    ? `- **Batch AI Budget Utilization (${report.activeMonth || 'n/a'})**: ${report.budgetSummary.trackedBatchPercent < AI_OPS_THRESHOLDS.monthlyWarnPercent ? `< ${AI_OPS_THRESHOLDS.monthlyWarnPercent}% (정상)` : `>= ${AI_OPS_THRESHOLDS.monthlyWarnPercent}% (점검 필요)`}`
    : `- **Tracked Batch AI Spend (${report.activeMonth || 'n/a'})**: $${report.budgetSummary.trackedBatchUsd.toFixed(4)} / $${report.budgetSummary.softTargetUsd} soft target (${report.budgetSummary.trackedBatchPercent}%)`;

  const lines = [
    `# AIO AI Operations & Token Efficiency Health [${badge}]`,
    '',
    `- **Data Snapshot**: \`${report.dataGeneratedAt || 'unknown'}\` (age ${report.dataAgeHours ?? '?'}h) · **v2 Snapshot**: \`${report.v2Sync.latestSnapshot || 'missing'}\` (${report.v2Sync.newsArchiveItems} 7d news, ${report.v2Sync.aioPicks} AIO PICKs)`,
    `- **Shared Worker**: ${report.worker.configured ? `PUBLISHED (\`${report.worker.model || 'unknown'}\`)` : 'NOT PUBLISHED'}`,
    budgetLine,
    '게시된 자동화 기록 기준 추정치입니다. 대화·미게시 실행·다른 서비스 이용료는 포함하지 않습니다.',
    report.budgetSummary.additionalSince ? '시장 분석·번역·요약 집계 시작 ' + report.budgetSummary.additionalSince : '시장 분석·번역·요약 집계 전입니다.',
    `- **Screen Readings**: ${sr.verified}/${sr.total} verified, ${sr.blocked} blocked${sr.monthlyLedger ? ` (${sr.monthlyLedger.month}: ${sr.monthlyLedger.requests.toLocaleString()} reqs, avg ${sr.monthlyLedger.avgOutputTokens.toLocaleString()} out-tok/req${publicSafe ? '' : `, $${sr.monthlyLedger.estimatedUsd.toFixed(4)}`})` : ''}`,
    `- **Last Pipeline Run**: ${lr ? `${lr.sharedRequests} Claude reqs + ${lr.workersAiRequests} Workers AI reqs (${lr.inputTokens.toLocaleString()} in / ${lr.outputTokens.toLocaleString()} out, screen-reading avg ${lr.screenReadingAvgOutput.toLocaleString()} out-tok, market-analysis=${lr.marketAnalysisOutcome})` : 'unavailable'}`,
    `- **Event Briefs (${eb.month || 'n/a'})**: ${eb.briefCount} briefs, ${eb.requests} reqs${publicSafe ? '' : `, $${eb.estimatedUsd.toFixed(4)}`} (status=${eb.status || 'unknown'})`,
  ];

  if (sr.blockedDetails.length > 0) {
    lines.push('', '## Blocked Screen Readings');
    for (const b of sr.blockedDetails) {
      lines.push(`- \`${b.screen}\`: ${b.reason || 'blocked'} [${b.issues.join(', ') || 'no-issues'}] (out=${b.outputTokens} tok, since ${b.blockedSince || '?'})`);
    }
  }
  if (report.alerts.length > 0) {
    lines.push('', '## Alerts');
    for (const a of report.alerts) lines.push(`- [ALERT] ${a}`);
  }
  if (report.warnings.length > 0) {
    lines.push('', '## Warnings');
    for (const w of report.warnings) lines.push(`- [WARN] ${w}`);
  }
  if (report.recommendations.length > 0) {
    lines.push('', '## Recommendations');
    for (const r of report.recommendations) lines.push(`- ${r}`);
  }
  return `${lines.join('\n')}\n`;
}

// Public Actions logs show only the warning band and whether the ledger covers the month.
export function publicUsageSummary(report) {
  const { trackedBatchPercent: pct, additionalSince } = report.budgetSummary;
  const band = pct >= 100 ? '월 목표 도달' : pct >= AI_OPS_THRESHOLDS.monthlyWarnPercent ? '월 목표의 80% 이상' : '월 목표의 80% 미만';
  const since = additionalSince?.slice(0, 10);
  const coverage = /^\d{4}-\d{2}-\d{2}$/.test(since) ? since + '부터 시장 분석·번역·요약 포함' : '시장 분석·번역·요약 집계 전';
  return ['### AI 자동화 비용 추정 (' + report.activeMonth + ' UTC)', band + ' · ' + coverage,
    '게시된 자동화만 집계합니다. 대화와 미게시 실행은 빠져 있어 계정 총액은 더 클 수 있습니다.',
    '화면 해설 ' + report.screenReadings.verified + '/' + report.screenReadings.total + '개 검증 완료'].join('\n\n');
}

function runSelfTest() {
  const sample = evaluateAiOpsHealth({
    dataJson: {
      meta: {
        generatedAt: '2026-12-24T20:00:00.000Z',
        aiUsage: {
          sharedRequests: 4,
          workersAiRequests: 2,
          inputTokens: 12000,
          outputTokens: 3200,
          monthly: { month: '2026-12', since: '2026-12-20T00:00:00Z', purposes: { 'market-analysis': { estimatedUsd: 0.6 }, 'screen-reading': { estimatedUsd: 1.8 } } },
          purposes: {
            'market-analysis': { requests: 1, outputTokens: 900, outcome: 'verified' },
            'screen-reading': { requests: 2, outputTokens: 2100, outcome: 'verified' },
            'headline-translation:workers-ai': { requests: 2 },
          },
        },
      },
      marketInvestigation: { ledger: { '2026-12': { estimatedUsd: 0.1 } } },
      screenReadings: {
        readings: {
          signal: { status: 'blocked', reason: 'validation-failed', issues: ['too-long'], usage: { inputTokens: 10000, outputTokens: 6100 }, blockedSince: '2026-12-24T20:00:00Z' },
          macro: { status: 'verified', usage: { inputTokens: 8000, outputTokens: 950 } },
        },
        ledger: {
          '2026-12': { requests: 100, inputTokens: 800000, outputTokens: 280000, estimatedUsd: 1.8 },
        },
      },
    },
    eventBriefs: { status: 'ok', briefs: [{ id: '1' }], costLedger: { month: '2026-12', requests: 20, estimatedUsd: 0.4 } },
    publicConfig: { ai: { workerUrl: 'https://aio-proxy.zmfhd007.workers.dev', routeStatus: 'PUBLISHED', model: 'claude-haiku-5-5' } },
    v2Manifest: { latest: '2026-12-24' },
    v2NewsArchive: { items: [{ id: 'n1' }], picks: [{ id: 'n1' }] },
    nowMs: Date.parse('2026-12-25T00:00:00Z'),
  });

  if (sample.status !== 'warn') throw new Error(`expected warn status, got ${sample.status}`);
  if (sample.screenReadings.blocked !== 1 || sample.screenReadings.outputBloatScreens.length !== 1) {
    throw new Error(`expected 1 blocked & 1 outputBloat screen, got ${JSON.stringify(sample.screenReadings)}`);
  }
  if (sample.budgetSummary.trackedBatchUsd !== 2.9) {
    throw new Error(`expected trackedBatchUsd=2.9, got ${sample.budgetSummary.trackedBatchUsd}`);
  }
  const pubMd = formatAiOpsMarkdown(sample, { publicSafe: true });
  if ([publicUsageSummary(sample), pubMd].some(line => /\$\d/.test(line))) {
    throw new Error('public-safe markdown must never expose raw USD amounts');
  }
  const clean = evaluateAiOpsHealth({
    dataJson: {
      meta: { generatedAt: '2026-12-24T20:00:00.000Z', aiUsage: { sharedRequests: 2, workersAiRequests: 1, inputTokens: 8000, outputTokens: 1400, purposes: { 'market-analysis': { requests: 1, outputTokens: 800, outcome: 'verified' }, 'screen-reading': { requests: 1, outputTokens: 600, outcome: 'verified' } } } },
      screenReadings: { readings: { macro: { status: 'verified', usage: { inputTokens: 6000, outputTokens: 700 } } }, ledger: { '2026-12': { requests: 50, inputTokens: 300000, outputTokens: 40000, estimatedUsd: 0.25 } } },
    },
    eventBriefs: { status: 'ok', briefs: [], costLedger: { month: '2026-12', requests: 10, estimatedUsd: 0.1 } },
    publicConfig: { ai: { workerUrl: 'https://aio-proxy.zmfhd007.workers.dev', routeStatus: 'PUBLISHED', model: 'claude-haiku-5-5' } },
    v2Manifest: { latest: '2026-12-24' },
    v2NewsArchive: { items: [], picks: [] },
    nowMs: Date.parse('2026-12-25T00:00:00Z'),
  });
  if (clean.status !== 'ok') throw new Error(`expected ok status for clean fixture, got ${clean.status}`);
  console.log('ai-ops-health self-test OK');
}

function main() {
  const flags = new Set(process.argv.slice(2));
  if (flags.has('--self-test')) {
    runSelfTest();
    return 0;
  }
  const report = collectAiOpsHealth(root);
  if (flags.has('--summary')) {
    console.log(publicUsageSummary(report));
  } else if (flags.has('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    process.stdout.write(formatAiOpsMarkdown(report, { publicSafe: flags.has('--public-safe') }));
  }
  return 0;
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  process.exitCode = main();
}
