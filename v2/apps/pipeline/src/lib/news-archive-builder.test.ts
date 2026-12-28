import { buildCatalysts } from './brief-sections-builder';
import { describe, expect, it } from 'vitest';
import type { CatalystItem, IsoDay, IsoTimestamp } from '@aio/contracts';
import { buildMarketTemperatureBoard, buildNewsArchiveSnapshot } from './news-archive-builder';

describe('news-archive-builder', () => {
  const knownSymbols = new Set(['NVDA', 'AAPL', 'MSFT', '005930.KS', 'NKE']);

  it('accumulates 7-day / Mon-Sun multi-source items, preserves picks, and computes trend keywords', () => {
    const topCatalysts: CatalystItem[] = [
      {
        id: 'c1',
        rank: 1,
        tier: 'lead',
        headline: '연준 위원, 인플레이션 둔화 확인 전까지 금리 인하 신중론 강조',
        category: 'rates',
        symbols: [],
        source: 'Reuters',
        sourceUrl: 'https://www.reuters.com/markets/fed-rates',
        publishedAt: '2026-12-24T14:00:00.000Z' as IsoTimestamp,
        timeBasis: 'article',
        verified: true,
        market: 'US',
        eventKind: 'news',
      },
      {
        id: 'c2',
        rank: 2,
        tier: 'major',
        headline: '엔비디아(NVDA) 차세대 AI 가속기 데이터센터 수요 확대 전망',
        category: 'ai',
        symbols: ['NVDA'],
        source: 'Bloomberg',
        sourceUrl: 'https://www.bloomberg.com/news/nvda-ai',
        publishedAt: '2026-12-23T18:30:00.000Z' as IsoTimestamp,
        timeBasis: 'article',
        verified: true,
        market: 'US',
        eventKind: 'news',
      },
    ];

    const telegramDigest = {
      topItems: [
        {
          id: 'insidertracking/1',
          channel: 'insidertracking',
          url: 'https://t.me/insidertracking/1',
          datetime: '2026-12-22T02:00:00.000Z',
          localDateKst: '2026-12-22',
          tags: ['semi', 'power'],
          score: 96,
          tickers: ['NVDA', '005930.KS'],
          summary:
            '글로벌 반도체 리서치 요약 - 2026년 12월 22일 • AI 데이터센터 전력 수요 급증으로 변압기·전력망 발주가 확대되고 있습니다. • HBM 공급 타이트 국면이 2027년 상반기까지 이어질 전망입니다.',
        },
      ],
      broadItems: [
        {
          id: 'insidertracking/old',
          channel: 'insidertracking',
          url: 'https://t.me/insidertracking/old',
          datetime: '2026-12-10T02:00:00.000Z',
          localDateKst: '2026-12-10',
          tags: ['macro'],
          score: 80,
          tickers: [],
          summary: '오래된 뉴스는 7일 윈도우에서 제외되어야 합니다. 충분한 길이의 문장입니다.',
        },
      ],
    };

    const eventBriefs = {
      briefs: [
        {
          id: 'eb-nke-1',
          status: 'verified',
          symbol: 'NKE',
          eventDate: '2026-12-21',
          publishedAt: '2026-12-21T21:15:00.000Z',
          headline: '나이키 FY2027 2분기 실적 및 가이던스 재확인',
          source: { title: 'SEC 8-K', url: 'https://www.sec.gov/Archives/edgar/data/320187/index.html' },
          reasons: { points: [{ text: '2분기 조정 EPS와 매출이 추정치를 하회했습니다.' }] },
          guidance: [{ label: '연간 매출', text: '한 자릿수 후반 하락을 예상합니다.' }],
        },
      ],
    };

    const archive = buildNewsArchiveSnapshot({
      snapshotId: '2026-12-24-test',
      usSession: '2026-12-24' as IsoDay,
      krSession: '2026-12-24' as IsoDay,
      topCatalysts,
      telegramDigest,
      eventBriefs,
      knownSymbols,
    });

    expect(archive.windowStart).toBe('2026-12-18');
    expect(archive.windowEnd).toBe('2026-12-24');
    expect(archive.items.length).toBe(4);
    // Out-of-window item (2026-12-10) is excluded
    expect(archive.items.some((it) => it.localDateKst === '2026-12-10')).toBe(false);
    // Multi-day cumulative days generated in descending order
    expect(archive.days.length).toBe(7);
    expect(archive.days[0]?.date).toBe('2026-12-24');
    // Both 2026-12-22 KST telegram note and 2026-12-21T21:15Z (06:15 KST Dec 22) SEC filing bucket into 2026-12-22 KST
    expect(archive.days.some((d) => d.date === '2026-12-22' && d.count === 2)).toBe(true);
    // Summary bullets extracted cleanly for telegram & SEC filing items
    const tgItem = archive.items.find((i) => i.sourceKind === 'telegram');
    expect(tgItem?.summaryLines?.length).toBeGreaterThanOrEqual(1);
    const filingItem = archive.items.find((i) => i.sourceKind === 'filing');
    expect(filingItem?.summaryLines?.length).toBe(2);
    // Picks and Trend keywords populated
    expect(archive.picks.length).toBeGreaterThanOrEqual(2);
    expect(archive.trendKeywords.some((k) => k.keyword === 'AI·반도체')).toBe(true);
  });

  it('builds transparent 5-component market temperature board with base-rate outcomes', () => {
    const board = buildMarketTemperatureBoard(
      {
        sourceLabel: '1991년 이후 지수 종가 기준 5지표 백분위',
        markets: {
          spx: {
            label: 'S&P 500',
            symbol: '^GSPC',
            region: 'us',
            asOf: '2026-12-24',
            close: 7430.93,
            change1d: 0.71,
            cold: 1,
            hot: 0,
            state: 'none',
            streak: 2,
            from: '1991-12-26',
            components: [
              { id: 'trend', label: '125일선 거리', score: 12.3, raw: -0.015 },
              { id: 'range', label: '52주 범위 위치', score: 10.9, raw: 0.737 },
              { id: 'rsi', label: 'RSI 14일', score: 47.9, raw: 57.1 },
              { id: 'calm', label: '낮은 변동성', score: 9.3, raw: -0.013 },
              { id: 'ret20', label: '20일 수익률', score: 75.9, raw: 0.035 },
            ],
            outcomes: {
              cold: { h21: { n: 45, mean: -0.11, median: 1.03, p10: -8.69, hitRate: 60 }, h63: { n: 35, mean: 2.17, median: 2.59, p10: -8.27, hitRate: 69 } },
              hot: { h21: { n: 65, mean: 0.67, median: 1.68, p10: -2.99, hitRate: 65 }, h63: { n: 50, mean: 2.44, median: 3.21, p10: -4.95, hitRate: 72 } },
              all: { h21: { n: 8791, mean: 0.79, median: 1.24, p10: -4.53, hitRate: 64 }, h63: { n: 8749, mean: 2.38, median: 3.16, p10: -6.77, hitRate: 70 } },
            },
          },
        },
      },
      '2026-12-24' as IsoDay,
    );

    expect(board).toBeDefined();
    expect(board?.markets.length).toBe(1);
    // Exact arithmetic mean of [12.3, 10.9, 47.9, 9.3, 75.9] = 31.26 -> 31.3
    expect(board?.markets[0]?.tempScore).toBe(31.3);
    expect(board?.markets[0]?.outcomes?.cold63?.hitRate).toBe(69);
    expect(board?.markets[0]?.outcomes?.base63?.hitRate).toBe(70);
  });
});

it('ranks corroborated military news with market impact ahead of unrelated higher feed scores only while fresh', () => {
  const base = { publishedAt: '2026-12-28T12:00:00Z', topic: 'market', source: 'WSJ', link: 'https://www.wsj.com/1' };
  const general = { ...base, title: 'Technology stocks advance on investment outlook', score: 97, link: 'https://www.wsj.com/2' };
  const move = { ...base, title: 'Dollar strengthens after U.S. announces attack on Cuba', titleKo: '미국의 쿠바 공격 발표 뒤 달러 강세', score: 62 };
  const second = { ...base, source: 'Bloomberg.com', title: 'Cuba strike weighs on emerging markets', score: 57, link: 'https://www.bloomberg.com/a' };
  const build = (row: typeof second, generatedAt = '2026-12-28T12:30:00Z') =>
    buildCatalysts(null, { meta: { generatedAt }, news: [general], newsIntraday: [move, row] }, new Set());
  const topCatalysts = build(second);
  expect(topCatalysts[0]?.headline).toBe(move.titleKo);
  const a = buildNewsArchiveSnapshot({ snapshotId: '2026-12-24-test', usSession: '2026-12-24' as IsoDay, krSession: '2026-12-28' as IsoDay, topCatalysts, knownSymbols: new Set() });
  expect(a.picks[0]?.headline).toBe(move.titleKo);
  expect(build({ ...second, source: 'Wall Street Journal' })[0]?.headline).toBe(general.title);
  expect(build({ ...second, title: 'Cuba strike denied by officials' })[0]?.headline).toBe(general.title);
  const policy = buildCatalysts(null, { meta: { generatedAt: '2026-12-28T12:30:00Z' },
    news: [general, { ...move, titleKo: '대만 증시 수출 규제로 타격' }, { ...second, title: '대만 수출업계 환율 타격' }] }, new Set());
  expect(policy[0]?.headline).toBe(general.title);
  expect(build(second, '2026-12-31T12:00:00Z')[0]?.headline).toBe(general.title);
});
