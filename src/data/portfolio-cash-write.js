// Writes are needed only by the cash editor. Reading a portfolio never starts a migration.
import { CASH_INPUT_CURRENCIES, LEGACY_CASH_KEY, PORTFOLIO_CASH_KEY, normalizeCashBalances, readCashBalances, setCashBalance } from './portfolio-cash.js';

/**
 * Write the new model, read it back, and only then drop the legacy value. A failed write
 * leaves the legacy value (and any earlier new-model value) untouched.
 */
function persistBalances(storage, balances) {
  const list = normalizeCashBalances(balances);
  const text = JSON.stringify(list.map((row) => ({ currency: row.currency, amount: row.amount })));
  // v59.45 (PASS27): a write that does not read back restores the value that was there, so the comment above holds
  // for a readback failure too, not only for a refused write.
  let before = null;
  try { before = storage.getItem(PORTFOLIO_CASH_KEY); } catch (_) { before = null; }
  try {
    storage.setItem(PORTFOLIO_CASH_KEY, text);
    if (storage.getItem(PORTFOLIO_CASH_KEY) !== text) {
      try { if (before == null) storage.removeItem(PORTFOLIO_CASH_KEY); else storage.setItem(PORTFOLIO_CASH_KEY, before); } catch (_) {}
      return { ok: false, reason: 'readback-mismatch', balances: list };
    }
  } catch (_) {
    return { ok: false, reason: 'write-failed', balances: list };
  }
  try { storage.removeItem(LEGACY_CASH_KEY); } catch (_) {}
  return { ok: true, balances: list };
}

export function writeCashBalances(storage, balances) {
  if (readCashBalances(storage).held) return { ok: false, reason: 'cash-currency-undeclared' };
  return persistBalances(storage, balances);
}

/**
 * An old single cash value saved with no currency, placed in the unit the reader names through the boxes' own write: the
 * old key goes only after the new balance reads back, so a failed write leaves it held as before.
 */
export function placeLegacyCashBalance(storage, currency) {
  const read = readCashBalances(storage);
  if (read.source !== 'legacy-undeclared' || !read.held || !CASH_INPUT_CURRENCIES.includes(currency)) return { ok: false, reason: 'nothing-held' };
  return persistBalances(storage, setCashBalance(read.balances, currency, String(read.held.amount)));
}
