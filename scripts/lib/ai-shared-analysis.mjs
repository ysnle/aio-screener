import { randomUUID } from 'node:crypto';
import { HEADLINE_GLOSSARY_PAIRS } from '../../src/domain/briefing/headline-terms.js';
import { AI_MODEL, AI_ROUTE_PATH } from '../../src/domain/ai/worker-contract.js';
import { extractMessageText, sharedAiUsage } from '../../src/domain/ai/messages-payload.js'; // one reading for the producers and the browser

// The free Workers AI path gets the same market glossary as the shared-model prompt.
const HEADLINE_TRANSLATE_GLOSSARY = HEADLINE_GLOSSARY_PAIRS.map(([en, ko]) => `${en} → ${ko}`).join(', ');

export const SHARED_AI_MODEL = AI_MODEL;

// Actions carries only a Worker credential. The provider key never leaves the Worker.
export function resolveSharedAiConfig(env = process.env) {
  const token = env.AIO_AUTOMATION_TOKEN;
  if (typeof token !== 'string' || token.length < 32 || /[\r\n]/.test(token)) return null;
  try {
    const url = new URL(env.AI_PROXY_URL || '');
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null;
    const base = url.pathname.replace(/\/$/, '');
    url.pathname = base + AI_ROUTE_PATH;
    const translateUrl = new URL(url.href);
    translateUrl.pathname = `${base}/workers-ai/translate`;
    return { url: url.href, translateUrl: translateUrl.href, token };
  } catch { return null; }
}

export { extractMessageText, sharedAiUsage };

// ---- request profiles ---------------------------------------------------------------------------------------------
// Every producer request to the shared Worker is one of four shapes (Claude Messages API through the Worker's /ai route;
// admission: worker/ai-budget.mjs). The token ceiling and the effort of a lane live here once; a lane names its profile
// and the purpose its request is logged under. Thinking is adaptive on every lane and its tokens count inside max_tokens,
// so each ceiling leaves room for it beside the answer. The first production run on Claude (2026-12-06) spent the whole
// ceiling on every market reading (4000) and screen reading (1500) before the answer ended, so the ceilings are several
// times the answer; only used tokens are billed.
export const SHARED_AI_PROFILES = Object.freeze({
  // Plain Korean prose checked by a deterministic validator afterwards (market reading, translation fallback, slot summary).
  // Low effort with room to think: replays of 27 production inputs (ai-effort-experiment, 2026-11-11/12) passed the
  // validator more often with brief reasoning than without, and medium added errors and minutes, no passes.
  analysis: Object.freeze({ maxOutputTokens: 12000, effort: 'low' }),
  // A JSON-schema answer over a fetched primary source (earnings release, FOMC statement, press-conference transcript).
  structured: Object.freeze({ maxOutputTokens: 8000, effort: 'low' }),
  // One bounded hosted search on an official/report domain list.
  search: Object.freeze({ maxOutputTokens: 4000, effort: 'low', maxUses: 1 }),
  // One round of a bounded tool loop: hosted search beside data tools, a JSON-schema answer when the model stops
  // calling. Each round is its own reserved request (the Worker admits one web_search tool and at most 12 custom tools);
  // the round, call and request caps are the caller's.
  investigation: Object.freeze({ maxOutputTokens: 12000, effort: 'low', maxUses: 2 })
});

// Every purpose prefix a producer logs (the X-AIO-Idempotency-Key label and meta.aiUsage / brief.ai rows), with its
// profile and owner. A per-symbol purpose ("event-brief-earnings-NVT") is matched by its prefix.
export const SHARED_AI_PURPOSES = Object.freeze({
  // The market reading answers in 7-9 lines over a ~50K-token packet of rules and evidence. With adaptive thinking Claude
  // Haiku spent the whole ceiling before the answer began (4,000 then 12,000 output tokens, both cut: refresh-data
  // 2026-12-06 08:10Z and 08:52Z), so this purpose answers without thinking; the validator and its one retry check it.
  // Replay of 5 production inputs on Claude Haiku 5.5 (ai-effort-experiment run 47633500002, 2026-12-06): thinking off at
  // 4,000 verified 5/5 with 0.9-1.3K output tokens a call; low at 12,000 verified 3/5 (2 cut); low at 16,000 verified 5/5
  // with 6.7-15.3K. The 2026-11 finding above (reasoning helped) was measured on the previous model.
  'market-analysis': { profile: 'analysis', owner: 'scripts/producer/market-narrative.mjs', maxOutputTokens: 4000, thinking: 'disabled' },
  'headline-translation': { profile: 'analysis', owner: 'scripts/producer/market-narrative.mjs' },
  'slot-summary': { profile: 'analysis', owner: 'scripts/lib/market-timeline.mjs' },
  // One 130–230 character paragraph per screen. Adaptive thinking on Claude Haiku 5.5 blew 5.5–6.5K output tokens
  // per screen (Dec 2026: 7.07M output tokens / $4.86) and caused too-long validation blocks. Disabling thinking
  // matches market-analysis (5/5 verified at ~1K output) and cuts screen-reading spend by ~90%.
  'screen-reading': { profile: 'analysis', owner: 'scripts/producer/screen-readings.mjs', maxOutputTokens: 2000, thinking: 'disabled' },
  'market-investigation': { profile: 'investigation', owner: 'scripts/producer/market-investigation.mjs' },
  'event-brief-earnings': { profile: 'structured', owner: 'scripts/fetch-event-briefs.mjs' },
  'event-brief-fomc-statement': { profile: 'structured', owner: 'scripts/fetch-event-briefs.mjs' },
  'event-brief-fomc-transcript': { profile: 'structured', owner: 'scripts/fetch-event-briefs.mjs' },
  'event-brief-fomc-presser': { profile: 'search', owner: 'scripts/fetch-event-briefs.mjs' },
  'event-brief-call': { profile: 'search', owner: 'scripts/fetch-event-briefs.mjs' },
  'event-brief-reasons': { profile: 'search', owner: 'scripts/fetch-event-briefs.mjs' },
  'official-ref': { profile: 'search', owner: 'scripts/lib/web-reference-verify.mjs' }
});
export function sharedAiPurpose(purpose) {
  const label = String(purpose || '');
  const key = Object.keys(SHARED_AI_PURPOSES).filter((prefix) => label === prefix || label.startsWith(`${prefix}-`)).sort((a, b) => b.length - a.length)[0];
  return key ? { key, ...SHARED_AI_PURPOSES[key] } : null;
}

// ---- the schema that is sent ----------------------------------------------------------------------------------------
// The Claude API refuses an output schema (or a strict tool's input schema) that uses keywords it cannot enforce, and
// requires additionalProperties:false on every object. The producer's schema stays the reference its validator reads;
// this is the copy that is sent. `dropped` names every keyword taken out (path:keyword) so a check can require that
// whatever was dropped is still validated in code after parsing; `added` names each object that was closed here.
const NUMBER_LIMITS = ['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf'];
const STRING_LIMITS = ['minLength', 'maxLength', 'pattern', 'format'];
const ARRAY_LIMITS = ['maxItems', 'uniqueItems'];
// The string formats the API enforces; any other format is dropped.
const SUPPORTED_FORMATS = new Set(['date-time', 'time', 'date', 'duration', 'email', 'hostname', 'uri', 'ipv4', 'ipv6', 'uuid']);
export function sanitizeOutputSchema(schema) {
  const dropped = [];
  const added = [];
  const walk = (node, path) => {
    if (Array.isArray(node)) return node.map((item, index) => walk(item, `${path}[${index}]`));
    if (!node || typeof node !== 'object') return node;
    const out = {};
    for (const [key, value] of Object.entries(node)) {
      if (NUMBER_LIMITS.includes(key) || ARRAY_LIMITS.includes(key) || (key === 'minItems' && !(value === 0 || value === 1))
        || (STRING_LIMITS.includes(key) && !(key === 'format' && SUPPORTED_FORMATS.has(value)))) { dropped.push(`${path}:${key}`); continue; }
      if (key === 'properties' && value && typeof value === 'object') out.properties = Object.fromEntries(Object.entries(value).map(([name, child]) => [name, walk(child, `${path}.${name}`)]));
      else if (key === 'enum' || key === 'const' || key === 'required' || key === 'description' || key === 'default') out[key] = value;
      else out[key] = walk(value, `${path}.${key}`);
    }
    const types = Array.isArray(out.type) ? out.type : [out.type];
    if (types.includes('object') && out.additionalProperties !== false) { out.additionalProperties = false; added.push(path); }
    // A nullable type written as a list becomes anyOf, the form the structured-output grammar documents. Same meaning.
    if (Array.isArray(out.type)) {
      const { type, description, enum: values, ...rest } = out;
      const variant = (name) => name === 'null' ? { type: 'null' } : { type: name, ...rest, ...(values ? { enum: values.filter((value) => value !== null) } : {}) };
      return { ...(description !== undefined ? { description } : {}), anyOf: type.map(variant) };
    }
    return out;
  };
  return { schema: walk(schema, '$'), dropped, added };
}
const outputFormat = (schema) => {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) throw new Error('json schema required');
  return { type: 'json_schema', schema: sanitizeOutputSchema(schema).schema };
};

// A searched request cannot carry output_config.format: hosted web search always returns citations, and the provider
// answers 400 invalid_request to citations together with a JSON-schema format. From the Claude switch (2026-12-08) to
// v61.00 every searched lane (the cause investigation, the after-earnings reasons, the press-conference and call
// points) sent both and was refused on every run. A searched body names its schema in the system prompt instead; the
// answer is read by parseSharedJsonPayload (the outermost JSON object of the text) and judged by each lane's validator.
export const searchedJsonRule = (schema) => `답은 아래 JSON 스키마를 지키는 JSON 객체 하나만 쓴다. 코드 블록 표시나 설명 문장을 앞뒤에 붙이지 않는다. 스키마: ${JSON.stringify(outputFormat(schema).schema)}`;

// ---- request bodies -------------------------------------------------------------------------------------------------
const kstDay = (ms) => new Date(ms + 9 * 3600000).toISOString().slice(0, 10);
const optionalSystem = (system) => (typeof system === 'string' && system.trim() ? { system } : {});

/** A text (or, with `schema`, a JSON-schema) request body without tools. */
export function buildSharedTextBody(prompt, { profile = 'analysis', maxOutputTokens, schema, system, thinking = 'adaptive' } = {}) {
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('prompt required');
  const base = SHARED_AI_PROFILES[profile];
  if (!base || profile === 'search' || profile === 'investigation') throw new Error(`text profile required: ${profile}`);
  return { model: SHARED_AI_MODEL, max_tokens: maxOutputTokens || base.maxOutputTokens, ...optionalSystem(system), messages: [{ role: 'user', content: prompt }],
    thinking: { type: thinking === 'disabled' ? 'disabled' : 'adaptive' }, output_config: { effort: base.effort, ...(schema ? { format: outputFormat(schema) } : {}) }, stream: false };
}

// The system line of a searched request: today's date and which facts the search is for (Claude Haiku 5.5 does not know
// what changed after its training, and at low effort it searches more reliably when told what to look up). No blanket
// "always search" rule: the caller names the facts of this request.
export function searchSystemPrompt(searchFor, { now = Date.now() } = {}) {
  const facts = String(searchFor || '').trim();
  return [`오늘은 ${kstDay(now)}(KST)이다.`, facts ? `다음은 학습 이후에 나왔거나 바뀌었을 수 있는 사실이라 허용된 도메인을 웹검색해 확인한다: ${facts}.` : '',
    '검색 결과에서 확인하지 못한 내용은 지어내지 않는다.'].filter(Boolean).join(' ');
}

const SEARCH_DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/;
const searchTool = (allowedDomains, maxUses) => ({ type: 'web_search_20250305', name: 'web_search', max_uses: maxUses, allowed_domains: [...allowedDomains] });

// One bounded hosted-search request (official-reference lane, event-brief searches). The body mirrors the Worker
// admission contract (worker/ai-budget.mjs): exactly one web_search tool with an explicit allowed_domains filter and at
// most two searches. The model decides to search (tool_choice stays auto: a forced tool call cannot be combined with
// thinking); the system line names today's date and the facts to look up. The answer is only a candidate:
// scripts/lib/web-reference-verify.mjs publishes nothing it cannot find on the official page itself.
export function buildSharedWebSearchBody(prompt, { allowedDomains, schema, searchFor, now = Date.now(), maxUses = SHARED_AI_PROFILES.search.maxUses, maxOutputTokens = SHARED_AI_PROFILES.search.maxOutputTokens } = {}) {
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('search prompt required');
  if (!Array.isArray(allowedDomains) || !allowedDomains.length || allowedDomains.length > 10
    || allowedDomains.some(domain => typeof domain !== 'string' || !SEARCH_DOMAIN.test(domain))) throw new Error('official allowed_domains required');
  if (![1, 2].includes(maxUses)) throw new Error('max_uses must be 1 or 2');
  return { model: SHARED_AI_MODEL, max_tokens: maxOutputTokens, system: `${searchSystemPrompt(searchFor, { now })} ${searchedJsonRule(schema)}`, messages: [{ role: 'user', content: prompt }],
    tools: [searchTool(allowedDomains, maxUses)], thinking: { type: 'adaptive' },
    output_config: { effort: SHARED_AI_PROFILES.search.effort }, stream: false };
}

/**
 * One round of the investigation loop: the conversation so far (`messages`: user turns, the assistant turns replayed as
 * returned and the tool results), the data tools, one web_search tool on the report/official domain list and a
 * JSON-schema answer. `final` sets tool_choice none so the model must answer. `system` and the tool list must stay the
 * same on every round of one investigation (a replayed thinking block is valid only then), so the round, the final round
 * and the repair all use the same tools and change only tool_choice. Thinking stays adaptive: with a JSON format and the
 * caller's own tools, thinking off may skip a needed tool call.
 */
export function buildSharedInvestigationBody({ system, messages, functions = [], allowedDomains, schema, final = false, search = true } = {}) {
  if (typeof system !== 'string' || !system.trim()) throw new Error('system prompt required');
  if (!Array.isArray(messages) || !messages.length || messages.length > 64) throw new Error('bounded messages required');
  if (!Array.isArray(functions) || functions.length > 12) throw new Error('at most 12 tools with hosted search');
  if (search && (!Array.isArray(allowedDomains) || !allowedDomains.length || allowedDomains.length > 20
    || allowedDomains.some((domain) => typeof domain !== 'string' || !SEARCH_DOMAIN.test(domain)))) throw new Error('report allowed_domains required');
  const profile = SHARED_AI_PROFILES.investigation;
  const tools = [...(search ? [searchTool(allowedDomains, profile.maxUses)] : []),
    ...functions.map((tool) => ({ name: tool.name, description: tool.description, input_schema: sanitizeOutputSchema(tool.parameters).schema, strict: true }))];
  return { model: SHARED_AI_MODEL, max_tokens: profile.maxOutputTokens, system: search ? `${system}\n${searchedJsonRule(schema)}` : system, messages,
    ...(tools.length ? { tools, tool_choice: { type: final ? 'none' : 'auto' } } : {}),
    thinking: { type: 'adaptive' }, output_config: { effort: profile.effort, ...(search ? {} : { format: outputFormat(schema) }) }, stream: false };
}

// ---- transport -------------------------------------------------------------------------------------------------------
// The one POST to the Worker's /ai route. `purpose` labels the idempotency key so the Worker's request log tells the
// lanes apart, and a fresh UUID per actual request prevents replaying a spent reservation.
// The client waits a few seconds past the Worker's deadline for that kind of request (cloudflare-worker-proxy.js
// aiDeadlineMs: 60 s; 120 s with hosted search or more than 4000 tokens; 180 s at medium/high effort or more than 8192
// tokens), so the Worker answers first: a slow answer is never abandoned while the Worker still holds its reservation
// for a response the provider may complete and bill.
export const SHARED_AI_TIMEOUT_MS = Object.freeze({ analysis: 65000, search: 125000, deep: 185000 });
export function sharedAiTimeoutMs(body) {
  const effort = body?.output_config?.effort;
  const maxTokens = Number(body?.max_tokens) || 0;
  if (effort === 'medium' || effort === 'high' || maxTokens > 8192) return SHARED_AI_TIMEOUT_MS.deep;
  const searched = Array.isArray(body?.tools) && body.tools.some((tool) => tool?.type === 'web_search_20250305');
  return searched || maxTokens > 4000 ? SHARED_AI_TIMEOUT_MS.search : SHARED_AI_TIMEOUT_MS.analysis;
}
const keyPart = (value, fallback, pattern, max) => String(value || '').replace(pattern, '').slice(0, max) || fallback;
export function sharedAiIdempotencyKey(purpose, env = process.env) {
  const label = keyPart(purpose, 'shared-ai', /[^a-zA-Z0-9-]/g, 40);
  const run = keyPart(env.GITHUB_RUN_ID, 'local-fixture', /[^a-zA-Z0-9-]/g, 40);
  const attempt = keyPart(env.GITHUB_RUN_ATTEMPT, '1', /[^0-9]/g, 8);
  return `${label}-${run}-${attempt}-${randomUUID()}`;
}

// A failed response's reason is "provider-http-<status>[-<code>]". The code is the Worker's own short code
// ('client-daily-cap', 'rate-limit', …) or, for an error the provider returned through the Worker
// ({type:'error', error:{type, message}}), a fixed name for the provider's error type. A used-up account balance is a 400
// invalid_request_error whose message says the credit balance is too low: it keeps the published code
// 'credit-balance-exhausted' (scripts/lib/operational-health.mjs aiProviderRefusal raises it to the operator).
// A 429 that names a wait of at most SHARED_AI_RETRY_WAIT_MAX_MS (the Worker's per-minute limit, a spend share freeing
// up, the provider's rate limit) and a 529 (provider overloaded) are asked once more after that wait. A cap without a
// Retry-After is final for the run (no retry around the ledger).
export const SHARED_AI_RETRY_WAIT_MAX_MS = 60000;
const WORKER_RATE_LIMIT_WAIT_MS = 60000; // the Worker's per-minute window (cloudflare-worker-proxy.js RATE_LIMIT_AI)
const OVERLOADED_WAIT_MS = 15000;
const PROVIDER_ERROR_CODES = Object.freeze({
  invalid_request_error: 'invalid-request', authentication_error: 'authentication', permission_error: 'permission', not_found_error: 'not-found',
  request_too_large: 'request-too-large', rate_limit_error: 'provider-rate-limit', api_error: 'api-error', overloaded_error: 'overloaded'
});
const CREDIT_BALANCE = /credit balance/i;
// Which part of the body an invalid_request names. A 400 is the same on every run until the code changes, so the
// published reason says where to look ('provider-http-400-invalid-request-citations'); the message itself is never kept.
const INVALID_REQUEST_PARTS = Object.freeze([['domains', /not accessible to our user agent|domains? (?:is|are) not accessible/i], ['citations', /citation/i], ['web-search', /web[ _]search/i], ['schema', /schema|grammar|output_config|format/i],
  ['thinking', /thinking/i], ['tools', /tool/i], ['messages', /\bmessages?\b|\brole\b|\bcontent\b/i], ['model', /model/i]]);
const invalidRequestPart = (message) => INVALID_REQUEST_PARTS.find(([, pattern]) => pattern.test(message))?.[0] || '';
/** The short error code of a failed response ('client-daily-cap', 'credit-balance-exhausted', …) or '', never message text. */
export function sharedAiErrorCode(payload) {
  const error = payload?.error;
  if (payload?.type === 'error' && error && typeof error === 'object') {
    if (error.type === 'invalid_request_error' && CREDIT_BALANCE.test(String(error.message || ''))) return 'credit-balance-exhausted';
    const part = error.type === 'invalid_request_error' ? invalidRequestPart(String(error.message || '')) : '';
    return `${PROVIDER_ERROR_CODES[error.type] || ''}${part ? `-${part}` : ''}`;
  }
  const raw = (error && typeof error === 'object' ? error.code || error.quotaReason : null) || payload?.aioAiError?.kind || '';
  const code = String(raw).toLowerCase().replace(/_/g, '-');
  return /^[a-z0-9-]{1,40}$/.test(code) ? code : '';
}
// A searched request whose allowed_domains names a site the provider's crawler may not read is refused whole (400
// invalid_request, the message lists the sites): the 2026-12-11/12 event-brief searches failed every hour on it. The
// refused sites are read from that message and the request is asked once more without them.
const REFUSED_DOMAIN = /['"]([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63})['"]/gi;
export function refusedSearchDomains(payload) {
  const message = payload?.type === 'error' && payload.error?.type === 'invalid_request_error' ? String(payload.error.message || '') : '';
  if (invalidRequestPart(message) !== 'domains') return [];
  return [...new Set([...message.matchAll(REFUSED_DOMAIN)].map((match) => match[1].toLowerCase()))];
}
/** The body without the refused sites in every search tool's allowed_domains, or null when a tool would have none left. */
export function withoutSearchDomains(body, refused) {
  const drop = new Set(refused);
  if (!drop.size || !Array.isArray(body?.tools)) return null;
  let changed = false;
  const tools = body.tools.map((tool) => {
    if (!Array.isArray(tool?.allowed_domains)) return tool;
    const kept = tool.allowed_domains.filter((domain) => !drop.has(String(domain).toLowerCase()));
    if (kept.length === tool.allowed_domains.length) return tool;
    changed = true;
    return { ...tool, allowed_domains: kept };
  });
  if (!changed || tools.some((tool) => Array.isArray(tool?.allowed_domains) && !tool.allowed_domains.length)) return null;
  return { ...body, tools };
}
/** How long to wait before the one retry of a failed response, or null for none. */
export function sharedAiRetryWaitMs(status, code, retryAfter) {
  if (status !== 429 && status !== 529) return null;
  const seconds = Number(retryAfter);
  const fallback = status === 529 ? OVERLOADED_WAIT_MS : code === 'rate-limit' ? WORKER_RATE_LIMIT_WAIT_MS : null;
  const wait = retryAfter != null && retryAfter !== '' && Number.isFinite(seconds) ? seconds * 1000 : fallback;
  return wait != null && wait >= 0 && wait <= SHARED_AI_RETRY_WAIT_MAX_MS ? wait : null;
}
const sleepMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Posts one budgeted body. Returns { payload } or { payload: null, reason } with a short reason code. The timeout is never
 * shorter than the Worker's deadline for this body (sharedAiTimeoutMs); a caller may only lengthen it.
 */
export async function postSharedAi(body, { env = process.env, fetchImpl = fetch, timeoutMs = 0, purpose = 'shared-ai', sleep = sleepMs, retry = true } = {}) {
  const config = resolveSharedAiConfig(env);
  if (!config) return { payload: null, reason: 'shared-ai-not-configured' };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.max(Number(timeoutMs) || 0, sharedAiTimeoutMs(body)));
  let again = null;
  try {
    const response = await fetchImpl(config.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-AIO-Automation-Token': config.token, 'X-AIO-Idempotency-Key': sharedAiIdempotencyKey(purpose, env) },
      body: JSON.stringify(body),
      signal: controller.signal,
      redirect: 'error',
    });
    if (!response.ok) {
      const failed = await response.json().catch(() => null);
      const code = sharedAiErrorCode(failed);
      const reason = `provider-http-${response.status}${code ? `-${code}` : ''}`;
      const refused = retry ? refusedSearchDomains(failed) : [];
      const narrowed = withoutSearchDomains(body, refused);
      if (narrowed) {
        console.warn(`[shared-ai] ${purpose}: search sites the provider may not read, asked again without them: ${refused.join(', ')}`);
        clearTimeout(timeout);
        return postSharedAi(narrowed, { env, fetchImpl, timeoutMs, purpose, sleep, retry: false });
      }
      const wait = retry ? sharedAiRetryWaitMs(response.status, code, response.headers?.get?.('retry-after')) : null;
      if (wait == null) return { payload: null, reason };
      again = wait;
    } else return { payload: await response.json(), reason: null };
  } catch (error) {
    return { payload: null, reason: error?.name === 'AbortError' || error?.name === 'TimeoutError' ? 'provider-timeout' : 'provider-error' };
  } finally { clearTimeout(timeout); }
  await sleep(again);
  return postSharedAi(body, { env, fetchImpl, timeoutMs, purpose, sleep, retry: false });
}

/** Completed text of one request, with its token usage when the provider answered. */
export async function requestSharedText(body, options = {}) {
  const { payload, reason } = await postSharedAi(body, options);
  if (!payload) return { text: null, reason };
  const text = extractMessageText(payload);
  return { text, reason: text ? null : 'provider-response-incomplete', usage: sharedAiUsage(payload) };
}

/** Parses a JSON-schema answer: { json, usage } or { reason, usage }. */
export function parseSharedJsonPayload(payload) {
  const text = extractMessageText(payload);
  const usage = sharedAiUsage(payload);
  if (!text) return { reason: 'provider-response-incomplete', usage };
  try { return { json: JSON.parse(text), usage }; } catch { /* a searched answer has no grammar: read its outermost object */ }
  try { return { json: JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)), usage }; } catch { return { reason: 'provider-json-invalid', usage }; }
}

export async function requestSharedJson(body, options = {}) {
  const { payload, reason } = await postSharedAi(body, options);
  return payload ? parseSharedJsonPayload(payload) : { reason };
}

export async function requestSharedAnalysis(prompt, { purpose = 'market-analysis', ...options } = {}) {
  let body;
  // A purpose may lower its profile's output ceiling and turn thinking off (SHARED_AI_PURPOSES maxOutputTokens, thinking).
  try { body = buildSharedTextBody(prompt, { profile: 'analysis', maxOutputTokens: sharedAiPurpose(purpose)?.maxOutputTokens, thinking: sharedAiPurpose(purpose)?.thinking }); } catch { return { text: null, reason: 'analysis-request-invalid' }; }
  return requestSharedText(body, { purpose, ...options });
}

export async function requestSharedWebSearch(prompt, { env = process.env, fetchImpl = fetch, timeoutMs, purpose = 'official-ref', ...options } = {}) {
  if (!resolveSharedAiConfig(env)) return { text: null, reason: 'shared-ai-not-configured' };
  let body;
  try { body = buildSharedWebSearchBody(prompt, options); } catch { return { text: null, reason: 'search-request-invalid' }; }
  return requestSharedText(body, { env, fetchImpl, timeoutMs, purpose });
}

// Headline translation on the Worker's Workers AI binding (free daily allowance). Returns the translated
// strings, or null with a reason — the caller then uses the shared model, so a missing binding costs nothing.
// The Worker accepts at most 20 titles per call (WORKERS_AI_TRANSLATE_MAX_TITLES), so larger lists go in
// sequential chunks; any failed chunk fails the whole list (the caller then uses one shared-model request). The
// reason carries the Worker's short error code only — never model output — because it lands in Actions logs.
export const WORKERS_AI_TRANSLATE_CHUNK = 20;
export async function requestWorkersAiTranslation(titles, { env = process.env, fetchImpl = fetch, timeoutMs = 45000 } = {}) {
  const config = resolveSharedAiConfig(env);
  if (!config) return { translations: null, reason: 'shared-ai-not-configured' };
  const list = Array.isArray(titles) ? titles : [];
  const translations = [];
  let model = null;
  // Stop at the first failed chunk. Keep validated positions eligible for reuse,
  // leaving the remainder empty so a recovery never shifts a title to another story.
  const partial = (reason) => ({
    translations: translations.length ? [...translations, ...Array(list.length - translations.length).fill(null)] : null,
    model, reason,
  });
  for (let start = 0; start < list.length; start += WORKERS_AI_TRANSLATE_CHUNK) {
    const chunk = list.slice(start, start + WORKERS_AI_TRANSLATE_CHUNK);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(config.translateUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-AIO-Automation-Token': config.token },
        body: JSON.stringify({ titles: chunk, glossary: HEADLINE_TRANSLATE_GLOSSARY }),
        signal: controller.signal,
        redirect: 'error',
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !Array.isArray(body?.translations) || body.translations.length !== chunk.length) {
        const code = typeof body?.error === 'string' && /^[a-z0-9:-]{1,48}$/.test(body.error) ? `-${body.error}` : '';
        return partial(`workers-ai-http-${response.status}${code}`);
      }
      translations.push(...body.translations);
      model = model || body.model || null;
    } catch (error) {
      return partial(error?.name === 'AbortError' ? 'workers-ai-timeout' : 'workers-ai-error');
    } finally { clearTimeout(timeout); }
  }
  return { translations, model, reason: null };
}
