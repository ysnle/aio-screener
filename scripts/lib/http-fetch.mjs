// One HTTP request policy for every data collector (2026-11-02 pipeline refactor).
// Before this module, eleven collectors (scripts/fetch-*.mjs and scripts/lib/producer-http.mjs) each wrote their own
// "fetch with a deadline": some cleared the timer before the body was read (a stalled body then hung the job), some used
// AbortSignal.timeout, and the HTTP error text and status field differed. The rules here are the ones P1547 settled on:
//   - the deadline covers the body read, not only the headers;
//   - a non-2xx answer throws an Error whose message is exactly `HTTP <status>` (artifacts and logs keep that text)
//     and whose `status` field carries the code;
//   - a definitive 4xx (anything but 408/429) is not retried against the same provider.
// Callers keep their own headers: SEC needs a contact User-Agent, several providers answer only a browser-like one.

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function httpStatusError(status, message = `HTTP ${status}`, { retryAfterMs = null } = {}) {
  const error = new Error(message);
  error.status = status;
  if (Number.isFinite(retryAfterMs)) error.retryAfterMs = retryAfterMs;
  return error;
}

/** A Retry-After header (delay seconds or an HTTP date) as milliseconds from `nowMs`; null when absent or unreadable. */
export function retryAfterMs(value, nowMs = Date.now()) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  if (/^\d+$/.test(text)) return Number(text) * 1000;
  const at = Date.parse(text);
  return Number.isFinite(at) && /[A-Za-z]/.test(text) ? Math.max(0, at - nowMs) : null;
}

// Without a caller deadline, a provider's Retry-After is honoured up to this long; a longer ask ends the retries.
export const RETRY_AFTER_MAX_MS = 30000;

/** A 4xx other than 408 (timeout) and 429 (rate limit) will answer the same way on a retry. */
export function isDefinitiveClientError(error) {
  const status = Number(error?.status);
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

/**
 * fetch(url) under a deadline that also covers reading the body with `read(response)`.
 * `init` is passed to fetch as is (headers, method, body); `fetchImpl` lets fixtures inject a fake transport.
 * `statusMessage(status)` names a non-2xx answer for a caller whose log or artifact keeps its own wording; `status` is set either way.
 */
export async function fetchWithDeadline(url, { timeoutMs = 12000, init = {}, fetchImpl = fetch, read = (response) => response, statusMessage = null } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, { signal: controller.signal, ...init });
    if (!response.ok) {
      const wait = response.status === 429 || response.status === 503 ? retryAfterMs(response.headers?.get?.('retry-after')) : null;
      throw httpStatusError(response.status, statusMessage ? statusMessage(response.status) : undefined, { retryAfterMs: wait });
    }
    return await read(response);
  } finally {
    clearTimeout(timer);
  }
}

export const fetchJsonWithDeadline = (url, options = {}) => fetchWithDeadline(url, { ...options, read: (response) => response.json() });
export const fetchTextWithDeadline = (url, options = {}) => fetchWithDeadline(url, { ...options, read: (response) => response.text() });

/**
 * Run `task(attempt)` up to `tries` times. Waits `delayMs(attempt)` between tries and stops early when
 * `retryable(error)` says the next try cannot answer differently. The last error is rethrown.
 * `onRetry(error, attempt)` runs before each wait (a log line); `wait` and `now` let fixtures replace the clock.
 * A 429/503 that carries Retry-After (error.retryAfterMs) waits at least that long. `deadlineAt` (epoch ms) is the
 * caller's overall deadline: a wait that would end past it is not slept, the last error is thrown instead. Without one,
 * a Retry-After over RETRY_AFTER_MAX_MS ends the retries the same way.
 */
export async function withRetry(task, { tries = 3, delayMs = (attempt) => 600 * (attempt + 1), retryable = (error) => !isDefinitiveClientError(error), onRetry = null, wait = sleep, deadlineAt = null, now = Date.now } = {}) {
  let lastError;
  for (let attempt = 0; attempt < tries; attempt += 1) {
    try {
      return await task(attempt);
    } catch (error) {
      lastError = error;
      if (!retryable(error) || attempt + 1 >= tries) break;
      const asked = Number.isFinite(error?.retryAfterMs) ? error.retryAfterMs : null;
      const delay = Math.max(delayMs(attempt), asked ?? 0);
      if (Number.isFinite(deadlineAt) ? now() + delay >= deadlineAt : asked != null && asked > RETRY_AFTER_MAX_MS) break;
      if (onRetry) onRetry(error, attempt);
      await wait(delay);
    }
  }
  throw lastError;
}
