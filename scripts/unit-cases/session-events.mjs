// v61 (owner 2026-12-11): "FOMC 해설이랑 브로드컴 실적 해석도 현재 보여주고 있어? 어제의 하락 설명과 향후 어떠한 시나리오와
// 가능성이 있는지 설명하고 있나?" — the 12/9 FOMC hike (after a 10/28 hold, 12-0, dot plot 4.6%) and Broadcom's report
// stood only on 뉴스 › 발표 as figures, 브리핑 and 오늘 named neither, the briefing head read "S&P 500 기준 하락이었습니다."
// for a -2.9% day with 6% of stocks up, and the 자산 line printed the 12/10 KOSPI close undated while 12/11 traded.
// Fixture: scripts/fixtures/session-events-20261210 (extracts of the 12/11 morning artifacts).
import { readFileSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const fixture = (name) => JSON.parse(readFileSync(path.join(root, 'scripts/fixtures/session-events-20261210', name), 'utf8'));
  const briefs = fixture('event-briefs.json');
  const history = fixture('history.json').rows;
  const macroHistory = fixture('macro-history.json');
  const day = fixture('market-day.json');
  const { releases } = fixture('releases.json');
  const { news } = fixture('news.json');
  const se = await load('src/domain/briefing/session-events.js');
  const context = { briefs, releases, history, macroHistory, day };

  // 1. The 12/9–12/10 window: three events, each with its rule reading.
  const { prior, events } = se.sessionEvents({ asOf: '2026-12-10', ...context });
  if (prior !== '2026-12-09') fail(`session events: the session before 12/10 is 12/9 (${prior})`);
  const want = [
    ['2026-12-09', 'FOMC 인상', 'FOMC 0.25%p 인상, 4.00~4.25%(10/28 동결 뒤, 12-0 전원 찬성)',
      '결정 전 2년물이 기준금리 중간값보다 0.95%p 높아 인상은 이미 가격에 있었고, 12/9 결정일 S&P 500 영향은 보합(+0.01%)에 그쳤습니다. 점도표 중간값은 내년 말 4.6%로 지금 범위보다 높아 추가 인상 여지를 남겼습니다.'],
    ['2026-12-09', '브로드컴 실적', '브로드컴 실적',
      '매출은 예상 대비 -0.4%로 비슷했고, 다음 분기 매출 전망은 이번 분기보다 9% 높습니다. 첫 거래일(12/10) 반도체가 -5.5%일 때 +2.0%로 버텼습니다.'],
    ['2026-12-10', 'CPI', '11월 소비자물가(CPI) 조금 높음',
      '10년 금리는 하루 -0.01%p로 거의 그대로인데 S&P 500은 -2.9%여서, 이날 하락은 물가 수치 영향만으로 보기 어렵습니다.']
  ];
  const got = events.map((event) => [event.date, event.mark, event.title, event.reading?.text || '']);
  if (JSON.stringify(got) !== JSON.stringify(want)) fail(`session events 12/9–12/10:\n${got.map((row) => row.join(' | ')).join('\n')}`);
  const kinds = events.map((event) => event.reading?.kind).join(',');
  if (kinds !== 'priced,held,not-the-print') fail(`session events: typed reading kinds ${kinds}`);
  // v61.04: the session's own event leads an earlier session's, however heavy (12/11's face led with 12/10's CPI).
  if (se.topEvent(events)?.mark !== 'CPI') fail('session events: the session\'s own release leads the previous day\'s decision');
  const marks = se.eventMarksByDate(se.eventsBetween({ from: '2026-12-07', to: '2026-12-10', ...context }));
  if ((marks.get('2026-12-09') || []).join(' · ') !== 'FOMC 인상 · 브로드컴 실적' || (marks.get('2026-12-10') || []).join() !== 'CPI' || marks.has('2026-12-08'))
    fail(`session events: week marks ${JSON.stringify([...marks])}`);
  const next = se.nextCheck(day, '2026-12-10', Date.parse('2026-12-11T00:30:00Z'));
  // One answer to "what is next" for the head and the schedule block: the earliest ranked item still ahead, a report included.
  if (!/오라클/.test(next?.label || '') || next.date !== '2026-12-14') fail(`session events: the next check is the earliest ranked item ahead, the 12/14 report (${next?.label} ${next?.date})`);

  // A reading whose inputs are missing is left out, never guessed: no macro history, no priced clause and no 10/28 hold.
  const bare = se.fomcReading(briefs.briefs.find((brief) => brief.kind === 'fomc'), { history, macroHistory: null });
  if (!bare || /2년물|동결 뒤/.test(`${bare.title} ${bare.text}`) || !bare.text.startsWith('당일 S&P 500 영향은 보합')) fail(`session events: missing inputs drop their clause (${bare?.title} / ${bare?.text})`);
  // A guide written "X plus or minus Y" is centred on X; a full-year revenue row is not this quarter's.
  const ranged = { kind: 'earnings', symbol: 'TST', nameKo: '테스트', eventDate: '2026-12-01', figures: [{ metric: 'revenue', label: '연간 매출', value: '$8.0 billion' }, { metric: 'revenue', label: '4분기 매출', value: '$2.00 billion' }],
    guidance: [{ label: '1분기 매출 가이던스', value: '$2.10 billion plus or minus $50 million' }] };
  if (se.earningsReading(ranged, { history })?.facts?.guidePct?.toFixed(1) !== '5.0') fail('session events: the guide is centred on its stated amount against the quarter row');
  // 버텼다 only against a falling benchmark.
  const avgo = briefs.briefs.find((brief) => brief.symbol === 'AVGO');
  const flatDay = se.earningsReading({ ...avgo, reaction: { ...avgo.reaction, firstDate: '2026-12-09', firstPct: 4 } }, { history, day: null });
  if (/버텼/.test(flatDay?.text || '') || flatDay?.kind !== 'led') fail(`session events: a rise on a flat index day is not 버텼다 (${flatDay?.text})`);

  // 2. A quiet session: no event, no block.
  const quiet = se.sessionEvents({ asOf: '2026-12-04', ...context });
  if (quiet.events.length || se.topEvent(quiet.events) !== null) fail('session events: a quiet window has no events');
  const { createFakeDocument } = await load('scripts/lib/fake-dom.mjs');
  const report = await load('src/ui/components/briefing-report.js');
  const quietDoc = createFakeDocument({ ids: ['briefing-hero', 'briefing-read'] });
  report.paintEventBlock(quietDoc, [], null);
  if (quietDoc.getElementById('briefing-events')) fail('session events: a quiet window leaves no 발표와 결정 frame');
  const doc = createFakeDocument({ ids: ['briefing-hero', 'briefing-read'] });
  report.paintEventBlock(doc, events, null);
  const block = doc.getElementById('briefing-events')?.textContent || '';
  if (!block.includes('발표와 결정') || !block.includes('12/9 FOMC 0.25%p 인상') || !block.includes('뉴스 › 발표')) fail(`session events: the briefing block (${block.slice(0, 120)})`);

  // 3. The day's top reported story: the highest-ranked pick the ledger ties to a lead move, once, dated, as a report.
  const { topCitedStory } = await load('src/domain/briefing/session-top-story.js');
  const story = topCitedStory({ news, later: [], day, asOf: '2026-12-10' });
  if (!story || story.date !== '2026-12-10' || !/자금 조달 우려/.test(story.title)) fail(`session top story: ${JSON.stringify(story)}`);
  if (topCitedStory({ news, later: [], day, asOf: '2026-12-09' }) !== null) fail('session top story: a ledger of another session names no story');

  // 4. The briefing head: how widely the day ran, in words, when the narrative has none of its own.
  const { breadthHead } = await load('src/domain/briefing/session-breadth-head.js');
  const head = breadthHead({ asOf: '2026-12-10', direction: 'down', word: '하락', advanceRatio: 0.058, sectors: { count: 11, up: 0 } });
  if (head !== '12/10 미국 정규장은 모든 섹터와 거의 모든 종목이 함께 내렸습니다.') fail(`breadth head: ${head}`);
  if (breadthHead({ asOf: '2026-12-09', direction: 'up', word: '보합', advanceRatio: 0.49, sectors: { count: 11, up: 6 } }) !== '') fail('breadth head: a split day claims no breadth');
  const said = report.briefingHead({ asOf: '2026-12-10', word: '하락' }, null, head);
  if (said !== head) fail(`briefing head: the breadth sentence stands in for "S&P 500 기준 하락이었습니다." (${said})`);

  // 5. The 자산 row: a Korean close older than a session that has opened names its date, or gives way to the live value.
  const { koreaAssetMove } = await load('src/domain/briefing/korea-asset-basis.js');
  const row = { label: '코스피', unit: '%', asOf: '2026-12-10', d1: 1.71 };
  const closeChip = { basis: 'close', reason: 'live-disagrees', date: '2026-12-10', value: 5351.09, pct: 1.71 };
  if (koreaAssetMove(row, closeChip, Date.parse('2026-12-11T00:20:00Z'))?.basis !== '12/10 종가') fail('korea asset: the 12/10 close is dated once 12/11 has opened');
  if (koreaAssetMove(row, closeChip, Date.parse('2026-12-10T22:00:00Z'))?.basis) fail('korea asset: before the 12/11 open the close is the latest session');
  const live = koreaAssetMove(row, { basis: 'live', date: '2026-12-11', time: '09:20', value: 5132, pct: -4.1 }, Date.parse('2026-12-11T00:20:00Z'));
  if (live?.d1 !== -4.1 || live.basis !== '장중 09:20') fail(`korea asset: the agreeing live quote replaces the close (${JSON.stringify(live)})`);
}
