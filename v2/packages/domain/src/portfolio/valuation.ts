import type { CashBalance, CurrencyCode, FxLeg, ScreenerStockRow, TradeRecord } from '@aio/contracts';
import { kstWallClock, latestCompletedSession } from '../calendar/sessions';
import { computeConcentration, computeHoldings, tradesThrough, realizeFifoTrades, resolveFxRate, type PriceQuoteInput } from './ledger';

type Mark = Pick<ScreenerStockRow, 'price' | 'asOf' | 'market' | 'sector' | 'ret1d'>;

/** Close-to-close price effect at constant FX and cash. Never reconstruct an intraday trade. */
export function valuePortfolio(
  trades: readonly TradeRecord[], cash: readonly CashBalance[], marks: ReadonlyMap<string, Mark>,
  fxLegs: readonly FxLeg[], baseCurrency: CurrencyCode, asOfMs: number,
) {
  const sessions = { US: latestCompletedSession('US', asOfMs), KR: latestCompletedSession('KR', asOfMs) };
  const today = kstWallClock(asOfMs).date;
  const observed = tradesThrough(trades, today);
  const fifo = realizeFifoTrades(observed);
  const prices: Record<string, PriceQuoteInput> = Object.create(null);
  const sectors: Record<string, string | null> = Object.create(null);
  const missing = new Set<string>();
  if (observed.length !== trades.length) missing.add('미래 거래 제외');
  for (const { symbol } of fifo.open) {
    const row = marks.get(symbol);
    if (!row || !row.price || row.price < 0 || !Number.isFinite(row.price)) {
      missing.add(symbol + ' 가격 없음');
      continue;
    }
    if (!sessions[row.market]?.eodConfirmed || sessions[row.market]?.date !== row.asOf) {
      missing.add(symbol + ' 종가 확인 필요 (' + row.asOf + ')');
      continue;
    }
    prices[symbol] = { price: row.price, currency: row.market === 'KR' ? 'KRW' : 'USD', asOf: row.asOf };
    sectors[symbol] = row.sector;
  }
  const holdings = computeHoldings(fifo.open, prices);
  const concentration = computeConcentration(holdings, { baseCurrency, fxLegs, asOfMs, sectors });
  const rate = (currency: CurrencyCode) => resolveFxRate(fxLegs, currency, baseCurrency, asOfMs);
  const unmatched = fifo.sells.some(s => s.status !== 'full');
  if (unmatched) missing.add('매도 원가 확인 필요');
  let cashBase: number | null = 0;
  const currencies = new Set<CurrencyCode>();
  for (const item of cash) {
    if (currencies.has(item.currency) || (item.asOf && item.asOf > today)) {
      missing.add(item.currency + ' 현금 기준일 또는 중복 확인 필요');
      cashBase = null;
      continue;
    }
    currencies.add(item.currency);
    if (!item.amount) continue;
    const fx = rate(item.currency);
    if (!fx.ok) {
      missing.add(item.currency + ' 현금 환율 없음');
      cashBase = null;
    } else if (cashBase !== null) cashBase += item.amount * fx.rate;
  }

  let unrealized = 0;
  let daily = 0;
  const effects = [];
  const days = new Set<string>();
  for (const pos of holdings) {
    const fx = rate(pos.currency);
    if (!fx.ok) missing.add(pos.symbol + ' 환율 없음');
    if (pos.marketValue === null && prices[pos.symbol]) missing.add(pos.symbol + ' 거래 통화 불일치');
    if (!fx.ok || pos.marketValue === null || pos.unrealizedPnl === null || !pos.asOf) continue;
    unrealized += pos.unrealizedPnl * fx.rate;
    days.add(pos.asOf);
    const ret = marks.get(pos.symbol)?.ret1d;
    if (ret == null || !Number.isFinite(ret) || ret <= -100) continue;
    const value = pos.marketValue * fx.rate;
    const diff = value - value / (1 + ret / 100);
    daily += diff;
    effects.push({ symbol: pos.symbol, diff, ret });
  }
  const valued = !unmatched && (holdings.length === 0 || concentration.status === 'ok');
  const totalEquity = valued && cashBase !== null ? concentration.totalValue + cashBase : null;
  const close = holdings[0]?.asOf;
  const hasFlow = !close || observed.some(t => t.date >= close) ||
    cash.some(c => c.amount !== 0 && (!c.asOf || c.asOf >= close));
  const opening = totalEquity === null ? 0 : totalEquity - daily;
  const comparable = !hasFlow && days.size === 1 && effects.length === holdings.length && opening > 0;
  const dailyContrib = comparable ? effects.map(({ symbol, diff, ret }) => ({
    id: symbol, label: symbol, value: 100 * diff / opening,
    subLabel: '1D ' + (ret > 0 ? '+' : '') + ret.toFixed(2) + '%',
  })).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)) : [];

  let realized: number | null = unmatched ? null : 0;
  for (const [curr, amount] of Object.entries(fifo.realizedPnlByCurrency)) {
    if (!amount) continue;
    const fx = rate(curr as CurrencyCode);
    if (!fx.ok) {
      missing.add(curr + ' 실현손익 환율 없음');
      realized = null;
    } else if (realized !== null) realized += amount * fx.rate;
  }
  return {
    fifo, holdings, concentration, asOfMs, cashBase, totalEquity,
    showConcentration: totalEquity !== null && concentration.status === 'ok',
    cashWeightPct: cashBase !== null && totalEquity !== null && totalEquity > 0 ? 100 * cashBase / totalEquity : null,
    totalUnrealizedBase: valued ? unrealized : null, totalRealizedBase: realized,
    dailyDeltaBase: comparable ? daily : null, dailyDeltaPct: comparable ? 100 * daily / opening : null,
    dailyContrib, missing: [...missing],
  };
}
