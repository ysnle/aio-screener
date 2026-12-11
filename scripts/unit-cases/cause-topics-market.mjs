// Market-wide reasons are topics of their own (src/domain/market/day/cause-topics.js) and an index takes a mover's topic
// only when that topic carries a real share of what moved (facts.js inheritCauses step 4). 12/10: S&P 500 -2.9% the
// session after a Fed hike, on a firm CPI and AI funding fears; one mover of 31 (the crypto group, 양자 암호 위험) carried a
// cause, every US index took it, NVDA -5.5% carried none and the dollar's rise read "전망 상향" from "rate-hike outlook".
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, dirname } from 'node:path';

const D = '2026-12-10';
const title = (text) => [{ title: text }];

export default async function run({ load, fail }) {
  const { causeTopicOf, topicAgainst } = await load('src/domain/market/day/cause-topics.js');
  const { inheritCauses } = await load('src/domain/market/day/facts.js');
  const word = (text, opts) => causeTopicOf(title(text), opts)?.word || null;

  // 1. The observed 12/10 headlines name their reason.
  const observed = [
    ['Nvidia stock sinks 5% as chips, neoclouds take a hit amid hawkish Fed, financing worries', { change: -5.5, kind: 'stock-move' }, ['AI 자금 조달 우려', '금리 인상 우려']],
    ['U.S. Stocks Slide on Inflation, Nvidia, AI Funding Fears', { change: -2.9, kind: 'price', asset: 'spx' }, ['AI 자금 조달 우려', '물가 우려']],
    ['Caterpillar Shares Drop as Nscale Pause Raises AI Trade Fears', { change: -7.8, kind: 'stock-move' }, ['AI 자금 조달 우려']],
    ['A $44.6 billion AI deal with Anthropic is on the line as Nvidia-backed Nscale pauses data-center construction', { change: -5.5, kind: 'stock-move' }, ['AI 자금 조달 우려']],
    ['Wall St tumbles around 3% as AI fears jolt tech, more rate hikes seen', { change: -2.9, kind: 'price', asset: 'spx' }, ['금리 인상 우려']],
    ['Bitcoin Falls Below $48,000 as Sticky US Inflation Rattles Global Markets', { change: -7, kind: 'price', asset: 'btc' }, ['물가 우려']],
    ['Dollar Rallies to 20-Month High as CPI Cements Rate-Hike Bets', { change: 1, kind: 'price', asset: 'dxy' }, ['금리 인상 우려', '물가 우려']]
  ];
  for (const [text, opts, allowed] of observed) {
    const got = word(text, opts);
    // A report that gives two reasons is said with both ("A와 B"): each part must be one the headline states.
    if (!got || !got.split(/[와과] /).every((part) => allowed.includes(part))) fail(`v61.00 cause topics: "${text}" reads ${got}, expected one of ${allowed.join(' / ')}`);
  }

  // 2. "rate-hike outlook" is not a company raising its outlook; a real raise still is.
  if (word('Stocks fall, dollar rises as rate-hike outlook in focus', { change: 1, kind: 'price', asset: 'dxy' }) === '전망 상향') fail('v61.00 cause topics: "rate-hike outlook" read as 전망 상향');
  if (word('Broadcom raises fiscal 2027 AI revenue forecast', { change: 2, kind: 'stock-move' }) !== '전망 상향') fail('v61.00 cause topics: a raised forecast no longer reads 전망 상향');

  // 3. A rate worry pushes stocks down and the dollar and yields up: never the reason of the other way.
  if (!topicAgainst('rate-hike', 2, 'spx')) fail('v61.00 cause topics: a rate-hike worry explained a stock rise');
  if (topicAgainst('rate-hike', -2, 'spx')) fail('v61.00 cause topics: a rate-hike worry cannot explain a stock fall');
  if (topicAgainst('rate-hike', 1, 'dxy')) fail('v61.00 cause topics: a rate-hike worry cannot explain a dollar rise');
  if (!topicAgainst('rate-hike', -1, 'dxy')) fail('v61.00 cause topics: a rate-hike worry explained a dollar fall');
  if (word('Stocks rally as rate-hike fears ease', { change: 2, kind: 'price', asset: 'spx' }) === '금리 인상 우려') fail('v61.00 cause topics: a rally took the rate-hike worry as its reason');

  // 4. An index takes a mover's topic only when the topic carries a third of what moved with it.
  const move = (id, change, materiality, cause = null) => ({ id: `group:${id}:${D}`, kind: 'group-move', group: id, date: D, change, materiality, rank: 'major', ...(cause ? { cause } : {}) });
  const index = () => ({ id: `price:spx:${D}`, kind: 'price', asset: 'spx', date: D, change: -2.9, materiality: 50, rank: 'major' });
  const quantum = { topic: 'quantum', word: '양자 암호 위험' };
  const lone = [index(), move('theme:crypto', -5.7, 57, quantum), ...['a', 'b', 'c', 'd', 'e', 'f'].map((id) => move(`theme:${id}`, -4, 50))];
  inheritCauses(lone, [], D);
  if (lone[0].cause) fail(`v61.00 index cause: one mover of seven named the S&P 500's reason (${lone[0].cause.word})`);
  const shared = [index(), move('theme:crypto', -5.7, 57, quantum), move('theme:a', -4, 50, quantum), move('theme:b', -4, 50)];
  inheritCauses(shared, [], D);
  if (shared[0].cause?.topic !== 'quantum') fail('v61.00 index cause: a topic carrying most of the moves is no longer the index reason');
  await runWindow({ load, fail });
}

// The reason is the one the heaviest report names, and only a report of this session's window.
async function runWindow({ load, fail }) {
  const { causeTopicOf, causeRecord } = await load('src/domain/market/day/cause-topics.js');
  const nvda = { id: 'h1', kind: 'headline', score: 85, at: '2026-12-10T21:11:35Z', title: 'Nvidia stock sinks 5% as chips, neoclouds take a hit amid hawkish Fed, financing worries' };
  const crypto = { id: 'h2', kind: 'headline', score: 77, at: '2026-12-09T16:34:47Z', title: 'Crypto stocks rally as Google report eases quantum computing fears' };
  const tied = causeTopicOf([crypto, nvda], { change: -2.9, kind: 'price', asset: 'spx' });
  if (tied?.topic === 'quantum') fail('v61.00 cause weight: table order still decides between one-headline topics (12/10 S&P 500 read 양자 암호 위험)');
  if (!tied?.also) fail('v61.00 cause pair: the second reason of the same leading report is dropped');
  const spx = { id: 'price:spx:2026-12-10', kind: 'price', asset: 'spx', date: '2026-12-10', change: -2.9 };
  const only = causeRecord(spx, [crypto], [{ from: 'h2', to: spx.id }]);
  if (only) fail(`v61.00 cause window: a report from before the prior close explains the session (${only.word})`);
  const monday = causeRecord({ ...spx, id: 'price:spx:2026-12-14', date: '2026-12-14' }, [{ ...nvda, at: '2026-12-12T15:00:00Z' }], [{ from: 'h1', to: 'price:spx:2026-12-14' }]);
  if (!monday) fail('v61.00 cause window: a weekend report cannot explain Monday');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
  await run({ root, load: (rel) => import(pathToFileURL(resolve(root, rel)).href), fail: (msg) => { throw new Error(msg); } });
  console.log('cause-topics-market: ok');
}
