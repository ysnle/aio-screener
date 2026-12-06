// One non-streaming Messages request to the shared Worker's AI route for a per-subject reading (src/ai/reading/subject-reading.js).
// The same route, app token, model, body limit and monthly ledger as the chat (src/ui/chat/panel.js callSharedAi through
// src/data/providers/shared-ai-transport.js); a reading is one short answer, so it waits for the finished message
// instead of streaming. No retry here: an interrupted paid response may already be billed.
import { AI_WORKER_CONTRACT } from '../../domain/ai/worker-contract.js';
import { extractMessageText, sharedAiUsage } from '../../domain/ai/messages-payload.js';
import { linkAbort } from '../../platform/http.js';

export const READING_REQUEST = Object.freeze({ maxOutputTokens: 1500, effort: 'low', timeoutMs: 65000 });

/** The Worker's route state as the chat reads it: { ok, url, budgetState } or { ok: false, reason }. */
export async function readingRoute(root) {
  if (typeof root?._aioEnsureClaudeRoute !== 'function') return { ok: false, reason: 'no-route' };
  let state = null;
  try { state = await root._aioEnsureClaudeRoute(null); } catch (_) { state = null; }
  if (!state?.ok || !state.target?.url) return { ok: false, reason: state?.reason === 'NO_ROUTE' ? 'no-route' : 'route-not-ready' };
  return { ok: true, url: state.target.url, budgetState: state.health?.ai?.budgetState || 'unknown' };
}

/**
 * The reason of a refused request. A used-up provider balance is a 400 whose message says the credit balance is too low
 * (it was a 429 before the Claude API); it reads as the same rate limit, like a 429.
 */
export function readingFailureReason(status, detail = '') {
  if (status === 429 || (status === 400 && /credit balance is too low/i.test(String(detail)))) return 'rate-limit';
  return status === 402 ? 'budget' : `provider-http-${status}`;
}

/** { text, reason, usage, status } for one prompt; a caller abort answers reason 'aborted'. `purpose` labels the idempotency key in the Worker's request log. */
export async function requestSharedReading(root, prompt, { purpose = 'subject-reading', fetchImpl = null, signal = null } = {}) {
  const route = await readingRoute(root);
  if (!route.ok) return { text: null, reason: route.reason, usage: null, status: 0 };
  const body = {
    model: AI_WORKER_CONTRACT.model, messages: [{ role: 'user', content: String(prompt || '') }],
    max_tokens: READING_REQUEST.maxOutputTokens, thinking: { type: 'disabled' }, output_config: { effort: READING_REQUEST.effort }, stream: false
  };
  const payload = JSON.stringify(body);
  if (new TextEncoder().encode(payload).length > AI_WORKER_CONTRACT.clientBodyTargetBytes) return { text: null, reason: 'prompt-too-large', usage: null, status: 0 };
  // A caller that already gave up (during the route wait or before) sends no paid request.
  if (signal?.aborted) return { text: null, reason: 'aborted', usage: null, status: 0 };
  const link = linkAbort(signal, { timeoutMs: READING_REQUEST.timeoutMs });
  const headers = { 'Content-Type': 'application/json' };
  headers[AI_WORKER_CONTRACT.headers.appToken] = typeof root?._aioAppToken === 'function' ? root._aioAppToken() : '';
  headers[AI_WORKER_CONTRACT.headers.idempotencyKey] = `${purpose}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  try {
    const response = await (fetchImpl || root.fetch.bind(root))(route.url, { method: 'POST', headers, body: payload, signal: link.signal, credentials: 'omit', redirect: 'error' });
    if (!response.ok) {
      let detail = '';
      if (response.status === 400) { try { detail = await response.text(); } catch (_) { detail = ''; } }
      return { text: null, reason: readingFailureReason(response.status, detail), usage: null, status: response.status };
    }
    const json = await response.json();
    const text = extractMessageText(json);
    return { text, reason: text ? null : json?.stop_reason === 'refusal' ? 'provider-refusal' : 'provider-response-incomplete', usage: sharedAiUsage(json), status: response.status };
  } catch (error) {
    return { text: null, reason: link.kind === 'external' ? 'aborted' : link.kind === 'timeout' ? 'provider-timeout' : 'provider-error', usage: null, status: 0 };
  } finally { link.release(); }
}
