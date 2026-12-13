import { PORTFOLIO_ASSUMPTION_KEYS } from './portfolio-assumptions.js';
import { LEGACY_CASH_KEY, PORTFOLIO_CASH_KEY, normalizeCashBalances } from './portfolio-cash.js';
import { ACTIVE_WATCHLIST_KEY, WATCHLISTS_KEY } from './watchlist-store.js';
import { RESTORE_JOURNAL_KEY, putBack } from './restore-journal.js';

/**
 * All-or-nothing restore of a parsed backup (src/data/portfolio-backup.js). Browser storage has no multi-key transaction,
 * so a restore is one plan: each key it touches with the text to write. Before the first write every key's stored text is
 * read and copied into a recovery journal in that key's own storage (a vault key's stored text is its ciphertext, so the
 * copy never holds decrypted data); then each key is written through its owner and read back. Any refusal, exception or
 * mismatch puts every stored text back and the reader is told nothing changed. A journal left by a closed tab is rolled
 * back at the next load (src/app/compatibility-globals.js, restore-journal.js).
 *
 * env: { plainStorage, vaultStorage, runtime (the vault's decrypted cache), locked, write(key, value) → Promise<{ok}>
 * through the vault path, read(key) → Promise<string> the decrypted stored text }.
 */

// The vault's personal keys (src/storage/financial-security.js PERSONAL_KEYS) and the journal key js/aio-workspace.js keeps.
export const POSITIONS_KEY = 'aio_portfolio_data';
const LEDGER_KEY = 'aio_portfolio_ledger';
const FX_KEY = 'aio_portfolio_fx_legs';
const TRADES_KEY = 'aio_portfolio_trades';
const JOURNAL_KEY = 'aio_portfolio_journal_v1';

export const SECTION_LABELS = Object.freeze({ positions: '포지션', assumptions: '가정', cash: '현금', journal: '일지', watchlists: '관심목록', ledger: '원장', fxLegs: '환율', trades: '매매일지' });

// The keys a parsed file replaces, in write order. A positions array replaces positions only; a bundle every section
// (trades only when the file has them, as older bundles predate the trade journal).
export function restorePlan(parsed) {
  const c = parsed?.contents || {};
  const vault = (section, key, value) => ({ section, key, vault: true, value, text: JSON.stringify(value == null ? null : value) });
  const plain = (section, key, value) => ({ section, key, vault: false, text: value == null ? null : String(value) });
  const steps = [vault('positions', POSITIONS_KEY, c.positions || [])];
  if (parsed?.kind !== 'bundle') return steps;
  const assumptions = c.assumptions || {};
  Object.entries(PORTFOLIO_ASSUMPTION_KEYS).forEach(([name, key]) => steps.push(plain('assumptions', key, assumptions[name])));
  const cash = c.cashBalances == null ? null : JSON.stringify(normalizeCashBalances(c.cashBalances).map(({ currency, amount }) => ({ currency, amount })));
  // A file's old single value with no currency is written back under the legacy key as it was: the storage read holds it
  // out of every total and the screen asks for its unit (writing an empty list would have cleared it).
  const legacyHeld = cash == null && c.cashLegacyHeld != null ? String(c.cashLegacyHeld) : null;
  steps.push(
    plain('cash', PORTFOLIO_CASH_KEY, cash),
    plain('cash', LEGACY_CASH_KEY, legacyHeld),
    plain('journal', JOURNAL_KEY, JSON.stringify(c.journal || [])),
    plain('watchlists', WATCHLISTS_KEY, JSON.stringify((c.watchlists || []).filter((list) => list && typeof list === 'object'))),
    plain('watchlists', ACTIVE_WATCHLIST_KEY, c.activeWatchlistId || ''),
    vault('ledger', LEDGER_KEY, c.ledger ?? null),
    vault('fxLegs', FX_KEY, Array.isArray(c.fxLegs) ? c.fxLegs : [])
  );
  if (c.trades) steps.push(vault('trades', TRADES_KEY, c.trades));
  return steps;
}

function snapshot(steps, env) {
  const keys = [];
  for (const step of steps) {
    if (keys.some((item) => item.key === step.key)) continue;
    const storage = step.vault ? env.vaultStorage : env.plainStorage;
    keys.push({ key: step.key, section: step.section, vault: step.vault, storage, raw: storage.getItem(step.key) });
  }
  return keys;
}
const fingerprintOf = (keys) => JSON.stringify(keys.map((item) => [item.key, item.raw]));

/**
 * What the confirm describes: the stored text of every key the plan touches (its fingerprint) and the holdings stored
 * now, read through the vault. A locked vault or a section that cannot be read stops here, before anything is written.
 */
export async function captureRestore(steps, env) {
  let keys;
  try { keys = snapshot(steps, env); } catch (_) { return { ok: false, reason: 'unreadable', section: steps[0]?.section }; }
  if (env.locked && keys.some((item) => item.vault)) return { ok: false, reason: 'locked' };
  let held = [];
  for (const item of keys.filter((entry) => entry.vault && entry.raw)) {
    let text = '';
    try { text = await env.read(item.key); } catch (_) { text = ''; }
    if (!text) return { ok: false, reason: 'unreadable', section: item.section };
    if (item.key === POSITIONS_KEY) { try { held = JSON.parse(text); } catch (_) { return { ok: false, reason: 'unreadable', section: item.section }; } }
  }
  return { ok: true, fingerprint: fingerprintOf(keys), held: Array.isArray(held) ? held : [] };
}

async function writeStep(step, env, written) {
  if (!step.vault) {
    if (step.text == null) env.plainStorage.removeItem(step.key);
    else env.plainStorage.setItem(step.key, step.text);
    return env.plainStorage.getItem(step.key) === step.text;
  }
  const ack = await env.write(step.key, step.value);
  if (!ack || ack.ok !== true || await env.read(step.key) !== step.text) return false;
  written.set(step.key, env.vaultStorage.getItem(step.key));
  return true;
}

// Every key still holds what this restore wrote and every journal is still this restore's: a second tab that loaded
// mid-restore rolls the journal back, and that must not end in a mix.
function stillOurs(steps, env, journals, written) {
  return journals.every(({ storage, text }) => storage.getItem(RESTORE_JOURNAL_KEY) === text)
    && steps.every((step) => (step.vault ? env.vaultStorage.getItem(step.key) === written.get(step.key) : env.plainStorage.getItem(step.key) === step.text));
}

function rollBack(keys, journals, env, runtimeBefore) {
  try {
    const stores = [...new Set(keys.map((item) => item.storage))];
    const back = stores.map((storage) => putBack(storage, keys.filter((item) => item.storage === storage))).every(Boolean);
    runtimeBefore.forEach(([key, value]) => { if (value === undefined) delete env.runtime[key]; else env.runtime[key] = value; });
    if (!back) return false;
    journals.forEach(({ storage, text }) => { if (storage.getItem(RESTORE_JOURNAL_KEY) === text) storage.removeItem(RESTORE_JOURNAL_KEY); });
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Run a plan. `fingerprint` is the one the confirm was opened with: a different stored text now (another tab saved)
 * returns reason 'changed' before any write. Result: { ok, changed: true | false | null, reason, section }; changed null
 * means the put-back failed too and the journal stays for the next load.
 */
export async function runRestore(steps, env, { fingerprint = null, id = `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` } = {}) {
  const seen = fingerprint == null ? await captureRestore(steps, env) : { ok: true, fingerprint };
  if (!seen.ok) return { ...seen, changed: false };
  if (env.locked && steps.some((step) => step.vault)) return { ok: false, changed: false, reason: 'locked' };
  let keys;
  try { keys = snapshot(steps, env); } catch (_) { return { ok: false, changed: false, reason: 'unreadable', section: steps[0]?.section }; }
  if (fingerprintOf(keys) !== seen.fingerprint) return { ok: false, changed: false, reason: 'changed' };
  const stores = [...new Set(keys.map((item) => item.storage))];
  const journals = [];
  try {
    if (stores.some((storage) => storage.getItem(RESTORE_JOURNAL_KEY) != null)) return { ok: false, changed: false, reason: 'busy' };
    for (const storage of stores) {
      const text = JSON.stringify({ id, at: Date.now(), keys: keys.filter((item) => item.storage === storage).map(({ key, raw }) => ({ key, raw })) });
      storage.setItem(RESTORE_JOURNAL_KEY, text);
      journals.push({ storage, text });
      if (storage.getItem(RESTORE_JOURNAL_KEY) !== text) throw new Error('journal-readback');
    }
  } catch (_) {
    journals.forEach(({ storage }) => { try { storage.removeItem(RESTORE_JOURNAL_KEY); } catch (_) { /* nothing was written yet */ } });
    return { ok: false, changed: false, reason: 'journal' };
  }
  const runtime = env.runtime || {};
  const runtimeBefore = keys.filter((item) => item.vault).map((item) => [item.key, runtime[item.key]]);
  const written = new Map();
  let failed = null;
  for (const step of steps) {
    let ok = false;
    try { ok = await writeStep(step, env, written); } catch (_) { ok = false; }
    if (!ok) { failed = step; break; }
  }
  if (!failed && stillOurs(steps, env, journals, written)) {
    journals.forEach(({ storage }) => storage.removeItem(RESTORE_JOURNAL_KEY));
    return { ok: true, changed: true };
  }
  const section = failed ? failed.section : 'other-tab';
  return rollBack(keys, journals, { runtime }, runtimeBefore)
    ? { ok: false, changed: false, reason: failed ? 'write' : 'changed-during', section }
    : { ok: false, changed: null, reason: 'rollback-failed', section };
}

const label = (section) => SECTION_LABELS[section] || '기록';

/** The one toast a restore ends with: everything was replaced, or nothing changed. */
export function restoreResultText(result, parsed) {
  const bundle = parsed?.kind === 'bundle';
  if (result.ok) return bundle ? '전체 백업 가져오기 완료 — 모든 항목을 파일 내용으로 바꿨습니다.' : `포지션 ${(parsed?.contents?.positions || []).length}개 가져오기 완료.`;
  if (result.changed === null) return `${label(result.section)} 저장에 실패했고 되돌리기도 끝나지 않았습니다. 새로고침하면 가져오기 전 기록으로 되돌립니다.`;
  const why = {
    locked: 'PIN 잠금을 해제한 뒤 가져오세요.',
    unreadable: `${label(result.section)} 기록을 읽을 수 없습니다.`,
    journal: '저장 공간이 부족해 되돌릴 사본을 남기지 못했습니다.',
    busy: '다른 탭에서 가져오는 중입니다.',
    'changed-during': '가져오는 동안 다른 탭이 기록을 바꿨습니다.'
  }[result.reason] || `${label(result.section)} 저장에 실패했습니다.`;
  return `${why} 아무것도 바꾸지 않았습니다.`;
}

// The shell's two calls (src/app/portfolio-screen-bridges.js): each result carries the toast it ends with.
export async function captureImport(parsed, env) {
  const seen = await captureRestore(restorePlan(parsed), env);
  return seen.ok ? seen : { ...seen, changed: false, text: restoreResultText({ ...seen, changed: false }, parsed) };
}
export async function restoreImport(parsed, env, fingerprint) {
  const result = await runRestore(restorePlan(parsed), env, { fingerprint });
  return { ...result, text: restoreResultText(result, parsed) };
}
