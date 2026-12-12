// A link moves two kinds of context. What a reader may share or reload (route, company, theme, metric, period, the
// document to return to) is the address (router.js, knowledge-route-state.js). What is private or too large for it
// (a thesis draft, a sector comparison) is a handoff here, bound to one navigation: it names its route and subject,
// the destination takes it only when both match, it expires, and leaving for another screen drops it. One slot per
// route, so a second link to another screen does not overwrite the first.
const HANDOFF_KEY = '_aioResearchHandoffs';
export const HANDOFF_TTL_MS = 60000;

function slots(root) {
  if (!(root[HANDOFF_KEY] instanceof Map)) root[HANDOFF_KEY] = new Map();
  return root[HANDOFF_KEY];
}

// A committed navigation to another screen ends every handoff that was not for it.
function installLeaveRule(root) {
  const target = root.document || root;
  if (root._aioHandoffLeaveRule || typeof target?.addEventListener !== 'function') return;
  root._aioHandoffLeaveRule = true;
  target.addEventListener('aio:navigationCommitted', (event) => {
    const routeId = event?.detail?.routeId;
    for (const key of [...slots(root).keys()]) if (key !== routeId) slots(root).delete(key);
  });
}

export function setResearchHandoff({ root = globalThis, routeId = null, context = {}, label = null, fromRoute = null, now = Date.now() } = {}) {
  if (!root || !routeId) return false;
  const clean = {};
  for (const [key, value] of Object.entries(context || {})) {
    if (value == null || value === '') continue;
    clean[key] = typeof value === 'string' || typeof value === 'number' ? String(value) : null;
  }
  const subject = clean.symbol || clean.ticker || clean.themeId || null;
  slots(root).set(String(routeId), Object.freeze({ routeId: String(routeId), subject, context: Object.freeze(clean), label: label || null, fromRoute: fromRoute || null, at: now }));
  installLeaveRule(root);
  return true;
}

// The destination's one-shot read. Another route's or another subject's handoff stays for its own reader.
export function consumeResearchHandoff({ root = globalThis, routeId = null, symbol = null, now = Date.now() } = {}) {
  const map = root?.[HANDOFF_KEY];
  const handoff = map instanceof Map ? map.get(routeId) : null;
  if (!handoff) return null;
  if (!(now - handoff.at >= 0 && now - handoff.at <= HANDOFF_TTL_MS)) { map.delete(routeId); return null; }
  if (symbol && handoff.subject !== symbol) return null;
  map.delete(routeId);
  return handoff;
}
