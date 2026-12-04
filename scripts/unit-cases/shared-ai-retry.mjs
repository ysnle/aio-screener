// v60.85 (12/3 10:20Z–): the shared-AI transport (scripts/lib/ai-shared-analysis.mjs postSharedAi) logged "provider-http-429"
// for every run and asked once. The Worker's code now rides on the reason, and a 429 naming a short wait is asked once more.
export default async function run({ load, fail }) {
  const ai = await load('scripts/lib/ai-shared-analysis.mjs');
  const env = { AI_PROXY_URL: 'https://fixture.workers.dev', AIO_AUTOMATION_TOKEN: 'fixture-automation-token-0123456789abcdef' };
  const ok = { output: [{ type: 'message', content: [{ type: 'output_text', text: '검증된 요약' }] }], status: 'completed' };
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
  // Message text never becomes a code.
  if (ai.sharedAiErrorCode({ error: { code: '이번 달 예산 초과 <script>' } }) !== '') fail('shared-ai-retry: only a short code is kept');
}
