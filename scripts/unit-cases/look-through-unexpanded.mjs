// A fund the look-through cannot expand (no member file) is named on the card instead of being read as zero overlap.
export default async function run({ load, fail }) {
  const { lookThrough, lookThroughSentence } = await load('src/domain/portfolio/look-through.js');
  const sp500 = { rows: [{ sym: 'NVDA', weight: 7, sector: 'Technology' }, { sym: 'AAPL', weight: 6, sector: 'Technology' }], totalWeight: 13 };
  const rows = [{ symbol: 'SPY', value: 100, sector: 'ETF' }, { symbol: 'QQQ', value: 100, sector: 'ETF' }, { symbol: 'TLT', value: 50, sector: 'ETF' }, { symbol: 'NVDA', value: 50, sector: 'Technology' }];
  const look = lookThrough({ rows, sp500, isBond: (symbol) => symbol === 'TLT' });
  if (JSON.stringify(look.unexpanded) !== JSON.stringify(['QQQ'])) fail(`v60.71 a stock fund without a member file is listed as unexpanded (trackers and bond funds are not): ${JSON.stringify(look.unexpanded)}`);
  if (!/QQQ는 구성 종목 자료가 없어 한 줄로 셌고/.test(lookThroughSentence(look))) fail(`v60.71 the card sentence names the unexpanded fund: ${lookThroughSentence(look)}`);
  const plain = lookThrough({ rows: rows.filter((row) => row.symbol !== 'QQQ'), sp500, isBond: (symbol) => symbol === 'TLT' });
  if (plain.unexpanded.length || /한 줄로 셌고/.test(lookThroughSentence(plain))) fail('v60.71 nothing is said when every stock fund was expanded');
}
