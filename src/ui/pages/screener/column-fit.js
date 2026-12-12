// Which columns of the default (균형) view fit the width the table has (review A-14, C-20). The table's width changes
// with the inspector beside it, the AI panel and the phone; the view keeps its order and drops its lowest-priority
// columns first, so 종목, 백분위, 가격 and 1개월 stay at every width. Pure: columns in, columns out.

// Footprint of a column: its registry minimum plus the cell's side padding (v2-screener.css td.scr-column-cell, 7px each).
export const CELL_SIDE_PADDING = 14;
// Kept longest first. A column not named here drops before every named one, later columns of the view first.
const KEEP_ORDER = Object.freeze(['sym', 'rank', 'price', 'ret1m', 'capOrder', 'watchlist']);
// Views whose columns are fitted. Another view (전체, 직접 고른 컬럼, the trader views) asked for its columns and
// scrolls sideways instead.
export const FITTED_PRESETS = new Set(['overview']);

const footprint = (column) => (Number(column?.width) || 0) + CELL_SIDE_PADDING;

/** The columns that fit `width` px, in the view's own order. A width of 0 or less (not laid out yet) keeps them all. */
export function fitColumns(columns, width) {
  const list = Array.isArray(columns) ? columns.filter(Boolean) : [];
  if (!(width > 0)) return list;
  const rank = (column, index) => {
    const named = KEEP_ORDER.indexOf(column.key);
    return named >= 0 ? named : KEEP_ORDER.length + index;
  };
  const byPriority = list.map((column, index) => ({ column, index, rank: rank(column, index) })).sort((a, b) => a.rank - b.rank);
  const kept = new Set();
  let used = 0;
  for (const entry of byPriority) {
    const next = used + footprint(entry.column);
    // The identity column always stays, even when nothing else fits beside it.
    if (next > width && kept.size) break;
    kept.add(entry.column);
    used = next;
  }
  return list.filter((column) => kept.has(column));
}

/** One key for a fitted set, so a resize re-renders only when the set changes. */
export const columnSetKey = (columns) => (columns || []).map((column) => column.key).join('|');
