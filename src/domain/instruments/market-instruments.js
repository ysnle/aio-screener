// The market instruments a question may name that are not listed companies or funds: indexes, rates, currencies,
// commodities and coins. One table gives each its chart symbol, the name an answer uses, its kind, the unit its level is
// quoted in and the words a reader types for it. The question nicknames (nicknames.js), the chat tools' symbol
// resolver (src/ai/tools/symbol.js) and the price formatting of the chat's bar readers all read this table, so an
// instrument a question can name is one a tool can read.
export const INSTRUMENT_KINDS = Object.freeze({ index: '지수', volatility: '변동성 지수', rate: '금리', fx: '환율', commodity: '원자재', crypto: '코인' });

// `field` is the instrument's column in the app's close history (history.json), the close the screens show; null when
// the history does not record it. The chat's bar readers settle their closes to it (src/data/settled-daily-bars.js).
const row = (symbol, label, kind, unit, field, names) => Object.freeze({ symbol, label, kind, unit, field, names: Object.freeze(names) });
export const MARKET_INSTRUMENTS = Object.freeze([
  row('^GSPC', 'S&P 500', 'index', 'pt', 'spx', ['s&p', 's&p500', 's&p 500', '에스앤피', 'spx']),
  row('^IXIC', '나스닥 종합', 'index', 'pt', 'nasdaq', ['나스닥', 'nasdaq', '나스닥종합']),
  row('^NDX', '나스닥 100', 'index', 'pt', 'ndx', ['나스닥100', '나스닥 100', 'ndx']),
  row('^DJI', '다우', 'index', 'pt', 'dow', ['다우', '다우존스']),
  row('^RUT', '러셀 2000', 'index', 'pt', 'rut', ['러셀', '러셀2000']),
  row('^SOX', '필라델피아 반도체 지수', 'index', 'pt', 'sox', ['필라델피아반도체', '반도체지수', 'sox']),
  row('^KS11', '코스피', 'index', 'pt', 'kospi', ['코스피', 'kospi']),
  row('^KQ11', '코스닥', 'index', 'pt', 'kosdaq', ['코스닥', 'kosdaq']),
  row('^N225', '닛케이 225', 'index', 'pt', null, ['닛케이', '니케이', 'nikkei']),
  row('^VIX', 'VIX', 'volatility', 'pt', 'vix', ['vix', '빅스', '변동성지수']),
  row('^TNX', '미국 10년물 국채 금리', 'rate', '%', 'tnx', ['미국10년물', '10년물', '미10년물']),
  row('DX-Y.NYB', '달러 인덱스', 'fx', 'pt', 'dxy', ['달러인덱스', '달러지수', 'dxy']),
  row('KRW=X', '원/달러 환율', 'fx', '원', 'usdkrw', ['원화', '원달러', '달러원', '원달러환율']),
  row('JPY=X', '엔/달러 환율', 'fx', '엔', 'usdjpy', ['엔화', 'jpy', '엔달러', '달러엔']),
  row('CNY=X', '위안/달러 환율', 'fx', '위안', 'usdcny', ['위안', '위안화']),
  row('GC=F', '금 선물', 'commodity', 'USD', 'gold', ['금', 'gold', '금값']),
  row('SI=F', '은 선물', 'commodity', 'USD', 'silver', ['은', 'silver', '은값']),
  row('CL=F', 'WTI 원유 선물', 'commodity', 'USD', 'wti', ['유가', 'wti', '원유', '국제유가']),
  row('BZ=F', '브렌트유 선물', 'commodity', 'USD', 'brent', ['브렌트', '브렌트유', 'brent']),
  row('NG=F', '천연가스 선물', 'commodity', 'USD', null, ['천연가스', '가스값']),
  row('HG=F', '구리 선물', 'commodity', 'USD', null, ['구리', 'copper']),
  row('BTC-USD', '비트코인', 'crypto', 'USD', 'btc', ['비트코인', '코인', 'btc']),
  row('ETH-USD', '이더리움', 'crypto', 'USD', 'eth', ['이더리움', 'eth'])
]);

// Instruments the app quotes and charts but a question does not name (no words, no chat tool reading): the volatility
// curve's other points and the Treasury curve's other rates. Their kind and unit live here, so a status line, a chart
// subject and a price never fall back to the provider's currency ('$' on a rate or an index).
const quoted = (symbol, kind, unit) => Object.freeze({ symbol, kind, unit });
export const QUOTED_INSTRUMENTS = Object.freeze([
  quoted('^VIX9D', 'volatility', 'pt'), quoted('^VIX3M', 'volatility', 'pt'), quoted('^VIX6M', 'volatility', 'pt'),
  quoted('^SKEW', 'index', 'pt'), quoted('^MOVE', 'volatility', 'pt'),
  quoted('^IRX', 'rate', '%'), quoted('^FVX', 'rate', '%'), quoted('^TYX', 'rate', '%')
]);

const bySymbol = new Map(MARKET_INSTRUMENTS.map((item) => [item.symbol, item]));
const quotedBySymbol = new Map(QUOTED_INSTRUMENTS.map((item) => [item.symbol, item]));
// A company or fund ticker: letters, digits and the listing marks a provider uses (BRK-B, 005930.KS, 7203.T).
const LISTING_TICKER = /^[A-Z0-9][A-Z0-9.\-]{0,19}$/;

/**
 * The kind of a symbol by the tables alone: a market instrument's own kind ('index', 'volatility', 'rate', 'fx',
 * 'commodity', 'crypto'; a pair, future or coin outside the tables by its provider mark), 'listing' for a company or
 * fund ticker, or null for a symbol nothing here knows ('^ZZZ', 'A B'). Whether a listing is a fund that tracks an index is the chart subject's question
 * (src/domain/technical/chart-subject.js).
 */
export function instrumentKindOf(symbol) {
  const sym = String(symbol || '').normalize('NFKC').trim().toUpperCase();
  if (!sym) return null;
  const row = bySymbol.get(sym) || quotedBySymbol.get(sym);
  if (row) return row.kind;
  // The provider's own marks for a pair, a future and a coin outside the tables.
  if (/^[A-Z]{3,6}=X$/.test(sym)) return 'fx';
  if (/^[A-Z0-9]{1,4}=F$/.test(sym)) return 'commodity';
  if (/^[A-Z0-9]{2,10}-USD$/.test(sym)) return 'crypto';
  return LISTING_TICKER.test(sym) ? 'listing' : null;
}

/** A symbol the chart can be asked to draw: an instrument of either table or a listing-shaped ticker. */
export const isChartSymbol = (symbol) => instrumentKindOf(symbol) != null;
const byName = new Map(MARKET_INSTRUMENTS.flatMap((item) => item.names.map((name) => [name, item])));

/** The instrument a chart symbol ('^GSPC') or a whole typed word ('코스피', '유가') names, or null. Never a substring. */
export function marketInstrument(word) {
  if (!word || typeof word !== 'string') return null;
  const text = word.normalize('NFKC').trim();
  return bySymbol.get(text.toUpperCase()) || byName.get(text.toLowerCase()) || byName.get(text.toLowerCase().replace(/\s+/g, '')) || null;
}

/** The unit a symbol's level is written in: the instrument's own, won for a KRX listing, else the chart's currency. */
export function priceUnitOf(symbol, chartCurrency = null) {
  const sym = String(symbol || '').toUpperCase();
  const instrument = bySymbol.get(sym) || quotedBySymbol.get(sym);
  if (instrument) return instrument.unit;
  if (/\.K[SQ]$/i.test(sym)) return 'KRW';
  // A '^' symbol is an index or a rate and a '=X' symbol a currency pair: neither is priced in the chart's currency.
  // An index outside the tables is read in points; an unknown pair has no unit to state.
  if (sym.startsWith('^')) return 'pt';
  if (/=X$/.test(sym)) return null;
  return chartCurrency || null;
}
