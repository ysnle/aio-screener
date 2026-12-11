// A group move's reason (src/domain/market/day/move-reason.js moveReason/reasonClause), from the 12/10 session: S&P 500
// -2.91% with 11 of 11 sectors down after the Fed's hike. NVDA -5.5% read "뚜렷한 개별 소식 없이 반도체 동반 하락 외 6건"
// although the ledger held its own congressional probe of the session, and every chip, software and industrial name read
// as a sector story on a day the whole market fell.
//  - a stock with a fitting event of its own never reads "뚜렷한 개별 소식 없이": the event is named, the group as 동반;
//  - on a session at least RULES.leadership.broadSectorCount sectors moved the stock's way, the group move is said under
//    the market-wide move; on a narrow session the old words stay.
const D = '2026-12-10';
const sectorsOf = (down) => Array.from({ length: 11 }, (_, i) => ({ sector: `S${i}`, weight: 9, contribution: -0.2, change: i < down ? -2.5 : 0.8 }));
function ledger({ down = 11, total = -2.91, events = [] } = {}) {
  const members = ['NVDA', 'AMD', 'MU'];
  const facts = [
    { id: `price:spx:${D}`, kind: 'price', asset: 'spx', label: 'S&P 500', date: D, change: total, unit: 'pct', materiality: 70, rank: 'lead' },
    { id: `group:theme:semiconductor:${D}`, kind: 'group-move', group: 'theme:semiconductor', label: '반도체', date: D, change: -5.55, members, materiality: 60, rank: 'major' },
    ...members.map((sym, i) => ({ id: `stock:${sym}:${D}`, kind: 'stock-move', subjects: [sym], label: sym, date: D, change: [-5.46, -6.94, -3.97][i], themes: ['semiconductor'], materiality: 50 - i, rank: 'lead' })),
    ...events
  ];
  return { sessions: { us: D }, facts, links: [], indexSplit: { index: 'spx', date: D, coverage: 99.8, total, sectors: sectorsOf(down) } };
}
const probe = { id: 'ce:nvda:probe', kind: 'company-event', event: 'regulatory', subjects: ['NVDA'], date: D, counterparty: { name: '미 의회' }, reports: { news: 2 } };
const deal = { id: 'ce:nvda:deal', kind: 'company-event', event: 'deal', subjects: ['NVDA'], date: D, counterparty: { name: '앤트로픽' }, reports: { news: 1 } };

export default async function run({ load, fail }) {
  const { moveReason, reasonClause } = await load('src/domain/market/day/move-reason.js');

  // A fitting event of its own (a probe under a fall) is named; a deal against the fall stays a 같은 날 소식.
  const own = moveReason(ledger({ down: 5, total: -0.9, events: [probe, deal] }), 'NVDA');
  if (own.kind !== 'group' || /뚜렷한 개별 소식 없이/.test(own.word) || !own.word.includes('미 의회 규제·법적 절차 소식') || !own.word.includes('반도체 동반'))
    fail(`move-reason: a fitting own event is named beside the group move, got "${own.word}"`);
  if (own.items[0]?.label !== '미 의회 규제·법적 절차' || own.also.join() !== '앤트로픽 계약·제휴') fail(`move-reason: the named event is the item, the deal against the move stays 같은 날 소식 (${own.items.map((i) => i.label)} / ${own.also})`);
  if (/뚜렷한 개별 소식 없이/.test(reasonClause(own, '내렸'))) fail(`move-reason: the head clause names the event too, got "${reasonClause(own, '내렸')}"`);

  // 11 of 11 sectors down: the market-wide fall, not a chip story.
  const wide = moveReason(ledger(), 'AMD');
  if (wide.word !== '시장 전반 하락에 반도체 동반 하락' || !wide.market) fail(`move-reason: a market-wide fall is said as such, got "${wide.word}"`);
  if (reasonClause(wide, '내렸') !== '시장 전반 하락에 반도체 종목들보다 더 내렸습니다.') fail(`move-reason: the head clause says the market-wide fall, got "${reasonClause(wide, '내렸')}"`);
  const both = moveReason(ledger({ events: [probe] }), 'NVDA');
  if (both.word !== '미 의회 규제·법적 절차 소식과 시장 전반 하락에 반도체 동반 하락') fail(`move-reason: own event and market-wide fall together, got "${both.word}"`);

  // A narrow session (5 of 11 sectors down) keeps the old words; a broad rise never reads as a fall's market.
  const narrow = moveReason(ledger({ down: 5, total: -0.9 }), 'AMD');
  if (narrow.word !== '뚜렷한 개별 소식 없이 반도체 동반 하락' || narrow.market) fail(`move-reason: a narrow session keeps the plain group words, got "${narrow.word}"`);
  const against = moveReason(ledger({ down: 11, total: 0.4 }), 'AMD');
  if (against.market) fail('move-reason: the index the other way is no market-wide move');
}
