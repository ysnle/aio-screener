// 시장 폭 '몇 개 켜졌나': the source's four markers counted (two or more lit while the index rises is 겉은 건강, 안은 약화),
// a marker without its series is waiting and not counted, the equal-weight row stands beside the count.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { breadthMarkers, breadthMarkerFactLines } = await load('src/domain/market/breadth/breadth-markers.js');
  const { resolveMarketCalendarSession } = await load('src/domain/market/session/market-calendar.js');
  const days = [];
  for (let t = Date.parse('2026-08-03T12:00:00Z'); days.length < 40; t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10);
    if (resolveMarketCalendarSession({ market: 'US', date }).status === 'open') days.push(date);
  }
  // The index rises 0.2% a session; the A/D net, new highs, the Russell and the equal-weight are set per case.
  const rows = ({ adNet, highs, rutStep, rspStep, b200 = 65 }) => days.map((date, i) => ({ date, spx: 6000 * (1.002 ** i), rut: 2000 * (1 + rutStep) ** i, rsp: 180 * (1 + rspStep) ** i,
    advanceDecline: adNet, breadthNewHighs: highs(i), breadth200: b200 }));
  const sample = rows({ adNet: -40, highs: (i) => 120 - i, rutStep: 0.001, rspStep: 0.001 });
  const missing = (field, offset) => sample.map((row, i) => i === sample.length - offset ? { ...row, [field]: null } : row);
  for (const [field, offset, id] of [['advanceDecline', 7, 'ad-divergence'], ['breadthNewHighs', 21, 'highs-shrinking'], ['rut', 1, 'small-lag']]) {
    const mark = breadthMarkers(missing(field, offset))?.markers.find((row) => row.id === id);
    ok(mark && !mark.known && !mark.value, 'Missing session must not shift the comparison for ' + id);
  }
  ok(!breadthMarkers(missing('spx', 5)), 'A skipped index session must not stretch the window');
  ok(!breadthMarkers(missing('breadth200', 1)).b200, 'Do not present an earlier 200-day reading as current');
  const narrow = breadthMarkers(rows({ adNet: -40, highs: (i) => 120 - i, rutStep: 0.001, rspStep: 0.001 }));
  ok(narrow?.state === 'weak-inside' && narrow.lit === 3 && narrow.known === 3 && narrow.total === 4, `v60.71 three of the four markers lit while the index rises is 겉은 건강, 안은 약화: ${narrow?.state} ${narrow?.lit}/${narrow?.known}`);
  ok(narrow.markers.find((row) => row.id === 'sector-concentration').known === false, 'v60.71 the sector marker waits on its series and is not counted');
  ok(narrow.markers.find((row) => row.id === 'equal-weight-lag').lit === true && narrow.lit === 3, 'v60.71 the equal-weight row lights beside the count, not in it');
  const broad = breadthMarkers(rows({ adNet: 40, highs: (i) => 50 + i, rutStep: 0.003, rspStep: 0.003, b200: 72 }));
  ok(broad?.state === 'none' && broad.b200.level === 'broad', `v60.71 a rise the A/D line, new highs and small caps join reads no marker, 70% over the 200-day is broad: ${broad?.state} ${broad?.b200?.level}`);
  const one = breadthMarkers(rows({ adNet: 40, highs: (i) => 120 - i, rutStep: 0.003, rspStep: 0.003, b200: 45 }));
  ok(one?.state === 'some' && one.lit === 1 && one.b200.level === 'narrow', 'v60.71 one marker lit is under the two-marker line; under 50% over the 200-day is narrow');
  const lines = breadthMarkerFactLines(narrow);
  ok(lines.length && !lines.some((line) => /1~2개 섹터|MTUM/.test(line)), 'v60.71 the AI fact lines leave the waiting markers out');
  // v60.72: the 시장 폭 tab's head reads this function — its word, the count, each axis's markers with the numbers that
  // decided them, the condition that changes the word — and each evidence card carries its marker's state.
  ok(/1개 이하로 줄면/.test(narrow.flip) && /2개 이상이면/.test(broad.flip), `v60.72 the flip is the count's own line: ${narrow.flip} / ${broad.flip}`);
  ok(narrow.markers.find((row) => row.id === 'small-lag').card === 'rut' && /러셀 2000 20거래일/.test(narrow.markers.find((row) => row.id === 'small-lag').value), 'v60.72 a marker names its evidence card and its numbers');
  const cut = rows({ adNet: -40, highs: (i) => 120 - i, rutStep: 0.001, rspStep: 0.001 });
  ok(breadthMarkers(cut, { through: days[30] })?.asOf === days[30], 'v60.72 the read stands on the close it is given');
  const { createFakeDocument } = await load('scripts/lib/fake-dom.mjs');
  const { renderBreadthBoard, buildBreadthCards } = await load('src/ui/components/breadth-board.js');
  const doc = createFakeDocument();
  renderBreadthBoard({ documentRef: doc, root: { _aioHistory: cut } });
  ok(doc.getElementById('breadth-read').textContent.startsWith('겉은 건강, 안은 약화'), `v60.72 the head line is the marker count: ${doc.getElementById('breadth-read').textContent}`);
  const items = [];
  const walk = (node) => { if (!node) return; if (node.dataset?.marker) items.push(node.dataset.marker); (node.children || []).forEach(walk); };
  walk(doc.getElementById('breadth-markers'));
  ok(items.includes('ad-divergence') && items.includes('small-lag') && !items.includes('quality') && !items.includes('sector-concentration'), `v60.72 the head shows the known markers only: ${items.join(',')}`);
  const cards = buildBreadthCards(cut);
  ok(['rut', 'rsp'].every((id) => cards.find((card) => card.id === id)?.series.length > 20), 'v60.72 the small-cap and equal-weight lines are drawn from the closes history.json carries');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  await run({ root, load: (rel) => import(pathToFileURL(path.join(root, rel)).href), fail: (msg) => { throw new Error(msg); } });
  console.log('unit-cases breadth-markers: PASS');
}
