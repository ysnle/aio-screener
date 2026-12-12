import { ROUTE_KEYS, navigateKnowledgeRoute, parseKnowledgeTargetContext } from '../navigation/knowledge-route-state.js';
import { metricLabelFor, periodLabelFor } from '../../domain/knowledge/route-metrics.js';

// Research documents link 227 times into analysis screens, but only four pages read what the reader came
// to check. Any page can call this on mount: it shows "what you came here to check" and a way back, or removes the
// note when the URL carries no knowledge context.
// The note belongs to the arrival, not to the page: every route change (showPage and back/forward both publish
// aio:knowledgeRouteContext) re-evaluates the notes on screen, so a note never outlives the link that brought it.
const NOTE_SELECTOR = '.aio-knowledge-arrival';

/** What the note says the reader came to check: the metric's words on this screen, or one line that it has none.
 * A link written in words (a frame's indicator, 실업률) is shown as written; an id this screen does not list is not. */
export function arrivalTarget(routeId, context) {
  if (!context?.metric) return context?.knowledgeNode ? { text: context.knowledgeNode, known: true } : null;
  const label = metricLabelFor(routeId, context.metric) || (/^[\x20-\x7e]+$/.test(context.metric) ? null : context.metric);
  return label ? { text: label, known: true } : { text: '이 화면에는 링크가 가리킨 지표가 없습니다', known: false };
}

// The way back a research link names (return={"route":"principles","lesson":"A1"}) is that document's address. The
// browser's previous entry was another page when the link was pasted or opened from elsewhere.
export function returnToDocument({ root = globalThis, returnContext = null } = {}) {
  const params = {};
  for (const key of ROUTE_KEYS) if (returnContext?.[key] != null) params[key] = returnContext[key];
  return navigateKnowledgeRoute({ root, page: returnContext?.route, params });
}

function installArrivalSync({ documentRef, root }) {
  if (!root || typeof root.addEventListener !== 'function' || root._aioKnowledgeArrivalSync) return;
  root._aioKnowledgeArrivalSync = true;
  root.addEventListener('aio:knowledgeRouteContext', (event) => {
    const routes = new Set();
    for (const note of documentRef?.querySelectorAll?.(NOTE_SELECTOR) || []) {
      const routeId = String(note.parentNode?.id || '').replace(/^page-/, '');
      if (routeId) routes.add(routeId); else note.remove();
    }
    // A context that targets a page already mounted (same-route arrival) is shown without waiting for a remount.
    const target = event?.detail?.active ? event.detail.routeId : null;
    if (target && root._aioKnowledgeArrivalRoutes?.has(target)) routes.add(target);
    for (const routeId of routes) renderKnowledgeArrival({ documentRef, root, routeId });
  });
}

export function clearKnowledgeArrival({ documentRef = globalThis.document, routeId } = {}) {
  documentRef?.getElementById?.(`page-${routeId}`)?.querySelector?.(`:scope > ${NOTE_SELECTOR}`)?.remove?.();
}

export function renderKnowledgeArrival({ documentRef = globalThis.document, root = globalThis, routeId, locationLike } = {}) {
  installArrivalSync({ documentRef, root });
  if (root && routeId) {
    if (!(root._aioKnowledgeArrivalRoutes instanceof Set)) root._aioKnowledgeArrivalRoutes = new Set();
    root._aioKnowledgeArrivalRoutes.add(routeId);
  }
  const page = documentRef?.getElementById?.(`page-${routeId}`);
  if (!page) return null;
  const existing = page.querySelector?.(`:scope > ${NOTE_SELECTOR}`);
  const context = parseKnowledgeTargetContext({ root, ...(locationLike ? { locationLike } : {}) });
  if (!context || context.routeId !== routeId || !(context.metric || context.knowledgeNode)) {
    existing?.remove?.();
    return null;
  }
  const note = existing || documentRef.createElement('p');
  note.className = 'aio-knowledge-arrival'; // same look as #fund-arrival-question (src/ui/styles/knowledge-arrival.css)
  note.setAttribute('role', 'note');
  note.textContent = '';
  const target = arrivalTarget(routeId, context);
  const period = target.known ? periodLabelFor(context.timeframe) : null;
  note.append(documentRef.createTextNode(target.known ? `리서치 문서에서 넘어온 확인 대상: ${target.text}${period ? `, 볼 기간 ${period}` : ''}` : target.text));
  if (context.returnContext?.route) {
    const back = documentRef.createElement('button');
    back.type = 'button';
    back.className = 'aio-btn-table aio-knowledge-arrival-return';
    back.textContent = '읽던 문서로 돌아가기';
    back.addEventListener('click', () => returnToDocument({ root, returnContext: context.returnContext }));
    note.append(documentRef.createTextNode(' '), back);
  }
  if (!existing) {
    const heading = page.querySelector?.('h1, h2, .page-title');
    if (heading?.parentNode === page) heading.after(note); else page.prepend(note);
  }
  return note;
}
