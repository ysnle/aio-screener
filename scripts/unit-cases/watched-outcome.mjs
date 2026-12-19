// A watched item's life (src/domain/briefing/watched-outcome.js) and its week-list rows (market-story.js weekAhead):
// upcoming → awaiting → result, kept until the first session trading on it closes; a hearing's record from the registry;
// a release's printed figures; a brief assembled without its estimate compared with the calendar row by the producer's rule.
export default async function run({ load, fail }) {
  const { resultUntilMs, watchedPhase, earningsOutcome, eventOutcome, releaseOutcome, outcomeLine } = await load('src/domain/briefing/watched-outcome.js');
  const { weekAhead } = await load('src/domain/market/story/market-story.js');
  const iso = (ms) => new Date(ms).toISOString();
  // An after-close report (16:05 ET 12/1) is traded on 12/2: kept until 12/2 16:00 ET. One before the open (bmo) is its own day's.
  const amc = Date.parse('2026-12-01T21:05:00Z');
  if (iso(resultUntilMs(amc, '2026-12-01')) !== '2026-12-02T21:00:00.000Z') fail(`watched: amc kept until the next close (got ${iso(resultUntilMs(amc, '2026-12-01'))})`);
  if (iso(resultUntilMs(Date.parse('2026-12-02T13:00:00Z'), '2026-12-02')) !== '2026-12-02T21:00:00.000Z') fail('watched: a pre-open moment is its own session\'s');
  // Friday after the close → Monday's close.
  if (iso(resultUntilMs(Date.parse('2026-12-04T21:05:00Z'), '2026-12-04')) !== '2026-12-07T21:00:00.000Z') fail('watched: a Friday after-close report is kept through Monday');
  if (watchedPhase(amc, '2026-12-01', amc - 1) !== 'upcoming' || watchedPhase(amc, '2026-12-01', amc + 3600000) !== 'passed' || watchedPhase(amc, '2026-12-01', Date.parse('2026-12-02T21:00:01Z')) !== null) fail('watched: upcoming → passed → gone');
  const brief = { kind: 'earnings', symbol: 'MRVL', eventDate: '2026-12-01', status: 'complete', reaction: { basis: 'latest-trade', baseDate: '2026-12-01', extendedPct: -5.1, extendedAt: '2026-12-02T00:46:02.000Z' },
    figures: [{ label: '3분기 희석 EPS', value: '$0.75 GAAP; $1.11 non-GAAP', text: '비GAAP 희석 EPS는 전년 동기의 $0.76보다 높습니다.', metric: 'eps_diluted' }],
    guidance: [{ label: '4분기 매출', value: '$3.900 billion +/- 5%', text: '회사는 4분기 매출 성장이 더 가속할 것으로 예상합니다.' }] };
  const calendar = { earnings: [{ symbol: 'MRVL', date: '2026-12-01', hour: 'amc', epsEstimate: 1.1133, indexWeight: 0.2, epsActual: null }] };
  const result = earningsOutcome({ symbol: 'MRVL', date: '2026-12-01', hour: 'amc' }, { briefs: { briefs: [brief] }, calendar });
  if (outcomeLine(result) !== '결과 · EPS 예상 대비 -0.3%, 회사 전망 4분기 매출 39억 달러 ±5%, 시간외 -5.1%') fail(`watched: report result line (got "${outcomeLine(result)}")`);
  const awaiting = earningsOutcome({ symbol: 'MRVL', date: '2026-12-01', hour: 'amc' }, { briefs: { briefs: [] } });
  if (awaiting.phase !== 'awaiting' || !/발표됨$/.test(awaiting.said.text)) fail(`watched: awaiting wording before the brief (got ${JSON.stringify(awaiting)})`);
  if (outcomeLine(eventOutcome({ access: 'closed' })) !== '결과 · 진행됨, 발언 기록 없음(비공개)') fail('watched: a closed hearing says it happened with no record');
  const cpi = releaseOutcome({ id: 'us-cpi', date: '2026-12-10' }, [{ id: 'us-cpi', date: '2026-12-10', items: [{ label: 'CPI 전년 대비', valueText: '3.1%' }] }]);
  if (outcomeLine(cpi) !== '결과 · CPI 전년 대비 3.1%') fail(`watched: a release prints its figure (got "${outcomeLine(cpi)}")`);
  if (releaseOutcome({ id: 'us-cpi', date: '2026-12-10' }, [])?.phase !== 'awaiting' || releaseOutcome({ id: 'us-fed-rate', date: '2026-12-10' }, []) !== null) fail('watched: an unprinted release awaits; FOMC is not read here');
  // The week list: at 12/2 10:30 KST the 12/1 report is a result row (its question kept) and leaves the forward frame.
  const story = { concentration: { kind: 'flat' }, rates: null, credit: null, moves: { ndx: { pct: 1 } } };
  const linked = weekAhead({ story, nowMs: Date.parse('2026-12-01T15:00:00Z'), storySymbols: new Map([['MU', '반도체']]),
    calendar: { earnings: [{ ...calendar.earnings[0], symbol: 'MU', indexWeight: 0 }] } });
  if (!linked.some(item => item.story && item.symbols?.join() === 'MU')) fail('a story-linked report must carry the issuer symbol independently of its title');
  const week = weekAhead({ story, nowMs: Date.parse('2026-12-02T01:30:00Z'), calendar, briefs: { briefs: [brief] }, events: [] });
  const row = week.find((item) => item.names === '마벨');
  if (row?.phase !== 'result' || !/맞춤형 AI 칩/.test(row.why) || !/EPS 예상 대비 -0\.3%/.test(row.outcome?.text || '')) fail(`watched: the week list keeps the report as a result row (got ${JSON.stringify(row)})`);
  const gone = weekAhead({ story, nowMs: Date.parse('2026-12-02T21:30:00Z'), calendar, briefs: { briefs: [brief] }, events: [] });
  if (gone.some((item) => item.names === '마벨')) fail('watched: the row leaves once the session trading on it has closed');
}
