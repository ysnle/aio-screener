// Whether the reader agreed to keep conversations on this device, and the one writer of that answer. The boot set
// installs AIO.setChatHistoryEnabled from here (src/app/compatibility-globals.js); the conversation store itself
// (chat-sessions.js) loads with the chat.
export const SESSIONS_KEY = 'aio_chat_sessions_v1';
export const ACTIVE_KEY = 'aio_chat_active_session';
export const CONSENT_KEY = 'aio_chat_history_enabled'; // '1' save · '0' declined · missing = not asked yet

const safe = (fn, fallback) => { try { return fn(); } catch (_) { return fallback; } };

export function consentState(storage) {
  const value = safe(() => storage.getItem(CONSENT_KEY), null);
  return value === '1' ? 'granted' : value === '0' ? 'declined' : 'unasked';
}
export function setConsent(storage, granted) {
  safe(() => storage.setItem(CONSENT_KEY, granted ? '1' : '0'));
  // Declining also removes what the reader told the assistant (reader-notes.js NOTES_KEY).
  if (!granted) for (const key of [SESSIONS_KEY, ACTIVE_KEY, 'aio_chat_history', 'aio_reader_notes_v1']) safe(() => storage.removeItem(key));
}
