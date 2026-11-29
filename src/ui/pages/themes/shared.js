// Theme screens: small helpers shared by the RRG, sector board and theme detail modules.
import { directionOf } from '../../../domain/shared/number.js';

// A change that rounds to zero is drawn in the text colour, not rising red or falling blue.
export const dirColor = (value, digits = 1) => { const dir = directionOf(value, digits); return value == null ? 'var(--color-text-secondary)' : dir === 'up' ? 'var(--color-data-up)' : dir === 'down' ? 'var(--color-data-down)' : 'var(--color-text-primary)'; };

// The sector board's first tab and the default: the evidence beside price for the 11 sectors in one table
// (domain/themes/sector-evidence.js), then the periods. It reads the 11 sectors only, so it is disabled in the other
// scopes (the periods then lead). The RRG head reads it to date the board.
export const EVIDENCE_TAB = Object.freeze(['evidence', '근거']);

export const finiteOrNull =(value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
// Published screener rows by symbol (the store's rows; ETFs included), for the period bars and the member tables.
export function screenerRowMap(store) {
  const rows = store?.getState?.()?.screener?.rows || [];
  return new Map(rows.filter((row) => row?.sym).map((row) => [String(row.sym).toUpperCase(), row]));
}
