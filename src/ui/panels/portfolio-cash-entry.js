// The 원화 · 달러 현금 boxes. Two writers share each box: the reader typing and the portfolio render painting the
// stored balance. Which one owns a box is said on the box itself, in data-cash-entry, and only the save path writes it:
//   'saving'  — set by the shell's change handler before any wait (src/app/compatibility-globals.js), so a render that
//               lands while this module loads cannot refill the box;
//   'refused' — the typed text and its note stay until that box is saved again;
//   absent    — the render paints the stored amount (a focused box is typing not yet saved and is left alone too).
// The handler lives in the shell because the boxes take input before the lazy portfolio page loads, and it writes the
// checked amount through the shell's cash bridge (src/data/portfolio-cash.js). This module is lazy: the page imports
// it, the handler loads it on first save.
import { checkNumericField, NUMERIC_LIMITS } from '../components/input-check.js';
import { placeLegacyCashBalance } from '../../data/portfolio-cash-legacy.js';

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

// The reader's choice of unit for the held legacy cash (placeLegacyCashBalance), then the save notice and the repaint.
// `storage` is the shell's (src/app/compatibility-globals.js): this layer does not open storage itself.
export function placeLegacyCash(root, currency, storage) {
  const ack = placeLegacyCashBalance(storage, currency);
  if (ack.reason === 'nothing-held') return ack;
  if (!ack.ok) root.showToast?.('현금을 저장하지 못했습니다 — 예전 금액이 그대로 남아 있습니다.');
  try { root.document?.dispatchEvent(new CustomEvent('aio:portfolioChanged')); } catch (_) {}
  try { root.renderPortfolio?.(); } catch (_) {}
  return ack;
}
