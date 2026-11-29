// Producer dates: the history lanes file each value under the date it was observed, so two screens reading one fact read
// one dated value — the 2-year in macro-history.json ends on the Treasury date data.json shows, and the BTC column holds
// each UTC day's close on that day's row like every other field.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { withTreasuryTail, TREASURY_TAIL_FIELDS } = await load('scripts/producer/macro-history.mjs');
  const { policyPathOf } = await load('src/domain/market/story/cross-market.js');
  const { policyPricing } = await load('src/domain/macro/macro-read.js');

  // 1. The 2-year: FRED's DGS2 ended 11/25 while the Treasury plane (promoted into data.json macro.dgs2) had 11/27.
  const fredDgs2 = [['2026-11-20', 4.63], ['2026-11-23', 4.63], ['2026-11-24', 4.63], ['2026-11-25', 4.61]];
  const plane = { status: 'ok', observedAt: '2026-11-27', series: [
    { observedAt: '2026-11-27', values: { dgs2: 4.69, dgs10: 4.94 } }, { observedAt: '2026-11-25', values: { dgs2: 4.61, dgs10: 4.85 } },
    { observedAt: '2026-11-24', values: { dgs2: 4.63, dgs10: 4.91 } }] };
  const fresh = { id: 'DGS2', fetchedAt: '2026-11-29T06:51:17.581Z', stale: false, observations: fredDgs2 };
  const tailed = withTreasuryTail(fresh, null, 'dgs2', plane);
  ok(tailed.observations.at(-1)?.join() === '2026-11-27,4.69' && tailed.observations.length === 5, `v60.72 the 2-year history ends on the Treasury date: ${JSON.stringify(tailed.observations.slice(-2))}`);
  ok(tailed.officialTail?.from === '2026-11-27' && tailed.officialTail.source === 'us-treasury-official-primary' && tailed.fetchedAt === fresh.fetchedAt, 'v60.72 the appended rows are marked as the Treasury tail and the FRED fetch time is kept');
  ok(TREASURY_TAIL_FIELDS.includes('dgs2') && TREASURY_TAIL_FIELDS.includes('dgs10'), 'v60.72 every daily tenor takes the tail');

  // The signal screen (policyPathOf over macro-history) and 매크로 · 금리와 환율 (policyPricing over data.json macro) read one pair.
  const target = (value) => ({ observations: [['2026-11-25', value], ['2026-11-26', value], ['2026-11-27', value], ['2026-11-28', value]] });
  const macroHistory = { schemaVersion: 'macro-history.v1', series: { dgs2: tailed, fedTargetLower: target(3.75), fedTargetUpper: target(4) } };
  const signalPath = policyPathOf(macroHistory, '2026-11-27');
  const macro = { dgs2: 4.69, _asOf_dgs2: '2026-11-27', fedTargetLower: 3.75, fedTargetUpper: 4, _asOf_fedTargetLower: '2026-11-28', _asOf_fedTargetUpper: '2026-11-28' };
  ok(signalPath?.now.date === '2026-11-27' && Math.round(signalPath.now.gapBp) === Math.round(policyPricing(macro).pricing * 100), `v60.72 the policy-path gap on 시장 상태 is the 매크로 gap on the same date: ${signalPath?.now.date} ${signalPath?.now.gapBp}`);
  const untailed = policyPathOf({ ...macroHistory, series: { ...macroHistory.series, dgs2: fresh } }, '2026-11-27');
  ok(untailed?.now.date === '2026-11-25', 'v60.72 negative control: without the tail the signal gap is the 11/25 one');

  // The tail survives a kept series and a month-start plane that no longer lists the date; FRED reaching it replaces it.
  ok(withTreasuryTail(tailed, tailed, 'dgs2', null).observations.at(-1)?.[0] === '2026-11-27', 'v60.72 without a fresh plane the published tail stays');
  const monthStart = { status: 'ok', series: [{ observedAt: '2026-12-01', values: { dgs2: 4.7 } }] };
  const carried = withTreasuryTail({ ...fresh, observations: fredDgs2 }, tailed, 'dgs2', monthStart);
  ok(carried.observations.slice(-2).map(([d]) => d).join() === '2026-11-27,2026-12-01' && carried.officialTail.from === '2026-11-27', `v60.72 a month-start plane keeps the earlier tail row: ${JSON.stringify(carried.observations.slice(-3))}`);
  const caughtUp = withTreasuryTail({ ...fresh, observations: [...fredDgs2, ['2026-11-27', 4.69]] }, tailed, 'dgs2', null);
  ok(!caughtUp.officialTail && caughtUp.observations.length === 5, 'v60.72 once FRED serves the date the tail is gone');
  ok(withTreasuryTail(fresh, null, 'dgs5', plane).observations.length === 4, 'v60.72 a tenor the plane does not carry gets no row');

  // 2. BTC: the 11/27 UTC-day close was read only as the 11/28 run's previous close and sat on row 11/28.
  const { keepEarlierSessionReads, holdRepeatedSessions } = await load('scripts/producer/history.mjs');
  const owner = (date, value) => ({ observedAt: `${date}T00:00:00.000Z`, observationRelation: 'latest-completed-close', observedAtSource: 'provider-current', sessionDate: date });
  const read = (session) => ({ observedAt: `${session}T00:00:00.000Z`, observationRelation: 'previous-completed-close', valueBasis: 'previous-completed-close', observedAtSource: 'provider-previous-close', sessionDate: session });
  const rows = () => [
    { date: '2026-11-26', btc: 60494.71, spx: 7182.78, fieldMeta: { btc: owner('2026-11-26'), spx: { ...owner('2026-11-26'), observedAt: '2026-11-26T21:00:00.000Z' } } },
    { date: '2026-11-27', btc: 60494.71, spx: 7297.49, fieldMeta: { btc: { ...owner('2026-11-26'), observationRelation: 'carried-forward', carriedFrom: '2026-11-26', heldReason: 'session-already-recorded' }, spx: { ...owner('2026-11-27'), observedAt: '2026-11-27T18:05:00.000Z' } } }];
  const rec = { date: '2026-11-28', btc: 59866.37, spx: 7297.49, fieldMeta: { btc: read('2026-11-27'), spx: { ...read('2026-11-27'), observedAt: '2026-11-27T18:05:00.000Z' } } };
  const hist = rows();
  const kept = keepEarlierSessionReads(hist, '2026-11-28', structuredClone(rec));
  hist.push(structuredClone(rec));
  holdRepeatedSessions(hist, { at: '2026-11-28T20:21:31.902Z' });
  const row = (date) => hist.find((item) => item.date === date);
  ok(kept.length === 1 && kept[0].field === 'btc' && row('2026-11-27').btc === 59866.37 && row('2026-11-27').fieldMeta.btc.observationRelation === 'previous-completed-close' && row('2026-11-27').fieldMeta.btc.sessionDate === '2026-11-27',
    `v60.72 the BTC close of 11/27 is filed on the 11/27 row, replacing the held 11/26 copy: ${JSON.stringify(kept)} ${row('2026-11-27').btc}`);
  ok(row('2026-11-28').fieldMeta.btc.observationRelation === 'carried-forward' && row('2026-11-28').fieldMeta.btc.carriedFrom === '2026-11-27', 'v60.72 the 11/28 row holds that close as a copy of 11/27');
  ok(row('2026-11-27').spx === 7297.49 && row('2026-11-27').fieldMeta.spx.observationRelation === 'latest-completed-close', 'v60.72 a session another row already owns (S&P 500 11/27) is left where it is');
  const control = rows();
  control.push(structuredClone(rec));
  holdRepeatedSessions(control, { at: '2026-11-28T20:21:31.902Z' });
  ok(control.find((item) => item.date === '2026-11-27').btc === 60494.71, 'v60.72 negative control: without the keeper the 11/27 row keeps the 11/26 BTC close');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  await run({ root, load: (rel) => import(pathToFileURL(path.join(root, rel)).href), fail: (msg) => { throw new Error(msg); } });
  console.log('unit-cases producer-dates: PASS');
}
