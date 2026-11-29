/**
 * The only network entry point for new ESM code. Providers receive this
 * client; domain and UI modules never call fetch directly.
 */

// v58.80 (first-users run-3): the request timeout covered the whole body, so on slow 3G (50 KB/s) screener.json
// (397 KB gzip) was aborted at exactly 8 s every time and restarted from zero. The timeout now bounds the wait for
// the response headers; the body may take as long as bytes keep arriving, and is cut only after `stallMs` of silence.
// Silence is measured across every streamed body: on a throttled link one large download can starve the others for
// tens of seconds (screener-universe.json got no byte for 19 s beside screener.json), which is a busy link, not a dead one.
let networkProgressAt = 0;
// A timer that runs this much after its due time was held by a busy page.
const LATE_TIMER_MS = 1000;
export async function readBodyText(response, { stallMs = 20_000, onStall } = {}) {
  const reader = response?.body?.getReader?.();
  if (!reader) return response.text();
  const decoder = new TextDecoder();
  let text = '';
  let timer = null;
  let ownProgressAt = Date.now();
  let due = 0;
  const arm = (ms) => { due = Date.now() + ms; timer = setTimeout(check, ms); };
  const check = () => {
    // A check that runs late was held by a busy page, during which no chunk could be read; look again shortly.
    if (Date.now() - due > LATE_TIMER_MS) { arm(LATE_TIMER_MS); return; }
    const idle = Date.now() - Math.max(ownProgressAt, networkProgressAt);
    if (idle < stallMs) { arm(stallMs - idle); return; }
    onStall?.();
    reader.cancel().catch(() => {});
  };
  try {
    arm(stallMs);
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      ownProgressAt = networkProgressAt = Date.now();
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * One request's abort wiring: a controller that aborts when the caller's `signal` does (handing on its reason when
 * `relayReason`) or after `timeoutMs` (with `timeoutReason`), whichever is first. `onAbort` is attached before an
 * already-aborted signal is relayed. `kind` names the first cause ('external' | 'timeout' | null); timeout() aborts as
 * the deadline would; clearTimer() hands the deadline to someone else (a streamed body's stall timer); release()
 * clears the timer and both listeners.
 */
export function linkAbort(signal, { timeoutMs, relayReason = false, timeoutReason, onAbort } = {}) {
  const controller = new AbortController();
  const abortAs = (kind, reason) => {
    if (controller.signal.aborted) return;
    link.kind = kind;
    controller.abort(reason);
  };
  const relay = () => abortAs('external', relayReason ? signal?.reason : undefined);
  // The controller is this request's own, so its onAbort listener needs no removal; the caller's signal does.
  const link = {
    signal: controller.signal,
    kind: null,
    timeout: () => abortAs('timeout', timeoutReason),
    clearTimer: () => clearTimeout(timer),
    release() {
      link.clearTimer();
      if (signal && typeof signal.removeEventListener === 'function') signal.removeEventListener('abort', relay);
    }
  };
  if (onAbort) controller.signal.addEventListener('abort', onAbort, { once: true });
  if (signal) {
    if (signal.aborted) relay();
    else if (typeof signal.addEventListener === 'function') signal.addEventListener('abort', relay, { once: true });
  }
  const timer = setTimeout(link.timeout, timeoutMs);
  return link;
}

export function createHttpClient({
  fetchImpl = globalThis.fetch,
  clock = { now: () => Date.now(), iso: () => new Date().toISOString() },
  defaultTimeoutMs = 8000,
  bodyStallMs = 20_000
} = {}) {
  if (typeof fetchImpl !== 'function') {
    throw new Error('HTTP_GATEWAY_UNAVAILABLE');
  }

  async function requestJson(url, options = {}) {
    let rejectAbort;
    const aborted = new Promise((_, reject) => { rejectAbort = reject; });
    const timeoutMs = Number.isFinite(options.timeoutMs) ? options.timeoutMs : defaultTimeoutMs;
    const link = linkAbort(options.signal, { timeoutMs, relayReason: true, timeoutReason: 'timeout', onAbort: () => rejectAbort(new Error('HTTP_REQUEST_ABORTED')) });
    const startedAt = clock.now();
    try {
      const operation = Promise.resolve().then(async () => {
        if (link.signal.aborted) throw new Error('HTTP_REQUEST_ABORTED');
        const headers = new Headers(options.headers);
        if (!headers.has('accept')) headers.set('accept', 'application/json');
        const response = await fetchImpl(url, {
          ...options,
          timeoutMs: undefined,
          signal: link.signal,
          headers
        });
        // The HTTP status survives a body that is not JSON (a 503 HTML error page used to
        // become status 0 / HTTP_FAILED, indistinguishable from a dropped connection).
        // A streamed body hands its deadline to the stall timer; a body without a stream keeps the request deadline.
        const streamed = typeof response?.body?.getReader === 'function';
        if (streamed) link.clearTimer();
        let data = null;
        let parseFailed = false;
        try {
          data = streamed
            ? JSON.parse(await readBodyText(response, { stallMs: bodyStallMs, onStall: link.timeout }))
            : await response.json();
        } catch (_) { parseFailed = true; }
        return { response, data, parseFailed };
      });
      const { response, data, parseFailed } = await Promise.race([operation, aborted]);
      return Object.freeze({
        ok: response.ok && !parseFailed,
        status: response.status,
        data,
        fetchedAt: clock.iso(),
        elapsedMs: Math.max(0, clock.now() - startedAt),
        error: !response.ok ? `HTTP_${response.status}` : parseFailed ? 'HTTP_PARSE_FAILED' : null
      });
    } catch (error) {
      return Object.freeze({
        ok: false,
        status: 0,
        data: null,
        fetchedAt: clock.iso(),
        elapsedMs: Math.max(0, clock.now() - startedAt),
        error: link.signal.aborted
          ? (link.kind === 'external' ? 'HTTP_ABORTED' : 'HTTP_TIMEOUT')
          : 'HTTP_FAILED'
      });
    } finally {
      link.release();
    }
  }

  return Object.freeze({ requestJson });
}
