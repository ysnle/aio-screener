// v61.04 all-or-nothing backup restore (src/data/portfolio-restore.js). A restore wrote positions, then the local keys
// one by one, then the vault sections in parallel; a refused write left the reader with a mix of old and new sections,
// also after a reload, and the confirm could replace holdings another tab had changed after it opened. Each case below
// runs the real plan against an in-memory storage that refuses or throws at one key, and compares the whole storage
// byte for byte with the state before (any failure) or the full new state (success).
const ENC = 'aio_enc::';
const encrypt = (text) => ENC + Buffer.from(text, 'utf8').toString('base64');
const decrypt = (raw) => (raw && raw.startsWith(ENC) ? Buffer.from(raw.slice(ENC.length), 'base64').toString('utf8') : raw);

class MemoryStorage {
  constructor(entries = {}) { this.map = new Map(Object.entries(entries)); this.fault = null; }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.hit(key, 'set', String(value)); this.map.set(key, String(value)); }
  removeItem(key) { this.hit(key, 'remove', null); this.map.delete(key); }
  hit(key, op, value) { if (this.fault) this.fault(key, op, value); }
  dump() { return JSON.stringify([...this.map.entries()].sort(([a], [b]) => (a < b ? -1 : 1))); }
}

const quota = () => Object.assign(new Error('quota'), { name: 'QuotaExceededError' });

export default async function run({ load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`v61.04 restore section ${id} threw: ${error.message}`); } };
  let mod = null;
  let journal = null;
  let backup = null;
  try {
    mod = await load('src/data/portfolio-restore.js');
    journal = await load('src/data/restore-journal.js');
    backup = await load('src/data/portfolio-backup.js');
  } catch (error) {
    fail(`v61.04 the restore plan modules load (${error.message})`);
    return;
  }
  const { normalizeLedger } = await load('src/data/portfolio-ledger.js');
  const { normalizeFxLegs } = await load('src/domain/portfolio/fx.js');
  const assumptions = await load('src/data/portfolio-assumptions.js');
  const deps = {
    replaceAll: true, normalizeLedger, normalizeFxLegs,
    assumptionKinds: { baseCurrency: 'currency', cashCurrency: 'currency', cashReturn: 'rate', riskFreeRate: 'rate', exposurePath: 'path', rebalancePolicy: 'policy' },
    assumptionNormalizers: { currency: assumptions.normalizeCurrencyCode, rate: assumptions.normalizeAnnualRate, path: assumptions.normalizeExposurePath, policy: assumptions.normalizeRebalancePolicy }
  };

  // Synthetic records only. The pre-state has a value under every key the restore touches (vault keys encrypted), so a
  // put-back that misses one key or writes decrypted text shows in the byte comparison.
  const PRE_SECRET = 'PRESECRETNOTE';
  const preVault = {
    aio_portfolio_data: JSON.stringify([{ ticker: 'AAPL', qty: 1, cost: 100, memo: PRE_SECRET }]),
    aio_portfolio_ledger: JSON.stringify({ transactions: [{ date: '2026-01-02', kind: 'deposit', amount: 5 }], valuations: [] }),
    aio_portfolio_fx_legs: JSON.stringify([{ from: 'USD', to: 'KRW', rate: 1300, observedAt: '2026-01-02T00:00:00Z' }]),
    aio_portfolio_trades: JSON.stringify({ version: 1, trades: [], rules: { maxPositionPct: 30 } })
  };
  const prePlain = {
    aio_portfolio_base_currency: 'USD', aio_portfolio_cash_currency: 'USD', aio_portfolio_cash_return: '1', aio_portfolio_rf: '2',
    aio_portfolio_risk_path: 'fixed_target_weight_strategy', aio_portfolio_rebalance_policy: 'daily',
    aio_portfolio_cash_balances: '[{"currency":"USD","amount":10}]', aio_portfolio_cash: '7',
    aio_portfolio_journal_v1: '[{"ts":1,"date":"x","note":"old","tickers":[]}]',
    aio_watchlists: '[{"id":"wl_old","name":"old","tickers":[]}]', aio_watchlist_active: 'wl_old',
    unrelated_key: 'stays'
  };
  const file = {
    format: 'aio-backup', version: 1,
    contents: {
      positions: [{ ticker: 'MSFT', qty: 2, cost: 300, costCurrency: 'USD' }],
      ledger: { transactions: [{ date: '2026-03-02', kind: 'deposit', amount: 900 }], valuations: [] },
      fxLegs: [{ from: 'USD', to: 'KRW', rate: 1400, observedAt: '2026-03-02T00:00:00Z' }],
      cash: null, cashBalances: [{ currency: 'KRW', amount: 5000 }],
      assumptions: { baseCurrency: 'KRW', cashCurrency: 'KRW', cashReturn: '3.1', riskFreeRate: '4', exposurePath: 'current_composition_retrospective', rebalancePolicy: 'monthly' },
      journal: [{ ts: 1767225600000, date: '2026-01-01', note: 'new note', tickers: ['MSFT'] }],
      trades: { trades: [{ id: 't1', date: '2026-03-02', symbol: 'MSFT', side: 'buy', qty: 2, price: 300, currency: 'USD' }], rules: {} },
      watchlists: [{ id: 'wl_new', name: 'new', tickers: [{ sym: 'NVDA', note: '' }] }], activeWatchlistId: 'wl_new'
    }
  };
  const parsed = backup.parsePortfolioBackup(JSON.stringify(file), deps);
  ok(parsed.ok && parsed.kind === 'bundle', 'v61.04 the synthetic full bundle parses', parsed.reason);
  const steps = mod.restorePlan(parsed);

  // One storage (private mode) or the vault in its own storage (public-PC mode keeps the vault in sessionStorage).
  const world = ({ split = false, encrypted = true } = {}) => {
    const vaultEntries = Object.fromEntries(Object.entries(preVault).map(([key, text]) => [key, encrypted ? encrypt(text) : text]));
    const plainStorage = new MemoryStorage(split ? prePlain : { ...prePlain, ...vaultEntries });
    const vaultStorage = split ? new MemoryStorage(vaultEntries) : plainStorage;
    const runtime = { ...preVault, aio_cf_worker_url: 'kept' };
    const env = {
      plainStorage, vaultStorage, runtime, locked: false,
      // The vault path: the runtime cache first, then the encrypted durable write (declarations store + safeLS shape).
      write: async (key, value) => {
        const text = JSON.stringify(value == null ? null : value);
        runtime[key] = text;
        try { vaultStorage.setItem(key, encrypted ? encrypt(text) : text); return { ok: true }; } catch (_) { return { ok: false, reason: 'persist-rejected' }; }
      },
      read: async (key) => decrypt(vaultStorage.getItem(key)) || ''
    };
    const pre = { plain: plainStorage.dump(), vault: vaultStorage.dump(), runtime: JSON.stringify(runtime) };
    const same = () => plainStorage.dump() === pre.plain && vaultStorage.dump() === pre.vault && JSON.stringify(runtime) === pre.runtime;
    return { env, plainStorage, vaultStorage, runtime, pre, same };
  };
  const nothingChanged = (result, label) => {
    ok(result.ok === false && result.changed === false, `${label}: the result says nothing changed`, JSON.stringify(result));
    ok(/아무것도 바꾸지 않았습니다/.test(result.text || '') && !/일부|완료/.test(result.text || ''), `${label}: the toast says nothing changed and never 일부`, result.text);
  };

  await section('plan', async () => {
    const keys = steps.map((step) => step.key);
    ok(new Set(keys).size === keys.length && keys.length === 15, 'v61.04 the plan names every key a full restore touches once', keys.join(','));
    ok(steps[0].section === 'positions' && steps.some((s) => s.key === 'aio_watchlist_active' && s.section === 'watchlists'), 'v61.04 the active list id is part of the watchlists section');
    const legacy = backup.parsePortfolioBackup(JSON.stringify([{ ticker: 'AAPL', qty: 1, cost: 1 }]), deps);
    ok(mod.restorePlan(legacy).map((s) => s.key).join() === 'aio_portfolio_data', 'v61.04 a positions array replaces positions only');
  });

  // Every key in turn: a refused write (quota) and an exception. Afterwards the storage and the decrypted cache equal
  // the state before the restore, byte for byte, and no journal is left.
  await section('refuse', async () => {
    for (const step of steps) {
      for (const mode of ['quota', 'throw']) {
        if (mode === 'quota' && !step.vault && step.text == null) continue; // a removal is never refused for space
        for (const split of [false, true]) {
          const w = world({ split });
          const storage = step.vault ? w.vaultStorage : w.plainStorage;
          let armed = true;
          if (mode === 'quota') storage.fault = (key, op) => { if (key === step.key && op === 'set' && armed) { armed = false; throw quota(); } };
          else if (step.vault) { const write = w.env.write; w.env.write = (key, value) => { if (key === step.key) throw new Error('fixture-throw'); return write(key, value); }; }
          else storage.fault = (key) => { if (key === step.key && armed) { armed = false; throw new Error('fixture-throw'); } };
          const result = await mod.restoreImport(parsed, w.env, null);
          const label = `v61.04 ${mode} at ${step.key}${split ? ' (vault in its own storage)' : ''}`;
          nothingChanged(result, label);
          ok(result.section === step.section, `${label}: the result names the ${step.section} section`, result.section);
          ok(w.same(), `${label}: storage and cache equal the state before, byte for byte`, w.plainStorage.dump());
        }
      }
    }
  });

  await section('success', async () => {
    for (const split of [false, true]) {
      const w = world({ split });
      const seen = await mod.captureImport(parsed, w.env);
      ok(seen.ok && seen.held.length === 1 && seen.held[0].ticker === 'AAPL', 'v61.04 the confirm reads the stored holdings through the vault', JSON.stringify(seen));
      const result = await mod.restoreImport(parsed, w.env, seen.fingerprint);
      ok(result.ok === true && result.changed === true && /완료/.test(result.text) && !/일부/.test(result.text), 'v61.04 a full restore reports every section replaced', result.text);
      const expected = new Map([...Object.entries(prePlain), ...(split ? [] : Object.entries(preVault).map(([k, v]) => [k, encrypt(v)]))]);
      const expectedVault = new Map(Object.entries(preVault).map(([k, v]) => [k, encrypt(v)]));
      steps.forEach((s) => {
        if (s.vault) (split ? expectedVault : expected).set(s.key, encrypt(s.text));
        else if (s.text == null) expected.delete(s.key);
        else expected.set(s.key, s.text);
      });
      const dump = (map) => JSON.stringify([...map.entries()].sort(([a], [b]) => (a < b ? -1 : 1)));
      ok(w.plainStorage.dump() === dump(expected), `v61.04 success${split ? ' (split)' : ''}: storage equals the full new state`, w.plainStorage.dump());
      if (split) ok(w.vaultStorage.dump() === dump(expectedVault), 'v61.04 success (split): the vault storage equals the full new state', w.vaultStorage.dump());
      ok(JSON.parse(w.plainStorage.getItem('aio_portfolio_cash_balances'))[0].currency === 'KRW' && w.plainStorage.getItem('aio_portfolio_cash') === null, 'v61.04 cash is the normalized balances and the legacy value is gone');
    }
  });

  // A tab closed mid-restore (a vault write that never settles): what the storage held at that moment is rolled back by
  // the load-time journal reader, for a kill at every vault step.
  // Export → parse → restore keeps each trade as it was, execution time and entry sequence included.
  await section('trade-round-trip', async () => {
    const trades = { version: 1, rules: {}, trades: [
      { id: 'a1', date: '2026-03-02', time: '09:31', seq: 1, symbol: 'MSFT', side: 'buy', qty: 2, price: 300, fee: 0, currency: 'USD' },
      { id: 'a2', date: '2026-03-02', time: '09:31', seq: 2, symbol: 'MSFT', side: 'sell', qty: 1, price: 310, fee: 0, currency: 'USD' },
      { id: 'a3', date: '2026-03-03', time: null, seq: null, symbol: 'AAPL', side: 'buy', qty: 1, price: 200, fee: 0, currency: 'USD' }
    ] };
    const exported = backup.buildPortfolioBackup({ ...file.contents, trades });
    const reparsed = backup.parsePortfolioBackup(JSON.stringify(exported), deps);
    const w = world();
    const result = await mod.restoreImport(reparsed, w.env, null);
    const stored = JSON.parse(decrypt(w.vaultStorage.getItem('aio_portfolio_trades'))).trades;
    ok(result.ok && JSON.stringify(stored) === JSON.stringify(exported.contents.trades.trades), 'v61.04 restored trades equal the exported trades', JSON.stringify(stored));
    ok(stored.map((t) => `${t.time}|${t.seq}`).join() === '09:31|1,09:31|2,null|null', 'v61.04 time and seq survive export, parse and restore', JSON.stringify(stored));
  });

  await section('kill', async () => {
    for (const step of steps.filter((s) => s.vault)) {
      for (const split of [false, true]) {
        const w = world({ split });
        const write = w.env.write;
        let reached = null;
        w.env.write = (key, value) => (key === step.key ? new Promise(() => { reached = true; }) : write(key, value));
        mod.restoreImport(parsed, w.env, null);
        for (let i = 0; i < 50 && !reached; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
        const label = `v61.04 tab closed at ${step.key}${split ? ' (split)' : ''}`;
        ok(reached, `${label}: the restore reached the step`);
        const persisted = [w.plainStorage, ...(split ? [w.vaultStorage] : [])].map((s) => new MemoryStorage(Object.fromEntries(s.map)));
        const leaked = persisted.some((s) => (s.getItem(journal.RESTORE_JOURNAL_KEY) || '').includes(PRE_SECRET));
        ok(!leaked, `${label}: the journal holds the vault's ciphertext, never decrypted text`);
        const states = persisted.map((s) => journal.rollBackJournal(s));
        ok(states.includes('rolled-back') && !states.includes('failed'), `${label}: the next load rolls the journal back`, states.join());
        ok(persisted[0].dump() === w.pre.plain && (!split || persisted[1].dump() === w.pre.vault), `${label}: after the load the storage equals the state before`, persisted[0].dump());
      }
    }
    // The load path: roll back, reload once, and the reloaded page says what happened; a failed rollback never reloads.
    const loadWith = (local, session = new MemoryStorage()) => {
      const seen = { reloads: 0, toasts: [] };
      const root = { localStorage: local, sessionStorage: session, location: { reload: () => { seen.reloads += 1; } }, showToast: (text) => seen.toasts.push(text) };
      return { root, seen, session };
    };
    const left = new MemoryStorage(prePlain);
    left.setItem(journal.RESTORE_JOURNAL_KEY, JSON.stringify({ id: 'x', keys: [{ key: 'aio_watchlist_active', raw: 'wl_old' }, { key: 'aio_portfolio_data', raw: null }] }));
    left.setItem('aio_watchlist_active', 'wl_new'); left.setItem('aio_portfolio_data', '[]');
    const firstLoad = loadWith(left);
    const firstState = journal.recoverAtLoad(firstLoad.root);
    ok(firstState === 'rolled-back' && firstLoad.seen.reloads === 1 && firstLoad.seen.toasts.length === 0 && left.dump() === new MemoryStorage(prePlain).dump(),
      'v61.04 load: a leftover journal is rolled back and the page reloads once', JSON.stringify(firstLoad.seen));
    const secondLoad = loadWith(left, firstLoad.session);
    journal.recoverAtLoad(secondLoad.root);
    ok(secondLoad.seen.reloads === 0 && secondLoad.seen.toasts[0] === journal.RECOVERY_TEXT['rolled-back'] && firstLoad.session.getItem(journal.RECOVERY_MARKER_KEY) === null,
      'v61.04 load: the reloaded page says the import was rolled back and clears the marker', JSON.stringify(secondLoad.seen));
    const stuck = new MemoryStorage({ [journal.RESTORE_JOURNAL_KEY]: JSON.stringify({ id: 'y', keys: [{ key: 'k', raw: 'old' }] }), k: 'new' });
    stuck.fault = (key, op) => { if (key === 'k' && op === 'set') throw quota(); };
    const failedLoad = loadWith(stuck);
    ok(journal.recoverAtLoad(failedLoad.root) === 'failed' && failedLoad.seen.reloads === 0 && failedLoad.seen.toasts[0] === journal.RECOVERY_TEXT.failed && stuck.getItem(journal.RESTORE_JOURNAL_KEY) != null,
      'v61.04 load: a failed rollback keeps the journal, does not reload and says so', JSON.stringify(failedLoad.seen));
    const again = new MemoryStorage({ [journal.RESTORE_JOURNAL_KEY]: JSON.stringify({ id: 'z', keys: [{ key: 'k', raw: 'old' }] }), k: 'new' });
    const loopLoad = loadWith(again, new MemoryStorage({ [journal.RECOVERY_MARKER_KEY]: 'rolled-back' }));
    journal.recoverAtLoad(loopLoad.root);
    ok(loopLoad.seen.reloads === 0 && again.getItem('k') === 'old' && loopLoad.seen.toasts.length === 1, 'v61.04 load: a journal found right after the recovery reload is rolled back without a second reload', JSON.stringify(loopLoad.seen));
    const none = new MemoryStorage(prePlain);
    ok(journal.rollBackJournal(none) === 'none' && none.dump() === new MemoryStorage(prePlain).dump(), 'v61.04 a load with no journal changes nothing');
  });

  await section('guards', async () => {
    // Another tab saved after the confirm opened: the click finds a different fingerprint and writes nothing.
    let w = world();
    const seen = await mod.captureImport(parsed, w.env);
    w.plainStorage.setItem('aio_portfolio_data', encrypt('[{"ticker":"NVDA","qty":3}]'));
    const changedPre = w.plainStorage.dump();
    let result = await mod.restoreImport(parsed, w.env, seen.fingerprint);
    ok(result.reason === 'changed' && result.changed === false && w.plainStorage.dump() === changedPre, 'v61.04 a confirm opened before another tab saved writes nothing', JSON.stringify(result));
    // A locked vault, an unreadable section, a restore already running and a journal that does not fit stop before any write.
    w = world(); w.env.locked = true;
    result = await mod.restoreImport(parsed, w.env, null);
    nothingChanged(result, 'v61.04 locked vault'); ok(result.reason === 'locked' && w.same(), 'v61.04 a locked vault aborts before any write');
    w = world(); w.env.read = async (key) => (key === 'aio_portfolio_ledger' ? '' : decrypt(w.vaultStorage.getItem(key)));
    result = await mod.restoreImport(parsed, w.env, null);
    nothingChanged(result, 'v61.04 unreadable section'); ok(result.reason === 'unreadable' && result.section === 'ledger' && w.same(), 'v61.04 an unreadable section aborts and is named');
    w = world(); w.plainStorage.setItem(journal.RESTORE_JOURNAL_KEY, '{"id":"other","keys":[]}');
    const busyPre = w.plainStorage.dump();
    result = await mod.restoreImport(parsed, w.env, null);
    ok(result.reason === 'busy' && w.plainStorage.dump() === busyPre, 'v61.04 a restore already running in another tab is not overwritten');
    w = world(); w.plainStorage.fault = (key, op) => { if (key === journal.RESTORE_JOURNAL_KEY && op === 'set') throw quota(); };
    result = await mod.restoreImport(parsed, w.env, null);
    nothingChanged(result, 'v61.04 journal does not fit'); ok(result.reason === 'journal' && w.same(), 'v61.04 a journal that does not fit aborts before any write');
    // A second tab that loads mid-restore rolls the journal back; the restoring tab sees it and ends with the old state.
    w = world();
    const write = w.env.write;
    w.env.write = async (key, value) => { if (key === 'aio_portfolio_fx_legs') journal.rollBackJournal(w.plainStorage); return write(key, value); };
    result = await mod.restoreImport(parsed, w.env, null);
    nothingChanged(result, 'v61.04 second tab loaded mid-restore');
    ok(w.plainStorage.dump() === w.pre.plain, 'v61.04 a second tab loading mid-restore never leaves a mix', w.plainStorage.dump());
  });

  // The confirm counts what will be written (requirement 3) and the reminder counts every section (requirement 4).
  await section('confirm-and-reminder', async () => {
    const mixed = backup.parsePortfolioBackup(JSON.stringify({ format: 'aio-backup', version: 1, contents: {
      ...file.contents, cash: '100', cashBalances: [],
      watchlists: [{ id: 'a', name: 'A', tickers: ['NVDA', '<bad>'] }, { id: ' a ', name: 'dup', tickers: [] }, { id: '', name: 'x' }],
      journal: [{ ts: 1, note: 'ok' }, { note: '' }],
      trades: { trades: [{ id: 't1', date: '2026-03-02', symbol: 'MSFT', side: 'buy', qty: 2, price: 300, currency: 'USD' }, { date: 'bad' }], rules: {} },
      assumptions: { baseCurrency: 'KRW', riskFreeRate: '900' }
    } }), deps);
    ok(mixed.ok && mixed.counts.cash === 0, 'v61.04 cash counted from the normalized balances that will be written (legacy value beside empty balances is 0 currencies)', JSON.stringify(mixed.counts));
    const text = backup.describeImportConfirm(mixed, { held: [] });
    ok(/현금 없음/.test(text) && !/현금 1개 통화/.test(text), 'v61.04 the confirm does not promise a currency it will not write', text);
    for (const [pattern, name] of [[/관심목록 2개 제외/, 'watchlists'], [/관심목록의 읽을 수 없는 종목 1개 제외/, 'watchlist symbols'], [/일지 1개 제외/, 'journal'], [/매매일지 1건 제외/, 'trades'], [/가정 1개 제외/, 'assumptions']]) {
      ok(pattern.test(text), `v61.04 the confirm names dropped ${name} rows`, text);
    }
    const negativeCash = backup.parsePortfolioBackup(JSON.stringify({ format: 'aio-backup', version: 1, contents: { ...file.contents, cashBalances: [{ currency: 'KRW', amount: -5 }, { currency: 'USD', amount: 3 }], fxLegs: [...file.contents.fxLegs, { from: 'USD', to: 'USD', rate: 1 }] } }), deps);
    const negativeText = backup.describeImportConfirm(negativeCash, { held: [] });
    ok(/현금 1개 제외/.test(negativeText) && /환율 1개 제외/.test(negativeText), 'v61.04 the confirm names a dropped cash balance and FX leg', negativeText);
    const dupIds = backup.parsePortfolioBackup(JSON.stringify({ format: 'aio-backup', version: 1, contents: { ...file.contents, trades: { trades: [file.contents.trades.trades[0], file.contents.trades.trades[0]], rules: {} } } }), deps);
    ok(/매매일지 번호 1건은 새 번호로/.test(backup.describeImportConfirm(dupIds, { held: [] })), 'v61.04 the confirm names trade ids the journal intake renamed');
    const now = Date.parse('2026-12-12T00:00:00Z');
    const noHoldings = backup.countBackupContents({ positions: [], ledger: null, fxLegs: [], cashBalances: [], assumptions: {}, journal: [{ ts: 1, note: 'n' }], trades: null, watchlists: [{ id: 'w', name: 'w', tickers: [] }] }).total;
    ok(backup.backupReminder({ recordCount: noHoldings, now }) !== null, 'v61.04 a journal and a watchlist with no holding still get the backup reminder');
    ok(backup.backupReminder({ recordCount: 0, now }) === null, 'v61.04 nothing to lose, no reminder');
  });
}
