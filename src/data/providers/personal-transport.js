// Native ownership of the browser fetch transport (timeout + caller abort relay).
// The P1422 FMP /api/v3 -> /stable rewrite (including the earnings-call transcript and ownership
// mappings), its payload aliasing and quota counting, and the Twelve Data credit reservation were retired.
// Personal data-provider keys left in v57.67 and their fetchers in v57.76, so no live caller produces those URLs.
import { linkAbort } from '../../platform/http.js';

export function createPersonalProviderTransport({ fetch }) {
function fetchWithTimeout(url, opts = {}, ms = 8000) {
  opts = opts || {};
  const link = linkAbort(opts.signal, { timeoutMs: ms });
  return fetch(url, { ...opts, signal: link.signal }).finally(link.release);
}
return { fetchWithTimeout };
}
