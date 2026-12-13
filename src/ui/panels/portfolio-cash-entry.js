// The 원화 · 달러 현금 boxes. Two writers share each box: the reader typing and the portfolio render painting the
// stored balance. Which one owns a box is said on the box itself, in data-cash-entry, and only the save path writes it:
//   'saving'  — set by the shell's change handler before any wait (src/app/compatibility-globals.js), so a render that
//               lands while this module loads cannot refill the box;
//   'refused' — the typed text and its note stay until that box is saved again;
//   absent    — the render paints the stored amount (a focused box is typing not yet saved and is left alone too).
// The shell captures input even before the portfolio page loads. The first save or
// the page loads this editor, which validates and writes through portfolio-cash-write.js.
import { checkNumericField, NUMERIC_LIMITS } from '../components/input-check.js';
import { placeLegacyCashBalance, writeCashBalances } from '../../data/portfolio-cash-write.js';
import { readCashBalances, setCashBalance } from '../../data/portfolio-cash.js';

const LABELS = Object.freeze({ KRW: '원화 현금', USD: '달러 현금' });

// The render's only way into a box.
export function paintCashBox(input, amount) {
  if (!input || input.dataset?.cashEntry || input.ownerDocument?.activeElement === input) return false;
  input.value = amount == null ? '' : String(amount);
  return true;
}

// typed: { value, badInput } as the box held them when the save was asked for (a render may refill the box
// before this runs). Settles the box's owner and
// returns the number reader's result ({ ok, empty, value } or { ok: false, reason }).
export function checkCashEntry(input, typed) {
  const currency = input?.dataset?.currency;
  // A negative, unreadable or too-large amount is refused beside the box, never saved as $0 or kept unbounded.
  const read = checkNumericField(input, { label: LABELS[currency] || `${currency} 현금`, min: 0, max: NUMERIC_LIMITS.cash[currency] ?? NUMERIC_LIMITS.amount, ...typed });
  if (read.ok) delete input.dataset.cashEntry;
  else input.dataset.cashEntry = 'refused';
  return read;
}

function finishSave(root, ack) {
  if (!ack.ok) root.showToast?.('현금을 저장하지 못했습니다 — 이전 금액이 그대로 남아 있습니다.');
  try { root.document?.dispatchEvent(new CustomEvent('aio:portfolioChanged')); } catch (_) {}
  try { root.renderPortfolio?.(); } catch (_) {}
  return ack;
}

// Read the other balance at save time, after the editor has loaded.
export function saveCashEntry(root, input, typed, currency, storage) {
  const read = checkCashEntry(input, typed);
  if (!read.ok) return;
  const next = setCashBalance(readCashBalances(storage).balances, currency, read.empty ? '' : String(read.value));
  return finishSave(root, writeCashBalances(storage, next));
}

export function placeLegacyCash(root, currency, storage) {
  const ack = placeLegacyCashBalance(storage, currency);
  return ack.reason === 'nothing-held' ? ack : finishSave(root, ack);
}
