// The active page owns its headings. A single observer follows late data, tab changes and viewport resizing.
export function installSectionIndex(root, doc) {
  const content = doc?.getElementById?.('main-content');
  if (!content || !root?.ResizeObserver) return () => {};
  const menu = doc.createElement('select');
  menu.className = 'page-section-index';
  menu.setAttribute('aria-label', '목차에서 본문 구역으로 이동');
  let page, targets = [];
  const title = node => node.innerText.trim().split('\n')[0];
  function refresh() {
    const head = page?.querySelector('.page-head');
    if (!head || page.offsetHeight <= 4 * content.clientHeight || page.querySelector('.rl-nav')) {
      menu.remove();
      return;
    }
    const visible = selector => [...page.querySelectorAll(selector)].filter(node =>
      node.offsetHeight > 1 && !node.closest('[hidden], [aria-hidden="true"], details:not([open])') && title(node));
    targets = visible('h2');
    if (targets.length < 2) targets = visible('h2,h3');
    if (targets.length < 2) { menu.remove(); return; }
    targets.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    const labels = ['목차', ...targets.map(title)];
    if (labels.length !== menu.length || labels.some((label, i) => menu.options[i].text !== label))
      menu.replaceChildren(...labels.map(label => new root.Option(label)));
    const host = head.querySelector(':scope > div > h1.page-title')?.parentElement || head;
    if (menu.parentNode !== host) host.append(menu);
  }
  menu.onfocus = refresh;
  menu.onchange = () => {
    const index = menu.selectedIndex - 1;
    const label = menu.value;
    menu.selectedIndex = 0;
    // A quote refresh can replace a heading without changing the page height.
    refresh();
    const target = titleAt(index) === label ? targets[index] : targets.find(node => title(node) === label);
    if (!target?.isConnected) return;
    if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center' });
  };
  function titleAt(index) { return targets[index] && title(targets[index]); }
  // refresh adds or removes the menu in the page head, which resizes the observed page: run in the observer's frame it
  // re-entered the observer ("ResizeObserver loop completed with undelivered notifications" on 시장 상태 › 한국), so it
  // runs on the next frame, once per frame.
  let frame = 0;
  const observer = new root.ResizeObserver(() => {
    if (frame || typeof root.requestAnimationFrame !== 'function') { if (!frame) refresh(); return; }
    frame = root.requestAnimationFrame(() => { frame = 0; refresh(); });
  });
  function follow() {
    const active = content.querySelector('.page.active');
    if (active === page) return;
    if (page) observer.unobserve(page);
    menu.remove();
    page = active;
    if (page) observer.observe(page);
  }
  observer.observe(content);
  doc.addEventListener('aio:navigationCommitted', follow);
  follow();
  return () => {
    if (frame) root.cancelAnimationFrame?.(frame);
    observer.disconnect();
    doc.removeEventListener('aio:navigationCommitted', follow);
    menu.remove();
  };
}
