// v60.85 (12/3 10:20Z–): the shared-AI transport (scripts/lib/ai-shared-analysis.mjs postSharedAi) logged "provider-http-429"
// for every run and asked once. The Worker's code now rides on the reason, and a 429 naming a short wait is asked once more.
// The provider's errors (Claude API) map onto the same reasons.
export default async function run({ load, fail }) {
  const ai = await load('scripts/lib/ai-shared-analysis.mjs');
  const env = { AI_PROXY_URL: 'https://fixture.workers.dev', AIO_AUTOMATION_TOKEN: 'fixture-automation-token-0123456789abcdef' };
  const ok = { id: 'msg_fixture', type: 'message', role: 'assistant', model: ai.SHARED_AI_MODEL, stop_reason: 'end_turn', content: [{ type: 'text', text: '검증된 요약' }], usage: { input_tokens: 1, output_tokens: 1 } };
  const reply = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers });
  const runWith = async (responses) => {
    const calls = []; const waits = [];
    const fetchImpl = async () => { calls.push(1); return responses.shift(); };
    const result = await ai.postSharedAi({ model: 'x' }, { env, fetchImpl, sleep: async (ms) => { waits.push(ms); } });
    return { result, calls: calls.length, waits };
  };
  if (!ai.resolveSharedAiConfig?.(env)) { fail('shared-ai-retry: fixture env does not resolve a shared AI config'); return; }
  // A daily cap: final, named, no wait (it lasts until UTC midnight).
  const daily = await runWith([reply(429, { error: { type: 'rate_limit_error', code: 'client-daily-cap', message: '…' } }, { 'Retry-After': '35000' })]);
  if (daily.calls !== 1 || daily.result.reason !== 'provider-http-429-client-daily-cap') fail(`shared-ai-retry: a daily cap is final and named (${JSON.stringify(daily)})`);
  // The per-minute rate limit: one retry after the window.
  const minute = await runWith([reply(429, { error: 'Too many AI requests', aioAiError: { kind: 'rate_limit' } }), reply(200, ok)]);
  if (minute.calls !== 2 || minute.waits[0] !== 60000 || !minute.result.payload) fail(`shared-ai-retry: the rate limit is asked again once after its minute (${JSON.stringify({ calls: minute.calls, waits: minute.waits, reason: minute.result.reason })})`);
  // A spend share freeing up (Retry-After: 60) and still refused: two calls, then the reason.
  const twice = await runWith([reply(429, { error: { code: 'client-daily-cap' } }, { 'Retry-After': '60' }), reply(429, { error: { code: 'client-daily-cap' } }, { 'Retry-After': '60' })]);
  if (twice.calls !== 2 || twice.result.reason !== 'provider-http-429-client-daily-cap') fail(`shared-ai-retry: one retry only (${JSON.stringify(twice)})`);
  // No code, no Retry-After (P1421's monthly fixture): final, the plain reason.
  const plain = await runWith([new Response('{}', { status: 429 })]);
  if (plain.calls !== 1 || plain.result.reason !== 'provider-http-429') fail(`shared-ai-retry: a bare 429 is final (${JSON.stringify(plain)})`);
  // The provider's own errors, forwarded by the Worker: a 429 with Retry-After is asked once more, a 529 overload once
  // after a short wait, and a used-up balance (400) is final under the published code.
  const providerError = (status, type, message, headers = {}) => reply(status, { type: 'error', error: { type, message } }, headers);
  const limited = await runWith([providerError(429, 'rate_limit_error', 'Number of request tokens has exceeded your per-minute rate limit', { 'retry-after': '20' }), reply(200, ok)]);
  if (limited.calls !== 2 || limited.waits[0] !== 20000 || !limited.result.payload) fail(`shared-ai-retry: the provider rate limit is asked again after its Retry-After (${JSON.stringify({ calls: limited.calls, waits: limited.waits, reason: limited.result.reason })})`);
  const busy = await runWith([providerError(529, 'overloaded_error', 'Overloaded'), reply(200, ok)]);
  if (busy.calls !== 2 || !(busy.waits[0] > 0) || !busy.result.payload) fail(`shared-ai-retry: an overloaded provider is asked once more (${JSON.stringify({ calls: busy.calls, waits: busy.waits })})`);
  const broke = await runWith([providerError(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.')]);
  if (broke.calls !== 1 || broke.result.reason !== 'provider-http-400-credit-balance-exhausted') fail(`shared-ai-retry: a used-up balance is final and named (${JSON.stringify(broke)})`);
  // A search site the provider's crawler may not read: the request is asked once more without it, and the reason names
  // the part when nothing is left to ask.
  const refusedMessage = "The following domains are not accessible to our user agent: ['reuters.com', 'wsj.com']";
  const searched = (domains) => ({ model: 'x', tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 1, allowed_domains: domains }] });
  const bodies = [];
  const narrowed = await ai.postSharedAi(searched(['reuters.com', 'cnbc.com', 'wsj.com', 'apnews.com']), { env, sleep: async () => {},
    fetchImpl: async (_url, init) => { bodies.push(JSON.parse(init.body)); return bodies.length === 1 ? providerError(400, 'invalid_request_error', refusedMessage) : reply(200, ok); } });
  if (bodies.length !== 2 || bodies[1].tools[0].allowed_domains.join() !== 'cnbc.com,apnews.com' || !narrowed.payload || narrowed.reason) fail(`v61.04 shared-ai-retry: refused search sites are dropped and the request asked once more (${JSON.stringify({ calls: bodies.length, domains: bodies[1]?.tools?.[0]?.allowed_domains, reason: narrowed.reason })})`);
  const none = await ai.postSharedAi(searched(['reuters.com', 'wsj.com']), { env, sleep: async () => {}, fetchImpl: async () => providerError(400, 'invalid_request_error', refusedMessage) });
  if (none.payload || none.reason !== 'provider-http-400-invalid-request-domains') fail(`v61.04 shared-ai-retry: with every site refused the reason names the part (${none.reason})`);
  let asks = 0;
  const still = await ai.postSharedAi(searched(['reuters.com', 'cnbc.com']), { env, sleep: async () => {}, fetchImpl: async () => { asks += 1; return providerError(400, 'invalid_request_error', asks === 1 ? "The following domains are not accessible to our user agent: ['reuters.com']" : "The following domains are not accessible to our user agent: ['cnbc.com']"); } });
  if (asks !== 2 || still.reason !== 'provider-http-400-invalid-request-domains') fail(`v61.04 shared-ai-retry: one narrowing only (${asks} asks, ${still.reason})`);
  if (ai.refusedSearchDomains({ type: 'error', error: { type: 'invalid_request_error', message: "tools.0.allowed_domains: 'x.com' is invalid" } }).length) fail('v61.04 shared-ai-retry: only the not-accessible refusal names sites to drop');
  // Message text never becomes a code.
  if (ai.sharedAiErrorCode({ error: { code: '이번 달 예산 초과 <script>' } }) !== '') fail('shared-ai-retry: only a short code is kept');
  if (ai.sharedAiErrorCode({ type: 'error', error: { type: 'invalid_request_error', message: '<script>' } }) !== 'invalid-request') fail('shared-ai-retry: a provider error keeps its fixed name only');
}
