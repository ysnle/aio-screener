#!/usr/bin/env node
// Changing a model must not leave an unmetered paid-AI path behind.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reuseWorkerHealthEvidence } from './build-operations-status.mjs';
import { describeSharedConnection } from '../src/domain/ai/shared-connection.js';
import { PRODUCER_SOURCE_FILES } from './lib/producer-source.mjs'; // fetch-data.mjs + its split lib modules
import { AI_MODEL, AI_PROVIDER, AI_UPSTREAM_URL } from '../src/domain/ai/worker-contract.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = path => readFileSync(resolve(root, path), 'utf8');
const failures = [];
const check = (name, passed) => { if (!passed) failures.push(name); };
function sources(directory) {
  return readdirSync(resolve(root, directory), { withFileTypes: true }).flatMap(entry => {
    const path = `${directory}/${entry.name}`;
    return entry.isDirectory() ? sources(path) : /\.(?:js|mjs|yml)$/.test(path) ? [path] : [];
  });
}
const production = [
  ...sources('js'), ...sources('src'), ...sources('.github/workflows'),
  ...PRODUCER_SOURCE_FILES, 'scripts/lib/ai-shared-analysis.mjs'
];
const contractFile = 'src/domain/ai/worker-contract.js'; // names the upstream the Worker calls; nothing else may
for (const path of production) {
  const text = read(path);
  check(`P1421 ${path}: retired AI providers cannot receive production calls`, !/api\.openai\.com|api\.perplexity\.ai|OPENAI_API_KEY/.test(text));
  check(`P1421 ${path}: Claude API calls must go through the metered Worker`, path === contractFile || !/api\.anthropic\.com/.test(text));
  check(`P1421 ${path}: the provider key is published only by the AI-proxy deploy`, path === '.github/workflows/deploy-ai-proxy.yml' || !/ANTHROPIC_API_KEY/.test(text));
}
const worker = read('cloudflare-worker-proxy.js');
const { classifyWorkerDeployChanges } = await import('./worker-deploy-impact.mjs');
for (const path of ['worker/ai-budget.mjs', 'worker/ai-usage.mjs', contractFile]) {
  check(`P1421 ${path}: deploy impact includes imported pricing and receipt code`, classifyWorkerDeployChanges([path]).aiProxy === true);
}
check('P1421 the one upstream is the Claude Messages endpoint named by the contract', AI_UPSTREAM_URL === 'https://api.anthropic.com/v1/messages' && AI_PROVIDER === 'anthropic');
check('P1421 retired OpenAI upstream is absent from the Worker', !/api\.openai\.com/.test(worker));
const actions = read('.github/workflows/refresh-data.yml');
check('P1421 Actions receives automation authentication rather than a provider key', actions.includes('AIO_AUTOMATION_TOKEN') && !/ANTHROPIC_API_KEY|OPENAI_API_KEY/.test(actions));
const config = JSON.parse(read('public-config.json'));
check('P1421 public AI configuration cannot fall back to a personal key', config.ai?.chatPolicy === 'shared-worker-only' && config.ai?.serverMode === 'shared-worker-only' && config.ai?.provider === AI_PROVIDER && config.ai?.model === AI_MODEL);

// The browser certifies the route from the Worker's own /health on every load (the release-scoped
// config only names the Worker). A Worker that is not ready, or runs another provider or model, is not a route.
const health = (ai) => ({ schemaVersion: 'aio-worker-health.v1', ai: { ready: true, provider: AI_PROVIDER, model: AI_MODEL, ...ai } });
assert.equal(describeSharedConnection(health({})).ok, true, 'P1421 matching Claude API health is a route');
for (const incompatible of [{ provider: 'openai' }, { model: 'gpt-6-luna' }, { model: 'another-model' }, { ready: false }]) {
  assert.equal(describeSharedConnection(health(incompatible)).ok, false, 'P1421 another provider, model or a not-ready Worker cannot certify the route');
}
assert.equal(describeSharedConnection(health({}), false).ok, false, 'P1421 a failed health request is not a route');
const now = '2026-10-03T01:00:00.000Z';
const carried = reuseWorkerHealthEvidence({ ai: { publicChat: { health: { provider: AI_PROVIDER, model: AI_MODEL, observedAt: now, statusCode: 200 } } } }, now);
assert.equal(carried.proxyAiProvider, AI_PROVIDER, 'P1421 cached health retains provider identity');
assert.equal(carried.proxyAiModel, AI_MODEL, 'P1421 cached health retains model identity');
if (failures.length) {
  console.error(`AI budget scope failed:\n${failures.map(value => ` - ${value}`).join('\n')}`);
  process.exit(1);
}
console.log(`P1421 AI budget scope: ${production.length} production sources and provider migration fixtures passed.`);
