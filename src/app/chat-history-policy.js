// The redacted summary history policy (aio_chat_history): opt-in through the chat-history consent key, 30-day retention,
// bounded entries, and redaction of each stored question and answer. The consent itself is read through chat-sessions.js
// (the key's one reader and writer). It names browser storage, so it sits in the app layer; src/app/chat-globals.js
// installs it with the chat, and js/aio-workspace.js (_getChatHistory, saveChatEntry, called by the panel) reads it.
import { consentState } from '../ai/session/chat-sessions.js';
import { AI_SECURITY_VERSION } from '../ai/policy/untrusted-block.js';

export function installChatHistoryPolicy(window = globalThis) {
  window.AIO = window.AIO || {};
  var _AIO_AI_SECURITY_VERSION = AI_SECURITY_VERSION;
  window.AIO.getChatHistoryPolicy = function() {
    var enabled = false;
    try { enabled = consentState(window.localStorage) === 'granted'; } catch(_) {}
    return { version: _AIO_AI_SECURITY_VERSION, enabled: enabled, optInRequired: true, storage: enabled ? 'localStorage-redacted' : 'off', retentionDays: 30, maxEntries: 50, transcripts: { key: 'aio_chat_sessions_v1', storage: enabled ? 'localStorage-full-text' : 'off', retention: 'until-deleted', maxSessions: 40, pinEncrypted: false, sentToAI: 'recent-turns-on-continue' } }; // The full-text conversations are a separate store from the redacted summary
  };
  // Turning saving on or off is src/app/compatibility-globals.js (the one consent writer, ai/session/chat-sessions.js).
  function _aioRedactChatHistoryText(value, maxLength, portfolioContext) {
    var text = window.AIO.sanitizeAIUntrustedText(value || '', { maxChars: maxLength }).text.replace(/<[^>]+>/g, '');
    text = text
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[이메일 삭제]')
      .replace(/\b(?:sk-ant|sk-proj|sk|rk|pk)[-_][A-Za-z0-9_-]{12,}\b/g, '[비밀키 삭제]')
      .replace(/\bBearer\s+[A-Za-z0-9._~+\/-]{12,}\b/gi, 'Bearer [토큰 삭제]')
      .replace(/\b(?:api[_ -]?key|token|secret|password|비밀번호|계좌번호)\s*[:=]\s*[^\s,;]{6,}/gi, '$1=[민감정보 삭제]')
      .replace(/\b01[016789][-\s]?\d{3,4}[-\s]?\d{4}\b/g, '[전화번호 삭제]')
      .replace(/\b\d{2,4}-\d{2,6}-\d{2,6}\b/g, '[식별번호 삭제]');
    if (portfolioContext) {
      text = text
        .replace(/(?:[$₩€£]|USD\s*|KRW\s*)\s*\d[\d,.]*/gi, '[금액 삭제]')
        // Korean "주" is not an ASCII regex word character, so a trailing \b
        // never matches between it and whitespace/end-of-string. Keep the
        // English boundary explicit while treating the Korean unit as complete.
        .replace(/\b\d[\d,.]*\s*(?:주|shares?\b)/gi, '[수량 삭제]')
        .replace(/\b\d{1,3}(?:\.\d+)?\s*%/g, '[비중 삭제]');
    }
    return text.slice(0, maxLength);
  }
  window.AIO.prepareChatHistoryEntry = function(entry) {
    entry = entry || {};
    var ctx = String(entry.ctx || '').slice(0, 40);
    var portfolioContext = /portfolio/i.test(ctx);
    var question = _aioRedactChatHistoryText(entry.q || entry.question || '', 240, portfolioContext);
    var answer = _aioRedactChatHistoryText(entry.a || entry.answer || '', 360, portfolioContext);
    return { ctx: ctx, q: question, a: answer, ts: Number(entry.ts) || Date.now() };
  };
}
