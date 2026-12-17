// The cause model (src/domain/market/day/day-cause.js): a release is put on the move only when the same session's
// yields went its way; an opinion, a rumour, a variable cited both ways and a headline riding a held release are no
// catalyst and no face report; a flat theme with one sub-theme against the rest is that sub-theme's move.
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, dirname } from 'node:path';

const D = '2026-10-14';
const px = (asset, change, unit = 'pct', date = D, label = asset) => ({ id: `price:${asset}:${date}`, kind: 'price', asset, label, date, change, unit, changeUnit: unit, materiality: 40, rank: 'major' });
const head = (id, title, wordTopics, more = {}) => ({ id, kind: 'headline', title, titleKo: `제목 ${id}`, date: D, rank: 'lead', materiality: 60, subjects: [], wordTopics, ...more });
const cpi = { id: 'release:cpi', kind: 'release', label: 'CPI', date: D, actual: 0.4, forecast: 0.3, unit: '%', topics: ['macro', 'inflation'] };

function ledger({ tnx = -5, dgs2 = -4, dgs2Date = D, extra = [], links = [] } = {}) {
  const facts = [px('spx', -1.2, 'pct', D, 'S&P 500'), px('tnx', tnx, 'bp', D, '미국 10년 금리'), px('dgs2', dgs2, 'bp', dgs2Date, '미국 2년 금리'), cpi,
    { id: `stock:MU:${D}`, kind: 'stock-move', subjects: ['MU'], label: 'Micron', date: D, change: -6, indexBp: -4, materiality: 50, rank: 'lead' },
    { id: `stock:NVDA:${D}`, kind: 'stock-move', subjects: ['NVDA'], label: 'Nvidia', date: D, change: -3, indexBp: -22, materiality: 55, rank: 'lead' }, ...extra];
  return { sessions: { us: D }, facts, links, indexSplit: { date: D, coverage: 99, total: -1.2, sectors: [{ sector: 'Technology', weight: 33, contribution: -0.9, change: -2.7 }, { sector: 'Energy', weight: 3, contribution: 0.02, change: 0.6 }] } };
}
const toSpx = (id) => ({ from: id, to: `price:spx:${D}`, basis: 'topic' });

export default async function run({ load, fail }) {
  const { dayCause, sessionCatalysts, sessionDivergences, unattributedHeadlines, CAUSE_WORDS } = await load('src/domain/market/day/day-cause.js');
  const { buildDayAccount } = await load('src/domain/briefing/day-account.js');

  // 1. A hot CPI with the 2- and 10-year both lower: held, and the sector that carried the fall is the other candidate.
  const heads = [head('h-cpi', 'Stocks fall after hotter-than-expected CPI', ['inflation']), head('h-oil-up', 'Stocks slide as oil prices rise', ['energy']),
    head('h-oil-down', 'Wall Street drops as crude slides', ['energy']), head('h-says', 'Nvidia CEO says AI demand is insatiable in interview', ['ai-semis'], { subjects: ['NVDA'] }),
    head('h-plain', 'Micron cuts memory outlook', ['earnings'], { subjects: ['MU'] })];
  const links = [...['h-cpi', 'h-oil-up', 'h-oil-down'].map(toSpx), { from: 'h-says', to: `stock:NVDA:${D}`, basis: 'subject' }, { from: 'h-plain', to: `stock:MU:${D}`, basis: 'subject' }];
  const cold = ledger({ extra: heads, links });
  const model = dayCause(cold, D);
  const reason = (actual, forecast) => dayCause({ ...cold, facts: [{ ...cpi, topics: ['macro'], actual, forecast }] }, D).candidates.find(row => row.kind === 'release')?.reason;
  if (reason(0, 0) !== 'in-line' || reason(0, -0.1) !== 'direction-unknown' || reason(0, null) !== 'no-forecast') fail('separate zero, absent forecast and unknown rate direction');
  const release = model.candidates.find((row) => row.kind === 'release');
  if (release?.result !== 'held' || release.reason !== 'rates-against') fail(`hot CPI with both yields lower must be held as rates-against, got ${release?.result}/${release?.reason}`);
  if (release.checks[0].legs.map((leg) => leg.asset).join() !== 'tnx,dgs2') fail('the rates check reads the 10-year and the 2-year of the release session');
  if (release.alternative?.id !== 'sector:Technology') fail(`a held release names the sector that carried the fall, got ${release.alternative?.id}`);

  // 2. The catalysts (the 오늘 face line) drop the headline riding the held release, the variable cited both ways and the
  //    interview remark; the plain report stays.
  const picked = sessionCatalysts(cold, D, { max: 9 }).items.map((item) => item.id);
  if (picked.join() !== 'h-plain') fail(`catalysts must be only the attributed headline, got ${picked.join()}`);
  const byId = new Map(model.candidates.map((row) => [row.id, row]));
  const expect = { 'h-cpi': ['held', 'release-held'], 'h-oil-up': ['excluded', 'two-way'], 'h-oil-down': ['excluded', 'two-way'], 'h-says': ['held', 'opinion'], 'h-plain': ['attributed', 'reported'] };
  for (const [id, [result, reason]] of Object.entries(expect)) if (byId.get(id)?.result !== result || byId.get(id)?.reason !== reason) fail(`${id}: want ${result}/${reason}, got ${byId.get(id)?.result}/${byId.get(id)?.reason}`);

  // 3. The falsifier: yields up with the hot print attribute it; a 2-year of another day is no leg (no neighbour value).
  const hot = dayCause(ledger({ tnx: 6, dgs2: 5, dgs2Date: '2026-10-13' }), D).candidates.find((row) => row.kind === 'release');
  if (hot?.result !== 'attributed' || hot.checks[0].legs.length !== 1) fail('yields up on a hot print attribute the move, and the 2-year of another day is left out');
  if (!/^10\/14 CPI 0\.4%\(예상 0\.3%\), 미국 10년 금리 \+6bp$/.test(hot.said.text)) fail(`release figures with the 10-year only, got "${hot.said.text}"`);
  // One oil headline alone is one-way and stays a catalyst.
  const oneWay = ledger({ tnx: 6, extra: [head('h-oil-up', 'Stocks slide as oil prices rise', ['energy'])], links: [toSpx('h-oil-up')] });
  if (sessionCatalysts(oneWay, D).items[0]?.id !== 'h-oil-up') fail('a variable cited one way is still a catalyst');

  // 4. A flat chip theme with memory alone down is memory's move, not the theme's; same-sign parts are the theme's.
  const theme = (parts, change = -0.2) => ({ id: `group:theme:semiconductor:${D}`, kind: 'group-move', group: 'theme:semiconductor', label: '반도체', date: D, change, rank: 'minor', materiality: 20, members: [], leaders: [], parts });
  const lone = dayCause(ledger({ extra: [theme([{ name: '메모리', change: -3.1 }, { name: '비메모리', change: 0.8 }, { name: 'AI 수요처', change: 0.5 }])] }), D).candidates.find((row) => row.kind === 'group');
  if (lone?.reason !== 'part-only' || lone.checks[0].part !== '메모리') fail(`flat theme with one sub-theme against the rest is part-only, got ${lone?.reason}`);
  const spread = dayCause(ledger({ extra: [theme([{ name: '메모리', change: -3.1 }, { name: '비메모리', change: -0.8 }])] }), D).candidates.find((row) => row.kind === 'group');
  if (spread) fail('a minor theme whose parts all fell is no cause candidate');

  // 5. The divergence rows are the model's: the hot-print/10-year row still fires with both figures.
  if (sessionDivergences(cold, D).map((row) => row.id).join() !== 'hot-inflation-yields-down') fail('the divergence rows come from the cause model unchanged');

  // 6. A held headline is never a move's face report (브리핑·오늘 관련 보도).
  const face = ledger({ extra: [head('h-rumor', 'Nvidia shares fall on report it may be considering a deal', ['ai-semis'], { subjects: ['NVDA'], titleKo: '엔비디아 하락, 인수 검토 중인 것으로 알려졌다', at: `${D}T15:00:00Z` })],
    links: [{ from: 'h-rumor', to: `stock:NVDA:${D}`, basis: 'subject' }] });
  face.facts.find((fact) => fact.id === `stock:NVDA:${D}`).explainedBy = ['subject'];
  const story = buildDayAccount(face).stories.find((row) => row.id === `story:stock:NVDA:${D}`);
  if (!story) fail('the NVDA move is told as a story');
  if (story.report) fail(`an unconfirmed report is not the move's face report, got "${story.report.title}"`);

  // 7. A question, an explainer or a session check-in tells no event: held as 해설·요약, never a catalyst; a plain report
  //    of the same day (an English statement with a Korean translation) stays attributed.
  const explain = [
    head('h-roundup', 'Here are the top analyst calls: Company A, Company B and more', ['ai-semis']),
    head('h-why', 'Why is Coherent stock surging today?', ['ai-semis'], { titleKo: '코어런트 주가가 오늘 급등하고 있는 이유는 무엇일까' }),
    head('h-midday', 'Stock Market Midday, Nov. 27: Tech Stocks Recover and Amazon Posts Black Friday Gains', ['ai-semis'], { titleKo: '주식시장 중간 점검, 11월 27일: 기술 주가 회복, 아마존 블랙 프라이데이 실적 상승' }),
    head('h-can', 'Can Record Black Friday Spending Lift Amazon Stock?', ['consumer'], { titleKo: '블랙 프라이데이 역대 최고 매출이 아마존 주가를 끌어올릴 수 있을까' }),
    head('h-ko-why', 'Seagate Technology stock surges', ['ai-semis'], { titleKo: '시게이트테크놀로지 주가가 오늘 왜 급등하고 있는가' }),
    head('h-fed', 'Fed raises rates by 25bp', ['rates'], { titleKo: '연준, 기준금리 0.25%p 인상' }),
    head('h-curbs', 'Nvidia shares fall after export curbs', ['ai-semis'], { subjects: ['NVDA'], titleKo: '엔비디아 주가, 수출 규제 뒤 하락' }),
    head('h-statement', 'China’s Cabinet Stresses Market Support in Rare Midday Statement', ['china'], { titleKo: '중국 내각, 드문 낮 시간에 시장 지원 강조' }),
    head('h-distort', 'Amazon shares rise 2.96% as online shopping hits $7.1 billion', ['consumer'], { titleKo: '아마존 주가, 온라인 쇼핑이 71억 달러에 달해 2.96% 상승, 왜곡 없다' })
  ];
  const explainDay = ledger({ tnx: 6, extra: explain, links: explain.map((row) => (row.id === 'h-curbs' ? { from: row.id, to: `stock:NVDA:${D}`, basis: 'subject' } : toSpx(row.id))) });
  const explained = new Map(dayCause(explainDay, D).candidates.filter((row) => row.kind === 'headline').map((row) => [row.id, row]));
  for (const id of ['h-roundup', 'h-why', 'h-midday', 'h-can', 'h-ko-why']) {
    const row = explained.get(id);
    if (row?.result !== 'held' || row.reason !== 'explainer') fail(`v60.70 a question or session check-in is held as explainer: ${id} got ${row?.result}/${row?.reason}`);
  }
  for (const id of ['h-fed', 'h-curbs', 'h-statement', 'h-distort']) {
    const row = explained.get(id);
    if (row?.result !== 'attributed' || row.reason !== 'reported') fail(`v60.70 a plain report stays attributed: ${id} got ${row?.result}/${row?.reason}`);
  }
  if (CAUSE_WORDS.reason.explainer !== '해설·요약') fail('v60.70 the explainer hold has its one fixed word');
  const caught = sessionCatalysts(explainDay, D, { max: 9 }).items.map((item) => item.id);
  if (caught.some((id) => ['h-why', 'h-midday', 'h-can', 'h-ko-why'].includes(id))) fail(`v60.70 the catalyst line carries no held explainer, got ${caught.join()}`);
  if (!caught.includes('h-fed') || !caught.includes('h-curbs')) fail(`v60.70 the plain reports stay on the catalyst line, got ${caught.join()}`);
  const hidden = unattributedHeadlines(explainDay);
  if (!hidden.has('h-why') || hidden.has('h-fed')) fail('v60.70 an explainer is never a move\'s face report; a plain report can be');

  // 8. The board 오늘 shows under the session line: the attributed causes, the first of each kind before a second of any
  //    (what happened, then where the move sat), and the held/excluded ones with their words; a minor headline is not named.
  const { causeBoard, causeBoardFactLines, pullCandidates, CAUSE_EVENT_KINDS } = await load('src/domain/market/day/day-cause.js');
  const boardDay = ledger({ extra: [...heads, head('h-minor', 'Chip stocks slip', ['ai-semis'], { rank: 'minor', materiality: 90 })], links: [...links, toSpx('h-minor')] });
  const board = causeBoard(boardDay, D);
  if (board.attributed.map((row) => row.id).join() !== `h-plain,sector:Technology,stock:NVDA:${D}`) fail(`v60.71 cause board attributed: ${board.attributed.map((row) => row.id).join()}`);
  if (board.setAside.map((row) => `${row.id}:${row.result}:${row.reason}`).join() !== 'release:cpi:held:rates-against,h-cpi:held:release-held,h-oil-up:excluded:two-way')
    fail(`v60.71 cause board set aside: ${board.setAside.map((row) => `${row.id}:${row.reason}`).join()}`);
  if ([...board.attributed, ...board.setAside].some((row) => row.id === 'h-minor')) fail('v60.71 a minor headline is not on the board (the catalyst grade)');
  const quiet = causeBoard(explainDay, D, { kinds: CAUSE_EVENT_KINDS });
  if (quiet.setAside.some((row) => row.reason === 'explainer') || quiet.attributed.some((row) => !['release', 'headline'].includes(row.kind)) || !quiet.attributed.length)
    fail(`v60.71 the event board names no explainer and no where-kind: ${JSON.stringify(quiet.attributed.map((row) => row.id))} / ${JSON.stringify(quiet.setAside.map((row) => row.id))}`);
  const facts = causeBoardFactLines(board);
  // A pull prints its size beside the stock's or sector's own signed move, so a down day reads as down.
  if (facts.length !== 6 || facts[0] !== '원인 판정(귀속·보도): 10/14 “제목 h-plain”' || facts[1] !== '원인 판정(귀속·지수 기여): 10/14 기술 -2.7%(기여 0.9%p)'
    || facts[2] !== '원인 판정(귀속·지수 기여): 10/14 NVDA -3.0%(기여 0.22%p)' || !/^원인 판정\(보류·금리 반대\): 10\/14 CPI .*, 다른 후보 기술 -2\.7%\(기여 0\.9%p\)$/.test(facts[3]))
    fail(`v60.71 cause board fact lines: ${JSON.stringify(facts)}`);
  // The one pull rule (the KOSPI reads it too): the index's way, at least 5bp, the largest three.
  const pulls = pullCandidates([{ id: 'a', sym: 'A', bp: -30 }, { id: 'b', sym: 'B', bp: -4.9 }, { id: 'c', sym: 'C', bp: 12 }, { id: 'd', sym: 'D', bp: -6 }, { id: 'e', sym: 'E', bp: -8 }, { id: 'f', sym: 'F', bp: -5 }], { asOf: D, way: -1, index: '코스피' });
  if (pulls.map((row) => row.id).join() !== 'a,e,d' || pulls.some((row) => row.kind !== 'stock' || row.index !== '코스피')) fail(`v60.71 one pull rule: ${pulls.map((row) => row.id).join()}`);

  // v61.00 (12/4, 12/8, 12/11): a Korean index never carried a cause — inheritCauses gave one to US indices only. On the
  // first KRX session after a US session whose index moved past 1% the same way, the KOSPI/KOSDAQ fact takes the US
  // session's cause, marked as following it; another session, the other way or no US cause: none.
  const { inheritCauses } = await load('src/domain/market/day/facts.js');
  const { factReasonSaid } = await load('src/domain/market/day/move-reason.js');
  const usCause = { topic: 'ai-revenue', word: '오픈AI 매출 부진', reportId: 'h-oa', tickers: [], groups: [] };
  const krDay = (kospi, kosdaq, krDate = '2026-12-11', ndx = -3.25) => [
    { id: 'price:ndx:2026-12-10', kind: 'price', asset: 'ndx', date: '2026-12-10', change: ndx, rank: 'lead', cause: { ...usCause } },
    { id: `price:kospi:${krDate}`, kind: 'price', asset: 'kospi', date: krDate, change: kospi, rank: 'lead' },
    { id: `price:kosdaq:${krDate}`, kind: 'price', asset: 'kosdaq', date: krDate, change: kosdaq, rank: 'context' }];
  const after = krDay(-4.1, -3.2);
  inheritCauses(after, [], '2026-12-10');
  const kospiFact = after.find((fact) => fact.asset === 'kospi');
  if (kospiFact.cause?.topic !== 'ai-revenue' || kospiFact.cause.via !== 'price:ndx:2026-12-10' || kospiFact.cause.follows?.market !== 'us') fail(`v61.00 KOSPI after the US fall takes its cause, marked as following it: ${JSON.stringify(kospiFact.cause)}`);
  if (after.find((fact) => fact.asset === 'kosdaq').cause) fail('v61.00 a Korean index inside its usual range (context) takes no cause');
  if (factReasonSaid({ facts: after, links: [] }, kospiFact) !== '오픈AI 매출 부진 보도로 하락한 미국장을 따라 내렸습니다.') fail(`v61.00 the Korean cause is said as following the US session: ${factReasonSaid({ facts: after, links: [] }, kospiFact)}`);
  for (const [label, facts] of [['the other way', krDay(1.7, 1.3)], ['the same KST date (before the US session)', krDay(-4, -3, '2026-12-10')], ['a second KRX session after', krDay(-4, -3, '2026-12-14')], ['a US move under 1%', krDay(-4, -3, '2026-12-11', -0.6)]]) {
    inheritCauses(facts, [], '2026-12-10');
    if (facts.some((fact) => fact.asset === 'kospi' && fact.cause)) fail(`v61.00 no Korean cause on ${label}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
  await run({ root, load: (rel) => import(pathToFileURL(resolve(root, rel)).href), fail: (msg) => { throw new Error(msg); } });
  console.log('day-cause: ok');
}
