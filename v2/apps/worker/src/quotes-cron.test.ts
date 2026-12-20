import { adaptQuotes } from '../../web/src/data/fast-quotes';
import { afterEach, expect, it, vi } from 'vitest';
import worker from './quotes-worker';
import { TIER_0_INSTRUMENTS } from './quotes-cron';

const origin = 'https://ysnle.github.io';
afterEach(() => vi.unstubAllGlobals());

function isolatedQuotes() {
  const rows = new Map<string, string>();
  const writes: string[] = [];
  const env = {
    AIO_QUOTES_KV: {
      async get(key: string) { return JSON.parse(rows.get(key) ?? 'null') as unknown; },
      async put(key: string, value: string) { writes.push(key); rows.set(key, value); },
    },
  };
  const read = (path: string, source = origin) =>
    worker.fetch(new Request('https://worker.example' + path, { headers: { Origin: source } }), env);
  const tick = async (count: number, at: number, observed = at) => {
    const available = new Set(TIER_0_INSTRUMENTS.slice(0, count).map(i => i.instrumentId));
    vi.stubGlobal('fetch', async (url: string) => {
      const symbol = decodeURIComponent(new URL(url).pathname.split('/').pop()!);
      if (!available.has(symbol)) return new Response(null, { status: 503 });
      const meta = { regularMarketPrice: 100, regularMarketTime: Math.floor(observed / 1000), marketState: 'REGULAR' };
      return Response.json({ chart: { result: [{ meta }] } });
    });
    const pending: Promise<unknown>[] = [];
    await worker.scheduled({ scheduledTime: at, cron: '*/5 * * * *' }, env, { waitUntil: task => pending.push(task) });
    await Promise.all(pending);
    expect(pending).toHaveLength(1);
  };
  return { read, tick, rows, writes };
}

it('keeps a cold namespace unavailable until a complete scheduled snapshot, without R2 or AI', async () => {
  const { read, tick, writes } = isolatedQuotes();
  const at = Date.now();
  expect((await read('/quotes')).status).toBe(503);
  await tick(15, at - 300_000);
  expect(writes).toEqual(['quotes:heartbeat']);
  expect((await read('/quotes')).status).toBe(503);
  await tick(16, at);
  expect(writes).toEqual(['quotes:heartbeat', 'quotes:current']);
  const res = await read('/quotes');
  expect(res.status).toBe(200);
  expect(res.headers.get('access-control-allow-origin')).toBe(origin);
  expect(await res.json()).toMatchObject({
    schemaVersion: 'fast-quotes-v2', status: 'published',
    coverage: { required: 16, observed: 16, freshObserved: 16 },
  });
  expect((await read('/quotes', 'https://example.org')).status).toBe(403);
  for (const path of ['/ai', '/data/latest.json', '/admin/run']) expect((await read(path)).status).toBe(404);
  expect(await (await read('/health')).json()).toMatchObject({
    quotes: { ok: true, heartbeatStatus: 'published' },
  });
});

it('carries at most four missing instruments and retains the last snapshot on failure', async () => {
  const { rows, tick, read } = isolatedQuotes();
  const at = Date.now();
  await tick(16, at - 600_000);
  await tick(12, at - 300_000);
  const previous = rows.get('quotes:current');
  expect(await (await read('/quotes')).json()).toMatchObject({
    coverage: { freshObserved: 12, observed: 16 }, retainedInstruments: TIER_0_INSTRUMENTS.slice(12).map(i => i.instrumentId),
  });
  await tick(11, at);
  expect(rows.get('quotes:current')).toBe(previous);
  expect(await (await read('/health')).json()).toMatchObject({ quotes: { heartbeatStatus: 'failed' } });
});

it.each([-48 * 3600_000, 3600_000, NaN])('rejects old, future or undated observations (%s)', async offset => {
  const { tick, read } = isolatedQuotes();
  const at = Date.now();
  await tick(16, at, at + offset);
  expect((await read('/quotes')).status).toBe(503);
});

it('does not fill coverage with stale previously published observations', async () => {
  const { tick, rows } = isolatedQuotes();
  const at = Date.now();
  await tick(16, at - 48 * 3600_000);
  const previous = rows.get('quotes:current');
  await tick(12, at);
  expect(rows.get('quotes:current')).toBe(previous);
  expect(JSON.parse(rows.get('quotes:heartbeat')!).status).toBe('failed');
});

it('bounds puts across 288 five-minute slots, visible replays and source outages', async () => {
  const active = isolatedQuotes();
  const outage = isolatedQuotes();
  const alternating = isolatedQuotes();
  for (let i = 0; i < 288; i++) {
    const at = Date.UTC(2026, 6, 6) + i * 300_000;
    await active.tick(16, at);
    await active.tick(16, at);
    await outage.tick(0, at);
    await alternating.tick(i % 2 ? 0 : 16, at);
  }
  expect(active.writes).toHaveLength(288);
  expect(outage.writes).toHaveLength(96);
  expect(alternating.writes).toHaveLength(288);
  expect(JSON.parse(alternating.rows.get('quotes:heartbeat')!).writtenAt).toBe('2026-07-06T23:55:00.000Z');
}, 30_000);

it('round-trips the actual isolated Worker schema and records carry-only changes', async () => {
  const { tick, read } = isolatedQuotes();
  const at = Date.now();
  await tick(16, at - 600_000);
  await tick(15, at - 300_000, at - 600_000);
  const raw = await (await read('/quotes')).json();
  expect(adaptQuotes(raw, at).find(q => q.id === 'ETH-USD')?.status).toBe('지연');
  expect(raw).toMatchObject({ coverage: { freshObserved: 15 }, retainedInstruments: ['ETH-USD'] });
  await tick(16, at, at - 600_000);
  expect(await (await read('/quotes')).json()).toMatchObject({ coverage: { freshObserved: 16 }, retainedInstruments: [] });
});
