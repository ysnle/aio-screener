// A group's share of the S&P 500, in %, for weighing how much of the index its move carried. One resolver for the
// producer (build-market-day writes it as the group fact's `indexWeight`) and the reader (the day head), so both agree:
//   1. the fact's own `indexWeight` (the producer's value);
//   2. the sum of the members' published index weights (sp500-weights.json rows, or the screener metadata.indexWeights
//      block the page already holds — the same IVV holdings);
//   3. the members' market cap (valuation price × shares) as a share of the US screener rows' total cap;
//   4. none: the caller falls back to member counts.

const symKey = (sym) => String(sym || '').replace('.', '-');

/** Map sym → index weight % from sp500-weights rows ([{ sym, weight }]) or a columns/rows block (screener metadata). */
export function indexWeightMap(source) {
  if (source instanceof Map) return source;
  const block = Array.isArray(source) ? { rows: source } : source;
  const rows = Array.isArray(block?.rows) ? block.rows : [];
  const columns = Array.isArray(block?.columns) ? block.columns : [];
  const at = (name) => columns.indexOf(name);
  const out = new Map();
  for (const row of rows) {
    const sym = Array.isArray(row) ? row[at('sym')] : row?.sym;
    const weight = Number(Array.isArray(row) ? row[at('weight')] : row?.weight);
    if (sym && Number.isFinite(weight) && weight > 0) out.set(symKey(sym), weight);
  }
  return out;
}

/** Map sym → share % of the US rows' total market cap (valuation price × shares outstanding). */
export function capShareMap(rows) {
  const caps = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const sym = row?.sym || row?.symbol;
    if (!sym || /\.(?:KS|KQ)$/.test(sym)) continue;
    const cap = Number(row.valuationPrice) * Number(row.valuationSharesOutstanding);
    if (Number.isFinite(cap) && cap > 0) caps.set(symKey(sym), cap);
  }
  const total = [...caps.values()].reduce((sum, cap) => sum + cap, 0);
  return total > 0 ? new Map([...caps].map(([sym, cap]) => [sym, (cap / total) * 100])) : new Map();
}

/** { weights, caps } maps from what a reader holds (either may be missing). */
export const shareSources = ({ weights = null, rows = null } = {}) => ({ weights: indexWeightMap(weights), caps: capShareMap(rows) });

const sumOf = (members, map) => (map.size ? members.reduce((sum, sym) => sum + (map.get(symKey(sym)) || 0), 0) : null);

/** { share (% of the index), basis: 'producer' | 'weights' | 'cap' } for a group fact, or null when nothing measures it. */
export function groupIndexShare(fact, { weights = new Map(), caps = new Map() } = {}) {
  if (Number.isFinite(fact?.indexWeight)) return { share: fact.indexWeight, basis: 'producer' };
  const members = Array.isArray(fact?.members) ? fact.members : [];
  if (!members.length) return null;
  const weighted = sumOf(members, weights);
  if (weighted != null) return { share: weighted, basis: 'weights' };
  const capped = sumOf(members, caps);
  if (capped != null) return { share: capped, basis: 'cap' };
  return null;
}
