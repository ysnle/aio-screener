// v60.85 (owner 2026-12-03, 12/3 13:52Z 뉴스 › 주요): three yield wraps, a Wall Street wrap and "RBC Earnings Miss as Capital
// Markets Fall Short" held the five 중요 뉴스 while Salesforce's -10% on its forecast and four outlets' bitcoin crash sat in
// the later list. Under subject-session-v4 (scripts/lib/news-selection.mjs) a company event with its stated stock reaction
// and a ledger-unusual asset move reported by two publishers outrank a market wrap; a bank's "capital markets" is no wrap.
export default async function run({ load, fail }) {
  const ns = await load('scripts/lib/news-selection.mjs');
  const cycleEnd = Date.parse('2026-12-02T23:00:00Z');
  const item = (title, source, tier, ts, topic = 'macro') => ({ title, source, _sourceRaw: '', ts: Date.parse(ts), topic, country: 'us', feedTier: tier, scoringNowMs: cycleEnd });
  const score = (row) => Object.assign(row, ns.scoreServerNewsItem(row));
  const wrap = score(item('Treasury, Eurozone Bond Yields Rise on Equity Gains, Interest-Rate Hike Prospects', 'Wall Street Journal', 1, '2026-12-02T15:51:00Z'));
  const crm = score(item('Salesforce stock sinks 10% on weak earnings and revenue forecast', 'CNBC', 1, '2026-12-02T21:03:40Z', 'earnings'));
  const rbc = score(item('RBC Earnings Miss as Capital Markets Fall Short After Strong Run', 'Bloomberg', 1, '2026-12-02T21:24:12Z', 'earnings'));
  if (!(crm.score > wrap.score) || !/reaction-guidance\+/.test(crm.selectionReason)) fail(`v4: a company event with its stock's stated reaction outranks a wrap (${crm.score} vs ${wrap.score}: ${crm.selectionReason})`);
  if (/market-scope/.test(rbc.selectionReason) || !(rbc.score < crm.score)) fail(`v4: "Capital Markets Fall Short" is a bank's division, not the market (${rbc.score}: ${rbc.selectionReason})`);
  // A view of a stock and a market's own move are no company reaction; a reaction under the floor is no lift.
  for (const [title, expect] of [['Salesforce stock sinks 10% on weak earnings and revenue forecast', -10], ['Cerebras Stock Jumps 25%. A Shock Nvidia Deal Turns Threat into Ally.', 25], ["Macy's shares drop as much as 15% as guidance underwhelms", -15], ['세일즈포스 주가 9.4% 급락', -9.4], ['Stocks fall 2% as yields climb', null]]) {
    if ((ns.statedStockReaction(title)?.pct ?? null) !== expect) fail(`v4 statedStockReaction(${title}) → ${JSON.stringify(ns.statedStockReaction(title))}`);
  }
  const small = score(item('Snowflake shares rise 3% after it lifts annual product revenue forecast', 'Reuters', 1, '2026-12-02T21:10:00Z', 'earnings'));
  if (/reaction-/.test(small.selectionReason)) fail(`v4: a 3% reaction is under REACTION_MIN_PCT (${small.selectionReason})`);

  // The ledger's unusual move (12/3 live bitcoin −11.7%), reported by two publishers, lifts each report; one publisher or a
  // move inside its usual range does not.
  const day = { facts: [{ kind: 'price', asset: 'btc', date: '2026-12-03', change: -11.67, z: -5.9, unusual: true }, { kind: 'price', asset: 'gold', date: '2026-12-02', change: 1.4, z: 0.9, unusual: false }, { kind: 'price', asset: 'kospi', change: 5, unusual: true }] };
  const moves = ns.newsAssetMovesOf(day);
  if (moves.length !== 1 || moves[0].cls !== 'crypto' || moves[0].way !== -1) fail(`v4 newsAssetMovesOf: unusual non-index moves only (${JSON.stringify(moves)})`);
  const at = '2026-12-03T11:30:00Z';
  const live = (title, source) => Object.assign(score({ ...item(title, source, 2, at, 'crypto'), scoringNowMs: Date.parse('2026-12-03T13:50:00Z') }), {});
  const pool = [live('Bitcoin Crashes Below $54K To Two-Year Low, $1.8B In Crypto Liquidations Hit Traders', 'Yahoo Finance'), live('Bitcoin Crash: Ethereum, XRP, MSTR Stock Slump After Big Tech AI Warning', "Barron's"), live('Bitcoin rebounds above $55,000', 'Reuters')];
  const before = pool.map((row) => row.score);
  ns.liftReportedAssetMoves(pool, moves);
  if (!(pool[0].score > before[0] && pool[1].score > before[1]) || pool[2].score !== before[2]) fail(`v4: two publishers' reports of the unusual fall are lifted, a rise is not (${before} → ${pool.map((row) => row.score)})`);
  if (!(pool[0].score > wrap.score)) fail(`v4: the lifted crash report outranks the yield wrap (${pool[0].score} vs ${wrap.score})`);
  // The wrap that names the move holds market-scope already: counted once.
  if (!/asset-move-crypto\+4/.test(pool[1].selectionReason)) fail(`v4: a wrap naming the move gets the difference only (${pool[1].selectionReason})`);
  const lone = [live('Bitcoin Crashes Below $54K To Two-Year Low', 'Yahoo Finance'), live('Bitcoin crash deepens as liquidations mount', 'Yahoo Finance')];
  const loneBefore = lone.map((row) => row.score);
  ns.liftReportedAssetMoves(lone, moves);
  if (lone.some((row, i) => row.score !== loneBefore[i])) fail('v4: one publisher is not two sources');
  if (ns.NEWS_RANKING_RULE !== 'subject-session-v4') fail(`v4: the published rule id names the rule (${ns.NEWS_RANKING_RULE})`);
}
