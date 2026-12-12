// v61.02 close-out (stream x6-close). 기술적 분석's AI reading counted the index trends ("지수 6개 중 4개는 하락 추세,
// 2개는 추세 이탈") while the cards showed 돌파 실패 on 러셀 2000 and 코스피: the packet counted the moving-average trend word,
// the cards their head word. The head has one owner (market-charts.js cardHead), the packet carries its counts, and the
// validator blocks a count sentence that disagrees. The AI close rows load with the AI panel, not the boot set.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const charts = await load('src/domain/technical/market-charts.js');
  const reading = (label, field, trend, trendWord, head, extra = {}) => ({ label, field, trend, trendWord, tone: 'burden', source: 'closes',
    lines: [{ key: 'place', head, tone: 'burden', rows: [] }], ...extra });
  const six = [
    reading('나스닥 100', 'ndx', 'breakdown', '추세 이탈', '추세 이탈'),
    reading('S&P 500', 'spx', 'breakdown', '추세 이탈', '추세 이탈'),
    reading('SOXX(ETF)', 'soxx', 'down', '하락 추세', '하락 추세'),
    reading('러셀 2000', 'rut', 'down', '하락 추세', '돌파 실패', { boundary: { state: 'failed' } }),
    reading('코스피', 'kospi', 'down', '하락 추세', '돌파 실패', { boundary: { state: 'failed' } }),
    reading('코스닥', 'kosdaq', 'down', '하락 추세', '하락 추세')
  ];

  // 1. The count line counts the words the cards show, not the moving-average trend under a boundary head.
  const line = charts.chartsConclusion(six);
  ok(line === '지수 6개 중 추세 이탈 2개, 하락 추세 2개, 돌파 실패 2개', 'v61.02 the index count line counts the card head words (돌파 실패 is not folded into 하락 추세)', line);

  // 2. A crossing up of an older line under a standing swing high reads the trend word on the card and in the count.
  const accepted = reading('러셀 2000', 'rut', 'down', '하락 추세', '돌파 수용', { boundary: { state: 'accepted' } });
  const head = typeof charts.cardHead === 'function' ? charts.cardHead(accepted, { field: 'rut', aboveHigh: false }) : null;
  ok(head?.word === '하락 추세' && charts.cardHead(accepted, { field: 'rut', aboveHigh: true })?.word === '돌파 수용', 'v61.02 one owner decides a card head against its swing high', JSON.stringify(head));
  ok(charts.chartsConclusion([accepted], { rows: [{ field: 'rut', aboveHigh: false }] }) === '지수 1개 중 하락 추세 1개', 'v61.02 the count line reads the same swing rule as the card');

  // 3. The screen reading validator blocks a count sentence that disagrees with the packet's counts.
  const { validateScreenReading, buildScreenPacket } = await load('scripts/lib/screen-reading.mjs');
  const packet = { screen: 'charts', basis: '2026-12-10', lines: ['지수 추세 집계: 지수 6개 중 추세 이탈 2개, 하락 추세 2개, 돌파 실패 2개'],
    stateCounts: [{ nouns: ['지수'], total: 6, counts: [['추세 이탈', 2], ['하락 추세', 2], ['돌파 실패', 2]], words: charts.CARD_HEAD_WORDS || [] }] };
  const issues = (text) => validateScreenReading(text, packet).issues.filter((issue) => issue.startsWith('state-count'));
  ok(issues('지수 6개 중 4개는 하락 추세, 2개는 추세 이탈이라 한쪽으로 모이지 않고 갈라져 있습니다.').includes('state-count:하락 추세 4≠2'),
    'v61.02 a count sentence that folds 돌파 실패 into 하락 추세 is a blocking fact error', JSON.stringify(validateScreenReading('지수 6개 중 4개는 하락 추세, 2개는 추세 이탈입니다.', packet).issues));
  ok(issues('지수 6개 중 네 개는 하락 추세입니다.').length === 1 && issues('지수 6개 중 상승 추세 1개입니다.').length === 1,
    'v61.02 a native numeral and a word the packet does not hold are counted too');
  ok(!issues('지수 6개 중 2개는 하락 추세, 2개는 돌파 실패, 2개는 추세 이탈로 갈라져 있습니다.').length
    && !issues('미국 지수 4개 중 3개는 하락 추세입니다.').length && !issues('지수 2개가 더 하락 추세로 바뀌면 판정이 내려갑니다.').length,
    'v61.02 the matching count, a subset of another total and a conditional clause pass');

  // 3b. The face never prints a sentence over three figures: the published text leaves it out (fxbond 12/11: five figures).
  const dense = '지수들은 50일선 아래에서 반등을 시도하고 있지만 아직 추세를 되찾지 못했습니다. 달러 지수 105.67은 20거래일 +2.7%로 부담 쪽이어서, 원/달러가 20거래일 +2% 이상으로 오르는지 봅니다. 다음 확인은 금리 결정 뒤 첫 거래일의 종가입니다.';
  const trimmed = validateScreenReading(dense, packet);
  ok(!trimmed.text.includes('105.67') && trimmed.text.includes('다음 확인은') && trimmed.warnings.includes('dense-sentence-dropped'),
    'v61.02 a published screen reading leaves out a sentence with more than three figures', trimmed.text);

  const { serverScreenReading, SCREEN_READING_SCHEMA } = await load('src/data/server-screen-readings.js');
  const oldReading = serverScreenReading({ _aioScreenReadings: { schemaVersion: SCREEN_READING_SCHEMA,
    readings: { signal: { status: 'verified', text: dense, basis: '2026-01-02' } } } }, 'signal');
  ok(oldReading?.text === trimmed.text, 'prior readings use the same sentence budget as newly published readings');

  // 4. Every packet that prints a count carries it typed: 기술적 분석 from the cards' heads, 시장 상태 from the axis tally.
  const { interpretationFromArtifacts } = await load('scripts/lib/market-interpretation-inputs.mjs');
  const { readHistoryRows } = await load('src/domain/market/indices/history-rows.js');
  const { crossConfirmation } = await load('src/domain/technical/index-read.js');
  const json = (file) => { try { return JSON.parse(readFileSync(path.join(root, file), 'utf8')); } catch (_) { return null; } };
  const history = readHistoryRows(json('public-data/history.json'));
  const interpretation = interpretationFromArtifacts({ data: json('public-data/data.json'), history, macroHistory: json('public-data/macro-history.json'),
    calendar: json('public-data/macro-calendar.json'), nowMs: Date.parse(`${history.at(-1)?.date}T23:30:00Z`) });
  const chartsPacket = buildScreenPacket('charts', interpretation);
  const face = typeof charts.cardHeadCounts === 'function' ? charts.cardHeadCounts(charts.indexChartReadings(history), crossConfirmation(history)) : null;
  ok(!!chartsPacket && JSON.stringify(chartsPacket.stateCounts?.[0]?.counts) === JSON.stringify(face?.counts)
    && chartsPacket.lines.includes(`지수 추세 집계: ${charts.chartsConclusion(charts.indexChartReadings(history), crossConfirmation(history))}`),
    'v61.02 the 기술적 분석 packet carries the counts of the card heads', JSON.stringify([chartsPacket?.stateCounts, face?.counts]));
  const signal = buildScreenPacket('signal', interpretation);
  const regime = interpretation?.regime;
  ok(!!signal && signal.stateCounts?.[0]?.total === (regime?.axes || []).filter((axis) => axis.id !== 'korea').length
    && signal.stateCounts[0].counts.find(([word]) => word === '부담')?.[1] === Number(regime?.counts?.burden || 0),
    'v61.02 the 시장 상태 packet carries the axis tally as typed counts', JSON.stringify(signal?.stateCounts));

  // 5. The AI's close rows are not in the boot graph: bootstrap reads them from the module the AI panel installs.
  const boot = readFileSync(path.join(root, 'src/app/bootstrap.js'), 'utf8');
  const chat = readFileSync(path.join(root, 'src/app/chat-globals.js'), 'utf8');
  // 6. One owner for an event's reading: 브리핑 (market) and 재무 공시 (company) print it; 뉴스 › 발표's cards do not repeat it.
  const briefs = readFileSync(path.join(root, 'src/ui/components/event-briefs.js'), 'utf8');
  ok(/withReading && !bodyOnly/.test(briefs) && /briefNode\(doc, brief, \{ sources, afterHours: root\?\._aioAfterHours \|\| null, reading: false \}\)/.test(briefs),
    'v61.02 뉴스 › 발표 brief cards leave the event reading to 브리핑 and 재무 공시');
  // 7. 주요's lede (news-head.js) follows the view: the shared head block hides it on 발표 and 속보.
  const news = readFileSync(path.join(root, 'src/ui/pages/news.js'), 'utf8');
  ok(/aio:pageViewChanged[\s\S]{0,200}page-market-news[\s\S]{0,300}node\.hidden = event\.detail\.view !== 'main'/.test(news), 'v61.02 뉴스 주요\'s lede is hidden on the other views');

  ok(!/from '\.\.\/ai\/context\/close-basis-evidence\.js'/.test(boot) && /import \* as closeBasisEvidence from '\.\.\/ai\/context\/close-basis-evidence\.js'/.test(chat)
    && /closeBasisEvidence, macroReleaseEvidence/.test(chat), 'v61.02 the close-basis evidence rows load with the AI panel, outside the boot module set');
}
