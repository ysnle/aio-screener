// The 12/11 screen read after waves 1–2 (stream x5-screens): each case is a sentence or cell a screen printed on the
// 12/10 US / 12/11 KR data and the rule that now owns it.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
  const { createFakeDocument } = await import(pathToFileURL(path.join(root, 'scripts/lib/fake-dom.mjs')).href);
  const { claim } = await load('src/domain/shared/claim.js');
  const { isKindOnlyReason } = await load('src/domain/news/reason-text.js');
  const srcFiles = (dir) => readdirSync(path.join(root, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    return statSync(path.join(root, rel)).isDirectory() ? srcFiles(rel) : rel.endsWith('.js') ? [rel] : [];
  });
  const code = (rel) => read(rel).split('\n').filter((line) => !/^\s*(?:\/\/|\*|\/\*)/.test(line)).join('\n');

  // D1. 오늘 › 왜: "엔비디아 | AI 자금 조달 우려 … | 보도 | 외 5건" — a cell holding only "보도" and a count that did not say
  // what it counted. The reason carries its report link; the count names its kind.
  const words = await load('src/domain/market/day/company-event-words.js');
  ok(words.moreEventsText(5) === '같은 날 소식 5건 더' && words.moreEventsText(0) === '', 'v61.02 a row\'s other events are counted with what they are', words.moreEventsText(5));
  const home = await load('src/ui/components/home-face.js');
  const doc = createFakeDocument();
  const move = claim({ subject: 'stock:NVDA', measure: 'oneDayChange', asOf: '2026-12-10', figures: [{ value: -5.5, unit: 'pct', basis: 'oneDayChange', label: 'NVDA' }] });
  const li = home.whyRow(doc, { sym: 'NVDA', label: '엔비디아', what: { text: 'AI 자금 조달 우려와 금리 인상 우려 보도에 반도체 동반 하락' }, cause: { link: 'https://example.test/nvda', title: '엔비디아 5% 하락' },
    more: 5, moreText: words.moreEventsText(5), others: ['앤트로픽 계약·제휴'], move, change: -5.5 });
  const cells = li.children.map((child) => child.textContent);
  ok(!cells.some((text) => isKindOnlyReason(text)) && cells.includes('같은 날 소식 5건 더') && !cells.some((text) => /^외\s*\d+건$/.test(text)),
    'v61.02 오늘\'s why row prints no kind-only cell ("보도", "외 5건")', JSON.stringify(cells));
  ok(li.children.some((child) => child.tagName === 'A' && child.href === 'https://example.test/nvda' && /동반 하락$/.test(child.textContent)), 'v61.02 the report link rides on the reason\'s own words', JSON.stringify(cells));
  const { leaderEventRows } = await load('src/domain/market/day/company-events.js');
  ok(typeof leaderEventRows === 'function', 'v61.02 company-events loads');
  const counted = srcFiles('src/ui').filter((rel) => /외 \$\{row\.more\}건/.test(code(rel)));
  ok(!counted.length, 'v61.02 no face prints a why row\'s other events as a bare "외 n건"', counted.join(', '));

  // D2. 투자 심리: "같은 쪽이 아닌 지표신용 중립, 하이일드 스프레드 365bp" — label and facts read as one word, the spread in bp.
  const sentiment = await load('src/ui/components/sentiment-board.js');
  const sdoc = createFakeDocument();
  sentiment.paintCounter(sdoc, { kind: 'between', items: ['신용 중립, 하이일드 스프레드 365bp'] });
  const counter = sdoc.getElementById('sentiment-counter').textContent;
  ok(/^같은 쪽이 아닌 지표: 신용 중립/.test(counter) && /3\.65%p/.test(counter) && !/\dbp/.test(counter), 'v61.02 the 심리 counter line has a separator and prints the spread in %p', counter);
  const { openingStory } = await load('scripts/build-scenario-state.mjs');
  const story = openingStory({ available: true, asOf: '2026-12-10', diagnosis: { state: 'rotation', word: '쏠림 되돌림' },
    lines: [{ id: 'diagnosis', label: '쏠림 되돌림', said: { text: '나스닥 100이 고점 대비로 동일가중보다 11.8%p 더 내렸고 신용 스프레드는 365bp(12/9). 450bp를 넘으면 금융 불안형.' } }] }, '2026-12-10');
  ok(story?.lines?.[0] && !/\dbp/.test(story.lines[0].text) && /3\.65%p/.test(story.lines[0].text) && /4\.50%p/.test(story.lines[0].text), 'v61.02 the shell\'s first-painted opening line carries the face unit', story?.lines?.[0]?.text);

  const { researchReferenceBlock } = await load('src/ui/components/research-reference.js');
  const { claim: c2 } = await load('src/domain/shared/claim.js');
  ok(typeof c2 === 'function' && typeof researchReferenceBlock === 'function', 'v61.02 research reference painter loads');
  const bpPainters = { 'src/ui/components/regime-radar.js': /faceCreditTerms\(model\.lead\)/, 'src/ui/components/macro-crossroads.js': /faceCreditTerms\(text\)[\s\S]*faceCreditTerms\(item\.pricing\.text\)/,
    'src/ui/components/market-narratives.js': /faceCreditTerms\(scenario\.pricing\)/, 'src/ui/components/research-reference.js': /faceCreditTerms\(row\.value\.text\)[\s\S]*faceCreditTerms\(row\.change\.text\)/ };
  const unconverted = Object.entries(bpPainters).filter(([rel, re]) => !re.test(read(rel))).map(([rel]) => rel);
  ok(!unconverted.length, 'v61.02 the radar lead, scenario conditions and prices and researched spreads print in %p', unconverted.join(', '));

  // D3. AI readings printed the model's text raw: "신용 스프레드는 365bp로 중립", "인상 반영(+91bp)".
  const { renderScreenReading } = await load('src/ui/components/screen-reading.js');
  const { SCREEN_READING_SCHEMA } = await load('src/data/server-screen-readings.js');
  const rdoc = createFakeDocument();
  const text = '신용 스프레드는 365bp로 중립이고, 단기 금리는 인상 반영(+91bp)입니다. 350bp 아래로 줄면 양호, 450bp 이상이면 부담으로 읽습니다.';
  renderScreenReading({ documentRef: rdoc, root: { _aioScreenReadings: { schemaVersion: SCREEN_READING_SCHEMA, readings: { signal: { status: 'verified', text, basis: '2026-12-10' } } } }, screen: 'signal', shownBasis: '2026-12-10' });
  const painted = rdoc.getElementById('signal-screen-reading').textContent;
  ok(/3\.65%p/.test(painted) && /\+0\.91%p/.test(painted) && /3\.50%p/.test(painted) && !/\dbp/.test(painted), 'v61.02 a screen\'s AI reading prints spreads and rate changes in %p', painted);
  const painters = ['src/ui/components/market-investigation.js', 'src/ui/components/subject-reading.js', 'src/ui/components/screen-reading.js'];
  ok(painters.every((rel) => /aiReadingParagraph\(/.test(read(rel))) && /aiReadingFace\(verdict\)/.test(read('src/ui/components/home-face.js')),
    'v61.02 every AI block paints through the one AI reading painter (ai-reading-text.js)');

  // D4. 시장 폭: "12/10 하루는 S&P 500 종목의 6%가 올랐습니다(절반 미만)." — the word came from no band.
  const breadth = await load('src/ui/components/breadth-board.js');
  ok(breadth.sessionShareText(0.06, '2026-12-10', { sp500: true }) === '12/10 하루 오른 종목은 S&P 500 종목의 6%로 일부입니다.', 'v61.02 the day share\'s word is its band', breadth.sessionShareText(0.06, '2026-12-10', { sp500: true }));
  const bdoc = createFakeDocument();
  const share = bdoc.getElementById('breadth-session-share'); share.dataset.asOf = '2026-12-10';
  const tie = bdoc.getElementById('breadth-story'); tie.hidden = false; tie.dataset.tieAsOf = '2026-12-10';
  breadth.syncSessionShare(bdoc);
  const repeated = share.hidden;
  tie.dataset.tieAsOf = '2026-12-09'; breadth.syncSessionShare(bdoc);
  ok(repeated && !share.hidden, 'v61.02 the day share is said once: the head when it reads the same session, else its own line');

  // D5. "다음 확인" is the day's one item (schedule.js nextCheckFact); 매크로 and 금리와 환율 printed their own release under it.
  const OWNERS = { 'src/ui/components/home-face.js': /narrative\.nextFact/, 'src/ui/components/briefing-report.js': /narrative\.nextFact/, 'src/domain/market/story/day-narrative.js': /nextCheckFact/, 'src/domain/news/news-head.js': /nextCheckFact/ };
  const labelled = srcFiles('src').filter((rel) => rel !== 'src/domain/content/display-names.js' && /[`'"]다음 확인(?=[:은 ,])/.test(code(rel)));
  const strays = labelled.filter((rel) => !OWNERS[rel] || !OWNERS[rel].test(code(rel)));
  ok(!strays.length && labelled.length === Object.keys(OWNERS).length, 'v61.02 every face string starting "다음 확인" is printed by a nextCheckFact owner', `${strays.join(', ')} | ${labelled.join(', ')}`);
  const names = await load('src/domain/content/display-names.js');
  const { ratesWatchLine } = await load('src/ui/components/rate-hub.js');
  ok(ratesWatchLine([{ id: 'disinflation', ok: false, nextRelease: { label: '1/13(수) 22:30 KST CPI', atMs: Date.UTC(2027, 0, 13, 13, 30) } }]).startsWith(`${names.CROSSROAD_NAME}: 1/13`), 'v61.02 금리와 환율\'s release that can change its condition is its 다음 갈림길');

  // D6. 시장 상태 › 한국: the 12/11 -5.4% session was judged by a five-session won window that ended 12/10.
  const { crossReadings } = await load('src/domain/market/regime/cross-readings.js');
  const days = []; for (let t = Date.parse('2026-11-02T12:00:00Z'); days.length < 30; t += 86400000) { const d = new Date(t); if (d.getUTCDay() % 6) days.push(d.toISOString().slice(0, 10)); }
  const last = days.at(-1);
  const hist = days.map((date, i) => ({ date, kospi: date === last ? 5064.32 : 5300 + i, ...(date === last ? {} : { usdkrw: 1320 + i * 0.2 }) }));
  const stale = crossReadings({ history: hist }).find((row) => row.id === 'korea-won');
  ok(stale && stale.asOf === last && stale.face.startsWith(`${Number(last.slice(5, 7))}/${Number(last.slice(8, 10))} 코스피는 하루`) && !/차분|업종|함께 나온/.test(stale.face) && stale.map === null,
    'v61.02 a KOSPI session past the won\'s last close is never judged on the older won window', stale?.face);
  const observedAt = `${last}T06:40:00Z`; // 15:40 KST that session
  const live = crossReadings({ history: hist, wonQuote: { price: 1345, observedAt } }).find((row) => row.id === 'korea-won');
  ok(live && /원\/달러 \+\d\.\d%\(\d+\/\d+ 15:40 관측\)/.test(live.face) && /원화 약세와 주가 하락/.test(live.face), 'v61.02 the session\'s observed won reads the session itself, its time named', live?.face);

  // D7. 뉴스's head quoted one wire title ("인플레이션과 엔비디아, AI 자금 조달 우려") beside the ledger's cause on four screens.
  const { newsHeadLines } = await load('src/domain/news/news-head.js');
  const ledger = { sessions: { us: '2026-12-10' }, facts: [
    { kind: 'price', asset: 'spx', date: '2026-12-10', change: -2.91, cause: { topic: 'ai-funding', also: 'rate-hike', word: 'AI 자금 조달 우려와 금리 인상 우려' } },
    { kind: 'headline', date: '2026-12-10', score: 82, titleKo: '미국 주가, 인플레이션과 엔비디아, AI 자금 조달 우려로 하락하다' }] };
  const why = newsHeadLines(ledger, { nowMs: Date.parse('2026-12-11T00:00:00Z') })[0]?.said?.text || '';
  ok(why === '보도가 꼽은 지수 하락 이유는 AI 자금 조달 우려와 금리 인상 우려입니다.', 'v61.02 뉴스 quotes the ledger\'s cause of the session', why);

  // D8. 뉴스 › 속보: "반도체·AI 해외 보도" (a placeholder) stood as a headline; a glued half-translation went unmarked.
  const { koreanFaceTitle } = await load('src/domain/news/untranslated-title.js');
  const original = 'Board weighs catastrophic risk assessment, executive criticizes peers';
  const shown = koreanFaceTitle(original, { item: { title: original, titleKoFailed: true }, topic: '반도체·AI' });
  ok(shown === original, 'v61.02 a title that would say only its kind is never printed: the original stands', shown);
  const { lowQualityTranslation } = await load('src/domain/news/reason-text.js');
  ok(lowQualityTranslation('기본 위험: 사적 신용의 1,070억 달러 재재structuring 테스트 임박, 금리 상승', 'Default risk: Private credit\'s $107 billion refinancing test looms')
    && !lowQualityTranslation('Quest Diagnostics, OpenAI와의 계약으로 ChatGPT에 실험실 결과 연결', 'Quest Diagnostics links lab results to ChatGPT in OpenAI deal')
    && !lowQualityTranslation('블랙록의 리더, 연준 금리 인상과 인플레이션, AI capex에 대한 의견', 'BlackRock leader on Fed hikes, inflation and AI capex'), 'v61.02 a Latin fragment glued to Hangul marks a poor translation; a name with its particle does not');

  // D9. 브리핑 › 실적: "-0.1%장전 12/11 23:25" — the figure and its basis ran together for a screen reader.
  const report = await load('src/ui/components/briefing-report.js');
  const edoc = createFakeDocument();
  report.paintEarnings(edoc, [{ symbol: 'ORCL', name: '오라클', result: '매출 예상 하회', guidance: '', reaction: { value: '-0.1%', basis: '장전 12/11 23:25' } },
    { symbol: 'AVGO', name: '브로드컴', result: '매출 예상 상회', guidance: '', reaction: { value: '+1.2%', basis: '시간외 12/11 07:10' } }]);
  const cellsText = [];
  const walk = (node) => { if (node?.className === 'br-earnings__reaction') cellsText.push(node.textContent); (node?.children || []).forEach(walk); };
  walk(edoc.getElementById('briefing-earnings-table'));
  ok(cellsText[0] === '-0.1% 장전 12/11 23:25', 'v61.02 a table value and its basis are separate words', JSON.stringify(cellsText));
  const headline = '신규 서비스 출시';
  const linked = home.whyRow(createFakeDocument(), { sym: 'NVDA', label: '엔비디아', what: { text: '보도' }, cause: { title: headline, link: 'https://example.test/report' }, move, change: -5.5 });
  ok(linked.children.some((node) => node.tagName === 'A' && node.textContent === headline), 'A kind-only reason must give way to its actual report');
  const priced = home.whyRow(createFakeDocument(), { sym: 'ORCL', label: '오라클', what: { text: '장 마감 뒤 실적: 매출이 예상보다 낮음' }, move, change: -0.1, basis: '장전' });
  const num = priced.children.find((child) => child.className === 'home-why__num')?.textContent || '';
  ok(/% 장전$/.test(num), 'v61.02 오늘\'s why number and its basis are separate words', num);
}
