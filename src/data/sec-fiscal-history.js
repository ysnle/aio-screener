// The SEC fiscal history file (public-data/sec-fiscal-history.json) on the root, and the per-issuer maps it carries.
// The 재무 screens and the chat's technicals tool ask for it through this one loader.
import { artifactUrl, loadArtifact } from './artifact-registry.js';
import { announceInput } from './input-landed.js';

// issuerSic is "3674|Semiconductors & Related Devices"; the code is what financialKind reads.
export const issuerSic = (root, symbol) => String(root?._aioSecIssuerSic?.[symbol] ?? '').split('|')[0] || null;
// The artifact's debtBasis map lists only the lease-inclusive issuers; every other symbol is long-term debt only.
export const debtBasisFor = (root, symbol) => root?._aioSecDebtBasis?.[symbol] === 'lease-inclusive' ? 'lease-inclusive' : 'long-term';
// The debtCurrent map lists the issuers whose debt figure leaves out the part due within a year; an artifact written before
// the map existed says nothing (null), so the page makes no claim about that part.
export const debtCurrentFor = (root, symbol) => (root?._aioSecDebtCurrent ? (root._aioSecDebtCurrent[symbol] === 'excluded' ? 'excluded' : 'included') : null);

// E05: a success is kept for 6 hours and a failure only for 60 seconds, so a 503 is retried and a new artifact
// is picked up in a long-open tab.
const FISCAL_OK_TTL_MS = 6 * 60 * 60 * 1000;
const FISCAL_RETRY_MS = 60 * 1000;
export function requestFiscalHistory(root, onReady, key = 'default') {
  const age = Date.now() - Number(root._aioSecFiscalHistoryAt || 0);
  if (root._aioSecFiscalHistory && age < FISCAL_OK_TTL_MS) return;
  if (root._aioSecFiscalHistory === null && age < FISCAL_RETRY_MS) return;
  // The pending history request belongs to the most recently displayed
  // company. Its completion must not repaint the prior issuer after navigation.
  // One pending callback per caller (key) — 종목 요약 renders the company card and the analysis cards from the
  // same request, and a single slot let the later caller drop the earlier one's repaint.
  (root._aioSecFiscalHistoryOnReady ||= {})[key] = onReady;
  if (root._aioSecFiscalHistoryRequested) return;
  const fetchFn = root?.fetch || globalThis.fetch;
  if (typeof fetchFn !== 'function') return;
  root._aioSecFiscalHistoryRequested = true;
  // The summary manifest names the fiscal artifact once the producer has written it.
  loadArtifact(root, 'sec-fundamentals-summary.manifest.json')
    .then((manifest) => (`./${manifest?.fiscalHistory?.path}` === artifactUrl('sec-fiscal-history.json') ? loadArtifact(root, 'sec-fiscal-history.json') : null))
    .then((artifact) => { root._aioSecFiscalHistoryAt = Date.now(); root._aioSecFiscalHistoryFailed = false; root._aioSecFiscalHistory = artifact?.data && typeof artifact.data === 'object' ? artifact.data : null; root._aioSecQuarterHistory = artifact?.quarters && typeof artifact.quarters === 'object' ? artifact.quarters : null; root._aioSecFiscalPrecision = artifact?.precision || null; root._aioSecIssuerSic = artifact?.issuerSic && typeof artifact.issuerSic === 'object' ? artifact.issuerSic : null; root._aioSecDebtBasis = artifact?.debtBasis && typeof artifact.debtBasis === 'object' ? artifact.debtBasis : null; root._aioSecDebtCurrent = artifact?.debtCurrent && typeof artifact.debtCurrent === 'object' ? artifact.debtCurrent : null; announceInput(root, '_aioSecQuarterHistory'); })
    .catch(() => { root._aioSecFiscalHistoryAt = Date.now(); root._aioSecFiscalHistoryFailed = true; root._aioSecFiscalHistory = null; })
    .finally(() => { root._aioSecFiscalHistoryRequested = false; const ready = Object.values(root._aioSecFiscalHistoryOnReady || {}); delete root._aioSecFiscalHistoryOnReady; ready.forEach((fn) => fn?.()); });
}
