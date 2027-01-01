import { describe, expect, it } from 'vitest';
import {
  IsoDaySchema,
  IsoTimestampSchema,
  ok,
  type DailyBrief,
  type NewsArchiveSnapshot,
  type ScreenerStockRow,
  type StockDossier,
  type ThemesSnapshot,
  type TradeRecord,
} from '@aio/contracts';
import { buildRichWorkspaceContext, buildSmartFollowUpChips } from './ai-context-bridge';

const session = IsoDaySchema.parse('2026-12-24');
const generatedAt = IsoTimestampSchema.parse('2026-12-24T22:00:00Z');

const sampleBrief: DailyBrief = {
  session,
  generatedAt,
  freshness: 'fresh',
  facts: [
    {
      id: 'spx:ret1d',
      label: 'S&P 500 1D',
      observation: ok(0.45, { asOf: session, unit: 'pct', source: 'market-day' }),
    },
  ],
  indexCards: [
    {
      symbol: '^GSPC',
      label: 'S&P 500',
      price: 6012.5,
      ret1d: 0.45,
      asOf: session,
      freshness: 'fresh',
      sparkline: [5980, 6012.5],
    },
  ],
  marketRegime: {
    axes: [{axis:'breadth',value:62.5}],
    verdict: '완만한 위험선호',
    counts: { favorable: 4, neutral: 2, burden: 1 },
    summary: '대형 기술주 중심 상승',
    factors: [],
  },
  marketTemperature: {
    updatedAt: generatedAt,
    method: '5-component percentile',
    markets: [
      {
        id: 'spx',
        label: 'S&P 500',
        tempScore: 68,
        stateLabel: '온기',
        asOf: session,
        components: [],
      },
      {
        id: 'kospi',
        label: '코스피',
        tempScore: 44,
        stateLabel: '중립',
        asOf: session,
        components: [],
      },
    ],
  },
  marketBreadth: {
    asOf: session,
    indices: [{ id: 'sp500', name: 'S&P 500', sma50Pct: 62.5, sma200Pct: 71.0 }],
  },
  calendarAhead: [
    {
      id: 'ev-1',
      date: IsoDaySchema.parse('2026-12-29'),
      title: '미국 PCE 물가 발표',
      kind: 'macro',
      importance: 'high',
      timeKst: '22:30',
    },
  ],
} as unknown as DailyBrief;

const sampleNewsArchive: NewsArchiveSnapshot = {
  schemaVersion: 'aio-news-archive.v1',
  generatedAt,
  windowDays: 7,
  totalCount: 2,
  days: [
    { date: session, weekdayKo: '목', count: 2 },
  ],
  trendKeywords: [
    { rank: 1, keyword: '엔비디아', count: 14, deltaLabel: '상승' },
    { rank: 2, keyword: '연준', count: 9, deltaLabel: '유지' },
  ],
  picks: [
    {
      id: 'pick-1',
      headline: '엔비디아 차세대 AI 칩 수주 확대',
      summaryLines: ['데이터센터 수요가 예상치를 웃돌았습니다.'],
      source: 'Reuters',
      localDateKst: session,
      weekdayKo: '목',
      symbols: ['NVDA'],
      tier: 'tier1',
      isPick: true,
    },
  ],
  items: [
    {
      id: 'pick-1',
      headline: '엔비디아 차세대 AI 칩 수주 확대',
      summaryLines: ['데이터센터 수요가 예상치를 웃돌았습니다.'],
      source: 'Reuters',
      localDateKst: session,
      weekdayKo: '목',
      symbols: ['NVDA'],
      tier: 'tier1',
      isPick: true,
    },
  ],
} as unknown as NewsArchiveSnapshot;

const sampleThemes: ThemesSnapshot = {
  usThemes: [
    { id: 'ai-semi', name: 'AI 반도체', ret5dMedian: 4.8, ret1mMedian: 11.2, count: 12, leaders: ['NVDA'] },
  ],
  krThemes: [],
  aiSupplyChainDashboard: {
    bigtechCapex: { summary: '빅테크 4사 연간 AI 설비투자 증가세 유지' },
  },
} as unknown as ThemesSnapshot;

const sampleStock: ScreenerStockRow = {
  symbol: 'NVDA',
  name: '엔비디아',
  market: 'US',
  sector: 'Technology',
  themes: ['semi'],
  price: 140.5,
  ret1d: 1.2,
  ret1w: 4.5,
  ret1m: 8.1,
  ret3m: 15.2,
  ret12m: 72.0,
  vs50: 6.4,
  vs200: 18.9,
  range52: 84,
  rsi: 58,
  mcap: 3.4e12,
  pe: 42.1,
  fpe: 31.0,
  opMargin: 62.0,
  revGrowth: 55.0,
  fcfMargin: 48.0,
  factorScores: { momentum: 82, trend: 80, lowvol: 45, value: 40, quality: 95, size: 100 },
  rankPercentile: 91,
  cautionFlags: [],
  asOf: session,
};

const sampleDossier: StockDossier = {
  schemaVersion: 'v2.0',
  symbol: 'NVDA',
  name: '엔비디아',
  market: 'US',
  asOf: session,
  profile: {
    sector: 'Technology',
    industry: 'Semiconductors',
    exchange: 'NASDAQ',
    summary: 'AI GPU 및 데이터센터 네트워킹 선도 기업',
    financialKind: 'operating',
  },
  valueChain: {
    layer: 'AI 가속기 칩',
    upstream: ['TSM', 'ASML'],
    downstream: ['MSFT', 'META'],
    peers: ['AMD', 'AVGO'],
  },
  catalysts: [],
  thesisAngles: {
    bull: ['데이터센터 AI 설비투자 확대 지속'],
    bear: ['하이퍼스케일러 자체 칩(ASIC) 대체 압력'],
    issues: [],
  },
  financials: {
    currency: 'USD',
    reportingBasis: 'US-GAAP',
    ttm: null,
    annual: [
      {
        periodEnd: IsoDaySchema.parse('2025-12-24'), periodType: 'FY', fiscalLabel: 'FY2025',
        revenue: 1, grossProfit: null, operatingIncome: null, netIncome: null, equity: null,
        totalAssets: null, operatingCashFlow: null, capex: null, longTermDebt: null, cash: null,
        shortTermInvestments: null, shares: null, rd: null, buybacks: null, dividends: null, sbc: null,
      },
      {
        periodEnd: session,
        periodType: 'FY',
        fiscalLabel: 'FY2026',
        revenue: 130_000_000_000,
        grossProfit: 98_000_000_000,
        operatingIncome: 80_600_000_000,
        netIncome: 71_500_000_000,
        equity: 75_000_000_000,
        totalAssets: 110_000_000_000,
        operatingCashFlow: 65_000_000_000,
        capex: 5_000_000_000,
        longTermDebt: 8_000_000_000,
        cash: 38_000_000_000,
        shortTermInvestments: 0,
        shares: 24_500_000_000,
        rd: 12_000_000_000,
        buybacks: 25_000_000_000,
        dividends: 1_000_000_000,
        sbc: 4_000_000_000,
      },
    ],
    quarterly: [],
    scaleVerified: true,
    anomalies: [],
  },
  reverseDcfInputs: {
    state: 'ready',
    fcf: 60_000_000_000,
    marketValue: 3_400_000_000_000,
    shares: 24_500_000_000,
    sharesBasis: 'screener-row',
    price: 140.5,
    priceDate: session,
    periodEnd: session,
    revenueCagr: 0.45,
  },
  dupont: {
    state: 'ready',
    periodEnd: session,
    basis: 'year-end',
    netMargin: 0.55,
    assetTurnover: 1.18,
    equityMultiplier: 1.46,
    roe: 0.95,
    driver: 'margin',
  },
  filings: [
    {
      form: '10-Q',
      filedAt: IsoDaySchema.parse('2026-12-20'),
      periodEnd: IsoDaySchema.parse('2026-10-31'),
      accession: '0001045810-26-000101',
      summary: '신규 10-Q 공시 발표',
    },
  ],
  recentBars: [],
  consensus: {
    asOf: session,
    fwdEps: 4.5,
    fwdHi: 5.1,
    fwdLo: 3.9,
    fwdPeriod: 'FY27',
    trailingEps: 3.2,
    impliedGrowthPct: 40.6,
    analystsCount: 48,
    up4w: 12,
    down4w: 1,
    history: [],
  },
};

const sampleTrades: TradeRecord[] = [
  {
    id: 'tr-1',
    symbol: 'NVDA',
    side: 'buy',
    qty: 1234,
    price: 98.76,
    fee: 1.5,
    currency: 'USD',
    date: IsoDaySchema.parse('2026-10-01'),
    time: null,
    seq: null,
    reason: 'trend',
    mood: 'plan',
    stop: null,
    target: null,
    note: '개인비공개메모-SECRET-99999',
  },
];

describe('ai-context-bridge', () => {
  it('holds inconsistent breadth levels from legacy cards', () => {
    const summary = (sma50Pct:number) => buildRichWorkspaceContext({
      prompt: '시장 폭', screen: '시장 폭', workspace: 'market', stocks: [], activeStock:null,
      brief:{...sampleBrief, marketBreadth:{...sampleBrief.marketBreadth!,
        indices:[{...sampleBrief.marketBreadth!.indices[0]!,sma50Pct}]}},
    }).contextSummary;
    expect(summary(62.5)).toContain('50일↑ 62.5%');
    expect(summary(35.8)).not.toContain('50일↑ 35.8%');
  });
  it('keeps Korean themes separate from US leadership', () => {
    const packet = buildRichWorkspaceContext({ prompt: '주도 테마', screen: '한국 테마', workspace: 'market',
      brief: sampleBrief, stocks: [], activeStock: null,
      themes: { ...sampleThemes, krThemes: [{ ...sampleThemes.usThemes[0]!, name: '국내 장비' }] } });
    expect(packet.contextSummary).toContain('[주도 한국 테마] 국내 장비');
    expect(packet.contextSummary).not.toContain('[주도 미국 테마]');
  });
  it('merges cross-screen facts (brief, temperature, breadth, 7d news, themes, stock, dossier)', () => {
    const packet = buildRichWorkspaceContext({
      nowMs: Date.parse('2026-12-24T22:00:00Z'),
      prompt: '엔비디아 AI 공급망과 시장 온도 정리해 줘',
      workspace: 'stock',
      brief: sampleBrief,
      newsArchive: sampleNewsArchive,
      themes: sampleThemes,
      stocks: [sampleStock],
      activeStock: sampleStock,
      activeDossier: sampleDossier,
      includePortfolioStructure: false,
      trades: sampleTrades,
    });

    expect(packet.connectedSources).toEqual(
      expect.arrayContaining([
        '브리핑 원장',
        '시장온도 ' + sampleBrief.marketTemperature!.markets.length + '지수',
        '시장 폭',
        '7일 뉴스 2건',
        '테마·AI공급망',
        'NVDA 지표',
        'NVDA 상세보고서',
      ]),
    );
    expect(packet.connectedSources).not.toContain('포트폴리오 구조(비중만)');
    expect(packet.contextSummary).toContain('S&P 500 68°(온기)');
    expect(packet.contextSummary).toContain('AI 반도체(5D +4.8%)');
    expect(packet.contextSummary).toContain('엔비디아 차세대 AI 칩 수주 확대');
    expect(packet.contextSummary).toContain('신규 10-Q 공시 발표');
    expect(packet.contextSummary).toContain('4주 EPS 추정치 상향 12건 / 하향 1건');
    expect(packet.allowedDates).toEqual(expect.arrayContaining(['2026-12-24', '2026-12-29', '2026-12-20']));
    expect(packet.allowedSymbols).toContain('NVDA');
    expect(packet.facts.some((f) => f.id === 'temp:spx')).toBe(true);
    expect(packet.facts.some((f) => f.id === 'dossier:NVDA:fcf')).toBe(true);
    expect(packet.facts.find((f) => f.id === 'dossier:NVDA:revCagr')?.observation)
      .toMatchObject({ asOf: session, value: 0.45, unit: 'pct' });
    expect(packet.facts.find((f) => f.id === 'dossier:NVDA:rev')?.observation)
      .toMatchObject({ asOf: session, value: 130_000_000_000 });
    // Portfolio must NOT leak when opt-in toggle is OFF
    expect(packet.contextSummary).not.toContain('포트폴리오');
    expect(packet.contextSummary).not.toContain('SECRET-99999');
  });

  it('opt-in portfolio structure shares ONLY % weights and never leaks trade amounts, share counts, cost basis, or notes', () => {
    const packet = buildRichWorkspaceContext({
      nowMs: Date.parse('2026-12-25T12:00:00Z'),
      prompt: '내 비중 구조 진단',
      workspace: 'portfolio',
      brief: sampleBrief,
      stocks: [sampleStock],
      activeStock: null,
      includePortfolioStructure: true,
      trades: sampleTrades,
    });

    expect(packet.connectedSources).toContain('포트폴리오 구조(비중만)');
    expect(packet.contextSummary).toContain('NVDA 100.0%');
    const stale = buildRichWorkspaceContext({ prompt: '비중', workspace: 'portfolio', brief: sampleBrief,
      stocks: [sampleStock], activeStock: null, includePortfolioStructure: true, trades: sampleTrades,
      nowMs: Date.parse('2026-12-30T18:53:00Z') });
    expect(stale.contextSummary).toContain('비중 산출 보류');
    expect(stale.contextSummary).not.toContain('NVDA 100.0%');
    const second = { ...sampleTrades[0]!, id: 'second', symbol: '005930.KS', currency: 'KRW' as const };
    for (const stocks of [[sampleStock], [sampleStock, { ...sampleStock, symbol: second.symbol, market: 'KR' as const }]]) {
      const partial = buildRichWorkspaceContext({ prompt: '비중', workspace: 'portfolio', brief: sampleBrief,
        stocks, activeStock: null, includePortfolioStructure: true, trades: [...sampleTrades, second] });
      expect(partial.contextSummary).toContain('비중 산출 보류');
      expect(partial.contextSummary).not.toContain('NVDA 100.0%');
    }
    expect(packet.contextSummary).toContain('50일선 상회 비율: 1/1');
    // Strict privacy assertions: no quantity, no buy price, no dollar value, no trade note
    expect(packet.contextSummary).not.toContain('1234');
    expect(packet.contextSummary).not.toContain('98.76');
    expect(packet.contextSummary).not.toContain('173377');
    expect(packet.contextSummary).not.toContain('SECRET-99999');
  });

  it('builds context-sensitive smart follow-up chips', () => {
    const stockChips = buildSmartFollowUpChips({
      workspace: 'stock',
      activeSymbol: 'NVDA',
      lastReplyText: '요약입니다.',
    });
    expect(stockChips).toHaveLength(3);
    expect(stockChips[0]).toContain('NVDA');

    const macroChips = buildSmartFollowUpChips({
      workspace: 'today',
      activeSymbol: null,
      lastReplyText: '연준 FOMC 물가 경로에 따라 금리 민감도가 커집니다.',
    });
    expect(macroChips[0]).toContain('표로 정리');

    const screenerChips = buildSmartFollowUpChips({
      workspace: 'screener',
      activeSymbol: null,
      lastReplyText: '일반 요약입니다.',
    });
    expect(screenerChips[0]).toContain('주의 표시');
  });

  it('merges injected active chart tool facts and summary into the AI verification ledger', () => {
    const packet = buildRichWorkspaceContext({
      prompt: '차트 도구 기준 해석해 줘',
      workspace: 'stock',
      brief: sampleBrief,
      stocks: [sampleStock],
      activeStock: sampleStock,
      extraFacts: [
        {
          id: 'chart:NVDA:asc-line',
          label: 'NVDA 상승 추세선',
          symbol: 'NVDA',
          observation: ok(132.4, { asOf: session, unit: 'usd', source: 'yahoo-chart-ondemand' }),
        },
      ],
      extraContext: '[차트 워크벤치 활성 상태]\n활성 도구: 상승선, 구름, 매물대',
    });

    expect(packet.connectedSources).toContain('차트 도구 수치');
    expect(packet.contextSummary).toContain('활성 도구: 상승선, 구름, 매물대');
    expect(packet.facts.some((f) => f.id === 'chart:NVDA:asc-line')).toBe(true);
  });
});
