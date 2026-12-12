// The recovery journal of a backup restore (src/data/portfolio-restore.js writes it). It holds the stored text every key had
// before the restore wrote, in the same storage as that key, so a vault key's copy is its ciphertext. A journal still
// present at load means the restoring tab closed mid-way: every key goes back to that text before anything reads it.
export const RESTORE_JOURNAL_KEY = 'aio_restore_journal';

// Keys that changed are removed first and then set, so the space the new values held is free before the old ones return.
export function putBack(storage, keys) {
  const changed = keys.filter((item) => storage.getItem(item.key) !== item.raw);
  changed.forEach((item) => storage.removeItem(item.key));
  changed.forEach((item) => { if (item.raw != null) storage.setItem(item.key, item.raw); });
  return keys.every((item) => storage.getItem(item.key) === item.raw);
}

// Carries the outcome across the one reload that follows a rollback (and stops a second reload).
export const RECOVERY_MARKER_KEY = 'aio_restore_recovered';
export const RECOVERY_TEXT = Object.freeze({
  'rolled-back': '지난 가져오기가 끝나지 않아 가져오기 전 기록으로 되돌렸습니다.',
  failed: '지난 가져오기를 되돌리지 못했습니다. 새로고침하면 다시 시도합니다.'
});

/**
 * Load-time recovery. Boot (src/app/compatibility-globals.js) only tests for a journal or a marker and loads this on
 * demand, so screens that read before it settles are reloaded once: a rolled-back journal sets the marker and reloads;
 * the reloaded page finds the marker and says what happened. A failed rollback, or a journal still there after the
 * reload, does not reload again (no loop); the reader is told instead.
 */
export function recoverAtLoad(root) {
  const session = root.sessionStorage;
  let marker = null;
  try { marker = session.getItem(RECOVERY_MARKER_KEY); session.removeItem(RECOVERY_MARKER_KEY); } catch (_) { marker = null; }
  const states = ['localStorage', 'sessionStorage'].map((name) => { try { return rollBackJournal(root[name]); } catch (_) { return 'none'; } });
  const state = states.includes('failed') ? 'failed' : states.includes('rolled-back') ? 'rolled-back' : 'none';
  if (state === 'rolled-back' && !marker) {
    try { session.setItem(RECOVERY_MARKER_KEY, state); root.location.reload(); return state; } catch (_) { /* told below without a reload */ }
  }
  const told = state === 'none' ? marker : state;
  if (told && RECOVERY_TEXT[told]) root.showToast?.(RECOVERY_TEXT[told]);
  return state;
}

// 'none' (no journal), 'rolled-back', or 'failed' (the journal stays and the next load tries again).
export function rollBackJournal(storage) {
  try {
    const raw = storage.getItem(RESTORE_JOURNAL_KEY);
    if (raw == null) return 'none';
    let entry = null;
    try { entry = JSON.parse(raw); } catch (_) { /* an unreadable journal holds nothing to put back */ }
    if (Array.isArray(entry?.keys) && !putBack(storage, entry.keys)) return 'failed';
    storage.removeItem(RESTORE_JOURNAL_KEY);
    return Array.isArray(entry?.keys) ? 'rolled-back' : 'none';
  } catch (_) {
    return 'failed';
  }
}
