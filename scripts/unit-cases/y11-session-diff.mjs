// v61.04 지난 세션 비교: what entered and left a screen between two completed sessions this browser viewed. The diff is
// an exact partition of the union (universe changes apart), it refuses to compare across definitions, models, markets or
// a session that is not later, the pair store rotates only on a newer session and drops the least recently viewed screen
// past its bound, and the flipped condition is the engine's own leaf, with values only when both sessions kept them.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// A small IndexedDB: one database map, stores keyed by keyPath, requests answered on a microtask, a transaction completes
// once no request is left (values are cloned in and out as the real store does).
export function fakeIndexedDB() {
  const databases = new Map();
  const transaction = (db) => {
    let pending = 0;
    let done = false;
    const tx = { oncomplete: null, onerror: null, onabort: null, abort() { done = true; tx.onabort?.(); } };
    const settle = () => setTimeout(() => { if (!done && pending === 0) { done = true; tx.oncomplete?.(); } }, 0);
    const request = (op) => {
      const req = { result: undefined, onsuccess: null };
      pending += 1;
      queueMicrotask(() => { req.result = op(); req.onsuccess?.(); pending -= 1; if (!pending) settle(); });
      return req;
    };
    tx.objectStore = (name) => {
      const rows = db.stores.get(name);
      const keyPath = db.keyPaths.get(name);
      return {
        get: (key) => request(() => (rows.has(key) ? structuredClone(rows.get(key)) : undefined)),
        put: (value) => request(() => { rows.set(value[keyPath], structuredClone(value)); return value[keyPath]; }),
        delete: (key) => request(() => { rows.delete(key); }),
        getAll: () => request(() => [...rows.values()].map((value) => structuredClone(value)))
      };
    };
    return tx;
  };
  return {
    databases,
    open(name, requested) {
      const req = { result: null };
      queueMicrotask(() => {
        let db = databases.get(name);
        const version = requested ?? (db?.version || 1);
        const upgrade = !db || db.version < version;
        if (!db) databases.set(name, (db = { version, stores: new Map(), keyPaths: new Map() }));
        req.result = {
          objectStoreNames: { contains: (store) => db.stores.has(store) },
          createObjectStore: (store, { keyPath }) => { db.stores.set(store, new Map()); db.keyPaths.set(store, keyPath); },
          transaction: () => transaction(db),
          close() {}
        };
        if (upgrade) { db.version = version; req.onupgradeneeded?.(); }
        req.onsuccess?.();
      });
      return req;
    }
  };
}

export default async function run({ load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const { sessionSnapshot, diffSessions, rotateSessionPair, screenModelFingerprint } = await load('src/domain/screener/session-diff.js');
  const { createScreenerSessionStore, screenerSessionStoreFor, sessionPairKey } = await load('src/storage/screener-sessions.js');
  const { createScreenDefinition } = await load('src/data/contracts/screener.js');
  const { flipText, transitionText, sessionCounts } = await load('src/ui/pages/screener/session-compare.js');

  const definition = createScreenDefinition({ screenId: 'y11', name: '시험', filtersAST: { type: 'and', children: [
    { type: 'range', field: 'price.ret3m', min: 0, nullPolicy: 'unknown' }, { type: 'range', field: 'price.rsi14', max: 70, nullPolicy: 'unknown' }] } });
  const ranked = createScreenDefinition({ screenId: 'y11r', name: '순위', filtersAST: { type: 'range', field: 'rank', min: 60, nullPolicy: 'unknown' } });
  const row = (sym, ret3m, rsi) => ({ sym, market: 'US', ret3m, rsi });
  const snap = (rows, sessionDate, extra = {}) => sessionSnapshot({ definition, rows, market: 'US', sessionDate, ...extra });
  // Session one → session two: AAA keeps passing, BBB falls out on the 3-month return, CCC enters, DDD loses its RSI,
  // EEE is judged again after a missing input and fails, FFF keeps failing, GGG leaves the universe, HHH joins it.
  const before = snap([row('AAA', 5, 50), row('BBB', 4.2, 55), row('CCC', -2, 60), row('DDD', 3, 40), row('EEE', null, 50), row('FFF', -5, 80), row('GGG', 1, 50)], '2026-12-10');
  const after = snap([row('AAA', 6, 52), row('BBB', -1.3, 55), row('CCC', 2.5, 61), row('DDD', 3, null), row('EEE', -1, 50), row('FFF', -6, 81), row('HHH', 2, 30)], '2026-12-11');
  const diff = diffSessions(before, after);
  const names = (list) => list.map((entry) => entry.symbol || entry).sort().join(',');
  ok(diff.comparable && diff.prevSession === '2026-12-10' && diff.curSession === '2026-12-11', 'v61.04 session diff: two later sessions of one screen compare', JSON.stringify(diff.why));
  ok(names(diff.entered) === 'CCC' && names(diff.left) === 'BBB' && names(diff.toUnknown) === 'DDD' && names(diff.fromUnknown) === 'EEE' && names(diff.kept) === 'AAA,FFF',
    'v61.04 session diff: entered, left, toUnknown, fromUnknown and kept are the engine verdicts', JSON.stringify({ e: names(diff.entered), l: names(diff.left), u: names(diff.toUnknown), f: names(diff.fromUnknown), k: names(diff.kept) }));
  ok(diff.universe.added.join() === 'HHH' && diff.universe.removed.join() === 'GGG', 'v61.04 session diff: a symbol in one universe only is listed apart, not entered or left');
  const union = new Set([...Object.keys(before.symbols), ...Object.keys(after.symbols)]);
  const parts = [...diff.entered, ...diff.left, ...diff.toUnknown, ...diff.fromUnknown].map((entry) => entry.symbol).concat(diff.kept, diff.universe.added, diff.universe.removed);
  ok(parts.length === union.size && new Set(parts).size === union.size, 'v61.04 session diff: the transitions partition the union exactly');
  ok(before.symbols.BBB[0] === 'pass' && after.symbols.BBB[0] === 'fail' && after.symbols.BBB[1] === 'price.ret3m:range' && after.symbols.DDD[1] === 'price.rsi14:missing',
    'v61.04 session snapshot: a non-pass row keeps the engine reason id', JSON.stringify([after.symbols.BBB, after.symbols.DDD]));

  // The flipped condition is the leaf that turned over, with the value then and now.
  const left = diff.left[0];
  ok(left.flips.length === 1 && left.flips[0].leaf.field === 'price.ret3m' && left.flips[0].from === 4.2 && left.flips[0].to === -1.3, 'v61.04 session diff: a left row names the leaf that failed with its values', JSON.stringify(left.flips));
  ok(flipText(left.flips[0]) === '3개월 수익률 4.2% → -1.3%, 기준 0% 이상', 'v61.04 session line: the flipped condition reads value then → now and the threshold', flipText(left.flips[0]));
  ok(transitionText('entered', diff.entered[0]) === '3개월 수익률 -2% → 2.5%, 기준 0% 이상', 'v61.04 session line: an entered row names the condition it now meets', transitionText('entered', diff.entered[0]));
  ok(transitionText('unknown', diff.toUnknown[0]) === '자료 부족 — RSI(14)', 'v61.04 session line: a row that lost an input names the input, not a condition it failed', transitionText('unknown', diff.toUnknown[0]));
  const bare = { ...before, symbols: Object.fromEntries(Object.entries(before.symbols).map(([symbol, entry]) => [symbol, entry.slice(0, 3)])) };
  const bareFlip = diffSessions(bare, after).left[0].flips[0];
  ok(!bareFlip.valuesKnown && flipText(bareFlip) === '3개월 수익률 기준 0% 이상', 'v61.04 session line: a value the previous session did not keep is not invented; the condition alone is said', flipText(bareFlip));
  const counts = sessionCounts(diff);
  ok(counts.entered.length === 1 && counts.left.length === 1 && counts.unknown.length === 1, 'v61.04 session line: the three counts are new passes, pass→fail and pass→unknown');

  // Not comparable: another definition, model, market, the same session, an older session; nothing to diff without the rank model.
  const other = sessionSnapshot({ definition: createScreenDefinition({ screenId: 'y11b', filtersAST: { type: 'range', field: 'price.ret3m', min: 1, nullPolicy: 'unknown' } }), rows: [row('AAA', 5, 50)], market: 'US', sessionDate: '2026-12-11' });
  ok(diffSessions(before, other).why === 'definition', 'v61.04 session diff: another definition is not compared');
  ok(diffSessions(before, { ...after, modelFingerprint: 'x' }).why === 'model', 'v61.04 session diff: another model is not compared');
  ok(diffSessions(before, { ...after, market: 'KR' }).why === 'market', 'v61.04 session diff: another market is not compared');
  ok(diffSessions(before, { ...after, sessionDate: '2026-12-10' }).why === 'same-session', 'v61.04 session diff: the same session is not compared');
  ok(diffSessions(after, before).why === 'older-session', 'v61.04 session diff: an older session is not compared');
  ok(sessionSnapshot({ definition: ranked, rows: [row('AAA', 1, 1)], market: 'US', sessionDate: '2026-12-11' }) === null, 'v61.04 session snapshot: a screen that reads the rank needs the ranking identity');
  // A market holiday is no session: no snapshot is taken on it, and one stored before the calendar check is not compared.
  ok(snap([row('AAA', 5, 50)], '2026-12-25') === null && snap([row('AAA', 5, 50)], '2026-12-24') !== null, 'v61.05 session snapshot: a date the exchange is closed (12/25) is not a session');
  ok(diffSessions({ ...before, sessionDate: '2026-11-26' }, after).why === 'not-session', 'v61.05 session diff: a stored snapshot dated on a holiday (Thanksgiving) is not compared', diffSessions({ ...before, sessionDate: '2026-11-26' }, after).why);
  ok(screenModelFingerprint(ranked, 'm1') !== screenModelFingerprint(ranked, 'm2') && screenModelFingerprint(definition, 'm1') === screenModelFingerprint(definition, 'm2'),
    'v61.04 session snapshot: the ranking model is part of the identity only when a condition reads the rank');

  // Pair rotation rules.
  const s = (date, tag = '') => ({ ...before, sessionDate: date, tag });
  let pair = rotateSessionPair(null, s('2026-12-09'));
  pair = rotateSessionPair(pair, s('2026-12-09', 'again'));
  ok(pair.previous === null && pair.current.tag === 'again', 'v61.04 session pair: the same session viewed twice does not rotate');
  pair = rotateSessionPair(pair, s('2026-12-10'));
  pair = rotateSessionPair(pair, s('2026-12-10', 'republished'));
  ok(pair.previous.sessionDate === '2026-12-09' && pair.current.tag === 'republished', 'v61.04 session pair: a republished session replaces the current one, never the previous');
  pair = rotateSessionPair(pair, s('2026-12-11'));
  ok(pair.previous.sessionDate === '2026-12-10' && pair.current.sessionDate === '2026-12-11', 'v61.04 session pair: a third session evicts the oldest');
  ok(rotateSessionPair(pair, s('2026-12-08')) === pair, 'v61.04 session pair: an older session leaves the pair alone');

  // The store over a fake IndexedDB: the same rules through a transaction, then the LRU bound.
  let clock = 0;
  const indexedDB = fakeIndexedDB();
  const store = createScreenerSessionStore({ indexedDB, limit: 3, now: () => (clock += 1) });
  await store.remember(s('2026-12-09'));
  let kept = await store.remember(s('2026-12-09', 'again'));
  ok(kept.previous === null && kept.current.tag === 'again', 'v61.04 session store: the same session viewed twice does not rotate');
  kept = await store.remember(s('2026-12-10'));
  kept = await store.remember(s('2026-12-10', 'republished'));
  ok(kept.previous.sessionDate === '2026-12-09' && kept.current.tag === 'republished', 'v61.04 session store: a republished session replaces the current one');
  kept = await store.remember(s('2026-12-11'));
  ok(kept.previous.sessionDate === '2026-12-10' && diffSessions(kept.previous, { ...after, sessionDate: '2026-12-11' }).comparable, 'v61.04 session store: a third session evicts the oldest and the kept pair diffs');
  const keyed = (hash) => ({ ...before, definitionHash: hash });
  for (const hash of ['h2', 'h3', 'h4']) await store.remember(keyed(hash));
  ok(await store.read(sessionPairKey(before)) === null && (await store.read('h4|US'))?.current && (await store.read('h2|US'))?.current, 'v61.04 session store: past the bound the least recently viewed screen goes');
  ok(indexedDB.databases.has('aio-screener-sessions') && !indexedDB.databases.has('aio-screener-runs'), 'v61.04 session store: its own database, the run archive untouched');
  const bareDb = fakeIndexedDB();
  bareDb.databases.set('aio-screener-sessions', { version: 1, stores: new Map(), keyPaths: new Map() });
  const repaired = await createScreenerSessionStore({ indexedDB: bareDb }).remember(before).catch(() => null);
  ok(repaired?.current && bareDb.databases.get('aio-screener-sessions').version === 2, 'v61.04 session store: a database without its stores is opened one version up and used');
  const absent = screenerSessionStoreFor({});
  let refused = false;
  try { await absent.remember(before); } catch (_) { refused = true; }
  ok(!absent.available && refused, 'v61.04 session store: without IndexedDB the store is unavailable and the feature stays absent');

  // Property: random pass sets over random universes — the counts always sum to the union, with no symbol twice.
  let seed = 7;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const states = ['pass', 'fail', 'unknown'];
  let worst = null;
  for (let trial = 0; trial < 300 && !worst; trial += 1) {
    const universe = Array.from({ length: 5 + Math.floor(random() * 60) }, (_, i) => `S${i}`);
    const side = (date) => ({ ...before, sessionDate: date, symbols: Object.fromEntries(universe.filter(() => random() > 0.1).map((symbol) => [symbol, [states[Math.floor(random() * 3)], null, [], []]])) });
    const a = side('2026-12-10');
    const b = side('2026-12-11');
    const d = diffSessions(a, b);
    const all = new Set([...Object.keys(a.symbols), ...Object.keys(b.symbols)]);
    const listed = [...d.entered, ...d.left, ...d.toUnknown, ...d.fromUnknown].map((entry) => entry.symbol).concat(d.kept, d.universe.added, d.universe.removed);
    const passNow = Object.entries(b.symbols).filter(([symbol, entry]) => entry[0] === 'pass' && a.symbols[symbol]).length;
    const passThen = Object.entries(a.symbols).filter(([symbol, entry]) => entry[0] === 'pass' && b.symbols[symbol]).length;
    const keptPass = d.kept.filter((symbol) => b.symbols[symbol][0] === 'pass').length;
    if (listed.length !== all.size || new Set(listed).size !== all.size || passNow !== keptPass + d.entered.length || passThen !== keptPass + d.left.length + d.toUnknown.filter((entry) => entry.from === 'pass').length) worst = { trial, listed: listed.length, union: all.size };
  }
  ok(!worst, 'v61.04 session diff property: over random pass sets the counts sum to the universe and the passed sets balance', JSON.stringify(worst));

  // Failure inputs: a value of 0 is a value (it meets "0% 이상"), a blank cell is a missing input, never a 0; and the
  // session before a market holiday compares with the session after it (Thanksgiving 11/26 has no close).
  const edgeBefore = snap([row('ZER', 0, 50), row('BLK', '', 50), row('WAS', 5, 50)], '2026-11-25');
  const edgeAfter = snap([row('ZER', -0.1, 50), row('BLK', 3, 50), row('WAS', '', 50)], '2026-11-27');
  ok(edgeBefore.symbols.ZER[0] === 'pass' && edgeBefore.symbols.BLK[0] === 'unknown' && edgeBefore.symbols.BLK[1] === 'price.ret3m:missing',
    'v61.05 session snapshot: 0 passes "0% 이상" and a blank value is a missing input', JSON.stringify([edgeBefore.symbols.ZER, edgeBefore.symbols.BLK]));
  const edge = diffSessions(edgeBefore, edgeAfter);
  ok(edge.comparable && edge.prevSession === '2026-11-25' && edge.curSession === '2026-11-27', 'v61.05 session diff: the sessions either side of a market holiday compare', JSON.stringify(edge.why));
  ok(names(edge.left) === 'ZER' && names(edge.entered) === 'BLK' && names(edge.toUnknown) === 'WAS',
    'v61.05 session diff: 0 → -0.1 leaves, blank → 3 enters, a value → blank is 자료 부족 (not a 0 that fails)', JSON.stringify({ l: names(edge.left), e: names(edge.entered), u: names(edge.toUnknown) }));
  ok(transitionText('unknown', edge.toUnknown[0]) === '자료 부족 — 3개월 수익률', 'v61.05 session line: a value that became blank names the input', transitionText('unknown', edge.toUnknown[0]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  await run({ root, load: (rel) => import(pathToFileURL(path.join(root, rel)).href), fail: (msg) => { throw new Error(msg); } });
  console.log('unit-cases y11-session-diff: PASS');
}
