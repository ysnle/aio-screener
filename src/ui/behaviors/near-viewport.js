// Prepare lower charts one viewport ahead. Once reached, refresh them in place.
export function nearViewport(host, run, margin = '100%') {
  if (!host) return;
  if (host.dataset.nearDone) { run(); return; }
  const fire = () => {
    if (host.dataset.nearDone) return;
    host.dataset.nearDone = '1';
    host._aioNear?.disconnect();
    delete host._aioNear;
    run();
  };
  const IO = globalThis.IntersectionObserver;
  if (typeof IO !== 'function') { fire(); return; }
  host._aioNear?.disconnect();
  host._aioNear = new IO((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) fire();
  }, { rootMargin: `0px 0px ${margin} 0px` });
  host._aioNear.observe(host);
}
