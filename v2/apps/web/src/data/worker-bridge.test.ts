import { briefSummary } from './brief-summary';
import { expect, it, vi } from 'vitest';
import { IsoDaySchema, IsoTimestampSchema, TIER_0_INSTRUMENTS, type ObservationFact } from '@aio/contracts';
import { adaptQuotes, quoteEndpoint, readQuotes, resolveFastQuotesEndpoint } from './fast-quotes';
import {
  askSharedAi,
  buildStockContextFacts,
  parseBudgetHeaders,
  probeSharedAiHealth,
  resolveSharedAiEndpoint,
  SharedAiFailure,
} from './shared-ai';

const now = Date.UTC(2026, 6, 6, 15);
const observedAt = new Date(now).toISOString();
const quotes = TIER_0_INSTRUMENTS.map(def => ({ ...def, value: 103, observedAt, quality: 'CURRENT', session: 'REGULAR' }));
const quality = { freshObserved: 15, retainedInstruments: ['^IXIC'] };
const common = { quotes, status: 'published', coverage: { observed: 16, required: 16 }, generatedAt: observedAt };
const legacy = { ...common, schemaVersion: 'market-snapshot-v2', quality };
const isolated = { ...common, schemaVersion: 'fast-quotes-v2', coverage: { ...common.coverage, freshObserved: 15 }, retainedInstruments: quality.retainedInstruments };

it('accepts the two public schemas, independently ages observations and rejects mixed data', () => {
  expect(adaptQuotes(legacy, now)).toEqual(adaptQuotes(isolated, now));
  expect(adaptQuotes(legacy, now)[0]?.status).toBe('최신');
  expect(adaptQuotes(legacy, now)[1]?.status).toBe('지연');
  expect(adaptQuotes(legacy, now + 660_000)[0]?.status).toBe('지연');
  expect(adaptQuotes({ ...legacy, quotes: [{ ...quotes[0], observedAt: null }, ...quotes.slice(1)] }, now)[0]?.value).toBeNull();
  for (const invalid of [{ status: 'failed' }, { quotes: quotes.slice(1) }, { quality: { ...quality, freshObserved: 11 } },
    { quotes: [quotes[1], ...quotes.slice(1)] }, { quotes: [{ ...quotes[0], unit: 'percent' }, ...quotes.slice(1)] }]) {
    expect(() => adaptQuotes({ ...legacy, ...invalid }, now)).toThrow();
  }
  expect(() => adaptQuotes(isolated, now + 86401_000)).toThrow();
  expect(quoteEndpoint('https://aio-screener-data-plane.zmfhd007.workers.dev/')).toMatch(/\/quotes$/);
  expect(quoteEndpoint('https://aio-screener-v2-worker.zmfhd007.workers.dev')).toMatch(/\/quotes$/);
  expect(quoteEndpoint('https://other.example')).toBeNull();
  expect(quoteEndpoint()).toBeNull();
});

const context = { workspace: 'stock' as const, symbol: 'NVDA', sessionDate: null, trades: ['private'] };
const facts: ObservationFact[] = [{ id: 'a', label: '자료', observation: { kind: 'ok', value: 103, asOf: IsoDaySchema.parse('2026-07-06'), unit: 'index', source: 'test' } }];
const message = (text: string) => ({ type: 'message', role: 'assistant', stop_reason: 'end_turn', content: [{ type: 'text', text }] });
it('uses a single shared Worker request and keeps private data out', async () => {
  const mock = vi.fn(async (_path: string, _init: RequestInit) => Response.json(message('자료가 부족합니다.'), { headers: { 'X-AIO-Budget-State': 'low' } }));
  const input = facts.map(fact => ({ ...fact, account: 'private', observation: { ...fact.observation, extra: 'private' } }));
  const reply = await askSharedAi(mock, '요약', context, input, new AbortController().signal);
  expect(reply.budget).toBe('low');
  expect(mock).toHaveBeenCalledTimes(1);
  const [path, init] = mock.mock.calls[0]!;
  expect(path).toBe('/ai');
  expect(init.headers).toEqual({ 'Content-Type': 'application/json', 'X-AIO-Idempotency-Key': expect.stringMatching(/^[a-f0-9-]{36}$/) });
  expect(init.body).not.toContain('private');
  expect(Object.keys(JSON.parse(String(init.body))).sort()).toEqual(['max_tokens', 'messages', 'stream', 'system']);
});
it('withholds unsupported numbers, orders and incomplete responses without retries', async () => {
  for (const response of [Response.json(message('지금 매수하세요')), Response.json(message('상승 확률 92%')),
    Response.json(message('현재 998877점입니다.')), Response.json({ content: [] }), new Response(null, { status: 429 })]) {
    const mock = vi.fn(async () => response);
    await expect(askSharedAi(mock, '요약', context, facts, new AbortController().signal)).rejects.toThrow();
    expect(mock).toHaveBeenCalledTimes(1);
  }
});

it('shares only identical pending AI inputs and keeps cancellation local', async () => {
  const mock = vi.fn(async (_path: string, _init: RequestInit) => Response.json(message('자료가 부족합니다.')));
  const first = new AbortController();
  const run = (q = '요약', signal = new AbortController().signal) => askSharedAi(mock, q, context, facts, signal);
  const one = run('요약', first.signal);
  const two = run();
  const other = run('다른 질문');
  first.abort();
  await expect(one).rejects.toMatchObject({ name: 'AbortError' });
  await Promise.all([two, other]);
  expect(mock).toHaveBeenCalledTimes(2);
  expect(mock.mock.calls[0]![1].signal?.aborted).toBe(false);
  await expect(run('요약', first.signal)).rejects.toMatchObject({ name: 'AbortError' });
  expect(mock).toHaveBeenCalledTimes(2);
  await run();
  expect(mock).toHaveBeenCalledTimes(3);
  const ids = mock.mock.calls.map(([, init]) => new Headers(init.headers).get('X-AIO-Idempotency-Key'));
  expect(new Set(ids).size).toBe(3);
});

it('never retries or echoes upstream diagnostics and clears failed flights', async () => {
  for (const [status, detail, label] of [
    [400, { message: 'Your credit balance is too low' }, '잔액'],
    [402, { message: 'credit balance' }, '잔액'],
    [400, { message: 'other' }, '분석 응답'],
    [409, {}, '이미 접수'],
    [429, { quotaReason: 'monthly-budget' }, '비용 한도'],
    [429, { quotaReason: 'client-daily-cap' }, '사용 한도'],
    [429, {}, '일시적'], [503, {}, '일시적'], [529, {}, '일시적'],
  ] as const) {
    const mock = vi.fn(async () => Response.json({ error: { ...detail, trace: 'private' } }, { status }));
    const run = () => askSharedAi(mock, '요약', context, facts, new AbortController().signal);
    const results = await Promise.allSettled([run(), run(), run()]);
    for (const result of results) {
      expect(result).toMatchObject({ status: 'rejected', reason: { message: expect.stringContaining(label) } });
      if (result.status === 'rejected') expect(String(result.reason)).not.toContain('private');
    }
    expect(mock).toHaveBeenCalledTimes(1);
    await expect(run()).rejects.toThrow(label);
    expect(mock).toHaveBeenCalledTimes(2);
  }
});

it('shares quote reads across remounts and does not reuse failures or stale grades', async () => {
  const url = quoteEndpoint('https://aio-screener-data-plane.zmfhd007.workers.dev')!;
  const request = vi.fn(async () => Response.json(legacy))
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  const run = () => readQuotes(url, request);
  await expect(Promise.all([run(), run()])).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(1);
  const [a, b] = await Promise.all([run(), run()]);
  expect(request).toHaveBeenCalledTimes(2);
  expect(adaptQuotes(a, now)[0]?.status).toBe('최신');
  expect(adaptQuotes(b, now + 601_000)[0]?.status).toBe('지연');
  const old = { ...quotes[0], observedAt: new Date(now - 86401_000).toISOString() };
  expect(adaptQuotes({ ...legacy, quotes: [old, ...quotes.slice(1)] }, now)[0]?.value).toBeNull();
});

it('distinguishes rule-based, AI and unavailable summaries despite a verified flag', () => {
  const session = IsoDaySchema.parse('2026-07-06');
  const generatedAt = IsoTimestampSchema.parse('2026-07-06T22:00:00Z');
  const time = Date.parse(generatedAt);
  const draft = {
    status: 'verified' as const, generatedAt, model: 'deterministic-facts-v1', headline: '제목',
    whySummary: '설명', regimeNarrative: '시장', citedFactIds: ['a'], rejectedReasons: [],
  };
  const brief = { session, generatedAt, facts, freshness: 'fresh' as const, batchAiSynthesis: draft };
  expect(briefSummary(brief, time).label).toContain('규칙 기반');
  expect(briefSummary({ ...brief, batchAiSynthesis: { ...draft, model: 'fixture-model' } }, time).label).toContain('AI 해설');
  for (const patch of [
    { generatedAt: null }, { generatedAt: IsoTimestampSchema.parse('2026-07-02T22:00Z') },
    { generatedAt: IsoTimestampSchema.parse('2026-07-07T22:00Z') },
    { status: 'unavailable' as const }, { citedFactIds: ['missing'] },
  ]) {
    expect(briefSummary({ ...brief, batchAiSynthesis: { ...draft, ...patch } }, time))
      .toMatchObject({ draft: null, label: expect.stringContaining('대체 요약') });
  }
  expect(briefSummary(brief, time + 86400_000).draft).toBeNull();
});

it('resolves shared AI Worker only on allowlisted production origin and fails closed elsewhere', async () => {
  const pubConfigFetcher = vi.fn(async () =>
    Response.json({
      ai: {
        workerUrl: 'https://aio-proxy.zmfhd007.workers.dev',
        healthPath: '/health',
        model: 'claude-haiku-5-5',
        routeStatus: 'PUBLISHED',
      },
    }),
  ) as unknown as typeof fetch;

  // Local dev origin must fail closed without fetching
  expect(await resolveSharedAiEndpoint({ origin: 'http://localhost:5173', fetcher: pubConfigFetcher })).toBeNull();
  expect(pubConfigFetcher).not.toHaveBeenCalled();

  // Production GitHub Pages origin resolves allowlisted Worker
  const resolved = await resolveSharedAiEndpoint({ origin: 'https://ysnle.github.io', fetcher: pubConfigFetcher });
  expect(resolved).toEqual({
    workerUrl: 'https://aio-proxy.zmfhd007.workers.dev',
    healthUrl: 'https://aio-proxy.zmfhd007.workers.dev/health',
    model: 'claude-haiku-5-5',
  });

  // Unallowlisted workerUrl in config must be rejected
  const evilFetcher = vi.fn(async () =>
    Response.json({ ai: { workerUrl: 'https://evil.example', routeStatus: 'PUBLISHED' } }),
  ) as unknown as typeof fetch;
  expect(await resolveSharedAiEndpoint({ origin: 'https://ysnle.github.io', fetcher: evilFetcher })).toBeNull();
});

it('parses v2 Worker budget headers, error.code, multi-turn history, web search citations, and stock facts', async () => {
  const headers = new Headers({
    'X-AIO-Budget-Warning': 'warn_80',
    'X-AIO-Budget-Spent-Usd': '16.250000',
    'X-AIO-Budget-Limit-Usd': '20.000000',
    'X-AIO-Budget-Month': '2026-12',
    'X-AIO-Budget-Mode': 'target',
    'X-AIO-Client-Remaining': '140',
    'X-AIO-Client-Limit': '150',
  });
  expect(parseBudgetHeaders(headers)).toMatchObject({
    state: 'low',
    spentUsd: 16.25,
    limitUsd: 20,
    monthUtc: '2026-12',
    mode: 'target',
    clientRemaining: 140,
    clientLimit: 150,
  });

  // Stock context facts allow verified stock numbers in AI replies
  const stockFacts = buildStockContextFacts({
    symbol: 'NVDA',
    name: '엔비디아',
    market: 'US',
    sector: 'Technology',
    themes: ['semi'],
    price: 141.44,
    ret1d: 0.16,
    ret1w: 14.4,
    ret1m: -3.0,
    ret3m: -10,
    ret12m: 20,
    vs50: -17.9,
    vs200: -28.8,
    range52: 50,
    rsi: 41,
    mcap: 3.4e12,
    pe: 40,
    fpe: null,
    opMargin: 60,
    revGrowth: 50,
    fcfMargin: 45,
    factorScores: { momentum: 50, trend: 50, lowvol: 50, value: 50, quality: 90, size: 100 },
    rankPercentile: 52,
    cautionFlags: [],
    asOf: IsoDaySchema.parse('2026-12-21'),
  });

  const mock = vi.fn(async (_path: string, _init: RequestInit) =>
    Response.json(
      {
        type: 'message',
        role: 'assistant',
        stop_reason: 'max_tokens',
        content: [
          { type: 'thinking', thinking: 'internal' },
          { type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'NVDA' } },
          { type: 'web_search_tool_result', tool_use_id: 's1', content: [] },
          {
            type: 'text',
            text: 'NVDA 종가는 $141.44이며 50일선 대비 -17.9% 구간입니다.',
            citations: [{ title: 'Reuters', url: 'https://www.reuters.com/tech/nvda' }],
          },
        ],
      },
      { headers },
    ),
  );

  const ans = await askSharedAi(
    mock,
    'NVDA 추세는?',
    { workspace: 'stock', symbol: 'NVDA', sessionDate: IsoDaySchema.parse('2026-12-21') },
    [...facts, ...stockFacts],
    new AbortController().signal,
    {
      webSearch: true,
      history: [
        { role: 'user', content: '시장 폭은 어때?' },
        { role: 'assistant', content: '중립 수준입니다.' },
      ],
    },
  );

  expect(ans.budget).toBe('low');
  expect(ans.usedWebSearch).toBe(true);
  expect(ans.truncated).toBe(true);
  expect(ans.citations).toEqual([{ title: 'Reuters', url: 'https://www.reuters.com/tech/nvda' }]);
  const sentBody = JSON.parse(String(mock.mock.calls[0]![1].body));
  expect(sentBody.messages).toHaveLength(3);
  expect(sentBody.tools).toEqual([{ type: 'web_search_20250305', name: 'web_search', max_uses: 2 }]);

  // v2 Worker error.code='daily-cap' maps to rate_limit failure kind
  const v2CapMock = vi.fn(async () =>
    Response.json({ error: { type: 'rate_limit_error', code: 'daily-cap' } }, { status: 429 }),
  );
  await expect(
    askSharedAi(v2CapMock, '요약', context, facts, new AbortController().signal),
  ).rejects.toMatchObject({ name: 'SharedAiFailure', kind: 'rate_limit' } satisfies Partial<SharedAiFailure>);

  // Health probe adapts live Worker JSON cleanly (including promptCaching advertisement)
  const healthFetcher = vi.fn(async () =>
    Response.json({
      ok: true,
      aiConfigured: true,
      webSearchAvailable: true,
      budgetState: 'ok',
      model: 'claude-haiku-5-5',
      ai: { promptCaching: true },
    }),
  ) as unknown as typeof fetch;
  const health = await probeSharedAiHealth('https://aio-proxy.zmfhd007.workers.dev/health', {
    fetcher: healthFetcher,
    force: true,
  });
  expect(health).toMatchObject({
    reachable: true,
    configured: true,
    webSearchAvailable: true,
    promptCaching: true,
    budgetState: 'ok',
  });

  // Bounded 5m ephemeral Prompt Caching pins rules + facts in system[0] and surfaces cacheReadTokens
  const cachedMock = vi.fn(async (_path: string, _init: RequestInit) =>
    Response.json(
      {
        type: 'message',
        role: 'assistant',
        stop_reason: 'end_turn',
        content: [{ type: 'text', text: '자료가 부족합니다.' }],
        usage: { input_tokens: 120, output_tokens: 40, cache_read_input_tokens: 1850 },
      },
      { headers },
    ),
  );
  const cachedAns = await askSharedAi(
    cachedMock,
    '캐시 검증',
    context,
    facts,
    new AbortController().signal,
    { usePromptCaching: true, contextSummary: '[시장 상태] 중립' },
  );
  const cachedBody = JSON.parse(String(cachedMock.mock.calls[0]![1].body));
  expect(Array.isArray(cachedBody.system)).toBe(true);
  expect(cachedBody.system).toHaveLength(1);
  expect(cachedBody.system[0].cache_control).toEqual({ type: 'ephemeral' });
  expect(JSON.stringify(cachedBody.system)).not.toContain('[시장 상태]');
  expect(JSON.parse(cachedBody.messages[0].content).contextSummary).toBe('[시장 상태] 중립');
  const unavailable = await probeSharedAiHealth('https://aio-proxy.zmfhd007.workers.dev/health', {
    force: true,
    fetcher: async () => Response.json({ ok: true, ai: { ready: false, budgetState: 'warn_80',
      paidWebSearchEnabled: true, webSearchAvailable: false } }),
  });
  expect(unavailable).toMatchObject({ configured: false, budgetState: 'low', webSearchAvailable: false });
  for (const prefix of [
    { type: 'web_search_tool_result', content: [] },
    { type: 'text', text: '검색 결과', citations: [{ url: 'https://example.com/report' }] },
  ]) {
    const mixed = async () => Response.json({ type: 'message', role: 'assistant', stop_reason: 'end_turn',
      content: [prefix, { type: 'text', text: 'NVDA 매출 증가율은 98765.43%입니다.' }] });
    await expect(askSharedAi(mixed, '요약', context, facts, new AbortController().signal, { webSearch: true }))
      .rejects.toMatchObject({ kind: 'verification' });
  }
  expect(JSON.parse(cachedBody.messages[0].content).facts).toBeUndefined();
  expect(cachedAns.cacheReadTokens).toBe(1850);

  // Fast quotes endpoint resolves from public-config.json only on production origin and fails closed locally
  const fastCfgFetcher = vi.fn(async () =>
    Response.json({
      marketData: { fastQuotes: { baseUrl: 'https://aio-screener-data-plane.zmfhd007.workers.dev', enabled: true } },
    }),
  ) as unknown as typeof fetch;
  expect(await resolveFastQuotesEndpoint({ origin: 'http://localhost:5173', fetcher: fastCfgFetcher })).toBeNull();
  expect(fastCfgFetcher).not.toHaveBeenCalled();
  expect(await resolveFastQuotesEndpoint({ origin: 'https://ysnle.github.io', fetcher: fastCfgFetcher })).toBe(
    'https://aio-screener-data-plane.zmfhd007.workers.dev/quotes',
  );
});
