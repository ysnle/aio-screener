// The market-day ledger's sessions, 24-hour assets and session leads (src/domain/market/day/facts.js), from the 12/3 replay:
//  - sessions.kr stayed 2026-12-02 at 13:44Z on 12/3 beside the ledger's own 12/3 KOSPI and KOSDAQ closes, because only the
//    screener's factor session named it (the screener had not refreshed since 12/2 22:31Z);
//  - bitcoin fell 12% by 13:40Z on 12/3 while the ledger held only the 12/2 close (-1.3%): the open bucket's move against
//    the last close is a price fact with basis 'live' when it is beyond the usual daily range, never a close;
//  - 오늘의 핵심 of the 12/2 session led with the 12/1 event "젠슨 황 하원 비공개 조사" and left MDB -19.4% (its own report's
//    first session) at minor 21 and the CRM after-close report (-9% outside the session) out.
export default async function run({ load, fail }) {
  const { buildMarketDay, ledgerSessions, liveObservations, LIVE_OBSERVATION_MAX_AGE_MS } = await load('src/domain/market/day/facts.js');

  // Sessions: the latest of the movers' session and the ledger's own index closes, per market.
  const screener = { data: {}, factorSessionDateByMarket: { US: '2026-12-02', KR: '2026-12-02' } };
  const indexFacts = [{ kind: 'price', asset: 'kospi', date: '2026-12-03' }, { kind: 'price', asset: 'kosdaq', date: '2026-12-03' }, { kind: 'price', asset: 'spx', date: '2026-12-02' },
    { kind: 'price', asset: 'btc', date: '2026-12-04', basis: 'live' }];
  const s = ledgerSessions(indexFacts, screener);
  if (s.sessions.kr !== '2026-12-03' || s.sessions.us !== '2026-12-02') fail(`market-day sessions: an index close newer than the screener names the session (${JSON.stringify(s.sessions)})`);
  if (s.moverSessions.kr !== '2026-12-02' || s.moverSessions.us !== '2026-12-02') fail('market-day sessions: the screener session stays as moverSessions');
  if (ledgerSessions([], screener).sessions.kr !== '2026-12-02') fail('market-day sessions: without index closes the movers name it');

  // A weekday history of bitcoin closes with a ~1% daily range, the last close Wed 2026-12-02.
  const dates = [];
  for (let t = Date.parse('2026-12-02T00:00:00Z'); dates.length < 80; t -= 86400000) { const d = new Date(t); if (d.getUTCDay() % 6) dates.unshift(d.toISOString().slice(0, 10)); }
  let price = 60000;
  const history = dates.map((date, i) => { price *= 1 + (i % 2 ? 0.01 : -0.009); return { date, btc: Math.round(price * 100) / 100 }; });
  const lastClose = history.at(-1).btc;
  const nowMs = Date.parse('2026-12-03T13:44:00Z');
  const snap = (value, observedAt) => ({ quotes: [{ instrumentId: 'BTC-USD', metricId: 'market.crypto.btc', value, observedAt }] });
  const btcOf = (day) => day.facts.filter((fact) => fact.kind === 'price' && fact.asset === 'btc');

  const crash = buildMarketDay({ history, screener, snapshot: snap(Math.round(lastClose * 0.88), '2026-12-03T13:40:00Z'), nowMs });
  const live = btcOf(crash);
  if (live.length !== 1 || live[0].basis !== 'live' || live[0].date !== '2026-12-03' || live[0].closeDate !== '2026-12-02' || !live[0].unusual || !(live[0].change < -11.9 && live[0].change > -12.1) || live[0].observedAt !== '2026-12-03T13:40:00.000Z')
    fail(`market-day live: a -12% bitcoin observation after the 12/2 close is one live price fact against that close (${JSON.stringify(live.map((f) => [f.id, f.basis, f.change, f.unusual]))})`);
  if (crash.sessions.us !== '2026-12-02') fail('market-day live: a live observation never names a session');

  const usual = btcOf(buildMarketDay({ history, screener, snapshot: snap(Math.round(lastClose * 0.995), '2026-12-03T13:40:00Z'), nowMs }));
  if (usual.some((fact) => fact.basis) || usual[0]?.date !== '2026-12-02') fail('market-day live: a move inside the usual daily range waits for the close');
  const future = btcOf(buildMarketDay({ history, screener, snapshot: snap(Math.round(lastClose * 0.88), '2026-12-03T14:00:00Z'), nowMs }));
  if (future.some((fact) => fact.basis)) fail('market-day live: an observation after the run clock is never read (as-of)');
  if (liveObservations(snap(50000, new Date(nowMs - LIVE_OBSERVATION_MAX_AGE_MS - 60000).toISOString()), nowMs).size) fail('market-day live: an observation older than six hours is not live');
  if (liveObservations({ quotes: [{ instrumentId: '^GSPC', value: 7000, observedAt: '2026-12-03T13:40:00Z' }] }, nowMs).size) fail('market-day live: only 24-hour instruments have an open bucket');

  // Session leads: an earlier session's dated event is capped below major; a stock move on its own report's first session
  // counts its size in full; an after-close report priced outside the session ranks by that move.
  const scheduled = buildMarketDay({ history, screener, nowMs: Date.parse('2026-12-02T23:00:00Z'),
    briefs: { briefs: [
      { id: 'mdb', kind: 'earnings', symbol: 'MDB', nameKo: '몽고DB', eventDate: '2026-12-01', reaction: { basis: 'close', firstDate: '2026-12-02', firstPct: -19.4 } },
      { id: 'crm', kind: 'earnings', symbol: 'CRM', nameKo: '세일즈포스', eventDate: '2026-12-02', reaction: { basis: 'latest-trade', extendedPct: -9, extendedAt: '2026-12-02T22:30:00Z' } }] } });
  const dated = buildMarketDay({ history, screener, nowMs: Date.parse('2026-12-02T23:00:00Z'),
    signals: [{ kind: 'macro', key: 'prior', name: 'ISM', date: '2026-12-01' }, { kind: 'macro', key: 'same', name: 'JOLTS', date: '2026-12-02' }] });
  const prior = dated.facts.find((fact) => fact.id === 'release:prior'), same = dated.facts.find((fact) => fact.id === 'release:same');
  if (!(prior?.materiality < 35) || !(same?.materiality >= 35)) fail(`market-day sessions: an earlier session's release is capped below major, the session's own is not (${prior?.materiality}, ${same?.materiality})`);
  const crm = scheduled.facts.find((fact) => fact.id === 'brief:crm');
  if (!crm?.extended || crm.extended.pct !== -9) fail('market-day briefs: an after-close report carries its extended move');
  const withAdr = buildMarketDay({ history, nowMs: Date.parse('2026-12-02T23:00:00Z'),
    screener: { factorSessionDateByMarket: { US: '2026-12-02' }, data: { CRM: { adrPct: 2.5 }, MDB: { ret1d: -19.4, adrPct: 6, dollarVolume30d: 5.1e8 } } },
    universe: [{ sym: 'MDB', name: 'MongoDB' }, { sym: 'CRM', name: 'Salesforce' }],
    briefs: { briefs: [
      { id: 'mdb', kind: 'earnings', symbol: 'MDB', nameKo: '몽고DB', eventDate: '2026-12-01', reaction: { basis: 'close', firstDate: '2026-12-02', firstPct: -19.4 } },
      { id: 'crm', kind: 'earnings', symbol: 'CRM', nameKo: '세일즈포스', eventDate: '2026-12-02', reaction: { basis: 'latest-trade', extendedPct: -9, extendedAt: '2026-12-02T22:30:00Z' } }] } });
  const crmRanked = withAdr.facts.find((fact) => fact.id === 'brief:crm');
  if (!(crmRanked?.materiality >= 35)) fail(`market-day briefs: CRM -9% outside the session on a 2.5% daily range is at least major (${crmRanked?.materiality})`);
  const mdb = withAdr.facts.find((fact) => fact.kind === 'stock-move' && fact.subjects[0] === 'MDB');
  if (!mdb?.reportReaction || !(mdb.materiality >= 35)) fail(`market-day stock moves: MDB -19.4% on its report's first session is at least major (${mdb.materiality})`);
}
