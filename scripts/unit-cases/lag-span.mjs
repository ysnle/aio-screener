// Lagged-series windows: src/domain/market/session/lag-span.js owns the one name a change on a FRED daily series may carry.
// "N거래일" is N observations of the series ending at its last one; a window cut at a story's dates is "이야기 구간". The
// 11/19 → 11/20 jump (+24bp) flipped the sign between the two, so each face prints its own from → to dates.
export default async function run({ load, fail }) {
  const { lagWindow, lagWindowLabel } = await load('src/domain/market/session/lag-span.js');
  const { hyObservation, hyWindowName, commonDateSplit } = await load('src/domain/market/credit/credit-read.js');
  // public-data/macro-history.json hyOas, 11/17 → 11/27 (11/26 is a market holiday and is not a session).
  const macroHistory = { schemaVersion: 'macro-history.v1', series: {
    hyOas: { observations: [['2026-11-17', 3.43], ['2026-11-18', 3.47], ['2026-11-19', 3.52], ['2026-11-20', 3.76], ['2026-11-23', 3.63],
      ['2026-11-24', 3.72], ['2026-11-25', 3.77], ['2026-11-26', 3.77], ['2026-11-27', 3.68]] },
    realYield10: { observations: [['2026-11-18', 2.88], ['2026-11-19', 2.88], ['2026-11-20', 2.77], ['2026-11-23', 2.79], ['2026-11-24', 2.79], ['2026-11-25', 2.73], ['2026-11-27', 2.79]] },
    breakeven10: { observations: [['2026-11-18', 2.19], ['2026-11-19', 2.16], ['2026-11-20', 2.15], ['2026-11-23', 2.13], ['2026-11-24', 2.12], ['2026-11-25', 2.12], ['2026-11-27', 2.15], ['2026-11-30', 2.15]] }
  } };
  const five = lagWindow(macroHistory, 'hyOas', { sessions: 5 });
  if (five?.fromDate !== '2026-11-19' || five.toDate !== '2026-11-27' || Math.round(five.bp) !== 16 || five.kind !== 'observations'
    || five.label !== '5거래일(11/19 → 11/27)') fail(`lag window: five observations end at the series' last one, 11/19 → 11/27 +16bp (${JSON.stringify(five)})`);
  const story = lagWindow(macroHistory, 'hyOas', { from: '2026-11-20', to: '2026-11-30' });
  if (story?.fromDate !== '2026-11-20' || story.toDate !== '2026-11-27' || Math.round(story.bp) !== -8 || story.kind !== 'story-span'
    || story.label !== '이야기 구간(11/20 → 11/27)') fail(`lag window: the story span is 11/20 → 11/27 -8bp under its own name (${JSON.stringify(story)})`);
  if (five.label === story.label) fail('lag window: two windows with opposite signs never share one name');
  if (lagWindowLabel(null) !== '' || lagWindow(macroHistory, 'missing', { sessions: 5 }) !== null) fail('lag window: no series, no window and no name');
  // The credit observation every reader takes carries the same windows; the face name is read from it.
  const obs = hyObservation({ macroHistory, through: '2026-11-27' });
  if (obs && hyWindowName(obs, 5) !== '5거래일(11/19 → 11/27)') fail(`lag window: hyObservation names its five-observation change (${hyWindowName(obs, 5)})`);
  if (hyWindowName(null, 20) !== '20거래일') fail('lag window: an undated change keeps the bare name');
  // Real yield / breakeven on their common dates (11/30 has no real yield): 11/19 → 11/27.
  const split = commonDateSplit(macroHistory);
  if (split?.label !== '5거래일(11/19 → 11/27)' || Math.round(split.real5 * 100) !== -9) fail(`lag window: the real/breakeven split names its common-date window (${JSON.stringify(split)})`);
  const real = lagWindow(macroHistory, 'realYield10', { sessions: 5, scale: 1 });
  if (real?.label !== '5거래일(11/19 → 11/27)' || Math.round(real.bp * 100) !== -9) fail(`lag window: the real-yield card reads the same window (${JSON.stringify(real)})`);
}
