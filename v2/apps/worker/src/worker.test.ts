import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AI_MODEL,
  AI_REQUEST_MAX_BYTES,
  SEARCH_CONTENT_TOKENS_PER_CALL,
  WEB_SEARCH_FEE_MICRO_USD_PER_CALL,
  WEB_SEARCH_TOOL_TYPE,
  aiDailyBackstops,
  aiMonthlyBudgetMicroUsd,
  buildBudgetStatus,
  prepareAiBudget,
  verifiedAiCharge,
} from './budget';
import {
  LATEST_CACHE_CONTROL,
  SNAPSHOT_IMMUTABLE_CACHE_CONTROL,
  handleSnapshotObject,
  validateSnapshotKey,
} from './data-routes';
import type {
  DurableObjectNamespaceLike,
  DurableObjectStateLike,
  DurableObjectStorageOpsLike,
  KVNamespaceLike,
  R2BucketLike,
  R2ObjectBodyLike,
  WorkerEnv,
} from './env';
import { AI_HEADERS } from './http';
import worker, { AIOQuotaDurableObject } from './index';
import type { ReserveResponse, SettleResponse, StatusResponse } from './quota-do';

function createMockStorage() {
  const store = new Map<string, unknown>();

  const makeOps = (target: Map<string, unknown>): DurableObjectStorageOpsLike => ({
    async get<T = unknown>(key: string): Promise<T | undefined> {
      const value = target.get(key);
      return value === undefined ? undefined : (structuredClone(value) as T);
    },
    async put(keyOrEntries: string | Record<string, unknown>, value?: unknown): Promise<void> {
      if (typeof keyOrEntries === 'string') {
        target.set(keyOrEntries, structuredClone(value));
        return;
      }
      for (const [key, entry] of Object.entries(keyOrEntries)) {
        target.set(key, structuredClone(entry));
      }
    },
    async delete(keyOrKeys: string | readonly string[]): Promise<boolean | number> {
      if (typeof keyOrKeys === 'string') return target.delete(keyOrKeys);
      let count = 0;
      for (const key of keyOrKeys) {
        if (target.delete(key)) count += 1;
      }
      return count;
    },
    async list<T = unknown>(options?: { readonly prefix?: string }): Promise<Map<string, T>> {
      const prefix = options?.prefix ?? '';
      const out = new Map<string, T>();
      for (const [key, value] of target.entries()) {
        if (key.startsWith(prefix)) out.set(key, structuredClone(value) as T);
      }
      return out;
    },
  });

  const baseOps = makeOps(store);
  const storage: DurableObjectStateLike['storage'] = {
    ...baseOps,
    async transaction<T>(closure: (txn: DurableObjectStorageOpsLike) => Promise<T>): Promise<T> {
      const staged = new Map(store);
      const result = await closure(makeOps(staged));
      store.clear();
      for (const [key, value] of staged.entries()) {
        store.set(key, value);
      }
      return result;
    },
  };

  let chain = Promise.resolve();
  const state: DurableObjectStateLike = {
    id: { jurisdiction: 'us', toString: () => 'mock-us-id' },
    storage,
    blockConcurrencyWhile<T>(callback: () => Promise<T>): Promise<T> {
      const run = chain.then(callback, callback);
      chain = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    },
  };

  return { state, store };
}

function createDoNamespace(doInstance: AIOQuotaDurableObject): DurableObjectNamespaceLike {
  const ns: DurableObjectNamespaceLike = {
    idFromName: (name) => ({ jurisdiction: 'us', toString: () => name }),
    get: () => ({
      fetch: (input, init) => {
        const req = typeof input === 'string' ? new Request(input, init) : input;
        return doInstance.fetch(req);
      },
    }),
    jurisdiction: () => ns,
  };
  return ns;
}

function createMockR2(entries: Record<string, { body: string; contentType?: string; etag?: string }>): R2BucketLike {
  const makeObj = (key: string, entry: { body: string; contentType?: string; etag?: string }): R2ObjectBodyLike => ({
    key,
    size: new TextEncoder().encode(entry.body).byteLength,
    etag: entry.etag ?? 'mock-etag',
    httpEtag: `"${entry.etag ?? 'mock-etag'}"`,
    httpMetadata: { contentType: entry.contentType },
    body: null,
    text: async () => entry.body,
    json: async <T = unknown>() => JSON.parse(entry.body) as T,
    arrayBuffer: async () => new TextEncoder().encode(entry.body).buffer,
  });

  return {
    async get(key) {
      const entry = entries[key];
      return entry ? makeObj(key, entry) : null;
    },
    async head(key) {
      const entry = entries[key];
      if (!entry) return null;
      return {
        key,
        size: new TextEncoder().encode(entry.body).byteLength,
        etag: entry.etag ?? 'mock-etag',
        httpEtag: `"${entry.etag ?? 'mock-etag'}"`,
        httpMetadata: { contentType: entry.contentType },
      };
    },
  };
}

function createMockKv(initial: Record<string, unknown> = {}): KVNamespaceLike {
  const map = new Map<string, string>(
    Object.entries(initial).map(([key, value]) => [key, JSON.stringify(value)]),
  );
  return {
    async get(key, options) {
      const raw = map.get(key);
      if (raw === undefined) return null;
      const mode = typeof options === 'string' ? options : (options?.type ?? 'text');
      return mode === 'json' ? (JSON.parse(raw) as unknown) : raw;
    },
    async put(key, value) {
      map.set(key, value);
    },
  };
}

const VALID_AUTOMATION_TOKEN = 'a'.repeat(40);
const CLIENT_KEY = '0123456789abcdef0123456789abcdef';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('budget: prepareAiBudget & helpers', () => {
  it('defaults to claude-haiku-5-5 and rejects unsupported models', () => {
    const ok = prepareAiBudget({ messages: [{ role: 'user', content: 'hi' }], max_tokens: 500 });
    expect(ok.body.model).toBe(AI_MODEL);
    expect(ok.body.max_tokens).toBe(500);

    expect(() =>
      prepareAiBudget({ model: 'claude-sonnet-4-5', messages: [{ role: 'user', content: 'hi' }] }),
    ).toThrow(/unsupported model/);
  });

  it('rejects image, file, and document user blocks', () => {
    for (const blockType of ['image', 'file', 'document']) {
      expect(() =>
        prepareAiBudget({
          messages: [{ role: 'user', content: [{ type: blockType, source: {} }] }],
        }),
      ).toThrow(/image\/file\/document/);
    }
  });

  it('rejects >2 web searches, disabled search, invalid tokens, and cache_control', () => {
    expect(() =>
      prepareAiBudget(
        {
          messages: [{ role: 'user', content: 'news' }],
          tools: [{ type: WEB_SEARCH_TOOL_TYPE, name: 'web_search', max_uses: 2 }],
        },
        { AI_WEB_SEARCH_ENABLED: 'false' },
      ),
    ).toThrow(/웹검색/);

    expect(() =>
      prepareAiBudget(
        {
          messages: [{ role: 'user', content: 'news' }],
          tools: [{ type: WEB_SEARCH_TOOL_TYPE, name: 'web_search', max_uses: 3 }],
        },
        { AI_WEB_SEARCH_ENABLED: 'true' },
      ),
    ).toThrow(/invalid AI quota configuration/);

    for (const badTokens of [0, -1, 1.5, 'abc']) {
      expect(() =>
        prepareAiBudget({
          messages: [{ role: 'user', content: 'hi' }],
          max_tokens: badTokens,
        }),
      ).toThrow(/invalid AI quota configuration/);
    }

    expect(() =>
      prepareAiBudget({
        messages: [{ role: 'user', content: [{ type: 'text', text: 'hi', cache_control: { type: 'ephemeral' } }] }],
      }),
    ).toThrow(/plain text input required/);

    expect(() =>
      prepareAiBudget({
        system: 'prefix {"cache_control": {"type": "ephemeral"}}',
        messages: [{ role: 'user', content: 'hi' }],
      }),
    ).toThrow(/prompt caching/);

    expect(() =>
      prepareAiBudget({
        messages: [{ role: 'user', content: 'x'.repeat(AI_REQUEST_MAX_BYTES + 10) }],
      }),
    ).toThrow(/budgeted text limit/);
  });

  it('calculates worst-case multi-turn web search reservation accurately (short & long-prompt cards)', () => {
    const shortSearch = prepareAiBudget(
      {
        messages: [{ role: 'user', content: 'latest CPI release' }],
        max_tokens: 4_000,
        output_config: { effort: 'high' },
        tools: [{ type: WEB_SEARCH_TOOL_TYPE, name: 'web_search', max_uses: 1 }],
      },
      { AI_WEB_SEARCH_ENABLED: 'true', AI_MAX_OUTPUT_TOKENS: '16000' },
    );
    expect(shortSearch.body.output_config.effort).toBe('low');
    expect(shortSearch.searchCalls).toBe(1);
    expect(shortSearch.longPromptPricing).toBe(false);
    const shortTurn = shortSearch.inputTokenUpperBound + SEARCH_CONTENT_TOKENS_PER_CALL + 4_000;
    expect(shortSearch.billedInputTokenUpperBound).toBe(2 * shortTurn);
    expect(shortSearch.reservationMicroUsd).toBe(
      Math.ceil(WEB_SEARCH_FEE_MICRO_USD_PER_CALL + 2 * shortTurn * 0.1 + 4_000 * 0.5),
    );

    const longSearch = prepareAiBudget(
      {
        messages: [{ role: 'user', content: 'a'.repeat(8_000) }],
        max_tokens: 16_000,
        output_config: { effort: 'high' },
        tools: [{ type: WEB_SEARCH_TOOL_TYPE, name: 'web_search', max_uses: 2 }],
      },
      { AI_WEB_SEARCH_ENABLED: 'true', AI_MAX_OUTPUT_TOKENS: '16000' },
    );

    // Search downgrades high effort to low and crosses 100k turn context -> long-prompt rate card.
    expect(longSearch.body.output_config.effort).toBe('low');
    expect(longSearch.searchCalls).toBe(2);
    expect(longSearch.longPromptPricing).toBe(true);

    const expectedTurn =
      longSearch.inputTokenUpperBound + 2 * SEARCH_CONTENT_TOKENS_PER_CALL + 16_000;
    const expectedBilledInput = 3 * expectedTurn;
    const expectedReservation = Math.ceil(
      2 * WEB_SEARCH_FEE_MICRO_USD_PER_CALL + expectedBilledInput * 0.5 + 16_000 * 2.5,
    );

    expect(longSearch.billedInputTokenUpperBound).toBe(expectedBilledInput);
    expect(longSearch.reservationMicroUsd).toBe(expectedReservation);
    expect(longSearch.searchReserveMicroUsd).toBeGreaterThan(0);
  });

  it('validates monthly budget and daily backstop configurations', () => {
    expect(aiMonthlyBudgetMicroUsd({})).toBe(20_000_000);
    expect(aiMonthlyBudgetMicroUsd({ AI_MONTHLY_BUDGET_USD: '12.5' })).toBe(12_500_000);
    expect(() => aiMonthlyBudgetMicroUsd({ AI_MONTHLY_BUDGET_USD: '21' })).toThrow();

    expect(aiDailyBackstops({})).toEqual({
      day: 20_000_000,
      client: 10_000_000,
      automation: 10_000_000,
    });
    expect(aiDailyBackstops({ AI_DAILY_BACKSTOP_USD: '5', AI_PER_CLIENT_DAILY_BACKSTOP_USD: '10' })).toEqual({
      day: 5_000_000,
      client: 5_000_000,
      automation: 10_000_000,
    });
  });

  it('builds R681 target budget status with ok / warn_80 / warn_100 and blocked=false', () => {
    expect(buildBudgetStatus('2026-12', 15_999_999, 20_000_000)).toMatchObject({
      warningLevel: 'ok',
      blocked: false,
    });
    expect(buildBudgetStatus('2026-12', 16_000_000, 20_000_000)).toMatchObject({
      monthUtc: '2026-12',
      spentUsd: 16,
      limitUsd: 20,
      remainingUsd: 4,
      warningLevel: 'warn_80',
      blocked: false,
    });
    expect(buildBudgetStatus('2026-12', 21_500_000, 20_000_000)).toMatchObject({
      spentUsd: 21.5,
      limitUsd: 20,
      remainingUsd: -1.5,
      warningLevel: 'warn_100',
      blocked: false,
    });
  });
});

describe('budget: verifiedAiCharge', () => {
  it('settles normal short-prompt usage and cache write 2x rate', () => {
    const budget = prepareAiBudget({ messages: [{ role: 'user', content: 'hello' }], max_tokens: 1_000 });
    const charge = verifiedAiCharge(
      {
        type: 'message',
        role: 'assistant',
        id: 'msg_01',
        model: AI_MODEL,
        stop_reason: 'end_turn',
        usage: {
          input_tokens: 1_000,
          output_tokens: 400,
          cache_creation_input_tokens: 500,
          cache_read_input_tokens: 200,
        },
      },
      budget,
    );
    // (1000 + 200 + 500 * 2) * 0.1 + 400 * 0.5 = 220 + 200 = 420 micro-USD
    expect(charge).toBe(420);
  });

  it('settles long-prompt usage (>100k tokens) and web search fees', () => {
    const budget = prepareAiBudget(
      {
        messages: [{ role: 'user', content: 'm'.repeat(8_000) }],
        max_tokens: 16_000,
        tools: [{ type: WEB_SEARCH_TOOL_TYPE, name: 'web_search', max_uses: 2 }],
      },
      { AI_WEB_SEARCH_ENABLED: 'true', AI_MAX_OUTPUT_TOKENS: '16000' },
    );
    expect(budget.longPromptPricing).toBe(true);

    const charge = verifiedAiCharge(
      {
        type: 'message',
        role: 'assistant',
        id: 'msg_02',
        model: 'claude-haiku-5-5-20261201',
        stop_reason: 'end_turn',
        usage: {
          input_tokens: 120_000,
          output_tokens: 2_000,
          cache_creation_input_tokens: 1_000,
          cache_read_input_tokens: 0,
          server_tool_use: { web_search_requests: 2 },
        },
      },
      budget,
    );

    // Long prompt card (0.5 / 2.5): 2*10000 + (120000 + 0 + 1000*2)*0.5 + 2000*2.5 = 20000 + 61000 + 5000 = 86000
    expect(charge).toBe(86_000);
  });

  it('rejects unapproved model, extra search calls, or negative counts', () => {
    const budget = prepareAiBudget({ messages: [{ role: 'user', content: 'hello' }], max_tokens: 1_000 });
    expect(
      verifiedAiCharge(
        {
          type: 'message',
          role: 'assistant',
          id: 'msg_bad',
          model: 'claude-opus-4-5',
          stop_reason: 'end_turn',
          usage: { input_tokens: 100, output_tokens: 100 },
        },
        budget,
      ),
    ).toBeNull();

    expect(
      verifiedAiCharge(
        {
          type: 'message',
          role: 'assistant',
          id: 'msg_search',
          model: AI_MODEL,
          stop_reason: 'end_turn',
          usage: {
            input_tokens: 100,
            output_tokens: 100,
            server_tool_use: { web_search_requests: 1 },
          },
        },
        budget,
      ),
    ).toBeNull();

    expect(
      verifiedAiCharge(
        {
          type: 'message',
          role: 'assistant',
          id: 'msg_neg',
          model: AI_MODEL,
          stop_reason: 'end_turn',
          usage: { input_tokens: -5, output_tokens: 10 },
        },
        budget,
      ),
    ).toBeNull();
  });
});

describe('AIOQuotaDurableObject', () => {
  it('performs atomic reserve -> start -> settle refund and rejects duplicate release after start', async () => {
    const { state } = createMockStorage();
    const quota = new AIOQuotaDurableObject(state, {
      AI_MONTHLY_BUDGET_USD: '20',
      AI_MONTHLY_BUDGET_MODE: 'target',
      AI_DAILY_BACKSTOP_USD: '20',
      AI_PER_CLIENT_DAILY_BACKSTOP_USD: '10',
    });

    const today = new Date().toISOString().slice(0, 10);
    const dayKey = `claude:${today}`;

    const reserved = (await quota.mutate('reserve', {
      dayKey,
      requestId: 'client:req-0001',
      cap: 300,
      clientKey: CLIENT_KEY,
      clientCap: 150,
      reservationMicroUsd: 100_000,
      monthlyCapMicroUsd: 20_000_000,
    })) as ReserveResponse;
    expect(reserved.ok).toBe(true);
    expect(reserved.reserved).toBe(true);
    expect(reserved.budget.spentUsd).toBe(0.1);
    expect(reserved.budget.warningLevel).toBe('ok');
    expect(reserved.budget.blocked).toBe(false);

    // Duplicate idempotency key does not double-charge.
    const dup = (await quota.mutate('reserve', {
      dayKey,
      requestId: 'client:req-0001',
      cap: 300,
      clientKey: CLIENT_KEY,
      clientCap: 150,
      reservationMicroUsd: 100_000,
      monthlyCapMicroUsd: 20_000_000,
    })) as ReserveResponse;
    expect(dup.duplicate).toBe(true);
    expect(dup.budget.spentUsd).toBe(0.1);

    await quota.mutate('start', { dayKey, requestId: 'client:req-0001' });

    const settled = (await quota.mutate('settle', {
      dayKey,
      requestId: 'client:req-0001',
      chargeMicroUsd: 25_000,
      monthlyCapMicroUsd: 20_000_000,
    })) as SettleResponse;
    expect(settled.settled).toBe(true);
    expect(settled.refundMicroUsd).toBe(75_000);
    expect(settled.budget.spentUsd).toBe(0.025);

    // Pre-start release refunds fully; post-start release retains.
    await quota.mutate('reserve', {
      dayKey,
      requestId: 'client:req-0002',
      cap: 300,
      clientKey: CLIENT_KEY,
      clientCap: 150,
      reservationMicroUsd: 50_000,
      monthlyCapMicroUsd: 20_000_000,
    });
    await quota.mutate('release', { dayKey, requestId: 'client:req-0002' });
    const statusAfterRelease = (await quota.mutate('status', {
      dayKey,
      monthlyCapMicroUsd: 20_000_000,
      clientKey: CLIENT_KEY,
      clientCap: 150,
    })) as StatusResponse;
    expect(statusAfterRelease.budget.spentUsd).toBe(0.025);
    expect(statusAfterRelease.clientRemaining).toBe(149);

    const retainedRelease = (await quota.mutate('release', {
      dayKey,
      requestId: 'client:req-0001',
    })) as { retained?: boolean; released: boolean };
    expect(retainedRelease.released).toBe(false);
    expect(retainedRelease.retained).toBe(true);
  });

  it('warns at 80% and 100% of UTC month target without blocking (R681), while enforcing daily runaway backstops', async () => {
    const { state } = createMockStorage();
    const quota = new AIOQuotaDurableObject(state, {
      AI_MONTHLY_BUDGET_USD: '20',
      AI_MONTHLY_BUDGET_MODE: 'target',
      AI_DAILY_BACKSTOP_USD: '20',
      AI_PER_CLIENT_DAILY_BACKSTOP_USD: '10',
      AI_AUTOMATION_DAILY_BACKSTOP_USD: '10',
    });

    const day1 = Date.UTC(2026, 11, 10, 12, 0, 0);
    const day2 = Date.UTC(2026, 11, 11, 12, 0, 0);
    const day3 = Date.UTC(2026, 11, 12, 12, 0, 0);

    // Day 1: $9.00 browser (under $10 client backstop) + $7.00 automation = $16.00 (80% -> warn_80, allowed).
    const r1 = (await quota.mutate(
      'reserve',
      {
        dayKey: 'claude:2026-12-10',
        requestId: 'client:d1-browser',
        cap: 300,
        clientKey: CLIENT_KEY,
        clientCap: 150,
        reservationMicroUsd: 9_000_000,
        monthlyCapMicroUsd: 20_000_000,
      },
      day1,
    )) as ReserveResponse;
    expect(r1.reserved).toBe(true);
    expect(r1.budget.warningLevel).toBe('ok');
    expect(r1.budget.blocked).toBe(false);

    // Same client on day 1 tries +$2.00 ($11.00 > $10.00 client backstop) -> REJECTED even in target mode.
    const clientBackstopHit = (await quota.mutate(
      'reserve',
      {
        dayKey: 'claude:2026-12-10',
        requestId: 'client:d1-browser-over',
        cap: 300,
        clientKey: CLIENT_KEY,
        clientCap: 150,
        reservationMicroUsd: 2_000_000,
        monthlyCapMicroUsd: 20_000_000,
      },
      day1,
    )) as ReserveResponse;
    expect(clientBackstopHit.ok).toBe(false);
    expect(clientBackstopHit.reserved).toBe(false);
    expect(clientBackstopHit.clientBackstop).toBe(true);

    const r2 = (await quota.mutate(
      'reserve',
      {
        dayKey: 'claude:2026-12-10',
        requestId: 'client:d1-auto',
        cap: 1500,
        lane: 'automation',
        reservationMicroUsd: 7_000_000,
        monthlyCapMicroUsd: 20_000_000,
      },
      day1,
    )) as ReserveResponse;
    expect(r2.reserved).toBe(true);
    expect(r2.budget.spentUsd).toBe(16);
    expect(r2.budget.warningLevel).toBe('warn_80');
    expect(r2.budget.blocked).toBe(false);

    // Day 2: +$5.00 pushes UTC month to $21.00 (105% -> warn_100, STILL ALLOWED per R681!).
    const r3 = (await quota.mutate(
      'reserve',
      {
        dayKey: 'claude:2026-12-11',
        requestId: 'client:d2-auto',
        cap: 1500,
        lane: 'automation',
        reservationMicroUsd: 5_000_000,
        monthlyCapMicroUsd: 20_000_000,
      },
      day2,
    )) as ReserveResponse;
    expect(r3.reserved).toBe(true);
    expect(r3.budget.spentUsd).toBe(21);
    expect(r3.budget.remainingUsd).toBe(-1);
    expect(r3.budget.warningLevel).toBe('warn_100');
    expect(r3.budget.blocked).toBe(false);

    // Day 2: automation tries +$6.00 ($11.00 > $10.00 automation daily backstop) -> REJECTED!
    const autoBackstopHit = (await quota.mutate(
      'reserve',
      {
        dayKey: 'claude:2026-12-11',
        requestId: 'client:d2-auto-over',
        cap: 1500,
        lane: 'automation',
        reservationMicroUsd: 6_000_000,
        monthlyCapMicroUsd: 20_000_000,
      },
      day2,
    )) as ReserveResponse;
    expect(autoBackstopHit.ok).toBe(false);
    expect(autoBackstopHit.dailyBackstop).toBe(true);

    // Day 3: fresh UTC day still warns warn_100 and never blocks under the daily backstop.
    const r4 = (await quota.mutate(
      'reserve',
      {
        dayKey: 'claude:2026-12-12',
        requestId: 'client:d3-browser',
        cap: 300,
        clientKey: CLIENT_KEY,
        clientCap: 150,
        reservationMicroUsd: 100_000,
        monthlyCapMicroUsd: 20_000_000,
      },
      day3,
    )) as ReserveResponse;
    expect(r4.reserved).toBe(true);
    expect(r4.budget.warningLevel).toBe('warn_100');
    expect(r4.budget.blocked).toBe(false);
  });
});

describe('data routes, path traversal & cache headers', () => {
  const latestPayload = {
    schemaVersion: 'v2.0',
    snapshotId: 'snap-2026-12-19',
    publishedAt: '2026-12-19T00:00:00.000Z',
    usSession: '2026-12-18',
    krSession: '2026-12-18',
    manifestPath: 'snapshots/snap-2026-12-19/manifest.json',
  };

  function makeEnv(): WorkerEnv {
    const { state } = createMockStorage();
    const quota = new AIOQuotaDurableObject(state, {
      ANTHROPIC_API_KEY: 'sk-ant-test-secret-not-leaked',
      AI_MONTHLY_BUDGET_USD: '20',
      AI_MONTHLY_BUDGET_MODE: 'target',
    });
    return {
      AIO_DATA_R2: createMockR2({
        'latest.json': { body: JSON.stringify(latestPayload), contentType: 'application/json', etag: 'latest-v1' },
        'snapshots/snap-2026-12-19/brief.json': {
          body: JSON.stringify({ ok: true }),
          contentType: 'application/json',
          etag: 'brief-v1',
        },
      }),
      AIO_QUOTES_KV: createMockKv({
        'quotes:current': {
          schemaVersion: 'fast-quotes-v2',
          status: 'published',
          revision: 'fast-quotes:abc12345',
          generatedAt: new Date().toISOString(),
          attemptedAt: new Date().toISOString(),
          coverage: { required: 16, observed: 16, freshObserved: 16, freshFloor: 12 },
          quotes: [
            {
              instrumentId: '^GSPC',
              metricId: 'market.index.spx',
              value: 6000,
              observedAt: new Date().toISOString(),
              session: 'REGULAR',
              quality: 'CURRENT',
            },
          ],
        },
      }),
      AIO_QUOTA_DO: createDoNamespace(quota),
      ANTHROPIC_API_KEY: 'sk-ant-test-secret-not-leaked',
      AIO_AUTOMATION_TOKEN: VALID_AUTOMATION_TOKEN,
      AIO_DEV_ORIGINS: 'http://localhost:5173, https://not-localhost.example',
    };
  }

  it('rejects traversal, encoded escapes, backslashes, double slashes, and absolute paths', async () => {
    const badRawPaths = [
      '/data/snapshots/../latest.json',
      '/data/snapshots/a/../../latest.json',
      '/data/snapshots/%2e%2e/latest.json',
      '/data/snapshots/%252e%252e/secret.json',
      '/data/snapshots/a\\b.json',
      '/data/snapshots//etc/passwd',
      '/data/snapshots/C:/Windows/win.ini',
      '/data/snapshots/file%00.json',
      '/data/snapshots/.hidden.json',
      '/data/snapshots/',
    ];
    for (const rawPath of badRawPaths) {
      expect(validateSnapshotKey(rawPath)).toBeNull();
    }

    const env = makeEnv();
    for (const rawPath of ['/data/snapshots/../latest.json', '/data/snapshots/%2e%2e/latest.json']) {
      const directRes = await handleSnapshotObject(
        new Request('https://worker.example/data/snapshots/placeholder'),
        rawPath,
        env,
        '',
      );
      expect(directRes.status).toBe(400);
      expect(directRes.headers.get('Cache-Control')).toBe('no-store');
    }

    for (const encodedUrl of [
      'https://worker.example/data/snapshots/..%2flatest.json',
      'https://worker.example/data/snapshots/%252e%252e/secret.json',
      'https://worker.example/data/snapshots/a%5cb.json',
      'https://worker.example/data/snapshots//etc/passwd',
      'https://worker.example/data/snapshots/C:/Windows/win.ini',
    ]) {
      const res = await worker.fetch(new Request(encodedUrl), env);
      expect(res.status).toBe(400);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
    }
  });

  it('serves immutable cache header on snapshots and short cache header on latest.json', async () => {
    const env = makeEnv();

    const latestRes = await worker.fetch(
      new Request('https://worker.example/data/latest.json', {
        headers: { Origin: 'https://ysnle.github.io' },
      }),
      env,
    );
    expect(latestRes.status).toBe(200);
    expect(latestRes.headers.get('Cache-Control')).toBe(LATEST_CACHE_CONTROL);
    expect(latestRes.headers.get('Access-Control-Allow-Origin')).toBe('https://ysnle.github.io');

    const snapRes = await worker.fetch(
      new Request('https://worker.example/data/snapshots/snap-2026-12-19/brief.json', {
        headers: { Origin: 'http://localhost:5173' },
      }),
      env,
    );
    expect(snapRes.status).toBe(200);
    expect(snapRes.headers.get('Cache-Control')).toBe(SNAPSHOT_IMMUTABLE_CACHE_CONTROL);
    expect(snapRes.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
  });

  it('serves /quotes with staleness metadata and /health without leaking secrets', async () => {
    const env = makeEnv();

    const quotesRes = await worker.fetch(new Request('https://worker.example/quotes'), env);
    expect(quotesRes.status).toBe(200);
    const quotesBody = (await quotesRes.json()) as { staleness: { status: string; observed: number } };
    expect(quotesBody.staleness.observed).toBe(1);
    expect(quotesBody.staleness.status).toBe('CURRENT');

    const healthRes = await worker.fetch(new Request('https://worker.example/health'), env);
    expect(healthRes.status).toBe(200);
    const healthText = await healthRes.text();
    expect(healthText).not.toContain('sk-ant-test-secret-not-leaked');
    expect(healthText).not.toContain(VALID_AUTOMATION_TOKEN);
    const health = JSON.parse(healthText) as {
      r2: { ok: boolean; snapshotId: string };
      quotes: { ok: boolean };
      ai: { ready: boolean; budgetMode: string; warningLevel: string };
    };
    expect(health.r2.ok).toBe(true);
    expect(health.r2.snapshotId).toBe('snap-2026-12-19');
    expect(health.quotes.ok).toBe(true);
    expect(health.ai.ready).toBe(true);
    expect(health.ai.budgetMode).toBe('target');
    expect(health.ai.warningLevel).toBe('ok');
  });
});

describe('CORS allowlist & /ai route flow', () => {
  it('enforces CORS allowlist across routes and rejects arbitrary or non-localhost dev origins', async () => {
    const { state } = createMockStorage();
    const quota = new AIOQuotaDurableObject(state, {
      ANTHROPIC_API_KEY: 'sk-ant-test',
      AI_MONTHLY_BUDGET_USD: '20',
      AI_MONTHLY_BUDGET_MODE: 'target',
    });
    const env: WorkerEnv = {
      AIO_DATA_R2: createMockR2({ 'latest.json': { body: '{}' } }),
      AIO_QUOTES_KV: createMockKv(),
      AIO_QUOTA_DO: createDoNamespace(quota),
      ANTHROPIC_API_KEY: 'sk-ant-test',
      AIO_AUTOMATION_TOKEN: VALID_AUTOMATION_TOKEN,
      AIO_DEV_ORIGINS: 'http://localhost:5173, https://evil-dev.example',
    };

    for (const req of [
      new Request('https://worker.example/data/latest.json', { headers: { Origin: 'https://evil.example' } }),
      new Request('https://worker.example/data/latest.json', { headers: { Origin: 'https://evil-dev.example' } }),
      new Request('https://worker.example/ai', {
        method: 'OPTIONS',
        headers: { Origin: 'https://evil.example' },
      }),
      new Request('https://worker.example/ai', {
        method: 'POST',
        headers: { Origin: 'https://evil.example', 'content-type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] }),
      }),
      new Request('https://worker.example/ai', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] }),
      }),
    ]) {
      const res = await worker.fetch(req, env);
      expect(res.status).toBe(403);
      expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
    }

    const allowedPreflight = await worker.fetch(
      new Request('https://worker.example/ai', {
        method: 'OPTIONS',
        headers: { Origin: 'http://localhost:5173' },
      }),
      env,
    );
    expect(allowedPreflight.status).toBe(204);
    expect(allowedPreflight.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
  });

  it('forwards /ai with budget warning headers and settles verified JSON usage', async () => {
    const { state } = createMockStorage();
    const quota = new AIOQuotaDurableObject(state, {
      ANTHROPIC_API_KEY: 'sk-ant-test',
      AI_MONTHLY_BUDGET_USD: '20',
      AI_MONTHLY_BUDGET_MODE: 'target',
      AI_DAILY_BACKSTOP_USD: '20',
      AI_PER_CLIENT_DAILY_BACKSTOP_USD: '10',
    });
    const today = new Date().toISOString().slice(0, 10);
    await quota.mutate('reserve', {
      dayKey: `claude:${today}`,
      requestId: 'client:seed-spend',
      cap: 300,
      lane: 'automation',
      reservationMicroUsd: 17_000_000,
      monthlyCapMicroUsd: 20_000_000,
      dailyBackstopMicroUsd: 20_000_000,
    });

    const upstreamMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          type: 'message',
          role: 'assistant',
          id: 'msg_live_01',
          model: AI_MODEL,
          stop_reason: 'end_turn',
          content: [{ type: 'text', text: '요약입니다.' }],
          usage: { input_tokens: 200, output_tokens: 50 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', upstreamMock);

    const env: WorkerEnv = {
      AIO_QUOTA_DO: createDoNamespace(quota),
      ANTHROPIC_API_KEY: 'sk-ant-test',
      AIO_AUTOMATION_TOKEN: VALID_AUTOMATION_TOKEN,
      AI_MONTHLY_BUDGET_USD: '20',
      AI_MONTHLY_BUDGET_MODE: 'target',
    };

    const res = await worker.fetch(
      new Request('https://worker.example/ai', {
        method: 'POST',
        headers: {
          Origin: 'https://ysnle.github.io',
          'content-type': 'application/json',
          [AI_HEADERS.idempotencyKey]: 'test-req-0001',
        },
        body: JSON.stringify({
          messages: [{ role: 'user', content: '시장 요약' }],
          max_tokens: 500,
        }),
      }),
      env,
    );

    expect(res.status).toBe(200);
    expect(res.headers.get(AI_HEADERS.budgetWarning)).toBe('warn_80');
    expect(res.headers.get(AI_HEADERS.budgetBlocked)).toBe('false');
    expect(res.headers.get(AI_HEADERS.budgetMode)).toBe('target');
    const body = (await res.json()) as { id: string };
    expect(body.id).toBe('msg_live_01');
    expect(upstreamMock).toHaveBeenCalledTimes(1);

    // Wait briefly for stream completion settlement to finish cleanly.
    const status = (await quota.mutate('status', {
      dayKey: `claude:${today}`,
      monthlyCapMicroUsd: 20_000_000,
    })) as StatusResponse;
    // 17,000,000 seed + (200 * 0.1 + 50 * 0.5 = 45) micro-USD = 17.000045
    expect(status.budget.spentUsd).toBe(17.000045);
  });

  it('serves GET /ai/budget and verifies v2 contextual POST /ai while honoring includePortfolio privacy', async () => {
    const { state } = createMockStorage();
    const quota = new AIOQuotaDurableObject(state, {
      ANTHROPIC_API_KEY: 'sk-ant-test',
      AI_MONTHLY_BUDGET_USD: '20',
      AI_MONTHLY_BUDGET_MODE: 'target',
      AI_DAILY_BACKSTOP_USD: '20',
      AI_PER_CLIENT_DAILY_BACKSTOP_USD: '10',
    });
    const env: WorkerEnv = {
      AIO_QUOTA_DO: createDoNamespace(quota),
      ANTHROPIC_API_KEY: 'sk-ant-test',
      AIO_AUTOMATION_TOKEN: VALID_AUTOMATION_TOKEN,
      AI_MONTHLY_BUDGET_USD: '20',
      AI_MONTHLY_BUDGET_MODE: 'target',
    };

    const budgetRes = await worker.fetch(
      new Request('https://worker.example/ai/budget', {
        headers: { Origin: 'https://ysnle.github.io' },
      }),
      env,
    );
    expect(budgetRes.status).toBe(200);
    const budgetJson = (await budgetRes.json()) as { limitUsd: number; blocked: boolean };
    expect(budgetJson.limitUsd).toBe(20);
    expect(budgetJson.blocked).toBe(false);

    const capturedBodies: Array<Record<string, unknown>> = [];
    const upstreamMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      capturedBodies.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
      return new Response(
        JSON.stringify({
          type: 'message',
          role: 'assistant',
          id: 'msg_v2_ctx',
          model: AI_MODEL,
          stop_reason: 'end_turn',
          content: [{ type: 'text', text: '2026-12-18 기준 S&P 500은 7,301.33입니다.' }],
          usage: { input_tokens: 150, output_tokens: 40 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', upstreamMock);

    const ctxRes = await worker.fetch(
      new Request('https://worker.example/ai', {
        method: 'POST',
        headers: {
          Origin: 'https://ysnle.github.io',
          'content-type': 'application/json',
          [AI_HEADERS.idempotencyKey]: 'v2-ctx-req-01',
        },
        body: JSON.stringify({
          prompt: '오늘 시장 요약해 줘',
          context: {
            role: 'contextual_analyst',
            workspace: 'today',
            sessionDate: '2026-12-18',
            includePortfolio: false,
            excludedFields: ['portfolio'],
            portfolioSummary: 'PRIVATE_HOLDING_SECRET_999',
            facts: [
              {
                id: 'spx-close',
                label: 'S&P 500 종가',
                observation: { kind: 'ok', value: 7301.33, asOf: '2026-12-18', unit: 'index' },
              },
            ],
          },
        }),
      }),
      env,
    );

    expect(ctxRes.status).toBe(200);
    const envBody = (await ctxRes.json()) as { verified: boolean; content: string; rejectedIssues: unknown[] };
    expect(envBody.verified).toBe(true);
    expect(envBody.rejectedIssues).toHaveLength(0);
    // Server must NOT forward portfolioSummary when includePortfolio is false!
    expect(JSON.stringify(capturedBodies[0])).not.toContain('PRIVATE_HOLDING_SECRET_999');
  });
});
