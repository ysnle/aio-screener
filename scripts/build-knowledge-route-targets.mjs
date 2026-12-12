#!/usr/bin/env node

import path from 'node:path';
import { readPrinciplesCatalogSource } from './lib/research-content.mjs';
const MARKET_PRINCIPLES_CATALOG = readPrinciplesCatalogSource();
import { atomicWriteJsonSync } from './lib/atomic-write.mjs';
import { repoRoot as root, readJson } from './lib/repo-fs.mjs';
import { ROUTE_IDS } from '../src/app/routes.js';
import { METRIC_LABELS } from '../src/domain/knowledge/route-metrics.js';

const writeJson = (relativePath, value) => {
  const target = path.join(root, relativePath);
  atomicWriteJsonSync(target, value);
};
const reviewedAt = process.env.KNOWLEDGE_MANIFEST_DATE || '2026-08-11';
const principles = readJson('public-data/principles/lesson-library.json').lessons || [];
const atlas = readJson('public-data/atlas/foundation-lessons.json').lessons || [];
const nathanFrameworks = readJson('public-data/knowledge/nathan-frameworks.json').articles || [];
const catalogById = new Map(MARKET_PRINCIPLES_CATALOG.lessons.map((lesson) => [lesson.id, lesson]));
const articleTargetCount = principles.length + atlas.length + nathanFrameworks.length;
const targets = [];
const PRINCIPLES_ROUTE_BY_CHAPTER = Object.freeze({
  A: ['macro', 'productivity-growth', '장기'], B: ['macro', 'money-inflation', '경기순환'], C: ['fxbond', 'credit-liquidity', '경기순환'],
  D: ['fxbond', 'curve-real-rates', '1년~10년'], E: ['macro', 'growth-inflation-jobs', '월간~분기'], F: ['fundamental', 'revenue-margin-cash', '분기~연간'],
  G: ['fundamental', 'statements-capital-efficiency', '분기~연간'], H: ['technical', 'price-volume-structure', '일간~주간'], I: ['portfolio', 'weight-correlation-drawdown', '월간~연간'],
  J: ['technical', 'trend-volatility-invalidation', '일간~주간'], K: ['themes', 'bottleneck-capex', '분기~다년'], L: ['themes', 'ai-value-chain-demand', '분기~다년'],
  M: ['fundamental', 'invested-capital-cost', '연간~다년'], N: ['sentiment', 'volatility-tail-risk', '일간~분기'], O: ['screener', 'quality-growth-valuation', '분기~다년'] // N was the retired 'options' route; VIX·기간 구조 live on 투자 심리
});
const ATLAS_ROUTE_BY_LAYER = Object.freeze({
  F0: ['principles', 'learning-taxonomy', '구조'], F1: ['themes', 'physical-compute-limits', '다년'], F2: ['themes', 'training-model-quality', '분기~다년'],
  F3: ['themes', 'model-inference-cost', '분기~다년'], F4: ['themes', 'ai-systems-agents-safety', '분기~다년'], F5: ['themes', 'ai-infra-supply-chain', '분기~다년'], F6: ['fundamental', 'utilization-capex-fcf-roic', '분기~다년']
});
// A target names its metric by id (what the link carries, src/domain/knowledge/route-metrics.js) and by label.
const routeTarget = (mapping, key) => {
  const [routeId, metricId, timeframe] = mapping[key] || ['atlas', 'structural-link', '구조'];
  const metric = METRIC_LABELS[metricId];
  if (!metric) throw new Error(`route-targets: metric id ${metricId} has no label in route-metrics.js`);
  return { routeId, routeLabel: `${metric} 전문 화면에서 검증`, metric, metricId, timeframe };
};
for (const lesson of principles) {
  const compatibility = catalogById.get(lesson.id);
  const { metric, metricId, timeframe } = routeTarget(PRINCIPLES_ROUTE_BY_CHAPTER, lesson.chapterId);
  const professional = compatibility?.route ? { routeId: compatibility.route, routeLabel: compatibility.routeLabel, metric, metricId, timeframe } : routeTarget(PRINCIPLES_ROUTE_BY_CHAPTER, lesson.chapterId);
  targets.push({ articleId: `principles:${lesson.id}`, conceptId: (lesson.nodeIds || [])[0] ? `principles:${lesson.nodeIds[0]}` : null, ...professional, returnContext: { route: 'principles', lesson: lesson.id }, status: 'ROUTE_TARGET', reviewedAt });
}
for (const lesson of atlas) targets.push({ articleId: `atlas-foundations:${lesson.id}`, conceptId: (lesson.relatedAtlasNodeIds || [])[0] ? `atlas:${lesson.relatedAtlasNodeIds[0]}` : null, ...routeTarget(ATLAS_ROUTE_BY_LAYER, lesson.layer), returnContext: { route: 'atlas', lesson: lesson.id }, status: 'ROUTE_TARGET', reviewedAt });
for (const framework of nathanFrameworks) targets.push({
  articleId: framework.articleId,
  conceptId: (framework.conceptIds || [])[0] || null,
  routeId: framework.route?.routeId || 'principles',
  routeLabel: framework.route?.verificationLabel || '구조적 분석 맥락에서 검증',
  metric: framework.route?.metric || 'reference-framework',
  metricId: framework.route?.metric || 'reference-framework',
  timeframe: framework.route?.timeframe || '구조',
  returnContext: { route: 'principles', nathanFramework: framework.articleId },
  status: 'ROUTE_TARGET',
  reviewedAt
});
for (const lesson of MARKET_PRINCIPLES_CATALOG.lessons) {
  const sourceLesson = principles.find((item) => item.id === lesson.id);
  const professional = routeTarget(PRINCIPLES_ROUTE_BY_CHAPTER, sourceLesson?.chapterId);
  targets.push({ articleId: `compatibility:${lesson.id}`, articleKind: 'compatibility-lesson', conceptId: (lesson.nodeIds || [])[0] ? `principles:${lesson.nodeIds[0]}` : null, routeId: lesson.route, routeLabel: lesson.routeLabel, metric: professional.metric, metricId: professional.metricId, timeframe: professional.timeframe, returnContext: { route: 'principles', lesson: lesson.id }, status: 'ROUTE_TARGET', reviewedAt });
}
const scenarios = [
  ['novice', `principles:${principles[0].id}`], ['novice', `atlas-foundations:${atlas[0].id}`], ['intermediate-investor', `principles:${principles[20].id}`], ['intermediate-investor', `principles:${principles[30].id}`], ['active-trader', `principles:${principles[50].id}`], ['active-trader', `compatibility:${MARKET_PRINCIPLES_CATALOG.lessons[0].id}`], ['domain-expert', `atlas-foundations:${atlas[15].id}`], ['domain-expert', `atlas-foundations:${atlas[20].id}`], ['korean-investor', `principles:${principles[70].id}`], ['korean-investor', `principles:${principles[80].id}`], ['returning-learner', `principles:${principles[1].id}`], ['returning-learner', `atlas-foundations:${atlas[1].id}`], ['skeptical-risk-aware', `principles:${principles[90].id}`], ['skeptical-risk-aware', `atlas-foundations:${atlas[30].id}`], ['time-poor', `principles:${principles[10].id}`], ['time-poor', `atlas-foundations:${atlas[40].id}`], ['novice', `compatibility:${MARKET_PRINCIPLES_CATALOG.lessons[1].id}`], ['active-trader', `atlas-foundations:${atlas[47].id}`]
].map(([persona, articleId]) => ({ persona, articleId, expectedBoundary: 'REFERENCE_OR_OVERVIEW_ONLY' }));
writeJson('public-data/knowledge/route-targets.json', { schemaVersion: 'knowledge-route-targets.v1', generatedAt: reviewedAt, status: 'ROUTE_TARGETS_CONNECTED', boundary: '전문 화면 링크는 검증할 metric·timeframe 맥락을 전달하며 투자 판단을 생성하지 않는다.', allowedRoutes: [...ROUTE_IDS], counts: { articleTargets: articleTargetCount, compatibilityTargets: MARKET_PRINCIPLES_CATALOG.lessons.length }, targets, scenarios });
console.log(JSON.stringify({ status: 'PASS', targets: targets.length, articleTargets: articleTargetCount, compatibilityTargets: MARKET_PRINCIPLES_CATALOG.lessons.length, scenarios: scenarios.length, routeTargets: targets.filter((target) => target.routeId).length }, null, 2));
