// S5 (ADR-0003): the one statement of what the browser and the shared AI Worker must agree on. The Worker
// (cloudflare-worker-proxy.js, worker/ai-budget.mjs) imports it through its bundle, the browser through
// src/app/chat-globals.js (AIO.aiWorkerContract) and src/domain/ai/shared-connection.js. The model id, the body limit and
// the header names were literals in five files, and the client's trim target (180 KB) sat beside a Worker limit (200 KiB)
// it never named. Pure constants: no imports, safe for the Worker, the domain and the classic shell.

/** The only model the shared Worker serves (owner 2026-12-06: Claude API through the shared Worker). */
export const AI_PROVIDER = 'anthropic';
export const AI_MODEL = 'claude-haiku-5-5';
/** The Worker route every AI request posts to, and the provider endpoint and API version behind it. */
export const AI_ROUTE_PATH = '/ai';
export const AI_UPSTREAM_URL = 'https://api.anthropic.com/v1/messages';
export const AI_API_VERSION = '2026-10-21';

/** The Worker refuses a request whose UTF-8 text is larger than this. */
export const AI_REQUEST_MAX_BYTES = 200 * 1024;
/** What the chat trims its instructions + input to: the limit less room for the request framing (model, tools, flags). */
export const AI_CLIENT_BODY_TARGET_BYTES = 180000;

export const AI_HEADERS = Object.freeze({
  appToken: 'X-AIO-App-Token',
  operatorToken: 'X-AIO-Operator-Token',
  automationToken: 'X-AIO-Automation-Token',
  idempotencyKey: 'X-AIO-Idempotency-Key',
  requestId: 'X-AIO-Request-Id',
  maxTokens: 'X-AIO-Max-Tokens'
});

export const AI_WORKER_CONTRACT = Object.freeze({ provider: AI_PROVIDER, model: AI_MODEL, routePath: AI_ROUTE_PATH, requestMaxBytes: AI_REQUEST_MAX_BYTES, clientBodyTargetBytes: AI_CLIENT_BODY_TARGET_BYTES, headers: AI_HEADERS });
