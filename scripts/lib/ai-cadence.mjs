// A pacing signal, never a spending gate. Only non-material changes may be
// coalesced. The shared ledger also sees searches, failed publications and chat.
import endpoints from '../../architecture/worker-endpoints.json' with { type: 'json' };
import { createHash } from 'node:crypto';
import { resolveSharedAiConfig } from './ai-shared-analysis.mjs';

const HOUR = 3600000;
export function pacingWindowMs(usage, nowMs) {
  const date = new Date(nowMs);
  const start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
  const end = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
  const spent = usage?.monthlyReservedMicroUsd;
  const budget = usage?.monthlyBudgetMicroUsd;
  if (usage?.schemaVersion !== 'aio-operator-ai-usage.v1' || usage.usageMonthUtc !== date.toISOString().slice(0, 7)
    || usage.monthlyPastSpendUnknown !== false || !Number.isSafeInteger(spent) || spent < 0
    || !Number.isSafeInteger(budget) || budget <= 0) return 4 * HOUR;
  // Smooth the first day. Leave room for questions and search before the warning.
  const pace = (spent / budget) * (end - start) / Math.max(24 * HOUR, nowMs - start);
  return (pace >= 1 ? 6 : pace >= 0.7 ? 4 : 2) * HOUR;
}

export async function automationWindowMs({ env = process.env, fetchImpl = fetch, nowMs = Date.now() } = {}) {
  const config = resolveSharedAiConfig(env);
  const { baseUrl, operatorAiUsagePath } = endpoints.proxy;
  const fallback = pacingWindowMs(null, nowMs);
  if (!config || env.GITHUB_ACTIONS !== 'true' || new URL(config.url).origin !== new URL(baseUrl).origin) return fallback;
  try {
    const response = await fetchImpl(new URL(operatorAiUsagePath, baseUrl).href, {
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(4000),
      headers: { 'X-AIO-Automation-Token': config.token }
    });
    if (response.ok) return pacingWindowMs(await response.json(), nowMs);
  } catch { /* An unreadable ledger cannot disable analysis. */ }
  console.warn('[fetch-data] AI pacing unavailable, using the default review interval');
  return fallback;
}

export function insideWindow(reading, nowMs, windowMs) {
  const age = nowMs - Date.parse(reading?.generatedAt);
  return age >= 0 && age < Math.min(windowMs, 6 * HOUR);
}

// The display text is stripped of citations. Carry the sentence links separately,
// and fall through to a fresh analysis if the original source cannot be resolved.
export function rebindSentences(previous, metrics, news, headlines) {
  if (!Array.isArray(previous.sentences) || !previous.sentences.length) return null;
  const ids = new Map([...news, ...headlines].map(row => [row.evidenceId, row.evidenceId]));
  ids.set('regime-context', 'regime-context');
  for (const row of previous.metricEvidence || []) {
    const next = metrics.find(item => item.metricId === row.metricId && item.unit === row.unit);
    if (!next) return null;
    if (row.value !== next.value && /장중|속보|현재|프리마켓|시간외|\d{1,2}:\d{2}/.test(previous.full)) return null;
    if (next.value === row.value) ids.set(row.evidenceId, next.evidenceId);
  }
  const result = [];
  for (const sentence of previous.sentences) {
    if (!Array.isArray(sentence.evidenceIds) || !sentence.text) return null;
    const evidenceIds = sentence.evidenceIds.map(id => ids.get(id));
    if (evidenceIds.some(id => !id)) return null;
    result.push({ ...sentence, evidenceIds });
  }
  return result;
}

// Provisional feeds rotate on every poll. Alert on event reports immediately;
// the full feed is still supplied when writing, and during major moves.
export function eventHeadlines(rows) {
  return rows.filter(row => row?.title && row.publishedAt && (
    row.mover || /asset-move-/.test(row.selectionReason || '')
    || /\b(?:breaking|emergency|fomc|cpi|payrolls|rate (?:cut|hike|decision)|ceasefire|trading halt|default|intervention|martial law)\b|속보|긴급|기준금리|금리 (?:인상|인하|동결)|소비자물가|비농업|고용보고서|휴전|거래정지|지급불능|시장개입/i.test(row.title)
  )).map(row => [row.title, row.source, row.publishedAt]);
}

// Keep exact settled facts and the closed news bundle. For a live print the session,
// direction and quarter-point move band matter, not the retrieval timestamp.
// A material move crossing the producer's own threshold always reopens.
export function marketReviewKey({ metricEvidence, changeOf, closedSessions, intradayRows, largeMoveDirection,
  inflationLine, newsEvidence, headlineContext, materialIntraday, inputSignature, cashflowLines, fundingLines }) {
  const metrics = metricEvidence.map(row => {
    const live = row.session && !closedSessions.includes(row.session);
    const move = changeOf.get(row.evidenceId);
    const level = live && Number.isFinite(move) ? [Math.sign(move), Math.floor(Math.abs(move) * 4)] : row.value;
    return [row.metricId, row.unit, row.session, row.source, String(row.observedAt || '').slice(0, 10), level,
      live ? null : move];
  });
  const stories = [...newsEvidence, ...headlineContext].map(row => [row.evidenceId, row.title, row.verification]);
  const moves = intradayRows.map(row => [row.field, Math.sign(row.change)]);
  return createHash('sha256').update(JSON.stringify([metrics, moves, largeMoveDirection, inflationLine,
    stories, materialIntraday, inputSignature, cashflowLines, fundingLines])).digest('hex').slice(0, 32);
}
