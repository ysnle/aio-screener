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
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  await run({ root, load: (rel) => import(pathToFileURL(path.join(root, rel)).href), fail: (msg) => { throw new Error(msg); } });
  console.log('unit-cases breadth-markers: PASS');
}
