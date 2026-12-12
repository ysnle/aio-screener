// Which stored brief rows may print their number. A row copied from a results table keeps the row's digits and loses the
// table's caption: SNOW's 12/2 operating cash flow was stored as "$170,054" and its capex as "(4,301)" from a table in
// thousands. Such a value has no proven scale, so no screen prints it, charts it or compares it, and no chat tool reads it.
//
//   scaleUnproven(row)     the one predicate: a bare amount with no scale word, on a row that is not per-share or a ratio
//   readableBriefs(file)   the one reader: event-briefs.json with every such row reduced to its label and `withheld`
//
// The browser applies the reader when the artifact loads (src/data/artifact-registry.js EVENT_BRIEFS.prepare), so every
// screen and chat tool reading root[EVENT_BRIEFS.key] gets the reduced rows; producers that pass briefs on to another
// artifact or prompt apply it when they read the file. The filing link (brief.source.url) stays.

// "$170,054", "$ (228,789)", "(4,301)", "(75,253 )", "-4,301", "US$1,234.5": one amount, no scale word, no unit.
export const BARE_AMOUNT_RE = /^\s*[-−]?\s*(?:US)?[$€£]?\s*[-−]?\s*\(?\s*(\d[\d,]*(?:\.\d+)?)\s*\)?\s*$/;
const integerDigits = (value) => {
  const m = String(value ?? '').match(BARE_AMOUNT_RE);
  return m ? m[1].replace(/,/g, '').replace(/\..*$/, '').length : 0;
};
/** A bare table amount of four or more integer digits ("$237,024"); "$3.21" and "$1.80 billion" are not. */
export const isBareAmount = (value) => integerDigits(value) >= 4;

// Rows whose value is an amount of money: any bare number there is a table cell without its caption ("$ 111.1" from a
// millions column reads as 111 dollars).
const AMOUNT_METRICS = new Set(['revenue', 'operating_income', 'net_income', 'operating_cash_flow', 'free_cash_flow', 'capex', 'gross_profit']);
const PER_SHARE_RE = /\bEPS\b|주당|\bper\s+(?:diluted\s+)?share\b/i;
// A row with no money metric (a segment, a guidance line) is money when its value has a currency sign or its label names one.
const MONEY_LABEL_RE = /매출|이익|손실|현금|투자|비용|수익|\b(?:revenues?|income|cash|capex|expenses?)\b/i;
// "$11,151; $(883,481)", "$2,800 - $3,300", "$1.2 to $1.3": several bare amounts are one bare value.
const PARTS_RE = /\s*;\s*|\s+[-–—~]\s+|\s*[–—~]\s*|\s+to\s+|(?<=\d)-(?=\$?\d)/;

/** Whether a brief row's value is an amount whose scale the row does not carry. Blank, null, zero, ratios, per-share and scaled values are not. */
export function scaleUnproven(row) {
  if (!row || typeof row.value !== 'string') return false;
  const parts = row.value.split(PARTS_RE).map((part) => part.match(BARE_AMOUNT_RE));
  if (!parts.every(Boolean) || parts.every((m) => Number(m[1].replace(/,/g, '')) === 0)) return false;
  if (row.metric === 'eps_diluted' || row.metric === 'margin' || PER_SHARE_RE.test(String(row.label || ''))) return false;
  return AMOUNT_METRICS.has(row.metric) || /[$€£]/.test(row.value) || MONEY_LABEL_RE.test(String(row.label || ''));
}

// Said once per brief, beside its filing link (src/ui/components/event-briefs.js); never on a face row.
export const SCALE_PENDING_NOTE = '일부 금액은 표 단위 확인 중';
export const WITHHELD_SCALE = 'scale-unproven';
const ROW_KEYS = ['figures', 'details', 'guidance'];
const CUMULATIVE_LABEL_RE = /누적|누계|반기|[69]\s*개월|연간|회계연도/;

// A withheld row keeps its label and metric only: no value, note, quote, estimate or computed change to re-enter a sentence.
const withheldRow = (row) => ({ ...(row.label ? { label: row.label } : {}), ...(row.metric ? { metric: row.metric } : {}), withheld: WITHHELD_SCALE });
// A table cell from a cumulative column (the producer's table.period) says so in its label.
const labelledRow = (row) => (row?.table?.period === 'cumulative' && row.label && !CUMULATIVE_LABEL_RE.test(row.label) ? { ...row, label: `${row.label} (누적)` } : row);

/** Whether a read brief has a row withheld for its scale. */
export const hasWithheldRows = (brief) => ROW_KEYS.some((key) => Array.isArray(brief?.[key]) && brief[key].some((row) => row?.withheld));

/** One brief with its unproven rows withheld; the same object when nothing changes. */
export function readableBrief(brief) {
  if (!brief || typeof brief !== 'object') return brief;
  let out = brief;
  for (const key of ROW_KEYS) {
    const rows = brief[key];
    if (!Array.isArray(rows)) continue;
    const next = rows.map((row) => (row?.withheld ? row : scaleUnproven(row) ? withheldRow(row) : labelledRow(row)));
    if (next.some((row, i) => row !== rows[i])) out = { ...out, [key]: next };
  }
  return out;
}

/** event-briefs.json with every brief read by readableBrief; the same object when nothing changes. */
export function readableBriefs(artifact) {
  if (!artifact || !Array.isArray(artifact.briefs)) return artifact;
  const briefs = artifact.briefs.map(readableBrief);
  return briefs.some((brief, i) => brief !== artifact.briefs[i]) ? { ...artifact, briefs } : artifact;
}
