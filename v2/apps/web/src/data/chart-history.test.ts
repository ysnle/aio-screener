import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildYahooChartUrl,
  clearChartHistoryCache,
  fetchMultiYearChartHistory,
  isValidExactTicker,
  parseYahooChartResponse,
  resolveChartProxyBase,
} from './chart-history';

describe('multi-year chart history loader', () => {
  beforeEach(() => {
    clearChartHistoryCache();
  });

  it('validates exact tickers and rejects free-text guesses', () => {
    expect(isValidExactTicker('NVDA')).toBe(true);
    expect(isValidExactTicker('005930.KS')).toBe(true);
    expect(isValidExactTicker('BRK-B')).toBe(true);
    expect(isValidExactTicker('^GSPC')).toBe(true);
    expect(isValidExactTicker('삼성전자')).toBe(false);
    expect(isValidExactTicker('NVDA AAPL')).toBe(false);
    expect(isValidExactTicker('')).toBe(false);
  });

  it('builds 5y/1d, 10y/1wk, and max/1mo Yahoo chart URLs cleanly', () => {
    expect(buildYahooChartUrl('ANET', '5y_1d')).toContain('/v8/finance/chart/ANET?range=5y&interval=1d');
    expect(buildYahooChartUrl('005930.KS', '10y_1wk')).toContain('range=10y&interval=1wk');
    expect(buildYahooChartUrl('^GSPC', 'max_1mo')).toContain('%5EGSPC?range=max&interval=1mo');
  });

  it('parses Yahoo Finance chart JSON using exchange timezone and skips null bars', () => {
    const sample = {
      chart: {
        result: [
          {
            meta: {
              symbol: 'NVDA',
              longName: 'NVIDIA Corporation',
              fullExchangeName: 'NasdaqGS',
              currency: 'USD',
              exchangeTimezoneName: 'America/New_York',
              regularMarketPrice: 140.5,
            },
            timestamp: [1734964200, 1735050600, 1735223400], // 2024-12-23, 24, 26 EST
            indicators: {
              quote: [
                {
                  open: [135.1, null, 139.0],
                  high: [138.4, null, 141.2],
                  low: [134.8, null, 138.2],
                  close: [137.9, null, 140.5],
                  volume: [45000000, null, 52000000],
                },
              ],
            },
          },
        ],
      },
    };
    const parsed = parseYahooChartResponse(sample, 'NVDA', '5y_1d');
    expect(parsed).not.toBeNull();
    expect(parsed!.bars).toHaveLength(2);
    expect(parsed!.bars[0]!.time).toBe('2024-12-23');
    expect(parsed!.bars[1]!.time).toBe('2024-12-26');
    expect(parsed!.bars[1]!.volume).toBe(52000000);
    expect(parsed!.meta.name).toBe('NVIDIA Corporation');
    expect(parsed!.meta.asOf).toBe('2024-12-26');
  });

  it('preserves sub-cent prices and rejects mismatched or incomplete bars', () => {
    const parse = (symbol = 'ABC', volume: number[] = [10], dataGranularity = '1d') =>
      parseYahooChartResponse({ chart: { result: [{
        meta: { symbol, dataGranularity }, timestamp: [1734964200],
        indicators: { quote: [{ open: [0.004], high: [0.005], low: [0.003], close: [0.0045], volume }] },
      }] } }, 'ABC', '5y_1d');
    expect(parse()?.bars[0]?.low).toBe(0.003);
    expect(parse('XYZ')).toBeNull();
    expect(parse('ABC', [])).toBeNull();
    expect(parse('ABC', [10], '1mo')).toBeNull();
  });

  it.each(['10y_1wk', 'max_1mo'] as const)('counts the trailing daily print once for %s', preset => {
    const parsed = parseYahooChartResponse({ chart: { result: [{
      meta: { symbol: 'ABC' }, timestamp: [1734964200, 1735050600],
      indicators: { quote: [{ open: [101, 102], high: [108, 107], low: [100, 101], close: [105, 105], volume: [800, 150] }] },
    }] } }, 'ABC', preset);
    expect(parsed?.bars).toHaveLength(1);
    expect(parsed?.bars[0]).toMatchObject({ open: 101, volume: 800, time: '2024-12-24' });
  });

  it('fails closed on non-production origin unless explicit proxy is allowlisted', async () => {
    expect(await resolveChartProxyBase({ origin: 'http://localhost:5173' })).toBeNull();
    expect(
      await resolveChartProxyBase({
        origin: 'http://localhost:5173',
        explicitUrl: 'https://evil.example.com',
      }),
    ).toBeNull();
    expect(
      await resolveChartProxyBase({
        origin: 'http://localhost:5173',
        explicitUrl: 'https://aio-proxy.zmfhd007.workers.dev',
      }),
    ).toBe('https://aio-proxy.zmfhd007.workers.dev');
  });

  it('fetches via allowlisted aio-proxy and caches repeated requests', async () => {
    const fetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          chart: {
            result: [
              {
                meta: { symbol: 'ANET', currency: 'USD', exchangeTimezoneName: 'America/New_York' },
                timestamp: [1734964200, 1735050600],
                indicators: {
                  quote: [
                    {
                      open: [230, 232],
                      high: [235, 236],
                      low: [229, 231],
                      close: [232, 234.5],
                      volume: [3000000, 3490000],
                    },
                  ],
                },
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const first = await fetchMultiYearChartHistory('ANET', '5y_1d', {
      proxyBase: 'https://aio-proxy.zmfhd007.workers.dev',
      fetcher: fetcher as unknown as typeof fetch,
    });
    const second = await fetchMultiYearChartHistory('ANET', '5y_1d', {
      proxyBase: 'https://aio-proxy.zmfhd007.workers.dev',
      fetcher: fetcher as unknown as typeof fetch,
    });

    expect(first?.bars).toHaveLength(2);
    expect(second?.bars).toHaveLength(2);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
