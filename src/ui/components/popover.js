// v58.80 (first-users F23, cross-cutting causes 3 and 4): one owner for the small floating layers — the glossary term
// popover, the "?" tooltips and the touch title popover. Only one is open at a time (opening one closes the other), all
// are placed inside the viewport by one rule, and while one is open the floating chrome steps aside
// (body.aio-popover-open hides 맨 위로, which sat on top of popovers near the bottom-right).
import { openLayer } from '../behaviors/layers.js';

export const POPOVER_EDGE = 8;

// Below the anchor when it fits, else above, else whichever side has more room, clamped to the viewport.
export function placePopover(anchorRect, size, viewport) {
  const width = Math.min(size.width, viewport.width - POPOVER_EDGE * 2);
  // The popover starts where the term starts. Centred on a short term near the content's left
  // edge, a 320px popover reached back over the sidebar.
  const left = Math.max(POPOVER_EDGE, Math.min(anchorRect.left, viewport.width - width - POPOVER_EDGE));
  const below = anchorRect.bottom + 6;
  const above = anchorRect.top - size.height - 6;
  const roomBelow = viewport.height - POPOVER_EDGE - below;
  const top = roomBelow >= size.height ? below : above >= POPOVER_EDGE ? above
    : roomBelow >= anchorRect.top - POPOVER_EDGE ? Math.min(below, viewport.height - size.height - POPOVER_EDGE) : POPOVER_EDGE;
  return { left: Math.round(left), top: Math.round(Math.max(POPOVER_EDGE, top)), width: Math.round(width), side: top >= anchorRect.bottom ? 'below' : 'above' };
}

let current = null;

// A popover calls this as it opens, with the function that closes it; the one already open is closed first.
export function claimPopover(documentRef, close, { dismiss = close, anchor = null } = {}) {
  if (current?.close === close) { current.anchor = anchor; return; }
  if (current) {
    const previous = current;
    current = null;
    previous.release();
    try { previous.close(); } catch (_) { /* a broken closer never blocks the new popover */ }
  }
  // Escape closes the popover before anything under it (behaviors/layers.js); a card that moves keeps its anchor current.
  const entry = current = { close, anchor, release: () => {} };
  if (documentRef?.addEventListener) entry.release = openLayer({ documentRef, onDismiss: dismiss, modal: false, anchor: () => entry.anchor });
  documentRef?.body?.classList.add('aio-popover-open');
}

// A popover calls this as it closes; only the owner of the open slot clears it.
export function releasePopover(documentRef, close) {
  if (current?.close !== close) return;
  current.release();
  current = null;
  documentRef?.body?.classList.remove('aio-popover-open');
}

export function openPopoverCount() { return current ? 1 : 0; }

// N4#6/#7: a page scrolled under a resting mouse fired pointerover and opened popovers nobody pointed at. Hover opens
// are ignored for a moment after any scroll; taps, clicks and keyboard focus are unaffected.
// run-5: a route change draws a new page under the same resting mouse (a sidebar click left the 시장 상태
// tooltip open on arrival), so after a navigation hover waits for the pointer to really move (movement 0 = synthetic).
let lastScrollAt = -Infinity;
let awaitingMove = false;
const watched = new WeakSet();
const clock = (root) => (typeof root?.performance?.now === 'function' ? root.performance.now() : Date.now());
export function watchScroll(root) {
  if (!root || watched.has(root) || typeof root.addEventListener !== 'function') return;
  watched.add(root);
  root.addEventListener('scroll', () => { lastScrollAt = clock(root); }, { capture: true, passive: true });
  const navigated = () => { awaitingMove = true; };
  root.addEventListener('hashchange', navigated);
  root.addEventListener('popstate', navigated);
  root.addEventListener('pointermove', (event) => { if (event.movementX || event.movementY) awaitingMove = false; }, { capture: true, passive: true });
}
export function hoverSuppressed(root, ms = 400) { return awaitingMove || clock(root) - lastScrollAt < ms; }
// A closed sheet or inspector moves the page under a resting pointer; hover waits for a real move as after a navigation.
export function awaitPointerMove() { awaitingMove = true; }
