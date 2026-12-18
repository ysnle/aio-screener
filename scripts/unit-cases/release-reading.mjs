// v60.86 lane Y (Friday 12/4 replay): the release owner, the one face date, the Fed-path and 10-year owner, and the
// same-window rate decomposition. Facts in (the 12/4 jobs report as stored), state words and sentences out.
export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(`v60.86 ${msg}`); };
  const R = await load('src/domain/macro/release-reading.js');
  const noteDay = '2026-12-16';
  const context = { asOf: noteDay, nowMs: Date.parse(noteDay + 'T22:00:00Z'), day: { indexSplit: { date: noteDay, index: 'spx', sectors: [{ sector: 'Information Technology', contribution: 0.62 }] } } };
  const sale = { id: 'us-retail', date: noteDay, period: '2026-11-01', components: [{ id: 'retail', unit: 'mom', label: '판매', actual: 0, previous: 0.3 }], reaction: { date: noteDay, text: 'market', spxPct: 1 } };
  const ppi = actual => R.releaseBrief({ ...sale, id: 'us-ppi', figures: 'price', components: [{actual}],
    reaction: { ...sale.reaction, tnxBp: -2 } }, context);
  ok(new Set([-0.1, 0, 0.1].map(x => ppi(x).context)).size === 3 && !ppi(0).source && ppi(0).market.includes('market'),
    'producer price direction is independent of the retail survey on the same date');
  const joint = R.releaseBrief(sale, context);
  ok(joint.source && joint.market.includes('0.62') && joint.context, 'dated survey and matching sector contribution');
  ok(!R.releaseBrief(sale, { ...context, nowMs: Date.parse(noteDay + 'T13:45:00Z'), asOf: '2026-12-15' }).source, 'no future survey');
  ok(!R.releaseBrief({ ...sale, period: '2026-10-01' }, context).source && !R.releaseBrief(sale, { ...context, asOf: '2026-12-15' }).market, 'no other period or unclosed market');
  const { policyPathOf } = await load('src/domain/market/story/cross-market.js');
  const pair = (a,b) => ({ observations: [['2026-10-01', a], ['2026-11-02', b]] });
  const pathCheck = policyPathOf({series:{dgs2:pair(5,4.9), fedTargetLower:pair(3.5,3.75), fedTargetUpper:pair(3.75,4)}}, '2026-11-02');
  ok(pathCheck?.breakdown.text.includes('-10bp') && pathCheck.breakdown.text.includes('+25bp'), 'separate market yield from enacted policy change');
  const mh = { series: {
    payrolls: { observations: [['2026-08-01', 158990], ['2026-09-01', 159071], ['2026-10-01', 159215], ['2026-11-01', 159209]] },
    unemployment: { observations: [['2026-09-01', 4.2], ['2026-10-01', 4.1], ['2026-11-01', 4.0]] },
    fedTargetUpper: { observations: [['2026-12-03', 4]] }
  } };
  const day = { sessions: { us: '2026-12-04' }, facts: [
    { kind: 'release', label: '미국 실업률', date: '2026-12-04', actual: 4, forecast: 4.1, previous: 4.1 },
    { kind: 'price', asset: 'tnx', date: '2026-12-04', change: -6 }, { kind: 'price', asset: 'dxy', date: '2026-12-04', change: -0.0952 },
    { kind: 'price', asset: 'spx', date: '2026-12-04', change: -1.4706 }] };
  const schedules = { 'us-nfp': ['2026-11-06', '2026-12-04'], 'us-retail': ['2026-11-17', '2026-12-16'] };
  const sat = Date.parse('2026-12-05T10:00:00Z');

  const { nextCheckFact } = await load('src/domain/briefing/schedule.js');
  const event = { id: 'us-ppi', name: '생산자물가', date: '2025-03-12' };
  const clock = Date.parse('2025-03-12T12:30:00Z');
  const next = (now) => nextCheckFact({ facts: [] }, '2025-03-11', now, [event]);
  ok(next(clock - 1)?.event === event.id && !next(clock), 'PPI leaves the upcoming list at 08:30 Eastern');
  const undated = { kind: 'upcoming', event: 'earnings', label: 'TEST', date: event.date, rank: 'minor' };
  ok(nextCheckFact({ facts: [undated] }, '2025-03-11', clock - 1, [event]).event === event.id, 'a timed release precedes a report without a clock');
  const rescheduled = { ...event, date: '2025-03-13' };
  const old = { ...undated, event: event.id };
  ok(nextCheckFact({ facts: [old] }, '2025-03-11', clock - 1, [rescheduled]).date === rescheduled.date, 'official date supersedes an earlier ledger date');
  const price = (observations) => R.releaseReading(event.id, { schedules: { [event.id]: [event.date] }, nowMs: clock + 1,
    macroHistory: { series: { ppiFinalDemand: { observations } } } });
  ok(price([['2024-12-01', 99], ['2025-01-01', 100]])?.state === 'pending', 'prior PPI cannot fill a new release');
  const print = price([['2025-01-01', 100], ['2025-02-01', 101]]);
  ok(print?.state === 'in' && Math.abs(print.components[0].actual - 1) < 1e-6, 'final demand index change, adjacent months');

  // 1. Reconciliation: payrolls under the cold line with unemployment below forecast is 엇갈림, not 경기 침체 경계.
  const nfp = R.releaseReading('us-nfp', { macroHistory: mh, day, schedules, nowMs: sat });
  ok(nfp?.state === 'in' && nfp.kind === 'mixed', `release: the 12/4 jobs report reads as mixed (${nfp?.kind})`);
  ok(/실업률 4\.0%\(예상 4\.1%/.test(nfp.figures) && /일자리 -0\.6만 명/.test(nfp.figures), `release: every headline component with its forecast: ${nfp.figures}`);
  ok(/엇갈린/.test(nfp.read) && !/경기 침체 경계/.test(nfp.read), `release: the read reconciles the components: ${nfp.read}`);
  ok(nfp.reaction?.tnxBp === -6 && /10년 금리 -0\.06%p/.test(nfp.reaction.text) && /약한 일자리 쪽/.test(nfp.reactionSaid), `release: the release-day 10-year from the ledger: ${nfp.reaction?.text}`);
  ok(nfp.clause.length <= 20, `release: the bridge clause fits 20 characters: ${nfp.clause}`);
  // v61.00 (12/10 매크로 › 발표): the head was "…'조금 높음'입니다: …%)." — no sentence ending, no why. It is a short sentence,
  // the figures as the next, then how the release-day market took it; flat rates beside a 1%+ stock move say the move's
  // reason lies outside the release.
  ok(/^11월 고용보고서는 엇갈렸습니다\. 일자리 .*였습니다\. /.test(nfp.head) && /였습니다\. 발표일 채권은 약한 일자리 쪽으로 반응해 금리가 내렸습니다\.$/.test(nfp.head), `v61.00 release head: a sentence, then the reaction: ${nfp.head}`);
  const flatDay = { ...day, facts: day.facts.map((fact) => (fact.asset === 'tnx' ? { ...fact, change: -1 } : fact.asset === 'spx' ? { ...fact, change: -2.91 } : fact)) };
  const flat = R.releaseReading('us-nfp', { macroHistory: mh, day: flatDay, schedules, nowMs: sat });
  ok(/S&P 500 하락의 이유를 이 발표에서 찾기는 어렵습니다\.$/.test(flat?.head), `v61.00 release head: flat rates on a -2.9% day put the reason outside the release: ${flat?.head}`);
  const agree = R.releaseReading('us-nfp', { macroHistory: { series: { ...mh.series, unemployment: { observations: [['2026-09-01', 4.0], ['2026-10-01', 4.1], ['2026-11-01', 4.3]] } } }, day: { facts: [] }, schedules, nowMs: sat });
  ok(agree.kind === 'weak', `release: weak payrolls with a rising rate is 둔화 확인 (${agree.kind})`);

  // 2. Next date: the official schedule in Korean time; after it runs out a plain sentence, never a derived date or an error.
  ok(R.nextReleaseOf('us-retail', { schedules, nowMs: sat })?.when === '12/16(수) 22:30 KST', 'release: next retail in KST with the weekday');
  const expired = R.nextReleaseOf('us-nfp', { schedules, nowMs: sat });
  ok(expired?.expired === true && expired.date === null && /12\/4까지/.test(expired.said) && !/확인하지 못했습니다/.test(expired.said), `release: an expired schedule is said plainly: ${expired?.said}`);

  // 3. A "figures coming" notice has a maximum age, under a shifted clock.
  const noRetail = { series: { retailSales: { observations: [['2026-08-01', 700], ['2026-09-01', 702]] } } };
  const at = (iso) => R.releaseReading('us-retail', { macroHistory: noRetail, schedules, nowMs: Date.parse(iso) })?.state;
  ok(at('2026-11-17T15:00:00Z') === 'pending', 'release: the notice stands on the release day');
  ok(at('2026-12-05T10:00:00Z') === 'missing', 'release: 18 days on the figures are not received, not still coming');
  ok(R.PENDING_NOTICE_MAX_MS <= 3 * 86400000, 'release: the notice age is bounded');

  // 4. One face date: the 12/9 FOMC is 12/10(목) 04:00 KST on every pointer.
  const { factWhen, aheadTitle } = await load('src/domain/briefing/schedule.js');
  ok(factWhen({ event: 'us-fed-rate', date: '2026-12-09', label: 'FOMC 회의' }) === '12/10(목) 04:00 KST', `date: FOMC pointer in KST (${factWhen({ event: 'us-fed-rate', date: '2026-12-09' })})`);
  ok(factWhen({ event: 'us-cpi', date: '2026-12-10' }) === '12/10(목) 22:30 KST', 'date: CPI pointer in KST');
  ok(aheadTitle({ tonight: false }) === '다음 일정' && aheadTitle({ tonight: true }, '확인') === '오늘 밤과 다음 확인', 'date: the schedule title follows the clock');
  const { countdownText } = await load('src/domain/fundamental/earnings-moment.js');
  ok(countdownText({ day: '2026-12-10' }, sat) === 'D-5', 'date: one earnings countdown on the Korean calendar');

  // 5. Fed path and 10-year direction: one owner, dated and windowed.
  const D = await load('src/domain/macro/rate-direction.js');
  const pathMh = { series: { dgs2: { observations: [['2026-11-03', 4.6], ['2026-12-03', 4.86]] }, fedTargetUpper: { observations: [['2026-11-03', 4], ['2026-12-03', 4]] }, fedTargetLower: { observations: [['2026-11-03', 3.75], ['2026-12-03', 3.75]] } } };
  const path = D.fedPathRead(pathMh);
  ok(path?.lean === 'hike' && /2년물\(12\/3\)/.test(path.said), `fed path: dated and leaning to hikes: ${path?.said}`);
  ok(!/인하 속도/.test(D.releaseStakes('us-fomc', 'hike')) && /인하 속도/.test(D.releaseStakes('us-fomc', 'cut')), 'fed path: the FOMC stakes follow the priced path');
  const { RELEASE_KIND_WORDS } = R; ok(RELEASE_KIND_WORDS.mixed === '엇갈림', 'release: kind words');

  // 6. A decomposition shares its dates: real yield to 12/2 is not split against a breakeven to 12/3.
  const { ratesOf } = await load('src/domain/market/story/market-story.js');
  const days = ['2026-11-25', '2026-11-26', '2026-11-28', '2026-12-01', '2026-12-02', '2026-12-03'];
  const obs = (rows) => ({ observations: rows });
  const legs = ratesOf({ series: { dgs10: obs(days.map((d, i) => [d, 5.0 + i * 0.02])), breakeven10: obs(days.map((d, i) => [d, 2.18 - i * 0.01])), realYield10: obs(days.slice(0, -1).map((d, i) => [d, 2.8 + i * 0.03])) } }, [], '2026-11-25', '2026-12-03', 5);
  ok(legs && legs.real.toDate === legs.be.toDate && legs.be.toDate === legs.fred.toDate, `decomposition: legs share their end date (${legs?.real?.toDate}/${legs?.be?.toDate})`);
  ok(Math.abs(legs.fred.bp - (legs.real.bp + legs.be.bp)) < 1.5, 'decomposition: the parts add up over the shared window');

  // 7. The unemployment split word names who moved.
  const { SPLIT_WORDS } = await load('src/domain/macro/labor-ladder.js');
  ok(SPLIT_WORDS.exit === '경제활동 이탈로 하락', 'labor: the exit word names the labour force');
}
