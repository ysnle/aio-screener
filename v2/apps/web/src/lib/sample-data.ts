import type { CashBalance, FxLeg, ThesisNote, TradeRecord, Watchlist } from '@aio/contracts';

/** Isolated sample portfolio used ONLY in Example Preview Mode (never mixed with user vault). */
export const EXAMPLE_TRADES: readonly TradeRecord[] = [
  {
    id: 'ex-1',
    date: '2026-08-14' as TradeRecord['date'],
    time: '10:15',
    seq: 1,
    symbol: 'NVDA',
    side: 'buy',
    qty: 25,
    price: 118.4,
    fee: 1.5,
    currency: 'USD',
    reason: 'earnings',
    mood: 'plan',
    stop: null,
    target: null,
    note: '데이터센터 매출 가이던스 확인 후 분할 진입(예시)',
  },
  {
    id: 'ex-2',
    date: '2026-09-09' as TradeRecord['date'],
    time: '11:02',
    seq: 1,
    symbol: 'MSFT',
    side: 'buy',
    qty: 12,
    price: 412.0,
    fee: 1.5,
    currency: 'USD',
    reason: 'value',
    mood: 'plan',
    stop: null,
    target: null,
    note: '클라우드 마진 방어력 확인(예시)',
  },
  {
    id: 'ex-3',
    date: '2026-10-21' as TradeRecord['date'],
    time: '14:20',
    seq: 1,
    symbol: 'AVGO',
    side: 'buy',
    qty: 14,
    price: 174.5,
    fee: 1.5,
    currency: 'USD',
    reason: 'theme',
    mood: 'plan',
    stop: null,
    target: null,
    note: '맞춤형 ASIC 수요 확장(예시)',
  },
  {
    id: 'ex-4',
    date: '2026-11-05' as TradeRecord['date'],
    time: '13:45',
    seq: 1,
    symbol: 'NVDA',
    side: 'sell',
    qty: 5,
    price: 142.2,
    fee: 1.0,
    currency: 'USD',
    reason: 'rebalance',
    mood: 'plan',
    stop: null,
    target: null,
    note: '비중 상한 점검 후 일부 리밸런싱(예시)',
  },
];

export const EXAMPLE_CASH: readonly CashBalance[] = [
  { currency: 'USD', amount: 4800, asOf: '2026-12-18' as CashBalance['asOf'] },
];

export const EXAMPLE_FX_LEGS: readonly FxLeg[] = [
  {
    from: 'USD',
    to: 'KRW',
    rate: 1445,
    observedAt: new Date(Date.now() - 3_600_000).toISOString() as FxLeg['observedAt'],
    source: 'example-reference',
  },
];

export const EXAMPLE_WATCHLISTS: readonly Watchlist[] = [
  {
    id: 'ex-watch',
    name: '예시 관심 종목',
    symbols: ['NVDA', 'AAPL', 'MSFT', 'AVGO', 'TSM'],
    createdAt: '2026-11-01T00:00:00Z' as Watchlist['createdAt'],
    updatedAt: '2026-12-18T00:00:00Z' as Watchlist['updatedAt'],
  },
];

export const EXAMPLE_THESIS_NOTES: readonly ThesisNote[] = [
  {
    id: 'ex-thesis-1',
    symbol: 'NVDA',
    createdAt: '2026-11-10T00:00:00Z' as ThesisNote['createdAt'],
    updatedAt: '2026-11-10T00:00:00Z' as ThesisNote['updatedAt'],
    snapshotId: 'example',
    capturedMetrics: {
      price: 138.2,
      opMargin: 62.1,
      fpe: 34.5,
      vs50: 8.4,
    },
    hypothesis: '블랙웰 양산 램프업이 총이익률 70%대 초반을 방어하며 데이터센터 매출 성장을 이어간다.',
    falsificationCriteria: '분기 총이익률이 68% 미만으로 하락하거나 하이퍼스케일러 CapEx 가이던스가 전년 대비 축소될 때.',
    nextCheckDate: '2027-02-26' as ThesisNote['nextCheckDate'],
    status: 'active',
  },
];
