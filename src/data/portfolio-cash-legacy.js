// The held legacy cash value placed in the unit the reader names. Only the portfolio's cash panel calls this (lazy), so it
// lives apart from src/data/portfolio-cash.js, which the shell loads at boot.
import { CASH_INPUT_CURRENCIES, readCashBalances, setCashBalance, writeCashBalances } from './portfolio-cash.js';

/**
 * An old single cash value saved with no currency, placed in the unit the reader names through the boxes' own write: the
 * old key goes only after the new balance reads back, so a failed write leaves it held as before.
 */
export function placeLegacyCashBalance(storage, currency) {
  const read = readCashBalances(storage);
  if (read.source !== 'legacy-undeclared' || !read.held || !CASH_INPUT_CURRENCIES.includes(currency)) return { ok: false, reason: 'nothing-held' };
  return writeCashBalances(storage, setCashBalance(read.balances, currency, String(read.held.amount)), { placingLegacy: true });
}
