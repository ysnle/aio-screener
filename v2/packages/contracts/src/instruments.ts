export interface Tier0Instrument {
  readonly instrumentId: string;
  readonly metricId: string;
  readonly unit: string;
  readonly valueKind: 'index' | 'rate' | 'fx' | 'price';
}

export const TIER_0_INSTRUMENTS: readonly Tier0Instrument[] = Object.freeze([
  { instrumentId: '^GSPC', metricId: 'market.index.spx', unit: 'index', valueKind: 'index' },
  { instrumentId: '^IXIC', metricId: 'market.index.nasdaq', unit: 'index', valueKind: 'index' },
  { instrumentId: '^DJI', metricId: 'market.index.dow', unit: 'index', valueKind: 'index' },
  { instrumentId: '^RUT', metricId: 'market.index.russell2000', unit: 'index', valueKind: 'index' },
  { instrumentId: '^VIX', metricId: 'market.volatility.vix', unit: 'index', valueKind: 'index' },
  { instrumentId: '^VIX3M', metricId: 'market.volatility.vix3m', unit: 'index', valueKind: 'index' },
  { instrumentId: '^KS11', metricId: 'market.index.kospi', unit: 'index', valueKind: 'index' },
  { instrumentId: '^KQ11', metricId: 'market.index.kosdaq', unit: 'index', valueKind: 'index' },
  { instrumentId: 'KRW=X', metricId: 'market.fx.usdkrw', unit: 'KRW/USD', valueKind: 'fx' },
  { instrumentId: '^TNX', metricId: 'market.rates.us10y', unit: 'percent', valueKind: 'rate' },
  { instrumentId: '^IRX', metricId: 'market.rates.us13w', unit: 'percent', valueKind: 'rate' },
  { instrumentId: 'DX-Y.NYB', metricId: 'market.fx.dxy', unit: 'index', valueKind: 'index' },
  { instrumentId: 'CL=F', metricId: 'market.commodity.wti', unit: 'USD/barrel', valueKind: 'price' },
  { instrumentId: 'GC=F', metricId: 'market.commodity.gold', unit: 'USD/oz', valueKind: 'price' },
  { instrumentId: 'BTC-USD', metricId: 'market.crypto.btc', unit: 'USD', valueKind: 'price' },
  { instrumentId: 'ETH-USD', metricId: 'market.crypto.eth', unit: 'USD', valueKind: 'price' },
]);
