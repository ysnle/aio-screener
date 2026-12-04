// The session's 5-minute path (src/domain/market/story/session-path.js): one case per fixed word, the close words, a
// narrow day that says no close word, a 13:00 ET half day (11/27) and an open session that is never read.
export default async function run({ load, fail }) {
  const { sessionPathOf, sessionPathReadOf, SESSION_PATH_WORDS } = await load('src/domain/market/story/session-path.js');
  const DEC1 = Date.UTC(2026, 11, 1, 14, 30) / 1000; // 9:30 ET
  const NOV27 = Date.UTC(2026, 10, 27, 14, 30) / 1000;
  // [minutes after 9:30, open, high, low, close]
  const barsOf = (start, rows) => rows.map(([m, o, h, l, c]) => ({ t: start + m * 60, o, h, l, c }));
  const words = (path) => [SESSION_PATH_WORDS.shape[path?.shape], SESSION_PATH_WORDS.close[path?.closeWord]].filter(Boolean).join(', ');
  const cases = [
    ['갭 하락 뒤 회복, 장중 고점 부근 마감', [[0, 99.5, 99.6, 99.2, 99.4], [120, 99.4, 100.2, 99.3, 100.1], [385, 100.6, 100.9, 100.5, 100.8]]],
    ['갭 상승 뒤 밀림, 장중 저점 부근 마감', [[0, 100.6, 100.8, 100.5, 100.7], [120, 100.4, 100.5, 99.9, 100.0], [385, 99.7, 99.8, 99.5, 99.6]]],
    ['장 초반 고점 뒤 밀림', [[0, 100.1, 100.4, 100.0, 100.3], [30, 100.6, 101.0, 100.5, 100.8], [330, 100.2, 100.3, 99.9, 100.0], [385, 100.2, 100.35, 100.1, 100.3]]],
    ['장 초반 저점 뒤 회복, 장중 고점 부근 마감', [[0, 100.0, 100.1, 99.6, 99.7], [15, 99.6, 99.7, 99.3, 99.5], [200, 100.0, 100.3, 99.9, 100.2], [380, 100.6, 100.8, 100.5, 100.7]]],
    ['범위 좁음', [[0, 100.0, 100.2, 99.9, 100.1], [200, 100.1, 100.3, 100.0, 100.2], [385, 100.2, 100.25, 100.1, 100.2]]]
  ];
  for (const [want, rows] of cases) {
    const path = sessionPathOf({ bars: barsOf(DEC1, rows), previousClose: 100, close: rows.at(-1)[4] });
    if (words(path) !== want) fail(`session path: "${want}" (got "${words(path)}", ${JSON.stringify(path)})`);
  }
  if (sessionPathOf({ bars: [], previousClose: 100 }) !== null || sessionPathOf({ bars: barsOf(DEC1, cases[0][1]), previousClose: null }) !== null) fail('session path: no bars or no previous close, no read');
  // 11/27 closed at 13:00 ET: the last bar is 12:55 ET, the high came at 12:50 ET = 02:50 KST on 11/28; the date is 11/27.
  const half = barsOf(NOV27, [[0, 100.0, 100.1, 99.5, 99.6], [10, 99.6, 99.7, 99.4, 99.5], [120, 99.9, 100.2, 99.8, 100.1], [200, 100.5, 100.9, 100.4, 100.8], [205, 100.8, 100.85, 100.7, 100.8]]);
  const specs = [{ sym: 'SPY', label: 'S&P 500' }, { sym: 'QQQ', label: '나스닥 100' }];
  const read = sessionPathReadOf([{ bars: half, previousClose: 100, last: 100.8, open: false }, { bars: half, previousClose: 100, last: 100.8, open: false }], specs);
  if (read?.asOf !== '2026-11-27' || read.label !== '장중 흐름'
    || read.said.text !== '11/27 나스닥 100(QQQ) 장 초반 저점 뒤 회복, 장중 고점 부근 마감: 전일 종가 대비 시가 0.0%, 저점 -0.6%(23:40), 고점 +0.9%(02:50, 한국 시각), 종가는 하루 범위의 93% 위치. S&P 500(SPY) 같은 흐름.')
    fail(`session path: the 13:00 ET half day reads on its own bars (${read?.said?.text})`);
  if (!read.said.claims.some((c) => c.measure === 'sessionGap') || !read.said.claims.some((c) => c.measure === 'sessionRangePosition')) fail('session path: the figures are claims');
  if (sessionPathReadOf([{ bars: half, previousClose: 100, last: 100.8, open: true }], specs) !== null) fail('session path: an open session is not read');
}
