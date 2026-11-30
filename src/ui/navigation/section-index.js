// The index of a long screen (_context/PRODUCT.md: a screen longer than four viewports carries an index that jumps to its
// sections). The row is built from the screen's top-level headings (h2) in document order; a heading is named by its own
// text, or by the short label it carries in data-index-label, set where the heading is made. The row sits under the page
// head (under the view tabs, when the screen has them, or under the block the screen names) and holds under the top bar while the reader scrolls
// (page-views.css); the section in view is marked with
// aria-current. The screens paint their sections as data arrives, so the row follows the page's headings and rebuilds
// when they change. A jump stays in the page: the address has no section key.

const MIN_SECTIONS = 4;
const GAP = 12;
const SETTLE_MS = 1400;
const ROW_TOLERANCE_PX = 2; // index chips whose tops differ by less sit on one wrapped row
const SCROLL_MISS_PX = 4; // the row scrolls the current chip into view only past this miss

const isScroller = (view, node) => /^(auto|scroll)$/.test(view.getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight;
// A visually hidden heading (sr-only) names a section it does not mark on screen; the section around it is the target.
const targetOf = (heading) => {
  const rect = heading.getBoundingClientRect();
  return rect.width <= 1 && rect.height <= 1 ? heading.closest('section') || heading.parentElement || heading : heading;
};

/**
 * Puts the section index on a page and keeps it in step with the page's h2 headings.
 * @param {HTMLElement} page the route's .page element
 * @param {{ min?: number, after?: Element | null }} [options] the fewest sections that make an index worth showing; the
 *   element the row follows when the page opens with a block of its own (a company's name and price) before the sections
 * @returns {() => void} removes the index and its listeners
 */
export function attachSectionIndex(page, { min = MIN_SECTIONS, after = null } = {}) {
  const doc = page?.ownerDocument;
  const view = doc?.defaultView;
  if (!page?.querySelector || !view) return () => {};
  const nav = doc.createElement('nav');
  nav.className = 'section-index';
  const title = page.querySelector('h1')?.textContent.trim();
  nav.setAttribute('aria-label', title ? `${title} 목차` : '목차');
  nav.hidden = true;
  const list = doc.createElement('ul');
  nav.append(list);
  // On a screen cut into views the row goes under the view tabs, and both hold as one band: the index's top is the tab
  // row's held top plus its height (measured, since the tabs grow on a touch screen), so the two never overlap.
  const tabs = page.querySelector(':scope > .page-views');
  const head = page.querySelector(':scope > .page-head');
  if (after && page.contains(after)) after.after(nav); else if (tabs) tabs.after(nav); else if (head) head.after(nav); else page.prepend(nav);
  const stack = () => {
    if (!tabs) return;
    const shown = tabs.getClientRects().length > 0 && view.getComputedStyle(tabs).position === 'sticky';
    nav.style.top = shown ? `${(parseFloat(view.getComputedStyle(tabs).top) || 0) + tabs.offsetHeight}px` : '';
  };

  let entries = [];
  let current = null;
  let pinned = null;
  let settle = null;
  let frame = 0;
  let pending = 0;

  const scroller = () => {
    for (let node = nav.parentElement; node && node !== doc.body; node = node.parentElement) if (isScroller(view, node)) return node;
    return doc.scrollingElement || doc.documentElement;
  };
  // Where the row's bottom edge sits once it is held at the top of the scroller.
  const heldBottom = (box) => {
    const top = box === doc.scrollingElement || box === doc.documentElement ? 0 : box.getBoundingClientRect().top + box.clientTop + (parseFloat(view.getComputedStyle(box).paddingTop) || 0);
    return top + (parseFloat(view.getComputedStyle(nav).top) || 0) + nav.offsetHeight;
  };

  const mark = (entry) => {
    if (entry === current) return;
    current = entry;
    for (const item of entries) {
      if (item === entry) item.button.setAttribute('aria-current', 'true');
      else item.button.removeAttribute('aria-current');
    }
    // Keep the marked name in the row's own view on a phone, without moving the page.
    const button = entry?.button;
    if (button && list.scrollWidth > list.clientWidth) {
      const left = button.offsetLeft - list.offsetLeft;
      if (left < list.scrollLeft || left + button.offsetWidth > list.scrollLeft + list.clientWidth) list.scrollLeft = Math.max(0, left - (list.clientWidth - button.offsetWidth) / 2);
    }
  };

  const update = () => {
    frame = 0;
    if (settle || !entries.length || nav.hidden) return;
    const box = scroller();
    const line = heldBottom(box) + GAP + 1;
    const tops = entries.map((entry) => targetOf(entry.heading).getBoundingClientRect().top);
    let at = 0;
    tops.forEach((top, index) => { if (top <= line) at = index; });
    // Sections side by side start at one height; the one the reader picked stays marked among them.
    const row = entries.filter((_, index) => Math.abs(tops[index] - tops[at]) < ROW_TOLERANCE_PX);
    let next = row.includes(pinned) ? pinned : row[0];
    const atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 2;
    if (atEnd && pinned && entries.includes(pinned)) {
      const top = targetOf(pinned.heading).getBoundingClientRect().top;
      if (top >= line - GAP - 1 && top < view.innerHeight) next = pinned;
    }
    mark(next);
  };
  const onScroll = (event) => {
    const box = scroller();
    if (event.target !== box && !(event.target === doc && box === doc.scrollingElement)) return;
    if (!frame) frame = view.requestAnimationFrame(update);
  };

  const jump = (entry) => {
    const box = scroller();
    const offset = () => targetOf(entry.heading).getBoundingClientRect().top - heldBottom(box) - GAP;
    const smooth = !view.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    pinned = entry;
    mark(entry);
    settle?.();
    const events = box === doc.scrollingElement || box === doc.documentElement ? doc : box;
    // A chart above can finish drawing during the scroll and push the section down; land once more when the scroll ends.
    const land = () => {
      settle();
      const miss = offset();
      if (Math.abs(miss) > SCROLL_MISS_PX && box.scrollTop + box.clientHeight < box.scrollHeight - 2) box.scrollTo({ top: box.scrollTop + miss, behavior: 'auto' });
      update();
    };
    const timer = setTimeout(land, smooth ? SETTLE_MS : 60);
    settle = () => { clearTimeout(timer); events.removeEventListener('scrollend', land); settle = null; };
    if (smooth) events.addEventListener('scrollend', land);
    box.scrollTo({ top: box.scrollTop + offset(), behavior: smooth ? 'smooth' : 'auto' });
    if (!entry.heading.hasAttribute('tabindex')) entry.heading.tabIndex = -1;
    entry.heading.focus({ preventScroll: true });
  };

  const headings = () => [...page.querySelectorAll('h2')].filter((heading) => !nav.contains(heading)
    && heading.getClientRects().length > 0 && !heading.closest('details:not([open]), [hidden]'));
  const labelOf = (heading) => (heading.dataset.indexLabel || heading.textContent).replace(/\s+/g, ' ').trim();

  const refresh = () => {
    pending = 0;
    const found = headings();
    const labels = found.map(labelOf);
    if (labels.join('\n') === entries.map((entry) => entry.label).join('\n')) {
      // Same sections, repainted: point the names at the new headings and keep the row (and a focused name) as it is.
      found.forEach((heading, index) => { entries[index].heading = heading; });
    } else {
      const was = current?.label;
      const pickedLabel = pinned?.label;
      entries = found.map((heading, index) => {
        const button = doc.createElement('button');
        button.type = 'button';
        button.textContent = labels[index];
        const entry = { heading, label: labels[index], button };
        button.addEventListener('click', () => jump(entry));
        return entry;
      });
      list.replaceChildren(...entries.map((entry) => { const item = doc.createElement('li'); item.append(entry.button); return item; }));
      current = null;
      pinned = entries.find((entry) => entry.label === pickedLabel) || null;
      const keep = entries.find((entry) => entry.label === was);
      if (keep) mark(keep);
    }
    nav.hidden = entries.length < min;
    stack();
    if (!frame) frame = view.requestAnimationFrame(update);
  };
  const schedule = () => { if (!pending) pending = setTimeout(refresh, 120); };

  const observer = new view.MutationObserver((records) => { if (records.some((record) => !nav.contains(record.target))) schedule(); });
  observer.observe(page, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] });
  const pageObserver = new view.MutationObserver(schedule);
  pageObserver.observe(page, { attributes: true, attributeFilter: ['class', 'data-view'] });
  doc.addEventListener('scroll', onScroll, { capture: true, passive: true });
  view.addEventListener('resize', schedule);
  refresh();

  return () => {
    observer.disconnect();
    pageObserver.disconnect();
    doc.removeEventListener('scroll', onScroll, { capture: true });
    view.removeEventListener('resize', schedule);
    clearTimeout(pending);
    settle?.();
    if (frame) view.cancelAnimationFrame(frame);
    nav.remove();
  };
}
