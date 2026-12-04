// Defects the whole-universe reflection sweep found (v60.85): a board that threw without a verdict day, the session tie's
// index leg on a history row that carries an earlier close forward, and the report evening every line naming the next
// report must say instead of falling silent. Each case is built from the rows that produced it.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };

  // 1. 투자 심리 with a regime that has no asOf (no history): the VIX-band record matched undefined to undefined and
  // read a null close; the board threw on every repaint.
  const { createFakeDocument } = await load('scripts/lib/fake-dom.mjs');
  const { renderSentimentBoard } = await load('src/ui/components/sentiment-board.js');
  for (const root of [{}, { _aioHistory: [] }]) {
    let error = null;
    try { renderSentimentBoard({ documentRef: createFakeDocument(), root }); } catch (caught) { error = caught; }
    ok(!error, `v60.85 투자 심리 renders without a verdict day: ${error?.message}`);
  }

  // 2. The index leg on the stock's session. At 2026-11-30T23:24Z history.json's ndx row of 11-30 was the 11-27 close
  // carried forward (fieldMeta sessionDate 11-27): no 11-30 close, so no leg (the stock rows were already of 11-30).
  // At 2026-12-01T00:23Z the 11-30 close arrived (27065.43) and the leg is +1.27%.
  const { indexSessionMove, TIE_INDEX } = await load('src/domain/entity/stock-session-tie.js');
  const meta = (sessionDate, relation) => ({ sessionDate, observationRelation: relation, valueBasis: 'latest-completed-close' });
  const done = (date, value) => ({ date, ndx: value, fieldMeta: { ndx: meta(date, 'latest-completed-close') } });
  const carried = (date, value, from) => ({ date, ndx: value, fieldMeta: { ndx: { ...meta(from, 'carried-forward'), carriedFrom: from, allowedUse: 'reference-only' } } });
  const base = [done('2026-11-24', 26214.17), done('2026-11-25', 26046.9), done('2026-11-27', 26726.39), carried('2026-11-28', 26726.39, '2026-11-27'), carried('2026-11-29', 26726.39, '2026-11-27')];
  const at2324 = [...base, carried('2026-11-30', 26726.39, '2026-11-27')];
  const at0023 = [...base, done('2026-11-30', 27065.43), carried('2026-12-01', 27065.43, '2026-11-30')];
  ok(indexSessionMove(at2324, TIE_INDEX.US, '2026-11-30') === null, 'v60.85 a carried-forward index row is no close of its date: no index leg');
  const leg = indexSessionMove(at0023, TIE_INDEX.US, '2026-11-30');
  ok(leg && Math.abs(leg.change - (27065.43 / 26726.39 - 1) * 100) < 1e-9, `v60.85 the 11-30 close over the 11-27 close once it is in history: ${leg?.change}`);

  // 3. A week row dated today, no report time, no result: after 16:05 ET the finder drops it; the lines that name the
  // next report say it awaits its result (one wording, earnings-schedule.js awaitingText), lists of upcoming reports drop it.
  const { nextEarningsFor, reportDueFor, awaitingText } = await load('src/domain/fundamental/earnings-schedule.js');
  const { stockEarningsTie } = await load('src/domain/entity/stock-earnings-tie.js');
  const { leaderEarnings } = await load('src/domain/briefing/leader-earnings.js');
  const evening = Date.parse('2026-12-01T22:30:00Z'); // 17:30 ET
  const calendar = { earnings: [{ symbol: 'ABLT', date: '2026-12-01', hour: null, epsEstimate: -0.2, epsActual: null, revenueActual: null }], upcoming: {} };
  ok(nextEarningsFor(calendar, 'ABLT', { nowMs: evening }) === null, 'v60.85 the finder drops a report past its 16:05 ET clock');
  const due = reportDueFor(calendar, 'ABLT', { nowMs: evening });
  ok(due?.kind === 'awaiting' && due.date === '2026-12-01', `v60.85 the line reader reads the report evening as awaiting: ${JSON.stringify(due)}`);
  ok(reportDueFor(calendar, 'ABLT', { nowMs: Date.parse('2026-12-01T15:00:00Z') })?.kind === 'next', 'v60.85 before its clock the report is next');
  ok(reportDueFor(calendar, 'ABLT', { nowMs: evening, reportDay: '2026-12-01' }) === null, 'v60.85 a brief of that report ends the awaiting state');
  const row = { factorSessionDate: '2026-12-01', valuationPrice: 10, ret1m: -5 };
  const estimate = { asOf: '2026-12-01T06:00:00Z', fwd: { from: '2027-01', to: '2027-10', eps: 1.2, minEstimates: 5, up4w: 2, down4w: 1 }, trailing: { eps: 1 } };
  const line = stockEarningsTie({ symbol: 'ABLT', row, estimate, calendar, nowMs: evening })?.text || '';
  ok(line.includes(awaitingText(due)), `v60.85 종목 머리's earnings line says the report awaits its result: ${line}`);
  ok(!leaderEarnings({ earnings: [{ symbol: 'NVDA', date: '2026-12-01', hour: null }], upcoming: {} }, { nowMs: evening }).length, 'v60.85 the leaders\' upcoming list drops a passed report');

  // 4. A provider report day the calendar contradicts (2026-11-24: ZS and CRWD consensus rows dated 11/23 while the
  // calendar listed 12/2 and 12/1 with no result, and CrowdStrike reported 12/1). Not a report: no 직전 발표 11/23, no
  // story report row, no trailing PER or growth on that row. A brief or a calendar result near the day corroborates it.
  const { consensusReportDay, corroboratedReportDay, consensusView } = await load('src/domain/fundamental/consensus-read.js');
  const { buildEarningsSchedule } = await load('src/domain/fundamental/analysis-read.js');
  const { companyReports } = await load('src/domain/entity/company-story.js');
  const zsRow = { sym: 'ZS', asOf: '2026-12-01T03:19:23Z', fwd: { from: '2027-01', to: '2027-10', eps: 0.67, minEstimates: 11, up4w: 6, down4w: 21 }, trailing: { eps: 0.4, lastReportedAt: '11/23/2026' } };
  const at = Date.parse('2026-12-01T16:00:00Z');
  const zsCal = { status: 'current-reference', earnings: [{ symbol: 'ZS', date: '2026-12-02', hour: null, epsEstimate: 1.1944, epsActual: null }], upcoming: { ZS: '2026-12-02|' } };
  ok(consensusReportDay(zsRow, { calendar: zsCal, nowMs: at })?.state === 'contradicted', 'v60.85 a result-less calendar date 9 days after the row day contradicts it');
  ok(consensusReportDay(zsRow, { calendar: zsCal, briefDay: '2026-11-24', nowMs: at })?.state === 'corroborated', 'v60.85 a brief within 3 days corroborates the row day');
  ok(consensusReportDay(zsRow, { calendar: { ...zsCal, earnings: [{ symbol: 'ZS', date: '2026-11-23', epsActual: 0.9 }], upcoming: {} } })?.state === 'corroborated', 'v60.85 a calendar result on the day corroborates it');
  ok(consensusReportDay(zsRow, { calendar: { status: 'current-reference', earnings: [], upcoming: { ZS: '2027-02-25|' } }, nowMs: at })?.state === 'uncorroborated', 'v60.85 a next-quarter listing neither corroborates nor contradicts');
  ok(corroboratedReportDay(zsRow, { calendar: zsCal, nowMs: at }) === null && corroboratedReportDay(zsRow, { calendar: zsCal, briefDay: '2026-09-03', nowMs: at }) === '2026-09-03', 'v60.85 a contradicted row day falls back to the last corroborated report');
  const zsSchedule = buildEarningsSchedule({ symbol: 'ZS', calendar: zsCal, consensus: zsRow, nowMs: at });
  ok(zsSchedule?.lastReported == null && zsSchedule?.date === '2026-12-02', `v60.85 재무 공시 names no 11/23 report and keeps 12/2: ${JSON.stringify(zsSchedule)}`);
  ok(!companyReports('ZS', { calendar: zsCal, consensus: zsRow, nowMs: at }).some((r) => r.date === '2026-11-23'), 'v60.85 the story does not count the contradicted day as a report');
  const zsView = consensusView({ factorSessionDate: '2026-12-01', valuationPrice: 150 }, zsRow, { now: at, calendar: zsCal });
  ok(zsView?.reportUnconfirmed === '2026-11-23' && zsView.trailingPe == null && zsView.growth == null && zsView.fwdPe != null, `v60.85 the consensus view holds the trailing figures of a contradicted row: ${JSON.stringify(zsView)}`);
  // A calendar row with a result is a report day of its own (BF-B 12/3 under the dot spelling, no brief, consensus row
  // still on 9/2); a row dated after the New York day is not yet one.
  const bfRow = { sym: 'BF-B', asOf: '2026-12-02T22:29:52Z', fwd: { from: '2026-10', to: '2027-07', eps: 1.6, minEstimates: 8 }, trailing: { eps: 1.55, lastReportedAt: '9/2/2026' } };
  const bfCal = { status: 'current-reference', earnings: [{ symbol: 'BF.B', date: '2026-12-03', hour: 'bmo', epsEstimate: 0.47, epsActual: 0.48, revenueActual: 1015000000 }], upcoming: { 'BF-B': '2026-12-03|bmo' } };
  ok(corroboratedReportDay(bfRow, { calendar: bfCal, symbol: 'BF-B', nowMs: Date.parse('2026-12-04T03:00:00Z') }) === '2026-12-03', 'a calendar result row is the last report day when no brief exists');
  ok(corroboratedReportDay(bfRow, { calendar: bfCal, symbol: 'BF-B', nowMs: Date.parse('2026-12-02T20:00:00Z') }) === '2026-09-02', 'a result row dated after the New York day is not a report yet');
  ok(buildEarningsSchedule({ symbol: 'BF-B', calendar: bfCal, consensus: null, nowMs: Date.parse('2026-12-04T03:00:00Z') })?.lastReported === '2026-12-03', '재무 공시 without a consensus row reads the calendar result too');
  // A pending brief (the results filing found, its summary not written) still dates the report.
  const { latestEarningsDay, EVENT_BRIEFS_SCHEMA } = await load('src/domain/briefing/event-briefs.js');
  const pendingBriefs = { schemaVersion: EVENT_BRIEFS_SCHEMA, briefs: [{ id: 'earnings-PATH-1', kind: 'earnings', symbol: 'PATH', eventDate: '2026-12-03', publishedAt: '2026-12-03T21:13:11Z', status: 'pending' }] };
  ok(latestEarningsDay(pendingBriefs, 'PATH', { nowMs: Date.parse('2026-12-03T22:05:00Z') }) === '2026-12-03', 'a pending earnings brief dates the report');
  ok(latestEarningsDay(pendingBriefs, 'PATH', { nowMs: Date.parse('2026-12-03T19:00:00Z') }) === null, 'a brief published in the future is not on file yet');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  await run({ root, load: (rel) => import(pathToFileURL(path.join(root, rel)).href), fail: (msg) => { throw new Error(msg); } });
  console.log('unit-cases reflection-defects: PASS');
}
