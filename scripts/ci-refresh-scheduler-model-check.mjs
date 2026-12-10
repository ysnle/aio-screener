// v59.59 (formal inventory C1, 2026-11-02): bounded exhaustive model check of the browser auto-refresh scheduler's pause
// state (src/app/refresh-scheduler.js). Every sequence of up to DEPTH events is replayed from a fresh install of the real
// module with a virtual clock and fetches that stay pending until the model resolves them.
//
// Events: 숨김 (visibilitychange, hidden), 복귀 (visible), 갱신 요청 (AIO.runScheduledRefresh({keys:['quotes']}) — the
// portfolio/screener retry, the AI ensure-fresh and the manual button all call it, and the retries can fire while
// the tab is hidden), 응답 (the oldest pending fetch resolves), 실패 (the oldest pending fetch answers { ok: false }),
// 타이머 (the earliest virtual timer fires; the virtual clock, which Date.now reads, moves to its due time).
// Clocks (src/app/refresh-session-policy.js): every sequence is replayed from two starts — '휴장' (Saturday
// 12:00 KST: no US or KR session for the whole bounded run) and '장중' (Tuesday 10:00 KST: the KR session is open).
// Invariants (checked after every event, once its microtasks settle):
//   R1 visible tab is not paused — while the tab is visible the scheduler's pause flag is off.
//   R2 visible tab keeps its timers — while visible, every task with an interval has a timer or a run in flight.
//   R3 hidden tab fetches nothing on its own — a timer firing while hidden starts no fetch.
//   R4 a closed market starts no session-bound fetch on its own — under the '휴장' clock a timer starts no KR batch
//      (fetchKrDynamicData, observed as its Naver collector call) and no snapshot re-read, and two timer-started quote
//      fetches are at least 30 minutes apart.
//   R5 consecutive failures back off — a timer-started quote, news or snapshot fetch after n failures in a row (any
//      caller's) comes no sooner than 85% (the jitter floor) of min(interval × min(2^n, 8), max(interval, 60 min)) after
//      the last failure; a success resets n. Before v60.99 retryCount was written and never read, so a down provider was
//      asked every interval for as long as the tab stayed open.
// Page entry (_aioRefreshPageData) is outside the explored events; one fixed scene below checks that a failed quote fetch
// is not retried by a second page entry 31 s later (the 30 s on-enter guard was the only limit before v60.99).
//
// KNOWN pins findings on the current code that are not fixed yet, by the scene of the trail; the gate fails on any other
// violation and on a KNOWN entry that no longer occurs. Self-check: each VARIANT removes one guard and must produce a
// violation outside KNOWN. When covered code changes: re-read this header against it, update the events and variants,
// run, then `--sync` (commit the covered change first).
// Out of scope: page on-enter refresh (_aioRefreshPageData), the 15% jitter values, task timeouts' error text, network.
import { importVariant, verifyCoverage } from './lib/model-check-kit.mjs';
import * as schedulerModule from '../src/app/refresh-scheduler.js';

const GATE = 'refresh-scheduler-model';
const MODULE = 'src/app/refresh-scheduler.js';
const DEPTH = Number(process.env.AIO_SCHEDULER_DEPTH || 6);
const fail = (message) => { throw new Error(`[${GATE}] ${message}`); };
const EVENTS = ['숨김', '복귀', '갱신 요청', '응답', '실패', '타이머'];
const FETCHERS = ['fetchLiveQuotes', 'fetchAllNews'];
const CLOCKS = { 휴장: Date.parse('2026-11-21T03:00:00Z'), 장중: Date.parse('2026-11-24T01:00:00Z') };
const CLOSED_QUOTE_GAP_MS = 30 * 60 * 1000;
// R5: the base interval of each task whose fetcher stub is the task's whole run (the KR batch wraps its collector).
const BASE_MS = { fetchLiveQuotes: 180000, fetchAllNews: 2700000, _aioReloadMarketSnapshot: 300000 };
const backoffFloorMs = (base, n) => 0.85 * Math.min(base * Math.min(2 ** n, 8), Math.max(base, 3600000));

// Fixed in v59.60 (first run 2026-11-02): runScheduledRefresh restored the pause flag it saw at its start, so a run begun
// while hidden that ended after the tab returned left a visible tab paused (trail 숨김 → 갱신 요청 → 복귀 → 응답) and
// every timer stopped without rescheduling. Add a row here only for a finding that cannot be fixed yet.
const KNOWN = [];
const knownKey = (row) => `${row.invariant}|${row.scene}`;

const VARIANTS = [
  { label: '갱신 종료 시 시작 시점 일시정지 값 복원(v59.60 이전)', replacements: [["_schedulerPaused = !!(typeof document !== 'undefined' && document.hidden);", '_schedulerPaused = true;']] },
  { label: '복귀 시 타이머 재시작 제거', replacements: [['      restartScheduler();\n      _lastVisibleTime = Date.now();', '      _lastVisibleTime = Date.now();']] },
  { label: '숨김 시 타이머 해제 제거', replacements: [['        if (cfg.timer) { clearTimeout(cfg.timer); cfg.timer = null; }\n      });\n      console.log(\'[AIO] Tab hidden', '      });\n      console.log(\'[AIO] Tab hidden']] },
  { label: '복귀 시 일시정지 해제 제거', replacements: [['    } else {\n      _schedulerPaused = false;\n      const elapsed', '    } else {\n      const elapsed']] },
  { label: '타이머가 장 시간 정책을 묻지 않음(v60.43 이전)', replacements: [['        if (_timedRunDue(key, cfg)) await _runScheduledTask(key, cfg, showError);', '        await _runScheduledTask(key, cfg, showError);']] },
  { label: '실패 뒤 기본 간격으로 재시도(v60.99 이전)', replacements: [['        arm(jitteredInterval(_backoffMs(cfg, cfg.interval)));', '        arm(jitteredInterval(cfg.interval));'], ['    if (_backingOff(cfg, cfg.interval, 1 - JITTER)) return false;\n', '']] },
  { label: 'ok:false 응답을 연속 실패로 세지 않음', replacements: [['        if (!resolved.skipped) cfg.retryCount = (cfg.retryCount || 0) + 1;\n', '']] }
];
const PAGE_ENTRY_VARIANT = { label: '페이지 진입이 실패한 태스크를 30초마다 재시도(v60.99 이전)', replacements: [["        if (!forceRefresh && _backingOff(cfg, _interval(key, cfg, 600000), 0.5)) return;\n", '']] };

// One mutable world the global stubs read, replaced for every replayed sequence.
let world = null;
const flush = async () => { for (let i = 0; i < 12; i += 1) await new Promise((resolve) => setImmediate(resolve)); };
const doc = { get hidden() { return world.hidden; }, addEventListener(type, fn) { if (type === 'visibilitychange') world.onVisibility = fn; }, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null };
const stubs = {
  document: doc, T: { COOLDOWN: 60000 }, updateDataStatus() {}, _aioRegisterTimer: () => 0, showDataError() {},
  setTimeout: (fn, ms) => { const id = ++world.seq; world.timers.set(id, { fn, at: world.now + (Number(ms) || 0), id }); return id; },
  clearTimeout: (id) => { world.timers.delete(id); }
};
const fetchStub = (name) => () => new Promise((resolve) => { world.pending.push({ resolve, name }); world.fetchesStarted += 1; world.started.push({ name, at: world.now }); });
globalThis._aioBootPhase = {}; // page entry reads the boot phase; quotes are ready in every scene
for (const name of FETCHERS) stubs[name] = fetchStub(name);
for (const [name, value] of Object.entries(stubs)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
const realConsoleLog = console.log;
const realDateNow = Date.now;

async function replay(install, trail, clock) {
  world = { hidden: false, onVisibility: null, seq: 0, now: CLOCKS[clock], timers: new Map(), pending: [], fetchesStarted: 0, started: [], streak: {}, failedAt: {} };
  const win = { AIO: {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    _aioReloadMarketSnapshot: fetchStub('_aioReloadMarketSnapshot'), fetchKrNaverQuotes: fetchStub('fetchKrDynamicData') };
  console.log = () => {};
  Date.now = () => world.now;
  try {
    install(win);
    win.startDataScheduler();
    const violations = [];
    let runStartedHidden = false;
    for (const event of trail) {
      if (event === '숨김') { world.hidden = true; world.onVisibility(); }
      else if (event === '복귀') { world.hidden = false; world.onVisibility(); }
      else if (event === '갱신 요청') { if (world.hidden) runStartedHidden = true; win.AIO.runScheduledRefresh({ keys: ['quotes'], reason: 'model-check' }).catch(() => {}); }
      else if (event === '응답') { const fetch = world.pending.shift(); if (fetch) { world.streak[fetch.name] = 0; fetch.resolve({ ok: true }); } }
      else if (event === '실패') {
        const fetch = world.pending.shift();
        if (fetch) { world.streak[fetch.name] = (world.streak[fetch.name] || 0) + 1; world.failedAt[fetch.name] = world.now; fetch.resolve({ ok: false, error: 'model failure' }); }
      }
      else {
        const next = [...world.timers.values()].sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (next) {
          world.timers.delete(next.id);
          world.now = next.at;
          const before = world.fetchesStarted;
          const startedBefore = world.started.length;
          next.fn();
          await flush();
          if (world.hidden && world.fetchesStarted > before) violations.push('R3');
          for (const row of world.started.slice(startedBefore)) {
            const n = world.streak[row.name] || 0;
            if (BASE_MS[row.name] && n > 0 && row.at - world.failedAt[row.name] < backoffFloorMs(BASE_MS[row.name], n)) violations.push('R5');
          }
          if (clock === '휴장') {
            for (const row of world.started.slice(startedBefore)) {
              const previousQuote = world.started.slice(0, world.started.indexOf(row)).filter((r) => r.name === 'fetchLiveQuotes').at(-1);
              if (row.name === 'fetchKrDynamicData' || row.name === '_aioReloadMarketSnapshot'
                || (row.name === 'fetchLiveQuotes' && previousQuote && row.at - previousQuote.at < CLOSED_QUOTE_GAP_MS)) violations.push('R4');
            }
          }
        }
      }
      await flush();
      if (!world.hidden) {
        if (win.AIO.getRefreshSchedulerAudit().paused) violations.push('R1');
        const idle = Object.entries(win.REFRESH_SCHEDULE).filter(([, cfg]) => cfg.fn && cfg.interval > 0 && !cfg.timer && !cfg._inFlight).map(([key]) => key);
        if (idle.length) violations.push('R2');
      }
      if (violations.length) return { invariants: [...new Set(violations)], scene: runStartedHidden ? 'run-started-hidden' : 'other' };
    }
    return null;
  } finally {
    console.log = realConsoleLog;
    Date.now = realDateNow;
  }
}

async function explore(install) {
  const found = new Map();
  let sequences = 0;
  for (const clock of Object.keys(CLOCKS)) {
    const walk = async (trail) => {
      if (trail.length) {
        sequences += 1;
        const result = await replay(install, trail, clock);
        if (result) {
          for (const invariant of result.invariants) {
            const key = knownKey({ invariant, scene: result.scene });
            if (!found.has(key) || found.get(key).trail.length > trail.length) found.set(key, { invariant, scene: result.scene, trail: [`[${clock}]`, ...trail] });
          }
          return; // the shortest trail per prefix is enough; longer ones only repeat it
        }
      }
      if (trail.length >= DEPTH) return;
      // The browser fires visibilitychange only on a change, so a repeated 숨김 or 복귀 is not a reachable event.
      const hidden = trail.filter((event) => event === '숨김' || event === '복귀').at(-1) === '숨김';
      for (const event of EVENTS) if (!(event === '숨김' && hidden) && !(event === '복귀' && !hidden)) await walk([...trail, event]);
    };
    await walk([]);
  }
  return { sequences, found };
}

const known = new Set(KNOWN.map(knownKey));
const current = await explore(schedulerModule.installRefreshScheduler);
const unexpected = [...current.found.values()].filter((row) => !known.has(knownKey(row)));
if (unexpected.length) fail(`violations (shortest trail each):\n  ${unexpected.map((row) => `${row.invariant}: ${row.trail.join(' → ')}`).join('\n  ')}`);
const gone = KNOWN.filter((row) => !current.found.has(knownKey(row)));
if (gone.length) fail(`KNOWN finding no longer occurs — delete it from KNOWN: ${gone.map(knownKey).join(', ')}`);

const variants = [];
for (const variant of VARIANTS) {
  const mod = await importVariant(MODULE, variant.replacements, variant.label);
  const result = await explore(mod.installRefreshScheduler);
  const broke = [...result.found.values()].filter((row) => !known.has(knownKey(row)));
  if (!broke.length) fail(`variant "${variant.label}" broke nothing: the model lost the power to fail`);
  variants.push({ label: variant.label, broke: [...new Set(broke.map((row) => row.invariant))] });
}

// Page entry scene ('장중'): the first entry fetches quotes and the fetch fails; a second entry 31 s later (past the 30 s
// on-enter guard) must not fetch again while the failed task backs off. Returns the quote fetches started.
async function pageEntryScene(install) {
  world = { hidden: false, onVisibility: null, seq: 0, now: CLOCKS['장중'], timers: new Map(), pending: [], fetchesStarted: 0, started: [], streak: {}, failedAt: {} };
  const win = { AIO: {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    _aioReloadMarketSnapshot: fetchStub('_aioReloadMarketSnapshot'), fetchKrNaverQuotes: fetchStub('fetchKrDynamicData') };
  console.log = () => {};
  Date.now = () => world.now;
  try {
    install(win);
    const enter = async () => {
      const before = new Set(world.timers.keys());
      win._aioRefreshPageData('portfolio');
      for (const [id, timer] of world.timers) if (!before.has(id) && timer.at === world.now) { world.timers.delete(id); timer.fn(); }
      await flush();
    };
    await enter();
    const first = world.pending.shift();
    if (first) first.resolve({ ok: false, error: 'model failure' });
    await flush();
    world.now += 31000;
    await enter();
    return world.started.filter((row) => row.name === 'fetchLiveQuotes').length;
  } finally {
    console.log = realConsoleLog;
    Date.now = realDateNow;
  }
}
const pageEntryFetches = await pageEntryScene(schedulerModule.installRefreshScheduler);
if (pageEntryFetches !== 1) fail(`page entry retried a failed quote fetch 31 s later: ${pageEntryFetches} quote fetches (expected 1)`);
const pageEntryOld = await pageEntryScene((await importVariant(MODULE, PAGE_ENTRY_VARIANT.replacements, PAGE_ENTRY_VARIANT.label)).installRefreshScheduler);
if (pageEntryOld < 2) fail(`variant "${PAGE_ENTRY_VARIANT.label}" broke nothing: the page entry scene lost the power to fail`);
variants.push({ label: PAGE_ENTRY_VARIANT.label, broke: ['page-entry-backoff'] });

const drift = verifyCoverage(GATE, [{ module: MODULE, name: 'installRefreshScheduler', fn: schedulerModule.installRefreshScheduler }], { sync: process.argv.includes('--sync') });
if (drift.length) fail(`covered code changed — re-read the model in this file's header against it, update it, then rerun with --sync:\n  ${drift.join('\n  ')}`);

console.log(JSON.stringify({ ok: true, gate: GATE, depth: DEPTH, sequences: current.sequences, known: [...current.found.values()].map((row) => ({ invariant: row.invariant, trail: row.trail.join(' → ') })), variants }));
