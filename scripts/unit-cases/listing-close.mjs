// Round 8: the completed close a listing shows without a current quote (src/domain/market/session/listing-close.js) reads
// every loaded record that holds one — daily bars, the screener row's valuation close, the market history's ETF closes, a
// KRX close already held as a quote — newest first, never a current price.
export default async function run({ load, fail }) {
  const { listingCompletedClose, historyCloseFieldOf } = await load('src/domain/market/session/listing-close.js');
  const history = ['2026-11-26', '2026-11-27', '2026-11-28'].map((date, i) => ({ date, soxx: 300 + i, fieldMeta: { soxx: { sessionDate: date } } }));
  const row = { sym: 'NVDA', valuationPrice: 152.55, factorSessionDate: '2026-11-30', currency: 'USD' };
  const cases = {
    screener: [JSON.stringify(listingCompletedClose({ symbol: 'NVDA', row })), '{"value":152.55,"date":"2026-11-30","currency":"USD","source":"screener"}'],
    barsNewer: [listingCompletedClose({ symbol: 'NVDA', row, bars: [{ close: 150, date: '2026-12-01' }] })?.source, 'bars'],
    historyEtf: [historyCloseFieldOf('soxx'), 'soxx'],
    etfNoRow: [listingCompletedClose({ symbol: 'SOXX', history })?.source, 'history'],
    krQuoteClose: [listingCompletedClose({ symbol: '005930.KS', quote: { price: 61000, source: 'fallback:naver-sise', ts: Date.parse('2026-12-02T01:00:00Z') } })?.date, '2026-12-01'],
    krLiveIsNotClose: [listingCompletedClose({ symbol: '005930.KS', quote: { price: 61000, source: 'live:yahoo' } }), null],
    nothing: [listingCompletedClose({ symbol: 'TSM' }), null]
  };
  const broken = Object.entries(cases).filter(([, [got, want]]) => got !== want);
  if (broken.length) fail(`round 8 listing close fallback broke ${JSON.stringify(broken)}`);
}
